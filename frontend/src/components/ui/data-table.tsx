"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type ColumnDef, flexRender, getCoreRowModel, type SortingState, useReactTable } from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import * as React from "react";
import { useDebounce } from "@/hooks";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PaginationMeta } from "@/types";
import { Button } from "./button";
import { Input, Select } from "./form";
import { EmptyState, Skeleton } from "./misc";

export type { ColumnDef };

/** Kolom bisa diberi meta.sortKey (kolom server) dan meta.className */
type ColMeta = { sortKey?: string; className?: string; headerClassName?: string };

// ------------------------------------------------------------------ Hook list server-side

export function useServerTable<T>(
  key: string,
  endpoint: string,
  options: { filters?: Record<string, unknown>; defaultSort?: { id: string; desc: boolean }; perPage?: number; enabled?: boolean } = {},
) {
  const [page, setPage] = React.useState(1);
  const [perPage, setPerPage] = React.useState(options.perPage ?? 15);
  const [search, setSearch] = React.useState("");
  const [sorting, setSorting] = React.useState<SortingState>(options.defaultSort ? [options.defaultSort] : []);
  const debounced = useDebounce(search, 350);
  const filters = options.filters ?? {};
  const filterKey = JSON.stringify(filters);

  React.useEffect(() => setPage(1), [debounced, filterKey, perPage]);

  const params = {
    page,
    per_page: perPage,
    search: debounced || undefined,
    sort: sorting[0]?.id,
    direction: sorting[0] ? (sorting[0].desc ? "desc" : "asc") : undefined,
    ...filters,
  };

  const query = useQuery({
    queryKey: [key, params],
    queryFn: async () => (await api.get<{ data: T[]; meta: PaginationMeta & Record<string, unknown> }>(endpoint, { params })).data,
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
  });

  return { query, page, setPage, perPage, setPerPage, search, setSearch, sorting, setSorting, params };
}

// ------------------------------------------------------------------ Komponen tabel

export function DataTable<T>({
  columns,
  table: t,
  empty,
  onRowClick,
  toolbar,
  searchPlaceholder = "Cari...",
  hideSearch,
}: {
  columns: ColumnDef<T, unknown>[];
  table: ReturnType<typeof useServerTable<T>>;
  empty?: React.ReactNode;
  onRowClick?: (row: T) => void;
  toolbar?: React.ReactNode;
  searchPlaceholder?: string;
  hideSearch?: boolean;
}) {
  const { query, sorting, setSorting } = t;
  const data = React.useMemo(() => query.data?.data ?? [], [query.data]);
  const meta = query.data?.meta;

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    manualSorting: true,
    manualPagination: true,
    enableSortingRemoval: false,
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
  });

  return (
    <div>
      {(!hideSearch || toolbar) && (
        <div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center">
          {!hideSearch && (
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={t.search} onChange={(e) => t.setSearch(e.target.value)} placeholder={searchPlaceholder} className="pl-9 pr-8" aria-label="Pencarian" />
              {t.search && (
                <button type="button" onClick={() => t.setSearch("")} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-accent" aria-label="Hapus pencarian">
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}
          {toolbar && <div className="flex flex-1 flex-wrap items-center gap-2 sm:justify-end">{toolbar}</div>}
        </div>
      )}

      <div className="scrollbar-thin relative overflow-x-auto">
        {query.isFetching && !query.isLoading && <div className="absolute inset-x-0 top-0 h-0.5 animate-pulse bg-primary" />}
        <table className="w-full text-sm">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b bg-muted/50">
                {hg.headers.map((header) => {
                  const m = header.column.columnDef.meta as ColMeta | undefined;
                  const sortable = !!m?.sortKey;
                  const current = sorting[0];
                  const sortState = sortable && current && current.id === m!.sortKey ? (current.desc ? "desc" : "asc") : false;
                  return (
                    <th key={header.id} className={cn("whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground", m?.headerClassName)} aria-sort={sortState ? (sortState === "asc" ? "ascending" : "descending") : undefined}>
                      {sortable ? (
                        <button
                          type="button"
                          className="inline-flex cursor-pointer items-center gap-1 uppercase hover:text-foreground"
                          onClick={() => setSorting([{ id: m!.sortKey!, desc: sortState === "asc" }])}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {sortState === "asc" ? <ArrowUp className="size-3.5" /> : sortState === "desc" ? <ArrowDown className="size-3.5" /> : <ArrowUpDown className="size-3.5 opacity-40" />}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {query.isLoading
              ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b last:border-0">
                    {columns.map((_, j) => (
                      <td key={j} className="px-4 py-3.5">
                        <Skeleton className="h-4 w-full max-w-40" />
                      </td>
                    ))}
                  </tr>
                ))
              : table.getRowModel().rows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                    className={cn("border-b transition-colors last:border-0 hover:bg-muted/40", onRowClick && "cursor-pointer")}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className={cn("px-4 py-3 align-middle", (cell.column.columnDef.meta as ColMeta | undefined)?.className)}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
        {!query.isLoading && data.length === 0 && (empty ?? <EmptyState description={t.search ? `Tidak ada hasil untuk "${t.search}".` : undefined} />)}
        {query.isError && <p className="p-6 text-center text-sm text-destructive">Gagal memuat data. Coba muat ulang halaman.</p>}
      </div>

      {meta && meta.total > 0 && <Pagination meta={meta} onPage={t.setPage} perPage={t.perPage} onPerPage={t.setPerPage} />}
    </div>
  );
}

export function Pagination({ meta, onPage, perPage, onPerPage }: { meta: PaginationMeta; onPage: (p: number) => void; perPage?: number; onPerPage?: (n: number) => void }) {
  const pages = React.useMemo(() => {
    const out: (number | "...")[] = [];
    const { current_page: c, last_page: l } = meta;
    for (let p = 1; p <= l; p++) {
      if (p === 1 || p === l || Math.abs(p - c) <= 1) out.push(p);
      else if (out[out.length - 1] !== "...") out.push("...");
    }
    return out;
  }, [meta]);

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t px-4 py-3 text-sm sm:flex-row">
      <div className="flex items-center gap-3 text-muted-foreground">
        <span>
          {formatNumber(meta.from ?? 0)}–{formatNumber(meta.to ?? 0)} dari {formatNumber(meta.total)} data
        </span>
        {onPerPage && (
          <Select value={perPage} onChange={(e) => onPerPage(Number(e.target.value))} className="h-8 w-20 text-xs" aria-label="Data per halaman">
            {[10, 15, 25, 50, 100].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        )}
      </div>
      <nav className="flex items-center gap-1" aria-label="Paginasi">
        <Button variant="outline" size="icon-sm" disabled={meta.current_page <= 1} onClick={() => onPage(meta.current_page - 1)} aria-label="Halaman sebelumnya">
          <ChevronLeft />
        </Button>
        {pages.map((p, i) =>
          p === "..." ? (
            <span key={`e${i}`} className="px-1 text-muted-foreground">
              …
            </span>
          ) : (
            <Button key={p} size="icon-sm" variant={p === meta.current_page ? "default" : "ghost"} onClick={() => onPage(p)} aria-current={p === meta.current_page ? "page" : undefined}>
              {p}
            </Button>
          ),
        )}
        <Button variant="outline" size="icon-sm" disabled={meta.current_page >= meta.last_page} onClick={() => onPage(meta.current_page + 1)} aria-label="Halaman berikutnya">
          <ChevronRight />
        </Button>
      </nav>
    </div>
  );
}
