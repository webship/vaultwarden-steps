'use strict';

// Accounts: signing up, in and out through the web vault's own forms, locking and unlocking the vault, and what the
// password manager says. Master passwords come from worldParameters.users (the environment), never from a feature;
// a wrong one is made by the step for one try.

const { Given, When, Then } = require('@cucumber/cucumber');
const { failure, gotoUrl } = require('webship-js/tests/step-definitions/webship');
const h = require('./vaultwarden-support');

/**
 * The password manager has an account of the users registry (`worldParameters.users`): signed up through the web
 * vault's forms when it does not sign in with its own master password (the breach check unticked). Nobody is signed in
 * after it.
 *
 * Example #1: Given the password manager has the account "tester"
 * Example #2: And the password manager has the account "other"
 * Example #3: Given the password manager has the account "editor"
 * Example #4: And the password manager has the account "tester"
 * Example #5: * the password manager has the account "admin"
 *
 */
Given(/^the password manager has the account "([^"]+)"$/, async function (handle) {
  if (!(await h.signsIn(this, handle))) await h.signUp(this, handle);
  await h.forget(this);
});

/**
 * Sign an account of the users registry in through the web vault's two forms (its email, then its master password),
 * whoever was signed in before, and wait for the vault (the extension page and the tour passed by).
 *
 * Example #1: Given I am signed in to the password manager as "tester"
 * Example #2: Given we are signed in to the password manager as "other"
 * Example #3: And I am signed in to the password manager as "tester"
 * Example #4: Given I am signed in to the password manager as "editor"
 * Example #5: And we are signed in to the password manager as "admin"
 *
 */
Given(/^(?:I am|we are) signed in to the password manager as "([^"]+)"$/, async function (handle) {
  await h.signIn(this, handle);
});

/**
 * Try to sign an account in with a master password it does not have (made by the step for one try, never shown):
 * the forms sent, nothing checked. The scenario then reads the refusal.
 *
 * Example #1: When I try to sign in to the password manager as "tester" with a wrong master password
 * Example #2: When we try to sign in to the password manager as "other" with a wrong master password
 * Example #3: And I try to sign in to the password manager as "tester" with a wrong master password
 * Example #4: Given I try to sign in to the password manager as "editor" with a wrong master password
 * Example #5: And we try to sign in to the password manager as "admin" with a wrong master password
 *
 */
When(/^(?:I|we) try to sign in to the password manager as "([^"]+)" with a wrong master password$/, async function (handle) {
  const who = h.user(this, handle);
  await h.sendSignIn(this, who.email, h.wrongPassword());
});

/**
 * The password manager says something: a toast or a field's error that contains the text, waited for (a toast goes
 * after a few seconds, so this step comes right after what makes it).
 *
 * Example #1: Then the password manager should say "Invalid master password"
 * Example #2: Then the password manager should say "Item added"
 * Example #3: And the password manager should say "Item sent to trash"
 * Example #4: Then the password manager should say "Folder saved"
 * Example #5: And the password manager should say "Item permanently deleted"
 *
 */
Then(/^the password manager should say "([^"]+)"$/, async function (text) {
  if (!(await h.waitMessage(this.page, text))) {
    const said = await h.messages(this.page);
    throw failure(this.page, `The password manager did not say "${text}": it says ${said.length ? `"${said.join('", "')}"` : 'nothing'}.`, {
      hint: 'A toast goes after a few seconds: check it right after the step that makes it.',
    });
  }
});

/**
 * Lock the vault from the account menu, and wait for the lock screen.
 *
 * Example #1: When I lock the vault
 * Example #2: When we lock the vault
 * Example #3: And I lock the vault
 * Example #4: Given I lock the vault
 * Example #5: And we lock the vault
 *
 */
When(/^(?:I|we) lock the vault$/, async function () {
  const page = this.page;
  if (h.currentRoute(page) !== 'vault') await gotoUrl(page, h.route(this, 'vault'));
  await h.openAccountMenu(page);
  await Promise.all([h.waitRoute(page, /^lock$/), page.getByRole('menuitem', { name: /Lock now/ }).click()]);
});

/**
 * Unlock the vault with the master password of an account of the users registry, and wait for the vault.
 *
 * Example #1: When I unlock the vault as "tester"
 * Example #2: When we unlock the vault as "other"
 * Example #3: And I unlock the vault as "tester"
 * Example #4: Given I unlock the vault as "editor"
 * Example #5: And we unlock the vault as "admin"
 *
 */
When(/^(?:I|we) unlock the vault as "([^"]+)"$/, async function (handle) {
  const who = h.user(this, handle);
  const page = this.page;
  await page.locator('input[type=password]').first().fill(who.password);
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  try {
    await h.waitRoute(page, /^vault$/);
  } catch (e) {
    throw failure(page, `The vault did not unlock for "${handle}": it says "${(await h.messages(page)).join('", "') || 'nothing'}".`, {
      hint: 'The vault unlocks with the master password of the account that locked it.',
    });
  }
});

/**
 * Try to unlock the vault with a master password nobody has (made by the step for one try, never shown).
 *
 * Example #1: When I try to unlock the vault with a wrong master password
 * Example #2: When we try to unlock the vault with a wrong master password
 * Example #3: And I try to unlock the vault with a wrong master password
 * Example #4: Given I try to unlock the vault with a wrong master password
 * Example #5: And we try to unlock the vault with a wrong master password
 *
 */
When(/^(?:I|we) try to unlock the vault with a wrong master password$/, async function () {
  const page = this.page;
  await page.locator('input[type=password]').first().fill(h.wrongPassword());
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
});

/**
 * The vault is locked (the lock screen and its Unlock) or open (the vault's list).
 *
 * Example #1: Then the vault should be locked
 * Example #2: Then the vault should be unlocked
 * Example #3: And the vault should be locked
 * Example #4: And the vault should be unlocked
 * Example #5: * the vault should be locked
 *
 */
Then(/^the vault should be (locked|unlocked)$/, async function (state) {
  const page = this.page;
  const want = state === 'locked' ? /^lock$/ : /^vault$/;
  try {
    await h.waitRoute(page, want, h.WAIT.element);
    if (state === 'locked') await page.getByRole('button', { name: 'Unlock', exact: true }).waitFor({ timeout: h.WAIT.element });
  } catch (e) {
    throw failure(page, `The vault is not ${state}: the page is "#/${h.currentRoute(page)}" (${String(e.message).split("\n")[0]}).`, {
      hint: 'Lock it with: When I lock the vault; open it with: When I unlock the vault as "…"',
    });
  }
});

/**
 * Sign out from the account menu, and wait for the sign-in form.
 *
 * Example #1: When I sign out of the password manager
 * Example #2: When we sign out of the password manager
 * Example #3: And I sign out of the password manager
 * Example #4: Given I sign out of the password manager
 * Example #5: And we sign out of the password manager
 *
 */
When(/^(?:I|we) sign out of the password manager$/, async function () {
  const page = this.page;
  if (h.currentRoute(page) !== 'vault') await gotoUrl(page, h.route(this, 'vault'));
  await h.openAccountMenu(page);
  await Promise.all([h.waitRoute(page, /^login$/), page.getByRole('menuitem', { name: 'Log out' }).click()]);
});

/**
 * Nobody is signed in: the vault's address shows the sign-in form.
 *
 * Example #1: Then I should not be signed in to the password manager
 * Example #2: Then we should not be signed in to the password manager
 * Example #3: And I should not be signed in to the password manager
 * Example #4: And we should not be signed in to the password manager
 * Example #5: * I should not be signed in to the password manager
 *
 */
Then(/^(?:I|we) should not be signed in to the password manager$/, async function () {
  const page = this.page;
  await gotoUrl(page, h.route(this, 'vault'));
  try {
    await h.waitRoute(page, /^login$/, h.WAIT.element);
  } catch (e) {
    throw failure(page, `Someone is still signed in: the vault's address shows "#/${h.currentRoute(page)}", not the sign-in form.`, {
      hint: 'Sign out first: When I sign out of the password manager',
    });
  }
});
