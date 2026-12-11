import { Link } from "react-router";

export default function SecretContent() {
    return (
        <>
            <h1>You found the secret page!</h1>
            <p>A little hidden corner of my website.</p>
            <Link to="/homepage">Back to the main page</Link>
        </>
    );
}
