// Tạo một đoạn giai điệu mẫu (tự sáng tác) dưới dạng file WAV để thử nhanh.
const BPM = 100;
// [nốt MIDI, số phách]
const MELODY = [
  [67, 1], [69, 0.5], [71, 0.5], [72, 1], [71, 1],
  [69, 1], [67, 1], [64, 2],
  [65, 1], [67, 0.5], [69, 0.5], [71, 1], [69, 1],
  [67, 3], [0, 1],
  [72, 1], [74, 0.5], [76, 0.5], [74, 1], [72, 1],
  [71, 1], [69, 1], [67, 2],
  [69, 1], [71, 1], [72, 1], [74, 1],
  [72, 4],
];
const BASS = [[48, 4], [45, 4], [41, 4], [43, 4], [48, 4], [43, 4], [41, 2], [43, 2], [48, 4]];

function midiHz(m) { return 440 * 2 ** ((m - 69) / 12); }

function schedule(ctx, seq, gainLevel, type) {
  let t = 0.2;
  const beat = 60 / BPM;
  for (const [m, beats] of seq) {
    const dur = beats * beat;
    if (m > 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = midiHz(m);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(gainLevel, t + 0.01);
      g.gain.exponentialRampToValueAtTime(gainLevel * 0.4, t + 0.25);
      g.gain.setValueAtTime(gainLevel * 0.4, t + dur * 0.85);
      g.gain.linearRampToValueAtTime(0.0001, t + dur * 0.95);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    }
    t += dur;
  }
  return t;
}

function toWav(buffer) {
  const data = buffer.getChannelData(0);
  const sr = buffer.sampleRate;
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + data.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  w(36, 'data'); out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return out.buffer;
}

export async function makeDemoFile() {
  const sr = 22050;
  const seconds = 36 * (60 / BPM) + 1;
  const ctx = new OfflineAudioContext(1, Math.ceil(seconds * sr), sr);
  schedule(ctx, MELODY, 0.35, 'triangle');
  schedule(ctx, BASS, 0.25, 'sine');
  const buf = await ctx.startRendering();
  return new File([toWav(buf)], 'giai-dieu-mau.wav', { type: 'audio/wav' });
}
