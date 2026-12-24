import { screen, within } from "@testing-library/react";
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

function mockInbox(payload) {
    request.mockImplementation((method, path) => path.startsWith("/inbox?") ? Promise.resolve(payload) : Promise.resolve({ ticket: record, agent: null, answerBy: record.answerBy, tags: [], conversation: [], otherTickets: [] }));
}

describe("Inbox module", () => {
    it("exports its menu entry and route", () => {
        expect(inboxModule.menu).toEqual({ label: "Inbox", to: "/inbox", order: 5 });
        expect(inboxModule.routes.map(({ path }) => path)).toEqual(["/inbox"]);
    });

    it("shows five views and counts, selecting the query view", async () => {
        mockInbox(reply());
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
        mockInbox(reply(tickets));
        renderApp("/inbox", { modules: [inboxModule] });
        const list = await screen.findByRole("list");
        expect(within(list).getAllByRole("link", { name: "Printer offline" })[0]).toHaveAttribute("href", "/tickets/12");
        expect(within(list).getByText("#12")).toBeInTheDocument();
        expect(within(list).getAllByText("Display remains blank")).toHaveLength(4);
        expect(within(list).getAllByText("high")[0]).toHaveAttribute("data-priority", "high");
        expect(within(list).getAllByText("Dev Shah")).toHaveLength(4);
        expect(within(list).getAllByText("Ana Cruz")).toHaveLength(3);
        for (const due of ["waiting", `today, 13:00`, "late", "by 2027-01-08"]) expect([...list.querySelectorAll("[data-answer]")].some((element) => element.dataset.answer === due && element.textContent === due)).toBe(true);
        expect(within(list).getByText("Nobody yet")).toBeInTheDocument();
    });

    it("shows the empty state", async () => {
        mockInbox(reply([]));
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
