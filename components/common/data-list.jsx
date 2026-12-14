"use client";

import AppPagination from "@/components/ui/app-pagination";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import EmptyState from "@/components/common/empty-state";
import ErrorAlert from "@/components/common/error-alert";
import ListSkeleton from "@/components/common/list-skeleton";
import { cn } from "@/lib/utils";
import RowActions from "@/components/common/row-actions";

const CARD = "rounded-xl border border-border bg-card p-3";
const CLICKABLE = "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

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

/* What a phone shows when a list has no card of its own: the first column, then label and value pairs. */
function DefaultCard({ columns, row }) {
  const [first, ...rest] = columns;
  return (
    <>
      {first.cell(row)}
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
        {rest.map((column) => (
          <div key={column.key} className="min-w-0">
            <dt className="text-muted-foreground">{column.header}</dt>
            <dd className="mt-0.5 break-words text-foreground">{column.cell(row)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const ACTION_KEYS = new Set(["action", "actions"]);

/* A card with its actions in one menu. A column that only holds a note (no actions) stays. */
function ActionCard({ columns, row, renderCard, actions }) {
  const items = (actions || []).filter(Boolean);
  const shown = columns.filter((column) => !ACTION_KEYS.has(column.key) || (!items.length && column.cell(row)));
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">{renderCard ? renderCard(row) : <DefaultCard columns={shown} row={row} />}</div>
      <RowActions actions={items} />
    </div>
  );
}

/*
 * The standard list: a table on wide screens, cards on phones, with loading,
 * error, empty state and pagination.
 *
 * columns: [{ key, header, cell(row), className }]
 * rowActions: (row) => actions for <RowActions>; phone cards show them in a menu
 *             in place of the "action"/"actions" column.
 * empty:   props for <EmptyState>
 * pagination: props for <AppPagination>; leave out for a list shown in full.
 * bare:    for a list that already sits inside a card.
 */
export default function DataList({
  columns,
  rows,
  rowKey = "id",
  loading = false,
  error,
  empty,
  renderCard,
  rowActions,
  onRowClick,
  pagination,
  itemLabel = "items",
  bare = false,
}) {
  if (loading && !rows.length) return <ListSkeleton />;

  if (!rows.length) {
    return error ? <ErrorAlert>{error}</ErrorAlert> : <EmptyState {...empty} className={cn(bare && "border-0 bg-transparent", empty?.className)} />;
  }

  return (
    <>
      <ErrorAlert>{error}</ErrorAlert>

      <ul className="space-y-3 md:hidden">
        {rows.map((row) => (
          <li
            key={row[rowKey]}
            className={cn(CARD, onRowClick && CLICKABLE)}
            {...openOn(row, onRowClick)}
          >
            {rowActions ? (
              <ActionCard columns={columns} row={row} renderCard={renderCard} actions={rowActions(row)} />
            ) : renderCard ? (
              renderCard(row)
            ) : (
              <DefaultCard columns={columns} row={row} />
            )}
          </li>
        ))}
      </ul>

      <Card className={cn("hidden overflow-hidden shadow-none md:block", bare && "rounded-none border-0 bg-transparent")}>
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
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row[rowKey]} className={cn(onRowClick && CLICKABLE)} {...openOn(row, onRowClick)}>
                {columns.map((column) => (
                  <TableCell key={column.key} className={cn("px-4 py-3", column.className)}>
                    {column.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {pagination && pagination.totalItems > 0 && (
        <Card className="mt-4 overflow-hidden shadow-none">
          <AppPagination {...pagination} itemLabel={itemLabel} className="border-t-0" />
        </Card>
      )}
    </>
  );
}
