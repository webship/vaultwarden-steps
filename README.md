# vaultwarden-steps

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/vaultwarden-steps) · [GitHub](https://github.com/webship/vaultwarden-steps) · [Issues](https://github.com/webship/vaultwarden-steps/issues) · [Releases](https://github.com/webship/vaultwarden-steps/releases) · [Docs](https://webship.co/docs/webship-js/2.0.x/vaultwarden-step-definitions) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

<p align="center"><img src="https://raw.githubusercontent.com/webship/vaultwarden-steps/2.0.x/assets/logo.svg" alt="Vaultwarden logo" width="96"></p>

Cucumber step definitions for Vaultwarden, the self-hosted password manager server, and the web vault it serves, for
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js.

The web vault is a single page that encrypts every item in the browser before the server sees it, so an account is
made and used only through its forms. The steps do what a person does in it and read what a person reads, and wait
for the web vault's route and the element they need, never for a fixed time:

- **accounts:** signed up through the web vault's two forms when they are not there (the breach check unticked, so a
  run asks nothing of another site), signed in and out, a wrong master password refused at the sign-in and at the
  lock screen, the vault locked and unlocked, and what the password manager says;
- **logins:** added through the web vault's own dialog, with a password from its own generator when asked and in a
  folder when named, listed and found by the search, sent to the trash, restored, and deleted for good;
- **folders:** added, deleted, and read among the vault's filters;
- **the admin panel** (`/admin`): signed in with its token, a wrong token refused, its accounts listed and deleted;
- **the server:** its health answer (`/alive`); its JSON configuration through webship-js's own API steps.

No step phrase names the platform: a scenario reads `Given I am signed in to the password manager as "tester"` and
`When I add the login "Webship mail" for "webship-user" with a generated password`.

## Requirements

- Node.js 24 or newer.
- webship-js 2.0.20 or newer.
- A Vaultwarden server **served over HTTPS**: the web vault calls its API only over HTTPS, even on localhost ("Insecure
  URL not allowed. All URLs must use HTTPS."). A self-signed certificate is fine for a test server: webship-js's
  `playwright.config.ts` has `ignoreHTTPSErrors: true`.
- Signups open (`SIGNUPS_ALLOWED=true`) for the accounts a suite signs up, and the sign-in and admin rate limits raised
  for a test server (`LOGIN_RATELIMIT_SECONDS=1`, `LOGIN_RATELIMIT_MAX_BURST=1000`, and the same for `ADMIN_` and, from 1.37,
  `UNAUTHENTICATED_`): a suite signs in many times a minute, and the defaults answer 429 within its second run.
- Vaultwarden 1.37 and 1.36 are the two lines this pack is proven on, with the web vault each bundles (2026.10.1 and
  2026.4.1).

## Install

```bash
npm install --save-dev webship-js @webship-js/vaultwarden-steps
```

List its step definitions in `cucumber.js`, after webship-js's own, and name the accounts in its world parameters,
their master passwords and the admin token from the environment:

```js
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/vaultwarden-steps/tests/step-definitions/**/*.js',
  'tests/step-definitions/**/*.js',
],
worldParameters: {
  launchUrl: 'https://vault.example.test',
  users: {
    tester: { email: 'webship-tester@example.com', name: 'Webship Tester', password: process.env.VAULTWARDEN_TESTER_PASSWORD },
  },
  vaultwarden: {
    adminToken: process.env.VAULTWARDEN_ADMIN_TOKEN,
  },
},
```

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the [`@webship.co/workspace-vaultwarden`](https://webship.co/docs/webship-workspace/1.0.x/plugins/vaultwarden) plugin builds a site and wires this pack into its tests: see [its Install section](https://github.com/webship/workspace-vaultwarden#install).

## Quick start

```gherkin
Feature: The vault
  Background:
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"

  Scenario: A login added, found, and deleted for good
    When I add the login "Webship mail" for "webship-user" with a generated password
    Then the vault should list "Webship mail" for "webship-user"
    When I search the vault for "Webship mail"
    Then the vault search should find "Webship mail"
    When I delete the item "Webship mail"
    Then the trash should list "Webship mail"
    When I delete the item "Webship mail" for good
    Then the trash should not list "Webship mail"
```

## From nothing to a green run

```bash
git clone https://github.com/webship/vaultwarden-steps && cd vaultwarden-steps
npm ci && npx playwright install chromium
export VAULTWARDEN_ADMIN_TOKEN="$(openssl rand -hex 24)"
export VAULTWARDEN_TESTER_PASSWORD="$(openssl rand -hex 24)" VAULTWARDEN_OTHER_PASSWORD="$(openssl rand -hex 24)"
bash .github/scripts/build-demo.sh 1.37.5     # https://localhost:8610   (1.36.0: https://localhost:8611)
npx cucumber-js                               # LINE=1.36.0 for the other line
npm run test:must-fail
bash .github/scripts/remove-demo.sh 1.37.5
```

The demo is the official image of the line by its digest, with the web vault it bundles, under an init, its own TLS
with a self-signed certificate made at the build, signups open, the rate limits raised, and the admin token given to
the server only as its argon2 hash (made by the server's own `hash` command). The token and the passwords come from
the environment, never from a command line.

### What the suite tests

Four features, nine scenarios: accounts (signed in, locked, unlocked, signed out; a wrong master password at the
sign-in and at the lock screen), logins (added with a generated password, found, deleted for good; restored from the
trash), folders (a login in a folder, the folder deleted), and the admin panel and the server (a wrong token refused,
an account listed and deleted, `/alive` and `/api/config`). Eleven must-fail scenarios check that each assertion fails
when it should, with its message and a hint.

## Settings

`worldParameters.vaultwarden` in `cucumber.js`:

| Setting | Default | What it is |
| --- | --- | --- |
| `adminToken` | none | The admin panel's token, from the environment (`VAULTWARDEN_ADMIN_TOKEN`); the admin steps need it. |
| `waits.glance` | webship-js's lookup length | How long, in milliseconds, a step looks for a screen or a question the web vault shows only sometimes (the tour's "Skip", a "Yes"). `VAULTWARDEN_WAIT_GLANCE` wins; 2000 in the pack's own `cucumber.js`. |

The other waits are webship-js's lengths, `worldParameters.timeouts` in milliseconds (`WEBSHIP_WAIT_<KIND>` wins): `lookup` (5 s), `step` for an element or a message (15 s in this repository), `page` for the web vault going to a screen (30 s). The pack needs webship-js 2.0.23 or later.
| `admin` | `/admin` | The admin panel's address. |

`worldParameters.users.<account>`: `email`, `name` (shown in the web vault's header) and `password` (the master
password, at least 12 characters, from the environment).

## Steps

28 step definitions; each has five examples in its JSDoc block.

### `vaultwarden-accounts.steps.js` (10)

- `Given the password manager has the account "<account>"`: signed up through the forms when it does not sign in.
- `Given I am signed in to the password manager as "<account>"`: whoever was signed in forgotten first; the extension
  page and the tour passed by.
- `When I try to sign in to the password manager as "<account>" with a wrong master password`
- `Then the password manager should say "<message>"`: a toast or a field's error that contains it.
- `When I lock the vault` / `When I unlock the vault as "<account>"`
- `When I try to unlock the vault with a wrong master password`
- `Then the vault should be locked` / `unlocked`
- `When I sign out of the password manager` / `Then I should not be signed in to the password manager`

### `vaultwarden-items.steps.js` (9)

- `When I add the login "<name>" for "<user name>"` (`with a generated password`) (`in the folder "<folder>"`)
- `Then the vault should list "<name>"` (`for "<user name>"`) / `Then the vault should not list "<name>"`
- `When I search the vault for "<text>"` / `Then the vault search should find "<name>"` / `should find nothing`
- `When I delete the item "<name>"`: to the trash. `When I delete the item "<name>" for good`: from the trash.
- `When I restore the item "<name>"` / `Then the trash should list "<name>"` / `should not list`

### `vaultwarden-folders.steps.js` (3)

- `When I add the folder "<name>"` / `When I delete the folder "<name>" from the vault`
- `Then the vault should have the folder "<name>"` / `should not have`

### `vaultwarden-admin.steps.js` (6)

- `Given I am signed in to the admin panel`: with `worldParameters.vaultwarden.adminToken`.
- `When I try the admin panel with a wrong token` / `Then the admin panel should refuse the token`
- `Then the admin panel should list the account "<account>"` / `should not list`
- `When I delete the account "<account>" in the admin panel`: its email typed in the panel's prompt.
- `Then the password manager's server should be alive`: `/alive` answers 200.

## Users and roles

The accounts this suite signs in as, each with a real role of Vaultwarden (the build makes them with its own tools).

| User | Role in Vaultwarden | What they can do |
| --- | --- | --- |
| `tester` | user (personal vault) | Own vault |
| `other` | user (personal vault) | Second vault, sharing target |

Roles as Vaultwarden documents them: https://bitwarden.com/help/user-types-access-control/

## The accounts

The demo starts with none: the suite signs up `tester` and `other` itself (`Given the password manager has the account
"…"`: an account that signs in with its own master password is there; any other is signed up), their master
passwords from `VAULTWARDEN_TESTER_PASSWORD` and `VAULTWARDEN_OTHER_PASSWORD`. A wrong master password or token is
made by the step for one try. CI makes the passwords and the admin token for each run and masks them; they are never
in the code or on a command line. A failure says the account and what the web vault says, never a password.

## What a run leaves behind

The account `tester`. The admin scenario deletes `other` (signed up again by the next run). Every login and folder a
scenario adds, it deletes for good; the must-fail scenarios only read, or are refused.

## The console

The suite runs in webship-js's `fail` mode, and lets through exactly (`IGNORED` in `cucumber.js`):

- two lines the stock web vault logs around signing in and out and locking: `Unhandled error in angular Error: Null or
  undefined account` and `Unhandled error in angular Error: You cannot build a user key without a valid UserId,
  building for key organizations_organizations`;
- the refusals its scenarios ask for on purpose: the 400 of a wrong master password at `/identity/connect/token`, the
  401 of a wrong token at `/admin`, the web vault's `r` it logs with each refused request, and its failed decryption
  at the lock screen.

## Phrases shared with other packs

None. Checked before the release against the 71 published packs and the Superset and Flask packs: no example or feature
step of this pack matches another pack's definition, and no step of theirs matches one of this pack's. Three phrases
were renamed for it: `the vault search should find …` (not `the search should find …`) and `I delete the folder "…"
from the vault` (not `I delete the folder "…"`).

## Findings

From the reading, the exploration and the runs on both lines:

1. **HTTPS even on localhost:** over plain http the web vault refuses its own API ("Insecure URL not allowed. All URLs
   must use HTTPS."), a check of its own, not the browser's secure-context rule.
2. **The breach check is ticked by default** at signup and asks another site on submit: the steps untick it.
3. **After a signup** the web vault shows an extension page ("Add it later", then "Skip to web app"), a tour (Skip)
   and a checklist; a later sign-in goes to the vault.
4. **A second signup of an email** is refused: "Registration not allowed or user already exists" (and a 400 in the
   console), so the account step signs in first.
5. **The default rate limits** answer 429 within the second run of a suite; 1.37 adds a third one, for requests made
   before signing in (the prelogin among them).
6. **A folder's edit button** shows only when its filter is selected.
7. **The admin panel's user delete** asks for the user's email in a prompt.
8. **Measured** (the official images, under an init): about 21 MiB at the start, 45 MiB (1.37.5) and 163 MiB (1.36.0) after
   several runs of the suite; up in 2 s; a stop in 2.3 s (1.37.5) and 0.3 s
   (1.36.0), exit 0 ("Received SIGTERM, initiating graceful shutdown"); the suite in about 70 s on either line.
9. **The two web vaults differ:** 2026.4 (1.36.0) names its menu of new things "New" and an item's menu "Options"
   (2026.10: "Add", "More options"), shows the extension page at every sign-in, picks a folder from another kind of
   list, and logs a failed unlock under another name. The steps take either.

## Testing this package

```bash
npm run test:examples   # every example of every step matches its own definition only; every feature step one
npm run test:paths      # a feature or a scenario named on the command line runs alone
npx cucumber-js --dry-run
```

CI, for each line (1.37.5 and 1.36.0), builds the demo from nothing and runs the suite twice and then the must-fail
assertions.

## Sponsor

Webship-js, its step packs, Webship Workspace and its plugins are free and open source. If they help your team, please [sponsor Webship](https://webship.co/sponsor). Sponsorship keeps them working with every new release of the platforms they test.

## License

MIT. The pack carries no code of Vaultwarden (AGPL-3.0) or of its web vault (GPL-3.0): the demo pulls the official
image at the run.

## Logo

The logo is Simple Icons' Vaultwarden icon (`icons/vaultwarden.svg` of simple-icons 16.39.0, CC0-1.0), in the colour
the set lists for it (`#000000`); its path is unmodified. It names the server the pack tests. It is not covered by
this package's licence.
