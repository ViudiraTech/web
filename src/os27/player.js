/*
 * A small generative synthesiser behind the Music app. Nothing is downloaded:
 * every track is a chord loop played by a handful of oscillators.
 */
export const tracks = [
  { id: 'fog', title: '夜航星', artist: 'Viudira Ensemble', album: '雾海之上', art: 'photo-1', length: 192, tempo: 66, chords: [[45, 57, 60, 64, 71], [41, 53, 57, 60, 67], [48, 55, 60, 64, 71], [43, 55, 59, 62, 69]] },
  { id: 'boot', title: '第一条指令', artist: 'Viudira Ensemble', album: '雾海之上', art: 'photo-3', length: 214, tempo: 78, chords: [[38, 50, 57, 60, 65], [46, 53, 58, 62, 69], [41, 53, 57, 60, 67], [48, 52, 55, 62, 67]] },
  { id: 'orbit', title: '环', artist: 'Viudira Ensemble', album: '双星', art: 'world-spaceos', length: 178, tempo: 58, chords: [[40, 52, 59, 63, 66], [45, 52, 57, 61, 68], [49, 56, 61, 64, 71], [42, 54, 57, 61, 64]] },
  { id: 'silk', title: '琥珀', artist: 'Viudira Ensemble', album: '双星', art: 'world-uinxed', length: 201, tempo: 72, chords: [[43, 55, 58, 62, 69], [39, 51, 58, 62, 67], [46, 53, 58, 62, 65], [41, 53, 57, 60, 67]] },
];

let context = null;
let master = null;
let wet = null;
let timer = 0;
let beat = 0;
let nextTime = 0;
const listeners = new Set();
const state = { index: 0, playing: false, position: 0, volume: 0.45, startedAt: 0 };
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

function ensureContext() {
  if (context) return true;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return false;
  context = new Audio();
  master = context.createGain();
  master.gain.value = 0;
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.frequency.value = 2600;
  const delay = context.createDelay(1);
  delay.delayTime.value = 0.38;
  const feedback = context.createGain();
  feedback.gain.value = 0.42;
  wet = context.createGain();
  wet.gain.value = 0.35;
  wet.connect(delay).connect(feedback).connect(delay);
  delay.connect(tone);
  tone.connect(master).connect(context.destination);
  wet.dry = tone;
  return true;
}

function voice(note, at, length, level, type) {
  const osc = context.createOscillator();
  const gain = context.createGain();
  osc.type = type;
  osc.frequency.value = hz(note);
  osc.detune.value = (note % 3) * 3 - 3;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + (type === 'sine' ? 0.02 : length * 0.35));
  gain.gain.exponentialRampToValueAtTime(0.0004, at + length);
  osc.connect(gain);
  gain.connect(wet.dry);
  gain.connect(wet);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

function schedule() {
  const track = tracks[state.index];
  const step = 60 / track.tempo / 2;
  while (nextTime < context.currentTime + 0.5) {
    const chord = track.chords[Math.floor(beat / 16) % track.chords.length];
    if (beat % 16 === 0) chord.forEach((note, i) => voice(note, nextTime, step * 18, i ? 0.035 : 0.07, 'triangle'));
    const pattern = [1, 3, 2, 4, 3, 2, 4, 1];
    if (beat % 8 !== 5) voice(chord[pattern[beat % 8]] + 12, nextTime, step * 3.4, 0.06, 'sine');
    nextTime += step;
    beat += 1;
  }
}

const position = () => (state.playing ? state.position + (performance.now() - state.startedAt) / 1000 : state.position);
function snapshot() {
  const track = tracks[state.index];
  return { track, index: state.index, playing: state.playing, position: Math.min(position(), track.length), volume: state.volume };
}
const emit = () => listeners.forEach((listener) => listener(snapshot()));

export const player = {
  get state() { return snapshot(); },
  subscribe(listener) { listeners.add(listener); listener(snapshot()); return () => listeners.delete(listener); },
  play(index = state.index) {
    if (index !== state.index) { state.index = (index + tracks.length) % tracks.length; state.position = 0; beat = 0; }
    else if (state.playing) return;
    state.playing = true;
    state.startedAt = performance.now();
    if (ensureContext()) {
      context.resume();
      nextTime = context.currentTime + 0.06;
      master.gain.cancelScheduledValues(context.currentTime);
      master.gain.setTargetAtTime(state.volume, context.currentTime, 0.12);
      clearInterval(timer);
      timer = setInterval(() => { if (position() >= tracks[state.index].length) player.next(); else schedule(); }, 200);
      schedule();
    }
    emit();
  },
  pause() {
    if (!state.playing) return;
    state.position = position();
    state.playing = false;
    clearInterval(timer);
    master?.gain.cancelScheduledValues(context.currentTime);
    master?.gain.setTargetAtTime(0, context.currentTime, 0.09);
    emit();
  },
  toggle() { if (state.playing) player.pause(); else player.play(); },
  next() { player.play(state.index + 1); },
  previous() { if (position() > 3) player.seek(0); else player.play(state.index - 1); },
  seek(seconds) { state.position = seconds; state.startedAt = performance.now(); emit(); },
  setVolume(volume) {
    state.volume = volume;
    if (state.playing) master?.gain.setTargetAtTime(volume, context.currentTime, 0.04);
    emit();
  },
  stop() { player.pause(); state.position = 0; listeners.clear(); },
};

export const timeText = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
