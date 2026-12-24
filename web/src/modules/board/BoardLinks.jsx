import { Link } from "react-router";

const ways = ["status", "person", "priority"];
const labels = { status: "By status", person: "By person", priority: "By priority" };

export default function BoardLinks({ way }) {
    return (
        <nav className="switch-links" aria-label="Columns">
            {ways.map((value) => (
                <Link key={value} className="switch-link" to={`/board?by=${value}`} aria-current={way === value ? "true" : undefined}>
                    {labels[value]}
                </Link>
            ))}
        </nav>
    );
}
