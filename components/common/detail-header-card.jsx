import { Card } from "@/components/ui/card";

/*
 * The card at the top of every details screen (team member, membership, shared group):
 * a small label, the title, one highlighted line, one quiet line, then the status and
 * actions on the right - on every screen width, never wrapped below. The status sits beside the title. Each line takes an icon so the screens read the same.
 *
 * lines: [{ icon, text }] - the first is the highlighted line, the rest are quiet.
 */
export default function DetailHeaderCard({ label, title, titleAddon, lines = [], status, actions, children }) {
  const [main, ...quiet] = lines.filter((line) => line?.text);
  return (
    <Card className="overflow-hidden rounded-xl border border-neutral-200 shadow-none">
      <div className="p-4 sm:p-5">
        {/* The title shares a row with the actions; below it, a phone's lines run the full width, and a wide screen's stop short of the action column. */}
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3">
          <div className="min-w-0">
            {label ? <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p> : null}
            <h1 className="mt-1 flex flex-wrap items-center gap-2 break-words text-xl font-bold text-foreground sm:text-2xl">
              {title}
              {titleAddon}
              {status}
            </h1>
          </div>
          {/* The first action sits at the top right, the related ones at the bottom right, level with the last line. */}
          {actions ? (
            <div className="col-start-2 row-start-1 flex shrink-0 flex-col items-end justify-between gap-3 md:row-span-2">{actions}</div>
          ) : null}
          <div className="col-span-2 min-w-0 md:col-span-1">
            {main ? (
              <p className="mt-1 break-words text-sm font-semibold text-primary">
                {main.icon ? <main.icon className="mr-1.5 inline h-4 w-4 align-[-2px]" /> : null}
                {main.text}
              </p>
            ) : null}
            {quiet.map(({ icon: Icon, text }, index) => (
              <p key={index} className="mt-0.5 break-words text-xs text-muted-foreground">
                {Icon ? <Icon className="mr-1.5 inline h-3.5 w-3.5 align-[-2px]" /> : null}
                {text}
              </p>
            ))}
          </div>
        </div>
        {children}
      </div>
    </Card>
  );
}
