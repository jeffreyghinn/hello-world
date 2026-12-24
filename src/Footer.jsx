import { FaLinkedin, FaGithub } from "react-icons/fa";

export default function Footer({ session }) {
    const today = new Date().toLocaleDateString(undefined, {
        dateStyle: 'full'
    });
    return (
        <>
        <div className="footer">
            <p>Today is {today}</p>
            {session && !session.authenticated && (
                <p><a href="/api/auth/login">Sign in with GitHub to edit</a></p>
            )}
            <div className="social-icons">
                <a href="https://www.linkedin.com/in/jeffrey-ghinn-440908230/" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn profile">
                    <FaLinkedin size={24} color="currentColor">LinkedIn</FaLinkedin>
                </a>
                <a href="https://github.com/jeffreyghinn" target="_blank" rel="noopener noreferrer" aria-label="GitHub profile">
                    <FaGithub size={24} color="currentColor">GitHub</FaGithub>
                </a>
            </div>
        </div>
    </>
  );
}
