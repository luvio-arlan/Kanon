// Minimal offline DSP toolkit for the KANON score: instruments, drums, convolution reverb, dynamics, WAV.
import { writeFileSync } from "node:fs";

export const SR = 48000;
export const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
export const db = (x) => 10 ** (x / 20);

export function bus(seconds) {
  const n = Math.ceil(seconds * SR);
  return [new Float32Array(n), new Float32Array(n)];
}

// Deterministic PRNG (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const panGains = (p) => {
  const a = ((p + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
};

// ---------------------------------------------------------------- felt piano (additive)
export function piano(out, t0, dur, midi, vel, o = {}) {
  const [L, R] = out;
  const f0 = mtof(midi);
  const s0 = Math.floor(t0 * SR);
  if (s0 >= L.length) return;
  const B = 0.00016 * 2 ** ((midi - 48) / 18);
  const tauBase = 8.5 * 2 ** (-(midi - 36) / 19);
  const rel = o.release ?? 0.14;
  const off = Math.floor((t0 + dur) * SR);
  const tail = Math.floor(rel * 7 * SR);
  const N = Math.max(1, Math.min(22, Math.floor(15500 / f0)));
  const pan = o.pan ?? Math.max(-0.6, Math.min(0.6, (midi - 62) / 46));
  const [gl, gr] = panGains(pan);
  const bright = o.bright ?? 1;
  const end = Math.min(L.length, off + tail, s0 + Math.floor(tauBase * 7 * SR));
  const len = end - s0;
  if (len <= 0) return;
  const amp = vel * 0.22 * (o.gain ?? 1);
  const atk = Math.floor((0.003 + 0.006 * (1 - vel)) * SR);
  const relK = Math.exp(-1 / (rel * SR));
  const r = rng(midi * 7919 + s0);
  for (let n = 1; n <= N; n++) {
    const fn = n * f0 * Math.sqrt(1 + B * n * n);
    if (fn > 17000) break;
    const hammer = Math.abs(Math.sin(Math.PI * n * 0.128)) + 0.08;
    const felt = Math.exp(-(n - 1) * (0.3 - 0.2 * vel) / bright);
    const board = 1 / Math.sqrt(1 + (120 / fn) ** 2); // soundboard radiates weakly below ~120 Hz
    const a = (amp * hammer * felt * board) / n ** 0.85;
    if (a < 1e-6) continue;
    const tau = tauBase / (1 + 0.42 * (n - 1));
    const kSlow = Math.exp(-1 / (tau * SR));
    const kFast = Math.exp(-1 / (tau * 0.16 * SR));
    for (let str = -1; str <= 1; str += 2) {
      const f = fn * (1 + str * 0.00021 * (1 + 0.3 * r()));
      const w = (2 * Math.PI * f) / SR;
      const c = Math.cos(w);
      const s = Math.sin(w);
      const ph = r() * Math.PI * 2;
      let x = Math.cos(ph);
      let y = Math.sin(ph);
      let eS = 0.42;
      let eF = 0.58;
      let eR = 1;
      const sg = str < 0 ? 0.9 : 1.1;
      const gL = gl * sg * 0.5;
      const gR = gr * (2 - sg) * 0.5;
      for (let i = 0; i < len; i++) {
        const nx = x * c - y * s;
        y = x * s + y * c;
        x = nx;
        eS *= kSlow;
        eF *= kFast;
        const k = s0 + i;
        if (k >= off) eR *= relK;
        let env = (eS + eF) * eR;
        if (i < atk) env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / atk);
        const v = y * env * a;
        L[k] += v * gL;
        R[k] += v * gR;
        if ((i & 1023) === 0) {
          const m = 1 / Math.hypot(x, y);
          x *= m;
          y *= m;
          if (env < 2e-6) break;
        }
      }
    }
  }
  // felt hammer: a breath of filtered noise
  const hn = Math.floor(0.018 * SR);
  let lp = 0;
  const kl = Math.exp((-2 * Math.PI * (900 + 2600 * vel)) / SR);
  for (let i = 0; i < hn && s0 + i < L.length; i++) {
    lp = lp * kl + (r() * 2 - 1) * (1 - kl);
    const v = lp * Math.exp(-i / (0.004 * SR)) * amp * 0.5 * vel;
    L[s0 + i] += v * gl;
    R[s0 + i] += v * gr;
  }
}

// ---------------------------------------------------------------- glass bell (inharmonic additive)
export function bell(out, t0, midi, vel, o = {}) {
  const [L, R] = out;
  const f0 = mtof(midi);
  const s0 = Math.floor(t0 * SR);
  const ratios = [1, 2.756, 5.404, 8.933];
  const amps = [1, 0.24, 0.07, 0.022];
  const taus = [1.25, 0.55, 0.24, 0.11].map((x) => x * (o.decay ?? 1));
  const pan = o.pan ?? 0.15;
  const [gl, gr] = panGains(pan);
  const r = rng(s0 + midi);
  for (let p = 0; p < ratios.length; p++) {
    const f = f0 * ratios[p];
    if (f > 18000) continue;
    for (const det of [-1, 1]) {
      const w = (2 * Math.PI * f * (1 + det * 0.0009)) / SR;
      const n = Math.min(L.length - s0, Math.floor(taus[p] * 7 * SR));
      const k = Math.exp(-1 / (taus[p] * SR));
      let e = vel * 0.12 * amps[p] * 0.5;
      const ph = r() * 6.28;
      const atk = Math.floor(0.002 * SR);
      for (let i = 0; i < n; i++) {
        e *= k;
        const a = i < atk ? i / atk : 1;
        const v = Math.sin(ph + w * i) * e * a;
        L[s0 + i] += v * gl * (det < 0 ? 1.1 : 0.9);
        R[s0 + i] += v * gr * (det < 0 ? 0.9 : 1.1);
      }
    }
  }
}

// ---------------------------------------------------------------- filtered-noise gesture (swipe, pen)
export function noiseGesture(out, t0, dur, o = {}) {
  const [L, R] = out;
  const s0 = Math.floor(t0 * SR);
  const n = Math.floor(dur * SR);
  const r = rng(s0 ^ 0x2c1b);
  const svf = svfState();
  const [gl, gr] = panGains(o.pan ?? 0);
  for (let i = 0; i < n && s0 + i < L.length; i++) {
    const u = i / n;
    const env = (o.env ? o.env(u) : Math.sin(Math.PI * u)) * (o.amp ?? 0.05);
    const fc = o.freq ? o.freq(u) : 2500;
    const v = svfTick(svf, r() * 2 - 1, fc, o.q ?? 1.2).bp * env;
    L[s0 + i] += v * gl;
    R[s0 + i] += v * gr;
  }
}

// ---------------------------------------------------------------- state-variable filter (TPT)
export function svfState() {
  return { ic1: 0, ic2: 0 };
}
export function svfTick(st, x, fc, q = 0.707) {
  const g = Math.tan((Math.PI * Math.min(fc, SR * 0.45)) / SR);
  const k = 1 / q;
  const a1 = 1 / (1 + g * (g + k));
  const a2 = g * a1;
  const a3 = g * a2;
  const v3 = x - st.ic2;
  const v1 = a1 * st.ic1 + a2 * v3;
  const v2 = st.ic2 + a2 * st.ic1 + a3 * v3;
  st.ic1 = 2 * v1 - st.ic1;
  st.ic2 = 2 * v2 - st.ic2;
  return { lp: v2, bp: v1, hp: x - k * v1 - v2 };
}

// ---------------------------------------------------------------- bowed ensemble voice (PolyBLEP saws)
const blep = (t, dt) => {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
};

// notes: [{t0, t1, midi}] legato line; gain(t) → linear dynamics; o: {detune, voices, bright, pan, vib}
export function strings(out, notes, gain, o = {}) {
  const [L, R] = out;
  if (!notes.length) return;
  const sStart = Math.max(0, Math.floor(notes[0].t0 * SR));
  const sEnd = Math.min(L.length, Math.floor((notes[notes.length - 1].t1 + (o.release ?? 1.6)) * SR));
  const V = o.voices ?? 6;
  const det = [];
  for (let v = 0; v < V; v++) det.push((((v / (V - 1)) * 2 - 1) * (o.detune ?? 11)) / 1200);
  const phase = det.map((_, v) => rng(v * 31 + (o.seed ?? 1))());
  const pans = det.map((_, v) => ((v / (V - 1)) * 2 - 1) * (o.width ?? 0.7) + (o.pan ?? 0));
  const gls = pans.map((p) => panGains(Math.max(-1, Math.min(1, p))));
  const f1 = svfState();
  const f2 = svfState();
  let ni = 0;
  let freq = mtof(notes[0].midi);
  let env = 0;
  const glide = Math.exp(-1 / (0.07 * SR));
  const atkK = Math.exp(-1 / ((o.attack ?? 0.35) * SR));
  const relK = Math.exp(-1 / ((o.release ?? 1.6) * 0.3 * SR));
  const vibRate = o.vibRate ?? 5.1;
  for (let s = sStart; s < sEnd; s++) {
    const t = s / SR;
    while (ni < notes.length - 1 && t >= notes[ni + 1].t0) ni++;
    const nt = notes[ni];
    const on = t >= nt.t0 && t < nt.t1;
    const target = mtof(nt.midi);
    freq = target + (freq - target) * glide;
    const goal = on ? gain(t) : 0;
    env = goal > env ? goal + (env - goal) * atkK : goal + (env - goal) * relK;
    if (env < 1e-7 && !on) continue;
    const vib = 1 + (o.vib ?? 0.0035) * Math.sin(2 * Math.PI * vibRate * t + ni);
    let l = 0;
    let r = 0;
    for (let v = 0; v < V; v++) {
      const dt = (freq * vib * (1 + det[v])) / SR;
      let p = phase[v] + dt;
      if (p >= 1) p -= 1;
      phase[v] = p;
      const saw = 2 * p - 1 - blep(p, dt);
      l += saw * gls[v][0];
      r += saw * gls[v][1];
    }
    const fc = Math.min(11000, freq * (o.bright ?? 3.2) + 1100);
    const m = (l + r) * 0.5;
    const side = (l - r) * 0.5;
    const yl = svfTick(f1, m + side, fc, 0.6).lp;
    const yr = svfTick(f2, m - side, fc, 0.6).lp;
    const g = (env * (o.level ?? 0.06)) / V;
    L[s] += yl * g;
    R[s] += yr * g;
  }
}

// ---------------------------------------------------------------- one-shot voice: fn(t, i) → sample
export function shot(out, t0, dur, pan, fn) {
  const [L, R] = out;
  const s0 = Math.floor(t0 * SR);
  const n = Math.floor(dur * SR);
  const [gl, gr] = panGains(pan);
  const fade = Math.floor(0.004 * SR);
  for (let i = 0; i < n && s0 + i < L.length; i++) {
    if (s0 + i < 0) continue;
    const v = fn(i / SR, i) * Math.min(1, (n - i) / fade);
    L[s0 + i] += v * gl;
    R[s0 + i] += v * gr;
  }
}

// ---------------------------------------------------------------- drums
export function kick(out, t0, vel = 1) {
  let ph = 0;
  shot(out, t0, 0.34, 0, (t) => {
    ph += (2 * Math.PI * (47 + 95 * Math.exp(-t / 0.018) + 210 * Math.exp(-t / 0.0035))) / SR;
    return Math.tanh(Math.sin(ph) * 1.7) * Math.exp(-t / 0.105) * Math.min(1, t / 0.0008) * vel;
  });
}
export function clap(out, t0, vel = 1, pan = 0) {
  const r = rng(Math.floor(t0 * 9973) + 5);
  const f = svfState();
  const g = svfState();
  shot(out, t0 - 0.018, 0.26, pan, (t) => {
    let e = 0;
    for (const at of [0, 0.009, 0.018]) if (t >= at) e = Math.max(e, Math.exp(-(t - at) / 0.0055));
    if (t >= 0.018) e = Math.max(e, 0.62 * Math.exp(-(t - 0.018) / 0.062));
    const x = r() * 2 - 1;
    return (svfTick(f, x, 1250, 1.5).bp * 1.1 + svfTick(g, x, 2900, 0.8).bp * 0.45) * e * vel;
  });
}
export function snap(out, t0, vel = 1, pan = 0) {
  const r = rng(Math.floor(t0 * 7919) + 3);
  const f = svfState();
  shot(out, t0, 0.12, pan, (t) => svfTick(f, r() * 2 - 1, 2350, 5).bp * (Math.exp(-t / 0.004) + 0.35 * Math.exp(-t / 0.022)) * vel);
}
export function hat(out, t0, vel = 1, decay = 0.03, pan = 0.2) {
  const r = rng(Math.floor(t0 * 6271) + 9);
  const f = svfState();
  shot(out, t0, decay * 5, pan, (t) => svfTick(f, r() * 2 - 1, 8200, 0.8).hp * Math.exp(-t / decay) * vel);
}
export function shaker(out, t0, vel = 1, pan = -0.25) {
  const r = rng(Math.floor(t0 * 5381) + 1);
  const f = svfState();
  shot(out, t0 - 0.012, 0.09, pan, (t) => svfTick(f, r() * 2 - 1, 6400, 1.1).bp * Math.min(1, t / 0.014) * Math.exp(-Math.max(0, t - 0.014) / 0.019) * vel);
}
export function snare(out, t0, vel = 1) {
  const r = rng(Math.floor(t0 * 4871) + 2);
  const f = svfState();
  shot(out, t0, 0.2, 0, (t) => (svfTick(f, r() * 2 - 1, 3400, 0.7).bp * Math.exp(-t / 0.055) + 0.7 * Math.sin(2 * Math.PI * (185 + 60 * Math.exp(-t / 0.012)) * t) * Math.exp(-t / 0.045)) * vel);
}
export function tom(out, t0, midi, vel = 1, pan = 0) {
  let ph = 0;
  shot(out, t0, 0.4, pan, (t) => { ph += (2 * Math.PI * mtof(midi) * (1 + 0.6 * Math.exp(-t / 0.03))) / SR; return Math.sin(ph) * Math.exp(-t / 0.12) * vel; });
}

// ---------------------------------------------------------------- tuned plucks
export function marimba(out, t0, midi, vel = 1, pan = 0) {
  const f0 = mtof(midi);
  const parts = [[1, 1, 0.34], [3.93, 0.32, 0.075], [9.4, 0.1, 0.022]];
  const k = 2 ** (-(midi - 72) / 30);
  const r = rng(midi + Math.floor(t0 * 1000));
  shot(out, t0, 1.5 * k, pan, (t) => {
    let v = (r() * 2 - 1) * 0.12 * Math.exp(-t / 0.0025);
    for (const [ratio, a, tau] of parts) if (f0 * ratio < 16000) v += a * Math.sin(2 * Math.PI * f0 * ratio * t) * Math.exp(-t / (tau * k));
    return v * Math.min(1, t / 0.0012) * vel;
  });
}
// Karplus–Strong string; mute 0 rings, 1 is a tight funk chop.
export function guitar(out, t0, midi, vel = 1, mute = 0.5, pan = 0) {
  const period = SR / mtof(midi) - 0.5;
  const n = Math.floor(period);
  const frac = period - n;
  const line = new Float32Array(n + 2);
  const r = rng(midi * 131 + Math.floor(t0 * 800));
  let lp = 0;
  for (let i = 0; i < n; i++) { lp += ((r() * 2 - 1) - lp) * 0.62; line[i] = lp; }
  for (let i = n - 1; i > 0; i--) line[i] -= line[(i + Math.floor(n * 0.82)) % n] * 0.7;
  const loss = 0.9985 - mute * 0.022;
  let p = 0;
  let last = 0;
  shot(out, t0, 1.6 - mute * 1.35, pan, () => {
    const a = line[p % n];
    const b = line[(p + 1) % n];
    const x = a + (b - a) * frac;
    const y = (x * 0.56 + last * 0.44) * loss;
    last = x;
    line[p % n] = y;
    p++;
    return a * vel;
  });
}
export function bass(out, t0, dur, midi, vel = 1) {
  const f = mtof(midi);
  const s = svfState();
  let p = 0;
  let sub = 0;
  shot(out, t0, dur + 0.05, 0, (t) => {
    const dt = f / SR;
    p = (p + dt) % 1;
    sub += 2 * Math.PI * dt;
    const saw = 2 * p - 1 - blep(p, dt);
    const env = Math.min(1, t / 0.003) * (t < dur ? Math.exp(-t / 0.55) : Math.exp(-dur / 0.55) * Math.exp(-(t - dur) / 0.012));
    const x = svfTick(s, saw, 190 + 1700 * vel * Math.exp(-t / 0.07), 1.5).lp;
    return Math.tanh((x * 0.75 + Math.sin(sub) * 0.7) * 1.3) * env * vel;
  });
}
// notes: [{ t, dur, midi, vel }], one breath with little scoops into each note
export function whistle(out, notes, pan = 0) {
  const r = rng(41);
  const breath = svfState();
  let freq = mtof(notes[0].midi);
  let ph = 0;
  let env = 0;
  let i = 0;
  const from = notes[0].t;
  const end = notes.at(-1).t + notes.at(-1).dur + 0.2;
  shot(out, from, end - from, pan, (u) => {
    const t = from + u;
    while (i < notes.length - 1 && t >= notes[i + 1].t) i++;
    const n = notes[i];
    const age = t - n.t;
    const on = age < n.dur;
    freq += (mtof(n.midi) * (1 - 0.035 * Math.exp(-age / 0.03)) - freq) * 0.0022;
    env += ((on ? n.vel * (0.8 + 0.2 * Math.exp(-age / 0.15)) : 0) - env) * (on ? 0.0016 : 0.0009);
    const vib = 1 + 0.006 * Math.min(1, Math.max(0, age - 0.16) / 0.15) * Math.sin(2 * Math.PI * 5.8 * t);
    ph += (2 * Math.PI * freq * vib) / SR;
    return (Math.sin(ph) + 0.07 * Math.sin(2 * ph) + svfTick(breath, r() * 2 - 1, freq * 1.02, 6).bp * 0.16) * env;
  });
}

// ---------------------------------------------------------------- interface sounds
export function blip(out, t0, from, to, dur, vel = 1, pan = 0) {
  let ph = 0;
  shot(out, t0, dur, pan, (t) => { ph += (2 * Math.PI * from * (to / from) ** Math.min(1, t / (dur * 0.55))) / SR; return Math.sin(ph) * Math.min(1, t / 0.002) * Math.exp(-t / (dur * 0.3)) * vel; });
}
export function thock(out, t0, vel = 1, pan = 0) {
  const r = rng(Math.floor(t0 * 3571));
  const f = svfState();
  shot(out, t0, 0.14, pan, (t) => (svfTick(f, r() * 2 - 1, 1500, 1.2).bp * 1.5 * Math.exp(-t / 0.007) + Math.sin(2 * Math.PI * (150 + 90 * Math.exp(-t / 0.01)) * t) * Math.exp(-t / 0.032)) * vel);
}

// ---------------------------------------------------------------- FFT + convolution reverb
function fftInPlace(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

export function convolve(x, h) {
  let N = 1;
  while (N < h.length * 2) N <<= 1;
  N = Math.max(N, 1 << 18);
  const blk = N - h.length + 1;
  const Hr = new Float64Array(N);
  const Hi = new Float64Array(N);
  Hr.set(h);
  fftInPlace(Hr, Hi, false);
  const y = new Float32Array(x.length + h.length);
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  for (let start = 0; start < x.length; start += blk) {
    re.fill(0);
    im.fill(0);
    const seg = x.subarray(start, Math.min(x.length, start + blk));
    let any = false;
    for (let i = 0; i < seg.length; i++) {
      re[i] = seg[i];
      if (seg[i] !== 0) any = true;
    }
    if (!any) continue;
    fftInPlace(re, im, false);
    for (let i = 0; i < N; i++) {
      const a = re[i] * Hr[i] - im[i] * Hi[i];
      im[i] = re[i] * Hi[i] + im[i] * Hr[i];
      re[i] = a;
    }
    fftInPlace(re, im, true);
    const lim = Math.min(N, y.length - start);
    for (let i = 0; i < lim; i++) y[start + i] += re[i];
  }
  return y;
}

// Synthetic hall: decorrelated noise, frequency-dependent decay, early reflections.
export function hallIR(seconds = 3.6, seed = 7) {
  const n = Math.floor(seconds * SR);
  const out = [];
  for (let ch = 0; ch < 2; ch++) {
    const r = rng(seed + ch * 101);
    const ir = new Float32Array(n);
    const pre = Math.floor(0.019 * SR);
    let lp = 0;
    const rt = seconds * 0.78;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / SR;
      const fc = 9000 * Math.exp(-t / 0.75) + 600;
      const k = Math.exp((-2 * Math.PI * fc) / SR);
      lp = lp * k + (r() * 2 - 1) * (1 - k);
      const env = 10 ** ((-3 * t) / rt) * Math.min(1, t / 0.012);
      ir[i] = lp * env;
    }
    for (let e = 0; e < 18; e++) {
      const at = pre + Math.floor((0.004 + r() * 0.07) * SR);
      ir[at] += (r() < 0.5 ? -1 : 1) * (0.5 - e * 0.02) * 0.6;
    }
    let energy = 0;
    for (let i = 0; i < n; i++) energy += ir[i] * ir[i];
    const g = 1 / Math.sqrt(energy);
    for (let i = 0; i < n; i++) ir[i] *= g;
    out.push(ir);
  }
  return out;
}

// ---------------------------------------------------------------- biquad EQ (RBJ)
export function biquad(x, type, f, q = 0.707, gainDb = 0) {
  const A = 10 ** (gainDb / 40);
  const w = (2 * Math.PI * f) / SR;
  const cs = Math.cos(w);
  const sn = Math.sin(w);
  const al = sn / (2 * q);
  let b0;
  let b1;
  let b2;
  let a0;
  let a1;
  let a2;
  if (type === "hp") {
    b0 = (1 + cs) / 2;
    b1 = -(1 + cs);
    b2 = (1 + cs) / 2;
    a0 = 1 + al;
    a1 = -2 * cs;
    a2 = 1 - al;
  } else if (type === "lp") {
    b0 = (1 - cs) / 2;
    b1 = 1 - cs;
    b2 = (1 - cs) / 2;
    a0 = 1 + al;
    a1 = -2 * cs;
    a2 = 1 - al;
  } else if (type === "peak") {
    b0 = 1 + al * A;
    b1 = -2 * cs;
    b2 = 1 - al * A;
    a0 = 1 + al / A;
    a1 = -2 * cs;
    a2 = 1 - al / A;
  } else {
    // high shelf
    const sq = 2 * Math.sqrt(A) * al;
    b0 = A * (A + 1 + (A - 1) * cs + sq);
    b1 = -2 * A * (A - 1 + (A + 1) * cs);
    b2 = A * (A + 1 + (A - 1) * cs - sq);
    a0 = A + 1 - (A - 1) * cs + sq;
    a1 = 2 * (A - 1 - (A + 1) * cs);
    a2 = A + 1 - (A - 1) * cs - sq;
  }
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const x0 = x[i];
    const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    x[i] = y0;
  }
}

// ---------------------------------------------------------------- dynamics
export function glue(L, R, thresholdDb = -20, ratio = 2, attack = 0.03, release = 0.35) {
  const ka = Math.exp(-1 / (attack * SR));
  const kr = Math.exp(-1 / (release * SR));
  let env = 0;
  const th = db(thresholdDb);
  for (let i = 0; i < L.length; i++) {
    const x = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    env = x > env ? x + (env - x) * ka : x + (env - x) * kr;
    let g = 1;
    if (env > th) g = (th * (env / th) ** (1 / ratio)) / env;
    L[i] *= g;
    R[i] *= g;
  }
}

export function limit(L, R, ceilingDb = -1, look = 0.005, release = 0.12) {
  const n = L.length;
  const la = Math.max(1, Math.floor(look * SR));
  const ceil = db(ceilingDb);
  const need = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    need[i] = p > ceil ? ceil / p : 1;
  }
  // sliding-window minimum of the required gain over [i, i + la] (monotonic deque, backwards)
  const tgt = new Float32Array(n);
  const dq = new Int32Array(n);
  let h = 0;
  let t = 0;
  for (let i = n - 1; i >= 0; i--) {
    while (t > h && need[dq[t - 1]] >= need[i]) t--;
    dq[t++] = i;
    while (dq[h] > i + la) h++;
    tgt[i] = need[dq[h]];
  }
  const ka = Math.exp(-1 / (la / 5));
  const kr = Math.exp(-1 / (release * SR));
  let g = 1;
  for (let i = 0; i < n; i++) {
    const x = tgt[i];
    g = x < g ? x + (g - x) * ka : x + (g - x) * kr;
    L[i] = Math.max(-ceil, Math.min(ceil, L[i] * g));
    R[i] = Math.max(-ceil, Math.min(ceil, R[i] * g));
  }
}

// ---------------------------------------------------------------- WAV (24-bit PCM)
export function writeWav(path, L, R) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 6);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 6, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 6, 28);
  buf.writeUInt16LE(6, 32);
  buf.writeUInt16LE(24, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 6, 40);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (const ch of [L, R]) {
      const v = Math.max(-1, Math.min(1, ch[i]));
      buf.writeIntLE(Math.round(v * 8388607), o, 3);
      o += 3;
    }
  }
  writeFileSync(path, buf);
}
