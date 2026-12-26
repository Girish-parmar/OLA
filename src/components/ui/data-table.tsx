import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { t } from "@/lib/i18n";

export type Sort = { column: string; direction: "asc" | "desc" };
export type Column<Row> = { id: string; title: string; cell: (row: Row) => ReactNode; sortable?: boolean; numeric?: boolean };

type DataTableProps<Row> = {
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  sort?: Sort;
  onSort?: (sort: Sort) => void;
  /** Filter controls shown above the table, and page links below it. */
  filters?: ReactNode;
  pagination?: ReactNode;
};

/** Sorting, filtering and paging happen on the server. This only shows them. */
export function DataTable<Row>({ caption, columns, rows, rowKey, sort, onSort, filters, pagination }: DataTableProps<Row>) {
  return (
    <div className="grid min-w-0 gap-4">
      {filters}
      {/* Scrolls inside its own box, so the page never moves sideways. `relative` keeps screen-reader text inside it too. */}
      <div role="region" aria-label={caption} tabIndex={0} className="relative overflow-x-auto rounded-card border border-line bg-surface">
        <table className="w-full border-collapse text-left">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line">
              {columns.map((column) => {
                const active = sort?.column === column.id ? sort.direction : undefined;
                const Icon = active === "asc" ? ArrowUp : active === "desc" ? ArrowDown : ArrowUpDown;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={active === "asc" ? "ascending" : active === "desc" ? "descending" : undefined}
                    className={cn("px-4 py-1 text-sm whitespace-nowrap", column.numeric && "text-right")}
                  >
                    {column.sortable && onSort ? (
                      <button type="button" className="inline-flex min-h-11 items-center gap-1 font-semibold" onClick={() => onSort({ column: column.id, direction: active === "asc" ? "desc" : "asc" })}>
                        {column.title}
                        <Icon aria-hidden className="size-4" />
                      </button>
                    ) : column.title}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line last:border-0">
                {columns.map((column) => (
                  <td key={column.id} className={cn("px-4 py-3", column.numeric && "text-right tabular-nums")}>{column.cell(row)}</td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={columns.length} className="px-4 py-8 text-center text-muted">{t("ui.tableEmpty")}</td></tr>}
          </tbody>
        </table>
      </div>
      {pagination}
    </div>
  );
}
