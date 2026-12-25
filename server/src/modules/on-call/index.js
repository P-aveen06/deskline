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

    api.get("/on-call/day", (request, response) => {
        const date = readDate(request.query, "date");
        const shift = db.prepare(`
            SELECT person FROM on_call_shifts WHERE firstDay <= ? AND lastDay >= ?
        `).get(date, date);
        response.json({ date, person: shift?.person ?? null });
    });

    api.get("/on-call/gaps", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) {
            throw badRequest("from must not be after to");
        }

        const shifts = db.prepare(`
            SELECT firstDay, lastDay FROM on_call_shifts
            WHERE firstDay <= ? AND lastDay >= ? ORDER BY firstDay
        `).all(to, from);
        const gaps = [];
        let nextDay = from;
        const addDays = (day, count) => {
            const date = new Date(`${day}T00:00:00Z`);
            date.setUTCDate(date.getUTCDate() + count);
            return date.toISOString().slice(0, 10);
        };
        const addGap = (firstDay, lastDay) => {
            const days = Math.round((new Date(`${lastDay}T00:00:00Z`) - new Date(`${firstDay}T00:00:00Z`)) / 86400000) + 1;
            gaps.push({ firstDay, lastDay, days });
        };

        for (const shift of shifts) {
            if (shift.firstDay > nextDay) {
                addGap(nextDay, addDays(shift.firstDay, -1));
            }
            if (shift.lastDay >= nextDay) {
                nextDay = addDays(shift.lastDay, 1);
            }
            if (nextDay > to) {
                break;
            }
        }
        if (nextDay <= to) {
            addGap(nextDay, to);
        }
        response.json(gaps);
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
