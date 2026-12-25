import { useState } from "react";
import { request } from "../../api.js";
import { useLoad } from "../../hooks/use-load.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function AnnouncementsPage() {
    const [day, setDay] = useState("2027-01-01");
    const [actionError, setActionError] = useState(null);
    const [posted, setPosted] = useState(false);
    const { data: announcements = [], error, loading, reload } = useLoad(
        () => request("GET", `/announcements?on=${encodeURIComponent(day)}`),
        [day],
    );

    async function showDay(values) {
        setDay(values.day);
    }

    async function postAnnouncement(values) {
        setActionError(null);
        setPosted(false);
        await request("POST", "/announcements", {
            text: values.text,
            showFrom: values.showFrom,
            showUntil: values.showUntil,
        });
        setPosted(true);
    }

    async function pin(announcement) {
        await request("PATCH", `/announcements/${announcement.id}`, { pinned: true });
        setActionError(null);
        reload();
    }

    async function remove(announcement) {
        await request("DELETE", `/announcements/${announcement.id}`);
        setActionError(null);
        reload();
    }

    const columns = [
        { header: "Message", render: (announcement) => announcement.text },
        { header: "Show from", render: (announcement) => announcement.showFrom },
        { header: "Show until", render: (announcement) => announcement.showUntil },
        { header: "Pinned", render: (announcement) => announcement.pinned ? "Pinned" : "" },
        { header: "Actions", render: (announcement) => <>
            <ActionButton onClick={() => pin(announcement)} onError={setActionError}>Pin announcement {announcement.id}</ActionButton>{" "}
            <ActionButton variant="danger" onClick={() => remove(announcement)} onError={setActionError}>Delete announcement {announcement.id}</ActionButton>
        </> },
    ];

    return <section>
        <h1>Announcements</h1>
        <Notice>{error?.message || actionError?.message}</Notice>
        <Form initialValues={{ day }} submitLabel="Show day" onSubmit={showDay} resetOnSubmit={false}>
            <Field label="Day to show" name="day" type="date" />
        </Form>
        {loading ? <p>Loading announcements…</p> : <DataTable columns={columns} rows={announcements} emptyText="Nothing to announce on this day" />}
        <h2>Post an announcement</h2>
        <Form initialValues={{ text: "", showFrom: "", showUntil: "" }} submitLabel="Post announcement" onSubmit={postAnnouncement}>
            <Field label="Message" name="text" />
            <Field label="Show from" name="showFrom" type="date" />
            <Field label="Show until" name="showUntil" type="date" />
        </Form>
        {posted ? <p>Posted</p> : null}
    </section>;
}

export default { menu: { label: "Announcements", to: "/announcements", order: 110 }, routes: [{ path: "/announcements", element: <AnnouncementsPage /> }] };
export { AnnouncementsPage };
