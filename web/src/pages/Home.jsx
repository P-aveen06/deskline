import { appName, tagline } from "../app-info.js";

export default function Home({ menu }) {
    return (
        <section>
            <div className="hero">
                <h1>{appName}</h1>
                <p>{tagline}</p>
            </div>
            {menu.length === 0 ? <p className="empty">No pages yet</p> : <p>Choose a page from the menu</p>}
            <h2>Run your desk in three steps</h2>
            <ol className="steps">
                <li>
                    <span className="step-number" aria-hidden="true">1</span>
                    <strong>Write down the first request</strong>
                    <p>Say who asks, what is wrong and how urgent it is.</p>
                </li>
                <li>
                    <span className="step-number" aria-hidden="true">2</span>
                    <strong>Give it to somebody</strong>
                    <p>Then everyone knows who is looking into it.</p>
                </li>
                <li>
                    <span className="step-number" aria-hidden="true">3</span>
                    <strong>Close it when it is done</strong>
                    <p>The reports show how long it took.</p>
                </li>
            </ol>
        </section>
    );
}
