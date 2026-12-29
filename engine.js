/* Hold or Rekt：規則和賠率。遊戲頁、gen.js（產生機率檔）和 check.js（檢查）共用這一份。
   一律先決定結果，再演出來；玩家的選擇不會改變贏多少。
   金額單位是「百分之一倍」：100 = 押注的 1 倍。 */
const Engine = (() => {
  // pct = 漲跌幅，w = 平常的權重，bull = 免費轉的權重（各自合計 100）。綠漲紅跌。
  const SYMS = [
    { id: 'M', pct: 10, w: 8, bull: 9 },     // Moonshot
    { id: 'B', pct: 6, w: 9, bull: 12 },     // Big green
    { id: 's', pct: 3, w: 15, bull: 17 },    // Small green
    { id: 'd', pct: 0, w: 22, bull: 24 },    // Doji
    { id: 'x', pct: -3, w: 20, bull: 21 },   // Small red
    { id: 'X', pct: -6, w: 16, bull: 17 },   // Big red
    { id: 'C', pct: -10, w: 10, bull: 0 }    // Crash
  ];
  const BELL = 0.104;             // 每根 K 棒掛開盤鐘的機率（崩盤棒不掛）
  const BY = Object.fromEntries(SYMS.map(s => [s.id, s]));
  const pct = s => BY[s].pct, up = s => pct(s) > 0, down = s => pct(s) < 0, all = [0, 1, 2, 3, 4];
  const run = (a, n, f) => { for (let i = 0; i + n <= 5; i++) { const at = all.slice(i, i + n); if (at.every(k => f(a[k]))) return at; } return null; };
  const sum = (a, n = 5) => a.slice(0, n).reduce((t, s) => t + pct(s), 0);

  // 由高到低排，一把只付最高的那一個型態。pay 是押注倍數，eg 是示範盤面。
  const PATTERNS = [
    { id: 'm5', pay: 1000, eg: 'MMMMM', hit: a => run(a, 5, s => s === 'M') },
    { id: 'm4', pay: 100, eg: 'sMMMM', hit: a => run(a, 4, s => s === 'M') },
    { id: 'm3', pay: 20, eg: 'xMMMd', hit: a => run(a, 3, s => s === 'M') },
    { id: 'gw', pay: 10, eg: 'sBsBs', hit: a => a.every(up) ? all : null },
    { id: 'db', pay: 5, eg: 'XsxsB', hit: a => down(a[0]) && up(a[1]) && down(a[2]) && up(a[3]) && up(a[4]) && sum(a) > sum(a, 2) ? all : null },
    { id: 'cp', pay: 3, eg: 'xXxXx', hit: a => a.every(down) ? all : null },
    { id: 'vr', pay: 4, eg: 'XxdsB', hit: a => down(a[0]) && down(a[1]) && up(a[3]) && up(a[4]) && sum(a) >= 0 ? all : null },
    { id: 'ms', pay: 3, eg: 'sXdBx', hit: a => { for (let i = 0; i < 3; i++) if (pct(a[i]) <= -6 && a[i + 1] === 'd' && pct(a[i + 2]) >= 6) return [i, i + 1, i + 2]; return null; } },
    { id: 'ws', pay: 2, eg: 'xssBd', hit: a => run(a, 3, up) },
    { id: 'be', pay: 1, eg: 'dxBxd', hit: a => { for (let i = 0; i < 4; i++) if (down(a[i]) && pct(a[i + 1]) > -pct(a[i])) return [i, i + 1]; return null; } }
  ];
  const evaluate = a => { for (const p of PATTERNS) { const at = p.hit(a); if (at) return { p, at }; } return null; };

  const draw = (rnd, key) => { let x = rnd() * 100; for (const s of SYMS) if ((x -= s[key]) < 0) return s.id; return 'd'; };
  const spin = (rnd, key = 'w') => { const syms = all.map(() => draw(rnd, key)); return { syms, bells: syms.map(s => s !== 'C' && rnd() < BELL) }; };
  const bells = r => r.bells.filter(Boolean).length, crashes = r => r.syms.filter(s => s === 'C').length;
  const feature = r => bells(r) >= 3 ? 'free' : crashes(r) >= 3 ? 'call' : null;

  /* 牛市免費轉：收綠倍數 +1，再用新倍數付型態。2 個鐘加 2 週，3 個以上加 5 週。 */
  const FREE = { weeks: 8, two: 2, three: 5, max: 30, min: 500 };
  const MAXWIN = 500000;          // 每一把最高 5,000 倍
  const freeGame = (rnd, force = -1) => {
    const weeks = []; let left = FREE.weeks, count = FREE.weeks;
    for (let i = 0; left > 0; i++) {
      const r = i === force ? { syms: [...'MMMMM'], bells: Array(5).fill(false) } : spin(rnd, 'bull'), n = bells(r);
      const add = Math.min(FREE.max - count, n >= 3 ? FREE.three : n === 2 ? FREE.two : 0); count += add; left += add - 1; weeks.push(r);
    }
    return weeks;
  };
  // 把每一週算成錢；到達最高獎就提早收場
  const playFree = weeks => {
    const out = []; let mult = 1, total = 0, count = FREE.weeks;
    for (const r of weeks) {
      const hit = evaluate(r.syms), green = sum(r.syms) > 0, n = bells(r); if (green) mult++;
      const add = Math.min(FREE.max - count, n >= 3 ? FREE.three : n === 2 ? FREE.two : 0); count += add;
      const win = Math.min(MAXWIN - total, hit ? hit.p.pay * 100 * mult : 0); total += win;
      out.push({ type: 'week', syms: r.syms.join(''), bells: r.bells.map(Number), green, mult, pattern: hit ? hit.p.id : null, at: hit ? hit.at : [], win, add, weeks: count, total });
      if (total >= MAXWIN) break;
    }
    return { out, total: Math.max(FREE.min, total) };
  };

  /* 猜多空：每一次對或錯各半，按下去之前就定了；玩家選哪邊只影響看到的是漲還是跌。
     錯第二次結束，爬到的那一格照拿。 */
  const LADDER = [3, 5, 8, 12, 20, 30, 60, 120, 250], MISSES = 2, SIZES = [3, 6, 10];
  const callGame = rnd => { let s = '', k = 0, m = 0; while (m < MISSES && k < LADDER.length - 1) { const ok = rnd() < .5, x = rnd(), z = x < .4 ? 0 : x < .8 ? 1 : 2; ok ? k++ : m++; s += 'abcdef'[(ok ? 3 : 0) + z]; } return s; };

  /* 出場策略（開盤前選）：型態中獎後，獎金會沿著走勢跑到一個事先定好的倍數。平均都是 1 倍。 */
  const RIDES = {
    HOLD: [[20, .4300], [50, .1760], [150, .1980], [200, .1200], [300, .0550], [500, .0175], [1000, .0035]],
    YOLO: [[0, .5527], [50, .1800], [200, .1400], [300, .0700], [500, .0400], [1000, .0145], [2500, .0026], [5000, .0002]]
  };
  const MODES = {
    SAFE: { cost: 1, rtp: 96.35, max: 5000 }, HOLD: { cost: 1, rtp: 96.35, max: 5000, ride: RIDES.HOLD }, YOLO: { cost: 1, rtp: 96.35, max: 5000, ride: RIDES.YOLO },
    BULL_RUN: { cost: 35, rtp: 96.30, max: 5000, only: 'free' }, LONG_SHORT: { cost: 17, rtp: 96.28, max: 250, only: 'call' }
  };
  const mulberry = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // 走勢：每 0.12 秒一點，單位百分之一倍，最後一點就是結果
  const path = (seed, final) => {
    const r = mulberry(seed), n = final === 0 ? 14 + Math.floor(r() * 34) : Math.round(16 + Math.abs(Math.log2(final / 100)) * 7 + r() * 12), end = final === 0 ? 1 + r() * r() * 3 : final / 100;
    const z = [0]; for (let i = 1; i <= n; i++) z.push(z[i - 1] + (r() + r() + r() - 1.5) * .16);
    const out = z.map((v, i) => Math.max(8, Math.round(100 * Math.exp(v - z[n] * i / n + Math.log(end) * (i / n) ** 1.25))));
    out[0] = 100; if (final === 0) out.push(0); else out[n] = final; return out;
  };

  /* 一把的短碼：盤面 5 碼 + 鐘的位置 1 碼，後面接 ~走勢、F 免費轉、L 猜多空 */
  const mask = b => b.reduce((t, v, i) => t + (v ? 1 << i : 0), 0).toString(32), unmask = c => { const v = parseInt(c, 32); return all.map(i => !!(v >> i & 1)); };
  const pack = r => r.syms.join('') + mask(r.bells), unpack = s => ({ syms: [...s.slice(0, 5)], bells: unmask(s[5]) });
  const code = ({ board, ride, weeks, calls }) => (board ? pack(board) : '') + (ride ? `~${ride[0]}.${ride[1]}` : '') + (weeks ? 'F' + weeks.map(pack).join('') : '') + (calls ? 'L' + calls : '');
  // 短碼 → 前端要演的事件。
  const expand = c => {
    const ev = []; let win = 0, p = 0; const m = /^([MBsdxXC]{5}[0-9a-v])?(~(\d+)\.(\d+))?(F([MBsdxXC0-9a-v]+))?(L([a-f]+))?$/.exec(c);
    if (!m) throw Error('bad code ' + c);
    if (m[1]) {
      const b = unpack(m[1]), h = evaluate(b.syms); ev.push({ type: 'board', syms: m[1].slice(0, 5), bells: b.bells.map(Number) });
      if (h) {
        win = h.p.pay * 100; ev.push({ type: 'pattern', pattern: h.p.id, at: h.at, win });
        if (m[2]) { const f = +m[3]; win = Math.min(MAXWIN, win * f / 100); ev.push({ type: 'ride', final: f, path: path(+m[4], f), win }); }
      }
    }
    if (m[5]) { const g = playFree(m[6].match(/.{6}/g).map(unpack)); win = Math.min(MAXWIN, win + g.total); ev.push({ type: 'freeStart', weeks: FREE.weeks }, ...g.out, { type: 'freeEnd', win: g.total }); }
    if (m[7]) { let k = 0; ev.push({ type: 'callStart', step: 0, win: LADDER[0] * 100 }); [...m[8]].forEach(q => { const i = 'abcdef'.indexOf(q), right = i > 2; if (right) k++; ev.push({ type: 'call', right, size: SIZES[i % 3], step: k, win: LADDER[k] * 100 }); }); win = Math.min(MAXWIN, win + LADDER[k] * 100); ev.push({ type: 'callEnd', win: LADDER[k] * 100 }); }
    ev.push({ type: 'finalWin', win }); return { events: ev, payout: win };
  };
  return { SYMS, BY, BELL, PATTERNS, FREE, LADDER, MISSES, SIZES, RIDES, MODES, MAXWIN, evaluate, spin, bells, crashes, feature, freeGame, playFree, callGame, code, expand, path, pct, sum, mulberry };
})();
if (typeof module !== 'undefined') module.exports = Engine;
