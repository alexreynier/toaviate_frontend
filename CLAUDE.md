# CLAUDE.md — ToAviate Frontend

Guidance for AI agents (and humans) working in this repository.

> **This is a legacy AngularJS 1.x application.** A future rewrite is planned, but
> **for now we keep it running exactly as it is.** Do not introduce a build-system
> rewrite, a framework migration, TypeScript, a module bundler, ES modules, or
> `'use strict'` IIFE wrapping unless explicitly asked. Match the surrounding code.

---

## 🚦 The Two Non-Negotiable Rules

Every change you make to the UI **must** satisfy both of these:

1. **Works on desktop AND mobile.**
   This is a responsive web app. Every view, modal, table, and form you touch
   must look and work correctly on both a wide desktop screen and a narrow phone
   screen. Always add/verify the `@media` rules. Never ship a layout that only
   works on one. (See [Responsive / Mobile](#responsive--mobile).)

2. **Uses the new "snazzy" design system.**
   All new pages and any page you redesign must use the snazzy BEM design
   language so the app stays visually consistent. Do **not** add new plain-Bootstrap
   `.panel` / `.table` / inline-`style=""` screens. (See [Design System](#design-system-snazzy).)

If a task can't satisfy both, say so and ask before proceeding.

---

## What this app is

AngularJS **1.x** single-page app (`ng-app="app"`) for flight-school / aviation
club management: bookings, members, memberships, aircraft maintenance & logbooks,
flights, vouchers, payments (Stripe + GoCardless), instructor scheduling, club
admin, and a separate maintenance-organisation workspace.

- **Router:** `ui-router` (state-based). All routes live in [js/app.js](js/app.js).
- **No npm runtime deps in the browser** — every library is a checked-in file in
  [libs/js/](libs/js/) and [libs/css/](libs/css/), loaded via `<script>`/`<link>` in
  [index.html](index.html).
- **Build:** Grunt → `dist/` (see [Build & Deploy](#build--deploy)).

---

## Directory map

```
index.html              Loads every CSS/JS file by hand. THE source of truth for what ships.
js/app.js               Bootstrap, ui-router states, HTTP interceptor, run block, global filters.
js/controllers/         One *Controller.js per screen (PascalCase name). ~120 files.
js/services/            One *Service.js per domain (app.factory). ~70 files. API access lives here.
js/directives/          Custom directives (datetime, dropzones, defect gallery, etc.).
views/                  HTML partials (ui-router templates). Mirrors the route tree:
  views/manageclub/       Club-admin screens (members, flights, planes, maintenance, vouchers…)
  views/my_account/       Member-facing screens (bookings, licences, payments, journey log…)
  views/manageuser/       Instructor screens (schedule, briefing, student records…)
  views/maintenance/      Maintenance-organisation workspace
  views/forms/            Multi-step signup wizards (club / user / passenger / invitation)
  views/modals/           $uibModal templates
css/                     App stylesheets. styles.css (old/global) + snazzy-pages.css (new design) + per-feature files.
libs/                    Checked-in third-party JS/CSS (angular, jquery, fullcalendar, moment, stripe helpers…).
Gruntfile.js             Build pipeline.
dist/                    Build OUTPUT (committed — see hygiene notes).
```

---

## Architecture & conventions

### Services (data layer) — `js/services/*Service.js`

Every service is an `app.factory`, lists `$inject`, exposes named methods, and
talks to the API with the `.then(handleSuccess, handleError2)` convention:

```javascript
app.factory('MemberService', MemberService);
MemberService.$inject = ['$http', '$location'];
function MemberService($http, $location) {
    var service = {};
    service.GetAll = GetAll;
    service.Create = Create;
    return service;

    function GetAll()        { return $http.get('/api/v1/members/').then(handleSuccess, handleError2); }
    function Create(member)  { return $http.post('/api/v1/members/', member).then(handleSuccess, handleError2); }

    function handleSuccess(res) { return res.data; }
    function handleError2(res) {
        if (res.status == 401) { $location.path('/login'); }
        return { success: false, message: res.data, status: res.status };  // resolves, never rejects
    }
}
```

- **API base URL is automatic.** Call `'/api/v1/...'` — the `apiUrlInterceptor` in
  [js/app.js](js/app.js) prefixes it with the per-environment base URL from `EnvConfig`.
- Services **resolve** (not reject) on error, returning `{ success:false, ... }`.
  Controllers branch on `data.success`.

### Controllers — `js/controllers/*Controller.js`

- `controllerAs: 'vm'` everywhere — put view state on `var vm = this;`.
- Always declare `$inject`.
- Read the logged-in user/role/club from `$rootScope.globals.currentUser`:
  - `.id`, `.email`, `.first_name`, `.last_name`
  - `.current_club_admin` (selected Manage Club club — full row in memory; its id is
    saved in localStorage `toaviate_selected_club_id`)
  - `.current_club_instructor` (default instructor club id)
  - `.access.manager` / `.instructor` / `.pilot` / `.super_admin` — **arrays of club IDs**.
    Check a role with `vm.user.access.manager.indexOf(vm.club_id) > -1`.
- One controller often serves list/add/edit; it branches on
  `vm.action = $state.current.data.action` (the `data.action` set on the route).
- Route params come from `$stateParams`.

### Persisted login state — the `globals` cookie is SLIM (2026-11-07)

A refresh restores `$rootScope.globals` from the `globals` cookie (app.js run block).
Browsers silently drop a cookie over 4 KB — the full `currentUser` (all membership rows +
the 80-column club row) passed that for admins, so their club vanished on refresh. The
cookie now holds only `id`, `email`, `first_name`, `last_name`, `authdata`,
`current_club_instructor`, the `access` role arrays + `show_*` flags, and
`current_club_admin` cut to `{id, title, edit_window_*_minutes}` (~0.9 KB).
**Write it only via `AuthenticationService.PersistGlobals()`** (never
`$cookieStore.put('globals', …)`) — it caps the cookie at 3.5 KB, trimming further with a
`console.warn` if needed. The rest (`access.items`, the full club row) comes back from
`AuthenticationService.Rehydrate()` (`GET users/{id}/access` + `GET
clubs/get_all_admin_for_user/{id}`, once per page load / login): DashboardController uses
it for the club list, and the Manage Club guard waits for it before the first Manage Club
page renders (it doubles as the guard's one server re-check). Elsewhere, read only the
persisted fields at controller init. It stays a session cookie cleared by logout — not
localStorage, which would outlive the browser session.

### Routing — all in `js/app.js`

States are nested (`dashboard.manage_club.members`, `dashboard.my_account.bookout`,
…). Each defines `url`, `controller`, `templateUrl`, `controllerAs: 'vm'`, and usually
`data: { action: 'list' | 'add' | 'edit' | … }`. Add new screens here following the
existing grouping/comment blocks.

**Manage Club is admins-only.** A `$stateChangeStart` guard in the `run` block lets
`dashboard.manage_club` and every state under it (dotted children *and* states
re-parented into it with `parent:`) open only for a manager / super-admin of some club
or ToAviate staff. Everyone else gets a toast; a deep link lands on My Account.
Non-admin exceptions live in one map, `MANAGE_CLUB_ROLE_STATES` (state name → the
`currentUser.access` role that opens it):
- `instructor` → `questionnaire_review`;
- `sms_post` → every `dashboard.manage_club.sms*` screen, for the club's SMS post
  holders (accountable manager, head of training, safety / compliance manager, CFI in
  `sms_settings` — the backend's `AccessControl::isClubSafetyAdmin`). `access.sms_post`
  comes from the per-membership `sms_post` flag of `GET users/{id}/access`; they reach
  SMS from the "Safety Management" menu entry (`access.show_sms`, shown when they
  aren't club admins), and `SmsController` works on their post club, not
  `current_club_admin` (which only club admins have).

If you link non-admins into a new `dashboard.manage_club.*` screen, add it to that map,
or put the screen outside Manage Club — engineers (maintenance-org members) are not
club admins, so the maintenance workspace's "Add maintenance check" is its own form
(`maintenance_access/occurrence`), not Manage Club's maintenance page.

### Modals — `$uibModal` (ui-bootstrap)

Open with `$uibModal.open({ templateUrl, controller, resolve, size, backdrop })`,
pass data via `resolve` (injected into the modal controller), and close with
`$uibModalInstance.close(data)` / `.dismiss('cancel')`. Template lives in
[views/modals/](views/modals/). See [flightEditModalController.js](js/controllers/flightEditModalController.js).

### Double-submit guard — app-wide, automatic

Every `ng-click` / `ng-submit` / `ng-change` (discrete controls) / `ng-key*` is
shadowed by a companion directive ([js/directives/busyGuard.js](js/directives/busyGuard.js)) backed by
[js/services/writeGuardService.js](js/services/writeGuardService.js) (an `$http` interceptor that
tracks in-flight POST/PUT/PATCH/DELETE). If a press starts a write, the pressed
element is disabled, gets `.wg-busy` + a ring spinner ([css/busy-guard.css](css/busy-guard.css)),
and a second press is swallowed until that write — and any write chained off its
response — settles. **Don't add per-button `saving` flags just for double-click
protection**; the guard already covers direct save/edit/delete handlers.

- A press that only validates, navigates or opens a modal never locks.
- `ng-change`: toggles / checkboxes / radios / selects / ui-select are locked (the
  wrapping `<label>` too); text-like inputs and textareas are deliberately NOT, so
  typing is never interrupted. `ng-keydown|keypress|keyup`: nothing is styled, but a
  repeat of the key that fired the write is swallowed while it's in flight.
- `ng-disabled` keeps the final say; buttons with their own `.fa-spin` don't get a second spinner.
- Opt out with the `no-busy-guard` attribute.
- **Outcome feedback is central too:** when a write fails (HTTP error, or a 2xx body
  with `success:false`) and no toast appeared within 150 ms, the interceptor shows a
  generic "Not saved" error toast (`ToastService.lastShownAt` is the de-dup signal).
  Handlers that toast their own message still win. Backend codes a controller handles
  with its own UI are in `HANDLED_CODES` (CONFIRM_REQUIRED, FORBIDDEN, requires_action…)
  and pre-auth endpoints in `SILENT_URLS` — add to those lists rather than suppressing
  the toast elsewhere.
- **Emoji are refused before sending** (2026-11-07): `unsupportedCharactersInterceptor`
  (same file, registered last in app.js) blocks any API write whose JSON body holds a
  character outside the BMP (every emoji — the DB connection can't store them), answers
  the caller with the backend's own refusal (`{success:false, error:'UNSUPPORTED_CHARACTERS',
  message, fields}`, as a 200) and toasts a warning naming the field(s). It toasts the
  backend's refusal too. FormData / files / password fields are never scanned.
  Backend: BACKEND_UNSUPPORTED_CHARACTERS_GUIDE.md; test `tests/unsupported-characters-interceptor-test.js`.
- **Error bodies are normalised** (2026-11-09): `errorBodyInterceptor` (writeGuardService.js, registered LAST in app.js)
  turns an API error whose body is HTML or empty (any status but 401) into `{success:false, error:'SERVER_ERROR' |
  'NETWORK_ERROR' | 'REQUEST_FAILED', message, status}` (its `toString()` is the message), so `data.success` checks can't
  read a PHP error page as a success; `ToastService.cleanSubtitle` never shows raw HTML. A press repeated before the busy
  guard's first tick is swallowed too (`WriteGuard.startedSince(pending)`).
- **Not covered:** flows whose write starts after an external step (Stripe.js
  `createToken`/`confirmSetup`/`confirmPayment`, a preceding GET, `$timeout`) and the
  three data-changing GET endpoints (`fox/reset_*`, `fox/fix_uncombined`,
  `plane_log_sheets/update_tuition_book_in`). Those need their own flag + `ng-disabled`
  — see `$scope.processing` in
  [newChargeModalInstanceController.js](js/controllers/newChargeModalInstanceController.js) and `vm.saving` in
  [dashboardClubVouchersAddController.js](js/controllers/dashboardClubVouchersAddController.js).

### Notifications & errors — **use ToastService, never `alert`/`confirm`/`prompt`**

See [AGENT_GUIDE_ERROR_HANDLING.md](AGENT_GUIDE_ERROR_HANDLING.md) (authoritative).
- `ToastService.success(title, sub)` / `.error(...)` / `.warning(...)`.
- Validate forms before submit with the `id="field-*"` + `.field-error` pattern.

---

## Design System (snazzy)

> **New design system — draft under review (2026-11-06):** [DESIGN_GUIDELINES.md](DESIGN_GUIDELINES.md) with ONE shared
> stylesheet set, [css/ta-base.css](css/ta-base.css) (tokens `--ta-*` + `.ta-*` primitives) and [css/ta-night.css](css/ta-night.css)
> (night-mode token swap), registered in index.html and the Gruntfile right after snazzy-pages.css. Once approved it replaces
> the snazzy rules below for new / redesigned pages. Redesigns are mocked first in `../mockups/` (kit: `../mockups/_kit/`,
> README = the brief; My Account set: `../mockups/my-account/index.html`; Instructor Dashboard set: `../mockups/instructor-dashboard/index.html`,
> whose debrief design is shared with the book-in mockup via `debrief-core.js`/`.css`; living reference: `../mockups/design-system.html`)
> and implemented one page at a time after the owner's review. **Shared components** that several mockups had re-invented
> (readiness rail `.ta-ready`, final card `.ta-final`/`.ta-sum`/`.ta-left`/`.ta-cta`, picker A `.ta-pick`+`.ta-pickmenu`,
> picker B `.ta-combo`, `.ta-stepper`, `.ta-confirm`, `.ta-drop`, `.ta-ic`, `.ta-sh`, `.ta-req`, `.ta-mark`, `.ta-desk-only`/
> `.ta-phone-only`) now live once in ta-base.css (guidelines 4.15); naming rules are in guidelines §9 ("Naming and
> structure": `ta-` only in ta-base, one page prefix + BEM, no `body.night-mode` in page CSS, `kit-` = mockup-only).
> Refactor a mockup with `../mockups/_kit/baseline.js` (screenshots every page × scenario × width × theme) before and
> after, then `python3 ../mockups/_kit/diff.py BEFORE AFTER` — the bar is 0 changed pixels.

The new look lives in [css/snazzy-pages.css](css/snazzy-pages.css). It uses **BEM with
page-prefixed blocks**: a block per page, `__element`, `--modifier`.

```
.snazzy-page            page wrapper (centered, max-width ~1400px)
  __header / __title    gradient header band + title + subtitle
  __toolbar / __search-wrap / __count-badge
  __filter-bar / __filter-group / __filter-btn
  __summary-card / __summary-grid / __stat / __stat-value
  __table-card / __table-scroll  +  .snazzy-table (thead has the brand gradient)
  __btn--primary / --success / --danger / --outline
  __empty / __empty-icon         empty states
  __load-more / __spinner        pagination / loading
```

**Numbered pagination — reuse `<snazzy-pager>`** ([js/directives/snazzyPager.js](js/directives/snazzyPager.js),
[css/snazzy-pager.css](css/snazzy-pager.css)) for any server-paged list instead of another one-off pager:
`<snazzy-pager page="vm.page" total="vm.total" per-page="vm.perPage" label="flights" busy="vm.paging"
anchor="#list-top" on-change="vm.goPage(page)">`. Put `snazzy-pager-anchor` on the anchor (clears the fixed nav) and
`ng-class="{'snazzy-pager-busy': vm.paging}"` on the list. Phones show Prev · current · "of N" · Next. Used by the
debrief list (`bookings/instructor_debrief?fd_page&fd_per_page`, page remembered in sessionStorage) and Records to File
(page kept with its filters); both backends clamp a page past the end to the last page.

Page-specific blocks follow the same convention: `members-page__*`, `member-detail__*`,
`ib-card__*` (instructor bookings), `receipt-approval-card__*`, `shop-page__*`, etc.

**Canonical examples to copy from:**
- List page: [views/manageclub/members.html](views/manageclub/members.html)
- Detail/edit form: [views/manageclub/member_form.html](views/manageclub/member_form.html)
- Table with mobile-card fallback: [views/manageclub/flights.html](views/manageclub/flights.html)

### Design tokens (use these — don't invent new colours)

| Role | Value |
|---|---|
| Brand gradient (headers, primary) | `linear-gradient(135deg, #1e3a5f 0%, #2d5a8e 100%)` |
| Brand solid | `#1e3a5f` / `#2d5a8e` |
| Success | `#16a34a` (dot `#22c55e`) · Danger `#dc2626` · Warning `#fef3c7`/`#92400e` · Info `#dbeafe`/`#1e40af` |
| Text | `#1e293b` (dark) · `#334155` · `#64748b` (muted) · `#94a3b8` (light) |
| Surfaces | `#fff` · `#f8fafc` · hover `#f1f5f9` · border `#e2e8f0` |
| Radius | inputs/buttons `8px` · cards `12px` · header `16px` |
| Focus ring | `0 0 0 3px rgba(59,130,246,0.12)` |

### Rules for new/redesigned UI
- **No gendered pronouns in anything a person reads** (owner, 27 Nov 2026: "switch to non-gender with "they" just so that we
  dont need to ask them what their pronouns are"): a student, member, instructor, passenger or anyone else is "they / them /
  their", or named ("Laura has done everything…"). Applies to screens, toasts, e-mails, sample data and mockups alike.
- Use the snazzy BEM classes; **no inline `style=""`**, no new `.panel`/`.table` screens.
- Reuse existing component classes before adding new ones.
- Put new page CSS in a dedicated `css/<feature>.css` file **and register it in both
  [index.html](index.html) and [Gruntfile.js](Gruntfile.js)** (see the build gotcha below).
- Night mode: scope overrides under `body.night-mode` — see [NIGHT_MODE_GUIDE.md](NIGHT_MODE_GUIDE.md).

---

## Responsive / Mobile

The app must work on phones (`<meta name="viewport" content="width=device-width, initial-scale=1.0">`
is already set). When adding or changing UI:

- **Breakpoints in use:** `768px` (primary), `640px`, `600px`, `480px`, `420px`.
- **Common patterns:** flex/grid that wraps at 768px; `grid-template-columns: repeat(auto-fit, minmax(180px,1fr))`
  for stat grids; `.snazzy-table__hide-mobile` to drop non-essential table columns;
  swapping a wide table for stacked cards on narrow screens (see flights.html);
  footers/button-bars switching to `flex-direction: column`.
- **Always test/verify both widths.** A change is not done until it works on mobile.
- **Text controls stay ≥16px on phones.** iOS Safari zooms the page when a focused input is smaller and
  the SPA never zooms back out (the "everything is zoomed + horizontal scroll" bug). A global
  `≤768px → 16px !important` guard sits at the end of snazzy-pages.css; never add a smaller mobile input
  size and never reach for `maximum-scale=1` in the viewport meta.

---

## Build & Deploy

```bash
npm install -g grunt-cli && npm install
grunt                 # development build → dist/
grunt staging         # staging API endpoint
grunt production      # production API endpoint
```

The Grunt default task: clean → copy → concat (JS + CSS into bundles) →
`string-replace` the `environment` var → babel (transpile + `angularjs-annotate` DI) →
cssmin → uglify (`drop_console: true`, so `console.*` is stripped in prod only) →
rev (cache-bust) → usemin → clean. Output goes to `dist/`. See [README.md](README.md).

### ⚠️ Build gotchas — read before touching CSS/JS files

1. **Two registration points.** A new JS/CSS file must be added to **both**:
   - [index.html](index.html) `<script>`/`<link>` (used in dev), **and**
   - [Gruntfile.js](Gruntfile.js): JS is globbed (`js/controllers/*.js` etc.), but **CSS is an
     explicit hand-maintained list** in `concat.css`. Forgetting the CSS list = the file
     works in dev but is **silently missing in production**.
2. **CSS parity:** every `css/*.css` linked in index.html is now also in the Gruntfile
   `concat.css` list, so dev and prod match. When you add a new CSS file, remember to
   add it to **both** lists or it'll be missing from prod again. (`css/accordion.css`
   was previously bundled-but-not-linked; it carries a global `body { padding:24px }`
   that overrode `styles.css`'s `body { padding:50px 0 }` in the prod bundle only,
   pushing every page up under the fixed header. It is now removed from the Gruntfile
   concat list — don't re-add it.)
3. Environment config (API URLs, Stripe keys) lives in
   [js/services/envConfigService.js](js/services/envConfigService.js); the build swaps the
   `environment` value in the **output only**, never the source.
4. **A file the app fetches by address at run time must be in the Gruntfile's `copy` list** (it is in no bundle).
   `libs/js/phone_utils.js` is the phone field's number checker (`intl-tel-input`, `utilsScript` in js/app.js): the build
   never shipped it, `.htaccess` answered its address with index.html, and the field then refused EVERY number (v2 Profile:
   "That number doesn't look right"; classic account page, read in code only: the number is left out of the save). Copied to
   `dist/libs/js/phone_utils.js` since 4 Dec 2026. The v2 Profile also no longer depends on it: `phoneOut(d)` in
   js/v2/profile/profile.js is THE number that is validated and saved (no checker = the typed number with the chosen
   country's code when it reads as a whole number; checker loaded = its answer for UK numbers, the right length for other
   countries, whose number plans in that file are from 2016). Walks: scratch `b28/final-fix19/save.js` (24), `guard.js` (12).

---

## Adding a feature — the repeatable checklist

1. **Service** in `js/services/<x>Service.js` (`app.factory`, `$inject`, `.then(handleSuccess, handleError2)`).
2. **Controller** in `js/controllers/<x>Controller.js` (`controllerAs: 'vm'`, `$inject`, read
   user/club from `$rootScope.globals.currentUser`, branch on `$state.current.data.action`).
3. **View** in `views/<area>/<x>.html` using the **snazzy** design + **mobile media queries**.
4. **Route** in `js/app.js`.
5. **Register** the new JS files in [index.html](index.html) (and new CSS in **both** index.html
   *and* `Gruntfile.js` `concat.css`).
6. **Notifications** via `ToastService` (never `alert`/`confirm`/`prompt`).
7. **Verify on desktop and mobile.**

---

## Glaring issues to be aware of (do NOT fix silently — flag/confirm first)

Catalogued here so agents don't trip over them. These are pre-existing; the app
"works as-is." If a task requires touching one, raise it explicitly.

**Security (highest priority for a future hardening pass):**
- **API key shipped in client JS** for all environments —
  [envConfigService.js](js/services/envConfigService.js) (`api_key` = base64 of a plaintext string).
- **Custom Base64 "auth"** (session+credential base64-encoded in request body) — encoding,
  not encryption; relies entirely on the server + HTTPS.
- **Client-side route guard** — the `$locationChangeStart` handler in [js/app.js](js/app.js)
  now redirects logged-out users to `/login`. It uses the full `publicPages` allow-list,
  `event.preventDefault()`s the disallowed navigation, and skips when already heading to
  `/login`, so it can't double-fire or loop with the services' 401 → `/login` redirects.
  Server-side auth is still the real enforcement; this is a UX guard.
- **Auth token scheme** — the Base64 in `authenticationService.js` encodes a single-use
  server-generated token (not the account username/password), so it is *not* a credential-
  exposure issue. Leave it as-is.

**Stripe (how card payments are wired — updated 2026-07):**
- **Publishable keys are per-club AND per payment mode, fetched at runtime** via
  `PaymentService.GetClubStripeKey(club_id)` (`GET /payment_mode/{club_id}/config`).
  There are **no Stripe keys in [envConfigService.js](js/services/envConfigService.js)** — don't add one.
  The helper also waits for Stripe.js itself to load (it's an `async` CDN script), caches
  the key with a 10-minute TTL (bounds staleness after a payment-mode switch), and rejects
  with `{code:'not_configured'}` / `{code:'stripe_js_unavailable'}` — always `.catch` and
  show the matching message (see existing call sites).
- **Modern flows** (payment accordion in [datetime.js](js/directives/datetime.js), booking 3DS,
  membership/my-account add-card, invitation signup) use PaymentIntents/SetupIntents +
  Payment Element. Saved cards live on a **per-club Stripe customer** (`cards/get_member_cards`,
  `update_default_card`, `delete_member_card`); add-card = `cards/create_new_customer`
  (returns a SetupIntent secret) → `confirmSetup` → `cards/confirm_setup` to finalise.
- **Legacy Tokens API still live in two flows** — voucher add
  ([dashboardClubVouchersAddController.js](js/controllers/dashboardClubVouchersAddController.js)) and the
  new-charge modal ([newChargeModalInstanceController.js](js/controllers/newChargeModalInstanceController.js))
  use a card Element + `stripe.createToken`, and their backend endpoints expect token ids.
  Migrating them to PaymentIntents **requires backend changes** — don't attempt it frontend-only.

**Correctness / maintainability:**
- `CheckLoggedIn` compares objects with `==` (reference compare → effectively always false) —
  [authenticationService.js:175](js/services/authenticationService.js#L175).
- Duplicated logic kept side-by-side: `SetCredentials`/`SetCredentials2`
  ([authenticationService.js](js/services/authenticationService.js)) and `propsFilter`/`propsFilterA`
  ([app.js](js/app.js)). Confirm which is live before editing either.
- Multi-step `Login0/1/2/3` flow — confirm which path is current before changing login.

**Repo hygiene (footguns when navigating):**
- Many stale backups committed: `views/**/*.bak`, `*.bak2`, `*-bkup`, `*=-v6-fail`,
  `*.htmlbkupnov25`, `*.bkupbkupbkup`, `the_shop.html.bak`, etc. **The live file is the one
  referenced by a route in `js/app.js`** — verify before editing a look-alike.
- Committed build/working artifacts: `dist/`, `temp/`, a 10 MB `airports.json`, and stray
  experiments at root (`ocr-poc*.html`, `analyze_divs*.py`, `upload_documents.php`).
  `.gitignore` only ignores `node_modules/` + `node_modules_bkup/`.

**Platform:** AngularJS 1.x is end-of-life (no security patches). The planned rewrite
addresses this; until then, no new Angular-1 dependencies.

---

## Safety Management System (SMS)

A self-contained module (added 2026-05) for hazard/occurrence reporting, risk
register, audits/findings, actions, management-of-change, meetings, documents,
instructor oversight, students, ERP, bulletins, acknowledgements and a CAA audit
view. Per-club and role-gated. Backend contract: `FRONTEND_SMS_GUIDE.md` /
`BACKEND_SMS_GUIDE.md`.

- **Service:** [js/services/smsService.js](js/services/smsService.js) — every endpoint;
  also exposes `.enums` (shared dropdown values). [js/services/smsAccessService.js](js/services/smsAccessService.js)
  resolves the user's SMS role (`isAdmin` / `isSafetyManager`) from club role + `/sms/settings`.
- **Controllers:** [js/controllers/smsController.js](js/controllers/smsController.js) (admin — one
  controller for all admin screens, dispatched by `$state.current.data.screen`),
  [js/controllers/smsMemberController.js](js/controllers/smsMemberController.js) (member screens),
  [js/controllers/smsModalControllers.js](js/controllers/smsModalControllers.js) (detail / risk / action / bulletin modals).
- **Views:** `views/manageclub/sms/` (admin; shared sub-nav in `_nav.html`, modals in `sms/modals/`)
  and `views/my_account/sms/` (member). **Design system:** [css/sms.css](css/sms.css) — `.sms-*` BEM,
  snazzy + mobile + animations. Reuse these classes; don't invent new ones.
- **Entry points:** admin tile in `views/manage_club.html` → `dashboard.manage_club.sms`;
  "Safety Management" menu entry (`views/dashboard.html`) → the same, for SMS post holders
  who aren't club admins (the Manage Club guard opens only the SMS screens to them; their
  BACK goes to My Account → Safety; settings stay club-admin only);
  member tile in `views/my_account/home.html` → `dashboard.my_account.sms`.
- **Role gating:** the backend is authoritative — an `error:'FORBIDDEN'` response means
  hide/disable the control. The service normalises that onto `data.error`; controllers
  gate admin-only buttons with `vm.access.isAdmin` / `vm.access.isSafetyManager`.
- **Conventions:** references (`HAZ-2026-0001`…) are backend-generated — display, never send.
  Risk scores are computed server-side — submit only `likelihood`/`severity`. Hazards can be
  anonymous (`is_anonymous:1` → no reporter returned).

## Two-Factor Authentication & Passkeys

Optional TOTP 2FA + WebAuthn passkeys (added 2026-08). Backend contract:
`FRONTEND_TWO_FACTOR_GUIDE.md`.

- **Services:** [js/services/twoFactorService.js](js/services/twoFactorService.js) (status/setup/confirm/
  disable/recovery codes + super-admin club requirement & admin reset) and
  [js/services/webauthnService.js](js/services/webauthnService.js) (owns base64url⇄ArrayBuffer conversion and
  wraps each full ceremony — options → browser prompt → verify — in one promise).
  The 2FA *login* step (`users/login_2fa`) is `Login2FA` in
  [authenticationService.js](js/services/authenticationService.js), using the same `Base64.encode(token + "," + code)`
  convention as the login ladder.
- **Login screen** ([loginController.js](js/controllers/loginController.js) / [views/login.html](views/login.html)): `vm.stage`
  `'password'|'code'`; passkey button shows only when `WebauthnService.isSupported()`.
  All three entry paths funnel through `completeLogin()`.
- **Member page:** `dashboard.my_account.security` →
  [securitySettingsController.js](js/controllers/securitySettingsController.js) + [views/my_account/security.html](views/my_account/security.html);
  modals (enable wizard, show-once recovery codes, passkey add/rename/delete) in
  [securityModalControllers.js](js/controllers/securityModalControllers.js) + `views/modals/security_*.html`. CSS:
  [css/security.css](css/security.css) (`.sec-*` / `.security-page` / `.sa-security` / `.login-*` BEM).
- **Super-admin:** `dashboard.super_admin.security` → per-club "require 2FA" toggle +
  lockout reset ([superAdminSecurityController.js](js/controllers/superAdminSecurityController.js)).
- **Enrolment lock:** when login2 returns `two_factor_setup_required`, loginController
  sets localStorage `toaviate_2fa_setup_required=<user_id>`; the `$locationChangeStart`
  guard in app.js pins `/dashboard*` navigation to the Security page until
  SecuritySettingsController clears the flag (backend re-asserts it every login).
- **⚠️ Interceptor:** the pre-auth passkey endpoints are exempted via
  `'/api/v1/webauthn/login'` in the `unauthEndpoints` list in app.js — any new
  pre-auth auth endpoint must be added there (or named `users/login*`) or a 401
  from it triggers the global "session expired" logout.
- **Session freeze + idle blur** (index.html overlays + run block in app.js +
  interceptor): the first authenticated 401 no longer bounces to /login — it sets
  `$rootScope.sessionFrozen`, blurs the whole app under a "You've been logged out"
  overlay, and the `$locationChangeStart` guard swallows ALL navigation until the
  user clicks through (return-URL then works as usual). A 401 only freezes when a user is
  logged in AND the page isn't public (`$rootScope.isPublicPath` — the same `publicPages` list as the
  route guard): a logged-out invitee hitting a login-only endpoint on a signup wizard froze their form
  (2026-11-02). Separately, 5 min of
  inactivity sets `$rootScope.idleBlurred` (privacy blur, nothing logged out);
  waking probes `two_factor/status` — a 401 converts it into the frozen overlay.
  ToastService suppresses per-controller 401 toasts (object OR message-string
  form) so the overlay is the single voice. The overlays are LAST in `<body>`
  at z-index int32-max on purpose — the fixed header's 9999999999 clamps to the
  same value and only document order beats it.
- **QR codes** are rendered client-side (the TOTP secret must not leave the page)
  with the checked-in [libs/js/qrcode-generator.js](libs/js/qrcode-generator.js) (global `qrcode`), registered in
  both index.html and the Gruntfile `libs` concat list.
- **2FA safety (be-alex-3e C22, 9 Nov):** turning 2FA off needs a step-up (`StepUpService.Run({purpose:'two_factor_off'})` →
  `POST two_factor/disable {step_up_token}`; password / code alone → STEP_UP_REQUIRED) in v1 and v2. A staff reset is two steps,
  each behind the staff member's own `admin_recovery` step-up: `POST two_factor/admin_reset/{uid} {reason, reset_passkeys,
  step_up_token}` opens a request with a 24 h hold, then `…/complete` (HOLD_NOT_PASSED / EXPIRED / NOT_FOUND). The member's
  e-mail links the PUBLIC page `/two_factor_reset_cancel/:token` (publicStates / publicPages / unauthEndpoints;
  TwoFactorResetCancelController in securityModalControllers.js; `.ec-*`; GET shows, POST cancels, any failure = 404).
- Show-once secrets (TOTP secret, recovery codes) use `backdrop:'static'` modals
  and are never re-fetchable — don't add endpoints or caching that would change that.
- **"Confirm it's you" with the second factor (7 Dec 2026):** `SecondFactorGate` ([js/v2/core/second_factor.js](js/v2/core/second_factor.js),
  `.ta-sf*` in css/v2/core.css) is the ONE dialog that asks for the authenticator code, a recovery code or the passkey
  mid-session (`step_up` purpose `second_factor`: no password, no token). It is drawn on `<body>`, on classic and v2 pages.
  Three API answers bring it up: a scan read (`licences|poids|medicals/{id}?sd=1`) answered `fail: second_factor` /
  `second_factor_setup` — the screen calls `if (SecondFactorGate.handle(data, retry)) { return; }` beside its `templogin`
  check (all ten screens with a password prompt do); ANY request answered `scope: 'sign_in'` (a club asks its members — "Everyone must use two-step sign-in",
  enforced on the server since 7 Dec 2026 — or its admins for two-step: `secondFactorDoorInterceptor` opens it with no way round but "Sign out", or sends an admin with no two-step
  to the Security page's enrolment lock); and `scope: 'security'` (changing how you sign in). While the sign-in dialog is
  up `ToastService.quietUntil` keeps the page's "could not load" toasts quiet. The two club switches are
  `two-step-admins` / `two-step-documents` in `McSetCat.SET`. Contract: `FRONTEND_SECOND_FACTOR_POLICY_GUIDE.md` (backend repo).

## Account Email Addresses & Step-Up Authentication

One account, one primary + verified secondaries, every mutation behind a
step-up (password + second factor). Added 2026-10-26; contract and the list of
every file: `FRONTEND_ACCOUNT_EMAILS_GUIDE.md` (backend repo), rationale
`ACCOUNT_EMAILS_DESIGN.md`.

- **`StepUpService.Run(opts, action)`** ([js/services/stepUpService.js](js/services/stepUpService.js))
  is the one entry point for anything step-up-gated (now: emails; later:
  password change, passkey enrolment). It opens `views/modals/step_up.html`,
  retries once on `STEP_UP_REQUIRED`, resolves `{error:'CANCELLED'}` on back-out.
- **Security page card** `AccountEmailsController as ae` in
  [views/my_account/security.html](views/my_account/security.html) (`.ae-*`,
  [css/account-emails.css](css/account-emails.css)); make-primary updates
  `$rootScope.globals.currentUser.email` + re-persists the globals cookie, never
  re-runs `SetCredentials`.
- **Public pages** `/email_confirm/:token` and `/email_cancel/:token` are baked
  into emails — paths can never change; GET only displays, POST acts (mail
  scanners prefetch links). Any failure → one uniform "invalid or expired" panel.
- **Staff recovery** `AdminEmailRecoveryController as rec` on the super-admin
  Security page (`.aer-*`); backend enforces `FOUR_EYES` / `ADMIN_2FA_REQUIRED`.
- Every backend code from this feature is in the write-guard `HANDLED_CODES`;
  `/account_email_confirm/` is in `SILENT_URLS`. Add new codes there, not ad hoc.

## Track Data (per-leg replay, track events, reconciliation)

Fox tracker recordings now yield track-derived events and a tracker·track·sheet
reconciliation (added 2026-10-26; contract `FRONTEND_TRACK_DATA_GUIDE.md` /
`BACKEND_TRACK_DATA_GUIDE.md` in the backend repo).

- **Service:** [js/services/foxTrackService.js](js/services/foxTrackService.js) — every `fox_track/*`
  call plus the SHARED copy helpers (`verdictLabel`, `methodLabel`, `landingKindLabel`,
  `countsSourceChip`, `flagLabel`). Name a verdict/flag/source through these, never ad hoc.
- **Directives:** `<track-reconciliation pls-id club-id>` ([js/directives/trackReconciliation.js](js/directives/trackReconciliation.js),
  `.trc-*`) renders nothing on NO_TRACK/FORBIDDEN and emits `trackCounts:applied` after a
  staff Apply; `<track-counts-chip source>` (`.tcs-chip--*`) goes beside any landing counts.
  Mounted on the instructor debrief and the flight-edit modal; the book-in form uses the chip.
- **Replay:** events ride `FlightMapAdapter.setPins` (coloured dots — the adapter only draws
  circles) and ticks on the scrubber strip (the height profile canvas is a separate directive).
- **Admin:** `dashboard.super_admin.fox_track_tools?imei` (`.ftt-*`) — backfill loop, segments,
  inspect, links scan → repair / undo / resolve. Resolve and repair log under one batch label;
  Undo reverses the whole batch.
- **Suspect splits** (`<suspect-splits club-id admin>`, [js/directives/suspectSplits.js](js/directives/suspectSplits.js), `.ssp-*`):
  manager page `dashboard.manage_club.split_review` (`/flights/split_review`, linked from the flights
  toolbar) and a card on the admin track tools. Undo folds leg 2 back ONLY on a phantom boundary
  (`NOT_SUSPECT` otherwise) — a mistaken but genuine split is released through **Cancel claim**.
- **Where the reconciliation shows:** ONLY on the ToAviate-admin track tools page
  (`dashboard.super_admin.fox_track_tools?pls=<id>`, "Flight analysis" card, `start-open="true"`).
  The debrief and flight-edit screens show a link there for ToAviate staff (`isToAviateStaff()`)
  and nothing for anyone else; the `<track-counts-chip>` was removed from member-facing forms.
  The book-in form seeds landing counts from the live recommendation (`prefill_counts_from_track`).
  Claim a Flight shows ONE airborne time / landing count per row ("most accurate wins": the track file's
  figure when `track_calculated_status == 'ok'`, else the tracker's — `vm.best_airborne_seconds` /
  `vm.best_landings`); the source is a tooltip only. The maintenance-logbook side of the same rule
  (which airborne time the airframe/engine/prop logbooks sum, with an `airborne_source` stamp) is
  SPEC'd in the backend repo's `BACKEND_AIRBORNE_SOURCE_GUIDE.md` — not built yet.
- **Cancel claim** (Manage Club → Flights, manager only; `views/modals/cancelClaimModal.html`,
  `CancelClaimService`, contract `FRONTEND_FLIGHT_CLAIM_CANCELLATION_GUIDE.md`) is the "release this
  flight back to Claim a Flight" action: money reversed, invoices voided, records archived, sheet reset
  to `fox_claimed = 2`. On a split pair it releases BOTH legs and recombines them into one placeholder —
  contract `FRONTEND_FLIGHT_CLAIM_CANCELLATION_GUIDE.md` §9 (`split` block; `OTHER_LEG_ACKNOWLEDGEMENT_REQUIRED`
  → checkbox; `BLOCKED` + blockers; money for a shared booking is reversed once, on leg 1).
- The backend's error codes for this feature are in the write-guard `HANDLED_CODES`.

## Manage Club area hubs (Ops · Accounting · Admin · Super-admin — batch 19, 2026-11-10)

Step 2 of `../backend/ops/plans/PROPOSAL_MANAGE_CLUB_STRUCTURE.md` (§5 = the owner's areas). Four abstract parent
states — `dashboard.manage_club.ops_hub` / `accounting_hub` / `admin_hub` / `super_admin_hub` (`url: ''`,
`views/manageclub/area_hub.html`, `AreaHubController as hub`, registered directly under `dashboard.manage_club`) —
own an area bar ("Back to Manage Club"), the area's TAB row and the active tab's PAGE row (pills) above a nested
`<ui-view class="achub__view">`. **Every** Manage Club state is a child of one hub (`parent:` in app.js; dotted
children such as `.vouchers.add` follow their dotted parent) and carries `data: { area: 'ops' | 'accounting' | 'admin'
| 'super_admin' }` (children inherit it). Names, URLs, templates and controllers are unchanged — the hubs change the
chrome, not the addresses — so no redirect state was needed. The tab → page map lives ONCE in
`js/controllers/areaHubController.js` (`AREAS`); the home page `views/manage_club.html` (five tiles: the four areas
listing their tabs + Safety, no controller) repeats it statically — keep the two in step. A page two areas use
(Vouchers, Trackers, Invoices, Instructors, Records to File, Missing Students, the Settings cards) sits under ONE hub, but
**the chrome follows the area the person ENTERED, not the page's home** (owner, 10 Nov): a tile click records the area
(`mc-area-tile` directive → sessionStorage `ta_mc_area`), `AreaHubController.applyArea` keeps that area while it lists the
page (else the page's own `data.area`), so Ops → Take payment shows Ops' bar with "Take payment" active on Accounting's
Invoices page; there are no "opens in …" pills any more. The remembered area WINS while it lists the page, so a deep link to
Invoices (memory becomes Accounting) followed by /manage_club/vouchers stays under Accounting (Reports → Voucher sales
lists it) — by design, not a bug. A shared page's own sub-nav follows the area too
(`hub.inArea('accounting')` on `_invoices_nav` / `_stats_nav`, `'ops'` on `_airfield_nav`, `'admin'` on `_vouchers_nav`;
`$root.mcArea === 'ops'` on the Members hub bar, whose own controller is also `hub`).
**Home page views (owner, 10 Nov):** two tabs on `views/manage_club.html` — Grouped view (the tiles) and Flat view (every page in
one list + a filter box; Enter opens the first match — the DEFAULT since 10 Nov, owner; the box takes focus on desktop),
`ManageClubHomeController as home` via `ng-controller` (no state change), a Grouped choice remembered in localStorage
`ta_mc_home_view`. Ops → Take payment still opens Accounting's Invoices under the Ops bar — a front-desk "take payment" page
was discussed but NOT built (owner, 10 Nov: ignore for now). The flat list is the file-level `MC_AREAS` flattened (plus the Safety screens), so it can't drift;
the map and its helpers (`MC_PREFIX`, `mcPage`/`mcCard`/`mcTab`, `MC_SMS_STATES`, `MC_AREAS`; `AreaHubController.AREAS` still
points at it) are file-level globals in areaHubController.js — keep the `mc`/`MC_` prefix. Styles `.mchome*` in manage-club-hubs.css. The older tab bars
(`_vouchers_nav.html`, `_invoices_nav.html`, `_stats_nav.html`, `_airfield_nav.html`, `trackers/_nav.html`,
`members_hub.html`) stay inside the pages; the Vouchers / Trackers ones carry `data-area` per tab. Settings cards are
reached as `dashboard.manage_club.settings({card: '<id>'})` (`url: '/settings?card'`, `reloadOnSearch: false`; the
hub scrolls to the card's `id` in settings.html) until step 3 splits that page. Zone colours + tile styles:
`.achub--<area>` / `.mcarea--<area>` in `css/manage-club-hubs.css`. Access is still the single Manage Club guard
(below); step 4 switches it on `data.area`. The hub chrome hides itself for the non-admin exceptions
(`hub.showChrome`). Out of the nav on purpose: `payments_to` (`/bank_settings`, a dead 2017 Stripe card form that
throws on load) — see `../backend/ops/plans/LATEST_DOING.md` 19.2.

## Members hub (Manage Club → Ops → Members: Members / Requests / Instructors / Missing Students / Records to File)

`dashboard.manage_club.members_hub` is an abstract PARENT state (`views/manageclub/members_hub.html`,
`MembersHubController as hub`) that owns the gradient header + tab bar; the four screens are its children
(declared with `parent:` so their names, URLs, controllers and `data` are unchanged —
`dashboard.manage_instructor_bookings` keeps its top-level URL via `url: '^/dashboard/…'`). Only the nested
`<ui-view class="mhub__view">` swaps, so the chrome never re-renders and the width is stable. Each child sets
`data.hub = { title, subtitle, icon }`; child templates start at their body (`.snazzy-page--hub` /
`.members-page--hub`, padding 0). **ui-router gotcha:** a state is only queued when its DOTTED-name parent is
missing, so a child that names the hub via `parent:` must be registered AFTER the hub in app.js (the hub sits
directly under `dashboard.manage_club`). The host `ui-view` is widened with `:has(> .mhub)` because
`.centre_align_boxes2 > div` is a centred flex row that shrink-wraps pages to their content.

**Other Manage Club hubs** are tab bars only (`_vouchers_nav.html`, `_invoices_nav.html`, `_stats_nav.html`,
`_airfield_nav.html`, ng-included under each page's own header; see `css/manage-club-hubs.css`). Since 2026-11-10
(batch 18) Settings is only settings: Schedule Display (`dashboard.manage_club.schedule_display`), Data Import
(`.data_import`, hosts `tpc_import_home.html` + `training_record_reassign.html`), BookedScheduler Sync (`.bs_sync`),
the Voucher Widget (Vouchers hub tab) and Airfield Bookout + AirfieldHub (Airfield Integration hub, URLs under
`/manage_club/airfield/…`, old URLs redirect via redirect STATES `*_legacy` / `airfield_index` in app.js — not
`$urlRouterProvider.when`, which loops with the Manage Club guard) are Manage Club sections of their own. Since batch 19
(same day) the landing is the five area tiles above and the members hub itself is a child of `ops_hub`.

## v2 designs beside v1 (the "Try our v2 designs" switch, 8 Nov 2026)

Every approved mockup (`../mockups/my-account/*.html`) is built as a **v2 screen beside today's (v1)**, behind ONE
per-browser switch. Nothing v1 changes when the switch is off. Build log, owners, contracts and hidden-for-backend lists:
`../mockups/v2-build/README.md` (master board), `BUILDER_BRIEF.md`, `fe-<group>.md` per screen group, `be-alex-3e.md`
(backend contracts C1–C9). A later release makes v2 the only design (v2 states take the v1 URLs; the switch and v1 files go).
- **Core** ([js/v2/core/design.js](js/v2/core/design.js), [css/v2/core.css](css/v2/core.css)): localStorage
  `toaviate_design_v2 = '1'` (`DesignService.isV2/set/toggle`, `$rootScope.designV2`); `<design-switch>` is the ONE control
  (see "One way back" below); `<design-back>` draws nothing since 12 Nov — don't add it to new pages. Abstract state
  `dashboard.v2` (URL `/dashboard/v2`, template `<div class="v2-host" ui-view>`); body gets `.ta-v2` (grey ground) on v2 states.
- **One way back to classic (owner, 12 Nov 2026):** the pages' own "Back to classic designs" links are gone — `<design-back>`
  renders nothing and core.css hides it plus any wrapper that held only it (`:has(> design-back:only-child)`; the tags stay in
  the templates until v1 goes), and the scheduler's bar link is removed. Desktop, classic pages and the scheduler: the floating
  bottom-right pill. **Phones on a v2 page:** `<design-switch foot>` (mounted LAST in views/dashboard.html) is a quiet "Back to
  classic designs" button at the END of the page, not floating. The page's own bottom room (`.ta-page` padding — bigger under a
  fixed action bar — or the book-out root `.bo`) is handed to it: the directive measures that padding into `--v2-foot-pull`
  and the button is pulled up by it and followed by it, so it sits 16px under the content and above any bottom bar with
  nothing for a page to do. A new v2 page whose root is neither `.ta-page` nor `.bo` and has a fixed bottom bar must be added
  to that selector in design.js. Walks: scratchpad `hdr/oneback.js` (every id-less v2 page, both widths, real backend),
  `oneback2.js` (scheduler + classic, switch on / off), `oneback3.js` (tapping it).
- **Routing:** each screen file registers `dashboard.v2.<name>` (URL under `/my_account/…`, SAME param names as v1) and
  `DesignRoutesProvider.map('<v1 state>', 'dashboard.v2.<name>')` for every v1 state it replaces (children too). The
  `$stateChangeStart` hook moves a mapped v1 state to v2 while the switch is on and back while it is off, so email links,
  bookmarks and `ui-sref` to v1 names keep working in both designs. ⚠️ The redirect carries only DECLARED params: a screen
  that an outside provider returns to (Stripe `setup_intent`/`payment_intent`, GoCardless `redirect_flow_id`) reads them from
  `window.location` when its file loads (see js/v2/memberships/memberships.js). `dashboard.my_account` itself maps to
  `dashboard.v2.home`; its v1 children still open in the v1 shell when they have no v2.
- **Files:** one JS per screen `js/v2/<screen>/<screen>.js` (states + maps + controllers + small `XV2Data` factories; named
  functions + `$inject`, checked minification-safe), views `views/v2/<screen>/`, CSS `css/v2/<screen>.css` (one page prefix,
  tokens only, on ta-base.css). All are registered in index.html; the Gruntfile globs `js/v2/core/*.js` + `js/v2/*/*.js`
  and lists each `css/v2/*.css` after ta-night.css. Reuse v1 services by injecting them; never edit v1 files for v2.
- **Layout in the app:** on `dashboard.v2.*` views/dashboard.html swaps its two `.centre_align_boxes2` wrappers for
  `.v2-shell` (`$rootScope.v2Page`, set in design.js), so none of the legacy `.centre_align_boxes2 …` rules (max-width on
  every element, centring, phone padding) reach v2. `body.ta-v2` padding-top puts the page 18px under the 50px header (12px on
  phones) like the mockup frames; `--ta-top-offset: 50px` starts ta-base's full-screen layers (`.ta-dlg-scrim`, the open
  `.ta-combo`) below `#main_header2` (the mockups leave it 0); `.ta-page` keeps 16px gutters from 769px until its width fits.
  Desktop dialogs still centre on the WINDOW like the mockups (core.css, 10 Nov): the scrim's bottom padding gives the offset
  back, and `.ta-dlg-scrim > .ta-dlg` has `margin-block: auto` + `max-height: calc(100% + offset)`, so a tall dialog runs
  from 20px under the header to 20px above the bottom. Don't add per-page scrim padding for this.
- **v2 baseline (core.css)** — the mockups run on browser defaults + ta-base only; the app's bootstrap / styles.css ELEMENT
  rules are undone inside v2 at specificity 0,0,1 (`:where(.v2-host, .ta-dlg-scrim, .ta-pickmenu) tag`, loaded later, so
  every class still wins): `* {font-family: Arial}`, button / input line-height + font-weight, checkbox / radio margins (back
  to the browser's), `label`, `output`, `small` + `a small` (11px / #777 / block / −0.6em pull-up), `dl/dd`, `th`, table margin + table-part vertical-align, `ul li {color:#999;
  cursor:pointer; transition}` + its `:hover {color:#111; underline}`, `a {color:#39c; font-weight:400}`, bootstrap `a:hover/a:focus` colour + underline, the
  `.ng-valid/.ng-invalid.ng-dirty` green / red borders (ta-base field borders restated for dirty fields), body weight 300, bootstrap `kbd` caps and the hidden search-field clear ×.
  styles.css's own `a:hover` / `a:active` (#4BF / #1FB on black) skip v2 via a zero-weight `:where(:not(.v2-host *, …))`.
  **Rule: every link class on an `<a>` states its own :hover / :focus colour.** (ta-base now does for `.ta-back` and every `.ta-btn` variant.) Found a new leak? Fix it in core.css (one
  place), not per page — confirm with `whorule.js` first.
- **Design fidelity (8–9 Nov):** every v2 page was compared with its approved mockup (same viewport + theme, the API
  answered with the mockup scenario's own data) — `scratchpad/v2/fidelity/fidelity.js` (computed-style diff per class
  signature + side-by-side shots, `routes` fixtures, `HOVER=1`), `agg.py`, `whorule.js`; brief `../mockups/v2-build/
  FIDELITY_BRIEF.md`; per-page results and deliberate differences in each `fe-<group>.md` "## Fidelity pass". Use the
  mockup's markup (a `div` where the mockup has a `button` changes line-height, alignment and focus).
- **Documents open IN the page** (`<ta-doc-view route file title>`, js/v2/core/docview.js, `.ta-docview*` / `.ta-docfull*` in
  ta-base.css): the file is fetched through its `show_file` route and drawn in the dialog (image, or a PDF frame). Used by
  Aircraft status (`vm.openDoc`, views/v2/aircraft/_dialogs.html) and, since 11 Nov, v2 book-out (`vm.bo_open_doc` — it only
  downloaded before; same ta-dlg markup, the dialog's Download still saves). **Full screen** (owner, 11 Nov — the defect photo
  lightbox's look): the image or the "Full screen" button opens `.ta-docfull`, a near-black lightbox appended to `<body>` —
  image click = zoom (fit ↔ large, scroll to pan), a PDF fills the screen in the browser's reader; Download ("Insurance.pdf")
  and Open in a new tab are icons in its bar; Esc (caught in the capture phase) closes the lightbox only, and the app header
  steps aside (`body.ta-docfull-open`, core.css). iOS PDFs keep "Open in a new tab". Any new v2 document row should use it.
  **The lightbox is a service of its own since 13 Nov (owner: "zoom into the document, or see it full screen" on My Account):**
  `TaDocFull.open({index, count, at(i) → {url, kind:'image'|'pdf', title, sub, name, ext}, onIndex, onClose, actions})` (same
  file; `<ta-doc-view>` calls it). `at` is read every digest, so a full-size scan can replace its thumbnail while it is open.
  Under the document: a pages pill ("2 of 4", arrow keys) when there are several, and a zoom pill (− Fit +, steps 150 … 800%,
  the label = back to fit); a click / tap zooms AT that point, pinch (two-finger touch handlers; the stage has `touch-action:
  pan-x pan-y`) and ctrl + wheel zoom smoothly, keys + − 0. The zoom class and width go on the element directly (not via the
  digest) so the point under the pointer can be kept. `actions: false` drops Download / new tab — used for the ENCRYPTED scans:
  the licence / medical scan viewer (`vm.viewFull`, the scan itself + "Full screen" in views/v2/licences/_dlgs.html; the
  lightbox's page moves the dialog underneath too), proof-of-ID images once shown (`vm.imgFull`, list + form) and the
  differences form's saved logbook pages (`vm.dPageFull`). A page that shows an image the user must READ should open it this
  way, never in a box of its own. Walk: scratchpad `hdr/zoom.js` (123: both widths, real backend, generated scan pages).
- **My Logbook says the pilot's name, not "Self"** (owner, 11 Nov): `vm.me` in js/v2/logbook (from the signed-in user) —
  "A. Reynier", a quiet initial + the surname strong (`.lgb-me`), in the PIC / instructor column and the opened flight's PIC line.
- **Times you type or pick: `<ta-time ng-model input-id label near min step format ng-disabled>`** (js/v2/core/timefield.js,
  `.ta-time*` in ta-base.css; owner, 11 Nov — "use it on every v2 screen that takes brakes off / take-off / landing / brakes
  on"): a time of day as a text field + a list under it. Type "1050" / "10:50" / "10.5" / "950" / "9" (committed on Enter /
  Tab / leaving; number pad on phones) or pick from the list of 5-minute times. The list opens only when ASKED (click / tap,
  typing, an arrow key — never on focus alone, so Tab and a page's focus-the-error don't drop it over the next control), at
  the value, else at `near`; it narrows as you type, greys times before `min`, and sizes / flips itself to stay inside the
  window and any scrolling ancestor (a `.ta-dlg`). Esc undoes, emptying clears, text that isn't a time puts the old value back.
  `step` = what a TYPED time is rounded to: 5 (default) or `step="1"` (keeps the minute; the exact minute joins the list). A
  value already off the step (a tracker's 09:58 in a 5-minute field) is shown as it is and never changed by looking at it.
  **Owner's rule (11 Nov): BRAKES off / on and logbook OFF / ON BLOCKS = 5-minute steps; TAKE-OFF and LANDING = the minute.**
  `format` = the model: 'H:mm' (default, v1's), `HH:mm` (logbook), `date` (a Date on 1 Jan 1970 / null — what `type="time"`
  gave; the amend dialog). **Where:** v2 book-in's four manual times (brakes off / on step 5, take-off / landing `step="1"`: owner, 22 Nov 2026, E10; the gap since the time before
  is a `.ta-hint` under the field — `vm.bk_time_gap`, list start `vm.bk_time_near`), the amend-times dialog
  `<claim-times-dialog>` (Claim a Flight + book-in; brakes 5, take-off / landing 1; date), the logbook entry's Off / On blocks
  and the SkyDemon import cards (step 5, HH:mm, `ng-disabled` on a skipped card), and the CLASSIC "Add flight" dialog
  (`views/modals/manual_flight_form.html` — owner's exception to "v1 is frozen", 11 Nov; brakes 5, takeoff / landing 1).
  **Imports are rounded as the file is read** (owner, 11 Nov): the logbook's SkyDemon cards round off / on blocks and the Add
  flight dialog rounds brakes off / on to the nearest 5 minutes (`round5`); takeoff / landing and SkyDemon's own TOTAL are kept.
  **The 24-hour-clock question** (`early="8"`, default; "0" = off): a time ENTERED before 08:00 gets an amber line under the
  field — "01:05 is in the middle of the night. Did you mean 13:05?" + "Use 13:05" / "Keep 01:05" (`.ta-time__ask`). Never
  for a time that was already there (tracker, import, a value the page sets). NOT converted: the pre-flight check's time and the safety
  report's time (not flight times). Walks: scratchpad `hdr/times.js` (book-in, needs an open book-out), `times2.js` (67:
  amend dialog, logbook list + entry, SkyDemon), `times4.js` (40: the question, the Add flight dialog, import rounding, fonts),
  `times3.js` (30: the default mode in a harness) — real backend, every write intercepted.
- **Screens:** home + reminders, bookings + history (`bookings/v2/upcoming`, C1), book-out (v1 = the 5 Nov files, v2 =
  js/v2/bookout `BookoutV2Controller`), book-in + finish & pay (server maths, below), claim a flight (journey log retired →
  logbook), logbook (+ shared `<ta-combo>` / `TaComboMatch` / `LgbFmt` in js/v2/logbook, aircraft search C7, currency C8),
  aircraft status / one aircraft / journey log (grounding C5), flight replay (`FlightReplayController` on a v2 template,
  styles scoped under `.frv2`), safety (SMS member screens), invoices + payments, memberships + payment methods, club
  documents / price list / vouchers, licences / medical / differences, profile / next of kin / proof of ID / invite,
  security (2FA lock allows `/dashboard/v2/my_account/security` in app.js), training (syllabus, course, lesson, records),
  questionnaires / material / exams / CAA forms. Scheduler v2 joined the switch (above). Each group's "hidden until the
  backend lands" list is in its fe-*.md and on alex-3e's board (B17–B32).
- **Book-in v2 = server maths** (be-alex-3e C4): `GET plane_log_sheets/v2/book_in/{pls}/context` once (again when crew /
  claimed flight change) → `POST …/quote` with only the pilot's entries (no writes, p95 ~35 ms; debounced 200 ms, latest
  wins, "Updating", Pay waits for a complete quote; a stale `context_hash` returns the quote + `context_changed` + the new
  context) → `POST plane_log_sheets/v2/book_in/{pls}` (quote_hash + idempotency_key + payment{method}): recalculates
  (`QUOTE_CHANGED` + quote), saves through today's complete_book_in, THEN charges; card machine / new card come back
  `awaiting_card` + invoice_id (start by invoice_id; new card finishes with `payments/process_payment`), saved-card 3DS =
  `requires_action` → `cards/check_payment {paymentID}`. Split flights stay on today's PUT (`SPLIT_NOT_SUPPORTED`). The
  codes are in the write guard's `HANDLED_CODES`; the quote URL is silent (`SILENT_URL_PATTERNS`). v1 book-in is unchanged.
- **Book-in landings = ONE number with its split** (owner, 14 Nov 2026: "8 + 4 = 12: just 1 number with a split"): the Landings block of
  views/v2/bookin/book_in.html leads with `.bki-land` ("12 landings in total" + `vm.bk_land_split()` = "8 full stops + 4 touch and goes"
  [+ "1 away"]; one kind only = "all full stops" / "a full stop"), then the steppers Full stops · Touch and goes · Landings away; the
  summary's Route row adds the split in brackets (`bk_land_split(true)`). The member-facing words are "touch and go(es)" — never
  "stop-and-go" on a member-facing v2 page (owner, 14 Nov: a landing where the aircraft STOPPED on the runway and took off again is a "full stop" to a
  UK pilot; a touch and go = no stop). A tracked stop-and-go is ADDED to the full stops: this form, Claim a Flight's breakdown (`ldgBreakdown`) and the v2
  replay's "Full stops" tile. The replay says the same in BOTH designs (owner, 14 Nov, the owner's v1 exception): legend "Full stop landing" · "Touch-and-go", a tracked
  `stop_and_go` pin / tick / card is red like a full stop and labelled "full stop landing" (`FoxTrackService.landingKindLabel(k)`; pass
  `detail = true` only on ToAviate's own screens — track tools, reconciliation notes — where it reads "full stop (stop-and-go)").
  Classic Claim a Flight still says "stop-and-go" (v1, untouched). Walk: scratchpad `hdr/replaylegend.js` (14, one stop-and-go injected).
  Walk: scratchpad `hdr/land.js` (39, an open book-out, every write refused in the browser).
- **Testing v2** (scratchpad Playwright): `localStorage.setItem('toaviate_design_v2','1')` after login; give every browser
  context its OWN userAgent (a login deletes the same user's sessions with the same UA, so parallel runs log each other
  out); move the mouse in runs over 5 min (the idle privacy blur covers the page); desktop 1440 + phone 390, light + night.
  Lead integration: `scratchpad/v2/lead/v2_all.js` (every mapped v2 state through its v1 state), `di_check.js`.
  `js/v2/bookin/bookin.js` is the source of truth (the builder's scratchpad pieces + assemble.sh are disposable).
- **Round 3 (9 Nov):** in-app jumps to a mapped state PUSH history, URL-driven arrivals REPLACE (design.js compares
  `$location.path()` with the target href — this ui-router passes no transition options); `DesignRoutesProvider.classic(v2, v1)`
  gives a v2-only page a classic page to fall back to; `<design-back>` has its own scope; `DesignService.set` puts the flag
  back if a leave guard cancels the move. `ToastService.handledInline()` — call it when a page shows a failed write's error
  inline, so the write guard's generic toast stays quiet. Phones: core.css gives small ta-base controls an invisible 44px hit
  area (look unchanged). Sales enquiries (C19): member `/my_account/questions[/:id]` (js/v2/enquiries, opens whatever the
  switch says, plus the "Ask us" dialog) and the ToAviate inbox `dashboard.super_admin.sales_enquiries` (js/v2/enquiries_admin).
  Manage Club → Settings "Split Flights: Taxi Time" (`clubs.split_taxi_mode` once → `taxi_once`: parked time between same-crew
  legs isn't charged | each_leg; shown only with TPC-style charging). Questionnaires: "Students see the correct answers after
  release" (`show_correct_answers`, C17). SMS bulletins: sign-off due date on publish (C25).
- **Round 3, finished (9 Nov):** Training hub = one 5-tab bar (`views/v2/training/_hub.html`) on every training / exams
  page; v2 home has an always-visible "Ask ToAviate" tile and the "Get ready to fly" checklist (C31, same steps for every
  club); members confirm debriefs filed / edited from 9 Nov 2026 only. **Replay share links** (C30): the public state
  `flight_share` (`/f/:token`, in publicStates / publicPages / unauthEndpoints); `.htaccess` sends `/f/{token}` to
  [share.php](share.php) BEFORE the index.html catch-all — it prints og: tags (registration, route, minutes, nm, "Shared
  by", first photo) into index.html for link-preview crawlers, noindex + origin-only referrer; API host from env
  `TOAVIATE_API_BASE`, else guessed from the site host. The Gruntfile copies share.php into dist/. Invite links are e-mailed
  (C32). Manage Club → Settings "Who Can See Flight Tracks" (`clubs.flight_tracks` crew_once_booked_in | all_members).
  **Units:** fuel uplift = litres (the pump), the check dialog's fuel = US gallons (the aircraft gauge), oil = quarts (the
  tank, and uplifts come in quart cans) — the journey log column `oil_uplift_litres` actually holds QUARTS. Lead checks:
  `scratchpad/v2/lead/v2_all.js` (switch on) + `v1_all.js` (switch off, every mapped classic state) + `admin_smoke.js`.
- **10 Nov owner additions:** v2 Bookings shows lesson requests an instructor DECLINED (48 h, the instructor's reason quoted;
  upcoming `declined[]`, be-alex-3e C45). Split flights: leg 1 is charged to the split point the user picks, leg 2 from it
  (C46: the split preview's `split_at` → the v2 quote's `split {at, part:1, crew_mode}`); one per-flight surcharge per leg
  stays the default. Pre-solo questionnaires pass only on an instructor's explicit outcome (`outcome: 'passed'`; `Mark
  reviewed` takes an attempt off the list without a pass): the classic review page has "Mark as passed" (owner's v1
  exception), v2 shows Passed / Not passed (`review_outcome`). Manage Club → Settings "Who Confirms Voucher Lesson
  Requests" (`clubs.voucher_request_routing` both | instructor | club; `pending_by: 'both'` → "Dana or the club").
  Otherwise v1 is frozen (owner, 10 Nov: v2 becomes the only design soon).
- **Amend a waiting flight's times (owner 10 Nov, be-alex-3e C47):** Manage Club → Settings "Who Can Amend Flight Times on Claim
  a Flight" (`clubs.claim_times_edit` off | admins | staff, OFF by default). v2 Claim a Flight: staff get "Amend times" on an
  unclaimed, unsplit flight (`can_amend_times` per flight decides) — TPC clubs enter take-off + landing and the server adds the pad
  (`tpc_pad_minutes`, 5) either side, others the four times; a reason is required. Like the TPC import, the tracker's own times are
  kept (`times_amended.original`), every change is logged (`fox/claim_times/{pls}/history`) and "Put back the tracker's times"
  reverts until the flight is claimed. The amended times count everywhere (billing, logbooks, aircraft hours); v2 book-in shows
  "These times were amended by …" and, for staff, its own "Amend times" button + "Put back the tracker's times" on the Times card
  (a direct claim reloads the page after a save; a claim onto the pilot's own sheet re-fills the card, re-fetches the context and
  re-quotes). The dialog is ONE directive, `<claim-times-dialog am on-saved on-close>` (views/v2/claim/_amend_dialog.html), and
  `ClaimV2Data` (js/v2/claim) holds the calls + `form / check / body / whyOf / amendedOf` (its refusal table sits BEFORE
  `return service` on purpose). ⚠️ The amend / revert reply `flight` is a tracker-list row whose `id` is the tracker entry, not
  the sheet — copy its time fields, never the row. NOT_CLAIMABLE / SPLIT_LEG / NOT_AMENDED / *_FAILED are in HANDLED_CODES.
- **Free (non-revenue) flight at book-in (owner, 17 Nov 2026; v2 only):** a club ADMIN (manager / club super-admin / ToAviate staff; not
  an instructor) books a flight in at no charge from the Charges card of the v2 book-in — which is where "This was me" on Claim a Flight
  lands. The server offers it (`context.sheet.can_mark_free`, added after the context hash) and prices it: the quote and the commit take
  `free_flight: true` + `free_reason` (`quote_inputs()` sends them only while `vm.bk_free_on()`); every charge is 0, NO package hours are
  used, a fuel / oil claim the pilot paid is still credited; the quote answers `free`, `free_flight`, `free_waived` (what it would have
  cost). Anyone else → FORBIDDEN; a split → VALIDATION_ERROR `free_flight` (the page says "charged as normal", `vm.bk_free_blocked()`);
  the commit needs the reason (VALIDATION_ERROR `free_reason`), keeps who / when / why / the amount in `free_flights` (one row per sheet,
  migration `2026_11_17_110000`; replaced or removed when the sheet is booked in again; `BookInCalculator::free_flight_of`) and closes the
  zero invoice as `free` (v1's free finish) — any other £0 v2 book-in (maintenance booking, package) still leaves its invoice `issued` at
  0.00 as before. Page: `.bki-free` offer → dialog `vm.bk.dlg === 'free'` ("Are you sure this was a free flight?", before → after,
  required reason + three suggestions; a `<form>` so Enter confirms) → amber note with "Charge it after all" / "Change the reason"; the
  finish button reads "Finish · free flight". Unmigrated backend: `can_mark_free` false, nothing shown. Nowhere else shows the record yet
  (Manage Club → Flights / a report was not asked for). Tests `BookInFreeFlightTest` (4); walk scratchpad `free/walk.js` (76: a real
  free book-in in a throwaway club, the pilot refused, phone + night; fixtures `free/fix.php make|clean`).
  ⚠️ Found on the way, fixed in js/v2/core/timefield.js: `<ta-time>` selected its text a tick after focus WITHOUT checking it still had
  the focus; `select()` on a blurred field takes the focus back (Chrome), so two time fields focused within the same instant stole it
  from each other for ever and nothing else on the page could be typed in. A script hits it (click + fill + Tab with no pause); it made
  walks flaky ("the quote never completes", "the dialog's field is empty after fill").
- **Claim a Flight, "Looks like yours" (owner, 17 Nov 2026):** each row of the card says its DAY (`f._day`, `.cj-day`; the list below
  has day headers, the card has none) and has **"Not me"** beside "This was me" (on phones the card's buttons show under the row).
  "Not me" is kept ON THE SERVER, per member and flight, so it follows them to every browser: `POST fox/not_mine/{pls}` and
  `…/undo` (`Fox::not_mine`, table `claim_not_mine`, migration `2026_11_17_100000`; safe to repeat; NOT_FOUND when the sheet is not a
  tracker flight), and `match_booking.not_me` (bool) on `fox/user` + `fox/plane` (`Fox::booking_matches`, behind
  `Fox::not_mine_available`). Nothing about the flight, the booking or anyone else's list changes: the flight goes back under its day
  with a "You said not you" pill, `f._match` stays on the row (so "This was me" from the list still links the booking) and the opened
  row offers "It was me after all" (`vm.wasMe`). The row moves at once and comes back with a "Not saved" toast if the save fails.
  Only an UNMIGRATED backend (no `not_me` key, NOT_AVAILABLE) falls back to this browser's localStorage
  `toaviate_claim_not_me_<user id>` (sheet ids). The booking itself still reads "never booked out" for the club. Tests:
  `ClaimNotMineTest` (2); walks scratchpad `claim/walk2.js` (25: real matches, a second fresh browser, undo, a failed save) and
  `claim/walk.js` (60: layout at three sizes + the unmigrated fallback).
- **Sign-in, two-factor and password reset v2 (owner 10 Nov, mockups/login/login.html):** PUBLIC states `login_v2` (`/v2/login`),
  `password_reset_v2`, `password_reset2_v2` (`/v2/password_reset[/:token]`) in js/v2/login/login.js map the classic `login` /
  `password_reset` / `password_reset2` (e-mailed reset links and the services' 401 → `/login` open whichever design the switch
  says); they are in app.js `publicStates` / `publicPages`, and a stale 401 on `/v2/login` is no freeze either. The sign-in page
  runs the LIVE `LoginController` on the v2 template — `LoginV2Controller` instantiates it with two locals: a quiet
  `ToastService` (warnings / errors are said in the card — a field message after `highlightField`, else a note; successes and
  anything raised while signing in stay toasts; `handledInline()` keeps the write guard quiet) and an `AuthenticationService`
  wrapper (`Login2` accepted → the signing-in card with the runway; `SetCredentials2` → "Opening your clubs" → "Ready"). Keep the
  ids `email / password / email_code / two_factor_code / two_factor_lost_why` — the controller focuses and highlights by them.
  Forgot / reset have their own `PasswordResetV2Controller` (five live rules, dead link = a done card). `body.ta-login` drops the
  body padding (the page draws its own header, logo + Main website + Sign in). CSS css/v2/login.css (`.lg-*`).
  **The "Try our v2 designs" switch is a fixed bottom-right pill on every page** (`<design-switch>`, core.css `.v2-switch`):
  mounted once in views/dashboard.html and on the v2 sign-in / reset pages and the classic reset pages (the menu tag is gone). The CLASSIC sign-in page advertises it instead (owner, 11 Nov): `<design-promo>` (design.js, `.v2-promo*` in core.css) — a brand-gradient card under the form (headline, three chips, the button, a CSS miniature of v2 that shows only where the card is ~670px wide), first step only, nothing while the switch is on; walk scratchpad `hdr/promo.js` (44); on phones it hides on v2 pages
  (their hero has "Back to classic designs") and while a `.ta-actionbar`, the logbook save bar, the booking panel or the scheduler sheet shows.
- **The runway — v2's loader (owner, 10 Nov):** `<ta-runway text steps step flying compact>` (js/v2/core/runway.js, styles
  `.ta-runway*` in ta-base.css; guidelines 4.15) is the shared "we're working on it" piece: the sign-in card uses it with
  three steps, Claim a Flight while the trackers are checked (`compact`), the book-in Finish card while saving / paying
  (`vm.bk_wait_steps` / `vm.bk_wait_step()`). **The default slow-wait indicator** (`RunwayWait` + `runwayWaitInterceptor`,
  registered in the same file): any `/api/v1/` call pending for over 1.2 s on a v2 page sets `$rootScope.taSlow`, and
  views/dashboard.html floats a small runway ("Still working…", `.ta-runway-float`) until every call has answered — no
  page has to do anything; it stays quiet while a page shows a `<ta-runway>` of its own (`$rootScope.taRunwayInline`).
  Skeletons stay the right thing for a list that is loading. Walk: scratchpad `runway/walk.js` (8 checks). The scheduler v2 page
  opens on it too (owner, 11 Nov): `.sv2-boot` card with two steps, held `BOOT_HOLD_MS` (1.4 s) from the page's start so it reads as
  an opening, the board hidden until then (`vm.booting`); an error on the first read drops straight to the error card. `sdx/boot.js` (8).
- **The boot splash (owner, 11 Nov):** `<div id="ta-boot">` is the FIRST thing in index.html's `<body>`, before any `<script>` — the
  runway drawn with its own inline CSS and an inline SVG plane (no stylesheet, font or Angular needed), so on a slow network the page
  paints it (~300 ms) while the 400 scripts download (dev; one bundle in prod). app.js's run block keeps it until the first
  `$viewContentLoaded` (15 s fallback), then fades + removes it; after 25 s its own inline script adds "taking longer than usual".
  Keep it tiny and first. The slow-wait float (`RunwayWait`) now covers EVERY page, classic ones too, and counts `views/*.html`
  template fetches as well as API calls. Check: scratchpad `boot/throttle.js` (CDP slow-4G, cold cache: login + scheduler reload
  + an in-app route change; 5 checks).
 while the switch is on, design.js sets `body[data-zone]` from the state name — `account`
  (`dashboard.my_account*`, `dashboard.v2.*`) or `instructor` (`dashboard.manage_user*`) — and core.css draws a 3px line
  under `#main_header2` in `--ta-zone` (My Account navy, Instructor Dashboard mulberry `#7a3366`) and lights that area's
  menu link (solid colour: the header stays white at night). The `--ta-zone*` tokens (ta-base.css, on `body`) are for the
  instructor pages' place markers (mockups/instructor-dashboard/zone.css); Manage Club gets graphite later.
  **The app header matches the sign-in header while the switch is on** (owner, 11 Nov; core.css `body.design-v2 #main_header2
  / #main_title / #main_logo1 / #main_menu li a`): `.lg-top`'s HEIGHT (60px, 54px to 899px), soft shadow, the logo 30px high
  and 24px in (26 / 16px to 899px), links 26px apart and 24px from the right, in `--ta-font` — the device's own system font, which the
  sign-in pages now state too (`.lg` in css/v2/login.css; they had fallen back to bootstrap's Helvetica Neue until 11 Nov).
  **The header is no longer always 50px:** `--ta-top-offset` = its height (50px classic; 60 / 54px on `body.design-v2`) and
  `--ta-head-extra` = what it gained (0 / 10 / 4px). New v2 CSS under the bar uses them (`top: var(--ta-top-offset, 50px)`,
  `calc(70px + var(--ta-head-extra, 0px))`), never a bare 50px; JS reads `#main_header2.offsetHeight`. The classic files keep
  their 50px and are answered in ONE block in core.css ("classic layers that start under the header": side panels, drawers,
  the phone menu, sticky bars, `.main_div` page offset, and `.modal` / `.snazzy-overlay` start lower by `--ta-head-extra` so
  every pop-up keeps its place relative to the bar) — add a line there when a classic layer tucks under the bar.
  **v2 has no landing page** (owner, 11 Nov): with the switch on, the bare `dashboard` state (`/dashboard`, the CLUB /
  INSTRUCTOR / PILOT tiles) opens My Account (`DesignRoutes.v2For('dashboard')` → the v2 home; one-way, so switching off on
  My Account goes to classic My Account). Login, "Back to dashboard" links and `safeBack` all land there. Walk: scratchpad
  `hdr/check.js` (47 checks: three widths, switch on + off).
- **Also from round 2:** cancel reasons are SHOWN in sentence case (`CancellationFeesService.reasonText`, the picker), the
  stored label stays verbatim; Manage Club → Settings "Members Can Pay at the Card Machine" (`clubs.card_machine_members`,
  be-alex-3e C10; pay facts `machine.members_allowed` / `can_use`; v2 book-in + invoices honour it); SMS bulletins take
  `valid_from` / `valid_until` (C11; admin form sends plain YYYY-MM-DD, members see validity / Upcoming / Expired).

## Manage Club v2 (built 19–20 Nov 2026; behind the v2 switch; not committed)

Every Manage Club mockup + the v2 CAA form page, built by 21 packages beside v1 (owner, 19 Nov: "its time to build it all").
**Master board, contracts, migrations, how to check:** `../mockups/v2-build/manage-club/README.md` (per-package reports
`<pkg>-be|fe|review|fix.md`, shared rules `FACTS.md`, the owner's open questions `QUESTIONS.md`). The mockup sections below
describe WHAT each page is; this section is how the build is put together.
- **Files:** `js/v2/mc_<pkg>/` (+ `caa_form/`, `voucher_public/`), `views/v2/mc_<pkg>/`, `css/v2/mc-<pkg>.css` (one page prefix
  per package, table in FACTS (b); renamed where the app already used the mockup's: `mci-`, `mtk-`, `mct-`). No native
  `<select>`, `alert` / `confirm` / `prompt` in any of them (pickers below; confirmations are ta-dlg dialogs).
- **Routing:** `dashboard.v2.mc_<page>` at `/dashboard/v2/manage_club/…` with the v1 state's param names; EVERY v1 Manage Club
  state with a v2 page is `DesignRoutesProvider.map`ped (100 maps, dotted children and `:id` pages included; a merged page
  takes the v1 path param as a query param); v2-only pages use `.classic()`. Public v2 pages: `<v1>_v2` at `/v2/…`
  (`caa_form_confirm_v2`, `airfield_bookout_form_v2`, `airfield_bookout_display_v2`) and `voucher_claim[_code]` / `voucher_desk`
  / `voucher_parent` (`/voucher[/:code]`); all in publicStates / publicPages, the kiosk-type ones in `idleExemptStates`.
  Still classic (no v2): rental items, instructor charges, reminders, e-mail log, `payments_to`, `questionnaire_review`.
- **Roles model (ONE admin tier, owner 21 Nov 2026: "admins are below super-admins and above all other staff roles"):**
  club super admin (everything + grant / revoke roles, connect Xero / QuickBooks / Stripe, club details, the two-step rule) >
  **admin** (= the Administrator switch, `members.is_manager`: every area AND the `accounting_staff` capability: void, fees,
  Collect now, close a month, export, statistics costs, voucher refunds) > Ops staff (`ops`), Accounting staff (`accounting`
  + `accounting_staff`). ToAviate STAFF hold every capability at every club, `super_admin` included (they manage CAA forms but
  never sign; they can't sign off a check flight they didn't fly). Table `club_roles` (grants `ops` | `accounting`, never
  deleted, revoke stamps); the grant `admin` ("Admin staff") is RETIRED: a new one is refused `ROLE_RETIRED`, an old row
  still works and can be taken back, `<mc-who>` prints an `admin` row as "Admins". A grant keeps a membership with no end
  date live for its roles only; ending a membership on purpose takes every grant back (the super admin flag stays); no
  e-mail on grant / revoke. The word on every page is "admins", never "managers" / "Admin staff" (safety post names keep
  "manager"). Backend: `AccessControl::clubRoles` / `holdsArea` / `isAccountingStaff`, `Models\McAccess::gate($auth, $club,
  $need)` at the top of every v2 branch (FORBIDDEN /
  NOT_A_MEMBER / NOT_FOUND). Frontend: `McRoles.load(club)` → `.can(area)` / `.is(flag)`; draw only what the person may do,
  with a quiet line saying who can. The guard reads each state's `data.mcArea` (lowest area that opens it) + `mcOpen`
  (`['sms_post']`, `['instructor']`, other areas). Grants are switched on the v2 member page ("What they can do").
  ⚠️ v1 endpoints don't know the roles: a v2 page reusing one widens it ADDITIVELY (`|| McAccess::allows($auth, $club,
  ['ops'])`, `@design both`) with a test on `api_tests/fixtures/McRoleFixtures.php` (a person in every role, clubs A + B).
- **Shared club pieces** (`js/v2/mc_core/`, live demo `dashboard.v2.mc_pieces`, ToAviate staff): `<mc-bar>` (rows 2–3
  transcluded; tag menu + Search, `/` and Ctrl+K from the home package), `<mc-tag>`, `<mc-needs>`, `<mc-who>`, `<mc-tiles>`,
  `<mc-view>`, `<mc-steps>`, `<mc-delta>`, `<mc-effects>`, `<mc-skel>`, `<mc-empty>`; pickers `<mc-ac-pick>` (aircraft: types,
  multi, free) and `<mc-pick>` (anything: people, airfields, times, server search `on-search`); `McClub` (which club),
  `McFmt` + filters `mcMoney` / `mcDay` (+ `McFmt.card` = "Visa debit •••• 4242"; every card payment keeps `payments.brand /
  last4 / method_used`, the money answers carry `card {brand, last4, funding, how}`), `McFleet` (one status per aircraft), `McPay.take()` / `.record()` (Take payment +
  card machine dialogs on the money package's v2 endpoints). Extend a piece in its own file, backward-compatibly; never re-make one.
- **Backend:** `manage_club/v2/{pkg}/{club}/{thing}[/{id}[/{action}]]` → `controllers/v2/mc_{pkg}.controller.php` →
  `models/mc_{pkg}.model.php` (no routes.php edit); public `pub/v2/{pkg}/…` (no login, no Api-Key; each controller checks its
  token and rate limit); My Account v2 reads keep their domain (`packages/v2/…`, `lubricant_receipts/v2/…`, `sms/v2/…`).
  Contract stubs every package calls: `ClubSettingChanges::record` (settings history), `InvoiceLineKinds` (12 line kinds +
  accounting codes), `AccountingPeriods::change_mode` (a closed month → credit note), `McNeeds::all` (each package's
  `needs()` → the home's "Needs the club"). 109 migrations with the 21 Nov answers, all publish-before-migrate safe.
- **Endpoint design marks** (owner: "mark the v1 design endpoints vs the v2 design endpoints"): a `@design v1 | v2 | both`
  comment on every controller branch added or touched, one row per endpoint in `../backend/ops/design_endpoints/<pkg>.md`,
  all gathered in `INDEX.md` there (729 rows: 525 v2, 137 both, 66 v1 — the v1 rows are what retires with v1).
- **Write guard:** codes the v2 pages say themselves are in `HANDLED_V2_CODES`, honoured only on `/api/v1/(manage_club|pub|
  caa_forms)/v2/` URLs (so a v1 screen keeps its generic toast); codes that arrive on other URLs go in `HANDLED_CODES`
  (`KIOSK_LOCKED`, the book-out's `BRIEFING_REQUIRED` …); background v2 writes are in `SILENT_URL_PATTERNS`.
- **Traps met:** a `*/` inside a `/* */` header comment (e.g. a `js/v2/*/*.js` glob) stops the whole app at boot — run
  `node --check` on every v2 file; Grunt concatenates `js/v2/*/*.js`, so no top-level names outside your package prefix;
  the 11 Nov My Account / Instructor v2 pages still hold 10 native selects (left, listed on the board).
- **The owner's answers (21 Nov 2026; QUESTIONS.md section A, each with its `answers-*.md` on the board; not committed):**
  - *Who may do what:* any instructor of the club books in / cancels a flight they are not on (the due-back time stays the
    crew's and the office's); Ops staff take an aircraft offline / back online and correct an aircraft's logbook hours
    (Q47; `can.correct_hours`), nothing else on the fleet pages; `clubs.claim_times_edit` now means off = nobody · `admins` =
    Ops staff, admins, super admins, ToAviate staff (Claim a Flight list + book-in) · `staff` = the same PLUS instructors only
    from that flight's v2 book-in (the page sends `book_in` = its sheet; else FORBIDDEN `detail: BOOK_IN_ONLY`; an instructor's
    list rows carry `can_amend_times: false`); Ops staff also open, move and cancel bookings with
    an admin's edit window (`Bookings::holds_ops_grant` → `edit_admission()`; never an override: the conflict answers carry
    `can_currency_override` / `admin_can_override`); the Instructors page is read-only for Ops staff; Instructor / Free
    booking / free flights / invite / import = admins + super admins; a check flight is signed off ONLY by its instructor
    (`check_flight_offer/{pls}` → a dialog after the v2 book-in finish, js/v2/bookin/bookin_check_flight.js); fuel receipts
    are checked by Ops + Accounting staff; "Save this card" = anyone who takes payments.
  - *Account credit is used first* (`Models\AccountCredit`, tables `account_credit_uses`): every v2 payment, card renewals and
    every direct debit ask only for the rest; credit beside a card is HELD and taken when the card succeeds; the screen asks
    the server right before confirming (`CREDIT_CHANGED` → the new amount, Pay again) and a hold is only dropped after its
    PaymentIntent is cancelled at Stripe; a failed / cancelled / charged-back bank payment gives the credit back once. Cash
    taken FOR a sale pays exactly that sale (more = credit); "Add credit" pays the oldest first. Refunds return to source
    (`McMoney::refund`, `refund_plan`; a part refund of a mixed payment is proportional). A failed direct debit ends the same
    way on every path (failed + the bank's reason, the member e-mailed once, "Needs the club"; a GoCardless retry stays "with
    the bank"). Classic pay screens do not use credit.
  - *Walk-ins pay by card* (voucher desk, shop till): money endpoints by invoice id, access by club + role, McPay guest mode
    (`GET …/money/{club}/buyer`); no credit / saved card / direct debit for them. The server finishes a paid sale itself.
  - *Vouchers:* dual only (`VoucherStatus::instructor_refusal` → `VOUCHER_NEEDS_INSTRUCTOR` on every booking path; £0 at
    book-in only with an instructor who is not the person flying; the charges end "Voucher CODE · worth £N"); on a voucher
    flight brakes on may be up to 10 min before the landing (airborne never moves); a billing code per voucher flight
    (`McVoucherSetup::sale_code`: flight → Setup › Rules → Accounting → none); reminders only for vouchers sold after
    migration `…_vouchers_expiry_reminders`; the widget has a flight detail step (gallery + full description as TEXT) and
    "Buy Voucher" is the default button.
  - *Courses:* a booking that enrols someone records the fee `pending` and e-mails them; the first booked-in flight invoices
    it (always Pay Now, never direct debit); club switch `clubs.members_book_enrolled_only` (off) → `NOT_ENROLLED_ON_COURSE`.
  - *Flights / packages:* a free flight put back to "the member pays" uses the package first (`v2_packages_again`); making a
    flight free on v2 Flights needs an admin.
  - *Today / airfield:* ADS-B decides NOTHING ("flew" = the tracker's record only, classic too); club "Ops desk phone number"
    + an airfield phone (ToAviate staff); the home-base departure is sent as briefing accepted, a destination PPR needs the
    v2 tick; moving home turns off the tower links this club made and re-makes them at the new airfield; AirfieldHub
    environment / stage = ToAviate staff only.
  - *Safety:* "tell the safety manager about a new report" on by default (NULL = default); new hazard references end in a
    random part (`HAZ-2026-0042-K7QD`, the whole reference needed for someone else's anonymous hazard); a step back clears a
    change's approval.
  - *Other:* a permit and its certificate of validity have two files (`plane_certificate.validity_certificate`); a
    maintenance organisation sets its own airfield; placeholders for students with no account are per club
    (`Models\PlaceholderPeople`); statistics split every flights / hours figure into claimed · not claimed yet; home "Now"
    shows 5 then "and N more"; classic Invoices shows flight details again (`!(membership_id > 0)`).
  - *For the owner:* `OWNER_SETUP.md` (what only he can do, release-day list), `EMAIL_WORDINGS.md`, `ACCOUNTANT_CHECK.md`.
- **Lead checks** (scratchpad `mcbuild/lead/`): `di_check.js`, `map_walk.js` (every mapped v1 state → its v2 page, switch on
  at 1440 + 390, and stays v1 with it off), `states_walk.js`, `suite3/run.py` (the API suite, resumable), `migcheck.php`.
- **End-to-end night (21–22 Nov 2026; not committed; no migration):** ten groups walked every v2 Manage Club page on the real
  local backend (every role, 1440 + 390, light + night); about 85 defects fixed. The owner's file is the board's
  `MORNING_22NOV.md` (questions E1–E47); per-group reports `e2e-<group>.md`, shared-file fixes `e2e-shared-*.md`, the suite
  `e2e-closing.md` (445 files, 3 failing, the same 3 as before: ClubStatsEndpoint, HideAircraftFromBooking, MemberDates).
  Walk scripts: scratchpad `e2e/<group>/`; the shared defect list `e2e/SHARED.md`. Rules that changed and matter to a builder:
  - `McRoles`: `STAFF_HOLDS` sits ABOVE `return service` (it was after it: `McRoles.is()` threw for ToAviate staff).
  - Trackers: "nobody's placeholder" = `COALESCE(user_id,0) = 0 AND COALESCE(booking_id,0) = 0` in `fox_trackers.model.php`
    (the combine path writes 0, not NULL); a move / take out / swap carries those flights and removes only the placeholders of
    the recordings it floated. A moved waiting flight is rebuilt, so an amend / "Not me" on it is lost (E20).
  - Book-in payers: `book_in_payers_allowed` follows `caller_may_work_any_flight` (Ops staff charge the flight's own payer);
    v2 `staff_here()` also answers true when the context's `payer_options` lists someone else.
  - `plane_crs`: a certificate linked to a check is never archived by a later one; a former maintenance organisation reads a
    superseded certificate only for the time it was current (`AircraftDocumentAccess::window_span`).
    `maintenance_workpacks/show_file/{name}` answers like `file/{name}` (what `<ta-doc-view>` asks).
  - Flight edits: moving a PAID flight to another member invoices the new member at their own rates (server-calculated);
    Cancel claim takes a declined fuel claim's take-back invoice with it; shop VAT must be a whole number (12.5 refused).
  - Money: `take/drop` releases held credit when Take payment closes; McPay never preselects "Another card"; `NOT_SET_UP` for a
    club with no Stripe account; a direct-debit shop package stays on hold until collected; `members.balance` never `-0`.
  - Scheduler v2: a booking's `editable` (card Edit / Cancel, dragging) is ANDed with `Bookings::may_change_booking` once it has
    ended. `bookings2Controller` reads the member's own rows with `MemberService.GetUserMemberships` (it asked `for_user` with a
    user id: always FORBIDDEN), so `free_booking = 0` now gives the built read-only "Find a slot" state in both designs (E47).
  - Accounting: `McAccountingExport::cell()` guards formula cells; "Last 30 days" = today and the 29 days before; a first code
    with re-code on re-codes unexported lines in open months. Instruction prices are whole pounds (the column is an integer).
  - Words: the classic Reminders page is the club's AIRCRAFT and paperwork reminders (home + Settings say so); the members list
    rows say "Ops staff" / "Accounting staff"; the TV's public screens no longer say "a club manager".
  - The three points left open that night (E21, E32, E10) were settled on 22 Nov: see the next bullet.
- **22 Nov 2026 (the owner's answers to E1–E47 and N1–N11, built the same day; not committed; 9 migrations `2026_11_22_*`):**
  the owner's file is the board's `DAY_22NOV.md` (questions N1–N34), his answers word for word `answers-22nov.md`, reports
  `day22-<piece>.md` (prices, import, staff, decimals, money, people, fleet, flying, courses, small, home, trackers, sqlsweep,
  bookoutwho). Rules a builder must know:
  - **ToAviate staff = a club super admin of EVERY club, for their own requests** (owner: "so that they can help them").
    Server: `AccessControl::clubMembership()` widens only the person signed in to the request (`actingUser`, set in routes.php;
    `actsAsStaff`); checks about anyone else, crons and CLIs stay strict, so lists, counts and "who gets told" never gain
    staff. Personal acts and signing use the strict `clubMembershipOwn / isClubMemberOwn / isClubManagerOwn` (never sign a CAA
    form, countersign, sign off a solo, file a training record; never an instructor row; never offered Book out). Frontend:
    `<mc-staff-club>` ("Change club", fed by the staff-only `GET manage_club/v2/roles/all_clubs`: id, name, town, airfield
    only) in every `<mc-bar>` and on the home; the choice lives in `current_club_admin` (Rehydrate keeps it for staff only);
    the v2 scheduler shows it as a chip "as ToAviate staff" (`scheduler/v2/day?club_id=`, honoured only for staff). Never
    fake `access.*` arrays. **The flag `users.toaviate_staff` is database-only** (owner, 22 Nov: no switch): the tripwire test
    `ToAviateStaffFlagLockTest::testNothingButTheMigrationWritesTheFlag` fails if any code names the column outside the
    known reads.
  - **Database helpers refuse unsafe ids and names** (`Database::sql_id` = a whole number, `sql_name` = a plain name, in
    `insert / my_update* / update / delete / where() / prepared_*`): a refusal returns false / 0 like a failed query and logs
    `[Database] … refused (called from file:line)`. Never paste a request value into SQL; a request key never becomes a
    column name without a fixed list (`BOOKOUT_COLUMNS`, `PROFILE_FIELDS`, `InstructorCharges::WRITABLE` …). Tests
    `SqlIdentifierSafetyTest`, `SqlSweepCallersTest`. Rental items, airfield writes, global settings and AirfieldHub
    environments are access-gated now.
  - **Money is DECIMAL** (56 columns; invoice lines (16,6), the rest (12,2), VAT rates (5,2), instruction prices (10,2)):
    `database.class.php` hands each converted column back with its OLD PHP / JSON type, so pages see numbers as before; a new
    `SUM(...)` sent raw to a screen is a string: add `+ 0E0` or cast. VAT rates go through `Database::rate_value()`, never
    `intval()`; the shop takes 12.5%. Instruction prices and rental items hold pence.
  - **A membership's end day is a member's day** (`MembershipLive`, UK day, used by every gate); "No end date" for an end 25
    years or more ahead (`MembershipLive::far_future / end_words`, `McMbrModel.noEnd`). Never hand-write
    `membership_ends > CURDATE()`.
  - **Aircraft hours = one rule, `Models\LogbookHours`:** a correction is a RESET at its date and time (total = its hours +
    every flight that took off after it); it never moves the starting figure; one dated later than now is refused (existing
    ones can be moved with "Change the date"). `plane.airframe_total` is today's figure, `airframe_hours` the start.
    `const AIRFRAME_START` ('logbook_start' | 'every_flight') is the owner's pending choice (N30): do not change it.
  - **Booking outside currency (warn policy):** ONE shared dialog `<currency-ack-dialog>` (js/directives/currencyAckDialog.js,
    css/currency-ack.css) for the v2 panel and Find a slot; stored in `booking_currency_acks`; staff and the pilot get
    `booking.flag` (scheduler library 1.3.3 draws it); `CURRENCY_ACK_REQUIRED` is a handled code. The panel's "I am current"
    tick shows only when the server says the pilot is not.
  - **Trackers:** periods cannot overlap (`TRACKER_PERIOD_OVERLAP`, `TRACKER_OUT_BEFORE_IN`); the staff fit dialog's earliest
    time = when the last tracker came out ("Use that time"). Short numbers (`fox_id`) are left alone on purpose (N1).
  - **Workbook import:** rows unique per club; offered only where `clubs.workbook_import = 1` (The Pilot Centre; database
    only; `NOT_AVAILABLE` elsewhere, staff included; the home index hides it through `feat`). Lesson names "12,13 - Circuits"
    are read as exercise numbers only for rows the older rules gave no course.
  - **Also:** package refunds are account credit only (`CREDIT_ONLY`) and `McCreditOff` takes credit off by hand; the
    "payment taken" e-mail names what was paid for and the credit part; v2 book-in keeps the minute for take-off / landing;
    My Account v2 has "Start this course" and Instructor Dashboard v2 "Enrol on a course" (same `enrol_one`); the examiner's
    `/caa_form_confirm/:token` always opens v2; BookedScheduler sync = admins + super admins; dialog footers stay in view
    (`.ta-dlg`, opt out `.ta-dlg--ft-flow`); date pickers take `dimPast` / `dayOff`; another club's instructor time off is
    read-only (`OTHER_CLUB_TIME_OFF`).
  - **Evening of 22 Nov (N12–N46, 15 migrations in all):** hand-entered aircraft times are UTC on v2 (`<ta-time not-after-now
    utc-day>` asks "Is this local time?" when a time is an hour ahead in summer; classic check / correction times are still
    stored UK-local, old rows not moved); an engine / propeller swap stores its time (`fitted_time` / `removed_time`; a flight
    belongs to the part fitted at take-off); 25 aircraft got placeholder engine / propeller rows ("details not recorded") and
    the deploy rebuilds every logbook once (`…_fleet_rebuild_logbooks`, after the two before it); **who may book out = the
    booking's own pilot or instructor only, server-enforced** (`bookout_caller_is_booking_crew`, `bookout_named_refusal`;
    admins and ToAviate staff refused; book-in / cancel / switch unchanged); `clubs.renewal_take_days` (1–60, default 14;
    v2 Settings › Members; saved by McSettings' own UPDATE, never by `PUT clubs/{id}`) with caps 14 days for monthly and 45
    for quarterly tiers; `PUT clubs/{id}` writes only `Clubs::SETTINGS_COLUMNS` (a new setting needs one edit there, or its
    own save path), and vouchers / voucher flights / discount codes / engines / tracker uploads keep only their listed
    columns; another club's staff see only the DATES of a shared instructor's time off and "Busy 10:00–11:00 at another
    club" (`busy_for_viewer`, `InstructorHoliday::reason_hidden`); seven of The Pilot Centre's lessons are solo lessons and
    the import's review has a "Lesson to choose" step (suggestions never applied without a press; "None of these" =
    `course_id -1` on the row); no voucher page offers a slot shorter than the flight's "At the airfield" time
    (`VoucherClaim::windows` always fits); Esc on a v2 dialog = `ta-esc="<the ×'s expression>"` on its scrim
    (js/v2/core/esc.js), never a per-page handler; every screen reads an invoice's total from `Invoices::screen_total` (the
    exact line sum rounded half up once; the PDF and the export still round per line: open question N47);
    `Database::determine_type` binds true / false as 1 / 0 (before, a boolean lost the whole write silently).

## Manage Club v2: the last classic pages (mockups of 23 Nov 2026; rental-items, instruction-prices and the two Settings tabs APPROVED and BUILT 23 Nov: see the section below; questionnaire-review APPROVED 25 Nov and instructor-dashboard/brief-to-book-out.html APPROVED 27 Nov, both BUILT 28 Nov: see "Built on 28–29 Nov 2026")

The classic Manage Club pages that still had no v2 page (checked against the route list on 23 Nov): rental items, the
questionnaire review (for EVERY questionnaire, not only pre-solo; both v2 pages that list attempts still send the instructor
to the classic page, so it must exist before v1 is retired), the aircraft reminders page and the e-mail log (in v2 Settings
each is only a row that links to the classic page). Instruction prices are in v2 inside each course's "Instruction types and
prices" card, with no page showing them all and no way to ADD an "every course" type. Mockups, on the index under "The last
pieces": `manage-club/rental-items.html` (`rnt-`), `questionnaire-review.html` (`qrv-`; also "Is Sam ready for this lesson?"
and a table of what v2 has for reading before and after), `instruction-prices.html` (`ipr-`), and two new tabs INSIDE the
approved `settings.html` (Reminders · Emails sent; `settings-reminders.js`, `settings-emails.js`, section 11 of
`club-settings.css`; its approved pages unchanged). The owner's file with what mapping found and the questions P1–P6:
`../mockups/v2-build/manage-club/DAY_23NOV.md`. Found, not fixed: a rental item is never charged; written answers never reach
a questionnaire's score and nothing can record "Not passed"; `InstructorCharges::get_all_for_course` leaves out the
every-course prices at book-out; no reminder recipient can be added (the classic member list is always empty) so aircraft
reminders go to the club's creator; e-mails for invoices / bookings / invitations are logged with no club.

## Built on 23 Nov 2026 (three approved mockups + the runway preference; reviewed; not committed; 12 migrations `2026_11_23_*`)

The owner's file: `../mockups/v2-build/manage-club/DAY_23NOV.md`; reports `prices23-*`, `rental-*`, `settings23-*`,
`runway-*` on the board (`-be`, `-fe`, `-review`). Still classic-only afterwards: the questionnaire review (mockup awaiting
review), `payments_to` (dead).
- **Instruction prices** (`js/v2/mc_prices/`, `ipr-`): `dashboard.v2.mc_prices` (`/manage_club/courses/prices`), the Courses
  hub's second tab; the three classic `instructor_charges` states map to it. ONE board `<ipr-course-prices>` draws both this
  page and a course's own "Teaching and prices" card. Server `manage_club/v2/prices/{club}/…` (`McPrices`, `PriceChanges`);
  types are written only through `InstructorCharges`. Rules: a type with `course_id` 0 / NULL is the club's own and is
  offered on EVERY course at book-out and book-in (it was not, before 23 Nov); a used type is "no longer offered", never
  deleted; the same name twice on a course = `DUPLICATE_NAME`; a save after someone else's change = `PRICE_CHANGED`;
  `plane_log_sheets.tuition_price` (+ charge type) is stamped at book-in so a corrected flight keeps its price; choosing a
  course at book-out takes the course's OWN type (never leaves an every-course one selected). The Pilot Centre has one
  every-course price, "Flight instruction" £60 (migration); its lesson bookings almost never carry a course (BookedScheduler),
  so what is pre-selected with no course is an open owner decision (B7).
- **Rental items** (`js/v2/mc_rental/`, `rnt-`): `dashboard.v2.mc_rental` (Items · Who has what); `mc_rental_add` /
  `mc_rental_item` are ALIASES that land on the list with a row open (a page walk "landing elsewhere" there is by design).
  `Models\RentalHire` is the ONE place that counts availability by quantity (booking form read, conflict check, the page,
  needs), with a per-club lock around check + write; a booking keeps what it already holds for the time it holds it.
  Charged for the first time, on the v2 book-in only (`BookInCalculator`, `RentalHire::charge_block`): at the price stored on
  the booking's item row; a booking once, an hour per started hour booked, a day per day touched, × quantity taken; never on
  free, voucher or split flights; classic book-in still charges nothing (v1 frozen, owner: fine). Remove is soft ("Put it
  back"; a 10 s Undo before members are e-mailed). Counting back is optional and never blocks (`<ta-rental-count>`,
  js/v2/core/rentalcount.js: Items page, the v2 booking card, v2 book-in): Ops staff, admins and any instructor of the club.
- **Settings › Reminders and Emails sent** (in `js/v2/mc_settings/`): two tabs and two in-place rows; `#reminders`,
  `#email-log`; the classic `reminders` / `email_log` states map to them. `Reminders::club_recipient_plan` is the one rule
  for the cron, the dry run and the page (never to someone who left; a muted person logged "not sent"; the club's creator as
  the named fallback). **Every `send_email` call passes `$meta` as its 5th argument** (`club_id`, `source`, `kind`): a new
  sender must too, or the club's log cannot show it (`ModelLoadOrderTest` and the capture hook in tests guard the mailer).
  One-time links and account e-mails are never shown to a club. Delivery statuses come from `POST pub/v2/mail/postmark`
  (secret in `mail_webhook_secret.php` above the web root via `\ServerSecrets`; unset = 503 and the page says "Sent", never
  "Delivered"); never tested against a real Postmark account (owner's set-up).
- **Your runway** (`TaRunwayPref` in js/v2/core/runway.js; card on v2 Profile): `users.runway` 1–36 or NULL (= 03 / 21, the
  default for everyone and for signed-out visitors); `GET` / `PUT my_account/v2/preferences`; arrives in
  `GET users/{id}/access`; the boot splash reads it from the slim `globals` cookie, so it goes at sign-out.

## Built on 23–24 Nov 2026 (the owner's answers to B7, R1–R4, S1–S5, N39, N41–N47, P10; reviewed; not committed; 9 migrations)

Reports on the board: `day23b-<name>.md` (course, rental2, mail2, mail3, mail4, video, renewals, totals, fleet, vouchers);
the owner's words in `DAY_23NOV.md` sections 13–16. Rules a builder must know:
- **A lesson is always on a course** (owner: "it isn't possible to have a lesson which is not on a course"): the v2 book-out and
  v2 book-in refuse a training flight (lesson or supervised solo) with no course, `COURSE_REQUIRED` (field `course_id`), only when
  the v2 page sends its key; never asked: voucher, maintenance, hire, a club with no courses, classic. Pre-chosen in order: the
  book-out's, the booking's, the one live enrolment, the student's last lesson's course; the instruction type follows the course.
  "<instructor> is on this flight as: The instructor | A passenger" (member PIC): a passenger-marked flight is a hire and is never
  counted as that instructor's lesson (Hours Instructed, Records to File, debrief list, logbooks, statistics).
- **Placeholder addresses** (`classes/placeholder_address.class.php`, the ONE definition: `bs<digits>@`, `tpc-import-…@`,
  `a<digits>@toaviate.com`): the mailer never sends to one ("Not sent: no real address yet"); reminders treat it as no address.
- **Reminders** (all three passes: clubs' aircraft, members' own expiry, maintenance organisations): one run at a time per club
  (`GET_LOCK` on the run's connection), a failed send recorded as failed and tried three times in all (a bounced address once).
- **"Possibly incorrect" address** (`UndeliverableAddress`): marked by a Postmark permanent bounce through the feed or the
  mailer's 406 (never by a spam complaint); cleared by the person's "This address is right" (which first reactivates the address
  at Postmark through `Models\PostmarkBounces`: lists by `emailFilter` WITHOUT `inactive=true`, which lags on the live account;
  never called on local or in tests), an address change, or a later delivery. Staff never clear it.
- **Lesson videos** (`CourseVideos`, `api/v1/cli/video_worker.php` every minute): uploaded in 2 MiB parts, converted with ffmpeg
  (fixed argument lists, plain files only) to one H.264/AAC MP4 + a phone copy + a poster; played only through a session-tied
  ticket checked on every byte range; originals removed after a good conversion (`KEEP_ORIGINALS`).
- **Renew now** (v2 My Account › Memberships): from the reminder day to the end day, same ledger claim and price as the job, credit
  first; NOT tied to `MEMBERSHIP_RENEWALS_DISABLED` (that stops only the job); no direct debit while `DD_COLLECTION_DISABLED`
  (`DIRECT_DEBIT_OFF`). A renewal's direct debit that finally fails puts the old end date back (only while the end is the one that
  renewal set); paying the invoice later restores it.
- **Invoice pennies: ONE rule** `Models\InvoicePennies::split($lines)` for every PDF, export (Sage 50, Xero incl. `TaxAmount`,
  QuickBooks, plain), the books, v2 screens and anything summing invoices: lines add up to the charged total; VAT rounded once per
  rate per invoice (nearest penny). No "as closed" exception remains. Every amount sent to Stripe is whole pence. Membership lines
  carry the club's VAT rate.
- **Voucher times** (`VoucherClaim::slot_minutes`: "At the airfield", else the older length, else 2 hours): a holder / parent /
  widget buyer picks only the club's booking times, nothing sooner than max(club notice, 24 h) (`TOO_SOON`, with "Ring the club on
  …"), moves only to booking times for the full length (`VOUCHER_TIME_NOT_OFFERED`, scheduler too); staff place anything by hand.
  A member cannot attach someone else's voucher (`VOUCHER_FROM_MY_VOUCHERS`); a move onto the instructor's other booking is refused.
- **Rental:** v2 Flights › Change a flight › "Rental items" corrects a flight's rental charge (server price; paid or closed month =
  credit note to account credit or a new invoice); counting back open to every Manage Club staff role and any instructor of the
  club; a booking never booked out reads "Not taken".
- **Fleet:** two or more aircraft with placeholder parts = ONE need "N aircraft need their engine and propeller details"
  (`McFleet::part_details_needs`, the fleet page honours `?needs=part_details`); a part with no limit reads "No limit set"
  (`FltCore.partPill`); `parts_of` returns engine 1 first, twins label "Engine 1 / Engine 2". G-DAKK is a twin (MEP, migration).
- `Database::standard_query($sql, array())` binds nothing (an empty array raised "Wrong parameter count" before; same result).
- Lead scratch helpers were lost on 24 Nov and re-made (`mcbuild/mint.py q | mint | off`, `mcbuild/env.sh`,
  `mcbuild/lead/di_check.js`); a stopped builder is taken over with `build23b/CONTINUE.md` (recover its edits from its record).

## Approved on 27 Nov 2026 (the owner's words in the board's `DAY_23NOV.md` sections 20–22; BUILT 28–29 Nov: see the next section)

- `instructor-dashboard/brief-to-book-out.html`: ONE box "Before this lesson and a first solo" (the question "Might Laura go
  solo today?" · "Yes, a potential solo" / "No, dual only", the course's first-solo checks, the REQUIRED authorisation as the
  last row, then the lesson's reading); elsewhere one line whose missing items jump to the row and highlight it. Every solo
  is a "potential solo" (the app's own term), never "will go solo".
- **Examiners live in Instructors** (`manage-club/instructors.html`, third team view "Examiners"; shared sample
  `manage-club/examiner-world.js` `EXW`): instructors who examine + visiting examiners in one grid of what each may examine
  (PPL(A), LAPL(A), NPPL(A), SEP, IR(R), IR, CPL(A)); NO certificate dates are held; the examiner number is optional (typed on
  the first CAA form, remembered). Any club staff (super admins, admins, Ops, Accounting, the Head of Training) changes who
  examines. Taking an examiner away CANCELS their arranged skill tests (student + instructor told). The 25 % rule (FCL.1005,
  to check) warns, never blocks. A member who examines but doesn't instruct is invited as a visiting examiner.
- **Courses** (`manage-club/courses.html`): the 24 Nov "Before the first solo" additions and the "Skill test" card (reads
  examiners from Instructors; "Arrange a skill test": the aircraft booked 4:00 by default, free aircraft first, a booked one
  choosable with a "needs moving" line; admins, Ops staff and the student's own instructor arrange; paper result = admins).
- **The examiner's page** (`instructor-dashboard/examiner.html`, NEW, prefix `exm-`): a visiting examiner signs in with an
  e-mailed 6-digit code (no password), sees only the aircraft of their test and the student they examine (+ club documents)
  until 14 days after the last test and its paperwork are done (retests included), records Pass / Partial pass / Fail with
  sections and a report, and gets SRG2128 prepared (SRG2129 on partial / fail) to sign here, print or e-mail; an instructor
  who examines sees the same page inside the Instructor Dashboard. Never anything flight-related (the student books out).
- **No gendered pronouns** in anything a person reads (rule above); swept through every mockup on 27 Nov.
- The "where it is" card (`.cff-now`) has no coloured left bar any more: removed from the mockups AND the built
  `css/v2/caa-form.css` (owner: "lets remove the colour bar there too").
- Kit fix: `_kit/kit.js` restores the caret in a `type="email"` field after a re-render (letters went in backwards before).
- **The owner's answers, 28 Nov** (board section 22; drawn into the same three mockups; `EXW` in examiner-world.js carries
  them): the aircraft is booked for 4:00 unless an admin sets another length in the course's skill test section
  (`EXW.AIRCRAFT_MINUTES`); a visiting examiner sees the test, its aircraft and the student's WHOLE record from the moment
  they are put on the test until 2 weeks after its paperwork (they are e-mailed the signed form); a saved signature stays
  with the visiting examiner's account (later: ask them to become regular users); the result is entered on the day or the
  next day (`EXW.RESULT_DAYS_AFTER`); a PASS marks the course complete and tells nobody; the Head of Training signs the
  training organisation's section; the examiner is e-mailed when their test is cancelled; a partial pass carries over
  (usually the same examiner; another examiner reads the earlier SRG2129); LAPL(A) = SRG2127 and NPPL(A) get forms of their
  own (no templates yet; the NPPL(A) form number is to confirm).
  All three re-APPROVED by the owner with these answers on 28 Nov (indexes "Approved · 28 Nov"); the small points left
  take what is drawn (a Pass completes the course even with another requirement open; admins + super admins set the
  aircraft length; a kept signature is offered switched off).

## Built on 28–29 Nov 2026 (the approvals of 24–28 Nov; reviewed by Fable 5.2; not committed; 11 migrations `2026_11_28_*`)

Board: `../mockups/v2-build/b28/` (`BUILD.md` plan + board, `CONTRACT.md` = one owner per table / file / endpoint / state,
`<pkg>-map|be|fe|review|fix|ux.md`, the Fable 5.2 lenses `fable-*.md` with their fix / confirm rounds, `OWNER_REPORT.md` = the
owner's summary, `QUESTIONS.md` = his open questions). Seven packages: **solo** (Courses › "Before the first solo" + the one
readiness read and drawing), **qreview** (the questionnaire review v2, "Before their next lesson", the honest reading), **brief**
(the brief into the book-out), **examiners** (Instructors › Examiners), **skilltests** (a course's Skill test card), **examiner**
(the examiner's own page and sign-in), **caatpl** (CAA form templates). Index pills: courses / instructors "Built · 28 Nov";
questionnaire review, brief-to-book-out, examiner "Built · 28 Nov · gaps" (gaps in `OWNER_REPORT.md`). Rules a builder must know:

- **Shared pieces this build added: use them, never a page copy.** ta-base: `.ta-flash` (+ `--brand`) is THE "glows once" (one
  render; the per-prefix copies in older mc-*.css are left for a tidy); `.ta-oath` (+ `--ask / --on / --off`) is THE declaration
  tick (CAA signing sheet, public signing page, examiner's sign dialog, solo authorisation; `.cff-oath` is gone);
  `.ta-note--dashed` (a quiet dashed line), `--lead`, `--fine`; `.ta-empty--box` (an empty state inside an editor); `.ta-facts--5`;
  `.ta-panel--tint`; the wrap modifiers `.ta-pill--wrap`, `.ta-tag--wrap`, `.ta-btn--wrap`, `.ta-chips--wrap`, `.ta-row__sub--wrap`,
  `.ta-row__title--3`, `.ta-hero__fact-v--wrap`, `.ta-card__right--wrap` (two pills in a card head: `.ta-card__right` is `flex: none`
  and sets the card's width at 320), `.ta-break` (a sentence holding an e-mail address; split the address before "@" with `<wbr>`);
  choices that ARE the decision `.ta-seg--lg`, `.ta-opt--lg`, toned `.ta-opt--good / --bad`, `.ta-seg__opt--good / --warn / --bad`;
  sizes `.ta-av--lg`, `.ta-meter--lg`, `.ta-btn--lg`; `.ta-ready--page`, `.ta-rail--fit`, `.ta-sum--plain`, `.ta-tag--brand`,
  `.ta-ic--solo`. `.ta-opt[disabled]` is THE disabled option tile (dims to 0.6 after 0.2 s; the four older page copies in bookin /
  mc-money / mc-flights / mc-vouchers were removed on 29 Nov). caa-form.css: `.cff-pub__big--sm / --warn`,
  `.cff-hero--2facts`, `.cff-track--wrap`; instructor.css `.ins-fact-s--wrap`, `.ins-q-row--lead`, `.ins-q-when--today`.
- **Dialogs:** `ta-dlg-trap` (js/v2/core/dlgtrap.js) on every `.ta-dlg`: focus in, Tab kept inside (an open `<ta-date-picker>`
  keeps its own Tab), focus back to the opener; `mc-rental-dlg` is an alias; Esc stays `ta-esc` on the scrim. `.ta-dlg` keeps the
  sticky footer's room (`scroll-padding-bottom` 84 / 92 / 140px; 0 when the footer does not stick). A multi-step dialog gives the
  focus back to its `.ta-dlg` when the step changes; a step that only moves on can be a `<form ng-submit>`.
- **core.css (28 Nov usability, re-walked on older pages 29 Nov):** `b, strong` weight 700 inside `.v2-host / .ta-dlg-scrim /
  .ta-pickmenu`; zero-weight `scroll-margin-top / -bottom` on every focusable control of a v2 page; `scroll-padding-bottom` under
  `.ta-page--has-bar` (≤ 768px) and the v2 book-out foot (≤ 991px): a NEW fixed bottom bar needs a line there; a `.ta-card` title
  outside a `.ta-page` gets margin and colour reset once (no per-page `:where(h3, p)` neutralisers); 44px hit areas extended to
  `.mch-findbtn` and `button.cff-mx__c`. mc-core: `.mc-hero .ta-hero__top` wraps; a lone `.mc-need` takes the row on phones;
  `.mc-delta__row` breaks long words.
- **Shared picker (mc-core.css):** a chosen value shrinks only after the shut field's empty typing box (and its gap); under 375px
  a shut picker with a value drops its leading icon. Never give `.mc-acp__val` `flex: none` back. After ANY shared stylesheet
  edit, measure every mapped v2 page with the new and the baseline CSS (scratch `b28/fable-uniformity/cssreg.js`).
- **Night:** a page's own text colour is `--ta-accent` (swapped at night), never `--ta-brand-2` (the same blue in both themes:
  2 : 1 on a night card). A line with `.ta-muted` keeps ta-base's colour: give a page colour zero weight (`:where(.x)`).
- **Before the first solo (solo):** a `club_solo_requirements` row with `lesson_id` NULL is the course's own (from the first solo
  lesson on), a value = that solo lesson's extra; every pre-solo read takes `lesson_id`. `Models\SoloRequirements::solo_gate()` is
  THE student-solo check, on BOTH designs, whatever `pilot_checks_bookout_policy` says (that policy is about licensed pilots),
  with no admin force. One read: `GET solo_requirements/status/{club}/{student}/{course}?lesson_id&booking_id` (facts per row +
  the authorisation; the server's snapshot is never returned). Drawing: `js/v2/presolo/` (`prs-`: `<prs-view mode="flat|bare|auth">`,
  `<prs-mini>`, `PrsData`, `PrsWords` incl. `TICK`, `PrsSheets`): never re-word a requirement state elsewhere. Course list:
  `McCrsPs.mount` + `_c_presolo*.html`; every change asks first (`requirements_preview`, silent). A removed row is kept 24 h
  (`club_solo_requirements_removed`). Hours rows count the TAGGED time (`hours_tag_id`) since the course started; a licence must be
  checked by the club; an exam with no lowest score uses its pass mark; a questionnaire before the first solo always needs an
  instructor's Passed; kind `skill_test` is met through `McSkillTests::met`. ToAviate's library = `dashboard.v2.mc_course_library`
  (staff, `CoursesV2Rules::for_template`); the HCAP template (club 0) carries the medical and Air Law; a copy stamps
  `copied_from_id`. Ops and Accounting staff read Courses (Requirements included) but change nothing there.
- **A potential solo is flown DUAL first** (owner, 29 Nov 2026: the student MIGHT be good enough; a dual flight assesses it, then
  the instructor MAY send them solo). A booking is a potential solo when `bookings.solo` = 1 OR its lesson's `lessons.solo` = 1,
  EVERYWHERE (scheduler, My Account, Instructor Dashboard, Manage Club › Instructors, the Arrange dialog's slot read, the TV's day
  read): never `bookings.solo` alone. Name a booking's kind through `SchedulerV2Service.flownAs(kind, hasInstructor)` /
  `kindWords()` (My Account: `BookingsV2Data.flownKind / whatLabel / whatIcon / whatWords / potentialSolo`): a `solo` booking with
  its instructor = the dual icon / colour / "Dual lesson", with the violet "Potential solo" pill or "· potential solo" beside it;
  "Supervised solo" / "Student solo" only once sent (`instructor_dashboard/v2/summary` `today[].solo_sent`; My Account home from
  the sheet's `solo_sent_at` / `authorised_solo`). The scheduler chip keeps the solo colour as the marker, with `what: {text:
  'Dual lesson · potential solo', icon: 'dual'}`; the scheduler legend (toaviate-scheduler.js 1.3.7) and the TV renderer
  (toaviate-display.js 1.0.1) draw it with the two-person glyph.
- **The solo authorisation:** `Models\SoloAuthorisations` (table `solo_authorisations`): one live answer per booking to "Might X go
  solo today?". Yes only by the booking's own instructor acting as themselves (ToAviate staff never), never with anything unmet
  (`SOLO_UNMET` + `unmet`); club, student, instructor and start always read from the booking; judged on the lesson flown
  (`valid_for_flight`). The v2 pages send their view as a KEY: `potential_solo` (Go flying, `PUT bookings/set_briefed`),
  `solo_answer` (the book-out), `with_authorisation` (Send solo) → `SOLO_NOT_ANSWERED` / `SOLO_NOT_AUTHORISED`; without a key
  (classic) nothing new is asked except the requirements. At book-out the SERVER decides a student solo
  (`PlaneLogSheets::bookout_is_student_solo`, not the `authorised_solo` flag); a book-out's people are read once
  (`bookout_people_in`; no pilot in command = `VALIDATION_ERROR` `pic_id`). Send solo: whoever presses it sends the student; with
  an answer recorded only the booking's instructor.
- **The brief (brief):** `js/v2/brief_flow/` (`bfl-`); ONE model `BriefFlowData.solo(o)` draws the question on the brief's box
  and on the book-out's own step; `BriefFlowData.jump(v, root)` = the "missing" line's jump + `.ta-flash--brand`. `GET
  bookings/for_bookout` carries `lesson`, `course`, `potential_solo`, `brief {briefed, at (UTC), by, can_open}`, `before_sum`,
  `solo_authorisation`, `solo_can` and, while a test is arranged, `skill_test {id, title, examiner}`. The v2 book-out asks for the
  departure airfield when the aircraft's base did not fill it (ready item `from`). `plane_log_sheets.created_at` is UTC
  (`BriefFlowData.fromUtc`). `GET bookings/v2/brief` sends `booking.out_now`; the brief then offers "See the flight" (the
  booked-out page, no write when already briefed) or "Save the brief", never the book-out form.
- **Questionnaire score and review (qreview):** `Models\QuestionnaireScore` is THE score on every read (`score {got, max, pct}` +
  `to_mark`: written answers count once marked); a v2 page reads it through `QxV2Data.scoreOf(attempt)`, never `auto_score /
  max_score` (the classic multiple-choice-only figures, kept for v1). While `to_mark` > 0 the student sees the score so far, "…so
  it can go up". The review `dashboard.v2.instructor_questionnaire_review` (`?from=questionnaires|courses|bookout|brief|ready|record`;
  the classic `questionnaire_review` is mapped) = an instructor of the club as themselves (`isClubInstructorOwn`), never their own
  attempt (`OWN_ATTEMPT`); marks save on the press, notes as you type (silent), a decision sends `expect` and claims its row with
  `UPDATE … SET version = version + 1 WHERE id = ? AND version = ?` INSIDE the transaction (affected rows checked; the `\Database`
  helpers return false, never throw). `model_answer` never reaches a student. "Before this lesson" words live once in `QrvWords`
  (`qreview_prep.js`); `<qrv-prep-list>`, `<qrv-remind>`; page `dashboard.v2.instructor_before_lesson`. The review's `previous`
  carries `status`, `decision`, `to_mark`, `attached`, `sent_before`: draw it with `vm.prevState()` / `vm.prevPill()` /
  `vm.prevNo()`, never `previous.n` or `outcome` alone. The honest reading: `Models\ReadingTrack` (`POST course_materials/{id}/beat
  | download | go`, server time, 2-minute sittings; links are `POST course_materials/link`); never send `add_seconds` from v2.
- **Questionnaires (more):** the first-solo row's Start = the Questionnaires tab's row (`TrnV2Data.startReq(r, lessonId)`): never
  open `questionnaire_take` with only the id; the server resumes an open attempt for a bare link (`Questionnaires::open_attempt`).
  The review's `r.why.attach` may be null (`attachOf(r)`); an attempt's number is `vm.attNo()` (`attempt.sent_before`);
  `Questionnaires::course_of_attempt` is THE course of an attempt; `CourseAssignments::share(…, $opts['retake_of'])` (PHP callers
  only) makes the fresh attempt replace the attempt decided. `SoloRequirements::latest_attempt`: a recorded Passed stands until an
  instructor acts after it; never `ORDER BY id DESC` for "the current attempt". Facts carry `outcome`, `reviewed`, and for a medical
  `checked / checked_on`. `<prs-view>` / `<prs-mini>` rebuild only on a NEW rows reference (`psLive`). `QxV2Data.merge` = one row per
  questionnaire AND context; `D.attached` reads the lesson's own attempts first. The take page saves 1.2 s after a change and on
  `visibilitychange` / `pagehide`. A reading page PDF is a sheet ≤ 680px. `<mct-exam-result first="{{ name }}">`; the course
  students read carries `exams` (admins).
- **Examiners (examiners):** `Models\McExaminers` (static) at `manage_club/v2/examiners/{club}/…`; reads Ops, Accounting,
  instructors, Head of Training; writes Ops, Accounting, Head of Training (and admins up). The kind is derived: a live instructor
  of the club = in-house, anyone else = visiting (`IS_INSTRUCTOR_HERE` refuses inviting one). Taking an examiner away (a kind,
  Examiner off, access, leaving) answers `CONFIRM_REQUIRED` + `tests` first, then cancels them and e-mails examiner, student and
  instructor; `Members::edit / delete` call `after_member_edit / after_member_delete`; `settle($club)` switches off lapsed rows.
  A new path that cancels an examiner's tests goes through `McExaminers::cancel_tests` (it sets `ExaminerMail::taking_away`, which
  says why). Texts: UK mobiles only (`uk_mobile`, E.164), one a day per examiner or number, ten a day per club (`claim_text`;
  `text_held`). `ExaminerMail` holds every examiner / skill-test e-mail but the sign-in code. Pages: the team page's third view
  (`?view=exam`), `dashboard.v2.mc_examiner` (`/manage_club/examiners/:examiner_id`), the Examining card (`?at=exam`); ONE place
  for the dialogs `<mci-ex-dialogs>`; "tests ahead" = `McxModel.ahead(list, today)`; an e-mail breaks before its "@":
  `McxModel.mail(s)` → `{{ a[0] }}<wbr>{{ a[1] }}`. LAPL(A) keeps code SRG2127 in the data but every page says "No form yet"
  (`kinds[].prepared`).
- **Skill tests (skilltests):** `Models\McSkillTests` at `manage_club/v2/skill_tests/{club}/…`; ONE kinds class
  `Models\SkillTestKinds` (kinds, the CAA forms' own section titles, forms, limits); ONE gate `Models\SkillTestAccess::viewer_of`
  (+ `acts` = the examiner, row active, in the window; a visiting examiner's window = paperwork done + 14 days, or test day + 15
  when it never is, `BACKSTOP_DAYS`; the result opens on the day at the booked start or the book-out, and the next day). The
  test's booking: the student as pilot, `instructor_id` NULL, `bookings.skill_test_id`, written ONLY by
  `Bookings::add_ / move_ / cancel_skill_test_booking`; every other `PUT / DELETE bookings` answers `SKILL_TEST_BOOKING`; a NEW
  writer of a booking's aircraft / start / end calls `McSkillTests::follow_booking()` (re-allocate, take another aircraft, due-back
  already do). `McSkillTests::booking_locked` = arranged OR result (no Edit / Cancel / Book out anywhere; home "Result saved · See
  your skill test"). The booking is booked out on the test's own UK day only (`SKILL_TEST_NOT_TODAY`,
  `bookout_skill_test_day_refusal`; dated that day, `bookout_skill_test_date_refusal` → `VALIDATION_ERROR` `flight_date`), never as a
  solo (`skill_test_not_solo`), and is exempt from the pilot gate only then. At book-in the skill test is the BOOKING's
  (`book_in_skill_test($booking)`). An arranged test's v2 book-out hides "Amend booking" and passes `<swa-not-flying
  fixed="<sentence>">` (only "Take another aircraft"). `record_result()` is the ONE completion path: a pass finishes the enrolment
  (`course_complete` + `course_finished` in `Bookings::next_lessons_for`) and tells nobody; the examiner never reopens a result the
  club recorded on paper (`examiner_lock`, `FORM_SIGNED`; no new ToAviate form then, `CaaForms::paper_done_refusal`, examiner page
  `vm.paper`). Files `Models\SkillTestFiles` (encrypted, key migration `191000`). One status `McCrsSkillTests.status(row, viewer)`;
  section titles from the API; results ordered by day then id. Scheduler v2 and My bookings carry `skill_test {id, title, short,
  state, examiner_name}`; `toaviate-scheduler.js` `booking.what = {text, with, icon}`; name a My Account booking with
  `BookingsV2Data.whatLabel`. `dashboard.v2.mc_course`'s parameter is `course_id`, never `id`.
- **The examiner's page and sign-in (examiner):** public `/examiner?t&s&e` (state `examiner_signin`, the `lg-` page; the
  invitation token `?t` only fills in the address and NEVER signs in; `?e` only prefills). `Models\ExaminerSignIn`: codes only
  for an examiner-only account (no live membership, not staff, an active row, no 2FA, window open), the same answer for anyone
  else, no sooner than 1 s; HMAC codes keyed by the asking browser's request id (localStorage `toaviate_exm_request`, 10 minutes),
  sha256 links bound to request id + User-Agent; a new code supersedes only the same browser's; limits 30 s, 10 a day per address
  from one internet address, 30 a day per address from everywhere, 30 a day per internet address. Proving an UNVERIFIED account
  (or linking a club row to one) runs `secure_unproven`: random password, every session, half-done login (`login_stages`),
  passkey, two-factor ended, the club's names. A visiting examiner = a `users` row with no membership, `access.examiner_only`
  (flat in `users/{id}/access` beside `show_examiner`), pinned by app.js to `/dashboard/v2/skill_tests*`, menu "Skill tests ·
  Help · Sign out"; "Stay signed in" = `remember_me` + `PersistGlobals({days: 30})` (the only non-session `globals` cookie). Pages
  `dashboard.v2.skill_tests | skill_test | skill_test_result | skill_test_form` are v2-only (no classic). `Models\SkillTestsExaminer`
  (`skill_tests/v2/*`): flights cut to `FLIGHT_KEYS` (add a key when the page draws one), `viewer.own` (the student's own
  instructor reads result, sections, report, what to work on), forms carry `pdf` (anyone but the test's examiner needs
  `CaaForms::can_view`), `record.qxc` = the flight on the course's "Qualifying Cross-Country" lesson, the doc route serves only
  PDF / images inline. A passkey without a password for an examiner-only account on a code session under 15 minutes
  (`WebauthnService.RegisterVia`, one `registerCeremony`). The browser: `localStorage toaviate_exm_device` → app.js
  `exmSendToSignIn(url)` sends Sign out, a signed-out skill-test page / CAA form link and the logged-out overlay to `/examiner`;
  `toaviate_exm_return {p, m, exp}` (the examiner sign-in's members' links hand `m` to `toaviate_return_url`); an examiner-only
  account opening a CAA form lands on its test's form page; a CLOSED record reads `vm.myForm` through the test's doc route
  (`caa-{id}`), never `caa_forms/v2/{id}`.
- **CAA forms (caatpl):** SRG2128 has three boxes: applicant, examiner, and the Head of Training (section 3, the training
  organisation, signed last with its own declaration: `declarations` in the registry, `box.declaration`). A form prepared from a
  skill test (`caa_forms.skill_test_id`) signs examiner → applicant → Head of Training (`CaaForms::waits_for_examiner`); its
  examiner box is never sent to an outside address. **Who reads AND acts on a skill test's form:** while it is the examiner's own
  (`CaaForms::examiners_own_test`: a draft, or cancelled before it was ever sent, i.e. no `submitted` event), its examiner (inside
  their window) and ToAviate staff only: `can_view` for every read, `can_manage` for every write (edit, files, submit classic and
  v2, remind, outside signer, cancel); the Head of Training, super admins and admins are refused until it is sent. Any new write
  on a CAA form asks `can_manage`; the skill test's internal path (`cancel_drafts_for_test`, "Change the result") stays ungated.
  "Sent to the CAA" (`caa_forms/v2/{id}/caa_sent`) lets the form's subject through only while they may read it
  (`CaaFormsV2::may_mark_caa_sent`); otherwise the same `FORBIDDEN` as anyone who can't.
  `list_forms`, `mine`, the examiner pages' `flag_pdf`, Manage Club's `McSkillTests::forms_seen` and `McExaminers::drafts_seen`
  never show it to anyone else (an ungated `McSkillTests(null)` read must filter the forms per viewer itself); once SENT
  (owner, 29 Nov 2026), the student, any staff of its club
  (super admins, admins, the Head of Training, Ops, Accounting, every live instructor; ToAviate staff) and the test's examiner,
  nobody else, and having started / signed one is no key (`reads_skill_test_form`; `list_forms` checks each skill-test row with
  `can_view`); a visiting examiner reads it only inside the window and never sees IPs. SRG2127 is WITHDRAWN by the CAA (a LAPL(A)
  result attaches the signed form); the NPPL(A) report (CAP 3181 pp. 94–95, `nppl_skill_test`) is built and NOT offered (`offer`
  false). Engine for the examiner page: `create_from_skill_test`, `examiner_sign`, `sign_on_paper`, `email_copy_to_me` (never a
  certified copy), `forms_for_test`. The times follow the book-in until the first signature (`CaaForms::refresh_bookin_boxes`,
  event `filled_from_bookin`, never a typed box); an empty box says only what this reader can do (`boxes_out` facts `done / skill /
  from / fills / booked_in / frozen` → `missTail` in caa_form.js); an e-mail's button for the test's examiner opens
  `dashboard/v2/skill_tests/{test}/form` (`form_link_for`); the "To sign" list waits for the examiner
  (`not_waiting_for_examiner_sql`); `viewer.examiner_number`; SRG2129's `rating_tested` reads "Type of test or assessment".
  Form-data caps count characters. `CaaFormsService.schema(t)` leaves out `v2: true` fields (classic), `schema(t, true)` /
  `displayGroups()` include them; field type `rows` = a table (SRG2129's reasons). `CffV2Data.readSections({…, mine})` says "You"
  to the form's starter. The page: one track node per signer + `cff-track--wrap`; the grid after the section holding the result
  (`vm.mxAt`); `_read.html` / `_matrix.html` reused inside `.cff-in`; every dialog of `_dialogs.html` carries `ta-dlg-trap`.
- **Book-out (server rules):** its club and aircraft are the BOOKING's (`PlaneLogSheets::bookout_where`; a booking with no aircraft
  takes the page's choice only when it is one of the club's current aircraft). A student solo is checked against
  `PlaneLogSheets::solo_check_scopes` (book-out and Send solo): an instructor of the club who pressed the book-out chooses the
  course; otherwise also the booking's course, what the student moved the booking off since the club last set it
  (`booking_course_history`, from `booking_audit_trail`) and every course the student is on unless the booking's instructor's live
  Yes stands for that booking (`booking_has_live_yes`); each course under its own club's rules. **Any path that changes a booking's
  course must write the booking audit trail.** `bookout_is_student_solo`: a pilot under training makes a flight a dual only when the
  pilot in command is an instructor of the club. **A cancelled book-out withdraws only its OWN tower lines**
  (`BookoutSwitch::sheet_lines`: all of the booking's when it is the booking's only flight, otherwise those made at or after it);
  `plane_log_sheets/incomplete` carries `switch.airfield_lines`; `<swa-not-flying lines>` says "The airfield is not told: this
  book-out sent it nothing." when it is 0. A `.sr-only` inside a horizontally scrolled strip needs the strip `position: relative`.
  On phones the v2 book-out's scroller is the BODY.
- **Book-in (server rules):** people and flags are read once (`book_in_values_in`: person keys whole numbers, `authorised_solo` /
  `dual_flight` 0 or 1, else `VALIDATION_ERROR` + `field`). **The crew a book-in WRITES is judged** (`PlaneLogSheets::book_in_crew_refusal`,
  both designs: the classic PUT and the v2 commit, so splits, "This was me" and "Looks like yours" too). The crews judged are
  `book_in_judged_crews`: part 1 as `complete_book_in` will write it (`book_in_written_crew`: the instructor sent; else, a dual sent with its
  own pilot in command and a different pilot under training, that pilot in command; else nobody (the key sent empty) or the sheet's own
  (the key left out)), the booking a bookingless sheet is given, and part 2 of a split as `create_split_second_leg` will make it
  (`split_part_two_written_crew`: same / solo / explicit). Change `complete_book_in`'s crew rules and these together. **Every crew names
  its pilot in command** (final fix 7): `pic_id` 0, null or left out on a sheet with none is refused, whoever else is named, unless this
  sheet's own Cancel claim record kept exactly that crew (The Pilot Centre's 125 imports with a student and nobody in command; its 179
  crewless sheets cannot be released: Cancel claim answers "not currently claimed"). Part 2 "somebody else" (`other`) is still made open
  with nobody on it and is judged when it is booked in. **The instructor is a real one:** a live instructor (their own `members.instructor`
  row) of the sheet's, the booking's or the aircraft's club (ToAviate staff only where they really instruct), OR the flight's own instructor
  whatever their membership or Instructor switch says today (`crew_known_instructors`: the booking's, and the one on the sheet from the
  book-out; the booking's own PILOT named as its instructor passes only if they are or have been an instructor of the club,
  `crew_has_instructed`: an instructor row with the switch on, membership live or ended, or another member's booking naming them), OR the
  instructor a Cancel claim kept, only in the crew it kept (below). Never the pilot under training. **A pilot under training always has an
  instructor** (final fixes 5 and 6): with someone else in command and no instructor written, the pilot in command is judged as its
  instructor. Refused with `VALIDATION_ERROR` + `field` (`instructor_id` or `pic_id`; `split_two.instructor_id` / `split_two.pic_id` for part
  2) + `fields`, `reason crew`, nothing written (the v2 quote does not check it; the commit does). The v2 page (`bki_crew_refused`, beside
  `bki_solo_refused`): the toast "Check the instructor" + the server's sentence; the sentence on "Pilot in command" ("Authorising instructor"
  for a supervised solo), or, for a split's part 2 (`split_two.*`), on the confirmed split's note in the Times card (`#bki-split-done`, the
  rail's "Crew & lesson" jumps there), brought into view above the phone's bottom bar (`bk_show_field`); "Crew & lesson" not ticked until
  the crew changes. A student in command with a real instructor named still books in as a dual, also with someone else under training (the
  owner's open question, `QUESTIONS.md` G1). **Cancel claim → claim again** (`claim_cancellation_kept`): while the sheet is still the
  placeholder Cancel claim made (`claim_cancelled` 1, `fox_claimed` 2, not booked in), its own LATEST `flight_claim_cancellations` row is read
  (and the other leg's row when that cancellation recombined a split), never the request's `claimed_fox_plane_log_sheet_id`. The people it
  kept pass the crew rule and the people check (`book_in_people_refusal`, the v2 quote's too) whatever their membership says, but ONLY in a
  crew the record kept (`crew_key` = pilot in command, pilot under training, instructor; `claim_cancellation_crew_kept`; "X in command, no
  instructor written" is the kept "X in command and named as instructor, nobody under training", never the other way), never with someone
  who was not aboard, and ONLY for a caller who may use the record (`caller_may_use_kept`: the people who may book in any flight of the club
 : instructors, admins, super admins, Ops staff, ToAviate staff, not Accounting staff; or a LIVE non-passenger member the record kept).
  Anyone else in the club may still claim the released flight, with crews that pass on their own. **A former member the record kept cannot
  list, open, claim or book in the released flight** (owner, 30 Nov 2026); the club claims it again naming them. The v2 book-in fills that
  crew in (`sheet.kept_crew` on the context, after the hash, `claim_cancellation_crew_for_page`: for the same callers; `people[].member_now`
  for the club's staff only; the people picker suggests them, the person who instructed it with `instructor: true`, `kept: true`) with the
  quiet line "Filled in with the crew this flight had before its claim was cancelled." (+ "<name> taught it, so is named as its instructor,
  though not one of the club’s instructors today." while they are named as its instructor); a record with nobody in command fills nothing
  (the page always asks for a pilot in command); a record with the instructor in command and nobody under training fills the pilot in
  command only, "Instructional flight" off (booked in as that pilot in command with no instructor). Classic is unchanged: its pickers offer
  only instructors whose switch is on. Booking a released flight in writes `claim_cancelled = 0` (a live flight again: logbooks, Hours
  Instructed, statistics, training records, and a second Cancel claim, whose newer record then wins; `claim_cancelled_at` / `_by` and the
  records stay as history); a booking "Looks like yours" links back from `claim_cancelled` gets the status its record kept, else `confirmed`
  (`restore_claim_cancelled_booking`). A direct claim makes a new booking and the released one stays `claim_cancelled`. A booking cancelled
  by a member or an admin is deleted, so it cannot be linked; "Looks like yours" links only a live booking
  (`PlaneLogSheets::LINKABLE_BOOKING_STATUSES`: `confirmed`, `pending_instructor`, `claim_cancelled`, or none; else `BOOKING_NOT_LINKABLE`),
  and `Fox::booking_matches` offers no other. **The booking a bookingless lesson is given at book-in is the pilot under training's**
  (`bookin_booking_user`; a hire's or a supervised solo's: the request's user, as before). **Who pays** (`book_in_payers_allowed`): the people
  who may book in any flight of the club choose; the booking's instructor may also charge the booking's member, only while a CURRENT
  instructor (a live instructor row, switch on, at the sheet's, the booking's or the aircraft's club: `caller_instructs_on_flight`); anyone
  else, a former instructor or one whose switch is off included, books in at their own cost (`payer_not_allowed`, on "This was me" and on
  "Looks like yours" alike); a former member is refused everything (the book-in gate). **A payer who has left the club** (owner, 30 Nov
  2026: "maybe a note that this person has left the club, otherwise no"): nothing is refused; the v2 context's `payer_options[]` carries
  `left_club: true` (added AFTER the context hash, `BookInCalculator::with_left_club`; absent otherwise, never `false`) on a real account
  that had a membership of the club (live, ended or archived) and has none live today (`\MembershipLive`), never a placeholder or someone
  who was never a member, and only for the people who may work any flight of the club (`book_in_payers_allowed` null); the page says
  "<First name> has left the club. The invoice still goes to their account." under "Invoice to …" (`vm.bk_payer_left()`, `.ta-hint`) and
  "Left the club" on that person's row of the payer picker. **A student solo stands only on what the SHEET shows,
  never the request's flags** (`book_in_solo_refusal` / `book_in_solo_record_refusal`): kept = a book-out flagged as that student's solo (its
  authoriser); a new solo (the flag turned on over an unflagged sheet) needs Send solo, the booking's live Yes, or the authorising
  instructor's own press with every requirement met; on a flagged solo `authorised_by` and `instructor_id` must be the authoriser on record
  (left out = the server writes the authoriser in); a flagged solo has one pilot (`solo_crew_refusal`). Refusals: `FORBIDDEN` + `reason
  solo_not_authorised | pilot_checks` (+ `detail SOLO_UNMET`, `unmet`) | `skill_test_not_solo`, said by the v2 book-in's
  `bki_solo_refused()`. **Splits:** part 2's crew follows ONE rule, `PlaneLogSheets::split_two_mode`, both when it is made
  (`create_split_second_leg`) and when it is judged: `same` / `solo` / `other` / `hire` as named, anything else `explicit` when split_two
  names its own `pic_id` / `instructor_id`, else `same`; `same` = part 1's crew as the book-in leaves it on the sheet (split_two's crew keys
  are ignored); a part 2 that hands the aircraft to a student alone is that student's solo, judged when part 1 is booked in
  (`split_part_student_solo`; a licence holder alone = a hire); a hire's part 2 offers only "Same crew"; part 2's date = split_two's
  readable `flight_date`, else part 1's (`split_leg_day`).
- **A booking's pilot is never its own instructor** (owner, 30 Nov 2026; `Bookings::self_instructor_refusal`, both designs): `POST bookings`
  naming the pilot as instructor, or a `PUT` that makes them it, is refused `VALIDATION_ERROR` + `field instructor_id`, `reason
  instructor_is_the_pilot`, `can_override false` (the pages toast the server's sentence); a booking that already has its pilot as its
  instructor (BookedScheduler's "not available" blocks) keeps it when something else changes; an instructor booking their own flying names
  no instructor (the v2 panel sends none when they pick themselves as "another member"). The BookedScheduler sync is NOT under this rule:
  it writes bookings with its own INSERT / UPDATE (never `Bookings::add` / `booking_change`), so a reservation in the instructor's own
  name that stays a booking (a student's name as its title, one with an aircraft) keeps arriving and moving (pinned by
  `BsSyncLocalChangesTest::testAnInstructorsOwnBlockStillArrivesAndALaterRunMovesIt`); keep it that way if the sync is ever moved onto
  the shared booking writers. An instructor's own "not available" block is no longer a booking at all (next bullet).
- **An instructor's own BookedScheduler "not available" block is their TIME OFF** (owner, 30 Nov 2026; final fixes 9, 9b and 9c):
  `Models\BsTimeOffBlock::classify` (end of booked_scheduler_sync.model.php) is the ONE rule: the reservation's owner is the instructor
  whose resource it is on, EVERY resource on it is that instructor's own (no aircraft, no type slot, no other person, nothing unknown),
  nobody else is on it (participants / invitees / guests / co-owners), and its words (title + description) are blank, say unavailable
  (not available, unavailable, n/a, holiday, sick, airshow, in the tower …; alone: n, no, off, away, busy, display) or are a holding word (do not delete, keep free,
  call for availability, available if necessary …; alone: tbc, hold, call me, on request). Anything else (a student's name, "Night
  flying", "Car?") stays a booking with its aircraft as before. When unsure the rule says booking. A block is one `instructor_holidays`
  row (club-local wall-clock, approved, `club_id` = the syncing club, midnight to midnight = whole days, title = BookedScheduler's, else
  "Not available") linked by `bs_booking_sync.ta_holiday_id` (migration `2026_11_30_150000`; a row links a booking OR time off, never
  both; without the column everything is a booking as before). The sync moves / retitles / removes it
  (`reconcileTimeOffCancellations`), makes a booking again when it stops being a block, and never lets a block near the aircraft
  allocation tracker. **A booking the sync already holds for a block converts only while the block has NOT ended** (both its
  BookedScheduler end and the booking's end after `pushNowLocal()`), is still pilot = instructor and has nothing underway (not booked
  out, no sheet): the time off is made FIRST, then the booking is archived to `cancelled_bookings` with `cancellation_reason` =
  `BookedSchedulerSync::TIME_OFF_REASON` (the archive refusing = the time off taken back, the booking kept); no e-mail, nothing written
  back. Past held blocks stay bookings. **That archived copy is never read as a cancellation:** a reader that lists or counts
  cancellations adds `BookedSchedulerSync::not_time_off_sql($alias)` (bind `TIME_OFF_REASON`; done in the Cancellations panel list and
  `McStatistics::cancellations`). **Changed only in BookedScheduler:** PUT / DELETE `instructor_holiday/{id}` and Manage Club v2's time
  off answer `FROM_BOOKED_SCHEDULER` (HANDLED_CODES) after the may-manage check; reads carry `from_booked_scheduler`
  (`InstructorHoliday::from_booked_scheduler_ids` / `with_bs_flags`; Manage Club's `shape_off` sets `can_change` false, one query per
  list through `bs_off_known`); the v2 Time off page and Manage Club › Instructors › Time off draw it with "From BookedScheduler: change
  or remove it there." and no Change / Remove. "Start again" (remove the bookings, remove everything) removes the sync's time off too
  (`time_off_deleted` / `removed.time_off_removed`). Counts: `bs_sync_log.time_off_created|updated|removed` → the Syncs tiles' sub-lines.
- **The v2 scheduler draws instructors' time off** (library `toaviate-scheduler.js` 1.3.8; any time off, not only the sync's):
  `resources.instructors[].off = [{id, from, to, all_day, title, from_booked_scheduler}]` (`SchedulerV2::time_off_of`; `title` only for
  the instructor and McAccess 'ops' of the row's club, never another club's reason, else null = "Time off") → a hatched `.tas__off`
  segment on the instructor's row (under the chips, no pointer events; its words sticky, so the segment is `overflow: clip`), the row
  label's tooltip, "Time off" in the legend, `.tas-ph__off` lines on the phone list; tokens `--tas-off*` (light + night).
- **Off for the DAY = `InstructorAvailability::off_for_day($intervals, $day_ts, $day_end_ts, $hours)`** (owner, 30 Nov 2026, final fix
  9c): time off (one row or several together, no gap) covering 00:00–24:00 (D29) OR the CLUB's opening hours that weekday from open to
  close (`Clubs::opening_hours`; no hours set that weekday, or closed that day = only 00:00–24:00). It is THE day-off question:
  `available_on` (the hide switch, the scheduler's "Not working today", the booking panel's reasons, the classic TV), the v2 TV's day
  (`schedule_display_day`), Manage Club › Instructors `day_for` (`off.whole`, "Away") and the Instructor Dashboard's "What students
  see" all ask it; never hand-write a 00:00–23:59 comparison. A booking that day still keeps the row; shorter time off never hides
  anyone. Code that MEASURES time off (minute-precise booking checks, vouchers, waiting list, Statistics' offered minutes, the Time off
  page's whole-day counts, the drawn segments) is not under it, so where an instructor's weekly hours reach past the club's opening
  hours a lesson in that edge can still be booked on a day that reads "not working".
- **An aircraft hidden from the scheduler** (`club_planes.hidden_from_booking`; owner, 1 Dec 2026, final fix 10: the filter of
  18 Feb was lost in a 6 Mar clean-up, so the switch saved and nothing read it). THE rule is `Bookings::shown_plane_sql($alias,
  $from, $to, $keep_plane_id)` (returns `[sql, params]`; NULL = shown): a hidden aircraft is no scheduler row and is not offered
  when choosing an aircraft, in both designs, EXCEPT it keeps its row for a period in which it has a booking (waiting list
  included; no booking is ever invisible) and the form of a booking already on it still lists it. Never hand-write the
  comparison. `Bookings::get_planes(…, $hidden_rule)`: `'rows'` (the feeds: `get_all_fast` and so `scheduler/v2/day`), `'pick'`
  (`GET bookings/planes`, keeps `rented_id` = the edited booking's aircraft), null (`Bookings::add`'s own checks, unchanged).
  Also under it: the classic slot search, `get_instructor_planes`, `SchedulerV2::club_planes($ids, $from, $to)`,
  `Vouchers::find_available_slots`, `BookingOffers::suggestions`. The v2 day adds `aircraft[].hidden` (a row kept for its
  booking: library `toaviate-scheduler.js` 1.3.9 says so on the row's tooltip and offers nothing new on it: no drag-select, no
  drop of another aircraft's booking, no phone gaps) and `hidden_aircraft[]` (details only, never drawn, for the pages that read
  the day for an aircraft's colour / model). The month's busy dots still count every booking. Both switch paths and McFleet's
  card save / add bump `clubs.schedule_version` (`ScheduleDisplayTokens::increment_schedule_version`). The SERVER still accepts
  a booking onto a hidden aircraft (the club's airworthiness policy decides, `aircraft_unavailable`): an open owner question.
  Staff lists (fleet, maintenance, trackers, statistics, flights) keep every aircraft, marked hidden.
- **An aircraft's display colour = `\DisplayColours::plane($row)`** (final fix 10b, 1 Dec 2026): its own SOLID colour,
  `planes.colour` first, else `bg_colour`, alpha removed, as `#rrggbb` (`DisplayColours::hex`). It preferred `bg_colour`, the
  25 % wash the v2 aircraft page stores beside the colour, so every colour chosen on v2 was drawn almost invisibly. Every v2
  read goes through it (no hand copy of "bg_colour, else colour"); the classic calendar keeps reading its raw pair. A PERSON's
  colour is `DisplayColours::person($row)` / `people()`: as stored, never through `plane()`. The v2 aircraft page takes any
  colour: eight presets, a swatch holding the device's `<input type="color">` (directive `flt-colour-pick`, saved on `change`
  only) and a hex field (Enter / leaving); stored as before (`colour` rgba 0.75, `bg_colour` rgba 0.25); McFleet refuses a
  non-colour (`DisplayColours::storable`, `VALIDATION_ERROR` field `colour`); a quiet hint under 1.5 : 1 against the light or
  night card.
- **One member › Money › "Invoices and payments"** (final fix 11, 1–2 Dec 2026; owner: "view all invoices / payments for that one
  user from within the member's section, including headline figures, and various breakdowns"): the Money tab starts with a
  `.ta-seg` "The account now" (the tab as it was) · "Invoices and payments" (`vm.st`, `McMbrStatement.mount(vm, $scope)` in
  js/v2/mc_members/mc_member_statement.js, `_money_statement.html`; the view is kept in the URL, `?tab=money&money=all`). Period
  chips, four figures (Invoiced · Paid · Still to pay · Refunded or credited) + a month's average, "What it was for" (line kinds),
  "How it was paid" (methods, cards by `McFmt.card`), "Over time" (one series, `<mc-view>` Chart | Table), every invoice and every
  payment ("Show more", 25 a time; an invoice row is ONE partial `_money_inv_row.html` for both views) and a CSV download. Server:
  `manage_club/v2/members/{club}/statement/{member_id}[/invoices|/payments|/export]` (`Models\MembersV2Statement`, the Money tab's
  gate). **The figures are Accounting's**, read through `MemberStatementMoney extends McMoney` (its word per invoice, its
  payment rows; fees never read): an invoice counts on the day it was raised, a payment on the day the money was taken (a direct
  debit: the day it was asked of the bank); voided / refunded invoices are not in Invoiced; Paid is before refunds; account
  credit used is said apart, never in Paid; only the club's current payment mode; kinds add up to Invoiced to the penny
  (`InvoicePennies::split`). Never write a second definition of these.
- **One member › Logbook** (final fix 11; owner: "their total logbook / flights taken, again with headline figures as seen from
  within their account"): a sixth tab, READ ONLY (`vm.lb`, `McMbrLogbook.mount`, js/v2/mc_members/mc_member_logbook.js,
  `_logbook*.html`, css/v2/mc-member-logbook.css, blocks `.mbr-lb*`). Server `GET manage_club/v2/members/{club}/logbook/{member_id}
  ?period&from&to&scope=club|all|elsewhere&q&page&per_page[&part=rows]` (`Models\MembersV2Logbook`). Every figure is
  the member's own My Logbook read, `PersonalLogbook::build($user_id)`, and its own `totals()` (called by reflection on purpose):
  never a second count. **Whose flights (owner, 2 Dec 2026):** everyone starts on the member's flights AT THIS CLUB (`scope`
  default `club`); only the admin tier (McAccess `admin`: admins, super admins, ToAviate staff) may ask for `all` ("Whole
  logbook") or `elsewhere`, and anyone else asking gets `club` with no row, count, search hit or breakdown from elsewhere
  (`can_whole` in the answer; `MembersV2Logbook::ELSEWHERE = false`, read through `elsewhere()`, switches the whole logbook off
  for admins too: `whole_on`). The currency card is shown to every viewer in every scope, always worked out from the WHOLE
  logbook, and says so. Tiles = My Logbook's five (+ Instructor when there is any), recent flying from today (30 / 90 days, 12 months),
  the member's currency checks (`MembersV2LogbookCurrency`, nothing saved), by type / aircraft / role / over time, every line
  (search, 50 a page). A flight at this club opens in v2 Flights (`dashboard.v2.mc_flights {day, open}`, Ops area only); Replay
  where `FlightReplay::sees_every_track` says so (asked, never re-stated). Never sent: e-mails, IPs, signature images, licence numbers. ⚠️ `build()` fills the night
  cache table as it reads, as My Logbook does.
- **The member page's period = `Models\MemberPeriod` + `McMbrPeriod` / `<mbr-period on-change>`** (js/v2/mc_members/
  mc_member_period.js; `.mbr-period*` in mc-members.css): keys `30d` · `3m` · `6m` · `12m` (default) · `ytd` · `last_year` · `all` ·
  `custom` (+ `from`, `to`); `range($params)` → `{key, from, to, label}` (UK day; N months = from the day after the same date N
  months ago), `buckets($from, $to)` = months up to 24, years beyond. ONE `McMbrPeriod.sel` for the page visit, so Money and
  Logbook show the same dates; it resets when another member is opened. Any new dated view on the member page uses it.
- **Who opens Members and one member (final fix 12, owner 2 Dec 2026: "yes all staff"):** reads of the list, one member's head
  and Overview, Money (both views) and Logbook are `MembersV2::READ_AREAS` = `ops` + `accounting` (states carry `mcArea: 'ops',
  mcOpen: ['accounting']`; the page's club and zone tag come from `mbrClub` / `mbrArea`). Accounting-only staff get three tabs
  (Overview read only, Money, Logbook): the read's `can.ops` false hides Documents (admin area), Aircraft, Flying & training,
  Joining, Instructors, Student records and "Open this flight", whose reads stay FORBIDDEN for them; every write is where it
  was; a next of kin's contact details go to the Ops area only (`nok` empty + `nok_on_file`). Instructors with no staff role
  are still turned away. `member_packages/member/{user}/{club}` takes Accounting staff for that one read.
- **Club staff for a flight's replay = `FlightReplay::is_club_staff`** (owner, 2 Dec 2026: "ops staff are staff"): ToAviate
  staff, the club's instructors / admins / super admins, and holders of its Ops area (not Accounting staff). They pass
  `can_view_overlay` on every flight of the club (track, photos, notes, adding their own, listing and switching off share
  links) whatever `clubs.flight_tracks` says. Changing someone else's photo or note stays instructors and admins; making a
  share link stays the crew's. A list that offers Replay on a club's flights asks `FlightReplay::sees_every_track`.
- **Light · Night · Match my device** (final fix 13 + 16, owner 3 Dec 2026: "yes build it"): `NightModeService`
  (js/v2/core/night.js) OWNS `body.night-mode`. One choice per person: `users.theme` NULL = Light · `'night'` · `'auto'` (migration
  `2026_12_03_100000_users_theme`; on the wire always `'light' | 'night' | 'auto'`, `null` = the column is not there yet).
  `GET my_account/v2/preferences` adds `theme_available`, `theme`; `PUT` takes `{runway?, theme?}` (a key not sent is untouched;
  a bad theme = `VALIDATION_ERROR` field `theme`; unmigrated = `NOT_AVAILABLE`); `GET users/{id}/access` carries `theme`; the slim
  `globals` cookie keeps `theme` at every trim level. localStorage `toaviate_theme` (`night` | `auto`, removed for Light) is the
  last choice this browser applied, kept after sign-out, read ONLY by the boot splash (no cookie) and the v2 sign-in pages.
  **`nightPage(state)` is THE rule for where it applies:** `dashboard.v2.*` or `data.v2Design`, `dashboard.scheduler_v2(.*)`,
  `data.v2Login`; never a state with `data.alwaysLight` (the voucher desk's hand-over screen `mc_voucher_kiosk`: a customer must
  not get the staff member's Night). Classic pages always stay light. The TV states (`schedule_display`, `display_pairing`,
  `mc_display_preview`) set the class themselves and are left alone; a MutationObserver on `<body>` puts the right value back
  when a TV page is left. **Never add or remove `body.night-mode` by hand** (the service takes it straight off): a new page that
  must stay light sets `data.alwaysLight`. Controls: the bar's sun / moon button (`<li class="v2-night" night-toggle>` in
  views/dashboard.html, shown while `$root.taNightBar`; a row in the phone menu) and the Profile card "Light or night"
  (`views/v2/profile/_theme.html`). API `pref()`, `available()`, `showsNight()`, `isNight()`, `set(pref)`, `flip()`, `load()`.
  The header's night look is in core.css ("the app header at night"; the logo sits on a white plate, `--ta-head-plate`). The boot
  splash (`#ta-boot.ta-boot--night`, one inline script in index.html) is dark only when the choice is night AND the address will
  be a night page (signed in: the v2 switch on, or `/v2/`, `/dashboard/bookings_v2`, `/examiner`; signed out: only what becomes
  the v2 sign-in; never the kiosk). The v2 scheduler, its card, panels and the date picker have their own night rules (they are
  not on ta-base): `libs/css/toaviate-scheduler.css` (`--tas-accent` = brand-blue TEXT at night, `--tas-brand-2` stays the fill),
  `toaviate-datepicker.css`, css/scheduler-v2.css, booking-form.css, cancellation-fees.css, reallocate-aircraft.css; white text
  goes on `#2563eb` at night, never `#3b82f6` (3.7 : 1). **Walks:** `L.ctx(browser, {…, theme: 'night'})` gives real night (the
  cookie + the two reads patched in the browser; nothing written to `users.theme`).
- **The check button names the next check** (final fix 14, owner 3 Dec 2026): v2 Aircraft status and One aircraft say "A Check"
  until the aircraft has had an A check today, then "Transit Check" (`p._chkBtn` in js/v2/aircraft/aircraft.js, the server's own
  rule `AircraftChecks::get_required_check`), lit with `.acs-go` (css/v2/aircraft.css) except on an aircraft that is out of service.
- **How to reach a member = `Models\MemberContact` + `<ta-contact>`** (final fix 15 + 16, owner 3 Dec 2026: "even temp members
  with fake addresses, we should show the user's REAL email address, and telephone number"). `MemberContact::of($club, $user_ids)`
  (static, 3 queries a batch; `one()`, `none()`) → per person `{phone, email, email_from, email_doubt, phone_from, temporary}`.
  E-mail: the account's own when real, else for a temporary member `users.matching_email` (where the import kept the real one),
  else THIS club's `bs_user_mapping.bs_email`; **never a placeholder** (`\PlaceholderAddress`), never another club's mapping row.
  `email_from` `account | import | booked_scheduler | null`; `email_doubt {at, day, kind}` (the "possibly incorrect" mark, account
  addresses only). Phone: `users.phone_number`, else `bs_user_mapping.bs_phone` (migration `2026_12_03_110000_bs_user_mapping_phone`;
  the sync fills it through `rememberBsPhones` / `bsUserPhone`, which reads `phoneNumber` then `phone`: NOT confirmed against a real
  BookedScheduler record). **Never hand a raw `users.email` / `phone_number` to a screen that shows staff how to reach someone:**
  read it here. Who gets it is each read's own gate, unchanged: `scheduler/v2/booking/{id}` `contact` (the club's instructors,
  admins, super admins, Ops staff), `bookings/v2/upcoming?role=instructor` `pilot` (the booking's instructor), `waiting_requests`
  `user` for the staff role (instructors, admins, super admins; a member's own rows stay `{id, name}`); values are null, not `''`,
  when nothing is held. One member's page (Manage Club v2) carries it too since 9 Dec 2026 (owner: the address in the head
  was easily missed and the phone number was shown nowhere): the read's `contact` (same gate as the read; null on an older
  server, when the page falls back to `phone` + the head's address) drawn as the FIRST card of the Overview, "How to reach
  X" (`.mbr-reach`, `_overview.html` and `_temp.html`; walk scratch `reach/walk.js`, 16). `<ta-contact contact first size="inline|block">` (js/v2/core/contact.js, `.ta-contact*` in ta-base.css):
  inline = the number and address on a list row (two 44px buttons on phones), block = Call · Text · E-mail · Copy; "From
  BookedScheduler" / "Possibly incorrect" tags; nothing held = "No phone number or e-mail on file". Its hrefs are set straight on
  the element (`sms:` is not in Angular's href whitelist). Drawn on v2 My Schedule (rows and the opened row), the scheduler's
  booking card ("How to reach …") and the waiting-list panel. Still raw, not changed: the student snapshot modal, Manage Club ›
  Today; the waiting-list confirmation e-mail still goes to a temporary member's placeholder (so it is never sent).
- **Certified hours (PDF)** (final fix 17, owner 3 Dec 2026: "a stunning PDF export of hours flown … "Hours certified as of date +
  time --> verified true by XXXXXX" … only possible for the hours that were from THAT one club"): one member › Logbook › Flights
  card › "Certified hours (PDF)" (`vm.lb.cert`, `_logbook_cert.html`, in mc_member_logbook.js). `POST manage_club/v2/members/{club}/
  hours_certificate/{member_id}` `{period ('all' default | a MemberPeriod key), from, to, declaration: true, signature_image?,
  keep_signature?}` → JSON with the PDF as base64 (`reference, filename, data, pages, flights, signed, signature_kind`), saved as a
  Blob like the Money tab's spreadsheet. `Models\MembersV2HoursCertificate` (rules + record) and `MemberHoursCertificatePdf`
  (TCPDF, A4 landscape, paginates its own rows) in models/mc_member_hours_certificate.model.php. **Who:** the caller's OWN live
  members row at that club with `club_super_admin = 1` (`AccessControl::clubMembershipOwn`: certifying is a personal act, so
  ToAviate staff never pass); the Logbook read carries `can_certify` (+ `certify` = what the dialog shows, only for them).
  **Which hours:** `MembersV2Logbook::club_set()` = the tab's "At this club" scope through the same `build()`, `mark_lines()`,
  `scope_range()`, `totals_of()`; a `scope` in the body is ignored; never a second count. The certifier's post comes from
  `sms_settings` (Head of Training, then Chief Flying Instructor, then Accountable Manager; none = no post printed). Signature:
  one drawn in the dialog, else `user_signature_defaults`, else a ruled line on every page; a drawn PNG is validated, cropped to
  its ink and re-encoded by GD before the PDF engine sees it; "Keep this signature" goes through
  `LogbookEndorsements::save_my_signature` and never replaces a saved one. Every certificate is a row of
  `member_hours_certificates` (migration `2026_12_03_120000`; reference `HC-2026-XXXXXX` printed on every page, certifier, UTC time,
  period, totals JSON, `rows_sha256`; written only after a good PDF; no delete path, no list screen yet); without the table
  `NOT_AVAILABLE` and `can_certify` false. Codes: FORBIDDEN, NOT_FOUND, VALIDATION_ERROR (`declaration`, `period`, `from`, `to`,
  `signature_image`), NOTHING_TO_CERTIFY (HANDLED_V2_CODES), PDF_FAILED, SAVE_FAILED. Never printed: e-mails, phone or licence
  numbers. **Never one's own hours** (owner, 3 Dec): `OWN_HOURS`; the read answers `can_certify: false` + `certify_own: true` and
  the page says "Another super admin certifies your own hours." **One clock, UTC** (owner: "it should always be UTC"): the
  certified-at words, the file's day, the reference's year and every brakes time. `sheet_clocks()` says which clock a sheet's
  brakes times are kept in: UTC for a tracker flight (`fox_log_id`; checked against `created_at` on 645 summer sheets), a flight
  added on Flights / SkyDemon and a split's part 2 cut from either; club time for one booked in by hand (`club_to_utc()`: the
  departure airfield's zone, else Europe/London, to the minute); NOT KNOWN for a row the TPC workbook import inserted (the
  workbook mixed UTC and UK summer time), which in UK summer time prints its times AS RECORDED with a "*" and one line in the foot saying so (owner, 4 Dec: "make sure each
  line has the brakes times"; a dash before). The date
  stays the logbook's. The rows hash is taken from the printed (UTC) rows. **Columns (owner, 4 Dec):** date · type · registration ·
  captain (the pilot in command by name, `captain_of`: the holder's own name when they commanded, else the sheet's `pic_id`, else
  the instructor) · holder's capacity (`capacity()`: PIC · PUT · PICUS · Co-pilot · "PIC (instructor)" · "PIC (supervised solo)") ·
  from · to · brakes off · brakes on (nearest five minutes, `round5`) · flight time day · night · total · landings day · night. Every
  figure is whole minutes on the five-minute grid (`MemberHoursCertificatePdf::mins`) and every total on the page is the sum of
  the printed rows (`sums`, kept as `totals_json.printed`), never the logbook's decimal hours (1:05 = 1.08 drifts). Landings come split by the logbook (next
  bullet). **Locked:** TCPDF `SetProtection` (AES-256; printing
  and copying allowed; modify / annotate / fill / assemble refused; no password to open; a random owner password never kept).
  The Logbook TAB still shows each sheet's times as kept and names no clock. Tests `MemberHoursCertificateTest` (15); sample renders scratch `b28/final-fix18/render/render.php <out dir>`.
- **Night landings of club flights = `PersonalLogbook::split_night_landings`** (owner, 4 Dec 2026: "night landings if the landing
  was at night", and yes to the logbook itself). A sheet holds its landings with no day / night split, so `club_entries()` splits
  `day_landings` / `night_landings` for flights with night time, by `NightCalc::is_night` (30 min after sunset to 30 min before
  sunrise at the departure airfield, on the same reading of the sheet's times as `night_time`): the whole flight at night = every
  landing; landings the tracker timed (`fox_track_events`, `event_type = 'landing'`, `ts`) = those made at night, never more than
  the sheet's count; otherwise the LAST landing when brakes on was at night (earlier ones stay by day: owner, "good enough"). Every
  reader of `build()` follows: My Logbook (both designs) and its exports, the Manage Club Logbook tab, the currency checks (night
  currency included), CAA form eligibility, the certified hours. Never split landings anywhere else. ⚠️ `night_time` (and so this)
  reads a sheet's raw brakes times as UTC; a flight booked in by hand in UK summer time is an hour out (not fixed; `SheetClock`
  knows which those are). Test: `MemberHoursCertificateTest::testALandingMadeAtNightIsANightLanding`.
- **Which clock a flight sheet's brakes times are in = `Models\SheetClock`** (final fix 17c, owner 4 Dec 2026: "should always be
  UTC"; models/sheet_clock.model.php). `clocks($sheet_ids)` → id => `[clock, zone]`: `UTC` for a tracker flight (`fox_log_id`),
  a flight added on Flights / SkyDemon (`manual_source`) and a split's part 2 cut from either; `CLUB` (club wall clock, the
  departure airfield's zone, else Europe/London) for a sheet booked in by hand; `UNKNOWN` for a row the TPC workbook import
  INSERTED (measured 4 Dec on the 4,144 summer rows matched to a tracker: 76 % were already UTC, 23 % UK summer time, by
  instructor). `pair($date, $off, $on, $clock, $zone, $round5)` → `[off, on, 'utc' | 'club' | 'kept']`; an UNKNOWN sheet
  in UK summer time is `kept`: its times as recorded, NOT converted, and every screen or document that shows them says so (owner,
  4 Dec 2026: every line has its brakes times; they were left blank before), in winter it is `utc`. **Never
  convert a sheet's brakes times to UTC any other way** (before 17c the voucher certificate converted every sheet as club time,
  so a tracker flight printed an hour early in summer). Used by: the certified hours PDF (to the minute), the Manage Club member
  Logbook tab (`row_out($e, $replay_ok, $clocks)`: each row carries `utc`; the opened flight says "Brakes off / on (UTC)", a `kept` one
  "(as recorded)" with the reason, an own entry "(as entered)"), `VoucherCertificates::facts_of_sheet` (rounded to five minutes, a voucher flight's rule; an UNKNOWN
  sheet there is read as club time). NOT yet: My Logbook (v2 and classic) and its exports read `PersonalLogbook::build` as kept;
  v2 My Logbook's opened flight says "Times are UTC" for every club line, which is wrong for a hand-entered one in summer. Never
  convert inside `build()` (the tab and the certificate would convert twice). Tests `SheetClockTest` (3).
- **A new mobile number waits for its 6-digit code = `Models\PhoneChange`** (final fix 20, owner 4 Dec 2026: "when updating your
  telephone number it doesn't ask you for confirmation / 6 digit code?"; models/phone_change.model.php, table `user_phone_changes`,
  migration `2026_12_04_100000`; without the table everything is as before). `PUT users/{id}` asks `PhoneChange::plan()` before
  anything is written. With the v2 key `phone_verify`: a DIFFERENT MOBILE number is not written; the rest of the body is saved, a
  code is texted to the new number and the answer carries `phone_change {required, sent, to_masked, expires_in, resend_in,
  attempts_remaining, same_as_current}`; a different number that is NOT a mobile (owner: "only mobiles get text messages /
  confirmation") is written at once with `phone_number_verified = 0` (`{required: false, saved: true, confirmed: false, reason:
  'not_mobile'}`). Without the key (classic, frozen): written as before, but a different number becomes `phone_number_verified = 0`.
  Mobile = `PhoneChange::is_mobile`: a UK number only in the UK mobile ranges (`McExaminers::uk_mobile`, the one UK rule); another
  country's unless the page sends `phone_kind: 'landline'` (the field's checker said fixed line; safe to trust, the result is only
  ever an unconfirmed number). "The same number" = `PhoneChange::canon()` equal ("07…" = "+44…" = "0044…"): written directly,
  verified state kept; NEVER by the last digits alone (another country's number with the same last ten digits is another number).
  `GET my_account/v2/phone_change` → `{available, pending, current {has_number, confirmed, mobile}}`; `POST …/confirm {code}`
  (WRONG_CODE + `attempts_remaining`, EXPIRED after 10 minutes, TOO_MANY_ATTEMPTS at 6, NOTHING_PENDING), `…/resend`, `…/cancel`,
  `…/start` ("Confirm this number": the STORED unconfirmed mobile; NO_NUMBER, ALREADY_CONFIRMED, NOT_MOBILE). Texts: 45 s apart, 5 a
  day per person, 20 a day per internet address (`signup_rate_limit('phone_change', 'user:<id>')`); the code is kept only as a salted
  HMAC. The account's own address is e-mailed when a different number is really written (`tell_changed`: an account e-mail, no
  club; never for a format-only change or "Confirm this number"). Page: v2 Profile only (`vm.dlg === 'phone_code'`, `vm.pc`,
  `ProfilePhoneV2` in js/v2/profile/profile.js; the Contact card's "Confirmed" / "Not confirmed" pill, "Confirm this number",
  "Waiting for you to confirm …"); the codes are in the write guard's `HANDLED_CODES` (`my_account/v2` is not a V2 URL). The pill is
  the person's own Profile only, never a staff screen. On a local copy the code is read from `sms_log` (log-only rows keep the
  text). Tests `PhoneChangeTest` (18); walk scratch `b28/final-fix20/walk.js <uid> <password> <width> <light|night> [full]` (54–57 a
  run; fixture `fix.php make | clean`).
- **Delete a flight = `Models\McFlightDelete`** (owner, 9 Dec 2026: "super-admins should have the ability to delete a flight (with a
  warning first of course)"; v2 only; models/mc_flight_delete.model.php, table `deleted_flights`, migration `2026_12_09_100000`;
  without the table `can.delete` is false and the endpoints answer `NOT_AVAILABLE`). **Who:** `McAccess` `super_admin` (the club's
  super admins; ToAviate staff pass); the flight read's `can.delete` draws the button, at the end of Change a flight
  (`views/v2/mc_flights/_delete.html`, `vm.del…` in McFlightChangeController, `.fl-del*`). `POST manage_club/v2/flights/{club}/
  flights/{pls}/delete_preview` (nothing written: `kind` unclaimed | claimed | split | open_bookout, `effects` sentences, `money`
  + `options`, `blockers`, `needs_ack`) and `…/delete {reason, understood, financial_action?, refund_amount?,
  acknowledge_other_leg?}`. **A claimed flight goes through the ONE Cancel claim engine first** (`FlightEdits::cancel_claim`, the
  money as chosen; its split-pair rule and blockers are called, never copied), then the record is removed in one transaction: the
  `deleted_flights` row (facts, who / when (UTC) / why, the money sentence, a JSON snapshot of every row removed), the rows in
  `McFlightDelete::REMOVE` (a NEW table that only exists for a sheet is added there), the sheets (both halves of a split, and any
  record merged into them). An open book-out uses `BookoutSwitch::cancel_open_sheet`. Cancel claim commits first, so a failure of
  the second step answers `PARTLY_DONE` (the flight is a cancelled claim; deleting again finishes it). History, log, repair and
  `archived_*` rows are never deleted; the booking stays, `claim_cancelled`. **A tracker flight never comes back:** its
  `fox_entries` row is kept and marked `claimed = 1, duplicated = 3` (`McFlightDelete::FOX_DELETED`); every path that makes or lists
  a sheet from a Fox entry skips it (the model's header lists them; `fox_trackers.model.php` float / claim floating / regenerate /
  unmatched / `match_entry` test for it). **A new path that makes a sheet from an existing Fox entry must skip `duplicated = 3`.**
  Refused with `BLOCKED` + one sentence each: a skill test's booking, another live flight on the same booking, an invoice not on
  its booking (a fuel or oil receipt's own money invoice excepted), a signed-off check flight, an unrefunded course fee, a logbook
  endorsement, a pending import row, a "flights made twice" repair, half of a split with no tracker, nobody named but something
  charged. **A fuel or oil receipt never blocks** (owner, 9 Dec 2026: "return it to fuel + oil to settle"): in the same transaction
  each is kept, taken off the flight (`plane_log_sheet_id` NULL, `source` 'bookin', a missing `bought_on` fixed to the flight's day)
  and settled on Manage Club › Fuel and oil by its own engine (`McFlightDelete::receipts_of` / `detach_receipts`): not checked or
  waiting for a photo stays so; a decided one goes back to "To check" only when the money its decision left standing went with the
  flight's invoice; the rows as they were are in the snapshot (`detached`). Who is paid back is `FuelClaims::holder`: the ledger's
  `credited_user_id` (whoever the book-in credited), else the filer; Fuel rows carry `flight_deleted`
  (`FuelClaims::flight_deleted`: no sheet + source 'bookin'). The aircraft's logbooks
  are rebuilt (`AirborneTime::finalize_planes`); "Changes made" shows kind `deleted` (the flight's facts from the record,
  `flight.deleted`). Codes `DELETE_FAILED`, `PARTLY_DONE` … are in `HANDLED_V2_CODES`. Tests `McFlightDeleteTest` (15), `FuelClaimsTest`; walk scratch
  `del/walk.js` (60; fixture `del/walkfix.php`; read-only query helper `del/q.php "<SELECT>"`).
- **Recorded twice (v2 Flights › Needs a look; owner, 9 Dec 2026: two flights an hour apart were each offered with the OTHER
  flight's recording).** `FlightMerge::get_merge_candidates` is a full cross product (every member's record × every unclaimed
  tracker record of the aircraft within 60 minutes): nothing picks a best match. v2's `needs` now drops a crossed pair
  (`McFlights::without_crossed`, v2 only; the v1 `flight_merge/*` answers are unchanged): a pair is not offered while BOTH its
  records have another offered partner at most a third as far apart (`CROSSED_RATIO`); a pair within 5 minutes always is; a
  record that already absorbed another in a merge counts as having a partner 0 minutes away; judged among pairs still offered,
  so dismissing the right pairs brings the others back. Gap and confidence are ONE rule, `FlightMerge::pair_gap` /
  `gap_confidence`. **"Not this recording? Choose another":** `GET manage_club/v2/flights/{club}/twins/{manual}/trackers
  ?tracker_pls_id=` lists the aircraft's unclaimed recordings from the day before to the day after, nearest first, shaped like
  the list's flights + `gap_seconds`, `confidence` (null = over the hour), `dismissed`, `suggested`; the row swaps in place
  (table, money, headline, pill) and compare / merge use `tOf(it)`, never `it.t`; a pair once dismissed can still be chosen and
  merged. **"They are two different flights"** leaves "Left as two flights · Undo" in place for the visit
  (`vm.done[key].kind = 'not_twin'`). Known limits: candidates are only the last 90 days; dismissals are kept by sheet id, so a
  rebuilt tracker record brings a dismissed pair back; a workbook row typed in UK summer time sits an hour from its recording.
  **Where the person's record came from** is said plainly, never "by hand" (owner, 9 Dec): `it.origin` in `decoItem` (import ·
  SkyDemon log · typed in by the office · booked in from a tracker record · times typed in at book-in). A flight the workbook
  import inserted carries `imported: true` on the list's flight shape (`shape_rows`; `source` stays "hand", the chips count on it).
  Tests in `McFlightsTest` (25); walk scratch `twins/walk.js` (87; fixture `twins/twinfix.php make|clean`).
- **Instructor Dashboard v2, Today: a flight that is out has "Book in G-…" at the end of its line** (owner, 9 Dec 2026: an
  instructor saw "Flying" and could not book in from there). The pill stays; the button (`l.act === 'bookin'`, `vm.bookIn`,
  js/v2/instructor_home) shows only when the summary's `can_book_in` is true and the row has a `sheet_id` (the server's rule:
  the booking's own pilot or instructor, as My Schedule), and opens `dashboard.my_account.book_in {id: sheet}`. Beside it,
  My Account's other button **"Not flying G-…?"** (`vm.notFlying`): the shared `<swa-not-flying>` sheet (take another
  aircraft → `dashboard.v2.switch_aircraft`, or cancel the book-out with a reason through `SwitchV2Data.CancelBookout`); its
  `switch` block (`other_aircraft`, `airfield_lines`) is read from `plane_log_sheets/incomplete/{me}` when the button is
  pressed (that list holds the flights the viewer instructs too); a failed read still opens the sheet, with cancelling only.
  Check: scratch `ihbook/walk.js` (23; the summary, the open-flights read and the cancel answered in the browser).
- **9 Dec 2026, small moves (owner):** the Manage Club home lists "Schedule display (TV)" under Scheduler (mc_home_index.js, id
  `tv` unchanged); the v2 book-out's pre-flight check card is step 4, ABOVE the Aircraft card (step 5), and the readiness list
  follows; the v2 book-in's defects card has its own "Report another defect" button once one is reported (`bki-def-more`).
- **Workbook import rows are checked again when their aircraft joins the club = `TpcImport::recheck_aircraft($club, $reg = null,
  &$detail)`** (final fix 21, owner 4 Dec 2026: "if the aircraft was added later, can you just re-check and re-match them?"). A
  row's `plane_id` and its `unknown_aircraft` mark were set only when the workbook was read, so an aircraft added to the fleet
  afterwards left its rows reading "Aircraft not in the fleet" and the "Add … for training records only" panel refused with
  "already one of the club's aircraft". The re-check takes the club's waiting / left-out rows with no aircraft or the mark (never
  an applied row, another club's, or a run being read or put in), puts each on the aircraft the club now has (`import_planes`;
  exact registration, then dashes and case ignored), drops the mark and matches a waiting row again (`rematch_update`, shared with
  `row_action 'rematch'`: an update of a flight, a new flight, or a time to check). Called from `Planes::add` and `Planes::edit_locked`
  (a club's first row for that aircraft), from every read of the review (`recheck_aircraft_on_read`: one cheap `LIMIT 1` look first,
  so a read with nothing stuck writes nothing; v2 `McTraining::imports` / `import_rows`, classic `tpc_import/run` and `rows`), and
  from `add_records_aircraft`, which for a registration already in the fleet now answers success with `already_in_fleet: true`,
  `rows_checked`, `checked {matched, new_flights, to_check, left_out, other}` (no refusal). ⚠️ `planes.registration` and
  `tpc_import_rows.registration` are in different collations: compare them through `CONVERT(… USING utf8mb4) COLLATE
  utf8mb4_unicode_ci`, or MySQL refuses and the Database class stops the request. The page: `vm.rac` is the add-aircraft panel
  (`vm.rec` is the run's training-record counts; they shared a name and opening a panel wiped the counts). Tests
  `AircraftRecheckTest` (6), `RecordsOnlyAircraftTest` (9); walk scratch `b28/final-fix21/walk.js` (72).
- **A solo still to record** (`Models\SoloToRecord`, no table): Send solo pressed, then the dual part booked in on its own. Read by
  `bookings/for_bookout` (`solo_to_record`, `can_record`), `bookings/v2/upcoming` (`solos_to_record`, after `declined`),
  `scheduler/v2/booking/{id}`, `instructor_dashboard/v2/summary` (`today[].solo_to_record`). Its v2 book-out opens set up as that solo
  (`vm.bo_srec*`), sends `solo_recorded` (no tower line, no AirfieldHub dispatch for exactly that flight) and goes straight to its
  book-in. "It was all dual: finish" stands the solo down (`cancel_solo`) and re-quotes first: a book-in finish after anything that
  changes the server's context needs a fresh quote, or the commit answers `QUOTE_CHANGED`.
- **Access helpers (foundation):** `AccessControl::isClubInstructorOwn` / `isClubPrincipalHot` and the McAccess need `hot` are
  strict personal checks (no ToAviate-staff widening). Write guard: `V2_URL` includes `questionnaires|skill_tests`; the codes are
  in `HANDLED_CODES` / `HANDLED_V2_CODES` as CONTRACT §9; silent: reading beats, review notes, passkey "later".
- **Words.** No page or e-mail names its reader in the third person: examiner.js `vm.who / Who / whose / Whose`, `vm.insMe`,
  `vm.pdfTo()`; caa_form.js `youIn(names)`, `srcChip(…, you)`; backend `CaaFormsV2::boxes_out(…, $you)`, `ExaminerMail::facts(…,
  $to_user)`; a new sentence about a person checks whether the reader IS that person. `SoloModel.doneDayWord()` = the day the
  authorisation was given (`dayWord()` = the booking's); `auth.noTick` tells presolo's headline the viewer can't tick it. A
  lesson's `code` from `TrnV2Data.parseLesson` is null unless the title is "A13 - …" (none of The Pilot Centre's are): never print
  `code + ' · '` unguarded. A sheet's `created_at` / `solo_sent_at` are UTC (`BriefFlowData.fromUtc`).
- **Links and touch areas.** A one-class link rule on an `<a href>` loses to styles.css `a:-webkit-any-link { text-decoration: none }`
  (0,1,1): a v2 link that must stay underlined needs two classes (`.bfl-sum .bfl-sum__go`). Several links inline in ONE sentence never
  go on core.css's centred 44px `::after` list (each box covers the next link's words): the brief's `<bfl-sum>` gives each line an
  inner `span.bfl-sum__hit` with `padding-block`, the words a z-index 1 `span.bfl-sum__t` in an isolated note, sends a tap on the
  padding to the nearest link (`bflSum` `go()`, `data-go`) and puts the keyboard ring on the words on phones; measure such links
  through `.bfl-sum__t` (`a.getClientRects()` returns the hit area). core.css's phone hit-area list gained `.bo-back`,
  `.bo-sec > .bo-linkbtn`, `.ta-time__btn`. **Toasts on v2 phone pages stand above the page's fixed bottom bar** (core.css, beside the
  scroll-padding block): a new fixed bottom bar outside `.ta-page--has-bar` / `.bo-ready__foot` needs a line in both blocks.
- **More shared pieces (29 Nov polish; use them):** ta-base `.ta-ib[disabled]` (THE disabled icon button, 0.4), `.ta-sum--narrow` (a
  summary in a 320px rail), `.ta-combo__s--wrap` with `<mc-pick sub-wrap>` / `<mc-ac-pick sub-wrap>` (a picker's second line whose
  END is the point), `.ta-dlg--ft-stick` (a dialog with a signature pad keeps its footer in view on a computer; phones still flow),
  on phones `.ta-list__tools .ta-search` takes the whole row, `.ta-seg--lg` choices stay on one line; caa-form.css
  `.cff-kept--read`, `.cff-file--wrap`; instructor.css `.ins-q-when--lg` (a list that leads with its time);
  instructor-students.css `.stu-mf__log--days` (a dated log in a narrow column), `.stu-who__n` (ellipsis on a name). A tab row that
  scrolls sideways on a phone takes `crs-tabs-in-view="<value>"` (js/v2/mc_courses). A step that replaces a button inside a fitting
  rail (`.ta-rail--fit`) or a sheet brings itself into view (`scrollIntoView({block: 'nearest'})`). A course dialog's footer note
  gives way first on a computer. `TaDocFull.open`: never pass `frameUrl` as a plain string (it must be a trusted resource URL);
  leave it out and the lightbox trusts `url`.
- **`<ta-date-picker sr-label="Day">`**: the field's name for a screen reader when the form draws its own label (ignored with
  `label`). `<ta-doc-view>`'s PDF frame is `tabindex="-1"` (read through Full screen).
- **Known, not fixed (classic is frozen):** the classic book-in shows "Card Machine Error" for ANY `VALIDATION_ERROR`, the new crew
  refusal included (`bookinController.js` `BOOK_IN_REFUSALS` lacks it; a one-line fix if the owner wants it before v1 goes).
- **Tests:** an exact key list of a read is asserted in more than one test file: change them all (`bookings/v2/upcoming`:
  BookingsV2UpcomingTest, MyScheduleV2Test, SuggestATimeTest); a test that makes a second take in the same context links it
  (`supersedes_attempt_id`); a test that texts uses numbers in Ofcom's drama range and removes `sms_log` rows by `intended_to`; a
  test that writes a file removes it with its row (`clean()` finds files through their rows). ⚠️ Two older tests re-run repair
  migrations on REAL rows every time either file is run (`TrackerBrakesAroundAirborneMigrationTest`: 82 sheets, 68 of them The
  Pilot Centre's; `SplitLeg2LocalTimeRepairMigrationTest`: sheet 87690 and its import row): `down` puts them back, tear-down
  repairs them again. A clean run leaves the same values (only `updated_at` and the log rows move); a run that dies in between
  leaves them unrepaired with the log tables dropped. Never run them in a chunk that may be killed; compare values, not
  timestamps (an owner question: make them use their own rows).
- **Walks:** walk world `B/api_tests/fixtures/b28_fixture.php make | clean <marker>` (`B28Fixtures` on McRoleFixtures: every role, a
  course with first-solo rows, aircraft on the fleet, no home airfield, a visiting examiner, tests); `clean` also removes sign-in
  rows by address and what a walk leaves (booking audit, cancelled bookings, form events, home pins, reading sittings, log-only
  e-mails, address rows; NOT `audit_log`: remove a walk's questionnaire rows by hand). Every local request is `::1`: walks and tests
  share the examiner sign-in limits (ExaminerSignInTest parks its rows on TEST-NET-1; a walk removes its `examiner_sign_ins` rows). A
  walk that books out needs a home airfield on the club and cancels the book-out through the app (`DELETE
  plane_log_sheets/{id}?reason=`) before cleaning. The B28 fixture has no instruction price, no instructors' aircraft or hours and
  no home airfield, and its student has NOT met lesson 13's first-solo list (meet it by clicking, about two minutes, or use a course
  whose solo lesson requires nothing); a v2 book-in Finish paid by card opens Stripe (stop before Finish or choose Pay later); a
  visiting examiner's browser keeps its storage and user agent between scripts. Night in a Playwright walk = `L.ctx(…, {theme: 'night'})`
  (a hand-added `body.night-mode` is taken off by NightModeService); word checks include "[]" and "[object" beside "undefined / NaN / {{"; a phone signature needs CDP touch events; on
  phones the BODY scrolls (a full-page shot is blank below the fold; use a tall viewport); a fixed element has `offsetParent ===
  null` (use `getClientRects().length`); test `pagehide` with a reload 300 ms after typing; in zsh `for a in "390 0"` passes ONE
  argument (`${=a}`). Lead tools (scratch `mcbuild/lead/`): `suite3/run.py`, `walk/map_walk.js`, `walk/boot.js`, `css_lint.py`,
  `b28_greps.py`, `design_index.py`. An overnight scratch clean-up on 4 Dec removed `di_check.js`, `css_lint.py` and `mint_db.php`
  (the last re-made: `mint.py mint` prints "<row id> <session id>"); until the first two are re-made, `node --check` plus a
  walk that boots the app with no console errors stands in for them.
- **⚠️ Clean-up scripts (incident of 29 Nov):** never let an empty id list become `0` in `DELETE … WHERE x IN (…)` (no `or '0'`
  fallbacks): rows whose reference is 0 belong to other clubs (13 invoice items, a training record, tags and a voucher were deleted
  that way and restored, identical, from the MySQL binlog). An empty list must match nothing (`IN (NULL)`) or skip the statement;
  scope every delete to the fixture's own ids / club / marker, never an id range.

## Manage Club v2 mockups — stage 3 (12 Nov 2026; aircraft, maintenance, instructors, members, lubricant-receipts APPROVED 16 Nov, memberships 14 Nov; courses + invoices-payments awaiting review; nothing built)

`../mockups/manage-club/index.html`: **aircraft.html** (fleet, one aircraft, add), **maintenance.html** (what's due, one aircraft,
record a check, a logbook), **members.html** (list, one member, joining, invite, import), **memberships.html** (types, one type,
renewals & terms). Same kit as the other sets; shared pieces: `zone.js` (`CZ.apply / tag / who`), `world.js` (`MC.*` sample club,
page bar, needs strip), `fleet-core.js` (`FL.*` sample fleet + the ONE aircraft status, in `acStatus`'s order), `css/club.css`
(`mc-`: the graphite zone tokens `body[data-zone="club"]` — a proposed addition to ta-base / ta-night — the "Who can do what here"
strip, the "what this changes" box `.mc-delta`, `.mc-effects`), `css/club-fleet.css` (`flt-`), `club-members.css` (`mbr-`),
`club-memberships.css` (`mst-`). Three rules every page follows: who-can-do-what under the page bar; switches save at once while
anything with a date / price / file asks first and shows before → after; "Needs you" first with one status word per row.
Each mockup's notes list what was **found while mapping** (e.g. delete-aircraft does not cancel bookings, a no-fly defect grounds
nothing, new members start unapproved and can't book, CSV import is broken, `membership_planes` has no access check) and the
**decisions needed** — read them before building. UK CAA Part-ML figures in them are suggestions only (ML.A.302, ML.A.901).
**Owner's review, round 1 (12 Nov):** engine + propeller are entered when an aircraft is added, then changed ONLY in Maintenance
(its "Engine & propeller" tab: Replace, Change the limits, earlier ones; the aircraft page shows them read-only); overhaul has TWO
limits, hours since overhaul OR a date, whichever comes first (`tbo_hours` / `tbo_date`, engine date defaults to fitted + 12 years;
shared drawing `FL.partLimits`); CofA + ARC (and permit + certificate of validity) are two documents with two uploads; the aircraft
price is the DEFAULT (a membership type can override it today via `membership_planes`; a per-member price was asked for but is not
in the backend — `member_planes` only holds book_solo / book_dual / instruct); the maintenance-organisation picker is a search.

**Owner's review, round 2 (12 Nov):** removing an aircraft CANCELS every booking ahead and emails the members (the dialog lists the
next five; `Planes::delete` does not do it yet); a "no fly" defect never takes an aircraft offline by itself (the reporter's view, a
manager assesses; "Take offline" beside it for admins); there is NO per-member aircraft price (membership type's price, then the
default); the 12-year overhaul default applies to propellers too and "on condition" runs past hours or date; a new member needs a valid
membership, a licence and a medical this club has checked, a next of kin and a payment method on file before the club approves them,
then approval by EITHER a signed-off dual check flight OR an admin (no bookings of their own before that); ending a membership cancels the member's later bookings and the direct debit, the direct debit only
once nothing is owed (backend work); a membership PRICE change reaches members at their next renewal, while a type's AIRCRAFT prices
apply at once (billing reads the tier's current version).

**Owner's review, round 3 (12 Nov, maintenance.html):** "It's fixed" on a defect opens a SIGN-OFF dialog (what was done, the workpack,
who signed it off + licence / approval number, date and time), never a check; a workpack belongs to EVERY job (a check of any type, a
single defect) through one chooser `wpPick` (add to an open one · a new one: number, what it covers, document · "No workpack"); the
record page's step 5 is "The workpack and the release certificate" and step 6 shows the three logbooks as large choices plus "How the
entry will read"; a logbook is a maintenance record (hero + four tiles, All · Maintenance · Flights; a maintenance entry carries work
carried out, workpack, signed off by, release certificate; flying days are one quiet line; phones get a stacked list, no sideways
table). Today's app, for the build: a defect is only resolved inside "Record a check" (`Planes::sort_issues`), where
`plane_tech_log_sheets.defect_workpack_number / _signatory / _document` are filled and the document is then never shown; workpacks are
`maintenance_workpacks` (number, authorised_signatory, description, status, one document; no signed date, no licence number), linked by
`plane_maintenance_checks.workpack_id` (any check; the form offers it for an annual only); `plane_crs` keeps only the latest certificate
on show; the logbook tables' `entry_type` is `flights` | `maintenance_check` only, and a check row prints the RECORDER as "By", not
`checked_by`. Also found: the engineers' workspace Issues tab (`views/maintenance/fleet.html`) reads `title / description /
reporter_name` while `maintenance_access/issues` sends `defect / first_name / last_name` (read in code, not seen in a browser).

**Owner's review, round 4 (14 Nov, maintenance.html):** "Replace the engine / propeller" draws the swap FIRST — two tiles and an arrow
(`.flt-swap`, css/club-fleet.css: coming off = grey, dashed, minus; going on = green, plus; the right tile fills in as make / serial /
hours are typed) — and each group of fields sits in a panel of the same colour and sign (`.flt-swapsec--off` / `--on`).
The logbook page has a FOURTH tab, **Journey log** (`vJourneyBook`, `.flt-jl*`): every flight grouped by day (brakes off → on, crew, route,
landings, flight time, tacho before → after, fuel uplift, replay), and a flying day in any of the three logbooks opens its flights there
("See the 3 flights", `jday`). Build = the member journey log's read (`planes/get_journey_log`) and rows inside the Manage Club page.

**memberships.html is APPROVED (owner, 14 Nov 2026), not built yet:** the three pages as drawn; its open "Decisions needed" take
what is drawn until the owner says otherwise (see the mockup's first note). **aircraft.html, maintenance.html, instructors.html and
members.html are APPROVED too (owner, 16 Nov 2026), same terms:** as drawn, open decisions take what is drawn, not built until the
owner says so, each with its "Build with this page" list in the same release. The index shows "Approved · 16 Nov" on each.
courses.html and invoices-payments.html are still awaiting review.
Same day: `MC.bar` (world.js) draws **Back on the right of every Manage Club page bar** (`back: {t, v}` = a page of the mockup, left out =
"← Manage Club"; guidelines 4.1 — it was missing from all four mockups), and the types page starts with the "Needs you" strip (`needsOf`).
Header rule for the Manage Club set (owner, 14 Nov: "like My logbook, the buttons separated vertically"), drawn ONCE in `MC.bar`: row 1 =
icon + zone tag over the title + hint, Back alone on the right; row 2 under a divider = the section's tabs left (`o.tools`), the page's
actions right (`o.acts` → `.mc-baracts`, full-size buttons); row 3 = "Needs you" (`o.extra`). Phones: Back = 36px arrow, actions full width under the tabs. aircraft.html's Reorder mode is DRAG AND DROP (pointer events: mouse + finger; `.flt-grip` handle,
`.flt-sortrow`, action `moveTo`; rows in between slide, Esc cancels) with the arrows kept for the keyboard.

**invoices-payments.html is APPROVED (owner, 18 Nov 2026), not built yet** (usual terms: as drawn, the open decisions in its notes take what is drawn, built with its "Build with this page" list only
when the owner says so): Accounting → Invoices + Payments, and Ops → Take payment
(the same page; the "Opened from" switch draws it: opens on To pay, no figures, no tabs). Files: `accounts-world.js` (`ACC.build`: one
sample month whose invoices and payments add up; weekly Monday collections), `css/club-accounts.css` (`acc-`), and it LOADS
`member-money.js` + `club-members.css` for Take payment and the card machine (the page supplies `M(ctx)` = `state.payM`, `nm`, and
overrides `payable` / `paySettle` so a card payment also appears on the Payments tab) — at build those two dialogs are one shared
component. Invoices: "Invoiced" for the period + ONE bar split five ways (paid · with the bank · next direct debit, hatched · to pay ·
failed or on hold; the legend tiles filter the list; voided / refunded are left out and listed apart), rows open in place (flight,
billing summary with VAT, the payments that paid it), a direct debit on hold = "Is this the same money?" with three answers, Void
with a required reason. Payments: came in by method, on its way / not paid / refunded, "came in − fees = reaches the club", each
payment with what it paid, a direct debit's three moments, fees, and a two-step refund. Status words are the member page's
(`INV_ST`). Its notes list what the app lacks (take payment on Failed / Cancelled, ask the bank again, void with a reason, record
cash / transfer as real credit, the summary reads, paging) and what mapping found — FIRST: `invoice_pdf/get_ad_hoc_invoice/{id}` has
NO access check (any login downloads any club's invoice); also the PDF recomputes lines (a credit prints as a charge), flight details
hidden since Aug 2025 (`membership_id == 0` vs NULL), `GET payment_mode/{club}` + `cards/check_payment` unchecked. **Owner, 15 Nov:** VOID (any unpaid invoice, a flight's included, with a reason), the
FEES (Stripe, GoCardless, ToAviate, "reaches the club") and "COLLECT NOW" = club super admins + ACCOUNTING STAFF only. Accounting
staff = the role already planned in `../backend/ops/plans/PROPOSAL_MANAGE_CLUB_STRUCTURE.md` §2.4 / §5.2 (step 4: `member_roles` +
`AccessControl::holdsArea`; NOT built) — until it ships this means super admins only, and the reads must leave fees out for everyone
else. Cash or bank transfer only, NO cheques; refunds stay as today (managers too); "Failed" stays the word. A THIRD TAB "Direct
debit" (`vCollection`, new URL `/manage_club/direct_debit`): the next collection (date, asked from the banks, covered by credit, one
row per member with "take it now instead"), "Not going on Monday" (on hold · under £1.00 · refused · cancelled, each opening its
invoice), earlier collections, and "Collect now" (a dialog that lists what goes; the backend's on-demand run exists with no screen
and is open to any manager today). "Signed in as" = super admin · accounting staff · club manager · ops staff (`sup(ctx)`; ops staff
always get the Ops → Take payment variant). `zone.js` gained the roles `accounts` ("Accounting staff") and `ops`. Walk: scratchpad
`mc/acc_walk.js` (77). The failed bar segment is `--ta-grad-bad` on purpose (plain red beside amber fails the colour check).
members.html had a name clash with member-money.js (both used `S.inv` and the action `invF`): the Invite page drew blank after a
Member · … page and the Money tab's invoice filter did nothing. Fixed 16 Nov: the invite form is `S.ivt` / action `ivF`; `S.inv` /
`invF` belong to the Money tab. Scratchpad `node_modules` can vanish overnight: `NODE_PATH=~/.npm/_npx/e41f203b7505f1fb/node_modules`.

**lubricant-receipts.html (16 Nov 2026; APPROVED by the owner the same day; nothing built):** today's "Lubricant receipts" + "Lubricant approval"
(`/manage_club/receipts`, `/receipt_approval`) as ONE unit named "Fuel and oil" (fuel in litres, oil in quarts), `css/club-lubricants.css`
(`lub-`), one file. Tab 1 "To check" = a desk: the queue (flagged first, newest flag on top, then oldest; "Waiting for the pilot"
last) beside ONE receipt: the photo on a dark ground (click = the app's lightbox, via the new `MCDoc.image({title, url})` in
doc-view.js), the three things the office can correct (quantity, price + currency, seller's receipt number; "X entered … Put it
back"), the flight and its invoice, and "What approving does" recalculated as you type (claim · money · the aircraft's record ·
email). The button says what it does ("Approve and invoice Luca £8.46") and asks once more when money or the record changes;
Decline = required reason + two switches (take the credit back, ON by default · take the uplift off the record); "Ask for a clearer
photo" and "Approve the N with nothing claimed" are NEW. Tab 2 "All receipts": four totals (two filter by type), oil / fuel by
aircraft, chips + search, rows open in place. Phone: list → one receipt, Approve / Decline in the fixed action bar. Motion is a class
for ONE render (`S.anim` → `lub-in` / `lub-stamp` / `lub-leaving`, cleared at the end of render so typing never replays it), off under
reduced motion; keys A / D / arrows (ignored in fields and dialogs). How it works today (mapped): a claim is CREDITED ON THE FLIGHT'S
INVOICE AT BOOK-IN, approval only invoices / credits the difference, decline claws back only if a box is ticked. Found, in its
notes: a live Wise API key hard-coded in `lubricant_receipts.model.php` (move out + rotate); a claim without a flight is never paid;
a price correction on an unclaimed record credits the whole price; approve / reject overwrite the flight's WHOLE uplift total;
photos shrunk to 500px with the original discarded; three reads unchecked. **Home-price rule (owner, 16 Nov: "TPC pays £2.27 a
litre; Bob buys at Oxford at £2.35: paid back at £2.27, not all he paid"):** a club setting, on / off, with a home price per litre
of fuel and per quart of oil (VAT included); paid back = min(what was paid in pounds, quantity × home price) — `pay()` / `recap()` /
`calc()` in the page; cheaper than home = in full; foreign currency converted first; flagging counts what is PAID BACK. Shown on each receipt ("£2.35 a litre. Your home price is
£2.27, so Bob is paid back £90.80 of the £94.00 paid"), in "What approving does" (paid · pays back · own share), in the queue
footer, the header button ("Pays back up to £2.27 a litre") and "the rules" dialog (with the flag amount). The viewer's "The club
pays back" switch shows both worlds. Build: three club settings + per-receipt rate / paid / paid back, applied at filing and on
every correction, and the pilot must see the limit at book-in and in the emails (My Account side, not drawn). **Dated prices
(owner, 16 Nov, later the same day):** a home price STARTS ON A DAY (`d.cap.hist[item] = [{from, p}]`, `priceOn` / `rateOn`); the
limit follows the day the fuel was BOUGHT, never the day filed or checked, so every receipt gets a "Bought on" date (NEW: today only
`created_at` exists; it starts as the flight's date, the office can correct it: `modified_bought`). A price change asks "from which
day it changed" (may be in the past). DECIDED (owner, 16 Nov): THE DAY OF THE CHANGE IS STILL AT THE OLD PRICE ("up to and including
the day of change = previous price; after midnight, the new price"), so `from` in the history = the day AFTER the change; a change
dated in the past reaches only receipts NOT APPROVED YET, approved ones are never changed. A price set today starts tomorrow: the
header keeps today's price and the queue footer says "Fuel becomes £2.40 from Sat 7 Nov" (`priceNext`). Every home price is labelled "up to, inc. VAT". Managers and super admins set
the rules. `dayPick()` is a mockup stand-in for `<ta-date-picker>`. ⚠️ `cut()`-style edits by marker removed four helpers once:
check with the sweep after any block replacement. Walk: scratchpad `mc/lub_walk.js` (66).

**The pilot's side of fuel and oil (16 Nov 2026; APPROVED by the owner the same day; nothing built): `../mockups/my-account/book-in-fuel-oil.html`.**
Both fuel and oil mockups are approved on the usual terms (as drawn; open decisions take what is drawn; built together, with both
"Build with this page" lists, only when the owner says so). `switch-aircraft.html` was confirmed approved again on 16 Nov (built 14 Nov).
It draws the BUILT v2 book-in page with the app's own `css/v2/bookin.css` (other cards shown closed) and changes only card 3 "Fuel &
oil" and what it does to Charges / Finish. Three pages: a member hiring (Bob: 40 L at Oxford, £94.00 → £90.80 back), an instructor
booking a student's lesson in, and "Afterwards" (a NEW My Account page "Fuel and oil claims": one card per claim with the receipt,
paid / paid back / why, the club's decision, and "Add a new photo" when the club asked). New on the card: "Bought on" (starts as
the flight's day), the limit as you type (`bkr-limit`: "You get back £90.80 of the £94.00 you paid … up to £2.27 a litre inc. VAT,
its own price on Fri 6 Nov. £3.20 stays with you"), the attached receipt shown and zoomable, the charges line "Fuel claim · 40 L ·
£90.80 of £94.00 paid: up to £2.27 a litre", and a corrected sentence (the credit is given AT BOOK-IN; the live card says "once the
club approves"). **Found:** `lubricant_receipts` POST credits the claim on THE FLIGHT'S invoice "whoever its payer is" (comment in
the model), so an instructor who buys fuel on a student's lesson pays for the student; drawn = the instructor is asked "Who paid
for it?" (I did → paid to their own account, the student's invoice untouched; the student did → off the invoice). DECIDED
(owner, 16 Nov): yes, the instructor is paid back on their own account; and "Fuel and oil claims" stays its own page reached from
Invoices. Same sums as the office page (`work()` = `pay()`). Walk: scratchpad `mc/bkr_walk.js` (28).

**Vouchers: ALL FIVE mockups APPROVED (owner, 19 Nov 2026; vouchers, voucher-setup, voucher-customer, voucher-book-in,
voucher-certificates), not built yet** (usual terms: as drawn on that day, i.e. WITH the shared pickers of the uniformity pass:
"Sell" → which flight and "From another seller" → who sold it are `MCPick`, a code's "Some flights" and the certificate's courses
are `MCPick` multi, "Aircraft that can fly it" is `MCAc.pick`; open decisions take what is drawn; built with their "Build with this
page" lists only when the owner says so; the three default wordings still need a solicitor and an aviation insurer before any club
relies on them). **Drawn 16 Nov as THREE linked mockups, split by who needs what.** One product name
everywhere: **"voucher flight"** (today's "air experiences" / "experiences"). Shared: `voucher-world.js` (`VW.*`: the sample club, flights,
codes, 16 vouchers, `VW.state(v)` = the ONE status per voucher (`grp` needs | open | booked | done), `VW.ticket(v, f, look)` = the printed
voucher, `VW.qr`, `VW.pic` CSS sky pictures, `VW.shop(theme, flights, act)` = the widget's first screen, `VW.themeVars`) and
`css/club-vouchers.css` (`vch-` staff pages, `vtk-` the printed voucher, sized in cqw, `tav-` the widget, which carries its own tokens
`--tav-accent / --tav-go / --tav-go-ink` so it can live on a club's website, `vcu-` the public pages).
- **`vouchers.html` = USING them (Ops; the Sales tab is Accounting's).** The list: "Needs you" first (a date asked for · did it fly? · to
  rebook · email did not arrive · runs out soon), chips by where it stands, a source filter (your website · at the desk · other sellers),
  one main button per row. One voucher: the NEXT step first (`nextCard`), five moments (sold · sent · claimed · booked · flown), who it is
  for, money (invoice + billing code), the voucher itself (Print it / Email it again), More (give more time, refund). Dialogs: book / move a
  date (free slots = aircraft that can fly it + an instructor who teaches it), "Yes, it flew", "No" with a reason (weather, aircraft,
  instructor, could not come → back to "to rebook", nothing used, 30 more days when it was about to run out; did not turn up → the club MAY
  count it as used), resend with a corrected address, print, change who it is for, refund (reason, then asked once more; accounting staff +
  super admins). **Sell at the desk** (four steps: flight · who · how they get it: print / email now / email on a day · code and payment:
  card machine, card typed in, cash or transfer, nothing to pay) ends on the voucher ready to print. **From another seller** (Into The
  Blue, Virgin Experience Days, Red Letter Days: their number, checked for repeats, which flight, who, their expiry; it gets a ToAviate code
  and then behaves like any voucher; "what you are paid" comes from Setup → Rules). **Sales**: sold · still to fly · flown · expired
  unflown · refunded, by source, every sale with invoice and billing code, export. Role switch ops · accounting · super.
- **`voucher-setup.html` = SETTING them up (Admin: managers + super admins).** Five tabs: Voucher flights (cards with on-sale switches for
  website / desk; the form in five steps with the card preview; "Take it off sale" when vouchers were sold, Delete only when none were),
  Discount codes (worth: % off / £ off / a set price; for every flight or some; between two dates; a number of uses; one status per code;
  the customer is told WHY a code failed), Website widget (the lines to paste, allowed websites, how people buy: a voucher / a date first /
  either, hold minutes, colour, corners, lettering, light / dark, cards / list, words; live preview computer + phone), The voucher (paper +
  email look), Rules (per-day limit, notice, who confirms a requested date, 30 more days after a cancelled flight, no-show, other sellers
  with their share and billing code, billing codes).
- **`voucher-customer.html` = the CUSTOMER (public pages, no app menu; kit pages now take `host:` for the address bar).** Buying in the
  widget on the club's site (list → "Who is it for?" gift / me → times with the hold → details + how they get it + code → pay → the
  voucher, Print / Download). What they hold: the printed page (club name + colour lead; QR square, code, three ways to book: scan · type
  the code at toaviate.com/voucher · ring the club; ToAviate small at the foot) and the email. Claiming at toaviate.com/voucher: the code
  (already typed from the QR) → "Emma, you are going flying" (from whom, their message, the flight) → a date → one screen of details →
  asked / booked; a wrong, used, expired code says why and gives the club's number. Setting "the code typed when claiming" draws each.
- **Found while mapping (in the notes; none fixed):** the voucher / experience / discount endpoints have no club or role check, and
  `get_from_email2` hands out codes; deleting a discount hides an experience; editing a discount is broken; a refunded voucher still books;
  the desk's card payment cannot work; staff cannot book a voucher for someone or mark one flown today; no printable voucher, QR, claim-by-
  code page or other-seller support exists; the widget's preview makes REAL sales, its dark mode is unreadable, it blocks a customer after 5
  tries a day per address, and a flight's description can inject script into the club's site; claiming is eight steps over two emails.
- **Owner's decisions (16 Nov 2026, drawn):** the name is "voucher flight"; a paper voucher works for whoever holds it; a no-show = the
  office decides each time and a cancelled flight gives 30 more days by itself (anything longer = "Give more time" by hand) — NEITHER is a
  setting (Rules shows them as statements); other sellers' vouchers are always typed in; free vouchers = Ops, Admin staff, super admins;
  refunds = accounting staff + super admins; changing who it is for = the office only; a flight has a youngest age and a heaviest weight
  and NO passenger field (an admin + the instructor decide on the day; nothing promised online or on the voucher); **ONE discount code per
  purchase, always** (a second replaces the first; server-side, online and at the desk) plus a per-code "once per customer" switch (by the
  buyer's email; `c.once`); reminders at 60 / 14 days + the thank-you stay switches, on by default; the widget's look is enough.
  **The person flying agrees to THREE things by name** (claim page, one tick each, each readable in a dialog): the voucher's terms (the
  buyer also agrees before paying), the flight's terms, informed consent; Setup → Rules → "What people agree to" holds the three wordings
  (ToAviate's or the club's own) and each voucher keeps who agreed, when, to which wording (`v.ok {on, by, rel, age}`; shown on the
  voucher as "Terms and consent"; "not yet" warns on a booked flight and on "Yes, it flew"). **Under 18:** a parent or guardian block
  replaces the emergency contact (name, parent / legal guardian, email, mobile) and the agreements read "For Emma: …"; **under the
  flight's youngest age:** no date online, ring the club. A dated purchase ("for me") ends with "One thing left before you fly" → the
  same details step. "Email me a link for later" and "Ask the club to call me" are steps of the claim page; a call request is the state
  `call` ("Wants a call", in "Needs you", buttons Book a date / I have rung). Roles in the mockups: `CZ.ROLES.admin` = "Admin staff".
- **Decided the same day, round 2:** Setup = Admin staff + Ops staff + super admins (super admins alone connect card payments). **The
  address is toaviate.com/voucher**: the main website forwards it to the app, the QR holds toaviate.com/voucher/CODE, and the code is
  carried onto the claim page and into the account that is created (never typed twice). **An under-18's parent or guardian confirms FROM
  THEIR OWN EMAIL:** the young person's details step asks only the parent's name / relationship / email (not the young person's own) /
  mobile and ends "Over to Sarah"; the parent's email opens a page (4th page of voucher-customer.html, "The parent confirms": who, when,
  where, the weight tick and the three agreements "For Emma: …", or "I don't agree"); nothing is asked of the club until they confirm.
  On the staff side that voucher reads "Waiting for a parent" (`v.wait`, "Send it again"). **At the desk it is a paper form for now:**
  "Print the form" + "The paper form is signed" on the voucher (`v.ok.paper`); book-out is not blocked; later an iPad or the QR scanned
  on their own phone. **ToAviate's three default wordings are written**: `VW.WORDING` in voucher-world.js (headed clauses), read in the
  customer's dialogs and in Setup → Rules → "What people agree to" (keep ToAviate's or write your own). ⚠️ They are plain-English DRAFTS:
  a solicitor and an aviation insurer must read them before any club relies on them (the setup mockup's last note lists what to check);
  the 48 hours / 30 days / 14 days in them come from the club's rules at build.
- **At the desk (owner, 16 Nov: "lets design the iPad + QR code options"; drawn in vouchers.html, page "At the desk"):** a voucher with
  no agreement has ONE button, "Get it signed at the desk" (also "Sign at the desk" on a booked flight's next step) → a dialog with three
  ways asking the same things. **On this iPad:** "Hand it over" turns the screen into only that voucher's form (`vKiosk`, `S.kiosk`,
  `.vch-kiosk*`; no menu, a quiet "Staff" lock): details, emergency contact, the shared `VW.agreeBlock` (weight + three agreements, each
  readable) and a finger signature (`.vch-sig`; the app has `<sig-pad>`); under 18 = a parent who is THERE fills in and signs (no email);
  too young = "hand this back"; ends "Thank you, hand this back to the desk"; staff unlock with password or passkey (unlocking early saves
  nothing). Build = a page opened by a one-time desk link with the staff session locked behind it (step-up to unlock). **On their own
  phone:** a QR on the staff screen (`.vch-deskqr`), the dialog updates by itself when they finish; the phone lands on the claim page's
  "booked already: one thing left" entry (voucher-customer.html, code setting "Booked, at the desk", `K.desk`), ticks only, ends "Tell the
  desk you have finished". **On paper:** print the form, "It is signed". The voucher records the way (`v.ok.desk: 'ipad' | 'phone'`,
  `v.ok.paper`). The agreement pieces are shared in voucher-world.js: `VW.AGREE`, `VW.ageOf`, `VW.agreeBlock(M, pre, v, f, forWho, e)`
  (the page defines `<pre>Ok`, `<pre>Ag`, `cRead`, `cAgree`, `close`), `VW.readDlg(key, agreeBtn)`. A time is held 24 hours while a parent
  confirms (decided).
- **Signature everywhere (owner, 16 Nov):** after the three ticks, on the online claim, the parent's page, a phone at the desk and the
  iPad: `VW.signBlock(M, pre, e)` + `VW.signed(M)` + `VW.signActs(pre, getM)` (merged into a page's actions with `Object.assign`); drawn
  with a finger or the mouse, or "type my name instead" (`M.sig / sigType / sigName`, box id `#vsig`). A parent who is AT the desk fills in
  and signs on the iPad (decided); the email to confirm is for a parent who is not there. Getting back into the office after the iPad is
  handed back = the staff member's own passkey or password ("Back to the office": it is still their login underneath); no desk PIN.
- **The desk code is ONE one-time QR** (owner, 16 Nov, later the same day; this replaces "on their own phone" above): the desk dialog
  opens straight on "Scan a code": one QR on the office screen for the club's iPad OR the person's own phone, **good for 15 minutes,
  single use** (a random token, not the voucher code), "Make a new code"; states `X.qs` wait → open ("Scanned at 14:02", dead for
  anyone else) → done, or old ("This code has run out"). It opens the FORM itself with nothing to type (claim page, setting "The voucher
  is" = "Scanned at the desk" → `K.desk`, step `you` with a "booked for today" banner; "A desk code that ran out" → step `deskold`).
  Under 18 on that page = the parent who is there fills in and signs (`#vcu-guard-here`, no email). "Hand over this screen" (the locked
  kiosk) stays as the second way, for staff working on the iPad themselves; paper is third. **Scanning never asks for a code:** the
  printed voucher's QR opens the voucher itself (claim setting "They arrive by": scanning → step `yours`; typing the address → the
  code screen; a scanned voucher that is used / expired / unknown lands on the code screen with its reason).
  `voucher-certificates.html` = the four certificate looks side by side at full size (a gallery for review, not an app page).
- **The certificate looks real (owner, 16 Nov):** The Pilot Centre's own logo (`mockups/manage-club/img/club-logo-tpc.jpg`, copied from
  the club's uploaded invoice logo `backend/api/clb_lgo/…lgo` with the white margin trimmed; `clubs.logo` is NULL for club 3, only
  `invoice_logo` is set), ToAviate's real logo (`img/toaviate-logo.png` = `frontend/images/main_logo.png`; turned white on the Night
  look), and TWO REAL TRACKS (`TRACKS` in voucher-world.js: fox_flight_data_files 2936, a local flight from Denham, and 2892, Denham to
  Turweston; each reduced from ~300 positions to ~30 and smoothed; the outline only). `look.name` (default off) writes the club's name
  beside a logo that does not already say it; the certificate's default colour is the club's red (`CLUB.red`). **The logbook strip is ONE
  line of ten cells:** Date · Aircraft · Registration · From · To · Brakes off · Brakes on · Time · Captain · Ldg — no airfield code, no
  "UTC" per cell ("Times are UTC" once in the foot), nothing wraps (names ellipsis). Brakes times are to the nearest 5 minutes.
- **A voucher's length is BRAKES OFF TO BRAKES ON** (owner, 16 Nov): Setup's field is "The flight · brakes off to brakes on" and the
  customer wording says "minutes in the aircraft" (it said "in the air"). **`voucher-book-in.html` (new; the instructor's book-in for a
  voucher flight, drawn on the built v2 page with `frontend/css/v2/bookin.css`, own styles `vbi-`):** the Times card gets a voucher block;
  when the flight is within **10 minutes** of the voucher's length either way (65 or 70 on a 60, 35 on a 40) the instructor can "Round
  it to the voucher's N minutes": offered ALREADY CHOSEN and ONLY on a voucher flight ("Keep" records as flown; no other flight is
  ever rounded); brakes on moves; the brakes times before rounding are kept with who rounded them. **THE RULE (owner, 16 Nov): rounded
  times are BRAKES TO BRAKES and count for everything that uses brakes to brakes (the person's record, the certificate, the instructor's
  hours, the charge). They NEVER override the AIRBORNE time (take-off to landing), which stays the tracker's own and is what the journey
  log, the engine / propeller / airframe logbooks and the maintenance checks use; no tracker on the flight → the times entered.** The
  Times card shows the four times and the two totals apart, each with what uses it. A flight well over the voucher is recorded as flown
  and NOTHING is charged automatically: the club's admin / ops / super admins decide on the day (a manual invoice for a custom item).
  Booking in marks the voucher flown and makes the certificate with the brakes-to-brakes times. Scenarios: 65 on 60 · 70 on 60 · 35 on
  40 · exactly 60 · 85 on 60 · no tracker · not a voucher flight. Walk: scratchpad `mc/vbi_walk.js` (17).
- **The signed paper form can be attached** (owner, 16 Nov): in the desk dialog's "On paper" way, or later from the voucher ("Add the
  signed form"): a photo taken with the device or a scanned file (`scanDrop`, `.vch-scan`, `v.ok.file`); kept on the voucher AND in the
  person's documents; "See the signed form" opens it full screen (use the app's document viewer). Ops, Admin staff, managers, super admins.
- **The flight certificate** (owner, 16 Nov; drawn, not built): `VW.cert(c, look)` in voucher-world.js, styles `vcf-` (A4 landscape, every
  size in cqw). ONE markup, FOUR looks by CSS: `modern` (the track in a tinted panel), `classic` (cream, fine double border, serif, the
  track as a watermark), `night` (dark, the track glowing), `sky` (a band of sky across the top). On it: the club's logo + name,
  "Certificate of flight", the person's name, one sentence (aircraft type + registration, from / to BY NAME, the instructor, the date), an
  optional line from the club, the logbook strip (date · aircraft · from · to · brakes off · brakes on · time · captain · landings; the
  airfield code small beside the name), the instructor's name as a signature, and "Powered by ToAviate" very small bottom-right. The track
  is drawn when one is on file (`c.track`), a compass when not. `VW.certData(v, f)` reads the flight as booked in (`v.fx {off, on, from,
  to, ldg, track}`); a flight marked flown by hand has no `fx`, so the logbook strip is left out. **Setup → "The certificate"** (6th tab,
  `vCert`): on / off, choose a look (four true miniatures), colour, switches (track · logbook details · signature), the club's line, how
  they get it; preview for a local flight / another airfield / no track. **Ops:** a flown voucher has "The certificate" (card + dialog:
  print, email again). **The student:** voucher-customer.html page "After the flight" (the email that evening; in their account the
  certificate with Download / Print / Share, the logbook details again as plain text readable on a phone, "Replay the flight on a map",
  and "Learning to fly"); settings switch the look and the track. **Decided (owner, 16 Nov):** WHO GETS ONE = voucher flights AND a
  student's first flight on a chosen ab-initio course (PPL, LAPL to start: two switches + course chips, `look.on / first / courses`;
  `c.course` changes the sentence to "flew the first lesson of the PPL(A) course…"); **times are UTC, always** (`fx.off / on` are UTC;
  "UTC" small beside each time); the wording is a plain **"For your logbook"** (no claim about what the flight counts towards); THE
  SIGNATURE = the instructor's own when they have saved one in the Instructor Dashboard (`c.sig`, `.vcf__sigimg`), else their name in a
  handwriting letter. Not drawn yet: Instructor Dashboard → "My signature" (draw once with the signature pad), and where a student finds
  a first-course-flight certificate (My Account → Training, on that flight).
  Walks: scratchpad `mc/vch_walk.js` (37) + `mc/vch_walk2.js` (26) + `mc/desk_walk.js` (38) + `mc/cert_walk.js` (47),
  `mc/vst_walk.js` (19), `mc/vcu_walk.js` (89; run it alone, it takes about two minutes).

**schedule-display.html is APPROVED (owner, 17 Nov 2026), not built yet** (usual terms: as drawn, open decisions take what is drawn, built with its "Build with this page" list only when the owner says so): the club-house TV's settings page (built 11 Nov from
`../mockups/schedule-display/settings.html`, see "Schedule display (clubhouse TV) v2" below) redrawn INSIDE the Manage Club set. Every
option, value and default is the built one (15 keys incl. `day_switch`, `badge`); only the frame changes. `css/club-display.css` keeps
the built prefix `sdx-` (→ `frontend/css/v2/club-display.css`). **Owner's decisions (17 Nov): ONE SCROLLING PAGE, not tabs; Ops staff +
Admin staff + club super admins do everything on it (the planned roles; managers + super admins until they exist); counting the screens
that use the link is not needed.** `MC.bar` (area Ops, Back right; row 2 = "On this page" links `.sdx-jump` that scroll to Layout ·
Rows · Bookings · The day · Extras · TVs, + actions "Open full screen" / "Return to default", which keep their words on phones via
`.sdx-act`; row 3 = `MC.needs`: no TV paired · a TV waiting after its square was scanned · Club logo chosen with none uploaded, else
"The TV link is on, showing today / pinned to …"), `CZ.who`, two columns (the cards left, sticky side right: Preview + "On the TV
now"). What is not saved = the shared `.mc-delta` box in the preview card, each change before → after (six, then "and N more"),
Discard / Save there on a computer and in the phone action bar (which gains an eye button back up to the preview). "Return to default"
and "Turn off the link" are DIALOGS (`.mc-delta` of every option before → after; `.mc-effects` of what happens to every TV). "On the
TV now" (the `show_date` pin) is its own card: acts at once, quotes the SAVED rule with "Change the rule" (scrolls to it), and Return
to default no longer un-pins. "Aircraft on bookings" = five `.ta-opt.sdx-regopt` rows (the sample booking in a fixed first column, so
they compare); "Moving on to tomorrow" = three `.ta-opt` rows with a sentence each. Arriving from the TV's QR (`?pair_tv=`, scenario
"Scanned the TV's square") = a card ABOVE the two columns with the code and ONE button, then "TV paired". The preview is
`../schedule-display/tv.html?frame=tv…` and is drawn even with no link (build: a preview read for a signed-in manager). **Found in
the running app while mapping:** on phones the preview is squeezed to a sliver (a classic rule gives the 1920px iframe `max-width:
100%` = 290px before the scale; fix = `max-width: none` on `.sdx-tv__screen iframe`); the page bar's h2 has the classic 20px bottom
margin (title floats above its icon); the page sits under the Ops hub's three rows with two Back controls; 3- and 4-option segments
wrap (the built template sets no `--seg-n`); the TV's pairing screen says "Manage Club → Aircraft → Schedule display". Walk: scratchpad
`tv/walk.js` (86); helpers `tv/env.sh` (CHROME, NODE, NODE_PATH), `tv/mint.py q "<SQL>"` | `mint <user> <UA>` (reads the local DB
settings itself, prints no secret), `tv/live.js` (screenshots of the live settings / TV / pairing pages with a minted session).

**Packages (17 Nov 2026, owner's decisions drawn; the MEMBER's page `my-account/packages.html` APPROVED by the owner on 18 Nov 2026,
the office page `manage-club/packages.html` not yet named as approved; nothing built): TWO linked mockups, "hours bought ahead, to be
flown within a set time".** `manage-club/packages.html` (the office) + `my-account/packages.html` (the member; a NEW page), sharing
`manage-club/package-world.js` (`PW.*`) and `manage-club/css/club-packages.css` (`pkg-`); both on the Manage Club index under "Packages".
- **Today (mapped; as far as the local DB and the July production dump show, NO package has ever been sold):** `packages` (title,
  description, url, price, `difference` = what a dual hour is worth above a solo hour, `validity` in DAYS with no unit on the form,
  hours_dual, hours_solo, `available` which nothing reads) + `package_planes` (specific aircraft only); a member's copy is
  `member_packages` (remaining dual / solo, NO expiry column) + `package_tracking` (uses; its time is never saved). Sold ONLY by an
  admin in the Shop (`payments/custom` → `complete_custom`). Used at book-in: the PAYER's packages that list the aircraft, oldest
  first, dual when the sheet has an instructor else solo, in the aircraft's billable units; a fully covered flight has no tuition;
  landings are always charged. Screens: `dashboard.manage_club.package` (+ add / edit), the member page's cards + "Manage" (split
  dual ↔ solo, refund to credit), "Flying packages" on v2 Invoices, the book-in package line.
- **THE OWNER'S RULES (17 Nov 2026):** (1) hours not flown by the use-by date are LOST unless an admin gives more time (before the
  date or after it) or converts what is left: no per-package "credit at the end" setting, and nothing for the office to "close";
  (2) sold AT THE DESK only: members see the offers with "ask at the desk"; (3) paid by DIRECT DEBIT, a package can be flown on only
  AFTER THE MONEY HAS CLEARED, and that must be obvious (said on the payment choice, under it, on the package, in its status, at the
  top of the member's page); the payment can be switched to a card for immediate use; (4) when two fit a flight the one that RUNS OUT
  FIRST is used; (5) it can't be passed to someone else; a REFUND is at a rate agreed with an admin: it starts as the price paid LESS
  THE HOURS FLOWN AT THE FULL ORDINARY PRICES (aircraft, + instructor for dual), the amount is editable, and it goes back as account
  credit or as money; (6) "EVERY Cessna 152 / 172 / PA28" as well as single aircraft (a type takes in aircraft added later);
  (7) a package pays for the aircraft, and the instructor on dual hours, nothing else; (8) WHOEVER SELLS OR GIVES ONE IS PROMPTED,
  managers and super admins included: a tick "Bob knows it must be flown by 6 Nov 2027" before the sale goes through; (9) Packages is
  its own page.
- **AND (18 Nov 2026):** a direct debit has CLEARED when GoCardless has collected the payment in full (the collection succeeded):
  that unlocks the hours by itself; the pages give the usual day ("usually about Thu 12 Nov") but wait for the confirmation. A
  SUPERVISED SOLO IS DUAL: it uses the same hours as a lesson, so the two kinds are named **Instruction** (lessons + supervised solo,
  instructor included; data key `dual`) and **Self-fly hire** (a pilot on their own licence; key `solo`), never "with an instructor /
  on your own" (a student sent solo IS on their own). WHEN A FLIGHT IS CORRECTED the package follows by itself: the hours the flight
  took go back, the corrected hours come off (10:00–11:00 → 10:05–10:55 = 1:00 back, 0:50 off), and anything beyond what the package
  has left is invoiced at the standard prices: no correcting by hand (history entry `edit`, "A flight was corrected: 1:00 given back,
  0:50 taken"). ROLES for now: Ops staff, Admin staff and club super admins do everything on members' packages (sell, give, more
  time, move, refund); only Admin staff and super admins add / change / delete a package (`ROLES`, `canEdit(ctx)`; the viewer's
  "Signed in as → Ops staff" hides Add / Edit and turns the form's page into the list with a note). More time is asked for at the desk.
- **`PW`:** `offers(kind)` (`types` + `regs`; `PW.regsOf`, `acChips`, `acWords`, `TYPES`, `ofType`), `held(kind, offs)` (remaining
  hours are DERIVED from each package's flights, `PW.left`), `byHour(p)` (the same hours from the price list; a range when the
  aircraft differ), `worth(p)` (INSIDE the package: solo = (price − dual × diff) ÷ all hours, dual = solo + diff; used only to move
  hours and for "still to fly £"), `flown(h)` / `back(h)` (a REFUND: flights at full prices; price − that, never below 0),
  `usable(h)`, `status(h)` = ONE status + a group (needs | wait | soon | live | ran | done: Payment failed · On hold: waiting for
  the money · Runs out in N days · Ran out N days ago · In use · Not started · All flown · Refunded · Converted to credit · Sale
  cancelled), and the shared drawings `PW.ring`, `PW.pass(h, o)` (ring, the two pots "With an instructor" / "On your own", the
  on-hold line `.pkg-hold`, the clock bought → today → use by), `PW.offer(p, o)`, `PW.history(h, staff)`, `PW.runway` + `PW.fly`.
- **The office** (pages Packages · One package · Members' packages · One member's package · Selling one): `MC.bar` (area Admin; two
  tabs; "How packages work" + "Add a package", or "Give one" + "Sell a package"), "Needs you" (a failed direct debit · runs out within
  14 days), four tiles (Still to fly in hours and £, counting only PAID packages · Running out in 30 days · Sold in the last year ·
  Ran out unflown "the hours are lost"). The form: name / picture · hours by stepper · "Flown on" = a button per TYPE then per
  aircraft (an aircraft covered by its type is shown ticked and locked) · price with the "flown by the hour" sum and the saving (or a
  warning that it costs MORE) · how long it lasts (3 / 6 / 12 / 24 months / never) with the three fixed consequences · On sale; beside
  it "What a member sees" and a save box (changes stacked before → after + "the N already held keep their hours, price and use-by
  date"). **Sell a package** = ONE dialog (member search, package, what they get + the date, Paid by card machine | direct debit |
  cash or transfer, the tick) → runway → the new row, open. A held package opens in place: notes for failed (Take a card now · Ask the
  bank again · Cancel the sale) / on hold (Take a card instead) / ran out (lost unless you act); actions Refund (or "Convert what is
  left" when it ran out: the working, an editable amount with "Put it back", credit | money, a reason) · Move hours · Give more time.
  "Give one" = free, with a reason and the same tick.
- **The member** (pages My packages · One package · What the club offers): on hold / running out / ran out is said FIRST in words;
  a pass per package (a button → every flight it paid for + "the rules of this package"); the offers with "Ask at the desk";
  "Pay by card instead, and fly on it today" for a direct-debit package (dialog → runway → unlocked).
- **Found (read in code, not run):** a package paid by DIRECT DEBIT is never granted (the grant needs status `paid`); the use-by date
  is display only and moves when the package is edited; hours are never given back (flight edit, cancel claim, void); a solo package
  never closes at 0 and hours can go negative; the classic book-in can spend one on an aircraft it does not list; a maintenance flight
  uses hours; "move hours" probably fails once any are used; Delete on the list calls a function that does not exist; any club member
  can read another member's packages; Packages is in the hub menu twice.
- **Still to decide (in the notes):** whether the reminders can be switched off · what today's club managers may do until the roles
  exist (drawn: everything) · whether "Pay by card instead" is offered to the member themselves (drawn: yes).
- ⚠️ Twice in this mockup an ERROR message replaced the hint that held the way out (the aircraft shortcut, "Put it back"): keep the
  recovery link outside the error / hint switch.
- Walk: scratchpad `pkg/walk.js` (199, both files, both widths, incl. the Ops view, a corrected flight and a supervised solo in a history: the sums, types, a saved edit leaving a held package untouched,
  selling by card and by direct debit, on hold → card, a failed debit cancelled, more time, convert / refund as money and as credit,
  moving hours, giving; the member's on-hold package paid by card).

**club-documents.html is APPROVED (owner, 19 Nov 2026), not built yet** (usual terms: as drawn on that day, with the shared pickers of the uniformity pass; the open decisions in its notes take what is drawn;
built with its "Build with this page" list only when the owner says so): Manage Club → Ops → Documents → Club documents (today: a
table + separate add / edit pages, `ClubDocumentsController`, `club_documents` = title, description, ONE file). One file, `css/club-documents.css`
(`cdo-`), listed in its own section of the index. A SHELF: sections the club names (name + icon, ordered; "Other documents" / "All
documents" for what has none), a **cover** per document (`cover(d, n)`: a sheet of paper drawn in CSS at 168 × 224 and scaled by `--n`,
coloured by file type, a different inside for manual / form / card / sheet / map / photo / video), ONE status each (`st()`: Hidden ·
Review due · New version · New) beside who can see it. Rows open in place: facts, "Opened by 141 of 304" (a count, no names; signatures
= Safety → Documents, said on the page), **Who can see it** as a 4-way segment that SAVES AT ONCE (`AUD`: everyone · members who fly =
not passenger-only · instructors and staff · hidden), versions, Open / Copy a link / Remove / Edit details / Replace the file. Dialogs:
**Add documents** (several files; titles from file names via `titleOf`; one section + one audience for the batch; a real file input and
the WHOLE PAGE as a drop target, `.cdo-dropall`), **Replace the file** (before → after, optional "what changed", optional email; the old
file kept as a version; the same dialog adds / replaces the three TERMS, drawn as the page's first section), **Edit details** (title,
description, section, "Check it again on"), a section (new / rename / remove → its documents go to Other documents), **See it as** (a
member · a passenger · an instructor: the member's own page in a phone, an `<iframe>` of the SAME file `?frame=phone&page=member` handed
the current shelf through `set.snap`, + "Not shown to them"). **Arrange** = the fleet page's drag (pointer events) + arrows + a
`<select>` per row to change section; sections have arrows. **Removed** tab: put back (returns HIDDEN) / delete for good (super admins).
Page 5 `member` = My Account → Club documents (the built v2 page, drawn with the app's own `css/v2/documents.css`) with the one new
thing, section headings `.cdo-msec`. The runway flies while files go up: `fly(ctx, n, done)` ticks the steps in the DOM WITHOUT a
redraw (a redraw sends the aeroplane back to the threshold). Scenarios: a working shelf · nothing waiting · the day it goes live (no
sections, no dates: "Date not recorded", "Not counted yet") · a new club; settings: role, who the member's page is seen by, loaded /
loading (grey rows + `.ta-runway-float`) / not loading. **Found** (read, not tried in a browser): a file can never be replaced (PUT =
title + description only); a passenger-only member reads every document (`can_read_club` = `isClubMember`); every local row's
`created_at` is 0000-00-00; deleted rows go to `archived_club_documents` (9 locally) with no screen and no who / when; no ORDER BY; the
form's BACK goes to My Account; classic downloads are saved under the stored random name; the edit URL is `/documents/documents/:id`.
**Owner's decisions (17 Nov 2026, drawn; the page itself not yet approved):** new documents start as "Everyone"; the three terms are
managed HERE (Settings links here); replacing terms asks nobody to agree again but EVERY MEMBER IS TOLD ON THEIR ACCOUNT (a notice on My
Account and on the terms in their list until opened: `terms.told`, "Members told" pill); opens are shown WITH NAMES (`folk(d, x)`, the
"who" dialog: Opened · Not opened, a name search) and a club document can go on Safety's **"To acknowledge"** list: the switch
"Members confirm they have read it" (`x.ack {due, asked, done}`; turning it ON asks first with a date, OFF saves at once) → Confirmed ·
Opened, not confirmed · Not opened by name, "Remind the 33 who haven't", overdue ones under "Needs you", a replaced file asks everyone
again. Build = `sms_acknowledgements` is already generic (`entity_type` + `entity_id` + user ids + `due_date` + `signature_name`), so a
club document is one more entity type; `pending_for_user` must learn its title and link. The replace email is off unless switched on;
Remove keeps the file in the system (the Removed tab, "like a hide") and only a club super admin deletes it altogether; managed by Ops
staff, Admin staff, managers and super admins. Walk: scratchpad `docs/walk.js` (229: both widths; every dialog, drag, a real file
through the file input and a simulated drop, the "see it as" views read inside the nested frame, names / confirming / the terms
notice); `docs/look.js <name> <frame> <page> <scen> <theme> [steps]` = one screenshot.

**Airfield: ALL THREE mockups APPROVED (owner, 19 Nov 2026; airfield.html, airfield-public.html, my-account/book-out-airfields.html),
not built yet (usual terms, as drawn on that day: the pilot form's aircraft and where-to, the tower board's "Add a movement"
registration and the "Change home airfield" dialog use the shared pickers): THREE linked mockups for today's "Airfield Bookout System" + "AirfieldHub (PPR)".**
The question they answer: does the airfield know about my flights? for BOTH ends of a flight. Words: **tower board** + **pilot form** =
today's Airfield Bookout (`airfield_bookouts`, per AIRFIELD, lines worked New → Copied → Confirmed); **AirfieldHub** = the ToAviate-owned
tower / PPR platform (a book-out sends a departure to the origin and a PPR to the destination, `afh_flights`; answers come back by webhook).
Shared: `airfield-world.js` (`AW.*`: `FIELDS` with `hub / brief / asks / tel / nm`, `lines()` = the board's day, `flights()` = the club's
flights with both ends, `LINE_ST`, `PPR`, `state(f)` = ONE status per flight (grp needs | wait | ok | done), `route({from, to, home, away,
fly})`, `routeWords`, `qr`), `css/club-airfield.css` (`arf-`: the route, the three-stop flow `.arf-flow / .arf-node / .arf-link`, flight
rows `.arf-fl` that open to `.arf-ends` + `.arf-log`, `.arf-scr`, `.arf-steps`, `.arf-poster`), `css/airfield-public.css` (`apf-` pilot
form, `atb-` tower board with its own dark tokens `--tb-*`).
- **Owner's review, round 1 (17 Nov 2026):** (1) **PPR at the destination is, and stays, the captain's responsibility**; where it can be
  filed through AirfieldHub, good, but the office is not to be burdened with following it. So in airfield.html a movement's ONE status
  is what OUR OWN airfield has done with it (`homeSt`): home tower on ToAviate's board → Sent to the tower → With the tower → Confirmed by
  the tower (when the tower marks it there); home airfield on AirfieldHub → Sent to Denham → OK at Denham. No "Needs you" for PPR, no
  destination status, no PPR list on the AirfieldHub page (a note says why). **PPR tracking for the office is a LATER stage**, kept in the
  mockup behind the setting "PPR at the destination → Later" (`LATER`, set per render with `TOWER` from the setting "Your home tower works
  from"). The pilot's own page (book-out-airfields.html) is unchanged. (2) **The pilot form's list is a TABLE, as today**: Reg · Type · PIC
  · Outbound to · Inbound from · POB · Time (`table()`, `.apf-table`; LOCAL / CCTS / the code + small name), "Add a new book-out" UNDER it,
  then "Change or cancel an existing book-out"; ≤ 700px the same seven facts stack per row (`.apf-rows`) and the button is sticky at the
  bottom (`.apf-under`).
- **`airfield.html` = Manage Club → Ops → Airfield** (one unit, `MC.bar`, three tabs; phone tab label "Tower" via ta-desk-only /
  ta-phone-only). **Today**: "How a book-out travels" (your club → your tower → AirfieldHub, live dots, moving dashes; the two nodes are
  buttons) + "Today's flights" (chips All · Needs you · Waiting · Fine; a row = off time · aircraft + who · the route · one status; opens
  to both ends + the log; "Send it again" on a PPR that never got there; refused shows the airfield's words). **Tower board and pilot
  form**: home airfield (Change = a dialog with search + `.mc-effects`; says which other clubs share it), the pilot form (link, Copy, Open,
  the square to scan, "Print a poster", what a pilot sees first), the tower's screens (a NAMED link per position, "Open now / last open",
  Turn off = dialog), the airfield's two rules as switches that save at once. **AirfieldHub**: ONE switch (off asks first), "Getting
  connected" in four steps, "Where it works" with a search, "PPRs" (the same rows). Scenarios: working · AirfieldHub off · nothing set up.
  "Environment" and the five "rollout stages" are NOT on the club's page (drawn: ToAviate staff's; only 0 vs ≥ 1 does anything today).
- **`airfield-public.html` = the two public pages** (app menu hidden, full-bleed; body class `atb-body` for the board). Pilot form
  `/bookout/:icao`: today's list → "Book out" → four numbered questions (aircraft with based-aircraft chips · captain's surname · the
  flight as four tiles local / circuits / to another airfield / arriving here + where + "coming back today" · people on board + a note)
  → the tick + the code → "Change or cancel mine" (code → the movement → Change it / Cancel it with a reason). Tower board
  `/bookout-display/:token`: New first, then Copied, Confirmed, Cancelled; the four counts are filters; one main button per line (Copy →
  Confirm); the student solo indented under its flight; "Add a movement" panel (a tower line starts as Copied); day arrows + "A past
  day"; the bell; cards under 1,100px. Scenarios: normal · a movement arrives (slides in after 2 s) · nothing yet · connection lost.
  Settings = the airfield's three rules.
- **`../my-account/book-out-airfields.html` = the pilot's side.** Booking out: under the route, "When you book out" = one line per
  airfield (home tower always; destination on AirfieldHub → arrival time stepper, what it can arrange as ticks, the briefing tick REQUIRED
  before a PPR is sent; not on it → "Arrange PPR yourself" + number; check failed → warning that claims neither way). Booked out: "The
  airfields" = two large ends + the log; the answer arrives live (waiting ring → approved pop, or refused with the airfield's words and
  Fly somewhere else · Ring them · Not flying; never got there → Try again).
- ⚠️ **Motion in kit mockups:** every action redraws the page, so an entrance animation on a plain class replays on every keystroke.
  Gate it with a one-render flag (`S.enter`, `S.anim`, `S.justOpen`, `S.flash`, cleared in a `setTimeout(…, 0)` at the end of render) and
  a modifier class (`apf-col--in`, `arf-fl__body--in`, `atb-add--in`, `apr-know--in`). All motion is off under prefers-reduced-motion.
- **Found while mapping (in the notes; none fixed). Seen in the running app:** the board's date box prints a raw date in quotes and
  loads nothing (arrows work); on a phone the board is a table cut off sideways. **Read in code:** the pilot's AirfieldHub check never
  matches (`airfieldHubService.js` reads `af.icao || af.code`, the API sends `icao_code`) so every pilot is told "arrange directly"; the
  PPR answer never reaches the pilot; the public `/today` list returns every row's `edit_code` (`SELECT *`); edit-by-code opens an empty
  form (the model nests under `bookout`, the controller reads the top level); a club can set ANY airfield as home and then change its
  shared rules / mint a token; a refused PPR cancels the home tower's departure line; the arrival leg carries the departure time;
  `pilot_briefing_accepted` is hard-coded true; edits are never sent on (`queue_patch` has no caller); a dead outbox row leaves the
  flight "Pending" for ever; club page "Last synced" / Airfield column read fields the API never sends; member lines store the two
  places the wrong way round; old `airfieldhub.model.php` has hard-coded access details in comments and calls a function PHP lacks.
- Decisions in the notes: environment + stage off the club's page · who (drawn: Ops + Admin staff + super admins) · whose rules when
  clubs share an airfield · confirming a change of home · book out before the PPR answer (drawn: yes, as today) · the briefing tick ·
  what the public list shows (drawn: surnames) · New first on the board · "Arriving here" on the form · the tower's sound.
- Walk: scratchpad `af/walk.js` (143, all three files; ~3 min, run alone); live screenshots `af/live.js`, `af/live2.js`, `af/live3.js`
  (public form on `/bookout/EGLD`, board token id 1 of `airfield_bookout_tokens`; every write blocked by route).

**A usual fuel burn PER AIRCRAFT (owner, 18 Nov 2026: "per aircraft, as two aircraft of the same type COULD have different fuel
burns"; added to the approved aircraft.html, nothing built):** One aircraft → Details → a "Fuel" card: usual fuel burn (US gallons an
hour) + usable fuel with full tanks → "Full tanks last about 4:05, no reserve taken off"; refuses anything outside 1–60; the type's
usual figure (`FL.TYPE_BURN`) is only a "Start from 6.0" shortcut, never used for a sum. In `fleet-core.js`: `fuel_burn` /
`fuel_usable` per aircraft (G-BXTP has none, to show "not entered"), `FL.burnOf(p)`, `FL.endur(p, gal)`. Its ONE use: the office's
Today page estimates endurance (fuel at the pre-flight check ÷ this aircraft's burn) when the pilot left it blank at book-out; never
for charging. Build: `club_planes.tacho_hour_fuel` / `fuel_capacity` / `endurance` exist, are set on none of the 39 local aircraft and
are read by nothing; use or replace them, in US gallons (the check dialog's unit). Check: scratchpad `round4/lead/fuel.js` (18).

**The uniformity pass (owner, 19 Nov 2026: "check all the aircraft selection to include smart drop-downs … make sure all the
components and css for the manage club are uniformed and in line with the v2 designs"; every Manage Club mockup, the other session's
five included; nothing built, no design decision changed):** ONE shared layer, drawn on `../mockups/manage-club/components.html`
(on the index as "Shared pieces of Manage Club"). **Aircraft are chosen with `MCAc.pick` (`ac-pick.js`)** = picker B (`.ta-combo`)
with aircraft rows: opens only when asked, the fleet grouped by type, "mtj" / "gbmtj" / "152" / "pa28" narrow it, ↑ ↓ Enter Esc,
full screen on phones; options `list [{reg, type, model, c, sub, r, off}]` (`off` = shown grey with the reason, not selectable),
`none` ("All aircraft": a list filter), `multi` (+ chips), `types` ("Every Cessna 152" = `type:C152`; `later: false` = today's
aircraft only), `typeNames`, `all`, `recent`, `bar`, `wide`, `error`, `disabled`, and `free` (a registration NOT on the list can be
typed and used: "Use G-ABCD"; Tab / a click away keeps it). The value reaches the page through a hidden `data-change` input.
Where it went: flights (list filter, the phone's sheet, Add a flight), packages "Flown on" (`multi + types`), voucher-setup "Aircraft
that can fly it", trackers (Tell ToAviate ×2, the staff fit / move dialog), training (import row, Move records), bs-sync ("Match it"),
airfield-public (pilot form question 1 and the tower board's "Add a movement", both `free`). No chooser existed in aircraft,
maintenance, instructors, memberships, members, invoices-payments, accounting, statistics, lubricant-receipts, booked-out, airfield,
settings, home, safety (its generic form has a field type `ac`, unused), courses (TYPES only), schedule-display, club-documents:
a list where each aircraft is a ROW is not a chooser. **`world.js` now holds one copy of each small piece:** `MC.runway(text, steps,
{full, step, bar})` / `MC.fly(ctx, n, done, scope)` / `MC.float`, `MC.skel`, `MC.tiles(items, 'mc-tiles--3|4|5' [+ ' mc-tiles--lead'
= a page's headline row, large on paper])`, `MC.steps`, `MC.delta(rows, title | false, 'stack')`, `MC.effects`, `MC.empty`,
`MC.view` (the compact Chart | Table switch, `.mc-view`), `MC.roles(keys, default, note)` + `MC.person(ctx)` over `MC.PEOPLE`
(super Jo Marsh · admin Ellie Novak · ops Mia Laurent · accounts Ruth Adeyemi · manager Dan Whitfield · instructor Kate Ellis ·
safety Kate Ellis · staff Hana Kimura; the key is `accounts`, never `accounting`; none is a sample MEMBER: Tom Okafor and Hana Sato
are). The per-mockup copies are GONE (`PW / BK / TW / ACX / SW / SU / STU / AW .runway` and `.fly`, local `ROLES`, own tiles,
skeletons, delta boxes); `PW.runway / fly` remain only for my-account/packages.html, which does not load world.js. `css/club.css`
gained `.mc-acp*`, `.mc-skelrow`, `.mc-tile--act / --on`, `.mc-tiles--N / --lead`, `.mc-view` and **`--mc-on`** (ink on a solid
colour or gradient; each stylesheet's `--xxx-on` points at it; proposed for ta-base as `--ta-on-fill`). Stylesheets: no literal
colours in rules any more (424 → 0; an own palette = ONE block of custom properties at the top of its section: the voucher / the
certificate / the widget `--vp-* --pic-* --vcf-* --tav-*`, the tower board `--tb-*`, document covers `--cdo-c-*`, safety bands
`--sfy-band-*`, home areas `--mch-*`, statistics chart colours `--stt-c-*`), no `body.night-mode` outside the two documented token
blocks (club.css zone, statistics chart colours), shadows / fonts on tokens, own keyframes only where ta-base has none. Lint:
scratchpad `uniform/lint.py [name] [-v]`; brief `uniform/BRIEF.md`; picker tests `uniform/acp_test.js` (98) + `free_test.js` (24).
**Walks moved** (the older paths no longer match the pages): scratchpad `uniform/fleet/walk.js` (168, aircraft + maintenance; +
`snap.js` / `snapdiff.py` = a text snapshot of every page, tab and dialog) · `uniform/people1/pkg_walk.js` (207) + `walk_im.js` (38,
instructors + memberships) · `uniform/people2/acc_walk.js <file> <out>` (86) + `mbr_walk.js` (75) · `uniform/money/walks/acc_walk.js
desktop|phone a|b` (284), `stt_walk.js desktop|phone` (104 each), `lub_walk.js` (66), `extra_walk.js` (60) · `uniform/vouchers/walks/*`
+ `acp_walk.js <file> <out>` (89) + `extra_walk.js` · `uniform/ops/walk_bko.js` (337), `walk_af.js` (192, about 3 min) ·
`uniform/ops2/trk_walk.js desktop|phone 1…6` (850), `trk_acp.js` (56), `tv_walk.js` (86), `docs_walk.js desktop|phone` (115 each) ·
`uniform/admin/walk/settings_walk.js`, `home_walk.js` (`FRAMES=desktop|phone`), `home_smoke.js`, `own_walk.js` (110) ·
`uniform/safety/walk.js <1..9>` (158) + `walk_ac.js` (36) · `uniform/flights/walk_flights.js desktop|phone` (70 / 72), `walk_shop.js`
(86) · `uniform/training/walk_training.js` (65), `walk_bs.js` (60), `walk_courses.js` (32). ⚠️ A walk that counts console errors
fails with no internet (the Font Awesome CDN): that is not the mockup. **Left for the owner:** a desk-recorded safety report can't
name an aircraft (a member's can); courses choose aircraft types with a select / chips / tiles; other long lists still on native
selects or chips (members, instructors, airfields, "which tracker", the chart of accounts); `MC.steps` has no second line or
per-step state (`acc-steps`, `vch-line`, `sfy-stages`, `trk-track--you` stay own); three pages draw the same undo strip / live dot /
row chevron under their own prefix.

**Pass 2, no old-fashioned drop-downs (owner, 19 Nov 2026: "make them super-smart search drop-downs, I dont think any dropdowns
should be the old fashioned manual select"):** NO Manage Club mockup has a native `<select>` any more (`grep "<select"` over
`manage-club/*.html *.js` finds only the picker's own comment), and no growing list is chosen from chips. `ac-pick.js` also defines
**`MCPick.pick`** = the SAME field, list and behaviour as `MCAc.pick`, fed with any list `[{ v, t, s, r, q, grp, off, c, av, ic,
lead, cs }]`: typing matches the name, the second line, `q`, and INITIALS ("ke" = Kate Ellis), accents and case ignored, several
words in any order; options `none`, `recent` (+ `recentLabel`), `free` (a value not on the list: the words under "Use “…”"),
`more` (a big set: "Showing 12 of 312…", the app searches the rest: `members/search`), `multi` + `all`, `clear`, `pin` (a row always
at the bottom: "Someone new"), `closedSub`, `searchSub: false`, `label` (aria), `noun`, `icon`, `bar` / `tight` / `wide`, `error`,
`disabled`; feeds `MCPick.people([...])` (an INSTRUCTOR = the coloured initials, anyone else the grey person: the app's visual rule),
`MCPick.airfields({...})` (name or code), `MCPick.times(from, to, step)` ("930" finds 09:30; `<ta-time>` at build),
`MCPick.simple([...])`; `MCPick.open(id)`. The picker lays its list over the window (fixed) whenever the field sits in something
that would cut it off (a dialog, a list or card with hidden overflow), under the field or above it, and keeps a wide list inside the
right edge; while open the field says "Type to search" and the chosen value is hidden. Drawn on components.html → "Choosing anything
else"; tests scratchpad `uniform/gen_test.js` (50). Brief: `uniform/BRIEF2.md`. LEFT as they are, on purpose: status filter chips;
2–5 fixed option rows / segments that ARE the question; switches, steppers, tabs, date stand-ins; chip grids where each chip is its
own on / off (courses "and also for"); the shop's "Who is it for?" member search and the home page's search (each already a smart
search with behaviour of its own); instructors' "Who teaches it" tick list (each tick saves at once; it is how the page is edited on
a phone); the period picker A (`.ta-pick`) on statistics / invoices. **Converted from cards or chips to the picker, for the owner to
judge (the old markup is in each agent's scratch `orig2/`):** vouchers "Sell" → which flight (rows keep the flight's picture, `lead`)
and "From another seller" → who sold it; members Invite + Change membership → the membership type (were option cards with the
price; a hint now says the price); accounting connect → "Which organisation". **Safety:** a report recorded at the desk can name an
aircraft (owner, 19 Nov; field type `ac` in `SU.openForm`; also `person` and `choose`). **Aircraft switcher (owner: "design this and
I can then re-approve it"; RE-APPROVED by the owner on 19 Nov 2026, so aircraft.html and maintenance.html stand approved WITH
it, the fleet-wide "Record a check" and the engineer pickers; not built):** `FL.switcher` (fleet-core.js) puts ‹ [aircraft picker] › beside Back in the
hero of One aircraft (aircraft.html) and One aircraft / Record a check / Logbook (maintenance.html): fleet order, each aircraft's
ONE status (+ what is left on the maintenance pages), same page and tab for the other aircraft (a logbook → the same logbook, else
airframe; Record a check → a fresh check), arrows stop at the ends, unsaved edits ask first (`.ta-confirm`), a half-recorded check
never moves its entries; viewer setting `hop` = "With the switcher (proposed)" | "As approved"; What's due has a fleet-wide "Record
a check" ("Which aircraft was checked?"). Navigation only: no backend. Not drawn: "Who maintains them → Change" for several
aircraft. Engineers ("Released by", "Signed off by", "Granted by") are `MCPick.people` of those on past checks + `free`; choosing a
known one fills an empty licence number (the agent's addition). `MC.runway`'s bar follows the app's rule ((step + 0.6) ÷ steps,
full on the last). **Walks (pass 2):** `uniform/fleet/walk2.js` (222) + `walk.js` (168) · `uniform/people1/pkg_walk.js` (223),
`walk_im.js` (63) · `uniform/people2/mbr_walk.js <file> <out>` (141), `acc_walk.js` (86) · `uniform/money/walks/extra_walk.js` (112),
`acc_walk.js` (284), `stt_walk.js` (104 each), `lub_walk.js` (66) · `uniform/vouchers/pick2_walk.js <dir> <out>` (55) + the pass-1
set · `uniform/ops/walk_af.js` (205), `walk_bko.js` (337) · `uniform/ops2/trk_walk.js` (850), `trk_acp.js` (92), `docs_walk.js
desktop|phone` (122 each), `tv_walk.js` (86) · `uniform/admin/walk/settings_walk.js` (`FRAMES=desktop|phone`, 165 each), `own_walk.js`
(172), `home_walk.js`, `home_smoke.js` · `uniform/safety/walk.js <1..9>` (158), `walk_pick.js <out>` (135) ·
`uniform/flights/walk_flights.js desktop|phone` (109 / 111), `walk_shop.js` (86) · `uniform/training/walk_training.js` (233),
`walk_bs.js` (130), `walk2_courses.js` (330), `walk_courses.js` (32). ⚠️ Driving a picker in Playwright: click
`.ta-combo__box[for="<id>"]` (the input of a field with a value can't be clicked until it is open), then `fill` + Enter.
`CHROME=…/uniform/lead/chrome_offline.sh` = the same Chrome with the icon-font download refused (walks independent of the internet).
⚠️ A load average in the hundreds (seen 19 Nov, not from the walks) makes every page time out: check `uptime` before blaming a mockup.

**Approvals on 18 Nov 2026 (owner; usual terms, nothing built):** booked-out, settings, safety, statistics, home (the Manage Club
dashboard), invoices-payments, `my-account/packages.html`, and two mockups drawn by ANOTHER session, `manage-club/shop.html` and
`manage-club/flights.html` (their notes are not in this file: read each mockup's own notes before building). Nothing in the
Manage Club set still awaits the owner's word: courses, training and `manage-club/packages.html` were approved on 19 Nov (the
index says so), the aircraft switcher in aircraft / maintenance was re-approved on 19 Nov, and trackers (the v2 "now" stage, its
"to confirm" readings taken as drawn) and `instructor-dashboard/caa-form.html` were approved on 21 Nov (QUESTIONS.md Q96).
Approved on 19 Nov: the voucher set (five), accounting, club-documents, the airfield set (three), bs-sync. The mockup index shows "Approved · 18 Nov".
**After this release (owner, 21 Nov; `../mockups/v2-build/manage-club/PLAN.md`, last section):** mock first, then build: several
airfields per club (start from a base airfield per aircraft), the engineer's view, the engineering companies pages.

**Round 4 (owner, 18 Nov 2026: "build the remaining mockups for Manage Club"; drawn by eight agents from ONE shared brief, scratchpad
`round4/BRIEF.md`; all awaiting review, nothing built):** `instructor-dashboard/caa-form.html` (the CAA form page itself), and in
`manage-club/`: `accounting.html` (the books, export, Xero / QuickBooks; owns the accounting codes), `statistics.html`, `settings.html`
(every club setting, booking slots included), `safety.html`, `booked-out.html`, `trackers.html`, `home.html` (the Manage Club
dashboard with search). Listed on the Manage Club index under "The rest of Manage Club" (`REST`, `#ix-rest`) as each is finished.
Still to mock after it: the sign-up flows (owner: next), Reminders, Email log, Automations, Rental items, the maintenance-organisation
workspace, ToAviate's staff area. `bs-sync.html` (BookedScheduler sync) was drawn by another session; APPROVED by the owner on 19 Nov 2026 (usual terms; its
notes are in the mockup, not in this file).

**caa-form.html (18 Nov 2026, awaiting review; nothing built): the page ONE CAA form opens on** (`dashboard.caa_form`, shared by
instructors, the Head of Training and the student) **and the public signing page** (`/caa_form_confirm/:token`):
`../mockups/instructor-dashboard/caa-form.html` + `caa-form-world.js` (`CW.*`, seven sample forms continuing the two list mockups) +
`caa-form-pad.js` (`CPad`, a working pad standing in for `<sig-pad>`) + `css/instructor-caa-form.css` (prefix **`cff-`**: `cfm-`
belongs to the built list page; build file = `css/v2/caa-form.css`, the page is shared with My Account and the public link). Viewer
setting "Seen by" (default = whoever the form is waiting for); scenarios draft · waiting for the student · for the instructor · for an
outside examiner · with the Head of Training · declined · completed; settings for the e-mailed link's state, a lapsed membership,
loading / could not load / changed after locking. Page order: hero → "where it is" (`cff-now`: ONE status in the lists' words via
`where(f, V)`, who it waits for, what happens next, one button, the people track) → the form's sections with a source chip per line
(profile · licence on file · logbook with its flight count · typed by a named person) and amber "prints blank" rows → evidence
(revalidation check, course hours, skill-test grid, certified documents) → rail: signatures (`cff-box`, ink always dark on white
paper in BOTH themes: the one exception to tokens-only, it prints on a white form) · "As it will print" (thumbnail → the document
viewer) · "Something wrong with it?"; a draft swaps the rail for `.ta-ready` with Save / Send and adds "Who signs it" (me · another
instructor · any instructor · someone outside by e-mail); history in sentences below. Signing = one sheet (what you sign · the
declaration tick · name / number · a note when a revalidation check failed · pad or saved signature), the runway while saving, then
"what happens now"; on phones the sheet's footer is NOT sticky (it covered the pad). Everything with a consequence asks first and
names who is e-mailed and whose signatures go. ⚠️ `.ta-ready__remind` is hidden ≤ 991px: never put an action in it. **Found (read in
code):** e-mail buttons point at `caa_forms/{id}` / `caa_forms/hot_queue`, which are not app addresses (the pages are
`/dashboard/caa_form/:id`, `/dashboard/manage_user/caa_forms`) so they fall to `/login`; nobody is e-mailed when a form is declined,
taken back or cancelled (the public page says "the club has been notified"); the audit endpoint gives every actor's IP and browser to
anyone who can open the form, the student included; signing-link tokens come from `rand()`; the Head of Training can countersign what
they signed as instructor; "Send to external" silently takes the box from a named colleague. 12 decisions in its notes. Proposals:
`.mc-delta` / `.mc-effects` → ta-base as `.ta-delta` / `.ta-effects`; `doc-view.js` → `_kit/`. Walk: scratchpad `round4/caa/walk.js` (226).

**booked-out.html is APPROVED (owner, 18 Nov 2026, after two rounds of review the same day), not built yet** (usual terms: as
drawn, the remaining open points take what is drawn, built with its "Build with this page" list only when the owner says so): Manage Club → Ops →
Today (`/manage_club/flying`, today's "Booked Out" table of open book-outs with two icons, loaded once) as the ops-desk screen. One
file + `booked-out-world.js` (`BK.*`) + `css/club-booked-out.css` (`bko-`); loads `fleet-core.js` and `airfield-world.js` read-only;
the moment is Fri 6 Nov 14:20. **Built only on what can be known (owner, 18 Nov):** the book-out (what the pilot entered, plus the
pre-flight check's fuel in US gal and oil in quarts), the booking's end (= due back, the crew's "Return by"), the TRACKER'S ONE RECORD
when a flight ENDS (`fox_entries`: where it shut down, usually within minutes of master off), and ADS-B (a last position by
`aircraft.icao_hex`, on file for 31 of 39 local aircraft; never guaranteed; an extra line and a picture, never what sets a status).
⚠️ The fitted (v11) trackers report NOTHING during a flight: `fox_planes.send_airborne_location` is 0 on all 26, `fox_locations` ends
in Oct 2024, the `*_status` columns last changed in spring 2025. Never draw "taxiing / airborne / heard 35 s ago" from a tracker, and
there is no "booked out, not moved" (the first draft had both). Every "Last known" names its source (`bko-src`: tracker's record ·
ADS-B · only what the pilot entered); the scope is drawn ONLY for an ADS-B sighting; viewer setting "ADS-B" (below). ONE status per flight (`BK.state`): Booked out · Due back soon (15 min before) · Due back now (the 15 minutes of GRACE after its
time, `BK.GRACE`: calm, not in "Needs you", no "Where is…?") · Landed away (the record ended at another airfield) · Overdue (from 15
minutes past) → Not returned · Back, not booked in (the record ended at home). **Never "Flying now"** (owner, 18 Nov: a booked-out
aircraft may still be on the ramp; nothing here can say it is airborne, so no status, tile or sentence claims it; an ADS-B sighting
says what it saw in its own line and never sets a status). **A flight past its due-back time is an amber
row, never an alarm on load (owner: "you're two buttons away from that screen"):** opening it shows "Where is G-…?" (tracker, ADS-B
with the ADS-B Exchange link, the tower pill, "look outside: an aircraft that is back and not booked in looks exactly like this")
with the ordinary actions; press 1 "The aircraft has not returned" shows the last known position and "fuel until about … at the
earliest"; press 2 "Start the overdue actions" is the only thing that draws the red numbered card (crew, destination + home tower,
next of kin + emergency plan); "Stand down" undoes either; both presses are logged on the flight. Scenario "Late, and the tracker
explains it" = shut down at Wycombe, "It is not missing", no alarm. Endurance = what the pilot entered, else an ESTIMATE (dashed tag):
fuel at the check, less flown since, ÷ THAT AIRCRAFT'S usual burn (per aircraft, set on Aircraft → Details → Fuel; `BK.burn` reads
`FL.burnOf`; never a per-type figure); it can't know about fuel added later, and an aircraft with no burn entered gets no estimate
("No fuel burn is entered for G-WARV …" + a link to its page). The opened row is short facts ("The book-out": booked out · due back ·
fuel and oil at the check · endurance · Denham tower as a PILL in the Airfield page's words · the pilot's note if any; a small "what
has happened" of knowable events only), never repeating destination or kind. One page, no tabs: live pill (30 s check; a band and
disabled writes when the connection drops) → Needs you → fleet strip (`BK.acNow`) → Out now → Next (`BK.nextState`) → Today so far
(the chase first). Dialogs: change the due-back time (reason; **it moves the booking when the time after it is free** for the aircraft and the instructor: "The
booking 12:00–16:00 → 12:00–16:30"; when not, only the due-back time moves, the dialog names what is in the way with a number to ring
(`clashes(d, f, t)`), and that booking shows a quiet "Aircraft running late" / "Instructor running late" under Next (`b.runsLate`);
an earlier time shortens the booking. Build: the change calls the ordinary booking edit with its clash rules, no override), book in for the crew,
cancel (reason; not once the record or ADS-B shows it flew), ring or message. No "They are back" button (owner: pointless; the record
or the book-in says so). Roles: "Signed in as" Ops staff · Admin staff · club manager · club super admin · instructor. **"The aircraft has not returned",
"Start the overdue actions" and "Stand down" are the office's only (owner, 18 Nov, for now):** an instructor sees the late flight
and "Where is G-…?", can ring and look it up, gets "Only the office can mark it as not returned: managers, Ops staff, Admin staff and
super admins" in place of the button, and sees the office's press 1 and press 2 read only; (since 21 Nov any instructor of the club may book in / cancel a flight they are not on) otherwise an instructor changes only
flights they are on. **ADS-B is free and ASKED FOR (owner, 18 Nov 2026):** adsb.lol, looked up only on demand and kept 60 s, plus the link to ADS-B
Exchange's own map (new tab, always there). Viewer setting "ADS-B" = `ask` (default: an opened flight has "Look for G-… on ADS-B" →
"Looking…" → the scope + its age + "Looked up at 14:20. Kept for a minute." + "Look again" + the credit "Position from adsb.lol
contributors (ODbL)", or "…not seen. Not every aircraft shows…"; an OVERDUE flight is looked up by itself when its
row is opened; the list and fleet strip read ADS-B only for flights looked up in this visit, `d.looked`) · `link` (no look-up, the
link only) · `live` (every aircraft out kept current: NOT free, a feeder key or a sponsor plan) · `spent` ("ADS-B look-ups are used
up for today: use the link"). `BK.adsb` returns seen | unseen | ask | spent | nohex | off; no address on file = no button, no link.
adsb.lol's terms as read on its own docs that day: ODbL 1.0, 500 requests a day per server address without a key (so shared by ALL
clubs), 1,000 with a free "ad hoc" key (apply by form), 7,200 for a feeder, HTTP 429 over the allowance, credit required; its key
form reserves "commercial terms" for sponsors and says nothing explicit about commercial use of the free tier: ask them before
building. ADS-B Exchange's DATA needs written permission for commercial use, so it stays a link. Counted (measured on the response headers, 18 Nov) per internet address, 500 per 24 h resetting at 00:00 UTC
(`x-ratelimit-limit / -remaining / -reset`), per key with a key; the API sends no cross-origin header, so a browser can't ask it and
every look-up goes through ToAviate's ONE server: the 500 is shared by all clubs (the server reads `x-ratelimit-remaining`; a
per-club fair share is suggested, not decided). adsb.fi / airplanes.live / OpenSky
= non-commercial.
**Found:** passengers' phone read under the wrong key (`telephone_number` vs `phone_number`: always "unknown"); the crew's own numbers
are never sent (`get_short_user`); book-outs never booked in stay listed as out for ever (seven locally, the oldest from July);
nothing compares the booking's end with the clock and the page never refreshes; "Cancel the flight" deletes any open book-out, one
that flew included, behind `confirm()` with no reason; the route guard admits admins only while the server lets any instructor read,
cancel and book in; `club_planes.tacho_hour_fuel / endurance / fuel_capacity` are set on no aircraft. **Decided (owner, 18 Nov):** ADS-B free on demand; nobody outside
the page is told at either press (for now; press 2 could text the managers later); the presses are the office's; "Landed away" is
its own status; next of kin show by themselves only once the overdue actions are open; the chime is off by default; fuel burn per
aircraft; "Booked out" not "Flying now"; a 15-minute grace before Overdue; the due-back time moves the booking when free; an
instructor changes only flights they are on; cancelling as drawn; the nudge by hand (for now); booked-in-not-paid not here; PPR left
off (for now). Still open: who may spend a look-up (and a fair share per club); the BUILT v2 My Account home still says "Flying now" and has no
grace; three readings to confirm ("Due back now" as the word in the grace, a not-free change still moves the due-back time, an
earlier time shortens the booking). ⚠️
`fleet-core.js` and `airfield-world.js` disagree about G-BYEM / G-BXTP: the page follows `FL`. Walk: scratchpad
`round4/booked-out/walk.js` (337; about 3 minutes, run with a longer timeout).

**settings.html is APPROVED (owner, 18 Nov 2026), not built yet** (usual terms: as drawn, the open decisions in its notes take
what is drawn, built with its "Build with this page" list only when the owner says so): Manage Club → Admin → Settings, with booking slots, the scheduled
jobs (`/settings/automations`) and the two Stripe return pages folded in. Files: `settings-world.js` (`SW`: ONE catalogue `SW.SET`, a
row per setting = stable id, group, name, the one sentence of consequence, search words, default, who may change it, `ask`, column),
`settings-ui.js` (`CST`), `settings-pages.js` (`CSTP`), `settings-notes.js` (notes + the coverage table), `css/club-settings.css`
(`cst-`). Four pages: All settings (search + seven groups: the club · bookings and the diary · flying and aircraft rules · members ·
money and payments · emails and reports · connections; a row = name · sentence · answer · "Default … · Changed … by … · who can"),
Opening hours and booking slots (the week as a picture that follows the draft, a day per row, slots with overlap / outside-hours
warnings, the slot rules), How the club is paid (Stripe · GoCardless · card machine · live or test · ToAviate's fees; what a break
stops; connect / continue / reconnect), Changed recently (who · when · before → after · "Put it back"). Every setting has an address
`/manage_club/settings#<id>` (e.g. `#cancellation-fees`, `#double-booking`); arriving on one opens its group, opens it and marks it
once; the home page's search uses the same ids. Each setting saves BY ITSELF: a harmless switch at once, anything touching money / who
can / what members see through one confirm dialog (`change()` → `.mc-delta` + `.mc-effects` with counts → runway). Things with their
own page (memberships, terms, vouchers, fuel and oil, safety, accounting codes, trackers, TV, reminders, prices) are `link` rows that
say where. Levels in `SW.LEVEL` (super · money · admin · both · ops · toaviate); a setting you can't change is read-only and says who
can. A new club gets a set-up card (six needed + two optional). **Found (read in code, not run):** commit `c38fafd` cut from
`views/manageclub/settings.html` the four policy selects (airworthiness at booking / at book-out / in reminders, pilot checks at
book-out), the pre-solo requirements editor and the payment-mode card, while the controller still loads them and the backend still
obeys the columns, so no club can change them (the mockup restores the policies; pre-solo is in courses.html); a new pre-flight check
type cannot be added (`vm.availableCodeOptions` / `vm.isSystemCode` do not exist, and the role the backend needs is not on the form);
ONE Save sends the whole club row (two admins overwrite each other) and nothing saves without Trading As + Email + Registered Address;
GoCardless can be connected only from the club sign-up wizard; the hub map's "Cancellation fees" card points at `booking-edit-limits`;
`allow_aircraft_selection` and `max_daily_voucher_flights` have no screen, `show_instructors` and `hide_invoice_surchages` are read by
nothing; booking slots are barely validated (a slot can end before it starts). Build first: per-key saves, a settings history table, an
impact read ("17 bookings ahead are outside the new hours"), GoCardless connect from here, the planned roles. 12 decisions in its
notes. ⚠️ `.ta-row__main` becomes a column table from 769px: a setting row uses its own grid inside `.ta-row`. Walk: scratchpad
`round4/settings/walk.js` (330; about 4 min, run alone).

**trackers.html (18 Nov 2026, redrawn in TWO STAGES after the owner's review the same day; awaiting review; nothing built):**
`../mockups/manage-club/trackers.html` + `trackers-world.js` (`TW.*`, `TW.build(kind, stage)`) + `trackers-ui.js` +
`css/club-trackers.css` (`trk-`, also the classic `css/trackers.css` prefix: that file goes with v1). **Owner (18 Nov): "Step 1 (aka
v2) is only the view / stats / contact ToAviate … then v2.1 includes the sales of trackers, returns policy, tracking … the swapping
should ALWAYS be a ToAviate admin for now."** Viewer setting "Stage". **v2** (default) = ONE page, no tab row (owner, 18 Nov: "in v2 lets hide activity as well"): one row per
AIRCRAFT then trackers not set to one; ONE status (`TW.state`: Recording · Quiet for N days · Not flown lately · Battery low · **Not charging** ·
Signal problem · Aircraft not set · Not fitted · Nothing from it yet; when two apply the more urgent wins: Quiet → Battery low (under
20%) → Not charging → Signal problem; quiet is a problem only when the aircraft has flown since); a row opens
to read-only figures (last flight, this month, battery after the last flight, flights with no position, 14-day bars, about it, where
it has been); every "Needs you" ends in ONE way out, **"Tell ToAviate"** (`tellDlg`: five choices, the aircraft where it matters, a
few words, who to ring, the figures ToAviate is sent) → runway → a quiet line "Told ToAviate on … · name · TT-…" (`t.told`, every message in
`d.tells`; the reference format is invented), never a second pill; the tracker leaves "Needs you" for the "Told ToAviate" filter
("Fault reported" is no longer a status). **It stays told until ToAviate OR the club closes it (owner, 18 Nov):** the club's opened
row has "It is sorted: close this" (optional word, any role); ToAviate closes with one required line, shown on the club's row for a
week (`closedLately`, `closedLine`) and in Activity; setting or moving a tracker does not close a message. **Where it lands (owner):**
an e-mail to ToAviate (the address is in the mockup's build notes only, never on a club screen) AND a "Support" list in the ToAviate
staff area; drawn for review as a "Support · trackers" card under "Signed in as → ToAviate staff" (`support(ctx)`: Reply by e-mail ·
Fit or move it · Close it); the real inbox is not mocked and takes every kind of message. **Not charging** (owner: "if the aircraft
has flown it should recharge, at least a bit, on every flight") = the battery ended lower after two flights running
(`TW.notCharging`, `t.batt`; only `end_battery_percent` is stored, so ends are compared with ends; the count is to confirm); the
battery tile shows the last three figures with an arrow each. **In v2 the dialog has NO "We have an aircraft that needs one" and no
aircraft chooser for an unset tracker** (`tellKinds`, `tellAircraft`): saying which aircraft a NEW tracker is for is v2.1 only
(owner); "Aircraft not set" / "Not fitted" read "ToAviate's to do" and are not under "Needs you" in v2. Today's club shop / orders /
billing / returns pages are hidden until v2.1 (decided). In v2 nothing points at Activity: the club's own close is confirmed by a toast
only, and ToAviate's closing line is gone from the club's view after its week on the row (to confirm); the record is still kept from
v2 on. ToAviate staff keep an "Activity · staff only" tab in v2 (`canLog`; to confirm). No club role fits, moves, orders, returns or pays, and nobody sees a price. **v2.1** = v2 + Orders and returns
(shop page, step track `TW.track`, "Send it back" opening with the returns policy in five lines) + Paying (failed payment first, the
monthly figure tracker by tracker, two ways to pay, invoices) + Activity (four tabs); money roles as before (Accounting + super admins; Ops never see a
price); a delivered tracker's next step is still "Tell ToAviate which aircraft" and a return ends "ToAviate takes it out of G-…".
**Fit / move / swap / take out** (`plan(d, M)`, the before → after picture, each recorded flight with its fate; rule: a flight belongs
to the aircraft the tracker was in at brakes off, unclaimed follow the tracker, claimed / booked-in never move) is reachable ONLY as
"Signed in as → ToAviate staff"; the actions refuse every club role. Kit pages "v2.1 · Orders and returns / Order trackers / Paying / Activity" and "ToAviate staff · Fit or move one" (`noPage(ctx, pg)`
decides); a
page that does not exist for the stage / role shows a `kit-stage` note and the v2 list. Not drawn on purpose: self-checks (nothing
mapped says which are true and safe), anything "live" (a tracker sends one record when a flight ends). **Mapped / found (read in
code):** which aircraft, health and assign are ToAviate staff's pages only (`super_admin.tracker_planes`), yet
`fox_trackers/assign|unassign|swap|by_club` accept a club manager (close them to clubs to match the decision); a back-dated unassign /
swap floats the recordings of flights ALREADY claimed (`float_entries_after`) and a later assign makes a second sheet;
`enums.unitStatus` ≠ the DB enum; a returned tracker keeps its aircraft; a failed payment stops nothing and says nothing;
`end_battery_percent` / `gps_fail` stored, never shown; locally every commerce table is empty (30 registry trackers, 25 assigned), so
buying / returning was read in code only. Notes split "Build with v2" / "Build with v2.1"; 12 decisions: seven "to confirm" readings of the owner's 18 Nov answers (the staff Support card, a week for the closing line, who
may close, v2 without "needs one", "we would like trackers" kept in v2 for a club with none, Not charging after two flights, who
opens the page) and five for v2.1 (what a failed payment stops, who orders, the returns wording, buy vs rent, VAT words). ⚠️ The
round-4 world files do not share one fleet (trackers draws five aircraft, booked-out eight). Walk: scratchpad
`round4/trackers/walk.js` (850; run `desktop|phone` with sections `1`, `2`, `3`, `4`, `56`).

**accounting.html is APPROVED (owner, 19 Nov 2026), not built yet** (usual terms: as drawn on that day, with the shared pickers of the uniformity pass; the open decisions in its notes take what is drawn;
built with its "Build with this page" list only when the owner says so): Manage Club → Accounting: today's "Accounting Export" + Settings
→ Accounting as ONE unit of four tabs: The books · Export · Codes · the connection to Xero or QuickBooks (new; no integration exists; the tab reads "Connect" until one is
connected, then its name; **Sage gets a file for now**, owner 18 Nov). Files
`accounting-world.js` (`ACX.*`: reads `ACC.build` of accounts-world.js and never changes it; `docs()` = every entry, `books(d, range,
vatOn)`, `monthState`, `exportFiles`, `SYS` = the three systems' words (`xero`, `quickbooks`, `sage` = Sage ACCOUNTING, the online one), ALL assumptions: no internet when it was drawn),
`accounting-notes.js`, `css/club-accounting.css` (`acx-`). The books: a ribbon of months with ONE status each (Open · Ready to close ·
Closed · Closed, N late entries), five figures (sales before VAT · VAT to declare · money in · fees · still unpaid), sales by code /
by VAT rate, money in by method down to "reaches the bank", and every entry with ONE status for how far it has got (`docState`:
Exported · Not exported yet · Late entry · Needs a code, or In Xero · Goes tonight · Rejected). A month CLOSES (dialog: checks, before
→ after, effects; blocked while a line has no code); afterwards a correction is a credit note dated the day it is made, listed as
"happened since"; reopen needs a reason. Export: dates · what · for (Sage 50 / Xero / QuickBooks / plain) · three switches beside a
live preview of the file; "only what has not been exported before" is on; the runway; the history. Codes: a line takes its own code →
its kind's → none (held back under "Needs you", never slipped into Other income); 12 kinds opening to aircraft / types / items, where
money lands, fees, VAT, customer references, the chart of accounts; edits collect and save through a before → after dialog.
Connection: one status, what is sent (switches save at once), when (asks first), tracking, tax-rate match, the log with rejected
first, pause, disconnect (and what it does not undo). Roles drawn: super admins + Accounting staff run the books, only a super admin
connects, managers read without fees. The sample month matches invoices-payments.html (Last 30 days = £3,560.24 / £3,920.24) except
credit note CN0007, added in "A working month". **Found (read in code, not run):** an invoice raised in one month and paid in the next
is in NEITHER export (taken by the day raised and, by default, only if paid when exporting; nothing marks what was exported);
refunded / voided invoices vanish with no reversal (`credit_notes` is never read); a direct debit only ASKED for is exported as money
received; codes come from WORDS in the line's title (`get_invoice_items_with_codes`; none of 379 local lines has a stored code); the
Accounting Codes tab's Items list is always empty (`rental_items` / `tuition_charges` vs `items` / `instructor_charges`), membership
codes "0 updated" (`id` vs `membership_id`), format + prefix never saved, auto-generate ignores its options; a blank "Card Machine"
exports card receipts with an empty account; EVERY "Accounting Ref" field (member, aircraft, membership, shop item, rental item,
voucher flight, the four on Settings) is read by nothing; a VAT rate of `-1` (109 of 379 lines) goes out as exempt. 12 decisions in its notes (who exports, whether months close at all, when a direct debit is "money in", Xero or QuickBooks
first; whether Sage Accounting imports the plain file as it stands is among the assumptions to check). **Decided (owner, 18 Nov):** connections all, built one
at a time; Sage = the Sage 50 file for now, Sage Accounting later; no third-party bridge for Sage 50.
**Sage asks one question first** ("Which Sage do you have?", `S.sage` ask | fifty | online, action `sageQ`, viewer setting "Choosing
Sage"): Sage 50 (a program on an office computer) has no web API, so its answer says there is nothing to connect, gives three things
to know (someone imports it each time · only what has not been exported before · take a Sage backup first, an import can't be undone
there) and its main button is "Export for Sage 50" (`exSage50`); the Export tab's Sage 50 choice carries "How to import this into
Sage 50" (`sage50Help`). Sage Accounting (online; API v3.1, OAuth) is "not connected yet: it is planned" (no date promised) and is told the
plain spreadsheet is available now: "Export a plain spreadsheet" (`exPlain`; confirmed by the owner, 18 Nov). There is no "tell
us" button (owner: removed for now). Its
CONNECTION is a later stage, drawn and kept behind the viewer settings "Choosing Sage → Later" / "Accounting system → Later: Sage
Accounting connected" (`sageLater(ctx)`; `SYS.sage`). Sage facts are from third-party write-ups: check Sage's own developer pages
before building.
Walk: scratchpad `round4/accounting/walk.js desktop|phone a|b` (284).

**safety.html is APPROVED (owner, 18 Nov 2026), not built yet** (usual terms: as drawn, the open decisions in its notes take what is drawn, built with its "Build with this page" list only
when the owner says so): Manage Club → Safety, the staff side of the SMS (today's 15
`dashboard.manage_club.sms*` screens), as ONE mockup: `safety.html` + `safety-world.js` (`SW.*`: sample club, ONE status helper per
thing: `repSt` = the member's four words Received · Under review · Action taken · Closed, `actSt`, `riskSt`, `findSt`, `ackSt`,
`bulSt`; `SW.work(d)` = the worklist) + `safety-ui.js` (`SU.*`: `can(ctx, 'manage' | 'posts' | 'sign' | 'approve')`, `bar`, the area
map, `matrix`, the generic form `openForm` / `SAVE`, `fly`) + `safety-reports.js` / `-register.js` / `-assurance.js` / `-notes.js`,
`css/club-safety.css` (`sfy-`). ⚠️ `SW` here is NOT settings-world.js's `SW`: the two files are never loaded together, rename one at
build. The first page is a WORKLIST (Nobody has it yet · Overdue · Waiting for a sign-off · Next 14 days; each line with who has it;
"Mine and unowned" / "Everyone's"), then "Are we getting safer?" (reports a month, risks before / now, days to close, actions on
time). The fifteen screens are SIX areas (Worklist · Reports · Risks & actions · Checks · Members · Posts): tabs + a second row on a
computer, one "All of Safety" map button on phones. Hazards + occurrences = one "Reports" list; ONE report = one page in life order
(reported → who has it → risk before / after → what was found → actions → what the reporter was told → closed; six steps, a "waiting
for" line, never a second pill). The risk matrix `.sfy-mx` is tapped (one tap = likelihood + severity; the server scores), bands =
colour + hatching + number + word. A finding is fixed by one person and signed off by another; a change is approved by the
accountable manager only (drawn; today any safety admin). "To acknowledge" = bulletins + safety documents + club documents in one list
(Confirmed · Opened, not confirmed · Not opened, Remind). People & posts: a card per post; a change of holder asks first and shows
what moves (reports + risks with the post, actions stay with the person) and who gains / loses the Safety pages. Auditor's view =
read only, nine evidence blocks, no reporter named, "Make the evidence pack". Roles: super admin · safety manager · another post
holder · club admin with no post · an instructor ("yours to do" only). **Found (read in code, not run):** `set_status` (occurrences,
audits, findings, changes) and `link_risk` / `add_mitigation` (hazards) check the club in the URL then update BY ID ALONE: a safety
admin of club A can change club B's records; every club member can read every report with names through the API; an anonymous hazard
keeps `created_by` (and the first audit line with IP) and returns it to every safety admin = every club manager; a bulletin marked
"requires sign-off" asks nobody (no `user_ids` sent); NOTHING in the SMS ever emails or notifies anyone; a post holder keeps Safety
rights after their membership ends; "Report Occurrence" throws and "New change" goes to a state that does not exist; status lists the
server refuses; many columns read fields the API never sends; 33 `SmsService` calls have no screen. 14 decisions in its notes.
Proposed: `--ta-band-low|medium|high|extreme` tokens, `display: block` on `.ta-meter`, a "Safety post holders" role in `CZ.ROLES`.
Walk: scratchpad `round4/safety/walk2.js <1..9>` (158).

**statistics.html is APPROVED (owner, 18 Nov 2026), not built yet** (usual terms: as drawn, the open decisions in its notes take what is drawn, built with its "Build with this page" list only
when the owner says so): Manage Club → Accounting → Reports → Club statistics (today
`dashboard.manage_club.club_stats`, `ClubStatsService`, `club_stats.model.php`: four cards + Instructors / Aircraft / Members /
Financial tabs with a pop-up each). Files `statistics-world.js` (`STW.build(kind)`: two made-up years generated flight by flight from
one seed; `STW.agg(D, from, to, clock)` is the ONE place sums are made, so every tile, row, chart and list agrees; `period`, `compare`,
`series`), `statistics-ui.js` (`STU`: `now(ctx)`, the scope strip, `colChart`, `splitBar` + `legs`, `fig`, `delta`),
`statistics-views.js` (`STV`), `statistics-more.js` (`STM`), `css/club-statistics.css` (`stt-`). ONE scope strip (period · compared
with · hours counted as: brakes / airborne / charged) decides every figure, with a sentence saying in words what is showing;
`rescope()` holds the last picture dimmed (`.stt-hold` + the floating runway) for 650 ms: walks wait ~950 ms after a scope change.
Five tabs: At a glance (4 tiles with an arrow against the comparison, a column chart with a table view, "Worth a look" = `looks(N)`,
up to five sentences the data raises itself, "Choose what to look at" = nine questions each with a live one-line answer) · Aircraft
(each / by type; Used = flown ÷ the club's opening hours on days not in maintenance, drawn as ONE bar flown · maintenance hatched ·
free; income = hire + landing fees + voucher flights flown in it, NOT the instructor's fee; costs = fuel at book-in × home price +
maintenance bills, a NEW field entered in a `.mc-delta` dialog; "what it made") · Instructors (lessons / supervised solos / voucher
flights; diary = bookings flown or cancelled ÷ time offered) · Money (income = lines RAISED in the period, VAT left out, paid or not,
"still to come in" apart; both comparisons) · More to look at (Members, a busiest-times grid, Cancellations, Courses, Membership
types, Voucher flights). Any `.stt-fig`, column, cell or bar part opens `behindOf(N, key)` ("Behind this figure": Counts / Leaves out
+ ten rows + export). Roles drawn (`STU.ROLES`): super admins + Accounting staff see all; a manager hours + income, no costs; Ops /
Admin staff hours only (the walk asserts no "£"). Chart colours are `--stt-c-*` at the top of the CSS, validated with the dataviz
script for #ffffff and #1e293b IN ORDER hire · voucher · instruction · membership · landing · other (proposed `--ta-viz-*` in
ta-base; its ONE `body.night-mode` token block is the exception to the page-CSS rule, like club.css's zone tokens); no pie, no dual
axis, every value also in a table. ⚠️ Any edit to `STW.build` shifts the random stream and the story with it: re-read the sums with
scratch `testworld.js`. ⚠️ Kit shots can catch bars mid-growth: use `reducedMotion: 'reduce'` in own shots. ⚠️ Its prices follow
accounts-world.js (hire £159 + instruction £30), not fleet-core.js (`tacho_hour_fee: 189`), and it loads neither. **Found:** "Highest
spend" is a SQL error (orders by `total_spend`, never selected; run locally: MySQL 1054); the Members tab ranks INSTRUCTORS (it groups
by pilot in command, the instructor on a lesson: 13,084 of 13,086 local lesson sheets) and a dual-only student never appears;
supervised solos are in no instructor's figures (`instructor_id > 0`, solos carry `authorised_by`); `direct_debit` invoices are
neither revenue nor "Outstanding"; a collected debit (`paid_out`) drops out of "Payment methods"; one page shows two different
revenue figures for the same aircraft (by flight date vs by invoice date); unclaimed tracker flights count as flights (5,561 local
sheets); "Active members" ignores the dates; Custom range binds `type=date` to a string (read, not tried); access is `is_manager`
only. 10 decisions in its notes (who sees money, what income is, what an aircraft earns, which costs, "used" against what). Walk:
scratchpad `round4/statistics/walk.js desktop|phone` (104 each).

**home.html is APPROVED (owner, 18 Nov 2026), not built yet (usual terms): the Manage Club home, with search** (owner: "with search functionality
for particular functions"). Files: `home-index.js` (`MCH.*`: the ONE map area → section → page that replaces `MC_AREAS`, plus 68
actions, 45 single settings with the Settings mockup's own ids, sample people / aircraft, the word list `SAYS` (83 everyday words:
"dd" → direct debit, "trial lesson" → voucher, "u/s" → offline, "tv" → schedule display …) and `MCH.search(q, role)`), `home-world.js`
(the sample day), `home-notes.js`, `css/club-home.css` (`mch-`). Three pages: the home, "Search, open", and "On any page". The home is
a `.ta-hero` (club name, then the search = picker B `.ta-combo`, then pins), "Needs the club" (ONE list from every area, ranked by the
server: safety of flight → people waiting → money → housekeeping; "Now: these can't wait" / "Waiting for you"; nothing is ticked off
here, a row leaves when it is sorted out where it lives), a small "Today at a glance" + "Pick up where you left off", then the area
cards (Ops · Accounting · Admin · Safety · Super admin) whose badges are counted from the same needs list; "A to Z" = today's Flat
view. Search results: action (outlined circle) · page (filled square) · setting (grey square + its value now: "No-show fee · £50.00")
· person · aircraft; synonyms said once ("'dd' means direct debit"), "also called", "Did you mean", "Look inside a list" (members,
invoices, flights, vouchers keep their own search), and locked results last, greyed, with who can. Keys: `/` or Ctrl / Cmd + K, ↑ ↓
Enter Esc; arrows move a class and never redraw. On arrival the cursor is in the box and the list is shut; nothing is focused on a
phone. Roles are six (`MCH.ROLES`: super, admin = Admin + Ops + Safety, ops, accounts, safety post holder, manager today);
`MCH.can(entry, role)` is the one gate; Ops sees no totals of money. Area colours are PROPOSED fixed colours (`--mch-*`: Accounting
violet, Safety sky blue, because today's green / amber are the status colours and a failed direct debit got a green edge; the viewer
setting "Area colours" compares). "On any page" = a PROPOSAL for `MC.bar` (not added to world.js): the zone tag becomes a menu
(`.ta-pickmenu`: this area's sections with counts, then your other areas) and a Search button sits beside Back. **Found:** today's
Flat view matches a page's name, tab and area only ("fuel", "refund", "dd", "opening hours", a registration, a member's name all find
nothing: run against the real areaHubController.js in node); a page two areas list is kept once under the first (60 entries → 55 rows;
Accounting has no "Invoices", "experiences" finds nothing); 4 of 15 safety screens findable; Enter opens the first match with no sign
of which row, arrows do nothing; Accounting → "Cancellation fees" opens `#booking-edit-limits`; the Safety tile enters the Admin area
(`mc-area-tile="admin"`); every admin is shown every tile (a manager opens Automations and is then refused). Build first: `GET
manage_club/home` (the needs list, gathered server-side), the shipped index, deep links for every setting and action, pins + recents
per person on the server, the roles, a home for safety post holders. 14 decisions in its notes. Its busy day was re-aligned with the
finished siblings (G-BSDP 50 min overdue as in booked-out, the two unpicked safety reports, FOX-014 quiet, 8 fuel receipts, the failed
payments of accounts-world.js): 19 things, 5 of them "Now". Sample worlds that still disagree with EACH OTHER (not fixed): who has a
failed payment (packages: Aisha Rahman; accounts-world: Helen Brooks + Owen Pryce; members: Mia Patel), members 312 vs 304. ⚠️ Kit shots catch the home
mid-entrance (the search box looks missing on the phone): take own shots after ~2 s. Walk: scratchpad `round4/home/walk.js` (277; run as two halves),
`smoke.js` (576 views), `today.js` (runs the real areaHubController.js in node).

**Build list (owner, 12 Nov: "implement this at the same time"):** each of the four mockups' notes STARTS with "Build with this page
(the app does not do these yet)" — everything the drawing promises that the app lacks, backend included (removing an aircraft cancels
its bookings and emails the members; ending a membership cancels later bookings and, once nothing is owed, the direct debit; the
readiness read; "Back online"; …). When a page is approved, build that list in the same release, and tick items off there.

## Take another aircraft (BUILT 14 Nov 2026 — v2 only; mockup `../mockups/my-account/switch-aircraft.html`, approved the same day)

A crew gives up on the aircraft of their booking (after the check, on start-up, at the hold) and takes another for the SAME flight.
- **Where it starts:** v2 My Account, the flight you are booked out on: "Cancel book-out" is now the red-outlined **"Not flying G-…?"**
  (`.ta-btn--danger-line`, new in ta-base). And the v2 book-out page: the hero's "Not taking G-…?" and the defects card's Reject. Both
  open ONE sheet, `<swa-not-flying reg sub before can-switch busy on-switch on-amend on-cancel(reason) on-close>` (js/v2/switch): take
  another aircraft · (before booking out) change the booking · cancel. A club with ONE aircraft has no "Take another aircraft"
  (`switch.other_aircraft` on `plane_log_sheets/incomplete` rows and on `bookings/for_bookout`'s `booking.switch`).
- **The page:** `dashboard.v2.switch_aircraft` (`/dashboard/v2/my_account/switch_aircraft/:booking_id`, v2-only: `DesignRoutes.classic`
  → the classic book-out page), `SwitchV2Controller` + `SwitchV2Data` (js/v2/switch/switch.js), `views/v2/switch/`, `css/v2/switch.css`
  (`.swa-*`). Why (fault → words + "should not fly" tick · nothing wrong → optional reason) · which aircraft · what happens. The search
  and a chip per type are ALWAYS there (owner); groups fold (three shown, booked / unavailable behind a row) only from seven aircraft
  (`FOLD_FROM`). The list arrives in the server's "closest match" order and is never re-sorted; the first free one carries the tag and is
  NOT pre-chosen (owner). A booked / still-out aircraft opens an "are you sure?" box with a tick. Lists are rebuilt in `refresh()` (never
  a function in an ng-repeat). A refusal is said in the page and the list reloaded.
- **Backend** (`Models\BookoutSwitch`, controller `bookout_switch`, migration `2026_11_14_100000`: `bookout_rejections`,
  `bookout_defect_acceptances`; everything behind `BookoutSwitch::ready`): `GET bookout_switch/{booking}` = booking, `from`, `airfield
  {lines, names}`, `may_take_booked`, `fleet[]` {plane_id, registration, type, model, colour, same_type, state free | booked | out |
  offline, free_until, held {by, with, from, to}, out {by, at (UTC), due}, offline {until, notes}, can_take, why_not offline | not_cleared |
  no_instruct | staff_only, needs_ack, rate, rate_diff, hours_left (null = unknown), defects, no_fly, check {needed check_a | transit |
  none, a_at, a_by}, closest}. `POST bookout_switch/{booking}` {plane_id, from_plane_id, why fault | other, text, no_fly, ack} = ONE
  transaction: the open book-out is cancelled (`BookoutSwitch::cancel_open_sheet`: airfield lines + solo children soft-cancelled, aboard
  rows and the sheet deleted, booking back to "ready to book out"), a defect is filed on the old aircraft when something was wrong
  (severity "No Fly Item…" with the tick, else "Unsure of severity"), `bookings.plane_id` moves (waiting_list stays 0, so a taken booked
  aircraft is a REAL booking beside the other one — the scheduler packs the two in lanes), the row is kept. After the commit: AirfieldHub
  withdrawal, booking history, waiting-list promotion on the freed slot, the no-fly alert, e-mails (`bookout_switch.ops` to `clubs.email`,
  else the managers; `bookout_switch.taken` to the pilot whose aircraft was taken). Codes: NOT_SWITCHABLE, ALREADY_FLOWN, SPLIT_LEG,
  PLANE_NOT_AVAILABLE, ACK_REQUIRED, DOUBLE_BOOKING_NOT_ALLOWED, BOOKING_CHANGED, SWITCH_FAILED, VALIDATION_ERROR + field (in HANDLED_CODES).
- **Who** (owner): the flight's CREW (pilot, PIC, pilot under training, instructor, whoever booked it out) and the club's instructors /
  admins; never a passenger. `PlaneLogSheets::can_cancel_bookout` follows the same list. A booked aircraft follows `clubs.double_booking_by`.
- **The airfield** (changed from the mockup's words): the line for the aircraft given up is WITHDRAWN at the switch ("Change of
  aircraft: … is not flying"); the new line is sent by the normal book-out of the new aircraft. Never a line for an aircraft the crew may
  still reject.
- **The new book-out = the normal page.** `booking.switch.pending` (for 12 h, until booked out) draws the banner and carries what the
  cancelled book-out held (`carried`): `boSeedDraftFromSwitch` turns it into the page's OWN draft (`bo_draft_<booking>`), so one restore
  path fills the form; the check and the defects acceptance belong to the other aircraft and are not carried. Rejected BEFORE booking
  out = the page's own draft (saved on the way to the switch page). `booking.switch.done` → "What was done" on the booked-out page.
- **"Do not fly" at book-out:** `plane_tech_log_sheets/open_issues` rows carry `reported_by`, `no_fly`, `rejected_at_bookout {at,
  to_registration}`; the report is first and red, Reject is the main button, "Accept and fly anyway" needs a tick. The v2 book-out sends
  `defects_accepted` + `no_fly_ack`; the server refuses `reason: 'no_fly_ack_required'` without the tick (only when the key is sent:
  classic is not asked), stores who accepted which open defects, and e-mails the no-fly recipients (`bookout_switch.no_fly_accepted`).
- **The plain "Cancel the book-out"** (`DELETE plane_log_sheets/{id}?reason=`) now withdraws the airfield lines and the aboard rows too
  (it left the airfield expecting the flight), and keeps who / when / why in `bookout_rejections` (kind `cancel`). Classic gets the fix too.
- ⚠️ Two `ng-if` buttons that swap overlap for a moment under ngAnimate: the sheet's main button is ONE element whose words follow the choice.
- Tests `BookoutSwitchTest` (11); walks scratchpad `sw/walk1.js` (26, nothing sent), `walk2.js` (30, the real switch → book-out →
  booked-out, the next crew, a cancel with a reason), `walk3.js` (14, phone), `walk4.js` (6, classic + night); fixtures `sw/fix.php make|clean`
  (their own club, nine aircraft). Not built: a v1 screen (v1 is frozen), an entry on the book-in page (owner: not a starting point).

## Member import, membership aircraft prices, unsaved fields (fixed 12 Nov 2026)

- **Import a list** (`dashboard.manage_club.import_members`) **sends INVITATIONS** (owner, 12 Nov: "a much better design" than
  creating accounts): `MemberImportController as vm` (js/controllers/memberImportController.js, with the `mim-drop` drop-zone
  directive), `views/manageclub/member_import.html`, `css/member-import.css` (`.mim-*`, ta-base inside `.v2-host.ta-page`, like the
  Schedule display settings). Three steps + a result page: file (own CSV parser: quotes, `;` / tab, BOM, Windows-1252 fallback; a
  spreadsheet file is refused with how to save a CSV) → columns (guessed from the headings: first / last or full name, email,
  membership type by name, membership number, period start, paid up to, member since; day-first or month-first dates) → check
  (`POST members/import_check`, nothing written: `{has_account, already_member, asked_to_join, invited, offer_accepted}` per row) and
  send (`POST members/import` in batches of 20 → `Members::import_many` → `send_invite_by_club`, the "Invite a member" form's own
  path; `results[]` per row: `invited` (+ `reoffered`, `has_account`, `request_id`) · `already_member` · an error: VALIDATION_ERROR +
  `field`, LAPSED, REQUEST_PENDING, OFFER_ALREADY_ACCEPTED, INVITATION_FAILED). Nobody is added to the club and no account is made;
  one offer per person (a second import updates it and sends it again). `membership_id` is the TIER (`memberships.id` =
  `membership_id` of a `memberships/club` row, NOT its `id`, the version — the old page sent the version). Payment: a row with a
  "paid up to" date (`membership_ends`) or a free tier = `payment_required 0` (first payment on that date); otherwise they pay the
  first period on accepting. A membership that would already be over (a start years ago, no end) is refused (LAPSED): the page offers
  "Start them today instead" and keeps the old date as member since. `member_since` + `membership_number` ride on the
  `membership_requests` row and reach the member row at acceptance (`Members::apply_request_extras`, called from
  `Invitations::activate_request_membership` / `ensure_membership_for_existing` and `Memberships::club_accepts_request`). Date of
  birth and "old booking-system email" are no longer import columns (the person enters their own details). `POST members/many` (the
  direct add) still exists; no screen calls it. Tests: `MemberImportInvitationsTest` (4); walk scratchpad `imp/walk.js` (59, real
  backend, club 2; `imp/clean.sh` removes its rows).
- **Membership number** (owner, 12 Nov: some clubs keep their own): `members.membership_number` (+ `archived_members`; migration
  `2026_11_12_160000`, which also adds `membership_requests.member_since` / `.membership_number`; every reader guards on SHOW COLUMNS).
  Free text ≤ 50, set on the member form ("Club references" → Membership Number, `PUT members/{id}`) and by the import.
- **Approval rule (owner, 12 Nov):** a new member must be "a known entity" before booking: the five things in place, then EITHER a dual
  check flight an instructor signs off OR an admin. A voucher / trial flight is the exemption (as today). The check-flight sign-off is
  still on the members mockup's build list; the booking that gets it into the diary is BUILT:
- **One booking with an instructor AT A TIME before approval** (owner, 12 Nov: "no more than 1 at a time"; `clubs.new_member_bookings`
  `one_dual` | `none`, migration `2026_11_12_180000`; ⚠️ the column default is `one_dual`, the owner's choice, so running the migration
  switches every club to it; a missing column reads as `none`). Manage Club → Settings → Booking Settings → "Before a New Member Is
  Approved" (`.snazzy-seg`: "One at a time, with an instructor" · "No bookings"; hidden while the GET has no such key).
  `Bookings::dual_student_refusal` lets a LIVE but unapproved member through when the club says `one_dual` and
  `new_member_booking_taken` finds no other dual booking of theirs in that club that has NOT ENDED yet (an instructor who is not them,
  no voucher; waiting-list ones count; the booking being edited does not). A flown booking frees the place (they book the next), so
  does a cancelled one. A second at the same time → `reason: 'student_membership'`, `detail: 'new_member_one_at_a_time'`, the message
  names the booking they hold — whoever makes it, admins included. Said to the member themselves it ends "Please contact the club's
  ops team or an admin to get approved" (so does the plain not-approved refusal); staff get "The student's membership …". Solo hire
  still needs the approval. The member books it themselves in the normal v2 panel (instructor + aircraft). Tests:
  `NewMemberOneBookingTest` (6); `DualStudentMembershipTest` pins its club to `none`. Walk: scratchpad `nmb/run.sh` (30, real backend,
  club 2: an unapproved member made by `nmb/fix.php`; the dev club has no registered address, which the settings page requires before
  ANY save — the walk fills it and `fix.php clean` empties it again).
- **An instructor's own daily voucher limit** (owner, 12 Nov): `members.max_experience_flights_per_day` (+ `archived_members`,
  migration `2026_11_12_170000`; 0 / NULL = the club's `clubs.max_daily_voucher_flights`). ONE rule,
  `Vouchers::daily_voucher_limit` / `voucher_day_full`, asked wherever the SYSTEM books a voucher flight (the slot finder,
  `Vouchers::book_voucher`, the widget's `slot_still_bookable`); a booking an admin makes by hand is never checked ("a third if
  allocated by an admin"). Set on Manage Club → Instructors → the panel's Daily Limits (`PUT members/instructor_update`, admins only).
  `InstructorVoucherLimitTest` (3).
- **The admins' notes about an instructor** (owner, 12 Nov: "only other admins"): the Notes box of that panel is saved now, in its
  OWN table `instructor_admin_notes` (club + person, migration `2026_11_12_180000`) — never `members.instructor_notes` (the column
  exists and stays unused): a member is handed their own members row whole (`shape_row`, `users/{id}/access`), so a note on it would
  reach the instructor it is about. Write: `PUT members/instructor_update {id, instructor_notes}` (≤ 5,000, empty removes it; the key
  is in `instructor_update_fields`, so the controller refuses it from anyone but the club's admins). Read: `GET
  members/get_instructors/{club}/{user}` adds `instructor_notes` for a `viewer()` of `admin` only and REMOVES the key for everyone
  else (`Members::with_instructor_notes`). An admin who is also an instructor can read the notes about themselves.
  `InstructorAdminNotesTest` (4).
- **Invite form:** the "Club Super Admin" tick-box is gone (never stored): make someone a super admin on their page after they join.
- **`membership_planes`** (a tier's aircraft prices) is admins-only now: read and write = manager / super-admin of the TIER's club or
  ToAviate staff; `save_rates` takes only the three fees + `access`, only for the club's current aircraft, replaces only a row of the
  same tier and carries `charge_type` over. Joining never used it (`memberships/club_available` says yes / no only). The membership
  form now sends the prices for a NEW type too and starts them blank. `MembershipPlanesAccessTest` (7).
- **Saved now:** a membership type's new name (`Memberships::edit`), a member's Accounting Ref (`Members::edit`), "pilots must do
  Check A" + the accounting ref when ADDING an aircraft (`Planes::add`), and an instructor's notes (above).

## Schedule display (clubhouse TV) v2 — settings page (11 Nov 2026)

Manage Club → Settings → Schedule display is the approved mockup `mockups/schedule-display/settings.html` built on ta-base INSIDE the
classic shell: `views/manageclub/schedule_display.html` is wrapped in `.v2-host.sdx` so core.css's element resets apply (the trick for any
ta-base page that lives under Manage Club), styles `.sdx-*` in css/schedule-display-settings.css (the mockup's CSS verbatim + app rules),
`DashboardClubScheduleDisplayController` + three small directives (`sdx-mini` layout drawings, `sdx-sample` booking sample, `sdx-tv`
scales the 1920×1080 preview iframe into the bezel). Options contract: `FRONTEND_SCHEDULE_DISPLAY_V2_GUIDE.md` §2 —
`ScheduleDisplayService.GetDisplayOptions` (settings + defaults + page_turn + options), `SaveDisplayOptions` = a PUT of ONLY the changed
keys (`pageturn` as a number; `VALIDATION_ERROR` + `field` named in the toast), `ResetDisplayOptions` exists but the page resets the DRAFT
(mockup: "save to send it"). Every value is kept as a string client-side. The preview is the real TV page in an iframe:
`/display/{token}?preview=1&set=<urlencoded JSON of the draft>` (mockups-40's TV page honours `set`); no token → "Pair a TV or create the
link". Option lists live in the controller (`NAME_OPTS` / `REG_OPTS`): an ngRepeat literal containing " as " is read as an alias.
The KEY LIST is the server's `defaults` (a new option such as `badge: initials | logo`, 11 Nov, arrives that way; a field is shown only
when `options.<key>` exists); the settings read also carries `logo` (the club's uploaded logo as a data URI, null → the Club badge
field warns "no logo uploaded yet"). **Which day the TV shows** (owner via alex-3e, 11 Nov): option `day_switch` close (default) | last_booking | midnight = when the TV
moves on to tomorrow (a normal draft option, "Moving on to tomorrow" under Hours and extras); and `settings.show_date` (null = the
rule, else a pinned day today … +31; GET also carries `today` / `tomorrow`) = the "What the TV shows now" control in the preview
card — an ACTION, each press PUTs `{show_date}` at once (`''` = back to the rule), never part of the draft / `changed[]`;
"Return to default options" clears it too; the preview iframe reloads when it changes. Owner adds on the TV (mockups-40): the real logo images/main_logo.png (light plate on dark),
"Powered by [logo] · Updated HH:MM:SS" bottom-right costing no row, a quiet Full screen / F control (not in preview), the club logo
in place of the mono tile when badge = logo and `club.logo` is sent. The
TV page `/display/:token` and the pairing page are mockups-40's (renderer `libs/js/toaviate-display.js` + `libs/css/toaviate-display.css`,
shell css/schedule-display-v2.css, 1rem = 100vh/54, nothing scrolls; `?set=` coerced + merged over the fetched settings, `?date=`,
`?preview=1` = no version poll; a same-origin `postMessage({type:'schedule-display-preview', set})` redraws without a reload — the
settings page uses it after the first load; tracker `../mockups/v2-build/fe-tv-display.md`). The TV's pairing QR opens
`/dashboard/manage_club/schedule_display?pair_tv=CODE` (the state declares `?pair_tv`, `reloadOnSearch:false`; the page fills the
code in and drops the param). css/schedule-display.css + display-pairing.css are unused now but still registered (remove with the old
service methods). Walk: scratchpad `sdx/walk.js` (55).

## Scheduler v2 (`/dashboard/bookings_v2`)

The new scheduler (added 2026-11-03) runs ALONGSIDE v1 (`/dashboard/bookings`, FullCalendar) until it is trusted.
Contract: backend repo `FRONTEND_SCHEDULER_V2_GUIDE.md` (§1 reads, §2 waiting list, §3/§4 libraries, §5 this integration).
- **Two framework-agnostic libraries** (plain ES5, no jQuery/Angular/moment, every colour a CSS custom property):
  `libs/js/toaviate-scheduler.js` (+`libs/css/toaviate-scheduler.css`, `.tas-*`, global `ToAviateScheduler`) and
  `libs/js/toaviate-datepicker.js` (+`libs/css/toaviate-datepicker.css`, `.tadp-*`, global `ToAviateDatePicker`).
  Thin wrappers: `<ta-scheduler>` ([js/directives/taScheduler.js](js/directives/taScheduler.js)) and `<ta-date-picker ng-model>`
  ([js/directives/taDatePicker.js](js/directives/taDatePicker.js)). The app will change framework one day — keep logic in the libs.
- **State** `dashboard.scheduler_v2` (`/bookings_v2?date&days`, `reloadOnSearch:false`) →
  [schedulerV2Controller.js](js/controllers/schedulerV2Controller.js) + `views/scheduler_v2.html` + [css/scheduler-v2.css](css/scheduler-v2.css)
  (`.sv2-*` page, `.sbk-*` booking card, `.scf-*` conflict dialog, `.wrq-*` member waiting form, `.wrp-*` staff panel).
  Reads: [schedulerV2Service.js](js/services/schedulerV2Service.js) (`scheduler/v2/day|booking|month|version`, month cache,
  copy helpers — name a kind/status through these) and [waitingRequestsService.js](js/services/waitingRequestsService.js) (`.enums`).
  URL ↔ state is a `notify:false` + `location:'replace'` `$state.go` (the student-records orphan-view rule). Version polled every
  30 s while the tab is visible. Day/3/7 only — no month view (the date picker's busy dots cover it).
- **Mutations stay on the LEGACY endpoints** — they carry the conflict/override rules. Move/resize = `GET bookings/edit/{user}/{id}`
  (the edit page's own fetch, the v1 event shape) → apply the drop → the payload `check_before_changing_event` builds
  (`resourceId`/`plane_id`, `"{id}w"` → `changed_to_waiting_list`, `update_rental_items:true`, same deleted keys, dates as
  `YYYY-MM-DD[T]HH:mm:ss` exactly like FullCalendar's ambiguously-zoned moments) → `BookingService.updateBooking` → the same
  `instructor` / `check_user` / `rental_items` error mapping (+ `plane`), restyled in `scheduler_conflict.html`; an override re-PUTs
  with the v1 flag (`currency_override`, `update_rental_items`, `instructor_override` — the last only when the backend says
  `can_override:true`). ⚠️ The legacy edit shape has NO `resourceId`/`plane_id` (only `plane:{id}`): the aircraft is resolved
  drop row → `plane.id` → the v2 booking, never sent empty (that produced "not assigned to aircraft ID ." on every resize). A drop
  onto another instructor's row sends `instructor_id` + `instructor:{id}`. **Overrides are cumulative** (same payload object
  re-PUT, `granted[]` → the dialog marks already-applied errors `.scf__err--granted`, no second button) and the dialog shows only
  the latest response's errors.
- **Times are club wall-clock, never shifted** — `SchedulerV2Service.parse / toWallClock / toLegacyDateTime` keep the digits of any
  API/lib string (zone-suffixed strings go through `moment.parseZone`); never `moment(str)` a `+00:00` string and format it. Small
  "Times are club local time" note in the sub-bar.
- **"Hide instructors not working today"** is the library's switch (`hideToggle:{on}` / `on.hideToggle` / `setHideToggle`), host-owned:
  localStorage `toaviate_sv2_hide_unavailable` → else the club setting. On → `GET scheduler/v2/day?hide_unavailable=1` (the one
  `available_on` rule whatever the club setting, **the viewer's own row is deliberately kept** — shown with "Not working today" —
  so an instructor can still book themselves on a day off); off → `show_all_instructors=1`. `instructor_filter {club_setting,
  applied, hidden}` reports what ran. Cancel = the reason picker `<cancel-reason-fields>` (v1's reasons + staff-only "Late cancellation" /
  "No-show", see Cancellation fees) + `CancellationFeesService.CancelBooking` → `BookingService.DeleteBooking(user, id, reason, notes)` →
  `DELETE bookings/{id}?user_id=&reason=&notes=`: the reason lands on the booking audit trail's "Deleted" entry
  (`reason` column, shown on the Audit Trail page) and on the `cancelled_bookings` archive row
  (`cancellation_reason` / `cancellation_notes` / `cancelled_by` / `deleted_at`); v1 still sends none. Create / edit = the booking form as a slide-out PANEL: child states `dashboard.scheduler_v2.add`
  (`/new?plane_id&instructor_id&start&duration`; `+ New booking` = `vm.date` at `day_start`, 60 min; an instructor-row
  drag-select carries `instructor_id`, no plane) and `dashboard.scheduler_v2.edit` (`/edit/:booking_id`) render into
  `<ui-view name="panel">` at the end of `scheduler_v2.html`; the parent is not re-instantiated, `syncUrl()` is a no-op while a
  child is active, the panel's `sv2:refresh {date}` broadcast moves the page to that day and refetches (a child → parent exit
  refetches too, de-duplicated). Since 8 Nov the scheduler rides the GLOBAL v2 switch (see "v2 designs beside v1"):
  `dashboard.bookings` / `dashboard.add_booking` open v2 while `toaviate_design_v2 === '1'` (the old
  `toaviate_scheduler_v2` flag is gone; "Try our v2 designs" / "Back to classic designs" replace the scheduler's own
  buttons); the last view is in sessionStorage `toaviate_sv2_view`.
- **Booking card** (`GET scheduler/v2/booking/{id}`): Book out → `dashboard.my_account.bookout_with_booking`; Book in →
  `dashboard.my_account.book_in` needs a plane_log_sheet id (not in the detail yet → falls back to My Account home); Edit →
  `dashboard.scheduler_v2.edit` (the panel). Contact details show only when the backend sends `contact` (club staff). Bottom sheet under 480px.
  **Access (2026-11-03):** the backend flags are authoritative — `can_edit` / `can_cancel` / `can_book_out` / `can_book_in` /
  `can_view_records` / `can_view_history` drive every button; never guess from the viewer's role. `clubs.booking_name_visibility`
  (`everyone` | `free_booking` | `staff_only`) is applied to day AND detail: a viewer it excludes (or a member of another club
  sharing the aircraft) gets pilot `{id:0, name:'Booked'}`, no description / passengers / lesson / booked_by; `contact` is staff-only
  (matrix in the guide §1 "Who sees what"). `can_book_out` / `can_book_in` = the PILOT or the booking's own INSTRUCTOR only
  (2026-11-05) — nobody books an aircraft out for someone else, other staff included. **Training record** (staff, student with a course) → `dashboard.manage_user.student_records`
  `{club_id, student_id, course_id}` (BACK returns to v2 — origin label "Scheduler"); **History** / the "Booked … by" link →
  `dashboard.my_account.booking_audit_trail` `{booking_id}`, whose backend (`booking_audit_trail/booking/{id}`) is now gated
  server-side (staff full; participants without actor email / IP; others `FORBIDDEN`). v1 is frozen and still leaks these.
- **Waiting list** (school-style "call me if a slot comes up", additive to the old `bookings.waiting_list` rows): `GET/POST/PUT
  waiting_requests`, `GET waiting_requests/matches`. Every list call needs `club_id` (from `settings.clubs` on the day response).
  Badge = `waiting_requests_open` (staff: the club's; member: their own). After a staff cancel/move the freed slot is checked
  and an in-page banner (+ toast) links to the panel — ToastService has no action buttons, so don't try to put one in a toast.
  **Status lives PER DATE (2026-11-05):** every `dates[]` row of a waiting request has its own `status` (open | contacted |
  fulfilled | declined, + `status_by/at`, `fulfilled_booking_id`; migration `2026_11_05_000001`); the request's `status` is only
  the DERIVED summary (cancelled/expired override; else open while ANY day is open → contacted → fulfilled → declined). The
  staff panel shows ONE day (‹ › / Today / `<ta-date-picker>`, default = the scheduler's date or the freed slot's day):
  `GET waiting_requests?club_id&date=&status=` where Open/Contacted/All mean THAT day's status and each row carries `day`;
  every button PUTs `{status, date}` for that day (a match acts on its `day`), the other days are chips with their own state
  (`.wrp__chip--contacted/--fulfilled/--declined`, viewed day `--day`) so staff see it is still live elsewhere; "Reopen day"
  undoes a declined/fulfilled day. A PUT without a date applies to every still-live day (old callers only — never send that
  from the UI). Matches only consider open/contacted days. Member "My requests" chips read "Sat 7 Nov · PM — Declined";
  Cancel request still cancels the whole request. Name a day's state through `WaitingRequestsService.dateTone/dateLabel/
  dayOf/liveDays`. After "Add a request" the panel jumps to the new request's first day.
  **FCFS queue + Book (2026-11-05, round 2):** the staff panel is a first-come-first-served queue — every list is in the
  backend's `created_at` order (never re-sort) with `#queue_position` (1..n among the live requests of that day, else of the
  club; a contacted member keeps their place, a settled day has none) and "Added N days ago". Views: **This day** (filter
  Waiting · Contacted · Booked · Couldn't take it · All = that day's state) and **Everyone waiting** (`status=live`, all day
  chips, click a chip to act on that day). Row actions on ONE day: Contacted (stamp + Undo, stays in queue), **Book**, Couldn't
  take it (= declined); settled days show their state + Undo. Every PUT updates the row IN PLACE from the response and a row
  that no longer fits slides out (`.wrp__req--out`) — no reload. UI words through `WaitingRequestsService.dateLabel/dateTone`
  (take the date ROW): Waiting / Contacted / Booked / **Booked elsewhere** (`fulfilled_elsewhere`) / Couldn't take it — never
  the backend's `status_label`. **Book** closes the panel → `dashboard.scheduler_v2.add?request_id&request_date&start&duration
  (&instructor_id)` (AM 09–11, PM 13–15, any 10–12, clipped to the club's opening hours); Bookings2Controller fetches
  `waiting_requests/{id}?date=`, shows the `#bkf-wrq` banner (switch "Still wants the other days", off by default; "Cancel —
  back to the waiting list" → `sv2:waiting {date}` reopens the panel), pre-fills member (`members/search?user_id=`),
  instructor (request's), aircraft (request's, else first FREE of its type; else that type grouped "Requested"), notes
  "Waiting list: …"; the save PUTs `{status:'fulfilled', date, fulfilled_booking_id, complete_request: !stillWants}` —
  `complete_request` closes every other live day as fulfilled + `fulfilled_elsewhere:1` (migration `2026_11_05_000002`, SHOW
  COLUMNS guarded). A fulfilled day carries `booking {id, registration, start}` → "Booked · G-BMTJ 09:00", a link to the card
  when the booking is on the scheduler's day. Tests: `WaitingRequestsTest` (22), mocked `wrq_queue.js`, real `wrq_staff.js`.
  **Staff add on a member's behalf** (2026-11-03): the panel's "Add a request" button opens the SAME member form
  (`waiting_request_form.html`, `WaitingRequestFormController`) with `ctx.staff:true` → a Member picker (current members of
  the chosen club via `MemberService.GetAllActiveByClub`, in-flow suggestion list — the modal clips overflow, so no floating
  dropdown), no "My requests" tab, `user_id` on the POST (backend: club staff only, must be a current member; the member gets
  the confirmation email); on success the form closes with `{changed, request}` and the panel widens its From/To to include
  the new request's dates so it is visible. uib stacks the two modals itself — don't add z-index rules.
  **Member pickers search the server (2026-11-05):** `GET members/search/{club_id}?q=&limit=` (`MemberService.SearchClubMembers`,
  `Members::search_current_members`) = every CURRENT member of the club (current = 1, membership not ended) by first / last /
  full name or email, alphabetical, 25 (max 50) + `more`. Use it for ANY member picker: `members/active_club` only returns
  members holding an unexpired PAID tier (35 of 1,912 at club 3 — it looked like an instructors-only list) and
  `members/club_and_name` matches emails only. The waiting-list form debounces 250 ms from 2 characters; the booking panel's
  `#field-member` loads the first 25 and re-queries through the ui-select `refresh=` (`vm.get_members` is re-pointed on v2
  for the name search; the passenger picker has its own handler, see Passengers). Don't add `minimum-input-length` to these ui-selects —
  this version stops rendering rows. `?instructors=1` = every current INSTRUCTOR of the club (available or not) — the
  waiting-list form's instructor picker uses it (an in-flow search list like the member one, not a native select; the
  scheduler's day rows were the wrong source: hidden / not-working instructors vanished). **Visual rule:** the brand initials
  circle means INSTRUCTOR everywhere; members get a neutral grey person icon (`.wrq__picked-av--member`, `.bkf-opt__av--mem`).
  **Access (2026-11-05):** `members/search` is STAFF of that club only (manager / club super-admin / instructor —
  `AccessControl::isClubInstructor`; it lists names AND emails — it was open to any login before); the one exception is
  `?instructors=1`, open to any current member of the club WITHOUT emails (the member waiting-list form). Tests:
  `api_tests/tests/MemberSearchTest.php`, HTTP `MemberSearchEndpointTest.php`.
- **Double bookings — `clubs.double_booking_by`** (`everyone` | `staff` | `admins`, migration `2026_11_03_000002`, Manage Club →
  Settings → Booking Settings, `.snazzy-seg` control): who may put a booking on an aircraft's waiting list (a second booking on a
  taken slot, `waiting_list ≥ 1` / `"{id}w"`). Backend authoritative: `Bookings::add` / `booking_change` answer
  `error:'DOUBLE_BOOKING_NOT_ALLOWED'` (in `HANDLED_CODES`; schedulerV2Controller toasts its own line) judged on the ACTING user's
  role (`Bookings::may_double_book`); never gated: a waiting booking moved back to a free slot, or one that keeps its
  aircraft+times; `plane_maintenance()`'s bump is not gated. The v2 day payload carries `settings.double_booking_by` (`'mixed'`
  across disagreeing clubs) and per-aircraft `can_wait`; `toaviate-scheduler.js` **v1.2.0** is slot-aware: a move over an
  aircraft row checks the range against that aircraft's non-waiting bookings — FREE → plain move even in the strip, TAKEN +
  `can_wait` → automatic waiting-list drop (`tas-ghost--inzone`), TAKEN without it → `tas-ghost--blocked` "Slot taken" and the
  drop reverts without calling `on.move`; `can_wait:false` rows have no strip and their sub-row refuses drops. Tests:
  `api_tests/tests/DoubleBookingByTest.php`, `SchedulerV2Test`; mocked drag harness `scratchpad/ih_e2e/dbb_lib.js`.
- **Opening hours — `clubs.opening_hours`** (migration `2026_11_04_000001`, Manage Club → Settings → Booking Settings, `.coh-*`
  editor in `css/club-opening-hours.css`): a JSON object keyed by ISO weekday `"1"` (Mon)…`"7"` (Sun) → `{open:"HH:MM",close:"HH:MM"}`
  or `null` (closed all day); a missing key = not set for that day, column NULL = not configured. SOFT everywhere — the scheduler
  shades outside the hours and the booking panel warns; nothing is ever blocked. Backend: `Models\Clubs::normalise_opening_hours()`
  (string / array / stdClass; drops bad times and close ≤ open, `00:00` close = midnight, all-invalid → null), `opening_hours($club_id)`
  / `opening_hours_for($ids)` are the canonical readers, `edit()` normalises → JSON / NULL (dropped while unmigrated), and the
  `SELECT *` getters (`get_one`/`get_one2`/`get_all`) hand the DECODED object back via `expose_opening_hours()` — the settings
  page's `GET clubs/{id}` returns the object, never the string. Settings UI: `vm.oh.days` rows hold `Date`s (Angular 1.4
  `input[type=time]` binds to a Date), `vm.ohBuild()` rebuilds the exact object on save (toggle off → `null`, toggle on + empty
  times → key dropped, nothing set → `null`); a backwards day refuses the save. Tests: `api_tests/tests/ClubOpeningHoursTest.php`;
  mocked harness `scratchpad/ih_e2e/oh_settings.js`, real-backend `oh_real.js`.
- **Club opening hours on the scheduler (2026-11-04):** the hours ride on `GET scheduler/v2/day` as `settings.clubs[].opening_hours`.
  The library (v1.3.0) shades the parts of each day outside the row's club hours on the TIMELINE — `.tas__closed` segments per
  row per day (aircraft, instructor and waiting-list rows, matched by the row's `club_id`), a hatched `--day` segment on a closed
  day, "Closed on Sundays" tooltip on the row label, legend "Outside opening hours" only when a row's club has hours; rows of
  clubs without hours draw nothing; the phone list only shows a "Club closed" header pill. Informative only — nothing is blocked
  and no backend rule reads it. The booking panel's `vm.bkf_hours_note()` is club-aware (`vm.bkf_hours_club()`: aircraft's club →
  edited booking's club → v2 club filter) and judges the FROM/TO weekdays via `SchedulerV2Service.openingHoursFor / openingHoursOn`
  ("Starts before the club opens on Tuesdays (08:30)…", "The club is closed on Sundays…" + "You can still book — just check with
  the club."); a club without hours falls back to the scheduler-hours note. Suites: `SchedulerV2Test::testSettingsClubsCarryOpeningHours`,
  mocked `ih_e2e/sv2_hours.js` + `bkf_when.js`; club 3 locally has NULL hours — `scratchpad/php/club_hours.php set|clear 3` for a real run.
- **Day window never clips a booking (2026-11-04):** `settings.day_start/day_end` = the 07:00–22:00 defaults widened by the
  clubs' booking slots AND by every booking in the requested range (`SchedulerV2::widen_hours_for_bookings`, whole hours;
  an end at midnight or a multi-day booking → `"24:00"`). The library collapses hours outside the window, so a 06:00 or a
  21:00–23:00 booking used to be cut off. The opening-hours shading and the now-line follow the widened window.
- **Override overbooking on CREATE (2026-11-04):** the "member already has a booking in this window" check in `Bookings::add`
  reads `override_overbooking` OR `admin_override` (managers / club super-admins only). The conflict dialog's retry only ever
  sent `admin_override`, so the override re-hit the same refusal (v1 too); the panel now sends both and toasts
  "Booking Conflict — nothing saved yet" so the write guard's generic "Not saved" toast stays quiet. Real-backend suite
  `scratchpad/ih_e2e/bkf_real_override.js`.
- **Scroll to now** (lib, 2026-11-03): `render()` calls `_scrollToNowOnce()`, which retries on animation frames until the
  `.tas__scroll` grid has a width — the first render happens before the route fade lays the page out, so a one-shot
  `scrollToNow()` silently did nothing (`scrolledToNow` was set true with scrollLeft 0). Per date/range change it re-arms.
- **3 / 7 days in Safari (9 Dec 2026):** the row of dates over the hours was missing. `.tas__axis--multi`'s height lost to
  `.tas__axis`'s own (same weight, later in the file), so the axis stayed one row high with two rows in it: Chrome squeezed
  them in (and left a blank band under the hours), Safari kept their sizes and pushed the dates out of the top, under the
  legend. Now `.tas__axis.tas__axis--multi` and the corner are 22px (dates) + `--tas-axis-multi-h` (24px, hours) and neither
  row shrinks; hour labels may overflow their cell (they were cut to "07:0" on 7 days). ⚠️ In this stylesheet a modifier
  written BEFORE its base rule needs two classes. **Safari can be tested locally:** Playwright's WebKit is installed
  (`const { webkit } = require('playwright')`, `webkit.launch()`); scratch `planmx/safari.js` + `safari2.js` compare it
  with Chrome.
- **List view (owner, 10 Dec 2026: "view aircraft availability as a list", for everyone, "so that you can see the long
  term booking possibilities ie: taking the aircraft away"):** a fourth choice "List" beside Day / 3 / 7 days, in the
  library (1.5.0: view `'avail'`, `setView / setAvailability / setAvailRange / setOnlyFree / mountSlot`, `.tas-list*`,
  tokens `--tas-free*`), one implementation at every width. `GET scheduler/v2/availability?date&days(1–31, default
  14)&club_id&plane_ids` (ids and / or `type:C152`) = `SchedulerV2::availability()`, which runs the day read's own
  `build()` over the range, so the gate, the aircraft in scope, hidden aircraft and who sees which name are the
  timeline's; ground sessions are left out. THE SERVER works out, per day and aircraft: `hours` (the club's opening hours
  that weekday, else the default day window; a closed day offers no free time and says so, though opening hours stay
  soft), `free[]` (gaps of 30 minutes or more not covered by a non-waiting booking; today from now rounded up to the half
  hour, Europe/London; none on a past day), `state` (`past | closed | hidden | maintenance | full | free_all_day |
  partly`), day `totals`, and per aircraft `whole_days[]` (runs of consecutive free-all-day days from today; an empty
  closed day neither counts nor breaks a run). The page: a range choice 7 / 14 / 30 days, `<mc-ac-pick multi types>` parked
  in the library's slot inside a `.v2-host`, "Only free time", the "Free for whole days" strip (five aircraft or fewer),
  then a section per day: free-all-day aircraft as one line of chips, the others as blocks of booking and Free rows; Book
  opens the panel as a drag-select does (shown where the timeline offers "+ New booking"), a booking row opens the card.
  URL `?view=list&range&ac&free` while the list shows; remembered in session `toaviate_sv2_view` + localStorage
  `toaviate_sv2_list`. ⚠️ styles.css / calendar.css give EVERY `section` 50px / 40px of padding: reset it on any `section`
  drawn in the app. Leaving the booking panel now calls `syncUrl()` (a partial query was left in the address).
  `SchedulerV2::$frozen_now` is for tests. 31 days at The Pilot Centre: about 150 ms from today, 680 ms for staff over a
  fully booked past month. Tests `SchedulerAvailabilityListTest` (12); walk scratch `availlist/walk.js ABCDE` (83, Chrome +
  WebKit; `fix.php make|clean`).
- **The club's clock (owner, 12 Dec 2026: "make 100% sure that this works perfectly").** A booking's time is the CLUB's wall-clock
  time; the API runs in UTC. The day read stamped `now` in UTC and compared booking times with the UTC clock, as did the
  edit-window rule behind Edit / Cancel: right all winter, an hour late in British Summer Time (the now-line, past shading and
  finished chips; a booking "still to end" for an hour after it had; today = yesterday until 01:00). **Server:** `\ClubClock`
  (backend `classes/club_clock.class.php`; Europe/London; `now()`, `today()`, `has_started($t)`, `has_ended($t)`,
  `minutes_since($t)`, `instant($t)`, `wall_of($instant)`; comparisons are made on real moments, so they hold across a clock
  change; `ClubClock::$frozen` = a wall-clock string or a Unix timestamp, tests only) is THE clock a booking's time is compared
  with: `SchedulerV2::build / booking / day / month` and `Bookings::is_within_edit_window` (PUT / DELETE, both designs; the same
  answer as before in winter). **Never compare a booking's time with `time()` / `date()` / `NOW()`.** **Page:**
  `SchedulerV2Service.clubNow()` (since later the same day a call to `TaClock.club()`: see "Two clocks" below; a moment whose digits are the club's) replaces
  `moment()` wherever the scheduler page compares a booking's time (the "+ New booking" start, the 30-minute rule on a move, the
  edit-window mirror), so a device in another zone, or with a wrong clock, is right too. **The clock ticks** (library 1.5.1): the
  library carries `now` forward itself (`_setClock / _tick / _moveNow / _clockMark`): every 15 s and when the tab is shown again
  the line and the shading move in place; a full render only when a booking ends, the day turns over or the line enters / leaves
  the hours shown; a drag in hand is never interrupted (`pendingRender`). Before 1.5.1 a page left open kept its line where it
  was until someone changed the schedule. The page also re-reads quietly (`fetch(true)`: nothing dims, an error leaves what is
  drawn) once the last answer is 10 minutes old (`REFRESH_MS`, checked on the 30 s poll and on returning to the tab), so what the
  server works out from the clock (which bookings may still be changed, today's free time on the List view) stays fresh. Tests
  `ClubClockTest` (13; with the zone set to UTC its ten summer cases fail and the winter control passes); walk scratch
  `bstwalk/walk.js ABCDEFG` (66: Chrome + WebKit, browser zones New York / Tokyo / Auckland, midnight on 3 days, phone, List,
  a drag in hand, today's real answer; fixture `availlist/fix.php make` + `bstwalk/addjuly.php`; the browser's clock is
  Playwright's `page.clock`, the reads pass through with `now` set to the club's time of that moment). ⚠️ `PHPUnit\TestCase` has
  a static `at()`: a test helper named `at` is a fatal error with no output (exit 255). NOT changed: the booking PANEL's own
  checks (Bookings2Controller, shared with classic) still use the device's clock; the rest of the backend is surveyed in scratch
  `bst/SURVEY.md`.
- Library drag callbacks are not `ng-click`, so the busy guard does not cover them: the controller's own `inFlight` flag rejects
  a second move while one is saving. The lib reverts a chip when the promise rejects or resolves `{ok:false}`.
- **Club filter** (2026-11-03): chips in the page bar (All clubs · one chip per club, only when the viewer has >1 club) → `club_id` on day/month/version calls; remembered in localStorage `toaviate_sv2_club` (0 = all); busy-dot caches reset on change.
- **Re-allocate aircraft (owner go 11 Nov 2026; managers only):** bar button `#sv2-reallocate` (`vm.isManager` = manager / super-admin
  somewhere; the backend gates per club) → `views/modals/reallocate_panel.html` + `ReallocatePanelController` (schedulerV2ModalControllers.js,
  `.rea-*` in css/reallocate-aircraft.css, same chrome as Cancellations). One day: `SchedulerV2Service.Reallocate(club, date, 0)` previews
  (`eligible` + `reason`, `moves[]` "10:00–11:00 · pilot with instructor · G-A → G-B — why", `kept[]` = id + reason, enriched from the
  scheduler's own day when the dates match), Apply posts `apply: 1`; the next N days (5–31) is `ReallocateBatch` — applied directly, so the
  button asks twice; a closed panel with `changed` refetches the scheduler. Club = the scheduler's filter when it is one the viewer manages,
  else `defaultClubId` (the admin club) with a select. NOT_ELIGIBLE is in HANDLED_CODES (the panel shows the reason). Walk: scratchpad
  `realloc/walk.js` (31 checks, real backend on booking-free days from `php/realloc_fixtures.php freedays`; the batch is MOCKED there because
  a real one runs from today over the club's live bookings).
- **Re-allocate aircraft — the swap rule (owner, 11 Nov):** an owner's aircraft of the day per type is the one holding the MOST of their
  bookings (two needed to claim; ties → the earlier first booking on it; after losing a contention one booking is enough for the next
  candidate; no aircraft with two → no claim, they hop regardless), and overlaps are cleared against the FINAL picture, so two instructors
  can swap aircraft for the afternoon (Eva ↔ Tim, 12 Nov). Moves carry `swap_with {booking_id, name}` → the panel's "Swapped with …" pill.
  **"Prioritise the instructors' allocations"** (owner via alex-3e, 11 Nov): the panel's switch → `instructors_first: 1` on preview, apply
  and batch (remembered in localStorage `toaviate_sv2_realloc_instructors_first`): a hire holding an instructor's slot is moved to a free
  aircraft instead (`displaced_for: "Mark Giachi"` → the "for Mark Giachi" pill), else the instructor's whole day goes to an aircraft free
  for all of it; neither → the normal rule.
- **Page bar** (2026-11-05): two rows — title + hint with the actions (Find a slot → `dashboard.slot_search`, Waiting list,
  Back to classic designs) on the right; a filters row with "Showing" + the club chips (several clubs only) and the "Times are club
  local time" pill at the far right. Phones: the two buttons share a row, Back to classic designs below, chips full width.

## Cancellation fees (no-show / late cancellation)

A club MAY charge a fee when a booking is cancelled for a member-side reason (added 2026-11-05; The Pilot Centre charges
£50 for a no-show). Nothing is ever charged automatically — an instructor or admin decides per cancellation.
Backend: `models/cancellation_fees.model.php` (`Models\CancellationFees`), `controllers/cancellations.controller.php`,
migration `2026_11_05_000003` (every column read behind SHOW COLUMNS — before migrating there are simply no fees).
- **Reasons** (`CancellationFees::REASONS`, mirrored by `CancellationFeesService`): v1's eleven labels verbatim + "Late
  cancellation" and "No-show" (staff only). Labels are stored verbatim on `cancelled_bookings.cancellation_reason` and the audit
  trail — never rename one; `Bookings::delete` also stores `reason_key` (`reason_key_for_label`) and returns `cancelled_booking_id`.
  Only `no_show`, `late_cancellation`, `pilot_unwell`, `pilot_unavailable`, `other` can carry a fee; weather / aircraft /
  instructor / airfield / airspace are never charged.
- **Settings** (Manage Club → Settings → Booking Settings → Cancellation Fees, `.cxf-*`): `clubs.cancellation_fees` JSON
  `{reason_key: gross}` (normalised by `CancellationFees::normalise_fees` — chargeable keys only, 0 < x ≤ 10,000; `GET clubs/{id}`
  returns the decoded object; the row hides while the GET has no such key) and `clubs.cancellation_fee_claimers`
  `staff` (instructors + admins) | `admins`. Reversing is always admins only.
- **Claiming:** `<cancel-reason-fields club-id state pilot-name preset notes-id>` ([js/directives/cancelReasonFields.js](js/directives/cancelReasonFields.js),
  `.crf-*`) is the ONE reason picker — the v2 booking card's cancel step and the v2 panel's Delete popup (v1 untouched, sends no
  reason). It reads `GET cancellations/policy?club_id=` (reasons for the viewer's role + fee, `can_claim`, cached 60 s); whoever
  may claim gets a "Charge the fee" switch (ON by default for the staff-only reasons, OFF for the member-side ones); anyone else
  sees "The club may charge…". `CancellationFeesService.CancelBooking` = DELETE with the reason, then `POST cancellations/{id}/claim`.
  The card shows **No-show** to staff once a booking has started and was never booked out (`can_mark_no_show` on
  `scheduler/v2/booking`). Later: the scheduler bar's **Cancellations** button (staff) → `cancellations_panel.html`
  (`CancellationsPanelController`, `.cxl-*`): `GET cancellations?club_id&from&to&status=due|claimed|waived|reversed|all` with
  Charge / Waive / Reverse (two-step, admins) per row.
- **The charge** = `Invoices::create_single_item_invoice` for the booking's PILOT: one item (unit_price NET, total GROSS, club VAT
  when registered, category `other`, title "No-show fee - Wed 4 Nov 2026, 06:00 (G-BMTJ)" — never "book"/"trial"/"plane", the
  accounting export keyword-maps those). Status `direct_debit` (collected by the club's DD run) when the member has a usable
  mandate (`gcl` + `gcl_status` active / pending_submission / submitted), else `issued` (Pay Now in My Account). The pilot gets
  one email (`cancellation_fees.claim`). Reverse voids the invoice while uncollected (issued, or direct_debit with
  `collection_submitted_at` NULL); otherwise `ALREADY_COLLECTED` → credit note from the club invoices. A waived or reversed fee
  can still be claimed later; a claimed one can't be claimed twice. Error codes are in the write-guard `HANDLED_CODES`.
- Tests: `api_tests/tests/CancellationFeesTest.php` (13); real-backend `scratchpad/ih_e2e/cxf_real.js` (85, fixtures
  `php/cxf_fixtures.php`).

## Maintenance extensions (owner's rule, 10 Nov 2026)

An **extension** is a grant on top of the last check — never a check itself. Its **date** extends the ARC / CofA (not a
permit) and with it the next-check date (usually up to a month); its **hours** add to the hours to the next check (usually
up to 5 h). It never extends the radio licence or the insurance. Backend (be-alex-3e): `Planes::fast_hours_remaining`
takes `next_maintenance = max(check expiry, ext until)` and the (extended) ARC may still cut it short; the status block
carries `extension {id, until, hours, granted_by, recorded_at, in_force}`, `next_check_reason` (check | extension |
certificate), `certificate_extended_until`; the ARC rows (`arc`, `airworthiness_document`) keep their own `date_expiry`
and add `extended_until` / `effective_expiry` (their `days_to_expiry` / `status` count to the effective date).
Frontend: `MaintenanceFormService.extensionInForce(maintenance, events)` (the backend block first, the latest extension
event after the anchor as the fallback) feeds the "Extension in force" banner under the status tiles of
`views/manageclub/maintenance_detail.html` (`.mx-ext-banner`, `.mx-ext-pill` in styles.css, night mode included), the
"Extended to …" notes on the Days tile / ARC row / fleet list, the extension's relabelled fields in the Edit Maintenance
Event panel ("Hours granted" / "Runs until"), and the v2 aircraft page (`p._ext`, memoised — a fresh object per digest
looped the digest; documents use `extended_until` for the days). Walk: scratchpad `ext/walk.js` (G-BOJS, 11 checks).

## Hours Instructed (instructor dashboard)

`dashboard.manage_user.instructed_hours` (tile HOURS INSTRUCTED) —
[instructedHoursController.js](js/controllers/instructedHoursController.js) + [instructorHoursService.js](js/services/instructorHoursService.js)
(`GET instructor_hours?from&to`, own flights only) + `views/manageuser/instructed_hours.html` + [css/instructed-hours.css](css/instructed-hours.css) (`.ih-*`).
Flights come tagged `kind: dual | solo`; totals, the month breakdown and the club filter are computed
client-side so the "Include supervised solos" toggle is instant. A supervised solo is NEVER logbook time for
the instructor (My Logbook / PDF exclude it — backend `PersonalLogbook::is_authorised_solo_not_flown_by`);
this page is where it is counted. Presets are built from today's date; date inputs hold real `Date` objects.
Each flight row closes the loop (added 2026-10-30): a **Track** button (`has_track`, same rule as every replay link) →
`dashboard.flight_replay`; a **Training record** chip from the backend's `record_status` — `import_note` (as `missing`, with an
"import note" tag — see TPC-import placeholder records below), `recorded` (green, opens
`student_records?…&flight=<pls>`, which auto-opens that flight's record popup and drops the param), `awaiting_confirmation`
(amber, same link — confirm in the popup), `missing` (red dashed "Fill in record" → debrief with `from=instructed_hours`,
whose save/BACK return here), `not_required`, `no_student`. A "Records outstanding" chip filters the list. Range, filters and
the last-opened flight live in sessionStorage (`toaviate_ih_view` / `toaviate_ih_focus`) so the return trip lands on the same
view with that row pulsed once.

## Bookings calendar — instructor rows & "hide unavailable instructors"

`/dashboard/bookings` ([bookingsController.js](js/controllers/bookingsController.js) + the inline FullCalendar Scheduler
1.8 setup in [views/bookings.html](views/bookings.html)) lists every current instructor of the viewer's clubs as a row,
then the planes. Club setting (2026-11-02) `clubs.hide_unavailable_instructors` (Manage Club → Settings → Booking
Settings; migration `2026_11_02_000002`): when on, `GET bookings/{user}/{start}/{end}` (`Bookings::get_all_fast` →
`get_schedule_instructors(…, $all_instructors = 0, …, $bookings)`) keeps only instructors available on at least one
viewed day. The ONE rule is `InstructorAvailability::available_on()` — a booking that day always shows the row; else not
on holiday (`instructor_holidays`) AND (regular weekday enabled with hours, or an ad-hoc date that day; ad-hoc mode needs
the date); no availability row = hidden. The viewer's own row is never hidden. The Schedule Display (TV) uses the same
helper behind its OWN token-level `show_all_instructors` toggle — the two settings are independent on purpose.
- Response carries `instructor_filter {club_setting, applied, hidden}`; the calendar shows a `.bkcal-filter` bar
  ([css/bookings-calendar.css](css/bookings-calendar.css)) only when `club_setting == 1`, with a per-browser "Show all
  instructors" override (localStorage `toaviate_bookings_show_all_instructors` → `?show_all_instructors=1`,
  `BookingService.GetAll(user, start, end, showAll)`).
- **Resources change per day now**, so the inline script calls `fullCalendar('refetchResources')` when `all_resources`
  changes after the first delivery (the old late `callback(newValue)` was a no-op in Scheduler 1.x).

## Student records — return path & URL syncing

`dashboard.manage_user.student_records` has many ways in (instructor dashboard tile, My Schedule, Hours Instructed,
Records to File, the debrief list, a CAA form). Rules (2026-10-30):
- **BACK goes where the user came from.** `$rootScope.previousState` / `$rootScope.cameFrom(name)` (set in the app.js
  run block) feed `resolve_origin()` in dashboardStudentRecordsController; the origin is kept in sessionStorage
  `toaviate_sr_origin` so a refresh keeps it. Leave for a page that comes back (replay, debrief, CAA form,
  questionnaire) through `go_and_return(state, params)` so the return trip doesn't overwrite the origin.
- **`&flight=<pls_id>`** opens that flight's record popup once, with a "Back to <origin>" button in its footer.
- **URL syncing must replace, and the state needs `reloadOnSearch: false`.** This ui-router (0.2.x) ui-view re-renders on
  `$viewContentLoading`: a `notify:false` `$state.go` that changes params swaps the state's locals without re-rendering,
  so the NEXT navigation away spawns an orphan copy of the page mid-transition whose late fetch drags the URL back.
  Same latent pattern (push-style, so not a drop-in fix) in tpc_import_run, exam_results, fox_track_tools and the
  CAA forms list.
- The CAA form and the member questionnaire result return to the record when opened from it (`cameFrom`).

## TPC-import placeholder records ("import note only")

The 2023+ TPC import wrote a training record for every dual flight so the flight counts on the student's course record.
When the source row had no exercise or remarks, that record's remarks are just `[TPC import 2026:410]` (7,401 of them
locally) — a placeholder, not a debrief. Rule (2026-10-30, backend `TrainingRecords::import_note_only_sql`): remarks are
the import tag and nothing else, no lesson, no graded/remarked item. Anything an instructor adds ("Ex: 10 — all stalls
satis", a lesson, a grade) makes it a real record; "Ex: 8b [TPC import …]" counts as filled in.
- Every "still needs a record" check uses it via `Bookings::open_record_sql()` (debrief list "Flights without a student
  record", Records to File + the student page's unfiled list); Hours Instructed reports `record_status: 'import_note'`.
- Filing the debrief REPLACES the placeholder (soft-deleted in the same transaction by `TrainingRecords::add`) instead of
  failing DUPLICATE. The placeholder is never deleted otherwise — it carries the flight's course hours.
- UI: `.rtf-chip--import` ("import note only", info blue, dashed) everywhere; Records to File filter `record_kind`
  (`none` | `import_note`) + `summary.import_notes`; the debrief page shows a "saving replaces the note" banner
  (`import_note` on `bookings/for_debrief_pls`). No migration: plain LIKE/LOCATE SQL, same on every MySQL.

## BookedScheduler sync — editing a temporary (imported) user (owner, 11 Nov 2026)

Manage Club → Integrations → BookedScheduler sync → Imported Users: each unconverted row has an "edit" control (the Name cell) →
first name, last name and the REAL email, saved with `BsSyncService.UpdateImported` = `PUT bs_sync/imported/{club}/{user}` (partial
patch of what changed; club managers; `ALREADY_CONVERTED`, `VALIDATION_ERROR` + field, `INVALID_EMAIL`, `EMAIL_TAKEN` + holder when
the address is another stub's; an address of a REAL account is allowed and the reply's `email_status` / `email_owner` feed the
convert's merge panel). The reply `user` is the GET-list row shape; `applyImportedRow` updates the row in place. An EMPTY email
clears it. ⚠️ The email input carries `ng-model-options="{allowInvalid: true}"`: a `type="email"` field hands Angular an EMPTY model
for an invalid address, and an empty email means "clear it" — without the option a typo wiped the stored address (it did, once, on
local; restored). The names survive a later sync (the sync only inserts). Walk: scratchpad `bsedit/walk.js` (real backend, club 3,
edits user 1823 and puts it back). **Pending invitations survive a reload** (owner, 11 Nov): every list / PUT row carries
`invitation` (null | {id, status:'invited', email, sent_at, mode signup|merge, membership {id, member_since, term_start, end,
payment_required}}); `loadImportedUsers` turns it into the same `_converted` / `_membership` state as a fresh convert, so the row
reads "Invited · date" with the summary, no edit / change / tier / Convert, and Convert All skips it. **Resend** = a second
`POST bs_sync/convert` with the invitation's tier + dates (the backend re-sends the same link with the offer refreshed and answers
`resent: true`) → "Invitation re-sent". Walk: `bsedit/invited.js` (resend mocked — never re-sends the owner's real invitation 4031). **Local e-mail:** every e-mail is written to `email_log` with status `logged` and NEVER handed
to Postmark unless `$GLOBALS['LOCAL_SEND_EMAILS'] = true` in the backend's `api/v1/includes/con.inc.php` local blocks — and even then
only to the environment's default_email (`intended_to` keeps the real recipient). "email_sent: true" from an endpoint means "handed
to the mailer", which locally means logged. The log is Manage Club → Email log (`dashboard.manage_club.email_log`).

## Signup flows (invitations, club, maintenance, passenger) — contract since 2026-11-02

Audited and reworked end to end; every flow was driven against the real local backend (scratchpad Playwright
scripts). Rules to keep:
- **Backend `$auth_exlusions` (api.class.php) is the gate.** A public page may only call endpoints on that list;
  everything else returns 401 (which the interceptor no longer turns into a freeze on public pages, but the call still
  fails). `<address-lookup>` needs a login and hides itself when there is none (pass `label="…"` so the label hides too).
- **Invitation signup = account FIRST, then pay AS that account.** `POST invitations/signup` creates the user, logs it
  in (`login: {user, session}` → `AuthenticationService.SetCredentials2`), and the invitation record — not the body —
  decides club / tier / request. Card: "Create Account & Add Card" → SetupIntent as the user → Stripe return →
  `cards/confirm_setup` → `Invitations::complete_stripe_signup` creates the membership. Direct debit: mandate link, own
  `gcl_session` cookie (the app's `session` cookie is the LOGIN). Skip: membership immediately (free / waived).
  The "account ready" email goes out only when the membership exists (`send_welcome_email`). Never read `uid` from a cookie.
- **Payment gate:** login returns `payment_setup_required {token}` for an accepted invitation whose paid request never
  completed → loginController stores `toaviate_payment_setup_required`, the app.js guard pins `/dashboard*` to
  `/invitations/{token}/your_club`, the wizard resumes at step 4 (logged in) or asks to log in, and clears the flag on completion.
- **Phone codes are 6 digits everywhere**; `users/verify_invited_user` needs the invitation token (or the login) and is
  rate-limited; every code screen has a resend. `ng-input` is not a directive — the input event is bound in JS.
- **The invitation's code step names the number and lets it be corrected** (owner, 9 Dec 2026: a mistyped number was a dead
  end). The account is created with the typed number BEFORE the code step, so the number shown is the SERVER's: `$scope.pn` in
  invitationsSignupController.js (`loadInvitedPhone`, `pnEdit`, `pnEditFirst`, `pnSave`; `.inv-sentto*` / `.inv-newphone*` in
  snazzy-pages.css). The payment-result page says "We will text a 6-digit code to +44 7700 900123 · Wrong number?" before
  anything is texted; the code step says "Code sent to …" with the same button. `POST users/invited_phone {id, token}` reads
  it (nothing sent), `POST users/change_invited_phone {id, token, phone_number}` writes a corrected MOBILE (country code
  required) with a new code and texts it: only while `phone_number_verified` is not 1 (`ALREADY_VERIFIED`; a confirmed number
  changes on the v2 Profile), only with proof (`UsersTwo::invited_account_proof`: the invitation token of that account, or
  signed in as it; the id alone is FORBIDDEN), 30 s apart and 5 a day. `verify_invited_user` / `resend_phone_code` answer with
  `phone_number` (resend only with the token). ⚠️ The whole wizard sits inside `form#signup-form`: never put a `<form>` in a
  step (HTML drops a nested form), and give a step's own buttons `type="button"`.
  **Back, a reload or the link opened again never dead-ends while the number is unconfirmed** (owner, 9 Dec): `GET
  invitations/{token}` carries `phone_to_confirm` (a flag: signup completed, number unconfirmed; never for a passenger
  invitation or a merge into an account that already existed); with it, and this browser signed in as that account,
  `applyInvite` goes to the code step (`invCodeResume`, nothing texted by arriving, "Go to My Account" offered) instead of
  "You've already signed up" (still shown to a browser that is not signed in, and once the number is confirmed). Once the
  account exists the earlier steps save nothing, so `guardAfterAccount` sends introduction / details / next of kin (and the
  payment choice once paid) to the step that still does something, with a notice saying where the number is corrected.
  The link ALONE proves a signup only while it is under way: never for a merge, and for 24 hours after the invitation was
  accepted (`invitations.updated_at`); after that only the signed-in account sees or changes the number.
  Tests `InvitationSignupFlowTest` (14); walk scratch `phone/walk.js` (45; fixture `phone/fix.php make|clean`).
- **Club / maintenance signup:** the verification email IS sent (club → `club_signup2/verified/…`, maintenance →
  `registration_verification/…`); a verified existing email returns `existing_account` (nothing created, "log in");
  only whitelisted club / organisation columns are inserted; result screens reflect the API's answer; a signed-in user
  creating a maintenance org uses `maintenance_organisations/register`.
- **Passengers:** `invitations/{booking}/passengers` is no longer public and `pax_code` never leaves the API; a finished
  link says so (`already_done`); resend works on the create-password step; passengers land on My Account after login.
  The whole booking-passenger flow (panel → invitation → wizard → statuses) is in "Scheduler v2 booking panel" → Passengers.
- **Email confirmation at login (2026-11-02):** a correct password on an account with `users.verified = 0` returns
  `email_verification_required {email_verify_token, email_hint, code_sent}` instead of a session; loginController pivots to
  `vm.stage = 'email_code'` (login.html, `.login-email-code`), `AuthenticationService.LoginVerifyEmail(token, code)` →
  `users/login_verify_email` (same `Base64("token,code")` convention as 2FA; errors `WRONG_CODE {attempts_remaining}`,
  `EXPIRED`, `TOO_MANY_ATTEMPTS`), `ResendLoginEmailCode(token)` → `users/login_resend_email_code` (45 s cooldown, mirrored
  by `vm.resendIn`). Success verifies the account, then continues into 2FA if enabled, else `completeLogin`. Backend:
  `UsersTwo::complete_login_email_code` / `send_login_email_code`; migration `users.email_verification_code` +
  `email_code_sent_at`, guarded by `email_verification_supported()` (publish-before-migrate safe). `login_2fa` refuses an
  unverified account (`EMAIL_UNVERIFIED`). Both routes are in `$auth_exlusions` and match the interceptor's `users/login` prefix.
- **Existing-account acceptance (`invitations/accept_existing`)** — incl. BookedScheduler merge invitations (GET exposes
  `bs_merge: 1`, `user_id` = the real account): the wizard never asks for details — it shows "log in to accept"
  (`invite_existing_account` + `invMerge` wording) or, when already logged in as that user, auto-accepts via
  `LogbookSignupService.AcceptExisting`. The backend merges the stub first, then: free / waived → `accepted_existing`
  (the transferred member row takes the inviter's tier + dates, the request is closed); paid → `mode: 'payment_pending'`
  and the caller pays AS the account on `/invitations/{token}/your_club` (loginController and the wizard both set the
  payment gate; `pending_payment_setup` / `signup_status_for` treat a merge's transferred member row as unpaid).
  `Memberships::club_accepts_request` UPGRADES an existing current row (no duplicate), honours `membership_ends` and skips
  the initial charge when `payment_required = 0`; `complete_stripe_signup` completes the open request whatever method was
  pencilled in. Existing-account paths skip the next-of-kin checks (`account_created`). Verified on the REAL Stripe and
  GoCardless sandboxes (club 3) — card: Payment Element → `setup_intent` return → one upgraded row with `stripe_id`;
  DD: hosted pages → `redirect_flow_id` return → `save_mandate` → one upgraded row with `gcl`.
- `/register` + `/registration_success` are REMOVED from the router (RegisterController stays for `registration_verification`).
- Known / not changed: hardcoded Companies House / ClickSend keys (accepted for now); passkey login does not run the
  email-confirmation step (a passkey can only be enrolled from a logged-in session).

## Logbook Endorsements & Free-Logbook Signup Funnel

Instructor countersignatures ("stamps") on personal-logbook lines + the
growth funnel (added 2026-08). Contracts: `FRONTEND_LOGBOOK_ENDORSEMENTS_GUIDE.md`
/ `FRONTEND_LOGBOOK_SIGNUP_GUIDE.md`.

- **Services:** [logbookEndorsementsService.js](js/services/logbookEndorsementsService.js) (pilot/instructor/public
  endpoints + the shared `wordings` picker list) and [logbookSignupService.js](js/services/logbookSignupService.js)
  (neutral public signup, invites, `AcceptExisting`).
- **Signature pad:** `<sig-pad ng-model>` ([js/directives/signaturePad.js](js/directives/signaturePad.js), wraps the
  checked-in [libs/js/signature_pad.js](libs/js/signature_pad.js)). Model = `''` or a `data:image/png` URL
  (the only format the backend accepts); retina capped at 2×; the drawing is
  RESTORED on window resize (mobile keyboards fire resize — don't "fix" that
  back to clearing).
- **My Logbook:** stamp rosette in the Source cell; endorsements share the
  weather drawer row (`ng-show="e._wxOpen || e._endOpen"` — the colspan stays 19,
  no new column). Transient row state uses the `_underscore` convention. Modals in
  [endorsementModalControllers.js](js/controllers/endorsementModalControllers.js); request-signature is CLUB lines only,
  external works on both. The instructor picker prefers `entry.club_id` (backend
  now emits it) with a union-of-pilot-clubs fallback.
- **Instructor queue:** `dashboard.manage_user.pending_signatures` + SIGNATURES
  tile; sign modal remembers the instructor number in localStorage.
- **Public pages** (all three in `publicStates` + `publicPages`, and their API
  prefixes in the interceptor's `unauthEndpoints`): `/endorsement_confirm/:token`
  and `/logbook_invite/:token` are baked into emails — paths can never change;
  `/free_logbook` is the self-serve signup. Public signup responses are NEUTRAL
  ("check your email") — never branch on account existence.
- **Login flow:** club-less accounts (empty pilot access) land on My Logbook.
  The invitation wizard's `existing_account` response stores the token in
  localStorage `toaviate_accept_invitation`; after login, loginController calls
  `invitations/accept_existing` (FORBIDDEN keeps the token so re-login with the
  invited email works).
- `users/{id}/verify` takes `verify_token` (canonical, per the corrected
  signup guide); the backend also accepts `verify_link` as an alias.

## Address Lookup

Google-Places autocomplete via our API (added 2026-08; contract:
`FRONTEND_ADDRESS_LOOKUP_GUIDE.md`). Use the shared component on ANY form that
takes a postal address:

```html
<address-lookup on-select="vm.apply(address)" placeholder="Start typing…"></address-lookup>
```

- [js/directives/addressLookup.js](js/directives/addressLookup.js) + [js/services/addressLookupService.js](js/services/addressLookupService.js) +
  [css/address-lookup.css](css/address-lookup.css). Debounced 300 ms, min 3 chars, keyboard nav, ONE
  billing session per attempt (reused across suggestions + details, discarded
  on pick — that's how Google bills it).
- `on-select` receives the structured `address` (`line1..line4, locality,
  city, county, postcode, country, formatted`). Simple fills go inline in the
  expression; freeform textareas use `address.formatted`.
- **The lookup is an accelerator, never a gate**: manual fields stay visible
  and editable; `LOOKUP_UNAVAILABLE` hides the component entirely,
  `LOOKUP_FAILED` shows a transient message.
- `/addresses/*` needs a signed-in user, so the component hides itself for logged-out
  visitors (and on a 401): the public signup / invitation wizards get manual entry only.
  Opening it to the public would expose paid Google calls behind the client-side Api-Key.
- The old postcode → pick-your-house flow is dead upstream and fully removed
  (`PaymentService.GetAddresses` deleted) — don't reintroduce it. The only
  address field deliberately NOT migrated is the voucher form's Stripe billing
  postcode (raw DOM input for the Tokens flow).

## Scheduler v2 booking panel (New / Edit booking over the v2 scheduler)

The v2 create/edit step is a slide-out PANEL over the scheduler, not a page (added 2026-11-03). The
scheduler stays mounted behind it.

- **States** (js/app.js, right after `dashboard.scheduler_v2`): CHILD states `dashboard.scheduler_v2.add`
  (`/new?plane_id&instructor_id&start&duration`) and `dashboard.scheduler_v2.edit` (`/edit/:booking_id`), rendered
  into `<ui-view name="panel">` of `views/scheduler_v2.html` via `views: { 'panel@dashboard.scheduler_v2': … }`.
  They inherit the parent's `?date&days`; entering one never re-creates the parent (no second `scheduler/v2/day`).
  `start` is wall-clock club time `YYYY-MM-DDTHH:mm:ss`, `duration` in minutes.
- **Same controller as v1**: `Bookings2Controller` with the v1 pages' `data.action` (`'list'` for add, `'edit'`)
  plus `data.v2 = true` → `vm.is_v2`. Every `$('#calendar')` call is a no-op (no FullCalendar in the panel);
  the slot is pre-selected from the params (`?instructor_id` runs the instructor-first flow from a bare user id,
  `?plane_id` waits for the planes list — `vm.preselect_plane_id`); `<ta-date-picker>` strings are bridged to the
  controller's `Date`s by `vm.bkf` / `vm.bkf_date_picked` (local time, never `toISOString()`).
- **Templates**: `views/scheduler_v2/booking_add.html` / `booking_edit.html` (panel chrome) share
  `views/scheduler_v2/_booking_form.html` (Your-slot card → When / Who / What / Extras cards → sticky action bar,
  plus the conflict / cancel-confirm / invite popups). Keep every `ng-model` / `ng-click` / `id="field-*"` — the
  controller's `validateBookingFields` flags `.bkf-field.field-error` by those ids.
- **Lesson** (2026-11-03): `#field-lesson` (ui-select over `CourseService.GetLessonsByCourseId`, label "Lesson N: Title" like
  the debrief page) appears once a course AND a student are set; a new booking pre-selects the suggested next lesson from
  `GET bookings/next_lesson/{user_id}/{course_id}` (`BookingService.GetNextLesson`; staff-or-self; same
  `brief_get_next_lesson` rule as the debrief, now with a `reason`) and shows the "Suggested next lesson" hint until the user
  changes it; an edit re-selects the SAVED lesson (the legacy edit shape now carries `lesson_id`). Saved as
  `bookings.lesson_id` via `bkf_lesson_payload` (v2 sends `lesson_id` int|null; v1 payloads strip the key); the backend
  refuses a lesson from another course (`lesson_course_mismatch`). Day chips and the card already show the lesson title.
  Plane icons inside `.bkf` override the global `.fa.fa-plane` colour rule (white on the card squares).
- **Who before What + instructor cascade (2026-11-04):** card order is **When → Who → What → Extras**. The Instructor list is
  CLUB-level for the slot — `GET bookings/club_instructors/{user}/{club}/{from}/{to}?show_all&booking_id`
  (`BookingService.GetClubInstructors`; the `plane_instructors` row shape + `available/reason/busy_with`, plus `course_ids`,
  `courses_restricted`, `plane_ids`) — fetched ONCE per club+slot by `bkf_sync_who()`; the panel never calls `plane_instructors[2]`.
  Club = the aircraft's → an edited booking's → `vm.bkf_club` (v2 club filter → staff club → first club; `#field-who-club`
  chooser only with several clubs and no aircraft). Staff of ANY club get the Myself / Another member segment
  (`#field-booking-for`); `vm.booking_self` stays the one flag; staff default "someone else", explicit picks sticky
  (`bkf_self_explicit`); members load for the Who club (`bkf_load_members`). **Cascade:** the chosen instructor (or SELF when an
  instructor-not-manager books for a member — `vm.bkf_effective_instructor()`) narrows the Aircraft list to their `plane_ids`
  (else `bookings/instructor_planes`) and Course/tuition to `course_ids` (when `courses_restricted`); the ui-selects repeat over
  `vm.bkf_planes_list` / `vm.bkf_courses_list` (`vm.planes`/`vm.courses` stay full). A club manager/super-admin gets "Show all"
  on both (`vm.bkf_can_override`); nothing is cleared silently — an off-list pick stays with "Not on X's list — kept as you chose
  it". `?instructor_id` pre-selects on the club list (editable); `vm.instructor_first_booking` is v1-only. Aircraft order: real
  aircraft in endpoint order, then EVERY waiting-list row under "Waiting lists" (amber chip), club filter → "Other clubs" /
  "Other clubs — waiting lists". The "Your slot" card is hidden (`vm.bkf_show_slot_card`), "Find a slot" lives in the panel
  header, Solo chip on the What header. End-time shows `vm.bkf_short_duration` ("11h30"; model keeps v1's long string). Dropdown
  skin on `.ui-select-bootstrap.bkf-us` (+ `body >` prefixed rules): highlight = brand bold+underline, no block; hovered/active
  row `#f1f5f9` + dark text. The action bar is absolute at the panel's bottom; the body's bottom padding/scroll-padding =
  `--bkf-bar-h` (ResizeObserver) + 16px; its z-index is 10010 because select.css gives every `.ui-select-container.dropdown`
  9999 — a closed passenger picker sat OVER "Make booking" on phones (taps opened the picker); closed in-panel pickers are
  also forced to `z-index:auto`. Body-level open menus (1061) are outside the panel's stacking context, so they stay on top. ⚠️ `<ui-view name="panel">` is exempt from the global route fade (`animation:none`)
  and has a colour-only leave animation: an animated-opacity ancestor becomes the backdrop root, so the backdrop's blur arrived
  only when the fade ended (grid flashed through). A `<ui-select>` without `<ui-select-no-choice>` leaves an empty in-flow div
  the skin paints as a bar — every panel select has one (+ a CSS `:empty` guard). Panel-header tooltips use `tooltip-placement="bottom" tooltip-append-to-body="true"` — placed on top
  they hide under the fixed site nav. Placeholders: "Select member", "Select course". Suites: mocked `ih_e2e/bkf_cascade.js` (CDP
  frame probe), real `ih_e2e/bkf_real_cascade.js`; backend `BookingClubInstructorsTest`.
- **Passengers (2026-11-05, end to end).** ONE backend rule for every path (`Invitations::add_pax`, used by booking create,
  edit and the book-out page): resolve the person by `user_id` OR email; a CURRENT member of the booking's club (`current = 1`
  AND (`membership_ends` IS NULL OR > booking end)) → `accepted` at once + a short "you're on X's flight" note
  (`invitations.add_pax.member`); anyone else (no account, account at another club, lapsed) → `invited` + the code email
  (`invitations.add_pax.invited`); never a second live row for the same booking + person; `invited_by` = the ACTING user.
  `GET bookings/passenger_preview?club_id&booking_end&passengers=<json>` says what saving will do (no writes) — the panel's
  chips use it, so "Ready to fly" before save is what the save does. Edit-removal is SOFT (`removed = 1`) and sends NO email
  (owner's call: someone taken off a flight is simply not on it — the only passenger emails are the invitation / member note,
  plus the pilot's "can't make it" notice); deleting the booking soft-removes its invitations. Public `/passenger_decline/:token`
  (`PassengerDeclineController`, `.ec-*` page, in `publicStates`/`publicPages`/`unauthEndpoints`; GET shows, POST declines,
  the pilot is told) — staff re-invite with Resend (a declined MEMBER comes back accepted). `pax_code` / `invitation_token`
  are stripped from EVERY listing (bookings/edit, the v1 feed, scheduler/v2/booking, invitations/{booking}/passengers);
  `GET invitations/{booking}/passengers`, `POST resend_invitation/{id}`, `POST new_passenger/{booking}`, `PUT invitations/{id}`
  (whitelisted columns + statuses) and `DELETE invitations/{id}` (soft) need the booking's pilot / instructor or club staff;
  `check_is_member` is a prepared statement. **Panel:** the passenger picker has its own list `vm.bkf_pax_members` (staff
  only — current members minus the pilot, the instructor and anyone already added) and REMEMBERS the typed text
  (`vm.bkf_pax_search_members`; ui-select single mode never turns free text into a value) — "Invite passenger" with nothing
  picked opens the form pre-filled from the LIVE picker text (`bkf_pax_live_search`; the refresh callback runs 250 ms late):
  an email → email (lower-cased), "First Last" → names, one word → first name, plus a hint. Duplicates are refused on both
  paths; Cancel resets `vm.new_pax` (it used to be `-1`, which broke the form); ONE `resend_invitation(rowOrIndex)` (v1 passes
  either), ONE `close_passenger_invitation`, ONE `get_passenger_status`; Refresh MERGES server rows on v2. Chips via
  `vm.bkf_pax_chip(p)`: Ready to fly / Invitation on save / Invited — awaiting reply / Declined (Resend shows for invited +
  declined). The booking card lists "First Last · Ready to fly / Invited / Declined". ⚠️ A REAL Postmark send returns a
  `DynamicResponseModel` (ArrayAccess, no "success" key): `$r["success"] == false` is `null == false` = TRUE — check
  `isset($r["success"])` (`Invitations::email_failed`); the log-only test transport returns an array and hides this.
  Tests: backend `PassengerInvitationsTest` (16), mocked `ih_e2e/bkf_pax.js` (50), real `ih_e2e/pax_real.js` (59:
  every add path, the wizard for a new person and for an account at another club, resend, resend-code, decline, remove
  (no email), delete; fixtures `php/pax_real_fixtures.php`).
- **When card (2026-11-04):** FROM date · start time on one row, TO date · end time on the next (`.bkf-grid--when`, two
  columns on phones too); the date buttons use `<ta-date-picker format="short">` ("Tue 3 Nov 2026", `ToAviateDatePicker.shortDate`).
  The TO date FOLLOWS the FROM date both ways until the user picks a TO date of their own (`vm.bkf_end_explicit`; an edited
  booking that already spans days starts explicit, decided only once the edit has loaded) and can never end before it starts.
  v2 offers all 48 half-hours: v1's hard-coded `business_hours` 09:00–22:30 clip (dateTimeRangePickerOptions) is `null` on the
  panel — there is NO per-club opening-hours setting; the only hours concept is the scheduler's displayed day
  (`settings.day_start/day_end`, defaults 07:00–22:00 widened by `club_booking_slots`), cached as `SchedulerV2Service.lastSettings`
  by GetDay and used by `vm.bkf_hours_note()` for a soft amber note ("Starts before / Ends after the hours the scheduler shows…
  you can still book"). The backend has no opening-hours rule either. Suite: mocked `ih_e2e/bkf_when.js`.
- **Potential solo (2026-11-03).** `kind` on the v2 scheduler is `maint > trial > solo > dual > hire`, where **solo =
  `bookings.solo = 1` OR the booking's lesson has `lessons.solo = 1`** (migration `2026_11_03_000003`; every reader guards on
  SHOW COLUMNS). A course/tuition booking with no instructor and no flag is `hire` (the old "course = solo" rule is gone); the
  instructor stays on a solo booking (dual check → solo). Payloads carry `solo` + `solo_source: 'booking'|'lesson'|null` (flag
  wins); the card shows a purple "Potential solo · <lesson>" pill. `lessons.solo` is the "Solo lesson" snazzy toggle on
  `lesson_form.html` (club + default courses; `GET lessons/course/{id}` and `bookings/next_lesson` carry it). `bookings.solo` is
  the `#field-solo` toggle in the panel's What card, **club staff only** (`vm.bkf_is_staff()`; the backend ignores the key from
  anyone else and v1 never sends it): it follows the chosen lesson's flag until touched, then the explicit choice stays; an edit
  shows the saved value as explicit; `bkf_solo_payload` sits next to `bkf_lesson_payload`. Audit trail tracks it ("Potential
  solo: 0 → 1"). `bookings/for_bookout` carries `solo` + `lesson_id`: a flagged dual booking pre-sets `vm.solo_intent =
  'student_solo'` (the provisional STUDENT SOLO airfield book-out) and fetches the pre-solo readiness in bookoutController; the
  AirfieldHub form itself has no solo field. Tests: `BookingSoloFlagTest` + `SchedulerV2Test`; E2E models
  `scratchpad/ih_e2e/bkf_solo.js`, `bkf_real_solo.js`, `bookout_solo.js`, `lesson_form_real.js`.
- **Leaving** (close ×, backdrop, Back, after save, after delete): `vm.v2_close(changed, when)` broadcasts
  `$rootScope.$broadcast('sv2:refresh', { date: 'YYYY-MM-DD', changed: bool, booking_id })` (the booking's date,
  else `?date`, else today) then `$state.go('dashboard.scheduler_v2', {}, { inherit: true })`. SchedulerV2Controller
  refetches / jumps on it.
- **CSS**: [css/booking-form.css](css/booking-form.css) (`.bkf-*`, scoped under `.bkf`, registered in index.html +
  Gruntfile). 460px / max 92vw on the left under the 50px header, full-width sheet ≤768px, slide-in honours
  reduced motion, `animation-fill-mode: backwards` on purpose (a persisting transform would trap the fixed popups).
- The v1 pages (`views/bookings/new_add_booking.html`, `new_edit_booking.html`, states `dashboard.add_booking`
  / `edit_booking` / `edit_from_bookout`) are untouched and keep their embedded calendar.

## Ground sessions: an instructor booked with no aircraft (owner, 9 Dec 2026; v2 only; not committed; no migration)

Owner: "the ability for an instructor to be booked WITHOUT an aircraft allocation - for instance, booked for groundschool",
by "the individual instructor themselves, and by any ops / admin / super-admin (and ToAviate staff)". His answers: the
student is OPTIONAL (nobody named = a title is required); diary only (never charged, no cancellation fee); afterwards
nothing (no brief, book-out or debrief; not in Hours Instructed or a training record). Contract + walks: scratch `ground/`
(`CONTRACT.md`, `BACKEND_DONE.md`, `fe/walk_real.js` 42, `fe/walk_sched.js`, `fe/walk_pages.js` 140, `fe/walk_mci.js` 20,
`fe/classic_smoke.js` 6; fixture `fe/fix.php make|clean`); endpoints `../backend/ops/design_endpoints/ground_sessions.md`.
- **What one IS (derived, no column):** `Bookings::is_ground($row)` / its SQL twin `Bookings::ground_sql($alias)`: an
  instructor, no aircraft, not maintenance, no voucher, no skill test. Never hand-write it. Nobody named = `user_id` equals
  `instructor_id` with a title in `description` (`ground_no_student`, `ground_title` strips the sync's `[BS:…]` tag);
  `self_instructor_refusal` lets exactly that through. Kind `ground` (order maint > trial > ground > solo > dual > hire);
  the words are "Ground session", never "lesson" / "flight". The Pilot Centre's 163 BookedScheduler rows with an instructor
  and no aircraft ARE ground sessions by this rule (about 24 of them are old "not available" blocks; owner, 9 Dec: the
  sync's time-off rule stays as it is). ⚠️ They were never drawn before: the v2 day and card were built only from bookings
  on aircraft; `scheduler/v2/day` now adds ground sessions itself (`Bookings::ground_rows`) on the instructor's row and
  keeps that instructor's row. Classic still never shows them.
- **Who (create, change, cancel-by-staff):** `Bookings::ground_may_manage` = the instructor themselves (their own live
  instructor row, `isClubInstructorOwn`) or McAccess `ops` (Ops staff, admins, super admins, ToAviate staff); anyone else
  `FORBIDDEN` reason `ground_not_allowed`. The named member may cancel theirs, never edit it.
- **Writes:** `POST bookings {ground: true, club_id, instructor_id, user_id?, description, start, end, course_id?,
  lesson_id?}` → `add_ground` (a body WITHOUT `ground` is exactly today's). `PUT bookings/{id}` leaving no aircraft →
  `ground_change` (`ground: true` on an ordinary booking takes its aircraft away: `ground_not_possible` when booked out,
  with a sheet, voucher, skill test, rental items or maintenance; passengers are soft-removed; the freed slot promotes its
  waiting list); a PUT giving a ground session an aircraft → the ordinary path with every ordinary rule (`ground_route`).
  Refusals are `VALIDATION_ERROR` + `field` with reasons `ground_club | ground_instructor | ground_member | ground_title |
  ground_times | ground_no_<aircraft | voucher | maintenance | solo | rental_items | passengers | waiting_list>`. Kept from
  ordinary bookings: the instructor's clash when someone ELSE books them and the person's overlapping booking, with today's
  override rules (an instructor booking themselves is not checked against their own diary, as with lessons). Skipped:
  everything about an aircraft or flying it (currency, airworthiness, double-booking rule, max future bookings, the
  new-member one-booking rule: a ground session neither is refused by them nor counts in them). E-mails on create only
  (member + instructor, ground wording, `.ics`); nobody named = no member e-mail.
- **Reads:** keys `ground`, `no_student`, `title` (day, card, `bookings/v2/upcoming`, the edit fetch; `title` also on the
  dashboard rows and Manage Club › Instructors); nobody named = pilot `{id: 0}`; `can_book_out / can_book_in /
  can_mark_no_show` false; Instructor Dashboard `state: 'ground'`; left OUT of briefings to give, the new-member place,
  re-allocate aircraft, Manage Club › Today; a fee claim on a cancelled one answers `NO_FEE`. A new reader that lists
  bookings "to fly" must exclude `ground_sql`.
- **Screens:** name one only through `SchedulerV2Service.isGround / groundWords` (My Account: `BookingsV2Data.isGround,
  groundNobody, groundTitle, groundWords`): "Ground session · <member, else title>". Colour `--ta-t-ground` #9d174d (wash
  `--ta-wash-ground`, night value in ta-night.css), icon `fa-chalkboard`. The v2 panel: `#field-ground` "With an aircraft" |
  "No aircraft: ground session" (`vm.bkf_ground`, `bkf_ground_offered()`, `bkf_set_ground()`; bodies `bkf_ground_body()` /
  `bkf_ground_put_body()`; refusals `bkf_ground_refused()`); an instructor who is not Ops / admin staff is fixed as the
  instructor. ⚠️ The edit fetch carries `ground: true`: never copy it onto an aircraft PUT (the panel deletes it). Scheduler
  library 1.4.0: chip, legend, phone "Ground sessions" group; a ground chip dragged onto anything but an instructor row is
  refused ("No aircraft: a ground session"); drags send `schedulerV2Controller.groundPayload` (no plane keys). TV library
  1.1.0. `<cancel-reason-fields no-fee>`. The dashboard's pill reads "No aircraft" with no action button.
- Tests `GroundSessionsTest` (15). Fixtures: `members.mute_booking_emails` defaults to 1, so an instructor fixture gets no
  e-mail unless it is set to 0.

## Planned maintenance: an aircraft booked out for maintenance ahead (owner, 9 Dec 2026; v2 only; not committed; no migration)

Owner: Ops / admin / super admins / ToAviate staff "book an aircraft out for maintenance": a 50-hour check on Friday for 6
hours, or an annual from 10 to 25 Jan; and for the bookings in the way, "the option to put bookings on waiting list or
re-allocate affected bookings to other aircraft of the same type when possible". It sits on what "Take offline" already
was: a `bookings` row with `maintenance_flight = 1`, which grounds the aircraft while it covers now
(`AircraftAirworthiness::grounding`). Walks: scratch `planmx/` (`walk.js` 100, `walk_due390.js` 9; `fix.php make|clean`);
endpoints `../backend/ops/design_endpoints/planned_maintenance.md`.
- **The rule:** `Models\PlannedMaintenance` (models/planned_maintenance.model.php): `sql($alias)` / `is_one($row)` = a
  maintenance booking of the AIRCRAFT (not waiting, real start before end, no instructor, booked by the person it is
  under); old rows with NULL / zero times are left out. `description($what, $notes)` writes "<what>" or "<what> — <notes>"
  and `read_description()` reads it back (an older Take-offline note reads as the what when it is one short line).
- **Routes** (`manage_club/v2/fleet/{club}/…`, `McFleet`; every write behind `offline_gate` = the Ops area): `GET
  planes/{plane}/maintenance_bookings` · `POST planes/{plane}/maintenance_preview` (nothing written) · `POST
  planes/{plane}/maintenance_bookings {from, until, what, notes?, affected, understood}` · `PUT
  maintenance_bookings/{booking}` · `POST maintenance_bookings/{booking}/cancel` (or DELETE; one covering now = Back
  online). ⚠️ The router reads at most 7 URL segments: never design a v2 route deeper than that. The fleet and aircraft
  reads carry `planned` (the next 3 per aircraft); `scheduler/v2/day` rows and the card carry `maintenance {what, notes,
  planned, can_manage}` (what / notes to staff only; members see "booked for maintenance").
- **Bookings in the way** (this club's, not booked out, not ended; a shared aircraft's other club is never touched; a
  booked-out one is listed apart): the person CHOOSES, nothing preselected, `affected: 'waiting_list' | 'reallocate'`
  (missing with bookings in the way = `VALIDATION_ERROR` field `affected`; `understood` missing = `CONFIRM_REQUIRED`).
  Re-allocate = another aircraft of the same type, free for the whole booking (any club's live bookings and maintenance),
  never hidden or out of service, and one the crew may fly: `BookoutSwitch::crew_why_not()` is THE crew rule (moved out of
  `fleet()`, unchanged). Never moved (they go to the waiting list with a `why`): a skill test's booking, an aircraft the
  member chose, one already waiting. Pilot and instructor are e-mailed either way. Changing or cancelling later promotes
  the waiting ones; the re-allocated ones stay on their new aircraft (`moved_away`, counted from the fleet audit lines).
  `Bookings::plane_maintenance` is now three pieces (`maintenance_in_the_way`, `move_for_maintenance`,
  `insert_maintenance_booking`) that Take offline also calls, unchanged in behaviour.
- **Screens:** ONE dialog `<flt-plan-dialog plan on-close on-saved>` (js/v2/mc_fleet/mc_fleet_plan.js, `FltPlan`,
  `_plan_dialog.html`, `.flt-plan*`): aircraft, what (the usual checks or typed), from / until with times or "Whole days",
  the length in words, the live preview with each booking's outcome, the two `.ta-opt` choices, the `.ta-oath` tick.
  Opened from What's due (bar action, row button; rows say "Maintenance booked · …"), one aircraft's "Planned maintenance"
  card (Change / Cancel asked in place; "Book the hangar slot" opens it with the next check filled in), and the
  scheduler's "Book maintenance" bar button (Ops area, `McRoles`); a maintenance chip's card offers Change / "Cancel
  maintenance" to Ops staff instead of Edit / Cancel.
- **Known, the owner's call (not changed):** the booking panel's "Free flight" tick ALSO writes `maintenance_flight = 1`,
  so `grounding` reads the aircraft as offline during that flight, a "force" book-out policy would block the crew's own
  free flight, and Back online (or cancelling a running maintenance) ends every maintenance row covering now, a running
  free flight included. A free flight a staff member booked for themselves alone is indistinguishable from planned
  maintenance by the rule above. A cancelled maintenance is archived like any cancellation (Cancellations panel, statistics).
- **A maintenance booking has NO pilot** (10 Dec 2026): `Bookings::insert_maintenance_booking` (planned maintenance and
  Take offline) writes `user_id = 0`; who booked it is `booked_by`. It carried the staff member as its pilot, so their My
  bookings and home listed the aircraft's maintenance as their own flying. Older rows (user = booked_by) still read as
  planned maintenance through `PlannedMaintenance::sql`.
- **A whole-day booking never opens the scheduler's whole 24 hours** (owner, 9 Dec 2026): `SchedulerV2::
  widen_hours_for_bookings` skips a booking from 00:00 to 23:59 or later (as it already skipped a block of a day or more
  over midnight); its chip fills whatever hours are shown. A booking that only reaches outside the hours (06:00–08:00,
  00:00–10:00) still widens them. `SchedulerV2Test::testAWholeDayBookingDoesNotWidenTheDay`; check scratch `planmx/wholeday.js`.
- Tests `PlannedMaintenanceTest` (11), `OfflineMaintenanceBookingTest`, `BookoutSwitchTest`.

## A date you can type: `<ta-date-type>` (owner, 12 Dec 2026; shared; not committed)

Owner, on the club's document forms: "it would be nice if you could type the date / change the numbers by hand ie: 12/02/2028 for
the expiry or just change the individual item rather than the cumbersome UI". [js/directives/taDateType.js](js/directives/taDateType.js)
(`.ta-dtype` in css/ta-base.css; registered in index.html, globbed by the Gruntfile): day / month / year boxes in one field,
`ng-model` = `'YYYY-MM-DD'` once they make a real date (`''` until then), the calendar (`ToAviateDatePicker.attach`) on a button.

- **Use it where a date is copied from a document or known by heart** (an expiry, a date of issue, a date of birth). Keep
  `<ta-date-picker>` where the day is CHOSEN (a booking's day, a day with busy dots).
- Attributes: `state="vm.st.x"` (written back: `'' | ok | part | bad | range`: read it in the form's own check, an unfinished
  date leaves the model `''`), `input-id` (the day box, for `<label for>`), `sr-label`, `min` / `max` (`max="{{ today }}"` reads
  "That date is in the future"), `echo="true"` ("Thu 1 Feb 2029 · in 2 years 1 month" under the boxes), `past-note="it has run
  out"`, `show-problem="vm.tried"` (say what is wrong before the field is left), `off`, `on-change`. It says what is wrong with
  a date itself ("February 2026 has 28 days"); the form only adds "this is needed".
- Typing: two digits move on; `/ . -` or a space moves on; Backspace in an empty box goes back; ↑ ↓ change one box; a click
  selects the box (so the year alone is changed by clicking it and typing); a whole date typed or pasted into any box is read
  (`12/02/2028`, `12.2.28`, `12 Feb 2028`, `2028-02-12`, `12022028`); day first; Tab skips the calendar button.
- ⚠️ The box is selected ON the click (mouse-up), never after a wait: a selection that arrives late swallows the first digit.
  No `ng-if` on the element (wrap it or use `ng-show`), as `<ta-date-picker>`.
- First used by Manage Club v2 › Members › Documents (the club's add / correct forms, redone the same day: the uploaded scan
  beside the form, Required and what is missing on each field, a medical's classes as ticks; notes in
  `../mockups/v2-build/manage-club/members-fe.md`, walk `../backend/dev/harness/member_medical_e2e/`).
- The members' own forms use it too (owner the same day: "lets fix them"): My Account › Licence (issued, expires, each
  rating), Medical (examination, each class), Differences (signed off on), Proof of ID (expiry) and the profile's date of
  birth. Pattern there: `state="vm.st.x"` (a repeated row: `state="r.$$st"`, the `$$` keeps it out of a JSON "has it changed"
  snapshot), `show-problem="vm.tried"` (set in save), `on-change="vm.clearErr('x')"`, and the form's own message hidden while
  the box says what is wrong itself (`ng-if="vm.errs.x && !vm.dOff(vm.st.x)"`). ⚠️ A half-typed date leaves the model `''`:
  an OPTIONAL date (the date of birth) must check the state before saving, or it saves "no date". Walk:
  `../backend/dev/harness/member_medical_e2e/own_forms_walk.js`.
- ⚠️ A separator typed straight after a box filled itself ("14" → the month, then ".") belongs to what was just typed: it
  must not move on again (`arrived` in the directive). Without it a date typed with separators over a date already there
  skipped a box (14.3.32 became 14/03/332).
- **A rating that doesn't expire** (owner, 12 Dec 2026): both licence forms ask ONE date per rating ("Valid until") or the tick
  "It doesn't expire", sent as `ratings[].no_expiry: true` with no date. Never send an empty date without it (the server saves
  that as today). The test date is no longer asked for. A rating or licence with no date reads "no expiry" / valid everywhere.

## Two clocks: the diary is club local time, aircraft times are UTC (owner, 12 Dec 2026; reviewed; not committed; 2 migrations)

The owner: everything is "based on 'local' time, but of course the aircraft times are ALWAYS UTC times ONLY". The API runs in UTC
(`api.php`, the MySQL session), bookings are stored as club wall-clock time, and until this build most comparisons used the UTC
clock: right all winter, an hour out in British Summer Time (and "today" was yesterday until 01:00). Everything below is kept in
`../backend/ops/plans/two_clocks/` (the two contracts, the three maps, each package's build report, the walks).
- **THE DIARY = club local time (Europe/London)**: a booking's start / end (maintenance bookings included), instructor time off,
  opening hours, slots, offered times' `start`, voucher slots, and every calendar DAY a person means (membership, document
  expiry, "today"). Server: `\ClubClock` (`classes/club_clock.class.php`): `now()`, `today()`, `has_started($t)`, `has_ended($t)`,
  `minutes_since($t)`, `instant($t)`, `is_today($t)`, `to_utc($t)`, `from_utc($utc)`, `ics($t)`. `\MembershipLive::today()` and
  `VoucherClaim::now()` now come from it.
- **THE AIRCRAFT CLOCK = UTC**: brakes off / on, take-off, landing, tracker data, logbooks, maintenance check / correction /
  release / pre-flight check times, swaps; and every stamp (`created_at`, `*_at`). Server: `\AircraftClock`
  (`classes/aircraft_clock.class.php`): `now()`, `today()`, `instant($utc)`, `is_future($utc, $grace)`, `has_passed($utc)`,
  `to_club($utc)`, `from_club($wall)`, `read($value, $marker)`, `moment($value, $marker)`.
- **Never** compare a diary value with `time()` / `date()` / `NOW()` / `CURDATE()` (bind `\ClubClock::now()` / `::today()`), an
  aircraft time with a local now, or one clock's value with the other's as they stand: carry one over, or compare real moments.
  A UTC stamp column keeps `NOW()`. Both classes share ONE test clock: `\ClubClock::$frozen` = a Unix timestamp (how a test
  stands in July) or a club wall-clock string.
- **Markers (migrations `2026_12_12_100000_plane_log_sheets_times_clock`, `2026_12_12_110000_aircraft_moment_clocks`; both change NO
  time; run before 28 March 2027).** `plane_log_sheets.times_clock` = `utc` | `club` | `unknown` (backfilled by the old
  provenance rule; NULL = by provenance); `time_clock` (`utc` | `club`, NULL = club) on `plane_maintenance_checks`,
  `logbook_hours_corrections`, `plane_crs`, `aircraft_checks` and their archive tables (book-out checks are stamped `utc` by the
  migration). Code behaves as before while a column is missing (`SheetClock::has_marker()`, `MaintenanceClock`).
- **Who stores what.** Tracker, splits of one, Add a flight, SkyDemon, matched workbook rows: UTC, `utc`. Workbook INSERTS:
  `unknown` (shown "as recorded" in summer; any comparison with one keeps the import's own digit / season-offset rules, never
  real moments). **v2 book-in typed times are UTC** when the page sends `times_utc: true` (an older copy of the page says "Club
  time", sends none and is stored `club`). Classic book-in: as typed, `club`: the classic pages are frozen and send what they
  always did. v2 Change a flight sends `times_utc: true`; the server carries the whole row to UTC (never a mixed row) and its
  booking gets the CLUB time of the flight. A v2 maintenance write is stamped `utc` by the server where it can tell (a
  `checked_by_licence` key, a check's own clock, v2-only routes); on three shared endpoints the page MUST send `utc: true`:
  `POST logbook_hours_corrections/{type}`, `POST plane_crs` without a check, `POST aircraft_checks` without a booking.
- **Reading a flight's times: `Models\SheetClock`** (`of_row`, `moments($row)` = the four times as real moments + `how` utc |
  club | kept, `utc($row)`, `clocks($ids)` once for many rows, `stamp(&$cols, $clock)` on EVERY write of a sheet's times). Night,
  night landings, weather, the CAA prefill, the examiner page, Today, matching ("Looks like yours", twins) all go through it.
  `PersonalLogbook::build()` rows carry `*_utc` + `times_how` beside the stored keys (classic prints the stored ones). A v2 read
  hands a page UTC under `<name>_utc` keys; a classic read is unchanged. A booking made or moved from a flight
  (`booking_span_of_flight`, `FlightEdits`, the import) gets club time. The book-out's departure moment is the BOOKING's start
  on the server (the v2 page no longer sends `flight_date`); `flight_date` = its UTC day; licence / medical / solo day gates
  use the club's day (`PlaneLogSheets::bookout_uk_today()`).
- **Pages: `TaClock`** (js/v2/core/clock.js). Every API answer carries `X-Server-Time` (Unix seconds) and `X-Club-Time`; the
  interceptor keeps them and the service carries time forward: `club()` / `clubDate()` / `clubToday()` / `clubNowString()` (the
  diary), `utc()` / `utcToday()` (aircraft), `clubOf(utc)` (how a stamp is SHOWN), `utcOf(wall)`, `every(scope, fn)` (pages that
  draw "now"). Never `moment()` / `new Date()` against a diary time; never a `Date` object in a request body. Before the first
  answer it is the device clock (classic unchanged). `McFmt.today()`, `InsCore.now()` and date pickers' "today" are the club's;
  a day beside a UTC time field is the UTC day. A typed aircraft time is `<ta-time not-after-now utc-day>` labelled "UTC"
  (`TaUtc` gives its default); where an aircraft time sits beside a booking the page says which is which.
- **Tests:** `ClubClockTest` + ten `Clock*Test.php` (149 tests; with the club zone set to UTC in a copy, every file fails).
  Whole suite 552 files: 3 fail, all before this build (`BookInCalculatorTest`'s golden check on real data, `ClubStatsEndpointTest`,
  `MemberDatesTest`). ⚠️ HTTP auth tests collide when files run in parallel (they pass alone). **Walks** (in the folder above):
  `e2e_real_writes.js` (28: real commits read back from the database), `f1_…` (115), `f2_…` (151), `f1_taclock_unit.js` (135 in
  three zones). To stand in July a walk fakes the browser with `page.clock` and rewrites the two clock HEADERS.
- **Known, not changed (owner's decisions):** old rows are not rewritten: 37 local bookings made from a tracker flight in summer
  sit an hour early; 7,494 summer workbook rows have an unknown clock; a few classic part-fitted days are a day early.
  G-BMTJ's live airframe hours rise 0.97 h to match its logbook once the migration runs (a correction typed in local time).
  All 28 `club_cron_schedules` rows are 'UTC' (daily jobs run an hour later by the club's clock in summer). The BookedScheduler
  sync fetches by UTC day but reconciles by local day (a booking wholly inside 00:00–01:00 on the window's first summer day
  could be archived as cancelled; untested: the sync is never run here). The shared booking panel's classic drag path, classic
  pages, SMS `reported_at`, My Schedule's "Out" time and the amend dialog's server-side "later than now" are as they were.

## Style reminders for edits

- Match existing formatting (this codebase uses 4-space indent, `var`, and plain
  named functions — follow the conventions of the file you're in).
- Don't strip the existing `console.log` lines (uglify removes them in prod).
- Don't reformat or "tidy" files you aren't otherwise changing.
- Keep changes minimal and local; this is production software for live flying clubs.
</content>
</invoke>
