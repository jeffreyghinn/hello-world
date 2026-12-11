import { useState } from "react";
import {
    BrowserRouter,
    Link,
    Navigate,
    Route,
    Routes,
} from "react-router";

import About from "./About";
import Footer from "./Footer";
import Projects from "./Projects";
import ProfilePic from "./ProfilePic";
import WavingHand from "./WavingHand";

function Homepage() {
    return (
        <>
            <ProfilePic />
            <h1>Hello!</h1>
            <About />
            <Projects />
            <Footer />
            <WavingHand />
        </>
    );
}

function SecretPage() {
    const [password, setPassword] = useState("");
    const [isUnlocked, setIsUnlocked] = useState(false);
    const [hasError, setHasError] = useState(false);

    function handleSubmit(event) {
        event.preventDefault();

        if (password === "password") {
            setIsUnlocked(true);
            setHasError(false);
            return;
        }

        setHasError(true);
    }

    return (
        <main className="secret-screen">
            {isUnlocked ? (
                <>
                    <h1>You found the secret page!</h1>
                    <p>A little hidden corner of my website.</p>
                    <Link to="/homepage">Back to the main page</Link>
                </>
            ) : (
                <section className="secret-gate" aria-labelledby="secret-gate-title">
                    <h1 id="secret-gate-title">Enter the password</h1>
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
            )}
        </main>
    );
}

function NotFoundPage() {
    return (
        <main>
            <h1>Page not found</h1>
            <Link to="/homepage">Back to the main page</Link>
        </main>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <Routes>
                <Route
                    path="/"
                    element={<Navigate to="/homepage" replace />}
                />
                <Route path="/homepage" element={<Homepage />} />
                <Route path="/secret" element={<SecretPage />} />
                <Route path="*" element={<NotFoundPage />} />
            </Routes>
        </BrowserRouter>
    );
}
