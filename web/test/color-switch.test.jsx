import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ColorSwitch from "../src/components/ColorSwitch.jsx";

afterEach(() => {
    cleanup();
    localStorage.clear();
    delete document.documentElement.dataset.colors;
});

function expectChoice(choice) {
    expect(screen.getByRole("radio", { name: choice[0].toUpperCase() + choice.slice(1) })).toBeChecked();
    expect(document.documentElement.dataset.colors).toBe(choice);
}

describe("ColorSwitch", () => {
    it("provides the three labeled radio choices", () => {
        render(<ColorSwitch />);

        expect(screen.getByRole("group", { name: "Colors" })).toBeInTheDocument();
        const radios = screen.getAllByRole("radio");
        expect(radios.map((radio) => radio.name)).toEqual(["colors", "colors", "colors"]);
        expect(radios.map((radio) => radio.value)).toEqual(["light", "dark", "auto"]);
    });

    it.each(["light", "dark", "auto"]) ("uses saved %s choice", (choice) => {
        localStorage.setItem("deskline.colors", choice);
        render(<ColorSwitch />);
        expectChoice(choice);
    });

    it.each([null, "unknown"]) ("defaults to auto for saved value %s", (saved) => {
        if (saved !== null) localStorage.setItem("deskline.colors", saved);
        render(<ColorSwitch />);
        expectChoice("auto");
    });

    it("persists Dark when reopened", () => {
        const view = render(<ColorSwitch />);
        fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
        expectChoice("dark");
        view.unmount();
        render(<ColorSwitch />);
        expectChoice("dark");
    });

    it("defaults to Auto when localStorage refuses to read", () => {
        const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
        try {
            render(<ColorSwitch />);
            expectChoice("auto");
        } finally {
            getItem.mockRestore();
        }
    });

    it("still changes selection when localStorage refuses to save", () => {
        const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
        try {
            render(<ColorSwitch />);
            fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
            expectChoice("dark");
        } finally {
            setItem.mockRestore();
        }
    });
});
