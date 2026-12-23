import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import incidentsModule from "../src/modules/incidents/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

beforeEach(() => request.mockReset());

function setup(status = { status: "all good", openCount: 0 }, incidents = []) {
    request.mockImplementation((method, path) => {
        if (method === "GET" && path === "/service-status") return Promise.resolve(status);
        if (method === "GET" && path === "/incidents") return Promise.resolve(incidents);
        if (method === "POST" && path === "/incidents") return Promise.resolve({});
        return Promise.resolve([]);
    });
    renderApp("/status", { modules: [incidentsModule] });
}

function enterReport(title = "Email is slow", impact) {
    fireEvent.change(screen.getByLabelText("Incident title"), { target: { value: title } });
    fireEvent.change(screen.getByLabelText("Start date"), { target: { value: "2027-01-04" } });
    fireEvent.change(screen.getByLabelText("Start time"), { target: { value: "09:30" } });
    if (impact) fireEvent.click(screen.getByRole("radio", { name: impact === "major" ? "Major" : "Minor" }));
    fireEvent.click(screen.getByRole("button", { name: "Report incident" }));
}

describe("Incidents module", () => {
    it("exports and navigates to the ordered status page", () => {
        expect(incidentsModule.menu).toEqual({ label: "Service status", to: "/status", order: 60 });
        expect(incidentsModule.routes.map(({ path }) => path)).toEqual(["/status"]);
        setup();
        fireEvent.click(screen.getByRole("link", { name: "Service status" }));
        expect(screen.getByRole("heading", { name: "Service status" })).toBeInTheDocument();
        expect(screen.getByText("Now: all good")).toBeInTheDocument();
    });

    it("shows controls and selects Minor initially", async () => {
        setup();
        expect(screen.getByLabelText("Incident title")).toBeInTheDocument();
        expect(screen.getByLabelText("Start date")).toBeInTheDocument();
        expect(screen.getByLabelText("Start time")).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Minor" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "Major" })).not.toBeChecked();
        expect(screen.getByRole("button", { name: "Report incident" })).toBeInTheDocument();
        expect(await screen.findByText("Now: all good")).toBeInTheDocument();
    });

    it("reports a minor incident and reloads incident and status data", async () => {
        let reported = false;
        request.mockImplementation((method, path, body) => {
            if (method === "POST") { reported = true; return Promise.resolve({}); }
            if (path === "/service-status") return Promise.resolve({ status: reported ? "minor problems" : "all good" });
            if (path === "/incidents") return Promise.resolve(reported ? [{ id: 1, title: body?.title ?? "Email is slow", impact: "minor", status: "investigating", startedOn: "2027-01-04", startedAt: "09:30" }] : []);
            return Promise.resolve([]);
        });
        renderApp("/status", { modules: [incidentsModule] });
        expect(await screen.findByText("Now: all good")).toBeInTheDocument();
        enterReport();
        expect(await screen.findByText("Now: minor problems")).toBeInTheDocument();
        expect(await screen.findByText("Email is slow")).toBeInTheDocument();
        expect(screen.getByRole("table")).toHaveTextContent("investigating");
        expect(request).toHaveBeenCalledWith("POST", "/incidents", { title: "Email is slow", impact: "minor", startedOn: "2027-01-04", startedAt: "09:30" });
    });

    it("reports a major incident", async () => {
        let reported = false;
        request.mockImplementation((method, path) => {
            if (method === "POST") { reported = true; return Promise.resolve({}); }
            if (path === "/service-status") return Promise.resolve({ status: reported ? "major problems" : "all good" });
            return Promise.resolve([]);
        });
        renderApp("/status", { modules: [incidentsModule] });
        enterReport("Email is slow", "major");
        expect(await screen.findByText("Now: major problems")).toBeInTheDocument();
    });

    it("handles an unexpected rejection from the initial aggregate reload", async () => {
        const failure = new Error("initial reload failed");
        const all = vi.spyOn(Promise, "all").mockRejectedValueOnce(failure);
        setup();
        expect(await screen.findByRole("alert")).toHaveTextContent("initial reload failed");
        all.mockRestore();
    });

    it("shows a required-title error", async () => {
        setup();
        request.mockImplementation((method, path) => {
            if (method === "POST" && path === "/incidents") return Promise.reject(new Error("title is required"));
            if (path === "/service-status") return Promise.resolve({ status: "all good" });
            return Promise.resolve([]);
        });
        fireEvent.click(screen.getByRole("button", { name: "Report incident" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("title is required");
    });

    it.each([
        ["status", "/service-status", new Error("status failed")],
        ["incident list", "/incidents", new Error("incidents failed")],
    ])("shows a rejected %s load", async (_name, rejectedPath, failure) => {
        request.mockImplementation((method, path) => path === rejectedPath ? Promise.reject(failure) : Promise.resolve([]));
        renderApp("/status", { modules: [incidentsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent(failure.message);
    });

    it("shows report errors and retains all entered values", async () => {
        request.mockImplementation((method, path) => {
            if (method === "POST") return Promise.reject(new Error("report failed"));
            if (path === "/service-status") return Promise.resolve({ status: "all good" });
            return Promise.resolve([]);
        });
        renderApp("/status", { modules: [incidentsModule] });
        enterReport("Email is slow", "major");
        expect(await screen.findByRole("alert")).toHaveTextContent("report failed");
        expect(screen.getByLabelText("Incident title")).toHaveValue("Email is slow");
        expect(screen.getByLabelText("Start date")).toHaveValue("2027-01-04");
        expect(screen.getByLabelText("Start time")).toHaveValue("09:30");
        expect(screen.getByRole("radio", { name: "Major" })).toBeChecked();
    });
});
