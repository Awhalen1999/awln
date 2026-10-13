// The wheel's sound: a dry "picker" click, rendered once and replayed, the way UI sounds ship.
// Each click is ~1ms of noise ringing three narrow resonances of a small plastic part.
// Heavier variants (item detents, landing) are the same click a little lower and longer.

export type Kind = 'tick' | 'detent' | 'land';

const MODES: [freq: number, q: number, gain: number][] = [[2100, 16, 1], [3900, 12, 0.55], [6400, 9, 0.3]];
const VARIANTS: Record<Kind, { pitch: number; heavier: number }> = {
  tick: { pitch: 1, heavier: 0 },
  detent: { pitch: 0.85, heavier: 0.3 },
  land: { pitch: 0.75, heavier: 0.8 },
};

async function render(sampleRate: number, { pitch, heavier }: { pitch: number; heavier: number }) {
  const length = Math.ceil(sampleRate * 0.04);
  const off = new OfflineAudioContext(1, length, sampleRate);
  const burst = Math.max(1, Math.ceil(sampleRate * 0.0012 * (1 + heavier * 0.5)));
  const noise = off.createBuffer(1, burst, sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < burst; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / burst);

  const src = off.createBufferSource();
  src.buffer = noise;
  const hp = off.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 700;
  hp.connect(off.destination);
  for (const [f, q, g] of MODES) {
    const band = off.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = f * pitch;
    band.Q.value = q;
    const gain = off.createGain();
    gain.gain.value = g;
    src.connect(band).connect(gain).connect(hp);
  }
  src.start(0);

  const buf = await off.startRendering();
  const x = buf.getChannelData(0);
  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < x.length; i++) x[i] /= peak || 1; // unit peak; playback gain sets loudness
  return buf;
}

export function createClick() {
  let ctx: AudioContext | null = null;
  let buffers: Record<Kind, AudioBuffer> | null = null;
  let on = true;
  try { on = localStorage.getItem('sound') !== 'off'; } catch {}

  return {
    get on() { return on; },
    toggle() {
      on = !on;
      try { localStorage.setItem('sound', on ? 'on' : 'off'); } catch {}
      return on;
    },
    // browsers only allow audio after a user gesture: call this from one
    unlock() {
      if (ctx) { if (ctx.state === 'suspended') void ctx.resume(); return; }
      ctx = new AudioContext();
      const rate = ctx.sampleRate;
      void Promise.all((Object.keys(VARIANTS) as Kind[]).map(async k => [k, await render(rate, VARIANTS[k])] as const))
        .then(pairs => { buffers = Object.fromEntries(pairs) as Record<Kind, AudioBuffer>; });
    },
    // returns whether it actually sounded
    play(kind: Kind, volume: number) {
      if (!on || !ctx || ctx.state !== 'running' || !buffers) return false;
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffers[kind];
      gain.gain.value = volume;
      src.connect(gain).connect(ctx.destination);
      src.start();
      return true;
    },
  };
}
