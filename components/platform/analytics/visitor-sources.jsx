"use client";

export default function VisitorSources({ traffic }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h3 className="font-bold text-slate-900">Visitor sources</h3>
      <p className="mb-4 mt-1 text-xs text-slate-400">
        First-touch campaign or referring site. New attribution data
        starts collecting after this update.
      </p>
      {(traffic?.sources || []).length === 0 ? (
        <p className="text-sm text-slate-400">
          No source data in this period yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 text-xs text-slate-400">
              <tr>
                <th className="py-2 font-medium">Source</th>
                <th className="py-2 font-medium">Campaign</th>
                <th className="py-2 text-right font-medium">
                  Visitors
                </th>
                <th className="py-2 text-right font-medium">
                  Views
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(traffic?.sources || []).map((item) => (
                <tr
                  key={`${item.source}-${item.medium || ""}-${item.campaign || ""}`}
                >
                  <td className="py-2.5 text-slate-700">
                    {item.source}
                  </td>
                  <td className="py-2.5 text-xs text-slate-500">
                    {item.campaign || item.medium || "-"}
                  </td>
                  <td className="py-2.5 text-right">
                    {item.visitors}
                  </td>
                  <td className="py-2.5 text-right">
                    {item.views}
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
