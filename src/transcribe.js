// Nhận diện nốt nhạc từ file audio bằng mô hình Basic Pitch (Spotify), chạy hoàn toàn trong trình duyệt.
import * as tf from '@tensorflow/tfjs';
import {
  BasicPitch,
  noteFramesToTime,
  addPitchBendsToNoteEvents,
  outputToNotesPoly,
} from '@spotify/basic-pitch';

const SAMPLE_RATE = 22050;
let basicPitch = null;

function getModel() {
  if (!basicPitch) basicPitch = new BasicPitch(`${import.meta.env.BASE_URL}model/model.json`);
  return basicPitch;
}

/** Giải mã file và trộn về mono 22050 Hz. */
export async function decodeToMono(file) {
  const bytes = await file.arrayBuffer();
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  let decoded;
  try {
    decoded = await ctx.decodeAudioData(bytes);
  } finally {
    ctx.close();
  }
  const length = Math.ceil(decoded.duration * SAMPLE_RATE);
  const offline = new OfflineAudioContext(1, length, SAMPLE_RATE);
  const src = offline.createBufferSource();
  src.buffer = decoded;
  src.connect(offline.destination);
  src.start();
  const rendered = await offline.startRendering();
  return { samples: rendered.getChannelData(0), duration: decoded.duration };
}

/**
 * Chạy mô hình, trả về dữ liệu thô (frames/onsets/contours) để có thể
 * trích nốt lại nhiều lần với tham số khác mà không phải chạy mô hình lại.
 */
export async function runModel(samples, onProgress) {
  await tf.ready();
  const frames = [], onsets = [], contours = [];
  await getModel().evaluateModel(
    samples,
    (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); },
    (p) => onProgress && onProgress(p),
  );
  return { frames, onsets, contours };
}

/** Trích các nốt từ dữ liệu thô. */
export function extractNotes(raw, { onsetThresh = 0.5, frameThresh = 0.3, minNoteMs = 80, melodia = true, minMidi = 21, maxMidi = 108 }) {
  const minLenFrames = Math.max(1, Math.round(minNoteMs / 1000 * (SAMPLE_RATE / 256)));
  const events = outputToNotesPoly(raw.frames, raw.onsets, onsetThresh, frameThresh, minLenFrames, true, null, null, melodia);
  const notes = noteFramesToTime(addPitchBendsToNoteEvents(raw.contours, events));
  return notes
    .filter((n) => n.pitchMidi >= minMidi && n.pitchMidi <= maxMidi)
    .sort((a, b) => a.startTimeSeconds - b.startTimeSeconds || a.pitchMidi - b.pitchMidi);
}
