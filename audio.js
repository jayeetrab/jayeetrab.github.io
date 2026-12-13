// Generative ambient score, built live with the Web Audio API (no audio files).
// Six soft piano notes, each repeating on its own slow cycle (17 to 37 seconds),
// so they drift in and out of phase and the music never repeats exactly.
// Under them: a quiet low drone and a faint wash of evening air.
let ctx, master, bus, verb;
let on = false;

const midi = (m) => 440 * 2 ** ((m - 69) / 12);

export const sound = {
  get on() { return on; },

  start() {
    if (ctx) { ctx.resume(); return; }
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = 0;
    const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.frequency.value = 4800;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -24; comp.ratio.value = 2.5;
    master.connect(tone).connect(comp).connect(ctx.destination);

    verb = ctx.createConvolver();
    verb.buffer = impulse(6.5, 3.2);
    const wet = ctx.createGain(); wet.gain.value = 0.9;
    verb.connect(wet).connect(master);
    bus = ctx.createGain(); bus.gain.value = 0.5;
    bus.connect(master);

    air();
    drone();
    loops();
    this.set(on);
  },

  set(value) {
    on = value;
    if (ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, on ? 1.4 : 0.3);
  },

  // A barely-there tap for small interactions.
  tick() { if (ctx && on) note(midi(86), 0.006, 1.4, 0.5); },
  drop() { this.tick(); },

  // A soft bell for each step of the journey, rising through the chord.
  stage(i) {
    if (!ctx || !on) return;
    const m = [62, 66, 69, 71, 74][i % 5];
    note(midi(m), 0.032, 7, 0.65);
    note(midi(m + 12), 0.01, 5, 0.8);
  },

  // A gentle open chord when you enter.
  bloom() {
    if (!ctx || !on) return;
    [50, 57, 62, 66, 69, 76].forEach((m, k) => setTimeout(() => note(midi(m), 0.024, 9, 0.7), 300 + k * 220));
  },

  swell() {}, charge() {},
};

function impulse(sec, decay) {
  const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}

// A soft, round, piano-like note: a sine with a whisper of its octave.
function note(f, level, decay, wetAmt) {
  const t = ctx.currentTime;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(level, t + 0.035);
  env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
  const a = ctx.createOscillator(); a.type = 'sine'; a.frequency.value = f;
  const b = ctx.createOscillator(); b.type = 'sine'; b.frequency.value = f * 2.002;
  const bg = ctx.createGain(); bg.gain.value = 0.16;
  a.connect(env); b.connect(bg).connect(env);
  const pan = ctx.createStereoPanner(); pan.pan.value = (Math.random() - 0.5) * 0.8;
  env.connect(pan);
  const dry = ctx.createGain(); dry.gain.value = 1 - wetAmt;
  const wet = ctx.createGain(); wet.gain.value = wetAmt;
  pan.connect(dry).connect(bus);
  pan.connect(wet).connect(verb);
  a.start(t); b.start(t); a.stop(t + decay + 0.1); b.stop(t + decay + 0.1);
}

// Each note on its own cycle; the cycles never line up the same way twice.
function loops() {
  [[62, 17.3], [66, 21.1], [69, 24.7], [71, 29.3], [74, 32.9], [78, 37.1]].forEach(([m, period]) => {
    const play = () => {
      if (on) note(midi(m), 0.03, 7.5, 0.72);
      setTimeout(play, period * 1000);
    };
    setTimeout(play, 1500 + Math.random() * period * 1000);
  });
}

// A low, slowly breathing D and A.
function drone() {
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
  const g = ctx.createGain(); g.gain.value = 0.014;
  lp.connect(g); g.connect(bus); g.connect(verb);
  [38, 45, 50].forEach((m, k) => {
    [-3, 3].forEach((cents) => {
      const o = ctx.createOscillator(); o.type = k === 2 ? 'sine' : 'triangle';
      o.frequency.value = midi(m); o.detune.value = cents;
      const og = ctx.createGain(); og.gain.value = k === 2 ? 0.35 : 0.6;
      o.connect(og).connect(lp); o.start();
    });
  });
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.045;
  const depth = ctx.createGain(); depth.gain.value = 0.007;
  lfo.connect(depth).connect(g.gain); lfo.start();
}

// Evening air: very quiet, very low noise that rises and falls.
function air() {
  const len = ctx.sampleRate * 4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
  }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
  const g = ctx.createGain(); g.gain.value = 0.02;
  src.connect(lp).connect(g); g.connect(bus);
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const depth = ctx.createGain(); depth.gain.value = 0.012;
  lfo.connect(depth).connect(g.gain); lfo.start();
  src.start();
}
