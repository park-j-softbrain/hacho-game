// Sound effects made here rather than found: run in a browser page by make-sfx.mjs,
// which renders each one offline and turns it into public/sfx/<name>.mp3.
// The same code was auditioned on the sound mock before these were chosen.
// render(name) resolves to a mono 44.1 kHz WAV, base64-encoded.
(() => {
  const RATE = 44100;
  let ctx;
  let seed = 1; // noise and scattered notes come from this, so every render is the same
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const N = (m) => 440 * Math.pow(2, (m - 69) / 12); // MIDI note → Hz

  function tone(o) {
    const t = o.t || 0;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur));
    if (o.vib) {
      const l = ctx.createOscillator();
      const lg = ctx.createGain();
      l.frequency.value = o.vib;
      lg.gain.value = o.vibDepth || 15;
      l.connect(lg);
      lg.connect(osc.frequency);
      l.start(t);
      l.stop(t + o.dur + 0.05);
    }
    const a = o.a || 0.005;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.vol || 0.3, t + a);
    if (o.hold) g.gain.setValueAtTime(o.vol || 0.3, t + a + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let last = osc;
    if (o.lp) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(o.lp, t);
      if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + o.dur);
      osc.connect(f);
      last = f;
    }
    last.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  function noise(o) {
    const t = o.t || 0;
    const n = ctx.createBuffer(1, Math.ceil(RATE * (o.dur + 0.05)), RATE);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = n;
    const f = ctx.createBiquadFilter();
    f.type = o.ft || "bandpass";
    f.Q.value = o.q || 1;
    f.frequency.setValueAtTime(o.f || 2000, t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    const g = ctx.createGain();
    const a = o.a || 0.005;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.vol || 0.2, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f);
    f.connect(g);
    g.connect(ctx.destination);
    src.start(t);
    src.stop(t + o.dur + 0.05);
  }

  function marimba(m, t, vol = 0.32) {
    tone({ f: N(m), t, dur: 0.45, vol });
    tone({ f: N(m) * 4, t, dur: 0.07, vol: vol * 0.35 });
    tone({ f: N(m) * 10, t, dur: 0.02, vol: vol * 0.08 });
  }

  function bell(m, t, vol = 0.2, dur = 1.4) {
    tone({ f: N(m), t, dur, vol });
    tone({ f: N(m) * 2.76, t, dur: dur * 0.55, vol: vol * 0.4 });
    tone({ f: N(m) * 5.4, t, dur: dur * 0.3, vol: vol * 0.2 });
  }

  // a brass-like chord: three detuned saws per note through a closing lowpass
  function brass(t, dur, vol, notes) {
    for (const m of notes) for (const d of [1, 1.004, 0.996]) tone({ f: N(m) * d, t, dur, vol, type: "sawtooth", lp: 4200, lp2: 900, a: 0.02, hold: dur * 0.35 });
  }

  // timpani, cymbal and a thump, all at once
  function hit(t) {
    tone({ f: 110, f2: 42, t, dur: 0.9, glide: 0.5, vol: 0.9 });
    noise({ t, dur: 1.8, vol: 0.32, ft: "highpass", f: 3500 });
    noise({ t, dur: 0.12, vol: 0.4, ft: "lowpass", f: 1200 });
  }

  // many short claps, thinning out towards the end
  function applause(t, len) {
    for (let i = 0; i < len * 55; i++) {
      const at = t + rnd() * len;
      const fade = 1 - Math.max(0, (at - t) / len - 0.55) / 0.45;
      noise({ t: at, dur: 0.05, vol: 0.16 * fade * (0.5 + rnd() * 0.5), f: 900 + rnd() * 1800, q: 0.8 });
    }
  }

  function sparkle(t) {
    [84, 88, 91, 96, 100].forEach((m, i) => bell(m, t + i * 0.06, 0.12, 0.9));
    for (let i = 0; i < 14; i++) tone({ f: 2400 + rnd() * 3600, t: t + 0.3 + rnd() * 1.4, dur: 0.16, vol: 0.05 });
  }

  // name → [length in seconds, what to play]
  const SOUNDS = {
    // あそびかた 1 appears: a rising marimba run
    howto_start: [1, () => {
      [72, 76, 79].forEach((m, i) => marimba(m, i * 0.11));
      marimba(84, 0.33, 0.36);
      bell(96, 0.33, 0.06, 0.8);
    }],
    // turning an あそびかた slide: a short swish
    slide: [0.3, () => noise({ f: 700, f2: 4200, dur: 0.2, vol: 0.22, q: 1.4, a: 0.03 })],
    // あそびかた 3 shows its points: two marimba notes
    howto_points: [0.6, () => {
      marimba(84, 0, 0.26);
      marimba(91, 0.09, 0.26);
    }],
    // ここから本番！: a rising swish into a cymbal and a chord
    kickoff: [2.2, () => {
      noise({ f: 300, f2: 6000, dur: 0.75, vol: 0.22, q: 2, a: 0.6 });
      noise({ t: 0.72, dur: 1.3, vol: 0.3, ft: "highpass", f: 4500 });
      [72, 76, 79, 84].forEach((m) => bell(m, 0.72, 0.1, 1.6));
      tone({ f: 110, f2: 50, t: 0.72, dur: 0.5, vol: 0.7 });
    }],
    // ぴったり, first turn: 「ジャ、ジャーン！」, then sparkles and applause
    pittari_a: [3.4, () => {
      hit(0);
      brass(0, 0.18, 0.035, [60, 64, 67, 72]);
      hit(0.24);
      brass(0.24, 1.6, 0.04, [60, 64, 67, 72, 76]);
      sparkle(0.5);
      applause(0.45, 2.6);
    }],
    // ぴったり, second turn: a snare roll into 「ジャーン！」 at PITTARI_B_LEAD (0.9 s), then the same
    pittari_b: [4.1, () => {
      for (let i = 0; i < 26; i++) noise({ t: i * 0.034, dur: 0.05, vol: 0.05 + (0.2 * i) / 26, f: 2600, q: 0.7 });
      hit(0.9);
      brass(0.9, 1.7, 0.042, [60, 64, 67, 72, 76]);
      sparkle(1.15);
      applause(1.1, 2.6);
    }],
    // 途中経過, 巻き返し or 追い上げ: a swish into 「ドン！」 as the name fills the screen, then a
    // marimba patter while the tables fly in (Screen.tsx: name 1.5 s, first table 0.3 s after, 0.11 s apart)
    group_in: [3, () => {
      noise({ f: 500, f2: 5000, dur: 0.22, vol: 0.2, q: 1.4, a: 0.18 });
      tone({ f: 120, f2: 45, t: 0.2, dur: 0.6, glide: 0.35, vol: 0.85 });
      noise({ t: 0.2, dur: 0.1, vol: 0.35, ft: "lowpass", f: 1000 });
      [67, 72, 76].forEach((m) => marimba(m, 0.2, 0.2));
      [72, 74, 76, 77, 79, 81, 83, 84].forEach((m, i) => marimba(m, 1.8 + i * 0.11, 0.18));
    }],
    // 途中経過, 首位争い: a timpani roll swelling, then a gong and a low choir-like pad under the name
    // at 1 s, then the patter as the tables fly in (2.8 s on). Nothing like ぴったり's snare and 「ジャーン」.
    group_top: [4.6, () => {
      for (let i = 0; i < 34; i++) {
        const t = i * 0.029;
        tone({ f: i % 2 ? 98 : 92, f2: 70, t, dur: 0.25, glide: 0.2, vol: 0.08 + (0.32 * i) / 34 });
      }
      [55, 62, 67].forEach((m) => tone({ f: N(m), t: 1, dur: 3.2, vol: 0.18 }));
      [1, 2.4, 3.9, 5.2, 6.8].forEach((r, i) => tone({ f: N(43) * r, t: 1, dur: 3 - i * 0.4, vol: 0.22 / (i + 1) }));
      noise({ t: 1, dur: 2.2, vol: 0.12, ft: "bandpass", f: 900, q: 0.6 });
      for (const m of [55, 59, 62, 67]) for (const d of [1, 1.006, 0.994]) tone({ f: N(m) * d, t: 1.05, dur: 2.6, vol: 0.022, type: "sawtooth", lp: 1400, lp2: 600, a: 0.35, hold: 1.2 });
      [79, 81, 83, 84, 86, 88, 89, 91].forEach((m, i) => marimba(m, 2.8 + i * 0.11, 0.17));
    }],
    // nobody came close: a slide whistle down and a soft landing, a joke rather than a failure
    miss: [1.5, () => {
      tone({ f: 1050, f2: 330, dur: 0.95, glide: 0.85, vol: 0.22, vib: 7, vibDepth: 25 });
      marimba(55, 0.9, 0.25);
    }],
  };

  function wav(buf) {
    const d = buf.getChannelData(0);
    const out = new DataView(new ArrayBuffer(44 + d.length * 2));
    const str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
    str(0, "RIFF");
    out.setUint32(4, 36 + d.length * 2, true);
    str(8, "WAVEfmt ");
    out.setUint32(16, 16, true);
    out.setUint16(20, 1, true);
    out.setUint16(22, 1, true);
    out.setUint32(24, RATE, true);
    out.setUint32(28, RATE * 2, true);
    out.setUint16(32, 2, true);
    out.setUint16(34, 16, true);
    str(36, "data");
    out.setUint32(40, d.length * 2, true);
    for (let i = 0; i < d.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 0x7fff, true);
    let bin = "";
    const bytes = new Uint8Array(out.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  window.SFX_NAMES = Object.keys(SOUNDS);
  window.renderSfx = async (name) => {
    const [len, play] = SOUNDS[name];
    ctx = new OfflineAudioContext(1, Math.ceil(RATE * len), RATE);
    seed = 1;
    play();
    return wav(await ctx.startRendering());
  };
})();
