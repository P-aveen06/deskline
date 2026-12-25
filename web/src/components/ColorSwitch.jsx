import { useLayoutEffect, useState } from "react";

const storageKey = "deskline.colors";
const choices = ["light", "dark", "auto"];

function readChoice() {
    try {
        const saved = window.localStorage.getItem(storageKey);
        return choices.includes(saved) ? saved : "auto";
    } catch {
        return "auto";
    }
}

export default function ColorSwitch() {
    const [colors, setColors] = useState(readChoice);

    useLayoutEffect(() => {
        document.documentElement.dataset.colors = colors;
    }, [colors]);

    function choose(value) {
        setColors(value);
        try {
            window.localStorage.setItem(storageKey, value);
        } catch {
            // Keep the current selection even when storage is unavailable.
        }
    }

    return (
        <fieldset className="color-switch">
            <legend>Colors</legend>
            {choices.map((choice) => (
                <label key={choice}>
                    <input type="radio" name="colors" value={choice} checked={colors === choice} onChange={() => choose(choice)} />
                    {choice[0].toUpperCase() + choice.slice(1)}
                </label>
            ))}
        </fieldset>
    );
}
