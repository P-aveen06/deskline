import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import searchModule from "../src/modules/search/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const ticket = (id) => ({ id, subject: `Ticket ${id}` });
const results = (page, total, tickets) => ({ page, pageCount: Math.max(1, Math.ceil(total / 10)), total, tickets });

beforeEach(() => request.mockReset());

describe("Search module", () => {
    it("exports the ordered menu and route", () => {
        expect(searchModule.menu).toEqual({ label: "Search", to: "/search", order: 12 });
        expect(searchModule.routes.map(({ path }) => path)).toEqual(["/search"]);
    });

    it("shows search controls and defaults to Any status", () => {
        renderApp("/search", { modules: [searchModule] });
        expect(screen.getByRole("heading", { name: "Search" })).toBeInTheDocument();
        expect(screen.getByLabelText("Words to find")).toBeInTheDocument();
        for (const name of ["Any status", "Open", "Pending", "Solved"]) expect(screen.getByRole("radio", { name })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Any status" })).toBeChecked();
        expect(screen.getByRole("button", { name: "Find tickets" })).toBeInTheDocument();
    });

    it("submits words and selected status together", async () => {
        request.mockResolvedValue(results(1, 1, [ticket(1)]));
        renderApp("/search", { modules: [searchModule] });
        fireEvent.change(screen.getByLabelText("Words to find"), { target: { value: "printer" } });
        fireEvent.click(screen.getByRole("radio", { name: "Pending" }));
        fireEvent.click(screen.getByRole("button", { name: "Find tickets" }));
        await screen.findByText("1 ticket found");
        expect(request).toHaveBeenCalledWith("GET", "/ticket-search?page=1&q=printer&status=pending");
    });

    it.each([[0, "0 tickets found"], [1, "1 ticket found"], [2, "2 tickets found"]])("shows count %s", async (count, text) => {
        request.mockResolvedValue(results(1, count, Array.from({ length: count }, (_, index) => ticket(index + 1))));
        renderApp("/search", { modules: [searchModule] });
        fireEvent.click(screen.getByRole("button", { name: "Find tickets" }));
        expect(await screen.findByText(text)).toBeInTheDocument();
        if (count === 0) expect(screen.getByText("No tickets found")).toBeInTheDocument();
    });

    it("links every result subject to its ticket", async () => {
        request.mockResolvedValue(results(1, 2, [ticket(3), ticket(4)]));
        renderApp("/search", { modules: [searchModule] });
        fireEvent.click(screen.getByRole("button", { name: "Find tickets" }));
        expect(await screen.findByRole("link", { name: "Ticket 3" })).toHaveAttribute("href", "/tickets/3");
        expect(screen.getByRole("link", { name: "Ticket 4" })).toHaveAttribute("href", "/tickets/4");
    });

    it("searches with Solved status", async () => {
        request.mockResolvedValue(results(1, 0, []));
        renderApp("/search", { modules: [searchModule] });
        fireEvent.change(screen.getByLabelText("Words to find"), { target: { value: "printer" } });
        fireEvent.click(screen.getByRole("radio", { name: "Solved" }));
        fireEvent.click(screen.getByRole("button", { name: "Find tickets" }));
        expect(await screen.findByText("No tickets found")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/ticket-search?page=1&q=printer&status=solved");
    });

    it("navigates pages with real numbers and disables boundary buttons", async () => {
        request.mockResolvedValueOnce(results(1, 11, Array.from({ length: 10 }, (_, index) => ticket(index + 1))))
            .mockResolvedValueOnce(results(2, 11, [ticket(11)]));
        renderApp("/search", { modules: [searchModule] });
        fireEvent.click(screen.getByRole("button", { name: "Find tickets" }));
        expect(await screen.findByText("Page 1 of 2")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        expect(await screen.findByText("Page 2 of 2")).toBeInTheDocument();
        expect(await screen.findByRole("link", { name: "Ticket 11" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled();
        expect(request).toHaveBeenLastCalledWith("GET", "/ticket-search?page=2");
    });

    it("shows rejected search errors and retains entered values", async () => {
        request.mockRejectedValueOnce(new Error("search failed"));
        renderApp("/search", { modules: [searchModule] });
        fireEvent.change(screen.getByLabelText("Words to find"), { target: { value: "printer" } });
        fireEvent.click(screen.getByRole("radio", { name: "Solved" }));
        fireEvent.click(screen.getByRole("button", { name: "Find tickets" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("search failed");
        expect(screen.getByLabelText("Words to find")).toHaveValue("printer");
        expect(screen.getByRole("radio", { name: "Solved" })).toBeChecked();
    });

    it("shows failed page requests and keeps pagination usable", async () => {
        request.mockResolvedValueOnce(results(1, 11, [ticket(1)]))
            .mockRejectedValueOnce(new Error("page failed"));
        renderApp("/search", { modules: [searchModule] });
        fireEvent.click(screen.getByRole("button", { name: "Find tickets" }));
        await screen.findByText("Page 1 of 2");
        fireEvent.click(screen.getByRole("button", { name: "Next page" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("page failed");
        expect(screen.getByRole("button", { name: "Next page" })).toBeEnabled();
        expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    });
});
