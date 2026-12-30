import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import conversationModule from "../src/modules/conversation/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = { id: 1, subject: "Printer offline", requester: "Dev", openedOn: "2027-01-04", priority: "normal", description: "", status: "open" };
const details = { ticket, conversation: [] };
beforeEach(() => request.mockReset());

describe("Conversations module", () => {
    it("exports menu metadata and both routes", () => {
        expect(conversationModule.menu).toEqual({ label: "Conversations", to: "/conversations", order: 15 });
        expect(conversationModule.routes.map(({ path }) => path)).toEqual(["/conversations", "/conversations/:id"]);
    });

    it("shows the Conversations heading and empty ticket list", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/conversations", { modules: [conversationModule] });
        expect(await screen.findByRole("heading", { name: "Conversations" })).toBeInTheDocument();
        expect(screen.getByText("No tickets yet")).toBeInTheDocument();
    });

    it("links each subject to its conversation", async () => {
        request.mockResolvedValueOnce([ticket, { ...ticket, id: 2, subject: "Scanner" }]);
        renderApp("/conversations", { modules: [conversationModule] });
        expect(await screen.findByRole("link", { name: ticket.subject })).toHaveAttribute("href", "/conversations/1");
        expect(screen.getByRole("link", { name: "Scanner" })).toHaveAttribute("href", "/conversations/2");
    });

    it("shows ticket title, empty state, controls, and default author", async () => {
        request.mockResolvedValueOnce(details);
        renderApp("/conversations/1", { modules: [conversationModule] });
        expect(await screen.findByRole("heading", { name: ticket.subject })).toBeInTheDocument();
        expect(screen.getByText("Nothing said yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Reply")).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "As agent" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "As requester" })).not.toBeChecked();
        expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    });

    it("submits replies, persists them after reload, and shows replies oldest first", async () => {
        let conversation = [
            { id: 2, kind: "reply", author: "requester", text: "Newer" },
            { id: 3, kind: "note", author: "system", text: "Hidden note" },
            { id: 1, kind: "reply", author: "agent", text: "Older" },
        ];
        request.mockImplementation((method, path, body) => {
            if (method === "GET" && path === "/tickets/1/details") return Promise.resolve({ ticket, conversation });
            if (method === "POST" && path === "/tickets/1/replies") {
                conversation = [{ id: 4, kind: "reply", author: body.author, text: body.text }, ...conversation];
                return Promise.resolve({});
            }
            return Promise.resolve({});
        });
        const view = renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByRole("heading", { name: ticket.subject });
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "Newest reply" } });
        fireEvent.click(screen.getByRole("radio", { name: "As requester" }));
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("Older — agent")).toBeInTheDocument();
        expect(await screen.findByText("Newer — requester")).toBeInTheDocument();
        expect(await screen.findByText("Newest reply — requester")).toBeInTheDocument();
        expect(screen.getAllByText(/—/).map((element) => element.textContent)).toEqual(["Older — agent", "Newer — requester", "Newest reply — requester"]);
        expect(screen.queryByText("Hidden note — system")).not.toBeInTheDocument();
        expect(screen.getByLabelText("Reply")).toHaveValue("");
        expect(request).toHaveBeenCalledWith("POST", "/tickets/1/replies", { text: "Newest reply", author: "requester" });
        await waitFor(() => expect(request.mock.calls.filter(([method]) => method === "GET")).toHaveLength(2));
        view.unmount();
        renderApp("/conversations/1", { modules: [conversationModule] });
        expect(await screen.findByText("Older — agent")).toBeInTheDocument();
        expect(await screen.findByText("Newer — requester")).toBeInTheDocument();
        expect(await screen.findByText("Newest reply — requester")).toBeInTheDocument();
        expect(screen.queryByText("Hidden note — system")).not.toBeInTheDocument();
        expect(request.mock.calls.every(([method, path]) => method === "GET" && path === "/tickets/1/details" || method === "POST" && path === "/tickets/1/replies")).toBe(true);
    });

    it("orders newest-first replies with non-numeric IDs without showing notes", async () => {
        request.mockResolvedValueOnce({
            ticket,
            conversation: [
                { id: "reply-later", kind: "reply", author: "requester", text: "Later" },
                { id: "note", kind: "note", author: "system", text: "Private" },
                { id: "reply-earlier", kind: "reply", author: "agent", text: "Earlier" },
            ],
        });
        renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByRole("heading", { name: ticket.subject });
        expect(screen.getAllByText(/—/).map((element) => element.textContent)).toEqual(["Earlier — agent", "Later — requester"]);
        expect(screen.queryByText("Private — system")).not.toBeInTheDocument();
    });

    it("validates empty replies and retains text after rejected sends", async () => {
        request.mockImplementation((method, path, body) => {
            if (method === "GET") return Promise.resolve(details);
            if (method === "POST" && path === "/tickets/1/replies") return Promise.resolve().then(() => { throw new Error(body.text ? "Reply rejected" : "text is required"); });
            return Promise.resolve({});
        });
        renderApp("/conversations/1", { modules: [conversationModule] });
        await screen.findByRole("heading", { name: ticket.subject });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("text is required");
        fireEvent.change(screen.getByLabelText("Reply"), { target: { value: "Keep this" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Reply rejected");
        expect(screen.getByLabelText("Reply")).toHaveValue("Keep this");
        expect(request.mock.calls.every(([method, path]) => method === "GET" && path === "/tickets/1/details" || method === "POST" && path === "/tickets/1/replies")).toBe(true);
    });

    it("shows rejected list and conversation loads", async () => {
        request.mockImplementation((method) => method === "GET" ? Promise.reject(new Error("Load rejected")) : Promise.resolve({}));
        const list = renderApp("/conversations", { modules: [conversationModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Load rejected");
        list.unmount();
        request.mockReset();
        request.mockImplementation((method) => method === "GET" ? Promise.reject(new Error("Conversation rejected")) : Promise.resolve({}));
        renderApp("/conversations/1", { modules: [conversationModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Conversation rejected");
        expect(request).toHaveBeenCalledWith("GET", "/tickets/1/details");
    });
});
