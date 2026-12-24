import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import inboxModule from "../src/modules/inbox/index.jsx";
import { request } from "../src/api.js";
import { todayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

beforeEach(() => { request.mockReset(); });

const record = {
    id: 12, subject: "Printer offline", requester: "Dev Shah", openedOn: "2027-01-04",
    priority: "high", status: "open", agentName: "Ana Cruz", lastText: "Display remains blank",
    answerBy: { dueOn: "2027-01-08", dueAt: "13:00" },
};

function reply(tickets = [record], counts = { unsolved: 7, nobody: 2, urgent: 3, pending: 2, due: 2 }) {
    return { view: "unsolved", counts, tickets };
}

describe("Inbox module", () => {
    it("exports its menu entry and route", () => {
        expect(inboxModule.menu).toEqual({ label: "Inbox", to: "/inbox", order: 5 });
        expect(inboxModule.routes.map(({ path }) => path)).toEqual(["/inbox", "/inbox/:id"]);
    });

    it("shows five views and counts, selecting the query view", async () => {
        request.mockResolvedValue(reply());
        renderApp("/inbox?view=pending", { modules: [inboxModule] });
        const nav = await screen.findByRole("navigation", { name: "Views" });
        for (const [label, count] of [["Not solved", "7"], ["Nobody has it", "2"], ["Urgent and high", "3"], ["Waiting for a reply", "2"], ["Due today", "2"]]) {
            const link = within(nav).getByRole("link", { name: `${label}${count}` });
            expect(link).toBeInTheDocument();
        }
        expect(within(nav).getByRole("link", { name: "Waiting for a reply2" })).toHaveAttribute("aria-current", "true");
        expect(request).toHaveBeenCalledWith("GET", `/inbox?view=pending&date=${todayText()}`);
    });

    it("renders ticket details, metadata, and due-label variations", async () => {
        const tickets = [
            { ...record, answerBy: { dueOn: "2027-01-08", dueAt: "13:00" }, status: "pending" },
            { ...record, id: 13, answerBy: { dueOn: todayText(), dueAt: "13:00" } },
            { ...record, id: 14, answerBy: { dueOn: "2000-01-01", dueAt: "09:00" }, agentName: null },
            { ...record, id: 15, subject: "Other ticket" },
        ];
        request.mockResolvedValue(reply(tickets));
        renderApp("/inbox", { modules: [inboxModule] });
        const list = await screen.findByRole("list");
        expect(within(list).getAllByRole("link", { name: "Printer offline" })[0]).toHaveAttribute("href", "/inbox/12?view=unsolved");
        expect(within(list).getByText("#12")).toBeInTheDocument();
        expect(within(list).getAllByText("Display remains blank")).toHaveLength(4);
        expect(within(list).getAllByText("high")[0]).toHaveAttribute("data-priority", "high");
        expect(within(list).getAllByText("Dev Shah")).toHaveLength(4);
        expect(within(list).getAllByText("Ana Cruz")).toHaveLength(3);
        for (const due of ["waiting", `today, 13:00`, "late", "by 2027-01-08"]) expect([...list.querySelectorAll("[data-answer]")].some((element) => element.dataset.answer === due && element.textContent === due)).toBe(true);
        expect(within(list).getByText("Nobody yet")).toBeInTheDocument();
    });

    it("opens and switches tickets beside the list, then returns to the current view", async () => {
        const other = { ...record, id: 13, subject: "Lamp flickers" };
        const details = (ticket, description) => ({ ticket: { ...ticket, description }, agent: null, answerBy: null, tags: [], conversation: [], otherTickets: [ticket.id === record.id ? other : record] });
        request.mockImplementation((method, path) => {
            if (method === "GET" && path.startsWith("/inbox?")) return Promise.resolve(reply([record, other]));
            if (method === "GET" && path === "/tickets/12/details") return Promise.resolve(details(record, "What happened"));
            if (method === "GET" && path === "/tickets/13/details") return Promise.resolve(details(other, "Other details"));
            if (method === "GET" && path === "/agents") return Promise.resolve([]);
            return Promise.reject(new Error("Unexpected request"));
        });
        const { container } = renderApp("/inbox?view=due", { modules: [inboxModule] });
        const inbox = container.querySelector(".inbox");
        const subjectList = await screen.findByRole("list");
        fireEvent.click(within(subjectList).getByRole("link", { name: "Printer offline" }));
        expect(await screen.findByText("What happened")).toBeInTheDocument();
        const list = inbox.querySelector(".ticket-list");
        expect(screen.getByText("Details")).toBeInTheDocument();
        expect(within(list).getByRole("link", { name: "Lamp flickers" })).toBeInTheDocument();
        expect(within(list).getByRole("link", { name: "Printer offline" })).toHaveAttribute("aria-current", "true");
        expect(inbox.children[0]).toHaveClass("views");
        expect(inbox.children[1]).toHaveClass("ticket-list");
        expect(inbox.children[2]).toHaveClass("open-ticket");
        const openArea = inbox.querySelector(".open-ticket");
        expect(openArea.querySelector(".ticket-view > h2")).toHaveTextContent("Printer offline");
        const back = within(openArea).getByRole("link", { name: "Back to the list" });
        expect(back).toHaveAttribute("href", "/inbox?view=due");
        fireEvent.click(within(list).getByRole("link", { name: "Lamp flickers" }));
        expect(await screen.findByText("Other details")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 2, name: "Lamp flickers" })).toBeInTheDocument();
        fireEvent.click(within(openArea).getByRole("link", { name: "Back to the list" }));
        expect(await screen.findByRole("navigation", { name: "Views" })).toBeInTheDocument();
        expect(container.querySelector(".inbox")).toHaveAttribute("data-reading", "no");
    });

    it("reloads inbox tickets and counts after a saved status change and keeps the open ticket visible", async () => {
        const details = (status) => ({ ticket: { ...record, status, description: "What happened" }, agent: null, answerBy: null, tags: [], conversation: [], otherTickets: [] });
        let status = "open";
        let inboxLoads = 0;
        request.mockImplementation((method, path, body) => {
            if (method === "GET" && path.startsWith("/inbox?")) {
                inboxLoads += 1;
                return Promise.resolve(reply(inboxLoads > 1 ? [] : [record], { unsolved: inboxLoads > 1 ? 0 : 7, nobody: 2, urgent: 3, pending: 2, due: 2 }));
            }
            if (method === "GET" && path === "/tickets/12/details") return Promise.resolve(details(status));
            if (method === "GET" && path === "/agents") return Promise.resolve([]);
            if (method === "POST" && path === "/tickets/12/status") { status = body.status; return Promise.resolve({}); }
            return Promise.reject(new Error(`Unexpected request ${method} ${path}`));
        });
        const { container } = renderApp("/inbox?view=unsolved", { modules: [inboxModule] });
        fireEvent.click(await screen.findByRole("link", { name: "Printer offline" }));
        fireEvent.click(await screen.findByRole("button", { name: "Mark as pending" }));
        expect(await screen.findByText("Nothing here. Well done.")).toBeInTheDocument();
        expect(screen.getByRole("heading", { level: 2, name: "Printer offline" })).toBeInTheDocument();
        expect(container.querySelector(".inbox")).toHaveAttribute("data-reading", "yes");
        expect(inboxLoads).toBe(2);
        expect(screen.getByRole("link", { name: "Not solved0" })).toBeInTheDocument();
    });

    it("refreshes the inbox after a saved priority change", async () => {
        const details = { ticket: { ...record, description: "What happened" }, agent: null, answerBy: null, tags: [], conversation: [], otherTickets: [] };
        let inboxLoads = 0;
        request.mockImplementation((method, path) => {
            if (method === "GET" && path.startsWith("/inbox?")) { inboxLoads += 1; return Promise.resolve(reply()); }
            if (method === "GET" && path === "/tickets/12/details") return Promise.resolve(details);
            if (method === "GET" && path === "/agents") return Promise.resolve([]);
            if (method === "PATCH" && path === "/tickets/12") return Promise.resolve({});
            return Promise.reject(new Error(`Unexpected request ${method} ${path}`));
        });
        renderApp("/inbox?view=unsolved", { modules: [inboxModule] });
        fireEvent.click(await screen.findByRole("link", { name: "Printer offline" }));
        fireEvent.click(await screen.findByRole("radio", { name: "Urgent" }));
        await screen.findByText("Priority changed from high to urgent");
        await vi.waitFor(() => expect(inboxLoads).toBe(2));
    });

    it("refreshes the inbox after a saved person change", async () => {
        const details = { ticket: { ...record, description: "What happened" }, agent: null, answerBy: null, tags: [], conversation: [], otherTickets: [] };
        let inboxLoads = 0;
        request.mockImplementation((method, path) => {
            if (method === "GET" && path.startsWith("/inbox?")) { inboxLoads += 1; return Promise.resolve(reply()); }
            if (method === "GET" && path === "/tickets/12/details") return Promise.resolve(details);
            if (method === "GET" && path === "/agents") return Promise.resolve([{ id: 2, name: "Sam Lee" }]);
            if (method === "PUT" && path === "/tickets/12/assignment") return Promise.resolve({});
            return Promise.reject(new Error(`Unexpected request ${method} ${path}`));
        });
        renderApp("/inbox?view=unsolved", { modules: [inboxModule] });
        fireEvent.click(await screen.findByRole("link", { name: "Printer offline" }));
        fireEvent.click(await screen.findByRole("radio", { name: "Sam Lee" }));
        await screen.findByText("Assigned to Sam Lee");
        await vi.waitFor(() => expect(inboxLoads).toBe(2));
    });

    it("shows the empty state", async () => {
        request.mockResolvedValue(reply([]));
        renderApp("/inbox", { modules: [inboxModule] });
        expect(await screen.findByText("Nothing here. Well done.")).toBeInTheDocument();
    });

    it("handles an unknown view rejected by the API", async () => {
        request.mockRejectedValue(new Error("unknown view"));
        renderApp("/inbox?view=other", { modules: [inboxModule] });
        expect(await screen.findByRole("alert")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", expect.stringContaining("view=other"));
    });

    it("surfaces request failures through the Notice", async () => {
        request.mockRejectedValue(new Error("load failed"));
        renderApp("/inbox", { modules: [inboxModule] });
        expect(await screen.findByRole("alert")).toBeInTheDocument();
    });
});
