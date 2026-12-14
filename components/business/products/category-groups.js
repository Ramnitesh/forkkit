/*
 * The category headings for one page of the catalog. `filtered` is already in
 * category order. A category with nothing in it gets its heading on the page
 * where it falls in that order, so it takes no place in the page count.
 */
export function categoryGroups({ cats, filtered, pageRows, start, showEmpty }) {
  const order = new Map(cats.map((c, index) => [c.id, index]));
  const indexOf = (product) => order.get(product.categoryId) ?? cats.length;

  const after = start > 0 && filtered[start - 1] ? indexOf(filtered[start - 1]) : -1;
  const isLastPage = start + pageRows.length >= filtered.length;
  const upTo = isLastPage ? cats.length : indexOf(pageRows[pageRows.length - 1]);

  const groups = [];
  cats.forEach((category, index) => {
    const rows = pageRows.filter((p) => p.categoryId === category.id);
    const total = filtered.filter((p) => p.categoryId === category.id).length;
    if (rows.length || (showEmpty && total === 0 && index > after && index <= upTo)) {
      groups.push({ category, rows, total });
    }
  });

  /* Products whose category no longer exists still have to be reachable. */
  const rows = pageRows.filter((p) => !order.has(p.categoryId));
  if (rows.length) {
    const total = filtered.filter((p) => !order.has(p.categoryId)).length;
    groups.push({ category: null, rows, total });
  }

  return groups;
}
