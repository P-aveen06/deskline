import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import boardModule from "../src/modules/board/index.jsx";
import { request } from "../src/api.js";
import { mondayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

beforeEach(() => { request.mockReset(); });

describe("Board module", () => {
    it("renders four columns, counts, card details, and a ticket link", async () => {
        request.mockResolvedValue([{ id: 4, subject: "Printer offline", requester: "Dev Shah", priority: "urgent", stage: "new", agentName: null }]);
        renderApp("/board", { modules: [boardModule] });
        const headings = await screen.findAllByRole("heading", { level: 2 });
        expect(headings.map((heading) => heading.textContent)).toEqual([
            "New 1", "Working on it 0", "Waiting for a reply 0", "Solved this week 0",
        ]);
        const columns = document.querySelectorAll(".board-column");
        expect([...columns].map((column) => column.dataset.stage)).toEqual(["new", "working", "waiting", "solved"]);
        const card = within(columns[0]).getByRole("listitem");
        expect(card).toHaveAttribute("data-priority", "urgent");
        expect(card).toHaveTextContent("#4");
        expect(card).toHaveTextContent("Dev Shah");
        expect(card).toHaveTextContent("Nobody yet");
        expect(within(card).getByRole("link", { name: "Printer offline" })).toHaveAttribute("href", "/tickets/4");
        expect(request).toHaveBeenCalledWith("GET", `/board?since=${mondayText()}`);
    });

    it("registers its Board menu entry and navigates from the menu", async () => {
        expect(boardModule.menu).toEqual({ label: "Board", to: "/board", order: 6 });
        request.mockResolvedValue([]);
        renderApp("/", { modules: [boardModule] });
        fireEvent.click(screen.getByRole("link", { name: "Board" }));
        expect(await screen.findByRole("heading", { name: "Solved this week 0" })).toBeInTheDocument();
    });

    it.each([
        ["2027-01-11T12:00:00", "2027-01-11"],
        ["2027-01-17T12:00:00", "2027-01-11"],
        ["2027-01-01T12:00:00", "2026-12-28"],
    ])("returns Monday %s", (now, expected) => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(now));
        expect(mondayText()).toBe(expected);
        vi.useRealTimers();
    });
});
