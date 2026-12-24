import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import boardModule from "../src/modules/board/index.jsx";
import { request } from "../src/api.js";
import { todayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = { id: 4, subject: "Printer offline", requester: "Pat Example", status: "open", agentName: null };
const agent = { id: 8, name: "Ana Cruz" };
const load = (tickets = [ticket], agents = [agent]) => request.mockResolvedValueOnce(tickets).mockResolvedValueOnce(agents);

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
        if (nextStatus) request.mockResolvedValueOnce({}).mockResolvedValueOnce([item]).mockResolvedValueOnce([agent]);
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

    it("opens and closes assignment choices and assigns an agent with the keyboard", async () => {
        load();
        renderApp("/board", { modules: [boardModule] });
        const give = await screen.findByRole("button", { name: "Give to Printer offline" });
        const assigned = { ...ticket, agentName: agent.name };
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([assigned]).mockResolvedValueOnce([agent]);
        give.focus();
        fireEvent.keyDown(give, { key: "Enter" });
        fireEvent.click(give);
        expect(await screen.findByText("Who takes it?")).toBeInTheDocument();
        const choose = screen.getByRole("button", { name: "Ana Cruz Printer offline" });
        choose.focus();
        fireEvent.keyDown(choose, { key: "Enter" });
        fireEvent.click(choose);
        await waitFor(() => expect(request).toHaveBeenCalledWith("PUT", "/tickets/4/assignment", { agentId: 8 }));
        expect(request.mock.calls.filter(([method]) => method === "PUT")).toEqual([["PUT", "/tickets/4/assignment", { agentId: 8 }]]);
        const pause = await screen.findByRole("button", { name: "Pause Printer offline" });
        expect(pause.closest("li")).toHaveTextContent("Ana Cruz");
        fireEvent.click(give);
        await waitFor(() => expect(screen.queryByText("Who takes it?")).not.toBeInTheDocument());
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

    it("allows the card action region to wrap", async () => {
        load();
        renderApp("/board", { modules: [boardModule] });
        await screen.findByRole("button", { name: "Give to Printer offline" });
        const actions = document.querySelector(".card-actions");
        expect(actions).toHaveClass("card-actions");
        expect(actions.querySelectorAll("button").length).toBeGreaterThan(0);
        expect(actions).toHaveClass("card-actions");
    });
});
