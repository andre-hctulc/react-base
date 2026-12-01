# DTable Specs

Should support uncontrolled and controlled state.
Uncontrolled tables support common filter, sort... functionality.

## Controlled

## Filter

Render filter if there any any filterable fields and if disableFilter is not set.
Default filtering is provided.

## Sort

Render sort if there are sortable fields and if sortDisabled is not set
Default sorting is provided.

## Pagination

Render if pagination is controlled or if pageSize is set.
Setting pageSize enables default pagination even for uncontrolled tables.

## Column selector

Render column selector if disableColumnSelector is not set.
Support controlled column selector

## Notes

Sortable, filterable... fields refer to tanstack data columns (not display columns).
disableFeature means not that the feature is not supported but that it is not rendered. It may still be in use for controlled state.
