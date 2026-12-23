import { useCallback, useEffect, useState } from "react";
import { request } from "../../api.js";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function IncidentsPage() {
    const [status, setStatus] = useState(null);
    const [incidents, setIncidents] = useState([]);
    const [statusError, setStatusError] = useState(null);
    const [incidentsError, setIncidentsError] = useState(null);

    const loadStatus = useCallback(async () => {
        try {
            setStatus(await request("GET", "/service-status"));
            setStatusError(null);
        } catch (error) {
            setStatusError(error);
        }
    }, []);

    const loadIncidents = useCallback(async () => {
        try {
            setIncidents(await request("GET", "/incidents"));
            setIncidentsError(null);
        } catch (error) {
            setIncidentsError(error);
        }
    }, []);

    const reload = useCallback(() => Promise.all([loadStatus(), loadIncidents()]), [loadStatus, loadIncidents]);
    useEffect(() => {
        Promise.resolve().then(reload).catch((error) => setStatusError(error));
    }, [reload]);

    async function report({ title, startedOn, startedAt, impact }) {
        await request("POST", "/incidents", { title, impact, startedOn, startedAt });
        await reload();
    }

    return (
        <section>
            <h1>Service status</h1>
            <p>Now: {status?.status ?? "all good"}</p>
            <Notice>{statusError?.message}</Notice>
            <Form initialValues={{ title: "", startedOn: "", startedAt: "", impact: "minor" }} submitLabel="Report incident" onSubmit={report}>
                <Field label="Incident title" name="title" />
                <Field label="Start date" name="startedOn" type="date" />
                <Field label="Start time" name="startedAt" type="time" />
                <ChoiceField label="Impact" name="impact" choices={[{ value: "minor", label: "Minor" }, { value: "major", label: "Major" }]} />
            </Form>
            <Notice>{incidentsError?.message}</Notice>
            <DataTable columns={[
                { header: "Incident", render: (incident) => incident.title },
                { header: "Impact", render: (incident) => incident.impact },
                { header: "Status", render: (incident) => incident.status },
                { header: "Started", render: (incident) => `${incident.startedOn} ${incident.startedAt}` },
            ]} rows={incidents} emptyText="No incidents" />
        </section>
    );
}

export default {
    menu: { label: "Service status", to: "/status", order: 60 },
    routes: [{ path: "/status", element: <IncidentsPage /> }],
};
