import { conflict, notFound, badRequest } from "../../shared/errors.js";
import { readDate, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS on_call_shifts (
        id INTEGER PRIMARY KEY,
        person TEXT NOT NULL,
        firstDay TEXT NOT NULL,
        lastDay TEXT NOT NULL
    )
`;

function shiftFromRow(row) {
    const first = new Date(`${row.firstDay}T00:00:00Z`);
    const last = new Date(`${row.lastDay}T00:00:00Z`);
    const days = Math.round((last - first) / 86400000) + 1;
    return { id: row.id, person: row.person, firstDay: row.firstDay, lastDay: row.lastDay, days };
}

export function routes(api, db) {
    api.post("/on-call", (request, response) => {
        const person = readText(request.body, "person");
        const firstDay = readDate(request.body, "firstDay");
        const lastDay = readDate(request.body, "lastDay");
        if (lastDay < firstDay) {
            throw badRequest("lastDay must not be before firstDay");
        }
        const overlap = db.prepare(`
            SELECT id FROM on_call_shifts
            WHERE firstDay <= ? AND lastDay >= ?
        `).get(lastDay, firstDay);
        if (overlap !== undefined) {
            throw conflict("Somebody is already on call then");
        }
        const result = db.prepare(`
            INSERT INTO on_call_shifts (person, firstDay, lastDay) VALUES (?, ?, ?)
        `).run(person, firstDay, lastDay);
        response.status(201).json(shiftFromRow({ id: Number(result.lastInsertRowid), person, firstDay, lastDay }));
    });

    api.get("/on-call", (_request, response) => {
        const shifts = db.prepare("SELECT id, person, firstDay, lastDay FROM on_call_shifts ORDER BY firstDay, id")
            .all().map(shiftFromRow);
        response.json(shifts);
    });

    api.delete("/on-call/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM on_call_shifts WHERE id = ?").run(id);
        if (result.changes === 0) {
            throw notFound("Shift not found");
        }
        response.status(204).end();
    });
}
