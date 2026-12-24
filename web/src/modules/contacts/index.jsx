import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

function ContactDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { data: contact, error, loading } = useLoad(() => request("GET", `/contacts/${id}`), [id]);
    const [actionError, setActionError] = useState(null);
    const [saved, setSaved] = useState(false);

    async function saveContact(values) {
        await request("PATCH", `/contacts/${id}`, values);
        setSaved(true);
    }

    async function deleteContact() {
        await request("DELETE", `/contacts/${id}`);
        void navigate("/contacts");
    }

    return (
        <section>
            <h1>{contact?.name ?? "Contact"}</h1>
            <Notice>{error?.message || actionError?.message}</Notice>
            {loading ? <p>Loading contact…</p> : null}
            {contact ? <>
                <Form key={contact.id} initialValues={{ name: contact.name, email: contact.email, company: contact.company, phone: contact.phone }} submitLabel="Save changes" onSubmit={saveContact} resetOnSubmit={false}>
                    <Field label="Contact name" name="name" />
                    <Field label="Email" name="email" type="email" />
                    <Field label="Company" name="company" />
                    <Field label="Phone" name="phone" />
                </Form>
                {saved ? <p>Saved</p> : null}
                <ActionButton variant="danger" onClick={deleteContact} onError={setActionError}>Delete contact</ActionButton>
            </> : null}
        </section>
    );
}

function ContactsPage() {
    const { data: contacts = [], error, loading, reload } = useLoad(() => request("GET", "/contacts"), []);
    const [query, setQuery] = useState("");
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const shownContacts = contacts.filter((contact) =>
        [contact.name, contact.email, contact.company].some((value) => value.toLocaleLowerCase().includes(normalizedQuery)),
    ).sort((a, b) => a.company.localeCompare(b.company) || a.name.localeCompare(b.name));

    async function createContact(values) {
        await request("POST", "/contacts", values);
        reload();
    }

    const columns = [
        { header: "Name", render: (contact) => <Link to={`/contacts/${contact.id}`}>{contact.name}</Link> },
        { header: "Email", render: (contact) => contact.email },
        { header: "Company", render: (contact) => contact.company },
        { header: "Phone", render: (contact) => contact.phone },
    ];

    return (
        <section>
            <h1>Contacts</h1>
            <Notice>{error?.message}</Notice>
            <Field label="Find a person" name="query" value={query} onChange={setQuery} />
            {loading ? <p>Loading contacts…</p> : <DataTable columns={columns} rows={shownContacts} emptyText={normalizedQuery ? "Nobody found" : "No contacts yet"} />}
            <h2>Add contact</h2>
            <Form initialValues={{ name: "", email: "", company: "", phone: "" }} submitLabel="Add contact" onSubmit={createContact}>
                <Field label="Contact name" name="name" />
                <Field label="Email" name="email" type="email" />
                <Field label="Company" name="company" />
                <Field label="Phone" name="phone" />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Contacts", to: "/contacts", order: 80 },
    routes: [
        { path: "/contacts", element: <ContactsPage /> },
        { path: "/contacts/:id", element: <ContactDetailPage /> },
    ],
};
export { ContactsPage };
