/** گام پایهٔ اسلایدر قیمت بر اساس گران‌ترین محصول (به تومان) */
function baseStep(max: number) {
  return max >= 1_000_000 ? 50_000 : max >= 100_000 ? 10_000 : max >= 10_000 ? 1_000 : 1;
}

/**
 * محدودهٔ اسلایدر از روی قیمت‌های واقعی محصولات:
 * ابتدا به پایین و انتها به بالا به مضرب گام گرد می‌شود تا مرزها عدد گرد باشند.
 * وقتی هیچ محصولی نیست، یک بازهٔ پیش‌فرض برگردانده می‌شود (فیلتر همیشه نمایش داده می‌شود).
 */
export function priceScale(prices: number[]) {
  if (!prices.length) return { lo: 0, hi: 10_000_000, step: 50_000 };
  let min = Infinity, max = 0;
  for (const p of prices) { if (p < min) min = p; if (p > max) max = p; }
  const step = baseStep(max);
  let lo = Math.floor(min / step) * step;
  const hi = Math.max(Math.ceil(max / step) * step, step);
  // وقتی همهٔ قیمت‌ها یکسان است، بازه از صفر شروع می‌شود تا فیلتر قابل استفاده بماند
  if (lo >= hi) lo = 0;
  return { lo, hi, step };
}
