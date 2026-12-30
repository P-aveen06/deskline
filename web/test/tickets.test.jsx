import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ticketsModule from "../src/modules/tickets/index.jsx";
import inboxModule from "../src/modules/inbox/index.jsx";
import { request } from "../src/api.js";
import { statusNames } from "../src/status-names.js";
import { todayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = { id: 1, subject: "Printer offline", requester: "Dev Shah", openedOn: "2027-01-04", priority: "high", description: "Display remains blank", status: "open" };
const details = { ticket, agent: null, answerBy: { dueOn: "2027-01-04", dueAt: "13:00" }, tags: ["hardware", "urgent"], conversation: [], otherTickets: [] };

beforeEach(() => { request.mockReset(); });

function mockAgentsFallback(method, path) {
    if (method === "GET" && path === "/agents") return Promise.resolve([{ id: 7, name: "Ana Cruz" }]);
    return null;
}

describe("Tickets module", () => {
    it("exports the ordered menu and route", () => {
        expect(ticketsModule.menu).toEqual({ label: "Tickets", to: "/tickets", order: 10 });
        expect(ticketsModule.routes.map(({ path }) => path)).toEqual(["/tickets", "/tickets/:id"]);
    });

    it("shows the empty state, form fields, and default priority", async () => {
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets" ? Promise.resolve([]) : Promise.reject(new Error("Unexpected request"))));
        renderApp("/tickets", { modules: [ticketsModule] });
        expect(await screen.findByRole("heading", { name: "Tickets" })).toBeInTheDocument();
        expect(await screen.findByText("No tickets yet")).toBeInTheDocument();
        for (const label of ["Subject", "Requester", "Date opened", "Description"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        for (const priority of ["Low", "Normal", "High", "Urgent"]) expect(screen.getByRole("radio", { name: priority }).checked).toBe(priority === "Normal");
        expect(screen.getByRole("button", { name: "Create ticket" })).toBeInTheDocument();
    });

    it("lists populated tickets with priority markup", async () => {
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets" ? Promise.resolve([ticket]) : Promise.reject(new Error("Unexpected request"))));
        renderApp("/tickets", { modules: [ticketsModule] });
        const table = await screen.findByRole("table");
        for (const value of [ticket.subject, ticket.requester, ticket.openedOn, ticket.status]) expect(within(table).getByText(value)).toBeInTheDocument();
        expect(within(table).getByText("high")).toHaveClass("priority");
        expect(within(table).getByText("high")).toHaveAttribute("data-priority", "high");
    });

    it("creates and reloads the ticket list", async () => {
        request.mockImplementation((method, path) => {
            if (method === "GET" && path === "/tickets") return Promise.resolve([ticket]);
            if (method === "POST" && path === "/tickets") return Promise.resolve(ticket);
            return Promise.reject(new Error("Unexpected request"));
        });
        renderApp("/tickets", { modules: [ticketsModule] });
        expect(await screen.findByRole("table")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Subject"), { target: { value: ticket.subject } });
        fireEvent.change(screen.getByLabelText("Requester"), { target: { value: ticket.requester } });
        fireEvent.change(screen.getByLabelText("Date opened"), { target: { value: ticket.openedOn } });
        fireEvent.click(screen.getByRole("radio", { name: "High" }));
        fireEvent.click(screen.getByRole("button", { name: "Create ticket" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/tickets", expect.objectContaining({ subject: ticket.subject, requester: ticket.requester, openedOn: ticket.openedOn, priority: "high" })));
    });

    it("links subjects to ticket details", async () => {
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets" ? Promise.resolve([ticket]) : Promise.reject(new Error("Unexpected request"))));
        renderApp("/tickets", { modules: [ticketsModule] });
        expect(await screen.findByRole("link", { name: ticket.subject })).toHaveAttribute("href", "/tickets/1");
    });

    it("renders each history sentence oldest first beneath the conversation and hides empty history", async () => {
        const history = [
            { id: 1, kind: "opened", to: "Dev Shah" },
            { id: 2, kind: "status", from: "open", to: "pending" },
            { id: 3, kind: "priority", from: "low", to: "high" },
            { id: 4, kind: "subject", from: "Printer" },
            { id: 5, kind: "requester", from: "Dev", to: "Dev Shah" },
            { id: 6, kind: "description" },
            { id: 7, kind: "tags", to: "billing, printer" },
            { id: 8, kind: "tags", to: "" },
            { id: 9, kind: "agent", from: null, to: "Ana Cruz" },
            { id: 10, kind: "agent", from: "Nour Haddad", to: "Ana Cruz" },
            { id: 11, kind: "agent", from: "Ana Cruz", to: null },
        ];
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets/1/details" ? Promise.resolve({ ...details, history }) : Promise.reject(new Error("Unexpected request"))));
        const populatedRender = renderApp("/tickets/1", { modules: [ticketsModule] });
        const section = await screen.findByRole("heading", { name: "What happened" }).then((heading) => heading.closest("section"));
        const list = within(section).getByRole("list");
        expect([...list.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
            "Dev Shah opened this ticket", "Status changed from Open to Waiting for a reply", "Priority changed from low to high",
            'Subject changed, it was "Printer"', "Requester changed from Dev to Dev Shah", "Description changed",
            "Tags changed to billing, printer", "Tags removed", "Assigned to Ana Cruz",
            "Handed from Nour Haddad to Ana Cruz", "Ana Cruz no longer has this ticket",
        ]);
        const leftColumn = document.querySelector(".ticket-columns").firstElementChild;
        expect(leftColumn).toContainElement(section);
        expect(leftColumn.querySelector(".conversation").compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        populatedRender.unmount();
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets/1/details" ? Promise.resolve({ ...details, history: [] }) : Promise.reject(new Error("Unexpected request"))));
        const emptyRender = renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText(ticket.subject);
        expect(screen.queryByRole("heading", { name: "What happened" })).not.toBeInTheDocument();
        emptyRender.unmount();
    });

    it("renders ticket detail in heading, conversation, then side panel order", async () => {
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets/1/details" ? Promise.resolve({ ...details, conversation: [
            { id: 2, kind: "reply", author: "Support", text: "Try restarting" },
            { id: 3, kind: "reply", author: "Dev Shah", text: "I tried" },
            { id: 4, kind: "note", author: "Support", text: "Check logs" },
        ] }) : Promise.reject(new Error("Unexpected request"))));
        renderApp("/tickets/1", { modules: [ticketsModule] });
        const view = await screen.findByText("#1").then(() => document.querySelector(".ticket-view"));
        expect(view.querySelector("h1").textContent).toBe(ticket.subject);
        expect(view.querySelector(".ticket-number").textContent).toBe("#1");
        expect(view.querySelector(".marks").querySelectorAll(".badge")).toHaveLength(2);
        const messages = [...view.querySelectorAll(".message")];
        expect(within(messages[0]).getByText("Display remains blank")).toBeInTheDocument();
        expect(within(messages[1]).getByText("Our answer")).toBeInTheDocument();
        expect(within(messages[3]).getByText("Internal note")).toBeInTheDocument();
        expect(messages.map((message) => message.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("Dev Shah")]));
        expect(messages.map((message) => message.dataset.kind)).toEqual(["requester", "agent", "requester", "note"]);
        expect(view.querySelector(".ticket-columns").firstElementChild).toHaveClass("messages");
        expect(view.querySelector(".ticket-columns").lastElementChild).toHaveClass("ticket-side");
        expect(screen.getByRole("radio", { name: "Nobody" })).toBeChecked();
        expect(view.querySelector("dt").parentElement.textContent).not.toContain("Assigned to");
        expect(screen.getByText("2027-01-04, 13:00")).toBeInTheDocument();
        expect(screen.getByText("No other tickets")).toBeInTheDocument();
    });

    it("shows no description without an error notice and uses today's date", async () => {
        const noDescription = { ...details, ticket: { ...ticket, description: "" }, tags: [], otherTickets: [{ id: 2, subject: "Scanner is slow", status: "pending" }] };
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets/1/details" ? Promise.resolve(noDescription) : Promise.reject(new Error("Unexpected request"))));
        renderApp("/tickets/1", { modules: [ticketsModule] });
        expect(await screen.findByText("No description")).toBeInTheDocument();
        expect(screen.queryByRole("alert")).not.toBeInTheDocument();
        expect(screen.getByLabelText("Date solved")).toHaveValue(todayText());
        expect(screen.getByRole("link", { name: "Scanner is slow" })).toHaveAttribute("href", "/tickets/2");
        expect(screen.getByText("Open")).toBeInTheDocument();
    });

    it.each(["open", "pending", "solved"])("shows the correct actions for %s tickets", async (status) => {
        const record = { ...details, ticket: { ...ticket, status, solvedOn: status === "solved" ? "2027-01-06" : undefined }, answerBy: status === "open" ? details.answerBy : null };
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets/1/details" ? Promise.resolve(record) : Promise.reject(new Error("Unexpected request"))));
        renderApp("/tickets/1", { modules: [ticketsModule] });
        expect(await screen.findAllByText(statusNames[status])).not.toHaveLength(0);
        expect(Boolean(screen.queryByRole("button", { name: "Mark as pending" }))).toBe(status === "open");
        expect(Boolean(screen.queryByRole("button", { name: "Mark as solved" }))).toBe(status !== "solved");
        expect(Boolean(screen.queryByRole("button", { name: "Open again" }))).toBe(status !== "open");
    });

    it("changes status, reloads details, and submits the selected solved date", async () => {
        let status = "open";
        request.mockImplementation((method, path, body) => {
            if (mockAgentsFallback(method, path)) return mockAgentsFallback(method, path);
            if (mockAgentsFallback(method, path)) return mockAgentsFallback(method, path);
            if (method === "GET" && path === "/tickets/1/details") return Promise.resolve({ ...details, ticket: { ...ticket, status, solvedOn: status === "solved" ? "2027-01-06" : undefined }, answerBy: status === "open" ? details.answerBy : null });
            if (method === "POST" && path === "/tickets/1/status") { status = body.status; return Promise.resolve({}); }
            return Promise.reject(new Error("Unexpected request"));
        });
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText("Open");
        fireEvent.click(screen.getByRole("button", { name: "Mark as pending" }));
        expect(await screen.findByText("Waiting for a reply")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Date solved"), { target: { value: "2027-01-06" } });
        fireEvent.click(screen.getByRole("button", { name: "Mark as solved" }));
        expect(await screen.findAllByText("Solved")).not.toHaveLength(0);
        expect(screen.getByText("2027-01-06")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/tickets/1/status", { status: "solved", date: "2027-01-06" });
        fireEvent.click(screen.getByRole("button", { name: "Open again" }));
        expect(await screen.findByText("Open")).toBeInTheDocument();
    });

    it("shows load and action failures", async () => {
        request.mockImplementation((method, path) => {
            if (mockAgentsFallback(method, path)) return mockAgentsFallback(method, path);
            if (mockAgentsFallback(method, path)) return mockAgentsFallback(method, path);
            if (method === "GET" && path === "/tickets/1/details") return Promise.reject(new Error("load failed"));
            return Promise.reject(new Error("status failed"));
        });
        renderApp("/tickets/1", { modules: [ticketsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("load failed");
    });

    it("changes priority and assignment choices, reports success, and reloads details", async () => {
        let currentTicket = { ...ticket, priority: "normal" };
        let currentAgent = null;
        request.mockImplementation((method, path, body) => {
            if (method === "GET" && path === "/agents") return Promise.resolve([{ id: 7, name: "Ana Cruz" }]);
            if (method === "GET" && path === "/tickets/1/details") return Promise.resolve({ ...details, ticket: currentTicket, agent: currentAgent });
            if (method === "PATCH" && path === "/tickets/1") { currentTicket = { ...currentTicket, ...body }; return Promise.resolve(currentTicket); }
            if (method === "PUT" && path === "/tickets/1/assignment") { currentAgent = { id: body.agentId, name: "Ana Cruz" }; return Promise.resolve({}); }
            if (method === "DELETE" && path === "/tickets/1/assignment") { currentAgent = null; return Promise.resolve({}); }
            return Promise.reject(new Error("Unexpected request"));
        });
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText(ticket.subject);
        expect(screen.getByRole("radio", { name: "Normal" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "Nobody" })).toBeChecked();
        const statusButton = screen.getByRole("button", { name: "Mark as pending" });
        const moreHeading = screen.getByRole("heading", { name: "More from Dev Shah" });
        const choices = document.querySelector(".ticket-choices");
        expect(statusButton.compareDocumentPosition(choices) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(choices.compareDocumentPosition(moreHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        fireEvent.click(screen.getByRole("radio", { name: "Urgent" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Priority changed from normal to urgent");
        expect(screen.getByRole("radio", { name: "Urgent" })).toBeChecked();
        expect(request).toHaveBeenCalledWith("PATCH", "/tickets/1", { priority: "urgent" });
        await waitFor(() => expect(request.mock.calls.filter(([method, path]) => method === "GET" && path === "/tickets/1/details")).toHaveLength(2));
        fireEvent.click(screen.getByRole("radio", { name: "Ana Cruz" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Assigned to Ana Cruz");
        expect(request).toHaveBeenCalledWith("PUT", "/tickets/1/assignment", { agentId: 7 });
        fireEvent.click(screen.getByRole("radio", { name: "Nobody" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Ana Cruz no longer has this ticket");
        expect(request).toHaveBeenCalledWith("DELETE", "/tickets/1/assignment");
    });

    it("keeps the previous choice selected and shows API failures", async () => {
        request.mockImplementation((method, path) => {
            if (method === "GET" && path === "/agents") return Promise.resolve([]);
            if (method === "GET" && path === "/tickets/1/details") return Promise.resolve({ ...details, ticket: { ...ticket, priority: "normal" } });
            return Promise.reject(new Error("Priority update rejected"));
        });
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText(ticket.subject);
        fireEvent.click(screen.getByRole("radio", { name: "Urgent" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Priority update rejected");
        expect(screen.getByRole("radio", { name: "Normal" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "Urgent" })).not.toBeChecked();
    });

    it("shows a Notice when a status click fails", async () => {
        request.mockImplementation((method, path) => mockAgentsFallback(method, path) ?? (method === "GET" && path === "/tickets/1/details" ? Promise.resolve(details) : Promise.reject(new Error("status failed"))));
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText(ticket.subject);
        fireEvent.click(screen.getByRole("button", { name: "Mark as pending" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("status failed");
    });
});

    it("sends answers, saves notes, reopens pending tickets, and can solve", async () => {
        let current = { ...details, conversation: [] };
        request.mockImplementation((method, path, body) => {
            if (method === "GET" && path === "/tickets/1/details") return Promise.resolve(current);
            if (method === "POST" && path === "/tickets/1/replies") {
                current = { ...current, ticket: { ...current.ticket, status: body.author === "requester" ? "open" : current.ticket.status }, conversation: [...current.conversation, { id: current.conversation.length + 1, kind: "reply", author: body.author === "agent" ? "Support" : ticket.requester, text: body.text }] };
                return Promise.resolve({});
            }
            if (method === "POST" && path === "/tickets/1/notes") { current = { ...current, conversation: [...current.conversation, { id: current.conversation.length + 1, kind: "note", author: "Support", text: body.text }] }; return Promise.resolve({}); }
            if (method === "POST" && path === "/tickets/1/status") { current = { ...current, ticket: { ...current.ticket, status: body.status } }; return Promise.resolve({}); }
            return mockAgentsFallback(method, path) ?? Promise.reject(new Error("Unexpected request"));
        });
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText(ticket.subject);
        fireEvent.change(screen.getByLabelText("Message"), { target: { value: "It works again" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect(await screen.findByText("It works again")).toBeInTheDocument();
        expect(screen.getByLabelText("Message")).toHaveValue("");
        fireEvent.click(screen.getByRole("radio", { name: "Internal note" }));
        fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Only for our team" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(await screen.findByText("Only for our team")).toBeInTheDocument();
        await waitFor(() => expect(document.querySelector('.message[data-kind="note"]')).toHaveTextContent("Only for our team"));
        current = { ...current, ticket: { ...current.ticket, status: "pending" } };
        fireEvent.click(screen.getByRole("radio", { name: "Their answer" }));
        fireEvent.change(screen.getByLabelText("Message"), { target: { value: "I can see it now" } });
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect(await screen.findByText("Open")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("radio", { name: "Our answer" }));
        fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Solved it" } });
        fireEvent.click(screen.getByRole("button", { name: "Send and solve" }));
        expect(await screen.findByText("Solved it")).toBeInTheDocument();
        expect(await screen.findAllByText("Solved")).not.toHaveLength(0);
        expect(screen.queryByRole("button", { name: "Send and solve" })).not.toBeInTheDocument();
    });

    it("shows the ticket list and reply form together in the inbox", async () => {
        request.mockImplementation((method, path) => {
            if (method === "GET" && path.startsWith("/inbox?")) return Promise.resolve({ tickets: [{ ...ticket, lastText: ticket.description, answerBy: null }], counts: {} });
            if (method === "GET" && path === "/tickets/1/details") return Promise.resolve(details);
            return mockAgentsFallback(method, path) ?? Promise.reject(new Error("Unexpected request"));
        });
        renderApp("/inbox/1", { modules: [inboxModule] });
        expect(await screen.findByRole("link", { name: ticket.subject })).toBeInTheDocument();
        expect(await screen.findByRole("region", { name: "Write" })).toBeInTheDocument();
        expect(screen.getByLabelText("Message")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    });

    it("validates empty messages and retains text after reply or note failures", async () => {
        request.mockImplementation((method, path) => method === "GET" && path === "/tickets/1/details" ? Promise.resolve(details) : Promise.reject(new Error("request rejected")));
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText(ticket.subject);
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect((await screen.findAllByRole("alert")).some((notice) => notice.textContent === "text is required")).toBe(true);
        fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Keep this text" } });
        fireEvent.click(screen.getByRole("button", { name: "Send" }));
        expect((await screen.findAllByRole("alert")).some((notice) => notice.textContent === "request rejected")).toBe(true);
        expect(screen.getByLabelText("Message")).toHaveValue("Keep this text");
        expect(request.mock.calls.filter(([method, path]) => method === "GET" && path === "/tickets/1/details")).toHaveLength(1);
        fireEvent.click(screen.getByRole("radio", { name: "Internal note" }));
        fireEvent.click(screen.getByRole("button", { name: "Save" }));
        expect((await screen.findAllByRole("alert")).some((notice) => notice.textContent === "request rejected")).toBe(true);
        expect(screen.getByLabelText("Message")).toHaveValue("Keep this text");
    });

it("exports status names and formats the browser's local date", () => {
    expect(statusNames).toEqual({ open: "Open", pending: "Waiting for a reply", solved: "Solved" });
    const now = new Date();
    expect(todayText()).toBe(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`);
});
