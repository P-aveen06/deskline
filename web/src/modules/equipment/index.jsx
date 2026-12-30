import { request } from "../../api.js";
import { useLoad } from "../../hooks/use-load.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

const kinds = ["Laptop", "Phone", "Monitor", "Other"];

function EquipmentPage() {
    const { data: equipment = [], error, loading, reload } = useLoad(() => request("GET", "/equipment"), []);

    async function createEquipment(values) {
        await request("POST", "/equipment", { tag: values.tag, kind: values.kind.toLocaleLowerCase(), model: values.model });
        reload();
    }

    const columns = [
        { header: "Tag", render: (item) => item.tag },
        { header: "Kind", render: (item) => item.kind },
        { header: "Model", render: (item) => item.model },
        { header: "Holder", render: (item) => item.holder || "In the cupboard" },
    ];

    return (
        <section>
            <h1>Equipment</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading equipment…</p> : <DataTable columns={columns} rows={equipment} emptyText="No equipment yet" />}
            <h2>Add equipment</h2>
            <Form initialValues={{ tag: "", kind: "Laptop", model: "" }} submitLabel="Add item" onSubmit={createEquipment}>
                <Field label="Tag" name="tag" />
                <ChoiceField label="Kind" name="kind" choices={kinds.map((kind) => ({ value: kind, label: kind }))} />
                <Field label="Model" name="model" />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Equipment", to: "/equipment", order: 90 },
    routes: [{ path: "/equipment", element: <EquipmentPage /> }],
};
