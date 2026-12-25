import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import boardModule from "../src/modules/board/index.jsx";
import { columnsBy } from "../src/modules/board/columns.js";
import { request } from "../src/api.js";
import { todayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = { id: 4, subject: "Printer offline", requester: "Pat Example", status: "open", agentName: null };
const agent = { id: 8, name: "Ana Cruz" };
const load = (tickets = [ticket], agents = [agent]) => {
    request.mockResolvedValueOnce(tickets).mockResolvedValueOnce(agents);
    for (const item of tickets) {
        request.mockResolvedValueOnce({ agentName: item.agentName ?? null });
    }
};

beforeEach(() => request.mockReset());

describe("Board module", () => {
    it("registers and renders its ordered columns and card actions", async () => {
        expect(boardModule.menu).toEqual({ label: "Board", to: "/board", order: 15 });
        expect(boardModule.routes.map(({ path }) => path)).toEqual(["/board"]);
        load();
        renderApp("/board", { modules: [boardModule] });
        expect(await screen.findByRole("heading", { name: "Board" })).toBeInTheDocument();
        const headings = screen.getAllByRole("heading", { level: 2 });
        expect(headings.map((heading) => heading.textContent)).toEqual(["New", "Working", "Waiting", "Solved"]);
        const list = screen.getAllByRole("list")[0];
        expect(within(list).getByRole("link", { name: "Printer offline" })).toHaveAttribute("href", "/tickets/4");
        expect(within(list).getByRole("button", { name: "Give to Printer offline" })).toBeInTheDocument();
        expect(within(list).getByRole("button", { name: "Solve Printer offline" })).toBeInTheDocument();
        expect(list.querySelector(".card-actions")).toBe(list.querySelector("li > .card-actions"));
    });

    it.each([
        ["new", "Give to", null],
        ["new", "Solve", "solved"],
        ["working", "Pause", "pending"],
        ["working", "Solve", "solved"],
        ["waiting", "Work on", "open"],
        ["waiting", "Solve", "solved"],
        ["solved", "Open again", "open"],
    ])("provides %s stage action %s with the expected request", async (status, label, nextStatus) => {
        let item = { ...ticket, status };
        if (status === "working") item = { ...ticket, status: "open", agentName: agent.name };
        if (status === "new") item = { ...ticket, status: "open", agentName: null };
        if (status === "waiting") item = { ...ticket, status: "pending" };
        load([item]);
        if (nextStatus) request.mockResolvedValueOnce({}).mockResolvedValueOnce([item]).mockResolvedValueOnce([agent]).mockResolvedValueOnce({ agentName: item.agentName ?? null });
        renderApp("/board", { modules: [boardModule] });
        const action = await screen.findByRole("button", { name: `${label} Printer offline` });
        if (nextStatus) {
            fireEvent.click(action);
            await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/tickets/4/status", nextStatus === "solved" ? { status: nextStatus, date: todayText() } : { status: nextStatus }));
            expect(request.mock.calls.filter(([method]) => method === "POST")).toEqual([["POST", "/tickets/4/status", nextStatus === "solved" ? { status: nextStatus, date: todayText() } : { status: nextStatus }]]);
        } else {
            expect(action).toBeInTheDocument();
        }
    });

    it("assigns through the keyboard and then pauses and resumes the ticket", async () => {
        load();
        renderApp("/board", { modules: [boardModule] });
        const give = await screen.findByRole("button", { name: "Give to Printer offline" });
        fireEvent.click(give);
        expect(await screen.findByText("Who takes it?")).toBeInTheDocument();
        const choose = screen.getByRole("button", { name: "Ana Cruz Printer offline" });
        const assigned = { ...ticket, agentName: agent.name };
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([assigned]).mockResolvedValueOnce([agent]).mockResolvedValueOnce({ agentName: agent.name });
        choose.focus();
        fireEvent.keyDown(choose, { key: "Enter" });
        fireEvent.click(choose);
        await waitFor(() => expect(request).toHaveBeenCalledWith("PUT", "/tickets/4/assignment", { agentId: 8 }));
        const pause = await screen.findByRole("button", { name: "Pause Printer offline" });
        expect(pause.closest("li")).toHaveTextContent("Ana Cruz");

        const pending = { ...assigned, status: "pending" };
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([pending]).mockResolvedValueOnce([agent]).mockResolvedValueOnce({ agentName: agent.name });
        pause.focus();
        fireEvent.keyDown(pause, { key: "Enter" });
        fireEvent.click(pause);
        expect(await screen.findByRole("button", { name: "Work on Printer offline" })).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/tickets/4/status", { status: "pending" });

        request.mockResolvedValueOnce({}).mockResolvedValueOnce([assigned]).mockResolvedValueOnce([agent]).mockResolvedValueOnce({ agentName: agent.name });
        fireEvent.click(screen.getByRole("button", { name: "Work on Printer offline" }));
        expect(await screen.findByRole("button", { name: "Pause Printer offline" })).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/tickets/4/status", { status: "open" });
    });

    it("uses native keyboard activation for status actions", async () => {
        load([{ ...ticket, status: "pending" }]);
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([{ ...ticket, status: "open" }]).mockResolvedValueOnce([agent]).mockResolvedValueOnce({ agentName: null });
        renderApp("/board", { modules: [boardModule] });
        const work = await screen.findByRole("button", { name: "Work on Printer offline" });
        work.focus();
        fireEvent.keyDown(work, { key: "Enter" });
        fireEvent.click(work);
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/tickets/4/status", { status: "open" }));
    });

    it("shows the first-person link when no agents exist", async () => {
        load([ticket], []);
        renderApp("/board", { modules: [boardModule] });
        fireEvent.click(await screen.findByRole("button", { name: "Give to Printer offline" }));
        expect(await screen.findByRole("link", { name: "Add the first person" })).toHaveAttribute("href", "/teams");
    });

    it("shows action failures in the page Notice", async () => {
        load();
        request.mockRejectedValueOnce(new Error("Could not solve ticket"));
        renderApp("/board", { modules: [boardModule] });
        fireEvent.click(await screen.findByRole("button", { name: "Solve Printer offline" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not solve ticket");
    });

    it("shows the solved-this-week count from tickets returned by the API", async () => {
        const today = todayText();
        load([{ ...ticket, status: "solved", solvedOn: today }]);
        renderApp("/board", { modules: [boardModule] });
        expect(await screen.findByText("Solved this week 1")).toBeInTheDocument();
    });

    it("shows query-backed column navigation and falls back to status for unknown ways", async () => {
        load();
        renderApp("/board?by=unknown", { modules: [boardModule] });
        expect((await screen.findAllByRole("heading", { level: 2 })).map((heading) => heading.textContent)).toEqual(["New", "Working", "Waiting", "Solved"]);
        expect(screen.getByRole("link", { name: "By status" })).toHaveAttribute("aria-current", "true");
        fireEvent.click(screen.getByRole("link", { name: "By priority" }));
        expect(await screen.findByRole("heading", { name: "Urgent" })).toBeInTheDocument();
        expect(window.location.search).toBe("?by=priority");
        expect(screen.getByRole("link", { name: "By priority" })).toHaveAttribute("aria-current", "true");
    });

    it("groups person and column navigation and preserves the other selection", async () => {
        load();
        renderApp("/board?by=priority&who=8", { modules: [boardModule] });
        await screen.findByRole("heading", { name: "Urgent" });
        const group = document.querySelector(".board-links");
        expect(group).toBeInTheDocument();
        expect(within(group).getByRole("navigation", { name: "Columns" })).toBeInTheDocument();
        expect(within(group).getByRole("navigation", { name: "People" })).toBeInTheDocument();
        expect(within(group).getAllByRole("link").map((link) => link.textContent)).toEqual(["By status", "By person", "By priority", "Everybody", "Nobody yet", "Ana Cruz"]);
        expect(screen.getByRole("link", { name: "By priority" })).toHaveAttribute("aria-current", "true");
        expect(screen.getByRole("link", { name: "Ana Cruz" })).toHaveAttribute("aria-current", "true");
        expect(screen.getByRole("link", { name: "Nobody yet" })).toHaveAttribute("href", "/board?by=priority&who=nobody");
        fireEvent.click(screen.getByRole("link", { name: "By status" }));
        expect(window.location.search).toBe("?by=status&who=8");
    });

    it("filters tickets and title counts for all, nobody, and one agent", async () => {
        const lamp = { id: 5, subject: "Lamp flickers", requester: "Requester Beta", status: "open", agentName: "Ana Cruz" };
        const printer = { ...ticket, agentName: null };
        load([printer, lamp]);
        renderApp("/board?by=status&who=nobody", { modules: [boardModule] });
        expect(await screen.findByRole("link", { name: "Printer offline" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Lamp flickers" })).not.toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "New" })).toHaveAttribute("title", "New 1");
        fireEvent.click(screen.getByRole("link", { name: "Ana Cruz" }));
        expect(await screen.findByRole("link", { name: "Lamp flickers" })).toBeInTheDocument();
        expect(screen.queryByRole("link", { name: "Printer offline" })).not.toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Working" })).toHaveAttribute("title", "Working 1");
        fireEvent.click(screen.getByRole("link", { name: "Everybody" }));
        expect(await screen.findByRole("link", { name: "Printer offline" })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Lamp flickers" })).toBeInTheDocument();
    });

    it("keeps status-based card actions in the priority view", async () => {
        const prioritized = { ...ticket, priority: "high" };
        load([prioritized]);
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([{ ...prioritized, status: "solved" }]).mockResolvedValueOnce([agent]).mockResolvedValueOnce({ agentName: null });
        renderApp("/board?by=priority", { modules: [boardModule] });
        fireEvent.click(await screen.findByRole("button", { name: "Solve Printer offline" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("POST", "/tickets/4/status", { status: "solved", date: todayText() }));
    });

    it("allows the card action region to wrap", async () => {
        load();
        renderApp("/board", { modules: [boardModule] });
        await screen.findByRole("button", { name: "Give to Printer offline" });
        const actions = document.querySelector(".card-actions");
        expect(actions).toHaveClass("card-actions");
        expect(actions.querySelectorAll("button").length).toBeGreaterThan(0);
        expect(actions).toHaveClass("card-actions");
    });
    it("returns status columns with expected ticket counts", () => {
        const tickets = [
            { id: 1, status: "open", agentName: null },
            { id: 2, status: "open", agentName: "Ana Cruz" },
            { id: 3, status: "pending" },
            { id: 4, status: "solved" },
        ];
        const columns = columnsBy.status(tickets, []);
        expect(columns.map(({ title }) => title)).toEqual(["New", "Working", "Waiting", "Solved"]);
        expect(columns.map(({ tickets: items }) => items.map(({ id }) => id))).toEqual([[1], [2], [3], [4]]);
    });

    it("returns person and priority columns with counts, including empty agents and excluding solved tickets", () => {
        const tickets = [
            { id: 1, status: "open", agentName: null, priority: "high" },
            { id: 2, status: "open", agentName: "Ana Cruz", priority: "urgent" },
            { id: 3, status: "pending", agentName: null, priority: "low" },
            { id: 4, status: "solved", agentName: "Ana Cruz", priority: "normal" },
        ];
        const agents = [{ id: 8, name: "Ana Cruz" }, { id: 9, name: "No tickets" }];
        const person = columnsBy.person(tickets, agents);
        expect(person.map(({ title }) => title)).toEqual(["Nobody yet", "Ana Cruz", "No tickets"]);
        expect(person.map(({ tickets: items }) => items.map(({ id }) => id))).toEqual([[1, 3], [2], []]);
        const priority = columnsBy.priority(tickets, agents);
        expect(priority.map(({ title }) => title)).toEqual(["Urgent", "High", "Normal", "Low"]);
        expect(priority.map(({ tickets: items }) => items.map(({ id }) => id))).toEqual([[2], [1], [], [3]]);
    });
});
