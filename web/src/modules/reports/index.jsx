import { useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import BarChart from "../../components/BarChart.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";

function ReportsPage() {
    const [report, setReport] = useState(null);

    async function showReport({ from, to }) {
        const query = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
        const [totals, days] = await Promise.all([
            request("GET", `/reports/tickets${query}`),
            request("GET", `/reports/days${query}`),
        ]);
        setReport({ totals, days });
    }

    return (
        <section>
            <h1>Reports</h1>
            <Form initialValues={{ from: "", to: "" }} submitLabel="Show report" onSubmit={showReport}>
                <Field label="From" name="from" type="date" />
                <Field label="To" name="to" type="date" />
            </Form>
            {report ? (
                <>
                    <p>Opened: {report.totals.openedCount}</p>
                    <p>Solved: {report.totals.solvedCount}</p>
                    <p>Average time to solve: {report.totals.averageDays === null ? "none solved" : `${report.totals.averageDays} days`}</p>
                    <h2>Opened per day</h2>
                    <BarChart label="Opened per day" items={report.days.map((day) => ({ label: day.date, value: day.openedCount }))} />
                    <DataTable columns={[{ header: "Priority", render: (row) => row.priority }, { header: "Opened", render: (row) => row.count }]} rows={report.totals.byPriority} emptyText="No tickets" />
                </>
            ) : null}
        </section>
    );
}

export default {
    menu: { label: "Reports", to: "/reports", order: 130 },
    routes: [{ path: "/reports", element: <ReportsPage /> }],
};

export { ActionButton };
