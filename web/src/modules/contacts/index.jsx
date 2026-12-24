import { useState } from "react";
import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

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
        { header: "Name", render: (contact) => contact.name },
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
    routes: [{ path: "/contacts", element: <ContactsPage /> }],
};
export { ContactsPage };
