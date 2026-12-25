import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import targetsModule from "../src/modules/targets/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const targets = [
    { priority: "urgent", hours: 1 },
    { priority: "high", hours: 4 },
    { priority: "normal", hours: 8 },
    { priority: "low", hours: 24 },
];

beforeEach(() => vi.resetAllMocks());

describe("Response targets", () => {
    it("navigates from its ordered menu entry", async () => {
        expect(targetsModule.menu).toEqual({ label: "Response targets", to: "/targets", order: 70 });
        request.mockResolvedValue(targets);
        renderApp("/", { modules: [targetsModule] });
        fireEvent.click(screen.getByRole("link", { name: "Response targets" }));
        expect(await screen.findByRole("heading", { name: "Response targets" })).toBeInTheDocument();
    });

    it("shows initial values and a save control", async () => {
        request.mockResolvedValue(targets);
        renderApp("/targets", { modules: [targetsModule] });
        for (const [label, value] of [["Urgent hours", 1], ["High hours", 4], ["Normal hours", 8], ["Low hours", 24]]) {
            expect(await screen.findByLabelText(label)).toHaveValue(value);
        }
        expect(screen.getByRole("button", { name: "Save targets" })).toBeInTheDocument();
    });

    it("saves a changed target, shows Saved, and reflects reloaded values", async () => {
        request.mockImplementation((method, path, body) => {
            if (method === "GET") return Promise.resolve(targets.map((target) => target.priority === "high" ? { ...target, hours: 6 } : target));
            return Promise.resolve({ priority: path.split("/").at(-1), hours: body.hours });
        });
        renderApp("/targets", { modules: [targetsModule] });
        fireEvent.change(await screen.findByLabelText("High hours"), { target: { value: "6" } });
        fireEvent.click(screen.getByRole("button", { name: "Save targets" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByLabelText("High hours")).toHaveValue(6));
        expect(request).toHaveBeenCalledWith("PUT", "/targets/high", { hours: 6 });
    });

    it("rejects zero hours and accepts the valid boundary", async () => {
        request.mockResolvedValue(targets);
        renderApp("/targets", { modules: [targetsModule] });
        const high = await screen.findByLabelText("High hours");
        fireEvent.change(high, { target: { value: "0" } });
        fireEvent.click(screen.getByRole("button", { name: "Save targets" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("hours must be at least 1");
        fireEvent.change(high, { target: { value: "1" } });
        fireEvent.click(screen.getByRole("button", { name: "Save targets" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("PUT", "/targets/high", { hours: 1 }));
    });

    it("calculates and replaces due time results, then clears the result on validation errors", async () => {
        request.mockResolvedValueOnce(targets)
            .mockResolvedValueOnce({ dueOn: "2027-01-04", dueAt: "14:00" })
            .mockResolvedValueOnce({ dueOn: "2027-01-04", dueAt: "15:00" })
            .mockRejectedValueOnce(new Error("date is required"));
        renderApp("/targets", { modules: [targetsModule] });
        const calc = await screen.findByRole("button", { name: "Show due time" });
        const calculator = calc.closest("form");
        expect(screen.getByLabelText("Asked on")).toBeInTheDocument();
        expect(screen.getByLabelText("Asked at")).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Normal" })).toBeChecked();
        for (const priority of ["Urgent", "High", "Low"]) expect(screen.getByRole("radio", { name: priority })).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Asked on"), { target: { value: "2027-01-04" } });
        fireEvent.change(screen.getByLabelText("Asked at"), { target: { value: "10:00" } });
        fireEvent.click(screen.getByRole("radio", { name: "High" }));
        fireEvent.click(calc);
        expect(await screen.findByText("Answer by 2027-01-04 14:00")).toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("GET", "/targets/due?priority=high&date=2027-01-04&time=10%3A00");
        fireEvent.change(screen.getByLabelText("Asked at"), { target: { value: "11:00" } });
        fireEvent.click(calc);
        expect(await screen.findByText("Answer by 2027-01-04 15:00")).toBeInTheDocument();
        expect(screen.queryByText("Answer by 2027-01-04 14:00")).not.toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Asked on"), { target: { value: "" } });
        fireEvent.click(calc);
        expect(await screen.findByRole("alert")).toHaveTextContent("date is required");
        expect(screen.queryByText("Answer by 2027-01-04 15:00")).not.toBeInTheDocument();
        expect(calculator).toBeInTheDocument();
    });

    it("shows working-hours due time and retains calculator values after a rejected request", async () => {
        request.mockResolvedValueOnce(targets)
            .mockResolvedValueOnce({ dueOn: "2027-01-18", dueAt: "12:00" })
            .mockRejectedValueOnce(new Error("due calculation failed"));
        renderApp("/targets", { modules: [targetsModule] });
        await screen.findByRole("button", { name: "Show due time" });
        fireEvent.change(screen.getByLabelText("Asked on"), { target: { value: "2027-01-15" } });
        fireEvent.change(screen.getByLabelText("Asked at"), { target: { value: "16:00" } });
        fireEvent.click(screen.getByRole("radio", { name: "High" }));
        fireEvent.click(screen.getByRole("button", { name: "Show due time" }));
        expect(await screen.findByText("Answer by 2027-01-18 12:00")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Asked on"), { target: { value: "2027-01-15" } });
        fireEvent.change(screen.getByLabelText("Asked at"), { target: { value: "15:00" } });
        fireEvent.click(screen.getByRole("radio", { name: "High" }));
        fireEvent.click(screen.getByRole("button", { name: "Show due time" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("due calculation failed");
        expect(screen.getByLabelText("Asked on")).toHaveValue("2027-01-15");
        expect(screen.getByLabelText("Asked at")).toHaveValue("15:00");
        expect(screen.getByRole("radio", { name: "High" })).toBeChecked();
        expect(screen.queryByText("Answer by 2027-01-18 12:00")).not.toBeInTheDocument();
    });

    it("shows a rejected initial request", async () => {
        request.mockRejectedValueOnce(new Error("targets load failed"));
        renderApp("/targets", { modules: [targetsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("targets load failed");
    });

    it("shows a save failure and retains typed input", async () => {
        request.mockResolvedValueOnce(targets).mockRejectedValueOnce(new Error("target update failed"));
        renderApp("/targets", { modules: [targetsModule] });
        const high = await screen.findByLabelText("High hours");
        fireEvent.change(high, { target: { value: "6" } });
        fireEvent.click(screen.getByRole("button", { name: "Save targets" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("target update failed");
        expect(high).toHaveValue(6);
    });
});
