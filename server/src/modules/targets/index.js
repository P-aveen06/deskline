import { notFound } from "../../shared/errors.js";
import { readChoice, readDate, readTime, readWholeNumber } from "../../shared/validation.js";

const defaults = [
    { priority: "urgent", hours: 1 },
    { priority: "high", hours: 4 },
    { priority: "normal", hours: 8 },
    { priority: "low", hours: 24 },
];

export const tables = `
    CREATE TABLE IF NOT EXISTS target_hours (
        priority TEXT PRIMARY KEY,
        hours INTEGER NOT NULL
    )
`;

function prioritiesFor(db) {
    return defaults.map(({ priority, hours }) => ({
        priority,
        hours: db.prepare("SELECT hours FROM target_hours WHERE priority = ?").get(priority)?.hours ?? hours,
    }));
}

function calculateDue(dateText, timeText, hours) {
    const date = new Date(`${dateText}T00:00:00Z`);
    let day = date.getUTCDay();
    let minute = Number(timeText.slice(0, 2)) * 60 + Number(timeText.slice(3));
    const nextWorkingDay = () => {
        date.setUTCDate(date.getUTCDate() + 1);
        day = date.getUTCDay();
        while (day === 0 || day === 6) {
            date.setUTCDate(date.getUTCDate() + 1);
            day = date.getUTCDay();
        }
        minute = 9 * 60;
    };

    if (day === 0 || day === 6) {
        while (day === 0 || day === 6) {
            date.setUTCDate(date.getUTCDate() + 1);
            day = date.getUTCDay();
        }
        minute = 9 * 60;
    } else if (minute >= 17 * 60) {
        nextWorkingDay();
    } else if (minute < 9 * 60) {
        minute = 9 * 60;
    }

    let remaining = hours * 60;
    while (remaining > 0) {
        const available = 17 * 60 - minute;
        if (remaining <= available) {
            minute += remaining;
            remaining = 0;
        } else {
            remaining -= available;
            nextWorkingDay();
        }
    }
    return {
        dueOn: date.toISOString().slice(0, 10),
        dueAt: `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`,
    };
}

export function answerBy(db, ticket) {
    const hours = prioritiesFor(db).find((target) => target.priority === ticket.priority).hours;
    return calculateDue(ticket.openedOn, "09:00", hours);
}

export function routes(api, db) {
    api.get("/targets/due", (request, response) => {
        const priority = readChoice(request.query, "priority", ["low", "normal", "high", "urgent"]);
        const date = readDate(request.query, "date");
        const time = readTime(request.query, "time");
        const { hours } = prioritiesFor(db).find((target) => target.priority === priority);
        response.json({ priority, hours, ...calculateDue(date, time, hours) });
    });

    api.get("/targets", (_request, response) => {
        response.json(prioritiesFor(db));
    });

    api.put("/targets/:priority", (request, response) => {
        const target = defaults.find(({ priority }) => priority === request.params.priority);
        if (target === undefined) {
            throw notFound("Priority not found");
        }
        const hours = readWholeNumber(request.body, "hours", { min: 1, max: 200 });
        db.prepare(`INSERT INTO target_hours (priority, hours) VALUES (?, ?)
            ON CONFLICT(priority) DO UPDATE SET hours = excluded.hours`).run(target.priority, hours);
        response.json({ priority: target.priority, hours });
    });
}
