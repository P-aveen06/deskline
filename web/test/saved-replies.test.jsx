import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import savedRepliesModule from "../src/modules/saved-replies/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const reply = { id: 1, title: "Password reset", text: "Hi {name}, we sent you a link." };
beforeEach(() => request.mockReset());

describe("Saved replies module", () => {
    it("registers the menu and route", () => {
        expect(savedRepliesModule.menu).toEqual({ label: "Saved replies", to: "/saved-replies", order: 40 });
        expect(savedRepliesModule.routes.map(({ path }) => path)).toEqual(["/saved-replies", "/saved-replies/:id"]);
    });

    it("shows an empty state and correctly labelled fields", async () => {
        request.mockResolvedValue([]);
        renderApp("/saved-replies", { modules: [savedRepliesModule] });
        expect(await screen.findByText("No saved replies yet")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Saved replies" })).toBeInTheDocument();
        expect(screen.getByLabelText("Title")).toBeInTheDocument();
        expect(screen.getByLabelText("Reply text").tagName).toBe("TEXTAREA");
        expect(screen.getByRole("button", { name: "Save reply" })).toBeInTheDocument();
    });

    it("lists, saves, and reloads replies", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(reply).mockResolvedValueOnce([reply]).mockResolvedValueOnce([reply]);
        renderApp("/saved-replies", { modules: [savedRepliesModule] });
        await screen.findByText("No saved replies yet");
        fireEvent.change(screen.getByLabelText("Title"), { target: { value: reply.title } });
        fireEvent.change(screen.getByLabelText("Reply text"), { target: { value: reply.text } });
        fireEvent.click(screen.getByRole("button", { name: "Save reply" }));
        expect(await screen.findByText(reply.title)).toBeInTheDocument();
        expect(screen.getByText(reply.text)).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/saved-replies", { title: reply.title, text: reply.text });
        await screen.findByRole("button", { name: `Delete ${reply.title}` });
        renderApp("/saved-replies", { modules: [savedRepliesModule] });
        expect(await screen.findByText(reply.text)).toBeInTheDocument();
    });

    it("lists populated replies and deletes the selected reply", async () => {
        request.mockResolvedValueOnce([reply]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        renderApp("/saved-replies", { modules: [savedRepliesModule] });
        const table = await screen.findByRole("table");
        expect(within(table).getByRole("link", { name: reply.title })).toHaveAttribute("href", "/saved-replies/1");
        fireEvent.click(screen.getByRole("button", { name: `Delete ${reply.title}` }));
        await screen.findByText("No saved replies yet");
        expect(request).toHaveBeenCalledWith("DELETE", "/saved-replies/1");
    });

    it("fills a saved reply and reports missing names", async () => {
        request.mockResolvedValueOnce([reply]).mockResolvedValueOnce({ text: "Hi Dev, we sent you a link.", missing: [] });
        renderApp("/saved-replies/1", { modules: [savedRepliesModule] });
        expect(await screen.findByRole("heading", { name: reply.title })).toBeInTheDocument();
        expect(screen.getByLabelText("Name")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Dev" } });
        fireEvent.click(screen.getByRole("button", { name: "Fill in reply" }));
        expect(await screen.findByText("Hi Dev, we sent you a link.")).toBeInTheDocument();
        expect(screen.queryByText("Still missing: name")).not.toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("POST", "/saved-replies/1/fill", { values: { name: "Dev" } });

        cleanup();
        request.mockReset().mockResolvedValueOnce([reply]);
        renderApp("/saved-replies/1", { modules: [savedRepliesModule] });
        await screen.findByRole("heading", { name: reply.title });
        fireEvent.click(screen.getByRole("button", { name: "Fill in reply" }));
        expect(await screen.findByText(reply.text)).toBeInTheDocument();
        expect(screen.getByText("Still missing: name")).toBeInTheDocument();
        expect(request).toHaveBeenCalledTimes(1);
        expect(request).not.toHaveBeenCalledWith("POST", "/saved-replies/1/fill", expect.anything());
    });

    it("shows a rejected fill request and keeps the entered name", async () => {
        request.mockResolvedValueOnce([reply]).mockRejectedValueOnce(new Error("fill failed"));
        renderApp("/saved-replies/1", { modules: [savedRepliesModule] });
        await screen.findByRole("heading", { name: reply.title });
        fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Dev" } });
        fireEvent.click(screen.getByRole("button", { name: "Fill in reply" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("fill failed");
        expect(screen.getByLabelText("Name")).toHaveValue("Dev");
    });

    it("shows rejected load, save, and delete requests and keeps failed values", async () => {
        request.mockRejectedValueOnce(new Error("list failed"));
        renderApp("/saved-replies", { modules: [savedRepliesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("list failed");

        cleanup();
        request.mockReset().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Title already used"));
        renderApp("/saved-replies", { modules: [savedRepliesModule] });
        await screen.findByText("No saved replies yet");
        fireEvent.change(screen.getByLabelText("Title"), { target: { value: reply.title } });
        fireEvent.change(screen.getByLabelText("Reply text"), { target: { value: reply.text } });
        fireEvent.click(screen.getByRole("button", { name: "Save reply" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Title already used");
        expect(screen.getByLabelText("Title")).toHaveValue(reply.title);
        expect(screen.getByLabelText("Reply text")).toHaveValue(reply.text);

        cleanup();
        request.mockReset().mockResolvedValueOnce([reply]).mockRejectedValueOnce(new Error("delete failed"));
        renderApp("/saved-replies", { modules: [savedRepliesModule] });
        fireEvent.click(await screen.findByRole("button", { name: `Delete ${reply.title}` }));
        expect(await screen.findByRole("alert")).toHaveTextContent("delete failed");
    });
});
