import { badRequest, notFound } from "../../shared/errors.js";
import { readBoolean, readChanges, readDate, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS announcements (
        id INTEGER PRIMARY KEY,
        text TEXT NOT NULL,
        showFrom TEXT NOT NULL,
        showUntil TEXT NOT NULL,
        pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1))
    )
`;

export function routes(api, db) {
    api.post("/announcements", (request, response) => {
        const text = readText(request.body, "text");
        const showFrom = readDate(request.body, "showFrom");
        const showUntil = readDate(request.body, "showUntil");
        if (showUntil < showFrom) throw badRequest("showUntil must not be before showFrom");
        const result = db.prepare("INSERT INTO announcements (text, showFrom, showUntil) VALUES (?, ?, ?)").run(text, showFrom, showUntil);
        const announcement = db.prepare("SELECT id, text, showFrom, showUntil, pinned FROM announcements WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json({ ...announcement, pinned: Boolean(announcement.pinned) });
    });

    api.get("/announcements", (request, response) => {
        const on = readDate(request.query, "on");
        const announcements = db.prepare("SELECT id, text, showFrom, showUntil, pinned FROM announcements WHERE showFrom <= ? AND showUntil >= ? ORDER BY pinned DESC, showFrom DESC, id DESC").all(on, on);
        response.json(announcements.map((announcement) => ({ ...announcement, pinned: Boolean(announcement.pinned) })));
    });

    api.patch("/announcements/:id", (request, response) => {
        const id = readId(request.params, "id");
        const changes = readChanges(request.body, { pinned: readBoolean });
        if (!Object.hasOwn(changes, "pinned")) throw badRequest("pinned is required");
        const result = db.prepare("UPDATE announcements SET pinned = ? WHERE id = ? RETURNING id, text, showFrom, showUntil, pinned").get(Number(changes.pinned), id);
        if (result === undefined) throw notFound("Announcement not found");
        response.json({ ...result, pinned: Boolean(result.pinned) });
    });

    api.delete("/announcements/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM announcements WHERE id = ? RETURNING id").get(id);
        if (result === undefined) throw notFound("Announcement not found");
        response.status(204).end();
    });
}
