import { notFound } from "../../shared/errors.js";
import { readWholeNumber } from "../../shared/validation.js";

const priorities = [
    { priority: "urgent", hours: 1 },
    { priority: "high", hours: 4 },
    { priority: "normal", hours: 8 },
    { priority: "low", hours: 24 },
];

export function routes(api) {
    api.get("/targets", (_request, response) => {
        response.json(priorities);
    });

    api.put("/targets/:priority", (request, response) => {
        const target = priorities.find(({ priority }) => priority === request.params.priority);
        if (target === undefined) {
            throw notFound("Priority not found");
        }
        target.hours = readWholeNumber(request.body, "hours", { min: 1, max: 200 });
        response.json({ priority: target.priority, hours: target.hours });
    });
}
