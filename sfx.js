/* WatchRec – ses motoru (WebAudio, dosya indirmeden sentez)
   İki profil: Match-3 = parlak/kristal, Volfied = uzay/synth.
   API: SFX.play('m3_match', 4) · SFX.on() · SFX.setOn(bool) · SFX.toggle()
   Mute tercihi cihazda saklanır (localStorage: wrgp_snd). */
const SFX = (() => {
  let ac = null, master = null, muted = false;
  try { muted = localStorage.getItem('wrgp_snd') === '0'; } catch (_) {}

  function init() {
    if (ac) return ac;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ac = new AC();
      master = ac.createGain(); master.gain.value = .30; master.connect(ac.destination);
    } catch (_) { ac = null; }
    return ac;
  }
  function resume() { const a = init(); if (a && a.state === 'suspended') { try { a.resume(); } catch (_) {} } }

  /* tek osilatör notası */
  function tone(o) {
    const a = init(); if (!a) return;
    const t0 = a.currentTime + (o.at || 0), d = o.d || .15;
    const osc = a.createOscillator(), g = a.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f, t0);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(Math.max(28, o.f2), t0 + d);
    const v = o.v == null ? .5 : o.v;
    g.gain.setValueAtTime(.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (o.a || .008));
    g.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + d + .04);
  }

  /* filtrelenmiş gürültü (patlama / sürtünme) */
  function noise(o) {
    const a = init(); if (!a) return;
    const t0 = a.currentTime + (o.at || 0), d = o.d || .2;
    const len = Math.max(1, Math.floor(a.sampleRate * d));
    const buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = a.createBufferSource(); src.buffer = buf;
    const bp = a.createBiquadFilter(); bp.type = o.ft || 'bandpass';
    bp.frequency.setValueAtTime(o.f || 900, t0);
    if (o.f2) bp.frequency.exponentialRampToValueAtTime(Math.max(60, o.f2), t0 + d);
    bp.Q.value = o.q || 1.2;
    const g = a.createGain();
    g.gain.setValueAtTime(o.v == null ? .35 : o.v, t0);
    g.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    src.connect(bp); bp.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + d + .02);
  }

  /* kısa arpej yardımcı: [frekanslar] */
  function arp(fs, step, opt) {
    const o = opt || {};
    fs.forEach((f, i) => tone({ f, d: o.d || .18, type: o.type || 'triangle', v: o.v == null ? .30 : o.v, at: i * step }));
  }

  const P = {
    /* ---------- Match-3: parlak / kristal ---------- */
    m3_tap: () => tone({ f: 960, f2: 1280, d: .07, type: 'triangle', v: .22 }),
    m3_swap: () => { tone({ f: 560, f2: 820, d: .11, type: 'triangle', v: .28 }); tone({ f: 840, f2: 1180, d: .11, type: 'sine', v: .14, at: .05 }); },
    m3_bad: () => { tone({ f: 210, f2: 105, d: .17, type: 'square', v: .18 }); },
    m3_match: (n) => {
      const k = Math.min(4, Math.max(3, n || 3));
      const base = 660 + (k - 3) * 90;
      arp([base, base * 1.26, base * 1.5], .05, { d: .16, v: .26 });
      if (k >= 4) tone({ f: base * 2, f2: base * 2.6, d: .22, type: 'sine', v: .12, at: .1 });
    },
    m3_combo: (c) => arp([1046 + (c || 2) * 60, 1318 + (c || 2) * 60, 1568 + (c || 2) * 60], .045, { d: .15, v: .18, type: 'sine' }),
    m3_shuffle: () => { noise({ f: 400, f2: 2600, d: .38, v: .22, q: 1.6 }); arp([420, 560, 700], .07, { d: .12, v: .14, type: 'sine' }); },
    m3_tick: () => tone({ f: 1220, d: .06, type: 'sine', v: .16 }),
    m3_go: () => { tone({ f: 700, f2: 1400, d: .28, type: 'triangle', v: .3 }); tone({ f: 1050, d: .3, type: 'sine', v: .14, at: .06 }); },
    m3_timeup: () => { tone({ f: 420, f2: 110, d: .5, type: 'sawtooth', v: .22 }); noise({ f: 1200, f2: 200, d: .45, v: .18 }); },
    m3_win: () => arp([784, 988, 1175, 1568], .085, { d: .26, v: .26 }),
    m3_over: () => { tone({ f: 340, f2: 140, d: .55, type: 'triangle', v: .22 }); }

    /* ---------- Volfied: uzay / synth ---------- */
    , vf_move: () => tone({ f: 300, f2: 360, d: .05, type: 'square', v: .11 }),
    vf_draw: () => tone({ f: 520 + Math.random() * 90, d: .04, type: 'sine', v: .07 }),
    vf_capture: () => {
      tone({ f: 150, f2: 430, d: .26, type: 'sawtooth', v: .2 });
      tone({ f: 320, f2: 680, d: .24, type: 'sine', v: .16, at: .02 });
      noise({ f: 800, f2: 1800, d: .22, v: .12 });
    },
    vf_kill: () => { noise({ f: 1400, f2: 300, d: .13, v: .22 }); tone({ f: 420, f2: 95, d: .16, type: 'square', v: .16 }); },
    vf_boss: () => { noise({ f: 900, f2: 120, d: .55, v: .3, ft: 'lowpass' }); tone({ f: 110, f2: 42, d: .6, type: 'sawtooth', v: .26 }); },
    vf_hurt: () => { tone({ f: 190, f2: 58, d: .34, type: 'square', v: .24 }); noise({ f: 600, f2: 140, d: .3, v: .18 }); },
    vf_freeze: () => { tone({ f: 1500, f2: 380, d: .45, type: 'sine', v: .18 }); tone({ f: 1980, f2: 520, d: .4, type: 'sine', v: .1, at: .05 }); },
    vf_tick: () => tone({ f: 900, d: .05, type: 'square', v: .12 }),
    vf_levelwin: () => arp([523, 659, 784, 1046], .1, { d: .24, v: .24, type: 'triangle' }),
    vf_win: () => arp([523, 659, 784, 1046, 1318], .12, { d: .34, v: .26, type: 'triangle' }),
    vf_over: () => { tone({ f: 220, f2: 48, d: 1.1, type: 'sawtooth', v: .22 }); noise({ f: 500, f2: 80, d: .9, v: .14, ft: 'lowpass' }); }
  };

  function play(name, arg) {
    if (muted) return;
    const f = P[name];
    if (!f) return;
    try { resume(); f(arg); } catch (_) {}
  }
  return {
    play,
    on: () => !muted,
    setOn(v) { muted = !v; try { localStorage.setItem('wrgp_snd', muted ? '0' : '1'); } catch (_) {} },
    toggle() { this.setOn(muted); return !muted; },
    unlock() { resume(); }
  };
})();
