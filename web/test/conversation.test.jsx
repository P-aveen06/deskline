import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import conversationModule from "../src/modules/conversation/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const ticket = { id: 1, subject: "Reply", requester: "Requester", openedOn: "2027-01-04" };
const reply = (text, author = "agent") => ({ id: text, ticketId: 1, text, author });
beforeEach(() => request.mockReset());

describe("Conversations module", () => {
    it("exports the order-15 menu entry and both routes", () => {
        expect(conversationModule.menu).toEqual({ label: "Conversations", to: "/conversations", order: 15 });
        expect(conversationModule.routes.map(({ path }) => path)).toEqual(["/conversations", "/conversations/:id"]);
    });

    it("shows empty and populated ticket lists with conversation links", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/conversations", { modules: [conversationModule] });
        expect(await screen.findByText("No tickets yet")).toBeInTheDocument();
        request.mockResolvedValueOnce([ticket, { ...ticket, id: 2, subject: "Other" }]);
        const populatedView = renderApp("/conversations", { modules: [conversationModule] });
        expect(await screen.findByRole("link", { name: "Reply" })).toHaveAttribute("href", "/conversations/1");
        expect(screen.getByRole("link", { name: "Other" })).toHaveAttribute("href", "/conversations/2");
        populatedView.unmount();
    });

    it("shows ticket subject, empty state, and agent-default reply controls", async () => {
        request.mockResolvedValueOnce(ticket).mockResolvedValueOnce([]);
        renderApp("/conversations/1", { modules: [conversationModule] });
        expect(await screen.findByRole("heading", { name: "Reply" })).toBeInTheDocument();
        expect(await screen.findByText("Nothing said yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Reply")).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "As agent" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "As requester" })).not.toBeChecked();
        expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    });

    it("submits both authors, reloads replies oldest first, and resets after success", async () => {
        request.mockResolvedValueOnce(ticket).mockResolvedValueOnce([])
            .mockResolvedValueOnce(reply("First"))
            .mockResolvedValueOnce([reply("First")])
            .mockResolvedValueOnce(reply("Second", "requester"))
            .mockResolvedValueOnce([reply("Second", "requester"), reply("First")]);
        renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByText("Nothing said yet");
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "First" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("First — agent")).toBeInTheDocument();
        expect(screen.getByLabelText("Reply")).toHaveValue("");
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "Second" } });
        fireEvent.click(screen.getByRole("radio", { name: "As requester" }));
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        const table = await screen.findByRole("table");
        await waitFor(() => expect(within(table).getByText("Second — requester")).toBeInTheDocument());
        expect([...within(table).getAllByRole("row").slice(1)].map((row) => row.textContent)).toEqual(["First — agent", "Second — requester"]);
        expect(request).toHaveBeenCalledWith("POST", "/tickets/1/replies", { text: "First", author: "agent" });
        expect(request).toHaveBeenCalledWith("POST", "/tickets/1/replies", { text: "Second", author: "requester" });
        expect(request).toHaveBeenCalledWith("GET", "/tickets/1/replies");
    });

    it("persists successful replies across reloads in oldest-first order", async () => {
        const savedReplies = [];
        request.mockImplementation(async (method, path, body) => {
            if (method === "POST") {
                const saved = reply(body.text, body.author);
                saved.id = savedReplies.length + 1;
                savedReplies.push(saved);
                return saved;
            }
            if (path === "/tickets/1") return ticket;
            if (path === "/tickets/1/replies") return [...savedReplies].reverse();
            return [];
        });
        const view = renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByText("Nothing said yet");
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "First" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("First — agent")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "Second" } });
        fireEvent.click(screen.getByRole("radio", { name: "As requester" }));
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("Second — requester")).toBeInTheDocument();
        view.unmount();

        renderApp("/conversations/1", { modules: [conversationModule] });
        const table = await screen.findByRole("table");
        await waitFor(() => expect(within(table).getByText("Second — requester")).toBeInTheDocument());
        expect([...within(table).getAllByRole("row").slice(1)].map((row) => row.textContent)).toEqual([
            "First — agent",
            "Second — requester",
        ]);
    });

    it("orders non-numeric reply IDs oldest first after sending and reload", async () => {
        const savedReplies = [];
        request.mockImplementation(async (method, path, body) => {
            if (method === "POST") {
                const id = savedReplies.length === 0 ? "z-first" : "a-second";
                const saved = { ...reply(body.text, body.author), id };
                savedReplies.unshift(saved);
                return saved;
            }
            if (path === "/tickets/1") return ticket;
            if (path === "/tickets/1/replies") return [...savedReplies];
            return [];
        });
        const view = renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByText("Nothing said yet");
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "First" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("First — agent")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "Second" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        const table = await screen.findByRole("table");
        await waitFor(() => expect(within(table).getByText("Second — agent")).toBeInTheDocument());
        expect([...within(table).getAllByRole("row").slice(1)].map((row) => row.textContent)).toEqual([
            "First — agent",
            "Second — agent",
        ]);
        view.unmount();
        renderApp("/conversations/1", { modules: [conversationModule] });
        const reloadedTable = await screen.findByRole("table");
        await waitFor(() => expect(within(reloadedTable).getByText("Second — agent")).toBeInTheDocument());
        expect([...within(reloadedTable).getAllByRole("row").slice(1)].map((row) => row.textContent)).toEqual([
            "First — agent",
            "Second — agent",
        ]);
    });

    it("shows empty-text validation from API", async () => {
        request.mockResolvedValueOnce(ticket).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("text is required"));
        renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByText("Nothing said yet");
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("text is required", { selector: '[role="alert"]' })).toBeInTheDocument();
    });

    it("shows rejected reply errors and retains the typed reply", async () => {
        request.mockResolvedValueOnce(ticket).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("reply failed"));
        renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByText("Nothing said yet");
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "Keep this" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("reply failed", { selector: '[role="alert"]' })).toBeInTheDocument();
        expect(screen.getByLabelText("Reply")).toHaveValue("Keep this");
    });

    it.each([
        ["ticket list", "/conversations", [new Error("list failed")], "list failed"],
        ["ticket detail", "/conversations/1", [new Error("detail failed"), []], "detail failed"],
        ["reply list", "/conversations/1", [ticket, new Error("replies failed")], "replies failed"],
    ])("shows rejected %s request errors", async (_kind, path, results, message) => {
        for (const result of results) result instanceof Error ? request.mockRejectedValueOnce(result) : request.mockResolvedValueOnce(result);
        renderApp(path, { modules: [conversationModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent(message);
    });
});
