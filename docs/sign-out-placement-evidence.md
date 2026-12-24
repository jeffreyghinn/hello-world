# Sign-out placement evidence

The GitHub account controls are mounted above the profile picture on the homepage. The sign-out button and signed-in account label render there through a React portal, retaining the existing handler, pending-request disabled state, and unsaved project draft confirmation. Edit projects remains in the projects section. Signed-out visitors do not see the account controls.

## Review performed

Read the current homepage, projects editor, about-me editor, footer, and shared editor styles from main. Checked the prepared changes for a single sign-out button, an account-control target before the profile picture, and an unchanged logout handler.

## Not executed

No build, automated tests, or browser interaction was run in this environment. Browser verification should cover signed-in placement, signed-out visibility, draft-discard cancellation, successful sign-out, failed sign-out, and disabled controls during project requests.

The inherited Preview origin configuration remains unchanged. A new branch Preview needs its own exact SITE_ORIGIN and matching GitHub callback before authenticated browser testing; CONTENT_BRANCH remains main.
