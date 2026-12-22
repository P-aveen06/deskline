import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ticketsModule from "../src/modules/tickets/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = { id: 1, subject: "Printer offline", requester: "Dev Shah", openedOn: "2027-01-04", priority: "high", description: "Display remains blank", status: "open" };

beforeEach(() => request.mockReset());

describe("Tickets module", () => {
    it("exports the ordered menu and route", () => {
        expect(ticketsModule.menu).toEqual({ label: "Tickets", to: "/tickets", order: 10 });
        expect(ticketsModule.routes.map(({ path }) => path)).toEqual(["/tickets", "/tickets/:id"]);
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

    it("links subjects to ticket details", async () => {
        request.mockResolvedValue([ticket]);
        renderApp("/tickets", { modules: [ticketsModule] });
        expect(await screen.findByRole("link", { name: ticket.subject })).toHaveAttribute("href", "/tickets/1");
    });

    it("loads details and shows open-ticket actions", async () => {
        request.mockResolvedValue(ticket);
        renderApp("/tickets/1", { modules: [ticketsModule] });
        expect(await screen.findByRole("heading", { name: ticket.subject })).toBeInTheDocument();
        for (const value of [ticket.requester, ticket.priority, ticket.description]) expect(screen.getByText(value)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Mark as pending" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Mark as solved" })).toBeInTheDocument();
        expect(screen.getByLabelText("Date solved")).toBeInTheDocument();
        expect(screen.getByText("Status: open")).toBeInTheDocument();
    });

    it("updates pending status and can solve with a date", async () => {
        request.mockResolvedValueOnce(ticket).mockResolvedValueOnce({ ...ticket, status: "pending" }).mockResolvedValueOnce({ ...ticket, status: "pending" }).mockResolvedValueOnce({ ...ticket, status: "solved", solvedOn: "2027-01-06" }).mockResolvedValueOnce({ ...ticket, status: "solved", solvedOn: "2027-01-06" });
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByRole("heading", { name: ticket.subject });
        fireEvent.click(screen.getByRole("button", { name: "Mark as pending" }));
        await screen.findByText("Status: pending");
        expect(screen.getByRole("button", { name: "Open again" })).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Date solved"), { target: { value: "2027-01-06" } });
        fireEvent.click(screen.getByRole("button", { name: "Mark as solved" }));
        expect(await screen.findByText("Status: solved")).toBeInTheDocument();
        expect(screen.getByText("Solved on 2027-01-06")).toBeInTheDocument();
        expect(screen.getAllByRole("button")).toHaveLength(1);
    });

    it("reopens solved ticket and reports failed status actions", async () => {
        request.mockResolvedValueOnce({ ...ticket, status: "solved", solvedOn: "2027-01-06" }).mockRejectedValueOnce(new Error("status failed"));
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByText("Solved on 2027-01-06");
        fireEvent.click(screen.getByRole("button", { name: "Open again" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("status failed");
        expect(screen.getByRole("button", { name: "Open again" })).toBeEnabled();
    });

    it("submits solved date and displays the API required-date error", async () => {
        request.mockResolvedValueOnce(ticket).mockRejectedValueOnce(new Error("date is required"));
        renderApp("/tickets/1", { modules: [ticketsModule] });
        await screen.findByRole("heading", { name: ticket.subject });
        fireEvent.click(screen.getByRole("button", { name: "Mark as solved" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("date is required");
        expect(screen.getByRole("button", { name: "Mark as pending" })).toBeEnabled();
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
