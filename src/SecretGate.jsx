import { useState } from "react";

export default function SecretGate({ onUnlock }) {
    const [password, setPassword] = useState("");
    const [hasError, setHasError] = useState(false);

    function handleSubmit(event) {
        event.preventDefault();

        if (password === "password") {
            setHasError(false);
            onUnlock();
            return;
        }

        setHasError(true);
    }

    return (
        <section className="secret-gate" aria-labelledby="secret-gate-title">
            <h1 id="secret-gate-title">Enter password</h1>
            <form className="password-form" onSubmit={handleSubmit}>
                <label htmlFor="secret-password">Password</label>
                <input
                    id="secret-password"
                    type="password"
                    value={password}
                    aria-invalid={hasError}
                    aria-describedby={hasError ? "password-error" : undefined}
                    onChange={(event) => {
                        setPassword(event.target.value);
                        setHasError(false);
                    }}
                />
                <button type="submit">View page</button>
                {hasError && (
                    <p
                        className="password-error"
                        id="password-error"
                        role="alert"
                    >
                        Incorrect password. Try again.
                    </p>
                )}
            </form>
        </section>
    );
}
