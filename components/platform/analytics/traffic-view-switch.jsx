"use client";

export default function TrafficViewSwitch({ handleTrafficViewChange, trafficView }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {[
        { key: "overview", label: "Overview" },
        { key: "visitors", label: "Visitor journeys" },
      ].map((view) => (
        <button
          key={view.key}
          type="button"
          onClick={() => handleTrafficViewChange(view.key)}
          className={`rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${ trafficView === view.key ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50" }`}
        >
          {view.label}
        </button>
      ))}
    </div>
  );
}
