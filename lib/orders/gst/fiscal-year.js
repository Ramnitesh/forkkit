/* Indian financial year (April to March) as "26-27", in IST. */
export function fiscalYearLabel(date = new Date()) {
  const ist = new Date(new Date(date).getTime() + 5.5 * 3600 * 1000);
  const year = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? year : year - 1;

  return `${String(start).slice(-2)}-${String(start + 1).slice(-2)}`;
}
