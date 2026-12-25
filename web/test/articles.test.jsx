import { cleanup, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import articlesModule from "../src/modules/articles/index.jsx";
import { request } from "../src/api.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const article = { id: 7, title: "Connect to the Wi-Fi", body: "Connect the device to Wi-Fi.", status: "draft" };
beforeEach(() => { request.mockReset(); localStorage.clear(); });

describe("Articles module", () => {
    it("registers the route and menu metadata", () => {
        expect(articlesModule.menu).toEqual({ label: "Articles", to: "/articles", order: 50 });
        expect(articlesModule.menuEntries).toEqual([{ label: "Help center", to: "/help", order: 55 }]);
        expect(articlesModule.routes.map(({ path }) => path)).toEqual(["/articles", "/help"]);
    });
    it("shows published help articles, searches, and records article-specific votes", async () => {
        const published = { id: 8, title: "Router setup", body: "Connect the router.", status: "published" };
        const other = { id: 9, title: "Account access", body: "Reset your password.", status: "published" };
        request.mockResolvedValueOnce([published, other]).mockResolvedValueOnce([published]).mockResolvedValueOnce([]).mockResolvedValue(undefined);
        renderApp("/help", { modules: [articlesModule] });
        expect(await screen.findByText("Router setup")).toBeInTheDocument();
        expect(screen.queryByText("No help articles yet")).not.toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Search help"), { target: { value: "router" } });
        fireEvent.click(screen.getByRole("button", { name: "Search" }));
        expect(await screen.findByText("Router setup")).toBeInTheDocument();
        expect(screen.queryByText("Account access")).not.toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Search help"), { target: { value: "absent" } });
        fireEvent.click(screen.getByRole("button", { name: "Search" }));
        expect(await screen.findByText("Nothing found")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Search help"), { target: { value: "router" } });
        fireEvent.click(screen.getByRole("button", { name: "Search" }));
        fireEvent.click(await screen.findByRole("button", { name: "Router setup helped" }));
        expect(await screen.findByText("Thanks for your answer")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/help/8/votes", { helpful: true });
        fireEvent.click(screen.getByRole("button", { name: "Router setup didn't help" }));
        expect(request).toHaveBeenCalledWith("POST", "/help/8/votes", { helpful: false });
    });
    it("shows help load and search errors while retaining the query", async () => {
        request.mockRejectedValueOnce(new Error("help failed"));
        renderApp("/help", { modules: [articlesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("help failed");
        cleanup();
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("search failed"));
        renderApp("/help", { modules: [articlesModule] });
        await screen.findByText("No help articles yet");
        fireEvent.change(screen.getByLabelText("Search help"), { target: { value: "keep this" } });
        fireEvent.click(screen.getByRole("button", { name: "Search" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("search failed");
        expect(screen.getByLabelText("Search help")).toHaveValue("keep this");
    });
    it("shows rejected vote errors without thanks", async () => {
        request.mockResolvedValueOnce([article]).mockRejectedValueOnce(new Error("vote failed"));
        renderApp("/help", { modules: [articlesModule] });
        fireEvent.click(await screen.findByRole("button", { name: `${article.title} helped` }));
        expect(await screen.findByRole("alert")).toHaveTextContent("vote failed");
        expect(screen.queryByText("Thanks for your answer")).not.toBeInTheDocument();
    });

    it("shows an empty page and labelled fields", async () => {
        request.mockResolvedValue([]);
        renderApp("/articles", { modules: [articlesModule] });
        expect(await screen.findByText("No articles yet")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Articles" })).toBeInTheDocument();
        expect(screen.getByLabelText("Article title")).toBeInTheDocument();
        expect(screen.getByLabelText("Article body").tagName).toBe("TEXTAREA");
        expect(screen.getByRole("button", { name: "Save article" })).toBeInTheDocument();
    });
    it("saves and reloads a draft", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(article).mockResolvedValueOnce([]).mockResolvedValueOnce(article).mockResolvedValueOnce([]).mockResolvedValueOnce(article);
        renderApp("/articles", { modules: [articlesModule] });
        await screen.findByText("No articles yet");
        fireEvent.change(screen.getByLabelText("Article title"), { target: { value: article.title } });
        fireEvent.change(screen.getByLabelText("Article body"), { target: { value: article.body } });
        fireEvent.click(screen.getByRole("button", { name: "Save article" }));
        expect(await screen.findByText(article.title)).toBeInTheDocument();
        expect(screen.getByText("draft")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/articles", { title: article.title, body: article.body });
        cleanup();
        renderApp("/articles", { modules: [articlesModule] });
        expect(await screen.findByText(article.title)).toBeInTheDocument();
        expect(screen.getByText("draft")).toBeInTheDocument();
    });
    it("shows rejected save errors and retains entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("title is required"));
        renderApp("/articles", { modules: [articlesModule] });
        await screen.findByText("No articles yet");
        fireEvent.change(screen.getByLabelText("Article body"), { target: { value: article.body } });
        fireEvent.click(screen.getByRole("button", { name: "Save article" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("title is required");
        expect(screen.getByLabelText("Article body")).toHaveValue(article.body);
    });
    it("publishes and unpublishes a draft", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(article).mockResolvedValueOnce([]).mockResolvedValueOnce(article).mockResolvedValueOnce(undefined).mockResolvedValueOnce([{ ...article, status: "published" }]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([]).mockResolvedValueOnce(article);
        renderApp("/articles", { modules: [articlesModule] });
        await screen.findByText("No articles yet");
        fireEvent.change(screen.getByLabelText("Article title"), { target: { value: article.title } });
        fireEvent.change(screen.getByLabelText("Article body"), { target: { value: article.body } });
        fireEvent.click(screen.getByRole("button", { name: "Save article" }));
        fireEvent.click(await screen.findByRole("button", { name: `Publish ${article.title}` }));
        expect(await screen.findByText("published")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: `Unpublish ${article.title}` })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: `Unpublish ${article.title}` }));
        expect(await screen.findByText("draft")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: `Publish ${article.title}` })).toBeInTheDocument();
    });
    it("reports list and persisted detail load failures", async () => {
        request.mockRejectedValueOnce(new Error("list failed"));
        renderApp("/articles", { modules: [articlesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("list failed");
        cleanup();
        localStorage.setItem("deskline.article-ids", "[7]");
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("detail failed"));
        renderApp("/articles", { modules: [articlesModule] });
        expect(await screen.findByRole("alert")).toHaveTextContent("detail failed");
    });
    it("reports publish and unpublish failures", async () => {
        localStorage.setItem("deskline.article-ids", "[7]");
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(article).mockRejectedValueOnce(new Error("publish failed"));
        renderApp("/articles", { modules: [articlesModule] });
        fireEvent.click(await screen.findByRole("button", { name: `Publish ${article.title}` }));
        expect(await screen.findByRole("alert")).toHaveTextContent("publish failed");
        cleanup();
        localStorage.setItem("deskline.article-ids", "[7]");
        request.mockResolvedValueOnce([]).mockResolvedValueOnce({ ...article, status: "published" }).mockRejectedValueOnce(new Error("unpublish failed"));
        renderApp("/articles", { modules: [articlesModule] });
        fireEvent.click(await screen.findByRole("button", { name: `Unpublish ${article.title}` }));
        expect(await screen.findByRole("alert")).toHaveTextContent("unpublish failed");
    });
});
