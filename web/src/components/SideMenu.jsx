import { Link, NavLink } from "react-router";
import { appName } from "../app-info.js";
import { brandPicture, groupMenu } from "../menu-groups.js";

function Picture({ picture }) {
    return <svg className="menu-picture" viewBox="0 0 24 24" aria-hidden="true"><path d={picture.d} /></svg>;
}

export default function SideMenu({ menu }) {
    return (
        <header className="site-header">
            <Link className="brand" to="/">
                <Picture picture={brandPicture} />
                {appName}
            </Link>
            <nav aria-label="Main">
                {groupMenu(menu).map((group) => (
                    <div className="menu-group" key={group.title}>
                        {group.title && <p className="menu-title">{group.title}</p>}
                        {group.entries.map((entry) => (
                            <NavLink key={entry.to} to={entry.to}>
                                <Picture picture={entry.picture} />
                                {entry.label}
                            </NavLink>
                        ))}
                    </div>
                ))}
            </nav>
        </header>
    );
}
