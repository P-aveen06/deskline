import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import tagsModule from "../src/modules/tags/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = { id: 4, subject: "Printer offline", requester: "Nora Vale", openedOn: "2026-06-02", status: "open", priority: "normal" };
const emptyTags = [];
function loadLists(tags = emptyTags, tickets = [ticket]) {
    request.mockResolvedValueOnce(tags).mockResolvedValueOnce(tickets);
}

beforeEach(() => request.mockReset());

describe("Tags module", () => {
    it("exports the ordered menu and route", () => {
        expect(tagsModule.menu).toEqual({ label: "Tags", to: "/tags", order: 35 });
        expect(tagsModule.routes.map(({ path }) => path)).toEqual(["/tags"]);
    });

    it("shows the empty tags state and both fields", async () => {
        loadLists();
        renderApp("/tags", { modules: [tagsModule] });
        expect(await screen.findByText("No tags yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Ticket")).toBeInTheDocument();
        expect(screen.getByLabelText("Tags")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save tags" })).toBeInTheDocument();
    });

    it("shows populated tag counts", async () => {
        loadLists([{ name: "printer", ticketCount: 2 }, { name: "floor 2", ticketCount: 1 }]);
        renderApp("/tags", { modules: [tagsModule] });
        expect(await screen.findByRole("button", { name: "printer (2)" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "floor 2 (1)" })).toBeInTheDocument();
    });

    it("suggests ticket subjects and saves comma-separated tags for an exact match", async () => {
        loadLists();
        request.mockResolvedValueOnce({ ticketId: ticket.id, tags: ["floor 2", "printer"] })
            .mockResolvedValueOnce([{ name: "printer", ticketCount: 1 }, { name: "floor 2", ticketCount: 1 }]);
        renderApp("/tags", { modules: [tagsModule] });
        const input = await screen.findByLabelText("Ticket");
        expect(input).toHaveAttribute("list");
        expect(document.querySelector(`option[value="${ticket.subject}"]`)).toBeInTheDocument();
        fireEvent.change(input, { target: { value: ticket.subject } });
        fireEvent.change(screen.getByLabelText("Tags"), { target: { value: "printer, floor 2" } });
        fireEvent.click(screen.getByRole("button", { name: "Save tags" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("PUT", "/tickets/4/tags", { tags: ["printer", "floor 2"] }));
        expect(await screen.findByRole("button", { name: "printer (1)" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "floor 2 (1)" })).toBeInTheDocument();
    });

    it("loads a tag's ticket subjects as links", async () => {
        loadLists([{ name: "printer", ticketCount: 1 }]);
        request.mockResolvedValueOnce([ticket]);
        renderApp("/tags", { modules: [tagsModule] });
        fireEvent.click(await screen.findByRole("button", { name: "printer (1)" }));
        expect(await screen.findByRole("link", { name: ticket.subject })).toHaveAttribute("href", "/tickets/4");
        expect(request).toHaveBeenCalledWith("GET", "/tags/printer/tickets");
    });

    it("reports an unmatched ticket subject", async () => {
        loadLists();
        renderApp("/tags", { modules: [tagsModule] });
        fireEvent.change(await screen.findByLabelText("Ticket"), { target: { value: "Missing incident" } });
        fireEvent.change(screen.getByLabelText("Tags"), { target: { value: "printer" } });
        fireEvent.click(screen.getByRole("button", { name: "Save tags" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("No ticket with that subject");
    });

    it("shows rejected save errors and retains entered values", async () => {
        loadLists();
        request.mockRejectedValueOnce(new Error("Use at most 5 tags"));
        renderApp("/tags", { modules: [tagsModule] });
        fireEvent.change(await screen.findByLabelText("Ticket"), { target: { value: ticket.subject } });
        fireEvent.change(screen.getByLabelText("Tags"), { target: { value: "one, two, three, four, five, six" } });
        fireEvent.click(screen.getByRole("button", { name: "Save tags" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Use at most 5 tags");
        expect(screen.getByLabelText("Ticket")).toHaveValue(ticket.subject);
        expect(screen.getByLabelText("Tags")).toHaveValue("one, two, three, four, five, six");
    });

    it("handles rejected tag and ticket list requests", async () => {
        request.mockRejectedValueOnce(new Error("tag list failed")).mockRejectedValueOnce(new Error("ticket list failed"));
        renderApp("/tags", { modules: [tagsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("tag list failed");
        await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/tickets"));
    });

    it("handles a rejected tag-ticket request", async () => {
        loadLists([{ name: "printer", ticketCount: 1 }]);
        request.mockRejectedValueOnce(new Error("tag tickets failed"));
        renderApp("/tags", { modules: [tagsModule] });
        fireEvent.click(await screen.findByRole("button", { name: "printer (1)" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("tag tickets failed");
    });
});
