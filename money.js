/* 金額顯示：幣別來自伺服器，1,000,000 = 1 個單位。小數比幣別的位數多時照實顯示，不會四捨五入掉。 */
const Money = (() => {
  const CUR = { COIN: { d: 0 }, USD: { s: '$' }, EUR: { s: '€' }, CAD: { s: 'CA$' }, MXN: { s: 'MX$' }, JPY: { s: '¥', d: 0 }, USDT: { a: 'USDT' }, BTC: { a: 'BTC', d: 8 }, XGC: { a: 'GC' }, XSC: { a: 'SC' } };
  let c = CUR.COIN, code = 'COIN';
  const show = (v, d) => (c.s || '') + (v / 1e6).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) + (c.a ? ' ' + c.a : c === CUR.COIN || c.s ? '' : ' ' + code);
  const base = () => c.d ?? 2;
  return {
    set(k) { code = k || 'COIN'; c = CUR[code] || {}; },
    fmt(v) { v = Math.round(v); let d = base(); while (d < 6 && v % 10 ** (6 - d)) d++; return show(v, d); },
    run(v) { const q = 10 ** Math.max(0, 6 - base()); return show(Math.floor(v / q) * q, base()); }   // 跑動中的數字，固定位數
  };
})();
if (typeof module !== 'undefined') module.exports = Money;
