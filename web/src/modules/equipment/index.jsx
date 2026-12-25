import { useLoad } from "../../hooks/use-load.js";
import { request } from "../../api.js";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";

const kinds = ["Laptop", "Phone", "Monitor", "Other"];

function EquipmentPage() {
    const { data: equipment = [], error, loading, reload } = useLoad(() => request("GET", "/equipment"), []);

    async function addEquipment(values) {
        await request("POST", "/equipment", values);
        reload();
    }

    const columns = [
        { header: "Tag", render: (item) => item.tag },
        { header: "Model", render: (item) => item.model },
        { header: "Kind", render: (item) => item.kind },
        { header: "Holder", render: (item) => item.holder || "In the cupboard" },
    ];

    return (
        <section>
            <h1>Equipment</h1>
            <Notice>{error?.message}</Notice>
            {loading ? <p>Loading equipment…</p> : <DataTable columns={columns} rows={equipment} emptyText="No equipment yet" />}
            <h2>Add item</h2>
            <Form initialValues={{ tag: "", model: "", kind: "Laptop" }} submitLabel="Add item" onSubmit={addEquipment}>
                <Field label="Tag" name="tag" />
                <Field label="Model" name="model" />
                <ChoiceField label="Kind" name="kind" choices={kinds.map((kind) => ({ value: kind, label: kind }))} />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Equipment", to: "/equipment", order: 90 },
    routes: [{ path: "/equipment", element: <EquipmentPage /> }],
};
export { EquipmentPage };
