/* 模擬的遊戲伺服器。餘額和還沒結束的一把存在這台瀏覽器裡，結果從 rounds.json 按權重抽，沒有連到任何真的伺服器。
   金額都是整數，1,000,000 = 1 個單位。 */
const Rgs = (() => {
  const KEY = 'hold-or-rekt-3', UNIT = 1e6, START = 10000 * UNIT, MATH = 2, LEVELS = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].map(v => v * UNIT);
  // math：結果包的版本，換包之後舊的編號就不能用了，只留餘額
  let db = { bal: START, round: null, last: null, n: 0, math: MATH }, pack = null;
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch { /* 無痕模式存不了就算了 */ } };
  const fail = code => Object.assign(Error(code), { code });
  const load = () => pack ||= fetch('rounds.json?v=9').then(r => { if (!r.ok) throw fail('ERR_LOAD'); return r.json(); }).then(rows => {
    const by = {}; rows.forEach(([m, w, pay, code], i) => { const b = by[m] ||= { rows: [], cum: [], sum: 0 }; b.sum += w; b.cum.push(b.sum); b.rows.push({ id: b.rows.length + 1, mode: m, pay, code }); }); return by;
  }).catch(e => { pack = null; throw e.code ? e : fail('ERR_LOAD'); });
  const make = (row, amount, active) => ({ betID: db.n, eventId: row.id, mode: row.mode, amount, payout: row.pay * amount / 100, payoutMultiplier: row.pay, active, state: Engine.expand(row.code, row.mode).events });
  const balance = () => ({ amount: db.bal, currency: 'COIN' });
  const find = async (mode, id) => { const b = (await load())[mode], r = b && b.rows[id - 1]; if (!r) throw fail('ERR_VAL'); return r; };
  return {
    UNIT,
    async authenticate() {
      try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Number.isFinite(d.bal) && d.bal >= 0) db = d.math === MATH ? { ...db, ...d } : { ...db, bal: d.bal }; } catch { /* 讀不到就用預設 */ }
      await load();
      let round = null; if (db.round) try { round = make(await find(db.round.mode, db.round.id), db.round.amount, true); } catch { db.round = null; save(); }
      return { balance: balance(), config: { minBet: LEVELS[0], maxBet: LEVELS[LEVELS.length - 1], betLevels: LEVELS, defaultBetLevel: 100 * UNIT }, round };
    },
    async play({ mode, amount }) {
      const M = Engine.MODES[mode]; if (!M || !LEVELS.includes(amount)) throw fail('ERR_VAL'); if (db.round) throw fail('ERR_BE');
      const cost = amount * M.cost; if (cost > db.bal) throw fail('ERR_IPB');
      const b = (await load())[mode], x = Math.random() * b.sum; let lo = 0, hi = b.cum.length - 1; while (lo < hi) { const k = lo + hi >> 1; if (b.cum[k] > x) hi = k; else lo = k + 1; }
      const row = b.rows[lo]; db.bal -= cost; db.n++; db.last = { mode, id: row.id, amount }; db.round = row.pay ? { mode, id: row.id, amount } : null; save();   // 沒中獎的一把當場結束
      return { balance: balance(), round: make(row, amount, !!row.pay) };
    },
    async endRound() { if (db.round) { const r = await find(db.round.mode, db.round.id); db.bal += r.pay * db.round.amount / 100; db.round = null; save(); } return { balance: balance() }; },
    async replay(mode, event) { const r = await find(mode, +event); return { payoutMultiplier: r.pay, costMultiplier: Engine.MODES[mode].cost, state: Engine.expand(r.code, mode).events }; },
    /* 以下只有試玩版才有 */
    last: () => db.last,
    async sample(mode, test, amount) { const l = (await load())[mode].rows.filter(r => test(r.code, r.pay)); return make(l[Math.floor(Math.random() * l.length)], amount, false); },
    pattern: (eg, amount, mode) => { const { events, payout } = Engine.expand(eg + '0', mode); return { mode, amount, payout: payout * amount / 100, payoutMultiplier: payout, active: false, state: events }; },
    async reset() { db = { ...db, bal: START, round: null }; save(); return { balance: balance() }; }
  };
})();
