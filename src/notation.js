// Chuyển danh sách nốt (giây) thành bản kí âm ABC: đoán tempo, giọng, lượng tử hóa nhịp.

const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

// Tên giọng theo số dấu hóa (-6..6)
const MAJOR_BY_FIFTHS = { '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#' };
const MINOR_BY_FIFTHS = { '-6': 'Ebm', '-5': 'Bbm', '-4': 'Fm', '-3': 'Cm', '-2': 'Gm', '-1': 'Dm', 0: 'Am', 1: 'Em', 2: 'Bm', 3: 'F#m', 4: 'C#m', 5: 'G#m', 6: 'D#m' };
const MAJOR_PC_TO_FIFTHS = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 5: -1, 10: -2, 3: -3, 8: -4, 1: -5 };

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const SHARP_ORDER = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];

const VI_MAJOR = { C: 'Đô', D: 'Rê', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };

export function keyLabelVi(abcKey) {
  const minor = abcKey.endsWith('m');
  const root = minor ? abcKey.slice(0, -1) : abcKey;
  const acc = root[1] === '#' ? ' thăng' : root[1] === 'b' ? ' giáng' : '';
  return `${VI_MAJOR[root[0]]}${acc} ${minor ? 'thứ' : 'trưởng'}`;
}

function correlation(a, b) {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

/** Đoán giọng bằng thuật toán Krumhansl-Schmuckler. Trả về { name, fifths }. */
export function detectKey(notes) {
  const hist = new Array(12).fill(0);
  for (const n of notes) hist[n.pitchMidi % 12] += n.durationSeconds * (0.5 + n.amplitude);
  if (hist.every((x) => x === 0)) return { name: 'C', fifths: 0 };
  let best = { score: -Infinity };
  for (let tonic = 0; tonic < 12; tonic++) {
    const rot = (p) => p.map((_, i) => p[(i - tonic + 12) % 12]);
    const maj = correlation(hist, rot(MAJOR_PROFILE));
    const min = correlation(hist, rot(MINOR_PROFILE));
    if (maj > best.score) {
      const f = MAJOR_PC_TO_FIFTHS[tonic];
      best = { score: maj, name: MAJOR_BY_FIFTHS[f], fifths: f };
    }
    if (min > best.score) {
      const f = MAJOR_PC_TO_FIFTHS[(tonic + 3) % 12];
      best = { score: min, name: MINOR_BY_FIFTHS[f], fifths: f };
    }
  }
  return { name: best.name, fifths: best.fifths };
}

export function fifthsOfKey(name) {
  for (const [f, n] of Object.entries(MAJOR_BY_FIFTHS)) if (n === name) return +f;
  for (const [f, n] of Object.entries(MINOR_BY_FIFTHS)) if (n === name) return +f;
  return 0;
}

export const ALL_KEYS = [
  ...Object.keys(MAJOR_BY_FIFTHS).sort((a, b) => a - b).map((f) => MAJOR_BY_FIFTHS[f]),
  ...Object.keys(MINOR_BY_FIFTHS).sort((a, b) => a - b).map((f) => MINOR_BY_FIFTHS[f]),
];

/** Đoán tempo (BPM) từ thời điểm bắt đầu các nốt bằng tự tương quan. */
export function detectTempo(notes) {
  if (notes.length < 8) return 100;
  const binSize = 0.01;
  const end = Math.max(...notes.map((n) => n.startTimeSeconds)) + 1;
  const nBins = Math.ceil(end / binSize);
  const env = new Float32Array(nBins);
  for (const n of notes) {
    const i = Math.round(n.startTimeSeconds / binSize);
    for (let k = -2; k <= 2; k++) {
      const j = i + k;
      if (j >= 0 && j < nBins) env[j] += n.amplitude * Math.exp(-(k * k) / 2);
    }
  }
  let best = 100, bestScore = -Infinity;
  for (let bpm = 50; bpm <= 200; bpm++) {
    const lagF = 60 / bpm / binSize;
    let s = 0;
    // cộng thêm hài bậc 2 để ổn định hơn
    for (const mult of [1, 2]) {
      const lag = Math.round(lagF * mult);
      let acc = 0;
      for (let i = 0; i + lag < nBins; i++) acc += env[i] * env[i + lag];
      s += acc / mult;
    }
    // ưu tiên tempo phổ biến quanh 110 BPM
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.7) ** 2);
    const score = s * prior;
    if (score > bestScore) { bestScore = score; best = bpm; }
  }
  return best;
}

function keyAccidentals(fifths) {
  const acc = { C: 0, D: 0, E: 0, F: 0, G: 0, A: 0, B: 0 };
  if (fifths > 0) for (let i = 0; i < fifths; i++) acc[SHARP_ORDER[i]] = 1;
  if (fifths < 0) for (let i = 0; i < -fifths; i++) acc[SHARP_ORDER[6 - i]] = -1;
  return acc;
}

function spellingTable(fifths) {
  const keyAcc = keyAccidentals(fifths);
  const table = {};
  // Nốt thuộc gam: dùng đúng cách viết của giọng
  for (const L of LETTERS) table[(LETTER_PC[L] + keyAcc[L] + 12) % 12] = { letter: L, alter: keyAcc[L] };
  const sharps = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
  const flats = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
  const def = fifths >= 0 ? sharps : flats;
  for (let pc = 0; pc < 12; pc++) if (!table[pc]) table[pc] = { letter: def[pc][0], alter: def[pc][1] };
  return { table, keyAcc };
}

function abcPitch(midi, spell, measureAcc) {
  const { letter, alter } = spell.table[midi % 12];
  const octave = Math.floor((midi - alter) / 12) - 1;
  const id = letter + octave;
  const current = id in measureAcc ? measureAcc[id] : spell.keyAcc[letter];
  let accStr = '';
  if (current !== alter) {
    accStr = { '-2': '__', '-1': '_', 0: '=', 1: '^', 2: '^^' }[alter];
    measureAcc[id] = alter;
  }
  let name;
  if (octave >= 5) name = letter.toLowerCase() + "'".repeat(octave - 5);
  else name = letter + ','.repeat(Math.max(0, 4 - octave));
  return accStr + name;
}

const PIECES = [16, 12, 8, 6, 4, 3, 2, 1];

/**
 * Tạo chuỗi sự kiện (hợp âm/lặng) cho một bè từ các nốt đã lượng tử hóa.
 * Mỗi sự kiện: { start, dur, pitches[] } (pitches rỗng = dấu lặng)
 */
function buildEvents(qnotes, maxChord, fillGap) {
  const byStart = new Map();
  for (const n of qnotes) {
    if (!byStart.has(n.start)) byStart.set(n.start, []);
    byStart.get(n.start).push(n);
  }
  const starts = [...byStart.keys()].sort((a, b) => a - b);
  const events = [];
  let cursor = 0;
  starts.forEach((s, i) => {
    const group = byStart.get(s);
    const next = i + 1 < starts.length ? starts[i + 1] : Infinity;
    const maxEnd = Math.max(...group.map((n) => n.end));
    let dur = Math.max(1, Math.min(maxEnd - s, next - s));
    // lấp khoảng lặng rất ngắn giữa hai nốt (do nốt được ngắt sớm một chút)
    if (next !== Infinity && next - (s + dur) <= fillGap) dur = next - s;
    const pitches = [...new Map(group.sort((a, b) => b.amplitude - a.amplitude).map((n) => [n.pitch, n])).keys()]
      .slice(0, maxChord)
      .sort((a, b) => a - b);
    if (s > cursor) events.push({ start: cursor, dur: s - cursor, pitches: [] });
    events.push({ start: s, dur, pitches });
    cursor = s + dur;
  });
  return { events, end: cursor };
}

function renderVoice(events, totalUnits, measureUnits, beatUnits, spell) {
  const measures = [];
  let cur = '';
  let pos = 0; // vị trí trong ô nhịp
  let measureAcc = {};
  const all = [...events];
  const lastEnd = events.length ? events[events.length - 1].start + events[events.length - 1].dur : 0;
  if (totalUnits > lastEnd) all.push({ start: lastEnd, dur: totalUnits - lastEnd, pitches: [] });

  for (const ev of all) {
    let remaining = ev.dur;
    while (remaining > 0) {
      const room = measureUnits - pos;
      // không cắt qua phách nếu nốt bắt đầu lệch phách và dài hơn phần còn lại của phách
      let limit = Math.min(remaining, room);
      const toBeat = beatUnits - (pos % beatUnits);
      if (pos % beatUnits !== 0 && limit > toBeat) limit = toBeat;
      const len = PIECES.find((p) => p <= limit);
      remaining -= len;
      let token;
      if (ev.pitches.length === 0) token = 'z';
      else {
        const ps = ev.pitches.map((p) => abcPitch(p, spell, measureAcc));
        token = ps.length === 1 ? ps[0] : `[${ps.join('')}]`;
      }
      token += len === 1 ? '' : String(len);
      if (remaining > 0 && ev.pitches.length) token += '-';
      cur += token;
      pos += len;
      if (pos % beatUnits === 0) cur += ' ';
      if (pos >= measureUnits) {
        measures.push(cur.trim());
        cur = '';
        pos = 0;
        measureAcc = {};
      }
    }
  }
  if (cur.trim()) measures.push(cur.trim());
  return measures;
}

export const TIME_SIGNATURES = {
  '4/4': { measure: 16, beat: 4 },
  '3/4': { measure: 12, beat: 4 },
  '2/4': { measure: 8, beat: 4 },
  '6/8': { measure: 12, beat: 6 },
};

/**
 * notes: NoteEventTime[] từ Basic Pitch
 * opts: { title, bpm, timeSig, keyName, grid (1 = móc kép, 2 = móc đơn), program, split (midi), maxChord, measuresPerLine }
 */
export function notesToAbc(notes, opts) {
  const {
    title = 'Bản kí âm', bpm = 100, timeSig = '4/4', keyName = 'C', grid = 1,
    program = 0, split = 60, maxChord = 4, measuresPerLine = 4,
  } = opts;
  const ts = TIME_SIGNATURES[timeSig];
  const unitSec = 60 / bpm / 4; // một móc kép
  const t0 = notes.length ? Math.min(...notes.map((n) => n.startTimeSeconds)) : 0;

  const q = (t) => Math.round((t - t0) / unitSec / grid) * grid;
  const qnotes = notes.map((n) => {
    const start = q(n.startTimeSeconds);
    const end = Math.max(start + grid, q(n.startTimeSeconds + n.durationSeconds));
    return { start, end, pitch: n.pitchMidi, amplitude: n.amplitude };
  });

  const treble = qnotes.filter((n) => n.pitch >= split);
  const bass = qnotes.filter((n) => n.pitch < split);
  const tv = buildEvents(treble, maxChord, grid);
  const bv = buildEvents(bass, maxChord, grid);
  const end = Math.max(tv.end, bv.end, 1);
  const totalUnits = Math.ceil(end / ts.measure) * ts.measure;

  const fifths = fifthsOfKey(keyName);
  const spell = spellingTable(fifths);

  const voices = [];
  if (treble.length || !bass.length) voices.push({ id: 'T', clef: 'treble', name: '', measures: renderVoice(tv.events, totalUnits, ts.measure, ts.beat, spell) });
  if (bass.length) voices.push({ id: 'B', clef: 'bass', name: '', measures: renderVoice(bv.events, totalUnits, ts.measure, ts.beat, spell) });

  const safeTitle = title.replace(/[\r\n]/g, ' ');
  const lines = [
    'X:1',
    `T:${safeTitle}`,
    `M:${timeSig}`,
    'L:1/16',
    `Q:1/4=${Math.round(bpm)}`,
  ];
  if (voices.length > 1) lines.push('%%score {T B}');
  lines.push(`K:${keyName}`);
  for (const v of voices) {
    lines.push(`V:${v.id} clef=${v.clef}`);
    lines.push(`%%MIDI program ${program}`);
  }
  const nMeasures = Math.max(...voices.map((v) => v.measures.length));
  for (let m = 0; m < nMeasures; m += measuresPerLine) {
    for (const v of voices) {
      const chunk = v.measures.slice(m, m + measuresPerLine);
      const isLast = m + measuresPerLine >= nMeasures;
      lines.push(`[V:${v.id}] ${chunk.join(' | ')} ${isLast ? '|]' : '|'}`);
    }
  }
  return lines.join('\n') + '\n';
}

/** Đổi nhạc cụ trong chuỗi ABC có sẵn (giữ nguyên các chỉnh sửa tay). */
export function setAbcProgram(abc, program) {
  return abc.replace(/%%MIDI program \d+/g, `%%MIDI program ${program}`);
}
