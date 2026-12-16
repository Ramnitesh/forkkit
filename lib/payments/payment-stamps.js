/*
 * Date each new payment row. A row resent without its date keeps the stored
 * one; a stored row that never had a date stays undated.
 */
export function stampPayments(payments, stored = [], now = new Date().toISOString()) {
  const unmatched = Array.isArray(stored) ? [...stored] : [];

  return payments.map((row) => {
    const index = unmatched.findIndex(
      (old) => old?.method === row.method && Number(old?.amount) === row.amount,
    );
    const [old] = index === -1 ? [] : unmatched.splice(index, 1);
    const at = row.at || (old ? old.at : now);

    return at ? { ...row, at } : row;
  });
}
