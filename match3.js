/* Match-3 – Neon mücevherler, Canvas. 60 saniye + 15 hamle sınırı */
const Match3 = (() => {
  const N = 8, CS = 60, W = N * CS, HH = 64, H = W + HH;       // tahta 8x8, üstte HUD şeridi
  const MOVES = 15;            // en fazla 15 hamle
  const TIME = 60000;          // 60 saniye (ms)
  const INTRO = 2400;          // 3-2-1-BAŞLA geri sayımı (ms)
  const PTS_PER_WRGP = 250, MAX_REWARD = 8;   // 2000 puan = en yüksek ödül (8 WRGP)
  const SP = CS * 1.5;         // sprite boyutu (parlama payı dahil)
  const GEMS = [
    { light: '#fff8cc', base: '#ffcf3a', dark: '#8a5a00' },   // 1 altin tac / kadeh
    { light: '#cfe6ff', base: '#2b7bff', dark: '#0a2a6b' },   // 2 mavi safir
    { light: '#ffc6d2', base: '#ff2d55', dark: '#6d0018' },   // 3 yakut
    { light: '#b9ffdb', base: '#0fd07a', dark: '#04512f' },   // 4 zumrut
    { light: '#e6ccff', base: '#a248ff', dark: '#3a0a72' },   // 5 ametist
    { light: '#ffe8ad', base: '#ff9d1a', dark: '#7a3d00' }    // 6 gunes madalyonu / yildirim
  ];

  /* Antik Yunan ve degerli tas temasi: 6 ayri DIS SILUET
     0 altin tac-kadeh · 1 mavi safir (yuvarlak kesim) · 2 yakut (damla kesim)
     3 zumrut (zumrut kesim, kirpilmis dikdortgen) · 4 ametist (uzun altigen kristal)
     5 gunes madalyonu / yildirim (8 isinli) */
  function poly(t, r) {
    const P = [];
    const add = a => a.forEach(p => P.push([p[0] * r, p[1] * r]));
    if (t === 0) {
      add([[-1.00, .64], [-1.00, -.02], [-.60, .30], [-.30, -.82], [0, .08], [.30, -.82], [.60, .30], [1.00, -.02], [1.00, .64]]);
    } else if (t === 1) {
      for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + Math.PI * 2 * i / 16; P.push([Math.cos(a) * r, Math.sin(a) * r * .96]); }
    } else if (t === 2) {
      add([[0, -1.12], [.42, -.55], [.78, .05], [.72, .52], [.40, .88], [0, 1.00], [-.40, .88], [-.72, .52], [-.78, .05], [-.42, -.55]]);
    } else if (t === 3) {
      add([[-.74, -1.00], [.74, -1.00], [1.00, -.58], [1.00, .58], [.74, 1.00], [-.74, 1.00], [-1.00, .58], [-1.00, -.58]]);
    } else if (t === 4) {
      add([[-.52, -1.04], [.52, -1.04], [.94, 0], [.52, 1.04], [-.52, 1.04], [-.94, 0]]);
    } else {
      for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + Math.PI * 2 * i / 16, k = i % 2 ? r * .58 : r * 1.06; P.push([Math.cos(a) * k, Math.sin(a) * k]); }
    }
    return P;
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  /* ses: sfx.js yuklenmemisse sessizce gecer */
  function sfx(n, a) { try { if (typeof SFX !== 'undefined') SFX.play(n, a); } catch (_) {} }

  function start(cv, ui) {
    const DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    const ctx = cv.getContext('2d');
    const modalEl = document.getElementById('modal');

    let grid = [], score = 0, disp = 0, moves = MOVES, timeLeft = TIME, intro = INTRO;
    let busy = false, over = false, alive = true, timeUp = false;
    let sel = null, drag = null, hint = null, lastAct = performance.now(), lastSec = 99;
    let parts = [], floats = [], rings = [], shake = 0, raf = 0, last = performance.now();
    let shards = [], flashes = [];
    const rnd = n => Math.floor(Math.random() * n);
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const mk = (r, c, t, y) => ({ t, r, c, x: c * CS, y: y === undefined ? r * CS : y, s: 1, a: 1, dying: false, fall: false, vy: 0, sq: 0 });

    /* ---- Hazır görseller (sprite + arka plan) ---- */
    function makeSprite(t) {
      const c = document.createElement('canvas');
      c.width = c.height = Math.round(SP * DPR);
      const g = c.getContext('2d'); g.scale(DPR, DPR); g.translate(SP / 2, SP / 2);
      const G = GEMS[t], r = CS * .44, P = poly(t, r);
      const path = (pts, k) => { k = k === undefined ? 1 : k; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k)); g.closePath(); };
      g.lineJoin = 'round'; g.lineCap = 'round';

      /* 1) koyu taban + neon hale: siluet karanlik zeminde net ayrilir */
      g.save(); g.shadowColor = G.base; g.shadowBlur = 15 * DPR;
      path(P, .97); g.fillStyle = 'rgba(3,7,18,.96)'; g.fill(); g.restore();
      path(P, .94); g.fillStyle = G.dark; g.fill();

      /* 2) govde: dogrudan doygun tas rengi, beyaz tepe yok */
      const gr = g.createLinearGradient(-r * .95, -r, r * .85, r);
      gr.addColorStop(0, G.base); gr.addColorStop(.45, G.base); gr.addColorStop(1, G.dark);
      path(P); g.fillStyle = gr; g.fill();

      /* 3) isik: ust-solda kucuk isik + merkezde ic parlama */
      g.save(); path(P); g.clip();
      const lg = g.createLinearGradient(-r, -r, r * .18, r * .40);
      lg.addColorStop(0, G.light); lg.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalAlpha = .45; g.fillStyle = lg; g.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8); g.globalAlpha = 1;
      const cg = g.createRadialGradient(-r * .10, -r * .16, r * .05, -r * .05, -r * .06, r * .80);
      cg.addColorStop(0, 'rgba(255,255,255,.24)'); cg.addColorStop(.5, 'rgba(255,255,255,.05)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = cg; g.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8);
      g.restore();

      /* 4) tema detaylari (clip icinde): kesim yuzeyleri ve ic islemeler */
      g.save(); path(P); g.clip();
      g.lineCap = 'round';
      const LIGHT = 'rgba(255,255,255,.42)', MID = 'rgba(255,255,255,.20)', DARKL = 'rgba(0,0,0,.32)';
      if (t === 0) {
        /* altin tac: bant, uc degerli tas, uc boncuk */
        g.strokeStyle = DARKL; g.lineWidth = 2;
        g.beginPath(); g.moveTo(-r * .96, r * .18); g.lineTo(r * .96, r * .18); g.stroke();
        g.strokeStyle = LIGHT; g.lineWidth = 1; g.beginPath(); g.moveTo(-r * .96, r * .10); g.lineTo(r * .96, r * .10); g.stroke();
        [[-.60, .44, '#ff2d55'], [0, .44, '#2b7bff'], [.60, .44, '#0fd07a']].forEach(d => {
          g.beginPath(); g.arc(d[0] * r, d[1] * r, r * .125, 0, 7);
          g.fillStyle = d[2]; g.fill();
          g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 1.4; g.stroke();
          g.beginPath(); g.arc(d[0] * r - r * .045, d[1] * r - r * .05, r * .04, 0, 7);
          g.fillStyle = 'rgba(255,255,255,.75)'; g.fill();
        });
        [[-.30, -.82], [0, .02], [.30, -.82]].forEach(p => {
          g.beginPath(); g.arc(p[0] * r, p[1] * r + r * .12, r * .085, 0, 7);
          g.fillStyle = '#fff3b0'; g.fill();
          g.strokeStyle = 'rgba(90,55,0,.55)'; g.lineWidth = 1.2; g.stroke();
        });
        g.strokeStyle = 'rgba(120,70,0,.40)'; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(-r * .72, r * .70); g.lineTo(r * .72, r * .70); g.stroke();
      } else if (t === 1) {
        /* mavi safir: yuvarlak kesim - 8 kenarli masa, tac ve alt fasetler */
        const kt = .50;
        g.beginPath();
        for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + Math.PI / 4 * i; const x = Math.cos(a) * r * kt, y = Math.sin(a) * r * kt; i ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.closePath(); g.fillStyle = 'rgba(190,225,255,.30)'; g.fill();
        g.strokeStyle = LIGHT; g.lineWidth = 1.4; g.stroke();
        g.strokeStyle = MID; g.lineWidth = 1;
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + Math.PI / 4 * i;
          g.beginPath(); g.moveTo(Math.cos(a) * r * .94, Math.sin(a) * r * .92); g.lineTo(Math.cos(a) * r * kt, Math.sin(a) * r * kt); g.stroke();
        }
        g.strokeStyle = DARKL; g.lineWidth = 1.4;
        g.beginPath(); g.arc(0, 0, r * .74, Math.PI * .15, Math.PI * .85); g.stroke();
      } else if (t === 2) {
        /* yakut: damla kesim - kemer hatti, orta hat, pavyon fasetleri */
        g.strokeStyle = LIGHT; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(-r * .66, r * .06); g.lineTo(r * .66, r * .06); g.stroke();
        g.beginPath(); g.moveTo(0, -r * 1.02); g.lineTo(0, r * .06); g.stroke();
        g.strokeStyle = MID; g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, r * .06); g.lineTo(-r * .44, r * .80); g.stroke();
        g.beginPath(); g.moveTo(0, r * .06); g.lineTo(r * .44, r * .80); g.stroke();
        g.beginPath(); g.moveTo(-r * .66, r * .06); g.lineTo(0, -r * 1.02); g.lineTo(r * .66, r * .06); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.16)';
        g.beginPath(); g.moveTo(-r * .46, -r * .40); g.lineTo(0, -r * 1.02); g.lineTo(r * .20, -r * .40); g.closePath(); g.fill();
        g.strokeStyle = DARKL; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(-r * .60, r * .52); g.lineTo(0, r * .92); g.lineTo(r * .60, r * .52); g.stroke();
      } else if (t === 3) {
        /* zumrut: basamakli zümrüt kesim - ic ice cerceveler + kose kirik */
        g.strokeStyle = LIGHT; g.lineWidth = 1.4;
        rr(g, -r * .60, -r * .84, r * 1.20, r * 1.68, r * .10); g.stroke();
        g.strokeStyle = MID; g.lineWidth = 1;
        rr(g, -r * .34, -r * .50, r * .68, r * 1.00, r * .07); g.stroke();
        g.strokeStyle = DARKL; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(-r * .70, -r * .92); g.lineTo(r * .70, r * .92); g.stroke();
        g.beginPath(); g.moveTo(-r * .70, r * .92); g.lineTo(r * .70, -r * .92); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.14)';
        g.beginPath(); g.moveTo(-r * .60, -r * .84); g.lineTo(r * .60, -r * .84); g.lineTo(r * .34, -r * .50); g.lineTo(-r * .34, -r * .50); g.closePath(); g.fill();
      } else if (t === 4) {
        /* ametist: uzun kristal - dikey hat ve faset seritleri */
        g.strokeStyle = LIGHT; g.lineWidth = 1.3;
        g.beginPath(); g.moveTo(0, -r * 1.02); g.lineTo(0, r * 1.02); g.stroke();
        g.strokeStyle = MID; g.lineWidth = 1;
        g.beginPath(); g.moveTo(-r * .48, -r * .44); g.lineTo(0, -r * .08); g.lineTo(r * .48, -r * .44); g.stroke();
        g.beginPath(); g.moveTo(-r * .48, r * .44); g.lineTo(0, r * .08); g.lineTo(r * .48, r * .44); g.stroke();
        g.strokeStyle = DARKL; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(-r * .56, -r * .72); g.lineTo(-r * .14, -r * .08); g.stroke();
        g.beginPath(); g.moveTo(r * .56, r * .72); g.lineTo(r * .14, r * .08); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.18)';
        g.beginPath(); g.moveTo(-r * .50, -r * 1.00); g.lineTo(0, -r * 1.04); g.lineTo(0, -r * .08); g.lineTo(-r * .48, -r * .44); g.closePath(); g.fill();
      } else {
        /* gunes madalyonu: 8 isin + ortada yildirim */
        g.strokeStyle = 'rgba(255,246,210,.55)'; g.lineWidth = 1.4;
        for (let i = 0; i < 8; i++) {
          const a = Math.PI / 4 * i;
          g.beginPath(); g.moveTo(Math.cos(a) * r * .30, Math.sin(a) * r * .30); g.lineTo(Math.cos(a) * r * .95, Math.sin(a) * r * .95); g.stroke();
        }
        g.beginPath(); g.arc(0, 0, r * .34, 0, 7);
        g.fillStyle = 'rgba(255,180,40,.55)'; g.fill();
        g.strokeStyle = 'rgba(80,40,0,.55)'; g.lineWidth = 1.4; g.stroke();
        g.beginPath();
        g.moveTo(r * .10, -r * .66); g.lineTo(-r * .34, r * .04); g.lineTo(-r * .02, r * .04);
        g.lineTo(-r * .12, r * .66); g.lineTo(r * .36, -r * .10); g.lineTo(r * .02, -r * .10);
        g.closePath();
        g.fillStyle = '#fff8d8'; g.fill();
        g.strokeStyle = 'rgba(120,60,0,.65)'; g.lineWidth = 1.3; g.stroke();
      }
      g.restore();

      /* 5) alt-sag hacim golgesi */
      g.save(); path(P); g.clip();
      const sh = g.createLinearGradient(r * .20, r * .18, r * .98, r * .98);
      sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.40)');
      g.fillStyle = sh; g.fillRect(-r * 1.4, -r * 1.4, r * 2.8, r * 2.8);
      g.restore();

      /* 6) kalin koyu kontur: yuksek kontrast */
      path(P); g.lineWidth = 3; g.strokeStyle = 'rgba(2,6,16,.72)'; g.stroke();

      /* 7) neon kenar: tasin renginde isima + ince beyaz cizgi */
      g.save(); path(P); g.shadowColor = G.base; g.shadowBlur = 10 * DPR;
      g.lineWidth = 1.7; g.strokeStyle = G.light; g.stroke(); g.restore();
      path(P); g.lineWidth = .9; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();

      /* 8) ust-sol kenar isigi: ince, silueti bozmaz */
      g.save(); path(P); g.clip();
      g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.50)';
      g.beginPath(); g.moveTo(P[0][0], P[0][1]);
      for (let q = 1; q < Math.min(P.length, Math.ceil(P.length * .50)); q++) g.lineTo(P[q][0], P[q][1]);
      g.stroke();
      g.restore();

      /* 9) kucuk cam yansimalari */
      g.beginPath(); g.ellipse(-r * .30, -r * .46, r * .19, r * .085, -.8, 0, 7);
      g.fillStyle = 'rgba(255,255,255,.60)'; g.fill();
      g.beginPath(); g.arc(r * .32, r * .34, r * .05, 0, 7);
      g.fillStyle = 'rgba(255,255,255,.40)'; g.fill();
      return c;
    }
    function makeBg() {
      const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
      const g = c.getContext('2d'); g.scale(DPR, DPR);
      const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#13214a'); bg.addColorStop(1, '#070b1a');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 45; i++) { g.fillStyle = 'rgba(160,210,255,' + (.08 + Math.random() * .25) + ')'; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, .6 + Math.random() * 1.4, 0, 7); g.fill(); }
      rr(g, 8, 8, W - 16, HH - 14, 14); g.fillStyle = 'rgba(255,255,255,.05)'; g.fill(); g.strokeStyle = 'rgba(0,210,255,.4)'; g.lineWidth = 1.5; g.stroke();
      for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
        rr(g, q * CS + 2.5, HH + r * CS + 2.5, CS - 5, CS - 5, 11);
        g.fillStyle = (r + q) % 2 ? 'rgba(45,85,160,.38)' : 'rgba(18,36,84,.55)'; g.fill();
        g.strokeStyle = 'rgba(0,210,255,.14)'; g.lineWidth = 1; g.stroke();
      }
      return c;
    }
    const spr = GEMS.map((_, t) => makeSprite(t));
    const bgImg = makeBg();

    /* ---- Oyun mantığı ---- */
    function fill() {
      do {
        grid = [];
        for (let r = 0; r < N; r++) {
          grid[r] = [];
          for (let c = 0; c < N; c++) {
            let t;
            do { t = rnd(6); } while ((c > 1 && grid[r][c-1].t === t && grid[r][c-2].t === t) || (r > 1 && grid[r-1][c].t === t && grid[r-2][c].t === t));
            grid[r][c] = mk(r, c, t);
          }
        }
      } while (!findMove());
    }
    function sync() { for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) { const g = grid[r][c]; if (g) { g.r = r; g.c = c; } } }
    function tSwap(r1, c1, r2, c2) { const t = grid[r1][c1]; grid[r1][c1] = grid[r2][c2]; grid[r2][c2] = t; }
    function matches() {
      const s = new Set();
      for (let r = 0; r < N; r++) {
        let run = 1;
        for (let c = 1; c <= N; c++) {
          if (c < N && grid[r][c].t === grid[r][c-1].t) run++;
          else { if (run >= 3) for (let k = 1; k <= run; k++) s.add(grid[r][c-k]); run = 1; }
        }
      }
      for (let c = 0; c < N; c++) {
        let run = 1;
        for (let r = 1; r <= N; r++) {
          if (r < N && grid[r][c].t === grid[r-1][c].t) run++;
          else { if (run >= 3) for (let k = 1; k <= run; k++) s.add(grid[r-k][c]); run = 1; }
        }
      }
      return s;
    }
    function findMove() {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          const r2 = r + dr, c2 = c + dc;
          if (r2 >= N || c2 >= N) continue;
          tSwap(r, c, r2, c2);
          const m = matches().size;
          tSwap(r, c, r2, c2);
          if (m) return [[r, c], [r2, c2]];
        }
      }
      return null;
    }
    async function reshuffle() {
      floats.push({ x: W / 2, y: W / 2, txt: tl('shuffling'), life: 1.6, size: 26 });
      sfx('m3_shuffle');
      let ok = false;
      while (!ok) {
        const ts = grid.flat().map(g => g.t);
        for (let i = ts.length - 1; i > 0; i--) { const j = rnd(i + 1); [ts[i], ts[j]] = [ts[j], ts[i]]; }
        let i = 0; grid.forEach(row => row.forEach(g => { g.t = ts[i++]; g.sq = .3; }));
        ok = matches().size === 0 && !!findMove();
      }
      await sleep(400);
    }
    function burst(g) {
      const col = GEMS[g.t].base, lit = GEMS[g.t].light, cx = g.x + CS / 2, cy = g.y + CS / 2;
      /* 1) kirilma: kucuk ucgen kristal parcalari (tas renginde) */
      for (let i = 0; i < 7; i++) {
        const a = Math.random() * 6.283, v = 1.2 + Math.random() * 3.6;
        shards.push({
          x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.6,
          rot: Math.random() * 6.283, rv: (Math.random() - .5) * .34,
          sz: 2.6 + Math.random() * 3.4, life: 1, col: i % 4 ? col : lit
        });
      }
      /* 2) isima: kisa, tasin renginde patlama halkasi */
      flashes.push({ x: cx, y: cy, r: CS * .18, life: 1, col: lit, base: col });
      /* 3) ince kivilcimlar */
      for (let i = 0; i < 10; i++) {
        const a = Math.random() * 6.283, v = 1.8 + Math.random() * 4.6;
        parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 1, col: i % 3 ? col : '#ffffff', sz: 1.6 + Math.random() * 2.6 });
      }
    }
    const hud = () => ui.hud(tl('score') + ` <b>${score}</b>`);

    async function resolve() {
      let combo = 0, m;
      while ((m = matches()).size) {
        combo++;
        const pts = m.size * 10 * combo + (m.size > 3 ? (m.size - 3) * 20 : 0);
        score += pts;
        let sx = 0, sy = 0;
        m.forEach(g => { g.dying = true; burst(g); sx += g.x; sy += g.y; });
        const mx = sx / m.size + CS / 2, my = sy / m.size + CS / 2;
        rings.push({ x: mx, y: my, r: 8, life: 1, col: GEMS[[...m][0].t].light });
        floats.push({ x: mx, y: my, txt: '+' + pts + (combo > 1 ? '  ' + tl('combo', { n: combo }) : ''), life: 1, size: Math.min(36, 22 + combo * 3) });
        shake = Math.min(14, shake + 2 + combo * 2);
        haptic('light'); hud();
        sfx('m3_match', m.size); if (combo > 1) sfx('m3_combo', combo);
        await sleep(260); if (!alive) return;
        m.forEach(g => { grid[g.r][g.c] = null; });
        let maxCells = 1;
        for (let c = 0; c < N; c++) {
          let w = N - 1;
          for (let r = N - 1; r >= 0; r--) {
            if (grid[r][c]) { const g = grid[r][c]; grid[r][c] = null; grid[w][c] = g; if (w !== r) { g.fall = true; g.vy = 0; maxCells = Math.max(maxCells, w - r); } w--; }
          }
          let k = 0;
          for (let r = w; r >= 0; r--) { k++; const g = mk(r, c, rnd(6), -k * CS); g.fall = true; grid[r][c] = g; maxCells = Math.max(maxCells, r + k); }
        }
        sync();
        await sleep(Math.min(620, 250 + 50 * maxCells)); if (!alive) return;
      }
    }
    async function trySwap(r1, c1, r2, c2) {
      if (busy || over || timeUp || intro > 0) return;
      busy = true; hint = null; lastAct = performance.now();
      tSwap(r1, c1, r2, c2); sync();
      await sleep(190); if (!alive) return;
      if (matches().size === 0) {
        tSwap(r1, c1, r2, c2); sync();
        haptic('error'); sfx('m3_bad');
        await sleep(190); if (!alive) return;
        busy = false; lastAct = performance.now(); return;
      }
      moves--; hud(); sfx('m3_swap');
      await resolve(); if (!alive) return;
      if (moves <= 0) return finish('moves');
      if (!timeUp && !findMove()) await reshuffle();
      if (!alive) return;
      busy = false; lastAct = performance.now();
    }
    function finish(why) {
      if (!alive || over) return;
      over = true; busy = true; sel = null; hint = null;
      const reward = Math.min(MAX_REWARD, Math.floor(score / PTS_PER_WRGP));
      sfx(reward > 0 ? 'm3_win' : 'm3_over');
      const used = MOVES - moves;
      ui.end({
        kind: 'm3', score, reward, win: reward > 0,
        title: why === 'time' ? tl('time_up') : tl('moves_out'),
        lines: [tl('m3_l1', { s: score }), tl('m3_l2', { u: used, m: MOVES }),
                tl('m3_l3', { r: reward, p: PTS_PER_WRGP, x: MAX_REWARD })]
      });
    }

    /* ---- Zaman ---- */
    function tick(dt, now) {
      if (over) return;
      if (intro > 0) { const was = intro; intro = Math.max(0, intro - dt); if (intro === 0) { lastAct = now; sfx('m3_go'); } return; }
      if (!modalEl.classList.contains('hidden')) return;          // çıkış onayı açıkken süre durur
      if (timeLeft > 0) {
        timeLeft = Math.max(0, timeLeft - dt);
        const sec = Math.ceil(timeLeft / 1000);
        if (sec !== lastSec) { lastSec = sec; if (sec <= 5 && sec > 0) { haptic('medium'); sfx('m3_tick'); } }
      }
      if (timeLeft <= 0 && !timeUp) { timeUp = true; floats.push({ x: W / 2, y: W / 2, txt: tl('time_up_big'), life: 1.6, size: 34 }); }
      if (timeUp && !busy) { sfx('m3_timeup'); finish('time'); return; }
      if (!busy && !hint && now - lastAct > 5000) hint = findMove();
    }

    /* ---- Çizim ---- */
    function update() {
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
        const g = grid[r][c]; if (!g) continue;
        const tx = c * CS, ty = r * CS;
        if (g.fall) {
          g.vy = Math.min(34, g.vy + 2.6); g.y += g.vy; g.x += (tx - g.x) * .3;
          if (g.y >= ty) { g.y = ty; g.x = tx; if (g.vy > 8) g.sq = .22; g.vy = 0; g.fall = false; }
        } else {
          g.x += (tx - g.x) * .3; g.y += (ty - g.y) * .3;
          if (Math.abs(tx - g.x) < .5) g.x = tx;
          if (Math.abs(ty - g.y) < .5) g.y = ty;
        }
        if (g.sq > 0) g.sq = g.sq > .01 ? g.sq * .8 : 0;
        if (g.dying) { g.s += .05; g.a -= .09; }
      }
      parts.forEach(p => { p.x += p.vx; p.y += p.vy; p.vy += .15; p.life -= .03; });
      parts = parts.filter(p => p.life > 0);
      rings.forEach(q => { q.r += 4.5; q.life -= .05; });
      rings = rings.filter(q => q.life > 0);
      shards.forEach(s => {
        s.x += s.vx; s.y += s.vy; s.vy += .26; s.vx *= .985;
        s.rot += s.rv; s.life -= .028;
      });
      shards = shards.filter(s => s.life > 0);
      flashes.forEach(f => { f.r += 3.2; f.life -= .07; });
      flashes = flashes.filter(f => f.life > 0);
      floats.forEach(f => { f.y -= .8; f.life -= .018; });
      floats = floats.filter(f => f.life > 0);
      shake *= .85; if (shake < .4) shake = 0;
    }
    function drawGem(g, now) {
      if (g.a <= 0) return;
      let sx = g.s, sy = g.s;
      if (g.sq > .01) { sy = g.s * (1 - g.sq); sx = g.s * (1 + g.sq * .6); }
      if (sel && sel.r === g.r && sel.c === g.c) { const p = 1 + .07 * Math.sin(now / 110); sx *= p; sy *= p; }
      const cx = g.x + CS / 2, cy = g.y + CS / 2 + g.sq * CS * .18;
      ctx.globalAlpha = Math.max(0, Math.min(1, g.a));
      ctx.drawImage(spr[g.t], cx - SP * sx / 2, cy - SP * sy / 2, SP * sx, SP * sy);
      ctx.globalAlpha = 1;
    }
    function drawHud() {
      disp += (score - disp) * .15; if (Math.abs(score - disp) < 1) disp = score;
      const secs = Math.ceil(timeLeft / 1000), low = timeLeft < 10000;
      const pulse = low && !over ? .6 + .4 * Math.sin(performance.now() / 120) : 1;
      ctx.textBaseline = 'alphabetic';
      ctx.font = '600 11px Segoe UI, sans-serif'; ctx.fillStyle = '#7fa6d6';
      ctx.textAlign = 'left'; ctx.fillText(tl('score_u'), 26, 26);
      ctx.textAlign = 'center'; ctx.fillText(tl('moves_u'), W / 2, 26);
      ctx.textAlign = 'right'; ctx.fillText(tl('time_u'), W - 26, 26);
      ctx.font = 'bold 24px Segoe UI, sans-serif';
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffd700'; ctx.fillText(Math.round(disp), 26, 50);
      ctx.textAlign = 'center'; ctx.fillStyle = moves <= 3 ? '#ff5a7a' : '#ffffff'; ctx.fillText(moves + ' / ' + MOVES, W / 2, 50);
      ctx.textAlign = 'right'; ctx.globalAlpha = pulse;
      ctx.fillStyle = low ? '#ff5a7a' : (timeLeft < 20000 ? '#ffb347' : '#00d2ff');
      ctx.fillText(Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0'), W - 26, 50);
      ctx.globalAlpha = 1;
      // süre çubuğu
      const f = Math.max(0, timeLeft / TIME);
      rr(ctx, 8, HH - 5, W - 16, 5, 2.5); ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill();
      if (f > 0) {
        const col = low ? '#ff5a7a' : (timeLeft < 20000 ? '#ffb347' : '#00d2ff');
        ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = 8;
        rr(ctx, 8, HH - 5, Math.max(5, (W - 16) * f), 5, 2.5); ctx.fillStyle = col; ctx.fill(); ctx.restore();
      }
    }
    function draw(now) {
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(bgImg, 0, 0, W, H);
      drawHud();
      ctx.save();
      if (shake > 0) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
      ctx.beginPath(); ctx.rect(0, HH, W, W); ctx.clip();
      ctx.translate(0, HH);
      if (hint && !busy) {
        const a = .35 + .4 * Math.sin(now / 200);
        ctx.strokeStyle = 'rgba(255,215,0,' + a + ')'; ctx.lineWidth = 3;
        hint.forEach(h => { rr(ctx, h[1] * CS + 4, h[0] * CS + 4, CS - 8, CS - 8, 10); ctx.stroke(); });
      }
      if (sel) {
        ctx.save(); ctx.shadowColor = '#ffd700'; ctx.shadowBlur = 14; ctx.strokeStyle = '#ffd700'; ctx.lineWidth = 3;
        rr(ctx, sel.c * CS + 3, sel.r * CS + 3, CS - 6, CS - 6, 11); ctx.stroke(); ctx.restore();
      }
      for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) if (grid[r][c]) drawGem(grid[r][c], now);
      ctx.globalCompositeOperation = 'lighter';
      /* esneme isimasi: tas renginde yumusak patlama */
      flashes.forEach(f => {
        const g2 = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        g2.addColorStop(0, f.col); g2.addColorStop(.55, f.base); g2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = Math.max(0, f.life * .85);
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill();
      });
      /* kirilan kristal parcalari */
      shards.forEach(s => {
        ctx.globalAlpha = Math.max(0, s.life) * .95;
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot);
        ctx.beginPath(); ctx.moveTo(0, -s.sz); ctx.lineTo(s.sz * .85, s.sz * .7); ctx.lineTo(-s.sz * .85, s.sz * .7); ctx.closePath();
        ctx.fillStyle = s.col; ctx.fill();
        ctx.lineWidth = .8; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke();
        ctx.restore();
      });
      rings.forEach(q => { ctx.globalAlpha = Math.max(0, q.life); ctx.strokeStyle = q.col; ctx.lineWidth = 4 * q.life + 1; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.stroke(); });
      parts.forEach(p => { ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.col; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(.5, p.sz * p.life), 0, 7); ctx.fill(); });
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      ctx.restore();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      floats.forEach(f => {
        ctx.font = 'bold ' + (f.size || 22) + 'px Segoe UI, sans-serif';
        ctx.globalAlpha = Math.max(0, Math.min(1, f.life)); ctx.lineWidth = 5; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round';
        ctx.strokeText(f.txt, f.x, f.y + HH); ctx.fillStyle = '#ffd700'; ctx.fillText(f.txt, f.x, f.y + HH);
      });
      ctx.globalAlpha = 1;
      if (intro > 0) {
        ctx.fillStyle = 'rgba(4,8,20,.55)'; ctx.fillRect(0, HH, W, W);
        const el = INTRO - intro, step = Math.min(3, Math.floor(el / 600)), p = (el % 600) / 600;
        const txt = ['3', '2', '1', tl('go')][step], sc = 1.5 - .5 * Math.min(1, p * 2);
        ctx.save(); ctx.translate(W / 2, HH + W / 2); ctx.scale(sc, sc);
        ctx.font = 'bold 84px Segoe UI, sans-serif'; ctx.shadowColor = '#00d2ff'; ctx.shadowBlur = 24;
        ctx.globalAlpha = 1 - Math.max(0, (p - .75) * 3);
        ctx.fillStyle = '#ffffff'; ctx.fillText(txt, 0, 0); ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
    function loop(now) {
      if (!alive) return;
      now = now || performance.now();
      const dt = Math.min(100, now - last); last = now;
      tick(dt, now); update(); draw(now);
      raf = requestAnimationFrame(loop);
    }

    /* ---- Girdi ---- */
    function cell(e) {
      const b = cv.getBoundingClientRect();
      return [Math.floor(((e.clientY - b.top) * H / b.height - HH) / CS), Math.floor((e.clientX - b.left) * W / b.width / CS)];
    }
    const locked = () => busy || over || timeUp || intro > 0;
    cv.onpointerdown = e => {
      if (locked()) return;
      const [r, c] = cell(e);
      if (r < 0 || c < 0 || r >= N || c >= N) return;
      hint = null; lastAct = performance.now(); sfx('m3_tap');
      if (sel && Math.abs(sel.r - r) + Math.abs(sel.c - c) === 1) { const s = sel; sel = null; drag = null; trySwap(s.r, s.c, r, c); return; }
      sel = { r, c }; drag = { x: e.clientX, y: e.clientY, r, c };
      try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    };
    cv.onpointermove = e => {
      if (!drag || locked()) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < cv.getBoundingClientRect().width / N * .35) return;
      let r = drag.r, c = drag.c;
      if (Math.abs(dx) > Math.abs(dy)) c += dx > 0 ? 1 : -1; else r += dy > 0 ? 1 : -1;
      const d = drag; drag = null; sel = null;
      if (r >= 0 && c >= 0 && r < N && c < N) trySwap(d.r, d.c, r, c);
    };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; };

    fill(); hud();
    ui.hint(tl('m3_hint'));
    raf = requestAnimationFrame(loop);
    return { stop() { alive = false; cancelAnimationFrame(raf); cv.onpointerdown = cv.onpointermove = cv.onpointerup = cv.onpointercancel = null; } };
  }
  return { start };
})();
