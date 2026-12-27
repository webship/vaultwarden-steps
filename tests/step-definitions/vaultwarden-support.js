'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions. It holds what the steps share, and what a project can require
// for steps of its own: the settings (worldParameters.vaultwarden), the accounts of worldParameters.users, the web
// vault's pages (its routes after "#/"), its messages, a row of the vault and its menu, and the admin panel.
//
// The web vault is a single page: every route is an address after "#/", and a step waits for the route and the
// element it needs, never for a fixed time. It encrypts every item in the browser before the server sees it, so an
// account is made and used only through its forms. It calls its API only over HTTPS (even on localhost), so the
// password manager's address is an https one. Its messages are toasts that go after a few seconds, read as they come.

const { Before } = require('@cucumber/cucumber');
const webship = require('webship-js/tests/step-definitions/webship');

const { friendly, failure, gotoUrl, waitBudget, readUntil, smartSettle } = webship;

// The World of the scenario that runs now, for the configured lengths of the waits.
let current = null;
Before(function () {
  current = this;
});

/** A short length of the pack's own: VAULTWARDEN_WAIT_<NAME>, then worldParameters.vaultwarden.waits.<name> (ms), else the lookup length. */
function packWait(name) {
  const fromEnv = Number(process.env[`VAULTWARDEN_WAIT_${name.toUpperCase()}`]);
  const params = current && current.parameters && current.parameters.vaultwarden;
  const fromConfig = Number(params && params.waits && params.waits[name]);
  return fromEnv > 0 ? fromEnv : fromConfig > 0 ? fromConfig : waitBudget(current, 'lookup');
}

// The budgets of the waits (milliseconds): each is a ceiling, not a pause, and each comes from configuration, read for
// the scenario that runs now: `route` is webship-js's page length, `element` and `message` its step length, `lookup`
// its lookup length (waitBudget: WEBSHIP_WAIT_<KIND>, then worldParameters.timeouts.<kind>); `glance`, for a screen
// or a question the web vault shows only sometimes, is the pack's own (worldParameters.vaultwarden.waits.glance).
const WAIT = {
  get route() { return waitBudget(current, 'page'); },
  get element() { return waitBudget(current, 'step'); },
  get message() { return waitBudget(current, 'step'); },
  get lookup() { return waitBudget(current, 'lookup'); },
  get glance() { return packWait('glance'); },
};

/**
 * The settings of the pack, `worldParameters.vaultwarden` in cucumber.js:
 * - `adminToken`: the admin panel's token, from the environment (`VAULTWARDEN_ADMIN_TOKEN`); never in a feature;
 * - `admin`: the admin panel's address (`/admin`).
 */
function settings(world) {
  const own = (world.parameters && world.parameters.vaultwarden) || {};
  return { adminToken: own.adminToken || '', admin: own.admin || '/admin' };
}

/** The password manager's address, the launch URL of cucumber.js, without a trailing slash. */
function base(world) {
  const url = (world.parameters && world.parameters.launchUrl) || world.launchUrl || '';
  if (!url) {
    throw friendly({ message: 'No launch URL is set, so the password manager has no address.', hint: 'Set worldParameters.launchUrl in cucumber.js, or LAUNCH_URL in the environment (an https address).' });
  }
  return String(url).replace(/\/+$/, '');
}

/** A route of the web vault ("vault", "login") as a whole address. */
function route(world, name) {
  return `${base(world)}/#/${String(name).replace(/^[#/]+/, '')}`;
}

/** A path of the server ("/admin", "/alive") as a whole address. */
function absolute(world, where) {
  const text = String(where || '');
  if (/^https?:\/\//i.test(text)) return text;
  return `${base(world)}/${text.replace(/^\/+/, '')}`;
}

/** The route the page shows ("vault", "login", "lock"), without its query. */
function currentRoute(page) {
  const hash = new URL(page.url()).hash.replace(/^#\/?/, '');
  return hash.split('?')[0];
}

/** Wait for a route of the web vault (a regex of its name, or one of several). */
async function waitRoute(page, re, timeout = WAIT.route) {
  await page.waitForURL((u) => re.test(new URL(u).hash.replace(/^#\/?/, '').split('?')[0]), { timeout });
}

/** An account of the users registry in cucumber.js (`worldParameters.users`), by the name a scenario gives it. */
function user(world, handle) {
  const users = (world.parameters && world.parameters.users) || {};
  const entry = users[handle];
  const variable = `VAULTWARDEN_${String(handle).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_PASSWORD`;
  if (!entry) {
    throw friendly({
      message: `The account "${handle}" is not in worldParameters.users. Known accounts: ${Object.keys(users).join(', ') || '(none)'}.`,
      hint: `Add it in cucumber.js: users: { ${handle}: { email: '…', name: '…', password: process.env.${variable} } }.`,
    });
  }
  if (!entry.email || !entry.password) {
    throw friendly({
      message: `The account "${handle}" has no ${entry.email ? 'master password' : 'email'} in worldParameters.users.`,
      hint: `Set worldParameters.users.${handle}.email and .password in cucumber.js, the password from the environment (${variable}): at least 12 characters.`,
    });
  }
  return { handle, email: String(entry.email), password: String(entry.password), name: String(entry.name || entry.email.split('@')[0]) };
}

/** A master password no account has, made for one try and never shown. */
function wrongPassword() {
  return `wrong-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

/** Whether a locator shows within the time (isVisible alone does not wait). */
async function visible(locator, timeout = WAIT.element) {
  return locator.first().waitFor({ state: 'visible', timeout }).then(() => true, () => false);
}

/** Whether a locator is gone within the time (or never there). */
async function gone(locator, timeout = WAIT.element) {
  return locator.first().waitFor({ state: 'hidden', timeout }).then(() => true, () => false);
}

function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function whole(text) {
  return new RegExp(`^\\s*${escapeRegex(text)}\\s*$`);
}

/** The messages the web vault shows now: its toasts and the errors under its fields. */
async function messages(page) {
  return page.evaluate(() => [...document.querySelectorAll('[aria-live], bit-error, .tw-text-danger')]
    .map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean)).catch(() => []);
}

/** Wait until the web vault shows a message that contains the text; returns whether it did. */
async function waitMessage(page, text, timeout = WAIT.message) {
  const needle = String(text).toLowerCase();
  // webship-js's readUntil reads the messages again until one holds the text (they go after a few seconds).
  const said = await readUntil(current, () => messages(page), (list) => list.some((m) => m.toLowerCase().includes(needle)), timeout);
  return !!said && said.some((m) => m.toLowerCase().includes(needle));
}

/** Forget whoever is signed in, in this browser only (the web vault keeps its session in the page's storage). */
async function forget(world) {
  const page = world.page;
  await page.context().clearCookies();
  if (/^https?:/.test(page.url()) && page.url().startsWith(base(world))) {
    await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* none */ } });
  }
}

/** The screens the web vault shows after a first sign-in (the extension, its tour): passed by. */
async function passOnboarding(page) {
  if (currentRoute(page) === 'setup-extension') {
    await page.getByRole('button', { name: 'Add it later' }).click();
    await Promise.all([waitRoute(page, /^vault$/), page.getByRole('link', { name: 'Skip to web app' }).click()]);
  }
  const skip = page.getByRole('button', { name: 'Skip', exact: true });
  if (await visible(skip, WAIT.glance)) await skip.click();
}

/** The server's sign-in rate limit reached: a test server needs it raised. */
function rateLimited(page, said) {
  return failure(page, `The password manager refuses to answer so many sign-ins: it says "${said.join('", "')}".`, {
    hint: 'A test server needs its rate limits raised (LOGIN_RATELIMIT_SECONDS=1, LOGIN_RATELIMIT_MAX_BURST=1000, the same for ADMIN_ and UNAUTHENTICATED_): a suite signs in many times a minute.',
  });
}

/**
 * Whether an account signs in with its own master password (then forgotten again): the way to know it is there
 * without the server's admin token.
 */
async function signsIn(world, handle) {
  const who = user(world, handle);
  await sendSignIn(world, who.email, who.password);
  const page = world.page;
  // The web vault's answer: the vault opened, or a message. webship-js's readUntil reads it again until one comes.
  const read = async () => ({ route: currentRoute(page), said: await messages(page) });
  const answered = (a) => /^(vault|setup-extension)$/.test(a.route)
    || a.said.some((m) => /Rate limit|Too many requests|Invalid master password|Invalid username or password|An error has occurred/i.test(m));
  const answer = await readUntil(world, read, answered, WAIT.route);
  if (!answer) return false;
  if (/^(vault|setup-extension)$/.test(answer.route)) { await forget(world); return true; }
  if (answer.said.some((m) => /Rate limit|Too many requests/i.test(m))) throw rateLimited(page, answer.said);
  return false;
}

/**
 * Sign an account up through the web vault's forms: its email and name, then its master password (the breach check
 * unticked, so nothing is asked of another site). Returns 'made', or 'there' when the server says the account
 * exists already; anything else fails with what the web vault says.
 */
async function signUp(world, handle) {
  const who = user(world, handle);
  const page = world.page;
  await gotoUrl(page, route(world, 'login'));
  await forget(world);
  // A fresh start of the web vault, so nothing of an earlier sign-in stays in its memory.
  await gotoUrl(page, route(world, 'signup'));
  await page.reload();
  await page.getByLabel(/Email address/).first().fill(who.email);
  await page.getByLabel(/^Name/).first().fill(who.name);
  await Promise.all([waitRoute(page, /^finish-signup$/), page.getByRole('button', { name: 'Continue' }).click()]);
  const passwords = page.locator('input[type=password]');
  await passwords.nth(0).fill(who.password);
  await passwords.nth(1).fill(who.password);
  const breach = page.getByRole('checkbox', { name: /breach/i });
  if (await breach.isChecked().catch(() => false)) await breach.uncheck();
  await page.getByRole('button', { name: 'Create account' }).click();
  // The web vault's answer: the vault opened, or a message. webship-js's readUntil reads it again until one comes.
  const read = async () => ({ route: currentRoute(page), said: await messages(page) });
  const answered = (a) => /^(setup-extension|vault)$/.test(a.route) || a.said.some((m) => /already exists|Rate limit|Too many requests/i.test(m) || /^Error/.test(m));
  const answer = await readUntil(world, read, answered, WAIT.route);
  if (answer && answered(answer)) {
    const said = answer.said;
    if (/^(setup-extension|vault)$/.test(answer.route)) return 'made';
    if (said.some((m) => /already exists/i.test(m))) return 'there';
    if (said.some((m) => /Rate limit|Too many requests/i.test(m))) throw rateLimited(page, said);
    throw failure(page, `The password manager did not make the account "${handle}" (${who.email}): it says "${said.filter((m) => /^Error/.test(m)).join('", "')}".`, {
      hint: 'Signups must be open on the server (SIGNUPS_ALLOWED=true), and the master password at least 12 characters.',
    });
  }
  throw failure(page, `The password manager did not answer the signup of "${handle}" (${who.email}) within ${WAIT.route / 1000} s.`, { hint: 'Check that the server is up and served over HTTPS.' });
}

/** Sign an account in through the web vault's two forms (email, then master password), whoever was signed in before. */
async function signIn(world, handle) {
  const who = user(world, handle);
  const page = world.page;
  await sendSignIn(world, who.email, who.password);
  try {
    await waitRoute(page, /^(vault|setup-extension)$/);
  } catch (e) {
    const said = await messages(page);
    throw failure(page, `The password manager did not sign "${handle}" (${who.email}) in${said.length ? `: it says "${said.join('", "')}"` : ''}.`, {
      hint: `Check worldParameters.users.${handle} in cucumber.js (its master password from the environment), and that the account is there: Given the password manager has the account "${handle}"`,
    });
  }
  await passOnboarding(page);
}

/** The sign-in forms sent with an email and a master password, the answer not waited for. */
async function sendSignIn(world, email, password) {
  const page = world.page;
  await gotoUrl(page, route(world, 'login'));
  await forget(world);
  await gotoUrl(page, route(world, 'login'));
  await page.reload();
  const emailField = page.getByLabel(/Email address/).first();
  await emailField.fill(email);
  await page.getByRole('button', { name: 'Continue' }).click();
  const master = page.locator('input[type=password]').first();
  await master.waitFor({ state: 'visible', timeout: WAIT.element });
  await master.fill(password);
  await page.getByTestId('login-submit-button').or(page.getByRole('button', { name: 'Log in with master password' })).first().click();
}

/** The vault's menu of new things, opened ("Add" in the web vault 2026.10, "New" in 2026.4), and one of them chosen. */
async function addMenu(page, what) {
  await page.getByRole('button', { name: /^(?:Add|New)$/ }).first().click();
  await page.getByRole('menuitem', { name: what, exact: true }).click();
}

/** The account menu of the web vault's header, opened. */
async function openAccountMenu(page) {
  await page.locator('header button[aria-haspopup=menu]').last().click();
}

/** The vault's list, all items (or the trash), the search cleared. */
async function openList(world, which = 'all') {
  const page = world.page;
  if (currentRoute(page) !== 'vault') {
    await gotoUrl(page, route(world, 'vault'));
    await waitRoute(page, /^(vault|login|lock)$/);
  }
  if (currentRoute(page) !== 'vault') {
    throw failure(page, 'The vault is not open: nobody is signed in, or the vault is locked.', { hint: 'Sign in first: Given I am signed in to the password manager as "tester"' });
  }
  await page.getByRole('button', { name: which === 'trash' ? 'Filter: Trash' : 'Filter: All items' }).click();
  const search = page.getByPlaceholder(/Search/).first();
  if (await search.inputValue().catch(() => '')) await search.fill('');
  await page.locator('table').first().waitFor({ timeout: WAIT.element });
}

/** The rows of the vault's list: their item names, as shown. */
async function rows(page) {
  // The list draws its rows again after a change: the page settles first (webship-js's smartSettle).
  await smartSettle(page, WAIT.lookup);
  return page.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => (tr.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
}

/** The row of an item by its name. */
function rowOf(page, name) {
  return page.getByRole('row').filter({ has: page.getByRole('button', { name: whole(name) }) }).first();
}

/** An action of an item's "More options" menu, then its confirmation, then the message it shows. */
async function itemAction(world, name, action, done, which = 'all') {
  const page = world.page;
  await openList(world, which);
  const row = rowOf(page, name);
  if (!(await visible(row))) {
    throw failure(page, `The ${which === 'trash' ? 'trash' : 'vault'} lists no item "${name}": ${(await rows(page)).join('; ') || 'it is empty'}.`, {
      hint: which === 'trash' ? 'An item reaches the trash with: When I delete the item "…"' : 'Add it first: When I add the login "…" for "…"',
    });
  }
  // "More options" in the web vault 2026.10, "Options" in 2026.4.
  await row.getByRole('button', { name: /^(?:More options|Options)$/ }).click();
  await page.getByRole('menuitem', { name: action }).click();
  const yes = page.getByRole('button', { name: 'Yes', exact: true });
  if (await visible(yes, WAIT.glance)) await yes.click();
  if (done && !(await waitMessage(page, done))) {
    throw failure(page, `The password manager did not say "${done}" after "${action}" on "${name}": it says "${(await messages(page)).join('", "') || 'nothing'}".`, {
      hint: 'Check the item\'s name, and that the vault is open.',
    });
  }
}

/** Sign in to the admin panel with a token (the settings' own by default); returns the page's text. */
async function adminSignIn(world, token) {
  const page = world.page;
  const own = settings(world);
  const value = token === undefined ? own.adminToken : token;
  if (!value) {
    throw friendly({ message: 'No admin token is set, so the admin panel cannot be opened.', hint: 'Set worldParameters.vaultwarden.adminToken in cucumber.js, from the environment (VAULTWARDEN_ADMIN_TOKEN).' });
  }
  await gotoUrl(page, absolute(world, `${own.admin}/logout`));
  await gotoUrl(page, absolute(world, own.admin));
  await page.locator('input[type=password]').first().fill(value);
  await Promise.all([page.waitForEvent('load', { timeout: WAIT.route }), page.locator('button[type=submit], input[type=submit]').first().click()]);
  return page.locator('body').innerText();
}

module.exports = {
  WAIT, visible, gone, settings, base, route, absolute, currentRoute, waitRoute, user, wrongPassword, escapeRegex, whole, messages,
  waitMessage, forget, signsIn, passOnboarding, signUp, signIn, sendSignIn, addMenu, openAccountMenu, openList, rows, rowOf, itemAction,
  adminSignIn,
};
