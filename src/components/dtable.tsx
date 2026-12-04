"use client";

import {
    type ColumnDef,
    type ColumnFiltersState,
    columnFilteringFeature,
    columnSizingFeature,
    columnVisibilityFeature,
    constructFilterFn,
    createFilteredRowModel,
    createPaginatedRowModel,
    createSortedRowModel,
    functionalUpdate,
    type ReactTable,
    type OnChangeFn,
    type PaginationState,
    rowPaginationFeature,
    type RowData,
    type SortingState,
    rowSortingFeature,
    sortFn_alphanumeric,
    sortFn_basic,
    sortFn_datetime,
    sortFn_text,
    tableFeatures,
    type TableOptions,
    type TableState,
    type ColumnVisibilityState,
    useTable,
} from "@tanstack/react-table";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.js";
import { useEffect, useId, useMemo, useState, type ChangeEvent, type ComponentProps, type ReactNode } from "react";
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
    Columns3Icon,
    LucideFilter,
} from "lucide-react";
import { Input } from "@/components/ui/input.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.js";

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
    paginatedRowModel: createPaginatedRowModel(),
    sortedRowModel: createSortedRowModel(),
    sortFns: {
        alphanumeric: sortFn_alphanumeric,
        basic: sortFn_basic,
        datetime: sortFn_datetime,
        text: sortFn_text,
    },
});

export type DTableFeatures = typeof dtableBaseFeatures;

const dtableFilterConditions = [
    "equals",
    "gt",
    "gte",
    "lt",
    "lte",
    "startsWith",
    "endsWith",
    "includes",
    "regex",
] as const;

export type DTableFilterCondition = (typeof dtableFilterConditions)[number];

const dtableFilterConditionLabels: Record<DTableFilterCondition, string> = {
    equals: "equals",
    gt: ">",
    gte: ">=",
    lt: "<",
    lte: "<=",
    startsWith: "starts with",
    endsWith: "ends with",
    includes: "includes",
    regex: "regex",
};

export type DTableFilterValueType = "infer" | "string" | "int" | "float" | "date" | "boolean";

function compileDTableFilterRegex(value: string): RegExp | SyntaxError {
    try {
        return new RegExp(value, "i");
    } catch (error) {
        if (error instanceof SyntaxError) return error;
        throw error;
    }
}

type ResolvedDTableFilter =
    | { kind: "text"; value: string }
    | { kind: "condition"; field: DTableFilterCondition; type: string; value: string; regex?: RegExp }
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
            typeof field !== "string" ||
            !dtableFilterConditions.includes(field as DTableFilterCondition)
        ) {
            console.error("DTable received an unsupported field filter condition.");
            return { kind: "invalid" };
        }
        const condition = field as DTableFilterCondition;

        const regex = condition === "regex" ? compileDTableFilterRegex(filter.value) : undefined;
        if (regex instanceof SyntaxError) {
            console.error("DTable received an invalid regular expression.", regex);
            return { kind: "invalid" };
        }

        return { kind: "condition", field: condition, type: filter.type, value: filter.value, regex };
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
    /** Custom features must provide any required client-side row models. */
    features?: DTableFeatures;
    /** Undefined shows loading; an empty array shows the empty state. */
    data: TData[] | undefined;
    options?: Partial<TableOptions<DTableFeatures, TData>>;
    selector?: (state: TableState<DTableFeatures>) => TableState<DTableFeatures>;
    /** Error content. */
    error?: ReactNode;
    /** Empty state content. */
    empty?: ReactNode;
    /** Loading state content. */
    loading?: ReactNode;
    /** Page sizes offered by the pagination control. */
    pageSizeOptions?: number[];
    /** Hide pagination controls when false, without disabling active pagination. */
    enablePagination?: boolean;
    /** Controlled size, overriding pagination.pageSize; pair with onPageSizeChange. */
    pageSize?: number;
    onPageSizeChange?: OnChangeFn<number>;
    /** Initial page size for an uncontrolled table. Enables pagination. */
    defaultPageSize?: number;
    /** Show the size as text instead of a selector. */
    fixedPageSize?: boolean;
    /** Controlled slices override options.state; options.atoms take precedence. */
    pagination?: PaginationState;
    onPaginationChange?: OnChangeFn<PaginationState>;
    /** Initial pagination state; defaultPageSize takes precedence over its pageSize. */
    defaultPagination?: PaginationState;
    /** Built-in filters use { type, value, field }; plain strings use case-insensitive includes. */
    columnFilters?: ColumnFiltersState;
    onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
    defaultColumnFilters?: ColumnFiltersState;
    sorting?: SortingState;
    onSortingChange?: OnChangeFn<SortingState>;
    defaultSorting?: SortingState;
    columnVisibility?: ColumnVisibilityState;
    onColumnVisibilityChange?: OnChangeFn<ColumnVisibilityState>;
    defaultColumnVisibility?: ColumnVisibilityState;
    /** Hide filtering controls without disabling filtering. */
    disableFilter?: boolean;
    /** Hide sorting controls without disabling sorting. */
    sortDisabled?: boolean;
    /** Hide the column selector without disabling column visibility. */
    disableColumnSelector?: boolean;
    /** Show built-in filters; their type is inferred from the first non-null value. */
    showFilters?: boolean;
}

interface DTableHeaderProps<TData extends RowData = any> {
    table: ReactTable<DTableFeatures, TData>;
    sortDisabled?: boolean;
}

function DTableHeader<TData extends RowData = any>({ table, sortDisabled }: DTableHeaderProps<TData>) {
    return (
        <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
                <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                        const column = header.column;
                        const headerContent = <table.FlexRender header={header} />;
                        const canSort = !sortDisabled && column.getCanSort?.();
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
    const id = useId();
    // Conditions chosen for columns that don't have an active filter value yet.
    const [draftConditions, setDraftConditions] = useState<Record<string, DTableFilterCondition>>({});

    const filterableColumns = (table.getAllLeafColumns?.() ?? []).filter((column) =>
        column.getCanFilter?.(),
    );

    if (!filterableColumns.length) {
        return null;
    }

    return (
        <Popover>
            <PopoverTrigger
                render={<Button type="button" size="icon" variant="outline" aria-label="Filters" />}
            >
                <LucideFilter />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-96 max-w-[90vw]">
                <form
                    aria-label="Column filters"
                    className="flex flex-col gap-2.5"
                    onSubmit={(event) => event.preventDefault()}
                >
                    {filterableColumns.map((column, index) => {
                        const label =
                            typeof column.columnDef.header === "string" ? column.columnDef.header : column.id;
                        const filterValue = column.getFilterValue?.();
                        const sampleRow = table.getCoreRowModel().flatRows.find(
                            (row) => row.getValue(column.id) != null,
                        );
                        const sample = sampleRow?.getValue(column.id);
                        const inferredType: DTableFilterValueType = sample instanceof Date
                            ? "date"
                            : typeof sample === "number"
                              ? "float"
                              : typeof sample === "bigint"
                                ? "int"
                                : typeof sample === "boolean"
                                  ? "boolean"
                                  : "string";
                        const filterState: {
                            type: DTableFilterValueType;
                            value: string;
                            field: DTableFilterCondition | undefined;
                        } =
                            typeof filterValue === "object" && filterValue !== null && "type" in filterValue
                                ? {
                                      type: ((filterValue as { type?: string }).type ??
                                          "string") as DTableFilterValueType,
                                      value: String((filterValue as { value?: string }).value ?? ""),
                                      field: (filterValue as { field?: DTableFilterCondition }).field ??
                                          "equals",
                                  }
                                : {
                                      type: inferredType,
                                      value: filterValue == null ? "" : String(filterValue),
                                      field: undefined,
                                  };
                        const condition =
                            filterState.field ?? draftConditions[column.id] ?? "equals";

                        return (
                            <div
                                key={column.id}
                                className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"
                            >
                                <label
                                    htmlFor={`${id}-${index}`}
                                    className="truncate text-sm"
                                    title={label}
                                >
                                    {label}
                                </label>
                                <NativeSelect
                                    size="sm"
                                    aria-label={`${label} filter condition`}
                                    value={condition}
                                    onChange={(event) => {
                                        const nextCondition = event.target
                                            .value as DTableFilterCondition;
                                        setDraftConditions((previous) => ({
                                            ...previous,
                                            [column.id]: nextCondition,
                                        }));
                                        if (filterState.value) {
                                            column.setFilterValue?.({
                                                type: filterState.type,
                                                value: filterState.value,
                                                field: nextCondition,
                                            });
                                        }
                                    }}
                                >
                                    {dtableFilterConditions.map((filterCondition) => (
                                        <NativeSelectOption
                                            key={filterCondition}
                                            value={filterCondition}
                                        >
                                            {dtableFilterConditionLabels[filterCondition]}
                                        </NativeSelectOption>
                                    ))}
                                </NativeSelect>
                                <Input
                                    id={`${id}-${index}`}
                                    className="h-8"
                                    placeholder="Value"
                                    value={filterState.value}
                                    onChange={(event) => {
                                        const nextValue = event.target.value;
                                        column.setFilterValue?.(
                                            nextValue
                                                ? {
                                                      type: filterState.type,
                                                      value: nextValue,
                                                      field: condition,
                                                  }
                                                : undefined,
                                        );
                                    }}
                                />
                            </div>
                        );
                    })}
                </form>
            </PopoverContent>
        </Popover>
    );
}

function DTableColumnSelector<TData extends RowData = any>({ table }: DTableFiltersProps<TData>) {
    const id = useId();
    const columns = table.getAllLeafColumns().filter((column) => column.accessorFn && column.getCanHide?.());

    function handleChange(event: ChangeEvent<HTMLFormElement>) {
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || target.name !== "column") return;
        const column = columns.find((item) => item.id === target.value);
        if (!column) {
            console.error("DTable received an unexpected column visibility change:", target.value);
            return;
        }
        column.toggleVisibility(target.checked);
    }

    return (
        <Popover>
            <PopoverTrigger
                render={<Button type="button" variant="outline" size="icon" aria-label="Columns" disabled={!columns.length} />}
            >
                <Columns3Icon />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-48">
                <form
                    aria-label="Visible columns"
                    className="flex flex-col gap-2.5"
                    onChange={handleChange}
                    onSubmit={(event) => event.preventDefault()}
                >
                    {columns.map((column, index) => (
                        <label key={column.id} htmlFor={`${id}-${index}`} className="flex items-center gap-2 text-sm">
                            <Checkbox
                                id={`${id}-${index}`}
                                name="column"
                                value={column.id}
                                checked={column.getIsVisible()}
                            />
                            {typeof column.columnDef.header === "string" ? column.columnDef.header : column.id}
                        </label>
                    ))}
                </form>
            </PopoverContent>
        </Popover>
    );
}

interface DTableFooterProps<TData extends RowData = any> {
    table: ReactTable<DTableFeatures, TData>;
    dataLength: number;
    manualPagination?: boolean;
    pageSizeOptions: number[];
    fixedPageSize?: boolean;
    pageSizeReadOnly?: boolean;
}

function DTableFooter<TData extends RowData = any>({
    table,
    dataLength,
    manualPagination,
    pageSizeOptions,
    fixedPageSize,
    pageSizeReadOnly,
}: DTableFooterProps<TData>) {
    const pagination = table.state.pagination;
    const hasPagination = !!pagination && !!table.previousPage && !!table.nextPage;

    if (!hasPagination) {
        return null;
    }

    const pageCount = table.getPageCount?.();
    const canGoPrevious = table.getCanPreviousPage?.() ?? false;
    const hasKnownTotal = table.options.pageCount !== undefined
        ? table.options.pageCount !== -1
        : table.options.rowCount !== undefined;
    const canGoNext = manualPagination && !hasKnownTotal
        ? dataLength >= pagination.pageSize
        : table.getCanNextPage?.() ?? false;

    return (
        <div className="flex flex-wrap items-center justify-end gap-2">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                Rows per page
                {fixedPageSize ? (
                    <span>{pagination.pageSize}</span>
                ) : (
                    <NativeSelect
                        size="sm"
                        aria-label="Rows per page"
                        disabled={pageSizeReadOnly}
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
                )}
            </div>
            <span className="min-w-20 text-center text-sm text-muted-foreground">
                Page {pagination.pageIndex + 1}
                {(!manualPagination || hasKnownTotal) && pageCount !== undefined && pageCount > 0
                    ? ` of ${pageCount}`
                    : ""}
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
    enablePagination = true,
    pageSize,
    onPageSizeChange,
    defaultPageSize,
    fixedPageSize,
    pagination,
    onPaginationChange,
    defaultPagination,
    columnFilters,
    onColumnFiltersChange,
    defaultColumnFilters,
    sorting,
    onSortingChange,
    defaultSorting,
    columnVisibility,
    onColumnVisibilityChange,
    defaultColumnVisibility,
    disableFilter,
    sortDisabled,
    disableColumnSelector,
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
    for (const [name, size] of [["pageSize", pageSize], ["defaultPageSize", defaultPageSize]] as const) {
        if (size !== undefined && size !== Infinity && (!Number.isInteger(size) || size < 1)) {
            throw new RangeError(`${name} must be a positive integer or Infinity.`);
        }
    }
    const initialPagination: PaginationState = {
        pageIndex: defaultPagination?.pageIndex ?? options?.initialState?.pagination?.pageIndex ?? 0,
        pageSize: defaultPageSize ?? defaultPagination?.pageSize ?? options?.initialState?.pagination?.pageSize ?? 10,
    };
    const [localPagination, setLocalPagination] = useState(initialPagination);
    const externalPagination = pagination ?? options?.state?.pagination;
    const paginationAtom = options?.atoms?.pagination;
    const managePageSize = pageSize !== undefined || onPageSizeChange !== undefined;
    const effectivePagination = paginationAtom?.get() ?? {
        ...(externalPagination ?? localPagination),
        ...(pageSize !== undefined && { pageSize }),
    };
    const paginationEnabled =
        pageSize !== undefined || defaultPageSize !== undefined || defaultPagination !== undefined ||
        externalPagination !== undefined || paginationAtom !== undefined ||
        options?.initialState?.pagination !== undefined;
    const paginationChange = onPaginationChange ?? options?.onPaginationChange;

    const handlePaginationChange: OnChangeFn<PaginationState> = (updater) => {
        const next = functionalUpdate(updater, effectivePagination);
        if (paginationAtom) {
            if (paginationChange) paginationChange(updater);
            else paginationAtom.set((previous) => functionalUpdate(updater, previous));
        } else {
            if (!externalPagination) {
                setLocalPagination((previous) =>
                    functionalUpdate(updater, {
                        ...previous,
                        ...(pageSize !== undefined && { pageSize }),
                    }),
                );
            }
            if (paginationChange) {
                paginationChange((previous) => {
                    const updated = functionalUpdate(updater, {
                        ...previous,
                        ...(pageSize !== undefined && { pageSize }),
                    });
                    return pageSize === undefined ? updated : { ...updated, pageSize };
                });
            }
        }
        if (next.pageSize !== effectivePagination.pageSize) onPageSizeChange?.(next.pageSize);
    };

    const table = useTable<DTableFeatures, TData>(
        {
            features: features ?? dtableFeatures,
            columns,
            data: dataList,
            ...options,
            defaultColumn,
            initialState: {
                ...options?.initialState,
                pagination: initialPagination,
                ...(defaultColumnFilters !== undefined && { columnFilters: defaultColumnFilters }),
                ...(defaultSorting !== undefined && { sorting: defaultSorting }),
                ...(defaultColumnVisibility !== undefined && { columnVisibility: defaultColumnVisibility }),
            },
            state: {
                ...options?.state,
                ...(managePageSize && !paginationAtom
                    ? { pagination: effectivePagination }
                    : pagination !== undefined && { pagination }),
                ...(columnFilters !== undefined && { columnFilters }),
                ...(sorting !== undefined && { sorting }),
                ...(columnVisibility !== undefined && { columnVisibility }),
            },
            ...(managePageSize
                ? { onPaginationChange: handlePaginationChange }
                : onPaginationChange && { onPaginationChange }),
            ...(onColumnFiltersChange && { onColumnFiltersChange }),
            ...(onSortingChange && { onSortingChange }),
            ...(onColumnVisibilityChange && { onColumnVisibilityChange }),
        },
        selector,
    );
    const currentPageIndex = table.state.pagination?.pageIndex;
    const currentPageSize = table.state.pagination?.pageSize;
    useEffect(() => {
        if (!managePageSize && currentPageIndex !== undefined && currentPageSize !== undefined) {
            setLocalPagination((previous) =>
                previous.pageIndex === currentPageIndex && previous.pageSize === currentPageSize
                    ? previous
                    : { pageIndex: currentPageIndex, pageSize: currentPageSize },
            );
        }
    }, [managePageSize, currentPageIndex, currentPageSize]);

    const rowModel = paginationEnabled ? table.getRowModel() : table.getPrePaginatedRowModel();
    const manualPagination = (table.options as { manualPagination?: boolean }).manualPagination;
    const visibleColumnCount = Math.max(1, table.getVisibleLeafColumns().length);

    return (
        <div className={cn("space-y-3", className)} {...props}>
            {(!disableColumnSelector || (!disableFilter && showFilters)) && (
                <div className="flex items-start justify-end gap-3">
                    {!disableFilter && showFilters && <DTableFilters table={table} />}
                    {!disableColumnSelector && <DTableColumnSelector table={table} />}
                </div>
            )}
            <div className="overflow-auto rounded border">
                <Table>
                    <DTableHeader table={table} sortDisabled={sortDisabled} />
                    <TableBody>
                        {error ? (
                            <TableRow>
                                <TableCell colSpan={visibleColumnCount}>{error}</TableCell>
                            </TableRow>
                        ) : rowModel.rows.length ? (
                            rowModel.rows.map((row) => (
                                <TableRow key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id} style={{ width: cell.column.getSize() }}>
                                            <table.FlexRender cell={cell} />
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : data ? (
                            <TableRow>
                                <TableCell colSpan={visibleColumnCount}>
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
                                <TableCell colSpan={visibleColumnCount}>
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
            {paginationEnabled && enablePagination && (
                <DTableFooter
                    table={table}
                    dataLength={dataList.length}
                    manualPagination={manualPagination}
                    pageSizeOptions={pageSizeOptions}
                    fixedPageSize={fixedPageSize}
                    pageSizeReadOnly={pageSize !== undefined && !onPageSizeChange && !paginationAtom}
                />
            )}
        </div>
    );
}
