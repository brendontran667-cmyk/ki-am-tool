import abcjs from 'abcjs';
import 'abcjs/abcjs-audio.css';
import { Midi } from '@tonejs/midi';
import './style.css';
import { decodeToMono, runModel, extractNotes } from './transcribe.js';
import { notesToAbc, detectKey, detectTempo, setAbcProgram, keyLabelVi, ALL_KEYS } from './notation.js';
import { makeDemoFile } from './demo.js';

const $ = (id) => document.getElementById(id);

const state = {
  file: null,
  baseName: 'ban-ki-am',
  samples: null,
  raw: null,       // đầu ra thô của mô hình
  notes: [],       // nốt đã trích
  autoBpm: null,
  autoKey: null,
  abc: '',
  visualObj: null,
  synthControl: null,
};

// ---------- Khởi tạo giao diện ----------
for (const k of ALL_KEYS) {
  const o = document.createElement('option');
  o.value = k;
  o.textContent = `${keyLabelVi(k)} (${k})`;
  $('key').appendChild(o);
}
document.querySelectorAll('input[type=range]').forEach((r) => {
  const out = document.querySelector(`output[for=${r.id}]`);
  const upd = () => (out.textContent = r.value);
  r.addEventListener('input', upd);
  upd();
});

const dz = $('dropzone');
['dragenter', 'dragover'].forEach((e) => dz.addEventListener(e, (ev) => { ev.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach((e) => dz.addEventListener(e, (ev) => { ev.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', (ev) => { const f = ev.dataTransfer.files[0]; if (f) setFile(f); });
$('file-input').addEventListener('change', (ev) => { const f = ev.target.files[0]; if (f) setFile(f); });
$('btn-demo').addEventListener('click', async () => { setFile(await makeDemoFile()); generate(); });
$('btn-generate').addEventListener('click', () => generate());
$('bpm-auto').addEventListener('click', () => { $('bpm').value = ''; if (state.notes.length) rebuildAbc(); });

// Đổi tham số kí âm -> dựng lại ngay (không cần chạy lại mô hình)
['bpm', 'timesig', 'key', 'grid', 'split', 'max-chord'].forEach((id) =>
  $(id).addEventListener('change', () => { if (state.raw) rebuildAbc(); }));
['onset', 'frame', 'min-note', 'melodia'].forEach((id) =>
  $(id).addEventListener('change', () => { if (state.raw) { reExtract(); rebuildAbc(); } }));

$('instrument').addEventListener('change', () => {
  if (!state.abc) return;
  state.abc = setAbcProgram($('abc-text').value, $('instrument').value);
  $('abc-text').value = state.abc;
  render();
});

let editTimer;
$('abc-text').addEventListener('input', () => {
  clearTimeout(editTimer);
  editTimer = setTimeout(() => { state.abc = $('abc-text').value; render(); }, 400);
});

document.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => download(b.dataset.dl)));

// ---------- Xử lý ----------
function setFile(file) {
  state.file = file;
  state.raw = null;
  state.samples = null;
  state.baseName = (file.name || 'ban-ki-am').replace(/\.[^.]+$/, '') || 'ban-ki-am';
  $('file-name').textContent = file.name;
  $('file-duration').textContent = '';
  const audio = $('original-audio');
  if (audio.src) URL.revokeObjectURL(audio.src);
  audio.src = URL.createObjectURL(file);
  audio.onloadedmetadata = () => { $('file-duration').textContent = `· ${fmtTime(audio.duration)}`; };
  $('file-info').hidden = false;
  $('btn-generate').disabled = false;
  hideError();
}

function fmtTime(s) {
  if (!isFinite(s)) return '';
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
}

function setProgress(pct, text) {
  $('progress').hidden = false;
  $('progress-fill').style.width = `${Math.round(pct * 100)}%`;
  $('progress-text').textContent = text;
}

function showError(msg) { $('error').textContent = msg; $('error').hidden = false; }
function hideError() { $('error').hidden = true; }

async function generate() {
  if (!state.file) return;
  hideError();
  $('btn-generate').disabled = true;
  try {
    if (!state.samples) {
      setProgress(0.02, 'Đang đọc file âm thanh…');
      const { samples, duration } = await decodeToMono(state.file);
      state.samples = samples;
      if (duration > 600) throw new Error('File dài hơn 10 phút. Hãy cắt ngắn bớt để xử lý nhanh hơn.');
    }
    if (!state.raw) {
      setProgress(0.05, 'Đang tải mô hình nhận diện nốt…');
      const t = performance.now();
      state.raw = await runModel(state.samples, (p) =>
        setProgress(0.05 + p * 0.9, `Đang nhận diện nốt nhạc… ${Math.round(p * 100)}%`));
      console.log(`Mô hình chạy trong ${((performance.now() - t) / 1000).toFixed(1)}s`);
    }
    setProgress(0.97, 'Đang viết bản kí âm…');
    reExtract();
    if (!state.notes.length) throw new Error('Không tìm thấy nốt nhạc nào. Hãy thử giảm "Độ nhạy bắt nốt" trong phần Tùy chỉnh.');
    rebuildAbc();
    setProgress(1, 'Xong!');
    setTimeout(() => ($('progress').hidden = true), 1200);
    $('step-result').scrollIntoView({ behavior: 'smooth' });
  } catch (err) {
    console.error(err);
    $('progress').hidden = true;
    showError(/decode|Unable to decode|EncodingError/i.test(String(err))
      ? 'Trình duyệt không đọc được định dạng file này. Hãy thử MP3 hoặc WAV.'
      : `Lỗi: ${err.message || err}`);
  } finally {
    $('btn-generate').disabled = false;
  }
}

function reExtract() {
  state.notes = extractNotes(state.raw, {
    onsetThresh: +$('onset').value,
    frameThresh: +$('frame').value,
    minNoteMs: +$('min-note').value || 90,
    melodia: $('melodia').checked,
  });
  state.autoBpm = detectTempo(state.notes);
  state.autoKey = detectKey(state.notes).name;
}

function rebuildAbc() {
  const bpm = +$('bpm').value || state.autoBpm;
  const keyName = $('key').value === 'auto' ? state.autoKey : $('key').value;
  state.abc = notesToAbc(state.notes, {
    title: state.baseName,
    bpm,
    timeSig: $('timesig').value,
    keyName,
    grid: +$('grid').value,
    split: +$('split').value,
    maxChord: +$('max-chord').value || 4,
    program: +$('instrument').value,
  });
  $('abc-text').value = state.abc;
  const lo = Math.min(...state.notes.map((n) => n.pitchMidi));
  const hi = Math.max(...state.notes.map((n) => n.pitchMidi));
  $('meta').innerHTML = [
    `<span><b>${state.notes.length}</b> nốt</span>`,
    `<span>Tempo <b>${bpm}</b> BPM${$('bpm').value ? '' : ' (tự động)'}</span>`,
    `<span>Giọng <b>${keyLabelVi(keyName)}</b>${$('key').value === 'auto' ? ' (tự động)' : ''}</span>`,
    `<span>Nhịp <b>${$('timesig').value}</b></span>`,
    `<span>Âm vực <b>${midiName(lo)}–${midiName(hi)}</b></span>`,
  ].join('');
  $('step-result').hidden = false;
  $('step-download').hidden = false;
  render();
}

function midiName(m) {
  const n = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'][m % 12];
  return `${n}${Math.floor(m / 12) - 1}`;
}

// ---------- Hiển thị & phát nhạc ----------
const cursorControl = {
  onStart() { clearHighlight(); },
  onFinished() { clearHighlight(); },
  onEvent(ev) {
    if (ev.measureStart && ev.left === null) return;
    clearHighlight();
    (ev.elements || []).forEach((set) => set.forEach((el) => el.classList.add('playing')));
    const el = ev.elements && ev.elements[0] && ev.elements[0][0];
    if (el && $('paper').dataset.follow !== 'off') {
      const r = el.getBoundingClientRect();
      if (r.top < 80 || r.bottom > window.innerHeight - 40) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  },
};
function clearHighlight() {
  document.querySelectorAll('#paper .playing').forEach((e) => e.classList.remove('playing'));
}

async function render() {
  const program = +$('instrument').value;
  const [visualObj] = abcjs.renderAbc('paper', state.abc, {
    responsive: 'resize',
    add_classes: true,
    staffwidth: 900,
    wrap: { minSpacing: 1.6, maxSpacing: 2.7, preferredMeasuresPerLine: 4 },
    clickListener: (el) => playClickedNote(el, program),
  });
  state.visualObj = visualObj;
  const warn = visualObj.warnings || [];
  $('abc-warnings').innerHTML = warn.length ? `⚠️ ${warn.length} cảnh báo cú pháp: ${warn.slice(0, 3).join('<br>')}` : '';

  if (!abcjs.synth.supportsAudio()) {
    $('synth-controls').textContent = 'Trình duyệt này không hỗ trợ phát âm thanh.';
    return;
  }
  if (!state.synthControl) {
    state.synthControl = new abcjs.synth.SynthController();
    state.synthControl.load('#synth-controls', cursorControl, {
      displayLoop: true, displayRestart: true, displayPlay: true, displayProgress: true, displayWarp: true,
    });
  } else {
    state.synthControl.pause();
  }
  try {
    await state.synthControl.setTune(visualObj, false, { program, chordsOff: true });
  } catch (e) {
    console.warn('Không khởi tạo được bộ phát:', e);
  }
}

function playClickedNote(abcElem, program) {
  if (!abcElem.midiPitches || !abcElem.midiPitches.length) return;
  const pitches = abcElem.midiPitches.map((p) => ({ ...p, instrument: program }));
  abcjs.synth.playEvent(pitches, abcElem.midiGraceNotePitches, 1000).catch(() => {});
}

// ---------- Tải về ----------
function saveBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function svgMarkup() {
  return [...document.querySelectorAll('#paper svg')].map((svg) => {
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.querySelectorAll('.playing').forEach((e) => e.classList.remove('playing'));
    const vb = svg.viewBox.baseVal;
    if (vb && vb.width) { clone.setAttribute('width', vb.width); clone.setAttribute('height', vb.height); }
    clone.insertAdjacentHTML('afterbegin', '<rect width="100%" height="100%" fill="#fff"/>');
    return new XMLSerializer().serializeToString(clone);
  });
}

async function download(kind) {
  const name = state.baseName;
  switch (kind) {
    case 'abc':
      saveBlob(new Blob([state.abc], { type: 'text/vnd.abc;charset=utf-8' }), `${name}.abc`);
      break;
    case 'midi': {
      const bin = abcjs.synth.getMidiFile(state.visualObj, { midiOutputType: 'binary', chordsOff: true });
      saveBlob(new Blob([bin], { type: 'audio/midi' }), `${name}.mid`);
      break;
    }
    case 'midi-raw': {
      const midi = new Midi();
      midi.header.setTempo(+$('bpm').value || state.autoBpm);
      midi.header.name = name;
      const track = midi.addTrack();
      track.instrument.number = +$('instrument').value;
      for (const n of state.notes) {
        track.addNote({ midi: n.pitchMidi, time: n.startTimeSeconds, duration: n.durationSeconds, velocity: Math.min(1, 0.3 + n.amplitude) });
      }
      saveBlob(new Blob([midi.toArray()], { type: 'audio/midi' }), `${name}-goc.mid`);
      break;
    }
    case 'svg': {
      const svgs = svgMarkup();
      if (svgs.length === 1) saveBlob(new Blob([svgs[0]], { type: 'image/svg+xml' }), `${name}.svg`);
      else svgs.forEach((s, i) => saveBlob(new Blob([s], { type: 'image/svg+xml' }), `${name}-${i + 1}.svg`));
      break;
    }
    case 'pdf':
      window.print();
      break;
    case 'wav': {
      try {
        const btn = document.querySelector('[data-dl=wav]');
        btn.disabled = true;
        const synth = new abcjs.synth.CreateSynth();
        await synth.init({ visualObj: state.visualObj, options: { program: +$('instrument').value, chordsOff: true } });
        await synth.prime();
        saveBlob(await (await fetch(synth.download())).blob(), `${name}.wav`);
        btn.disabled = false;
      } catch (e) {
        document.querySelector('[data-dl=wav]').disabled = false;
        showError(`Không tạo được file WAV: ${e.message || e}`);
      }
      break;
    }
  }
}
