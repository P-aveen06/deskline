import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function shiftDays(firstDay, lastDay) {
    const start = new Date(`${firstDay}T00:00:00Z`);
    const end = new Date(`${lastDay}T00:00:00Z`);
    return Math.round((end - start) / 86400000) + 1;
}

function OnCallPage() {
    const { data: shifts = [], error, loading, reload } = useLoad(() => request("GET", "/on-call"), []);
    const [actionError, setActionError] = useState(null);
    const [gaps, setGaps] = useState(null);

    async function addShift(values) {
        setActionError(null);
        await request("POST", "/on-call", values);
        reload();
    }

    async function findGaps(values) {
        const result = await request("GET", `/on-call/gaps?from=${encodeURIComponent(values.from)}&to=${encodeURIComponent(values.to)}`);
        setGaps(result);
    }

    async function deleteShift(shift) {
        setActionError(null);
        try {
            await request("DELETE", `/on-call/${shift.id}`);
            reload();
        } catch (failure) {
            setActionError(failure);
        }
    }

    let gapResults = null;
    if (gaps !== null) {
        gapResults = gaps.length === 0
            ? <p>Every day is covered</p>
            : <DataTable columns={[{ header: "Free dates", render: (gap) => `${gap.firstDay} to ${gap.lastDay} is free` }]} rows={gaps} />;
    }

    const columns = [
        { header: "Person", render: (shift) => shift.person },
        { header: "Dates", render: (shift) => `${shift.firstDay} to ${shift.lastDay}` },
        { header: "Duration", render: (shift) => `${shiftDays(shift.firstDay, shift.lastDay)} days` },
        { header: "Actions", render: (shift) => <ActionButton onClick={() => deleteShift(shift)} onError={setActionError}>Delete shift {shift.firstDay}</ActionButton> },
    ];

    return (
        <section>
            <h1>On call</h1>
            <Notice>{error?.message || actionError?.message}</Notice>
            {loading ? <p>Loading shifts…</p> : <DataTable columns={columns} rows={shifts} emptyText="No shifts planned" />}
            <Form initialValues={{ person: "", firstDay: "", lastDay: "" }} submitLabel="Add shift" onSubmit={addShift}>
                <Field label="Person" name="person" required />
                <Field label="First day" name="firstDay" type="date" required />
                <Field label="Last day" name="lastDay" type="date" required />
            </Form>
            <Form initialValues={{ from: "", to: "" }} submitLabel="Find free days" onSubmit={findGaps} resetOnSubmit={false}>
                <Field label="Check from" name="from" type="date" required />
                <Field label="Check to" name="to" type="date" required />
            </Form>
            {gapResults}
        </section>
    );
}

export default {
    menu: { label: "On call", to: "/on-call", order: 100 },
    routes: [{ path: "/on-call", element: <OnCallPage /> }],
};
