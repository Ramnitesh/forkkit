export default function LoadingState({ cards = 6 }) {
  return (
    <main className="p-4 sm:p-6 lg:p-8">
      <div className="animate-pulse space-y-6">
        <div className="h-10 bg-slate-200 rounded-xl w-64" />

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: cards }).map((_, index) => (
            <div
              key={index}
              className="h-32 bg-white border border-slate-100 rounded-2xl"
            />
          ))}
        </div>
      </div>
    </main>
  );
}
