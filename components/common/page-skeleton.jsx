import { Skeleton } from "@/components/ui/skeleton";

/* What a platform or partner page shows while its first data loads. */
export default function PageSkeleton({ cards = 6 }) {
  return (
    <main className="p-4 sm:p-6 lg:p-8" role="status" aria-label="Loading">
      <Skeleton className="mb-6 h-10 w-64 rounded-xl" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: cards }, (_, index) => (
          <Skeleton key={index} className="h-32 rounded-2xl" />
        ))}
      </div>
    </main>
  );
}
