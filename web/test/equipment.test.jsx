import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import equipmentModule from "../src/modules/equipment/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const laptop = { id: 1, tag: "LAP-001", model: "ThinkPad T14", kind: "Laptop", holder: null };

beforeEach(() => request.mockReset());

describe("Equipment module", () => {
    it("exports an order-90 menu entry and opens the empty page from the menu", async () => {
        expect(equipmentModule.menu).toEqual({ label: "Equipment", to: "/equipment", order: 90 });
        expect(equipmentModule.routes.map(({ path }) => path)).toEqual(["/equipment"]);
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [equipmentModule] });
        fireEvent.click(screen.getByRole("link", { name: "Equipment" }));
        expect(await screen.findByRole("heading", { name: "Equipment" })).toBeInTheDocument();
        expect(screen.getByText("No equipment yet")).toBeInTheDocument();
    });

    it("shows fields, all kind choices, the Laptop default, and Add item", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/equipment", { modules: [equipmentModule] });
        expect(await screen.findByText("No equipment yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Tag")).toBeInTheDocument();
        expect(screen.getByLabelText("Model")).toBeInTheDocument();
        for (const kind of ["Laptop", "Phone", "Monitor", "Other"]) expect(screen.getByRole("radio", { name: kind })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Laptop" })).toBeChecked();
        expect(screen.getByRole("button", { name: "Add item" })).toBeInTheDocument();
    });

    it("creates an item, reloads the list, and retains it after remount", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(laptop).mockResolvedValueOnce([laptop]);
        const view = renderApp("/equipment", { modules: [equipmentModule] });
        await screen.findByText("No equipment yet");
        fireEvent.change(screen.getByLabelText("Tag"), { target: { value: laptop.tag } });
        fireEvent.change(screen.getByLabelText("Model"), { target: { value: laptop.model } });
        fireEvent.click(screen.getByRole("button", { name: "Add item" }));
        const table = await screen.findByRole("table");
        expect(within(table).getByText(laptop.tag)).toBeInTheDocument();
        expect(within(table).getByText(laptop.model)).toBeInTheDocument();
        expect(within(table).getByText("In the cupboard")).toBeInTheDocument();
        await waitFor(() => expect(request).toHaveBeenNthCalledWith(3, "GET", "/equipment"));
        expect(request).toHaveBeenNthCalledWith(1, "GET", "/equipment");
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/equipment", { tag: laptop.tag, model: laptop.model, kind: "Laptop" });
        expect(request).toHaveBeenCalledTimes(3);
        view.unmount();
        request.mockResolvedValueOnce([laptop]);
        renderApp("/equipment", { modules: [equipmentModule] });
        expect(await screen.findByText(laptop.tag)).toBeInTheDocument();
        expect(screen.getByText(laptop.model)).toBeInTheDocument();
        expect(screen.getByText("In the cupboard")).toBeInTheDocument();
    });

    it("submits each selected kind", async () => {
        for (const kind of ["Phone", "Monitor", "Other", "Laptop"]) {
            request.mockReset().mockResolvedValueOnce([]).mockResolvedValueOnce({ ...laptop, kind }).mockResolvedValueOnce([{ ...laptop, kind }]);
            const view = renderApp("/equipment", { modules: [equipmentModule] });
            await screen.findByText("No equipment yet");
            fireEvent.click(screen.getByRole("radio", { name: kind }));
            fireEvent.change(screen.getByLabelText("Tag"), { target: { value: laptop.tag } });
            fireEvent.change(screen.getByLabelText("Model"), { target: { value: laptop.model } });
            fireEvent.click(screen.getByRole("button", { name: "Add item" }));
            await waitFor(() => expect(request).toHaveBeenNthCalledWith(3, "GET", "/equipment"));
            expect(request).toHaveBeenNthCalledWith(1, "GET", "/equipment");
            expect(request).toHaveBeenNthCalledWith(2, "POST", "/equipment", { tag: laptop.tag, model: laptop.model, kind });
            expect(request).toHaveBeenCalledTimes(3);
            view.unmount();
        }
    });

    it("shows duplicate-tag errors and retains entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Tag already used")).mockRejectedValueOnce(new Error("Tag already used"));
        renderApp("/equipment", { modules: [equipmentModule] });
        await screen.findByText("No equipment yet");
        fireEvent.change(screen.getByLabelText("Tag"), { target: { value: laptop.tag } });
        fireEvent.change(screen.getByLabelText("Model"), { target: { value: laptop.model } });
        fireEvent.click(screen.getByRole("button", { name: "Add item" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Tag already used");
        expect(screen.getByLabelText("Tag")).toHaveValue(laptop.tag);
        expect(screen.getByLabelText("Model")).toHaveValue(laptop.model);
        fireEvent.click(screen.getByRole("button", { name: "Add item" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Tag already used");
        expect(screen.getByLabelText("Tag")).toHaveValue(laptop.tag);
        expect(screen.getByLabelText("Model")).toHaveValue(laptop.model);
        expect(request).toHaveBeenCalledTimes(3);
        expect(request).toHaveBeenNthCalledWith(1, "GET", "/equipment");
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/equipment", { tag: laptop.tag, model: laptop.model, kind: "Laptop" });
        expect(request).toHaveBeenNthCalledWith(3, "POST", "/equipment", { tag: laptop.tag, model: laptop.model, kind: "Laptop" });
    });

    it("shows a rejected submit request and retains entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("equipment save failed"));
        renderApp("/equipment", { modules: [equipmentModule] });
        await screen.findByText("No equipment yet");
        fireEvent.change(screen.getByLabelText("Tag"), { target: { value: laptop.tag } });
        fireEvent.change(screen.getByLabelText("Model"), { target: { value: laptop.model } });
        fireEvent.click(screen.getByRole("button", { name: "Add item" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("equipment save failed");
        expect(screen.getByLabelText("Tag")).toHaveValue(laptop.tag);
        expect(screen.getByLabelText("Model")).toHaveValue(laptop.model);
        expect(request).toHaveBeenCalledTimes(2);
        expect(request).toHaveBeenNthCalledWith(1, "GET", "/equipment");
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/equipment", { tag: laptop.tag, model: laptop.model, kind: "Laptop" });
    });

    it("shows rejected list requests", async () => {
        request.mockRejectedValueOnce(new Error("equipment load failed"));
        renderApp("/equipment", { modules: [equipmentModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("equipment load failed");
        expect(request).toHaveBeenCalledTimes(1);
        expect(request).toHaveBeenCalledWith("GET", "/equipment");
    });
});
