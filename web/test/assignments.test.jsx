import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import assignmentsModule from "../src/modules/assignments/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const agent = { agentId: 1, name: "Asha Rao", openCount: 0, pendingCount: 0 };
const ticket = { id: 7, subject: "Printer offline", priority: "normal" };
const workload = (agents = [], unassigned = []) => ({ agents, unassigned });

beforeEach(() => request.mockReset());

describe("Assignments module", () => {
    it("exports the ordered menu and route", () => {
        expect(assignmentsModule.menu).toEqual({ label: "Assignments", to: "/assignments", order: 25 });
        expect(assignmentsModule.routes.map(({ path }) => path)).toEqual(["/assignments"]);
    });

    it("shows both empty states", async () => {
        request.mockResolvedValue(workload());
        renderApp("/assignments", { modules: [assignmentsModule] });
        expect(await screen.findByText("Every ticket has somebody")).toBeInTheDocument();
        expect(screen.getByText("Nobody has these")).toBeInTheDocument();
        expect(screen.getByText("Work per agent")).toBeInTheDocument();
        expect(screen.getByText("No agents yet")).toBeInTheDocument();
    });

    it("shows unassigned tickets, agent suggestions, and subject-specific actions", async () => {
        request.mockResolvedValue(workload([agent], [ticket, { ...ticket, id: 8, subject: "Scanner jammed" }]));
        renderApp("/assignments", { modules: [assignmentsModule] });
        const input = await screen.findByLabelText("Agent");
        expect(input).toHaveAttribute("list");
        expect(document.querySelector(`option[value="${agent.name}"]`)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Assign Printer offline" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Assign Scanner jammed" })).toBeInTheDocument();
        const tables = screen.getAllByRole("table");
        expect(within(tables[1]).getByText(agent.name)).toBeInTheDocument();
    });

    it("assigns a ticket to a matching agent and reloads workload", async () => {
        request.mockResolvedValueOnce(workload([agent], [ticket]))
            .mockResolvedValueOnce({ ticketId: ticket.id, agentId: agent.agentId, agentName: agent.name })
            .mockResolvedValueOnce(workload([{ ...agent, openCount: 1 }], []));
        renderApp("/assignments", { modules: [assignmentsModule] });
        fireEvent.change(await screen.findByLabelText("Agent"), { target: { value: agent.name } });
        fireEvent.click(screen.getByRole("button", { name: `Assign ${ticket.subject}` }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("PUT", "/tickets/7/assignment", { agentId: 1 }));
        expect(await screen.findByText("1 open")).toBeInTheDocument();
        expect(screen.queryByText(ticket.subject)).not.toBeInTheDocument();
        expect(screen.getByText("Every ticket has somebody")).toBeInTheDocument();
    });

    it("shows unmatched names", async () => {
        request.mockResolvedValue(workload([], [ticket]));
        renderApp("/assignments", { modules: [assignmentsModule] });
        fireEvent.change(await screen.findByLabelText("Agent"), { target: { value: "Unlisted Agent" } });
        fireEvent.click(screen.getByRole("button", { name: `Assign ${ticket.subject}` }));
        expect(await screen.findByRole("alert")).toHaveTextContent("No agent with that name");
    });

    it("shows a workload load error", async () => {
        request.mockRejectedValueOnce(new Error("workload failed"));
        renderApp("/assignments", { modules: [assignmentsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("workload failed");
    });

    it("shows rejected assignment errors and retains the typed name", async () => {
        request.mockResolvedValueOnce(workload([agent], [ticket])).mockRejectedValueOnce(new Error("assignment failed"));
        renderApp("/assignments", { modules: [assignmentsModule] });
        fireEvent.change(await screen.findByLabelText("Agent"), { target: { value: agent.name } });
        fireEvent.click(screen.getByRole("button", { name: `Assign ${ticket.subject}` }));
        expect(await screen.findByRole("alert")).toHaveTextContent("assignment failed");
        expect(screen.getByLabelText("Agent")).toHaveValue(agent.name);
    });
});
