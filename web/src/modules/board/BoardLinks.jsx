import { Link } from "react-router";

const ways = ["status", "person", "priority"];
const labels = { status: "By status", person: "By person", priority: "By priority" };

export default function BoardLinks({ way, who, agents, whoExplicit }) {
    const people = [{ id: "all", name: "Everybody" }, { id: "nobody", name: "Nobody yet" }, ...agents.map((agent) => ({ id: String(agent.id), name: agent.name }))];
    const whoQuery = who === "all" && !whoExplicit ? "" : `&who=${who}`;
    return (
        <div className="board-links">
            <nav className="switch-links" aria-label="Columns">
                {ways.map((value) => (
                    <Link key={value} className="switch-link" to={`/board?by=${value}${whoQuery}`} aria-current={way === value ? "true" : undefined}>
                        {labels[value]}
                    </Link>
                ))}
            </nav>
            <nav className="switch-links" aria-label="People">
                {people.map((person) => (
                    <Link key={person.id} className="switch-link" to={`/board?by=${way}&who=${person.id}`} aria-current={who === person.id ? "true" : undefined}>
                        {person.name}
                    </Link>
                ))}
            </nav>
        </div>
    );
}
