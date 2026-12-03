'use strict';

// Folders: added from the vault's "Add" menu, deleted from their own dialog, read in the vault's filters.

const { When, Then } = require('@cucumber/cucumber');
const { failure } = require('webship-js/tests/step-definitions/webship');
const h = require('./vaultwarden-support');

/**
 * Add a folder from the vault's "Add" (or "New") menu, and wait for "Folder saved".
 *
 * Example #1: When I add the folder "Webship folder"
 * Example #2: When we add the folder "Webship work"
 * Example #3: And I add the folder "Webship home"
 * Example #4: Given I add the folder "Webship folder"
 * Example #5: And we add the folder "Webship shared"
 *
 */
When(/^(?:I|we) add the folder "([^"]+)"$/, async function (name) {
  const page = this.page;
  await h.openList(this);
  await h.addMenu(page, 'Folder');
  const dialog = page.getByRole('dialog').filter({ hasText: 'Folder name' });
  await dialog.locator('input').first().fill(name);
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  if (!(await h.waitMessage(page, 'Folder saved'))) {
    throw failure(page, `The password manager did not save the folder "${name}": it says "${(await h.messages(page)).join('", "') || 'nothing'}".`, {
      hint: 'A folder needs a name; the vault must be open: Given I am signed in to the password manager as "…"',
    });
  }
});

/**
 * Delete a folder: its filter selected, its "Edit Folder" dialog opened, "Delete folder" confirmed; waits for
 * "Folder deleted". Its items stay, in no folder.
 *
 * Example #1: When I delete the folder "Webship folder" from the vault
 * Example #2: When we delete the folder "Webship work" from the vault
 * Example #3: And I delete the folder "Webship home" from the vault
 * Example #4: Given I delete the folder "Webship folder" from the vault
 * Example #5: And we delete the folder "Webship shared" from the vault
 *
 */
When(/^(?:I|we) delete the folder "([^"]+)" from the vault$/, async function (name) {
  const page = this.page;
  await h.openList(this);
  const filter = page.getByRole('button', { name: `Filter: ${name}`, exact: true });
  if (!(await h.visible(filter, h.WAIT.element))) {
    throw failure(page, `The vault has no folder "${name}".`, { hint: 'Add it first: When I add the folder "…"' });
  }
  await filter.click();
  await page.getByRole('button', { name: `Edit Folder: ${name}`, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: /Delete/ }).click();
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  if (!(await h.waitMessage(page, 'Folder deleted'))) {
    throw failure(page, `The password manager did not delete the folder "${name}": it says "${(await h.messages(page)).join('", "') || 'nothing'}".`, {
      hint: 'The vault must be open: Given I am signed in to the password manager as "…"',
    });
  }
});

/**
 * The vault has a folder of that name among its filters, or has not.
 *
 * Example #1: Then the vault should have the folder "Webship folder"
 * Example #2: Then the vault should not have the folder "Webship folder"
 * Example #3: And the vault should have the folder "Webship work"
 * Example #4: And the vault should not have the folder "Webship work"
 * Example #5: * the vault should have the folder "Webship home"
 *
 */
Then(/^the vault should (not )?have the folder "([^"]+)"$/, async function (not, name) {
  const page = this.page;
  await h.openList(this);
  const filter = page.getByRole('button', { name: `Filter: ${name}`, exact: true });
  const shown = not ? !(await h.gone(filter)) : await h.visible(filter, h.WAIT.element);
  const folders = await page.locator('#folders-filters button[aria-label^="Filter:"]').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label').replace(/^Filter: /, '')));
  if (!not && !shown) throw failure(page, `The vault has no folder "${name}": its folders are ${folders.join(', ') || 'none'}.`, {
      hint: 'Add it first: When I add the folder "…"',
    });
  if (not && shown) throw failure(page, `The vault still has the folder "${name}".`, {
      hint: 'Delete it first: When I delete the folder "…" from the vault',
    });
});
