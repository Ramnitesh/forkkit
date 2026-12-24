"use client";

import { Fragment } from "react";
import AppPagination from "@/components/ui/app-pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import EmptyState from "@/components/common/empty-state";
import ErrorAlert from "@/components/common/error-alert";
import ListSkeleton from "@/components/common/list-skeleton";
import { cn } from "@/lib/utils";
import { ChevronRight } from "lucide-react";
import RowActions from "@/components/common/row-actions";
import { useFitLayout } from "@/hooks/use-fit-layout";

const ROW = "px-3 py-2.5 transition-colors";
const CLICKABLE = "cursor-pointer hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary";

/* Click, Enter and Space open the row; keys typed inside it are left alone. */
function openOn(row, onRowClick) {
  if (!onRowClick) return {};
  return {
    tabIndex: 0,
    onClick: () => onRowClick(row),
    onKeyDown: (event) => {
      if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      onRowClick(row);
    },
  };
}

const isRight = (column) => /\btext-right\b/.test(column.className || "");

/*
 * What a phone shows when a list has no card of its own, laid out like the product and
 * order rows and kept balanced: the first column on the left, one column on the right
 * (the right-aligned one, else the last), and the rest spread evenly across a second
 * row, the first at the left edge and the last at the right edge.
 */
function DefaultCard({ columns, row }) {
  const usable = columns.filter((column) => column.cell && !ACTION_KEYS.has(column.key));
  const [first, ...rest] = usable;
  if (!first) return null;
  const end = rest.find(isRight) || (rest.length > 1 ? rest[rest.length - 1] : null);
  const details = rest.filter((column) => column !== end);
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">{first.cell(row)}</div>
        {end && <div className="max-w-[45%] shrink-0 text-right">{end.cell(row)}</div>}
      </div>
      {details.length > 0 && (
        <dl className="mt-2 flex flex-wrap items-start justify-between gap-x-4 gap-y-1.5 text-xs">
          {details.map((column, index) => (
            <div
              key={column.key}
              className={cn("min-w-0", index === details.length - 1 && details.length > 1 && "text-right")}
            >
              <dt className="text-muted-foreground">{column.header}</dt>
              <dd className="mt-0.5 break-words text-foreground">{column.cell(row)}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

const ACTION_KEYS = new Set(["action", "actions"]);

const Arrow = () => <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />;

/* The action column of the table. With no actions it shows the column's own note, if it has one. */
function TableActions({ column, row, actions, opens }) {
  const items = (actions || []).filter(Boolean);
  const content = items.length ? <RowActions actions={items} maxInline={3} /> : (column.cell?.(row) ?? null);
  if (!opens) return content;
  return (
    <div className="flex items-center justify-end gap-1">
      {content}
      <Arrow />
    </div>
  );
}

/* A card with its actions in one menu. A column that only holds a note (no actions) stays. */
function ActionCard({ columns, row, renderCard, actions, opens }) {
  const items = (actions || []).filter(Boolean);
  const shown = columns.filter((column) => !ACTION_KEYS.has(column.key) || (!items.length && column.cell?.(row)));
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{renderCard ? renderCard(row) : <DefaultCard columns={shown} row={row} />}</div>
      {(items.length > 0 || opens) && (
        <div className="flex shrink-0 items-center">
          <RowActions actions={items} />
          {opens && <Arrow />}
        </div>
      )}
    </div>
  );
}

/*
 * The standard list: a table on wide screens, compact divided rows on phones (the
 * same as orders), with loading, error, empty state and pagination.
 *
 * columns: [{ key, header, cell(row), className }]
 * rowActions: (row) => actions for <RowActions>. They fill the "action"/"actions"
 *             column, which then needs no cell, and sit beside the phone card.
 * empty:   props for <EmptyState>
 * pagination: props for <AppPagination>; leave out for a list shown in full.
 * groups:  optional [{ key, heading, emptyNote, rows }] instead of `rows`: the rows come in sections,
 *          each under a full-width heading (and a note when the section has no rows).
 * bare:    for a list that already sits inside a card.
 */
export default function DataList({
  columns,
  rows = [],
  groups,
  rowKey = "id",
  loading = false,
  error,
  empty,
  renderCard,
  rowActions,
  onRowClick,
  isRowClickable,
  pagination,
  itemLabel = "items",
  bare = false,
}) {
  /*
   * The compact rows push their left and right content to opposite edges, so on a list that is
   * wide but not yet "table wide" they leave a big gap between the two. So the table takes over
   * early (about 80px a column, between 520 and 720px) and scrolls sideways if it is a little tight.
   */
  const fitRef = useFitLayout(Math.min(720, Math.max(520, columns.length * 80)));

  const sections = groups || [{ key: "all", rows }];
  const hasRows = groups ? groups.length > 0 : rows.length > 0;

  if (loading && !hasRows) return <ListSkeleton />;

  /* A clickable row always shows a right arrow; the action column carries it when there is one. */
  /* `isRowClickable(row)` lets a list open only some rows (the rest get no arrow and no hover). */
  const opens = (row) => Boolean(onRowClick) && (!isRowClickable || isRowClickable(row));
  const arrowColumn = Boolean(onRowClick) && !(rowActions && columns.some((column) => ACTION_KEYS.has(column.key)));

  if (!hasRows) {
    return error ? <ErrorAlert>{error}</ErrorAlert> : <EmptyState {...empty} className={cn(bare && "border-0 bg-transparent", empty?.className)} />;
  }

  return (
    <>
      <ErrorAlert>{error}</ErrorAlert>

      <div ref={fitRef} className={cn("group/fit overflow-hidden rounded-xl border border-border bg-card", bare && "rounded-none border-0 bg-transparent")}>
        <ul className="divide-y divide-border group-data-[fit=table]/fit:hidden">
          {sections.map((section) => (
            <Fragment key={section.key}>
              {section.heading && <li className="bg-muted/70 px-3 py-2">{section.heading}</li>}
              {section.emptyNote && !section.rows.length && <li className="px-3 py-4">{section.emptyNote}</li>}
            {section.rows.map((row) => (
            <li
              key={row[rowKey]}
              className={cn(ROW, opens(row) && CLICKABLE)}
              {...openOn(row, opens(row) ? onRowClick : null)}
            >
              {rowActions ? (
                <ActionCard columns={columns} row={row} renderCard={renderCard} actions={rowActions(row)} opens={opens(row)} />
              ) : opens(row) ? (
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    {renderCard ? renderCard(row) : <DefaultCard columns={columns} row={row} />}
                  </div>
                  <Arrow />
                </div>
              ) : renderCard ? (
                renderCard(row)
              ) : (
                <DefaultCard columns={columns} row={row} />
              )}
            </li>
          ))}
            </Fragment>
          ))}
        </ul>

        <div className="hidden group-data-[fit=table]/fit:block">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow>
                {columns.map((column) => (
                  <TableHead
                    key={column.key}
                    className={cn("px-4 text-[11px] font-semibold uppercase tracking-wide", column.className)}
                  >
                    {column.header}
                  </TableHead>
                ))}
                {arrowColumn && <TableHead className="w-10 px-2" aria-hidden="true" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {sections.map((section) => (
                <Fragment key={section.key}>
                  {section.heading && (
                    <TableRow className="bg-muted/70 hover:bg-muted/70">
                      <TableCell colSpan={columns.length + (arrowColumn ? 1 : 0)} className="px-4 py-2">
                        {section.heading}
                      </TableCell>
                    </TableRow>
                  )}
                  {section.emptyNote && !section.rows.length && (
                    <TableRow>
                      <TableCell colSpan={columns.length + (arrowColumn ? 1 : 0)} className="px-4 py-4">
                        {section.emptyNote}
                      </TableCell>
                    </TableRow>
                  )}
                {section.rows.map((row) => (
                <TableRow key={row[rowKey]} className={cn(opens(row) && CLICKABLE)} {...openOn(row, opens(row) ? onRowClick : null)}>
                  {columns.map((column) => (
                    <TableCell key={column.key} className={cn("px-4 py-3", column.className)}>
                      {rowActions && ACTION_KEYS.has(column.key) ? (
                        <TableActions column={column} row={row} actions={rowActions(row)} opens={opens(row)} />
                      ) : (
                        column.cell(row)
                      )}
                    </TableCell>
                  ))}
                  {arrowColumn && (
                    <TableCell className="w-10 px-2 py-3">
                      {opens(row) && <Arrow />}
                    </TableCell>
                  )}
                </TableRow>
              ))}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>

        {pagination && pagination.totalItems > 0 && <AppPagination {...pagination} itemLabel={itemLabel} className="bg-muted/50" />}
      </div>
    </>
  );
}
