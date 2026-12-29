/* Hold or Rekt：流程和畫面。規則在 engine.js，伺服器介面在 rgs.js，角色在 art.js，文字在 text.js，金額在 money.js。
   每一把開始時就拿到完整結果（round.state 事件），這裡只負責演出來；玩家按什麼都不會改變金額。 */
{
const $ = id => document.getElementById(id);
const E = Engine, KEY = 'hold-or-rekt-3-ui', U = Rgs.UNIT;
const { INK, SUN, FONT, BODY, clamp, mix, rr, dot } = Art;
const TIERS = [0, 15, 40, 100], EXITS = ['SAFE', 'HOLD', 'YOLO'], TICK = .12;   // 大獎分級（每把投入的倍數）
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = () => Math.random();   // 只用在火花、捲動中的假圖案這類裝飾
const money = v => Money.fmt(v), mx = v => (v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, '') + '×';
const back = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2, ease = t => 1 - (1 - t) ** 3;
const pctText = p => (p > 0 ? '+' : p < 0 ? '−' : '') + Math.abs(p) + '%';

/* ---------- 狀態 ---------- */
let S = { amt: 0, exit: 'SAFE', lang: 'en', snd: true };
let L = TXT.en;
let bal = 0, levels = [], busy = true, rep = null;      // rep：重播模式的資料，null 表示正常玩
/* idle → load → spin → win →（ride）→（intro → free 或 call/reveal → tally）→ end → idle */
let phase = 'idle', view = 'reels', mode = 'base';
let clock = 0, last = 0, guard = 0, jobs = [], next = null, fid = 0;
let R = null, board = null, trig = null, feat = null, trigOn = false, amount = 0;                    // 這一把
let cols = [], hit = null, landed = 0, winAt = 0, ringAt = -9e9, quick = false, cam = { s: 0, m: 0 };
let wn = { v: 0, a: 0, b: 0, t: 0, d: 1 }, baseWin = 0;                                              // 跑動的「贏得」，單位是百分之一倍
let spun0 = 0, owed = 0;   // 免費轉：已經開始轉的次數、還沒數進去的加送次數
let week = 0, multNow = 1, totalNow = 0, weeksNow = 0;                                               // 免費轉
let calls = [], rung = 0, miss = 0, pending = null, cardAt = 0, callCam = null;                       // 猜多空
let H = null, rideI = 0, pts = [], acc = 0, diedAt = -9, exitV = 0, holdView = { lo: .7, hi: 1.6 };   // 走勢
let parts = [], floats = [], shake = 0, fx = [], coins = [], T = null, beat = 0;
let bn = -1, spun = 0, hb = -9e9, hbNext = 0, focus = { v: 0, x: 0 }, cele = null, conf = [], fly = [], rings = [], avg = 16;   // 節拍、心跳、聚焦、中獎慶祝

const after = (ms, f) => jobs.push({ t: clock + ms, f });
// 會自己往下走，也可以被「快轉」提早觸發的步驟
const flow = (ms, f) => { const id = ++fid; const go = () => { if (id !== fid) return; fid++; next = null; f(); }; next = () => { jobs = []; go(); }; after(ms, go); };
const stop = () => { jobs = []; fid++; next = null; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* 無痕模式存不了就算了 */ } };
const units = u => money(u * amount / 100);   // 百分之一倍 → 金額

/* ---------- 音效（全部即時合成） ---------- */
let ac = null;
const wake = () => { if (!S.snd) return; try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume().catch(() => {}); } catch { ac = null; } };
const tone = (f, d = .1, type = 'square', vol = .05, to = f, at = 0) => {
  if (!ac || !S.snd) return;
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + .02);
};
const buzz = p => { if (S.snd) try { navigator.vibrate?.(p); } catch { /* 不支援震動 */ } };
const semis = n => 262 * 2 ** (n / 12);
const ding = (n = 0, at = 0) => { tone(semis(19 + n), .7, 'sine', .11, undefined, at); tone(semis(31 + n) * 1.01, .4, 'sine', .05, undefined, at); };
const coin = () => { tone(988, .08, 'square', .05); tone(1319, .22, 'square', .05, 1319, .08); };
const arp = (n, up = 5) => { for (let k = 0; k < n; k++) tone(semis([0, 4, 7, 12, 16, 19, 24, 28, 31][k] + up), .16, 'square', .05, undefined, k * .075); };
// 特色場景的背景節奏
const music = dt => {
  heart(); if (phase === 'tally') return; beat += dt; const hot = waiting();
  if (mode === 'base' && phase !== 'spin') return;
  const n = Math.floor(beat / (mode === 'call' ? 760 : mode === 'free' ? 140 : 250)); if (n === bn) return; bn = n;
  if (mode === 'call') { tone(62, .16, 'sine', .14, 40); tone(58, .14, 'sine', .1, 38, .18); }
  else if (hot) return;   // 等待時只剩心跳
  else if (mode === 'free') { if (n % 2) tone(4200, .016, 'square', .005); else tone(semis([-12, 0, -5, 0, -8, 0, -5, 2][n / 2 % 8]), .12, 'triangle', .055); if (n % 4 === 0) tone(80, .08, 'sine', .12, 45); }
  else if (n % 2) tone(4200, .016, 'square', .006); else tone(74, .11, 'sine', .15, 42);
};
// 正在等的那一根：只有真的還有機會時才會有
const waiting = () => { const c = cols[landed]; return landed < 5 && (phase === 'spin' || phase === 'free') && c && c.hot ? c : null; };
// 心跳：越接近揭曉跳得越快
const heart = () => {
  const c = waiting(); if (!c) return; if (!c.h0) { c.h0 = clock; hbNext = clock; }
  if (clock < hbNext) return; const u = clamp((clock - c.h0) / Math.max(1, c.land - c.h0), 0, 1); hb = clock; hbNext = clock + mix(540, 340, u);
  tone(58, .14, 'sine', mix(.16, .26, u), 38); tone(52, .11, 'sine', mix(.1, .17, u), 34, .1); buzz(u > .6 ? 18 : 8);
};

/* ---------- 介面 ---------- */
const tell = (a, b) => { const m = $('msg'); m.children[0].textContent = a; m.children[1].textContent = b; m.classList.toggle('long', a.length > 19); };
const mood = m => { if (document.body.dataset.mood !== m) document.body.dataset.mood = m; };
const scene = s => { document.body.dataset.scene = s; };
const btn = (id, a, b) => { const e = $(id); e.textContent = a; if (b) { const s = document.createElement('small'); s.textContent = b; e.append(s); } };
const winTo = (u, d = 500) => { if (u !== wn.b) wn = { v: wn.v, a: wn.v, b: u, t: clock, d: calm ? 1 : d }; };
const winSet = u => { wn = { v: u, a: u, b: u, t: clock, d: 1 }; };
// 字太長就縮小，任何幣別、任何視窗都不會被切掉
const fit = e => { e.style.fontSize = ''; const c = e.clientWidth, w = e.scrollWidth; if (c && w > c + 1) e.style.fontSize = Math.max(8, parseFloat(getComputedStyle(e).fontSize) * c / w) + 'px'; };
const fitAll = () => document.querySelectorAll('h1,#bal,#win,#bet,.amt small,.opts b,.opts small,.pay').forEach(fit);
let shownWin = '';
const winUi = () => { const q = clamp((clock - wn.t) / wn.d, 0, 1); wn.v = q < 1 ? mix(wn.a, wn.b, q) : wn.b; const s = q < 1 ? Money.run(wn.v * amount / 100) : units(wn.b); if (s !== shownWin) { const n = s.length !== shownWin.length || q === 1; $('win').textContent = shownWin = s; if (n) fit($('win')); } };
const BTNS = { idle: ['spin'], load: ['spin'], spin: ['spin'], win: ['go'], ride: ['go'], intro: ['go'], free: ['all', 'go'], call: ['short', 'long'], reveal: ['short', 'long'], tally: ['go'], end: ['spin'] };
const inFeat = () => mode !== 'base' || (phase === 'tally' && !!feat);
const ui = () => {
  $('bal').textContent = money(bal); $('bet').textContent = money(rep ? amount : phase === 'idle' ? S.amt : amount); $('boxBal').hidden = !!rep;
  for (const b of $('act').children) b.hidden = !BTNS[phase].includes(b.id);
  const idle = phase === 'idle' && !busy;
  $('spin').textContent = phase === 'spin' ? L.stop : phase === 'load' ? L.wait1 : rep && rep.done ? L.again : L.spin; $('spin').classList.toggle('lt', phase === 'spin'); $('spin').disabled = phase === 'load' || phase === 'end' || (phase === 'idle' && busy);
  const f = inFeat(); $('rowInfo').hidden = !f; $('rowExit').hidden = f || !!rep; $('rowBet').hidden = !!rep; $('rowRep').hidden = !rep || f;
  for (const b of $('rowExit').children) { b.setAttribute('aria-checked', b.dataset.e === S.exit); b.disabled = !idle; }
  const i = levels.indexOf(S.amt); $('less').disabled = !idle || i <= 0; $('more').disabled = !idle || i < 0 || i >= levels.length - 1; $('openFeat').disabled = !idle; $('demo').hidden = !!rep; $('demo').disabled = !idle;
  btn('go', phase === 'intro' ? L.go : T && T.done ? L.next : L.skip); btn('all', L.skipAll);
  btn('short', '▼ ' + L.short, L.shortS); btn('long', '▲ ' + L.long, L.longS); $('short').disabled = $('long').disabled = phase !== 'call' || !!rep;
  if (f) info(); fitAll();
};
// 還剩幾次免費轉：不含正在轉的這一次，所以最後一次轉的時候是 0
const left = () => Math.max(0, weeksNow - spun0);
// 特色進行中的三格資訊，數字變了就彈一下
const info = () => {
  const c = feat === 'free'
    ? [[L.left, String(left() - owed)], [L.multi, multNow + '×'], [L.sum, units(totalNow)]]
    : [[L.now, E.LADDER[rung] + '×'], [L.nextStep, rung + 1 < E.LADDER.length ? E.LADDER[rung + 1] + '×' : '–'], [L.lives, '●'.repeat(Math.max(0, E.MISSES - 1 - miss)) || '0']];
  $('rowInfo').className = 'opts ' + feat; [...$('rowInfo').children].forEach((p, i) => { p.children[0].textContent = c[i][0]; const b = p.children[1]; if (b.textContent !== c[i][1]) { b.textContent = c[i][1]; fit(b); p.classList.remove('hop'); void p.offsetWidth; p.classList.add('hop'); } });
};
const icon = () => {
  $('snd').innerHTML = `<svg viewBox="0 0 24 24"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>${S.snd ? '<path d="M15.5 9a4.5 4.5 0 010 6M18.3 6.5a8 8 0 010 11"/>' : '<path d="M16 9.5l5 5M21 9.5l-5 5"/>'}</svg>`;
  $('snd').setAttribute('aria-label', L.snd[S.snd ? 0 : 1]);
};
const words = () => {
  L = TXT[S.lang] || TXT.en;
  document.documentElement.lang = S.lang === 'zh' ? 'zh-Hant-TW' : 'en';
  document.querySelectorAll('[data-t]').forEach(e => { e.textContent = L[e.dataset.t]; });
  $('less').setAttribute('aria-label', L.less); $('more').setAttribute('aria-label', L.more); $('openRules').setAttribute('aria-label', L.rules); $('rowExit').setAttribute('aria-label', L.exitL);
  $('rowExit').innerHTML = EXITS.map(m => `<button type="button" role="radio" data-e="${m}"><b>${L.exit[m][0]}</b><small>${L.exit[m][1]}</small></button>`).join('');
  icon(); repUi(); ui();
};
// 重播模式的資料列
const repUi = () => {
  if (!rep) return; const l = L.rep, c = amount * E.MODES[rep.mode].cost;
  $('rowRep').innerHTML = `<p><span>${l.t}</span><span>${L.modes[rep.mode]}</span></p><p><span>${l.a}</span><span>${money(amount)}</span></p><p><span>${l.c}</span><span>${money(c)}</span></p><small>${l.d}</small>${rep.preview ? `<button type="button" id="leave">${l.leave}</button>` : ''}`;
  if (rep.preview) $('leave').onclick = leaveReplay;
};

/* ---------- 對話框和規則 ---------- */
let dlgBack = null;
const closeDlg = () => { $('dlg').hidden = true; dlgBack?.focus?.(); };
const dialog = (title, body, btns, cls = '') => {
  if ($('dlg').hidden) dlgBack = document.activeElement;
  const d = $('dlg').firstElementChild; d.innerHTML = '<h2 id="dlgT"></h2><p></p><div class="btns"></div>'; d.children[0].textContent = title; d.children[1].textContent = body; d.children[1].hidden = !body; d.children[2].className = 'btns ' + cls;
  btns.forEach(([t, f, c]) => { const b = document.createElement('button'); b.type = 'button'; if (typeof t === 'function') t(b); else b.textContent = t; if (c) b.className = c; b.onclick = () => { closeDlg(); f && f(); }; d.children[2].append(b); });
  $('dlg').hidden = false; d.children[2].firstElementChild.focus();
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const rules = () => {
  const r = L.R, ul = a => `<ul>${a.map(s => `<li>${esc(s)}</li>`).join('')}</ul>`, h = t => `<h3>${esc(t)}</h3>`, p = t => `<p>${esc(t)}</p>`;
  $('sheet').innerHTML = `<header class="row"><h2 id="ptitle">${L.rules}</h2><button class="ic" id="closeRules" type="button" aria-label="${L.close}"><svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19"/></svg></button></header>
  <p><b>${esc(r.virt)}</b></p>${h(r.how[0])}${ul(r.how[1])}
  ${h(r.moT)}<table><thead><tr>${r.mo.map(t => `<th>${t}</th>`).join('')}</tr></thead><tbody>${Object.entries(E.MODES).map(([k, m]) => `<tr><td>${L.modes[k]}</td><td>${m.cost}×</td><td>${m.rtp.toFixed(2)}%</td><td>${m.max.toLocaleString('en-US')}×</td></tr>`).join('')}</tbody></table>${p(r.moP)}${p(r.feP)}
  ${h(r.patT)}${p(r.patP)}<ul class="pats" id="pats">${E.PATTERNS.map(q => `<li><button type="button" data-p="${q.id}"><canvas></canvas><span><b>${L.p[q.id][0]}</b>${L.p[q.id][1]}</span><i>${q.pay}×</i></button></li>`).join('')}</ul>
  ${h(r.symT)}${p(r.symP)}<div class="syms">${E.SYMS.map(s => `<div><canvas></canvas><b>${L.sym[s.id]}</b>${pctText(s.pct)}</div>`).join('')}</div>
  ${h(r.exT)}${p(r.exP)}${EXITS.map(k => `<p><b>${L.modes[k]}</b><br>${esc(r.ex[k])}</p>`).join('')}
  ${h(r.frT)}${ul(r.fr)}${h(r.caT)}${ul(r.ca)}${h(r.maxT)}${p(r.maxP)}
  ${h(r.uiT)}<ul>${r.ui.map(([a, b]) => `<li><b>${esc(a)}</b> ${esc(b)}</li>`).join('')}</ul>${h(r.diT)}${ul(r.di)}`;
  $('sheet').querySelectorAll('.pats canvas').forEach((c, i) => mini(c, E.PATTERNS[i])); $('sheet').querySelectorAll('.syms canvas').forEach((c, i) => face1(c, E.SYMS[i]));
  $('closeRules').onclick = () => { $('sheet').hidden = true; $('openRules').focus(); };
  $('pats').onclick = e => { const b = e.target.closest('button'); if (!b || !can()) return; $('sheet').hidden = true; show(Rgs.pattern(E.PATTERNS.find(q => q.id === b.dataset.p).eg, S.amt), true); };
  $('sheet').hidden = false; $('sheet').scrollTop = 0; $('closeRules').focus();
};
const features = () => {
  if (!can()) return;
  const card = (m, pic, s) => [b => { b.innerHTML = `<canvas></canvas><span><b>${L.modes[m]}</b>${s}<br><i>${money(S.amt * E.MODES[m].cost)}</i></span>`; thumb(b.firstElementChild, pic); }, () => confirm1(m), 'pick'];
  dialog(L.feats, '', [card('BULL_RUN', 'free', L.freeS), card('LONG_SHORT', 'call', L.callS), [L.back, null, 'alt']]);
};
const confirm1 = m => { const x = E.MODES[m].cost, c = money(S.amt * x); dialog(L.confT(L.modes[m]), L.confP(c, x), [[L.confGo(c), () => play(m)], [L.back, null, 'alt']]); };
const demos = () => { if (can()) dialog(L.demo, L.demoP, [...L.demos.map(([k, t]) => [t, () => demo(k), k === 'reset' || k === 'lang' ? 'alt' : '']), [L.close, null, 'alt']], 'many'); };

/* ---------- 一把的流程 ---------- */
const setPhase = (p, wait = 0) => { phase = p; guard = clock + wait; ui(); };
const ready = p => phase === p && clock >= guard;
const can = () => ready('idle') && !busy;
const sumPct = r => r.syms.reduce((t, s) => t + E.pct(s), 0);
const RND = s => ({ syms: [...s.syms], bells: s.bells.map(Boolean) });
const hitOf = e => e && e.pattern ? { p: E.PATTERNS.find(p => p.id === e.pattern), at: e.at } : null;

// 伺服器送來的事件 → 這一把要演的東西
const parse = (round, isDemo) => {
  const q = { demo: isDemo, mode: round.mode, amount: round.amount, payout: round.payoutMultiplier, active: round.active, weeks: [], calls: [] };
  for (const e of round.state) {
    if (e.type === 'board') q.board = RND(e); else if (e.type === 'pattern') q.pattern = { ...hitOf(e), win: e.win }; else if (e.type === 'ride') q.ride = e;
    else if (e.type === 'freeStart') q.start = e.weeks; else if (e.type === 'week') q.weeks.push({ ...e, ...RND(e), hit: hitOf(e) }); else if (e.type === 'freeEnd') q.freeWin = e.win;
    else if (e.type === 'callStart') q.callStart = e; else if (e.type === 'call') q.calls.push(e); else if (e.type === 'callEnd') q.callWin = e.win;
  }
  return q;
};
const show = (round, isDemo = false) => {
  stop(); wake(); R = parse(round, isDemo); amount = R.amount; H = null; parts = []; floats = []; T = null; cele = null; conf = []; fly = []; rings = []; coins = []; mode = 'base'; mood(''); scene(''); trigOn = false; winSet(0); baseWin = 0;
  trig = R.board; feat = R.weeks.length ? 'free' : R.callWin ? 'call' : null; week = 0; multNow = 1; totalNow = 0; weeksNow = R.start || 0; spun0 = owed = 0; rung = miss = 0; calls = [];
  if (!R.board) return enter(feat);
  reels(R.board, R.pattern, calm ? 150 : 540, calm ? 90 : 250); tell(...L.rolling); $('cv').setAttribute('aria-label', ''); setPhase('spin', 120); tone(220, .12, 'triangle', .08, 440);
};
const play = async m => {
  if (!can()) return; wake();
  const cost = S.amt * E.MODES[m].cost; if (cost > bal) return dialog(L.lowT, L.lowP(money(cost), money(bal)), [[L.ok, null], [L.refill, () => demo('reset'), 'alt']]);   // 不夠就不送出
  amount = S.amt; setPhase('load');
  try { const r = await Rgs.play({ mode: m, amount: S.amt }); bal = r.balance.amount; show(r.round); } catch { setPhase('idle'); dialog(L.errT, L.errP, [[L.reload, () => location.reload()], [L.back, null, 'alt']]); }
};
const demo = async k => {
  if (!can()) return; const pick = (m, t) => Rgs.sample(m, t, S.amt).then(r => show(r, true)).catch(() => {});
  const over = (n, c) => +((/~(\d+)/.exec(c) || [])[1] ?? -1) >= n;
  if (k === 'free') pick('SAFE', (c, p) => /F/.test(c) && p < 30000 && p > 2000); if (k === 'call') pick('SAFE', (c, p) => /L/.test(c) && p >= 1200);
  if (k === 'hold') pick('HOLD', c => over(200, c) && !/[FL]/.test(c)); if (k === 'yolo') pick('YOLO', c => over(500, c) && !/[FL]/.test(c)); if (k === 'rekt') pick('YOLO', c => /~0\./.test(c) && !/[FL]/.test(c)); if (k === 'max') pick('BULL_RUN', (c, p) => p >= E.MAXWIN);
  if (k === 'lang') { S.lang = S.lang === 'zh' ? 'en' : 'zh'; save(); words(); tell(...L.hello); }
  if (k === 'reset') { bal = (await Rgs.reset()).balance.amount; ui(); tell(...L.hello); }
  if (k === 'replay') { const l = Rgs.last(); if (l) startReplay({ ...l, event: l.id, preview: true }); else startReplay({ mode: 'HOLD', event: 1, amount: S.amt, preview: true }); }
};

// 在已經停下的 K 棒後面，再來一根最多「保證」能成什麼型態。held 是現在就已經保證的
const sure = a => { if (a.length === 5) { const h = E.evaluate(a); return h ? h.p.pay : 0; } return Math.min(...E.SYMS.map(s => sure([...a, s.id]))); };
const prize = a => {
  let x = 0, w = []; for (const s of E.SYMS) { const g = sure([...a, s.id]); if (g > x) { x = g; w = [s.id]; } else if (g === x && x) w.push(s.id); }
  const ok = x >= (mode === 'free' ? 10 : a.every(s => E.pct(s) < 0) ? 3 : 4) && x >= 2 * sure(a) && w.length < 5;
  return ok ? { x, k: w.join('') === 'M' ? 'moon' : w.every(s => E.pct(s) > 0) ? 'up' : w.every(s => E.pct(s) < 0) ? 'down' : 'any' } : null;
};
// 跟著目標走的鏡頭：起步和停下都是漸進的，不會突然跳一下。t 是大約要多久（毫秒）
const damp = (o, k, vk, to, dt, t) => { const w = 2 / t, x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x ** 3), d = o[k] - to, q = ((o[vk] || 0) + w * d) * dt; o[vk] = ((o[vk] || 0) - w * q) * e; o[k] = to + (d + q) * e; };
// 停輪：從當下的速度一路減到零，中間沒有忽快忽慢。落地時間固定，節奏才會齊
const brake = c => {
  const hot = !!c.hot, v = Math.max(4, c.v) / 1000; let d = calm ? 120 : hot ? 860 : mode === 'free' ? 380 : 460;
  c.from = c.pos; c.goal = calm ? Math.floor(c.pos) + 1 : Math.max(Math.floor(c.pos + v * d / 2), Math.ceil(c.pos + 1.7)); const far = c.goal - c.from; if (!calm && v * d < far * 2) d = far * 2 / v;
  c.st = 'stop'; c.t = clock; c.d = d; c.n = Math.max(2, v * d / far);
};
// 讓五個轉輪開始轉；差一個就觸發特色或大獎時，後面的轉輪會放慢
const reels = (r, h, first, gap) => {
  board = r; hit = h ? { p: h.p, at: h.at } : null; landed = 0; quick = false; winAt = 0; view = 'reels'; cam = { s: 0, m: 0, vs: 0, vm: 0 };
  let at = first + (calm ? 120 : mode === 'free' ? 380 : 460) - gap; const brakeAt = at + gap - first; spun = clock; beat = 0; bn = -1;   // at 是落地時間，全部排在拍子上
  cols = r.syms.map((id, i) => {
    const a = r.syms.slice(0, i), nb = r.bells.slice(0, i).filter(Boolean).length, nc = a.filter(s => s === 'C').length;
    const pz = calm || i < 2 ? null : prize(a), hot = calm || i < 2 ? null : mode === 'base' && nb === 2 ? 'bell' : mode === 'base' && nc === 2 ? 'crash' : pz ? 'win' : null;
    at += !hot ? gap : mode === 'free' ? 980 : i === 4 ? 1500 : 1000;
    const seed = Array.from({ length: 24 }, () => { const q = E.spin(rnd, mode === 'free' ? 'bull' : 'w'); return [q.syms[0], q.bells[0]]; });
    return { id, bell: r.bells[i], hot, pz, st: 'spin', pos: rnd() * 20, seed, t: 0, v: 0, land: clock + at, at: clock + at - (hot ? 860 : brakeAt) };
  });
};
const setBoard = (r, h) => { board = r; hit = h ? { p: h.p, at: h.at } : null; cols = r.syms.map((id, i) => ({ id, bell: r.bells[i], st: 'set', t: -9999, pos: 0, seed: [] })); landed = 5; winAt = clock - 9999; view = 'reels'; };
const stopAll = () => {
  if (quick || clock < guard) return; quick = true;
  cols.filter(c => c.st === 'spin').forEach((c, i) => { c.at = Math.min(c.at, clock + i * 60); c.hot = null; });
};
const land = i => {
  landed++; const c = cols[i], p = E.pct(c.id), t = board.syms.slice(0, i + 1).reduce((a, s) => a + E.pct(s), 0);
  tone(semis(5 + t * .55), .13, 'square', .05); tone(90, .07, 'sine', .16, 50); if (i === 4) tone(66, .32, 'sine', .26, 30); buzz(c.id === 'M' ? 25 : i === 4 ? 20 : 10);
  if (c.id === 'M') { tone(semis(17), .25, 'sawtooth', .04, semis(29), .03); burst(i, 8, '#ff7a1a'); }
  if (c.id === 'C' && !calm) shake = 7;
  if (c.bell) { c.ring = clock; ding(board.bells.slice(0, i).filter(Boolean).length * 4); burst(i, 5, SUN); buzz(30); }
  const h = cols[i + 1]?.hot; if (h && phase === 'spin') { tell(...(h === 'bell' ? L.hotBell : h === 'crash' ? L.hotCrash : L.tense(cols[i + 1].pz.x, cols[i + 1].pz.k))); tone(140, Math.max(.3, (cols[i + 1].land - clock) / 1000), 'sawtooth', .03, 520); }
  if (landed === 5) after(calm ? 100 : mode === 'free' ? (hit ? 260 : 120) : hit ? (quick ? 160 : 420) : feat ? 260 : 110, settle);   // 沒中很快收掉，中獎先停一下
};
const settle = () => {
  winAt = clock; if (mode === 'free') return weekEnd();
  $('cv').setAttribute('aria-label', L.canvas + ': ' + board.syms.map(s => L.sym[s]).join(', '));
  if (!R.pattern) { if (feat) return trigger(); tell(...L.lose(pctText(sumPct(board)))); return finish(true); }
  const x = R.pattern.p.pay, name = L.p[R.pattern.p.id][0]; x > 1 ? arp(x >= 25 ? 9 : x >= 5 ? 6 : 4) : tone(semis(12), .18, 'triangle', .07);   // 1 倍只是拿回本金，不慶祝
  if (x > 1) { hit.at.forEach(i => burst(i, Math.min(20, 4 + x), SUN)); buzz(x >= 10 ? [40, 40, 40, 40, 120] : 40); if (!R.ride) celebrate(x, R.pattern.win, hit.at); } if (x >= 10 && !calm) shake = 5;
  winTo(R.pattern.win, x > 1 && !calm && !R.ride ? 760 : 450); tell(...L.pat(name, x, units(R.pattern.win))); setPhase('win', 120);
  if (R.ride) return flow(calm ? 500 : 950, ride);
  if (x >= TIERS[1]) return flow(1000, () => tally(R.pattern.win, 0, name, afterWin));
  flow(feat ? 1100 : x >= 5 ? 1500 : x > 1 ? 900 : 480, afterWin);
};
const afterWin = () => { baseWin = R.ride ? R.ride.win : R.pattern.win; feat ? trigger() : finish(); };
const trigger = () => {
  view = 'reels'; trigOn = true; ringAt = clock; setPhase('intro', 250);
  if (feat === 'free') { tell(...L.bells); for (let k = 0; k < 7; k++) ding(k % 2 * 5, k * .16); } else { tell(...L.crash3); if (!calm) shake = 14; tone(120, 1.2, 'sawtooth', .1, 28); }
  buzz([60, 60, 60, 60, 160]); flow(calm ? 700 : 1450, () => enter(feat));
};
const finish = none => {
  trigOn = false; winTo(R.payout, 300); setPhase('end');
  if (!none) tell(...(R.payout ? L.total(units(R.payout)) : L.nothing));
  const q = R, end = () => { if (q !== R) return; if (rep) { rep.done = true; tell(L.rep.t, q.payout ? L.total(units(q.payout))[0] : L.nothing[0]); } else if (q.demo && !none) tell(L.demoTag[0], L.demoTag[1]); setPhase('idle', 80); };
  if (q.demo || rep || !q.active) return after(rep || q.demo ? 700 : none ? 80 : 160, end);
  Rgs.endRound().then(r => { bal = r.balance.amount; if (q.payout > 100 * costOf(q.mode)) coin(); ui(); after(200, end); }).catch(() => dialog(L.errT, L.errP, [[L.reload, () => location.reload()]]));
};

/* ---------- 出場策略：獎金沿著走勢跑到事先定好的倍數 ---------- */
const ride = () => {
  H = { v: 1, dead: false }; rideI = 0; pts = [1]; acc = 0; diedAt = -9; exitV = 1; parts = []; floats = []; holdView = { lo: .7, hi: 1.6 };
  view = 'hold'; mood('up'); tell(...L.ride[R.mode]); setPhase('ride', 200); tone(330, .2, 'triangle', .09, 660); next = rideEnd;
};
const rideTick = dt => {
  if (H.done) return; acc += dt / 1000;
  while (acc >= TICK && !H.done) {
    acc -= TICK; rideI++; const p = R.ride.path; if (rideI >= p.length - 1) return rideEnd();
    exitV = H.v = p[rideI] / 100; pts.push(H.v); if (pts.length > 90) pts.shift(); winSet(Math.round(R.pattern.win * H.v));
    if (rideI % 3 === 0) tone(semis(clamp(3 + Math.log2(H.v) * 9, -12, 34)), .06, 'triangle', .07); mood(H.v >= 1 ? 'up' : 'down');
  }
};
const rideEnd = () => {
  const r = R.ride, v = r.final / 100; next = null; H.done = true; acc = 0;
  if (!v) { diedAt = clock; H.dead = true; if (!calm) shake = 16; mood('dead'); tell(...L.rekt); tone(400, .5, 'sawtooth', .12, 40); tone(70, .6, 'sine', .3, 30, .08); buzz([90, 40, 160]); winTo(0, 250); }
  else { exitV = H.v = v; pts.push(v); mood(v >= 1 ? 'up' : 'down'); winTo(r.win, 250); tell(...(v < 1 ? L.cut : L.sold)(mx(v), units(r.win))); if (v >= 1) { coin(); for (let k = 0; k < 24; k++) spark(.72, .5, SUN); buzz(40); if (r.win >= 200) { cheer(r.win / 100, [[.72, .5]]); arp(r.win >= 500 ? 6 : 4); } } else tone(300, .35, 'sawtooth', .08, 110); }
  setPhase('ride', 250); const big = r.win >= TIERS[1] * 100;
  flow(calm ? 900 : 1500, () => { const go = () => { mood(''); setBoard(trig, R.pattern); afterWin(); }; big ? tally(r.win, 0, L.p[R.pattern.p.id][0], go) : go(); });
};

/* ---------- 進場 ---------- */
const enter = kind => {
  const d = calm ? 0 : kind === 'free' ? 780 : 560; setPhase('intro', 200);
  if (!calm) { fx.push({ k: kind === 'free' ? 'charge' : 'storm', t: clock, d: kind === 'free' ? 1450 : 1250 }); }
  if (kind === 'free') for (let k = 0; k < 14; k++) tone(70 + k % 2 * 25, .09, 'sine', .2, 40, k * .085); else { tone(900, .5, 'sawtooth', .09, 40, .5); tone(50, 1.2, 'sine', .3, 28, .55); }
  after(d, () => { scene(kind); mode = kind; view = 'card'; cardAt = clock; tell(...(kind === 'free' ? L.freeIn(R.start) : L.callIn)); ui(); if (kind === 'free') arp(7, 0); });
  flow(d + 3000, () => { scene(kind); mode = kind; parts = []; if (kind === 'free') { week = 0; weekStart(); } else { winTo(baseWin + R.callStart.win); ask(); } });
};

/* ---------- 牛市免費轉 ---------- */
const weekStart = () => {
  const w = R.weeks[week]; floats = []; reels(w, w.hit, calm ? 100 : 320, calm ? 50 : 140);
  spun0 = week + 1; owed = 0; tell(...L.wRoll(left())); setPhase('free', 100);
};
const weekEnd = () => {
  const w = R.weeks[week], i = week; let d = 0;
  if (w.green) { d = 560; after(90, () => { multNow = w.mult; info(); tell(...L.wUp(w.mult)); pop(w.mult + '×', .5, .36, 54, SUN); [0, 4, 7].forEach((n, k) => tone(semis(n + Math.min(14, w.mult) + 5), .12, 'square', .05, undefined, k * .05)); buzz(20); }); }
  else { d = 320; tell(...L.wDown); }
  if (w.hit) { after(d, () => { totalNow = w.total; winTo(baseWin + w.total); info(); tell(...L.wPay(L.p[w.hit.p.id][0], w.hit.p.pay, w.mult, units(w.win))); pop('+' + units(w.win), .5, .55, 40, '#fff'); w.hit.at.forEach(k => burst(k, 7, SUN)); arp(w.win >= 1500 ? 6 : 4); if (w.win >= 200) cheer(Math.min(w.win / 100, 4), w.hit.at.map(k => [(k + .5) / 5, (cols[k].cy || HH / 2) / HH])); if (w.win >= 1000 && !calm) rings.push({ x: mid.sx + W / 2, y: mid.sy + HH * .45, t: clock, d: 620, r: W * .6, col: SUN }); if (w.win >= 1500 && !calm) shake = 8; }); d += 950; }
  if (w.add) { after(d, () => { weeksNow = w.weeks; ringAt = clock; tell(...L.wAdd(w.add)); pop('+' + w.add, .5, .4, 60, '#ffcf33'); buzz(30); if (calm) { info(); return ding(5); } owed = w.add; for (let k = 1; k <= w.add; k++) after(k * 130, () => { owed = w.add - k; info(); ding(k * 2 + 2); }); }); d += 1000; }
  flow(calm ? d * .7 + 200 : d + 260, () => { multNow = w.mult; totalNow = w.total; weeksNow = w.weeks; winTo(baseWin + w.total); week = i + 1; week < R.weeks.length ? weekStart() : freeEnd(); });
};
const freeEnd = () => { stop(); week = R.weeks.length - 1; spun0 = week + 1; owed = 0; const w = R.weeks[week]; multNow = w.mult; weeksNow = w.weeks; totalNow = R.freeWin; tally(R.freeWin, baseWin, L.sumFree, afterFeat); };

/* ---------- 猜多空：對或錯已經定了，選哪邊只影響看到的顏色 ---------- */
const ask = () => { view = 'call'; pending = null; tell(...L.ask(calls.length + 1, E.MISSES - miss)); setPhase('call', 120); if (rep) after(calm ? 300 : 800, () => choose(calls.length % 2 === 0)); };
const SIZE = { 3: ['x', 's'], 6: ['X', 'B'], 10: ['C', 'M'] };
const choose = long => {
  if (!ready('call')) return; const c = R.calls[calls.length];
  pending = { long, right: c.right, id: SIZE[c.size][c.right === long ? 1 : 0], c, t: clock }; tell(...L.wait); setPhase('reveal'); buzz(15);
  if (!calm) for (let k = 0; k < 9; k++) tone(300 + k * 45, .05, 'triangle', .07, undefined, .95 * (1 - (1 - k / 9) ** 1.6));
  after(calm ? 300 : 1000, reveal);
};
const reveal = () => {
  const { c, id, long } = pending, ok = c.right; calls.push({ id, ok, long, t: clock }); pending = null;
  if (ok) { rung = c.step; winTo(baseWin + c.win); tell(...L.right(E.LADDER[rung])); arp(3 + Math.min(4, rung), rung * 2); pop('+' + (E.LADDER[rung] - E.LADDER[rung - 1]) + '×', .4, .3, 46, SUN); for (let k = 0; k < 14; k++) spark(.4, .5, SUN); buzz(40); }
  else { miss++; tell(...(miss >= E.MISSES ? L.over : L.wrong)); tone(300, .45, 'sawtooth', .1, 60); if (!calm) shake = 12; buzz([80, 40, 80]); }
  info(); const end = calls.length >= R.calls.length; if (rung === E.LADDER.length - 1) after(500, () => tell(...L.top));
  after(end ? 1500 : 900, end ? () => tally(R.callWin, baseWin, L.sumCall, afterFeat) : ask);
};

/* ---------- 結算：win 是這一段贏的，from 是之前已經贏到的 ---------- */
const tally = (win, from, name, then) => {
  const x = win / 100, c0 = costOf(R.mode), th = c0 > 1 ? [0, 2 * c0, 5 * c0, 14 * c0] : TIERS, k = th.filter(t => x >= t).length - 1, quiet = from + win <= 100 * c0;   // 直接開特色時，跟花掉的比；沒賺就安靜結算
  cele = null; conf = []; fly = []; rings = [];
  T = { x, th, quiet, from, name, then, t: clock, d: calm ? 400 : quiet ? 900 : 1100 + k * 1150, boom: 0, tier: 0, tierAt: clock, done: false, tick: 0, max: from + win >= E.MODES[R.mode].max * 100 && R.payout >= E.MODES[R.mode].max * 100 }; coins = []; winSet(from); setPhase('tally', 200); tell(name, `${x}×`);
};
const tallyStep = dt => {
  const p = clamp((clock - T.t) / T.d, 0, 1), x = T.x * (p < 1 ? p ** 1.5 : 1), k = T.th.filter(t => x >= t).length - 1; T.now = x; winSet(T.from + x * 100);
  if (k > T.tier) { T.tier = k; T.tierAt = clock; arp(5 + k, k * 2); tone(60, .5, 'sine', .25, 30); buzz([50, 30, 90]); if (!calm) { for (let i = 0; i < lim(26); i++) fountain(k); blast(k); } }
  T.tick += dt; if (!T.done && T.tick > 60) { T.tick = 0; tone(semis(8 + p * 20), .04, 'square', T.quiet ? .015 : .03); if (!calm && !T.quiet) for (let i = 0; i <= T.tier; i++) fountain(T.tier); }
  if (!calm && T.tier === 3 && clock > T.boom) { T.boom = clock + 460; firework(); }
  if (p === 1 && !T.done) { T.done = true; if (T.max) T.tierAt = clock; if (T.quiet) tone(semis(12), .2, 'triangle', .06); else { coin(); if (!calm) { rings.push({ x: mid.x, y: mid.h * .42, t: clock, d: 700, r: Math.min(mid.w, 760) * .7, col: '#fff' }); if (T.tier) { rain(lim(16 + T.tier * 14)); blast(T.tier); } } } ui(); const f = T.then; flow(2400, () => { T = null; f(); }); }
};
const afterFeat = () => { mode = 'base'; scene(''); floats = []; trigOn = false; if (trig) setBoard(trig, R.pattern); else setBoard(OPENING, null); finish(); };
const goOn = () => {
  if (clock < guard) return;
  if (T && !T.done) { T.t = clock - T.d; return; }
  if (phase === 'free' && landed < 5) return stopAll();
  if (['win', 'ride', 'intro', 'free', 'tally'].includes(phase) && next) next();
};

/* ---------- 重播 ---------- */
const startReplay = async q => {
  rep = { mode: E.MODES[q.mode] ? q.mode : 'SAFE', event: q.event, preview: q.preview, done: false }; amount = q.amount; busy = true; words();
  try { const r = await Rgs.replay(rep.mode, rep.event); rep.round = { mode: rep.mode, amount, payoutMultiplier: r.payoutMultiplier, active: false, state: r.state }; busy = false; winSet(0); setBoard(OPENING, null); tell(L.rep.t, L.modes[rep.mode]); ui(); }
  catch { dialog(L.errT, L.errP, [[L.reload, () => location.reload()]]); }
};
const leaveReplay = () => { if (phase !== 'idle') return; rep = null; amount = S.amt; winSet(0); setBoard(OPENING, null); mood(''); scene(''); words(); tell(...L.hello); };

/* ---------- 舞台畫布 ---------- */
const cv = $('cv'), cx = cv.getContext('2d'), fv = $('fx'), fc = fv.getContext('2d');
let W = 0, HH = 0, dpr = 1, PW = 0, PH = 0, fd = 1, mid = { x: 0, w: 0, h: 0 };
const size = () => {
  const r = cv.parentElement; W = r.clientWidth; HH = r.clientHeight; dpr = Math.min(3, window.devicePixelRatio || 1); cv.width = Math.round(W * dpr); cv.height = Math.round(HH * dpr);
  PW = window.innerWidth; PH = window.innerHeight; fd = Math.min(PW > 700 ? 1.5 : 2, window.devicePixelRatio || 1); fv.width = Math.round(PW * fd); fv.height = Math.round(PH * fd);
  const b = r.getBoundingClientRect(), a = $('act').getBoundingClientRect(); const wide = PW > PH; mid = { ...mid, x: b.left + b.width / 2 || PW / 2, w: b.width || PW, h: wide ? PH * .97 : a.top > 100 ? a.top : PH * .82, sx: b.left, sy: b.top }; aim(); fitAll();
};
const aim = () => { const r = $('win').getBoundingClientRect(); mid.wx = r.left + r.width - Math.min(18, r.width / 2); mid.wy = r.top + r.height / 2; };   // 金幣要飛去的地方
const mini = (c, p) => {
  const w = 112, h = 56, g = c.getContext('2d'); c.width = w * 3; c.height = h * 3; g.scale(3, 3);
  const a = [...p.eg], at = E.evaluate(a).at; let v = 0, lo = 0, hi = 0; a.forEach(s => { v += E.pct(s); lo = Math.min(lo, v); hi = Math.max(hi, v); });
  const s = Math.min(3.2, (h - 14) / (hi - lo)); v = 0;
  a.forEach((id, i) => { const y = q => h / 2 - (q - (lo + hi) / 2) * s, o = v; v += E.pct(id); g.globalAlpha = at.includes(i) ? 1 : .3; Art.candle(g, id, 12 + i * 22, Math.min(y(o), y(v)), Math.max(y(o), y(v)), 14, 0, { plain: true, wick: .22 }); });
};
const thumb = (c, k) => {
  const g = c.getContext('2d'); c.width = 336; c.height = 252; g.scale(3, 3);
  if (k === 'free') { g.fillStyle = '#9fdcff'; g.fillRect(0, 0, 112, 84); g.fillStyle = '#6cc75f'; g.fillRect(0, 66, 112, 18); Art.bull(g, 54, 74, 74, 0, 0); Art.bell(g, 20, 10, 20, .2); }
  else { g.fillStyle = '#252a63'; g.fillRect(0, 0, 112, 84); Art.bolt(g, 94, 6, 44, '#ffe066'); Art.bear(g, 50, 74, 66, 0, 'smug'); }
};
const face1 = (c, s) => { const g = c.getContext('2d'); c.width = 168; c.height = 234; g.scale(3, 3); const h = Math.max(12, Math.abs(s.pct) * 4.4); Art.candle(g, s.id, 28, 46 - h / 2, 46 + h / 2, 30, 500, { wick: .22 }); };

const zoom = () => clamp(Math.min(W, HH) / 380, .5, 1.5);   // 小視窗裡的金幣和跳字跟著縮小
const spark = (fxx, fy, col) => { if (!calm && parts.length < 160) parts.push({ x: fxx * W, y: fy * HH, vx: (rnd() - .5) * 420 * zoom(), vy: (-120 - rnd() * 420) * zoom(), r: (4 + rnd() * 5) * zoom(), a: rnd() * 7, t: 0, col }); };
const burst = (i, n, col) => { for (let k = 0; k < n; k++) spark((i + .5) / 5, .5, col); };
const pop = (s, x, y, z, col) => floats.push({ s, x, y, z, col, t: clock });
const fountain = k => { if (coins.length < 170) coins.push({ x: mid.x + (rnd() - .5) * mid.w * .5, y: mid.h + 10, vx: (rnd() - .5) * (260 + k * 130), vy: -(PH * .75 + rnd() * PH * (.35 + k * .12)), r: 6 + rnd() * 7, a: rnd() * 7, t: 0, col: rnd() < .8 ? SUN : '#ff9d2e' }); };
const costOf = m => E.MODES[m]?.cost || 1, lim = n => Math.round(n * (avg > 26 ? .4 : 1));   // 裝置跑不動就自動少放一點
const PAPER = [SUN, '#fff', '#16c768', '#46aaf0', '#ff7a1a'];
const toss = (x, y, n, dir, pow) => { if (calm) return; for (let i = 0; i < n && conf.length < 150; i++) conf.push({ x, y, vx: dir * (60 + rnd() * pow) + (rnd() - .5) * 120, vy: -PH * (.55 + rnd() * .75), a: rnd() * 7, va: (rnd() - .5) * 14, w: 6 + rnd() * 6, h: 8 + rnd() * 7, t: 0, d: 1500 + rnd() * 900, col: PAPER[rnd() * PAPER.length | 0] }); };
const blast = k => { const n = lim(12 + k * 9), l = mid.x - mid.w / 2; toss(l, mid.h * .9, n, 1, mid.w * .7); toss(l + mid.w, mid.h * .9, n, -1, mid.w * .7); rings.push({ x: mid.x, y: mid.h * .24, t: clock, d: 760, r: Math.hypot(PW, PH) * .55, col: '#fff' }); };
const rain = n => { for (let i = 0; i < n && coins.length < 170; i++) coins.push({ x: mid.x + (rnd() - .5) * mid.w, y: -20 - rnd() * PH * .5, vx: (rnd() - .5) * 60, vy: 120 + rnd() * 160, r: 6 + rnd() * 7, a: rnd() * 7, t: 0, col: rnd() < .8 ? SUN : '#ff9d2e' }); };
const firework = () => { const x = mid.x + (rnd() - .5) * mid.w * .8, y = mid.h * (.08 + rnd() * .5), col = PAPER[rnd() * PAPER.length | 0], n = lim(22); for (let i = 0; i < n && conf.length < 190; i++) { const a = i / n * Math.PI * 2, s = 240 + rnd() * 120; conf.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, a, va: 0, w: 5, h: 5, t: 0, d: 750 + rnd() * 250, col, g: .3 }); } tone(300, .25, 'triangle', .05, 1200); };
// 金幣從中獎的 K 棒飛進「贏得」，到了就叮一聲
const send = (pts, n) => { for (let k = 0; k < n; k++) { const [x, y] = pts[k % pts.length]; fly.push({ x: mid.sx + x * W + (rnd() - .5) * 24, y: mid.sy + y * HH, s: (rnd() - .5) * mid.w * .5, t: clock + 90 + k * 48, d: 560, k }); } };
const cheer = (x, pts) => { if (calm || x < 2) return; aim(); send(pts, lim(x >= 5 ? 16 : 8)); if (x >= 5) { const l = mid.sx, n = lim(24); toss(l + 6, mid.sy + HH, n, 1, W * .6); toss(l + W - 6, mid.sy + HH, n, -1, W * .6); rings.push({ x: l + W / 2, y: mid.sy + HH * .45, t: clock, d: 700, r: W * .7, col: SUN }); } };
const celebrate = (x, u, at) => { cele = { x, u, at, t: clock, d: x >= 5 ? 1900 : 1300, y: 0 }; cheer(x, at.map(i => [(i + .5) / 5, (cols[i].cy || HH / 2) / HH])); };
const star = (c, x, y, r, col) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * .28 : r; c.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } c.closePath(); c.fillStyle = col; c.fill(); };
const drawParty = dt => {
  rings = rings.filter(r => clock - r.t < r.d); for (const r of rings) { const q = (clock - r.t) / r.d; fc.globalAlpha = (1 - q) * .7; fc.beginPath(); fc.arc(r.x, r.y, r.r * ease(q), 0, 7); fc.lineWidth = 14 * (1 - q) + 2; fc.strokeStyle = r.col; fc.stroke(); }
  conf = conf.filter(p => p.t < p.d && p.y < PH + 30); for (const p of conf) { p.t += dt; p.vy = Math.min(p.vy + dt * (p.g ?? 1.5), 380); p.vx *= Math.exp(-dt / (p.g ? 500 : 1100)); p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.a += p.va * dt / 1000; fc.save(); fc.globalAlpha = clamp((p.d - p.t) / 300, 0, 1); fc.translate(p.x, p.y); fc.rotate(p.a); fc.scale(1, p.g ? 1 : Math.cos(p.a * 2.3) * .8 + .2); fc.fillStyle = p.col; fc.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); fc.restore(); }
  fc.globalAlpha = 1; let got = 0;
  fly = fly.filter(f => { const q = (clock - f.t) / f.d; if (q < 0) return true; if (q >= 1) { got++; tone(1180 + f.k % 6 * 95, .05, 'square', .02); return false; } const e = q * q * (3 - 2 * q), mx = (f.x + mid.wx) / 2 + f.s, my = Math.min(f.y, mid.wy) - 40, a = 1 - e; dot(fc, a * a * f.x + 2 * a * e * mx + e * e * mid.wx, a * a * f.y + 2 * a * e * my + e * e * mid.wy, 9 - 3 * e, SUN); fc.lineWidth = 2; fc.strokeStyle = INK; fc.stroke(); return true; });
  if (got) $('win').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.16)' }, { transform: 'scale(1)' }], 160);
};
// 走勢圖上跳出來的中獎金額：先數上去，再停在正確的數字
const drawCele = () => {
  if (!cele) return; const q = clock - cele.t; if (q > cele.d) { cele = null; return; } const big = cele.x >= 5, z = clamp(Math.min(W * .15, HH * .19), 24, big ? 104 : 80), done = calm || q > 520;
  if (!cele.y) { // 挑走勢圖上最空的位置放數字，盡量不蓋住 K 棒
    let best = 1e9; const half = big ? .3 : .24, hh = z * .62 / HH;
    for (const y of [.15, .8, .5]) for (const x of [.5, .32, .68]) { let o = (y === .5 ? 40 : 0) + Math.abs(x - .5) * 20; cols.forEach((c, i) => { const w = Math.min(x + half, (i + .92) / 5) - Math.max(x - half, (i + .08) / 5), h = Math.min(y + hh, (c.low ?? 0) / HH) - Math.max(y - hh, (c.top ?? 0) / HH); if (w > 0 && h > 0) o += w * h * 1e4; }); if (o < best) { best = o; cele.y = y; cele.px = x; } }
  }
  cx.globalAlpha = clamp((cele.d - q) / 220, 0, 1); const y = cele.y * HH;
  Art.title(cx, '+' + (done ? units(cele.u) : Money.run(cele.u * q / 520 * amount / 100)), W * cele.px, y, z, W * (big ? .6 : .48), SUN, calm ? 1 : Math.max(.01, back(clamp(q / 300, 0, 1))));
  if (big && !calm) for (let i = 0; i < 7; i++) { const s = Math.sin(clock / 170 + i * 2.1); if (s > 0) star(cx, W * (cele.px - .33 + i * .11), y + Math.sin(i * 3.7) * z * .8, z * .2 * s, '#fff'); }
  cx.globalAlpha = 1;
};
const drawCoins = (c, list, dt, floor, g) => list.filter(p => {
  p.t += dt; p.vy += dt * g; p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; if (p.y > floor + 20 && p.vy > 0) return false;
  c.save(); c.translate(p.x, p.y); c.scale(Math.abs(Math.cos(p.a + p.t / 110)) * .8 + .2, 1); dot(c, 0, 0, p.r, p.col); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke(); c.restore(); return true;
});
const drawFloats = () => {
  floats = floats.filter(f => clock - f.t < 1000);
  for (const f of floats) { const q = (clock - f.t) / 1000; cx.globalAlpha = q > .7 ? (1 - q) / .3 : 1; Art.title(cx, f.s, f.x * W, f.y * HH - (calm ? 0 : ease(q) * 26), f.z * zoom(), W * .9, f.col, calm ? 1 : back(clamp(q * 5, 0, 1))); cx.globalAlpha = 1; }
};

/* 場景背景 */
const sky = h => {
  const g = cx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fd3ff'); g.addColorStop(1, '#e9f8ff'); cx.fillStyle = g; cx.fillRect(0, 0, W, h);
  dot(cx, W * .84, h * .2, h * .13, '#fff1b0'); dot(cx, W * .84, h * .2, h * .095, '#ffdf6b');
  const m = calm ? 0 : clock; for (const [a, y, s, v] of [[.1, .16, 60, 60], [.55, .34, 44, 42], [.8, .09, 74, 80]]) Art.cloud(cx, ((a * W + m / v) % (W + 120)) - 90, y * h, s, '#ffffffd9');
};
const storm = h => {
  const g = cx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#171a45'); g.addColorStop(1, '#3a4390'); cx.fillStyle = g; cx.fillRect(0, 0, W, h);
  if (calm) return; cx.strokeStyle = '#8b97e84d'; cx.lineWidth = 1.5; cx.beginPath();
  for (let i = 0; i < 34; i++) { const x = (i * 97 + clock * .12) % (W + 40) - 20, y = (i * 53 + clock * .55) % (h + 30) - 30; cx.moveTo(W - x, y); cx.lineTo(W - x - 5, y + 20); } cx.stroke();
};
const ground = y => {
  cx.fillStyle = '#6cc75f'; cx.fillRect(0, y, W, HH - y); cx.fillStyle = '#4fa945'; const m = calm ? 0 : clock * .16;
  for (let i = 0; i < 9; i++) { const x = ((i * 67 - m) % (W + 60) + W + 60) % (W + 60) - 30; rr(cx, x, y + 7 + i % 3 * 7, 26, 4, 2); cx.fill(); }
  cx.fillStyle = INK; cx.fillRect(0, y - 2, W, 3);
};

const drawReels = dt => {
  const hotC = waiting(), i0 = cols.indexOf(hotC), beatP = Math.exp(-(clock - hb) / 150);
  const free = mode === 'free', foot = clamp(HH * .08, 15, 28), run = free ? clamp(HH * .13, 20, 60) : 0, area = HH - foot - run;
  const cw = W / 5, w = Math.min(cw * .62, area * .19, 104), def = area * .27 / 10, cell = area / 2.5, bells = cols.some(c => c.bell);
  let v = 0, lo = 0, hi = 0, n = 0;   // 鏡頭：讓已經落下的走勢都看得到
  for (const c of cols) { if (c.st === 'spin') break; v += E.pct(c.id); lo = Math.min(lo, v); hi = Math.max(hi, v); n++; }
  const ts = Math.min(def, (area - w * (bells ? 3.3 : 2.5)) / Math.max(1, hi - lo)), tm = (lo + hi) / 2;
  if (cam.s && !calm) { damp(cam, 's', 'vs', ts, dt, 190); damp(cam, 'm', 'vm', n ? tm : 0, dt, 190); } else { cam.s = ts; cam.m = n ? tm : 0; }
  const Y = q => area / 2 + w * (bells ? .3 : .2) - (q - cam.m) * cam.s;
  if (free) sky(area);

  const on5 = !!winAt, since = clock - winAt, trigCol = c => on5 && trigOn && (feat === 'free' ? c.bell : c.id === 'C'), show = on5 && hit && !trigOn;
  if (show && hit.p.pay >= 5 && !calm) Art.rays(cx, W / 2, area / 2, W * 1.4, clock / 2600, free ? '#ffffff8c' : '#fff0bd');
  else if (show) { const a = hit.at[0], b = hit.at[hit.at.length - 1] + 1; cx.fillStyle = free ? '#fff3b8cc' : '#ffeeb8'; cx.fillRect(a * cw, 0, (b - a) * cw * ease(clamp(since / 260, 0, 1)), area); }
  cols.forEach((c, i) => { if (trigCol(c)) { cx.fillStyle = feat === 'free' ? (Math.sin(clock / 90) > 0 || calm ? '#ffe08a' : '#fff3cf') : (Math.sin(clock / 90) > 0 || calm ? '#ffc9cd' : '#ffe6e8'); cx.fillRect(i * cw, 0, cw, area); } });
  // 方格紙，跟著鏡頭移動
  cx.lineWidth = 1; cx.strokeStyle = '#17122b1a'; cx.beginPath();
  for (let q = Math.floor(cam.m / 5) * 5 - 60; q < cam.m + 65; q += 5) { const y = Math.abs(cam.vm) + Math.abs(cam.vs) > 1e-4 ? Y(q) : Math.round(Y(q)) + .5; if (y > 0 && y < area) { cx.moveTo(0, y); cx.lineTo(W, y); } }
  for (let i = 1; i < 5; i++) { cx.moveTo(Math.round(i * cw) + .5, 0); cx.lineTo(Math.round(i * cw) + .5, area); }
  cx.stroke();
  if (n) { cx.setLineDash([5, 6]); cx.strokeStyle = '#8f8ba3'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(0, Y(0)); cx.lineTo(W, Y(0)); cx.stroke(); cx.setLineDash([]); }   // 開盤價
  if (show && (hit.p.id === 'db' || hit.p.id === 'vr')) { // 把 W 或 V 描在 K 棒後面
    const P = [0]; board.syms.forEach(s => P.push(P[P.length - 1] + E.pct(s)));
    const pt = P.map((q, i) => [i === 0 ? cw * .12 : i === 5 ? W - cw * .12 : i * cw, Y(q)]), g = clamp(since / 650, 0, 1) * 5;
    cx.lineJoin = cx.lineCap = 'round';
    for (const [lw, col] of [[17, INK], [10, SUN]]) { cx.lineWidth = lw; cx.strokeStyle = col; cx.beginPath(); cx.moveTo(...pt[0]); for (let i = 1; i <= 5; i++) { const q = clamp(g - i + 1, 0, 1); if (q) cx.lineTo(mix(pt[i - 1][0], pt[i][0], q), mix(pt[i - 1][1], pt[i][1], q)); } cx.stroke(); }
  }
  let o = 0;
  cols.forEach((c, i) => {
    const x = (i + .5) * cw, p = E.pct(c.id);
    if (c.st === 'set') {
      const q = clamp((clock - c.t) / 200, 0, 1), a = o, b = o + p; o = b;
      const y0 = Y(Math.max(a, b)), y1 = Y(Math.min(a, b)); c.cy = (y0 + y1) / 2; c.top = y0 - w * .9; c.low = y1 + w * .7;
      const tr = trigCol(c), on = tr || (show && hit.at.includes(i)), t0 = Math.min(since, 1e5), hop = on && !calm ? (tr && feat === 'call' ? Math.sin(clock / 22 + i) * 2.5 : Math.max(0, Math.sin(t0 / 130 - i * .7)) * -9 * (t0 < 1700 ? 1 : .35)) : 0;
      const dim = on5 && !on && (show || trigOn) ? .32 : 1, ring = Math.min(clock - (c.ring ?? -9e9), clock - ringAt), sw = calm || ring > 1600 ? Math.sin(clock / 500 + i) * .05 : Math.sin(ring / 55) * .55 * (1 - ring / 1600);
      cx.globalAlpha = dim;
      if (i && q > 0) { cx.globalAlpha = dim * q; cx.strokeStyle = INK; cx.lineWidth = 2; cx.setLineDash([2, 4]); cx.beginPath(); cx.moveTo(x - cw + w / 2, Y(a)); cx.lineTo(x - w / 2, Y(a)); cx.stroke(); cx.setLineDash([]); cx.globalAlpha = dim; }
      Art.candle(cx, c.id, x, y0 + hop, y1 + hop, w, clock, { alpha: dim, bell: c.bell, swing: sw });
      if (cele && !calm && cele.at.includes(i)) { // 中獎的 K 棒依序掃過一道光，再擴出一圈
        const g = clock - cele.t - cele.at.indexOf(i) * 90;
        if (g > 0 && g < 380) { cx.save(); rr(cx, x - w / 2, y0 + hop, w, Math.max(8, y1 - y0), w * .2); cx.clip(); cx.globalAlpha = .75; cx.fillStyle = '#fff'; const gx = x - w + g / 380 * w * 2.2; cx.beginPath(); cx.moveTo(gx, y1 + hop); cx.lineTo(gx + w * .3, y1 + hop); cx.lineTo(gx + w * .6, y0 + hop); cx.lineTo(gx + w * .3, y0 + hop); cx.closePath(); cx.fill(); cx.restore(); }
        if (g > 0 && g < 520) { const e = g / 520, m = ease(e) * w * .5; cx.globalAlpha = (1 - e) * .9; cx.lineWidth = 5 * (1 - e) + 1; cx.strokeStyle = '#ff9d2e'; rr(cx, x - w / 2 - m, y0 + hop - m, w + m * 2, y1 - y0 + m * 2, w * .3); cx.stroke(); }
      }
      if (q > 0) {
        cx.globalAlpha = (dim < 1 ? .45 : 1) * q; cx.font = `700 ${clamp(w * .3, 11, 20)}px ${BODY}`; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic'; cx.fillStyle = p > 0 ? '#087a39' : p < 0 ? '#b81d29' : '#5d5972';
        cx.fillText(pctText(p), x, Math.min(area - 4, y1 + w * (p ? .3 : .52) + clamp(w * .36, 12, 24)));
      }
      cx.globalAlpha = 1;
    } else {   // 捲動中的轉輪
      const hot = c.hot && landed >= i;
      cx.save(); cx.beginPath(); cx.rect(i * cw, 0, cw, area); cx.clip();
      if (hot) { cx.fillStyle = c.hot === 'crash' ? '#ffdfe2' : '#fff3cf'; cx.fillRect(i * cw, 0, cw, area); cx.globalAlpha = .8 * beatP; cx.fillStyle = c.hot === 'crash' ? '#ff9aa3' : '#ffd24d'; cx.fillRect(i * cw, 0, cw, area); cx.globalAlpha = 1; }
      // 邊減速邊滑到走勢圖上的位置，停下來那一刻就已經到位
      const u = c.st === 'stop' ? clamp((clock - c.t) / c.d, 0, 1) : 0, s = u * u * (3 - 2 * u), a = o, b = o + p; if (c.st === 'stop') o = b;
      const mid0 = mix(area / 2, Y((a + b) / 2), s), halfG = mix(Math.abs(p) * def, Math.abs(p) * cam.s, s) / 2, blur = clamp((c.st === 'spin' ? c.v : c.v * (1 - u) ** (c.n - 1)) / 15, 0, 1), side = 1 - clamp((u - .35) / .5, 0, 1);
      const base = Math.floor(c.pos);
      for (let j = base - 2; j <= base + 3; j++) {
        const goal = j === c.goal, y = mid0 + (c.pos - j) * cell, z = goal ? [c.id, c.bell] : c.seed[((j % 24) + 24) % 24], hh = goal ? halfG : Math.max(w * .3, Math.abs(E.pct(z[0])) * def) / 2, al = goal ? 1 : side * (hot ? .95 : .75); if (al < .01) continue;
        if (blur > .25 && !goal) { cx.globalAlpha = .28 * blur * side; Art.candle(cx, z[0], x, y - hh - 14 * blur, y + hh - 14 * blur, w * .94, 0, { plain: true, alpha: cx.globalAlpha }); }
        cx.globalAlpha = al;
        Art.candle(cx, z[0], x, y - hh, y + hh, w, clock, { plain: !goal && !hot, alpha: cx.globalAlpha, bell: z[1] }); cx.globalAlpha = 1;
      }
      if (hot) { const g = c.hot === 'crash' ? '#e63b46' : '#ff9d2e'; cx.strokeStyle = g; cx.lineWidth = 5 + 5 * beatP; cx.strokeRect(i * cw + 3, 3, cw - 6, area - 6); }
      cx.restore();
    }
  });
  if (focus.v > .01) { // 等待時周圍變暗，並亮出在等什麼
    const fx0 = focus.x * cw; cx.fillStyle = INK; cx.globalAlpha = .42 * focus.v; cx.fillRect(0, 0, fx0, area); cx.fillRect(fx0 + cw, 0, W, area); cx.globalAlpha = 1;
    if (hotC && Math.abs(focus.x - i0) < .12) { const x = fx0 + cw / 2, z = clamp(w * .5, 17, 46), k = 1 + .14 * beatP; if (hotC.hot === 'bell') Art.bell(cx, x, area * .05, w * .72 * k, Math.sin(clock / 90) * .3); else if (hotC.hot === 'crash') Art.bolt(cx, x - w * .02, area * .03, w * .95 * k, '#e63b46'); else Art.title(cx, Math.min(E.MAXWIN / 100, hotC.pz.x * (mode === 'free' ? multNow : 1)) + '×', x, area * .1, z, cw * .92, SUN, k); }
  }
  if (free) { ground(area); const s = run * 1.75, p = clamp((week + clamp(landed / 5, 0, 1)) / Math.max(1, weeksNow), 0, 1); Art.bull(cx, mix(s * .7, W - s * .62, p), area + run * .62, s, calm ? 0 : clock, calm ? 0 : 1); }
  // 日期列
  cx.fillStyle = INK; cx.fillRect(0, HH - foot, W, foot); if (!calm) cols.forEach((c, i) => { const q = 1 - (clock - c.t) / 240; if (c.st === 'set' && q > 0) { cx.globalAlpha = q; cx.fillStyle = SUN; cx.fillRect(i * cw, HH - foot, cw, foot); cx.globalAlpha = 1; } });
  cx.font = `700 ${clamp(foot * .55, 10, 15)}px ${BODY}`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  L.days.forEach((d, i) => { const c = cols[i]; cx.fillStyle = c && c.st === 'set' ? (E.pct(c.id) > 0 ? '#5cf09c' : E.pct(c.id) < 0 ? '#ff9298' : '#fff') : '#a9a4c2'; cx.fillText(d, (i + .5) * cw, HH - foot / 2 + 1); });
};

// 進場卡：大角色加標題
const drawCard = () => {
  const t = clock - cardAt, q = calm ? 1 : back(clamp(t / 420, 0, 1)), q2 = calm ? 1 : back(clamp((t - 220) / 380, 0, 1)), [a, b] = L.card[mode === 'call' ? 'call' : 'free'], big = clamp(Math.min(W * .15, HH * .2), 26, 96);
  if (mode === 'call') {
    storm(HH); if (!calm && t < 5000) Art.bolt(cx, W * .16, HH * .3, HH * .42, '#ffe066'); Art.bolt(cx, W * .86, HH * .26, HH * .36, '#ffe066');
    const s = Math.min(W * .5, HH * .58); Art.bear(cx, W / 2, HH - 22 + (1 - q) * s, s, clock, t > 900 && t < 1700 ? 'laugh' : 'smug'); cx.fillStyle = INK; cx.fillRect(0, HH - 22, W, 22);
  } else {
    sky(HH); Art.rays(cx, W / 2, HH * .62, W, calm ? 0 : clock / 3000, '#ffffff80'); ground(HH - 40);
    const s = Math.min(W * .62, HH * .66); Art.bull(cx, mix(-s, W * .48, calm ? 1 : ease(clamp(t / 600, 0, 1))), HH - 20, s, clock, calm ? 0 : t < 600 ? 1 : 0);
    if (!calm) for (const k of [-1, 1]) Art.bell(cx, W * (.5 + k * .4), HH * .3, HH * .13, Math.sin(clock / 70) * .4);
  }
  Art.title(cx, a, W / 2, HH * .14 + 4, big, W * .92, '#fff', Math.max(.01, q)); if (t > 220 || calm) Art.title(cx, b(R.start), W / 2, HH * .14 + 4 + big * .86, big * .46, W * .86, SUN, Math.max(.01, q2));
};

const drawCall = dt => {
  storm(HH);
  const lw = clamp(W * .25, 66, 170), cwid = W - lw, desk = clamp(HH * .05, 8, 22), n = calls.length, bs = clamp(HH * .4, 54, Math.min(230, cwid * .5)), bx = bs * .4, room = bs * .84, slots = cwid < 200 ? 4 : 6, seen = Math.max(0, n - slots + 1), cw = (cwid - room) / slots, w = Math.min(cw * .72, HH * .15, 80), h = HH - desk;
  const P = [0]; calls.forEach(c => P.push(P[P.length - 1] + E.pct(c.id))); const vis = P.slice(seen), lo = Math.min(...vis) - 7, hi = Math.max(...vis) + 7, s0 = Math.min(h * .033, (h - w * 1.6) / (hi - lo)), m0 = (lo + hi) / 2;
  if (!callCam || !n) callCam = { s: s0, m: m0 }; const k = 1 - Math.exp(-dt / 120); callCam.s = mix(callCam.s, s0, k); callCam.m = mix(callCam.m, m0, k);
  const Y = q => h * .5 - (q - callCam.m) * callCam.s, X = i => room + (i - seen + .5) * cw;
  cx.strokeStyle = '#ffffff1f'; cx.lineWidth = 1; cx.beginPath(); for (let q = Math.floor(lo / 5) * 5 - 20; q < hi + 25; q += 5) { cx.moveTo(0, Y(q)); cx.lineTo(cwid, Y(q)); } cx.stroke();
  // 熊的表情跟著上一根走
  const lastC = calls[n - 1], fresh = lastC && clock - lastC.t < 1500;
  Art.bear(cx, bx, HH - desk, bs, clock, fresh ? (lastC.ok ? 'mad' : 'laugh') : 'smug'); cx.fillStyle = INK; cx.fillRect(0, HH - desk, W, desk);
  calls.forEach((c, i) => {
    if (i < seen) return; const q = calm ? 1 : back(clamp((clock - c.t) / 240, 0, 1)), a = P[i], b = mix(P[i], P[i + 1], q), y0 = Y(Math.max(a, b)), y1 = Y(Math.min(a, b)), x = X(i);
    if (i > seen) { cx.strokeStyle = '#fff'; cx.setLineDash([2, 4]); cx.lineWidth = 2; cx.beginPath(); cx.moveTo(x - cw + w / 2, Y(a)); cx.lineTo(x - w / 2, Y(a)); cx.stroke(); cx.setLineDash([]); }
    Art.candle(cx, c.id, x, y0, y1, w, clock, { line: '#fff' });
    cx.lineWidth = 4; cx.lineCap = 'round'; cx.strokeStyle = c.ok ? '#5cf09c' : '#ff8d92'; const my = Math.min(h - 10, y1 + w * .5 + 8); cx.beginPath();
    if (c.ok) { cx.moveTo(x - 7, my); cx.lineTo(x - 2, my + 5); cx.lineTo(x + 7, my - 5); } else { cx.moveTo(x - 5, my - 5); cx.lineTo(x + 5, my + 5); cx.moveTo(x + 5, my - 5); cx.lineTo(x - 5, my + 5); } cx.stroke();
  });
  // 還沒開的那一根：揭曉前紅綠快速交替
  if (phase === 'call' || phase === 'reveal') {
    const x = X(n), y = Y(P[n]); let y0 = y - 26, y1 = y + 26, col = '#ffffff24';
    if (pending) { const q = clamp((clock - pending.t) / 1000, 0, 1), up = Math.sin(q * q * 42) >= 0, a = (.35 + .65 * Math.abs(Math.sin(q * q * 42))) * 8 * callCam.s; col = up ? '#16b25c' : '#e63b46'; if (up) { y0 = y - a; y1 = y; } else { y0 = y; y1 = y + a; } if (y1 - y0 < 26) y1 = y0 + 26; }
    else if (!calm) { const z = Math.sin(clock / 260) * 3; y0 -= z; y1 += z; }
    rr(cx, x - w / 2, y0, w, y1 - y0, w * .2); cx.fillStyle = col; cx.fill(); cx.strokeStyle = '#fff'; cx.lineWidth = 2.5; if (!pending) cx.setLineDash([6, 5]); cx.stroke(); cx.setLineDash([]);
    cx.font = `400 ${Math.min(40, w * .7)}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#fff'; cx.fillText('?', x, (y0 + y1) / 2 + 1);
  }
  // 獎金梯
  const m = E.LADDER.length, rh = (HH - 12) / m; cx.fillStyle = '#0d0f2e'; cx.fillRect(cwid, 0, lw, HH);
  E.LADDER.forEach((v, i) => {
    const y = HH - 6 - (i + 1) * rh, on = i === rung, z = on && fresh && lastC.ok && !calm ? 1 + .16 * Math.sin(clamp((clock - lastC.t) / 300, 0, 1) * Math.PI) : 1, bw = (lw - 14) * z;
    rr(cx, cwid + lw / 2 - bw / 2, y + 2, bw, rh - 4, 8); cx.fillStyle = on ? SUN : i < rung ? '#8a6a12' : i === m - 1 ? '#7a2b8f' : '#2a2f6e'; cx.fill();
    cx.font = `400 ${Math.min(26, rh * .62)}px ${FONT}`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = on ? INK : i < rung ? '#ffe9ad' : '#fff'; cx.fillText(v + '×', cwid + lw / 2, y + rh / 2 + 1);
  });
};

const drawHold = dt => {
  const dead = H.dead, live = phase === 'ride' && !H.done, v = dead ? exitV : H.v;
  const bar = clamp(HH * .1, 20, 40), ls = clamp(HH * .035, 10, 15), base = HH - bar, top = Math.max(HH < 220 ? 48 : 90, HH * .3), tip = W * .74, dx = tip / 64;
  const seen = pts.slice(-66), hi = Math.max(1.5, ...seen) * 1.12, lo = Math.min(.72, ...seen) * .92, k = 1 - Math.exp(-dt / 160);
  holdView.hi = mix(holdView.hi, hi, k); holdView.lo = mix(holdView.lo, lo, k);
  const a = Math.log(holdView.lo), b = Math.log(holdView.hi), Y = q => base - 14 - (Math.log(q) - a) / (b - a) * (base - 14 - top);
  cx.lineWidth = 1.5; cx.font = `700 ${ls}px ${BODY}`; cx.textAlign = 'right'; cx.textBaseline = 'bottom'; let ly = 1e9;
  for (const q of [.5, 1, 1.5, 2, 3, 5, 8, 12, 20, 30, 50, 75, 100]) { const y = Y(q); if (y < top - 8 || y > base - 8) continue; cx.beginPath(); cx.moveTo(0, y); cx.lineTo(W, y); cx.setLineDash(q === 1 ? [7, 6] : []); cx.strokeStyle = q === 1 ? '#fff' : '#ffffff2b'; cx.stroke(); cx.setLineDash([]); cx.fillStyle = '#fff'; if (ly - y > ls + 3) { cx.fillText(q === 1 ? L.entry : q + '×', W - 8, y - 2); ly = y; } }
  // 強制平倉線
  cx.fillStyle = INK; cx.fillRect(0, base, W, HH - base); cx.save(); cx.beginPath(); cx.rect(0, base, W, bar * .22); cx.clip(); cx.fillStyle = SUN; cx.fillRect(0, base, W, bar * .22); cx.strokeStyle = INK; cx.lineWidth = 6;
  for (let x = -20; x < W + 20; x += 18) { cx.beginPath(); cx.moveTo(x, base + 14); cx.lineTo(x + 16, base - 5); cx.stroke(); } cx.restore();
  cx.fillStyle = SUN; cx.font = `700 ${ls}px ${BODY}`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(L.liq[R.mode === 'YOLO' ? 1 : 0], W / 2, base + bar * .62);
  // 走勢
  const f = live ? acc / TICK : 1, n = seen.length, X = i => tip - (n - 1 - i) * dx - (n > 1 ? (f - 1) * dx : 0);
  const line = seen.map((q, i) => [Math.min(tip, X(i)), Y(q)]);
  if (n > 1 && live) line[n - 1] = [tip, mix(Y(seen[n - 2]), Y(seen[n - 1]), f)];
  let [ex, ey] = line[n - 1];
  if (dead) { const q = ease(clamp((clock - diedAt) / 150, 0, 1)); ey = mix(ey, base, q); line.push([ex + 3, ey]); }
  cx.beginPath(); cx.moveTo(line[0][0], base); line.forEach(p => cx.lineTo(...p)); cx.lineTo(line[line.length - 1][0], base); cx.closePath(); cx.fillStyle = dead ? '#dc2f3a55' : '#ffffff26'; cx.fill();
  cx.beginPath(); line.forEach((p, i) => i ? cx.lineTo(...p) : cx.moveTo(...p)); cx.lineJoin = cx.lineCap = 'round'; cx.lineWidth = 5; cx.strokeStyle = dead ? '#ff5a64' : '#fff'; cx.stroke();
  Art.wick(cx, Math.min(ex, W - 34), ey - 3, clamp(HH * .15, 24, 76), clock, { dead, since: clock - diedAt, mood: dead ? 'C' : v >= 3 ? 'M' : v >= 1.15 ? 'B' : v >= .97 ? 's' : 'X', fl: clamp(.42 + Math.log2(Math.max(v, .3)) * .17, .24, 1.15), rot: calm || dead ? 0 : Math.sin(clock / 160) * .07 + (v >= 1 ? -.05 : .1) });
  const fs = clamp(Math.min(W * .17, HH * .2), 28, 110), big = calm ? 1 : 1 + clamp((v - 1) * .02, 0, .14);
  cx.textAlign = 'left'; cx.textBaseline = 'top'; cx.fillStyle = dead ? '#ff5a64' : '#fff'; cx.font = `400 ${fs * big}px ${FONT}`; cx.fillText(dead ? L.rektBig : mx(v), 14, 12, W * .6);
  if (!live && !dead) { cx.font = `700 ${ls + 3}px ${BODY}`; cx.fillText(v < 1 ? L.cutBig : L.soldAt, 18, 14 + fs * big * 1.12); }
};

/* ---------- 全頁特效：進場過場和大獎結算 ---------- */
let fxOn = false;
const drawFx = dt => {
  fx = fx.filter(f => clock - f.t < f.d); const on = !!(fx.length || T || coins.length || conf.length || fly.length || rings.length);
  if (!on) { if (fxOn) { fxOn = false; fv.hidden = true; } return; }
  if (!fxOn) { fxOn = true; fv.hidden = false; aim(); }
  fc.setTransform(fd, 0, 0, fd, 0, 0); fc.clearRect(0, 0, PW, PH);
  if (T) {
    const k = T.tier, bg = k === 3 ? '#0a8f45' : k === 2 ? '#e8590c' : k === 1 ? '#1d8fe0' : mode === 'call' ? '#2b2f6b' : mode === 'free' ? '#1d8fe0' : '#f0a800', ray = k === 3 ? '#23b566' : k === 2 ? '#ff7a2e' : k === 1 || mode === 'free' ? '#46aaf0' : mode === 'call' ? '#3d438f' : '#ffc420';
    const t = clock - T.t, inn = clamp((clock - (T.t0 ??= clock)) / 220, 0, 1); fc.globalAlpha = calm ? 1 : inn; fc.fillStyle = bg; fc.fillRect(0, 0, PW, PH);
    const y = mid.h, w = Math.min(mid.w, 760), z = Math.min(w * .17, y * .13), pop = calm ? 1 : back(clamp((clock - T.tierAt) / 380, 0, 1));
    if (!T.quiet) Art.rays(fc, mid.x, y * .5, Math.hypot(PW, PH), calm ? 0 : clock / (2400 - k * 450), ray, 14);
    if (k && !calm) { const q = (clock - T.tierAt) / 300; if (q < 1) { fc.globalAlpha = .4 * (1 - q); fc.fillStyle = '#fff'; fc.fillRect(0, 0, PW, PH); fc.globalAlpha = 1; } }
    drawParty(dt); coins = drawCoins(fc, coins, dt, PH, 1.5);
    const fl = .45 + k * .16, foot = y * .96, h = Math.min(130, (foot - y * .42 - z * 1.85) / (1.3 + fl)), hop = calm ? 0 : Math.abs(Math.sin(clock / 170)) * h * (.05 + k * .05);
    if (h > 24) Art.wick(fc, mid.x, foot - hop, h, clock, { mood: k >= 2 ? 'M' : k ? 'B' : 's', fl });
    const cap = T.max && T.done ? L.maxWin : k ? L.tiers[k] : '';
    Art.title(fc, cap || T.name, mid.x, y * .2, k ? z * 1.25 : z * .8, w * .94, k ? SUN : '#fff', Math.max(.01, pop)); if (k) Art.title(fc, T.name, mid.x, y * .2 - z * 1.15, z * .42, w * .9, '#fff');
    Art.title(fc, T.done ? units(T.x * 100) : Money.run((T.now || 0) * amount), mid.x, y * .42, z * 1.7, w * .94, '#fff', calm || T.done ? 1 : 1 + Math.sin(clock / 60) * .02); Art.title(fc, Math.floor(T.now || 0) + '×' + (R.demo ? ' · ' + L.demo : ''), mid.x, y * .42 + z * 1.35, z * .62, w * .8, SUN);
    if (k && !calm) for (let i = 0; i < 6 + k * 3; i++) { const s = Math.sin(clock / 190 + i * 1.9); if (s > 0) star(fc, mid.x + Math.sin(i * 2.4) * w * .47, y * (.42 + Math.cos(i * 1.7) * .13), z * .22 * s, i % 2 ? '#fff' : SUN); }
    fc.globalAlpha = 1;
  } else { coins = drawCoins(fc, coins, dt, PH, 1.5); drawParty(dt); }
  for (const f of fx) {
    const p = (clock - f.t) / f.d;
    if (f.k === 'charge') { // 牛群從左衝到右，後面的藍天蓋過整頁
      const x = mix(-.45 * PW, 2.7 * PW, p), a = x - 1.55 * PW, s = clamp(PW * .55, 200, 420), y = PH * .62, sl = PH * .12;
      fc.fillStyle = '#1d8fe0'; fc.beginPath(); fc.moveTo(a - sl, 0); fc.lineTo(x + sl, 0); fc.lineTo(x - sl, PH); fc.lineTo(a - 3 * sl, PH); fc.closePath(); fc.fill();
      fc.fillStyle = '#46aaf0'; for (let i = 0; i < 7; i++) { const yy = PH * (.08 + i * .13); fc.fillRect(Math.max(a, 0), yy, Math.max(0, x - Math.max(a, 0) - s * (.5 + i % 3 * .3)), 8 + i % 3 * 6); }
      for (let i = 0; i < 9; i++) { const q = (clock / 420 + i / 9) % 1; fc.globalAlpha = 1 - q; dot(fc, x - s * .5 - q * s * 1.3 - i * 6, y + 6 - Math.sin(i * 2) * 14 - q * 46, s * (.05 + q * .12), '#fff'); fc.globalAlpha = 1; }
      Art.bull(fc, x - s * 1.2, y - s * .34, s * .62, clock + 60, 1); Art.bull(fc, x - s * 1.05, y + s * .42, s * .72, clock + 30, 1); Art.bull(fc, x - s * .25, y, s, clock, 1);
    } else { // 燈光熄滅、一道閃電
      const q = p * f.d, a = q < 90 ? .55 : q < 170 ? .15 : q < 260 ? .75 : q < 330 ? .4 : q < 900 ? 1 : 1 - (q - 900) / 350; fc.globalAlpha = clamp(a, 0, 1); fc.fillStyle = '#0b0c26'; fc.fillRect(0, 0, PW, PH); fc.globalAlpha = 1;
      if (q > 480 && q < 880) { const z = 1 - (q - 480) / 400; fc.globalAlpha = z * .45; fc.fillStyle = '#fff'; fc.fillRect(0, 0, PW, PH); fc.globalAlpha = Math.min(1, z * 1.6); Art.bolt(fc, mid.x, -PH * .03, PH * .82, '#ffe066'); fc.globalAlpha = 1; }
    }
  }
};

const frame = ts => {
  requestAnimationFrame(frame);
  const dt = Math.min(100, Math.max(0, ts - last)); last = ts; clock += dt; avg = mix(avg, dt, .04);   // 切到背景時時鐘停住，回來接著演
  for (const j of jobs.filter(j => j.t <= clock)) { const i = jobs.indexOf(j); if (i < 0) continue; jobs.splice(i, 1); j.f(); }
  if (landed < 5 && (phase === 'spin' || phase === 'free')) cols.forEach((c, i) => {
    if (c.st === 'spin') { c.v = mix(c.v, c.hot && landed >= i ? 7 : 15, 1 - Math.exp(-dt / 70)); c.pos += dt / 1000 * c.v; if (clock >= c.at) brake(c); }
    else if (c.st === 'stop') { const q = clamp((clock - c.t) / c.d, 0, 1); c.pos = mix(c.from, c.goal, 1 - (1 - q) ** c.n); if (q === 1 && landed === i) { c.st = 'set'; c.t = clock; land(i); } }
  });
  if (phase === 'ride') rideTick(dt);
  if (T) tallyStep(dt); winUi(); music(dt);
  if (!W) return;
  cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, HH);
  if (shake > .3) { cx.translate(Math.sin(clock / 17) * shake * .5, Math.cos(clock / 23) * shake * .5); shake *= Math.exp(-dt / 110); } else shake = 0;
  if (view === 'hold' && H) drawHold(dt); else if (view === 'card') drawCard(); else if (view === 'call') drawCall(dt); else {
    const c = calm ? null : waiting(), i = c ? cols.indexOf(c) : 0; if (c && focus.v < .02) focus.x = i; damp(focus, 'v', 'vv', c ? 1 : 0, dt, 150); if (c) damp(focus, 'x', 'vx', i, dt, 130);
    const z = 1 + .05 * clamp(focus.v, 0, 1), px = (focus.x + .5) / 5 * W; if (z > 1.0005) { cx.translate(px, HH * .45); cx.scale(z, z); cx.translate(-px, -HH * .45); }
    drawReels(dt); cx.setTransform(dpr, 0, 0, dpr, 0, 0); drawCele();
  }
  parts = drawCoins(cx, parts, dt, HH, .95); drawFloats(); drawFx(dt);
};

/* ---------- 操作 ---------- */
const step = d => { if (!can() || rep) return; const b = levels[levels.indexOf(S.amt) + d]; if (b) { S.amt = b; wake(); tone(d > 0 ? 660 : 520, .05, 'triangle', .07); save(); ui(); } };
const main = () => { if (phase === 'spin') return stopAll(); if (!can()) return; if (rep) { rep.done = false; return show(rep.round); } play(S.exit); };
$('spin').onclick = main; $('go').onclick = goOn;
$('all').onclick = () => { if (phase === 'free' && clock >= guard) freeEnd(); };
$('short').onclick = () => !rep && choose(false); $('long').onclick = () => !rep && choose(true);
$('demo').onclick = demos; $('openFeat').onclick = features; $('openRules').onclick = rules;
$('less').onclick = () => step(-1); $('more').onclick = () => step(1);
$('rowExit').onclick = e => { const b = e.target.closest('button'); if (!b || !can()) return; S.exit = b.dataset.e; wake(); tone(520, .05, 'triangle', .07); save(); ui(); };
$('snd').onclick = () => { S.snd = !S.snd; icon(); wake(); if (S.snd) coin(); save(); };
addEventListener('keydown', e => {
  const open = !$('dlg').hidden || !$('sheet').hidden;
  if (e.key === 'Escape') { if (!$('dlg').hidden) closeDlg(); else if (!$('sheet').hidden) $('closeRules').click(); return; }
  if (e.repeat || open) return;
  if (e.code === 'Space') { e.preventDefault(); document.activeElement?.blur?.(); return phase === 'idle' || phase === 'spin' ? main() : goOn(); }   // 空白鍵永遠等於主要按鈕
  if (e.target.closest?.('button') && e.key === 'Enter') return;
  if (phase === 'call' && !rep) { if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') choose(false); if (e.key === 'ArrowUp' || e.key === 'ArrowRight') choose(true); }
});
addEventListener('keyup', e => { if (e.code === 'Space' && $('dlg').hidden && $('sheet').hidden) e.preventDefault(); });
addEventListener('dblclick', e => e.preventDefault());

/* ---------- 開機 ---------- */
const OPENING = { syms: [...'XsxsB'], bells: Array(5).fill(false) };   // 開場先擺一張 W 底，讓人一眼看懂
const boot = async () => {
  try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* 讀不到就用預設 */ }
  const url = new URLSearchParams(location.search), lang = url.get('lang'); if (lang) S.lang = TXT[lang] ? lang : 'en'; if (!TXT[S.lang]) S.lang = 'en'; if (!EXITS.includes(S.exit)) S.exit = 'SAFE';
  setBoard(OPENING, null); fv.hidden = true; words(); tell(...L.hello);
  const ro = new ResizeObserver(size); ro.observe(cv.parentElement); addEventListener('resize', size); size(); document.fonts?.ready?.then(() => size());
  requestAnimationFrame(t => { last = t; frame(t); });
  if (url.get('replay') === 'true') { Money.set(url.get('currency') || 'COIN'); return startReplay({ mode: url.get('mode'), event: url.get('event'), amount: +url.get('amount') || U }); }
  try {
    const a = await Rgs.authenticate(); bal = a.balance.amount; Money.set(a.balance.currency); levels = a.config.betLevels; if (!levels.includes(S.amt)) S.amt = a.config.defaultBetLevel; amount = S.amt; busy = false; shownWin = '';
    if (a.round) { S.amt = a.round.amount; if (EXITS.includes(a.round.mode)) S.exit = a.round.mode; ui(); show(a.round); tell(...L.resumed); } else ui();
  } catch { dialog(L.errT, L.errP, [[L.reload, () => location.reload()]]); }
};
boot();
}
