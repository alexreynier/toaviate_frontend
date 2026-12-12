/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Settings · the page (package `settings`, 20 Nov 2026). States, API and catalogue: mc_settings.js.
   ONE controller for the four pages (vm.page = all | changes | week | pay, from the state's data), one template
   (views/v2/mc_settings/settings.html + its partials), styles css/v2/mc-settings.css (prefix cst-).
   The mockup's rules, kept:
     • each setting saves BY ITSELF: a switch the server marks `ask: false` at once; anything else through ONE confirm dialog
       (before → after = <mc-delta>, "What it affects" = <mc-effects> from GET …/impact's counts, then the runway while it saves);
     • a setting you can't change is read-only and says who can (the server's `can` / `who`); ToAviate's are locked;
     • /manage_club/settings#<id> opens that setting's group, opens it and marks it once (the classic ?card= ids translated);
     • a link row goes to the page where that thing is set; Settings shows where, it does not redraw it.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.controller('McSettingsController', McSettingsController);
McSettingsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', '$window', '$document', '$location',
    'ToastService', 'McClub', 'McFmt', 'McPickLists', 'McSetCat', 'McSettingsData', 'McSetLink', 'TaDocFull', 'EnquiryAsk', 'McSetPanels', 'TaClock'];
function McSettingsController($scope, $state, $stateParams, $timeout, $q, $window, $document, $location,
    ToastService, McClub, McFmt, McPickLists, McSetCat, McSettingsData, McSetLink, TaDocFull, EnquiryAsk, McSetPanels, TaClock) {
    var vm = this, C = McSetCat, D = McSettingsData, data = ($state.current && $state.current.data) || {};
    var IMPACT = ['opening-hours', 'booking-slots', 'two-step', 'two-step-admins', 'two-step-documents', 'max-future-bookings', 'payment-method-to-book', 'instructor-confirms', 'double-booking',
        'name-visibility', 'flight-tracks', 'unairworthy-booking', 'unairworthy-bookout', 'pilot-checks-bookout', 'solo-hire-currency', 'new-member-bookings',
        'collection-day', 'invoice-prefix', 'fuel-review-amount', 'cancellation-fees', 'enrolled-courses-only', 'renewal-take-days'];
    var TRY = ['no-show', 'double booking', 'VAT', 'logo', 'opening hours', 'direct debit', 'who can'];
    var timers = [];
    var myState = ($state.current && $state.current.name) || '';

    vm.page = data.page || 'all';
    /* All settings · Reminders · Emails sent · Changed recently share the bar's tab row (23 Nov 2026: the two that moved in) */
    vm.tabbed = ['all', 'changes', 'reminders', 'emails'].indexOf(vm.page) > -1;
    vm.panelKind = (vm.page === 'reminders' && $stateParams.kind) ? String($stateParams.kind) : null;
    vm.panelQ = (vm.page === 'emails' && $stateParams.q) ? String($stateParams.q) : null;
    vm.club = McClub.id();
    vm.clubTitle = String(McClub.title(vm.club) || '').trim();
    vm.C = C;
    vm.loading = true; vm.err = null;
    vm.rows = {};               // setting id → the row drawn (catalogue + the server's state)
    vm.g = 'club'; vm.q = ''; vm.TRY = TRY;
    vm.open = null; vm.ed = null; vm.dlg = null; vm.hit = null; vm.saved = null;
    vm.view = { groups: [], own: [], links: [], res: [] };
    /* who can do what: the Reminders and Emails sent tabs say their own (settings-reminders.js / settings-emails.js WHO) */
    var WHO_PAGE = {
        reminders: [['superadmin', 'choose who is told about each kind, and when'], ['manager', 'the same'], ['ops', 'the same: the reminders are part of running the fleet'],
            ['accounts', 'read who is told and when', 'part'], ['staff', 'change them for the club when asked', 'part'], ['instructor', 'can’t open Settings', 'no'], ['member', 'can’t open Settings', 'no']],
        emails: [['superadmin', 'read every e-mail the club has sent, what it said included, and send one again'], ['manager', 'the same'],
            ['ops', 'see every e-mail, who it went to and whether it arrived; not what it said', 'part'], ['accounts', 'see the e-mails about money (invoices, payments, direct debits), what they said included', 'part'],
            ['staff', 'switch off every e-mail for a member who asks, and read the sign-in e-mails the club never sees', 'part'], ['instructor', 'can’t open Settings', 'no'], ['member', 'can’t open Settings', 'no']]
    };
    vm.who = WHO_PAGE[vm.page] || [
        ['superadmin', 'change <b>every</b> setting, and are the only ones who connect payments, set the sign-in rule, the club’s details and when the automatic jobs run'],
        ['manager', 'change the booking, flying and member rules, the reports and the website, and everything Accounting staff can'],
        ['accounts', 'change VAT, invoices, the collection day and the money rules; read the rest', 'part'],
        ['ops', 'read everything; change the day-to-day ones (the nightly report, the scheduler’s rows, Find a slot)', 'part'],
        ['staff', 'change every setting a super admin can, and set the currency, the card machine, the test or live mode and ToAviate’s fees'],
        ['instructor', 'can’t open Settings', 'no'], ['member', 'can’t open Settings', 'no']
    ];
    vm.BAR = {
        all: { icon: 'fa-sliders-h', title: 'Settings', sub: 'Every rule of the club, in one place. Each one says what changing it does.' },
        changes: { icon: 'fa-sliders-h', title: 'Settings', sub: 'Every rule of the club, in one place. Each one says what changing it does.' },
        reminders: { icon: 'fa-sliders-h', title: 'Settings', sub: 'Every rule of the club, in one place. Each one says what changing it does.' },
        emails: { icon: 'fa-sliders-h', title: 'Settings', sub: 'Every rule of the club, in one place. Each one says what changing it does.' },
        week: { icon: 'fa-door-open', title: 'Opening hours and booking slots', sub: 'When the club is open, and the fixed times members book' },
        pay: { icon: 'fa-university', title: 'How the club is paid', sub: 'Card payments, direct debit and the card machine' }
    }[vm.page];

    /* ═════════════ small words ═════════════ */
    function lc(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
    function esc(s) { return C.esc(s); }
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    /* a history / health time is UTC ('Y-m-d H:i:s') → the CLUB's clock (TaClock.clubOf, 12 Dec 2026: it was the viewer's own
       zone), as a Date whose local fields are the club's digits, like every other time on these pages */
    function utc(s) {
        if (!s) { return null; }
        var c = /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(String(s)) ? TaClock.clubOf(s) : '';
        return c ? McFmt.pd(c) : McFmt.pd(s);
    }
    function when(d) {
        if (!d) { return ''; }
        var day = McFmt.ymd(d), n = McFmt.daysFrom(day), t = p2(d.getHours()) + ':' + p2(d.getMinutes());
        return (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : McFmt.day(day)) + ' ' + t;
    }
    function whenIn(d) { var w = when(d); return /^(Today|Tomorrow|Yesterday)/.test(w) ? lc(w) : w; }
    vm.whenUtc = function (s) { return when(utc(s)); };
    vm.whenLocal = function (s) { return when(McFmt.pd(s)); };
    vm.lcWhen = function (s) { return whenIn(McFmt.pd(s)); };
    vm.lc = lc;
    vm.sym = { GBP: '£', EUR: '€', USD: '$' }[McClub.currency(vm.club)] || '£';
    vm.dayOf = function (s) { return McFmt.day(s); };
    vm.dateOf = function (s) { return McFmt.date(s); };
    function later(fn, ms) { var t = $timeout(fn, ms); timers.push(t); return t; }
    function fail(res) { return !res || res.success === false; }
    function msgOf(res, dflt) { return (res && res.message) || dflt || 'Not saved. Please try again.'; }
    function inline(res) { ToastService.handledInline(); return msgOf(res); }

    /* ═════════════ the rows (catalogue + the server's state) ═════════════ */
    function stateOf(v) { return angular.isObject(v) ? v.state : v; }
    function wordsOf(r, v) {
        var c = r.cat, s = r.srv;
        switch (s.type) {
            case 'switch': return v ? 'On' : 'Off';
            case 'choice': var o = (c.opts || []).filter(function (x) { return x[0] === v; })[0]; return o ? o[1] : (v === s.value ? s.words : String(v || 'Not set'));
            case 'num': return !+v ? (c.zero || s.words) : C.P(+v, (c.unit || ['', ''])[0], (c.unit || ['', ''])[1]);
            case 'money': return !(+v > 0) ? 'No amount' : McFmt.money(v);
            case 'text': case 'addr': var t = String(v == null ? '' : v).trim().replace(/\s*\n\s*/g, ', '); return t || 'Not set';
            case 'file': return v ? 'A picture' : 'None yet';
        }
        return v === s.value ? s.words : '';
    }
    function setupDone(id) {
        var st = ((vm.read && vm.read.setup && vm.read.setup.steps) || []).filter(function (x) { return x.id === id; })[0];
        return st ? !!st.done : true;
    }
    function decorate(r) {
        var s = r.srv, c = r.cat;
        r.type = s.type; r.g = c.g || s.group; r.t = c.t || s.name; r.d = c.d || ''; r.ic = c.ic || 'fa-sliders-h';
        r.can = !!s.can; r.ask = !!s.ask; r.who = s.who || '';
        r.link = s.type === 'link'; r.lock = s.type === 'lock'; r.isPage = !!c.page;
        r.isSwitch = s.type === 'switch';
        r.shown = s.available !== false && s.seen !== false && s.shown !== false;
        r.on = r.isSwitch && !!s.value;
        r.miss = !!s.missing || !!s.bad || (!!c.setup && !c.opt && !setupDone(r.id));
        r.panel = (s.type === 'reminders' || s.type === 'emails') ? (c.panel || null) : null;
        r.req = !!c.req;
        if (s.type === 'choice') {
            // the catalogue's words for the server's options (an option the catalogue doesn't know shows the server's value)
            var so = angular.isArray(s.options) ? s.options.map(String) : null, mine = c.opts || [];
            r.opts = (so || mine.map(function (o) { return o[0]; })).map(function (v) { return mine.filter(function (o) { return o[0] === v; })[0] || [v, v === s.value ? s.words : v, '']; });
        }
        r.connPill = c.conn ? { tone: C.connTone(stateOf(s.value)), word: s.words || 'Not set up' } : null;
        r.endText = (!r.isSwitch && !c.conn) ? String(s.words || '').replace(/\n/g, ', ') : '';
        if (r.id === 'country-currency' && angular.isObject(s.value)) { r.endText = C.countryWords(s.value) || r.endText; }
        if (r.id === 'booking-slots' && angular.isArray(s.value)) { r.endText = slotsWords(s.value); }
        r.endCls = r.miss ? 'cst-set__v--miss' : (s.is_default === false ? 'cst-set__v--own' : '');
        r.chev = r.isSwitch ? '' : r.link ? 'fa-external-link-alt cst-set__go' : r.isPage ? 'fa-arrow-right cst-set__go' : (r.can || r.lock) ? 'fa-chevron-down' : r.panel ? 'fa-arrow-right cst-set__go' : '';
        var meta = [];
        if (r.link) { meta.push({ k: 'to', ic: 'fa-map-signs', t: 'Set in ' + (c.to || 'its own page') }); }
        else if (r.lock) { meta.push({ k: 'lock', ic: 'fa-lock', t: 'Set by ToAviate' }); }
        else if (!r.can && r.who) { meta.push({ k: 'lock', ic: 'fa-lock', t: r.who + ' change this' }); }
        if (s.default !== undefined && s.default !== null && s.default_words) { meta.push({ k: 'def', t: 'Default: ' + lc(s.default_words) }); }
        if (s.changed && s.changed.at) { meta.push({ k: 'chg', ic: 'fa-history', t: 'Changed ' + whenIn(utc(s.changed.at)) + ' by ' + ((s.changed.by && s.changed.by.name) || 'someone') }); }
        r.meta = meta;
        r.tH = esc(r.t); r.dH = esc(r.d);
        return r;
    }
    function setRow(srv) {
        if (!srv || !srv.id) { return null; }
        var cat = C.get(srv.id) || { id: srv.id, g: srv.group, t: srv.name, d: '', ic: 'fa-sliders-h', i: 999 };
        var r = vm.rows[srv.id] || (vm.rows[srv.id] = { id: srv.id });
        r.cat = cat; r.srv = srv;
        return decorate(r);
    }
    function rowsInOrder() { return C.SET.map(function (s) { return vm.rows[s.id]; }).filter(function (r) { return r && r.shown; }); }

    /* the lists on the page (built here, never in the template: a function that builds an array in a binding loops the digest) */
    function refresh() {
        var all = rowsInOrder(), q = String(vm.q || '').trim(), flags = {};
        (vm.needs || []).forEach(function (n) { var r = vm.rows[n.setting_id]; if (r) { flags[r.g] = true; } });
        vm.view.groups = C.GROUPS.map(function (g) { return { id: g.id, t: g.t, ic: g.ic, s: g.s, n: all.filter(function (r) { return r.g === g.id; }).length, flag: !!flags[g.id] }; });
        all.forEach(function (r) { r.tH = q ? C.mark(r.t, q) : esc(r.t); r.dH = q ? C.mark(r.d, q) : esc(r.d); });
        if (q) {
            vm.view.res = C.find(q, all);
            vm.view.resHead = vm.view.res.length ? C.P(vm.view.res.length, 'setting') + ' for “' + q + '”' : 'Nothing for “' + q + '”';
        } else { vm.view.res = []; }
        var mine = all.filter(function (r) { return r.g === vm.g; });
        vm.view.own = mine.filter(function (r) { return !r.link; });
        vm.view.links = mine.filter(function (r) { return r.link; });
        vm.view.group = C.group(vm.g);
        vm.view.count = C.P(vm.view.own.length, 'setting') + (vm.view.links.length ? ' · ' + vm.view.links.length + ' on their own page' : '');
        vm.view.rules = ['max-future-bookings', 'slot-aircraft-choice', 'find-a-slot-grid'].map(function (id) { return vm.rows[id]; }).filter(function (r) { return r && r.shown; });
        vm.view.machineRow = [vm.rows['card-machine-members']].filter(function (r) { return r && r.shown; });
    }
    vm.rowCls = function (r) {
        return { 'cst-set--sw': r.isSwitch, 'ta-row--open': vm.open === r.id, 'cst-set--hit': vm.hit === r.id, 'cst-set--saved': vm.saved === r.id };
    };

    /* ═════════════ "Needs you" and the set-up card ═════════════ */
    var NEED_WORDS = {
        settings_address: { go: 'Add it' }, settings_cards: { go: 'Connect' }, settings_dd: { go: 'Reconnect' },
        settings_hours: { go: 'Set them' }, settings_report: { t: 'Last night’s report', s: 'It did not reach everyone', go: 'Look' }
    };
    function needsOf(list) {
        return (list || []).map(function (n) {
            // a reminder that reaches nobody, an address that keeps bouncing (23 Nov 2026): the server's own words and button
            if (/^settings_(reminders|emails_)/.test(String(n.id))) { return { tone: n.tone === 'now' ? 'bad' : n.tone, icon: n.icon, t: n.text, s: n.sub || '', go: n.go || 'Open', setting_id: n.setting_id, page_state: n.page_state, params: n.params }; }
            var w = NEED_WORDS[n.id] || {}, txt = String(n.text || ''), i = txt.indexOf(': ');
            var t = w.t || (i > 0 ? txt.slice(0, i) : txt), s = w.s || (i > 0 ? txt.charAt(i + 2).toUpperCase() + txt.slice(i + 3) : '');
            if (n.id === 'settings_cards' && i < 0) { s = 'Members can’t pay by card yet'; w = { go: 'Carry on' }; }
            return { tone: n.tone === 'now' ? 'bad' : n.tone, icon: n.icon, t: t, s: s, go: w.go || 'Open', setting_id: n.setting_id, page_state: n.page_state, params: n.params };
        });
    }
    vm.needGo = function (x) {
        if (x.page_state === 'dashboard.v2.mc_settings' && x.setting_id) { vm.jump(x.setting_id); return; }
        // already on that tab: the panel is rebuilt with what the row asks for (a kind to open, a person to look for)
        if (x.page_state === myState && (vm.page === 'reminders' || vm.page === 'emails')) { $state.go(x.page_state, x.params || {}, { reload: x.page_state }); return; }
        if (x.page_state) { $state.go(x.page_state, x.params || {}); }
    };
    /* a panel changed something: the bar (Needs you), the row's answer and "Changed recently" catch up */
    vm.panelChanged = function () { quiet(); };
    function buildSetup() {
        var st = vm.read && vm.read.setup;
        if (!st || !vm.read.club || !vm.read.club.new_club) { vm.setup = null; return; }
        var steps = (st.steps || []).map(function (x) {
            var c = C.get(x.id) || { setup: x.id, d: '' }, r = vm.rows[x.id];
            var sub = x.done ? String((r && r.srv && r.srv.words) || '').split('\n')[0] : x.optional ? 'Can wait' : String(c.d || '').split('. ')[0].replace(/\.$/, '');
            return { id: x.id, label: c.setup || c.t, sub: sub, done: !!x.done, opt: !!x.optional };
        });
        var must = steps.filter(function (x) { return !x.opt; }), done = must.filter(function (x) { return x.done; }).length, CIRC = 2 * Math.PI * 23;
        var next = must.filter(function (x) { return !x.done; })[0] || null;
        vm.setup = { steps: steps, done: done, total: must.length || 1, all: done >= must.length, next: next, nextLabel: next ? lc(next.label) : '',
            dash: CIRC.toFixed(1), offset: (CIRC * (1 - done / (must.length || 1))).toFixed(1), title: vm.clubTitle || 'the club' };
    }

    /* ═════════════ loading ═════════════ */
    function take(d) {
        vm.read = d;
        if (d.club && d.club.title) { vm.clubTitle = String(d.club.title).trim(); McClub.setTitle(vm.club, vm.clubTitle); }
        angular.forEach(d.settings || {}, function (srv) { setRow(srv); });
        angular.forEach(vm.rows, function (r) { decorate(r); });    // setup flags may have changed
        vm.needs = d.club && d.club.new_club ? undefined : needsOf(d.needs);
        vm.changesCount = +d.changes_count || 0;
        vm.vatOn = !!(d.settings && d.settings.vat && d.settings.vat.value && d.settings.vat.value.on);
        vm.FEE_FX = [['fa-user-check', 'quiet', 'Staff choose it each time, as they cancel the booking or later from <b>Cancellations</b> on the scheduler. Nothing is ever charged by itself.'],
            ['fa-file-invoice', 'quiet', 'The pilot gets an invoice' + (vm.vatOn ? ', VAT included' : '') + ', and one email.'],
            ['fa-university', 'quiet', 'It goes with their next direct debit, or waits on their account to pay.']];
        buildSetup();
        refresh();
    }
    function load() {
        vm.loading = !vm.read; vm.err = null;
        var reads = [D.read(vm.club)];
        if (vm.page === 'week') { reads.push(D.week(vm.club)); }
        if (vm.page === 'pay') { reads.push(vm.payBack === 'return' && vm.stripeId && !vm.returned ? stripeReturn() : vm.stBack ? stripeExistingReturn() : vm.gcBack ? gcReturn() : D.pay(vm.club)); }
        if (vm.page === 'changes') { reads.push(D.changes(vm.club, { limit: 50, by: vm.ch.by || undefined })); }
        return $q.all(reads).then(function (res) {
            vm.loading = false;
            var d = res[0];
            if (fail(d)) { vm.err = errOf(d); return; }
            take(d);
            if (vm.page === 'week') { takeWeek(res[1]); }
            if (vm.page === 'pay') { takePay(res[1]); }
            if (vm.page === 'changes') { takeChanges(res[1], false); }
            arrive();
        });
    }
    function errOf(d) {
        if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Settings are for the club’s staff.', retry: false }; }
        if (d && d.error === 'NOT_FOUND') { return { icon: 'fa-search', title: 'No such club', text: 'Choose your club in the header, then open Settings again.', retry: false }; }
        return { icon: 'fa-exclamation-circle', title: 'The settings didn’t load', text: 'Nothing has changed. Check your connection, then try again.', retry: true };
    }
    vm.retry = function () { vm.read = null; load(); };
    /* after a save: the rest of the page catches up (Needs you, the set-up card, a row that depends on another) */
    function quiet() {
        return D.read(vm.club).then(function (d) { if (!fail(d)) { take(d); } });
    }

    /* ═════════════ arriving: #<id>, the classic ?card=, the job times ═════════════ */
    function arrive() {
        if (vm.page !== 'all' || vm.arrived) { return; }
        vm.arrived = true;
        var want = ($stateParams && $stateParams['#']) || McSetLink.pending || $location.hash() || null;
        McSetLink.pending = null;
        if (!want && $stateParams.card) { want = C.CARD[$stateParams.card] || null; }
        if (!want && data.open) { want = data.open; }
        if (!want) { return; }
        goWant(String(want), true);
    }
    /* the jump an arrival makes; when it stays on this page the #<id> is taken off the address (replace), so the same
       link pressed again later changes the address and is heard (below) */
    function goWant(want, replace) {
        var c = C.get(want);
        if (want.indexOf('g:') === 0) { vm.setGroup(want.slice(2)); } else { vm.jump(want, replace); }
        if (c && c.page) { return; }                 // that went to a page of its own: its transition owns the address
        dropHash();
    }
    /* NOT $location.hash('') + replace(): for a hash-only change Angular 1.4 calls location.replace(url without '#'), which
       RELOADS the page. The entry is rewritten in place and $location told the same, so its watch sees no change at all. */
    function dropHash() {
        var h = $location.hash(), hist = $window.history;
        if (!h || $state.transition || $state.current.name !== myState || !hist || !hist.replaceState) { return; }
        $location.hash('');
        try { hist.replaceState(hist.state, '', $location.absUrl()); } catch (e) { $location.hash(h); }
    }
    /* a link to one setting while this page is already open ($state.go(…, {'#': id}) or the address's #<id> changed): the
       same state with the same params is no state change for ui-router (reloadOnSearch: false), only the address moves */
    $scope.$on('$locationChangeSuccess', function () {
        var h = $location.hash();
        if (!h || vm.page !== 'all' || !vm.arrived || !vm.read || $state.current.name !== myState) { return; }
        McSetLink.pending = null;
        goWant(String(h), true);
    });
    /* go to ONE setting: its group, opened when it can be, marked once (a page of its own: that page) */
    vm.jump = function (id, replace) {
        var r = vm.rows[id], c = C.get(id);
        if (c && c.page) { goPage(c.page, replace); return; }
        if (vm.page !== 'all') { $state.go('dashboard.v2.mc_settings', { '#': id }); return; }
        if (!r || !r.shown) { return; }
        vm.q = ''; vm.g = r.g; vm.dlg = null;
        var openable = r.can && !r.isSwitch && !r.link && !r.isPage;
        if (openable || r.lock) { openRow(r); } else { closeEd(); }
        refresh();
        vm.hit = id;
        later(function () { var el = document.getElementById('set-' + id); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); } }, 80);
        later(function () { if (vm.hit === id) { vm.hit = null; } }, 2600);
    };
    function goPage(p, replace) {
        var to = p === 'week' ? 'dashboard.v2.mc_settings_hours' : 'dashboard.v2.mc_settings_paid';
        $state.go(to, {}, replace ? { location: 'replace' } : {});
    }
    vm.goTab = function (p) {
        closeEd();
        var to = { changes: 'dashboard.v2.mc_settings_changes', reminders: 'dashboard.v2.mc_settings_reminders', emails: 'dashboard.v2.mc_settings_emails' }[p] || 'dashboard.v2.mc_settings';
        $state.go(to, p === 'reminders' ? { kind: null } : p === 'emails' ? { q: null } : {});
    };

    /* ═════════════ the search and the groups ═════════════ */
    vm.setGroup = function (g) { vm.g = g; vm.q = ''; closeEd(); refresh(); };
    vm.search = function () { closeEd(); refresh(); };
    vm.qSet = function (w) { vm.q = w; closeEd(); refresh(); };

    /* ═════════════ a row: what a press does ═════════════ */
    vm.rowClick = function (r) {
        if (r.link) { goLink(r); return; }
        if (r.isPage) { goPage(r.cat.page); return; }
        // Reminders for someone who can read but not change them (Accounting staff): the tab, to read (settings-ui.js `toggle`)
        if (r.panel && !r.can) { closeEd(); ToastService.warning(r.who + ' change this: here it is to read', ''); $state.go(r.panel); return; }
        if (!r.lock && !r.can) { ToastService.warning(r.who + ' can change this', ''); return; }
        if (r.isSwitch) { change(r, !r.srv.value); return; }
        if (vm.open === r.id) { closeEd(); return; }
        openRow(r);
    };
    vm.rowKey = function (e, r) { if (e.keyCode === 13 || e.keyCode === 32) { e.preventDefault(); vm.rowClick(r); } };
    function goLink(r) { var g = r.cat.go; if (g && g.state) { $state.go(g.state, g.params || {}); } }
    function openRow(r) {
        vm.open = r.id; vm.ed = draftOf(r);
        if (r.type === 'checks') { loadChecks(); }
        if (r.type === 'report') { loadReport(); }
        if (r.type === 'jobs') { loadJobs(); }
        if (r.id === 'invoice-prefix') { prefixHint(); }
    }
    function closeEd() { vm.open = null; vm.ed = null; }
    vm.shut = closeEd;
    function draftOf(r) {
        var v = r.srv.value;
        switch (r.type) {
            case 'text': case 'addr': return { val: v == null ? '' : String(v), err: '' };
            case 'num': return { val: +v || 0 };
            case 'money': return { val: String(+v || 0), err: '' };
            case 'file': return { val: '', name: '', preview: '', busy: false, err: '' };
            case 'limits': return limitsDraft(v || {});
            case 'fees': var f = {}; C.REASONS.forEach(function (x) { var n = v && v.fees ? v.fees[x[0]] : null; f[x[0]] = +n > 0 ? String(n) : ''; }); return { f: f, who: (v && v.who) || 'staff', err: {} };
            case 'vat': return { on: !!(v && v.on), num: (v && v.number) || '', rate: v && v.rate != null ? String(v.rate) : '20', answered: !!(v && v.answered), err: '' };
        }
        return {};
    }
    vm.isDefault = function (r, v) { return r.srv.default !== undefined && r.srv.default !== null && r.srv.default === v; };
    vm.numWords = function (r) { return vm.ed ? wordsOf(r, vm.ed.val) : ''; };

    /* ═════════════ the ONE way a value changes ═════════════
       ask = the server's flag: a change opens before → after + what it affects first; else it saves at once */
    function same(r, a, b) { return angular.toJson(a) === angular.toJson(b); }
    function change(r, to, o) {
        o = o || {};
        var from = r.srv.value;
        if (!o.undo && same(r, from, to)) { closeEd(); return; }
        var fromW = o.fromW !== undefined ? o.fromW : wordsOf(r, from), toW = o.toW !== undefined ? o.toW : wordsOf(r, to);
        var body = { value: to };
        if (r.type !== 'file') { body.expect = from; }
        var save = o.undo ? function () { return D.undo(vm.club, o.undo.id); } : function () { return D.save(vm.club, r.id, body); };
        if (!r.ask && !o.undo) {
            return save().then(function (res) {
                if (fail(res)) { refused(r, res); return; }
                applied(r, res);
                ToastService.success(r.isSwitch ? r.t + ': ' + (to ? 'on' : 'off') : 'Saved', r.isSwitch ? '' : r.t);
            });
        }
        ask({
            eyebrow: o.undo ? 'Putting it back' : 'Before it is saved',
            title: r.isSwitch ? (to ? 'Turn this on?' : 'Turn this off?') : 'Change ' + lc(r.t) + '?',
            sub: r.d,
            rows: [[r.t, fromW === 'Not set' || fromW === 'None yet' ? '' : fromW, toW]],
            fx: r.cat.fx ? function (c) { return r.cat.fx(c, from, to); } : null,
            impact: IMPACT.indexOf(r.id) > -1 ? { id: r.id, value: to } : null,
            btn: o.btn || (r.isSwitch ? (to ? 'Turn it on' : 'Turn it off') : r.type === 'choice' ? 'Change to “' + toW + '”' : r.type === 'file' ? 'Use this picture' : 'Save it'),
            steps: ['Saving the setting', 'Telling the rest of the app'],
            run: save,
            done: function (res) {
                applied(r, res);
                if (o.undo) { ToastService.success('Put back', r.t + ': ' + toW); reloadChanges(); }
                else { ToastService.success('Saved', r.t); }
            },
            row: r
        });
    }
    function applied(r, res) {
        if (res && res.setting) { setRow(res.setting); }
        if (vm.open === r.id) { closeEd(); }
        vm.saved = r.id; later(function () { if (vm.saved === r.id) { vm.saved = null; } }, 2600);
        refresh();
        quiet();
    }
    /* a refusal said where the person is (a save with no dialog: under the row, or a toast) */
    function refused(r, res) {
        if (res && res.error === 'CHANGED_ELSEWHERE' && res.setting) { setRow(res.setting); refresh(); ToastService.warning('Changed by someone else', 'It is now ' + (res.setting.words || '') + '. Choose again if you still want to.'); return; }
        if (res && res.error === 'FORBIDDEN') { ToastService.warning('Not saved', msgOf(res)); return; }
        ToastService.error('Not saved', msgOf(res));
    }

    /* ═════════════ the confirm dialog ═════════════ */
    function ask(o) {
        var d = vm.dlg = {
            k: 'confirm', eyebrow: o.eyebrow || 'Before it is saved', title: o.title, sub: o.sub || '', rows: o.rows || [], stack: false,
            fxFn: o.fx || null, fx: [], counting: false, extra: o.extra || '', btn: o.btn || 'Save it', icon: o.icon || 'fa-check', danger: !!o.danger,
            tone: o.tone || '', no: o.no || 'Leave it as it is', steps: o.steps || ['Saving', 'Done'], step: 0, run: false, err: '', go: o.run, after: o.done, row: o.row || null
        };
        // <mc-delta> draws its cells as html: the words are escaped here (a name or an address is plain text)
        d.rows = d.rows.map(function (x) { return [esc(x[0]), x[1] === '' || x[1] == null ? '' : esc(x[1]), esc(x[2])]; });
        d.stack = d.rows.some(function (x) { return String(x[1] || '').length + String(x[2] || '').length > 46; });
        d.fx = d.fxFn ? d.fxFn(null) || [] : (o.fxList || []);
        if (o.impact && d.fxFn) {
            d.counting = true;
            D.impact(vm.club, o.impact.id, o.impact.value, o.impact.slot).then(function (res) {
                if (vm.dlg !== d) { return; }
                d.counting = false;
                if (fail(res)) { return; }
                var c = angular.isArray(res.counts) ? {} : (res.counts || {});
                if (c.ahead === undefined && res.ahead !== undefined) { c.ahead = res.ahead; }
                d.fx = d.fxFn(c) || [];
            });
        }
        return d;
    }
    vm.confirm = function () {
        var d = vm.dlg;
        if (!d || d.run || !d.go) { return; }
        d.run = true; d.err = ''; d.step = 0;
        var t0 = Date.now();
        later(function () { if (vm.dlg === d && d.run && d.steps.length > 1 && d.step === 0) { d.step = 1; } }, 650);
        $q.when(d.go()).then(function (res) {
            if (vm.dlg !== d) { return; }
            if (res && res.redirected) { d.step = d.steps.length - 1; return; }   // leaving for Stripe / GoCardless: the runway stays
            if (fail(res)) {
                d.run = false; d.step = 0;
                if (res && res.error === 'CHANGED_ELSEWHERE' && res.setting) {
                    setRow(res.setting); refresh();
                    d.err = 'Someone changed this while you had it open. It is now “' + (res.setting.words || '') + '”. Close this and choose again.';
                    ToastService.handledInline();
                } else { d.err = inline(res); }
                return;
            }
            d.step = d.steps.length;
            later(function () {
                if (vm.dlg === d) { vm.dlg = null; }
                if (d.after) { d.after(res); }
            }, Math.max(250, 900 - (Date.now() - t0)));
        });
    };
    vm.closeDlg = function () { if (vm.dlg && vm.dlg.run) { return; } vm.dlg = null; };
    vm.scrim = function (e) { if (e && e.target === e.currentTarget) { vm.closeDlg(); } };

    /* ═════════════ the plain editors ═════════════ */
    vm.pick = function (r, v) { if (!r.can) { return; } change(r, v); };
    vm.edStep = function (r, n) { var ed = vm.ed; ed.val = Math.max(+r.srv.min || 0, Math.min(r.srv.max != null ? +r.srv.max : 20, (+ed.val || 0) + n)); };
    vm.edChanged = function (r) {
        var ed = vm.ed, v = r.srv.value;
        if (!ed) { return false; }
        if (r.type === 'text' || r.type === 'addr') { return String(ed.val || '').trim() !== String(v == null ? '' : v).trim(); }
        if (r.type === 'num') { return +ed.val !== +v; }
        if (r.type === 'money') { return String(ed.val).trim() !== String(+v || 0); }
        if (r.type === 'file') { return !!ed.val; }
        return true;
    };
    vm.edIn = function (r) { vm.ed.err = ''; if (r.id === 'invoice-prefix') { prefixHint(); } };
    var prefixT = null;
    function prefixHint() {
        if (prefixT) { $timeout.cancel(prefixT); }
        prefixT = later(function () {
            var ed = vm.ed, p = ed ? String(ed.val || '').trim() : '';
            if (!ed) { return; }
            if (!/^[A-Za-z0-9\-_\/.]{0,12}$/.test(p)) { ed.next = ''; return; }
            D.impact(vm.club, 'invoice-prefix', p).then(function (res) { if (vm.ed === ed && !fail(res) && res.counts) { ed.next = res.counts.next_number || ''; } });
        }, 300);
    }
    vm.edSave = function (r) {
        var ed = vm.ed, v = ed.val;
        if (r.type === 'text' || r.type === 'addr') {
            v = String(v == null ? '' : v).replace(/\r\n?/g, '\n').trim();
            if (r.req && !v) { ed.err = 'This one can’t be empty'; return; }
            if (r.id === 'club-email' && !/^\S+@\S+\.\S+$/.test(v)) { ed.err = 'That doesn’t look like an email address'; return; }
            if (r.id === 'invoice-prefix' && !/^[A-Za-z0-9\-_\/.]{0,12}$/.test(v)) { ed.err = 'Letters, numbers and - _ / . only, up to 12'; return; }
            // the ops desk's number (21 Nov 2026, Q53): optional; the server's rule (McSettings::phone_clean), said on the field
            if (r.id === 'club-phone' && v && (!/^\+?[0-9 ()\-.]+$/.test(v) || v.replace(/\D/g, '').length < 7 || v.replace(/\D/g, '').length > 15)) {
                ed.err = 'That doesn’t look like a phone number. Use digits, spaces and a + for the country code, e.g. 01895 833 327.'; return;
            }
            if (r.srv.max && v.length > +r.srv.max) { ed.err = 'Up to ' + r.srv.max + ' characters'; return; }
        }
        if (r.type === 'num') { v = +v || 0; }
        if (r.type === 'money') {
            v = String(v).trim() === '' ? 0 : +String(v).replace(/[£,\s]/g, '');
            if (isNaN(v) || v < 0 || v > (+r.srv.max || 1000000)) { ed.err = 'An amount from 0 to ' + C.N(+r.srv.max || 1000000); return; }
            v = Math.round(v * 100) / 100;
        }
        if (r.type === 'file') { change(r, ed.val, { fromW: r.srv.value ? 'A picture' : '', toW: ed.name || 'A new picture' }); return; }
        change(r, v);
    };
    /* the address: the lookup is an accelerator, the box is always yours to edit */
    vm.addrPicked = function (a) {
        if (!vm.ed || !a) { return; }
        var lines = [a.line1, a.line2, a.line3, a.line4, a.locality, a.city, a.county, a.postcode].map(function (x) { return String(x || '').trim(); }).filter(Boolean);
        var seen = {}; lines = lines.filter(function (x) { var k = x.toLowerCase(); if (seen[k]) { return false; } seen[k] = 1; return true; });
        vm.ed.val = lines.length ? lines.join('\n') : String(a.formatted || '').replace(/,\s*/g, '\n');
        vm.ed.err = '';
    };
    /* a picture: up to upload.php first, then "Use this picture" saves its saved_url */
    vm.fileChosen = function (file) {
        var ed = vm.ed; if (!ed || !file) { return; }
        if (!/^image\//.test(file.type || '')) { ed.err = 'Choose a picture: a PNG or a JPG.'; return; }
        ed.err = ''; ed.busy = true; ed.name = file.name;
        try { if (ed.preview) { URL.revokeObjectURL(ed.preview); } ed.preview = URL.createObjectURL(file); } catch (e) { ed.preview = ''; }
        D.upload(file).then(function (res) {
            if (vm.ed !== ed) { return; }
            ed.busy = false;
            if (fail(res)) { ed.err = res.message; ed.val = ''; return; }
            ed.val = res.path;
        });
    };
    /* "Ask ToAviate" (a locked row, the card machine, test / live): the v2 "Ask us" dialog (sales enquiries, C19) */
    vm.askToaviate = function (about, message) {
        EnquiryAsk.open({ topic: 'general', message: message || '', clubId: vm.club,
            context: { source: 'manage_club_settings', page: 'Manage Club › Settings', items: [{ k: 'Club', v: vm.clubTitle }, { k: 'About', v: about }] } });
    };

    /* ═════════════ how long a booking can be changed ═════════════ */
    vm.LIMS = C.PRESETS.map(function (p) {
        return { v: p[1], t: p[1], s: p[0] === 0 ? 'However long ago the booking ended' : '', q: p[0] === 0 ? 'none unlimited always forever' : p[0] % 1440 === 0 ? (p[0] / 1440) + (p[0] === 1440 ? ' day' : ' days') : '' };
    }).concat([{ v: 'custom', t: 'Another length…', s: 'Type the minutes', q: 'other custom minutes' }]);
    vm.LIM_ROLES = [['admin', 'fa-user-shield', 'Admins', 'The club’s admins and super admins'], ['instructor', 'fa-chalkboard-teacher', 'Instructors', 'Their own lessons and their students’ bookings'], ['member', 'fa-user', 'Members', 'Their own bookings']];
    function limitsDraft(v) {
        var ed = { sel: {}, err: '' };
        ['admin', 'instructor', 'member'].forEach(function (k) {
            var n = +v[k] || 0, p = C.PRESETS.filter(function (x) { return x[0] === n; })[0];
            ed[k] = n; ed.sel[k] = p ? p[1] : 'custom'; ed['m_' + k] = String(n);
        });
        return ed;
    }
    vm.limSel = function (k, v) {
        var ed = vm.ed;
        if (v === 'custom') { if (!ed[k]) { ed[k] = 90; } ed['m_' + k] = String(ed[k]); return; }
        var p = C.PRESETS.filter(function (x) { return x[1] === v; })[0];
        ed[k] = p ? p[0] : 0;
    };
    vm.limIn = function (k) { var ed = vm.ed; ed[k] = Math.max(0, parseInt(ed['m_' + k], 10) || 0); };
    vm.limChanged = function (r) { var v = r.srv.value || {}, ed = vm.ed; return !!ed && ['admin', 'instructor', 'member'].some(function (k) { return +ed[k] !== +v[k]; }); };
    vm.limSave = function (r) {
        var v = r.srv.value || {}, ed = vm.ed, K = [['admin', 'Admins'], ['instructor', 'Instructors'], ['member', 'Members']], rows = [];
        K.forEach(function (k) { var n = Math.max(0, Math.min(525600, Math.round(+ed[k[0]] || 0))); ed[k[0]] = n; if (n !== +v[k[0]]) { rows.push([k[1], C.mins(v[k[0]]), C.mins(n)]); } });
        if (!rows.length) { closeEd(); ToastService.success('Nothing was changed', ''); return; }
        var shorter = K.some(function (k) { return ed[k[0]] && (!+v[k[0]] || ed[k[0]] < +v[k[0]]); }), to = { admin: ed.admin, instructor: ed.instructor, member: ed.member };
        ask({ title: 'Change how long a booking can be changed?', sub: 'Counted from the moment the booking ends.', rows: rows,
            fxList: [shorter ? ['fa-lock', 'careful', 'Bookings that ended longer ago than the new limit lock at once for that role. A club super admin can still change them.'] : ['fa-unlock', 'careful', 'Older bookings open up again for that role.'],
                ['fa-file-invoice', 'quiet', 'A booking that has been invoiced keeps its invoice either way.']],
            btn: 'Save the limits', steps: ['Saving the limits', 'Telling the rest of the app'], row: r,
            run: function () { return D.save(vm.club, r.id, { value: to, expect: v }); },
            done: function (res) { applied(r, res); ToastService.success('Saved', r.t); } });
    };

    /* ═════════════ cancellation fees ═════════════ */
    vm.REASONS = C.REASONS; vm.NEVER = C.NEVER;
    vm.feeIn = function (k) { if (vm.ed.err) { delete vm.ed.err[k]; } };
    vm.feeWho = function (w) { vm.ed.who = w; };
    vm.feeChanged = function (r) {
        var v = r.srv.value || {}, ed = vm.ed; if (!ed) { return false; }
        return ed.who !== (v.who || 'staff') || C.REASONS.some(function (x) { var was = v.fees && +v.fees[x[0]] > 0 ? String(+v.fees[x[0]]) : ''; return String(ed.f[x[0]] || '').trim() !== was; });
    };
    vm.feeSave = function (r) {
        var v = r.srv.value || {}, ed = vm.ed, rows = [], err = {}, out = {}, money = function (n) { return McFmt.money(n); };
        C.REASONS.forEach(function (x) {
            var raw = String(ed.f[x[0]] == null ? '' : ed.f[x[0]]).replace(/[£,\s]/g, ''), n = raw === '' ? 0 : +raw;
            if (isNaN(n) || n < 0 || n > 10000) { err[x[0]] = 1; return; }
            n = Math.round(n * 100) / 100; out[x[0]] = n > 0 ? n : null;
            var was = v.fees && +v.fees[x[0]] > 0 ? +v.fees[x[0]] : 0;
            if (n !== was) { rows.push([x[1], was ? money(was) : 'No fee', n ? money(n) : 'No fee']); }
        });
        if (Object.keys(err).length) { ed.err = err; return; }
        ed.err = {};
        var wasWho = v.who || 'staff', W = { staff: 'Instructors and admins', admins: 'Admins only' };
        if (ed.who !== wasWho) { rows.push(['Who can charge or waive', W[wasWho], W[ed.who]]); }
        if (!rows.length) { closeEd(); ToastService.success('Nothing was changed', ''); return; }
        var shown = out.late_cancellation ? money(out.late_cancellation) : out.no_show ? money(out.no_show) : 'a fee';
        ask({ title: 'Change the cancellation fees?', sub: 'What the club may charge. Staff still decide each time.', rows: rows,
            fx: function (c) {
                return [['fa-calendar-check', 'ok', 'They apply to cancellations made <b>from now</b>.' + (c && c.ahead != null ? (+c.ahead ? ' The ' + C.P(c.ahead, 'booking') + ' ahead ' + (+c.ahead === 1 ? 'is' : 'are') + ' not charged anything by this.' : ' No booking is in the diary yet.') : ' Bookings ahead are not charged anything by this.')],
                    ['fa-receipt', 'quiet', 'Fees already charged or waived stay as they are.'],
                    ['fa-eye', 'careful', 'Members see “the club may charge ' + esc(shown) + '” when they cancel for one of these reasons.']];
            },
            impact: { id: 'cancellation-fees', value: null },
            btn: 'Save the fees', steps: ['Saving the fees', 'Telling the rest of the app'], row: r,
            run: function () { return D.save(vm.club, r.id, { value: { fees: out, who: ed.who }, expect: v }); },
            done: function (res) { applied(r, res); ToastService.success('Saved', r.t); } });
    };

    /* ═════════════ VAT ═════════════ */
    vm.vatOnFlip = function () { if (!vm.ed) { return; } vm.ed.on = !vm.ed.on; vm.ed.err = ''; };
    vm.vatChanged = function (r) { var v = r.srv.value || {}, ed = vm.ed; return !!ed && (!v.answered || ed.on !== !!v.on || (ed.on && (String(ed.num).trim() !== String(v.number || '') || +ed.rate !== +v.rate))); };
    vm.vatSave = function (r) {
        var v = r.srv.value || {}, ed = vm.ed, rate = +String(ed.rate).replace('%', '');
        if (ed.on && !String(ed.num).trim()) { ed.err = 'num'; return; }
        if (ed.on && (String(ed.rate).trim() === '' || isNaN(rate) || rate < 0 || rate > 100)) { ed.err = 'rate'; return; }
        ed.err = '';
        var to = ed.on ? { on: true, number: String(ed.num).trim(), rate: rate } : { on: false };
        var after = ed.on ? 'Registered · ' + to.number + ' · ' + rate + '%' : 'Not VAT registered';
        ask({ title: ed.on ? 'Charge VAT at ' + rate + '%?' : 'Stop charging VAT?', sub: 'It changes every invoice raised from now.', rows: [['VAT', v.answered ? r.srv.words : '', after]],
            fxList: [['fa-file-invoice', 'careful', ed.on ? 'Every invoice raised from now shows VAT at ' + rate + '% and the VAT number. Prices are entered VAT included, so what a member pays does not change.' : 'Invoices raised from now show no VAT.'],
                ['fa-lock', 'ok', 'Invoices already raised are never changed.'], ['fa-calculator', 'quiet', 'The accounting export follows from the same moment.']],
            btn: 'Save the VAT answer', steps: ['Saving the VAT answer', 'Telling the rest of the app'], row: r,
            run: function () { var b = { value: to }; if (v.answered) { b.expect = v.on ? { on: true, number: v.number, rate: v.rate } : { on: false }; } return D.save(vm.club, r.id, b); },
            done: function (res) { applied(r, res); ToastService.success('Saved', 'VAT'); } });
    };

    /* ═════════════ pre-flight check types ═════════════ */
    vm.CK_ROLES = McPickLists.simple([['a_check', 'Before the first flight of the day'], ['transit', 'Before each later flight'], ['custom', 'An extra check, not asked for at book-out']]);
    vm.CK_PILL = { a_check: ['good', 'First flight of the day'], transit: ['info', 'Later flights'], custom: ['muted', 'Extra'] };
    function loadChecks() {
        vm.ck = vm.ck || { list: null };
        return D.checks(vm.club).then(function (res) { takeChecks(res); });
    }
    function takeChecks(res) {
        if (fail(res)) { vm.ck = { list: [], err: msgOf(res, 'The check types didn’t load.'), can: false }; return; }
        // a write answers the list only: who may change it and whether roles exist stay what the read said
        var was = vm.ck || {};
        vm.ck = { list: res.checks || [], rolesReady: res.roles_ready !== undefined ? res.roles_ready !== false : was.rolesReady !== false,
            can: res.can_change !== undefined ? !!res.can_change : !!was.can };
    }
    function ckDone(res, msg) {
        if (fail(res)) { ToastService.error('Not saved', inline(res)); return false; }
        takeChecks(res);
        if (res.demoted && res.demoted.name) { ToastService.success(msg || 'Saved', '“' + res.demoted.name + '” is an extra check now'); }
        else if (msg) { ToastService.success(msg, ''); }
        quiet();
        return true;
    }
    vm.ckMove = function (c, dir) {
        var L = vm.ck.list.slice(), i = L.indexOf(c), j = i + dir;
        if (j < 0 || j >= L.length) { return; }
        L[i] = L[j]; L[j] = c;
        vm.ck.list = L;
        return D.orderChecks(vm.club, L.map(function (x) { return x.id; })).then(function (res) { if (fail(res)) { ToastService.error('Not moved', inline(res)); loadChecks(); return; } takeChecks(res); });
    };
    vm.ckOn = function (c) {
        return D.editCheck(vm.club, c.id, { on: !c.on }).then(function (res) { ckDone(res, c.name + (!c.on ? ': in use again' : ': no longer asked for')); });
    };
    vm.ckSeed = function () { return D.seedChecks(vm.club).then(function (res) { ckDone(res, 'Added Check A and the transit check'); }); };
    vm.ckEdit = function (c) {
        vm.dlg = { k: 'check', name0: c ? c.name : '', c: c ? { id: c.id, name: c.name, code: c.code, role: c.role || 'custom', desc: c.desc || '', on: c.on } : { id: 0, name: '', code: '', role: 'custom', desc: '', on: true }, err: {}, run: false };
    };
    vm.ckTaken = function () {
        var d = vm.dlg; if (!d || !d.c || d.c.role === 'custom' || !vm.ck || !vm.ck.list) { return null; }
        return vm.ck.list.filter(function (x) { return x.role === d.c.role && x.id !== d.c.id; })[0] || null;
    };
    vm.ckSave = function () {
        var d = vm.dlg, c = d.c; d.err = {};
        if (!String(c.name || '').trim()) { d.err.name = 'Give it a name'; }
        if (!String(c.code || '').trim()) { d.err.code = 'Give it a short code'; }
        else if (!/^[A-Za-z0-9_]{1,50}$/.test(String(c.code).trim())) { d.err.code = 'Letters, numbers and _ only, up to 50'; }
        if (d.err.name || d.err.code) { return; }
        var body = { name: String(c.name).trim(), code: String(c.code).trim(), desc: c.desc || '', on: !!c.on };
        if (vm.ck.rolesReady) { body.role = c.role || 'custom'; }
        d.run = true;
        return (c.id ? D.editCheck(vm.club, c.id, body) : D.addCheck(vm.club, body)).then(function (res) {
            d.run = false;
            if (fail(res)) {
                if (res.field && (res.field === 'name' || res.field === 'code' || res.field === 'desc' || res.field === 'role')) { d.err[res.field] = res.message; ToastService.handledInline(); }
                else { d.err.all = inline(res); }
                return;
            }
            vm.dlg = null;
            ckDone(res, body.name + ' saved');
        });
    };
    vm.ckDel = function (c) {
        ask({ tone: 'bad', eyebrow: 'Pre-flight check types', title: 'Delete “' + c.name + '”?', sub: 'Checks already recorded with it are kept.', rows: [],
            fxList: [c.role && c.role !== 'custom' ? ['fa-exclamation-triangle', 'careful', 'It is the club’s <b>' + (c.role === 'a_check' ? 'first-flight' : 'later-flights') + '</b> check. Until another check takes that role, pilots are not asked for one.'] : ['fa-check', 'ok', 'Nothing at book-out depends on it.'],
                ['fa-toggle-off', 'quiet', 'To stop asking for it and keep it, switch it off instead.']],
            btn: 'Delete it', danger: true, icon: 'fa-trash', no: 'Keep it', steps: ['Deleting the check type'],
            run: function () { return D.delCheck(vm.club, c.id).then(function (res) { if (fail(res) && res.error === 'IN_USE') { res.message = 'Pilots have recorded this check ' + C.P(res.used || 0, 'time') + ', so it is kept. Switch it off instead.'; } return res; }); },
            done: function (res) { ckDone(res, c.name + ' deleted'); } });
    };

    /* ═════════════ the nightly aircraft report ═════════════ */
    vm.DAS_ST = { success: ['good', 'Sent'], partial: ['warn', 'Partly sent'], failure: ['bad', 'Failed'], skipped: ['muted', 'Skipped'] };
    vm.DAS_INC = [['aircraft', 'Aircraft status', 'Hours to the next check, defects, paperwork'], ['forms', 'Paper log forms', 'One sheet per aircraft, in case the internet is down'], ['students', 'Tomorrow’s students', 'The next 24 hours of lessons, by instructor']];
    vm.DAS_FILES = [['aircraft', 'Aircraft'], ['forms', 'Paper forms'], ['students', 'Students']];
    function loadReport() { return D.report(vm.club).then(takeReport); }
    function takeReport(res) {
        if (fail(res) && !res.on && !res.to) { vm.das = { err: msgOf(res, 'The report’s settings didn’t load.') }; return; }
        var keep = vm.das || {};
        vm.das = res; vm.das.mail = keep.mail || ''; vm.das.hist = keep.hist; vm.das.msg = '';
    }
    function dasPut(body, ok) {
        var was = vm.das;
        return D.saveReport(vm.club, body).then(function (res) {
            if (fail(res)) {
                if (res.error === 'NO_RECIPIENT') { was.msg = 'Add at least one person first'; ToastService.handledInline(); return; }
                if (res.field === 'to' || res.field === 'email') { was.msg = msgOf(res); ToastService.handledInline(); return; }
                ToastService.error('Not saved', inline(res)); return;
            }
            takeReport(res);
            if (res.turned_off) { ToastService.warning('The nightly report is off', 'Nobody is left, so it is off'); }
            else if (ok) { ToastService.success(ok, ''); }
            quiet();
        });
    }
    vm.dasOn = function () {
        var a = vm.das; if (!a || !a.can_change) { return; }
        if (!a.on && !(a.to || []).length) { a.msg = 'Add at least one person first'; return; }
        return dasPut({ on: !a.on }, !a.on ? 'The report goes tonight at ' + (a.runs_at || 'night') : 'The nightly report is off');
    };
    vm.dasAdd = function () {
        var a = vm.das, m = String(a.mail || '').trim().toLowerCase();
        if (!/^\S+@\S+\.\S+$/.test(m)) { a.msg = 'That doesn’t look like an email address'; return; }
        if ((a.to || []).indexOf(m) > -1) { a.msg = 'They already get it'; return; }
        a.msg = '';
        return dasPut({ to: (a.to || []).concat([m]) }, m + ' gets it from tonight').then(function () { if (vm.das) { vm.das.mail = ''; } });
    };
    vm.dasKey = function (e) { if (e.keyCode === 13) { e.preventDefault(); vm.dasAdd(); } };
    vm.dasDel = function (m) { var a = vm.das; return dasPut({ to: (a.to || []).filter(function (x) { return x !== m; }) }, m + ' no longer gets it'); };
    vm.dasInc = function (k) { var a = vm.das; if (!a.can_change) { return; } var inc = {}; inc[k] = !a.inc[k]; return dasPut({ inc: inc }, 'Saved'); };
    vm.dasHist = function () { vm.das.hist = !vm.das.hist; };
    vm.dasSend = function () {
        var a = vm.das, n = (a.to || []).length, people = C.P(n, 'person', 'people');
        ask({ eyebrow: 'The nightly aircraft report', title: 'Send it now?', sub: 'Tonight’s still goes at ' + (a.runs_at || 'night') + '.', rows: [],
            fxList: [['fa-envelope', 'quiet', 'It is emailed to <b>' + esc((a.to || []).join(', ')) + '</b> straight away, with today’s figures.']],
            btn: 'Send it to ' + people, icon: 'fa-paper-plane', no: 'Not now', steps: ['Building the PDFs', 'Emailing ' + people],
            run: function () { return D.sendReport(vm.club).then(function (res) { if (fail(res) && res.error === 'SEND_FAILED' && res.on !== undefined) { takeReport(angular.extend({}, res, { success: true })); } return res; }); },
            done: function (res) { takeReport(res); ToastService.success('Sent', (res.result && res.result.message) || ('To ' + people)); } });
    };
    vm.dasPdf = function (k, label) {
        var t = TaDocFull.open({ index: 0, count: 1, actions: true, at: function () { return vm.pdfView || {}; }, onClose: function () { if (vm.pdfView && vm.pdfView.url) { try { URL.revokeObjectURL(vm.pdfView.url); } catch (e) { } } vm.pdfView = null; } });
        vm.pdfView = { title: 'Last night’s ' + lc(label), sub: 'The nightly aircraft report', kind: 'pdf', name: 'nightly-' + k + '.pdf', ext: 'pdf' };
        D.reportFile(vm.club, k).then(function (res) {
            if (fail(res)) { if (t && t.close) { t.close(); } ToastService.warning('Not there', 'Last night’s ' + lc(label) + ' PDF isn’t there.'); return; }
            if (vm.pdfView) { vm.pdfView.url = URL.createObjectURL(res.blob); }
        });
    };

    /* ═════════════ when the automatic jobs run ═════════════ */
    vm.HOURS = McPickLists.times('00:00', '23:00', 60);
    function loadJobs() { return D.jobs(vm.club).then(takeJobs); }
    function takeJobs(res) {
        if (fail(res)) { vm.jobs = { err: res.error === 'NOT_AVAILABLE' ? 'Job times aren’t available yet.' : msgOf(res, 'The job times didn’t load.') }; return; }
        vm.jobs = res;
        (res.jobs || []).forEach(function (j) {
            j.pick = j.time;
            var okRun = !j.last || /trigger|success|ok/i.test(j.last.outcome || 'triggered');
            j.line = j.on ? (j.last ? 'Last ran ' + vm.whenLocal(j.last.at) + (j.next_at ? ' · next ' + vm.lcWhen(j.next_at) : '') : 'Has not run yet' + (j.next_at ? ' · first run ' + vm.lcWhen(j.next_at) : '')) : 'Switched off: it does not run';
            j.lineOk = j.on && okRun; j.lineBad = j.on && !okRun;
            if (j.lineBad && j.last && j.last.message) { j.line += ' · ' + j.last.message; }
        });
        vm.jobs.zoneWords = res.timezone === 'UTC' ? 'Times are in <b>UTC</b>: they do not move with the clocks in spring and autumn.' : 'Times are the club’s own: <b>' + esc(res.timezone) + '</b>. They move with the clocks in spring and autumn.';
    }
    vm.jobTime = function (j, v) {
        if (!v || v === j.time) { return; }
        return D.saveJob(vm.club, j.id, { time: v }).then(function (res) {
            if (fail(res)) { j.pick = j.time; ToastService.error('Not saved', inline(res)); return; }
            takeJobs(res); quiet();
            ToastService.success(j.name, 'now runs at ' + v);
        });
    };
    vm.jobOn = function (j) {
        if (!vm.jobs.can_change) { return; }
        if (!j.on) {
            return D.saveJob(vm.club, j.id, { on: true }).then(function (res) {
                if (fail(res)) { ToastService.error('Not saved', inline(res)); return; }
                takeJobs(res); quiet(); ToastService.success(j.name, 'runs again, next at ' + j.time);
            });
        }
        var fx;
        if (j.id === 'dd') { fx = ['fa-university', 'no', '<b>Nothing is collected by direct debit</b> until it is switched back on. Invoices waiting now stay waiting.']; }
        else if (j.id === 'renew') { fx = ['fa-id-card', 'no', 'Memberships stop renewing by themselves. Members whose membership ends are told to renew by hand.']; }
        else { fx = ['fa-envelope', 'careful', 'Those emails are not sent. Nothing else changes.']; }
        ask({ tone: j.money ? 'warn' : '', eyebrow: 'When the automatic jobs run', title: 'Switch off “' + j.name + '”?', sub: j.sentence, rows: [[j.name, 'Every day at ' + j.time, 'Off']],
            fxList: [fx, ['fa-undo', 'quiet', 'Switching it back on starts it again at its hour. It does not catch up on the days missed.']],
            btn: 'Switch it off', danger: !!j.money, no: 'Keep it running', steps: ['Switching it off'],
            run: function () { return D.saveJob(vm.club, j.id, { on: false }); },
            done: function (res) { takeJobs(res); quiet(); ToastService.warning(j.name + ' is off', ''); } });
    };

    /* ═════════════ the week: opening hours and booking slots ═════════════ */
    var D0 = 360, SPAN = 960;   // the picture runs 06:00 → 22:00
    function tMin(t) { var p = String(t || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
    function endMin(t) { var m = tMin(t); return m === 0 ? 1440 : m; }
    function pct(m) { return Math.max(0, Math.min(100, (m - D0) / SPAN * 100)); }
    function fmtMin(m) { return p2(Math.floor(m / 60)) + ':' + p2(m % 60); }
    function withTimes(list, extra) {
        var have = {}; list.forEach(function (x) { have[x.v] = 1; });
        (extra || []).forEach(function (t) { if (t && !have[t]) { list.push({ v: t, t: t, q: t.replace(':', '') }); have[t] = 1; } });
        return list.sort(function (a, b) { return (a.v === '00:00' ? 1440 : tMin(a.v)) - (b.v === '00:00' ? 1440 : tMin(b.v)); });
    }
    function timeLists(extra) {
        vm.T_FROM = withTimes(McPickLists.times('05:00', '23:30', 30), extra);
        vm.T_TO = withTimes(McPickLists.times('05:30', '23:30', 30).concat([{ v: '00:00', t: 'Midnight', q: '0000 00.00 000 2400 24:00 12am midnight' }]), extra);
    }
    function wkDraft(h) {
        var o = {};
        C.DAYS.forEach(function (x) { var v = h ? h[x[0]] : undefined; o[x[0]] = v === null ? { on: false, open: '', close: '' } : v ? { on: true, open: v.open, close: v.close } : { on: true, open: '', close: '' }; });
        return o;
    }
    function wkBuilt(W) {
        var o = {}, any = false;
        C.DAYS.forEach(function (x) { var r = W[x[0]]; if (!r.on) { o[x[0]] = null; any = true; } else if (r.open && r.close) { o[x[0]] = { open: r.open, close: r.close }; any = true; } });
        return any ? o : null;
    }
    function wkBad(r) { return r.on && r.open && r.close && endMin(r.close) <= tMin(r.open); }
    function wkHalf(r) { return r.on && (!!r.open) !== (!!r.close); }
    function dayWords(v) { return v === null ? 'Closed' : v ? v.open + '–' + (v.close === '00:00' ? 'midnight' : v.close) : 'Not set'; }
    function takeWeek(res) {
        if (fail(res)) { vm.err = errOf(res); return; }
        vm.wk = { read: res, can: !!res.can_change, ahead: +res.ahead || 0, slots: res.slots || [] };
        vm.wk.saved = res.hours && angular.isObject(res.hours.value) && Object.keys(res.hours.value).length ? res.hours.value : null;
        vm.wk.W = wkDraft(vm.wk.saved);
        vm.wk.who = (res.hours && res.hours.who) || 'Admins and super admins';
        var extra = [];
        angular.forEach(vm.wk.W, function (d) { extra.push(d.open, d.close); });
        vm.wk.slots.forEach(function (s) { extra.push(s.from, s.to); });
        timeLists(extra);
        if (res.hours) { setRow(res.hours); }
        angular.forEach(res.rules || {}, function (srv) { setRow(srv); });
        wkRefresh();
    }
    function wkRefresh() {
        var wk = vm.wk; if (!wk) { return; }
        var now = wkBuilt(wk.W), was = wk.saved || {}, todayK = new Date().getDay() || 7, ch = [];
        wk.now = now;
        wk.days = C.DAYS.map(function (x) {
            var r = wk.W[x[0]], changed = angular.toJson((now || {})[x[0]]) !== angular.toJson(was[x[0]]);
            if (changed) { ch.push(x); }
            return { k: x[0], name: x[1], short: x[2], r: r, bad: wkBad(r), half: wkHalf(r), unset: r.on && !r.open && !r.close, changed: changed };
        });
        wk.changed = ch;
        wk.anyBad = wk.days.some(function (d) { return d.bad || d.half; });
        var on = wk.slots.filter(function (s) { return s.on; });
        wk.pic = C.DAYS.map(function (x) {
            var v = now ? now[x[0]] : undefined;
            return { short: x[2], today: x[0] === todayK, closed: v === null, unset: !v && v !== null,
                band: v ? { l: pct(tMin(v.open)).toFixed(2), w: (pct(endMin(v.close)) - pct(tMin(v.open))).toFixed(2) } : null,
                slots: v === null ? [] : on.map(function (s) { var out = !!v && (tMin(s.from) < tMin(v.open) || endMin(s.to) > endMin(v.close)); return { l: (pct(tMin(s.from))).toFixed(2), w: (pct(endMin(s.to)) - pct(tMin(s.from))).toFixed(2), out: out, title: s.label + ' ' + s.from + '–' + s.to }; }),
                t: v ? dayWords(v) : '' };
        });
        wk.picLabel = 'The club’s week: ' + hoursWords(now);
        wk.ticks = [6, 8, 10, 12, 14, 16, 18, 20, 22].map(function (h) { return { h: p2(h), l: pct(h * 60).toFixed(2) }; });
        wk.slotRows = wk.slots.map(function (s, i) {
            var ov = s.on && wk.slots.filter(function (o) { return o !== s && o.on && tMin(o.from) < endMin(s.to) && tMin(s.from) < endMin(o.to); })[0];
            var out = s.on && now ? C.DAYS.filter(function (x) { var v = now[x[0]]; return v && (tMin(s.from) < tMin(v.open) || endMin(s.to) > endMin(v.close)); }) : [];
            var warn = ov ? 'Overlaps ' + ov.label : out.length ? 'Outside the opening hours ' + (out.length === 7 ? 'every day' : 'on ' + (out.length > 2 ? out.length + ' days' : out.map(function (x) { return x[2]; }).join(' and '))) : '';
            return { s: s, i: i, first: i === 0, last: i === wk.slots.length - 1, len: McFmt.hm((endMin(s.to) - tMin(s.from)) / 60), warn: warn };
        });
        wk.offered = on.length;
        wk.pill = ch.length ? { tone: 'warn', t: ch.length + ' not saved' } : { tone: now ? 'good' : 'muted', t: now ? 'Saved' : 'Not set' };
        wk.sub = ch.length ? 'As it will be once you save: ' + C.P(ch.length, 'day') + ' changed.' : 'What the scheduler and Find a slot work from.';
        wk.barHint = C.P(ch.length, 'day') + ' changed, not saved yet';
    }
    function hoursWords(h) {
        if (!h) { return 'Not set'; }
        var parts = [], run = null;
        C.DAYS.forEach(function (x) { var v = h[x[0]], k = v === undefined ? '?' : v === null ? 'closed' : v.open + '–' + (v.close === '00:00' ? 'midnight' : v.close); if (run && run.k === k) { run.to = x[2]; } else { run = { k: k, from: x[2], to: x[2] }; parts.push(run); } });
        return parts.filter(function (p) { return p.k !== '?'; }).map(function (p) { return (p.from === p.to ? p.from : p.from + '–' + p.to) + ' ' + p.k; }).join(' · ') || 'Not set';
    }
    function wkRo() { if (vm.wk && vm.wk.can) { return false; } ToastService.warning(vm.wk.who + ' can change this', ''); return true; }
    vm.ohOn = function (d) {
        if (wkRo()) { return; }
        var r = vm.wk.W[d.k]; r.on = !r.on;
        if (r.on && !r.open && !r.close) { var mon = vm.wk.W[1]; if (mon.on && mon.open && d.k !== 1) { r.open = mon.open; r.close = mon.close; } }
        wkRefresh();
    };
    vm.ohT = function () { wkRefresh(); };
    vm.ohCopy = function (all) {
        if (wkRo()) { return; }
        var W = vm.wk.W, m = W[1];
        if (wkBad(m) || wkHalf(m)) { ToastService.warning('Put Monday right first', ''); return; }
        (all ? [2, 3, 4, 5, 6, 7] : [2, 3, 4, 5]).forEach(function (k) { W[k] = { on: m.on, open: m.open, close: m.close }; });
        wkRefresh();
        ToastService.success(all ? 'Monday copied to every day' : 'Monday copied to Tuesday to Friday', '');
    };
    vm.ohClear = function () { if (wkRo()) { return; } vm.wk.W = wkDraft(null); wkRefresh(); };
    vm.ohDiscard = function () { vm.wk.W = wkDraft(vm.wk.saved); wkRefresh(); ToastService.success('Back to the saved hours', ''); };
    vm.ohSave = function () {
        var wk = vm.wk, now = wk.now, was = wk.saved || {}, r = vm.rows['opening-hours'];
        if (wk.anyBad) { return; }
        ask({ title: now ? 'Save the new opening hours?' : 'Clear the opening hours?', sub: 'What the scheduler shades and the booking form warns about.',
            rows: wk.changed.map(function (x) { return [x[1], was[x[0]] === undefined ? '' : dayWords(was[x[0]]), dayWords((now || {})[x[0]])]; }),
            fx: function (c) {
                var out = [];
                if (!c) { out.push(['fa-calendar-alt', 'quiet', 'Bookings ahead outside the new hours stay in the diary, and show on shaded time. Nobody is told and nothing is cancelled.']); }
                else if (c.outside) { out.push(['fa-calendar-alt', 'careful', '<b>' + C.P(c.outside, 'booking') + ' ahead ' + (+c.outside === 1 ? 'is' : 'are') + ' outside the new opening hours.</b> They stay in the diary, and show on shaded time. Nobody is told and nothing is cancelled.']); }
                else { out.push(['fa-check', 'ok', (c.ahead || wk.ahead) ? 'No booking ahead is outside the new hours.' : 'There are no bookings yet.']); }
                var so = (c && c.slots_outside) || [];
                if (so.length) { out.push(['fa-th-large', 'careful', 'The slot' + (so.length > 1 ? 's' : '') + ' <b>' + so.map(function (x) { return esc(x.label); }).join(', ') + '</b> run' + (so.length > 1 ? '' : 's') + ' outside the new hours on some days. Members can still book ' + (so.length > 1 ? 'them' : 'it') + '.']); }
                out.push(['fa-info-circle', 'quiet', 'From now, a booking made outside the hours gets a warning (“you can still book, just check with the club”).']);
                return out;
            },
            impact: { id: 'opening-hours', value: now || {} },
            btn: 'Save the opening hours', steps: ['Saving the hours', 'Shading the scheduler'], row: r,
            run: function () { return D.save(vm.club, 'opening-hours', { value: now || null, expect: wk.saved || null }); },
            done: function () { ToastService.success('The opening hours are saved', ''); D.week(vm.club).then(function (res) { if (!fail(res)) { takeWeek(res); } }); quiet(); } });
    };
    /* booking slots */
    function slotsDone(res, msg) {
        if (fail(res)) { ToastService.error('Not saved', inline(res)); return false; }
        vm.wk.slots = res.slots || [];
        wkRefresh();
        if (msg) { ToastService.success(msg, ''); }
        quiet();
        return true;
    }
    vm.slSeed = function () { return D.seedSlots(vm.club).then(function (res) { slotsDone(res, 'Four slots added: change them to suit the club'); }); };
    vm.slMove = function (s, dir) {
        var L = vm.wk.slots.slice(), i = L.indexOf(s), j = i + dir;
        if (j < 0 || j >= L.length) { return; }
        L[i] = L[j]; L[j] = s; vm.wk.slots = L; wkRefresh();
        return D.orderSlots(vm.club, L.map(function (x) { return x.id; })).then(function (res) { if (fail(res)) { ToastService.error('Not moved', inline(res)); D.week(vm.club).then(takeWeek); return; } slotsDone(res); });
    };
    vm.slEdit = function (s) {
        var L = vm.wk.slots, last = L[L.length - 1], from = last ? last.to : '08:30';
        if (from === '00:00') { from = '08:30'; }
        vm.dlg = { k: 'slot', name0: s ? s.label : '', s: s ? { id: s.id, label: s.label, from: s.from, to: s.to, on: s.on } : { id: 0, label: '', from: from, to: fmtMin(Math.min(1410, tMin(from) + 120)), on: true }, err: {}, run: false };
        vm.slCheck();
    };
    vm.slCheck = function () {
        var d = vm.dlg; if (!d || d.k !== 'slot') { return; }
        var s = d.s, wk = vm.wk;
        d.badT = !!(s.from && s.to && endMin(s.to) <= tMin(s.from));
        d.ov = !d.badT && s.on ? wk.slots.filter(function (o) { return o.id !== s.id && o.on && tMin(o.from) < endMin(s.to) && tMin(s.from) < endMin(o.to); })[0] || null : null;
        var h = wk.saved;
        d.out = !d.badT && h ? C.DAYS.filter(function (x) { var v = h[x[0]]; return v && (tMin(s.from) < tMin(v.open) || endMin(s.to) > endMin(v.close)); }).map(function (x) { return x[1]; }) : [];
        d.outWords = d.out.length === 7 ? 'every day' : 'on ' + d.out.join(', ');
    };
    vm.slSave = function () {
        var d = vm.dlg, s = d.s; d.err = {};
        if (!String(s.label || '').trim()) { d.err.label = 'Give it a name'; return; }
        if (d.badT) { return; }
        var body = { label: String(s.label).trim(), from: s.from, to: s.to, on: !!s.on };
        d.run = true;
        return (s.id ? D.editSlot(vm.club, s.id, body) : D.addSlot(vm.club, body)).then(function (res) {
            d.run = false;
            if (fail(res)) {
                if (res.field === 'label' || res.field === 'from' || res.field === 'to') { d.err[res.field] = res.message; ToastService.handledInline(); }
                else { d.err.all = inline(res); }
                return;
            }
            vm.dlg = null;
            slotsDone(res, body.label + ' ' + body.from + '–' + body.to + ' saved');
            vm.slFlash = s.id || res.id; later(function () { vm.slFlash = null; }, 2000);
        });
    };
    vm.slOn = function (s) {
        if (wkRo()) { return; }
        if (!s.on) { return D.editSlot(vm.club, s.id, { on: true }).then(function (res) { slotsDone(res, s.label + ' is offered to members again'); }); }
        ask({ eyebrow: 'Booking slots', title: 'Stop offering “' + s.label + '”?', sub: s.from + ' – ' + s.to + ', every day.', rows: [[s.label, 'Offered', 'Not offered']],
            fx: function (c) {
                return [c ? (c.in_slot ? ['fa-calendar-alt', 'careful', '<b>' + C.P(c.in_slot, 'booking') + ' ahead</b> ' + (+c.in_slot === 1 ? 'is' : 'are') + ' in this slot. They stay in the diary.'] : ['fa-check', 'ok', 'No booking ahead is in this slot.']) : ['fa-calendar-alt', 'quiet', 'Bookings already in this slot stay in the diary.'],
                    ['fa-users', 'quiet', 'Members without free booking can no longer pick it. Instructors and admins still book any time.']];
            },
            impact: { id: 'booking-slots', value: undefined, slot: s.id },
            btn: 'Stop offering it', no: 'Keep offering it', steps: ['Saving the slot'],
            run: function () { return D.editSlot(vm.club, s.id, { on: false }); },
            done: function (res) { slotsDone(res, s.label + ' is no longer offered'); } });
    };
    vm.slDel = function (s) {
        var last = vm.wk.slots.length === 1;
        ask({ tone: 'bad', eyebrow: 'Booking slots', title: 'Delete “' + s.label + '”?', sub: s.from + ' – ' + s.to + ', every day.', rows: [],
            fxList: [['fa-calendar-alt', 'ok', 'Bookings already made in it stay in the diary.'], last ? ['fa-unlock', 'careful', 'It is the last slot: with none, <b>every member books any time</b>.'] : ['fa-toggle-off', 'quiet', 'To stop offering it and keep it, switch it off instead.']],
            btn: 'Delete the slot', danger: true, icon: 'fa-trash', no: 'Keep it', steps: ['Deleting the slot'],
            run: function () { return D.delSlot(vm.club, s.id); },
            done: function (res) { slotsDone(res, s.label + ' deleted'); } });
    };

    /* ═════════════ how the club is paid ═════════════ */
    vm.payBack = data.back || null;          // 'return' (Stripe finished or not) | 'refresh' (not finished)
    vm.stripeId = $stateParams.stripe_id || null;
    function stripeReturn() {
        vm.returned = true;
        return D.stripeReturn(vm.club, vm.stripeId).then(function (res) {
            if (fail(res)) { vm.payBanner = { tone: 'bad', t: 'Stripe could not be linked.', s: msgOf(res, 'Try again from “Connect card payments”.') }; ToastService.handledInline(); return D.pay(vm.club); }
            vm.payBanner = res.back === 'done' ? { tone: 'good', t: 'Stripe is connected.', s: 'Card payments for the club are now paid into its own Stripe account. Members can save a card and pay from today.' }
                : { tone: 'warn', t: 'The Stripe set-up was not finished.', s: 'Stripe still needs some details from the club, so card payments are not on yet. Nothing was lost: carry on where you stopped.', cont: true };
            return res;
        });
    }
    if (vm.page === 'pay' && vm.payBack === 'refresh') {
        vm.payBanner = { tone: 'warn', t: 'The Stripe set-up was not finished.', s: 'Stripe still needs some details from the club, so card payments are not on yet. Nothing was lost: carry on where you stopped.', cont: true };
    }
    /* Back from GoCardless on this page (21 Nov 2026, Q91): mc_settings.js kept ?code&state (or ?error&state) at boot. Read
       once, at most two hours old (the server's state lives two hours), then finished by payments/gocardless_return. */
    vm.gcBack = (function () {
        if (vm.page !== 'pay' || vm.payBack) { return null; }
        try {
            var raw = $window.sessionStorage.getItem('toaviate_v2_gcl_oauth');
            if (!raw) { return null; }
            $window.sessionStorage.removeItem('toaviate_v2_gcl_oauth');
            $location.search('code', null).search('state', null).search('error', null).replace();   // the code is single use
            var g = JSON.parse(raw);
            return g && g.state && (Date.now() - (+g.at || 0)) < 7200000 ? g : null;
        } catch (e) { return null; }
    }());
    /* Back from Stripe's own sign-in (8 Dec 2026: "connect the Stripe account the club already has"): mc_settings.js kept
       ?code&state (or ?error&state) at boot. Read once, at most an hour old (the server's state lives an hour). */
    vm.stBack = (function () {
        if (vm.page !== 'pay' || vm.payBack !== 'existing') { return null; }
        try {
            var raw = $window.sessionStorage.getItem('toaviate_v2_stripe_oauth');
            if (!raw) { return null; }
            $window.sessionStorage.removeItem('toaviate_v2_stripe_oauth');
            $location.search('code', null).search('state', null).search('error', null).search('error_description', null).search('scope', null).replace();   // the code is single use
            var g = JSON.parse(raw);
            return g && g.state && (Date.now() - (+g.at || 0)) < 3600000 ? g : null;
        } catch (e) { return null; }
    }());
    function stripeExistingReturn() {
        var g = vm.stBack;
        vm.stBack = null;
        if (g.error || !g.code) {
            vm.payBanner = { tone: 'warn', t: 'The Stripe account was not connected.', s: 'It was stopped at Stripe, so nothing changed. Card payments carry on as they were.' };
            return D.pay(vm.club);
        }
        return D.stripeExistingReturn(vm.club, g.code, g.state).then(function (res) {
            if (fail(res)) { vm.payBanner = { tone: 'bad', t: 'The Stripe account was not connected.', s: msgOf(res, 'Nothing was changed. Try again with “Connect a Stripe account you already have”.') }; ToastService.handledInline(); return D.pay(vm.club); }
            vm.payBanner = res.back === 'done' ? { tone: 'good', t: 'The club’s own Stripe account is connected.', s: 'Card payments are now made on that account: Stripe pays the club directly and takes its own fees there. Members add their card again before paying with a saved card.' }
                : { tone: 'warn', t: 'The Stripe account is connected, but Stripe is not ready to take payments on it.', s: 'Stripe still needs something from the club on that account. Open Stripe to see what.' };
            return res;
        });
    }
    function gcReturn() {
        var g = vm.gcBack;
        vm.gcBack = null;
        if (g.error || !g.code) {
            vm.payBanner = { tone: 'warn', t: 'Direct debit was not connected.', s: 'It was stopped at GoCardless, so nothing changed. Members who pay by direct debit carry on as before.' };
            return D.pay(vm.club);
        }
        return D.gcReturn(vm.club, g.code, g.state).then(function (res) {
            if (fail(res)) { vm.payBanner = { tone: 'bad', t: 'Direct debit was not connected.', s: msgOf(res, 'Nothing was changed. Try again with “Reconnect direct debit”.') }; ToastService.handledInline(); return D.pay(vm.club); }
            vm.payBanner = { tone: 'good', t: 'Direct debit is connected.', s: 'GoCardless is linked to the club. Members who already pay this way are kept, and invoices waiting go with the next collection.' };
            return res;
        });
    }
    function takePay(res) {
        if (fail(res)) { vm.payErr = msgOf(res, 'What is connected couldn’t be read.'); vm.pay = null; return; }
        vm.payErr = null;
        var p = vm.pay = res, st = p.stripe || {}, gc = p.gocardless || {}, m = p.machine || {};
        var good = function (x) { return x === 'ok' || x === 'connected'; };
        p.sOk = good(st.state); p.gOk = good(gc.state);
        p.sTone = C.connTone(st.state); p.gTone = C.connTone(gc.state);
        p.flow = [['card', 'fa-credit-card', 'by card', p.sOk], ['dd', 'fa-university', 'by direct debit', p.gOk], ['machine', 'fa-cash-register', 'at the card machine', m.state === 'online' && p.sOk]];
        p.sKv = p.sOk ? [['Stripe account', st.account_end ? 'ending ' + st.account_end : 'Linked'], ['Paid into', st.bank ? esc(st.bank.name || 'The club’s bank') + (st.bank.last4 ? ' · account ending ' + esc(st.bank.last4) : '') : 'Not given yet'],
            ['Connected', st.since ? McFmt.date(st.since) : 'Not known'], ['Mode', p.mode && p.mode.mode === 'live' ? 'Live' : 'Test']] : null;
        p.sUses = p.sOk ? [['fa-check', 'ok', 'Members saving a card and paying at book-in'], ['fa-check', 'ok', 'Invoices paid online, and the card machine'], ['fa-check', 'ok', 'Voucher flights sold on the club’s website']]
            : [['fa-times', 'no', 'Members <b>can’t pay by card</b>: not at book-in, not online, not at the machine.'], ['fa-times', 'no', 'The voucher shop on the website can’t sell.'], ['fa-check', 'ok', 'Direct debit, cash and bank transfer still work.']];
        var waiting = vm.seeMoney() && gc.waiting_words ? gc.waiting_words + ' waiting' : '';
        p.gKv = p.gOk ? [['Members paying this way', C.N(gc.mandates || 0)], ['Next collection', gc.next_collection ? McFmt.day(gc.next_collection) : 'Not set', waiting],
            ['Connected', gc.since ? McFmt.date(gc.since) : 'Not known'], ['Collected', (vm.rows['collection-day'] && vm.rows['collection-day'].srv.words) || gc.collected || 'Not set']] : null;
        p.gUses = p.gOk ? [['fa-check', 'ok', 'Flights, memberships and fees, gathered into one payment per member'], ['fa-check', 'ok', 'Membership renewals']]
            : gc.state === 'failing' ? [['fa-times', 'no', '<b>Nothing is collected.</b>' + (vm.seeMoney() && gc.waiting_words ? ' ' + esc(gc.waiting_words) + ' of invoices is waiting and stays waiting.' : ' Invoices waiting stay waiting.')], ['fa-times', 'no', 'New members can’t sign a direct debit.'], ['fa-check', 'ok', 'Members’ existing direct debits are kept: they are not asked again.']]
            : [['fa-minus', 'quiet', 'Members pay by card, each time or with a saved card.']];
        p.mPill = m.state === 'online' ? ['good', 'Online'] : m.state === 'offline' ? ['warn', 'Switched off or out of range'] : m.state === 'unknown' ? ['muted', 'Not known'] : ['muted', 'Not set up'];
        p.live = p.mode && p.mode.mode === 'live';
        p.modeSub = p.live ? 'Real money is taken.' + (p.mode.since ? ' Switched on ' + McFmt.date(p.mode.since) + (p.mode.by ? ' by ' + p.mode.by : '') + '.' : '') : 'Nothing is real yet: payments go to Stripe’s and GoCardless’s practice systems.';
        p.modeFx = [['fa-users', 'careful', 'Members’ saved cards and direct debits belong to one mode. Switching puts them away, and brings back any the other mode had.'], ['fa-plug', 'quiet', 'The club’s own connections above are per mode too.'], ['fa-lock', 'quiet', 'Only ToAviate switches it, and every switch is kept with who and when.']];
        p.feeTiles = p.fees ? [{ k: 'Of each payment', v: (+p.fees.app_fee_percent || 0) + '%', s: 'taken as the payment is made' }, { k: 'A flight', v: McFmt.money(p.fees.per_flight, p.fees.per_flight_currency || p.currency), s: 'each flight booked in' },
            { k: 'Website voucher sales', v: p.fees.voucher_percent != null ? (+p.fees.voucher_percent) + '%' : '—', s: 'of each voucher sold by the widget' }] : null;
        if (vm.payBanner && vm.payBanner.tone === 'warn' && p.sOk && vm.payBack === 'refresh') { vm.payBanner = null; }
    }
    vm.seeMoney = function () { var y = vm.read && vm.read.you; return !!y && (y.staff || (y.areas || []).indexOf('accounting') > -1); };
    vm.payFresh = function () { return D.pay(vm.club, true).then(function (res) { takePay(res); if (!fail(res)) { ToastService.success('Checked again', 'Stripe and GoCardless were asked just now'); } }); };
    function redirectTo(url) { if (url) { $window.location.href = url; return { redirected: true, success: false }; } return { success: false, error: 'STRIPE_FAILED', message: 'No address came back. Try again.' }; }
    vm.stripeGo = function () {
        var p = vm.pay, st = p && p.stripe || {}, cont = st.state === 'unfinished' || (vm.payBanner && vm.payBanner.cont);
        var mode = cont ? 'continue' : (st.state === 'none' || !st.state ? 'connect' : 'continue');
        ask({ eyebrow: 'Card payments', title: mode === 'continue' ? 'Carry on with Stripe?' : 'Connect card payments?', sub: 'You are leaving ToAviate for Stripe, and come back here when it is done.',
            rows: [['Card payments', st.word || 'Not connected', 'Connected']],
            fxList: [['fa-clock', 'quiet', 'About ten minutes. Have the club’s bank details and the company number to hand.'], ['fa-user-shield', 'quiet', 'Stripe asks who runs the club. It is Stripe that checks it, not ToAviate.'], ['fa-undo', 'ok', 'Stopping half way loses nothing: “Continue the set-up” picks it up.']],
            btn: 'Go to Stripe', icon: 'fa-external-link-alt', no: 'Not now', steps: ['Asking Stripe for the club’s set-up page', 'Opening Stripe'],
            run: function () {
                var b = { mode: mode }; if (mode === 'continue' && vm.payBack === 'refresh' && vm.stripeId) { b.stripe_id = vm.stripeId; }
                return D.stripeLink(vm.club, b).then(function (res) { return fail(res) ? res : redirectTo(res.url); });
            } });
    };
    vm.stripeChange = function () {
        var st = (vm.pay && vm.pay.stripe) || {};
        ask({ tone: 'warn', eyebrow: 'Card payments', title: 'Change the club’s Stripe account?', sub: 'For when the club has a new bank or a new company. Rare.',
            rows: [['Stripe account', st.account_end ? 'ending ' + st.account_end : 'This one', 'A new one, set up at Stripe']],
            fxList: [['fa-credit-card', 'no', '<b>Members’ saved cards stay with the old account.</b> Each member adds their card again before they can pay with it.'], ['fa-pause', 'careful', 'Until the new account is finished at Stripe, nobody can pay by card.'], ['fa-file-invoice', 'quiet', 'Payments already taken, and their refunds, stay with the old account.']],
            btn: 'Go to Stripe to change it', danger: true, icon: 'fa-external-link-alt', no: 'Keep this account', steps: ['Asking Stripe for a set-up page', 'Opening Stripe'],
            run: function () { return D.stripeLink(vm.club, { mode: 'change', confirm: true }).then(function (res) { return fail(res) ? res : redirectTo(res.url); }); } });
    };
    /* 8 Dec 2026: connect the Stripe account the club ALREADY HAS (its own prices and history), through Stripe's sign-in */
    vm.stripeExisting = function () {
        var st = (vm.pay && vm.pay.stripe) || {}, has = !!st.state && st.state !== 'none';
        ask({ tone: has ? 'warn' : null, eyebrow: 'Card payments', title: has ? 'Use a Stripe account the club already has instead?' : 'Connect a Stripe account the club already has?',
            sub: 'You sign in to Stripe, choose the club’s account, and come back here.',
            rows: [['Stripe account', has ? (st.account_end ? 'ending ' + st.account_end : 'The one connected now') : 'Not connected', 'The club’s own, chosen at Stripe']],
            fxList: [['fa-check', 'ok', 'Card payments are made on the club’s own Stripe account. Stripe pays the club and takes its fees there, at the prices the club has with Stripe.'],
                ['fa-user-shield', 'quiet', 'You need the sign-in of the club’s Stripe account. ToAviate never sees its password.']]
                .concat(has ? [['fa-credit-card', 'no', '<b>Members’ saved cards stay with the account connected now.</b> Each member adds their card again before they can pay with it.']] : []),
            btn: 'Go to Stripe', danger: has, icon: 'fa-external-link-alt', no: 'Not now', steps: ['Asking Stripe for its sign-in page', 'Opening Stripe'],
            run: function () { return D.stripeExistingLink(vm.club).then(function (res) { return fail(res) ? res : redirectTo(res.url); }); } });
    };
    vm.stripeOpen = function () {
        var w = null;
        try { w = $window.open('', '_blank'); } catch (e) { w = null; }
        return D.stripeDashboard(vm.club).then(function (res) {
            if (fail(res) || !res.url) { if (w) { w.close(); } ToastService.error('Stripe didn’t open', inline(res)); return; }
            if (w) { w.location.href = res.url; } else { $window.location.href = res.url; }
        });
    };
    vm.gcGo = function () {
        var gc = (vm.pay && vm.pay.gocardless) || {}, re = gc.state && gc.state !== 'none';
        ask({ eyebrow: 'Direct debit', title: re ? 'Reconnect direct debit?' : 'Connect direct debit?', sub: 'You are leaving ToAviate for GoCardless, and come back to ToAviate when it is done.',
            rows: [['Direct debit', gc.word || 'Not connected', 'Connected']],
            fxList: re ? [['fa-users', 'ok', +gc.mandates ? 'The ' + C.P(gc.mandates, 'member') + ' who already ' + (+gc.mandates === 1 ? 'pays this way is' : 'pay this way are') + ' kept. Nobody signs again.' : 'No member pays this way yet, so nobody has to sign again.'], ['fa-university', 'quiet', 'Invoices waiting go with the next collection.']]
                : [['fa-clock', 'quiet', 'About ten minutes, with the club’s bank details.'], ['fa-users', 'ok', 'Members are then offered direct debit on their memberships page. Nobody is moved to it.']],
            btn: 'Go to GoCardless', icon: 'fa-external-link-alt', no: 'Not now', steps: ['Opening GoCardless'],
            run: function () { return D.gcLink(vm.club).then(function (res) { return fail(res) ? res : redirectTo(res.url); }); } });
    };

    /* ═════════════ changed recently ═════════════ */
    vm.ch = { by: '', list: null, people: [], who: [], total: 0, more: false, next: null, ready: true };
    /* the words of a history line. The server's words say the setting's summary; where that summary can't show the change
       (a list whose count stayed the same, the report's people while it is off, a job's sentence) the line says what changed. */
    function listDiff(a, b, nameOf) {
        a = angular.isArray(a) ? a : []; b = angular.isArray(b) ? b : [];
        var na = a.map(nameOf), nb = b.map(nameOf), out = [];
        nb.forEach(function (n) { if (na.indexOf(n) < 0) { out.push(n + ' added'); } });
        na.forEach(function (n) { if (nb.indexOf(n) < 0) { out.push(n + ' removed'); } });
        b.forEach(function (x) { var i = na.indexOf(nameOf(x)); if (i > -1 && !!a[i].on !== !!x.on) { out.push(nameOf(x) + (x.on ? ' switched on' : ' switched off')); } });
        // a check type's role, a slot's times (same names, same on / off: the summary reads the same before and after)
        var ROLE = { a_check: 'the first-flight check', transit: 'the later-flights check', custom: 'an extra check' };
        b.forEach(function (x) {
            var i = na.indexOf(nameOf(x)), y = i > -1 ? a[i] : null;
            if (!y) { return; }
            if (x.role !== undefined && y.role !== undefined && x.role !== y.role) { out.push(nameOf(x) + ' is now ' + (ROLE[x.role] || x.role)); }
            if (x.from !== undefined && (x.from !== y.from || x.to !== y.to)) { out.push(nameOf(x) + ' now ' + x.from + '–' + (x.to === '00:00' ? 'midnight' : x.to)); }
        });
        if (!out.length && na.join('|') !== nb.join('|')) { out.push('the order changed'); }
        return out.join(' · ');
    }
    function chWords(h) {
        var fw = h.before_words, tw = h.after_words, a = h.before, b = h.after, k = h.key;
        if (!fw && angular.isString(a)) { fw = a; }
        if (!tw && angular.isString(b)) { tw = b; }
        if (k === 'booking-slots' && angular.isArray(a) && angular.isArray(b)) { fw = slotsWords(a); tw = slotsWords(b); }
        if (fw === tw && k === 'daily-report' && angular.isObject(a) && angular.isObject(b)) {
            var rw = function (v) { var n = (v.to || []).length; return (v.on ? 'On' : 'Off') + ' · ' + (n ? C.P(n, 'person', 'people') : 'nobody'); };
            fw = rw(a); tw = rw(b);
            if (fw === tw) {
                // the same people count and on / off: say who was swapped, or which part of the report was put in / left out
                var parts = [], ta = a.to || [], tb = b.to || [], ia = a.inc || {}, ib = b.inc || {};
                tb.forEach(function (m) { if (ta.indexOf(m) < 0) { parts.push(m + ' added'); } });
                ta.forEach(function (m) { if (tb.indexOf(m) < 0) { parts.push(m + ' removed'); } });
                vm.DAS_INC.forEach(function (x) { if (!!ia[x[0]] !== !!ib[x[0]]) { parts.push(x[1] + (ib[x[0]] ? ' put back in' : ' left out')); } });
                if (parts.length) { return { from: '', to: parts.join(' · ') }; }
            }
        }
        if (fw === tw && (k === 'booking-slots' || k === 'check-types') && angular.isArray(a) && angular.isArray(b)) {
            var d = listDiff(a, b, function (x) { return x.label || x.name || ''; });
            if (d) { return { from: '', to: d.charAt(0).toUpperCase() + d.slice(1) }; }
        }
        return { from: fw, to: tw };
    }
    /* "4 a day · 08:30 to 16:30": the slots offered, from the earliest start to the latest end (whatever their order) */
    function slotsWords(list) {
        var on = (list || []).filter(function (x) { return x && x.on; });
        if (!on.length) { return (list || []).length ? 'None offered' : 'None: members book any time'; }
        var from = on.map(function (x) { return x.from; }).sort()[0], to = on.map(function (x) { return x.to === '00:00' ? '24:00' : x.to; }).sort().pop();
        return on.length + ' a day · ' + from + ' to ' + (to === '24:00' ? 'midnight' : to);
    }
    function chRow(h) {
        var r = h.setting_id ? vm.rows[h.setting_id] : null, c = h.setting_id ? C.get(h.setting_id) : null, w = chWords(h);
        return { id: h.id, when: when(utc(h.at)), by: (h.by && h.by.name) || (h.by_toaviate ? 'ToAviate' : 'Someone'), toaviate: !!h.by_toaviate,
            name: (c && c.t) || h.name || h.key, ic: (c && c.ic) || 'fa-sliders-h', seen: h.seen !== false, from: w.from, to: w.to, note: h.note,
            canUndo: !!h.can_undo && h.seen !== false, undoValue: h.undo_value, undoWords: h.undo_words, sid: h.setting_id, row: r, fresh: false };
    }
    function takeChanges(res, more) {
        if (fail(res)) { vm.ch.err = msgOf(res, 'The changes didn’t load.'); vm.ch.list = vm.ch.list || []; return; }
        vm.ch.err = null; vm.ch.ready = res.ready !== false;
        var rows = (res.changes || []).map(chRow);
        vm.ch.list = more ? (vm.ch.list || []).concat(rows) : rows;
        vm.ch.total = +res.total || 0; vm.ch.more = !!res.more; vm.ch.next = res.next_before;
        vm.ch.people = res.people || [];
        vm.ch.who = vm.ch.people.map(function (p) { var x = { v: String(p.by), t: p.name, s: p.toaviate ? 'For the club' : '', r: C.P(p.n, 'change') }; if (p.toaviate) { x.ic = 'fa-lock'; } else { x.av = 'member'; } return x; });
        vm.ch.none = 'Everyone · ' + C.P(vm.ch.total, 'change');
    }
    function reloadChanges() {
        if (vm.page !== 'changes') { return; }
        return D.changes(vm.club, { limit: 50, by: vm.ch.by || undefined }).then(function (res) { takeChanges(res, false); });
    }
    vm.chBy = function () { vm.ch.list = null; reloadChanges(); };
    vm.chMore = function () { return D.changes(vm.club, { limit: 50, by: vm.ch.by || undefined, before: vm.ch.next }).then(function (res) { takeChanges(res, true); }); };
    vm.chOpen = function (h) { if (h.sid) { vm.jump(h.sid); } };
    vm.chUndo = function (h) {
        var r = h.row;
        if (!r) { return; }
        change(r, h.undoValue, { undo: h, fromW: r.srv.words, toW: h.undoWords || wordsOf(r, h.undoValue), btn: 'Put it back' });
    };

    /* ═════════════ Esc: a dialog, then an open setting, then the search ═════════════ */
    function onKey(e) {
        if (e.keyCode !== 27 || e.defaultPrevented) { return; }
        if (document.querySelector('.ta-combo--open') || document.querySelector('.ta-docfull')) { return; }
        $scope.$apply(function () {
            if (vm.dlg) { vm.closeDlg(); }
            else if (McSetPanels.esc()) { /* a panel closed one thing of its own (its dialog, a person's times, an opened kind or e-mail) */ }
            else if (vm.open) { closeEd(); }
            else if (vm.q) { vm.q = ''; refresh(); }
        });
    }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () {
        $document.off('keydown', onKey);
        timers.forEach(function (t) { $timeout.cancel(t); });
        if (vm.ed && vm.ed.preview) { try { URL.revokeObjectURL(vm.ed.preview); } catch (e) { } }
    });

    if (!+vm.club) { vm.loading = false; vm.err = { icon: 'fa-building', title: 'Choose a club', text: 'Pick your club in the header, then open Settings again.', retry: false }; }
    else { load(); }
}

/* <input type="file" cst-file="vm.fileChosen(file)"> on a .ta-drop label: a chosen or dropped picture → the handler */
app.directive('cstFile', cstFileDirective);
cstFileDirective.$inject = ['$parse'];
function cstFileDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.cstFile), input = element[0], drop = input.closest ? input.closest('.ta-drop') : null;
            function give(f) { if (f) { scope.$apply(function () { fn(scope, { file: f }); }); } }
            input.addEventListener('change', function () { give(input.files && input.files[0]); input.value = ''; });
            if (drop) {
                drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('ta-drop--over'); });
                drop.addEventListener('dragleave', function () { drop.classList.remove('ta-drop--over'); });
                drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('ta-drop--over'); give(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
            }
        }
    };
}
