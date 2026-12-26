# Security

Report a vulnerability privately through [GitHub's private vulnerability reporting](https://github.com/priemskiyyy/chime/security/advisories/new), not in a public issue. Include the package and its version, the adapter, platform and options involved, and the smallest example that shows the problem, with push tokens, device identifiers, credentials and personal data removed.

Fixes go into the latest release of each package, as a new patch version with its changelog entry. The advisory is published once that release is on npm.

Chime decides nothing about who may send a notification. A wire envelope that decodes proves its shape, not its sender: authenticate the sender in your backend and your push provider, and treat the data in a notification as untrusted input. A notification action or a press is an observation of what the user tapped, never an authorization. Diagnostics carry no notification content, token or endpoint, but what the application or its provider SDK logs is up to them.
