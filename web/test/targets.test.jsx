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
