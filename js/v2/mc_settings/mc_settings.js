/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Settings (Admin) · package `settings` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/settings.html (+ settings-world.js = the catalogue SW.SET, settings-ui.js, settings-pages.js,
   settings-notes.js). Contract: mockups/v2-build/manage-club/settings-be.md (+ settings-fix.md): every read and write is a
   v2 route under /api/v1/manage_club/v2/settings/{club}/…  Report: mockups/v2-build/manage-club/settings-fe.md.

   Four pages, ONE controller (McSettingsController in mc_settings_page.js), one template (views/v2/mc_settings/settings.html):
     • All settings      dashboard.v2.mc_settings          /manage_club/settings?card            (v1 dashboard.manage_club.settings)
                         the search, seven groups, a row per setting that saves by itself; deep link #<setting id>
                         (the v1 ?card=<card id> is translated); the job times open in place:
                         dashboard.v2.mc_settings_jobs     /manage_club/settings/automations     (v1 dashboard.manage_club.automations)
     • Changed recently  dashboard.v2.mc_settings_changes  /manage_club/settings/changes         (v2 only)
     • Opening hours and booking slots
                         dashboard.v2.mc_settings_hours    /manage_club/booking_slots            (v1 dashboard.manage_club.booking_slots)
     • How the club is paid
                         dashboard.v2.mc_settings_paid     /manage_club/settings/payments        (v2 only)
                         + Stripe's two return addresses   …/settings/stripe_return/:stripe_id · …/settings/stripe_refresh/:stripe_id
                           (v1 stripe_rtn / stripe_refresh; super admins)
   Who: the read answers `you.levels` and, per setting, `can` / `who`; only what is true is drawn and a quiet line says who can.
   Everything chosen from a list is <mc-pick>; nothing here uses a native <select>, alert, confirm or prompt.
   This file: the states, McSetLink (a #<id> carried across the design switch), McSettingsData (the API) and McSetCat (the
   frontend half of the catalogue: icons, sentences, the words people search for, the options' words, "what it affects").
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    var TPL = 'views/v2/mc_settings/settings.html';
    function st(name, url, data) {
        $stateProvider.state(name, { url: url, templateUrl: TPL, controller: 'McSettingsController', controllerAs: 'vm', reloadOnSearch: false, data: data });
    }
    // reading every page = the Ops, Accounting or Admin area (the server's read gate); the Stripe returns = super admins
    var READ = ['ops', 'accounting'];
    st('dashboard.v2.mc_settings', '/manage_club/settings?card', { mcArea: 'admin', mcOpen: READ, page: 'all' });
    st('dashboard.v2.mc_settings_changes', '/manage_club/settings/changes', { mcArea: 'admin', mcOpen: READ, page: 'changes' });
    st('dashboard.v2.mc_settings_jobs', '/manage_club/settings/automations', { mcArea: 'admin', mcOpen: READ, page: 'all', open: 'send-times' });
    st('dashboard.v2.mc_settings_hours', '/manage_club/booking_slots', { mcArea: 'admin', mcOpen: READ, page: 'week' });
    st('dashboard.v2.mc_settings_paid', '/manage_club/settings/payments', { mcArea: 'admin', mcOpen: READ, page: 'pay' });
    st('dashboard.v2.mc_settings_paid_return', '/manage_club/settings/stripe_return/:stripe_id', { mcArea: 'super_admin', page: 'pay', back: 'return' });
    st('dashboard.v2.mc_settings_paid_refresh', '/manage_club/settings/stripe_refresh/:stripe_id', { mcArea: 'super_admin', page: 'pay', back: 'refresh' });
    // 8 Dec 2026: back from Stripe's own sign-in ("connect the Stripe account the club already has")
    st('dashboard.v2.mc_settings_paid_existing', '/manage_club/settings/stripe_connect', { mcArea: 'super_admin', page: 'pay', back: 'existing' });
    DesignRoutesProvider.map('dashboard.manage_club.settings', 'dashboard.v2.mc_settings');
    DesignRoutesProvider.map('dashboard.manage_club.automations', 'dashboard.v2.mc_settings_jobs');
    DesignRoutesProvider.map('dashboard.manage_club.booking_slots', 'dashboard.v2.mc_settings_hours');
    DesignRoutesProvider.map('dashboard.manage_club.stripe_rtn', 'dashboard.v2.mc_settings_paid_return');
    DesignRoutesProvider.map('dashboard.manage_club.stripe_refresh', 'dashboard.v2.mc_settings_paid_refresh');
    DesignRoutesProvider.classic('dashboard.v2.mc_settings_changes', 'dashboard.manage_club.settings');
    DesignRoutesProvider.classic('dashboard.v2.mc_settings_paid', 'dashboard.manage_club.settings');
}]);

/* ═════════════ back from GoCardless (21 Nov 2026, Q91) ═════════════
   A reconnect started on How the club is paid returns HERE (/dashboard/v2/manage_club/settings/payments?code=…&state=…, or
   ?error=…&state=… when it was stopped at GoCardless) once the server's GOCARDLESS_V2_RETURN switch is on; until then
   GoCardless returns to the classic confirmation page as before. The state declares none of these params and the design
   switch's redirects keep only declared ones, so they are read from the address once, at boot, before the first state
   change, and kept for the page (sessionStorage toaviate_v2_gcl_oauth; McSettingsController reads it once). */
app.run(['$window', '$location', function ($window, $location) {
    try {
        if (!/\/manage_club\/settings\/payments\/?$/.test(String($window.location.pathname || ''))) { return; }
        var q = $location.search() || {};
        if (!q.state || (!q.code && !q.error)) { return; }
        $window.sessionStorage.setItem('toaviate_v2_gcl_oauth', JSON.stringify({ code: String(q.code || ''), state: String(q.state), error: String(q.error || ''), at: Date.now() }));
    } catch (e) {}
}]);

/* ═════════════ back from Stripe's sign-in (8 Dec 2026) ═════════════
   "Connect a Stripe account you already have" returns to /dashboard/v2/manage_club/settings/stripe_connect?code=…&state=…
   (or ?error=…&state=… when it was stopped at Stripe). Kept at boot for the page, for the same reason as GoCardless'. */
app.run(['$window', '$location', function ($window, $location) {
    try {
        if (!/\/manage_club\/settings\/stripe_connect\/?$/.test(String($window.location.pathname || ''))) { return; }
        var q = $location.search() || {};
        if (!q.state || (!q.code && !q.error)) { return; }
        $window.sessionStorage.setItem('toaviate_v2_stripe_oauth', JSON.stringify({ code: String(q.code || ''), state: String(q.state), error: String(q.error || ''), at: Date.now() }));
    } catch (e) {}
}]);

/* ═════════════ McSetLink — the setting a link asked for (#<id>) ═════════════
   A link to ONE setting is /manage_club/settings#<id> (FACTS (f): ids = the catalogue's). ui-router never reads the hash
   into the params, and the design switch's redirect from the classic URL drops it, so it is noted here as the transition
   starts and read once by the page. In-app links pass it as the '#' param: $state.go('dashboard.v2.mc_settings', {'#': id}). */
app.factory('McSetLink', McSetLink);
McSetLink.$inject = [];
function McSetLink() { return { pending: null }; }
app.run(['$rootScope', '$location', 'McSetLink', function ($rootScope, $location, McSetLink) {
    $rootScope.$on('$stateChangeStart', function (e, to, toParams) {
        if (!to || (to.name !== 'dashboard.manage_club.settings' && to.name !== 'dashboard.v2.mc_settings')) { return; }
        var h = (toParams && toParams['#']) || $location.hash();
        if (h) { McSetLink.pending = String(h); }
    });
}]);

/* ═════════════ McSettingsData — the package's API (settings-be.md) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McSettingsData', McSettingsData);
McSettingsData.$inject = ['$http', '$rootScope'];
function McSettingsData($http, $rootScope) {
    function base(club) { return '/api/v1/manage_club/v2/settings/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    function del(club, path) { return $http['delete'](base(club) + path).then(ok, bad); }
    /* a value for ?value= : a plain string as it is, anything else as JSON (the server JSON-decodes what it can) */
    function enc(v) { return angular.isString(v) ? v : JSON.stringify(v === undefined ? null : v); }
    return {
        read: function (club) { return get(club, ''); },
        impact: function (club, id, value, slotId) { return get(club, '/impact', { id: id, value: value === undefined ? undefined : enc(value), slot_id: slotId }); },
        save: function (club, id, body) { return put(club, '/values/' + encodeURIComponent(id), body); },
        changes: function (club, p) { return get(club, '/changes', p); },
        undo: function (club, id) { return post(club, '/changes/' + (+id || 0) + '/undo'); },
        week: function (club) { return get(club, '/week'); },
        addSlot: function (club, body) { return post(club, '/slots', body); },
        editSlot: function (club, id, body) { return put(club, '/slots/' + (+id || 0), body); },
        delSlot: function (club, id) { return del(club, '/slots/' + (+id || 0)); },
        orderSlots: function (club, ids) { return post(club, '/slots/order', { ids: ids }); },
        seedSlots: function (club) { return post(club, '/slots/seed'); },
        checks: function (club) { return get(club, '/checks'); },
        addCheck: function (club, body) { return post(club, '/checks', body); },
        editCheck: function (club, id, body) { return put(club, '/checks/' + (+id || 0), body); },
        delCheck: function (club, id) { return del(club, '/checks/' + (+id || 0)); },
        orderChecks: function (club, ids) { return post(club, '/checks/order', { ids: ids }); },
        seedChecks: function (club) { return post(club, '/checks/seed'); },
        report: function (club) { return get(club, '/report'); },
        saveReport: function (club, body) { return put(club, '/report', body); },
        sendReport: function (club) { return post(club, '/report/send'); },
        /* last night's PDF → a blob (the API streams it with the login, so a plain link can't open it) */
        reportFile: function (club, type) {
            return $http.get(base(club) + '/report_file/' + encodeURIComponent(type), { responseType: 'blob' }).then(function (res) {
                var b = res && res.data;
                return b && b.size && /pdf|octet/.test(b.type || 'application/pdf') ? { success: true, blob: b } : { success: false, error: 'NOT_FOUND', message: 'That PDF isn’t there.' };
            }, function () { return { success: false, error: 'NOT_FOUND', message: 'That PDF isn’t there.' }; });
        },
        jobs: function (club) { return get(club, '/jobs'); },
        saveJob: function (club, id, body) { return put(club, '/jobs/' + encodeURIComponent(id), body); },
        pay: function (club, fresh) { return get(club, '/payments', { fresh: fresh ? 1 : undefined }); },
        stripeLink: function (club, body) { return post(club, '/payments/stripe_link', body); },
        stripeReturn: function (club, stripeId) { return post(club, '/payments/stripe_return', { stripe_id: stripeId }); },
        stripeDashboard: function (club) { return post(club, '/payments/stripe_dashboard'); },
        stripeExistingLink: function (club) { return post(club, '/payments/stripe_existing_link', { confirm: true }); },
        stripeExistingReturn: function (club, code, state) { return post(club, '/payments/stripe_existing_return', { code: code, state: state }); },
        gcLink: function (club) { return post(club, '/payments/gocardless_link', { confirm: true }); },
        gcReturn: function (club, code, state) { return post(club, '/payments/gocardless_return', { code: code, state: state }); },
        /* a picture goes up first, as the classic page does (upload.php → saved_url, which the save names) */
        upload: function (file) {
            var fd = new FormData();
            fd.append('file', file);
            return $http.post($rootScope.uploadUrl, fd, { transformRequest: angular.identity, headers: { 'Content-Type': undefined } }).then(function (res) {
                var d = res.data;
                if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
                var path = d && (d.saved_url || d.temp_path);
                return path ? { success: true, path: path } : { success: false, error: 'INVALID_UPLOAD', message: (d && (d.message || d.error)) || 'That picture could not be uploaded. Try a PNG or a JPG.' };
            }, function () { return { success: false, error: 'INVALID_UPLOAD', message: 'That picture could not be uploaded. Check the connection and try again.' }; });
        }
    };
}

/* ═════════════ McSetCat — the frontend half of the catalogue (settings-world.js SW.SET) ═════════════
   The server's catalogue (Models\McSettings::catalogue) is the authority for every id, group, type, level, default, `can`,
   `who` and the value's words; this list adds what is only drawn: the icon, the ONE sentence that says what changing it does,
   the words people type to find it, each option's words + the line under it, where a link row goes, the set-up card's step,
   and "what it affects" (fx) built from the impact read's counts (null while they load: a line that needs a count waits). */
app.factory('McSetCat', McSetCat);
McSetCat.$inject = ['McFmt'];
function McSetCat(McFmt) {
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function N(n) { return (+n || 0).toLocaleString('en-GB'); }
    function P(n, w, ws) { return N(n) + ' ' + (+n === 1 ? w : (ws || w + 's')); }
    function has(c, k) { return !!c && c[k] !== undefined && c[k] !== null; }
    var GROUPS = [
        { id: 'club', t: 'The club', ic: 'fa-building', s: 'Its name, address and logo, and how people sign in' },
        { id: 'diary', t: 'Bookings and the diary', ic: 'fa-calendar-alt', s: 'Opening hours, slots, and who can book, change or cancel what' },
        { id: 'flying', t: 'Flying and aircraft rules', ic: 'fa-plane', s: 'Checks, flight times, and what stops a flight' },
        { id: 'members', t: 'Members', ic: 'fa-users', s: 'Joining, approval, and what a member needs before flying' },
        { id: 'money', t: 'Money and payments', ic: 'fa-pound-sign', s: 'VAT, invoices, fees, and how the club is paid' },
        { id: 'emails', t: 'Emails and reports', ic: 'fa-envelope-open-text', s: 'What is sent, to whom and when' },
        { id: 'connect', t: 'Connections', ic: 'fa-plug', s: 'The other systems the club is joined to' }
    ];
    /* the options of the choice settings: [value, label, the sentence under it, icon?] */
    var WHO3 = [['everyone', 'Everyone', 'Any member can'], ['staff', 'Instructors and admins', 'Members can’t; instructors and admins can'], ['admins', 'Admins only', 'Only the club’s admins can']];
    var STOP3 = [['allow', 'Let it through', 'Nothing is checked'], ['warn', 'Warn, then let it through', 'The person is told what is wrong and can carry on'], ['force', 'Stop it', 'It is refused; an admin can go ahead for them, with a reason']];
    var PRESETS = [[0, 'No limit'], [30, '30 minutes'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours'], [720, '12 hours'], [1440, '24 hours'], [2880, '48 hours'], [10080, '1 week']];
    var REASONS = [['no_show', 'No-show', 'Staff only: the pilot never turned up'], ['late_cancellation', 'Late cancellation', 'Staff only: cancelled too late to fill the slot'], ['pilot_unwell', 'Pilot unwell', ''], ['pilot_unavailable', 'Pilot unavailable', ''], ['other', 'Other', '']];
    var NEVER = ['Weather', 'Aircraft unserviceable', 'Instructor unavailable', 'Airfield closed', 'Airspace restriction'];
    var DAYS = [[1, 'Monday', 'Mon'], [2, 'Tuesday', 'Tue'], [3, 'Wednesday', 'Wed'], [4, 'Thursday', 'Thu'], [5, 'Friday', 'Fri'], [6, 'Saturday', 'Sat'], [7, 'Sunday', 'Sun']];
    var TD = [
        ['block_rounded', 'Brakes off to brakes on, rounded', 'To the nearest 5 minutes: 10:35 → 11:45 · 1:10', 'fa-clock'],
        ['block_exact', 'Brakes off to brakes on, to the minute', '10:33 → 11:47 · 1:14', 'fa-stopwatch'],
        ['airborne_rounded', 'Take-off to landing, rounded', 'To the nearest 5 minutes: 10:40 → 11:40 · 1:00', 'fa-plane-departure'],
        ['airborne_exact', 'Take-off to landing, to the minute', '10:38 → 11:41 · 1:03', 'fa-plane-arrival']
    ];
    function mins(n) { n = +n || 0; var p = PRESETS.filter(function (x) { return x[0] === n; })[0]; return p ? p[1] : n % 1440 === 0 ? (n / 1440) + ' days' : n % 60 === 0 ? (n / 60) + ' hours' : n + ' minutes'; }
    /* where a link row goes: a CLASSIC state name (the design switch opens its v2 page where there is one) or a v2 one */
    function go(state, params) { return { state: state, params: params || {} }; }

    /* ───── THE CATALOGUE (the mockup's SW.SET, in its order) ───── */
    var SET = [
        /* ── the club ── */
        { id: 'club-name', g: 'club', ic: 'fa-signature', t: 'Trading name', d: 'The name members see everywhere: the app, emails, invoices and the club-house TV.', kw: 'trading as title name of the club', req: 1, setup: 'Name the club' },
        { id: 'club-logo', g: 'club', ic: 'fa-image', t: 'Club logo', d: 'Shown on the club-house TV, on vouchers and certificates, and beside the club’s name.', kw: 'logo picture image badge brand', setup: 'Add the club’s logo', opt: 1 },
        { id: 'registered-address', g: 'club', ic: 'fa-map-marker-alt', t: 'Registered address', d: 'Printed on every invoice and credit note. An invoice can’t be raised without it.', kw: 'address postcode registered office', req: 1, setup: 'Give the registered address' },
        { id: 'club-email', g: 'club', ic: 'fa-at', t: 'Club email address', d: 'Where the office is told things (a rejected aircraft, a no-fly defect) and what members reply to.', kw: 'email address contact office ops', req: 1, setup: 'Give the office’s email address' },
        { id: 'club-website', g: 'club', ic: 'fa-globe', t: 'Website', d: 'Linked from the club’s emails and from the public voucher pages.', kw: 'website url web address link' },
        /* owner, 21 Nov 2026 (Q53): optional; hidden until the server has the column (available false) */
        { id: 'club-phone', g: 'club', ic: 'fa-phone-alt', t: 'Ops desk phone number', d: 'The number crews and members ring: it is in the texts and the overdue card on Today, on the pilot’s book-out and on the packages page. Leave it empty for none.', kw: 'phone telephone number ops desk office ring call contact mobile tel' },
        { id: 'two-step', g: 'club', ic: 'fa-shield-alt', t: 'Everyone must use two-step sign-in', d: 'Every member signs in with a code app or a passkey, and can’t use the app until they have set one up.', kw: '2fa two factor two-factor authentication passkey security sign in login',
            fx: function (c, a, b) {
                if (!b) { return [['fa-unlock', 'careful', 'Nobody is asked to set one up any more. Members who have a second step keep it.']]; }
                if (!has(c, 'members')) { return [['fa-user-clock', 'careful', 'A member with no second step is taken to the set-up page at their next click and can do nothing else until it is done.']]; }
                var out = [['fa-user-clock', 'careful', '<b>' + N(c.without_second_step) + ' of ' + P(c.members, 'member') + '</b> have no second step yet. From their next click each is taken to the set-up page and can do nothing else until it is done.']];
                if (c.members - c.without_second_step > 0) { out.push(['fa-check', 'ok', 'The ' + N(c.members - c.without_second_step) + ' who already have one are asked for their code or passkey once, then carry on.']); }
                return out;
            } },
        /* owner, 7 Dec 2026 (BACKEND_SECOND_FACTOR_POLICY_GUIDE.md): the two rules for the club's own staff; hidden until the
           server has the columns (available false). Counts: staff, without_second_step, minutes. */
        { id: 'two-step-admins', g: 'club', ic: 'fa-user-shield', t: 'Admins must use two-step sign-in', d: 'Super admins, admins and Manage Club staff can’t use the app until they have signed in with a code app or a passkey. Members and instructors are not asked.', kw: '2fa two factor two-factor authentication passkey security sign in login admin admins manager staff super admin',
            fx: function (c, a, b) {
                if (!b) { return [['fa-unlock', 'careful', 'Admins are no longer asked for a second step when they sign in. Those who have one keep it.']]; }
                if (!has(c, 'staff')) { return [['fa-user-clock', 'careful', 'An admin with no second step is taken to the set-up page and can do nothing else until it is set up.']]; }
                var out = [];
                if (c.without_second_step > 0) { out.push(['fa-user-clock', 'careful', '<b>' + N(c.without_second_step) + ' of ' + P(c.staff, 'admin') + '</b> ' + (c.without_second_step === 1 ? 'has' : 'have') + ' no second step yet. From their next click each is taken to the set-up page and can do nothing else until it is done.']); }
                if (c.staff - c.without_second_step > 0) { out.push(['fa-check', 'ok', 'The ' + N(c.staff - c.without_second_step) + ' who already have one are asked for their code or passkey once, then carry on.']); }
                out.push(['fa-info-circle', 'ok', 'Members and instructors notice nothing.']);
                return out;
            } },
        { id: 'two-step-documents', g: 'club', ic: 'fa-id-card', t: 'Two-step to open members’ documents', d: 'Admins and instructors confirm with their code or passkey before a member’s licence, medical or proof of ID scan opens. One confirmation lasts 15 minutes.', kw: '2fa two factor two-factor authentication passkey security documents licence medical proof of id poid scan sensitive decrypt view admin instructor staff',
            fx: function (c, a, b) {
                if (!b) { return [['fa-unlock', 'careful', 'Staff open a member’s scans with their password again, as before.']]; }
                var mins = has(c, 'minutes') ? c.minutes : 15;
                if (!has(c, 'staff')) { return [['fa-user-clock', 'careful', 'Staff with no second step can’t open a member’s scans until they set one up.']]; }
                var out = [];
                if (c.without_second_step > 0) { out.push(['fa-user-clock', 'careful', '<b>' + N(c.without_second_step) + ' of ' + P(c.staff, 'admin and instructor', 'admins and instructors') + '</b> ' + (c.without_second_step === 1 ? 'has' : 'have') + ' no second step yet. They can’t open a member’s scans until they set one up. Everything else works as today.']); }
                if (c.staff - c.without_second_step > 0) { out.push(['fa-check', 'ok', 'The ' + N(c.staff - c.without_second_step) + ' who already have one confirm with a code or passkey, then open scans for ' + mins + ' minutes without being asked again.']); }
                out.push(['fa-info-circle', 'ok', 'Members opening their own documents notice nothing.']);
                return out;
            } },
        { id: 'company', g: 'club', ic: 'fa-landmark', t: 'Registered company', d: 'The company’s legal name and number, as registered. They are printed on invoices.', kw: 'company name number companies house limited ltd' },
        { id: 'country-currency', g: 'club', ic: 'fa-flag', t: 'Country and currency', d: 'Every price, invoice and payment of the club is in this currency.', kw: 'country currency pounds gbp euro' },
        { id: 'home-airfield', g: 'club', ic: 'fa-broadcast-tower', t: 'Home airfield', d: 'Where the club’s aircraft live. Book-outs go to this airfield’s tower.', kw: 'airfield base home egld denham tower', to: 'Ops → Airfield → Tower board and pilot form', go: go('dashboard.v2.mc_airfield', { tab: 'setup' }) },
        { id: 'staff-roles', g: 'club', ic: 'fa-user-shield', t: 'Who is an admin, an instructor or staff', d: 'A role is given on the person’s own page, never here.', kw: 'who can roles admin manager super admin instructor staff permissions access', to: 'Ops → Members → one member → Roles', go: go('dashboard.manage_club.members') },

        /* ── bookings and the diary ── */
        { id: 'opening-hours', g: 'diary', ic: 'fa-door-open', t: 'Opening hours', d: 'The scheduler shades the time outside them and the booking form warns. A booking is never refused by this.', kw: 'opening hours open closed times weekdays sunday shut', page: 'week', setup: 'Set the opening hours' },
        { id: 'booking-slots', g: 'diary', ic: 'fa-th-large', t: 'Booking slots', d: 'The fixed times a member without free booking may book, and the columns of Find a slot.', kw: 'slots booking slots time slots morning afternoon restricted free booking', page: 'week', setup: 'Choose the booking slots', opt: 1 },
        { id: 'max-future-bookings', g: 'diary', ic: 'fa-layer-group', t: 'Bookings a member may hold ahead', d: 'For members without free booking. Instructors and admins are never limited.', kw: 'max future bookings limit how many bookings ahead hold', unit: ['booking', 'bookings'], zero: 'No limit',
            fx: function (c, a, b) {
                if (!(b && (!a || b < a))) { return [['fa-check', 'ok', 'Nobody loses a booking.']]; }
                if (!has(c, 'over_limit')) { return [['fa-users', 'careful', 'Members holding more than ' + b + ' keep them, and can’t add another until they are under the limit.']]; }
                return c.over_limit ? [['fa-users', 'careful', '<b>' + P(c.over_limit, 'member') + '</b> ' + (+c.over_limit === 1 ? 'holds' : 'hold') + ' more than ' + b + ' today. They keep them, and can’t add another until they are under the limit.']]
                    : [['fa-check', 'ok', 'Nobody holds more than ' + b + ' today. Nobody loses a booking.']];
            } },
        { id: 'slot-aircraft-choice', g: 'diary', ic: 'fa-hand-pointer', t: 'Members on slots choose their aircraft', d: 'For a solo slot booking. Off: the club picks the aircraft, and can re-allocate it.', kw: 'aircraft selection choose aircraft pick slot allocate',
            fx: function (c, a, b) { return b ? [['fa-plane', 'quiet', 'Find a slot shows each free aircraft and the member picks one.'], ['fa-random', 'careful', '“Re-allocate aircraft” on the scheduler still moves bookings when it is run.']] : [['fa-plane', 'quiet', 'Members book a slot and a type; the club’s rule picks the aircraft.']]; } },
        { id: 'find-a-slot-grid', g: 'diary', ic: 'fa-th', t: 'Find a slot shows the grid only', d: 'Hides the list view, so everyone sees a row per day and a column per slot, on phones too.', kw: 'find a slot grid list view' },
        { id: 'instructor-confirms', g: 'diary', ic: 'fa-clipboard-check', t: 'An instructor confirms a student’s booking', d: 'A student’s booking with an instructor waits as a request until that instructor says yes.', kw: 'who can confirm confirmation approve lesson request pending instructor confirm',
            fx: function (c, a, b) {
                if (b) { return [['fa-hourglass-half', 'careful', 'New bookings by students with an instructor wait for a yes.' + (has(c, 'ahead') ? (+c.ahead ? ' The ' + P(c.ahead, 'booking') + ' already in the diary ' + (+c.ahead === 1 ? 'is' : 'are') + ' not touched.' : ' No booking is in the diary yet.') : ' Bookings already in the diary are not touched.')], ['fa-envelope', 'quiet', 'Each instructor is emailed their requests.']]; }
                var out = [['fa-check', 'ok', 'New bookings are confirmed at once.']];
                if (has(c, 'requests_waiting') && c.requests_waiting) { out.push(['fa-hourglass-half', 'careful', '<b>' + P(c.requests_waiting, 'request') + '</b> waiting now stay waiting until answered.']); }
                return out;
            } },
        /* Q64 (courses package, 21 Nov 2026): Models\McCourses::enrolment_refusal; the Courses → Students tab links here */
        { id: 'enrolled-courses-only', g: 'diary', ic: 'fa-user-graduate', t: 'Members book lessons only on courses they are enrolled on', d: 'Off: a member can book any course, and booking one enrols them. On: they choose only from the courses they are on.', kw: 'course enrolled enrolment enrol student lesson booking course list who can book courses training',
            fx: function (c, a, b) {
                if (!b) { return [['fa-unlock', 'careful', 'Members can book any course again. Booking a course they are not on enrols them, and its enrolment fee is invoiced after their first flight on it.']]; }
                var out = [];
                if (has(c, 'members_not_enrolled')) {
                    out.push(c.members_not_enrolled
                        ? ['fa-user-clock', 'careful', '<b>' + P(c.members_not_enrolled, 'member') + '</b> ' + (+c.members_not_enrolled === 1 ? 'has' : 'have') + ' ' + P(c.bookings_not_enrolled, 'booking') + ' ahead on a course they are not enrolled on. They keep ' + (+c.bookings_not_enrolled === 1 ? 'it' : 'them') + '; moving one to another course they are not on is refused.']
                        : ['fa-check', 'ok', 'No member has a booking ahead on a course they are not enrolled on.']);
                }
                out.push(['fa-ban', 'careful', 'A member booking their own lesson can choose only a course they are enrolled on' + (has(c, 'enrolled') ? ' (' + P(c.enrolled, 'student') + ' ' + (+c.enrolled === 1 ? 'is' : 'are') + ' enrolled today)' : '') + '. Another course is refused with “Ask the club to enrol you.”']);
                out.push(['fa-user-shield', 'quiet', 'Instructors and admins still book anyone on any course, which enrols them.']);
                out.push(['fa-check', 'ok', 'A booking with no course, a voucher flight and the solo hirers’ check flights are not affected.']);
                return out;
            } },
        { id: 'hide-instructors', g: 'diary', ic: 'fa-user-slash', t: 'Hide instructors who aren’t working that day', d: 'On the scheduler. Anyone can show them all for themselves; an instructor always sees their own row.', kw: 'hide unavailable instructors scheduler rows day off holiday' },
        { id: 'double-booking', g: 'diary', ic: 'fa-clone', t: 'Who can add a second booking on a taken slot', d: 'A second booking goes on that aircraft’s waiting list. Moving one back to a free slot is always allowed.', kw: 'double booking waiting list overbook second booking taken slot', opts: WHO3,
            fx: function (c) {
                return [['fa-clone', 'ok', has(c, 'waiting') ? (c.waiting ? 'The <b>' + P(c.waiting, 'booking') + '</b> on a waiting list today stay where they are.' : 'No booking is on a waiting list today.') : 'Bookings already on a waiting list stay where they are.'],
                    ['fa-ban', 'quiet', 'Someone not allowed sees “Slot taken” and the booking is not made.']];
            } },
        { id: 'name-visibility', g: 'diary', ic: 'fa-eye', t: 'Who sees names on the scheduler', d: 'Everyone always sees their own bookings; an instructor always sees their own lessons.', kw: 'who can see booking name visibility privacy names hidden booked',
            /* Ops staff see names too (owner, 21 Nov 2026, Q11 a: "Ops staff are club staff"; SchedulerV2::viewer_level) */
            opts: [['everyone', 'Everyone', 'Every member sees who has booked what'], ['free_booking', 'Members with free booking, instructors, Ops staff and admins', 'Other members see “Booked”'], ['staff_only', 'Instructors, Ops staff and admins only', 'Members see “Booked” on everyone else’s bookings']],
            fx: function (c, a, b) {
                return b === 'everyone' ? [['fa-eye', 'careful', 'All' + (has(c, 'members') ? ' <b>' + P(c.members, 'member') + '</b>' : ' members') + ' see names again, on the scheduler and on a booking’s card.']]
                    : [['fa-eye-slash', 'careful', 'Members who lose the names see “Booked”, with no description, passengers or lesson.'], ['fa-tv', 'quiet', 'The club-house TV has its own choice (Schedule display).']];
            } },
        { id: 'edit-limits', g: 'diary', ic: 'fa-history', t: 'How long after it ends a booking can be changed', d: 'After this, the booking can’t be edited or cancelled by that role. Club super admins are never limited.', kw: 'who can edit window time limit change cancel after booking ended', ed: 'limits' },
        { id: 'cancellation-fees', g: 'diary', ic: 'fa-receipt', t: 'Cancellation fees', d: 'What the club MAY charge for a no-show or a late cancellation. Never automatic: staff decide each time.', kw: 'who can charge waive cancellation fee no-show no show late cancellation charge fine penalty', ed: 'fees' },
        { id: 'schedule-display', g: 'diary', ic: 'fa-tv', t: 'The club-house TV', d: 'What the screen in the club house shows, and which day.', kw: 'tv schedule display screen clubhouse television', to: 'Ops → Schedule display (TV)', go: go('dashboard.manage_club.schedule_display') },
        { id: 'voucher-bookings', g: 'diary', ic: 'fa-ticket-alt', t: 'Voucher flights in the diary', d: 'Who confirms a date asked for with a voucher, and how many voucher flights a day.', kw: 'voucher requests routing confirm trial flight daily limit max voucher flights per day', to: 'Admin → Voucher setup → Rules', go: go('dashboard.v2.mc_voucher_setup', { tab: 'rules' }) },

        /* ── flying and aircraft rules ── */
        { id: 'time-display', g: 'flying', ic: 'fa-stopwatch', t: 'How flight times are shown', d: 'On the flights list, journey logs, Claim a Flight and debriefs. Display only: charging is set on each aircraft.', kw: 'time display flight times brakes airborne rounded exact block', opts: TD,
            fx: function () { return [['fa-eye', 'careful', 'Everyone sees flight times this way from now. Anyone can still switch for themselves with “Times” on a page.'], ['fa-pound-sign', 'ok', 'No invoice, logbook or aircraft hour changes: this is how times are SHOWN.'], ['fa-graduation-cap', 'quiet', 'Training records always use brakes off to brakes on.']]; } },
        { id: 'unairworthy-booking', g: 'flying', ic: 'fa-calendar-times', t: 'Booking an aircraft with a paperwork problem', d: 'Insurance lapsed, a certificate expired, or the aircraft taken offline, when someone books it.', kw: 'airworthiness insurance arc cofa expired grounded booking policy block warn', opts: STOP3,
            fx: function (c, a, b) {
                if (b === 'force') {
                    var line = 'A member can’t book such an aircraft.';
                    if (has(c, 'aircraft_with_problem')) {
                        var regs = (c.aircraft || []).map(function (x) { return esc(x.registration); }).filter(Boolean).join(', ');
                        line += c.aircraft_with_problem ? ' <b>' + P(c.aircraft_with_problem, 'aircraft', 'aircraft') + '</b> ' + (+c.aircraft_with_problem === 1 ? 'has' : 'have') + ' a problem today' + (regs ? ' (' + regs + ')' : '') + ', with ' + P(c.bookings_ahead_on_them, 'booking') + ' ahead: they stay, and are flagged.' : ' No aircraft has a problem today.';
                    }
                    return [['fa-ban', 'careful', line], ['fa-user-shield', 'quiet', 'An admin can still make the booking, with a reason.']];
                }
                return b === 'warn' ? [['fa-exclamation-triangle', 'careful', 'The person booking is told what is wrong, and can carry on.']] : [['fa-unlock', 'careful', 'Nothing is checked when booking.']];
            } },
        { id: 'unairworthy-bookout', g: 'flying', ic: 'fa-plane-slash', t: 'Booking out an aircraft with a paperwork problem', d: 'The same check, at the moment the aircraft is booked out to fly.', kw: 'airworthiness insurance book out bookout policy block warn expired', opts: STOP3,
            fx: function (c, a, b) {
                if (b === 'force') {
                    var out = [['fa-ban', 'careful', 'The book-out is refused until the paperwork is in date, or an admin goes ahead with a reason.']];
                    if (has(c, 'aircraft_with_problem') && c.aircraft_with_problem) { out.push(['fa-plane', 'quiet', '<b>' + P(c.aircraft_with_problem, 'aircraft', 'aircraft') + '</b> ' + (+c.aircraft_with_problem === 1 ? 'has' : 'have') + ' a problem today.']); }
                    return out;
                }
                return b === 'warn' ? [['fa-exclamation-triangle', 'careful', 'The pilot is told and must tick that they have read it.']] : [['fa-unlock', 'careful', 'Nothing is checked at book-out.']];
            } },
        { id: 'pilot-checks-bookout', g: 'flying', ic: 'fa-user-check', t: 'Checking the pilot at book-out', d: 'Membership, licence, medical, currency and, for a student solo, the course’s requirements.', kw: 'pilot checks book out currency licence medical membership pre-solo requirements',
            opts: [['allow', 'Don’t check', 'The pilot books out whatever their papers say'], ['warn', 'Warn, then let it through', 'The pilot is told what is missing and can carry on'], ['force', 'Stop it', 'Refused until put right; lapsed currency can be declared; an admin can go ahead with a reason']],
            fx: function (c, a, b) {
                if (b === 'force') { return [['fa-user-times', 'careful', has(c, 'papers_not_checked') ? (c.papers_not_checked ? '<b>' + P(c.papers_not_checked, 'member') + '</b> with a booking this week would be stopped today (a medical or licence the club has not checked).' : 'Nobody with a booking this week would be stopped today.') : 'A pilot whose medical or licence the club has not checked is stopped.'], ['fa-user-shield', 'quiet', 'An admin can book them out, with a reason that is kept.']]; }
                return b === 'warn' ? [['fa-exclamation-triangle', 'careful', 'The pilot is told what is missing and can carry on.']] : [['fa-user-check', 'careful', 'Nobody is stopped at book-out by their papers.']];
            } },
        { id: 'solo-hire-currency', g: 'flying', ic: 'fa-user-clock', t: 'Stop solo bookings when a hirer is out of currency', d: 'Off: they are warned and may still book. On: refused, at the booking and at book-out.', kw: 'solo hire currency check flight overdue 28 day rule not current',
            fx: function (c, a, b) {
                return b ? [['fa-user-times', 'careful', (has(c, 'out_of_currency') ? '<b>' + P(c.out_of_currency, 'hirer') + '</b> ' + (+c.out_of_currency === 1 ? 'is' : 'are') + ' out of currency today. ' : '') + 'Solo bookings ahead stay; a hirer out of currency can’t add one, or book out, without an instructor.'], ['fa-user-shield', 'quiet', 'An admin or a super admin can still go ahead for them, with a reason.']]
                    : [['fa-exclamation-triangle', 'careful', 'A hirer out of currency is warned, and the booking goes through.']];
            } },
        { id: 'check-types', g: 'flying', ic: 'fa-tasks', t: 'Pre-flight check types', d: 'The checks a pilot records before flying: one for the first flight of the day, one for later flights.', kw: 'check a transit check pre-flight preflight daily inspection check types', ed: 'checks' },
        /* the three stored values mean, since 21 Nov 2026 (QUESTIONS.md Q47; backend Models\ClaimTimes "Who may amend"): admins = Ops
           staff, admins and super admins, on Claim a Flight and at book-in; staff = those, plus instructors only while booking that flight in */
        { id: 'claim-times', g: 'flying', ic: 'fa-user-edit', t: 'Who can amend a tracked flight’s times', d: 'Before a pilot claims it: on Claim a Flight, or while booking the flight in. Every change needs a reason and the tracker’s times are kept.', kw: 'amend times claim a flight tracker times correct edit book-in instructors ops staff',
            opts: [['off', 'Off', 'The tracker’s times stand'], ['admins', 'Ops staff and admins', 'On Claim a Flight and at book-in'], ['staff', 'Ops staff and admins, and instructors at book-in', 'Instructors only while booking that flight in']],
            fx: function (c, a, b) { return b === 'off' ? [['fa-lock', 'careful', 'Nobody can amend times any more. Flights already amended keep their amended times.']] : [['fa-pound-sign', 'careful', 'Amended times are what is charged and logged, in the logbooks and the aircraft’s hours.'], ['fa-history', 'ok', 'Each change is kept with who, when and why, and can be put back until the flight is claimed.']]; } },
        { id: 'flight-tracks', g: 'flying', ic: 'fa-route', t: 'Who can replay a flight’s track', d: 'Its route, height and speed. Photos, notes and debriefs stay with the crew and instructors either way.', kw: 'flight tracks replay track privacy who can see map',
            opts: [['crew_once_booked_in', 'The crew, once booked in', 'Other members see only where the aircraft is until then'], ['all_members', 'All club members', 'Any member can replay any club flight']],
            fx: function (c, a, b) { return b === 'all_members' ? [['fa-eye', 'careful', 'All' + (has(c, 'members') ? ' <b>' + P(c.members, 'member') + '</b>' : ' members') + ' can replay every club flight, past ones too.']] : [['fa-eye-slash', 'careful', 'Only the crew and staff replay a flight once it is booked in.']]; } },
        { id: 'pre-solo', g: 'flying', ic: 'fa-user-graduate', t: 'What a student needs before a first solo', d: 'Each course owns its own list: medical, questionnaire, exam.', kw: 'pre-solo requirements solo checklist student medical exam questionnaire', to: 'Admin → Courses → a course → Requirements', go: go('dashboard.manage_club.courses') },
        { id: 'aircraft-rules', g: 'flying', ic: 'fa-plane', t: 'Each aircraft’s own rules', d: 'Its price, how it is charged, who may fly it, and whether it needs a first-flight check.', kw: 'aircraft price rate charge tacho hobbs check a required per aircraft requirements', to: 'Ops → Aircraft → one aircraft', go: go('dashboard.manage_club.planes') },
        { id: 'fuel-oil-rules', g: 'flying', ic: 'fa-gas-pump', t: 'Fuel and oil a pilot pays for', d: 'Whether the club pays back in full or up to its home price, and the price from each day.', kw: 'fuel oil lubricant receipts home price reimbursement pay back litre quart', to: 'Ops → Fuel and oil → The rules', go: go('dashboard.manage_club.receipt_approval') },
        { id: 'safety', g: 'flying', ic: 'fa-shield-alt', t: 'Safety settings', d: 'The safety post holders, report types, and what must be acknowledged.', kw: 'safety sms post holders safety manager head of training hazard', to: 'Safety → Settings', go: go('dashboard.manage_club.sms_settings') },

        /* ── members ── */
        { id: 'new-member-bookings', g: 'members', ic: 'fa-user-plus', t: 'What a new member can book before approval', d: 'Hiring an aircraft alone always waits for approval. Voucher and trial flights are not affected.', kw: 'who can book new member unapproved approval check flight first booking one at a time',
            opts: [['one_dual', 'One booking with an instructor at a time', 'So the check flight can go in the diary; once flown, they can book the next'], ['none', 'Nothing', 'They can’t book until an admin approves them']],
            fx: function (c, a, b) {
                if (!has(c, 'unapproved')) { return b === 'none' ? [['fa-user-clock', 'careful', 'Members waiting for approval keep a booking they already hold; none can add one.']] : [['fa-user-clock', 'ok', 'Members waiting for approval can each book one lesson.']]; }
                if (!c.unapproved) { return [['fa-check', 'ok', 'Nobody is waiting for approval today.']]; }
                return b === 'none' ? [['fa-user-clock', 'careful', '<b>' + P(c.unapproved, 'member') + '</b> ' + (+c.unapproved === 1 ? 'is' : 'are') + ' waiting for approval.' + (c.unapproved_with_booking ? ' The ' + N(c.unapproved_with_booking) + ' who already hold a booking keep it;' : '') + ' none can add one.']]
                    : [['fa-user-clock', 'ok', 'The <b>' + P(c.unapproved, 'member') + '</b> waiting for approval can each book one lesson.']];
            } },
        { id: 'payment-method-to-book', g: 'members', ic: 'fa-credit-card', t: 'A member needs a payment method to book', d: 'A direct debit or a saved card, before booking themselves on a flight that is charged. Admins can go ahead for them.', kw: 'require payment method card direct debit mandate to book',
            fx: function (c, a, b) { return b ? [['fa-credit-card', 'careful', (has(c, 'without_method') ? '<b>' + P(c.without_method, 'member') + '</b> ' + (+c.without_method === 1 ? 'has' : 'have') + ' neither today. ' : '') + 'Bookings ahead stay; a member without one is asked to add one before the next.']] : [['fa-unlock', 'careful', 'Anyone can book, and pays at book-in.']]; } },
        /* owner, 22 Nov 2026 ("take membership renewals up to 2 weeks prior to expiry … default it to 14 days"): Members::renewal_window_days;
           hidden until clubs.renewal_take_days exists (available false); the impact read counts what the window takes in (renewal_window_preview) */
        { id: 'renewal-take-days', g: 'members', ic: 'fa-calendar-check', t: 'How early an automatic renewal is taken', d: 'The payment for a membership that renews by itself is taken this many days before it ends. The new period still starts on the old end date, so paying early costs the member no days.',
            kw: 'renewal renew early take payment days before expiry ends direct debit card automatic renewal window', unit: ['day before it ends', 'days before it ends'], zero: 'The day before it ends',
            fx: function (c, a, b) {
                var rd = has(c, 'reminder_days') ? +c.reminder_days : 14, out = [];
                if (has(c, 'paused') && c.paused) { out.push(['fa-pause-circle', 'careful', 'ToAviate has paused the club’s renewals: nothing is taken until they are back on.']); }
                else if (has(c, 'due')) {
                    if (+c.due) {
                        out.push(['fa-sync-alt', 'careful', '<b>' + P(c.due, 'membership') + '</b> ' + (+c.due === 1 ? 'ends' : 'end') + ' within ' + P(b, 'day') + ' and ' + (+c.due === 1 ? 'renews' : 'renew') + ' automatically' + (has(c, 'due_words') ? ' (' + esc(c.due_words) + ')' : '') + '.']);
                        out.push(['fa-clock', 'quiet', (+c.next_run ? 'The next run takes <b>' + N(c.next_run) + '</b>' + (has(c, 'next_run_words') ? ' (' + esc(c.next_run_words) + ')' : '') + '.' : 'The next run takes none of them.')
                            + (+c.later ? ' ' + N(c.later) + ' more ' + (+c.later === 1 ? 'waits' : 'wait') + ' until ' + rd + ' days after ' + (+c.later === 1 ? 'its' : 'their') + ' reminder' + (c.first_charge_on ? ', the first on ' + McFmt.day(c.first_charge_on) : '') + '.' : '')
                            + (+c.by_hand ? ' ' + N(c.by_hand) + ' can no longer be told in time and ' + (+c.by_hand === 1 ? 'is' : 'are') + ' asked to renew by hand, as today.' : '')]);
                    } else {
                        out.push(['fa-check', 'ok', 'No membership that renews by itself ends within ' + P(b, 'day') + ' today, so the next run takes nothing early.']);
                    }
                }
                out.push(['fa-calendar-check', 'ok', 'The new period starts on the old end date, never on the day it is paid: a yearly membership ending on 12 Dec 2026 runs to 12 Dec 2027.']);
                out.push(['fa-envelope', 'quiet', 'Members are emailed ' + rd + ' days before the payment, so about ' + (rd + (+b || 0)) + ' days before their membership ends. Anyone already told keeps the day their email named.']);
                if (+b > 14) { out.push(['fa-info-circle', 'quiet', 'A monthly membership is never taken more than 14 days early, and a quarterly one never more than 45.']); }
                return out;
            } },
        { id: 'membership-types', g: 'members', ic: 'fa-id-card', t: 'Membership types and prices', d: 'What each membership costs, what it includes, and who can join it.', kw: 'membership types tiers price subscription annual monthly', to: 'Admin → Memberships', go: go('dashboard.manage_club.memberships') },
        { id: 'renewals', g: 'members', ic: 'fa-sync-alt', t: 'Membership renewals', d: 'How many days before the payment the member is emailed, and whether renewals are running.', kw: 'renewal reminder days auto renew automatic renewals paused', to: 'Admin → Memberships → Renewals & terms', go: go('dashboard.v2.mc_membership_renewals') },
        { id: 'terms', g: 'members', ic: 'fa-file-contract', t: 'Membership terms, passenger terms and privacy policy', d: 'The three documents people agree to. Replacing one tells every member.', kw: 'terms and conditions t&cs privacy policy passenger terms pdf upload', to: 'Ops → Documents → Club documents', go: go('dashboard.manage_club.documents') },
        { id: 'instructor-rules', g: 'members', ic: 'fa-chalkboard-teacher', t: 'Instructors', d: 'What each teaches, when they work, and their own daily limit of voucher flights.', kw: 'instructors availability courses teach voucher limit per day', to: 'Ops → Instructors', go: go('dashboard.manage_instructor_bookings') },

        /* ── money and payments ── */
        { id: 'payments', g: 'money', ic: 'fa-university', t: 'How the club is paid', d: 'Card payments, direct debit and the card machine: what is connected and what each one pays for.', kw: 'stripe gocardless direct debit card payments connect payouts bank payment mode live test sandbox card machine', page: 'pay', setup: 'Connect card payments and direct debit' },
        { id: 'vat', g: 'money', ic: 'fa-percent', t: 'VAT', d: 'Whether the club charges VAT, its number and its rate. It is added to every invoice raised from then on.', kw: 'vat registered vat number vat rate tax 20%', ed: 'vat', setup: 'Say whether the club charges VAT' },
        { id: 'collection-day', g: 'money', ic: 'fa-calendar-check', t: 'How often direct debits are collected', d: 'Invoices waiting for direct debit are gathered into one payment per member, this often.', kw: 'billing cycle direct debit collection daily weekly monthly collect',
            opts: [['daily', 'Every day', 'Each day’s invoices are asked from the bank the next morning'], ['weekly', 'Every week', 'One payment per member, every Monday'], ['monthly', 'Every month', 'One payment per member, on the last day of the month']],
            fx: function (c) {
                var on = c && c.next_collection ? ', on ' + McFmt.day(c.next_collection) : '';
                var out = [['fa-university', 'careful', (has(c, 'waiting_words') ? (+c.waiting > 0 ? '<b>' + esc(c.waiting_words) + '</b> is waiting for the next collection' + on + '. ' : 'Nothing is waiting yet for the next collection' + on + '. ') : '') + 'It goes on the new day; nothing is collected twice.']];
                out.push(['fa-envelope', 'quiet', 'Members are told the new date with their next advance notice.']);
                return out;
            } },
        { id: 'invoice-prefix', g: 'money', ic: 'fa-hashtag', t: 'Invoice numbers begin with', d: 'The letters before the running number, for example TPC-004218.', kw: 'invoice prefix number numbering invoice begins with sequence',
            fx: function (c) { return [['fa-file-invoice', 'careful', 'Invoices raised from now carry the new letters' + (has(c, 'next_number') ? ': the next one is <b>' + esc(c.next_number) + '</b>' : '') + '. Earlier invoices keep theirs.']]; } },
        { id: 'invoice-logo', g: 'money', ic: 'fa-file-image', t: 'Logo on invoices', d: 'Printed at the top of every invoice, credit note and statement.', kw: 'invoice logo picture pdf letterhead', opt: 1 },
        { id: 'taxi-on-invoices', g: 'money', ic: 'fa-taxi', t: 'Show taxi time inside the aircraft line', d: 'For clubs that charge take-off to landing plus 5 minutes each side: one clean line, no separate surcharge line.', kw: 'tpc style flat taxi surcharge invoice line take-off landing plus five',
            fx: function () { return [['fa-file-invoice', 'ok', 'Invoices raised from now show the taxi time in the aircraft’s line. The amount charged does not change.']]; } },
        { id: 'split-taxi', g: 'money', ic: 'fa-random', t: 'Taxi time when one booking is flown as two legs', d: 'Charge the taxi time once (out on the first leg, in on the last) or on each leg.', kw: 'split flights taxi time once each leg',
            opts: [['once', 'Once per flight', 'Time parked between the legs is not charged'], ['each_leg', 'On each leg', 'Each leg is charged its own taxi out and in']],
            fx: function () { return [['fa-pound-sign', 'careful', 'Split flights booked in from now are charged this way. Flights already invoiced are not changed.']]; } },
        { id: 'card-machine-members', g: 'money', ic: 'fa-cash-register', t: 'Members can pay at the card machine', d: 'Off: only instructors and admins can start a payment on the machine. Members still pay by direct debit or card.', kw: 'who can pay card machine reader terminal members pay at the desk',
            fx: function (c, a, b) { return b ? [['fa-cash-register', 'quiet', 'Members see “Card machine” when they book in or pay an invoice, while the machine is online.']] : [['fa-cash-register', 'careful', 'Members no longer see “Card machine”. Staff start those payments for them.']]; } },
        { id: 'fuel-review-amount', g: 'money', ic: 'fa-gas-pump', t: 'Tell the admins about a fuel or oil claim above', d: 'A claim above this is emailed to the admins at once and goes to the top of the receipts to check.', kw: 'fuel oil claim receipt review amount flag reimbursement threshold', zero: 'No amount: only claims bigger than the flight’s charge',
            fx: function (c, a, b) { return [['fa-flag', 'careful', b ? 'Claims above ' + McFmt.money(b) + ' are flagged.' + (has(c, 'last_90_days') ? ' In the last 90 days that would have been <b>' + N(c.last_90_days) + '</b>.' : '') : 'Only a claim bigger than the flight’s own charge is flagged.'], ['fa-check', 'ok', 'Claims already approved are not looked at again.']]; } },
        { id: 'toaviate-fees', g: 'money', ic: 'fa-handshake', t: 'What ToAviate charges the club', d: 'ToAviate’s share of each payment. Agreed with ToAviate, shown here so it is no surprise.', kw: 'platform fee toaviate fee app fee per flight charge voucher fee' },
        { id: 'accounting', g: 'money', ic: 'fa-calculator', t: 'Accounting codes and the export', d: 'The codes each kind of sale is booked to, and the link to Xero or QuickBooks.', kw: 'accounting ref nominal codes sage xero quickbooks export vat code stripe ref gocardless ref instructor ref', to: 'Accounting → Accounting', go: go('dashboard.v2.mc_accounting', { tab: 'codes' }) },
        { id: 'prices', g: 'money', ic: 'fa-tags', t: 'Prices', d: 'Each price is set where the thing is: aircraft, instruction, memberships, packages, the shop, vouchers.', kw: 'price prices rates cost hourly rate instruction charge package shop landing fee', to: 'Aircraft · Instructors · Memberships · Packages · Shop · Voucher setup', go: go('dashboard.manage_club.planes') },

        /* ── emails and reports ── */
        { id: 'daily-report', g: 'emails', ic: 'fa-paper-plane', t: 'The nightly aircraft report', d: 'An email to the ops team each night: every aircraft’s status, paper log forms, and tomorrow’s students.', kw: 'daily aircraft status report nightly email recipients offline forms student briefing', ed: 'report' },
        { id: 'send-times', g: 'emails', ic: 'fa-clock', t: 'When the automatic emails and jobs run', d: 'Booking reminders, the instructors’ summary, renewals and the direct debit collection: each has its hour.', kw: 'automations scheduled jobs cron reminders time timezone day ahead same day instructor summary', ed: 'jobs' },
        { id: 'airworthiness-in-reminders', g: 'emails', ic: 'fa-exclamation-triangle', t: 'Mention aircraft paperwork problems in reminders', d: 'The pilot’s morning reminder and the instructor’s summary say when the aircraft’s insurance or a certificate has lapsed.', kw: 'airworthiness reminder warnings email insurance arc mention' },
        /* 23 Nov 2026: Reminders and the Email log moved IN (they were link rows to Admin → Reminders / Email log). Each opens in
           place and has its own tab in Settings (mc_settings_reminders.js, mc_settings_emails.js). panel = that tab's state:
           someone who can't change the reminders is taken there to read */
        { id: 'reminders', g: 'emails', ic: 'fa-bell', t: 'Aircraft and paperwork reminders', d: 'Who is reminded that a check, a certificate or the insurance is coming due, and how long before.',
            kw: 'reminders reminder arc cofa permit maintenance check due hours to the next check insurance radio licence recipients timeline who is told paperwork expiry expires runs out renew',
            panel: 'dashboard.v2.mc_settings_reminders', setup: 'Choose who hears about aircraft paperwork', opt: 1 },
        { id: 'email-log', g: 'emails', ic: 'fa-inbox', t: 'Every email the club has sent', d: 'What was sent, to whom, and whether it arrived.',
            kw: 'email log emails sent e-mail bounced bounce delivered did not get the email never got it never arrived undelivered not arriving spam blocked muted unsubscribe opened inbox invoice email',
            panel: 'dashboard.v2.mc_settings_emails' },

        /* ── connections ── */
        { id: 'conn-stripe', g: 'connect', ic: 'fa-credit-card', t: 'Stripe (card payments)', d: 'Takes card payments and pays them into the club’s bank.', kw: 'stripe connect cards', page: 'pay', conn: 'stripe' },
        { id: 'conn-gocardless', g: 'connect', ic: 'fa-university', t: 'GoCardless (direct debit)', d: 'Collects members’ direct debits.', kw: 'gocardless direct debit mandates dd', page: 'pay', conn: 'gocardless' },
        { id: 'conn-accounts', g: 'connect', ic: 'fa-calculator', t: 'Xero or QuickBooks', d: 'Sends invoices and payments to the club’s books.', kw: 'xero quickbooks sage accounting software', to: 'Accounting → Accounting', go: go('dashboard.v2.mc_accounting', { tab: 'link' }), conn: 'books' },
        { id: 'conn-airfield', g: 'connect', ic: 'fa-broadcast-tower', t: 'The tower and AirfieldHub', d: 'Tells the home tower about book-outs, and asks other airfields for permission to land.', kw: 'airfieldhub ppr tower board airfield bookout', to: 'Ops → Airfield', go: go('dashboard.manage_club.airfield_hub'), conn: 'afh' },
        { id: 'conn-trackers', g: 'connect', ic: 'fa-satellite-dish', t: 'Flight trackers', d: 'The trackers in the aircraft that record each flight.', kw: 'fox tracker trackers gps flight tracking', to: 'Ops → Trackers', go: go('dashboard.manage_club.trackers'), conn: 'trackers' },
        { id: 'conn-bookedscheduler', g: 'connect', ic: 'fa-exchange-alt', t: 'BookedScheduler', d: 'Copies bookings across from the club’s old booking system.', kw: 'bookedscheduler booked scheduler sync old system import bookings', to: 'Admin → BookedScheduler sync', go: go('dashboard.manage_club.bs_sync'), conn: 'bs' },
        { id: 'conn-widget', g: 'connect', ic: 'fa-code', t: 'Voucher shop on the club’s website', d: 'The few lines pasted into the club’s site that sell voucher flights.', kw: 'voucher widget website embed shop', to: 'Admin → Voucher setup → Website widget', go: go('dashboard.manage_club.voucher_widget'), conn: 'widget' },
        { id: 'conn-import', g: 'connect', ic: 'fa-file-import', t: 'Bringing records in from another system', d: 'Members, flights and training records from a file.', kw: 'data import csv tpc import training records members import', to: 'Admin → Training → Import · Ops → Members → Import a list', go: go('dashboard.manage_club.data_import') }
    ];
    var BY = {};
    SET.forEach(function (s, i) { s.i = i; BY[s.id] = s; });

    /* the classic page's ?card=<id> anchors (views/manageclub/settings.html, the hub's mcCard ids) → a setting or a group */
    var CARD = {
        'company-details': 'club-name', 'invoice-details': 'invoice-prefix', 'booking-settings': 'g:diary', 'flight-times': 'time-display',
        'booking-edit-limits': 'edit-limits', 'club-opening-hours': 'opening-hours', 'opening-hours-label': 'opening-hours', 'club-cancellation-fees': 'cancellation-fees',
        'cancellation-fees-label': 'cancellation-fees', 'booking-name-visibility': 'name-visibility', 'membership-renewals': 'renewals', 'membership-terms': 'terms',
        'passenger-terms': 'terms', 'privacy-policy': 'terms', 'accounting': 'accounting', 'aircraft-check-types': 'check-types', 'bookedscheduler': 'conn-bookedscheduler',
        'daily-aircraft-status': 'daily-report', 'payment-integrations': 'payments', 'require-booking-confirmation': 'instructor-confirms',
        'hide-unavailable-instructors': 'hide-instructors', 'find-a-slot-grid-only': 'find-a-slot-grid', 'receipt-review-amount': 'fuel-review-amount',
        'require-payment-method': 'payment-method-to-book', 'card-machine-members': 'card-machine-members', 'split-taxi-mode-label': 'split-taxi',
        'flight-tracks-label': 'flight-tracks', 'double-booking-by-label': 'double-booking', 'new-member-bookings-label': 'new-member-bookings',
        'voucher-routing-label': 'voucher-bookings', 'claim-times-label': 'claim-times'
    };

    /* ONE status per connection: [tone, word] (settings-world.js connWord, on the server's state words) */
    function connTone(state) {
        state = String(state || '');
        if (state === 'ok' || state === 'connected' || state === 'on') { return 'good'; }
        if (state === 'unfinished') { return 'warn'; }
        if (state === 'failing') { return 'bad'; }
        return 'muted';
    }

    /* search: the name, the sentence, the words people type, the options, where it lives, the group */
    function hay(s, srv) {
        var g = GROUPS.filter(function (x) { return x.id === s.g; })[0];
        return (s.t + ' ' + s.d + ' ' + (s.kw || '') + ' ' + (s.opts ? s.opts.map(function (o) { return o[1]; }).join(' ') : '') + ' ' + (s.to || '') + ' ' + (g ? g.t : '') + ' ' + (srv && srv.words ? srv.words : '')).toLowerCase();
    }
    function words(q) { return String(q || '').toLowerCase().replace(/[^a-z0-9£%& -]/g, ' ').split(/\s+/).filter(Boolean); }
    function find(q, list) {
        var ws = words(q);
        if (!ws.length) { return []; }
        return list.map(function (r) {
            var s = r.cat, h = hay(s, r.srv), nm = s.t.toLowerCase(), sc = 0;
            for (var i = 0; i < ws.length; i++) { if (h.indexOf(ws[i]) < 0) { return null; } sc += nm.indexOf(ws[i]) > -1 ? 3 : (s.kw || '').indexOf(ws[i]) > -1 ? 2 : 1; }
            return { r: r, sc: sc };
        }).filter(Boolean).sort(function (a, b) { return b.sc - a.sc || a.r.cat.i - b.r.cat.i; }).map(function (x) { return x.r; });
    }
    function mark(text, q) {
        var ws = String(q || '').toLowerCase().split(/\s+/).filter(function (w) { return w.length > 1; });
        if (!ws.length) { return esc(text); }
        var re = new RegExp('(' + ws.map(function (w) { return esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|') + ')', 'ig');
        return esc(text).replace(re, '<mark class="ta-mark">$1</mark>');
    }

    /* "United Kingdom · pounds (£)" from the country / currency codes (the codes themselves when a word isn't known) */
    var COUNTRY = { GB: 'United Kingdom', IE: 'Ireland', US: 'United States', FR: 'France', DE: 'Germany', ES: 'Spain', NL: 'Netherlands', BE: 'Belgium', AU: 'Australia', NZ: 'New Zealand', CA: 'Canada', ZA: 'South Africa' };
    var CURRENCY = { GBP: 'pounds (£)', EUR: 'euros (€)', USD: 'US dollars ($)', AUD: 'Australian dollars', NZD: 'New Zealand dollars', CAD: 'Canadian dollars', ZAR: 'rand' };
    function countryWords(v) {
        if (!v) { return ''; }
        var co = String(v.country || '').toUpperCase(), cu = String(v.account_currency || v.currency || '').toUpperCase();
        return [COUNTRY[co] || co, CURRENCY[cu] || cu].filter(Boolean).join(' · ');
    }

    return {
        GROUPS: GROUPS, SET: SET, PRESETS: PRESETS, REASONS: REASONS, NEVER: NEVER, DAYS: DAYS, CARD: CARD, countryWords: countryWords,
        get: function (id) { return BY[id] || null; },
        group: function (id) { return GROUPS.filter(function (g) { return g.id === id; })[0] || null; },
        mins: mins, connTone: connTone, find: find, mark: mark, esc: esc, N: N, P: P
    };
}
