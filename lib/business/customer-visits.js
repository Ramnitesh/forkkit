/*
 * A "visit" is a past bill at this business: an order that was completed or
 * paid and not cancelled. The POS customer card shows them as visit history.
 */
export const VISIT_FILTER_SQL = (alias) => `
  ${alias}.status <> 'cancelled'
  AND (${alias}.status = 'completed'
       OR LOWER(COALESCE(${alias}."paymentStatus", '')) = 'paid')
`;
