import { Link, NavLink } from "react-router";
import { appName } from "../app-info.js";
import ColorSwitch from "./ColorSwitch.jsx";
import { brandPicture, groupMenu, pictures } from "../menu-groups.js";

function Picture({ name }) {
    return <svg className="menu-picture" viewBox="0 0 24 24" aria-hidden="true"><path d={pictures[name]} /></svg>;
}

export default function SideMenu({ menu }) {
    return (
        <header className="site-header">
            <Link className="brand" to="/"><Picture name={brandPicture} />{appName}</Link>
            <nav aria-label="Main">
                {groupMenu(menu).map((group) => (
                    <div className="menu-group" key={group.title}>
                        {group.title && <p className="menu-title">{group.title}</p>}
                        {group.entries.map((entry) => (
                            <NavLink key={entry.to} to={entry.to}><Picture name={entry.picture} />{entry.label}</NavLink>
                        ))}
                    </div>
                ))}
            </nav>
            <ColorSwitch />
        </header>
    );
}
