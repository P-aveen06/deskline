import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import reportsModule from "../src/modules/reports/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

beforeEach(() => request.mockReset());

const totals = { openedCount: 3, solvedCount: 3, averageDays: 2.3, byPriority: [{ priority: "high", count: 2 }] };
const days = [
    { date: "2027-01-01", openedCount: 1 }, { date: "2027-01-02", openedCount: 1 },
    { date: "2027-01-03", openedCount: 1 }, { date: "2027-01-04", openedCount: 0 },
    { date: "2027-01-05", openedCount: 0 }, { date: "2027-01-06", openedCount: 0 },
];

function enterDates(from = "2027-01-01", to = "2027-01-06") {
    fireEvent.change(screen.getByLabelText("From"), { target: { value: from } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: to } });
    fireEvent.click(screen.getByRole("button", { name: "Show report" }));
}

describe("Reports module", () => {
    it("exports the route and ordered menu and renders navigation in order", () => {
        expect(reportsModule.menu).toEqual({ label: "Reports", to: "/reports", order: 130 });
        expect(reportsModule.routes.map(({ path }) => path)).toEqual(["/reports"]);
        const earlier = { menu: { label: "Earlier", to: "/earlier", order: 10 }, routes: [{ path: "/earlier", element: <h1>Earlier</h1> }] };
        renderApp("/", { modules: [reportsModule, earlier] });
        const names = within(screen.getByRole("navigation", { name: "Main" })).getAllByRole("link").map((link) => link.textContent);
        expect(names).toEqual(["Earlier", "Reports"]);
    });

    it("shows the page controls", () => {
        renderApp("/reports", { modules: [reportsModule] });
        expect(screen.getByRole("heading", { name: "Reports" })).toBeInTheDocument();
        expect(screen.getByLabelText("From")).toBeInTheDocument();
        expect(screen.getByLabelText("To")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show report" })).toBeInTheDocument();
    });

    it("shows totals, the average, priority table, and exactly one ordered chart row per date", async () => {
        request.mockResolvedValueOnce(totals).mockResolvedValueOnce(days);
        renderApp("/reports", { modules: [reportsModule] });
        enterDates();
        expect(await screen.findByText("Opened: 3")).toBeInTheDocument();
        expect(screen.getByText("Solved: 3")).toBeInTheDocument();
        expect(screen.getByText("Average time to solve: 2.3 days")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Opened per day" })).toBeInTheDocument();
        expect(screen.getByRole("table")).toHaveTextContent("high");
        const chart = screen.getByRole("list", { name: "Opened per day" });
        expect(within(chart).getAllByRole("listitem")).toHaveLength(days.length);
        expect(within(chart).getAllByText(/^2027-/).map((item) => item.textContent)).toEqual(days.map(({ date }) => date));
        expect(request).toHaveBeenNthCalledWith(1, "GET", "/reports/tickets?from=2027-01-01&to=2027-01-06");
        expect(request).toHaveBeenNthCalledWith(2, "GET", "/reports/days?from=2027-01-01&to=2027-01-06");
    });

    it("shows none solved when average is null", async () => {
        request.mockResolvedValueOnce({ ...totals, solvedCount: 0, averageDays: null }).mockResolvedValueOnce(days);
        renderApp("/reports", { modules: [reportsModule] });
        enterDates();
        expect(await screen.findByText("Average time to solve: none solved")).toBeInTheDocument();
    });

    it.each([
        ["tickets", new Error("tickets report failed")],
        ["days", new Error("days report failed")],
    ])("shows a %s rejection and retains both dates", async (endpoint, failure) => {
        request.mockImplementation((method, path) => {
            if (path?.startsWith(`/reports/${endpoint}?`)) return Promise.reject(failure);
            return Promise.resolve(endpoint === "tickets" ? totals : days);
        });
        renderApp("/reports", { modules: [reportsModule] });
        enterDates("2027-01-02", "2027-01-05");
        expect(await screen.findByRole("alert")).toHaveTextContent(failure.message);
        expect(screen.getByLabelText("From")).toHaveValue("2027-01-02");
        expect(screen.getByLabelText("To")).toHaveValue("2027-01-05");
    });

    it("passes empty dates to the API and reports required and range errors", async () => {
        request.mockRejectedValueOnce(new Error("from is required"));
        renderApp("/reports", { modules: [reportsModule] });
        fireEvent.click(screen.getByRole("button", { name: "Show report" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("from is required");
        expect(screen.getByLabelText("From")).toHaveValue("");
        request.mockRejectedValueOnce(new Error("to is required"));
        fireEvent.change(screen.getByLabelText("From"), { target: { value: "2027-01-01" } });
        fireEvent.click(screen.getByRole("button", { name: "Show report" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("to is required");
        request.mockRejectedValueOnce(new Error("from must not be after to"));
        enterDates("2027-01-02", "2027-01-01");
        expect(await screen.findByRole("alert")).toHaveTextContent("from must not be after to");
    });
});
