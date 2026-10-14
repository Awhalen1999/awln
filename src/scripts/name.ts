// My name as a banjo. Each letter is a key, and a string: hovering it (or dragging a finger across them) presses it,
// and with sound on, plucks it. A click or tap on a letter, or the speaker beside the name, turns sound on or off;
// Enter or Space strums the whole name.
const keys = document.querySelector<HTMLElement>('.keys')!;
const caps = [...keys.querySelectorAll<HTMLElement>('.key')];
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

// when each string sounds in a strum: its letter's place in the name, the space a beat's rest
const spots = [...keys.textContent!.trim()].flatMap((c, p) => c === ' ' ? [] : [p]);
const STRUM = .022; // s between strings

// the banjo's open G, one note per letter, low to high (D G B D G B D G B D), so any run of strings rings true
const CHORD = [50, 55, 59, 62, 67, 71, 74, 79, 83, 86];
const DAMPING = .49855; // how much of a string survives each pass: a strum rings ~1.8s before it's down to a tenth
const LEVEL = .6;      // a full strum peaks around .45
let on = false;

// ---------- the sound ----------
// made on the first click (browsers only start sound after one): a dry output, and an echo send (a feedback delay
// through a lowpass)
let audio: AudioContext | null = null;
let dry: GainNode, wet: GainNode;
function output() {
  if (audio) return audio;
  audio = new AudioContext();
  dry = new GainNode(audio, { gain: .5 });
  dry.connect(audio.destination);
  wet = new GainNode(audio, { gain: .5 });
  const delay = new DelayNode(audio, { delayTime: .22 });
  const tone = new BiquadFilterNode(audio, { type: 'lowpass', frequency: 2000 });
  wet.connect(delay).connect(tone).connect(new GainNode(audio, { gain: .25 })).connect(delay); // the repeats
  tone.connect(new GainNode(audio, { gain: .3 })).connect(audio.destination);
  return audio;
}

// a plucked string (Karplus–Strong): a loop one period long, filled with the pick's noise, where every pass averages
// neighbouring samples and loses a little, so the highs die first, the way a real string's do. Rendered once per
// string, 3s long, and replayed.
const rendered = new Map<number, AudioBuffer>();
function string(midi: number) {
  let buf = rendered.get(midi);
  if (buf) return buf;
  const sr = audio!.sampleRate, period = Math.round(sr / (440 * 2 ** ((midi - 69) / 12))), length = sr * 3;
  buf = new AudioBuffer({ length, sampleRate: sr });
  const out = buf.getChannelData(0), loop = new Float32Array(period);
  for (let i = 0; i < period; i++) loop[i] = Math.random() - Math.random();
  for (let i = 0, k = 0; i < length; i++, k = (k + 1) % period) {
    out[i] = loop[k];
    loop[k] = DAMPING * (loop[k] + loop[(k + 1) % period]);
  }
  rendered.set(midi, buf);
  return buf;
}

// string i, plucked delay s from now. Bright steel over a drum head, so it's twangy and nasal: a little top rolled
// off, the head's honk around 1.5kHz, the lows thinned. Panned left to right across the name.
function sound(i: number, delay = 0) {
  if (!on) return;
  const ctx = output(), src = new AudioBufferSourceNode(ctx, { buffer: string(CHORD[i]) });
  const out = src
    .connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 7000 }))
    .connect(new BiquadFilterNode(ctx, { type: 'peaking', frequency: 1500, gain: 8, Q: 1.5 }))
    .connect(new BiquadFilterNode(ctx, { type: 'highpass', frequency: 160 }))
    .connect(new StereoPannerNode(ctx, { pan: (i / (caps.length - 1) - .5) * .6 }))
    .connect(new GainNode(ctx, { gain: LEVEL }));
  out.connect(dry);
  out.connect(wet);
  src.start(ctx.currentTime + delay);
  src.onended = () => out.disconnect();
}

// ---------- playing ----------
// a key goes down and springs back up
function tap(k: number) {
  if (!reduce.matches) caps[k].animate([
    { transform: 'none' }, { transform: 'translateY(2px) scale(.94)', offset: .25 }, { transform: 'none' },
  ], { duration: 180, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}
const press = (k: number) => { tap(k); sound(k); };

// the whole name, one down-strum: every string scheduled on the audio clock, each key tapping as its string sounds
let taps: number[] = [];
function strum() {
  taps.forEach(clearTimeout);
  caps.forEach((_, k) => sound(k, spots[k] * STRUM));
  taps = caps.map((_, k) => window.setTimeout(() => tap(k), spots[k] * STRUM * 1000));
}

// the speaker beside the name shows whether sound is on, and turns it on (strumming the name, to show it works) or off
const speaker = document.querySelector<HTMLButtonElement>('.speaker')!;
const setOn = (value: boolean) => {
  on = value;
  for (const el of [keys, speaker]) el.setAttribute('aria-pressed', String(on));
  if (on && audio?.state === 'suspended') void audio.resume();
};
speaker.addEventListener('click', () => {
  setOn(!on);
  if (on) strum();
});

caps.forEach((cap, k) => cap.addEventListener('pointerenter', () => press(k)));
keys.addEventListener('pointerdown', e => {
  // a finger: let go of the touch's implicit capture, so dragging across the keys enters each one in turn
  const target = e.target as Element;
  if (e.pointerType === 'touch' && target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId);
});
keys.addEventListener('click', e => {
  setOn(!on);
  const k = caps.indexOf(e.target as HTMLElement);
  if (on && k >= 0) press(k);
});
keys.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  if (e.repeat) return;
  setOn(true);
  strum();
});
