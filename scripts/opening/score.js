// Opening soundtrack for door-opening-v4 (7.6 s picture + ring-out). Stereo 48 kHz.
window.renderScore = async (LEN = 11) => {
  const R = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(R * LEN), R);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const N = (m) => 440 * Math.pow(2, (m - 69) / 12);

  // master: dry + big hall → glue compressor → out
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.02; comp.release.value = 0.3;
  comp.connect(ctx.destination);
  const dry = ctx.createGain(); dry.gain.value = 1; dry.connect(comp);
  const verb = ctx.createConvolver();
  const IRL = 4.2, ir = ctx.createBuffer(2, R * IRL, R);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c); let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const x = i / R;
      lp += (rnd() * 2 - 1 - lp) * (0.5 * Math.exp(-x * 0.9) + 0.06); // darker as it decays
      d[i] = lp * Math.exp(-x * 1.55) * (x < 0.02 ? x / 0.02 : 1);
    }
  }
  verb.buffer = ir;
  const wet = ctx.createGain(); wet.gain.value = 0.55; verb.connect(wet); wet.connect(comp);

  // a voice goes to a panner, then dry and reverb sends
  function out(node, pan = 0, send = 0.35, t) {
    const p = ctx.createStereoPanner();
    if (Array.isArray(pan)) { p.pan.setValueAtTime(pan[0], t); p.pan.linearRampToValueAtTime(pan[1], t + pan[2]); }
    else p.pan.value = pan;
    node.connect(p); p.connect(dry);
    const s = ctx.createGain(); s.gain.value = send; p.connect(s); s.connect(verb);
  }
  // env: [[time, level], ...] absolute times, linear ramps
  function envGain(env) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, 0);
    for (const [t, v] of env) g.gain.linearRampToValueAtTime(v, t);
    return g;
  }
  function osc(o) { // f, type, env, pan, send, detune, lp, lpEnv, vib
    const t0 = o.env[0][0], t1 = o.env[o.env.length - 1][0];
    const s = ctx.createOscillator(); s.type = o.type || "sine";
    if (o.fEnv) { s.frequency.setValueAtTime(o.fEnv[0][1], o.fEnv[0][0]); for (const [t, f] of o.fEnv.slice(1)) s.frequency.exponentialRampToValueAtTime(f, t); }
    else s.frequency.value = o.f;
    if (o.detune) s.detune.value = o.detune;
    if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(s.detune); l.start(t0); l.stop(t1 + 0.1); }
    let last = s;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.Q.value = o.q || 0.7; f.frequency.setValueAtTime(o.lp, t0); if (o.lpEnv) for (const [t, v] of o.lpEnv) f.frequency.exponentialRampToValueAtTime(v, t); s.connect(f); last = f; }
    if (o.formants) { const m = ctx.createGain(); m.gain.value = 1; for (const [ff, gq, gv] of o.formants) { const b = ctx.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = ff; b.Q.value = gq; const bg = ctx.createGain(); bg.gain.value = gv; last.connect(b); b.connect(bg); bg.connect(m); } last = m; }
    const g = envGain(o.env); last.connect(g); out(g, o.pan || 0, o.send ?? 0.35, t0);
    s.start(t0); s.stop(t1 + 0.1);
  }
  let noiseBuf;
  function noise(o) { // env, ft, f, fEnv, q, pan, send
    if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, R * LEN, R); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }
    const t0 = o.env[0][0], t1 = o.env[o.env.length - 1][0];
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = o.ft || "bandpass"; f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f, t0); if (o.fEnv) for (const [t, v] of o.fEnv) f.frequency.exponentialRampToValueAtTime(v, t);
    let last = f; s.connect(f);
    if (o.ft2) { const f2 = ctx.createBiquadFilter(); f2.type = o.ft2; f2.frequency.value = o.f2; f.connect(f2); last = f2; }
    const g = envGain(o.env); last.connect(g); out(g, o.pan || 0, o.send ?? 0.3, t0);
    s.start(t0, rnd() * 2); s.stop(t1 + 0.1);
  }
  const ens = (o, n = 3, spread = 9) => { for (let i = 0; i < n; i++) osc({ ...o, detune: (i - (n - 1) / 2) * spread, pan: ((i / Math.max(1, n - 1)) - 0.5) * (o.width ?? 0.8), env: o.env.map(([t, v]) => [t, v / n]) }); };


  // Palette kept apart from the game's own sounds (brass, timpani, cymbal, celesta, high bells, harp):
  // a music box, sleigh bells, low strings, a choir and one deep church bell.
  // The motif is Shchedryk (Carol of the Bells, Leontovych 1914), which the BGM list doesn't have.
  function musicBox(t, m, v = 0.16, pan = 0) {
    const f = N(m);
    osc({ f, env: [[t, 0], [t + 0.003, v], [t + 0.25, v * 0.45], [t + 1.6, 0.0001]], pan, send: 0.55 });
    osc({ f: f * 2.0, env: [[t, 0], [t + 0.002, v * 0.18], [t + 0.5, 0.0001]], pan, send: 0.55 });
    osc({ f: f * 5.93, env: [[t, 0], [t + 0.001, v * 0.12], [t + 0.09, 0.0001]], pan, send: 0.5 });
    noise({ ft: "highpass", f: 6000, env: [[t, 0], [t + 0.001, v * 0.1], [t + 0.02, 0.0001]], pan, send: 0.2 });
  }
  function jingle(t, v = 0.05, pan = 0) { // one shake of a strap of sleigh bells
    for (let i = 0; i < 7; i++) {
      const tt = t + rnd() * 0.07, base = 2600 + rnd() * 2600, p = pan + (rnd() - 0.5) * 0.5;
      for (const r of [1, 1.47, 2.09]) osc({ f: base * r, env: [[tt, 0], [tt + 0.002, v / (r * 1.5)], [tt + 0.12 + rnd() * 0.12, 0.0001]], pan: p, send: 0.35 });
    }
    noise({ ft: "bandpass", f: 8500, q: 1.2, env: [[t, 0], [t + 0.005, v * 0.9], [t + 0.16, 0.0001]], pan, send: 0.3 });
  }
  function churchBell(t, m, v = 0.3) { // hum, prime, minor third, fifth, nominal: the minor-third ring of a real bell
    const f = N(m);
    for (const [r, a, d] of [[0.5, 0.9, 7], [1, 0.7, 5], [1.19, 0.5, 4], [1.5, 0.32, 3], [2, 0.45, 2.6], [2.52, 0.2, 1.6], [3.0, 0.14, 1.2], [4.2, 0.08, 0.7]])
      osc({ f: f * r * (1 + (rnd() - 0.5) * 0.002), env: [[t, 0], [t + 0.004, v * a], [t + d, 0.0001]], send: 0.6 });
    noise({ ft: "bandpass", f: f * 6, q: 2, env: [[t, 0], [t + 0.002, v * 0.3], [t + 0.05, 0.0001]], send: 0.4 });
  }
  function strings(t0, t1, notes, v, lp = 700, lpTo) {
    for (const m of notes) ens({ f: N(m), type: "sawtooth", lp, lpEnv: lpTo ? [[t1, lpTo]] : undefined, vib: [4.8, 7], env: [[t0, 0], [t0 + 0.6, v], [t1 - 0.15, v], [t1, 0.0001]], send: 0.55 }, 3, 10);
  }
  function choir(t0, t1, notes, v, vowel = [[730, 8, 1], [1090, 10, 0.5], [2440, 12, 0.22]]) {
    notes.forEach((m, i) => ens({ f: N(m), type: "sawtooth", formants: vowel, vib: [5.2, 14], env: [[t0, 0], [t0 + 0.7, v], [t1 - 0.3, v], [t1, 0.0001]], send: 0.85, width: 0.7, pan: (i - (notes.length - 1) / 2) * 0.3 }, 3, 12));
  }
  const OO = [[330, 8, 1], [800, 10, 0.35], [2300, 12, 0.12]];

  // Shchedryk's four notes (B♭ A B♭ G), one bar = 0.9 s; bar lines fall on the cuts (3.6 = the cabin)
  const BAR = 0.9, MOTIF = [[0, 0], [2 / 6, -1], [3 / 6, 0], [4 / 6, -3]]; // offsets in bars, semitones from B♭
  function motif(t, top, v, pan = 0, len = BAR) { for (const [o, d] of MOTIF) musicBox(t + o * len, top + d, v, pan); }

  // ---------- 0 – 3.6 s: cold forest, G minor ----------
  osc({ f: N(31), env: [[0, 0], [1.4, 0.3], [3.4, 0.38], [3.7, 0.0001]], send: 0.05 });           // sub on G
  strings(0, 3.75, [43, 50], 0.12, 360, 900);                                                         // cellos G2 D3
  strings(1.8, 3.75, [55, 58], 0.06, 600, 1200);                                                      // violas join
  noise({ f: 220, q: 0.7, fEnv: [[1.6, 320], [3.2, 180], [4.5, 260]], env: [[0, 0], [1.0, 0.12], [3.6, 0.15], [4.8, 0.05], [7.2, 0.0001]], pan: [-0.6, 0.5, 6], send: 0.2 });
  for (let b = 0; b < 4; b++) motif(b * BAR + 0.02, 70, 0.11 + b * 0.025, b % 2 ? 0.25 : -0.25);     // B♭4 motif, growing
  for (let b = 2; b < 4; b++) motif(b * BAR + 0.02, 74 + (b === 3 ? 0 : 0), 0.07, 0.4);             // a third above joins
  choir(1.8, 3.8, [62, 67], 0.07, OO);                                                                // distant "oo"

  // tree passes: a low whoosh and powder snow falling off the branch
  // camera swinging round a tree: a low, heavy rush of air (body around 80–350 Hz), a little powder on top
  function pass(t, from, to, big = 1) {
    noise({ f: 170, q: 0.7, fEnv: [[t, 380], [t + 0.6, 110]], env: [[t - 0.55, 0], [t - 0.02, 0.62 * big], [t + 0.7, 0.0001]], pan: [from, to, 1.0], send: 0.2 });
    noise({ ft: "lowpass", f: 120, q: 0.6, fEnv: [[t, 170], [t + 0.6, 80]], env: [[t - 0.4, 0], [t, 0.75 * big], [t + 0.65, 0.0001]], pan: [from * 0.5, to * 0.5, 0.9], send: 0.1 });
    noise({ ft: "lowpass", f: 900, q: 0.5, fEnv: [[t, 650]], env: [[t - 0.3, 0], [t, 0.1 * big], [t + 0.4, 0.0001]], pan: [from, to, 0.7], send: 0.2 });
    noise({ ft: "bandpass", f: 2200, q: 0.6, fEnv: [[t + 0.7, 1200]], env: [[t, 0], [t + 0.08, 0.025 * big], [t + 0.75, 0.0001]], pan: to, send: 0.5 }); // powder
  }
  pass(1.05, 0.2, 0.95);
  pass(2.5, -0.2, -0.95);
  pass(3.55, 0.3, -0.9, 1.2);

  // ---------- 3.6 – 5.4 s: the cabin. E♭ major, sleigh bells, the choir opens ----------
  churchBell(3.6, 43, 0.26);                                                                          // a deep toll, G2
  osc({ fEnv: [[3.6, 55], [4.3, 40]], env: [[3.6, 0], [3.61, 0.45], [5, 0.0001]], send: 0.3 });     // body
  strings(3.6, 5.8, [39, 46, 55, 58, 63], 0.1, 900, 1700);                                            // E♭ major, low and wide
  choir(3.65, 5.9, [63, 67, 70, 75], 0.085);                                                          // "ahh"
  for (let b = 0; b < 2; b++) { motif(3.6 + b * BAR + 0.02, 82, 0.13, -0.3); motif(3.6 + b * BAR + 0.02, 70, 0.1, 0.3); }
  for (let i = 0; i < 12; i++) jingle(3.75 + i * 0.15, 0.03 + (i % 2 ? 0 : 0.015), (i % 2 ? 0.5 : -0.5));

  // ---------- 5.4 – 7.45 s: rush to the door ----------
  // the motif runs twice as fast and climbs; strings tremolo and the choir rise on D (the dominant)
  let t = 5.4, len = BAR / 2, top = 70;
  while (t < 7.38) { motif(t, top, 0.12, top % 2 ? 0.35 : -0.35, len); t += len; len *= 0.93; if (t > 6.4) top = 82; }
  for (let i = 0; t = 5.4 + i * 0.075, t < 7.42; i++) jingle(t, 0.022 + 0.035 * ((t - 5.4) / 2), i % 2 ? 0.45 : -0.45);
  for (const m of [38, 50, 57, 62, 66]) ens({ f: N(m), type: "sawtooth", lp: 600, lpEnv: [[7.42, 3200]], vib: [11, 18], env: [[5.4, 0.02], [7.42, 0.22], [7.47, 0.0001]], send: 0.45 }, 3, 9);
  choir(5.45, 7.48, [62, 66, 69, 74], 0.11);
  osc({ f: N(26), env: [[5.4, 0], [7.42, 0.38], [7.47, 0.0001]], send: 0.05 });
  noise({ f: 300, q: 1.3, fEnv: [[7.42, 5000]], env: [[5.8, 0], [7.42, 0.16], [7.47, 0.0001]], send: 0.4 });   // air rushing past

  // ---------- 7.45 s: into the light. G major (minor turned major), the bell, the choir ----------
  const H = 7.45;
  churchBell(H, 43, 0.42);
  churchBell(H + 0.02, 55, 0.18);
  osc({ fEnv: [[H, 66], [H + 0.9, 30]], env: [[H, 0], [H + 0.005, 0.85], [H + 2.6, 0.0001]], send: 0.25 });
  noise({ ft: "lowpass", f: 380, q: 0.5, env: [[H, 0], [H + 0.004, 0.45], [H + 0.8, 0.0001]], send: 0.6 });
  strings(H, LEN - 0.05, [31, 43, 50, 59, 62, 67], 0.11, 2200, 600);
  choir(H, LEN - 0.1, [67, 71, 74, 79, 83], 0.09);
  [79, 83, 86, 91, 95].forEach((m, i) => musicBox(H + 0.05 + i * 0.09, m, 0.12, (i - 2) * 0.3));
  for (let i = 0; i < 6; i++) jingle(H + i * 0.11, 0.05 * (1 - i / 7), i % 2 ? 0.4 : -0.4);

  const buf = await ctx.startRendering();
  // 16-bit stereo WAV
  const L = buf.getChannelData(0), Rr = buf.getChannelData(1), n = L.length;
  const ab = new ArrayBuffer(44 + n * 4), v = new DataView(ab);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 4, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, R, true); v.setUint32(28, R * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { v.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); v.setInt16(46 + i * 4, Math.max(-1, Math.min(1, Rr[i])) * 32767, true); }
  let s = ""; const u = new Uint8Array(ab);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
};
