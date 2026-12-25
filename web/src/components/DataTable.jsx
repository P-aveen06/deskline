export default function DataTable({ columns, rows, emptyText, emptyHint }) {
    if (rows.length === 0) {
        return (
            <div className="empty">
                <svg viewBox="0 0 48 48" aria-hidden="true">
                    <path d="M6 26l6-18h24l6 18v14H6zM6 26h10l3 6h10l3-6h10" />
                </svg>
                <p><strong>{emptyText}</strong></p>
                {emptyHint ? <p>{emptyHint}</p> : null}
            </div>
        );
    }
    return (
        <>
        <div className="table-wrap">
            <table>
                <thead>
                    <tr>
                        {columns.map((column) => (
                            <th key={column.header} scope="col">
                                {column.header}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, index) => (
                        <tr key={row.id ?? index}>
                            {columns.map((column) => (
                                <td key={column.header}>{column.render(row)}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
        {rows.length >= 2 && <p className="table-count">{rows.length} in this list</p>}
        </>
    );
}
