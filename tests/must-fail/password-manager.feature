# Each scenario fails at its last step by design. They change nothing on the demo but the account the suite has.
@must-fail
Feature: The password manager, asserted wrong
  Each scenario asserts something about the password manager that is not true, at its last step.

  Scenario: An account the run does not have
    Fails with: The account "nobody" is not in worldParameters.users.
    Given I am signed in to the password manager as "nobody"

  Scenario: Another message
    Fails with: The password manager did not say "Item added"
    Given the password manager has the account "tester"
    When I try to sign in to the password manager as "tester" with a wrong master password
    Then the password manager should say "Item added"

  Scenario: Signed in, taken for signed out
    Fails with: Someone is still signed in
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"
    Then I should not be signed in to the password manager

  Scenario: An open vault, taken for locked
    Fails with: The vault is not locked
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"
    Then the vault should be locked

  Scenario: Another account's master password at the lock screen
    Fails with: The vault did not unlock for "other"
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"
    When I lock the vault
    And I unlock the vault as "other"

  Scenario: A login the vault does not have
    Fails with: The vault does not list "No such login"
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"
    Then the vault should list "No such login"

  Scenario: A search that finds nothing, taken for a find
    Fails with: The search did not find "No such login"
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"
    When I search the vault for "nothing-like-this"
    Then the vault search should find "No such login"

  Scenario: An empty trash, taken for a full one
    Fails with: The trash does not list "No such login"
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"
    Then the trash should list "No such login"

  Scenario: A folder the vault does not have
    Fails with: The vault has no folder "No such folder"
    Given the password manager has the account "tester"
    And I am signed in to the password manager as "tester"
    Then the vault should have the folder "No such folder"

  Scenario: The right token, taken for a wrong one
    Fails with: The admin panel did not refuse the token
    Given I am signed in to the admin panel
    Then the admin panel should refuse the token

  Scenario: An account the admin panel lists, taken for gone
    Fails with: The admin panel still lists "tester"
    Given the password manager has the account "tester"
    And I am signed in to the admin panel
    Then the admin panel should not list the account "tester"
