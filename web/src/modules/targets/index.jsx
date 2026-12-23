import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

const labels = { urgent: "Urgent", high: "High", normal: "Normal", low: "Low" };

function TargetsPage() {
    const { data: targets, error, loading, reload } = useLoad(() => request("GET", "/targets"), []);
    const [saved, setSaved] = useState(false);

    async function save(values) {
        setSaved(false);
        const entries = Object.entries(labels);
        for (const [priority] of entries) {
            const hours = Number(values[priority]);
            if (!Number.isInteger(hours) || hours < 1) throw new Error("hours must be at least 1");
            await request("PUT", `/targets/${priority}`, { hours });
        }
        setSaved(true);
        reload();
    }

    const columns = [
        { header: "Priority", render: (target) => labels[target.priority] },
        { header: "Hours", render: (target) => target.hours },
    ];

    const initialValues = targets ? Object.fromEntries(targets.map((target) => [target.priority, String(target.hours)])) : null;

    return (
        <section>
            <h1>Response targets</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading targets…</p> : null}
            {targets ? <DataTable columns={columns} rows={targets} emptyText="No targets" /> : null}
            {initialValues ? (
                <Form key={targets.map((target) => `${target.priority}:${target.hours}`).join("|")} initialValues={initialValues} submitLabel="Save targets" onSubmit={save}>
                    {Object.entries(labels).map(([priority, label]) => <Field key={priority} label={`${label} hours`} name={priority} type="number" inputMode="numeric" />)}
                </Form>
            ) : null}
            <Notice>{saved ? "Saved" : null}</Notice>
        </section>
    );
}

export default {
    menu: { label: "Response targets", to: "/targets", order: 70 },
    routes: [{ path: "/targets", element: <TargetsPage /> }],
};
