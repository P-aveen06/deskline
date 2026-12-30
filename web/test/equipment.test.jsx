import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import equipmentModule from "../src/modules/equipment/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const item = { id: 1, tag: "LAP-001", kind: "Laptop", model: "ThinkPad T14", holder: null };
beforeEach(() => request.mockReset());

describe("equipment", () => {
    it("exports the ordered menu entry and opens from navigation", async () => {
        expect(equipmentModule.menu).toEqual({ label: "Equipment", to: "/equipment", order: 90 });
        expect(equipmentModule.routes.map(({ path }) => path)).toEqual(["/equipment", "/equipment/:id"]);
        request.mockResolvedValue([]);
        renderApp("/", { modules: [equipmentModule] });
        fireEvent.click(screen.getByRole("link", { name: "Equipment" }));
        expect(await screen.findByRole("heading", { name: "Equipment" })).toBeInTheDocument();
        expect(await screen.findByText("No equipment yet")).toBeInTheDocument();
    });

    it("shows the empty state and add form choices", async () => {
        request.mockResolvedValue([]);
        renderApp("/equipment", { modules: [equipmentModule] });
        expect(await screen.findByText("No equipment yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Tag")).toBeInTheDocument();
        expect(screen.getByLabelText("Model")).toBeInTheDocument();
        for (const kind of ["Laptop", "Phone", "Monitor", "Other"]) expect(screen.getByRole("radio", { name: kind })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Laptop" })).toBeChecked();
        expect(screen.getByRole("button", { name: "Add item" })).toBeInTheDocument();
    });

    it("shows equipment and cupboard fallback holders", async () => {
        request.mockResolvedValue([item, { ...item, id: 2, tag: "PHN-002", kind: "Phone", holder: "Mira Sen" }]);
        renderApp("/equipment", { modules: [equipmentModule] });
        const table = await screen.findByRole("table");
        expect(within(table).getByRole("link", { name: "LAP-001" })).toBeInTheDocument();
        expect(within(table).getAllByText("ThinkPad T14")).toHaveLength(2);
        expect(within(table).getByText("In the cupboard")).toBeInTheDocument();
        expect(within(table).getByText("Mira Sen")).toBeInTheDocument();
    });

    it("creates equipment and reloads the list", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(item).mockResolvedValueOnce([item]);
        renderApp("/equipment", { modules: [equipmentModule] });
        await screen.findByText("No equipment yet");
        fireEvent.change(screen.getByLabelText("Tag"), { target: { value: item.tag } });
        fireEvent.change(screen.getByLabelText("Model"), { target: { value: item.model } });
        fireEvent.click(screen.getByRole("button", { name: "Add item" }));
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/equipment", { tag: item.tag, kind: "laptop", model: item.model });
        expect(await screen.findByText(item.tag)).toBeInTheDocument();
        expect(await screen.findByText("In the cupboard")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(3, "GET", "/equipment");
    });

    it("shows duplicate-tag errors and retains entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Tag already used"));
        renderApp("/equipment", { modules: [equipmentModule] });
        await screen.findByText("No equipment yet");
        fireEvent.change(screen.getByLabelText("Tag"), { target: { value: item.tag } });
        fireEvent.change(screen.getByLabelText("Model"), { target: { value: item.model } });
        fireEvent.click(screen.getByRole("button", { name: "Add item" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Tag already used");
        expect(screen.getByLabelText("Tag")).toHaveValue(item.tag);
        expect(screen.getByLabelText("Model")).toHaveValue(item.model);
    });

    it("loads an item and history, then hands out and takes back equipment", async () => {
        request.mockResolvedValueOnce(item).mockResolvedValueOnce([])
            .mockResolvedValueOnce({ ...item, holder: "Dev Shah" })
            .mockResolvedValueOnce({ ...item, holder: "Dev Shah" }).mockResolvedValueOnce([ { person: "Dev Shah", fromDate: "2027-01-04", toDate: null } ])
            .mockResolvedValueOnce({ ...item, holder: null })
            .mockResolvedValueOnce({ ...item, holder: null }).mockResolvedValueOnce([ { person: "Dev Shah", fromDate: "2027-01-04", toDate: "2027-01-20" } ]);
        renderApp("/equipment/1", { modules: [equipmentModule] });
        expect(await screen.findByRole("heading", { name: item.tag })).toBeInTheDocument();
        expect(screen.getByText("In the cupboard")).toBeInTheDocument();
        expect(screen.getByText("Nobody had this yet")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: "Dev Shah" } });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Hand out" }));
        expect(await screen.findByText("With Dev Shah")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-20" } });
        fireEvent.click(screen.getByRole("button", { name: "Take back" }));
        expect(await screen.findByText("In the cupboard")).toBeInTheDocument();
        expect(await screen.findByText("Dev Shah, 2027-01-04 to 2027-01-20")).toBeInTheDocument();
    });

    it("shows multiple history intervals latest first", async () => {
        const firstOut = { ...item, holder: "Dev Shah" };
        const firstBack = { ...item, holder: null };
        const secondOut = { ...item, holder: "Ari Patel" };
        request.mockResolvedValueOnce(item).mockResolvedValueOnce([])
            .mockResolvedValueOnce(firstOut).mockResolvedValueOnce(firstOut)
            .mockResolvedValueOnce([{ person: "Dev Shah", fromDate: "2027-01-04", toDate: null }])
            .mockResolvedValueOnce(firstBack).mockResolvedValueOnce(firstBack)
            .mockResolvedValueOnce([{ person: "Dev Shah", fromDate: "2027-01-04", toDate: "2027-01-20" }])
            .mockResolvedValueOnce(secondOut).mockResolvedValueOnce(secondOut)
            .mockResolvedValueOnce([
                { person: "Dev Shah", fromDate: "2027-01-04", toDate: "2027-01-20" },
                { person: "Ari Patel", fromDate: "2027-01-21", toDate: null },
            ])
            .mockResolvedValueOnce(firstBack).mockResolvedValueOnce(firstBack)
            .mockResolvedValueOnce([
                { person: "Dev Shah", fromDate: "2027-01-04", toDate: "2027-01-20" },
                { person: "Ari Patel", fromDate: "2027-01-21", toDate: "2027-01-22" },
            ]);
        renderApp("/equipment/1", { modules: [equipmentModule] });
        await screen.findByText("Nobody had this yet");
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: "Dev Shah" } });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Hand out" }));
        await screen.findByText("With Dev Shah");
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-20" } });
        fireEvent.click(screen.getByRole("button", { name: "Take back" }));
        await screen.findByText("In the cupboard");
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: "Ari Patel" } });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-21" } });
        fireEvent.click(screen.getByRole("button", { name: "Hand out" }));
        await screen.findByText("With Ari Patel");
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-22" } });
        fireEvent.click(screen.getByRole("button", { name: "Take back" }));
        expect(await screen.findByText("Ari Patel, 2027-01-21 to 2027-01-22")).toBeInTheDocument();
        const rows = screen.getAllByRole("row");
        expect(within(rows[1]).getByText("Ari Patel, 2027-01-21 to 2027-01-22")).toBeInTheDocument();
        expect(within(rows[2]).getByText("Dev Shah, 2027-01-04 to 2027-01-20")).toBeInTheDocument();
    });

    it("requires a person and retains values after a rejected hand-out", async () => {
        request.mockResolvedValueOnce(item).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("hand-out failed"));
        renderApp("/equipment/1", { modules: [equipmentModule] });
        await screen.findByRole("heading", { name: item.tag });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Hand out" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("person is required");
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: "Dev Shah" } });
        fireEvent.click(screen.getByRole("button", { name: "Hand out" }));
        expect(await screen.findByText("hand-out failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Person")).toHaveValue("Dev Shah");
        expect(screen.getByLabelText("Date")).toHaveValue("2027-01-04");
    });

    it("shows a rejected detail-page request and retains entered form values", async () => {
        request.mockResolvedValueOnce(item).mockResolvedValueOnce([])
            .mockResolvedValueOnce({ ...item, holder: "Dev Shah" })
            .mockResolvedValueOnce({ ...item, holder: "Dev Shah" })
            .mockResolvedValueOnce([{ person: "Dev Shah", fromDate: "2027-01-04", toDate: null }])
            .mockRejectedValueOnce(new Error("date must not be before the hand-out"));
        renderApp("/equipment/1", { modules: [equipmentModule] });
        await screen.findByRole("heading", { name: item.tag });
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: "Dev Shah" } });
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Hand out" }));
        expect(await screen.findByText("With Dev Shah")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-03" } });
        fireEvent.click(screen.getByRole("button", { name: "Take back" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("date must not be before the hand-out");
        expect(screen.getByLabelText("Date")).toHaveValue("2027-01-03");
    });

    it("shows rejected item and history requests", async () => {
        request.mockRejectedValueOnce(new Error("item failed")).mockRejectedValueOnce(new Error("history failed"));
        renderApp("/equipment/1", { modules: [equipmentModule] });
        expect(await screen.findByText("item failed")).toBeInTheDocument();
        expect(await screen.findByText("history failed")).toBeInTheDocument();
    });

    it("retains take-back values when the request is rejected", async () => {
        request.mockResolvedValueOnce({ ...item, holder: "Dev Shah" }).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("take-back failed"));
        renderApp("/equipment/1", { modules: [equipmentModule] });
        await screen.findByText("With Dev Shah");
        fireEvent.change(screen.getByLabelText("Date"), { target: { value: "2027-01-20" } });
        fireEvent.click(screen.getByRole("button", { name: "Take back" }));
        expect(await screen.findByText("take-back failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Date")).toHaveValue("2027-01-20");
    });

    it("shows a rejected list request", async () => {
        request.mockRejectedValueOnce(new Error("equipment load failed"));
        renderApp("/equipment", { modules: [equipmentModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("equipment load failed");
    });

    it("shows a rejected create request and retains entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("equipment create failed"));
        renderApp("/equipment", { modules: [equipmentModule] });
        await screen.findByText("No equipment yet");
        fireEvent.change(screen.getByLabelText("Tag"), { target: { value: item.tag } });
        fireEvent.change(screen.getByLabelText("Model"), { target: { value: item.model } });
        fireEvent.click(screen.getByRole("button", { name: "Add item" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("equipment create failed");
        expect(screen.getByLabelText("Tag")).toHaveValue(item.tag);
        expect(screen.getByLabelText("Model")).toHaveValue(item.model);
    });
});
