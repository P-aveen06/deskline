import { badRequest } from "../../shared/errors.js";
import { readDate } from "../../shared/validation.js";

const PRIORITIES = ["urgent", "high", "normal", "low"];

export function routes(api, db) {
    api.get("/reports/days", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) {
            throw badRequest("from must not be after to");
        }
        const dayCount = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000 + 1;
        if (dayCount > 92) {
            throw badRequest("Choose at most 92 days");
        }

        const opened = db.prepare("SELECT openedOn AS date, COUNT(*) AS count FROM tickets WHERE openedOn >= ? AND openedOn <= ? GROUP BY openedOn")
            .all(from, to);
        const solved = db.prepare("SELECT solvedOn AS date, COUNT(*) AS count FROM tickets WHERE solvedOn >= ? AND solvedOn <= ? GROUP BY solvedOn")
            .all(from, to);
        const openedCounts = new Map(opened.map(({ date, count }) => [date, count]));
        const solvedCounts = new Map(solved.map(({ date, count }) => [date, count]));
        const days = [];
        for (let index = 0; index < dayCount; index += 1) {
            const date = new Date(Date.parse(`${from}T00:00:00Z`) + index * 86400000).toISOString().slice(0, 10);
            days.push({ date, openedCount: openedCounts.get(date) ?? 0, solvedCount: solvedCounts.get(date) ?? 0 });
        }
        response.json(days);
    });

    api.get("/reports/tickets", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) {
            throw badRequest("from must not be after to");
        }

        const openedCount = db.prepare("SELECT COUNT(*) AS count FROM tickets WHERE openedOn >= ? AND openedOn <= ?")
            .get(from, to).count;
        const solvedCount = db.prepare("SELECT COUNT(*) AS count FROM tickets WHERE solvedOn >= ? AND solvedOn <= ?")
            .get(from, to).count;
        const average = db.prepare(`
            SELECT AVG(julianday(solvedOn) - julianday(openedOn)) AS averageDays
            FROM tickets WHERE solvedOn >= ? AND solvedOn <= ?
        `).get(from, to).averageDays;
        const priorityCounts = db.prepare(`
            SELECT priority, COUNT(*) AS count FROM tickets
            WHERE openedOn >= ? AND openedOn <= ? GROUP BY priority
        `).all(from, to);
        const counts = new Map(priorityCounts.map(({ priority, count }) => [priority, count]));

        response.json({
            openedCount,
            solvedCount,
            averageDays: average === null ? null : Math.round(average * 10) / 10,
            byPriority: PRIORITIES.map((priority) => ({ priority, count: counts.get(priority) ?? 0 })),
        });
    });
}
