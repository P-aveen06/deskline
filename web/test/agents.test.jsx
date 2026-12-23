import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import agentsModule from "../src/modules/agents/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const agent = { id: 1, name: "Asha Rao", email: "asha@example.com" };

beforeEach(() => request.mockReset());

describe("Agents module", () => {
    it("exports the ordered menu and route", () => {
        expect(agentsModule.menu).toEqual({ label: "Agents", to: "/agents", order: 20 });
        expect(agentsModule.routes.map(({ path }) => path)).toEqual(["/agents", "/teams"]);
        expect(agentsModule.extraMenus).toEqual([{ label: "Teams", to: "/teams", order: 30 }]);
    });

    it("registers and renders Teams with agent suggestions", async () => {
        expect(agentsModule.routes.map(({ path }) => path)).toEqual(["/agents", "/teams"]);
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([agent]);
        renderApp("/teams", { modules: [agentsModule] });
        expect(await screen.findByText("No teams yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Person")).toHaveAttribute("list");
        expect(document.querySelector(`option[value="${agent.name}"]`)).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Teams" })).toBeInTheDocument();
    });

    it("creates a team, adds and removes a matching agent", async () => {
        const team = { id: 3, name: "Billing", agents: [] };
        request.mockResolvedValueOnce([team]).mockResolvedValueOnce([agent])
            .mockResolvedValueOnce(team).mockResolvedValueOnce([{ ...team, agents: [agent] }])
            .mockResolvedValueOnce({ ...team, agents: [agent] }).mockResolvedValueOnce([team]);
        renderApp("/teams", { modules: [agentsModule] });
        await screen.findByText("Billing");
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: agent.name } });
        fireEvent.click(screen.getByRole("button", { name: "Add to Billing" }));
        expect(await screen.findByText(agent.name)).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: `Remove ${agent.name} from Billing` }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("PUT", "/teams/3/agents", { agentIds: [] }));
    });

    it("shows unmatched person and retains team name after failed creation", async () => {
        request.mockResolvedValueOnce([{ id: 2, name: "Billing", agents: [] }]).mockResolvedValueOnce([])
            .mockRejectedValueOnce(new Error("Team already exists"));
        renderApp("/teams", { modules: [agentsModule] });
        await screen.findByText("Billing");
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: "Missing" } });
        fireEvent.click(screen.getByRole("button", { name: "Add to Billing" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("No agent with that name");
        fireEvent.change(screen.getByLabelText("Person"), { target: { value: "" } });
        fireEvent.change(screen.getByLabelText("Team name"), { target: { value: "Billing" } });
        fireEvent.click(screen.getByRole("button", { name: "Add team" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Team already exists");
        expect(screen.getByLabelText("Team name")).toHaveValue("Billing");
    });

    it("shows the empty state and add-agent form", async () => {
        request.mockResolvedValue([]);
        renderApp("/agents", { modules: [agentsModule] });
        expect(await screen.findByRole("heading", { name: "Agents" })).toBeInTheDocument();
        expect(await screen.findByText("No agents yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Agent name")).toBeInTheDocument();
        expect(screen.getByLabelText("Agent email")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add agent" })).toBeInTheDocument();
    });

    it("lists populated agents", async () => {
        request.mockResolvedValue([agent]);
        renderApp("/agents", { modules: [agentsModule] });
        const table = await screen.findByRole("table");
        expect(within(table).getByText(agent.name)).toBeInTheDocument();
        expect(within(table).getByText(agent.email)).toBeInTheDocument();
    });

    it("creates an agent and reloads the list", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(agent).mockResolvedValueOnce([agent]);
        renderApp("/agents", { modules: [agentsModule] });
        await screen.findByText("No agents yet");
        fireEvent.change(screen.getByLabelText("Agent name"), { target: { value: agent.name } });
        fireEvent.change(screen.getByLabelText("Agent email"), { target: { value: agent.email } });
        fireEvent.click(screen.getByRole("button", { name: "Add agent" }));
        const table = await screen.findByRole("table");
        expect(within(table).getByText(agent.name)).toBeInTheDocument();
        expect(within(table).getByText(agent.email)).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/agents", { name: agent.name, email: agent.email });
        await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
    });

    it("shows duplicate email errors and retains typed values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Email already used"));
        renderApp("/agents", { modules: [agentsModule] });
        await screen.findByText("No agents yet");
        fireEvent.change(screen.getByLabelText("Agent name"), { target: { value: "Mira Sen" } });
        fireEvent.change(screen.getByLabelText("Agent email"), { target: { value: agent.email } });
        fireEvent.click(screen.getByRole("button", { name: "Add agent" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Email already used");
        expect(screen.getByLabelText("Agent name")).toHaveValue("Mira Sen");
        expect(screen.getByLabelText("Agent email")).toHaveValue(agent.email);
    });

    it("shows a rejected list request", async () => {
        request.mockRejectedValueOnce(new Error("agents load failed"));
        renderApp("/agents", { modules: [agentsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("agents load failed");
    });

    it("shows a rejected create request and retains form values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("agent create failed"));
        renderApp("/agents", { modules: [agentsModule] });
        await screen.findByText("No agents yet");
        fireEvent.change(screen.getByLabelText("Agent name"), { target: { value: agent.name } });
        fireEvent.change(screen.getByLabelText("Agent email"), { target: { value: agent.email } });
        fireEvent.click(screen.getByRole("button", { name: "Add agent" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("agent create failed");
        expect(screen.getByLabelText("Agent name")).toHaveValue(agent.name);
        expect(screen.getByLabelText("Agent email")).toHaveValue(agent.email);
    });
});
