import { badRequest } from "../../shared/errors.js";
import { readDate } from "../../shared/validation.js";

const PRIORITIES = ["urgent", "high", "normal", "low"];

export function routes(api, db) {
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
