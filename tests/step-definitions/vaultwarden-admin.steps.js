'use strict';

// The admin panel (/admin): signed in with its token (worldParameters.vaultwarden.adminToken, from the environment,
// never in a feature), refused with a wrong one, its users listed and deleted. And the server's own health answer.

const { Given, When, Then } = require('@cucumber/cucumber');
const { failure, gotoUrl, readUntil } = require('webship-js/tests/step-definitions/webship');
const h = require('./vaultwarden-support');

/**
 * Sign in to the admin panel with its token, and wait for its pages (Settings, Users, Diagnostics).
 *
 * Example #1: Given I am signed in to the admin panel
 * Example #2: Given we are signed in to the admin panel
 * Example #3: And I am signed in to the admin panel
 * Example #4: When I am signed in to the admin panel
 * Example #5: * we are signed in to the admin panel
 *
 */
Given(/^(?:I am|we are) signed in to the admin panel$/, async function () {
  const text = await h.adminSignIn(this);
  if (!/Diagnostics/.test(text) || /Invalid admin token/.test(text)) {
    throw failure(this.page, 'The admin panel did not let the token in.', {
      hint: 'Check worldParameters.vaultwarden.adminToken in cucumber.js (VAULTWARDEN_ADMIN_TOKEN): the token whose hash the server has as ADMIN_TOKEN.',
    });
  }
});

/**
 * Try the admin panel with a token it does not have (made by the step, never shown): the form sent, its answer read
 * by the next step.
 *
 * Example #1: When I try the admin panel with a wrong token
 * Example #2: When we try the admin panel with a wrong token
 * Example #3: And I try the admin panel with a wrong token
 * Example #4: Given I try the admin panel with a wrong token
 * Example #5: And we try the admin panel with a wrong token
 *
 */
When(/^(?:I|we) try the admin panel with a wrong token$/, async function () {
  await h.adminSignIn(this, h.wrongPassword());
});

/**
 * The admin panel refuses the token: it says "Invalid admin token" and asks for one again.
 *
 * Example #1: Then the admin panel should refuse the token
 * Example #2: And the admin panel should refuse the token
 * Example #3: Then the admin panel should refuse the token
 * Example #4: And the admin panel should refuse the token
 * Example #5: * the admin panel should refuse the token
 *
 */
Then(/^the admin panel should refuse the token$/, async function () {
  const text = await this.page.locator('body').innerText();
  if (!/Invalid admin token/.test(text) || /Diagnostics/.test(text)) {
    throw failure(this.page, `The admin panel did not refuse the token: it shows "${text.replace(/\s+/g, ' ').slice(0, 160)}".`, {
      hint: 'Try it with a token the server does not have: When I try the admin panel with a wrong token',
    });
  }
});

/**
 * The admin panel's users list an account of the users registry (by its email), or does not.
 *
 * Example #1: Then the admin panel should list the account "tester"
 * Example #2: Then the admin panel should not list the account "other"
 * Example #3: And the admin panel should list the account "other"
 * Example #4: And the admin panel should not list the account "tester"
 * Example #5: * the admin panel should list the account "tester"
 *
 */
Then(/^the admin panel should (not )?list the account "([^"]+)"$/, async function (not, handle) {
  const who = h.user(this, handle);
  const page = this.page;
  await gotoUrl(page, h.absolute(this, `${h.settings(this).admin}/users/overview`));
  const emails = await page.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => (tr.innerText || '').match(/[^\s@]+@[^\s@]+/)).filter(Boolean).map((m) => m[0]));
  const listed = emails.includes(who.email);
  if (!not && !listed) throw failure(page, `The admin panel does not list "${handle}" (${who.email}): it lists ${emails.join(', ') || 'nobody'}.`, {
      hint: 'The account is listed once it has signed up: Given the password manager has the account "…"',
    });
  if (not && listed) throw failure(page, `The admin panel still lists "${handle}" (${who.email}).`, {
      hint: 'Delete it first: When I delete the account "…" in the admin panel',
    });
});

/**
 * Delete an account of the users registry in the admin panel's users (its email typed in the panel's prompt), and
 * wait for "User deleted correctly". Its vault goes with it.
 *
 * Example #1: When I delete the account "other" in the admin panel
 * Example #2: When we delete the account "tester" in the admin panel
 * Example #3: And I delete the account "other" in the admin panel
 * Example #4: Given I delete the account "editor" in the admin panel
 * Example #5: And we delete the account "other" in the admin panel
 *
 */
When(/^(?:I|we) delete the account "([^"]+)" in the admin panel$/, async function (handle) {
  const who = h.user(this, handle);
  const page = this.page;
  await gotoUrl(page, h.absolute(this, `${h.settings(this).admin}/users/overview`));
  const row = page.locator('tbody tr').filter({ hasText: who.email }).first();
  if (!(await h.visible(row, h.WAIT.element))) {
    throw failure(page, `The admin panel lists no account "${handle}" (${who.email}).`, {
      hint: 'The account is listed once it has signed up: Given the password manager has the account "…"',
    });
  }
  const said = [];
  const answer = async (d) => { said.push(d.message()); await (d.type() === 'prompt' ? d.accept(who.email) : d.accept()); };
  page.on('dialog', answer);
  try {
    await row.getByText('Delete User', { exact: true }).click();
    // The panel's answer comes as a browser dialog: webship-js's readUntil waits for it.
    await readUntil(this, () => said.slice(), (list) => list.some((m) => /deleted/i.test(m)), h.WAIT.message);
  } finally {
    page.off('dialog', answer);
  }
  if (!said.some((m) => /deleted/i.test(m))) {
    throw failure(page, `The admin panel did not delete "${handle}" (${who.email})${said.length ? `: it said "${said.join('", "')}"` : ''}.`, {
      hint: 'The panel asks for the account\'s email to confirm: check its email in worldParameters.users.',
    });
  }
});

/**
 * The server answers its health check (/alive) with 200.
 *
 * Example #1: Then the password manager's server should be alive
 * Example #2: And the password manager's server should be alive
 * Example #3: Given the password manager's server should be alive
 * Example #4: Then the password manager's server should be alive
 * Example #5: * the password manager's server should be alive
 *
 */
Then(/^the password manager's server should be alive$/, async function () {
  const res = await this.page.request.get(h.absolute(this, '/alive'), { failOnStatusCode: false });
  if (res.status() !== 200) {
    throw failure(this.page, `The password manager's server answered /alive with ${res.status()}, not 200.`, { hint: 'Check that the server is up, at the launch URL.' });
  }
});
