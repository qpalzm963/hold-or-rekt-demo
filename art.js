/* 所有角色和道具的畫法。每個函式的第一個參數都是畫布 context。 */
const Art = (() => {
  const INK = '#17122b', SUN = '#ffc420';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  const rr = (c, x, y, w, h, r) => { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
  const LOOK = { M: ['#16c768', '#0b9a4a', '#7df0ae'], B: ['#16b25c', '#0a8644', '#6fe3a0'], s: ['#4ccb84', '#2aa663', '#a4efc4'], d: ['#c9cbd8', '#9fa2b6', '#f0f1f6'], x: ['#f5747b', '#d64a53', '#ffb3b6'], X: ['#e63b46', '#b9212d', '#ff8d92'], C: ['#a8142a', '#74091b', '#e0485a'] };
  const dot = (c, x, y, r, col) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = col; c.fill(); };
  // 填色加墨線
  const ink = (c, col, lw = 3) => { c.fillStyle = col; c.fill(); c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = c.lineCap = 'round'; c.stroke(); };

  const flame = (c, x, y, h, t) => {
    const f = 1 + Math.sin(t / 70 + x) * .09, sway = Math.sin(t / 130 + x) * h * .1;
    for (const [k, col] of [[1, '#ff7a1a'], [.58, '#ffd43b']]) {
      const hh = h * k * f, w = h * .36 * k;
      c.beginPath(); c.moveTo(x + sway * k, y - hh);
      c.bezierCurveTo(x + w * 1.5, y - hh * .5, x + w, y, x, y); c.bezierCurveTo(x - w, y, x - w * 1.5, y - hh * .5, x + sway * k, y - hh);
      c.fillStyle = col; c.fill();
      if (k === 1) { c.lineWidth = Math.max(1.5, h * .07); c.strokeStyle = INK; c.stroke(); }
    }
  };
  // 臉：半垂的眼皮、粗眉、歪嘴，走老練交易員的路線，不要大圓眼
  const LID = { B: '#0f9a50', s: '#33b06d', d: '#a9acbf', x: '#dc525b', X: '#c3242f', w: '#ecd3a0' };
  const face = (c, id, x, y, f, t, skin = id) => {
    const e = f * .27, blink = (t / 1000 + x * .013) % 4.2 < .11, lw = Math.max(1.3, f * .075);
    c.strokeStyle = c.fillStyle = INK; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round';
    const line = (...p) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
    const curve = (a, b, q, r, z, w) => { c.beginPath(); c.moveTo(a, b); c.quadraticCurveTo(q, r, z, w); c.stroke(); };
    // 眼睛：扁眼白、小瞳孔、上眼皮蓋住 lid 的比例
    const eyes = (lid, look = 0) => { for (const s of [-1, 1]) {
      const a = x + s * e, w = f * .19, h = f * .12; if (blink || lid >= 1) { line(a - w, y, a + w, y); continue; }
      c.save(); c.beginPath(); c.ellipse(a, y, w, h, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.clip(); dot(c, a + look * w * .5, y + h * .15, h * .72, INK); c.fillStyle = LID[skin] || LID.w; c.fillRect(a - w, y - h, w * 2, h * 2 * lid); c.restore();
      c.strokeStyle = INK; c.lineWidth = lw * .7; c.beginPath(); c.ellipse(a, y, w, h, 0, 0, 7); c.stroke(); c.lineWidth = lw; line(a - w * 1.02, y - h + h * 2 * lid, a + w * 1.02, y - h + h * 2 * lid); c.fillStyle = INK;
    } };
    const brows = (inn, out, r = 0) => { c.lineWidth = lw * 1.9; for (const s of [-1, 1]) line(x + s * (e - f * .16), y - f * (inn + (s > 0 ? r : 0)), x + s * (e + f * .18), y - f * (out + (s > 0 ? r : 0))); c.lineWidth = lw; };
    if (id === 'M') { // 墨鏡加歪嘴笑
      for (const s of [-1, 1]) { rr(c, x + s * e - f * .23, y - f * .13, f * .46, f * .25, f * .07); c.fill(); }
      c.lineWidth = lw * 1.4; line(x - f * .52, y - f * .11, x + f * .52, y - f * .11); c.lineWidth = lw;
      if (look.faces === 'high') brows(.22, .25, .09);
      c.save(); c.strokeStyle = '#fff'; c.lineWidth = lw * .8; line(x - e - f * .1, y + f * .03, x - e + f * .02, y - f * .06); line(x + e - f * .1, y + f * .03, x + e + f * .02, y - f * .06); c.restore();
      c.lineWidth = lw * 1.3; curve(x - f * .2, y + f * .36, x + f * .08, y + f * .46, x + f * .27, y + f * .24); c.lineWidth = lw;
    } else if (id === 'B') { eyes(.42, .5); brows(.2, .24, .07);
      c.beginPath(); c.moveTo(x - f * .2, y + f * .3); c.quadraticCurveTo(x + f * .05, y + f * .36, x + f * .27, y + f * .24); c.quadraticCurveTo(x + f * .16, y + f * .5, x - f * .06, y + f * .46); c.quadraticCurveTo(x - f * .17, y + f * .42, x - f * .2, y + f * .3); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.lineWidth = lw * .9; c.stroke();
    } else if (id === 's') { eyes(.5, .3); brows(.19, .21); curve(x - f * .14, y + f * .34, x + f * .04, y + f * .39, x + f * .19, y + f * .29); }
    else if (id === 'd') eyes(.62);
    else if (id === 'x') { eyes(.5, -.3); brows(.16, .23); curve(x - f * .17, y + f * .4, x, y + f * .31, x + f * .17, y + f * .38); }
    else if (id === 'X') { eyes(.38); brows(.1, .27);
      rr(c, x - f * .23, y + f * .28, f * .46, f * .17, f * .05); c.fillStyle = '#fff'; c.fill(); c.lineWidth = lw * .9; c.stroke(); c.lineWidth = lw * .6; line(x - f * .23, y + f * .365, x + f * .23, y + f * .365); for (const k of [-.08, .08]) line(x + f * k, y + f * .28, x + f * k, y + f * .45);
    } else if (id === 'C') {
      c.strokeStyle = c.fillStyle = skin === 'w' ? INK : '#fff'; c.lineWidth = lw * 1.3;
      for (const s of [-1, 1]) { const a = x + s * e, k = f * .11; line(a - k, y - k, a + k, y + k); line(a - k, y + k, a + k, y - k); }
      line(x - f * .2, y + f * .38, x - f * .1, y + f * .32, x, y + f * .4, x + f * .1, y + f * .32, x + f * .2, y + f * .38);
    }
  };
  const TIE = { M: SUN, B: '#e63b46', s: '#2b2f6b', X: '#2b2f6b' };
  const tie = (c, x, y, s, col) => { const lw = Math.max(1.2, s * .1); c.beginPath(); c.moveTo(x - s * .16, y); c.lineTo(x + s * .16, y); c.lineTo(x + s * .1, y + s * .2); c.lineTo(x + s * .22, y + s * .8); c.lineTo(x, y + s); c.lineTo(x - s * .22, y + s * .8); c.lineTo(x - s * .1, y + s * .2); c.closePath(); ink(c, col, lw); };
  // 開盤鐘，(x, y) 是鐘頂，s 是大小，a 是擺動角度
  const bell = (c, x, y, s, a = 0) => {
    c.save(); c.translate(x, y); c.rotate(a); const lw = Math.max(1.6, s * .08);
    dot(c, Math.sin(a * 2) * s * .1, s * .95, s * .13, '#f08c00'); c.lineWidth = lw; c.strokeStyle = INK; c.stroke();
    c.beginPath(); c.moveTo(-s * .5, s * .84); c.bezierCurveTo(-s * .36, s * .66, -s * .36, s * .5, -s * .33, s * .36); c.bezierCurveTo(-s * .28, s * .02, s * .28, s * .02, s * .33, s * .36); c.bezierCurveTo(s * .36, s * .5, s * .36, s * .66, s * .5, s * .84); c.closePath(); ink(c, '#ffcf33', lw);
    c.beginPath(); c.moveTo(-s * .17, s * .3); c.quadraticCurveTo(-s * .22, s * .5, -s * .21, s * .62); c.lineWidth = s * .1; c.strokeStyle = '#fff3bd'; c.stroke();
    dot(c, 0, 0, s * .1, '#ffcf33'); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); c.restore();
  };
  // 一根 K 棒：y0、y1 是實體的上下緣；o.bell 有掛鐘，o.swing 是鐘的角度
  /* K 棒的臉：'all' 每根都有，'high' 只有飆漲和長漲兩種高價棒有，'none' 全部沒有。改這一行就會套用到整個遊戲。 */
  const look = { faces: 'high' };
  const hasFace = id => look.faces === 'all' || (look.faces === 'high' && (id === 'M' || id === 'B'));
  const candle = (c, id, x, y0, y1, w, t, o = {}) => {
    const min = id === 'd' ? w * .3 : 8; if (y1 - y0 < min) { const m = (y0 + y1) / 2; y0 = m - min / 2; y1 = m + min / 2; }
    const h = y1 - y0, [base, dark, lite] = LOOK[id], k = w * (o.wick || .3), lw = Math.max(1.6, w * .07);
    c.lineWidth = lw * 1.15; c.strokeStyle = o.line || INK; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y0 - k * (id === 'd' ? 1.5 : 1)); c.lineTo(x, y1 + k * (id === 'd' ? 1.5 : .8)); c.stroke();
    if (!o.plain && !o.bell) {
      if (id === 'M') flame(c, x, y0 - k * .5, w * .75, t);
      if (id === 'B') flame(c, x, y0 - k * .7, w * .38, t);
      if (id === 'C') for (let i = 0; i < 3; i++) { const q = (t / 1300 + i / 3) % 1; c.globalAlpha *= 1 - q; dot(c, x + Math.sin(q * 6 + i) * w * .12, y0 - k - q * w * .6, w * (.06 + q * .1), '#8d8a9c'); c.globalAlpha = o.alpha ?? 1; }
    }
    rr(c, x - w / 2, y0, w, h, w * .2); c.fillStyle = base; c.fill();
    c.save(); c.clip(); c.fillStyle = dark; c.fillRect(x + w * .24, y0, w, h); c.fillRect(x - w, y1 - Math.min(h * .18, w * .16), w * 2, w);
    c.fillStyle = lite; rr(c, x - w * .37, y0 + Math.min(h * .16, w * .16), w * .1, Math.max(3, h * .36), w * .05); c.fill();
    if (id === 'C') { c.strokeStyle = INK; c.lineWidth = lw * .8; c.beginPath(); c.moveTo(x - w * .5, y1 - h * .3); c.lineTo(x - w * .2, y1 - h * .22); c.lineTo(x - w * .1, y1 - h * .32); c.lineTo(x + w * .2, y1 - h * .16); c.stroke(); }
    c.restore();
    rr(c, x - w / 2, y0, w, h, w * .2); c.lineWidth = lw; c.strokeStyle = INK; c.stroke();
    const f = Math.min(w * .72, h * .95);
    if (!o.plain && !hasFace(id)) { if (h > w * .5) { c.save(); c.globalAlpha *= .5; c.strokeStyle = dark; c.lineWidth = lw; const m = (y0 + y1) / 2, q = w * .13, up = id === 'M' || id === 'B' || id === 's' ? -1 : 1; for (const k of [-.5, .5]) { c.beginPath(); c.moveTo(x - q, m + (k - up * .3) * q * 1.6); c.lineTo(x, m + (k + up * .3) * q * 1.6); c.lineTo(x + q, m + (k - up * .3) * q * 1.6); c.stroke(); } c.restore(); } }
    else if (!o.plain && id === 'd') face(c, id, x, (y0 + y1) / 2, w * .8, t); else if (!o.plain && f > 9) { const fy = y0 + Math.min(h * .38, w * .42), room = y1 - fy - f * .52; if (TIE[id] && room > w * .34) tie(c, x, fy + f * .54, Math.min(room * .82, w * .8), TIE[id]); face(c, id, x, fy, f, t); }
    if (o.bell) bell(c, x, y0 - w * .78, w * .72, o.swing || 0);
  };
  // 小蠟燭 Wick：mood 是臉，fl 是火焰高度，smoke > 0 表示火熄了
  const wick = (c, x, y, h, t, { mood = 's', fl = .42, dead = false, since = 0, rot = 0 } = {}) => {
    const w = h * .62; c.save(); c.translate(x, y); c.rotate(rot);
    c.lineWidth = Math.max(2, h * .06); c.strokeStyle = dead ? '#fff' : INK; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -h); c.lineTo(0, -h * 1.16); c.stroke();
    if (!dead) flame(c, 0, -h * 1.1, h * fl, t);
    else for (let i = 0; i < 4; i++) { const q = (since / 1500 + i / 4) % 1; c.globalAlpha = 1 - q; dot(c, Math.sin(q * 5 + i) * h * .16, -h * 1.2 - q * h * .9, h * (.06 + q * .12), '#a9a4c2'); c.globalAlpha = 1; }
    rr(c, -w / 2, -h, w, h, w * .24); c.fillStyle = '#fff6e2'; c.fill(); c.save(); c.clip();
    c.fillStyle = '#f0d9ab'; c.fillRect(w * .22, -h, w, h); c.fillRect(-w, -h * .14, w * 2, h); c.restore();
    c.strokeStyle = INK; c.lineWidth = Math.max(2, h * .06); rr(c, -w / 2, -h, w, h, w * .24); c.stroke();
    c.beginPath(); c.moveTo(-w * .5, -h * .84); c.quadraticCurveTo(-w * .42, -h * .5, -w * .27, -h * .82); c.quadraticCurveTo(-w * .1, -h * .72, w * .05, -h * .85); c.lineWidth = Math.max(1.5, h * .04); c.stroke();
    face(c, mood, 0, -h * .56, w * .8, t, 'w'); if (!dead) tie(c, 0, -h * .2, h * .2, '#e63b46'); c.restore();
  };
  // 往右跑的牛，(x, y) 是腳底中心，s 是身長，run 是步伐
  const bull = (c, x, y, s, t, run = 1) => {
    const g = t / 75, bob = run ? Math.abs(Math.sin(g)) * s * .06 : 0, lw = Math.max(1.6, s * .028), A = '#c8642c', D = '#94431b', L = '#ffd9a8';
    c.save(); c.translate(x, y - bob);
    const leg = (lx, ph, col) => { const a = run ? Math.sin(g + ph) * .75 : 0; c.save(); c.translate(lx * s, -s * .27); c.rotate(a); rr(c, -s * .05, -s * .05, s * .1, s * .3, s * .04); ink(c, col, lw); rr(c, -s * .06, s * .18, s * .13, s * .08, s * .02); ink(c, INK, lw * .6); c.restore(); };
    leg(-.24, 2.4, D); leg(.2, .8, D);
    c.beginPath(); c.moveTo(-s * .4, -s * .5); c.quadraticCurveTo(-s * .62, -s * .62 + Math.sin(g) * s * .05, -s * .6, -s * .42); c.lineWidth = lw * 1.6; c.strokeStyle = INK; c.stroke(); dot(c, -s * .6, -s * .41, s * .045, INK);
    const body = () => { c.beginPath(); c.moveTo(-s * .43, -s * .42); c.bezierCurveTo(-s * .46, -s * .66, -s * .16, -s * .6, 0, -s * .68); c.bezierCurveTo(s * .2, -s * .82, s * .42, -s * .66, s * .36, -s * .4); c.bezierCurveTo(s * .3, -s * .16, -s * .4, -s * .1, -s * .43, -s * .42); c.closePath(); };
    body(); c.fillStyle = A; c.fill(); c.save(); c.clip(); c.fillStyle = D; c.beginPath(); c.ellipse(-s * .05, -s * .08, s * .5, s * .16, 0, 0, 7); c.fill(); c.restore(); body(); c.lineWidth = lw; c.strokeStyle = INK; c.stroke();
    leg(-.32, 0, A); leg(.12, 3.6, A);
    // 頭
    c.translate(s * .4, -s * .5 + (run ? Math.sin(g) * s * .02 : 0)); c.rotate(run ? .16 : -.05);
    for (const [hx, fx] of [[-.03, -.05], [.13, .2]]) { c.beginPath(); c.moveTo((hx - .05) * s, -s * .14); c.quadraticCurveTo((hx + (fx < 0 ? -.14 : .02)) * s, -s * .24, fx * s, -s * .38); c.quadraticCurveTo((hx + (fx < 0 ? .02 : .14)) * s, -s * .26, (hx + .05) * s, -s * .14); c.closePath(); ink(c, '#fff6e2', lw); flame(c, fx * s, -s * .36, s * .17, t); }
    c.beginPath(); c.ellipse(-s * .15, -s * .08, s * .09, s * .045, .5, 0, 7); ink(c, D, lw);
    rr(c, -s * .13, -s * .19, s * .34, s * .33, s * .12); ink(c, A, lw);
    rr(c, s * .02, -s * .01, s * .27, s * .18, s * .08); ink(c, L, lw);
    dot(c, s * .2, s * .05, s * .018, INK); dot(c, s * .12, s * .05, s * .018, INK);
    c.beginPath(); c.arc(s * .21, s * .1, s * .045, -.4, Math.PI + .2); c.lineWidth = lw * 1.3; c.strokeStyle = SUN; c.stroke();
    for (const q of [.015, .135]) { c.save(); c.beginPath(); c.ellipse(q * s, -s * .065, s * .04, s * .026, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.clip(); dot(c, (q + .012) * s, -s * .06, s * .018, INK); c.fillStyle = D; c.fillRect((q - .05) * s, -s * .095, s * .1, s * .028); c.restore(); }
    c.lineWidth = lw * 1.4; c.strokeStyle = INK; c.beginPath(); c.moveTo(-s * .04, -s * .13); c.lineTo(s * .05, -s * .105); c.moveTo(s * .19, -s * .13); c.lineTo(s * .11, -s * .105); c.stroke();
    c.restore();
  };
  // 趴在桌邊的熊，(x, y) 是桌緣中心，s 是頭寬，mood：smug、mad、laugh
  const bear = (c, x, y, s, t, mood = 'smug') => {
    const lw = Math.max(1.8, s * .035), A = '#8f6a5a', D = '#6b4a3e', L = '#e8cdb8', up = mood === 'laugh' ? Math.abs(Math.sin(t / 90)) * s * .06 : Math.sin(t / 600) * s * .015;
    c.save(); c.translate(x, y - up);
    for (const q of [-1, 1]) { dot(c, q * s * .36, -s * .72, s * .15, A); c.lineWidth = lw; c.strokeStyle = INK; c.stroke(); dot(c, q * s * .36, -s * .72, s * .075, L); }
    const head = () => { c.beginPath(); c.moveTo(-s * .5, s * .1); c.bezierCurveTo(-s * .58, -s * .5, -s * .4, -s * .86, 0, -s * .86); c.bezierCurveTo(s * .4, -s * .86, s * .58, -s * .5, s * .5, s * .1); c.closePath(); };
    head(); c.fillStyle = A; c.fill(); c.save(); c.clip(); c.fillStyle = D; c.beginPath(); c.ellipse(s * .5, -s * .1, s * .22, s * .7, .2, 0, 7); c.fill(); c.restore(); head(); c.lineWidth = lw; c.strokeStyle = INK; c.stroke();
    // 交易員的遮光帽
    c.beginPath(); c.moveTo(-s * .47, -s * .56); c.quadraticCurveTo(0, -s * .76, s * .47, -s * .56); c.lineTo(s * .54, -s * .4); c.quadraticCurveTo(0, -s * .6, -s * .54, -s * .4); c.closePath(); ink(c, '#e63b46', lw);
    const ey = -s * .33; for (const q of [-1, 1]) {
      if (mood === 'laugh') { c.beginPath(); c.arc(q * s * .2, ey + s * .02, s * .07, Math.PI, 0); c.lineWidth = lw * 1.3; c.stroke(); }
      else { c.beginPath(); c.ellipse(q * s * .2, ey, s * .085, s * .1, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = INK; c.lineWidth = lw * .8; c.stroke(); dot(c, q * s * .2 + s * .02, ey + s * .03, s * .04, INK); c.save(); c.beginPath(); c.ellipse(q * s * .2, ey, s * .085, s * .1, 0, 0, 7); c.clip(); c.fillStyle = D; c.fillRect(q * s * .2 - s * .1, ey - s * .12, s * .2, s * (mood === 'mad' ? .08 : .11)); c.restore(); c.beginPath(); c.moveTo(q * s * .32, ey - s * (mood === 'mad' ? .15 : .1)); c.lineTo(q * s * .1, ey - s * (mood === 'mad' ? .05 : .09)); c.lineWidth = lw * 2; c.stroke(); }
    }
    c.beginPath(); c.ellipse(0, -s * .1, s * .22, s * .16, 0, 0, 7); ink(c, L, lw);
    rr(c, -s * .08, -s * .24, s * .16, s * .1, s * .045); ink(c, INK, 1);
    c.beginPath(); c.lineWidth = lw * 1.2; if (mood === 'laugh') { c.arc(0, -s * .1, s * .1, 0, Math.PI); c.closePath(); c.fillStyle = INK; c.fill(); } else if (mood === 'mad') c.arc(0, s * .02, s * .08, Math.PI + .3, -.3); else { c.moveTo(-s * .08, -s * .05); c.quadraticCurveTo(s * .04, s * .01, s * .11, -s * .09); } c.stroke();
    c.restore();
    for (const q of [-1, 1]) { rr(c, x + q * s * .44 - s * .14, y - s * .1, s * .28, s * .2, s * .09); ink(c, A, lw); for (const k of [-.05, .05]) { c.beginPath(); c.moveTo(x + (q * .44 + k) * s, y + s * .02); c.lineTo(x + (q * .44 + k) * s, y + s * .08); c.lineWidth = lw * .8; c.stroke(); } }
  };
  const cloud = (c, x, y, s, col = '#fff') => { c.fillStyle = col; c.beginPath(); c.arc(x, y, s * .3, 0, 7); c.arc(x + s * .34, y - s * .12, s * .36, 0, 7); c.arc(x + s * .72, y, s * .27, 0, 7); c.rect(x, y, s * .72, s * .28); c.fill(); };
  const rays = (c, x, y, r, a, col, n = 12) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); for (let i = 0; i < n; i++) { const q = i / n * Math.PI * 2, w = Math.PI / n * .5; c.moveTo(0, 0); c.lineTo(Math.cos(q - w) * r, Math.sin(q - w) * r); c.lineTo(Math.cos(q + w) * r, Math.sin(q + w) * r); } c.fill(); c.restore(); };
  const bolt = (c, x, y, h, col) => { c.beginPath(); c.moveTo(x, y); for (const [a, b] of [[-.16, .36], [.02, .36], [-.2, .72], [0, .7], [-.12, 1], [.2, .58], [.03, .58], [.2, .24], [.05, .24], [.14, 0]]) c.lineTo(x + a * h, y + b * h); c.closePath(); c.fillStyle = col; c.fill(); };
  const FONT = "'Bowlby One','Arial Black','PingFang TC','Noto Sans TC',sans-serif", BODY = "Rubik,'PingFang TC','Noto Sans TC',sans-serif";
  // 有墨線的大字，太寬就自動縮小
  const title = (c, s, x, y, size, max, col = '#fff', k = 1) => { c.font = `400 ${size}px ${FONT}`; const w = c.measureText(s).width; if (w > max) size *= max / w; c.font = `400 ${size * k}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = Math.max(5, size * .2); c.strokeStyle = INK; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
  return { look, INK, SUN, LOOK, FONT, BODY, clamp, mix, rr, dot, ink, flame, face, bell, candle, wick, bull, bear, tie, cloud, rays, bolt, title };
})();
