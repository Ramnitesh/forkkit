"use client";

export function PageHeader() {
  return (
    <header className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
          Features &amp; Add-ons
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Add the tools you need as your business grows. Choose only the
          features you want.
        </p>
      </div>
    </header>
  );
}
