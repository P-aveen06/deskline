import { readFileSync } from "node:fs";
import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "./support.jsx";

const theme = readFileSync("src/theme.css", "utf8");
const styles = readFileSync("src/styles.css", "utf8");

describe("Home page", () => {
    it("shows the three steps and existing home copy in order", () => {
        renderApp("/");
        expect(screen.getByRole("heading", { name: "Run your desk in three steps" })).toBeInTheDocument();
        expect(screen.getByText("Support tickets for a small team.")).toBeInTheDocument();
        expect(screen.getByText("Choose a page from the menu")).toBeInTheDocument();
        const steps = within(screen.getByRole("list")).getAllByRole("listitem");
        expect(steps.map((item) => within(item).getByText(/^(Write down|Give it to|Close it)/).textContent)).toEqual([
            "Write down the first request",
            "Give it to somebody",
            "Close it when it is done",
        ]);
        expect(screen.getByText("Say who asks, what is wrong and how urgent it is.")).toBeInTheDocument();
        expect(screen.getByText("Then everyone knows who is looking into it.")).toBeInTheDocument();
        expect(screen.getByText("The reports show how long it took.")).toBeInTheDocument();
    });

    it("defines the requested light-dark theme and responsive page frame", () => {
        for (const declaration of [
            "color-scheme: light dark;",
            "--radius: 0.375rem;",
            "--bg: light-dark(#eef0f5, #0c101a);",
            "--surface: light-dark(#ffffff, #151b29);",
            "--text: light-dark(#161c2d, #e6ebf5);",
            "--muted: light-dark(#515d73, #a8b4c9);",
            "--border: light-dark(#dde2ec, #2e384c);",
            "--control-border: light-dark(#70809a, #8492ab);",
            "--accent: light-dark(#2f4fd0, #9db2ff);",
            "--on-accent: light-dark(#ffffff, #0b1330);",
            "--danger: light-dark(#b3261e, #ff9b92);",
            "--on-danger: light-dark(#ffffff, #300907);",
            "--badge-bg: light-dark(#e3e9fb, #26315a);",
            "--nav-bg: light-dark(#10172a, #080b14);",
            "--nav-text: light-dark(#b9c4dc, #c2cce2);",
            "--nav-title: light-dark(#8d9bbb, #8d9bbb);",
            "--nav-current-bg: light-dark(#27345c, #33437a);",
            "--nav-current-text: light-dark(#ffffff, #ffffff);",
        ]) expect(theme).toContain(declaration);
        for (const rule of [
            "font-size: 0.875rem;",
            "font-size: 1.375rem;",
            "background: var(--nav-bg);",
            "grid-template-columns: 13rem minmax(0, 1fr);",
            "position: sticky;",
            "max-width: 78rem;",
            "@media (min-width: 60rem)",
        ]) expect(styles).toContain(rule);
    });
});
