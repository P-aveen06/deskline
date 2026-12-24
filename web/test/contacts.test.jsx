import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import contactsModule from "../src/modules/contacts/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const dev = { id: 1, name: "Dev Shah", email: "dev@example.com", company: "Northwind", phone: "555-0101" };
const mara = { id: 2, name: "Mara Lin", email: "mara.lin@example.com", company: "Harbor Point", phone: "555-0102" };

beforeEach(() => request.mockReset());

describe("Contacts module", () => {
    it("exports the ordered menu and route and opens from the menu", async () => {
        expect(contactsModule.menu).toEqual({ label: "Contacts", to: "/contacts", order: 80 });
        expect(contactsModule.routes.map(({ path }) => path)).toEqual(["/contacts", "/contacts/:id"]);
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [contactsModule] });
        fireEvent.click(screen.getByRole("link", { name: "Contacts" }));
        expect(await screen.findByRole("heading", { name: "Contacts" })).toBeInTheDocument();
        expect(screen.getByText("No contacts yet")).toBeInTheDocument();
    });

    it("shows the empty state and all contact fields", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/contacts", { modules: [contactsModule] });
        expect(await screen.findByText("No contacts yet")).toBeInTheDocument();
        for (const label of ["Contact name", "Email", "Company", "Phone", "Find a person"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add contact" })).toBeInTheDocument();
    });

    it("creates a contact and reloads persisted results", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(dev).mockResolvedValueOnce([dev]);
        renderApp("/contacts", { modules: [contactsModule] });
        await screen.findByText("No contacts yet");
        for (const [label, value] of [["Contact name", dev.name], ["Email", dev.email], ["Company", dev.company], ["Phone", dev.phone]]) {
            fireEvent.change(screen.getByLabelText(label), { target: { value } });
        }
        fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
        const table = await screen.findByRole("table");
        expect(within(table).getByText(dev.name)).toBeInTheDocument();
        expect(within(table).getByText(dev.email)).toBeInTheDocument();
        expect(within(table).getByText(dev.company)).toBeInTheDocument();
        await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/contacts"));
    });

    it("opens contact details, saves edits while retaining values, and deletes the contact", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce({ ...dev, id: 7 }).mockResolvedValueOnce([{ ...dev, id: 7 }]).mockResolvedValueOnce({ ...dev, id: 7 }).mockResolvedValueOnce({ ...dev, company: "Contoso" }).mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        renderApp("/contacts", { modules: [contactsModule] });
        await screen.findByText("No contacts yet");
        for (const [label, value] of [["Contact name", dev.name], ["Email", dev.email], ["Company", dev.company], ["Phone", dev.phone]]) fireEvent.change(screen.getByLabelText(label), { target: { value } });
        fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
        const link = await screen.findByRole("link", { name: dev.name });
        expect(link).toHaveAttribute("href", "/contacts/7");
        fireEvent.click(link);
        expect(await screen.findByRole("heading", { name: dev.name })).toBeInTheDocument();
        expect(screen.getByLabelText("Contact name")).toHaveValue(dev.name);
        expect(screen.getByLabelText("Email")).toHaveValue(dev.email);
        expect(screen.getByLabelText("Company")).toHaveValue(dev.company);
        expect(screen.getByLabelText("Phone")).toHaveValue(dev.phone);
        fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "Dev Shah Jr" } });
        fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Contoso" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        expect(screen.getByLabelText("Company")).toHaveValue("Contoso");
        expect(request).toHaveBeenCalledWith("PATCH", "/contacts/7", { name: "Dev Shah Jr", email: dev.email, company: "Contoso", phone: dev.phone });
        fireEvent.click(screen.getByRole("button", { name: "Delete contact" }));
        expect(await screen.findByRole("heading", { name: "Contacts" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: dev.name })).not.toBeInTheDocument();
    });

    it("shows rejected detail load, save, and delete requests and retains form values", async () => {
        request.mockRejectedValueOnce(new Error("detail load failed"));
        const failedLoad = renderApp("/contacts/7", { modules: [contactsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("detail load failed");
        failedLoad.unmount();

        request.mockReset().mockResolvedValueOnce(dev).mockRejectedValueOnce(new Error("update failed")).mockRejectedValueOnce(new Error("delete failed"));
        renderApp("/contacts/1", { modules: [contactsModule] });
        await screen.findByLabelText("Company");
        fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Contoso" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("update failed");
        expect(screen.getByLabelText("Company")).toHaveValue("Contoso");
        fireEvent.click(screen.getByRole("button", { name: "Delete contact" }));
        expect(await screen.findByText("delete failed")).toBeInTheDocument();
    });

    it("shows the required-name API error and retains an empty value, then saves a nonempty name", async () => {
        request.mockResolvedValueOnce(dev).mockRejectedValueOnce(new Error("name is required")).mockResolvedValueOnce({ ...dev, name: "Dev Shah Jr" });
        renderApp("/contacts/1", { modules: [contactsModule] });
        await screen.findByLabelText("Contact name");
        fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("name is required");
        expect(screen.getByLabelText("Contact name")).toHaveValue("");
        fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: "Dev Shah Jr" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
    });

    it("reloads the detail page with the persisted company value", async () => {
        request.mockResolvedValueOnce(dev).mockResolvedValueOnce({ ...dev, company: "Contoso" }).mockResolvedValueOnce({ ...dev, company: "Contoso" });
        const view = renderApp("/contacts/1", { modules: [contactsModule] });
        await screen.findByLabelText("Company");
        fireEvent.change(screen.getByLabelText("Company"), { target: { value: "Contoso" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        view.unmount();
        renderApp("/contacts/1", { modules: [contactsModule] });
        await waitFor(() => {
            expect(screen.getByLabelText("Contact name")).toHaveValue(dev.name);
            expect(screen.getByLabelText("Email")).toHaveValue(dev.email);
            expect(screen.getByLabelText("Company")).toHaveValue("Contoso");
            expect(screen.getByLabelText("Phone")).toHaveValue(dev.phone);
        });
    });

    it("retains an entered email after a rejected detail update", async () => {
        request.mockResolvedValueOnce(dev).mockRejectedValueOnce(new Error("Email already used")).mockRejectedValueOnce(new Error("Email already used"));
        renderApp("/contacts/1", { modules: [contactsModule] });
        await screen.findByLabelText("Email");
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: "other@example.com" } });
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Email already used");
        expect(screen.getByLabelText("Email")).toHaveValue("other@example.com");
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Email already used");
        expect(screen.getByLabelText("Email")).toHaveValue("other@example.com");
    });

    it("filters by name, email, and company and shows no-match state", async () => {
        request.mockResolvedValueOnce([dev, mara]);
        renderApp("/contacts", { modules: [contactsModule] });
        await screen.findByText(dev.name);
        const filter = screen.getByLabelText("Find a person");
        fireEvent.change(filter, { target: { value: "Dev Shah" } });
        expect(screen.getByText(dev.name)).toBeInTheDocument();
        expect(screen.queryByText(mara.name)).not.toBeInTheDocument();
        fireEvent.change(filter, { target: { value: mara.email } });
        expect(screen.getByText(mara.name)).toBeInTheDocument();
        expect(screen.queryByText(dev.name)).not.toBeInTheDocument();
        fireEvent.change(filter, { target: { value: "Northwind" } });
        expect(screen.getByText(dev.name)).toBeInTheDocument();
        expect(screen.queryByText(mara.name)).not.toBeInTheDocument();
        fireEvent.change(filter, { target: { value: "Nobody matches this" } });
        expect(screen.getByText("Nobody found")).toBeInTheDocument();
    });

    it("groups contacts by company", async () => {
        const sameCompany = { ...mara, id: 3, name: "Ari Bell", company: dev.company };
        request.mockResolvedValueOnce([mara, sameCompany, dev]);
        renderApp("/contacts", { modules: [contactsModule] });
        const rows = within(await screen.findByRole("table")).getAllByRole("row");
        expect(rows).toHaveLength(4);
        expect(within(rows[1]).getByText("Mara Lin")).toBeInTheDocument();
        expect(within(rows[1]).getByText("Harbor Point")).toBeInTheDocument();
        expect(within(rows[2]).getByText("Ari Bell")).toBeInTheDocument();
        expect(within(rows[2]).getByText(dev.company)).toBeInTheDocument();
        expect(within(rows[3]).getByText(dev.name)).toBeInTheDocument();
        expect(within(rows[3]).getByText(dev.company)).toBeInTheDocument();
    });

    it("shows duplicate-email errors and retains all entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Email already used"));
        renderApp("/contacts", { modules: [contactsModule] });
        await screen.findByText("No contacts yet");
        for (const [label, value] of [["Contact name", "Ari Bell"], ["Email", dev.email], ["Company", "Harbor Point"], ["Phone", "555-0103"]]) {
            fireEvent.change(screen.getByLabelText(label), { target: { value } });
        }
        fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Email already used");
        expect(screen.getByLabelText("Contact name")).toHaveValue("Ari Bell");
        expect(screen.getByLabelText("Email")).toHaveValue(dev.email);
        expect(screen.getByLabelText("Company")).toHaveValue("Harbor Point");
        expect(screen.getByLabelText("Phone")).toHaveValue("555-0103");
    });

    it("shows rejected create and list requests", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("contact create failed"));
        const firstRender = renderApp("/contacts", { modules: [contactsModule] });
        await screen.findByText("No contacts yet");
        fireEvent.change(screen.getByLabelText("Contact name"), { target: { value: dev.name } });
        fireEvent.change(screen.getByLabelText("Email"), { target: { value: dev.email } });
        fireEvent.change(screen.getByLabelText("Company"), { target: { value: dev.company } });
        fireEvent.change(screen.getByLabelText("Phone"), { target: { value: dev.phone } });
        fireEvent.click(screen.getByRole("button", { name: "Add contact" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("contact create failed");
        expect(screen.getByLabelText("Contact name")).toHaveValue(dev.name);
        expect(screen.getByLabelText("Phone")).toHaveValue(dev.phone);

        firstRender.unmount();
        request.mockReset().mockRejectedValueOnce(new Error("contacts load failed")).mockResolvedValue([]);
        renderApp("/contacts", { modules: [contactsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("contacts load failed");
    });
});
