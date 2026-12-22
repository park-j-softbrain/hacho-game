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
  let T0 = 0; // added to every start time: at(t, f) plays f's notes t seconds in
  let dest; // where the notes go: the output, or a compressor in front of it
  const at = (t, f) => {
    const keep = T0;
    T0 = keep + t;
    f();
    T0 = keep;
  };

  function tone(o) {
    const t = T0 + (o.t || 0);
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
    g.connect(dest);
    osc.start(t);
    osc.stop(t + o.dur + 0.05);
  }

  function noise(o) {
    const t = T0 + (o.t || 0);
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
    g.connect(dest);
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

  // ---- 特別賞 (the 星降る夜 set): celesta, harp, music-box bells, a soft string pad ----
  const celesta = (m, t, vol = 0.14, dur = 1.1) => {
    tone({ f: N(m), t, dur, vol });
    tone({ f: N(m) * 2, t, dur: dur * 0.5, vol: vol * 0.45 });
    tone({ f: N(m) * 4, t, dur: 0.12, vol: vol * 0.25 });
  };
  const harp = (m, t, vol = 0.16, dur = 1.6) => {
    tone({ f: N(m), t, dur, vol, type: "triangle", a: 0.003 });
    tone({ f: N(m) * 2, t, dur: dur * 0.4, vol: vol * 0.3, a: 0.003 });
  };
  const pad = (t, dur, vol, notes, lp = 2200) => {
    for (const m of notes) for (const d of [1, 1.005, 0.995]) tone({ f: N(m) * d, t, dur, vol, type: "sawtooth", lp, lp2: lp * 0.6, a: dur * 0.3, hold: dur * 0.4 });
  };
  const timp = (t, vol = 0.7) => tone({ f: 98, f2: 60, t, dur: 0.8, glide: 0.4, vol });
  const cym = (t, vol = 0.25, dur = 1.8) => noise({ t, dur, vol, ft: "highpass", f: 4500 });
  // high glints scattered over len seconds
  const glitter = (t, n = 16, len = 1.4, vol = 0.05) => {
    for (let i = 0; i < n; i++) tone({ f: 2400 + rnd() * 4200, t: t + rnd() * len, dur: 0.18, vol });
  };
  // up a major pentatonic from `from`
  const gliss = (t, from, steps, dt, inst = harp, vol) => {
    const sc = [0, 2, 4, 7, 9];
    for (let i = 0; i < steps; i++) inst(from + 12 * Math.floor(i / 5) + sc[i % 5], t + i * dt, vol);
  };

  const snare = (t, v = 0.3) => {
    noise({ t, dur: 0.13, vol: v, f: 1900, q: 0.6 });
    tone({ f: 200, f2: 150, t, dur: 0.07, vol: v * 0.5, type: "triangle" });
  };
  const kick = (t, v = 0.8) => tone({ f: 130, f2: 45, t, dur: 0.32, glide: 0.12, vol: v });
  // n snare strokes dt apart, swelling to `peak` over `swell` seconds; hands alternate
  const roll = (dt, n, peak, swell) => {
    for (let i = 0; i < n; i++) {
      const v = peak * (0.25 + 0.75 * Math.min(1, (i * dt) / swell)) * (i % 2 ? 0.86 : 1) * (0.92 + rnd() * 0.16);
      snare(i * dt, v);
    }
  };
  // a held chord of saws for a looping sound: each pitch is nudged to a whole number of cycles per `loop`
  // seconds, so it joins itself without a click where the loop goes round; the filter opens from lp to lp2
  // over `open` seconds (keep that before the loop starts)
  const drone = (t, dur, vol, notes, lp, lp2, loop, open = 0.01) => {
    for (const m of notes)
      for (const d of [1, 1.005]) {
        const f = Math.round(N(m) * d * loop) / loop;
        const at0 = T0 + t;
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.value = f;
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(lp, at0);
        flt.frequency.linearRampToValueAtTime(lp2, at0 + open);
        g.gain.setValueAtTime(0, at0);
        g.gain.linearRampToValueAtTime(vol, at0 + Math.min(2.5, open));
        osc.connect(flt);
        flt.connect(g);
        g.connect(dest);
        osc.start(at0);
        osc.stop(at0 + dur + 0.05);
      }
  };

  // ---- 島耕作特別賞 (the 劇画 set): taiko, an orchestra's saw stab, a low rumble, a gong ----
  const taiko = (t, v = 0.8, f = 78) => {
    tone({ t, f, f2: f * 0.55, dur: 0.7, glide: 0.25, vol: v });
    noise({ t, dur: 0.14, vol: v * 0.45, ft: "lowpass", f: 500 });
  };
  const odaiko = (t, v = 1) => {
    tone({ t, f: 52, f2: 31, dur: 1.8, glide: 0.6, vol: v });
    tone({ t, f: 104, f2: 60, dur: 0.5, vol: v * 0.3 });
    noise({ t, dur: 0.35, vol: v * 0.4, ft: "lowpass", f: 240 });
  };
  const clack = (t, v = 0.5) => {
    noise({ t, dur: 0.06, vol: v, f: 2600, q: 9 });
    tone({ t, f: 1850, dur: 0.05, vol: v * 0.35, type: "triangle" });
  };
  const whip = (t, v = 0.45) => noise({ t, dur: 0.1, vol: v, ft: "highpass", f: 2500, f2: 9000 });
  const swoosh = (t, dur = 0.5, v = 0.25) => noise({ t, dur, vol: v, a: dur * 0.85, f: 300, f2: 3500, q: 1.5 });
  const crash = (t, v = 0.25, dur = 2.4) => noise({ t, dur, vol: v, ft: "highpass", f: 5200 });
  const stab = (t, notes, v = 0.05, dur = 0.5, lp = 3800) => {
    for (const m of notes) for (const d of [1, 1.005, 0.995]) tone({ t, f: N(m) * d, dur, vol: v, type: "sawtooth", lp, lp2: 700, a: 0.012, hold: dur * 0.3 });
  };
  const gong = (t, v = 0.35, dur = 4.5) => {
    [1, 1.48, 2.11, 2.63, 3.17, 4.24].forEach((r, i) => tone({ t, f: 92 * r * (1 + (i % 2) * 0.004), dur: dur * (1 - i * 0.1), vol: v / (1 + i * 0.6), a: 0.02 + i * 0.03 }));
    noise({ t, dur: dur * 0.6, vol: v * 0.25, a: 0.25, ft: "lowpass", f: 900 });
  };
  // ゴゴゴ: brown noise under 160 Hz, shaking 11 times a second, over a 41 Hz hum. For the loop, the hum and
  // the shake go round a whole number of times in 4 s.
  const rumble = (t, dur, v = 0.5) => {
    const at0 = T0 + t;
    const buf = ctx.createBuffer(1, Math.ceil(RATE * dur), RATE);
    const d = buf.getChannelData(0);
    let y = 0;
    for (let i = 0; i < d.length; i++) d[i] = y = y * 0.985 + (rnd() * 2 - 1) * 0.15;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 160;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at0);
    g.gain.linearRampToValueAtTime(v, at0 + 0.4);
    g.gain.setValueAtTime(v, at0 + dur - 0.3);
    g.gain.linearRampToValueAtTime(0, at0 + dur);
    const trem = ctx.createGain();
    trem.gain.value = 0.6;
    const l = ctx.createOscillator();
    l.frequency.value = 11;
    const lg = ctx.createGain();
    lg.gain.value = 0.4;
    l.connect(lg);
    lg.connect(trem.gain);
    src.connect(f);
    f.connect(trem);
    trem.connect(g);
    g.connect(dest);
    src.start(at0);
    src.stop(at0 + dur);
    l.start(at0);
    l.stop(at0 + dur);
    tone({ t, f: 41, dur, vol: v * 0.35, a: 0.4, hold: dur - 0.8 });
  };

  // ---- the game's own sounds: sleigh and toy-workshop voices ----
  const R = (a, b) => a + rnd() * (b - a);
  const drum = (t, v = 0.7) => { tone({ t, f: 95, f2: 46, dur: 0.42, glide: 0.16, vol: v }); noise({ t, dur: 0.06, vol: v * 0.3, ft: "lowpass", f: 700 }); };
  // sleigh: bells, wood blocks, a slap, soft horns
  const jingle = (t, v = 0.2) => {
    for (let k = 0; k < 3; k++) {
      const u = t + k * 0.011 + rnd() * 0.006;
      noise({ t: u, dur: 0.07, vol: v * 0.45, ft: "highpass", f: 6200 });
      for (const f of [3310, 4270, 5230, 6120, 7350]) tone({ t: u, f: f * R(0.985, 1.015), dur: R(0.1, 0.24), vol: v * 0.13 });
    }
  };
  const shake = (t, len, dt, v0, v1) => { const n = Math.round(len / dt); for (let i = 0; i < n; i++) jingle(t + i * dt, (v0 + (v1 - v0) * (i / n)) * (i % 2 ? 0.7 : 1)); };
  const TB = [392, 466, 554, 659, 784, 932, 1109, 1318];
  const block = (t, i, v = 0.4) => { const f = TB[i]; tone({ t, f, f2: f * 0.94, dur: 0.11, vol: v }); tone({ t, f: f * 2.42, dur: 0.035, vol: v * 0.4 }); noise({ t, dur: 0.018, vol: v * 0.5, f: f * 2.2, q: 2 }); };
  const slap = (t, v = 0.4) => { noise({ t, dur: 0.05, vol: v, ft: "highpass", f: 1500 }); noise({ t: t + 0.014, dur: 0.12, vol: v * 0.8, f: 2300, q: 0.8 }); };
  const horn = (t, notes, dur, v = 0.05) => { for (const m of notes) for (const d of [1, 1.003]) tone({ t, f: N(m) * d, dur, vol: v, type: "sawtooth", lp: 1700, lp2: 650, a: 0.03, hold: dur * 0.45 }); };
  const swish = (t, dur, v, f = 700, f2 = 3600) => noise({ t, dur, vol: v, f, f2, q: 1.1, a: dur * 0.5 });
  // times that slow down: n steps from gap g0 to g1
  const slowing = (n, g0, g1, f) => { let t = 0; for (let i = 0; i < n; i++) { f(t, i, i / (n - 1)); t += g0 + (g1 - g0) * (i / (n - 1)) ** 1.6; } return t; };
  // toy workshop: xylophone, plucked strings, a wind-up cog, a toy horn, an alarm bell
  const xylo = (m, t, v = 0.3) => { tone({ t, f: N(m), dur: 0.24, vol: v, a: 0.002 }); tone({ t, f: N(m) * 3, dur: 0.09, vol: v * 0.42, a: 0.002 }); tone({ t, f: N(m) * 6.1, dur: 0.03, vol: v * 0.2, a: 0.001 }); noise({ t, dur: 0.012, vol: v * 0.35, f: 3000, q: 1 }); };
  const pizz = (m, t, v = 0.22) => { for (const d of [1, 1.004]) tone({ t, f: N(m) * d, dur: 0.32, vol: v, type: "sawtooth", lp: 2600, lp2: 260, a: 0.003 }); };
  const cog = (t, v = 0.25, f = 3000) => { noise({ t, dur: 0.016, vol: v, f, q: 3 }); tone({ t, f: f * 0.55, dur: 0.012, vol: v * 0.5, type: "triangle", a: 0.001 }); };
  const wind = (t0, dur, r0, r1, v = 0.25, f0 = 2200, f1 = 3600) => { let t = 0; while (t < dur) { const k = t / dur; cog(t0 + t, v * (0.7 + 0.3 * k), f0 + (f1 - f0) * k); t += 1 / (r0 + (r1 - r0) * k); } };
  const honk = (m, t, dur, v = 0.09, m2) => { for (const d of [1, 1.006]) tone({ t, f: N(m) * d, f2: m2 ? N(m2) * d : undefined, dur, vol: v, type: "square", lp: 1900, lp2: 1300, a: 0.012, hold: dur * 0.55, vib: 7, vibDepth: 5 }); };
  const tap = (t, v = 0.4) => { tone({ t, f: 1250, f2: 1080, dur: 0.05, vol: v }); tone({ t, f: 260, f2: 170, dur: 0.09, vol: v * 0.8 }); noise({ t, dur: 0.012, vol: v * 0.7, f: 3600, q: 1 }); };
  const ring = (t, len, v = 0.13) => { for (let i = 0; i < len * 21; i++) { const k = 1 - (i / (len * 21)) * 0.5; tone({ t: t + i / 21, f: i % 2 ? 2093 : 2217, dur: 0.16, vol: v * k }); tone({ t: t + i / 21, f: 4900, dur: 0.05, vol: v * 0.3 * k }); } };
  const snap = (t, v = 0.4) => { noise({ t, dur: 0.03, vol: v, f: 2300, q: 2.5 }); tone({ t, f: 1500, f2: 1150, dur: 0.03, vol: v * 0.5 }); };

  // The screen's own moments, in seconds (style.css, Pittari.tsx, GapChart.tsx)
  const LET = Array.from({ length: 7 }, (_, i) => 0.2 + i * 0.14 + 0.16); // ここから本番！: each letter lands
  const STAMP = 1.24; // the last letter is down, the rays open
  const QN = 0.38, QT = 1.52, QS = 1.86; // 出題: the number, the question, the side panel
  const BAND = 3.3; // 途中経過: the top band

  // name → [length in seconds, what to play]
  const SOUNDS = {
    // 島耕作特別賞, on Shima.tsx's timeline (shima.css): the title panel slams in (0), the title box (0.6 s),
    // ドンッ!! (1 s) on a dark chord, then the rumble
    shima_title: [3.6, () => {
      swoosh(0, 0.4, 0.3);
      whip(0.35);
      taiko(0.6, 0.7);
      stab(0.6, [38, 45, 50], 0.035, 0.25);
      odaiko(1);
      taiko(1, 0.8, 62);
      stab(1, [26, 38, 45, 50, 53, 60], 0.04, 1.6, 3000);
      crash(1, 0.22, 2.6);
      rumble(1.3, 1.8, 0.35);
    }],
    // the question panel (0), then the 正解 panel slides in and its answer lands at 1.7 s, on A major
    shima_answer: [3.4, () => {
      taiko(0, 0.5);
      swoosh(0.9, 0.35, 0.22);
      whip(1.6, 0.35);
      taiko(1.7, 0.8);
      stab(1.7, [45, 52, 57, 61, 64], 0.04, 1.2);
      crash(1.7, 0.16, 1.8);
    }],
    // the drumroll: the rumble, a low D and a taiko figure every 2 s; 2–6 s loops (SFX_LOOPS)
    shima_roll: [8, () => {
      rumble(0, 8.4, 0.55);
      tone({ f: 147 / 4, dur: 8.4, vol: 0.12, type: "sawtooth", lp: 220, a: 0.5, hold: 7.4 });
      for (let b = 0; b < 8; b += 2) [0, 0.5, 1, 1.25, 1.5, 1.625, 1.75, 1.875].forEach((d, i) => taiko(b + d, 0.35 + i * 0.05, 74));
    }],
    // the call-up panel slams in on a sour chord (0), his first line (0.7 s), then the table's name in the
    // second balloon (2 s) on D major; shima_baban follows at WIN_SECOND
    shima_call: [4.4, () => {
      odaiko(0, 0.9);
      stab(0, [26, 33, 39], 0.045, 1.4, 2200);
      crash(0, 0.15, 1.6);
      clack(0.7, 0.45);
      swoosh(1.55, 0.45, 0.25);
      odaiko(2);
      taiko(2, 0.8, 66);
      stab(2, [38, 50, 54, 57, 62], 0.042, 1.5);
      crash(2, 0.24, 2.4);
    }],
    // 「ババーン！」: two taiko and two pickups, then the big A major chord and a gong
    shima_baban: [5.2, () => {
      taiko(0, 0.8);
      taiko(0.12, 0.85, 70);
      stab(0, [50, 54, 57], 0.035, 0.22);
      stab(0.24, [55, 59, 62], 0.035, 0.22);
      odaiko(0.48);
      stab(0.48, [33, 45, 57, 61, 64, 69], 0.04, 2.4);
      gong(0.48, 0.3);
      crash(0.48, 0.3, 3.2);
    }],
    // 特別賞 1, on the timeline of Finale.tsx's CUES.title: a harp glissando under the shooting star, a
    // celesta note as each letter of 特別賞 lands (0.85 / 0.97 / 1.09 s), a bell under the line below
    // (1.6 s) and a harp pair with the prize (2.1 s)
    sp_title: [4.2, () => {
      gliss(0, 60, 15, 0.055, harp, 0.15);
      pad(0.4, 2.8, 0.012, [60, 64, 67, 71], 1800);
      at(0.85, () => celesta(84, 0, 0.16));
      at(0.97, () => celesta(88, 0, 0.16));
      at(1.09, () => celesta(91, 0, 0.18));
      at(1.21, () => {
        celesta(95, 0, 0.12);
        celesta(96, 0.12, 0.12);
        glitter(0.1, 16, 1.6, 0.04);
      });
      at(1.6, () => bell(84, 0, 0.08, 1.8));
      at(2.1, () => {
        harp(79, 0, 0.14);
        harp(84, 0.07, 0.14);
      });
    }],
    // 特別賞 0, before the title: a hush under 「…ですが、」, then a timpani and brass sting with
    // 「まだ終わりません！」 at 1.0 s; sp_title follows at 2.6 s (Finale.tsx SP_LEAD)
    sp_lead: [2.6, () => {
      pad(0, 1.1, 0.01, [55, 62, 67], 900);
      bell(79, 0.05, 0.06, 1);
      at(1.0, () => {
        timp(0, 0.85);
        cym(0, 0.22, 1.5);
        brass(0, 0.5, 0.034, [60, 67, 72, 76]);
        brass(0.18, 0.9, 0.03, [62, 69, 74, 78]);
        glitter(0.2, 10, 1, 0.035);
      });
    }],
    // 表彰式, 1位's mascot (Finale.tsx ChampionBot), on its 1.9 s flight: a whoosh that follows the swoop
    // with a harp running up under it, a springy pop as it lands at 1.6 s, then a wand chime as its
    // sparkles fly to the champion and a shimmer that runs into the gold burst
    bot_fly: [3, () => {
      noise({ f: 500, f2: 3800, dur: 0.8, vol: 0.13, q: 1.6, a: 0.35 });
      noise({ t: 0.7, f: 3800, f2: 900, dur: 0.8, vol: 0.1, q: 1.6, a: 0.2 });
      gliss(0.05, 67, 12, 0.11, harp, 0.09);
      at(1.6, () => {
        tone({ f: N(72), f2: N(84), dur: 0.16, glide: 0.08, vol: 0.2, type: "triangle" });
        tone({ f: N(79), f2: N(91), t: 0.1, dur: 0.18, glide: 0.08, vol: 0.14, type: "triangle" });
      });
      at(1.75, () => {
        [96, 100, 103, 108].forEach((m, i) => celesta(m, i * 0.05, 0.1, 0.8));
        glitter(0.15, 14, 1, 0.04);
      });
    }],
    // 特別賞 2: a swish and a harp chord as the card comes in, bells as the 正解 pops at 1.3 s
    sp_question: [3, () => {
      noise({ f: 900, f2: 5000, dur: 0.4, vol: 0.12, q: 1.2, a: 0.2 });
      [72, 76, 79].forEach((m, i) => harp(m, i * 0.06, 0.12));
      at(1.3, () => {
        [72, 76, 79, 84].forEach((m, i) => bell(m, i * 0.05, 0.1, 1.5));
        glitter(0.1, 10, 1, 0.04);
      });
    }],
    // 特別賞 3: a swelling timpani roll and a celesta climbing for 3.9 s while stardust gathers, then a
    // steady roll with a shimmer on top that loops (SFX_LOOPS) until the admin stops it; sp_win follows
    sp_roll: [8.856, () => {
      const dt = 0.082;
      for (let i = 0; i < 108; i++) tone({ f: i % 2 ? 98 : 92, f2: 70, t: i * dt, dur: 0.2, glide: 0.15, vol: 0.05 + 0.18 * Math.min(1, i / 46) });
      const sc = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
      for (let i = 0; i < 46; i++) celesta(sc[Math.min(10, Math.floor(i / 4))] + (i % 2 ? 7 : 0), i * 0.085, 0.04 + (0.05 * i) / 44, 0.4);
      for (let i = 48; i < 108; i++) celesta([91, 93, 96, 98][i % 4], i * dt, 0.07, 0.4);
      drone(0, 8.856, 0.008, [60, 67, 72, 76], 1200, 1200, 4.92, 2);
    }],
    // 特別賞, the winner: the orb bursts (timpani, cymbal, brass), two pickups (0.36 / 0.6 s), then the big
    // chord, bells and a celesta run as the name comes up at 0.86 s
    sp_win: [4.8, () => {
      timp(0, 0.8);
      cym(0, 0.25, 2.5);
      brass(0, 0.3, 0.03, [67, 72, 76]);
      at(0.36, () => brass(0, 0.22, 0.03, [72, 76, 79]));
      at(0.6, () => brass(0, 0.22, 0.03, [72, 76, 79]));
      at(0.86, () => {
        brass(0, 2.2, 0.036, [72, 76, 79, 84]);
        timp(0, 0.8);
        cym(0, 0.3, 3);
        gliss(0, 72, 15, 0.04, celesta, 0.1);
        [84, 88, 91, 96].forEach((m, i) => bell(m, 0.14 + i * 0.1, 0.09, 2.2));
        glitter(0.2, 30, 3);
        pad(0, 3.6, 0.01, [60, 64, 67, 72], 2400);
      });
    }],
    // あそびかた 1 appears: a rising marimba run
    // 表彰式 (the spotlight): the room's lights going down / coming back up between places
    podium_down: [1.6, () => noise({ dur: 1.4, vol: 0.06, ft: "lowpass", f: 3000, f2: 300, a: 0.3 })],
    // 3位 and 2位's snare roll: two hands, the second a little softer, each stroke a little different; it
    // swells over 2.5 s, then 4–10 s loops (SFX_LOOPS) until the admin stops it
    podium_roll: [10, () => roll(0.05, 200, 0.28, 2.5)],
    // 1位's: closer strokes, louder, a low chord opening up under it and a timpani thump every 2.25 s;
    // 4.5–13.5 s loops
    podium_roll1: [13.5, () => {
      roll(0.045, 300, 0.36, 4);
      for (let i = 0; i < 300; i += 50) timp(i * 0.045, 0.18 + 0.2 * Math.min(1, i / 100));
      drone(0, 13.5, 0.02, [48, 55, 60, 67], 400, 2600, 9, 4.5);
    }],
    // the roll stopped on 3位: the light lands (a hit and a chord), the name comes up at 0.55 s to a celesta
    podium_hit3: [4, () => {
      snare(0, 0.4);
      timp(0, 0.75);
      brass(0, 1.6, 0.042, [60, 64, 67]);
      cym(0, 0.2, 2.6);
      glitter(0.15, 16, 2.4);
      [72, 76, 79, 84].forEach((m, i) => celesta(m, 0.55 + i * 0.12, 0.09, 1.6));
    }],
    // 2位: 「タ・ターン」 — the two lights land on the first stroke, the second (0.5 s) names the table
    podium_hit2: [5, () => {
      snare(0, 0.42);
      brass(0, 0.3, 0.042, [67, 71, 74]);
      at(0.5, () => {
        brass(0, 2.4, 0.046, [72, 76, 79]);
        timp(0, 0.85);
        cym(0, 0.26, 3);
        glitter(0.15, 24, 2.6);
        [84, 88, 91].forEach((m, i) => bell(m, 0.3 + i * 0.16, 0.08, 2));
      });
    }],
    // 1位: the roll stops dead into the dark, two heartbeats (0.8 / 1.5 s), a triplet as the lights come
    // back (2.3 s), the chord and applause with the name (3.0 s), the crown (3.7 s), and the fanfare's
    // last notes (4.1 / 4.6 / 5.1 s)
    podium_hit1: [12.5, () => {
      snare(0, 0.45);
      cym(0, 0.12, 0.4);
      kick(0.8, 0.7);
      kick(1.5, 0.78);
      at(2.3, () => {
        [0, 0.2, 0.4].forEach((d) => brass(d, 0.16, 0.045, [67, 74]));
        timp(0, 0.6);
      });
      at(3.0, () => {
        brass(0, 0.9, 0.05, [72, 76, 79, 84]);
        timp(0, 0.9);
        cym(0, 0.3, 3);
        applause(0.3, 9);
      });
      bell(84, 3.7, 0.2, 1.8);
      brass(4.1, 0.4, 0.045, [71, 74, 79]);
      brass(4.6, 0.4, 0.045, [72, 76, 79]);
      at(5.1, () => {
        brass(0, 4, 0.05, [76, 79, 84, 88]);
        timp(0, 0.9);
        cym(0, 0.3, 4);
        gliss(0, 72, 15, 0.06, celesta, 0.1);
        [84, 88, 91, 96].forEach((m, i) => bell(m, 0.2 + i * 0.16, 0.09, 2.8));
        glitter(0.2, 40, 4.5);
        pad(0.3, 5, 0.01, [60, 64, 67, 72], 2400);
      });
    }],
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
    // ---- the game's own sounds, made to be heard over the BGM ----
    // ここから本番！: a wood block climbs as each letter lands, then a slap, horns and sleigh bells with the rays
    kickoff: [3.4, () => {
      LET.forEach((t, i) => { block(t, i, 0.36); drum(t, 0.22 + i * 0.03); if (i % 2 === 0) jingle(t, 0.14); });
      slap(STAMP, 0.5); drum(STAMP, 0.85); horn(STAMP, [55, 60, 64, 67], 0.3, 0.05); horn(STAMP + 0.3, [60, 64, 67, 72], 1.3, 0.055); drum(STAMP + 0.3, 0.6); shake(STAMP, 1.5, 0.075, 0.36, 0.06);
    }],
    // time is up: a slap, sleigh bells dying away, two last blocks
    time_up: [1.5, () => { slap(0, 0.5); drum(0, 0.6); shake(0.05, 0.75, 0.06, 0.34, 0.08); block(0.95, 2, 0.2); block(1.08, 0, 0.2); }],
    // the closest table came within CLOSE points: wood blocks up, a horn call, sleigh bells
    correct: [2, () => { [2, 4, 5].forEach((b, i) => block(i * 0.1, b, 0.36)); block(0.3, 7, 0.45); drum(0.3, 0.5); horn(0, [67], 0.13, 0.05); horn(0.15, [67], 0.13, 0.05); horn(0.3, [60, 67, 72, 76], 0.95, 0.05); shake(0.3, 0.95, 0.08, 0.32, 0.06); }],
    // ぴったり: wood blocks gallop into the banner at PITTARI_B_LEAD_MS (0.9 s), a horn call, sleigh bells, applause
    pittari_b: [4.6, () => {
      let t = 0; for (let i = 0; i < 12; i++) { block(t, 1 + Math.floor(i / 2), 0.2 + i * 0.022); jingle(t, 0.06 + i * 0.02); t += 0.105 - i * 0.0052; }
      slap(0.9, 0.55); drum(0.9, 1); horn(0.9, [55, 60, 64, 67, 72], 0.9, 0.055);
      [1.85, 2.0, 2.15, 2.3].forEach((u, i) => { horn(u, [[67, 72], [67, 72], [69, 74], [71, 74]][i], 0.13, 0.045); block(u, 4 + i, 0.3); }); horn(2.45, [64, 67, 72, 76], 1.5, 0.058); drum(2.45, 0.9); slap(2.45, 0.4);
      shake(0.9, 3.1, 0.08, 0.36, 0.05); applause(1.2, 3);
    }],
    // nobody came close: the hooves slip, a slide, a thump into the snow; a joke rather than a failure
    miss: [2.2, () => { [6, 5, 6, 4, 5, 3, 4, 2, 1].forEach((b, i) => block(i * 0.075 + (i > 5 ? (i - 5) * 0.02 : 0), b, 0.34)); noise({ t: 0.72, dur: 0.5, vol: 0.22, f: 3200, f2: 500, q: 0.9, a: 0.08 }); drum(1.2, 0.7); noise({ t: 1.2, dur: 0.24, vol: 0.45, ft: "lowpass", f: 1100 }); for (let i = 0; i < 9; i++) noise({ t: 1.24 + rnd() * 0.22, dur: 0.03, vol: 0.12, f: R(1800, 4200), q: 1.4 }); jingle(1.66, 0.12); }],
    // a question goes up, on style.css .q-enter: a wind-up into the number, another into the question, the side panel
    question_start: [2.5, () => { wind(0.02, 0.3, 20, 60, 0.16); drum(QN, 0.7); [48, 60, 64, 67].forEach((m) => pizz(m, QN, 0.16)); tap(QN, 0.3); wind(0.95, 0.42, 26, 46, 0.18); xylo(79, QT, 0.3); xylo(84, QT, 0.28); drum(QT, 0.3); xylo(88, QS, 0.26); xylo(91, QS, 0.26); }],
    // EXCELLENT: 「パ、パーン！」 on toy horns, a xylophone run, applause
    pittari_a: [3.8, () => {
      for (const [t, d] of [[0, 0.16], [0.24, 0.6]]) { drum(t, 0.9); tap(t, 0.4); [60, 64, 67, 72].forEach((m) => honk(m, t, d, 0.05)); [84, 88, 91].forEach((m) => xylo(m, t, 0.24)); }
      [79, 84, 88, 84, 88, 91, 88, 91, 96].forEach((m, i) => xylo(m, 0.95 + i * 0.09, 0.25)); drum(1.8, 0.7); [67, 72, 76].forEach((m) => honk(m, 1.8, 0.7, 0.05)); [84, 96].forEach((m) => xylo(m, 1.8, 0.28)); ring(0.24, 0.5, 0.06); applause(0.5, 2.7);
    }],
    // 途中経過, on GapChart.tsx's timeline: a wind-up as the axis grows, a xylophone patter as the dots land, a longer wind-up into the top band at GAP_BAND_AT (3.3 s)
    gap_show: [5.4, () => {
      wind(0.4, 0.65, 18, 44, 0.16); const sc = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93]; for (let i = 0; i < 18; i++) xylo(sc[Math.min(9, Math.floor(i / 2) + (i % 2))], 1.5 + i * 0.08, 0.14 + i * 0.005);
      wind(2.4, 0.88, 16, 60, 0.24, 1800, 4000); for (let i = 0; i < 10; i++) pizz(55 + i, 2.4 + i * 0.088, 0.07 + i * 0.01);
      ring(BAND, 0.5, 0.09); drum(BAND, 1); [60, 64, 67, 72].forEach((m) => honk(m, BAND, 0.9, 0.055)); [84, 88, 91].forEach((m, i) => xylo(m, BAND + i * 0.07, 0.26)); xylo(96, BAND + 0.35, 0.24);
    }],
    // the healthbars drop: a xylophone running down with a slowing cog
    hp_down: [1.9, () => { slowing(13, 0.075, 0.15, (t, i) => { xylo([96, 93, 91, 88, 86, 84, 81, 79, 76, 74, 72, 69, 67][i], t, 0.2); cog(t + 0.03, 0.12, 2600 - i * 90); }); }],
    // a table is nearly out of HP: a low toy horn, twice
    hp_low: [0.8, () => { honk(55, 0, 0.16, 0.12); honk(55, 0.26, 0.26, 0.12, 53); }],
    // the last ten seconds: a finger snap
    tick: [0.2, () => snap(0, 0.5)],
  };

  const ROOM = new Set(["kickoff", "time_up", "correct", "pittari_b", "miss", "question_start", "pittari_a", "gap_show", "hp_down", "hp_low", "tick"]);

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
  // the looping sounds' loop points, in seconds; src/sound.ts keeps the same numbers
  window.SFX_LOOPS = { podium_roll: [4, 10], podium_roll1: [4.5, 13.5], sp_roll: [3.936, 8.856], shima_roll: [2, 6] };
  window.renderSfx = async (name) => {
    const [len, play] = SOUNDS[name];
    ctx = new OfflineAudioContext(1, Math.ceil(RATE * len), RATE);
    seed = 1;
    T0 = 0;
    dest = ctx.destination;
    // the game's own sounds sit in a small wooden room
    if (ROOM.has(name)) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 8;
      const out = ctx.createGain();
      out.gain.value = 0.85;
      comp.connect(out);
      out.connect(ctx.destination);
      const len = Math.ceil(RATE * 0.7);
      const ir = ctx.createBuffer(1, len, RATE);
      const d = ir.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * (1 - i / len) ** 4;
      const verb = ctx.createConvolver();
      verb.buffer = ir;
      const wet = ctx.createGain();
      wet.gain.value = 0.16;
      dest = ctx.createGain();
      dest.connect(comp);
      dest.connect(verb);
      verb.connect(wet);
      wet.connect(comp);
    }
    // the 特別賞 sounds stack many voices: a compressor keeps their peaks in
    if (name.startsWith("sp_") || name.startsWith("podium_") || name.startsWith("shima_")) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 8;
      const g = ctx.createGain();
      g.gain.value = 0.85;
      comp.connect(g);
      g.connect(ctx.destination);
      dest = comp;
    }
    // the 島耕作特別賞's set sits in a hall: a short reverb, from the same seeded noise every time
    if (name.startsWith("shima_")) {
      const dry = dest;
      const len = Math.ceil(RATE * 2.2);
      const ir = ctx.createBuffer(1, len, RATE);
      const d = ir.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (rnd() * 2 - 1) * (1 - i / len) ** 3;
      const verb = ctx.createConvolver();
      verb.buffer = ir;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      const bus = ctx.createGain();
      bus.connect(dry);
      bus.connect(verb);
      verb.connect(wet);
      wet.connect(dry);
      dest = bus;
    }
    play();
    return wav(await ctx.startRendering());
  };
})();
