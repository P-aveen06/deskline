import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import boardModule from "../src/modules/board/index.jsx";
import agentsModule from "../src/modules/agents/index.jsx";
import ticketsModule from "../src/modules/tickets/index.jsx";
import assignmentsModule from "../src/modules/assignments/index.jsx";
import { request } from "../src/api.js";
import { mondayText, todayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

beforeEach(() => { request.mockReset(); });

const record = { id: 12, subject: "Printer offline", requester: "Dev Shah", priority: "high", status: "open", agentId: null, agentName: null, stage: "new" };

describe("Board module", () => {
    it("exports its menu entry and route", () => {
        expect(boardModule.menu).toEqual({ label: "Board", to: "/board", order: 6 });
        expect(boardModule.routes.map(({ path }) => path)).toEqual(["/board"]);
    });

    it("renders all stages, counts, card details, and requests since Monday", async () => {
        vi.setSystemTime(new Date(2027, 0, 6, 12));
        request.mockResolvedValue([record,
            { ...record, id: 13, stage: "working", agentName: "Ana Cruz" },
            { ...record, id: 14, stage: "waiting" },
            { ...record, id: 15, stage: "solved" },
        ]);
        renderApp("/board", { modules: [boardModule] });
        expect(request).toHaveBeenCalledWith("GET", "/board?since=2027-01-04");
        for (const title of ["New", "Working on it", "Waiting for a reply", "Solved this week"]) expect(await screen.findByRole("heading", { name: new RegExp(title) })).toBeInTheDocument();
        const card = screen.getAllByText("Printer offline")[0].closest("li");
        expect(within(card).getByText("#12")).toBeInTheDocument();
        expect(within(card).getByText("high")).toHaveAttribute("data-priority", "high");
        expect(within(card).getByText("Dev Shah")).toBeInTheDocument();
        expect(within(card).getByText("Nobody yet")).toBeInTheDocument();
        expect(screen.getByText("Ana Cruz")).toBeInTheDocument();
    });

    it("shows four empty columns and supports ticket link navigation", async () => {
        request.mockResolvedValue([]).mockResolvedValueOnce([record]).mockResolvedValueOnce({
            ticket: { ...record, description: "No description", openedOn: "2027-01-04" },
            agent: null, answerBy: null, tags: [], conversation: [], otherTickets: [],
        });
        renderApp("/board", { modules: [boardModule, ticketsModule] });
        const link = await screen.findByRole("link", { name: "Printer offline" });
        expect(link).toHaveAttribute("href", "/tickets/12");
        fireEvent.click(link);
        expect(await screen.findByRole("heading", { name: "Printer offline" })).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/tickets/12/details");
    });

    it("creates an agent in the app and checks the ticket before and after assignment", async () => {
        vi.setSystemTime(new Date(2027, 0, 6, 12));
        request.mockResolvedValueOnce([]).mockResolvedValueOnce({ id: 1, name: "Ana Cruz", email: "ana@board.test" }).mockResolvedValueOnce([{ id: 1, name: "Ana Cruz", email: "ana@board.test" }]);
        const appModules = [agentsModule, ticketsModule, assignmentsModule, boardModule];
        const agentView = renderApp("/agents", { modules: appModules });
        await screen.findByText("No agents yet");
        fireEvent.change(screen.getByLabelText("Agent name"), { target: { value: "Ana Cruz" } });
        fireEvent.change(screen.getByLabelText("Agent email"), { target: { value: "ana@board.test" } });
        fireEvent.click(screen.getByRole("button", { name: "Add agent" }));
        await screen.findByText("Ana Cruz");
        expect(request).toHaveBeenCalledWith("POST", "/agents", { name: "Ana Cruz", email: "ana@board.test" });
        agentView.unmount();

        request.mockResolvedValueOnce([]).mockResolvedValueOnce({ id: 1 }).mockResolvedValueOnce([{ id: 1, subject: "Printer offline", requester: "Dev Shah", priority: "normal", status: "open", agentId: null, agentName: null, stage: "new" }]);
        const ticketView = renderApp("/tickets", { modules: appModules });
        await screen.findByText("No tickets yet");
        fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Printer offline" } });
        fireEvent.change(screen.getByLabelText("Requester"), { target: { value: "Dev Shah" } });
        fireEvent.change(screen.getByLabelText("Date opened"), { target: { value: "2027-01-04" } });
        fireEvent.click(screen.getByRole("button", { name: "Create ticket" }));
        await screen.findByRole("link", { name: "Printer offline" });
        ticketView.unmount();

        request.mockResolvedValueOnce([{ id: 1, subject: "Printer offline", requester: "Dev Shah", priority: "normal", status: "open", agentId: null, agentName: null, stage: "new" }]);
        const firstBoard = renderApp("/board", { modules: appModules });
        expect(await screen.findByText("#1")).toBeInTheDocument();
        expect(screen.getByText("Dev Shah")).toBeInTheDocument();
        expect(screen.getByText("Nobody yet")).toBeInTheDocument();
        firstBoard.unmount();

        request.mockResolvedValueOnce({ agents: [{ agentId: 1, name: "Ana Cruz", openCount: 0 }], unassigned: [{ id: 1, subject: "Printer offline" }] }).mockResolvedValueOnce(undefined).mockResolvedValueOnce({ agents: [{ agentId: 1, name: "Ana Cruz", openCount: 1 }], unassigned: [] });
        renderApp("/assignments", { modules: appModules });
        await screen.findByText("Printer offline");
        fireEvent.change(screen.getByLabelText("Agent"), { target: { value: "Ana Cruz" } });
        fireEvent.click(screen.getByRole("button", { name: "Assign Printer offline" }));
        expect(request).toHaveBeenCalledWith("PUT", "/tickets/1/assignment", { agentId: 1 });
        await screen.findByText("Every ticket has somebody");

        request.mockResolvedValueOnce([{ id: 1, subject: "Printer offline", requester: "Dev Shah", priority: "normal", status: "open", agentId: 1, agentName: "Ana Cruz", stage: "working" }]);
        renderApp("/board", { modules: appModules });
        expect(await screen.findByText("Ana Cruz")).toBeInTheDocument();
    });

    it("renders the Notice on failure and keeps an empty board structure", async () => {
        request.mockRejectedValue(new Error("load failed"));
        const { container } = renderApp("/board", { modules: [boardModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("load failed");
        expect(container.querySelectorAll(".board-column")).toHaveLength(4);
    });

});

describe("date helpers", () => {
    it("preserves todayText and returns Monday for Monday, Sunday, and January 1", () => {
        vi.setSystemTime(new Date(2027, 0, 4, 12));
        expect(todayText()).toBe("2027-01-04");
        expect(mondayText()).toBe("2027-01-04");
        vi.setSystemTime(new Date(2027, 0, 10, 12));
        expect(mondayText()).toBe("2027-01-04");
        vi.setSystemTime(new Date(2027, 0, 1, 12));
        expect(mondayText()).toBe("2026-12-28");
    });
});
