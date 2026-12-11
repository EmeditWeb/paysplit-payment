import { Button, Checkbox, type CursorPage, EmptyState, type TableColumn } from "@paysplit/ui";
import { type ReactNode, useState } from "react";

type Props<T> = {
  label: string;
  columns: readonly TableColumn<T>[];
  rows: CursorPage<T>;
  selectable?: boolean;
  onLoadMore?: () => void;
  loadingMore?: boolean;
  emptyState?: ReactNode;
  footer?: ReactNode;
};

export function AdminTable<T extends { id: string }>({
  label,
  columns,
  rows,
  selectable,
  onLoadMore,
  loadingMore,
  emptyState,
  footer,
}: Props<T>) {
  const [selected, setSelected] = useState<string[]>([]);
  const [selectionOnly, setSelectionOnly] = useState(false);
  const visibleIds = rows.data.map(({ id }) => id);
  const selectedCount = visibleIds.filter((id) => selected.includes(id)).length;
  const filtered = selectionOnly && selectedCount > 0;
  const displayed = filtered ? rows.data.filter(({ id }) => selected.includes(id)) : rows.data;
  const allChecked = selectedCount > 0 && selectedCount === visibleIds.length;
  function toggle(ids: string[], checked: boolean) {
    setSelected((previous) =>
      checked ? [...new Set([...previous, ...ids])] : previous.filter((id) => !ids.includes(id)),
    );
    if (
      !checked &&
      ids.filter((id) => visibleIds.includes(id) && selected.includes(id)).length === selectedCount
    )
      setSelectionOnly(false);
  }
  return (
    <>
      {selectable && selectedCount > 0 ? (
        <div className="flex flex-wrap items-center gap-x-3 px-2 pb-1 text-xs text-field-hint">
          <span role="status">{selectedCount} selected</span>
          <Button
            variant="text"
            className="min-h-11 text-xs"
            aria-pressed={filtered}
            onClick={() => setSelectionOnly(!filtered)}
          >
            {filtered ? "Show all rows" : "Show selected only"}
          </Button>
          <Button
            variant="text"
            className="min-h-11 text-xs"
            onClick={() => {
              setSelected([]);
              setSelectionOnly(false);
            }}
          >
            Clear selection
          </Button>
        </div>
      ) : null}
      <div className="min-w-0 overflow-hidden rounded-[20px] border border-border bg-surface">
        {displayed.length ? (
          <table aria-label={label} className="block w-full table-fixed border-collapse text-sm lg:table">
            <thead className="hidden lg:table-header-group">
              <tr className="h-11 border-b border-border text-xs text-field-hint">
                {selectable ? (
                  <th scope="col" className="w-10">
                    <Checkbox
                      hideLabel
                      label="Select all rows"
                      checked={allChecked}
                      indeterminate={selectedCount > 0 && !allChecked}
                      onChange={(event) => toggle(visibleIds, event.currentTarget.checked)}
                    />
                  </th>
                ) : null}
                {columns.map(({ key, label, primary }) => (
                  <th
                    key={key}
                    scope="col"
                    className={`px-2 text-left font-normal ${primary ? (columns.length > 7 ? "w-[19%]" : "w-[29%]") : key === "action" ? (columns.length > 7 ? "w-[126px]" : "w-14") : ""}`}
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="block divide-y divide-border lg:table-row-group">
              {displayed.map((row, index) => (
                <tr
                  key={row.id}
                  className="grid min-w-0 gap-1.5 p-3 lg:table-row lg:h-[52px] lg:p-0 lg:hover:bg-gray-50/60"
                >
                  {selectable ? (
                    <td className="lg:table-cell">
                      <Checkbox
                        hideLabel
                        label={`Select row ${index + 1}`}
                        checked={selected.includes(row.id)}
                        onChange={(event) => toggle([row.id], event.currentTarget.checked)}
                      />
                    </td>
                  ) : null}
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,2fr)] items-center gap-2 lg:table-cell lg:px-2 lg:py-1 lg:text-[13px] lg:leading-4"
                    >
                      <span className="text-xs text-field-hint lg:hidden">{column.label}</span>
                      <div className="min-w-0 [overflow-wrap:anywhere]">{column.render(row)}</div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          (emptyState ?? <EmptyState title="Nothing here yet" />)
        )}
      </div>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 px-2 pt-1 text-xs text-field-hint">
        <p>
          {displayed.length} {displayed.length === 1 ? "entry" : "entries"} shown
          {rows.nextCursor ? " · More available" : ""}
        </p>
        {footer}
        {rows.nextCursor && onLoadMore ? (
          <Button size="sm" variant="outline" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </Button>
        ) : null}
      </div>
    </>
  );
}
