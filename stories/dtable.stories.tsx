import { useState, type FC } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import {
    createFilteredRowModel,
    createSortedRowModel,
    filterFn_includesString,
    sortFn_alphanumeric,
    sortFn_basic,
    sortFn_text,
    tableFeatures,
    type ColumnDef,
    type ColumnFiltersState,
    type PaginationState,
    type RowSelectionState,
    type SortingState,
    type ColumnVisibilityState,
} from "@tanstack/react-table";
import { DTable, dtableFeatures, type DTableFeatures } from "../src/components/dtable.js";

const meta = { title: "Components/Dtable" } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const DataTableExample: FC = () => {
    return (
        <DTable
            columns={
                [
                    { accessorKey: "name", header: "Name" },
                    { accessorKey: "status", header: "Status" },
                ] as any
            }
            data={[
                { name: "Audit trail", status: "Ready" },
                { name: "Access review", status: "In progress" },
            ]}
            pageSize={5}
        />
    );
};

export const DataTable: Story = {
    render: () => <DataTableExample />,
};

type Item = { name: string; status: string };

const controlledFeatures = tableFeatures({
    ...dtableFeatures,
    filteredRowModel: createFilteredRowModel(),
    sortedRowModel: createSortedRowModel(),
    filterFns: { includesString: filterFn_includesString },
    sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, text: sortFn_text },
});

const controlledColumns: ColumnDef<DTableFeatures, Item>[] = [
    { accessorKey: "name", header: "Name" },
    { accessorKey: "status", header: "Status" },
];

const controlledData: Item[] = [
    { name: "Audit trail", status: "Ready" },
    { name: "Access review", status: "In progress" },
    { name: "Backup", status: "Ready" },
    { name: "Deployment", status: "Ready" },
];

const ControlledExample: FC = () => {
    const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 2 });
    const [enablePagination, setEnablePagination] = useState(true);
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
    const [sorting, setSorting] = useState<SortingState>([]);
    const nameFilter = columnFilters.find((filter) => filter.id === "name")?.value;

    return (
        <div className="space-y-3">
            <label>
                Filter name{" "}
                <input
                    value={typeof nameFilter === "string" ? nameFilter : ""}
                    onChange={(event) => {
                        const value = event.target.value;
                        setColumnFilters((filters) => [
                            ...filters.filter((filter) => filter.id !== "name"),
                            ...(value ? [{ id: "name", value }] : []),
                        ]);
                        setPagination((current) => ({ ...current, pageIndex: 0 }));
                    }}
                />
            </label>
            <button type="button" onClick={() => setPagination({ pageIndex: 1, pageSize: 2 })}>
                Go to second page
            </button>
            <button type="button" onClick={() => setPagination({ pageIndex: 0, pageSize: 4 })}>
                Show four rows
            </button>
            <button type="button" onClick={() => setEnablePagination((enabled) => !enabled)}>
                {enablePagination ? "Hide pagination controls" : "Show pagination controls"}
            </button>
            <DTable
                columns={controlledColumns}
                data={controlledData}
                features={controlledFeatures}
                pagination={pagination}
                onPaginationChange={setPagination}
                enablePagination={enablePagination}
                columnFilters={columnFilters}
                onColumnFiltersChange={setColumnFilters}
                sorting={sorting}
                onSortingChange={setSorting}
                pageSizeOptions={[2, 3]}
                showFilters={false}
            />
        </div>
    );
};

/** Custom filters can update the same controlled state used by the table. */
export const Controlled: Story = {
    render: () => <ControlledExample />,
};

const paginationData: Item[] = Array.from({ length: 12 }, (_, index) => ({
    name: `Item ${index + 1}`,
    status: "Ready",
}));

/** A default page size enables uncontrolled pagination. */
export const Pagination: Story = {
    render: () => <DTable columns={controlledColumns} data={paginationData} defaultPageSize={10} />,
};

const SelectableExample: FC = () => {
    const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

    return (
        <div className="space-y-3">
            <p>{Object.values(rowSelection).filter(Boolean).length} rows selected</p>
            <DTable
                columns={controlledColumns}
                data={controlledData}
                selectable
                rowSelection={rowSelection}
                onRowSelectionChange={setRowSelection}
            />
        </div>
    );
};

/** Row selection is opt-in and can be controlled externally. */
export const Selectable: Story = {
    render: () => <SelectableExample />,
};

const selectorColumns: ColumnDef<DTableFeatures, Item>[] = [
    { id: "actions", header: "Actions", cell: () => "View" },
    { accessorKey: "name", header: () => "Name" },
    { accessorKey: "status", header: "Status" },
];

const ControlledVisibilityExample: FC = () => {
    const [pageSize, setPageSize] = useState(2);
    const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});
    const [fixedPageSize, setFixedPageSize] = useState(false);
    const [hideControls, setHideControls] = useState(false);

    return (
        <div className="space-y-3">
            <button type="button" onClick={() => setPageSize(3)}>
                Set page size to 3
            </button>
            <button type="button" onClick={() => setColumnVisibility({ status: false })}>
                Hide status externally
            </button>
            <button type="button" onClick={() => setFixedPageSize((fixed) => !fixed)}>
                Toggle fixed size
            </button>
            <button type="button" onClick={() => setHideControls((hidden) => !hidden)}>
                Toggle built-in controls
            </button>
            <DTable
                columns={selectorColumns}
                data={controlledData}
                pageSize={pageSize}
                onPageSizeChange={setPageSize}
                fixedPageSize={fixedPageSize}
                columnVisibility={columnVisibility}
                onColumnVisibilityChange={setColumnVisibility}
                disableFilter={hideControls}
                sortDisabled={hideControls}
                disableColumnSelector={hideControls}
            />
        </div>
    );
};

/** Page size and column visibility can be controlled independently. */
export const ControlledVisibility: Story = {
    render: () => <ControlledVisibilityExample />,
};

/** Default-prefixed props initialize uncontrolled table state. */
export const DefaultState: Story = {
    render: () => (
        <DTable
            columns={controlledColumns}
            data={controlledData}
            defaultPageSize={2}
            defaultSorting={[{ id: "name", desc: false }]}
            defaultColumnVisibility={{ status: false }}
        />
    ),
};

const ControlledBuiltInExample: FC = () => {
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([
        { id: "name", value: { type: "string", value: "Audit", field: "startsWith" } },
    ]);

    return (
        <div className="space-y-3">
            <button
                type="button"
                onClick={() => setColumnFilters([{ id: "name", value: { type: "string", value: "Backup" } }])}
            >
                Set name filter
            </button>
            <button type="button" onClick={() => setColumnFilters([])}>
                Clear filters
            </button>
            <DTable
                columns={controlledColumns}
                data={controlledData}
                columnFilters={columnFilters}
                onColumnFiltersChange={setColumnFilters}
            />
        </div>
    );
};

/** Controlled values are also reflected in the built-in filter popovers. */
export const ControlledBuiltInFilters: Story = {
    render: () => <ControlledBuiltInExample />,
};

type TypedItem = { name: string; score: number; created: string; active: boolean };
const typedColumns: ColumnDef<DTableFeatures, TypedItem>[] = [
    { accessorKey: "name", header: "Name" },
    { accessorKey: "score", header: "Score" },
    { accessorKey: "created", header: "Created" },
    { accessorKey: "active", header: "Active", cell: ({ getValue }) => String(getValue()) },
];
const typedData: TypedItem[] = [
    { name: "Alpha", score: 5, created: "2026-01-01", active: true },
    { name: "Beta", score: 15, created: "2026-02-01", active: false },
];

const TypedFiltersExample: FC = () => {
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
    const [manualFiltering, setManualFiltering] = useState(false);

    return (
        <div className="space-y-3">
            <button
                type="button"
                onClick={() =>
                    setColumnFilters([{ id: "score", value: { type: "float", field: "gt", value: "10" } }])
                }
            >
                Score above 10
            </button>
            <button
                type="button"
                onClick={() =>
                    setColumnFilters([
                        { id: "created", value: { type: "date", field: "gte", value: "2026-02-01" } },
                    ])
                }
            >
                Created in February
            </button>
            <button
                type="button"
                onClick={() =>
                    setColumnFilters([
                        { id: "active", value: { type: "boolean", field: "equals", value: "true" } },
                    ])
                }
            >
                Active only
            </button>
            <button type="button" onClick={() => setColumnFilters([])}>
                Clear filters
            </button>
            <button type="button" onClick={() => setManualFiltering((value) => !value)}>
                {manualFiltering ? "Enable client filtering" : "Enable manual filtering"}
            </button>
            <DTable
                columns={typedColumns}
                data={typedData}
                columnFilters={columnFilters}
                onColumnFiltersChange={setColumnFilters}
                options={{ manualFiltering }}
            />
        </div>
    );
};

/** Structured values can filter numbers, dates and booleans. */
export const TypedFilters: Story = {
    render: () => <TypedFiltersExample />,
};
