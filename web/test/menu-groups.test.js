import { createElement } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MemoryRouter } from "react-router";
import SideMenu from "../src/components/SideMenu.jsx";
import { brandPicture, groupMenu, pictures } from "../src/menu-groups.js";

describe("groupMenu", () => {
    it("preserves order around listed and More pages", () => {
        const menu = [
            { to: "/alpha", label: "Alpha" },
            { to: "/inbox", label: "Inbox" },
            { to: "/omega", label: "Omega" },
        ];
        expect(groupMenu(menu)).toEqual([
            { title: "More", entries: [{ ...menu[0], picture: "dot" }, { ...menu[2], picture: "dot" }] },
            { title: "Work", entries: [{ ...menu[1], picture: "inbox" }] },
        ]);
        expect(groupMenu(menu)[0].entries.map(({ picture }) => picture)).toEqual(["dot", "dot"]);
    });

    it("orders the Work pages explicitly", () => {
        const menu = [
            { to: "/tags", label: "Tags" },
            { to: "/board", label: "Board" },
            { to: "/assignments", label: "Assignments" },
            { to: "/search", label: "Search" },
            { to: "/tickets", label: "Tickets" },
        ];
        expect(groupMenu(menu).find(({ title }) => title === "Work").entries.map(({ label }) => label)).toEqual([
            "Tickets", "Search", "Board", "Assignments", "Tags",
        ]);
    });

    it("returns no groups for an empty menu", () => {
        expect(groupMenu([])).toEqual([]);
    });

    it("places ranked Work pages first and preserves unranked order", () => {
        const menu = [
            { to: "/inbox", label: "Inbox" },
            { to: "/tags", label: "Tags" },
            { to: "/conversations", label: "Conversations" },
            { to: "/board", label: "Board" },
            { to: "/tickets", label: "Tickets" },
            { to: "/search", label: "Search" },
            { to: "/assignments", label: "Assignments" },
        ];
        expect(groupMenu(menu).find(({ title }) => title === "Work").entries.map(({ label }) => label)).toEqual([
            "Tickets", "Search", "Board", "Assignments", "Tags", "Inbox", "Conversations",
        ]);
    });

    it("puts unlisted pages under More at the first page's position", () => {
        const menu = [
            { to: "/people", label: "People" },
            { to: "/inbox", label: "Inbox" },
        ];
        expect(groupMenu(menu)).toEqual([
            { title: "More", entries: [{ ...menu[0], picture: "dot" }] },
            { title: "Work", entries: [{ ...menu[1], picture: "inbox" }] },
        ]);
    });

    it("renders the required menu structure and pictures", () => {
        const menu = [{ to: "/tickets", label: "Tickets" }, { to: "/inbox", label: "Inbox" }];
        const { container } = render(createElement(MemoryRouter, null, createElement(SideMenu, { menu })));
        const header = container.querySelector("header.site-header");
        const brand = header.querySelector("a.brand");
        const brandSvg = brand.querySelector("svg.menu-picture");
        expect(brand.getAttribute("href")).toBe("/");
        expect(brandSvg.querySelector("path").getAttribute("d")).toBe(pictures[brandPicture]);
        expect(brandPicture).toBe("inbox");

        const nav = header.querySelector('nav[aria-label="Main"]');
        expect(nav.querySelectorAll(".menu-group")).toHaveLength(1);
        const group = nav.querySelector(".menu-group");
        expect(group.tagName).toBe("DIV");
        const title = group.querySelector(".menu-title");
        expect(title.tagName).toBe("P");
        expect(title.textContent).toBe("Work");
        expect(title.closest("a, h1, h2, h3, h4, h5, h6")).toBeNull();
        expect([...group.querySelectorAll("a")].map((link) => link.textContent)).toEqual(["Tickets", "Inbox"]);
        for (const svg of header.querySelectorAll("svg.menu-picture")) {
            expect(svg.getAttribute("viewBox")).toBe("0 0 24 24");
            expect(svg.getAttribute("aria-hidden")).toBe("true");
            expect(svg.querySelectorAll("path")).toHaveLength(1);
        }
    });

    it("renders empty navigation for an empty menu", () => {
        const { container } = render(createElement(MemoryRouter, null, createElement(SideMenu, { menu: [] })));
        expect(container.querySelector('nav[aria-label="Main"]').children).toHaveLength(0);
    });
});
