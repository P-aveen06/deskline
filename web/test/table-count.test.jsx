import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DataTable from "../src/components/DataTable.jsx";

describe("DataTable row count", () => {
    const columns = [{ header: "Name", render: (row) => row.name }];

    it("does not show a count for one row", () => {
        render(<DataTable columns={columns} rows={[{ id: 1, name: "One" }]} emptyText="None" />);

        expect(screen.queryByText("in this list")).not.toBeInTheDocument();
        expect(document.querySelector(".table-count")).not.toBeInTheDocument();
    });

    it("shows the count for two rows", () => {
        render(<DataTable columns={columns} rows={[{ id: 1, name: "One" }, { id: 2, name: "Two" }]} emptyText="None" />);

        expect(screen.getByText("2 in this list")).toHaveClass("table-count");
    });
});
