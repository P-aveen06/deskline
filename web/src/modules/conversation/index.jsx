import { Link, useParams } from "react-router";
import { useState } from "react";
import { request } from "../../api.js";
import { useLoad } from "../../hooks/use-load.js";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function ConversationsPage() {
    const { data: tickets = [], error, loading } = useLoad(() => request("GET", "/tickets"), []);
    const columns = [{ header: "Subject", render: (ticket) => <Link to={`/conversations/${ticket.id}`}>{ticket.subject}</Link> }];

    return (
        <section>
            <h1>Conversations</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading tickets…</p> : <DataTable columns={columns} rows={tickets} emptyText="No tickets yet" />}
        </section>
    );
}

function ConversationPage() {
    const { id } = useParams();
    const { data: ticket, error: ticketError, loading: ticketLoading } = useLoad(() => request("GET", `/tickets/${id}`), [id]);
    const { data: replies = [], error: repliesError, loading: repliesLoading } = useLoad(() => request("GET", `/tickets/${id}/replies`), [id]);
    const [refreshedReplies, setRefreshedReplies] = useState(null);

    async function sendReply(values) {
        await request("POST", `/tickets/${id}/replies`, values);
        const refreshed = await request("GET", `/tickets/${id}/replies`);
        setRefreshedReplies(refreshed);
    }

    if (ticketLoading) return <p>Loading ticket…</p>;
    if (!ticket) return <Notice>{ticketError?.message}</Notice>;
    const orderedReplies = [...(refreshedReplies ?? replies)].sort((first, second) => {
        if (typeof first.id === "number" && typeof second.id === "number") return first.id - second.id;
        return String(first.id).localeCompare(String(second.id));
    });
    const columns = [{ header: "Reply", render: (reply) => `${reply.text} — ${reply.author}` }];
    return (
        <section>
            <h1>{ticket.subject}</h1>
            <Notice>{ticketError?.message ?? repliesError?.message}</Notice>
            {repliesLoading ? <p>Loading replies…</p> : <DataTable columns={columns} rows={orderedReplies} emptyText="Nothing said yet" />}
            <Form key={id} initialValues={{ text: "", author: "agent" }} submitLabel="Send" onSubmit={sendReply}>
                <Field label="Reply" name="text" />
                <ChoiceField label="Author" name="author" choices={[{ value: "agent", label: "As agent" }, { value: "requester", label: "As requester" }]} />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Conversations", to: "/conversations", order: 15 },
    routes: [
        { path: "/conversations", element: <ConversationsPage /> },
        { path: "/conversations/:id", element: <ConversationPage /> },
    ],
};
