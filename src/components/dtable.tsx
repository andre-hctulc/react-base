"use client";

import {
    type Column,
    type ColumnDef,
    type ColumnFiltersState,
    columnFilteringFeature,
    columnPinningFeature,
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
    rowSelectionFeature,
    type RowData,
    type RowSelectionState,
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
import {
    useEffect,
    useMemo,
    useRef,
    useState,
    type ComponentProps,
    type ReactNode,
} from "react";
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
    PlusIcon,
    XIcon,
} from "lucide-react";
import { Input } from "@/components/ui/input.js";
import { Checkbox } from "@/components/ui/checkbox.js";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.js";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover.js";

const dtableBaseFeatures = tableFeatures({
    columnFilteringFeature,
    columnPinningFeature,
    columnSizingFeature,
    columnVisibilityFeature,
    rowPaginationFeature,
    rowSelectionFeature,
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

type ResolvedDTableFilterValue = ResolvedDTableFilter | { kind: "and"; filters: ResolvedDTableFilter[] };

function resolveSingleDTableFilter(filter: unknown): ResolvedDTableFilter {
    if (typeof filter === "string" || typeof filter === "number" || typeof filter === "boolean") {
        return { kind: "text", value: String(filter ?? "").toLowerCase() };
    }

    if (
        typeof filter !== "object" ||
        filter === null ||
        !("type" in filter) ||
        !("value" in filter) ||
        typeof filter.value !== "string"
    ) {
        console.error("DTable received an invalid field filter.");
        return { kind: "invalid" };
    }
    if (
        filter.type !== "string" &&
        filter.type !== "infer" &&
        filter.type !== "int" &&
        filter.type !== "float" &&
        filter.type !== "date" &&
        filter.type !== "boolean"
    ) {
        console.error("DTable received an unsupported field filter type.");
        return { kind: "invalid" };
    }

    const field = "field" in filter ? filter.field : "equals";
    if (typeof field !== "string" || !dtableFilterConditions.includes(field as DTableFilterCondition)) {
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
}

function matchDTableFilter(dataValue: unknown, filter: ResolvedDTableFilter): boolean {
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
        left =
            dataValue instanceof Date
                ? dataValue.getTime()
                : typeof dataValue === "number"
                  ? dataValue
                  : Date.parse(String(dataValue));
        right = Date.parse(value);
        if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
    } else if ((type === "int" || type === "infer") && typeof dataValue === "bigint") {
        if (!/^-?\d+$/.test(value)) return false;
        left = dataValue;
        right = BigInt(value);
    } else if (type === "int" || type === "float" || (type === "infer" && typeof dataValue === "number")) {
        if (
            value.trim() === "" ||
            (typeof dataValue !== "number" && typeof dataValue !== "string") ||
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
        case "equals":
            return left === right;
        case "gt":
            return left > right;
        case "lt":
            return left < right;
        case "gte":
            return left >= right;
        case "lte":
            return left <= right;
    }
}

const dtableFilter = constructFilterFn({
    resolveFilterValue: (filter: unknown): ResolvedDTableFilterValue =>
        Array.isArray(filter)
            ? { kind: "and", filters: filter.map(resolveSingleDTableFilter) }
            : resolveSingleDTableFilter(filter),
    autoRemove: (filter: unknown) =>
        filter == null ||
        filter === "" ||
        (Array.isArray(filter) && filter.length === 0) ||
        (typeof filter === "object" &&
            filter !== null &&
            !Array.isArray(filter) &&
            "type" in filter &&
            "value" in filter &&
            filter.value === ""),
    filter: (dataValue: unknown, filter: ResolvedDTableFilterValue) =>
        filter.kind === "and"
            ? filter.filters.every((item) => matchDTableFilter(dataValue, item))
            : matchDTableFilter(dataValue, filter),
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
    /**
     * Built-in filters use { type, value, field } or an array of such conditions combined with AND;
     * plain strings use case-insensitive includes.
     */
    columnFilters?: ColumnFiltersState;
    onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>;
    defaultColumnFilters?: ColumnFiltersState;
    sorting?: SortingState;
    onSortingChange?: OnChangeFn<SortingState>;
    defaultSorting?: SortingState;
    columnVisibility?: ColumnVisibilityState;
    onColumnVisibilityChange?: OnChangeFn<ColumnVisibilityState>;
    defaultColumnVisibility?: ColumnVisibilityState;
    /** Adds the "select" column (40px, pinned to start by default). Controlled pinning owns its placement. */
    selectable?: boolean;
    /** Controlled row selection; pair with onRowSelectionChange. */
    rowSelection?: RowSelectionState;
    onRowSelectionChange?: OnChangeFn<RowSelectionState>;
    /** Initial row selection for an uncontrolled table. */
    defaultRowSelection?: RowSelectionState;
    /** Hide filtering controls without disabling filtering. */
    disableFilter?: boolean;
    /** Hide sorting controls without disabling sorting. */
    sortDisabled?: boolean;
    /** Hide the column selector without disabling column visibility. */
    disableColumnSelector?: boolean;
    /** Show built-in filters; their type is inferred from the first non-null value. */
    showFilters?: boolean;
}

const selectionColumnId = "select";

function createSelectionColumn<TData extends RowData>(): ColumnDef<DTableFeatures, TData> {
    return {
        id: selectionColumnId,
        size: 40,
        enableHiding: false,
        enableSorting: false,
        enableColumnFilter: false,
        header: ({ table }) => {
            const allSelected = table.getIsAllPageRowsSelected();
            return (
                <Checkbox
                    aria-label="Select all rows on this page"
                    checked={allSelected}
                    indeterminate={!allSelected && table.getIsSomePageRowsSelected()}
                    disabled={!table.getRowModel().rows.some((row) => row.getCanSelect())}
                    onCheckedChange={(checked) => table.toggleAllPageRowsSelected(checked === true)}
                />
            );
        },
        cell: ({ row }) => (
            <Checkbox
                aria-label={`Select row ${row.index + 1}`}
                checked={row.getIsSelected()}
                disabled={!row.getCanSelect()}
                onCheckedChange={(checked) => row.toggleSelected(checked === true)}
            />
        ),
    };
}

function columnCellProps<TData extends RowData>(
    column: Column<DTableFeatures, TData>,
    width: number,
) {
    const side = column.table.options.enableColumnPinning !== false && column.getIsPinned?.();
    if (!side && column.id !== selectionColumnId) return { style: { width } };

    return {
        className: side ? "sticky z-10 bg-background" : undefined,
        style: {
            // Let auto layout distribute surplus space to data columns, not the pinned offsets.
            width: "0%",
            minWidth: width,
            maxWidth: width,
            insetInlineStart: side === "start" ? column.getStart("start") : undefined,
            insetInlineEnd: side === "end" ? column.getAfter("end") : undefined,
        },
    };
}

interface DTableHeaderProps<TData extends RowData = any> {
    table: ReactTable<DTableFeatures, TData>;
    sortDisabled?: boolean;
}

function DTableHeader<TData extends RowData = any>({
    table,
    sortDisabled,
}: DTableHeaderProps<TData>) {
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
                            <TableHead key={header.id} {...columnCellProps(column, header.getSize())}>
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

interface DTableFilterRowProps {
    /** All filterable columns; a column may appear in multiple rows. */
    columnOptions: { id: string; label: string }[];
    columnId: string;
    condition: DTableFilterCondition;
    value: string;
    onColumnChange: (columnId: string) => void;
    onConditionChange: (condition: DTableFilterCondition) => void;
    onValueChange: (value: string) => void;
    onRemove: () => void;
}

function DTableFilterRow({
    columnOptions,
    columnId,
    condition,
    value,
    onColumnChange,
    onConditionChange,
    onValueChange,
    onRemove,
}: DTableFilterRowProps) {
    return (
        <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
            <NativeSelect
                size="sm"
                className="w-full"
                aria-label="Filter column"
                value={columnId}
                onChange={(event) => onColumnChange(event.target.value)}
            >
                {columnOptions.map((option) => (
                    <NativeSelectOption key={option.id} value={option.id}>
                        {option.label}
                    </NativeSelectOption>
                ))}
            </NativeSelect>
            <NativeSelect
                size="sm"
                aria-label="Filter condition"
                value={condition}
                onChange={(event) => onConditionChange(event.target.value as DTableFilterCondition)}
            >
                {dtableFilterConditions.map((filterCondition) => (
                    <NativeSelectOption key={filterCondition} value={filterCondition}>
                        {dtableFilterConditionLabels[filterCondition]}
                    </NativeSelectOption>
                ))}
            </NativeSelect>
            <Input
                className="h-8"
                placeholder="Value"
                aria-label="Filter value"
                value={value}
                onChange={(event) => onValueChange(event.target.value)}
            />
            <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Remove filter"
                onClick={onRemove}
            >
                <XIcon aria-hidden="true" />
            </Button>
        </div>
    );
}

interface DTableFilterRowState {
    key: number;
    columnId: string;
    type: DTableFilterValueType;
    condition: DTableFilterCondition;
    value: string;
}

function DTableFilters<TData extends RowData = any>({ table }: DTableFiltersProps<TData>) {
    const filterableColumns = (table.getAllLeafColumns?.() ?? []).filter((column) => column.getCanFilter?.());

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
                <DTableFiltersPanel table={table} />
            </PopoverContent>
        </Popover>
    );
}

function DTableFiltersPanel<TData extends RowData = any>({ table }: DTableFiltersProps<TData>) {
    const rowKey = useRef(0);

    const columns = (table.getAllLeafColumns?.() ?? []).filter((column) => column.getCanFilter?.());

    const inferType = (columnId: string): DTableFilterValueType => {
        const sampleRow = table.getCoreRowModel().flatRows.find((row) => row.getValue(columnId) != null);
        const sample = sampleRow?.getValue(columnId);
        return sample instanceof Date
            ? "date"
            : typeof sample === "number"
              ? "float"
              : typeof sample === "bigint"
                ? "int"
                : typeof sample === "boolean"
                  ? "boolean"
                  : "string";
    };

    // Rows are the local source of truth while the popover is open and are
    // re-initialized from the filter state whenever the panel mounts.
    const [rows, setRows] = useState<DTableFilterRowState[]>(() => {
        const initial: DTableFilterRowState[] = [];
        for (const columnFilter of table.state.columnFilters ?? []) {
            const column = columns.find((item) => item.id === columnFilter.id);
            if (!column || columnFilter.value == null) continue;
            const filterValues = Array.isArray(columnFilter.value)
                ? columnFilter.value
                : [columnFilter.value];
            for (const filterValue of filterValues) {
                if (filterValue == null) continue;
                if (typeof filterValue === "object" && filterValue !== null && "type" in filterValue) {
                    initial.push({
                        key: rowKey.current++,
                        columnId: column.id,
                        type: ((filterValue as { type?: string }).type ?? "string") as DTableFilterValueType,
                        condition: (filterValue as { field?: DTableFilterCondition }).field ?? "equals",
                        value: String((filterValue as { value?: string }).value ?? ""),
                    });
                } else {
                    // Plain filter values behave as a case-insensitive includes.
                    initial.push({
                        key: rowKey.current++,
                        columnId: column.id,
                        type: inferType(column.id),
                        condition: "includes",
                        value: String(filterValue),
                    });
                }
            }
        }
        return initial;
    });

    const syncColumn = (columnId: string, nextRows: DTableFilterRowState[]) => {
        const column = columns.find((item) => item.id === columnId);
        if (!column) return;
        const filterValues = nextRows
            .filter((row) => row.columnId === columnId && row.value)
            .map((row) => ({ type: row.type, value: row.value, field: row.condition }));
        column.setFilterValue?.(
            filterValues.length === 0
                ? undefined
                : filterValues.length === 1
                  ? filterValues[0]
                  : filterValues,
        );
    };

    const updateRow = (key: number, changes: Partial<Omit<DTableFilterRowState, "key">>) => {
        const current = rows.find((row) => row.key === key);
        if (!current) return;
        const next = { ...current, ...changes };
        if (next.columnId !== current.columnId) next.type = inferType(next.columnId);
        const nextRows = rows.map((row) => (row.key === key ? next : row));
        setRows(nextRows);
        syncColumn(current.columnId, nextRows);
        if (next.columnId !== current.columnId) syncColumn(next.columnId, nextRows);
    };

    const removeRow = (key: number) => {
        const current = rows.find((row) => row.key === key);
        const nextRows = rows.filter((row) => row.key !== key);
        setRows(nextRows);
        if (current) syncColumn(current.columnId, nextRows);
    };

    const addRow = () => {
        const column = columns[0];
        if (!column) return;
        setRows((previous) => [
            ...previous,
            {
                key: rowKey.current++,
                columnId: column.id,
                type: inferType(column.id),
                condition: "equals",
                value: "",
            },
        ]);
    };

    const columnOptions = columns.map((column) => ({
        id: column.id,
        label: typeof column.columnDef.header === "string" ? column.columnDef.header : column.id,
    }));

    return (
        <form
            aria-label="Column filters"
            className="flex flex-col gap-2.5"
            onSubmit={(event) => event.preventDefault()}
        >
            <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Filters</span>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Add filter"
                    title="Add filter"
                    onClick={addRow}
                >
                    <PlusIcon aria-hidden="true" />
                </Button>
            </div>
            {rows.map((row) => (
                <DTableFilterRow
                    key={row.key}
                    columnOptions={columnOptions}
                    columnId={row.columnId}
                    condition={row.condition}
                    value={row.value}
                    onColumnChange={(nextColumnId) => updateRow(row.key, { columnId: nextColumnId })}
                    onConditionChange={(nextCondition) => updateRow(row.key, { condition: nextCondition })}
                    onValueChange={(nextValue) => updateRow(row.key, { value: nextValue })}
                    onRemove={() => removeRow(row.key)}
                />
            ))}
        </form>
    );
}

function DTableColumnSelector<TData extends RowData = any>({ table }: DTableFiltersProps<TData>) {
    const columns = table.getAllLeafColumns().filter((column) => column.accessorFn && column.getCanHide?.());

    return (
        <DropdownMenu>
            <DropdownMenuTrigger
                disabled={!columns.length}
                render={<Button type="button" variant="outline" size="icon" aria-label="Columns" />}
            >
                <Columns3Icon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48" aria-label="Visible columns">
                {columns.map((column) => (
                    <DropdownMenuCheckboxItem
                        key={column.id}
                        checked={column.getIsVisible()}
                        onCheckedChange={(checked) => column.toggleVisibility(checked)}
                        closeOnClick={false}
                    >
                        {typeof column.columnDef.header === "string" ? column.columnDef.header : column.id}
                    </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
        </DropdownMenu>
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
    const hasKnownTotal =
        table.options.pageCount !== undefined
            ? table.options.pageCount !== -1
            : table.options.rowCount !== undefined;
    const canGoNext =
        manualPagination && !hasKnownTotal
            ? dataLength >= pagination.pageSize
            : (table.getCanNextPage?.() ?? false);

    return (
        <form
            aria-label="Pagination"
            className="flex flex-wrap items-center justify-end gap-2"
            onSubmit={(event) => event.preventDefault()}
        >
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
        </form>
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
    selectable = false,
    rowSelection,
    onRowSelectionChange,
    defaultRowSelection,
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
    for (const [name, size] of [
        ["pageSize", pageSize],
        ["defaultPageSize", defaultPageSize],
    ] as const) {
        if (size !== undefined && size !== Infinity && (!Number.isInteger(size) || size < 1)) {
            throw new RangeError(`${name} must be a positive integer or Infinity.`);
        }
    }
    const initialPagination: PaginationState = {
        pageIndex: defaultPagination?.pageIndex ?? options?.initialState?.pagination?.pageIndex ?? 0,
        pageSize:
            defaultPageSize ??
            defaultPagination?.pageSize ??
            options?.initialState?.pagination?.pageSize ??
            10,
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
        pageSize !== undefined ||
        defaultPageSize !== undefined ||
        defaultPagination !== undefined ||
        externalPagination !== undefined ||
        paginationAtom !== undefined ||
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

    const dataColumns = options?.columns ?? columns;
    const tableColumns = useMemo(
        () => selectable ? [createSelectionColumn<TData>(), ...dataColumns] : dataColumns,
        [dataColumns, selectable],
    );
    const initialPinning = options?.initialState?.columnPinning;
    const pinSelection = selectable && options?.enableColumnPinning !== false &&
        !initialPinning?.start?.includes(selectionColumnId) &&
        !initialPinning?.end?.includes(selectionColumnId);

    const table = useTable<DTableFeatures, TData>(
        {
            features: features ?? dtableFeatures,
            data: dataList,
            ...options,
            columns: tableColumns,
            defaultColumn,
            initialState: {
                ...options?.initialState,
                ...(pinSelection && {
                    columnPinning: {
                        start: [selectionColumnId, ...(initialPinning?.start ?? [])],
                        end: initialPinning?.end ?? [],
                    },
                }),
                pagination: initialPagination,
                ...(defaultColumnFilters !== undefined && { columnFilters: defaultColumnFilters }),
                ...(defaultSorting !== undefined && { sorting: defaultSorting }),
                ...(defaultColumnVisibility !== undefined && { columnVisibility: defaultColumnVisibility }),
                ...(defaultRowSelection !== undefined && { rowSelection: defaultRowSelection }),
            },
            state: {
                ...options?.state,
                ...(managePageSize && !paginationAtom
                    ? { pagination: effectivePagination }
                    : pagination !== undefined && { pagination }),
                ...(columnFilters !== undefined && { columnFilters }),
                ...(sorting !== undefined && { sorting }),
                ...(columnVisibility !== undefined && { columnVisibility }),
                ...(rowSelection !== undefined && { rowSelection }),
            },
            ...(managePageSize
                ? { onPaginationChange: handlePaginationChange }
                : onPaginationChange && { onPaginationChange }),
            ...(onColumnFiltersChange && { onColumnFiltersChange }),
            ...(onSortingChange && { onSortingChange }),
            ...(onColumnVisibilityChange && { onColumnVisibilityChange }),
            ...(onRowSelectionChange && { onRowSelectionChange }),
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
    const emptyColSpan = Math.max(1, table.getVisibleLeafColumns().length);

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
                                <TableCell colSpan={emptyColSpan}>{error}</TableCell>
                            </TableRow>
                        ) : rowModel.rows.length ? (
                            rowModel.rows.map((row) => (
                                <TableRow key={row.id}>
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell
                                            key={cell.id}
                                            {...columnCellProps(cell.column, cell.column.getSize())}
                                        >
                                            <table.FlexRender cell={cell} />
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : data ? (
                            <TableRow>
                                <TableCell colSpan={emptyColSpan}>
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
                                <TableCell colSpan={emptyColSpan}>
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
