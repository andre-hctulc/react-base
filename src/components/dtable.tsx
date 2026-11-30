"use client";

import {
    type ColumnDef,
    type ColumnFiltersState,
    columnFilteringFeature,
    columnSizingFeature,
    columnVisibilityFeature,
    constructFilterFn,
    createFilteredRowModel,
    type ReactTable,
    type OnChangeFn,
    type PaginationState,
    rowPaginationFeature,
    type RowData,
    type SortingState,
    rowSortingFeature,
    tableFeatures,
    type TableOptions,
    type TableState,
    useTable,
} from "@tanstack/react-table";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.js";
import { useMemo, useState, type ComponentProps, type ReactNode } from "react";
import { Empty, EmptyHeader, EmptyDescription } from "@/components/ui/empty.js";
import { cn } from "@/lib/utils.js";
import { Spinner } from "@/components/ui/spinner.js";
import { Button } from "@/components/ui/button.js";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select.js";
import {
    ArrowDownIcon,
    ArrowUpDownIcon,
    ArrowUpIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    LucideFilter,
} from "lucide-react";
import {
    compileFieldFilterRegex,
    FieldFilter,
    type FieldFilterFormData,
    type FieldFilterValueType,
} from "./field-filter.js";
import { Toggle } from "@/components/ui/toggle.js";

const dtableBaseFeatures = tableFeatures({
    columnFilteringFeature,
    columnSizingFeature,
    columnVisibilityFeature,
    rowPaginationFeature,
    rowSortingFeature,
});

export const dtableFeatures = tableFeatures({
    ...dtableBaseFeatures,
    filteredRowModel: createFilteredRowModel(),
});

export type DTableFeatures = typeof dtableBaseFeatures;

type ResolvedDTableFilter =
    | { kind: "text"; value: string }
    | { kind: "condition"; field: keyof FieldFilterFormData; type: string; value: string; regex?: RegExp }
    | { kind: "invalid" };

const dtableFilter = constructFilterFn({
    resolveFilterValue: (filter: unknown): ResolvedDTableFilter => {
        if (typeof filter === "string" || typeof filter === "number" || typeof filter === "boolean") {
            return { kind: "text", value: String(filter ?? "").toLowerCase() };
        }

        if (
            typeof filter !== "object" || filter === null || !("type" in filter) ||
            !("value" in filter) || typeof filter.value !== "string"
        ) {
            console.error("DTable received an invalid field filter.");
            return { kind: "invalid" };
        }
        if (
            filter.type !== "string" && filter.type !== "infer" && filter.type !== "int" &&
            filter.type !== "float" && filter.type !== "date" && filter.type !== "boolean"
        ) {
            console.error("DTable received an unsupported field filter type.");
            return { kind: "invalid" };
        }

        const field = "field" in filter ? filter.field : "equals";
        if (
            field !== "equals" && field !== "gt" && field !== "lt" && field !== "gte" &&
            field !== "lte" && field !== "startsWith" && field !== "endsWith" &&
            field !== "includes" && field !== "regex"
        ) {
            console.error("DTable received an unsupported field filter condition.");
            return { kind: "invalid" };
        }

        const regex = field === "regex" ? compileFieldFilterRegex(filter.value) : undefined;
        if (regex instanceof SyntaxError) {
            console.error("DTable received an invalid regular expression.", regex);
            return { kind: "invalid" };
        }

        return { kind: "condition", field, type: filter.type, value: filter.value, regex };
    },
    autoRemove: (filter: unknown) =>
        filter == null || filter === "" ||
        (typeof filter === "object" && "type" in filter && "value" in filter && filter.value === ""),
    filter: (dataValue: unknown, filter: ResolvedDTableFilter) => {
        if (dataValue == null || filter.kind === "invalid") return false;
        if (filter.kind === "text") return String(dataValue).toLowerCase().includes(filter.value);

        const { field, type, value, regex } = filter;
        if (field === "regex") return regex?.test(String(dataValue)) ?? false;
        if (field === "startsWith") return String(dataValue).toLowerCase().startsWith(value.toLowerCase());
        if (field === "endsWith") return String(dataValue).toLowerCase().endsWith(value.toLowerCase());
        if (field === "includes") return String(dataValue).toLowerCase().includes(value.toLowerCase());

        let left: string | number | bigint | boolean;
        let right: string | number | bigint | boolean;
        if (type === "date" || (type === "infer" && dataValue instanceof Date)) {
            left = dataValue instanceof Date
                ? dataValue.getTime()
                : typeof dataValue === "number" ? dataValue : Date.parse(String(dataValue));
            right = Date.parse(value);
            if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
        } else if ((type === "int" || type === "infer") && typeof dataValue === "bigint") {
            if (!/^-?\d+$/.test(value)) return false;
            left = dataValue;
            right = BigInt(value);
        } else if (type === "int" || type === "float" || (type === "infer" && typeof dataValue === "number")) {
            if (
                value.trim() === "" || (typeof dataValue !== "number" && typeof dataValue !== "string") ||
                (typeof dataValue === "string" && dataValue.trim() === "")
            ) {
                return false;
            }
            left = Number(dataValue);
            right = Number(value);
            if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
        } else if (type === "boolean" || (type === "infer" && typeof dataValue === "boolean")) {
            if (typeof dataValue !== "boolean" || (value !== "true" && value !== "false")) return false;
            left = dataValue;
            right = value === "true";
        } else {
            left = String(dataValue).toLowerCase();
            right = value.toLowerCase();
        }

        switch (field) {
            case "equals": return left === right;
            case "gt": return left > right;
            case "lt": return left < right;
            case "gte": return left >= right;
            case "lte": return left <= right;
        }
    },
});

export interface DTableProps<TData extends RowData = any> extends ComponentProps<"div"> {
    columns: ColumnDef<DTableFeatures, TData, any>[];
    features?: DTableFeatures;
    /**
     * The data to be displayed in the table.
     * If undefined, the table will show a loading state.
     * If an empty array, it will show an empty state.
     */
    data: TData[] | undefined;
    options?: Partial<TableOptions<DTableFeatures, TData>>;
    selector?: (state: TableState<DTableFeatures>) => TableState<DTableFeatures>;
    /** Error content to be displayed in the table. */
    error?: ReactNode;
    /** Empty state content to be displayed when there is no data. */
    empty?: ReactNode;
    /** Loading state content to be displayed when data is undefined. */
    loading?: ReactNode;
    /** Page sizes offered by the pagination control. */
    pageSizeOptions?: number[];
    /**
     * Controlled state takes precedence over the same slice in options.state.
     * Change callbacks use TanStack's value-or-updater convention. Pair each
     * controlled slice with its callback, or configure it through options.
     * External atoms in options take precedence over controlled state.
     * Filtering is client-side by default; set options.manualFiltering to
     * process data externally. Custom features must include a filtered row
     * model to filter locally. Sorting and pagination require row models.
     */
    pagination?: PaginationState;
    onPaginationChange?: OnChangeFn<PaginationState>;
    /**
     * Built-in filters use { type, value, field } values; field is the
     * FieldFilter condition name. String matching is case-insensitive.
     * Plain string values use includes. Custom column filters may use any
     * TanStack value and override the default filter.
     */
    columnFilters?: ColumnFiltersState;
    onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
    sorting?: SortingState;
    onSortingChange?: OnChangeFn<SortingState>;
    /**
     * Show built-in column filter controls. Their type is inferred from the
     * first non-null value unless the controlled filter specifies a type.
     * Defaults to true.
     */
    showFilters?: boolean;
}

interface DTableHeaderProps<TData extends RowData = any> {
    table: ReactTable<DTableFeatures, TData>;
}

function DTableHeader<TData extends RowData = any>({ table }: DTableHeaderProps<TData>) {
    return (
        <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                        const column = header.column;
                        const headerContent = <table.FlexRender header={header} />;
                        const canSort =
                            typeof header.column.columnDef.header === "string" && column.getCanSort?.();
                        const sortDirection = column.getIsSorted?.();

                        return (
                            <TableHead key={header.id} style={{ width: header.getSize() }}>
                                {header.isPlaceholder ? null : canSort ? (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="-ml-3 w-fit"
                                        onClick={column.getToggleSortingHandler?.()}
                                    >
                                        {headerContent}
                                        {sortDirection === "asc" ? (
                                            <ArrowUpIcon aria-hidden="true" />
                                        ) : sortDirection === "desc" ? (
                                            <ArrowDownIcon aria-hidden="true" />
                                        ) : (
                                            <ArrowUpDownIcon aria-hidden="true" />
                                        )}
                                    </Button>
                                ) : (
                                    headerContent
                                )}
                            </TableHead>
                        );
                    })}
                </TableRow>
            ))}
        </TableHeader>
    );
}

interface DTableFiltersProps<TData extends RowData = any> {
    table: ReactTable<DTableFeatures, TData>;
}

function DTableFilters<TData extends RowData = any>({ table }: DTableFiltersProps<TData>) {
    const [open, setOpen] = useState(false);

    const filterableColumns = (table.getVisibleLeafColumns?.() ?? []).filter((column) =>
        column.getCanFilter?.(),
    );

    if (!filterableColumns.length) {
        return null;
    }

    return (
        <div className="flex flex-row gap-3">
            <div className="flex flex-wrap justify-end gap-3 grow">
                {open &&
                    filterableColumns.map((column) => {
                        const label =
                            typeof column.columnDef.header === "string" ? column.columnDef.header : column.id;
                        const filterMode = ((
                            column.columnDef as { meta?: { filterMode?: "simple" | "advanced" } }
                        ).meta?.filterMode ?? "simple") as "simple" | "advanced";
                        const filterValue = column.getFilterValue?.();
                        const sampleRow = table.getCoreRowModel().flatRows.find(
                            (row) => row.getValue(column.id) != null,
                        );
                        const sample = sampleRow?.getValue(column.id);
                        const inferredType: FieldFilterValueType = sample instanceof Date
                            ? "date"
                            : typeof sample === "number"
                              ? "float"
                              : typeof sample === "bigint"
                                ? "int"
                                : typeof sample === "boolean"
                                  ? "boolean"
                                  : "string";
                        const filterState: {
                            type: FieldFilterValueType;
                            value: string;
                            field: keyof FieldFilterFormData;
                        } =
                            typeof filterValue === "object" && filterValue !== null && "type" in filterValue
                                ? {
                                      type: ((filterValue as { type?: string }).type ??
                                          "string") as FieldFilterValueType,
                                      value: String((filterValue as { value?: string }).value ?? ""),
                                      field:
                                          (filterValue as { field?: keyof FieldFilterFormData }).field ??
                                          "equals",
                                  }
                                : {
                                      type: inferredType,
                                      value: filterValue == null ? "" : String(filterValue),
                                      field: "equals",
                                  };

                        return (
                            <FieldFilter
                                key={column.id}
                                label={label}
                                type={filterState.type}
                                value={filterState.value}
                                filterField={filterState.field}
                                showTypeSelector={filterMode === "advanced"}
                                onTypeChange={(nextType: string) =>
                                    column.setFilterValue?.({
                                        type: nextType as FieldFilterValueType,
                                        value: filterState.value,
                                        field: filterState.field,
                                    })
                                }
                                onValueChange={(nextValue, field) =>
                                    column.setFilterValue?.(
                                        nextValue
                                            ? { type: filterState.type, value: nextValue, field }
                                            : undefined,
                                    )
                                }
                            />
                        );
                    })}
            </div>
            <div>
                <Toggle size="sm" pressed={open} onPressedChange={setOpen} variant="outline">
                    <LucideFilter className="group-aria-pressed/toggle:fill-foreground" />
                </Toggle>
            </div>
        </div>
    );
}

interface DTableFooterProps<TData extends RowData = any> {
    table: ReactTable<DTableFeatures, TData>;
    dataLength: number;
    manualPagination?: boolean;
    pageSizeOptions: number[];
}

function DTableFooter<TData extends RowData = any>({
    table,
    dataLength,
    manualPagination,
    pageSizeOptions,
}: DTableFooterProps<TData>) {
    const pagination = table.state.pagination;
    const hasPagination = !!pagination && !!table.previousPage && !!table.nextPage;

    if (!hasPagination) {
        return null;
    }

    const pageCount = table.getPageCount?.();
    const canGoPrevious = table.getCanPreviousPage?.() ?? false;
    const canGoNext =
        (table.getCanNextPage?.() ?? false) && (!manualPagination || dataLength >= pagination.pageSize);

    return (
        <div className="flex flex-wrap items-center justify-end gap-2">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
                Rows per page
                <NativeSelect
                    size="sm"
                    value={String(pagination.pageSize)}
                    onChange={(event) => table.setPageSize?.(Number(event.target.value))}
                >
                    {!pageSizeOptions.includes(pagination.pageSize) && (
                        <NativeSelectOption value={pagination.pageSize}>
                            {pagination.pageSize}
                        </NativeSelectOption>
                    )}
                    {pageSizeOptions.map((pageSize) => (
                        <NativeSelectOption key={pageSize} value={pageSize}>
                            {pageSize}
                        </NativeSelectOption>
                    ))}
                </NativeSelect>
            </label>
            <span className="min-w-20 text-center text-sm text-muted-foreground">
                Page {pagination.pageIndex + 1}
                {pageCount !== undefined && pageCount > 0 ? ` of ${pageCount}` : ""}
            </span>
            <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Previous page"
                title="Previous page"
                disabled={!canGoPrevious}
                onClick={() => table.previousPage?.()}
            >
                <ChevronLeftIcon aria-hidden="true" />
            </Button>
            <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Next page"
                title="Next page"
                disabled={!canGoNext}
                onClick={() => table.nextPage?.()}
            >
                <ChevronRightIcon aria-hidden="true" />
            </Button>
        </div>
    );
}

export function DTable<TData extends RowData = any>({
    columns,
    data,
    empty,
    className,
    options,
    selector,
    error,
    loading,
    features,
    pageSizeOptions = [10, 20, 50],
    pagination,
    onPaginationChange,
    columnFilters,
    onColumnFiltersChange,
    sorting,
    onSortingChange,
    showFilters = true,
    ...props
}: DTableProps<TData>) {
    const dataList = useMemo(() => {
        if (!data) return [];
        return data;
    }, [data]);
    const defaultColumn = useMemo(
        () => ({ filterFn: dtableFilter, ...options?.defaultColumn }),
        [options?.defaultColumn],
    );
    const table = useTable<DTableFeatures, TData>(
        {
            features: features ?? dtableFeatures,
            columns,
            data: dataList,
            ...options,
            defaultColumn,
            state: {
                ...options?.state,
                ...(pagination !== undefined && { pagination }),
                ...(columnFilters !== undefined && { columnFilters }),
                ...(sorting !== undefined && { sorting }),
            },
            ...(onPaginationChange && { onPaginationChange }),
            ...(onColumnFiltersChange && { onColumnFiltersChange }),
            ...(onSortingChange && { onSortingChange }),
        },
        selector,
    );
    const rowModel = table.getRowModel();
    const manualPagination = (table.options as { manualPagination?: boolean }).manualPagination;

    return (
        <div className={cn("space-y-3", className)} {...props}>
            {showFilters && <DTableFilters table={table} />}
            <div className="overflow-auto rounded border">
                <Table>
                    <DTableHeader table={table} />
                    <TableBody>
                        {error ? (
                            <TableRow>
                                <TableCell colSpan={columns.length}>{error}</TableCell>
                            </TableRow>
                        ) : rowModel.rows.length ? (
                            rowModel.rows.map((row) => (
                                <TableRow key={row.id}>
                                    {row.getAllCells().map((cell) => (
                                        <TableCell key={cell.id} style={{ width: cell.column.getSize() }}>
                                            <table.FlexRender cell={cell} />
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : data ? (
                            <TableRow>
                                <TableCell colSpan={columns.length}>
                                    {typeof empty === "string" || !empty ? (
                                        <Empty>
                                            <EmptyHeader>
                                                <EmptyDescription>
                                                    {empty || "No data available"}
                                                </EmptyDescription>
                                            </EmptyHeader>
                                        </Empty>
                                    ) : (
                                        empty
                                    )}
                                </TableCell>
                            </TableRow>
                        ) : (
                            <TableRow>
                                <TableCell colSpan={columns.length}>
                                    {loading || (
                                        <Empty>
                                            <Spinner className="size-8" />
                                        </Empty>
                                    )}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>
            <DTableFooter
                table={table}
                dataLength={dataList.length}
                manualPagination={manualPagination}
                pageSizeOptions={pageSizeOptions}
            />
        </div>
    );
}
