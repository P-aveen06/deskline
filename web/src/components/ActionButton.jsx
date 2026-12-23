import { useState } from "react";

export default function ActionButton({ children, variant = "secondary", onClick, onError, disabled = false, type = "button" }) {
    const [pending, setPending] = useState(false);

    async function handleClick(event) {
        if (type === "submit") return;
        event.preventDefault();
        setPending(true);
        try {
            await onClick();
        } catch (failure) {
            onError(failure);
        } finally {
            setPending(false);
        }
    }

    return (
        <button type={type} className={`button ${variant}`} disabled={pending || disabled} onClick={handleClick}>
            {children}
        </button>
    );
}
