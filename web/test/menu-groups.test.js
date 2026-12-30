import { describe, expect, it } from "vitest";
import { groupMenu } from "../src/menu-groups.js";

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
});
