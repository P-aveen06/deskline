import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import boardModule from "../src/modules/board/index.jsx";
import { request } from "../src/api.js";
import { mondayText, todayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

beforeEach(() => { request.mockReset(); });

const record = { id: 12, subject: "Printer offline", requester: "Dev Shah", priority: "high", status: "open", agentId: null, agentName: null, stage: "new" };

describe("Board module", () => {
    it("exports its menu entry and route", () => {
        expect(boardModule.menu).toEqual({ label: "Board", to: "/board", order: 6 });
        expect(boardModule.routes.map(({ path }) => path)).toEqual(["/board"]);
    });

    it("renders all stages, counts, card details, and requests since Monday", async () => {
        vi.setSystemTime(new Date(2027, 0, 6, 12));
        request.mockResolvedValue([record,
            { ...record, id: 13, stage: "working", agentName: "Ana Cruz" },
            { ...record, id: 14, stage: "waiting" },
            { ...record, id: 15, stage: "solved" },
        ]);
        renderApp("/board", { modules: [boardModule] });
        expect(request).toHaveBeenCalledWith("GET", "/board?since=2027-01-04");
        for (const title of ["New", "Working on it", "Waiting for a reply", "Solved this week"]) expect(await screen.findByRole("heading", { name: new RegExp(title) })).toBeInTheDocument();
        const card = screen.getAllByText("Printer offline")[0].closest("li");
        expect(within(card).getByText("#12")).toBeInTheDocument();
        expect(within(card).getByText("high")).toHaveAttribute("data-priority", "high");
        expect(within(card).getByText("Dev Shah")).toBeInTheDocument();
        expect(within(card).getByText("Nobody yet")).toBeInTheDocument();
        expect(screen.getByText("Ana Cruz")).toBeInTheDocument();
    });

    it("shows four empty columns and supports ticket link navigation", async () => {
        request.mockResolvedValue([record]);
        renderApp("/board", { modules: [boardModule] });
        const link = await screen.findByRole("link", { name: "Printer offline" });
        expect(link).toHaveAttribute("href", "/tickets/12");
        fireEvent.click(link);
        expect(window.location.pathname).toBe("/tickets/12");
    });

    it("renders the Notice on failure and keeps an empty board structure", async () => {
        request.mockRejectedValue(new Error("load failed"));
        const { container } = renderApp("/board", { modules: [boardModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("load failed");
        expect(container.querySelectorAll(".board-column")).toHaveLength(4);
    });

});

describe("date helpers", () => {
    it("preserves todayText and returns Monday for Monday, Sunday, and January 1", () => {
        vi.setSystemTime(new Date(2027, 0, 4, 12));
        expect(todayText()).toBe("2027-01-04");
        expect(mondayText()).toBe("2027-01-04");
        vi.setSystemTime(new Date(2027, 0, 10, 12));
        expect(mondayText()).toBe("2027-01-04");
        vi.setSystemTime(new Date(2027, 0, 1, 12));
        expect(mondayText()).toBe("2026-12-28");
    });
});
