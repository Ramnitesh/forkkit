"use client";


export default function VisitorSearches({ traffic }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900">
        What visitors search
      </h3>
      <p className="mb-4 mt-1 text-xs text-slate-400">
        Catalog searches from storefront home and all-products
        pages.
      </p>
      {(traffic?.searches || []).length === 0 ? (
        <p className="text-sm text-slate-400">
          No catalog searches in this period yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-400">
              <tr>
                <th className="py-2 font-medium">Search term</th>
                <th className="py-2 text-right font-medium">
                  Searches
                </th>
                <th className="py-2 text-right font-medium">
                  Visitors
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(traffic?.searches || []).map((item) => (
                <tr key={item.query}>
                  <td className="max-w-[18rem] truncate py-2.5 text-slate-700">
                    {item.query}
                  </td>
                  <td className="py-2.5 text-right">
                    {item.searches}
                  </td>
                  <td className="py-2.5 text-right">
                    {item.visitors}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
