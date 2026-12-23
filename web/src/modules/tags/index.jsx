import { Link } from "react-router";
import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function TagsPage() {
    const { data: tags = [], error: tagsError, loading: tagsLoading, reload } = useLoad(() => request("GET", "/tags"), []);
    const { data: tickets = [], error: ticketsError, loading: ticketsLoading } = useLoad(() => request("GET", "/tickets"), []);
    const [selectedTickets, setSelectedTickets] = useState(null);
    const [selectedError, setSelectedError] = useState(null);
    const [saveError, setSaveError] = useState(null);

    async function save(values) {
        setSaveError(null);
        const ticket = tickets.find((item) => item.subject === values.ticket);
        if (!ticket) {
            setSaveError(new Error("No ticket with that subject"));
            return;
        }
        const tagList = values.tags.split(",").map((tag) => tag.trim()).filter(Boolean);
        await request("PUT", `/tickets/${ticket.id}/tags`, { tags: tagList });
        reload();
    }

    async function showTag(tag) {
        setSelectedError(null);
        setSelectedTickets(null);
        try {
            setSelectedTickets(await request("GET", `/tags/${encodeURIComponent(tag.name)}/tickets`));
        } catch (failure) {
            setSelectedError(failure);
        }
    }

    const columns = [
        { header: "Tag", render: (tag) => <ActionButton onClick={() => showTag(tag)} onError={setSelectedError}>{tag.name} ({tag.ticketCount})</ActionButton> },
    ];

    return (
        <section>
            <h1>Tags</h1>
            <Notice>{tagsError?.message || ticketsError?.message || selectedError?.message || saveError?.message}</Notice>
            {tagsLoading ? <p>Loading tags…</p> : <DataTable columns={columns} rows={tags} emptyText="No tags yet" />}
            <Form initialValues={{ ticket: "", tags: "" }} submitLabel="Save tags" onSubmit={save}>
                <Field label="Ticket" name="ticket" suggestions={tickets.map((ticket) => ticket.subject)} />
                <Field label="Tags" name="tags" />
            </Form>
            {ticketsLoading ? <p>Loading tickets…</p> : null}
            {selectedTickets ? <ul>{selectedTickets.map((ticket) => <li key={ticket.id}><Link to={`/tickets/${ticket.id}`}>{ticket.subject}</Link></li>)}</ul> : null}
        </section>
    );
}

export default {
    menu: { label: "Tags", to: "/tags", order: 35 },
    routes: [{ path: "/tags", element: <TagsPage /> }],
};
