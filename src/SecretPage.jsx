import { useState } from "react";

import SecretContent from "./SecretContent";
import SecretGate from "./SecretGate";

export default function SecretPage() {
    const [isUnlocked, setIsUnlocked] = useState(false);

    return (
        <main className="secret-screen">
            {isUnlocked ? (
                <SecretContent />
            ) : (
                <SecretGate onUnlock={() => setIsUnlocked(true)} />
            )}
        </main>
    );
}
