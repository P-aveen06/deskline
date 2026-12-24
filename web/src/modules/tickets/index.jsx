import { Link, useParams } from "react-router";
import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import ActionButton from "../../components/ActionButton.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

const priorities = ["low", "normal", "high", "urgent"].map((value) => ({
    value,
    label: value[0].toUpperCase() + value.slice(1),
}));

function TicketsPage() {
    const { data: tickets = [], error, loading, reload } = useLoad(() => request("GET", "/tickets"), []);

    async function createTicket(values) {
        await request("POST", "/tickets", values);
        reload();
    }

    const columns = [
        { header: "Subject", render: (ticket) => <Link to={`/tickets/${ticket.id}`}>{ticket.subject}</Link> },
        { header: "Requester", render: (ticket) => ticket.requester },
        { header: "Date opened", render: (ticket) => ticket.openedOn },
        { header: "Priority", render: (ticket) => ticket.priority },
        { header: "Status", render: (ticket) => ticket.status },
    ];

    return (
        <section>
            <h1>Tickets</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading tickets…</p> : <DataTable columns={columns} rows={tickets} emptyText="No tickets yet" emptyHint="Write down the first request with the form below." />}
            <h2>New ticket</h2>
            <Form initialValues={{ subject: "", requester: "", openedOn: "", priority: "normal", description: "" }} submitLabel="Create ticket" onSubmit={createTicket}>
                <Field label="Subject" name="subject" />
                <Field label="Requester" name="requester" />
                <Field label="Date opened" name="openedOn" type="date" />
                <ChoiceField label="Priority" name="priority" choices={priorities} />
                <Field label="Description" name="description" />
            </Form>
        </section>
    );
}

function TicketDetailPage() {
    const { id } = useParams();
    const { data: ticket, error, loading, reload } = useLoad(() => request("GET", `/tickets/${id}`), [id]);
    const [actionError, setActionError] = useState(null);

    async function changeStatus(status, date) {
        setActionError(null);
        await request("POST", `/tickets/${id}/status`, status === "solved" ? { status, date } : { status });
        reload();
    }

    if (loading) return <p>Loading ticket…</p>;
    if (!ticket) return <Notice>{error?.message}</Notice>;

    const columns = [
        { header: "Requester", render: (row) => row.requester },
        { header: "Priority", render: (row) => row.priority },
        { header: "Description", render: (row) => row.description },
    ];
    return (
        <section>
            <h1>{ticket.subject}</h1>
            <DataTable columns={columns} rows={[ticket]} />
            <p>Status: {ticket.status}</p>
            {ticket.solvedOn ? <p>Solved on {ticket.solvedOn}</p> : null}
            <Notice>{error?.message ?? actionError?.message}</Notice>
            {ticket.status !== "solved" ? (
                <>
                    {ticket.status === "open" ? <ActionButton onClick={() => changeStatus("pending")} onError={setActionError}>Mark as pending</ActionButton> : null}
                    <Form key={`${ticket.id}-${ticket.status}-${ticket.solvedOn ?? ""}`} initialValues={{ date: "" }} submitLabel="Mark as solved" onSubmit={({ date }) => changeStatus("solved", date)}>
                        <Field label="Date solved" name="date" type="date" />
                    </Form>
                </>
            ) : null}
            {ticket.status !== "open" ? <ActionButton onClick={() => changeStatus("open")} onError={setActionError}>Open again</ActionButton> : null}
        </section>
    );
}

export default {
    menu: { label: "Tickets", to: "/tickets", order: 10 },
    routes: [
        { path: "/tickets", element: <TicketsPage /> },
        { path: "/tickets/:id", element: <TicketDetailPage /> },
    ],
};
