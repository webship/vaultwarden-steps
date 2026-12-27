// A feature file, a scenario (file:line), a folder or a rerun file named on
// the command line of cucumber-js runs alone: `npx cucumber-js
// tests/features/app.feature`. cucumber-js 12 adds the paths of the
// command line to the `paths` of this file instead of using them alone, so
// `paths` is left empty when the command line names any, as in webship-js.
const OPTIONS_WITH_A_VALUE = new Set([
  '-c', '--config', '-f', '--format', '--format-options', '--i18n-keywords',
  '-i', '--import', '-l', '--loader', '--language', '--name', '--order',
  '-p', '--profile', '--parallel', '--plugin', '--plugin-options',
  '-r', '--require', '--require-module', '--retry', '--retry-tag-filter',
  '--shard', '-t', '--tags', '--world-parameters',
]);

function commandLinePaths() {
  // Only when cucumber-js itself runs, not when another script reads this file.
  if (!/cucumber(-js|\.js)?$/.test(String(process.argv[1] || ''))) return [];
  const args = process.argv.slice(2);
  const paths = [];
  for (let i = 0; i < args.length; i += 1) {
    if (args[i].startsWith('-')) {
      if (OPTIONS_WITH_A_VALUE.has(args[i])) i += 1;
    } else {
      paths.push(args[i]);
    }
  }
  return paths;
}

// The demo of this repository's own suite, made from nothing by .github/scripts/build-demo.sh <line>: the official
// Vaultwarden image of the line by its digest, with the web vault it bundles, over HTTPS (the server's own TLS, a
// self-signed certificate: the web vault calls its API only over HTTPS). LINE picks the line (1.37.5 by default, the
// latest; or 1.36.0):
//   1.37.5   https://localhost:8610
//   1.36.0   https://localhost:8611
// LAUNCH_URL points the suite at another server (the one the Webship Workspace's plugin builds).
const line = process.env.LINE === '1.36.0' ? '1.36.0' : '1.37.5';
const launchUrl = process.env.LAUNCH_URL || `https://localhost:${line === '1.36.0' ? 8611 : 8610}`;

// The default lane: no work in progress, no assertion that must fail (tests/check-must-fail.js runs them), and the
// scenarios of the line only (@line-1-37, @line-1-36: what one line does its own way).
const lane = ['not @wip', 'not @must-fail', line === '1.36.0' ? 'not @line-1-37' : 'not @line-1-36'].join(' and ');

// The errors the browser logs that the suite lets through; any other fails the scenario.
const IGNORED = [
  // The web vault's own, around signing in and out and locking, on a stock server: these two exact lines.
  // (The browser adds the error's stack after the line, or its address: the line ends there.)
  '^Unhandled error in angular Error: Null or undefined account(?:$|\\s)',
  '^Unhandled error in angular Error: You cannot build a user key without a valid UserId, building for key organizations_organizations(?:$|\\s)',
  // The refusals the suite asks for on purpose: a wrong master password at sign-in (400) and a wrong admin token (401).
  '^Failed to load resource: the server responded with a status of 400 \\([^)]*\\) @ [^ ]+/identity/connect/token$',
  '^Failed to load resource: the server responded with a status of 401 \\([^)]*\\) @ [^ ]+/admin$',
  // The web vault logs each refused request's error object, from its own main bundle, as "r".
  '^r @ [^ ]+/app/main\\.[0-9a-f]+\\.js(?::\\d+)?$',
  // A wrong master password at the lock screen: the web vault logs its failed decryption.
  '^\\[MasterPasswordLockComponent\\] Failed to unlock via master password ',
  // (The web vault 2026.4 names it PureCrypto::decrypt_user_key_with_master_password{…}.)
  '^ERROR (?:initialize_user_crypto|PureCrypto::decrypt_user_key_with_master_password)\\S*(?: [^}]*\\}\\S*)?: \\S+: error=(?:Cryptography error, )?The decryption operation failed',
];

module.exports = {
  default: {
    // The step timeout is webship-js's (45 s, set when it loads): WEBSHIP_STEP_TIMEOUT=<milliseconds> changes it; a `timeout` key here is ignored.
    requireModule: ['tsx/cjs'],
    require: [
      'node_modules/webship-js/tests/step-definitions/**/*.js',          // Webship-js core step definitions (auto HTML report on exit; disable: WEBSHIP_REPORT_DISABLE=1).
      'tests/step-definitions/**/*.js',                                  // The step definitions of this pack.
    ],
    // FEATURES=tests/features/a.feature,tests/features/b.feature runs a subset too.
    paths: process.env.FEATURES ? process.env.FEATURES.split(',') : (commandLinePaths().length ? [] : ['tests/features/**/*.feature']),
    // CUCUMBER_TAGS=@critical runs another lane.
    tags: process.env.CUCUMBER_TAGS || lane,
    format: [
      '@cucumber/pretty-formatter',
      // REPORT_NAME=must-fail keeps the report of another run (tests/check-must-fail.js) apart.
      `json:tests/reports/${process.env.REPORT_NAME || 'cucumber_report'}.json`,
    ],
    formatOptions: {
      // Colours follow the terminal (GitHub Actions counts as one); FORCE_COLOR=1
      // or FORCE_COLOR=0 sets them. cucumber-js 12 deprecated `colorsEnabled`.
      theme: {
        'feature keyword': ['bold', 'blue'],
        'feature name': ['blue', 'underline'],
        'feature description': ['blueBright'],
        'scenario keyword': ['bold', 'magenta'],
        'scenario name': ['magenta', 'underline'],
        'step keyword': ['bold', 'green'],
        'step text': ['greenBright', 'italic'],
      },
    },
    worldParameters: {
      launchUrl,
      // The accounts the scenarios name ("tester", "other"), their master passwords from the environment: the demo
      // starts with none, and the suite signs them up itself (Given the password manager has the account "…").
      users: {
        tester: { email: process.env.VAULTWARDEN_TESTER_EMAIL || 'webship-tester@example.com', name: 'Webship Tester', password: process.env.VAULTWARDEN_TESTER_PASSWORD },
        other: { email: process.env.VAULTWARDEN_OTHER_EMAIL || 'webship-other@example.com', name: 'Webship Other', password: process.env.VAULTWARDEN_OTHER_PASSWORD },
      },
      // The settings of this pack (the README lists them): the admin panel's token, from the environment.
      vaultwarden: {
        adminToken: process.env.VAULTWARDEN_ADMIN_TOKEN,
        // How long a step looks for a screen or a question the web vault shows only sometimes (the tour's "Skip", a
        // "Yes" confirmation), in milliseconds; VAULTWARDEN_WAIT_GLANCE wins.
        waits: { glance: 2000 },
      },
      // Video of the browser: 'off', 'on', 'on-failure' or 'tag' (scenarios tagged @video; @no-video opts out).
      video: { mode: process.env.WEBSHIP_VIDEO || 'off', dir: './videos', size: { width: 1280, height: 720 }, filenamePattern: '{datetime}.{feature_file}.{scenario}.{status}.{ext}' },
      // JavaScript errors the page raises: 'warn' reports them, 'fail' fails the scenario, 'off' ignores them;
      // @js-fail, @js-warn and @js-off per scenario. This pack's own suite fails on any browser error but the refusals
      // its scenarios load on purpose (IGNORED, above).
      javascript: {
        mode: process.env.WEBSHIP_JS_ERROR_MODE || 'fail',
        levels: ['error'],
        ignore: IGNORED.join('|'),
        beforeScenario: false,
        afterScenario: true,
      },
      // The waits webship-js adds around each page, scenario and step (milliseconds). The steps of this pack wait on
      // the web vault itself (the route and the element they need).
      // The wait lengths of webship-js's waitBudget(), in milliseconds: lookup, step (an element or a message to
      // show) and page (the web vault going to a screen). WEBSHIP_WAIT_<KIND> changes one.
      timeouts: { lookup: 5000, step: 15000, page: 30000 },
      minWaitTime: {
        page: 0,
        before_scenario: 0,
        after_scenario: 0,
        before_step: 0,
        after_step: 0,
      },
      selectors: {
        css: {},
        xpath: {},
        filesPath: './tests/selectors/',
        files: [],
        offset: 60,
        breakpoints: {
          xs:   { width: 375,  height: 667  },
          sm:   { width: 576,  height: 800  },
          md:   { width: 768,  height: 1024 },
          lg:   { width: 992,  height: 768  },
          xl:   { width: 1200, height: 900, default: true },
          xxl:  { width: 1400, height: 900  },
          xxxl: { width: 1920, height: 1080 },
        },
      },
      screenshot: {
        dir: './screenshots',
        purge: false,
        onFailed: true,
        onEveryStep: false,
        alwaysFullscreen: false,
        failedPrefix: 'failed_',
        filenamePattern: '{datetime}.{feature_file}.feature_{step_line}.{ext}',
        filenamePatternFailed: '{failed_prefix}{datetime}.{feature_file}.feature_{step_line}.{ext}',
        infoTypes: '',
      },
    },
  },
};
