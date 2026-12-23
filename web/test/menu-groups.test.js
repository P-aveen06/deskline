import { render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import SideMenu from "../src/components/SideMenu.jsx";
import { brandPicture, groupMenu, pictures } from "../src/menu-groups.js";

const expectedPaths = {
    home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    inbox: "M3 13l3-9h12l3 9v7H3zM3 13h5l1.5 3h5L16 13h5",
    board: "M3 4h5v16H3zM10 4h5v11h-5zM17 4h4v7h-4z",
    page: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
    message: "M3 5h18v12H9l-5 4v-4H3z",
    search: "M4 11a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M21 21l-5-5",
    people: "M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.8 3.5 5.5",
    tag: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM6.8 8a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0",
    book: "M4 4h7a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zM20 4h-5a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h5z",
    pen: "M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4",
    bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
    bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    phone: "M5 3h4l2 5-3 2a12 12 0 0 0 6 6l2-3 5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z",
    person: "M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7",
    box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
    star: "M12 3l2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z",
    sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M7 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0",
    clock: "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0M12 7v5l3.5 2",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    disk: "M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6",
    dot: "M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0",
};

const namesByPath = {
    "/today": "home", "/inbox": "inbox", "/board": "board", "/tickets": "page",
    "/conversations": "message", "/search": "search", "/assignments": "people", "/tags": "tag",
    "/saved-replies": "message", "/articles": "book", "/help": "book", "/request-form": "pen",
    "/status": "bolt", "/announcements": "bell", "/on-call": "phone", "/teams": "people",
    "/contacts": "person", "/equipment": "box", "/ratings": "star", "/rules": "sliders",
    "/macros": "bolt", "/targets": "clock", "/reports": "chart", "/backup": "disk",
};

describe("menu groups", () => {
    it("keeps menu order and places unlisted pages under More", () => {
        const groups = groupMenu([
            { label: "First extra", to: "/first" },
            { label: "Ticket list", to: "/tickets" },
            { label: "Second extra", to: "/second" },
        ]);
        expect(groups.map(({ title }) => title)).toEqual(["More", "Work"]);
        expect(groups[0].entries.map(({ label, picture }) => [label, picture])).toEqual([
            ["First extra", pictures.dot], ["Second extra", pictures.dot],
        ]);
        expect(groups[1].entries.map(({ label, picture }) => [label, picture])).toEqual([["Ticket list", pictures.page]]);
    });

    it("returns no groups for an empty menu", () => {
        expect(groupMenu([])).toEqual([]);
    });

    it("attaches the supplied picture to every listed page and uses inbox for the brand", () => {
        for (const [to, picture] of Object.entries(namesByPath)) {
            expect(groupMenu([{ label: to, to }])[0].entries[0].picture).toEqual(pictures[picture]);
        }
        expect(brandPicture).toBe(pictures.inbox);
        expect(Object.fromEntries(Object.entries(pictures).map(([name, picture]) => [name, picture.d]))).toEqual(expectedPaths);
    });

    it("renders single-path hidden pictures and paragraph group titles", () => {
        const menu = Object.entries(namesByPath).map(([to]) => ({ to, label: to.slice(1) }));
        render(createElement(MemoryRouter, null, createElement(SideMenu, { menu })));
        for (const svg of document.querySelectorAll("svg.menu-picture")) {
            expect(svg).toHaveAttribute("aria-hidden", "true");
            expect(svg).toHaveAttribute("viewBox", "0 0 24 24");
            expect(svg.querySelectorAll("path")).toHaveLength(1);
        }
        for (const title of ["Work", "Answers", "Service", "People", "Manage"]) {
            const paragraph = screen.getByText(title);
            expect(paragraph.tagName).toBe("P");
            expect(paragraph).toHaveClass("menu-title");
            expect(within(paragraph.parentElement).queryByRole("link", { name: title })).not.toBeInTheDocument();
            expect(screen.queryByRole("heading", { name: title })).not.toBeInTheDocument();
        }
    });

    it("leaves Main navigation empty when there are no groups", () => {
        render(createElement(MemoryRouter, null, createElement(SideMenu, { menu: [] })));
        expect(screen.getByRole("navigation", { name: "Main" })).toBeEmptyDOMElement();
    });
});
