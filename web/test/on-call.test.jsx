import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import onCallModule from "../src/modules/on-call/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const shift = { id: 1, person: "Asha Rao", firstDay: "2027-01-04", lastDay: "2027-01-10" };

beforeEach(() => request.mockReset());

function enterShift(person = "Asha Rao", firstDay = "2027-01-04", lastDay = "2027-01-10") {
    fireEvent.change(screen.getByLabelText("Person"), { target: { value: person } });
    fireEvent.change(screen.getByLabelText("First day"), { target: { value: firstDay } });
    fireEvent.change(screen.getByLabelText("Last day"), { target: { value: lastDay } });
    fireEvent.click(screen.getByRole("button", { name: "Add shift" }));
}

describe("On call module", () => {
    it("exports the order-100 menu entry and route, and opens the empty page from its menu", async () => {
        expect(onCallModule.menu).toEqual({ label: "On call", to: "/on-call", order: 100 });
        expect(onCallModule.routes.map(({ path }) => path)).toEqual(["/on-call"]);
        request.mockResolvedValue([]);
        renderApp("/", { modules: [onCallModule] });
        fireEvent.click(screen.getByRole("link", { name: "On call" }));
        expect(await screen.findByRole("heading", { name: "On call" })).toBeInTheDocument();
        expect(screen.getByText("No shifts planned")).toBeInTheDocument();
    });

    it("shows both shift and free-day forms", () => {
        request.mockResolvedValue([]);
        renderApp("/on-call", { modules: [onCallModule] });
        for (const label of ["Person", "First day", "Last day", "Check from", "Check to"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add shift" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Find free days" })).toBeInTheDocument();
    });

    it("shows uncovered intervals before and after a shift", async () => {
        request.mockImplementation((method, path = "") => {
            if (method === "POST") return Promise.resolve({});
            if (path.startsWith("/on-call/gaps")) return Promise.resolve([
                { firstDay: "2027-01-01", lastDay: "2027-01-03", days: 3 },
                { firstDay: "2027-01-11", lastDay: "2027-01-12", days: 2 },
            ]);
            return Promise.resolve([shift]);
        });
        renderApp("/on-call", { modules: [onCallModule] });
        enterShift();
        await screen.findByText("Asha Rao");
        fireEvent.change(screen.getByLabelText("Check from"), { target: { value: "2027-01-01" } });
        fireEvent.change(screen.getByLabelText("Check to"), { target: { value: "2027-01-12" } });
        fireEvent.click(screen.getByRole("button", { name: "Find free days" }));
        expect(await screen.findByText("2027-01-01 to 2027-01-03 is free")).toBeInTheDocument();
        expect(screen.getByText("2027-01-11 to 2027-01-12 is free")).toBeInTheDocument();
    });

    it("shows full coverage, validates required dates, and retains check dates on API failure", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("from is required")).mockResolvedValueOnce([]);
        renderApp("/on-call", { modules: [onCallModule] });
        fireEvent.click(screen.getByRole("button", { name: "Find free days" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("from is required");
        fireEvent.change(screen.getByLabelText("Check from"), { target: { value: "2027-01-01" } });
        fireEvent.change(screen.getByLabelText("Check to"), { target: { value: "2027-01-12" } });
        fireEvent.click(screen.getByRole("button", { name: "Find free days" }));
        expect(await screen.findByText("Every day is covered")).toBeInTheDocument();
        request.mockRejectedValueOnce(new Error("gaps failed"));
        fireEvent.click(screen.getByRole("button", { name: "Find free days" }));
        expect(await screen.findByText("gaps failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Check from")).toHaveValue("2027-01-01");
        expect(screen.getByLabelText("Check to")).toHaveValue("2027-01-12");
    });

    it("shows the shift fields and submit button", () => {
        request.mockResolvedValue([]);
        renderApp("/on-call", { modules: [onCallModule] });
        for (const label of ["Person", "First day", "Last day"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add shift" })).toBeInTheDocument();
    });

    it("adds and reloads a shift with its date range and inclusive day count", async () => {
        let shifts = [];
        request.mockImplementation((method) => {
            if (method === "POST") { shifts = [shift]; return Promise.resolve({}); }
            return Promise.resolve(shifts);
        });
        const { unmount } = renderApp("/on-call", { modules: [onCallModule] });
        enterShift();
        const table = await screen.findByRole("table");
        expect(within(table).getByText("Asha Rao")).toBeInTheDocument();
        expect(within(table).getByText("2027-01-04 to 2027-01-10")).toBeInTheDocument();
        expect(within(table).getByText("7 days")).toBeInTheDocument();
        unmount();
        renderApp("/on-call", { modules: [onCallModule] });
        expect(await screen.findByText("2027-01-04 to 2027-01-10")).toBeInTheDocument();
        expect(screen.getByText("7 days")).toBeInTheDocument();
    });

    it("retains entered values and shows an overlapping-shift conflict", async () => {
        request.mockResolvedValueOnce([shift]).mockRejectedValueOnce(new Error("Somebody is already on call then"));
        renderApp("/on-call", { modules: [onCallModule] });
        await screen.findByText("Asha Rao");
        enterShift("Nila Dev", "2027-01-10", "2027-01-11");
        expect(await screen.findByRole("alert")).toHaveTextContent("Somebody is already on call then");
        expect(screen.getByLabelText("Person")).toHaveValue("Nila Dev");
        expect(screen.getByLabelText("First day")).toHaveValue("2027-01-10");
        expect(screen.getByLabelText("Last day")).toHaveValue("2027-01-11");
    });

    it("accepts a non-overlapping shift", async () => {
        const next = { ...shift, id: 2, person: "Nila Dev", firstDay: "2027-01-11", lastDay: "2027-01-12" };
        let shifts = [shift];
        request.mockImplementation((method) => {
            if (method === "POST") { shifts = [...shifts, next]; return Promise.resolve({}); }
            return Promise.resolve(shifts);
        });
        renderApp("/on-call", { modules: [onCallModule] });
        await screen.findByText("Asha Rao");
        enterShift("Nila Dev", "2027-01-11", "2027-01-12");
        expect(await screen.findByText("Nila Dev")).toBeInTheDocument();
    });

    it("deletes a shift and removes it from the list", async () => {
        let shifts = [shift];
        request.mockImplementation((method) => {
            if (method === "DELETE") { shifts = []; return Promise.resolve({}); }
            return Promise.resolve(shifts);
        });
        renderApp("/on-call", { modules: [onCallModule] });
        await screen.findByText("Asha Rao");
        fireEvent.click(screen.getByRole("button", { name: "Delete shift 2027-01-04" }));
        await waitFor(() => expect(screen.getByText("No shifts planned")).toBeInTheDocument());
    });

    it("shows an initial list request error", async () => {
        request.mockRejectedValueOnce(new Error("shifts failed"));
        renderApp("/on-call", { modules: [onCallModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("shifts failed");
    });

    it("shows rejected create errors and retains entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("create failed"));
        renderApp("/on-call", { modules: [onCallModule] });
        await screen.findByText("No shifts planned");
        enterShift("Nila Dev", "2027-02-01", "2027-02-02");
        expect(await screen.findByRole("alert")).toHaveTextContent("create failed");
        expect(screen.getByLabelText("Person")).toHaveValue("Nila Dev");
        expect(screen.getByLabelText("First day")).toHaveValue("2027-02-01");
        expect(screen.getByLabelText("Last day")).toHaveValue("2027-02-02");
    });

    it("shows rejected delete errors and keeps the shift listed", async () => {
        request.mockResolvedValueOnce([shift]).mockRejectedValueOnce(new Error("delete failed"));
        renderApp("/on-call", { modules: [onCallModule] });
        await screen.findByText("Asha Rao");
        fireEvent.click(screen.getByRole("button", { name: "Delete shift 2027-01-04" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("delete failed");
        expect(screen.getByText("Asha Rao")).toBeInTheDocument();
    });
});
