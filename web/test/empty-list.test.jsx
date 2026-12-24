import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DataTable from "../src/components/DataTable.jsx";

describe("DataTable empty state", () => {
    const columns = [{ header: "Name", render: (row) => row.name }];
    const path = "M6 26l6-18h24l6 18v14H6zM6 26h10l3 6h10l3-6h10";

    it("renders the tray, empty text, and supplied hint", () => {
        render(<DataTable columns={columns} rows={[]} emptyText="No items" emptyHint="Add one below." />);

        const empty = document.querySelector("div.empty");
        expect(empty).toBeInTheDocument();
        const svg = empty.querySelector("svg");
        expect(svg).toHaveAttribute("viewBox", "0 0 48 48");
        expect(svg).toHaveAttribute("aria-hidden", "true");
        expect(svg.querySelector("path")).toHaveAttribute("d", path);
        expect(screen.getByText("No items").closest("strong")).toBeInTheDocument();
        expect(screen.getByText("Add one below.").tagName).toBe("P");
    });

    it("renders the tray and empty text without a hint", () => {
        render(<DataTable columns={columns} rows={[]} emptyText="No items" />);

        const empty = document.querySelector("div.empty");
        expect(empty).toBeInTheDocument();
        const svg = empty.querySelector("svg");
        expect(svg).toHaveAttribute("viewBox", "0 0 48 48");
        expect(svg).toHaveAttribute("aria-hidden", "true");
        expect(svg.querySelector("path")).toHaveAttribute("d", path);
        expect(screen.getByText("No items").closest("strong")).toBeInTheDocument();
        expect(empty.querySelectorAll("p")).toHaveLength(1);
    });
});
