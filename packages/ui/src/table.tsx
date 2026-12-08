// biome-ignore-all lint/a11y/noRedundantRoles: Responsive CSS changes the display of these table elements.
import type { ReactNode } from "react";
import { Button } from "./button";
import { EmptyState, Skeleton } from "./feedback";
import { Checkbox } from "./fields";

export type CursorPage<T> = { data: T[]; nextCursor: string | null };
export type TableColumn<T> = {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  primary?: boolean;
};
export type DataTableProps<T extends { id: string }> = {
  label: string;
  columns: readonly TableColumn<T>[];
  rows: CursorPage<T>;
  selectedIds?: readonly string[];
  onSelectionChange?: (ids: string[]) => void;
  onLoadMore?: () => void;
  loadingMore?: boolean;
  status?: "default" | "loading" | "empty" | "error";
  emptyState?: ReactNode;
  error?: { message: string; onRetry: () => void };
};

export function DataTable<T extends { id: string }>({
  label,
  columns,
  rows,
  selectedIds = [],
  onSelectionChange,
  onLoadMore,
  loadingMore,
  status = "default",
  emptyState,
  error,
}: DataTableProps<T>) {
  const toggle = (ids: string[], checked: boolean) =>
    onSelectionChange?.(
      checked ? Array.from(new Set([...selectedIds, ...ids])) : selectedIds.filter((id) => !ids.includes(id)),
    );
  const visibleIds = rows.data.map(({ id }) => id);
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  if (status === "error")
    return (
      <EmptyState
        title="Could not load this list"
        illustration={null}
        {...(error
          ? {
              description: error.message,
              action: (
                <Button size="sm" onClick={error.onRetry}>
                  Try again
                </Button>
              ),
            }
          : {})}
      />
    );
  if (status === "loading")
    return (
      <div role="status" aria-label={`Loading ${label}`} className="grid gap-3 py-4">
        {["first", "second", "third"].map((row) => (
          <Skeleton key={row} className="h-[50px]" />
        ))}
      </div>
    );
  if (status === "empty" || rows.data.length === 0)
    return emptyState ?? <EmptyState title="Nothing here yet" />;

  return (
    <div className="min-w-0">
      <table
        aria-label={label}
        role="table"
        className="block w-full border-collapse text-sm xl:table xl:table-fixed"
      >
        <thead role="rowgroup" className="hidden text-xs text-gray-700 xl:table-header-group">
          <tr role="row" className="h-[46px] border-b border-border">
            {onSelectionChange ? (
              <th role="columnheader" scope="col" className="w-12">
                <Checkbox
                  hideLabel
                  label="Select all visible rows"
                  checked={allSelected}
                  indeterminate={!allSelected && visibleIds.some((id) => selectedIds.includes(id))}
                  onChange={(event) => toggle(visibleIds, event.currentTarget.checked)}
                />
              </th>
            ) : null}
            {columns.map((column) => (
              <th
                key={column.key}
                role="columnheader"
                scope="col"
                className="px-2 text-left font-normal break-words"
              >
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="grid gap-3 xl:table-row-group">
          {rows.data.map((row, index) => (
            <tr
              key={row.id}
              role="row"
              className="grid min-w-0 gap-2 rounded-sm border border-border p-3 xl:table-row xl:h-[50px] xl:rounded-none xl:border-0 xl:border-b xl:p-0"
            >
              {onSelectionChange ? (
                <td role="cell" className="flex items-center xl:table-cell">
                  <Checkbox
                    label={`Select row ${index + 1}`}
                    hideLabel
                    checked={selectedIds.includes(row.id)}
                    onChange={(event) => toggle([row.id], event.currentTarget.checked)}
                  />
                </td>
              ) : null}
              {columns.map((column) => (
                <td
                  key={column.key}
                  role="cell"
                  className={`grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-start gap-2 break-words xl:table-cell xl:px-2 xl:align-middle ${column.primary ? "font-semibold" : ""}`}
                >
                  <span className="text-xs font-normal text-gray-700 xl:hidden">{column.label}</span>
                  <div className="min-w-0">{column.render(row)}</div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.nextCursor !== null && onLoadMore ? (
        <div className="mt-4 flex justify-center">
          <Button size="sm" variant="outline" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
