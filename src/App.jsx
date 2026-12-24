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
import SecretPage from "./SecretPage";
import WavingHand from "./WavingHand";

function Homepage() {
    const [session, setSession] = useState(null);
    const [accountControlsTarget, setAccountControlsTarget] = useState(null);
    return (
        <>
            <div ref={setAccountControlsTarget} />
            <ProfilePic />
            <h1>Hello!</h1>
            <About session={session} />
            <Projects session={session} setSession={setSession} accountControlsTarget={accountControlsTarget} />
            <Footer session={session} />
            <WavingHand />
        </>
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
