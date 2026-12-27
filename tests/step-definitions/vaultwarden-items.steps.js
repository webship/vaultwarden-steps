'use strict';

// Items: logins added through the web vault's own dialog (a password from its generator when asked), the vault's
// list and its search, the trash, and deleting for good. The web vault encrypts each item before the server sees it,
// so they are only made and read through its pages.

const { When, Then } = require('@cucumber/cucumber');
const { failure, smartSettle } = require('webship-js/tests/step-definitions/webship');
const h = require('./vaultwarden-support');

/**
 * Add a login through the vault's "Add" (or "New") menu: its name and user name, a password from the web vault's own generator
 * when asked, a folder when named; saved, and the password manager's "Item added" waited for.
 *
 * Example #1: When I add the login "Webship mail" for "webship-user"
 * Example #2: When I add the login "Webship mail" for "webship-user" with a generated password
 * Example #3: And we add the login "Webship bank" for "webship-user" in the folder "Webship folder"
 * Example #4: When I add the login "Webship shop" for "buyer" with a generated password in the folder "Webship folder"
 * Example #5: Given I add the login "Webship forum" for "reader"
 *
 */
When(/^(?:I|we) add the login "([^"]+)" for "([^"]*)"( with a generated password)?(?: in the folder "([^"]+)")?$/, async function (name, username, generated, folder) {
  const page = this.page;
  await h.openList(this);
  await h.addMenu(page, 'Login');
  const dialog = page.getByRole('dialog').filter({ hasText: 'Item details' });
  await dialog.locator('[formcontrolname=name]').fill(name);
  if (username) await dialog.locator('[formcontrolname=username]').fill(username);
  if (generated) {
    await dialog.getByTestId('generate-password-button').click();
    const use = page.getByRole('button', { name: 'Use this password' });
    await use.waitFor({ timeout: h.WAIT.element });
    await use.click();
  }
  if (folder) {
    // A list of its own in the web vault 2026.10, a plain <select> in 2026.4.
    const box = dialog.getByLabel('Folder');
    const plain = await box.evaluate((e) => e.tagName === 'SELECT').catch(() => false);
    const missing = () => failure(page, `The vault has no folder "${folder}" to put "${name}" in.`, { hint: 'Add it first: When I add the folder "…"' });
    if (plain) {
      const labels = await box.locator('option').allInnerTexts();
      if (!labels.some((l) => l.trim() === folder)) throw missing();
      await box.selectOption({ label: folder });
    } else {
      await box.click();
      // An option of the list (its items have no role "option" in the web vault 2026.4).
      const option = page.getByRole('option', { name: h.whole(folder) })
        .or(page.locator('.ng-dropdown-panel .ng-option').filter({ hasText: h.whole(folder) })).first();
      if (!(await h.visible(option, h.WAIT.element))) throw missing();
      await option.click();
    }
  }
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  if (!(await h.waitMessage(page, 'Item added'))) {
    throw failure(page, `The password manager did not add the login "${name}": it says "${(await h.messages(page)).join('", "') || 'nothing'}".`, {
      hint: 'A login needs a name; the vault must be open: Given I am signed in to the password manager as "…"',
    });
  }
  const close = page.getByRole('dialog').getByRole('button', { name: 'Close' }).first();
  if (await h.visible(close, h.WAIT.lookup)) await close.click();
});

/**
 * The vault lists an item by its name (all items, the search cleared), or with its user name.
 *
 * Example #1: Then the vault should list "Webship mail"
 * Example #2: Then the vault should list "Webship mail" for "webship-user"
 * Example #3: And the vault should list "Webship bank"
 * Example #4: And the vault should list "Webship shop" for "buyer"
 * Example #5: * the vault should list "Webship forum"
 *
 */
Then(/^the vault should list "([^"]+)"(?: for "([^"]*)")?$/, async function (name, username) {
  const page = this.page;
  await h.openList(this);
  const row = h.rowOf(page, name);
  if (!(await h.visible(row, h.WAIT.element))) {
    throw failure(page, `The vault does not list "${name}": it lists ${(await h.rows(page)).join('; ') || 'nothing'}.`, {
      hint: 'Add it first: When I add the login "…" for "…"',
    });
  }
  if (username !== undefined && username !== null) {
    const text = (await row.innerText()).replace(/\s+/g, ' ');
    if (!text.includes(username)) throw failure(page, `The vault lists "${name}", but not for "${username}": its row reads "${text.trim()}".`, {
      hint: 'The row shows the login\'s user name as it was added: When I add the login "…" for "…"',
    });
  }
});

/**
 * The vault does not list an item of that name (all items, the search cleared).
 *
 * Example #1: Then the vault should not list "Webship mail"
 * Example #2: And the vault should not list "Webship bank"
 * Example #3: Then the vault should not list "Webship shop"
 * Example #4: And the vault should not list "Webship forum"
 * Example #5: * the vault should not list "Webship mail"
 *
 */
Then(/^the vault should not list "([^"]+)"$/, async function (name) {
  const page = this.page;
  await h.openList(this);
  if (!(await h.gone(h.rowOf(page, name)))) {
    throw failure(page, `The vault still lists "${name}".`, { hint: 'Delete it first: When I delete the item "…"' });
  }
});

/**
 * Search the vault (all items) for a text, and read what it finds: the names it lists, or none.
 *
 * Example #1: When I search the vault for "Webship"
 * Example #2: When we search the vault for "mail"
 * Example #3: And I search the vault for "webship-user"
 * Example #4: Given I search the vault for "nothing-like-this"
 * Example #5: And we search the vault for "bank"
 *
 */
When(/^(?:I|we) search the vault for "([^"]*)"$/, async function (text) {
  const page = this.page;
  await h.openList(this);
  await page.getByPlaceholder(/Search/).first().fill(text);
  // The vault searches a moment after the last key: webship-js's smartSettle waits for that timer and the list.
  await smartSettle(page, h.WAIT.lookup);
});

/**
 * What the search finds: an item by its name, or nothing ("No search results returned").
 *
 * Example #1: Then the vault search should find "Webship mail"
 * Example #2: Then the vault search should find nothing
 * Example #3: And the vault search should find "Webship bank"
 * Example #4: And the vault search should find nothing
 * Example #5: * the vault search should find "Webship shop"
 *
 */
Then(/^the vault search should find (?:"([^"]+)"|nothing)$/, async function (name) {
  const page = this.page;
  if (name) {
    if (!(await h.visible(h.rowOf(page, name), h.WAIT.element))) {
      throw failure(page, `The search did not find "${name}": it lists ${(await h.rows(page)).join('; ') || 'nothing'}.`, {
      hint: 'The search reads the names and user names of the items: search for a part of one.',
    });
    }
    return;
  }
  if (!(await h.visible(page.getByText('No search results returned'), h.WAIT.element))) {
    throw failure(page, `The search found something: ${(await h.rows(page)).join('; ')}.`, {
      hint: 'Search for a text no item has, to see nothing found.',
    });
  }
});

/**
 * Send an item to the trash from its "More options" menu, confirmed, and wait for "Item sent to trash".
 *
 * Example #1: When I delete the item "Webship mail"
 * Example #2: When we delete the item "Webship bank"
 * Example #3: And I delete the item "Webship shop"
 * Example #4: Given I delete the item "Webship forum"
 * Example #5: And we delete the item "Webship mail"
 *
 */
When(/^(?:I|we) delete the item "([^"]+)"$/, async function (name) {
  await h.itemAction(this, name, 'Delete', 'Item sent to trash');
});

/**
 * Delete an item for good from the trash ("Permanently delete"), confirmed, and wait for "Item permanently deleted".
 *
 * Example #1: When I delete the item "Webship mail" for good
 * Example #2: When we delete the item "Webship bank" for good
 * Example #3: And I delete the item "Webship shop" for good
 * Example #4: Given I delete the item "Webship forum" for good
 * Example #5: And we delete the item "Webship mail" for good
 *
 */
When(/^(?:I|we) delete the item "([^"]+)" for good$/, async function (name) {
  await h.itemAction(this, name, 'Permanently delete', 'Item permanently deleted', 'trash');
});

/**
 * Restore an item from the trash, and wait for the password manager's answer.
 *
 * Example #1: When I restore the item "Webship mail"
 * Example #2: When we restore the item "Webship bank"
 * Example #3: And I restore the item "Webship shop"
 * Example #4: Given I restore the item "Webship forum"
 * Example #5: And we restore the item "Webship mail"
 *
 */
When(/^(?:I|we) restore the item "([^"]+)"$/, async function (name) {
  await h.itemAction(this, name, 'Restore', 'restored', 'trash');
});

/**
 * The trash lists an item by its name, or does not.
 *
 * Example #1: Then the trash should list "Webship mail"
 * Example #2: Then the trash should not list "Webship mail"
 * Example #3: And the trash should list "Webship bank"
 * Example #4: And the trash should not list "Webship bank"
 * Example #5: * the trash should list "Webship shop"
 *
 */
Then(/^the trash should (not )?list "([^"]+)"$/, async function (not, name) {
  const page = this.page;
  await h.openList(this, 'trash');
  const shown = not ? !(await h.gone(h.rowOf(page, name))) : await h.visible(h.rowOf(page, name), h.WAIT.element);
  if (!not && !shown) throw failure(page, `The trash does not list "${name}": it lists ${(await h.rows(page)).join('; ') || 'nothing'}.`, {
      hint: 'An item reaches the trash with: When I delete the item "…"',
    });
  if (not && shown) throw failure(page, `The trash still lists "${name}".`, {
      hint: 'Delete it for good, or restore it: When I delete the item "…" for good',
    });
});
