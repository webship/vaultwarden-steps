# vaultwarden-steps

Cucumber step definitions for Vaultwarden, the self-hosted password manager server, and its web vault, for
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js.

A person creates an account with a master password, signs in, locks and unlocks the vault, and keeps login items in
folders; the vault encrypts every item in the browser before the server sees it. The steps do what a person does in
the web vault, read its messages and refusals as a person reads them, open the admin panel with its token, and read the
server's JSON answers. No step phrase names the platform.

The steps, their features, the demo on two lines of Vaultwarden and CI come with the first release, `2.0.0`.
