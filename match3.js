/* Match-3 – Neon mücevherler, Canvas. 60 saniye + 15 hamle sınırı */
const Match3 = (() => {
  const N = 8, CS = 60, W = N * CS, HH = 64, H = W + HH;       // tahta 8x8, üstte HUD şeridi
  const MOVES = 15;            // en fazla 15 hamle
  const TIME = 60000;          // 60 saniye (ms)
  const INTRO = 2400;          // 3-2-1-BAŞLA geri sayımı (ms)
  const PTS_PER_WRGP = 250, MAX_REWARD = 8;   // 2000 puan = en yüksek ödül (8 WRGP)
  const SP = CS * 1.5;         // sprite boyutu (parlama payı dahil)
  const GEMS = [
    /* siberpunk palet: 0 altin tac · 1 cyan cekirdek · 2 kirmizi kristal · 3 zumrut cip · 4 mor yildiz · 5 elektrik mavisi prizma */
    { light: '#ffeeb0', base: '#ffc93c', mid: '#c9860f', dark: '#5c3a00', neon: '#ffd700', glow: '#ffb300', trace: '#fff3c4', metal1: '#ffd766', metal2: '#8a6410' },
    { light: '#d6f7ff', base: '#22c8ff', mid: '#0a6fbe', dark: '#04304f', neon: '#00e5ff', glow: '#00c8ff', trace: '#c8f6ff', metal1: '#7fe6ff', metal2: '#0d5a8a' },
    { light: '#ffd0da', base: '#ff2f57', mid: '#a30026', dark: '#4a0011', neon: '#ff3b5c', glow: '#ff0033', trace: '#ffd7e0', metal1: '#ff7d95', metal2: '#7a0018' },
    { light: '#c9ffe4', base: '#17e08a', mid: '#067a4d', dark: '#023324', neon: '#22ff9c', glow: '#00e07a', trace: '#d4ffe9', metal1: '#7ff5c0', metal2: '#0a5c3e' },
    { light: '#e7d4ff', base: '#a855ff', mid: '#5c1a9e', dark: '#280646', neon: '#c77bff', glow: '#a020ff', trace: '#efe0ff', metal1: '#c79bff', metal2: '#4a1080' },
    { light: '#cfd8ff', base: '#4b6cff', mid: '#1a2ea8', dark: '#080f45', neon: '#6d8bff', glow: '#3f5bff', trace: '#dbe3ff', metal1: '#9aabff', metal2: '#1a2470' }
  ];

  /* Siberpunk tema: 6 ayri DIS SILUET (ilk bakista ayirt edilir)
     0 altin TAC · 1 cyan CEKIRDEK (daire) · 2 kirmizi KRISTAL (elmas)
     3 zumrut CIP-KALKAN (hex kalkan) · 4 mor YILDIZ (8 isin) · 5 elektrik mavisi PRIZMA (ucgen) */
  function poly(t, r) {
    const P = [];
    const add = a => a.forEach(p => P.push([p[0] * r, p[1] * r]));
    if (t === 0) {
      add([[-1.00, .64], [-1.00, -.06], [-.58, .34], [-.30, -.86], [0, .04], [.30, -.86], [.58, .34], [1.00, -.06], [1.00, .64]]);
    } else if (t === 1) {
      for (let i = 0; i < 20; i++) { const a = -Math.PI / 2 + Math.PI * 2 * i / 20; P.push([Math.cos(a) * r, Math.sin(a) * r]); }
    } else if (t === 2) {
      add([[0, -1.10], [.42, -.62], [.76, -.08], [.44, .84], [0, 1.06], [-.44, .84], [-.76, -.08], [-.42, -.62]]);
    } else if (t === 3) {
      add([[0, -1.06], [.94, -.62], [.80, .40], [0, 1.06], [-.80, .40], [-.94, -.62]]);
    } else if (t === 4) {
      for (let i = 0; i < 16; i++) { const a = -Math.PI / 2 + Math.PI * 2 * i / 16, k = i % 2 ? r * .56 : r * 1.04; P.push([Math.cos(a) * k, Math.sin(a) * k]); }
    } else {
      add([[0, -1.10], [.94, .82], [0, .96], [-.94, .82]]);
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
    /* ---- Siberpunk tas seti (Canvas 2D): 6 farkli siluet + neon devre detaylari ---- */
    function makeSprite(t) {
      const c = document.createElement('canvas');
      c.width = c.height = Math.round(SP * DPR);
      const g = c.getContext('2d'); g.scale(DPR, DPR); g.translate(SP / 2, SP / 2);
      const G = GEMS[t], r = CS * .44, P = poly(t, r);
      const path = (pts, k) => { k = k === undefined ? 1 : k; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0] * k, p[1] * k) : g.moveTo(p[0] * k, p[1] * k)); g.closePath(); };
      const ln = (pts, w, col) => { g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
      const node = (x, y, s, col) => { g.beginPath(); g.arc(x, y, s, 0, 7); g.fillStyle = col; g.fill(); };
      g.lineJoin = 'round'; g.lineCap = 'round';

      /* 1) neon hale + koyu metal taban */
      g.save(); g.shadowColor = G.glow; g.shadowBlur = 17 * DPR;
      path(P, 1); g.fillStyle = 'rgba(3,6,14,.97)'; g.fill(); g.restore();
      const mg = g.createLinearGradient(-r * .5, -r, r * .4, r);
      mg.addColorStop(0, G.metal1); mg.addColorStop(.55, G.metal2); mg.addColorStop(1, '#05070f');
      path(P, .96); g.fillStyle = mg; g.fill();

      /* 2) ic ekran: renkli gradient + ince tarama cizgileri */
      g.save(); path(P, .80); g.clip();
      const ig = g.createLinearGradient(0, -r * .9, 0, r * .9);
      ig.addColorStop(0, G.light); ig.addColorStop(.30, G.base); ig.addColorStop(.78, G.mid); ig.addColorStop(1, G.dark);
      g.globalAlpha = .92; g.fillStyle = ig; g.fillRect(-r * 1.3, -r * 1.3, r * 2.6, r * 2.6); g.globalAlpha = 1;
      g.globalAlpha = .18; g.strokeStyle = '#03060e'; g.lineWidth = 1;
      for (let y = -r; y < r; y += 3.6) { g.beginPath(); g.moveTo(-r * 1.1, y); g.lineTo(r * 1.1, y); g.stroke(); }
      g.globalAlpha = 1; g.restore();

      /* 3) devre izleri + geometrik cekirdek (clip icinde) */
      g.save(); path(P, .84); g.clip();
      const TR = G.trace, WH = 'rgba(255,255,255,.62)';
      if (t === 0) {
        /* altin tac: yatay devre izleri + elmas cekirdek */
        ln([[-r * .72, 0], [-r * .24, 0]], 1.3, TR);
        ln([[r * .24, 0], [r * .72, 0]], 1.3, TR);
        ln([[-r * .72, 0], [-r * .72, -r * .26]], 1.2, TR);
        ln([[r * .72, 0], [r * .72, r * .26]], 1.2, TR);
        g.beginPath(); g.moveTo(0, -r * .42); g.lineTo(r * .31, 0); g.lineTo(0, r * .42); g.lineTo(-r * .31, 0); g.closePath();
        g.fillStyle = 'rgba(255,242,200,.88)'; g.fill();
        g.lineWidth = 1.5; g.strokeStyle = 'rgba(58,30,0,.70)'; g.stroke();
        node(-r * .72, -r * .26, r * .065, TR); node(r * .72, r * .26, r * .065, TR);
      } else if (t === 1) {
        /* cyan cekirdek: yorunge halkalari + parlak gobek */
        g.beginPath(); g.arc(0, 0, r * .62, 0, 7); g.lineWidth = 1.6; g.strokeStyle = TR; g.stroke();
        g.beginPath(); g.ellipse(0, 0, r * .46, r * .30, .7, 0, 7); g.lineWidth = 1.2; g.strokeStyle = WH; g.stroke();
        g.beginPath(); g.arc(0, 0, r * .18, 0, 7); g.fillStyle = '#ffffff'; g.fill();
        node(r * .62, 0, r * .07, TR); node(-r * .62, 0, r * .05, WH);
      } else if (t === 2) {
        /* kirmizi kristal: faset arti cizgileri + cekirdek */
        ln([[0, -r * .90], [0, r * .90]], 1.2, TR);
        ln([[-r * .64, 0], [r * .64, 0]], 1.2, TR);
        ln([[-r * .40, -r * .42], [r * .40, r * .42]], 1, WH);
        g.beginPath(); g.moveTo(0, -r * .34); g.lineTo(r * .26, 0); g.lineTo(0, r * .34); g.lineTo(-r * .26, 0); g.closePath();
        g.fillStyle = 'rgba(255,228,238,.92)'; g.fill();
        node(0, 0, r * .07, WH);
      } else if (t === 3) {
        /* zumrut cip: ic kare, pinler, iz */
        g.lineWidth = 1.5; g.strokeStyle = TR; g.strokeRect(-r * .44, -r * .44, r * .88, r * .88);
        for (let i = -1; i <= 1; i++) {
          ln([[-r * .88, i * r * .34], [-r * .50, i * r * .34]], 1.4, TR);
          ln([[r * .50, i * r * .34], [r * .88, i * r * .34]], 1.4, TR);
          ln([[i * r * .34, -r * .88], [i * r * .34, -r * .50]], 1.4, TR);
          ln([[i * r * .34, r * .50], [i * r * .34, r * .88]], 1.4, TR);
        }
        g.beginPath(); g.arc(0, 0, r * .17, 0, 7); g.fillStyle = 'rgba(220,255,240,.92)'; g.fill();
        ln([[-r * .07, -r * .11], [r * .06, -r * .11], [-r * .03, 0], [r * .03, 0], [-r * .07, r * .12]], 1.3, 'rgba(0,60,32,.65)');
      } else if (t === 4) {
        /* mor yildiz: ic yildiz + gobek */
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + Math.PI / 4 * i, k = i % 2 ? r * .26 : r * .58;
          const x = Math.cos(a) * k, y = Math.sin(a) * k; i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath(); g.lineWidth = 1.5; g.strokeStyle = TR; g.stroke();
        g.beginPath(); g.arc(0, 0, r * .13, 0, 7); g.fillStyle = '#ffffff'; g.fill();
      } else {
        /* elektrik mavisi prizma: ic ucgen + taban cizgisi */
        g.beginPath(); g.moveTo(0, -r * .60); g.lineTo(r * .54, r * .50); g.lineTo(-r * .54, r * .50); g.closePath();
        g.lineWidth = 1.4; g.strokeStyle = TR; g.stroke();
        ln([[-r * .78, r * .50], [r * .78, r * .50]], 1.8, WH);
        ln([[-r * .30, -r * .06], [r * .30, -r * .06]], 1.1, WH);
        node(0, r * .26, r * .10, 'rgba(255,255,255,.90)');
      }
      g.restore();

      /* 4) kontur: koyu taban + neon kenar + ince beyaz cizgi */
      path(P); g.lineWidth = 3.2; g.strokeStyle = 'rgba(2,4,10,.92)'; g.stroke();
      g.save(); path(P); g.shadowColor = G.glow; g.shadowBlur = 13 * DPR;
      g.lineWidth = 2.1; g.strokeStyle = G.neon; g.stroke(); g.restore();
      path(P, .90); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.30)'; g.stroke();

      /* 5) cam yansimasi */
      g.save(); path(P); g.clip();
      const sg = g.createLinearGradient(-r * .9, -r * .9, r * .2, r * .2);
      sg.addColorStop(0, 'rgba(255,255,255,.52)'); sg.addColorStop(.45, 'rgba(255,255,255,.06)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = sg; g.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
      g.restore();

      /* 5b) metalik parilti: 4 kollu yildiz parlamasi (ust-sol) */
      const gx = -r * .46, gy = -r * .52, gs = r * .30;
      const gl = g.createRadialGradient(gx, gy, 0, gx, gy, gs * 2.2);
      gl.addColorStop(0, 'rgba(255,255,255,.95)'); gl.addColorStop(.35, 'rgba(255,255,255,.35)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(gx, gy, gs * 2.2, 0, 7); g.fill();
      g.save(); g.translate(gx, gy); g.fillStyle = 'rgba(255,255,255,.92)';
      g.beginPath(); g.moveTo(0, -gs * 1.9); g.lineTo(gs * .20, -gs * .20); g.lineTo(gs * 1.9, 0);
      g.lineTo(gs * .20, gs * .20); g.lineTo(0, gs * 1.9); g.lineTo(-gs * .20, gs * .20);
      g.lineTo(-gs * 1.9, 0); g.lineTo(-gs * .20, -gs * .20); g.closePath(); g.fill(); g.restore();

      /* 5c) alt kenarda neon yansima (metalik hacim) */
      g.save(); path(P); g.clip();
      const rl = g.createLinearGradient(0, r * .35, 0, r * 1.0);
      rl.addColorStop(0, 'rgba(255,255,255,0)'); rl.addColorStop(1, 'rgba(255,255,255,.20)');
      g.fillStyle = rl; g.fillRect(-r * 1.2, r * .30, r * 2.4, r * .8); g.restore();

      /* 6) alt-sag hacim golgesi */
      g.save(); path(P); g.clip();
      const shg = g.createLinearGradient(r * .10, r * .10, r * .95, r * .95);
      shg.addColorStop(0, 'rgba(0,0,0,0)'); shg.addColorStop(1, 'rgba(0,0,0,.38)');
      g.fillStyle = shg; g.fillRect(-r * 1.2, -r * 1.2, r * 2.4, r * 2.4);
      g.restore();
      return c;
    }
    function makeBg() {
      const c = document.createElement('canvas'); c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
      const g = c.getContext('2d'); g.scale(DPR, DPR);
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0d1830'); bg.addColorStop(.55, '#070c18'); bg.addColorStop(1, '#04060e');
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      /* sade siber izgara */
      g.strokeStyle = 'rgba(64,140,220,.10)'; g.lineWidth = 1;
      for (let x = 0; x <= W; x += CS / 2) { g.beginPath(); g.moveTo(x, HH); g.lineTo(x, H); g.stroke(); }
      for (let y = HH; y <= H; y += CS / 2) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      /* hucre plakalari: koyu antrasit, yuksek kontrast */
      for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
        rr(g, q * CS + 2.5, HH + r * CS + 2.5, CS - 5, CS - 5, 10);
        g.fillStyle = (r + q) % 2 ? 'rgba(16,30,54,.92)' : 'rgba(10,20,38,.94)'; g.fill();
        g.strokeStyle = 'rgba(0,210,255,.16)'; g.lineWidth = 1; g.stroke();
        /* siber kose braketleri: her hucresade ince neon cerceve */
        g.strokeStyle = 'rgba(0,225,255,.14)'; g.lineWidth = 1;
        const x0 = q * CS + 5, y0 = HH + r * CS + 5, x1 = x0 + CS - 10, y1 = y0 + CS - 10, k = 7;
        g.beginPath();
        g.moveTo(x0 + k, y0); g.lineTo(x0, y0); g.lineTo(x0, y0 + k);
        g.moveTo(x1 - k, y0); g.lineTo(x1, y0); g.lineTo(x1, y0 + k);
        g.moveTo(x0 + k, y1); g.lineTo(x0, y1); g.lineTo(x0, y1 - k);
        g.moveTo(x1 - k, y1); g.lineTo(x1, y1); g.lineTo(x1, y1 - k);
        g.stroke();
      }
      /* HUD seridi */
      rr(g, 8, 8, W - 16, HH - 14, 14); g.fillStyle = 'rgba(10,22,44,.85)'; g.fill();
      g.save(); g.shadowColor = 'rgba(0,210,255,.65)'; g.shadowBlur = 10 * DPR;
      g.strokeStyle = 'rgba(0,225,255,.55)'; g.lineWidth = 1.4; g.stroke(); g.restore();
      /* kose koseleri */
      g.strokeStyle = 'rgba(0,225,255,.40)'; g.lineWidth = 1.4;
      const br = (x, y, sx, sy) => { g.beginPath(); g.moveTo(x + sx * 16, y); g.lineTo(x, y); g.lineTo(x, y + sy * 16); g.stroke(); };
      br(6, HH + 6, 1, 1); br(W - 6, HH + 6, -1, 1); br(6, H - 6, 1, -1); br(W - 6, H - 6, -1, -1);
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
