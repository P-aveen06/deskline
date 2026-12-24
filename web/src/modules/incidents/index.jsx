import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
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
                { header: "Incident", render: (incident) => <Link to={`/status/${incident.id}`}>{incident.title}</Link> },
                { header: "Impact", render: (incident) => incident.impact },
                { header: "Status", render: (incident) => incident.status },
                { header: "Started", render: (incident) => `${incident.startedOn} ${incident.startedAt}` },
            ]} rows={incidents} emptyText="No incidents" emptyHint="Everything works. Report a problem with the form above." />
        </section>
    );
}

function IncidentDetailPage() {
    const { id } = useParams();
    const [incident, setIncident] = useState(null);
    const [updates, setUpdates] = useState([]);
    const [error, setError] = useState(null);

    const reload = useCallback(async () => {
        try {
            const [nextIncident, nextUpdates] = await Promise.all([
                request("GET", `/incidents/${id}`),
                request("GET", `/incidents/${id}/updates`),
            ]);
            setIncident(nextIncident);
            setUpdates([...nextUpdates].sort((a, b) => b.id - a.id));
            setError(null);
        } catch (failure) {
            setError(failure);
        }
    }, [id]);
    useEffect(() => { Promise.resolve().then(reload).catch((failure) => setError(failure)); }, [reload]);

    async function postUpdate({ text, status }) {
        await request("POST", `/incidents/${id}/updates`, { text, status });
        await reload();
    }

    return (
        <section>
            <h1>{incident?.title ?? "Incident"}</h1>
            <p>Status: {incident?.status}</p>
            <Notice>{error?.message}</Notice>
            <DataTable columns={[
                { header: "Update", render: (update) => update.text },
                { header: "Status", render: (update) => update.status },
            ]} rows={updates} emptyText="No updates yet" />
            {incident && incident.status !== "resolved" ? (
                <Form initialValues={{ text: "", status: "monitoring" }} submitLabel="Post update" onSubmit={postUpdate}>
                    <Field label="Update text" name="text" />
                    <ChoiceField label="Status" name="status" choices={[
                        { value: "investigating", label: "Investigating" },
                        { value: "monitoring", label: "Monitoring" },
                        { value: "resolved", label: "Resolved" },
                    ]} />
                </Form>
            ) : null}
        </section>
    );
}

export default {
    menu: { label: "Service status", to: "/status", order: 60 },
    routes: [
        { path: "/status", element: <IncidentsPage /> },
        { path: "/status/:id", element: <IncidentDetailPage /> },
    ],
};
