import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

function ConversationsPage() {
    const { data: tickets = [], error, loading } = useLoad(() => request("GET", "/tickets"), []);
    const columns = [{ header: "Subject", render: (ticket) => <Link to={`/conversations/${ticket.id}`}>{ticket.subject}</Link> }];
    return <section>
        <h1>Conversations</h1>
        <Notice>{error?.message}</Notice>
        {loading ? <p>Loading tickets…</p> : <DataTable columns={columns} rows={tickets} emptyText="No tickets yet" />}
    </section>;
}

function ConversationPage() {
    const { id } = useParams();
    const { data, error, loading, reload } = useLoad(() => request("GET", `/tickets/${id}/details`), [id]);

    async function sendReply(values) {
        await request("POST", `/tickets/${id}/replies`, values);
        reload();
    }

    const replies = [...(data?.conversation ?? [])]
        .filter((message) => message.kind === "reply")
        .sort((left, right) => left.id - right.id);
    let content;
    if (loading && !data) content = <p>Loading conversation…</p>;
    else if (data) content = <>
        <h1>{data.ticket.subject}</h1>
        {replies.length ? <div className="conversation">{replies.map((reply) => <p key={reply.id}>{reply.text} — {reply.author}</p>)}</div> : <p>Nothing said yet</p>}
        <Form initialValues={{ text: "", author: "agent" }} submitLabel="Send" onSubmit={sendReply}>
            <Field label="Reply" name="text" multiline />
            <ChoiceField label="Author" name="author" choices={[{ value: "agent", label: "As agent" }, { value: "requester", label: "As requester" }]} />
        </Form>
    </>;

    return <section>
        <Notice>{error?.message}</Notice>
        {content}
    </section>;
}

export default {
    menu: { label: "Conversations", to: "/conversations", order: 15 },
    routes: [
        { path: "/conversations", element: <ConversationsPage /> },
        { path: "/conversations/:id", element: <ConversationPage /> },
    ],
};
