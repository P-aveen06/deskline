import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ticketsModule from "../src/modules/tickets/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = { id: 1, subject: "Printer offline", requester: "Dev Shah", openedOn: "2027-01-04", priority: "high", status: "open" };

beforeEach(() => request.mockReset());

describe("Tickets module", () => {
    it("exports the ordered menu and route", () => {
        expect(ticketsModule.menu).toEqual({ label: "Tickets", to: "/tickets", order: 10 });
        expect(ticketsModule.routes.map(({ path }) => path)).toEqual(["/tickets"]);
    });

    it("shows the empty state, form fields, and default priority", async () => {
        request.mockResolvedValue([]);
        renderApp("/tickets", { modules: [ticketsModule] });
        expect(await screen.findByRole("heading", { name: "Tickets" })).toBeInTheDocument();
        expect(await screen.findByText("No tickets yet")).toBeInTheDocument();
        for (const label of ["Subject", "Requester", "Date opened", "Description"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        for (const priority of ["Low", "Normal", "High", "Urgent"]) {
            const radio = screen.getByRole("radio", { name: priority });
            expect(radio.checked).toBe(priority === "Normal");
        }
        expect(screen.getByRole("button", { name: "Create ticket" })).toBeInTheDocument();
    });

    it("lists populated tickets", async () => {
        request.mockResolvedValue([ticket]);
        renderApp("/tickets", { modules: [ticketsModule] });
        const table = await screen.findByRole("table");
        for (const value of [ticket.subject, ticket.requester, ticket.openedOn, ticket.priority, ticket.status]) {
            expect(within(table).getByText(value)).toBeInTheDocument();
        }
    });

    it("creates and reloads the ticket list", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(ticket).mockResolvedValueOnce([ticket]);
        renderApp("/tickets", { modules: [ticketsModule] });
        await screen.findByText("No tickets yet");
        fireEvent.change(screen.getByLabelText("Subject"), { target: { value: ticket.subject } });
        fireEvent.change(screen.getByLabelText("Requester"), { target: { value: ticket.requester } });
        fireEvent.change(screen.getByLabelText("Date opened"), { target: { value: ticket.openedOn } });
        fireEvent.click(screen.getByRole("radio", { name: "High" }));
        fireEvent.click(screen.getByRole("button", { name: "Create ticket" }));
        expect(await screen.findByRole("table")).toBeInTheDocument();
        await waitFor(() => expect(request).toHaveBeenCalledWith("GET", "/tickets"));
        expect(screen.getByText(ticket.subject)).toBeInTheDocument();
        expect(screen.getByText(ticket.status)).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/tickets", expect.objectContaining({ subject: ticket.subject, requester: ticket.requester, openedOn: ticket.openedOn, priority: "high" }));
    });

    it.each(["subject is required", "request failed"]) ("shows API errors and retains form values: %s", async (message) => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error(message));
        renderApp("/tickets", { modules: [ticketsModule] });
        await screen.findByText("No tickets yet");
        fireEvent.change(screen.getByLabelText("Requester"), { target: { value: "Dev Shah" } });
        fireEvent.change(screen.getByLabelText("Date opened"), { target: { value: "2027-01-04" } });
        if (message !== "subject is required") fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Printer offline" } });
        fireEvent.click(screen.getByRole("button", { name: "Create ticket" }));
        expect(await screen.findByRole("alert")).toHaveTextContent(message);
        expect(screen.getByLabelText("Requester")).toHaveValue("Dev Shah");
        expect(screen.getByLabelText("Date opened")).toHaveValue("2027-01-04");
    });
});
