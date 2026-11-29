// Pure sort helpers: never change the source array or its objects.
const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
const missing = value => value == null || value === '' ||
    (typeof value === 'number' && !Number.isFinite(value));

export function compareSortValues(a, b, direction = 'asc') {
    if (missing(a) || missing(b)) return Number(missing(a)) - Number(missing(b));
    // Tuples allow composite values, e.g. built / active or advertising / phase.
    if (Array.isArray(a) && Array.isArray(b)) {
        for (let i = 0; i < Math.max(a.length, b.length); i++) {
            const result = compareSortValues(a[i], b[i], direction);
            if (result) return result;
        }
        return 0;
    }
    const result = typeof a === 'number' && typeof b === 'number'
        ? a - b : collator.compare(String(a), String(b));
    return direction === 'desc' ? -result : result;
}

export function nextSort(current, key) {
    if (current?.key !== key) return { key, direction: 'asc' };
    if (current.direction === 'asc') return { key, direction: 'desc' };
    return null;
}

export function sortRows(rows, columns, selected, standard, tie) {
    const choice = selected && Object.hasOwn(columns, selected.key) ? selected : standard;
    const value = columns[choice.key];
    return rows.map((row, index) => ({ row, index, value: value(row), tie: tie?.(row) }))
        .sort((a, b) => compareSortValues(a.value, b.value, choice.direction) ||
            compareSortValues(a.tie, b.tie) || a.index - b.index)
        .map(item => item.row);
}
