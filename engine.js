/* Hold or Rekt：規則和賠率。遊戲頁、gen.js（產生機率檔）和 check.js（檢查）共用這一份。
   每一把開始時結果就定了，之後只是演出來；開始之後沒有任何選擇。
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

  // 由高到低排，一把只付最高的那一個型態。eg 是示範盤面。
  const PATTERNS = [
    { id: 'm5', eg: 'MMMMM', hit: a => run(a, 5, s => s === 'M') },
    { id: 'm4', eg: 'sMMMM', hit: a => run(a, 4, s => s === 'M') },
    { id: 'm3', eg: 'xMMMd', hit: a => run(a, 3, s => s === 'M') },
    { id: 'gw', eg: 'sBsBs', hit: a => a.every(up) ? all : null },
    { id: 'db', eg: 'XsxsB', hit: a => down(a[0]) && up(a[1]) && down(a[2]) && up(a[3]) && up(a[4]) && sum(a) > sum(a, 2) ? all : null },
    { id: 'cp', eg: 'xXxXx', hit: a => a.every(down) ? all : null },
    { id: 'vr', eg: 'XxdsB', hit: a => down(a[0]) && down(a[1]) && up(a[3]) && up(a[4]) && sum(a) >= 0 ? all : null },
    { id: 'ms', eg: 'sXdBx', hit: a => { for (let i = 0; i < 3; i++) if (pct(a[i]) <= -6 && a[i + 1] === 'd' && pct(a[i + 2]) >= 6) return [i, i + 1, i + 2]; return null; } },
    { id: 'ws', eg: 'xssBd', hit: a => run(a, 3, up) },
    { id: 'be', eg: 'dxBxd', hit: a => { for (let i = 0; i < 4; i++) if (down(a[i]) && pct(a[i + 1]) > -pct(a[i])) return [i, i + 1]; return null; } }
  ];
  /* 三種波動大小，開始前選，各有自己的賠率表（押注倍數）。返還率相同，差別只在獎集中在常見還是少見的型態。
     牛市免費轉一律用 SAFE 這一欄。 */
  const PAYS = {
    SAFE: { m5: 500, m4: 100, m3: 20, gw: 10, db: 5, cp: 3, vr: 4, ms: 3, ws: 2, be: 1 },
    HOLD: { m5: 1500, m4: 250, m3: 50, gw: 15, db: 8, cp: 4, vr: 5, ms: 3, ws: 1.5, be: .5 },
    YOLO: { m5: 5000, m4: 500, m3: 100, gw: 20, db: 8, cp: 4, vr: 5, ms: 2, ws: 1, be: .2 }
  };
  const evaluate = (a, mode = 'SAFE') => { for (const p of PATTERNS) { const at = p.hit(a); if (at) return { p, at, pay: PAYS[mode][p.id] }; } return null; };

  const draw = (rnd, key) => { let x = rnd() * 100; for (const s of SYMS) if ((x -= s[key]) < 0) return s.id; return 'd'; };
  const spin = (rnd, key = 'w') => { const syms = all.map(() => draw(rnd, key)); return { syms, bells: syms.map(s => s !== 'C' && rnd() < BELL) }; };
  const bells = r => r.bells.filter(Boolean).length;

  /* 牛市免費轉：收綠倍數 +1，再用新倍數付型態。2 個鐘加 2 週，3 個以上加 5 週。 */
  const FREE = { weeks: 8, two: 2, three: 5, max: 30, min: 500 };
  const MAXWIN = 500000;          // 每一把最高 5,000 倍
  const freeGame = (rnd, force = -1, syms = 'MMMMM') => {   // force：指定第幾次轉出某個盤面，只有 gen.js 抽大獎時會用
    const weeks = []; let left = FREE.weeks, count = FREE.weeks;
    for (let i = 0; left > 0; i++) {
      const r = i === force ? { syms: [...syms], bells: Array(5).fill(false) } : spin(rnd, 'bull'), n = bells(r);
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
      const win = Math.min(MAXWIN - total, hit ? hit.pay * 100 * mult : 0); total += win;
      out.push({ type: 'week', syms: r.syms.join(''), bells: r.bells.map(Number), green, mult, pattern: hit ? hit.p.id : null, at: hit ? hit.at : [], win, add, weeks: count, total });
      if (total >= MAXWIN) break;
    }
    return { out, total: Math.max(FREE.min, total) };
  };

  /* 多空對決（Long or Short）：K 棒自己一根一根開，漲跌各半。每根綠的往上爬一格，第二根紅的結束。
     只會往上加，不會往下掉，玩家不用做任何選擇。 */
  const LADDER = [3, 5, 8, 12, 20, 30, 60, 120, 250], REDS = 2, STEPS = 'xXCsBM';
  const climb = rnd => { let s = '', k = 0, m = 0; while (m < REDS && k < LADDER.length - 1) { const green = rnd() < .5, x = rnd(), z = x < .4 ? 0 : x < .8 ? 1 : 2; green ? k++ : m++; s += STEPS[(green ? 3 : 0) + z]; } return s; };

  const MODES = {
    SAFE: { cost: 1, rtp: 96.35, max: 5000 }, HOLD: { cost: 1, rtp: 96.35, max: 5000 }, YOLO: { cost: 1, rtp: 96.35, max: 5000 },
    BULL_RUN: { cost: 35, rtp: 96.30, max: 5000, only: 'free' }, LONG_OR_SHORT: { cost: 17, rtp: 96.28, max: 250, only: 'climb' }
  };
  const mulberry = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  /* 一把的短碼：盤面 5 碼 + 鐘的位置 1 碼，後面接 F 免費轉、L 多空對決 */
  const mask = b => b.reduce((t, v, i) => t + (v ? 1 << i : 0), 0).toString(32), unmask = c => { const v = parseInt(c, 32); return all.map(i => !!(v >> i & 1)); };
  const pack = r => r.syms.join('') + mask(r.bells), unpack = s => ({ syms: [...s.slice(0, 5)], bells: unmask(s[5]) });
  const code = ({ board, weeks, steps }) => (board ? pack(board) : '') + (weeks ? 'F' + weeks.map(pack).join('') : '') + (steps ? 'L' + steps : '');
  // 短碼 → 前端要演的事件。
  const expand = (c, mode = 'SAFE') => {
    const ev = []; let win = 0; const m = /^([MBsdxXC]{5}[0-9a-v])?(?:F([MBsdxXC0-9a-v]+))?(?:L([MBsxXC]+))?$/.exec(c);
    if (!m) throw Error('bad code ' + c);
    if (m[1]) {
      const b = unpack(m[1]), h = evaluate(b.syms, mode); ev.push({ type: 'board', syms: m[1].slice(0, 5), bells: b.bells.map(Number) });
      if (h) { win = Math.round(h.pay * 100); ev.push({ type: 'pattern', pattern: h.p.id, at: h.at, win }); }
    }
    if (m[2]) { const g = playFree(m[2].match(/.{6}/g).map(unpack)); win = Math.min(MAXWIN, win + g.total); ev.push({ type: 'freeStart', weeks: FREE.weeks }, ...g.out, { type: 'freeEnd', win: g.total }); }
    if (m[3]) { let k = 0; ev.push({ type: 'climbStart', step: 0, win: LADDER[0] * 100 }); [...m[3]].forEach(candle => { if (up(candle)) k++; ev.push({ type: 'climb', candle, step: k, win: LADDER[k] * 100 }); }); win = Math.min(MAXWIN, win + LADDER[k] * 100); ev.push({ type: 'climbEnd', win: LADDER[k] * 100 }); }
    ev.push({ type: 'finalWin', win }); return { events: ev, payout: win };
  };
  return { SYMS, BELL, PATTERNS, PAYS, FREE, LADDER, REDS, MODES, MAXWIN, evaluate, spin, freeGame, playFree, climb, code, expand, pct, sum, mulberry };
})();
if (typeof module !== 'undefined') module.exports = Engine;
