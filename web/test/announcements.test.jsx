import { cleanup, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import announcementsModule from "../src/modules/announcements/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const announcement = { id: 4, text: "Office closed on Friday", showFrom: "2027-01-04", showUntil: "2027-01-08", pinned: false };
beforeEach(() => request.mockReset());

async function ready(rows = []) {
    request.mockResolvedValueOnce(rows);
    renderApp("/announcements", { modules: [announcementsModule] });
    if (rows.length) await screen.findByText(rows[0].text);
    else await screen.findByText("Nothing to announce on this day");
}

describe("Announcements module", () => {
    it("exports the ordered menu entry and route and opens from the menu", async () => {
        expect(announcementsModule.menu).toEqual({ label: "Announcements", to: "/announcements", order: 110 });
        expect(announcementsModule.routes.map(({ path }) => path)).toEqual(["/announcements"]);
        request.mockResolvedValue([]);
        renderApp("/", { modules: [announcementsModule] });
        fireEvent.click(screen.getByRole("link", { name: "Announcements" }));
        expect(await screen.findByRole("heading", { name: "Announcements" })).toBeInTheDocument();
        expect(screen.getByLabelText("Day to show")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show day" })).toBeInTheDocument();
    });

    it("posts using shared form fields and shows Posted", async () => {
        await ready();
        expect(screen.getByLabelText("Message")).toBeInTheDocument();
        expect(screen.getByLabelText("Show from")).toBeInTheDocument();
        expect(screen.getByLabelText("Show until")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Team briefing update" } });
        fireEvent.change(screen.getByLabelText("Show from"), { target: { value: "2027-02-10" } });
        fireEvent.change(screen.getByLabelText("Show until"), { target: { value: "2027-02-12" } });
        request.mockResolvedValueOnce({ id: 1 });
        fireEvent.click(screen.getByRole("button", { name: "Post announcement" }));
        expect(await screen.findByText("Posted")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/announcements", { text: "Team briefing update", showFrom: "2027-02-10", showUntil: "2027-02-12" });
    });

    it("loads only announcements in the chosen date range", async () => {
        await ready();
        fireEvent.change(screen.getByLabelText("Day to show"), { target: { value: "2027-01-05" } });
        request.mockResolvedValueOnce([announcement]);
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        expect(await screen.findByText(announcement.text)).toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("GET", "/announcements?on=2027-01-05");
        fireEvent.change(screen.getByLabelText("Day to show"), { target: { value: "2027-01-09" } });
        request.mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        expect(await screen.findByText("Nothing to announce on this day")).toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("GET", "/announcements?on=2027-01-09");
    });

    it("shows API validation errors and preserves values after a rejected post", async () => {
        await ready();
        fireEvent.change(screen.getByLabelText("Show from"), { target: { value: "2027-04-10" } });
        fireEvent.change(screen.getByLabelText("Show until"), { target: { value: "2027-04-12" } });
        request.mockRejectedValueOnce(new Error("text is required"));
        fireEvent.click(screen.getByRole("button", { name: "Post announcement" }));
        expect(await screen.findByText("text is required")).toBeInTheDocument();
        expect(screen.getByLabelText("Show from")).toHaveValue("2027-04-10");
        expect(screen.getByLabelText("Show until")).toHaveValue("2027-04-12");
    });

    it("uses row IDs for pin and delete and reloads the shared table", async () => {
        request.mockResolvedValueOnce([announcement]);
        renderApp("/announcements", { modules: [announcementsModule] });
        await screen.findByText(announcement.text);
        request.mockResolvedValueOnce({ ...announcement, pinned: true }).mockResolvedValueOnce([{ ...announcement, pinned: true }]);
        fireEvent.click(screen.getByRole("button", { name: "Pin announcement 4" }));
        expect(await screen.findByText("Pinned")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("PATCH", "/announcements/4", { pinned: true });
        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Delete announcement 4" }));
        expect(await screen.findByText("Nothing to announce on this day")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("DELETE", "/announcements/4");
    });

    it("shows initial list and Show day failures", async () => {
        request.mockRejectedValueOnce(new Error("initial list failed"));
        renderApp("/announcements", { modules: [announcementsModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("initial list failed");
        cleanup();
        await ready();
        fireEvent.change(screen.getByLabelText("Day to show"), { target: { value: "2027-02-01" } });
        request.mockRejectedValueOnce(new Error("show failed"));
        fireEvent.click(screen.getByRole("button", { name: "Show day" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("show failed");
    });

    it("shows rejected post, pin, and delete errors", async () => {
        await ready([announcement]);
        request.mockRejectedValueOnce(new Error("post failed"));
        fireEvent.change(screen.getByLabelText("Message"), { target: { value: "Keep me" } });
        fireEvent.change(screen.getByLabelText("Show from"), { target: { value: "2027-01-04" } });
        fireEvent.change(screen.getByLabelText("Show until"), { target: { value: "2027-01-08" } });
        fireEvent.click(screen.getByRole("button", { name: "Post announcement" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("post failed");
        expect(screen.getByLabelText("Message")).toHaveValue("Keep me");
        request.mockRejectedValueOnce(new Error("pin failed"));
        fireEvent.click(screen.getByRole("button", { name: "Pin announcement 4" }));
        expect(await screen.findByText("pin failed")).toBeInTheDocument();
        request.mockRejectedValueOnce(new Error("delete failed"));
        fireEvent.click(screen.getByRole("button", { name: "Delete announcement 4" }));
        expect(await screen.findByText("delete failed")).toBeInTheDocument();
        expect(screen.getByText(announcement.text)).toBeInTheDocument();
    });
});
