import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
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
        { header: "Subject", render: (ticket) => ticket.subject },
        { header: "Requester", render: (ticket) => ticket.requester },
        { header: "Date opened", render: (ticket) => ticket.openedOn },
        { header: "Priority", render: (ticket) => ticket.priority },
        { header: "Status", render: (ticket) => ticket.status },
    ];

    return (
        <section>
            <h1>Tickets</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading tickets…</p> : <DataTable columns={columns} rows={tickets} emptyText="No tickets yet" />}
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

export default {
    menu: { label: "Tickets", to: "/tickets", order: 10 },
    routes: [{ path: "/tickets", element: <TicketsPage /> }],
};
