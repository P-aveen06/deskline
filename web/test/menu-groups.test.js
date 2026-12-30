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

    it("returns no groups for an empty menu", () => {
        expect(groupMenu([])).toEqual([]);
    });
});
