/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Ops → Shop → Rental items · package `rental`, built 23 Nov 2026.
   Design (approved by the owner on 23 Nov 2026, as drawn): mockups/manage-club/rental-items.html (+ rental-world.js,
   rental-ui.js, rental-notes.js, css/club-rental.css). Contract: mockups/v2-build/manage-club/rental-be.md: every call is a
   v2 route under /api/v1/manage_club/v2/rental/{club}/… Report: mockups/v2-build/manage-club/rental-fe.md.

   The things a club lends with a flight: headsets, life jackets, a life raft, an iPad, a camera. Two pages, one hub
   (views/v2/mc_rental/, styles css/v2/mc-rental.css, prefix rnt-):
     dashboard.v2.mc_rental        /manage_club/items?item&add        Items: the list IS the page   ← v1 dashboard.manage_club.items
     dashboard.v2.mc_rental_add    /manage_club/add_items             → the list with a new row     ← v1 …add_item
     dashboard.v2.mc_rental_item   /manage_club/edit_items/:item_id   → the list with that row open ← v1 …edit_item
     dashboard.v2.mc_rental_who    /manage_club/items/who?day&item    Who has what (new; classic → the items list)
   Items: a row opens in place to change it (picture, name, what members read, how it is charged, price, VAT, accounting
   code, how many the club has); "Offered to members when they book" saves at once; a new price, VAT or a count that
   double-books asks first with what the SERVER says it does (POST …/preview); Remove is soft with "Put it back". Beside
   the list a phone shows what members see when they book, from the booking form's own read. Who has what: seven days, a
   lane per thing, the bookings under the lanes, "Nina has returned it" (optional; Undo), "Took fewer?", take it off one
   booking. Who: the Ops and the Accounting areas read; admins, super admins and ToAviate staff change items; every staff role
   (and, from a booking's card, an instructor) counts items back (`can.edit` / `can.desk` = the Ops desk's own things / `can.count` from the server). No native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    function st(url, page, more) {
        return angular.extend({ url: url, templateUrl: 'views/v2/mc_rental/rental.html', controller: 'McRentalController', controllerAs: 'vm',
            data: { mcArea: 'ops', mcOpen: ['accounting'], rentalPage: page } }, more || {});
    }
    function alias(url, to) {
        return { url: url, template: '<main class="ta-page"></main>', controller: 'McRentalAliasController', data: { mcArea: 'ops', mcOpen: ['accounting'], rentalTo: to } };
    }
    $stateProvider
        .state('dashboard.v2.mc_rental', st('/manage_club/items?item&add', 'items', { reloadOnSearch: false }))
        .state('dashboard.v2.mc_rental_who', st('/manage_club/items/who?day&item', 'who', { reloadOnSearch: false }))
        .state('dashboard.v2.mc_rental_add', alias('/manage_club/add_items', 'add'))
        .state('dashboard.v2.mc_rental_item', alias('/manage_club/edit_items/:item_id', 'item'));
    DesignRoutesProvider.map('dashboard.manage_club.items', 'dashboard.v2.mc_rental');
    DesignRoutesProvider.map('dashboard.manage_club.add_item', 'dashboard.v2.mc_rental_add');
    DesignRoutesProvider.map('dashboard.manage_club.edit_item', 'dashboard.v2.mc_rental_item');
    DesignRoutesProvider.classic('dashboard.v2.mc_rental_who', 'dashboard.manage_club.items');
}]);

/* the two classic form addresses: adding and changing happen in the list, so they open it with that row open */
app.controller('McRentalAliasController', McRentalAliasController);
McRentalAliasController.$inject = ['$state', '$stateParams'];
function McRentalAliasController($state, $stateParams) {
    var to = ($state.current.data || {}).rentalTo;
    $state.go('dashboard.v2.mc_rental', to === 'add' ? { add: 1, item: null } : { item: $stateParams.item_id || null, add: null }, { location: 'replace' });
}

/* ═════════════ McRentalV2Data — the package's API (rental-be.md) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McRentalV2Data', McRentalV2Data);
McRentalV2Data.$inject = ['$http'];
function McRentalV2Data($http) {
    var pics = {};
    function base(club) { return '/api/v1/manage_club/v2/rental/' + (+club || 0) + '/'; }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false && (d.error || d.message)) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function get(club, path, p) { return $http.get(base(club) + path, { params: p || {} }).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    function item(id) { return 'items/' + (+id || 0); }
    function bk(id) { return 'bookings/' + (+id || 0); }
    return {
        hint: null,     /* a one-shot note from one page to the other: { focus: 'have' } */
        seen: {},       /* per club, what the last read said that BOTH pages draw in the bar (needs, how many items, who may): kept so a
                           change of tab does not take the "Needs you" strip away and bring it back */
        items: function (club) { return get(club, 'items'); },
        who: function (club, day) { return get(club, 'who', day ? { day: day } : {}); },
        add: function (club, body) { return post(club, 'items', body); },
        edit: function (club, id, body) { return put(club, item(id), body); },
        preview: function (club, id, body) { return post(club, item(id) + '/preview', body); },
        offered: function (club, id, on) { return put(club, item(id) + '/offered', { offered: !!on }); },
        removal: function (club, id) { return get(club, item(id) + '/removal'); },
        remove: function (club, id) { return $http.delete(base(club) + item(id)).then(ok, bad); },
        restore: function (club, id) { return post(club, item(id) + '/restore'); },
        takeOff: function (club, booking, itemId) { return post(club, bk(booking) + '/take_off', { item_id: +itemId }); },
        returned: function (club, booking) { return post(club, bk(booking) + '/returned'); },
        taken: function (club, booking, taken) { return post(club, bk(booking) + '/taken', { taken: taken }); },
        undo: function (club, booking) { return post(club, bk(booking) + '/undo'); },
        /* an item's small photo as a data URI (null = none), asked once per item and version */
        photo: function (club, id, v) {
            var k = club + ':' + id + ':' + (v || '');
            if (!pics[k]) { pics[k] = get(club, item(id) + '/photo').then(function (r) { return r && r.success ? r.data_uri || null : null; }); }
            return pics[k];
        },
        /* what the booking form shows a member for a slot: the form's own read (GET bookings/rental_items/…?show_all=1) */
        form: function (club, start, end) {
            return $http.get('/api/v1/bookings/rental_items/' + (+club || 0) + '/' + encodeURIComponent(start) + '/' + encodeURIComponent(end), { params: { show_all: 1 } })
                .then(function (res) { return angular.isArray(res.data) ? res.data : []; }, function () { return null; });
        }
    };
}

/* ═════════════ McRentalWords — the page's fixed words and small sums (the mockup's RNW) ═════════════ */
app.factory('McRentalWords', McRentalWords);
McRentalWords.$inject = ['McFmt'];
function McRentalWords(McFmt) {
    var SCHED = {
        booking: { k: 'A booking', w: 'a booking', ic: 'fa-calendar-check', s: 'Once per booking' },
        hour: { k: 'An hour', w: 'an hour', ic: 'fa-clock', s: 'Each started hour booked' },
        day: { k: 'A day', w: 'a day', ic: 'fa-sun', s: 'Each day the booking touches' }
    };
    var w = {
        SCHED: SCHED,
        SCHED_ORDER: ['booking', 'hour', 'day'],
        RATES: [['20', '20%'], ['5', '5%'], ['0', '0%'], ['other', 'Other']],
        ICONS: [['fa-headset', 'Headset'], ['fa-vest', 'Life jacket'], ['fa-life-ring', 'Life raft'], ['fa-tablet-alt', 'Tablet'], ['fa-video', 'Camera'], ['fa-camera', 'Stills camera'],
            ['fa-clipboard', 'Kneeboard'], ['fa-flask', 'Fuel tester'], ['fa-lightbulb', 'Torch'], ['fa-glasses', 'Glasses'], ['fa-plug', 'Charger'], ['fa-box', 'Anything else']],
        STARTERS: [
            { title: 'Headset', description: 'Passive, with a cloth cover', cost: 5, sched: 'booking', have: 4, ic: 'fa-headset' },
            { title: 'Life jacket', description: 'Auto-inflating, adult size', cost: 6, sched: 'day', have: 4, ic: 'fa-vest' },
            { title: 'Life raft', description: 'For crossing water', cost: 10, sched: 'day', have: 1, ic: 'fa-life-ring' },
            { title: 'iPad with SkyDemon', description: 'Charts and the plan on board', cost: 3, sched: 'hour', have: 2, ic: 'fa-tablet-alt' },
            { title: 'Camera', description: 'With a wing mount', cost: 15, sched: 'booking', have: 1, ic: 'fa-video' },
            { title: 'Kneeboard', description: 'A5, with the checklist', cost: 2, sched: 'booking', have: 6, ic: 'fa-clipboard' }
        ],
        r2: function (n) { return Math.round(n * 100) / 100; },
        priceWords: function (cost, sched) { return +cost === 0 ? 'Free' : McFmt.money(+cost) + ' ' + (SCHED[sched] || SCHED.booking).w; },
        net: function (price, vat) { return w.r2(price / (1 + (vat || 0) / 100)); },
        plain: function (s) { return String(s || '').toLowerCase(); },
        reduced: function () { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
    };
    return w;
}

/* a photo chosen on the device → on-pick(data) as a JPEG data URI no wider or taller than 1600px (a phone's photo is far
   bigger than the list needs); on-bad() when the file is not a picture */
app.directive('mcRentalFile', mcRentalFileDirective);
mcRentalFileDirective.$inject = [];
function mcRentalFileDirective() {
    return {
        restrict: 'A',
        scope: { onPick: '&', onBad: '&' },
        link: function (scope, el) {
            el.on('change', function () {
                var f = el[0].files && el[0].files[0];
                el[0].value = '';
                if (!f) { return; }
                if (!/^image\/(png|jpe?g|webp)$/i.test(f.type)) { scope.$apply(function () { scope.onBad(); }); return; }
                var rd = new FileReader();
                rd.onload = function () {
                    var img = new Image();
                    img.onload = function () {
                        var k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
                        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
                        var g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
                        var out; try { out = c.toDataURL('image/jpeg', 0.86); } catch (e) { out = rd.result; }
                        scope.$apply(function () { scope.onPick({ data: out }); });
                    };
                    img.onerror = function () { scope.$apply(function () { scope.onBad(); }); };
                    img.src = rd.result;
                };
                rd.readAsDataURL(f);
            });
        }
    };
}

/* a dialog of this page (on its .ta-dlg): the keyboard goes INTO it when it opens (Tab stays inside it, never on the page behind
   the scrim), and back to where it was when it closes. Esc is ta-esc's. The dialog itself takes the focus, not a button: Enter
   pressed twice in the price field must not confirm a new price nobody read. */
app.directive('mcRentalDlg', mcRentalDlgDirective);
mcRentalDlgDirective.$inject = [];
function mcRentalDlgDirective() {
    var last = null;
    function inDlg(t) { return !!(t && t.closest && t.closest('.ta-dlg-scrim')); }
    function onFocus(ev) { var t = ev.target; if (t && t !== document.body && !inDlg(t)) { last = t; } }
    /* a press too: some browsers do not focus a button that is clicked */
    function onDown(ev) { var t = ev.target && ev.target.closest ? ev.target.closest('button, a[href], input, [tabindex]') : null; if (t && !inDlg(t)) { last = t; } }
    function to(el) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
    function coarse() { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
    /* from the moment the page's dialogs are compiled (the page's load), so the FIRST dialog knows where the keyboard was too */
    document.addEventListener('focusin', onFocus, true); document.addEventListener('pointerdown', onDown, true);
    return {
        restrict: 'A',
        link: function (scope, element) {
            var node = element[0], back = last, scrim = node.parentNode;
            node.setAttribute('tabindex', '-1');
            var t = setTimeout(function () { if (!node.contains(document.activeElement)) { to(node); } }, 0);
            function list() {
                return Array.prototype.filter.call(node.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; });
            }
            function onKey(ev) {
                if (ev.key !== 'Tab' || !document.body.contains(node)) { return; }
                var f = list(), a = document.activeElement, inside = node.contains(a);
                if (!f.length) { ev.preventDefault(); to(node); return; }
                if (ev.shiftKey && (!inside || a === f[0] || a === node)) { ev.preventDefault(); to(f[f.length - 1]); }
                else if (!ev.shiftKey && (!inside || a === f[f.length - 1])) { ev.preventDefault(); to(f[0]); }
            }
            document.addEventListener('keydown', onKey, true);
            scope.$on('$destroy', function () {
                clearTimeout(t);
                document.removeEventListener('keydown', onKey, true);
                /* back where it was (not into a text field on a touch screen: that would raise the keyboard) */
                var text = back && /^(INPUT|TEXTAREA)$/.test(back.tagName) && back.type !== 'checkbox';
                function giveBack() {
                    var a = document.activeElement;
                    if (a && a !== document.body && document.body.contains(a) && !inDlg(a)) { return true; }      /* the page put it somewhere itself */
                    if (Array.prototype.some.call(document.querySelectorAll('.ta-dlg-scrim'), function (x) { return x !== scrim; })) { return true; }   /* another dialog opened */
                    if (!back || !document.body.contains(back) || back.disabled || back.offsetParent === null || (text && coarse())) { return false; }
                    to(back); return true;
                }
                setTimeout(function () { if (!giveBack()) { setTimeout(giveBack, 120); } }, 0);
            });
        }
    };
}

/* ═════════════ the hub: Items, Who has what ═════════════ */
app.controller('McRentalController', McRentalController);
McRentalController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', '$window', '$document', '$templateRequest', 'McRentalV2Data', 'McRentalWords', 'McClub', 'McFmt', 'ToastService'];
function McRentalController($scope, $state, $stateParams, $timeout, $q, $window, $document, $templateRequest, McRentalV2Data, McRentalWords, McClub, McFmt, ToastService) {
    var vm = this, D = McRentalV2Data, W = McRentalWords, data = $state.current.data || {}, alive = true, timers = [];
    var HOLD_MS = 10000;       /* a removal waits this long for Undo before it is sent (then it e-mails the members) */
    var FRESH_MS = 60000;      /* the page reads itself again this often while it is looked at ("Now is…", "Not back yet", the now line) */
    var mine = $state.current.name, seen, seenKey;
    vm.fmt = McFmt;
    vm.W = W;
    vm.page = data.rentalPage || 'items';
    vm.club = McClub.id('ops') || McClub.id('accounting');
    seenKey = vm.club + ':' + (((($scope.$root.globals || {}).currentUser) || {}).id || 0);      /* per club AND person (someone else may sign in without a reload) */
    seen = D.seen[seenKey] || null;      /* what the other tab read a moment ago: the bar is drawn with it while this one loads */
    vm.loading = true;
    vm.err = null;
    vm.can = seen ? seen.can : { edit: false, desk: false };
    vm.items = []; vm.removed = []; vm.needs = seen ? seen.needs : undefined; vm.nItems = seen ? seen.nItems : null;
    vm.open = null; vm.draft = null; vm.errs = {}; vm.dlg = null; vm.undo = null; vm.remOpen = false;
    vm.fx = {}; vm.pics = {}; vm.haveHint = null; vm.busy = {};
    vm.pv = { slot: 'sat', slots: {}, rows: null, list: [], pick: {}, total: 0 };
    vm.who = [
        ['superadmin', 'everything here: add, price, stop offering and remove items, take an item off a booking, count items back'],
        ['manager', 'the same as a club super admin'],
        ['ops', 'see every item, its price and who has what, ring the member and count items back when they are returned; <b>not</b> change an item', 'part'],
        // R1 (owner, 23 Nov 2026): counting back is for every Manage Club staff role of the club, and its instructors
        ['accounts', 'see the prices, the VAT and the accounting codes, and count items back when they are returned; <b>not</b> change an item', 'part'],
        ['instructor', 'count items back from a booking’s card on the scheduler and when booking a flight in; <b>not</b> open this page', 'part'],
        ['member', 'see the offered items, with their price and how many are left, when they book a flight', 'part'],
        ['staff', 'the same as a club super admin']
    ];
    vm.sub = 'What members can take with a flight: headsets, life jackets, a camera';
    vm.phone = $window.innerWidth <= 768;
    $window.addEventListener('resize', onResize);
    $document[0].addEventListener('visibilitychange', onVisible);
    $window.addEventListener('beforeunload', onUnload);
    $scope.$on('$destroy', function () {
        alive = false;
        $window.removeEventListener('resize', onResize);
        $window.removeEventListener('beforeunload', onUnload);
        $document[0].removeEventListener('visibilitychange', onVisible);
        if (freshTimer) { $timeout.cancel(freshTimer); }
        timers.forEach(function (t) { $timeout.cancel(t); });
        flushRemoval();                       /* a removal still waiting for Undo is sent now */
    });
    /* closing the tab, a reload, the browser's Back out of the app: changes not saved make the browser ask (its own question, as
       the logbook's); a removal still waiting for Undo is sent there and then, as it is on leaving the page inside the app */
    function onUnload(ev) {
        var held = !!(vm.undo && vm.undo.waiting);
        if (held) { if ($scope.$root.$$phase) { flushRemoval(); } else { $scope.$apply(function () { flushRemoval(); }); } }
        if (held || isDirty()) { ev.preventDefault(); ev.returnValue = ''; return ''; }
    }
    function onResize() { var p = $window.innerWidth <= 768; if (p !== vm.phone) { $scope.$applyAsync(function () { vm.phone = p; }); } }
    function later(fn, ms) { var t = $timeout(function () { if (alive) { fn(); } }, ms || 0); timers.push(t); return t; }
    function said(msg) { ToastService.handledInline(); return msg; }
    function plural(n, w) { return McFmt.plural(n, w); }

    /* ───────────── loading ───────────── */
    vm.reload = function () { vm.err = null; vm.loading = true; return load(); };
    function fail(r) {
        vm.loading = false;
        ToastService.handledInline();
        if (r && r.error === 'NOT_AVAILABLE') { vm.err = { icon: 'fa-tools', title: 'Rental items are not switched on yet', text: 'This page needs an update that has not reached this server yet. The classic page still works.', retry: false }; return; }
        if (r && (r.error === 'FORBIDDEN' || r.error === 'NOT_A_MEMBER')) { vm.err = { icon: 'fa-lock', title: 'This page is for the club’s staff', text: r.message || 'Ops staff, Accounting staff, admins and super admins can open it.', retry: false }; return; }
        vm.err = { failed: true };
    }
    var loadSeq = 0, loadedAt = 0, freshTimer = null;
    /* the page's own pieces are fetched WITH the first read, not after it: the grey rows stay until the list can really be drawn
       (no empty gap between the two on a slow line), and a row or a dialog opens whole the first time */
    var pieces = $q.all(['_items', '_who', '_form', '_itemnote', '_coming', '_count', '_preview'].map(function (n) {
        return $templateRequest('views/v2/mc_rental/' + n + '.html', true).then(angular.noop, angular.noop);
    }));
    function load(quiet) {
        if (!vm.club) { fail({ error: 'FORBIDDEN' }); return $q.when(null); }
        var seq = ++loadSeq;
        return (vm.page === 'who' ? D.who(vm.club, vm.dayAsked || $stateParams.day || null) : D.items(vm.club)).then(function (r) {
            return pieces.then(function () { return r; });
        }).then(function (r) {
            if (!alive) { return null; }
            if (seq !== loadSeq) { return null; }       /* a later read is on its way: this answer is already old */
            if (!r || r.success === false) { if (!quiet) { fail(r); } else if (vm.loading && !vm.err) { fail(r); } return null; }
            vm.loading = false; vm.err = null;
            vm.can = r.can || vm.can;
            vm.needs = r.needs || [];
            vm.now = r.now; vm.today = r.today; vm.clubInfo = r.club || {};
            if (vm.page === 'who') { takeWho(r); } else { takeItems(r); }
            D.seen[seenKey] = { can: vm.can, needs: vm.needs, nItems: vm.nItems };
            loadedAt = Date.now();
            freshLater();
            return r;
        });
    }
    /* A desk leaves this page open: "Now is 14:20", the now line, "Out now" and "Not back yet" would go stale. While the tab is
       looked at and nothing is being done (no dialog, nothing unsaved, nothing being sent) it reads itself again, quietly. */
    function freshLater() {
        if (freshTimer) { $timeout.cancel(freshTimer); }
        freshTimer = $timeout(freshen, FRESH_MS);
    }
    function idle() {
        if (vm.loading || vm.err || vm.dlg || (vm.undo && vm.undo.waiting) || isDirty() || vm.open === 'new') { return false; }
        for (var k in vm.busy) { if (vm.busy[k]) { return false; } }
        return true;
    }
    function freshen() {
        freshTimer = null;
        if (!alive) { return; }
        if ($document[0].hidden || !idle()) { freshLater(); return; }
        load(true).then(function (r) { if (!r && alive) { freshLater(); } });
    }
    function onVisible() { if (alive && !$document[0].hidden && loadedAt && Date.now() - loadedAt >= FRESH_MS) { $scope.$applyAsync(freshen); } }
    function takeItems(r) {
        var held = vm.undo && vm.undo.waiting ? vm.undo.item.id : null;
        vm.items = (r.items || []).filter(function (i) { return i.id !== held; });
        vm.removed = r.removed || [];
        vm.admins = r.admins || '';
        sumUp();
        vm.items.concat(vm.removed).forEach(loadPic);
        if (vm.open !== null && vm.open !== 'new' && !itemOf(vm.open)) { vm.open = null; vm.draft = null; }
        slots();
        loadPreview();
    }
    function takeWho(r) {
        vm.w = r;
        vm.days = r.days || [];
        vm.nItems = r.n_items;
        vm.hours = r.hours || [];
        var want = vm.day || $stateParams.day, has = vm.days.some(function (d) { return d.day === want; });
        vm.day = has ? want : (vm.days[0] ? vm.days[0].day : null);
        angular.forEach(r.items || {}, loadPic);
        drawDay();
    }
    function loadPic(i) {
        if (!i || !i.has_photo) { return; }
        D.photo(vm.club, i.id, i.photo_v).then(function (u) { if (u && alive) { vm.pics[i.id] = u; } });
    }
    function itemOf(id) { for (var i = 0; i < vm.items.length; i++) { if (String(vm.items[i].id) === String(id)) { return vm.items[i]; } } return null; }
    /* the list's summary line and the tab's count, from the list as it is drawn */
    function sumUp() {
        vm.nItems = vm.items.length;
        vm.sum = { n: vm.items.length, offered: vm.items.filter(function (i) { return i.offered; }).length, out: vm.items.reduce(function (n, i) { return n + (i.out_now || 0); }, 0) };
    }

    /* ───────────── the tabs, leaving with changes not saved ───────────── */
    vm.go = function (page) {
        if (page === vm.page) { if (page === 'who' && vm.farWeek()) { vm.setDay(vm.today); } return; }     /* its own tab pressed on a far week: back to today */
        if (isDirty()) { askLeave({ page: page }); return; }
        leaveTo(page, {});
    };
    function leaveTo(page, params) {
        vm.open = null; vm.draft = null; leaving = true;
        $state.go(page === 'who' ? 'dashboard.v2.mc_rental_who' : 'dashboard.v2.mc_rental', angular.extend({ item: null, add: null, day: null }, params || {}));
    }
    var leaving = false;
    /* "Leave without saving?": named with the item as it is SAVED (the name being typed may be half a word, or empty) */
    function askLeave(to) {
        var it = vm.open !== null && vm.open !== 'new' ? itemOf(vm.open) : null;
        vm.dlg = { k: 'leave', to: to, name: it ? it.title : 'the new item' };
    }
    $scope.$on('$stateChangeStart', function (e, to, toParams) {
        if (leaving || !isDirty() || (to && to.name === $state.current.name)) { return; }
        e.preventDefault();
        askLeave({ state: to.name, params: toParams });
    });
    vm.needGo = function (n) { vm.whoGo(n.item_id, n.day); };
    vm.whoGo = function (itemId, day) {
        if (vm.page === 'who') { vm.setDay(day, itemId); return; }
        if (isDirty()) { askLeave({ page: 'who', params: { item: itemId, day: day } }); return; }
        leaveTo('who', { item: itemId, day: day });
    };
    vm.leaveGo = function () {
        var to = (vm.dlg && vm.dlg.to) || {}, was = vm.open;
        if (to.row != null && to.row !== 'new' && !to.state && !to.page) { hold(to.row); } else if (to.row === null && !to.state && !to.page) { inSight(was); }
        vm.dlg = null; vm.open = null; vm.draft = null; vm.errs = {};
        if (to.state) { leaving = true; $state.go(to.state, to.params); return; }
        if (to.page) { leaveTo(to.page, to.params); return; }
        if (to.row === 'new') { vm.add(); } else if (to.row != null) { openRow(to.row); } else { syncUrl(); refreshPreview(); }
    };
    vm.dlgClose = function () { if (vm.dlg && vm.dlg.busy) { return; } vm.dlg = null; };
    function syncUrl() {
        if (!alive || $state.current.name !== mine) { return; }      /* on its way to another page: that page's address is not ours to write */
        if (vm.page === 'who') { $state.go('.', { day: vm.day && vm.day !== vm.today ? vm.day : null, item: null }, { notify: false, location: 'replace' }); return; }
        $state.go('.', { item: vm.open !== null && vm.open !== 'new' ? vm.open : null, add: vm.open === 'new' ? 1 : null }, { notify: false, location: 'replace' });
    }
    /* The address changed under the page while it stays the same page (reloadOnSearch is off, so nothing reloads): the bar's
       Search "Add a rental item", a link to an item or to a day. The page follows it, as it does when it arrives. */
    $scope.$watch(function () { var P = $state.params || {}; return (P.add ? 'new' : (P.item || '')) + '|' + (P.day || ''); }, function (now, was) {
        var P = $state.params || {};      /* (the controller's own $stateParams is the address it ARRIVED with: this router does not update it) */
        if (now === was || !alive || $state.current.name !== mine || vm.loading || vm.err) { return; }
        if (vm.page === 'who') {
            var day = P.day || vm.today;
            if (day && day !== vm.day) { vm.setDay(day, P.item || null); } else if (P.item) { focus(P.item); }
            return;
        }
        var want = P.add ? 'new' : (P.item || null);
        if (String(want) === String(vm.open)) { return; }
        if (want !== null && want !== 'new' && !itemOf(want)) { syncUrl(); return; }
        if (want === 'new' && !vm.can.edit) { syncUrl(); return; }
        if (isDirty()) { syncUrl(); askLeave({ row: want }); return; }
        if (want === 'new') { vm.add(); } else if (want !== null) { openRow(want); } else { vm.closeRow(); }
    });

    /* ═════════ ITEMS ═════════ */
    function draftOf(it) {
        var v = String(it.vat_rate == null ? 20 : +it.vat_rate), std = ['20', '5', '0'];
        return { id: it.id || 'new', title: it.title || '', description: it.description || '', cost: it.cost == null ? '' : (+it.cost).toFixed(2), sched: it.schedule || 'booking',
            vat: std.indexOf(v) > -1 ? v : 'other', vatOther: std.indexOf(v) > -1 ? '' : v, code: it.code || '', have: it.have || 1, ic: it.icon || 'fa-box',
            photo: null, hasPhoto: !!it.has_photo, offered: it.offered !== false };
    }
    function rate(dr) { if (!vm.clubInfo.vat_on) { return 0; } var v = dr.vat === 'other' ? parseFloat(dr.vatOther) : parseFloat(dr.vat); return isNaN(v) ? 0 : v; }
    /* only what changed, in the server's keys */
    function changes(it, dr) {
        var c = {};
        if (dr.title.trim() !== it.title) { c.title = dr.title.trim(); }
        if (dr.description.trim() !== (it.description || '')) { c.description = dr.description.trim(); }
        if (W.r2(parseFloat(dr.cost)) !== +it.cost) { c.cost = W.r2(parseFloat(dr.cost)); }
        if (dr.sched !== it.schedule) { c.schedule = dr.sched; }
        if (vm.clubInfo.vat_on && rate(dr) !== +it.vat_rate) { c.vat_rate = rate(dr); }
        if (vm.clubInfo.codes_on && dr.code.trim() !== (it.code || '')) { c.code = dr.code.trim(); }
        if (dr.have !== it.have) { c.have = dr.have; }
        if (dr.ic !== it.icon) { c.icon = dr.ic; }
        if (dr.photo) { c.photo_data = dr.photo; }
        else if (it.has_photo && !dr.hasPhoto) { c.photo_remove = true; }
        return c;
    }
    function isDirty() {
        if (vm.page !== 'items' || !vm.draft) { return false; }
        if (vm.open === 'new') { return !!(vm.draft.title.trim() || String(vm.draft.cost).trim()); }
        var it = itemOf(vm.open);
        return !!it && Object.keys(changes(it, vm.draft)).length > 0;
    }
    vm.dirty = isDirty;
    function errors(dr) {
        var e = {}, p = String(dr.cost).trim(), n = parseFloat(p);
        if (!dr.title.trim()) { e.title = 'Give it a name members will recognise.'; }
        else if (vm.items.some(function (i) { return String(i.id) !== String(dr.id) && W.plain(i.title) === W.plain(dr.title.trim()); })) { e.title = 'There is already an item called ' + dr.title.trim() + '.'; }
        if (p === '' || isNaN(n) || !/^\d+(\.\d{1,2})?$/.test(p)) { e.cost = 'A price like 5.00, with two decimal places at most.'; }
        if (vm.clubInfo.vat_on && dr.vat === 'other') { var v = parseFloat(dr.vatOther); if (isNaN(v) || v < 0 || v > 100 || !/^\d+(\.\d{1,2})?$/.test(String(dr.vatOther).trim())) { e.vat_rate = 'A rate between 0 and 100.'; } }
        return e;
    }
    function showErrors(e) {
        vm.errs = e;
        var first = Object.keys(e)[0], ids = { title: 'rnt-f-title', description: 'rnt-f-desc', cost: 'rnt-f-cost', vat_rate: 'rnt-f-vat', code: 'rnt-f-code', have: 'rnt-f-have', schedule: 'rnt-f-cost', photo: 'rnt-f-photo', icon: 'rnt-f-title' };
        ToastService.handledInline();
        later(function () { var el = document.getElementById(ids[first] || 'rnt-f-title'); if (el) { el.scrollIntoView({ block: 'center', behavior: W.reduced() ? 'auto' : 'smooth' }); try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } } });
    }
    /* A tall row closes and the page is a thousand pixels shorter in one step. The row that matters must not leave the eye:
       a row PRESSED stays exactly where it was on the screen while the one above it closes; a row just closed or saved is
       brought back into sight (its Saved tick and its price are the answer to what was just done). */
    function mainOf(id) { return document.querySelector('[data-row="' + id + '"] > .ta-row__main'); }
    function nudge(by) {
        by = Math.round(by);
        if (!by) { return; }
        var b = $document[0].body, y0 = $window.pageYOffset, rest;      /* the window scrolls on a computer, <body> on a phone (and both a little) */
        $window.scrollBy(0, by);
        rest = by - Math.round($window.pageYOffset - y0);
        if (rest) { b.scrollTop = b.scrollTop + rest; }
    }
    function afterDraw(fn) { if ($scope.$$postDigest && $scope.$root.$$phase) { $scope.$$postDigest(fn); } else { later(fn); } }
    function hold(id) {
        var el = mainOf(id); if (!el) { return; }
        var was = el.getBoundingClientRect().top;
        afterDraw(function () { var now = mainOf(id); if (now) { nudge(now.getBoundingClientRect().top - was); } });
    }
    function inSight(id) {
        if (id === null || id === 'new') { return; }
        afterDraw(function () {
            var el = mainOf(id); if (!el) { return; }
            var r = el.getBoundingClientRect(), hd = document.getElementById('main_header2'), top = (hd ? hd.offsetHeight : 50) + 8;
            if (r.top < top) { nudge(r.top - top); } else if (r.bottom > $window.innerHeight - 8) { nudge(r.bottom - $window.innerHeight + 8); }
        });
    }
    function openRow(id, focusId) {
        var it = itemOf(id);
        if (!it) { return; }
        if (vm.open !== null && vm.open !== it.id && !focusId) { hold(it.id); }
        vm.open = it.id; vm.errs = {}; vm.haveHint = null;
        vm.draft = vm.can.edit ? draftOf(it) : null;
        vm.draftPic = null;
        syncUrl(); refreshPreview();
        later(function () {
            var row = document.querySelector('[data-row="' + it.id + '"]');
            if (row && focusId) { var f = document.getElementById(focusId); if (f) { f.scrollIntoView({ block: 'center', behavior: W.reduced() ? 'auto' : 'smooth' }); try { f.focus({ preventScroll: true }); } catch (x) { f.focus(); } } }
        }, 60);
    }
    vm.toggle = function (id) {
        if (String(vm.open) === String(id)) { if (isDirty()) { askLeave({ row: null }); return; } vm.open = null; vm.draft = null; syncUrl(); refreshPreview(); inSight(id); return; }
        if (isDirty()) { askLeave({ row: id }); return; }
        openRow(id);
    };
    vm.closeRow = function () { var was = vm.open; vm.open = null; vm.draft = null; vm.errs = {}; syncUrl(); refreshPreview(); inSight(was); };
    /* the draft changed (typing, a tile, the stepper): the phone follows, an old error goes */
    vm.dCh = function (k) {
        if (k && vm.errs[k]) { delete vm.errs[k]; }
        refreshPreview();
    };
    vm.dSched = function (k) { vm.draft.sched = k; vm.dCh('cost'); };
    vm.dVat = function (v) { vm.draft.vat = v; vm.dCh('vat_rate'); if (v === 'other') { later(function () { var el = document.getElementById('rnt-f-vat'); if (el) { el.focus(); } }, 30); } };
    vm.dIcon = function (ic) { vm.draft.ic = ic; vm.draft.photo = null; vm.draft.hasPhoto = false; vm.dCh(); };
    vm.dPhoto = function (uri) { vm.draft.photo = uri; vm.draft.hasPhoto = true; vm.dCh(); };
    vm.dBadPhoto = function () { ToastService.warning('That file is not a picture', 'Choose a PNG, JPEG or WebP picture.'); };
    vm.dNoPhoto = function () { vm.draft.photo = null; vm.draft.hasPhoto = false; vm.dCh(); };
    vm.draftSrc = function () { return vm.draft ? (vm.draft.photo || (vm.draft.hasPhoto && vm.open !== 'new' ? vm.pics[vm.open] : null) || null) : null; };
    var haveTimer = null, haveSeq = 0;
    vm.dHave = function (by) {
        var dr = vm.draft; dr.have = Math.max(1, Math.min(99, dr.have + by));
        vm.dCh('have');
        var it = vm.open !== 'new' ? itemOf(vm.open) : null;
        if (!it) { return; }
        if (haveTimer) { $timeout.cancel(haveTimer); }
        if (dr.have === it.have) { vm.haveHint = null; return; }
        /* what a new count does to the bookings ahead is the SERVER's answer (nothing is saved by asking) */
        var seq = ++haveSeq, id = it.id, n = dr.have;
        haveTimer = later(function () {
            D.preview(vm.club, id, { have: n }).then(function (r) {
                if (!alive || seq !== haveSeq || !vm.draft || String(vm.open) !== String(id)) { return; }
                ToastService.handledInline();
                if (!r || !r.success) { vm.haveHint = null; return; }
                var m = r.impact.made[0], s = r.impact.sorted[0];
                vm.haveHint = m ? { tone: 'warn', t: 'With ' + n + ', ' + lowDay(m) + ' ' + m.from + '–' + m.to + ' would be double-booked: ' + m.held + ' are booked then.' }
                    : s ? { tone: 'good', t: 'With ' + n + ', the double booking ' + s.day_in + ' is sorted.' } : null;
            });
        }, 250);
    };
    function lowDay(c) { return c.day === vm.today ? 'today' : c.day_word; }
    vm.reset = function () { var it = itemOf(vm.open); if (!it) { return; } vm.draft = draftOf(it); vm.errs = {}; vm.haveHint = null; refreshPreview(); ToastService.success('Put back as it was'); };
    /* "£5.00 a booking, for each one taken. Two on a 1h30 booking: 2 × £5.00 = £10.00." */
    var exKey = null, exVal = null;       /* the same object while nothing changed (a fresh one per digest would loop the digest) */
    vm.example = function () {
        var dr = vm.draft; if (!dr) { return null; }
        var p = parseFloat(dr.cost);
        if (isNaN(p) || vm.errs.cost || !/^\d+(\.\d{1,2})?$/.test(String(dr.cost).trim())) { return null; }
        var key = p + '|' + dr.sched;
        if (key !== exKey) {
            var u = dr.sched === 'hour' ? 2 : 1;
            exKey = key;
            exVal = { words: W.priceWords(p, dr.sched), free: p === 0, sum: (dr.sched === 'hour' ? '2 hours × 2 × ' : '2 × ') + McFmt.money(p), total: McFmt.money(W.r2(p * 2 * u)) };
        }
        return exVal;
    };
    vm.vatLine = function () {
        var dr = vm.draft, p = dr ? parseFloat(dr.cost) : NaN, r = dr ? rate(dr) : 0;
        if (isNaN(p) || p <= 0 || r <= 0) { return 'Prices are what the member pays, VAT included.'; }
        return McFmt.money(p) + ' to the member is ' + McFmt.money(W.net(p, r)) + ' for the club and ' + McFmt.money(W.r2(p - W.net(p, r))) + ' VAT.';
    };
    vm.priceFact = function (i) {
        if (+i.cost === 0) { return ''; }
        if (!vm.clubInfo.vat_on) { return 'the club is not VAT registered'; }
        return +i.vat_rate > 0 ? '= ' + McFmt.money(i.net) + ' + ' + McFmt.money(i.vat) + ' VAT at ' + (+i.vat_rate) + '%' : 'no VAT on it';
    };
    vm.codeHint = function (i) {
        var d = vm.clubInfo.default_code, s = d ? 'Empty: the club’s code for equipment hire, ' + d + ' (Accounting, Codes).' : 'Empty: no code. The club’s code for equipment hire is set in Accounting, Codes.';
        if (i && i.ref && !(vm.draft && vm.draft.code)) { s += ' The old reference ' + i.ref + ' was never used by the books.'; }
        return s;
    };
    vm.offerSub = function (i) {
        var a = i.ahead || 0;
        return i.offered ? 'Off: new bookings can’t take it' + (a ? '; the ' + plural(a, 'booking') + ' already made keep' + (a === 1 ? 's' : '') + ' it.' : '.')
            : 'It is kept here and not on the booking form' + (a ? '; ' + plural(a, 'booking') + ' made before still hold' + (a === 1 ? 's' : '') + ' it.' : '.');
    };

    /* "Offered to members when they book": saves at once */
    vm.offer = function (i, ev) {
        var on = !i.offered;
        if (ev) { ev.preventDefault(); }
        if (vm.busy['o' + i.id]) { return; }
        vm.busy['o' + i.id] = true;
        D.offered(vm.club, i.id, on).then(function (r) {
            vm.busy['o' + i.id] = false;
            if (!alive) { return; }
            if (!r || !r.success) { ToastService.error('Not saved', said((r && r.message) || 'Try again.')); return; }
            mergeItem(r.item);
            tick('offer', i.id);
            refreshPreview(); loadPreview();
            ToastService.success(on ? i.title + ' is offered on the booking form again' : i.title + ' is no longer offered', on ? '' : (r.ahead ? 'The ' + plural(r.ahead, 'booking') + ' already made keep' + (r.ahead === 1 ? 's' : '') + ' it.' : ''));
        });
    };
    function mergeItem(row) {
        if (!row) { return; }
        for (var k = 0; k < vm.items.length; k++) { if (vm.items[k].id === row.id) { vm.items[k] = row; } }
        sumUp();
    }
    function tick(kind, id) {
        vm.fx[kind + 'Tick'] = id; vm.fx[kind + 'In'] = id;
        later(function () { if (vm.fx[kind + 'In'] === id) { vm.fx[kind + 'In'] = null; } }, 500);
        later(function () { if (vm.fx[kind + 'Tick'] === id) { vm.fx[kind + 'Tick'] = null; } }, 2600);
    }
    /* a row closed by a save: the keyboard goes to the row itself (the field it was in is gone) */
    function toRow(id) {
        later(function () {
            var el = document.querySelector('[data-row="' + id + '"] > .ta-row__main'), a = document.activeElement;
            if (el && vm.open === null && (!a || a === document.body || !a.closest || a.closest('.rnt-detail'))) { try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } }
        }, 30);
    }
    function settle(id) {
        vm.fx.settle = id;
        later(function () {
            var el = document.querySelector('[data-row="' + id + '"]');
            if (el) { el.scrollIntoView({ block: 'center', behavior: W.reduced() ? 'auto' : 'smooth' }); }
        }, 60);
        later(function () { if (vm.fx.settle === id) { vm.fx.settle = null; } }, 2000);
    }
    /* the price counting to its new value after a confirmed change (off under reduced motion) */
    function countPrice(id, from, to) {
        if (W.reduced() || from === to) { return; }
        later(function () {
            var el = document.querySelector('[data-count="' + id + '"]');
            if (!el) { return; }
            var t0 = null, dur = 750;
            function step(ts) {
                if (!el.isConnected) { return; }
                if (t0 === null) { t0 = ts; }
                var k = Math.min(1, (ts - t0) / dur), e = 1 - Math.pow(1 - k, 3);
                el.textContent = McFmt.money(from + (to - from) * e); el.classList.add('rnt-price__v--counting');
                if (k < 1) { $window.requestAnimationFrame(step); } else { el.textContent = +to === 0 ? 'Free' : McFmt.money(to); el.classList.remove('rnt-price__v--counting'); }
            }
            $window.requestAnimationFrame(step);
        }, 80);
    }

    /* Save: only what changed; a new price, VAT or a count that double-books asks first with what the server says it does */
    vm.save = function () {
        var it = itemOf(vm.open), dr = vm.draft;
        if (!it || !dr || vm.busy.save) { return; }
        var e = errors(dr);
        if (Object.keys(e).length) { showErrors(e); return; }
        var ch = changes(it, dr);
        if (!Object.keys(ch).length) { return; }
        var asks = 'cost' in ch || 'schedule' in ch || 'vat_rate' in ch || ('have' in ch && ch.have < it.have);
        if (!asks) { return putItem(it, ch, null); }
        vm.busy.save = true;
        var probe = angular.copy(ch); delete probe.photo_data; delete probe.photo_remove;
        return D.preview(vm.club, it.id, probe).then(function (r) {
            vm.busy.save = false;
            if (!alive) { return; }
            if (!r || !r.success) { refused(r); return; }
            if (!r.impact.ask) { return putItem(it, ch, null); }
            vm.dlg = saveDialog(it, ch, r.impact);
        });
    };
    function saveDialog(it, ch, im) {
        var rows = [], fx = [], keep = im.keep || { n: 0 };
        if (im.price_changed) { rows.push(['Price', im.before.price_words, im.after.price_words]); }
        if (im.vat_changed) { rows.push(['VAT in it', (+im.before.vat_rate) + '%', (+im.after.vat_rate) + '%']); }
        if (im.count_changed) { rows.push(['How many the club has', String(im.before.have), String(im.after.have)]); }
        if (im.name_changed) { rows.push(['Name', esc(im.before.title), esc(im.after.title)]); }
        if (im.price_changed || im.vat_changed) {
            fx.push([null, 'ok', '<b>New bookings pay ' + im.after.price_words + '</b> from now. Members see it on the booking form at once.']);
            fx.push([null, 'quiet', keep.n ? '<b>The ' + plural(keep.n, 'booking') + ' already made keep' + (keep.n === 1 ? 's' : '') + ' ' + im.before.price_words + ':</b> ' + esc(keep.names) + '.' : 'No booking holds it now, so nobody is on the old price.']);
            fx.push([null, 'quiet', 'Invoices already made do not change.']);
        }
        (im.made || []).forEach(function (c) { fx.push([null, 'careful', '<b>' + c.day_word + ', ' + c.from + ' to ' + c.to + ' becomes double-booked:</b> ' + plural(c.n, 'booking') + ' hold ' + c.held + ' then. It stays under “Needs you” until it is sorted out on Who has what.']); });
        (im.sorted || []).forEach(function (c) { fx.push([null, 'ok', '<b>The double booking ' + c.day_in + ' is sorted.</b>']); });
        return { k: 'save', it: it, ch: ch, rows: rows, fx: fx, price: im.price_changed, have: im.after.have,
            title: im.price_changed ? 'Save the new price?' : (im.made || []).length ? 'Have ' + im.after.have + ' from now?' : 'Save the changes?', step: 0 };
    }
    vm.saveGo = function () { var o = vm.dlg; if (!o || o.k !== 'save' || o.busy) { return; } o.busy = true; return putItem(o.it, o.ch, o); };
    function putItem(it, ch, dlg) {
        var before = +it.cost;
        vm.busy.save = true;
        return D.edit(vm.club, it.id, ch).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) { vm.busy.save = false; if (dlg) { vm.dlg = null; } refused(r); return; }
            if (dlg) { dlg.step = 1; }
            if (ch.photo_data || ch.photo_remove) { delete vm.pics[it.id]; }
            return load(true).then(function (again) {
                if (!again && r.item) { mergeItem(r.item); loadPic(r.item); }     /* saved, but the list could not be read again: show what the save answered */
                vm.busy.save = false;
                vm.dlg = null; vm.open = null; vm.draft = null; vm.haveHint = null;
                syncUrl(); refreshPreview();
                toRow(it.id); inSight(it.id);
                tick('price', it.id);
                var now = itemOf(it.id);
                if (now) { countPrice(it.id, before, +now.cost); }
                var made = (r.did && r.did.made) || [], sorted = (r.did && r.did.sorted) || [];
                if (made.length) { ToastService.warning((now ? now.title : it.title) + ' saved', 'It is double-booked ' + made[0].day_in + ': see Needs you.'); }
                else { ToastService.success((now ? now.title : it.title) + ' saved', sorted.length ? 'The double booking is sorted.' : ''); }
            });
        });
    }
    /* a refusal is said where the person is looking: on the field when the server names one, else in a toast of our own */
    function refused(r) {
        ToastService.handledInline();
        if (r && r.error === 'VALIDATION_ERROR' && r.field && vm.draft) { var e = {}; e[r.field === 'schedule' ? 'cost' : r.field] = r.message; showErrors(e); return; }
        ToastService.error('Not saved', (r && r.message) || 'Try again.');
    }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

    /* Add an item: a new row at the top, with one-press starting points */
    var addWanted = false;
    vm.add = function () {
        if (!vm.can.edit) { return; }
        if (vm.loading) { addWanted = true; return; }     /* pressed while the list is still on its way: the new row opens when it is here */
        if (vm.open !== 'new' && isDirty()) { askLeave({ row: 'new' }); return; }
        if (vm.open !== 'new') {
            vm.open = 'new'; vm.errs = {}; vm.haveHint = null;
            vm.draft = draftOf({ schedule: 'booking', vat_rate: 20, have: 1, icon: 'fa-box', offered: true }); vm.draft.id = 'new';
            syncUrl(); refreshPreview();
        }
        later(function () { var el = document.getElementById('rnt-f-title'); if (el) { el.scrollIntoView({ block: 'center', behavior: W.reduced() ? 'auto' : 'smooth' }); try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } } }, 60);
    };
    vm.start = function (i) {
        var s = W.STARTERS[i];
        if (vm.open !== 'new') { vm.add(); if (vm.open !== 'new') { return; } }
        angular.extend(vm.draft, { title: s.title, description: s.description, cost: s.cost.toFixed(2), sched: s.sched, have: s.have, ic: s.ic, photo: null, hasPhoto: false });
        vm.errs = {}; refreshPreview();
    };
    vm.cancelAdd = function () { if (isDirty()) { askLeave({ row: null }); return; } vm.closeRow(); };
    vm.addGo = function () {
        var dr = vm.draft;
        if (!dr || vm.busy.save) { return; }
        var e = errors(dr);
        if (Object.keys(e).length) { showErrors(e); return; }
        var body = { title: dr.title.trim(), description: dr.description.trim(), cost: W.r2(parseFloat(dr.cost)), schedule: dr.sched, have: dr.have, icon: dr.ic, offered: !!dr.offered };
        if (vm.clubInfo.vat_on) { body.vat_rate = rate(dr); }
        if (vm.clubInfo.codes_on && dr.code.trim()) { body.code = dr.code.trim(); }
        if (dr.photo) { body.photo_data = dr.photo; }
        vm.busy.save = true;
        return D.add(vm.club, body).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) { vm.busy.save = false; refused(r); return; }
            var id = r.item.id;
            return load(true).then(function (again) {
                if (!again && !itemOf(id)) { vm.items.unshift(r.item); sumUp(); loadPic(r.item); }     /* added, but the list could not be read again */
                vm.busy.save = false;
                vm.open = null; vm.draft = null; syncUrl(); refreshPreview();
                settle(id); tick('price', id); toRow(id);
                ToastService.success(r.item.title + ' added', r.item.offered ? 'Members can take it when they book.' : 'It is not offered yet.');
            });
        });
    };

    /* Remove: asks with the bookings the SERVER says it comes off; then waits for Undo before it is sent */
    vm.del = function (i) {
        if (vm.busy.del) { return; }
        vm.busy.del = true;
        return D.removal(vm.club, i.id).then(function (r) {
            vm.busy.del = false;
            if (!alive) { return; }
            if (!r || !r.success) { ToastService.error('Could not check the bookings', said((r && r.message) || 'Try again.')); return; }
            var n = r.bookings.length, fx = [];
            fx.push(n ? [null, 'careful', 'Removing it <b>takes it off ' + (n === 1 ? 'this booking' : 'these ' + n + ' bookings') + '</b> and e-mails each member.'] : [null, 'ok', 'It leaves the booking form and this list.']);
            if (r.keep.n) { fx.push([null, 'quiet', '<b>' + esc(r.keep.names) + ' ha' + (r.keep.n === 1 ? 's' : 've') + ' it with a flight now:</b> ' + (r.keep.n === 1 ? 'that booking keeps it' : 'those bookings keep it') + ' and is charged for it at book-in.']); }
            fx.push([null, 'ok', 'Flights already flown keep it on their invoice.']);
            fx.push([null, 'quiet', 'It goes under “Removed” at the foot of the list, and can be put back.']);
            vm.dlg = { k: 'del', it: i, bookings: r.bookings, fx: fx };
        });
    };
    vm.delOff = function () {
        var i = vm.dlg.it; vm.dlg = null;
        D.offered(vm.club, i.id, false).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) { ToastService.error('Not saved', said((r && r.message) || 'Try again.')); return; }
            mergeItem(r.item); tick('offer', i.id); refreshPreview(); loadPreview();
            ToastService.success(i.title + ' is no longer offered', 'Bookings already made keep it.');
        });
    };
    vm.delGo = function () {
        var o = vm.dlg, i = o.it, idx = vm.items.indexOf(i);
        flushRemoval();
        vm.dlg = null; vm.open = null; vm.draft = null; syncUrl();
        vm.items.splice(idx, 1);
        sumUp();
        vm.undo = { item: i, idx: idx, n: o.bookings.length, waiting: true };
        vm.undo.timer = later(function () { flushRemoval(); }, HOLD_MS);
        refreshPreview();
    };
    function flushRemoval() {
        var u = vm.undo;
        if (!u || !u.waiting) { return; }
        u.waiting = false;
        if (u.timer) { $timeout.cancel(u.timer); }
        D.remove(vm.club, u.item.id).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) { vm.undo = null; ToastService.error(u.item.title + ' was not removed', said((r && r.message) || 'Try again.')); load(true); return; }
            u.done = true; u.n = r.came_off; u.emailed = r.emailed;
            ToastService.success(u.item.title + ' removed', r.came_off ? 'It came off ' + plural(r.came_off, 'booking') + '; ' + (r.emailed === r.came_off ? (r.came_off === 1 ? 'the member was' : 'each member was') : r.emailed + ' of ' + r.came_off + ' members were') + ' e-mailed.' : '');
            load(true);
        });
    }
    vm.undoGo = function () {
        var u = vm.undo;
        if (!u || !u.waiting) { return; }
        u.waiting = false; $timeout.cancel(u.timer);
        vm.items.splice(Math.min(u.idx, vm.items.length), 0, u.item);
        sumUp();
        vm.undo = null; settle(u.item.id); refreshPreview();
        ToastService.success(u.item.title + ' is back', 'Nothing was removed: it is on the same bookings.');
    };
    vm.undoX = function () { flushRemoval(); vm.undo = null; };
    vm.putBack = function (r) {
        if (vm.busy['r' + r.id]) { return; }
        vm.busy['r' + r.id] = true;
        return D.restore(vm.club, r.id).then(function (x) {
            vm.busy['r' + r.id] = false;
            if (!alive) { return; }
            if (!x || !x.success) { ToastService.error('Not put back', said((x && x.message) || 'Try again.')); return; }
            if (vm.undo && vm.undo.item.id === r.id) { vm.undo = null; }
            return load(true).then(function () { settle(r.id); ToastService.success(r.title + ' is back on the list', 'Not offered yet: switch it on when it is ready.'); });
        });
    };

    /* ═════════ what members see: the booking panel's Extras card, from the booking form's own read ═════════ */
    function slots() {
        var t = vm.today; if (!t) { return; }
        var sat = McFmt.addDays(t, 1);        /* the mockup's two sample bookings: this afternoon, and tomorrow from 10:00 to 14:00 */
        vm.pv.slots = {
            today: { key: 'today', start: t + ' 16:00', end: t + ' 17:30', label: 'Today 16:00', head: 'Today · 16:00–17:30', hours: 2 },
            sat: { key: 'sat', start: sat + ' 10:00', end: sat + ' 14:00', label: McFmt.day(sat) + ' 10:00', head: McFmt.day(sat) + ' · 10:00–14:00', hours: 4 }
        };
        vm.pv.options = [['today', vm.pv.slots.today.label], ['sat', vm.pv.slots.sat.label]];
    }
    var pvSeq = 0;
    function loadPreview() {
        var sl = vm.pv.slots[vm.pv.slot]; if (!sl) { return; }
        var seq = ++pvSeq;
        vm.pv.shown = vm.pv.slot;
        D.form(vm.club, sl.start, sl.end).then(function (rows) {
            if (!alive || seq !== pvSeq) { return; }
            vm.pv.rows = rows || [];
            refreshPreview();
        });
    }
    vm.pvSlot = function (k) { if (k === vm.pv.shown) { return; } vm.pv.slot = k; vm.pv.pick = {}; vm.pv.rows = null; vm.pv.list = []; loadPreview(); };
    /* the list the phone draws: the form's rows, with the open row's changes laid over them ("Your change" / "New") */
    function refreshPreview() {
        if (vm.page !== 'items' || !vm.pv.rows) { return; }
        var sl = vm.pv.slots[vm.pv.slot], dr = vm.draft, out = [], total = 0, by = {};
        vm.pv.rows.forEach(function (r) { by[r.id] = r; });
        vm.items.forEach(function (it) {
            var r = by[it.id];
            var x = { id: it.id, title: it.title, cost: +it.cost, sched: it.schedule, icon: it.icon, has_photo: it.has_photo, left: r ? r.left : it.have, units: r ? r.units : 1, offered: it.offered, tag: null, pic: vm.pics[it.id] || null };
            if (dr && String(vm.open) === String(it.id) && Object.keys(changes(it, dr)).length) {
                /* how many are held in that slot is the form's own figure (`bookings`): "have less left" would say 0 for a double
                   booking of 2 on 1, and a count raised to 2 would then show "1 left" where none is */
                var c = parseFloat(dr.cost), taken = r ? (angular.isNumber(r.bookings) ? r.bookings : (it.have - r.left)) : 0;
                x.title = dr.title.trim() || it.title; x.cost = isNaN(c) ? +it.cost : W.r2(c); x.sched = dr.sched; x.icon = dr.ic; x.tag = 'Your change';
                x.pic = dr.photo || (dr.hasPhoto ? vm.pics[it.id] : null) || null; x.has_photo = !!x.pic;
                x.left = Math.max(0, dr.have - taken);
                x.units = dr.sched === 'hour' ? sl.hours : 1;
            }
            if (x.offered) { out.push(x); }
        });
        if (vm.open === 'new' && dr && dr.offered && dr.title.trim()) {
            var p = parseFloat(dr.cost);
            out.unshift({ id: 'new', title: dr.title.trim(), cost: isNaN(p) ? 0 : W.r2(p), sched: dr.sched, icon: dr.ic, pic: dr.photo || null, has_photo: !!dr.photo, left: dr.have, units: dr.sched === 'hour' ? sl.hours : 1, offered: true, tag: 'New' });
        }
        out.forEach(function (x) {
            x.words = W.priceWords(x.cost, x.sched);
            x.q = Math.min(vm.pv.pick[x.id] || 0, x.left);
            x.amount = W.r2(x.cost * x.q * x.units);
            total += x.amount;
        });
        vm.pv.list = out; vm.pv.total = W.r2(total);
    }
    vm.pvStep = function (x, by) { vm.pv.pick[x.id] = Math.max(0, Math.min(x.left, (vm.pv.pick[x.id] || 0) + by)); refreshPreview(); };
    vm.previewDlg = function () { vm.dlg = { k: 'preview' }; };

    /* ═════════ WHO HAS WHAT ═════════ */
    var shownDay = null;
    function drawDay() {
        var d = vm.w && vm.w.by_day ? vm.w.by_day[vm.day] : null;
        vm.dayRow = (vm.days || []).filter(function (x) { return x.day === vm.day; })[0] || null;
        /* The server lists what needs the desk first. That is the order on ARRIVING at a day; while the day is being looked at
           (an item counted back, taken off, the minute's quiet read) the cards keep their places: the camera just counted back
           must not jump two cards down with its Undo. */
        var prev = shownDay === vm.day ? (vm.cards || []).map(function (c) { return c.item_id; }) : [];
        vm.cards = d ? d.cards.map(function (c, k) { c.item = vm.w.items[c.item_id]; return [prev.indexOf(c.item_id) < 0 ? 1000 + k : prev.indexOf(c.item_id), c]; })
            .sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; }) : [];
        shownDay = vm.day;
        vm.nowPos = d ? d.now_pos : null;
        vm.freeOn = d ? d.free_on : []; vm.freeOff = d ? d.free_off : [];
    }
    /* a link opened a week that today is not in (a booking three weeks ahead): the page offers the way back */
    vm.farWeek = function () { return !!(vm.page === 'who' && vm.w && vm.w.by_day && vm.today && !vm.w.by_day[vm.today]); };
    vm.setDay = function (day, focusItem) {
        if (!vm.w) { return; }
        if (!vm.w.by_day[day]) { vm.dayAsked = day; vm.day = day; vm.loading = true; load().then(function () { syncUrl(); if (focusItem) { focus(focusItem); } }); return; }
        vm.day = day; drawDay(); syncUrl();
        if (focusItem) { focus(focusItem); }
    };
    function focus(itemId) {
        vm.fx.focus = +itemId;
        later(function () { var el = document.getElementById('rnt-ic-' + itemId); if (el) { el.scrollIntoView({ block: 'center', behavior: W.reduced() ? 'auto' : 'smooth' }); } }, 80);
        later(function () { if (vm.fx.focus === +itemId) { vm.fx.focus = null; } }, 1600);
    }
    vm.fixCount = function (itemId) { D.hint = { focus: 'have' }; leaveTo('items', { item: itemId }); };
    vm.toToday = function (b) { leaving = true; $state.go('dashboard.v2.mc_today', b.sheet_id ? { flight: b.sheet_id } : {}); };
    vm.tel = function (t) { return 'tel:' + String(t || '').replace(/[^0-9+]/g, ''); };
    vm.whoHd = function () { return vm.dayRow ? vm.dayRow.long : ''; };

    /* take an item off ONE booking (admins): what it does, then the runway, then the member is e-mailed */
    vm.takeOff = function (card, b) {
        var c = card.clash, others = c ? card.bookings.filter(function (x) { return x.clash && x.booking_id !== b.booking_id; }) : [];
        var keep = (b.items || []).filter(function (x) { return x.item_id !== card.item_id; }).map(function (x) { return W.plain(x.title); });
        var names = others.map(function (x) { return x.who.name + (x.st === 'out' ? ' (out now)' : ''); }), t = W.plain(card.item.title);
        var rows = [[esc(card.item.title) + ' on this booking', String(b.booked), '0']];
        if (c) { rows.push(['Held from ' + c.from + ' to ' + c.to + ' (you have ' + c.have + ')', String(c.held), String(c.held - b.taken)]); }
        var fx = [
            names.length ? [null, 'ok', '<b>' + esc(list(names)) + ' keep' + (names.length === 1 ? 's' : '') + ' the ' + esc(t) + '.</b>'] : [null, 'ok', 'The double booking is sorted.'],
            [null, 'careful', '<b>' + esc(b.who.first) + ' is e-mailed</b> that the club’s ' + esc(t) + ' is not available for this flight.' + (b.who.tel ? ' Ring too: ' + esc(b.who.tel) + '.' : '')],
            [null, 'quiet', (keep.length ? 'The rest of the booking stays as it is (' + esc(keep.join(', ')) + ' included). ' : 'The rest of the booking stays as it is. ') + 'Nothing is charged for it.']
        ];
        vm.dlg = { k: 'off', b: b, item: card.item, title: 'Take the ' + t + ' off ' + b.who.name + '’s booking?', sub: McFmt.day(b.day) + ' · ' + b.from + '–' + b.to + (b.reg ? ' · ' + b.reg : ''), rows: rows, fx: fx, step: 0 };
    };
    function list(n) { return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0] || ''; }
    vm.offGo = function () {
        var o = vm.dlg; if (!o || o.busy) { return; }
        o.busy = true;
        return D.takeOff(vm.club, o.b.booking_id, o.item.id).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) { vm.dlg = null; ToastService.error('Not taken off', said((r && r.message) || 'Try again.')); return; }
            o.step = 1;
            return load(true).then(function () {
                vm.dlg = null; focus(o.item.id);
                if (r.emailed) { ToastService.success('Taken off ' + o.b.who.name + '’s booking', o.b.who.first + ' is e-mailed.'); }
                else { ToastService.warning('Taken off ' + o.b.who.name + '’s booking', o.b.who.first + ' could not be e-mailed: ring them.'); }
            });
        });
    };

    /* ═════════ counting items back (optional; both pages) ═════════ */
    /* "Optional: an item is back by itself…" stands under Coming up only when one of its rows has a counting button */
    vm.anyCount = function (i) {
        var c = (i && i.coming) || [];
        for (var k = 0; k < c.length; k++) { if (c[k].can_return || c[k].can_fewer || c[k].can_undo) { return true; } }
        return false;
    };
    function tookOf(b, all) { var m = {}; (b.items || []).forEach(function (x) { if (x.booked > 0) { m[x.item_id] = all ? x.taken : 0; } }); return m; }
    function snapshot() {
        var s = { here: {}, out: {}, w: {} };
        if (vm.page === 'who' && vm.w) {
            (vm.cards || []).forEach(function (c) { s.here[c.item_id] = c.here_now; c.lanes.forEach(function (l) { l.blocks.forEach(function (x) { s.w[c.item_id + ':' + x.booking_id] = x.w; }); }); });
        } else { vm.items.forEach(function (i) { s.out[i.id] = i.out_now; }); }
        return s;
    }
    /* after a count: the page is read again, the lane closes to the moment it came back and the figures tick to their new values */
    function afterCount(before, bookingId) {
        return load(true).then(function () {
            if (!alive || W.reduced()) { return; }
            if (vm.page === 'who') {
                (vm.cards || []).forEach(function (c) {
                    c.lanes.forEach(function (l) { l.blocks.forEach(function (x) { var w0 = before.w[c.item_id + ':' + x.booking_id]; if (x.booking_id === bookingId && w0 != null && w0 > x.w) { x.w0 = w0; x.closing = true; } }); });
                    tickTo('here-' + c.item_id, before.here[c.item_id], c.here_now);
                });
                later(function () { (vm.cards || []).forEach(function (c) { c.lanes.forEach(function (l) { l.blocks.forEach(function (x) { x.closing = false; }); }); }); }, 900);
            } else { vm.items.forEach(function (i) { if (i.status.k === 'out') { tickTo('out-' + i.id, before.out[i.id], i.out_now); } }); }
        });
    }
    function tickTo(key, a, b) {
        if (a == null || b == null || a === b) { return; }
        later(function () {
            var el = document.querySelector('[data-tick="' + key + '"]'); if (!el) { return; }
            var n = a, dir = b > a ? 1 : -1; el.textContent = a; el.classList.add('rnt-ticking');
            var iv = $window.setInterval(function () {
                if (!el.isConnected) { $window.clearInterval(iv); return; }
                n += dir; el.textContent = n;
                if (n === b) {
                    $window.clearInterval(iv);
                    /* it ends on what the page holds NOW (a second count may have landed while this one was ticking) */
                    var now = figure(key); if (now !== null) { el.textContent = now; }
                    $window.setTimeout(function () { el.classList.remove('rnt-ticking'); }, 250);
                }
            }, 160);
        }, 60);
    }
    function figure(key) {
        var p = String(key).split('-'), id = +p[1], k;
        if (p[0] === 'here') { for (k = 0; k < (vm.cards || []).length; k++) { if (vm.cards[k].item_id === id) { return vm.cards[k].here_now; } } return null; }
        var it = itemOf(id); return it ? it.out_now : null;
    }
    function countRefused(r) { ToastService.error('Not counted', said((r && r.message) || 'Try again.')); if (r && (r.error === 'ALREADY_BOOKED_IN' || r.error === 'NOTHING_TAKEN' || r.error === 'NOT_FOUND')) { load(true); } }
    function doReturn(b) {
        var before = snapshot();
        return D.returned(vm.club, b.booking_id).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) { countRefused(r); return; }
            ToastService.success(b.who.first + '’s ' + (r.quantity === 1 ? 'item is' : r.quantity + ' items are') + ' back' + (r.early ? ', early' : ''), 'Free for others from ' + String(r.at).slice(11, 16) + '.');
            return afterCount(before, b.booking_id);
        });
    }
    /* "Nina has returned it": one press when the flight is out or ended; a small sheet before it is booked out */
    vm.ret = function (b) {
        if (!b.can_return) { return; }
        if (b.ask_first) { vm.dlg = retDialog(b, 'ret', tookOf(b, false)); return; }
        return doReturn(b);
    };
    vm.fewer = function (b) { vm.dlg = retDialog(b, 'fewer', tookOf(b, true)); };
    function retDialog(b, opt, took) {
        var o = { k: 'ret', b: b, opt: opt, took: took, things: (b.items || []).filter(function (x) { return x.booked > 0; }), unflown: !!b.ask_first,
            early: vm.now < b.end, nowHm: String(vm.now).slice(11, 16), sub: b.day_word + ' · ' + b.from + '–' + b.to + (b.reg ? ' · ' + b.reg : '') };
        retFx(o);
        return o;
    }
    function retFx(o) {
        var b = o.b, things = o.things, all = things.reduce(function (n, x) { return n + x.taken; }, 0);
        var freed = things.reduce(function (n, x) { return n + (x.taken - o.took[x.item_id]); }, 0), still = all - freed;
        var words = function (n) { return things.length === 1 ? n + ' × ' + esc(things[0].title) : plural(n, 'thing'); };
        o.freed = freed;
        if (o.opt === 'fewer') {
            o.fx = freed ? [[null, 'ok', '<b>' + words(freed) + ' free again for others</b> at once.'], [null, 'quiet', 'Not charged for ' + (freed === 1 ? 'it' : 'them') + (still ? '; the ' + still + ' taken ' + (still === 1 ? 'is' : 'are') + ' charged at book-in as usual.' : '.')]]
                .concat(still && !o.unflown ? [[null, 'quiet', 'The ' + still + ' taken stay' + (still === 1 ? 's' : '') + ' out with the flight until ' + esc(b.who.first) + ' returns ' + (still === 1 ? 'it' : 'them') + ' or it is booked in.']] : [])
                : [[null, 'quiet', 'That is everything that was booked: nothing changes.']];
        } else {
            o.fx = [[null, 'ok', '<b>' + words(all) + ' back on the shelf</b>, free for others from ' + o.nowHm + (o.early ? ', before the booking’s end at ' + b.to : '') + '.'], [null, 'quiet', 'Charged as booked when the flight is booked in.']];
        }
    }
    vm.retOpt = function (k) { var o = vm.dlg; o.opt = k; if (k === 'fewer') { o.took = tookOf(o.b, !o.unflown); } retFx(o); };
    vm.retStep = function (x, by) { var o = vm.dlg; o.took[x.item_id] = Math.max(0, Math.min(x.taken, o.took[x.item_id] + by)); retFx(o); };
    vm.retGo = function () {
        var o = vm.dlg; if (!o || o.busy) { return; }
        if (o.opt !== 'fewer') { vm.dlg = null; return doReturn(o.b); }
        if (!o.freed) { return; }
        o.busy = true;
        var before = snapshot();
        return D.taken(vm.club, o.b.booking_id, o.took).then(function (r) {
            if (!alive) { return; }
            vm.dlg = null;
            if (!r || !r.success) { countRefused(r); return; }
            ToastService.success(r.freed + (r.freed === 1 ? ' is' : ' are') + ' free again and not charged', o.b.who.first + ' took ' + r.still + '.');
            return afterCount(before, o.b.booking_id);
        });
    };
    vm.unret = function (b) {
        var before = snapshot();
        return D.undo(vm.club, b.booking_id).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) { countRefused(r); return; }
            ToastService.success('Undone', b.who.name + '’s booking is as it was.');
            return afterCount(before, null);
        });
    };

    /* ───────────── arriving ───────────── */
    load().then(function (r) {
        if (!r || !alive) { return; }
        if (vm.page === 'who') {
            if ($stateParams.item) { focus($stateParams.item); }
            return;
        }
        var hint = D.hint; D.hint = null;
        if (($stateParams.add || addWanted) && vm.can.edit) { addWanted = false; vm.add(); }
        else if ($stateParams.item && itemOf($stateParams.item)) { openRow($stateParams.item, hint && hint.focus === 'have' ? 'rnt-f-have' : null); }
        else if ($stateParams.item || $stateParams.add) { syncUrl(); }
    });
}
