/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Ops → Flights (with the split review) · package `flights_shop` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/flights.html (+ flights.js, flights-world.js, flights-forms.js, flights-notes.js).
   Contract: mockups/v2-build/manage-club/flights_shop-be.md (+ flights_shop-fix.md): every call is a v2 route under
   /api/v1/manage_club/v2/flights/{club}/… Report: mockups/v2-build/manage-club/flights_shop-fe.md.

   States (views/v2/mc_flights/, styles css/v2/mc-flights.css, prefix fl-):
     dashboard.v2.mc_flights         /manage_club/flights?needs&day&q&ac&range&from&to&open   ← v1 dashboard.manage_club.flights
     dashboard.v2.mc_flights_review  /manage_club/flights/split_review (the list on "Needs a look") ← v1 dashboard.manage_club.split_review
     dashboard.v2.mc_flight_changes  /manage_club/flights/changes?pls_id                         (new: "Changes made"; classic → flights)
     dashboard.v2.mc_flight_change   /manage_club/flights/:pls_id/change                         (new: "Change a flight"; classic → flights)
   ONE list: "Needs a look" (splits the recording disagrees with, impossible times, a flight recorded twice, a split not quite
   right) pinned first and opening in place, then every flight a day at a time. Add a flight and Cancel the claim are dialogs;
   changing a flight is a page with the money beside it, live (POST …/preview on every change, latest wins).
   Who: the Ops area (admins, Ops staff, super admins, ToAviate staff) — the server gates every call; anyone else
   is told the page is not theirs. No native <select>, alert, confirm or prompt anywhere.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    var LIST = '?needs&day&q&ac&range&from&to&open';
    $stateProvider
        .state('dashboard.v2.mc_flights', {
            url: '/manage_club/flights' + LIST,
            templateUrl: 'views/v2/mc_flights/flights.html',
            controller: 'McFlightsController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', flPage: 'flights' }
        })
        .state('dashboard.v2.mc_flights_review', {
            url: '/manage_club/flights/split_review',
            templateUrl: 'views/v2/mc_flights/flights.html',
            controller: 'McFlightsController',
            controllerAs: 'vm',
            data: { mcArea: 'ops', flPage: 'flights', flNeeds: true }
        })
        .state('dashboard.v2.mc_flight_changes', {
            url: '/manage_club/flights/changes?pls_id',
            templateUrl: 'views/v2/mc_flights/flights.html',
            controller: 'McFlightsController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', flPage: 'changes' }
        })
        .state('dashboard.v2.mc_flight_change', {
            url: '/manage_club/flights/:pls_id/change',
            templateUrl: 'views/v2/mc_flights/change.html',
            controller: 'McFlightChangeController',
            controllerAs: 'vm',
            data: { mcArea: 'ops', flPage: 'edit' }
        });
    DesignRoutesProvider.map('dashboard.manage_club.flights', 'dashboard.v2.mc_flights');
    DesignRoutesProvider.map('dashboard.manage_club.split_review', 'dashboard.v2.mc_flights_review');
    DesignRoutesProvider.classic('dashboard.v2.mc_flight_changes', 'dashboard.manage_club.flights');
    DesignRoutesProvider.classic('dashboard.v2.mc_flight_change', 'dashboard.manage_club.flights');
}]);

/* ═════════════ McFlightsV2Data — the package's API (flights_shop-be.md "FLIGHTS") ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McFlightsV2Data', McFlightsV2Data);
McFlightsV2Data.$inject = ['$http'];
function McFlightsV2Data($http) {
    function base(club) { return '/api/v1/manage_club/v2/flights/' + (+club || 0) + '/'; }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false && (d.error || d.message)) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var q = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { q.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return q.length ? '?' + q.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function del(club, path, p) { return $http.delete(base(club) + path + qs(p)).then(ok, bad); }
    return {
        list: function (club, p) { return get(club, 'list', p); },
        needs: function (club, kept) { return get(club, 'needs', kept ? { kept: 1 } : null); },
        changes: function (club, p) { return get(club, 'changes', p); },
        flight: function (club, pls) { return get(club, 'flights/' + (+pls || 0)); },
        preview: function (club, pls, body) { return post(club, 'flights/' + (+pls || 0) + '/preview', body); },
        apply: function (club, pls, body) { return post(club, 'flights/' + (+pls || 0) + '/apply', body); },
        // R2 (owner, 23 Nov 2026): a wrong rental charge put right on this page (js/v2/mc_flights/mc_flights_rental.js)
        rentalPreview: function (club, pls, want) { return post(club, 'flights/' + (+pls || 0) + '/rental_preview', want ? { want: want } : {}); },
        rentalApply: function (club, pls, body) { return post(club, 'flights/' + (+pls || 0) + '/rental_apply', body); },
        cancelPreview: function (club, pls) { return post(club, 'flights/' + (+pls || 0) + '/cancel_preview', {}); },
        cancel: function (club, pls, body) { return post(club, 'flights/' + (+pls || 0) + '/cancel', body); },
        // "Delete this flight" (owner, 9 Dec 2026): the club's super admins and ToAviate staff (the flight read's can.delete)
        deletePreview: function (club, pls) { return post(club, 'flights/' + (+pls || 0) + '/delete_preview', {}); },
        deleteFlight: function (club, pls, body) { return post(club, 'flights/' + (+pls || 0) + '/delete', body); },
        split: function (club, leg1) { return get(club, 'splits/' + (+leg1 || 0)); },
        unsplit: function (club, leg1, body) { return post(club, 'splits/' + (+leg1 || 0) + '/unsplit', body); },
        keep: function (club, leg1, body) { return post(club, 'splits/' + (+leg1 || 0) + '/keep', body); },
        repairHalf: function (club, leg1) { return post(club, 'halves/' + (+leg1 || 0) + '/repair', {}); },
        twinPreview: function (club, manual, body) { return post(club, 'twins/' + (+manual || 0) + '/preview', body); },
        twinMerge: function (club, manual, body) { return post(club, 'twins/' + (+manual || 0) + '/merge', body); },
        notTwin: function (club, manual, body) { return post(club, 'twins/' + (+manual || 0) + '/not_twin', body); },
        undoNotTwin: function (club, manual, tracker) { return del(club, 'twins/' + (+manual || 0) + '/not_twin', { tracker_pls_id: tracker }); },
        // "Not this recording? Choose another" (owner, 9 Dec 2026): the aircraft's unclaimed recordings around a person's record
        twinTrackers: function (club, manual, tracker) { return get(club, 'twins/' + (+manual || 0) + '/trackers', { tracker_pls_id: tracker }); },
        add: function (club, body) { return post(club, 'flights', body); },
        undoAdd: function (club, pls) { return del(club, 'flights/' + (+pls || 0) + '/added'); }
    };
}

/* ═════════════ McFlightWords — the times, the words and the one status per thing (the mockup's FL helpers) ═════════════ */
app.factory('McFlightWords', McFlightWords);
McFlightWords.$inject = ['McFmt'];
function McFlightWords(McFmt) {
    var MODES = {
        block_rounded: { win: 'block', step: 5, title: 'Brakes off → brakes on', sub: 'To the nearest 5 minutes', short: 'Block · 5 min' },
        block_exact: { win: 'block', step: 1, title: 'Brakes off → brakes on', sub: 'Exact, to the minute', short: 'Block · exact' },
        airborne_rounded: { win: 'airborne', step: 5, title: 'First take-off → last landing', sub: 'To the nearest 5 minutes', short: 'Airborne · 5 min' },
        airborne_exact: { win: 'airborne', step: 1, title: 'First take-off → last landing', sub: 'Exact, to the minute', short: 'Airborne · exact' }
    };
    var LAB = { block: ['Brakes off', 'Brakes on', 'Block time', 'Brakes off → on'], airborne: ['Take-off', 'Landing', 'Airborne time', 'Take-off → landing'] };
    var INV = { issued: ['warn', 'To pay', 'fa-clock'], created: ['warn', 'To pay', 'fa-clock'], custom: ['warn', 'To pay', 'fa-clock'], failed: ['bad', 'Failed', 'fa-exclamation-circle'],
        paid: ['good', 'Paid', 'fa-check'], confirmed: ['good', 'Paid', 'fa-check'], paid_out: ['good', 'Paid', 'fa-check'],
        direct_debit: ['info', 'In next direct debit', 'fa-university'], pending_submission: ['info', 'With the bank', 'fa-university'], submitted: ['info', 'With the bank', 'fa-university'],
        voided: ['muted', 'Voided', 'fa-ban'], void: ['muted', 'Voided', 'fa-ban'], credited: ['muted', 'Credited', 'fa-ban'], cancelled: ['muted', 'Cancelled', 'fa-ban'],
        refunded: ['muted', 'Refunded', 'fa-undo'], free: ['muted', 'Free', 'fa-hand-holding-heart'] };
    var VERDICT = { phantom_airborne: 'A GPS speed glitch in the air, not a landing', phantom_taxi: 'A fast taxi, not a flight', hop_emitted: 'A run along the ground the tracker counted as a flight', outside_file: 'The recording on file does not cover that time', unexplained: 'Not found in the recorded track' };
    var BLOCKER = { leg2_booked_in: 'The second half has been booked in.', leg2_invoiced: 'The second half has an invoice.', leg2_has_training_record: 'The second half has a training record.', leg1_invoice_paid: 'The first half’s invoice has been paid, so it needs a credit note.', leg2_claimed_by_other_user: 'The second half was booked in by somebody else.' };
    var REASON = { implausible_block_span: 'Brakes on is before brakes off', unreadable_times: 'The recorded times can’t be read', implausible_airborne_time: 'The stored airborne time is impossible', implausible_brakes_time: 'The stored brakes time is impossible' };
    var FIELD = { brakes_off: 'off', takeoff_time: 'tko', landing_time: 'ldg', brakes_on: 'on' };
    var CONF = { high: ['good', 'Almost certainly the same'], medium: ['warn', 'Probably the same'], low: ['muted', 'Possibly the same'], far: ['muted', 'Over an hour apart'] };
    var CHANGE = { times: ['fa-clock', 'Times'], split: ['fa-cut', 'Split in two'], split_kept: ['fa-bookmark', 'Split kept'], unsplit: ['fa-compress-alt', 'Made one flight'], airfields: ['fa-map-marker-alt', 'Airfields'], crew: ['fa-user-friends', 'Crew'], landings: ['fa-plane-arrival', 'Landings'], charge: ['fa-pound-sign', 'Charge'], added: ['fa-plus', 'Added by hand'], cancel_claim: ['fa-user-times', 'Claim cancelled'], merged: ['fa-clone', 'Two records merged'], repaired: ['fa-puzzle-piece', 'Split put right'], not_twin: ['fa-not-equal', 'Not a duplicate'], deleted: ['fa-trash-alt', 'Flight deleted'] };
    var COLS = { landing_time: 'Landing', takeoff_time: 'Take-off', brakes_off: 'Brakes off', brakes_on: 'Brakes on', brakes_on_rounded: 'Brakes on, to 5 minutes', brakes_off_rounded: 'Brakes off, to 5 minutes',
        landing_rounded: 'Landing, to 5 minutes', takeoff_rounded: 'Take-off, to 5 minutes', flight_time: 'Flight time', brakes_time: 'Flight time', brakes_times_rounded: 'Flight time, to 5 minutes',
        airborne_time: 'Airborne time', airborne_rounded: 'Airborne time, to 5 minutes', full_stop_landings: 'Full-stop landings', touch_and_go: 'Touch-and-gos', is_split_flight: 'Split', tpc_split_leg: 'Split' };
    var w = {
        MODES: MODES, LAB: LAB, INV: INV, VERDICT: VERDICT, BLOCKER: BLOCKER, REASON: REASON, FIELD: FIELD, CONF: CONF, CHANGE: CHANGE,
        pad: pad, sec: sec, hm: hm, hms: hms, mins: mins, rnd: rnd, tv: tv, air: air, block: block, crew: crew, landings: landings,
        inv: inv, colLabel: colLabel, colValue: colValue, gap: gap, source: source
    };
    return w;

    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function sec(t) { var p = String(t || '0').split(':').map(Number); return (p[0] || 0) * 3600 + (p[1] || 0) * 60 + (p[2] || 0); }
    function hm(t) { return t ? String(t).slice(0, 5) : '—'; }
    function hms(t) { return t ? { a: String(t).slice(0, 5), b: String(t).slice(5, 8) } : { a: '—', b: '' }; }
    function mins(m) { m = Math.round(m); return Math.floor(m / 60) + ':' + pad(m % 60); }
    function rnd(t, step) { var m = Math.round(sec(t) / (step * 60)) * step; return pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60); }
    /* what the club's (or this viewer's) way of showing times makes of a flight: from → to and the duration */
    function tv(t, mode) {
        var M = MODES[mode] || MODES.block_rounded, a = M.win === 'block' ? t.off : t.tko, b = M.win === 'block' ? t.on : t.ldg;
        if (!a || !b) { return { from: hm(a), to: hm(b), n: 0, dur: '—', bad: !!(a || b) }; }
        var from = rnd(a, M.step), to = rnd(b, M.step), n = (sec(to) - sec(from)) / 60;
        return { from: from, to: to, n: n, dur: n > 0 ? mins(n) : '—', bad: n <= 0 };
    }
    function air(t) { if (!t.tko || !t.ldg) { return '—'; } var n = (sec(t.ldg) - sec(t.tko)) / 60; return n > 0 ? mins(n) : '—'; }
    function block(t) { if (!t.off || !t.on) { return '—'; } var n = (sec(t.on) - sec(t.off)) / 60; return n > 0 ? mins(n) : '—'; }
    function crew(f) {
        var c = f && f.crew || {}, p = c.pilot && c.pilot.name, i = c.instructor && c.instructor.name;
        return !p ? 'Nobody yet' : i && !c.solo ? p + ' with ' + i : p + ', solo';
    }
    function landings(l) {
        l = l || {}; var fs = +l.full_stop || 0, tg = +l.touch_and_go || 0;
        return McFmt.plural(fs, 'full stop') + (tg ? ' · ' + McFmt.plural(tg, 'touch-and-go') : '');
    }
    function inv(status) { return INV[status] || ['muted', status ? String(status).replace(/_/g, ' ') : 'Invoice', 'fa-file-invoice']; }
    function colLabel(k) { return COLS[k] || String(k || '').replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }); }
    function colValue(k, v) {
        if (v === null || v === undefined || v === '') { return 'None'; }
        if (/^brakes_(on|off)$|time$|_rounded$/.test(k) && /^\d{1,2}:\d{2}/.test(String(v))) { return String(v).slice(0, 5); }
        if (/^(flight_time|brakes_time|airborne_time|airborne_rounded|brakes_times_rounded)$/.test(k) && !isNaN(parseFloat(v))) { return McFmt.hm(parseFloat(v)); }
        if (k === 'is_split_flight' || k === 'tpc_split_leg') { return +v ? 'First half of two' : 'One whole flight'; }
        return String(v);
    }
    /* "2 minutes", "57 minutes"; from an hour and a half, hours ("28 hours": a recording of another day, 9 Dec 2026) */
    function gap(s) { s = Math.abs(+s || 0); return s < 60 ? McFmt.plural(Math.round(s), 'second') : s < 5400 ? McFmt.plural(Math.round(s / 60), 'minute') : McFmt.plural(Math.round(s / 3600), 'hour'); }
    function source(f) {
        return f.source === 'skydemon' ? 'A SkyDemon log, added by the office' : f.source === 'form' ? 'Typed in by the office' : f.imported ? 'Put in by the training-records import, with no recording' : f.source === 'hand' ? 'Booked in by its crew with the times typed in, with no recording' : 'The aircraft’s tracker';
    }
}

/* ═════════════ the Flights page: the list (+ Needs a look) and "Changes made" ═════════════ */
app.controller('McFlightsController', McFlightsController);
McFlightsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', '$window', 'McFlightsV2Data', 'McFlightWords', 'McClub', 'McRoles', 'McFmt', 'McFleet',
    'TimeDisplayService', 'ToastService', 'ManualFlightService', 'BookoutService', 'DesignService', 'TaClock'];
function McFlightsController($scope, $state, $stateParams, $timeout, $q, $window, McFlightsV2Data, McFlightWords, McClub, McRoles, McFmt, McFleet,
    TimeDisplayService, ToastService, ManualFlightService, BookoutService, DesignService, TaClock) {
    var vm = this, D = McFlightsV2Data, W = McFlightWords, data = $state.current.data || {};
    var undoTimer = null, alive = true, PER = 8;

    vm.fmt = McFmt;
    vm.W = W;
    vm.page = data.flPage || 'flights';
    vm.club = McClub.id('ops');
    vm.loading = true;
    vm.err = null;
    vm.rows = [];
    vm.nd = null;                // the "Needs a look" read
    vm.done = {};                // queue key → what was done (the green row until Done)
    vm.f = data.flNeeds || $stateParams.needs ? 'check' : 'all';
    vm.q = $stateParams.q || '';
    vm.ac = $stateParams.ac || '';
    vm.range = $stateParams.day ? 'custom' : ($stateParams.range || '30');
    vm.from = $stateParams.day || $stateParams.from || '';
    vm.to = $stateParams.day || $stateParams.to || '';
    vm.kept = false;
    vm.open = $stateParams.open ? 'f:' + $stateParams.open : null;
    vm.act = null;               // what is being done in an opened row: { key, k, step, note, … }
    vm.menu = null;              // 'td' | 'dates'
    vm.dlg = null;               // 'filters' | 'add' | 'cancel'
    vm.add = null;               // the Add a flight dialog
    vm.cc = null;                // the Cancel the claim dialog
    vm.added = null;             // the undo strip
    vm.fresh = null;
    vm.twin = {};                // queue key → { src, fin, upd, note, p (preview), loading }
    vm.who = [
        ['manager', '<b>Everything here:</b> check the flights that need a look, change a flight, add one the tracker missed, cancel a claim, merge a flight recorded twice, and make a flight free.'],
        ['superadmin', 'The same as admins.'],
        ['ops', 'The same as admins, except making a flight free or charging a free flight after all: that is for admins and super admins.', 'part'],
        ['instructor', 'Not this page. The flights they taught are in the Instructor Dashboard.', 'no'],
        ['member', 'Not this page. A member sees their own flights in My Account.', 'no']
    ];
    vm.RANGES = [['7', '7 days'], ['30', '30 days'], ['month', 'This month']];
    vm.MODE_KEYS = ['block_rounded', 'block_exact', 'airborne_rounded', 'airborne_exact'];
    vm.clubMode = 'block_rounded';
    vm.viewMode = TimeDisplayService.getViewerOverride() || '';
    vm.fleet = [];
    vm.colours = {};
    vm.phone = $window.innerWidth <= 768;

    /* changes made */
    vm.ch = { rows: [], offset: 0, more: false, loading: false, page: 1, pls: $stateParams.pls_id || null };

    $scope.$on('$destroy', function () { alive = false; if (undoTimer) { $timeout.cancel(undoTimer); } });

    if (!vm.club) { vm.loading = false; vm.err = notMine(); return; }
    McRoles.load(vm.club);
    TimeDisplayService.loadClubMode(vm.club).then(function (m) { vm.clubMode = m || 'block_rounded'; rebuild(); });
    McFleet.list(vm.club).then(function (list) {
        vm.fleet = list || [];
        vm.fleet.forEach(function (a) { vm.colours[a.id] = { c: a.c, type: a.type }; });
    });
    if (vm.page === 'changes') { loadChanges(0); } else { load(); }

    /* ─────────── reads ─────────── */
    function notMine() { return { icon: 'fa-lock', title: 'This page is for the club’s admins and Ops staff', text: 'The flights you flew are in My Account, under Logbook. The ones you taught are in the Instructor Dashboard.', mine: true }; }
    function failOf(r) {
        if (r && (r.error === 'FORBIDDEN' || r.error === 'NOT_A_MEMBER')) { return notMine(); }
        return { icon: 'fa-exclamation-triangle', title: 'The flights could not be loaded', text: (r && r.message) || 'Try again in a moment.', retry: true };
    }
    function dates() {
        var t = McFmt.today();
        if (vm.range === '7') { return { from: McFmt.addDays(t, -7), to: t }; }
        if (vm.range === 'month') { return { from: t.slice(0, 8) + '01', to: t }; }
        if (vm.range === 'custom' && vm.from && vm.to) { return { from: vm.from <= vm.to ? vm.from : vm.to, to: vm.from <= vm.to ? vm.to : vm.from }; }
        return { from: McFmt.addDays(t, -30), to: t };
    }
    function load(quiet) {
        if (!quiet) { vm.loading = true; }
        vm.err = null;
        var d = dates();
        return $q.all([D.list(vm.club, { from: d.from, to: d.to, plane_id: vm.ac || null }), vm.nd && quiet === 'list' ? $q.when(vm.nd) : D.needs(vm.club, vm.kept)]).then(function (res) {
            if (!alive) { return; }
            vm.loading = false;
            var l = res[0], n = res[1];
            if (!l || !l.success) { vm.err = failOf(l); return; }
            vm.rows = (l.flights || []).map(deco);
            vm.more = !!l.more;
            vm.nd = n && n.success ? n : { available: {}, splits: [], times: [], twins: [], halves: [], flights: {}, counts: {} };
            angular.forEach(vm.nd.flights || {}, function (f, id) { vm.nd.flights[id] = deco(f); });
            rebuild();
            if (vm.open) { $timeout(function () { scrollTo(vm.open); }, 60); }
        });
    }
    function reloadNeeds() {
        return D.needs(vm.club, vm.kept).then(function (n) {
            if (!alive || !n || !n.success) { return; }
            vm.nd = n;
            angular.forEach(vm.nd.flights || {}, function (f, id) { vm.nd.flights[id] = deco(f); });
            rebuild();
        });
    }
    vm.reload = function () { load(); };

    /* a list row, drawn once per read (what does not depend on the time mode) */
    function deco(f) {
        if (!f || f._k) { return f; }
        // the times in UTC (12 Dec 2026, the two clocks): times_utc is the row's four times read through its clock (a sheet kept in
        // club time carried over; 'kept' = a workbook row in summer, as recorded); an older backend sends only `times`
        var c = f.crew || {}, t = f.times_utc || f.times || {};
        f._k = 'f:' + f.id;
        f._asRec = f.times_how === 'kept';
        f._t = t;
        f._who = c.pilot ? c.pilot.name : null;
        f._sub = !c.pilot ? 'The tracker’s own record' : c.instructor && !c.solo ? 'with ' + c.instructor.name : 'Solo';
        f._ic = !c.pilot ? 'fa-satellite-dish' : c.instructor && !c.solo ? 'fa-user-friends' : 'fa-user';
        f._local = !!(f.from && f.to && f.from.code === f.to.code);
        f._hand = f.source === 'form' || f.source === 'skydemon';
        f._crew = W.crew(f);
        f._pic = c.instructor && !c.solo && c.pic ? c.pic.name : '';
        f._land = W.landings(f.landings);
        f._counted = f.landings && f.landings.counted === 'calculated' ? 'counted from the recording' : f._hand || f.source === 'hand' || (f.landings && f.landings.counted === 'manual') ? 'as entered' : 'the tracker’s estimate';
        f._inv = f.invoice ? W.inv(f.invoice.status) : null;
        f._src = W.source(f);
        f._block = W.block(t);
        f._air = W.air(t);
        f._hay = [f._who, c.instructor && c.instructor.name, f.registration, f.type, f.from && f.from.code, f.from && f.from.name, f.to && f.to.code, f.to && f.to.name,
            f.invoice && f.invoice.number, String(f.id)].join(' ').toLowerCase();
        f._marks = [['off', 'Brakes off'], ['tko', 'Take-off'], ['ldg', 'Landing'], ['on', 'Brakes on']].map(function (k) { return { k: k[0], t: k[1], v: W.hms(t[k[0]]) }; });
        f._strip = strip(t);
        return f;
    }
    function strip(t) {
        var a = W.sec(t.off), b = W.sec(t.tko), c = W.sec(t.ldg), d = W.sec(t.on), tot = d - a;
        var ok = !!(t.off && t.tko && t.ldg && t.on) && tot > 0 && b >= a && c >= b && d >= c;
        if (!ok) { return { ok: false }; }
        return { ok: true, w1: ((b - a) / tot * 100).toFixed(1) + '%', w2: ((c - b) / tot * 100).toFixed(1) + '%', w3: ((d - c) / tot * 100).toFixed(1) + '%', air: W.mins((c - b) / 60) };
    }

    /* ─────────── the list, the queue, the counts (everything the time mode, the filter or the search changes) ─────────── */
    vm.mode = function () { return vm.viewMode || vm.clubMode; };
    vm.M = function () { return W.MODES[vm.mode()]; };
    vm.L = function () { return W.LAB[vm.M().win]; };
    function hit(f) {
        if (!f) { return false; }
        if (vm.ac && String(f.plane_id) !== String(vm.ac)) { return false; }
        var q = (vm.q || '').trim().toLowerCase();
        return !q || q.split(/\s+/).every(function (w) { return f._hay.indexOf(w) > -1; });
    }
    function F(id) { return vm.nd && vm.nd.flights ? vm.nd.flights[String(id)] || null : null; }
    function queue() {
        var nd = vm.nd, out = [];
        if (!nd) { return out; }
        (nd.splits || []).forEach(function (s) { out.push({ key: 's:' + s.key, kind: 'split', x: s, a: F(s.leg1_id), b: F(s.leg2_id) }); });
        (nd.times || []).forEach(function (t) { out.push({ key: 't:' + t.plane_log_sheet_id, kind: 'times', x: t, a: F(t.plane_log_sheet_id) }); });
        (nd.twins || []).forEach(function (t) { var p = String(t.key).split(':'); out.push({ key: 'd:' + t.key, kind: 'twin', x: t, a: F(p[0]), b: F(p[1]), m: +p[0], t: +p[1], t0: +p[1] }); });
        (nd.halves || []).forEach(function (h) { out.push({ key: 'h:' + h.key, kind: 'half', x: h, a: F(h.leg1_id), b: F(h.leg2_id) }); });
        // a done row whose pair has left the read stays where it was when it carries its place (at), else it goes last
        var late = [];
        angular.forEach(vm.done, function (r, k) { if (!out.some(function (it) { return it.key === k; })) { late.push(r); } });
        late.filter(function (r) { return r.at == null; }).forEach(function (r) { out.push(r.item); });
        late.filter(function (r) { return r.at != null; }).sort(function (a, b) { return a.at - b.at; }).forEach(function (r) { out.splice(Math.min(r.at, out.length), 0, r.item); });
        return out.filter(function (it) { return vm.done[it.key] || hit(it.a) || hit(it.b) || (!it.a && !vm.q && !vm.ac); }).map(function (it) {
            it.done = vm.done[it.key] || null;
            it.waiting = !it.done && !(it.kind === 'split' && it.x.dismissed);
            return decoItem(it);
        });
    }
    function decoItem(it) {
        var a = it.a || {}, b = it.b || {}, ta = a._t || {}, tb = b._t || {};
        it.legs = [[it.a, 'First half'], [it.b, 'Second half']];
        it.reg = a.registration || it.x.plane_registration || '';
        it.plane = a.plane_id || it.x.plane_id;
        it.date = a.date || it.x.flight_date;
        if (it.kind === 'split') {
            var v = (it.x.boundary || {}).verdict;
            it.title = it.x.dismissed ? 'Kept as two flights' : v === 'phantom_airborne' ? 'Split in two. The recording shows one flight.' : v === 'phantom_taxi' || v === 'hop_emitted' ? 'Split in two. The second half was a taxi.' : 'Split in two. No landing found between them.';
            it.sub = (a._crew || '') + ' · ' + W.hm(ta.off) + ' → ' + W.hm(ta.on) + ', then ' + W.hm(tb.off) + ' → ' + W.hm(tb.on);
            it.when = { a: W.hm(ta.off), b: W.hm(tb.on), s: 'two halves' };
            it.cmp = cmp(it);
        } else if (it.kind === 'times') {
            var r = it.x.recorded || {};
            it.title = W.REASON[(it.x.reasons[0] || {}).code] || 'The recorded times need checking';
            it.sub = (a._crew || (it.x.pilot_name || 'Nobody yet')) + ' · recorded ' + (r.brakes_off || '—') + ' → ' + (r.brakes_on || '—');
            it.when = { a: W.hm(r.brakes_off), b: W.hm(r.brakes_on), s: 'as recorded', bad: true };
            it.flags = (it.x.reasons || []).map(function (x) { return W.FIELD[x.field]; }).filter(Boolean);
            it.marks = [['off', 'Brakes off', 'brakes_off'], ['tko', 'Take-off', 'takeoff_time'], ['ldg', 'Landing', 'landing_time'], ['on', 'Brakes on', 'brakes_on']].map(function (k) { return { k: k[0], t: k[1], v: W.hms(r[k[2]]), bad: it.flags.indexOf(k[0]) > -1 }; });
            it.recording = a.recording;
            it.fx = (it.x.reasons || []).map(function (x) { return ['fa-exclamation-circle', 'quiet', '<b>' + esc(W.REASON[x.code] || 'Needs checking') + '.</b> ' + esc(x.message)]; });
        } else if (it.kind === 'twin') {
            // another recording chosen for this row ("Not this recording? Choose another", owner 9 Dec 2026): the tracker's
            // side, the gap, the headline and how sure all follow it; merging or comparing then uses that pair
            var P = (vm.twin[it.key] || {}).pick || null;
            if (P) { it.b = P; it.t = P.id; }
            it.chosen = !!P;
            it.gap = P ? P.gap_seconds : it.x.time_difference_seconds;
            it.gapWords = (it.gap == null ? 'an unknown time' : W.gap(it.gap)) + ' apart';
            it.rec = P ? !!P.recording : !!it.x.has_flight_data_file;
            var c = P ? W.CONF[P.confidence] || W.CONF.far : W.CONF[it.x.confidence] || W.CONF.low, who = a._who || (it.x.manual_user ? ((it.x.manual_user.first_name || '') + ' ' + (it.x.manual_user.last_name || '')).trim() : 'The member');
            it.whoName = who;
            it.first = String(who).split(' ')[0];
            it.title = 'One flight, recorded twice';
            // where the person's record came from, said plainly (owner, 9 Dec 2026: "lets clarify what 'by hand' means")
            it.origin = a.imported ? [who + '’s flight came in with the training-records import,', 'From the training-records import']
                : a.source === 'skydemon' ? ['The office added ' + who + '’s flight from a SkyDemon log,', 'A SkyDemon log, added by the office']
                : a.source === 'form' ? ['The office typed in ' + who + '’s flight,', 'Typed in by the office']
                : a.source === 'tracker' ? [who + '’s flight is already booked in from one tracker record,', 'Booked in from a tracker record']
                : [who + ' booked this flight in with the times typed in, not taken from the tracker,', 'Times typed in at book-in'];
            it.sub = who + '’s own record and the tracker’s, ' + it.gapWords;
            it.when = { a: W.hm(ta.off), b: W.hm(ta.on), s: 'two records' };
            it.conf = c;
        } else {
            var solo = it.x.action === 'set_solo_crew', dx = it.x.details || {};
            it.solo = solo;
            it.whoName = b._who || a._who || '';
            it.title = solo ? 'A split whose second half looks like a solo' : 'A split that is not quite right';
            // the engine's reason is written for developers ("the Fox entry is still claimable"): say it in the office's words
            it.say = solo ? it.x.reason
                : it.x.kind === 'fox_claimed_mismatch' ? (+dx.expected === 1 ? 'Both halves are booked in, but the tracker’s record of this flight still waits on Claim a flight as if nobody had claimed it.' : 'A half is still waiting to be booked in, but the tracker’s record says the flight is claimed, so it no longer shows on Claim a flight.')
                : it.x.kind === 'stale_counts' ? 'The landings are counted on the wrong half: the recording says how many each half had.'
                : it.x.kind === 'missing_leg2' ? 'The first half is booked in, but the second half of the flight was never made.'
                : it.x.reason;
            it.sub = it.whoName + ' · halves ' + W.hm(ta.off) + ' → ' + W.hm(ta.on) + ' and ' + W.hm(tb.off) + ' → ' + W.hm(tb.on);
            it.when = { a: W.hm(ta.off), b: W.hm(tb.on), s: 'two halves' };
        }
        return it;
    }
    /* the split as a picture: two bars as booked in, then what the recording shows */
    function cmp(it) {
        var a = it.a, b = it.b, s = it.x, B = s.boundary || {};
        if (!a || !b) { return null; }
        var ta = a._t, tb = b._t, t0 = W.sec(ta.off), tot = W.sec(tb.on) - t0;
        if (!(tot > 0)) { return null; }
        // the engine sends the boundary as a date and time ("2026-06-17 14:19:00"): the clock time places the pin and is the word
        var bs = String(B.start || '').replace(/^.*\s/, '');
        var w1 = ((W.sec(ta.on) - t0) / tot * 100).toFixed(1), at = (Math.max(0, Math.min(100, (W.sec(bs) - t0) / tot * 100))).toFixed(1), v = B.verdict;
        var o = { w1: w1 + '%', at: at + '%', v: v, k: (W.VERDICT[v] || 'Not found in the recorded track').toLowerCase(), a: W.hm(ta.off) + ' → ' + W.hm(ta.on), b: W.hm(tb.off) + ' → ' + W.hm(tb.on), one: W.hm(ta.off) + ' → ' + W.hm(tb.on), side: +at < 50 ? 'r' : 'l' };
        var kt = B.max_speed_kt != null ? Math.round(+B.max_speed_kt) : '?';
        if (v === 'phantom_airborne') {
            o.say = 'At <b>' + esc(bs) + '</b> the tracker thought the aircraft had landed. The recording has it <b>' + (B.min_agl_ft != null ? Number(B.min_agl_ft).toLocaleString('en-GB') : '?') + ' ft above the ground at ' + kt + ' kt</b> for those ' + (B.duration_s || 0) + ' seconds: a GPS speed glitch, not a landing.';
        } else if (v === 'phantom_taxi' || v === 'hop_emitted') {
            o.say = 'After landing at <b>' + W.hm(ta.on) + '</b> the aircraft never left the ground again. It reached <b>' + kt + ' kt</b> on a fast taxi, and the tracker counted that as a second flight.';
        } else {
            o.ghost = v === 'outside_file' ? 'The recording on file does not cover this time' : 'No landing found at ' + W.hm(bs);
            o.say = v === 'outside_file' ? 'The recording linked to this flight is of another time, so it can’t show whether there was a landing at <b>' + esc(bs) + '</b>.' : 'The tracker reported a landing at <b>' + esc(bs) + '</b>. Nothing in the recording shows one.';
        }
        return o;
    }
    function rebuild() {
        var m = vm.mode(), all = vm.rows.filter(hit), q = queue(), w = q.filter(function (it) { return it.waiting; });
        vm.queue = q;
        vm.waiting = w;
        vm.counts = { all: all.length, check: w.length, open: all.filter(function (f) { return !f.booked_in; }).length, split: all.filter(function (f) { return !!f.split; }).length, hand: all.filter(function (f) { return f._hand; }).length };
        vm.chips = [['all', 'All', vm.counts.all], ['check', 'Needs a look', vm.counts.check, 1], ['open', 'Not booked in', vm.counts.open], ['split', 'Split', vm.counts.split], ['hand', 'Added by hand', vm.counts.hand]]
            .filter(function (c) { return c[0] === 'all' || c[2] || vm.f === c[0]; });
        var inQ = {};
        w.forEach(function (it) { [it.a, it.b].forEach(function (x) { if (x) { inQ[x.id] = true; } }); });
        var show = vm.f === 'check' ? [] : all.filter(function (f) { return vm.f === 'open' ? !f.booked_in : vm.f === 'split' ? !!f.split : vm.f === 'hand' ? f._hand : true; });
        var days = [], by = {};
        show.forEach(function (f) {
            f._when = W.tv(f._t, m);
            f._q = !!inQ[f.id];
            if (!by[f.date]) { by[f.date] = []; days.push(f.date); }
            by[f.date].push(f);
        });
        vm.days = days.map(function (dt) {
            var fs = by[dt], tot = fs.reduce(function (n, f) { return n + (f._when.n > 0 ? f._when.n : 0); }, 0);
            fs.forEach(function (f, i) {
                var nx = fs[i + 1], pv = fs[i - 1];
                f._leg = f.split && f.split.leg === 1 && nx && nx.split && nx.split.other_id === f.id ? 1 : f.split && f.split.leg === 1 && nx && nx.id === f.split.other_id ? 1 : f.split && f.split.leg === 2 && pv && pv.id === f.split.other_id ? 2 : 0;
            });
            return { date: dt, label: McFmt.dayLong(dt), n: fs.length, tot: W.mins(tot), rows: fs };
        });
        vm.showQueue = q.length && (vm.f === 'all' || vm.f === 'check');
        // the read counts the kept splits even when it leaves them out (counts.kept, e2e 21 Nov 2026), so the link can show
        vm.keptN = vm.nd && vm.nd.counts && vm.nd.counts.kept != null ? +vm.nd.counts.kept : ((vm.nd && vm.nd.splits) || []).filter(function (s) { return s.dismissed; }).length;
        vm.needs = vm.nd ? needsItems(w) : undefined;
        vm.empty = !show.length && !(vm.showQueue && q.length) ? (vm.f === 'check' ? 'check' : !vm.rows.length && !vm.q && !vm.ac ? 'none' : 'nomatch') : null;
    }
    function needsItems(w) {
        var by = {}, out = [];
        w.forEach(function (it) { (by[it.kind] = by[it.kind] || []).push(it); });
        if (by.split) { out.push({ tone: 'warn', icon: 'fa-cut', t: McFmt.plural(by.split.length, 'split') + ' to check', s: 'The recording shows otherwise', go: 'Review', kind: 'split' }); }
        if (by.times) { out.push({ tone: 'bad', icon: 'fa-stopwatch', t: McFmt.plural(by.times.length, 'flight') + ' with impossible times', s: 'Brakes on before brakes off', go: 'Fix', kind: 'times' }); }
        if (by.twin) { out.push({ tone: 'warn', icon: 'fa-clone', t: McFmt.plural(by.twin.length, 'flight') + ' recorded twice', s: 'A member’s and the tracker’s', go: 'Compare', kind: 'twin' }); }
        if (by.half) { out.push({ tone: 'warn', icon: 'fa-puzzle-piece', t: McFmt.plural(by.half.length, 'split') + ' not quite right', s: by.half.every(function (it) { return it.solo; }) ? 'Dual, or the first solo?' : 'Two halves to put right', go: 'Look', kind: 'half' }); }
        return out;
    }
    vm.okText = 'Nothing needs a look. Every flight agrees with its recording.';
    vm.rebuild = rebuild;

    /* ─────────── toolbar ─────────── */
    function sync() {
        var p = { needs: null, q: vm.q || null, ac: vm.ac || null, range: vm.range === '30' || vm.range === 'custom' ? null : vm.range,
            from: vm.range === 'custom' ? vm.from || null : null, to: vm.range === 'custom' ? vm.to || null : null, day: null, open: null };
        if (vm.page === 'flights' && $state.current.name === 'dashboard.v2.mc_flights') { $state.go('.', p, { notify: false, location: 'replace' }); }
    }
    vm.filter = function (v) { vm.f = v; vm.open = null; vm.act = null; rebuild(); };
    vm.search = function () { vm.open = null; rebuild(); sync(); };
    vm.acChanged = function (v) { vm.ac = v || ''; vm.open = null; sync(); load(); };
    vm.setRange = function (v) { vm.range = v; vm.menu = null; vm.open = null; sync(); load(); };
    vm.datesMenu = function () { vm.menu = vm.menu === 'dates' ? null : 'dates'; if (!vm.from) { vm.from = dates().from; vm.to = dates().to; } };
    vm.datesGo = function () { if (!vm.from || !vm.to) { return; } vm.range = 'custom'; vm.menu = null; vm.dlg = vm.dlg === 'filters' ? 'filters' : null; vm.open = null; sync(); load(); };
    vm.rangeWords = function () { if (vm.range !== 'custom') { return ''; } var d = dates(); return d.from === d.to ? McFmt.day(d.from) : McFmt.day(d.from) + ' – ' + McFmt.day(d.to); };
    vm.setMenu = function (v) { vm.menu = vm.menu === v ? null : v; };
    vm.setMode = function (k) { vm.viewMode = k || ''; TimeDisplayService.setViewerOverride(k || null); vm.menu = null; rebuild(); };
    vm.setCount = function () { return (vm.ac ? 1 : 0) + (vm.range !== '30' ? 1 : 0) + (vm.viewMode ? 1 : 0); };
    vm.reset = function () { vm.q = ''; vm.ac = ''; vm.range = '30'; vm.f = 'all'; vm.dlg = null; vm.setMode(''); sync(); load(); };
    vm.toggleKept = function () { vm.kept = !vm.kept; reloadNeeds(); };
    vm.go = function (page) {
        if (page === 'changes') { $state.go('dashboard.v2.mc_flight_changes', {}); return; }
        $state.go('dashboard.v2.mc_flights', {});
    };
    vm.needGo = function (item) {
        var first = (vm.waiting || []).filter(function (it) { return it.kind === item.kind; })[0];
        vm.f = 'all'; vm.act = null; vm.open = first ? first.key : null; rebuild();
        if (first) { $timeout(function () { scrollTo(first.key); }, 40); }
    };
    function scrollTo(key) {
        var el = document.querySelector('[data-row="' + key + '"]');
        if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    }

    /* ─────────── rows ─────────── */
    vm.toggle = function (key, it) {
        vm.open = vm.open === key ? null : key;
        if (!vm.act || vm.act.key !== vm.open) { vm.act = null; }
        vm.menu = null; vm.fresh = null;
        if (vm.open && it && it.kind === 'twin' && !it.done) { twinLoad(it, (vm.twin[it.key] || {}).src || 'manual'); twinAlts(it); }
    };
    vm.colour = function (planeId) { return (vm.colours[planeId] || {}).c || ''; };
    vm.acType = function (planeId, type) { var a = vm.colours[planeId]; return a && a.type ? a.type : type && type !== '-' ? type : ''; };
    vm.edit = function (id) { $state.go('dashboard.v2.mc_flight_change', { pls_id: id }); };
    vm.replay = function (id) { $state.go('dashboard.flight_replay', { flight_id: id }); };
    vm.bookIn = function (f) {
        if (f.booking_id && f._who) { $state.go(DesignService.isV2() ? 'dashboard.v2.book_in' : 'dashboard.my_account.book_in', { id: f.id }); return; }
        $state.go('dashboard.my_account.claim_a_flight');
    };
    vm.note = function (it) { return vm.act && vm.act.key === it.key ? vm.act : null; };
    vm.actOff = function () { vm.act = null; };
    vm.clear = function (it) { delete vm.done[it.key]; delete vm.twin[it.key]; vm.open = null; load('list'); reloadNeeds(); };

    /* a split: make it one flight again (preview with the new totals → one sentence → saved), or keep it as two */
    vm.undo = function (it) {
        vm.open = it.key;
        var A = vm.act = { key: it.key, k: 'undo', step: 'load', note: '' };
        D.split(vm.club, it.x.leg1_id).then(function (r) {
            if (vm.act !== A) { return; }
            if (!r || !r.success) { A.step = 'error'; A.msg = (r && r.message) || 'What undoing it would change could not be worked out.'; return; }
            var p = r.preview || {}, ch = p.changes || {};
            A.rows = Object.keys(ch).map(function (k) { var c = ch[k] || {}; return [W.colLabel(k), W.colValue(k, c.before), W.colValue(k, c.after)]; });
            A.invoices = (r.invoices_after || []).map(function (i) { return { no: i.number || ('#' + i.id), before: i.before, after: i.after }; });
            A.warnings = (p.warnings || []).map(function (x) { return typeof x === 'string' ? x : x && x.message ? x.message : ''; }).filter(Boolean);
            A.blockers = r.blockers || [];
            A.fx = A.invoices.map(function (i) { return ['fa-file-invoice', 'careful', 'Invoice <b>' + esc(i.no) + '</b> is worked out again for the whole flight: ' + McFmt.money(i.before) + ' becomes <b>' + McFmt.money(i.after) + '</b>.']; })
                .concat([['fa-layer-group', 'quiet', 'The second half <span class="ta-ref">#' + (+it.x.leg2_id) + '</span> leaves every list. It is kept in the records, marked as merged.'], ['fa-play-circle', 'quiet', 'Flight Replay shows the whole flight in one piece.']]);
            A.step = 'preview';
        });
    };
    vm.undoAsk = function () { vm.act.step = 'confirm'; };
    vm.undoBack = function () { vm.act.step = 'preview'; };
    vm.undoGo = function (it) {
        var A = vm.act; A.step = 'busy';
        D.unsplit(vm.club, it.x.leg1_id, { note: (A.note || '').trim() || null }).then(function (r) {
            if (vm.act !== A) { return; }
            if (!r || !r.success) { A.step = 'preview'; A.msg = r && r.error === 'BLOCKED' ? 'It can’t be put back together from here: ' + (r.blockers || []).map(function (b) { return W.BLOCKER[b] || b; }).join(' ') : (r && r.message) || 'It could not be made one flight. Nothing was changed.'; ToastService.handledInline(); return; }
            var a = it.a, b = it.b, ta = a._t, tb = b._t;
            var w = ((W.sec(ta.on) - W.sec(ta.off)) / Math.max(1, W.sec(tb.on) - W.sec(ta.off)) * 100).toFixed(1);
            vm.done[it.key] = { item: it, kind: 'split', w: w + '%', merge: r.merge_id, one: W.hm(ta.off) + ' → ' + W.hm(tb.on), tko: W.hm(ta.tko), ldg: W.hm(tb.ldg),
                invoices: (r.invoices_recalculated || []).map(function (i) { var d = +i.difference || 0; return { no: i.number || ('#' + i.invoice_id), d: d }; }),
                warnings: (r.warnings || []).map(function (x) { return typeof x === 'string' ? x : x && x.message || ''; }).filter(Boolean) };
            vm.done[it.key].fx = vm.done[it.key].invoices.map(function (i) {
                return ['fa-file-invoice', i.d > 0 ? 'careful' : 'ok', i.d > 0.004 ? '<b>+' + McFmt.money(i.d) + '</b> added to invoice <b>' + esc(i.no) + '</b>.' : i.d < -0.004 ? '<b>' + McFmt.money(i.d) + '</b> taken off invoice <b>' + esc(i.no) + '</b>.' : 'Invoice <b>' + esc(i.no) + '</b> worked out again: no change.'];
            });
            vm.act = null;
            ToastService.success('It is one flight again');
            rebuild();
        });
    };
    vm.keep = function (it) { vm.open = it.key; vm.act = { key: it.key, k: 'keep', step: 'ask', note: '' }; };
    vm.keepGo = function (it) {
        var A = vm.act; A.step = 'busy';
        D.keep(vm.club, it.x.leg1_id, { note: (A.note || '').trim() || null }).then(function (r) {
            if (vm.act !== A) { return; }
            if (!r || !r.success) { A.step = 'ask'; A.msg = (r && r.message) || 'That could not be saved.'; ToastService.handledInline(); return; }
            vm.act = null; vm.open = null;
            ToastService.success('Kept as two flights');
            reloadNeeds();
        });
    };
    vm.blocker = function (k) { return W.BLOCKER[k] || k; };
    vm.reviewNote = function (s) {
        var rv = s.review;
        if (!rv) { return ''; }
        return rv.action === 'flagged' ? '<b>' + esc(rv.by || 'Someone') + ' split this flight at book-in,</b> after ToAviate warned that the recording showed no landing there.'
            : '<b>' + esc(rv.by || 'Someone') + ' kept it as two flights</b>' + (rv.at ? ' on ' + McFmt.date(rv.at) : '') + (rv.note ? ': “' + esc(rv.note) + '”' : '.');
    };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    vm.legState = function (f) {
        if (!f) { return null; }
        return f.booked_in ? ['good', 'Booked in', 'fa-check'] : f.booked_out || f._who ? ['warn', 'Booked out, not booked in', 'fa-plane-departure'] : ['muted', 'Not booked out', 'fa-minus'];
    };
    vm.legAir = function (f) { return f && f._t.tko && f._t.ldg && W.sec(f._t.ldg) > W.sec(f._t.tko) ? 'In the air ' + W.hm(f._t.tko) + ' to ' + W.hm(f._t.ldg) + ' · ' + f._air : 'No time in the air of its own'; };

    /* a flight recorded twice: whose times, the money, merge / two different flights */
    /* the recording this row compares and merges with: the one chosen with "Choose another", else the one it was offered with */
    function tOf(it) { var P = (vm.twin[it.key] || {}).pick; return P ? P.id : it.t0; }
    function twinLoad(it, src) {
        var T = vm.twin[it.key] = angular.extend({ src: 'manual', fin: '', upd: true, note: '' }, vm.twin[it.key] || {}, { src: src, loading: true });
        D.twinPreview(vm.club, it.m, { tracker_pls_id: tOf(it), retained_source: src }).then(function (r) {
            if (vm.twin[it.key] !== T || T.src !== src) { return; }
            T.loading = false;
            if (!r || !r.success) { T.p = null; T.msg = (r && r.message) || 'The two records could not be compared.'; return; }
            var fi = r.financial_impact || {}, mi = (r.manual_invoices || [])[0] || null;
            T.p = { now: +fi.original_total || 0, after: +fi.new_total || 0, diff: Math.round((+fi.difference || 0) * 100) / 100, abs: Math.abs(Math.round((+fi.difference || 0) * 100) / 100), inv: mi, paid: !!(mi && /^(paid|confirmed|paid_out)$/.test(mi.status)),
                warnings: (r.warnings || []).map(function (x) { return typeof x === 'string' ? x : x && x.message || ''; }).filter(Boolean) };
            if (!T.fin) { T.fin = T.p.diff < 0 ? 'credit_account' : 'new_invoice'; }
        });
    }
    vm.twinOf = function (it) { return vm.twin[it.key] || { src: 'manual' }; };
    vm.twinSrc = function (it, src) { twinLoad(it, src); };
    vm.twinFin = function (it, fin) { vm.twin[it.key].fin = fin; };

    /* "Not this recording? Choose another" (owner, 9 Dec 2026): the aircraft's other unclaimed recordings around the
       person's record (GET …/twins/{manual}/trackers, read once when the row opens), nearest first */
    function twinAlts(it, again) {
        var T = vm.twin[it.key];
        if (!T || (T.alts && !again && !T.alts.err)) { return; }
        var A = T.alts = { loading: true, rows: [] }, first = it.first;
        D.twinTrackers(vm.club, it.m, it.t0).then(function (r) {
            if (!vm.twin[it.key] || vm.twin[it.key].alts !== A) { return; }
            A.loading = false;
            if (!r || !r.success) { A.err = (r && r.message) || 'The other recordings could not be read.'; return; }
            A.rows = (r.trackers || []).map(function (f) {
                deco(f);
                f._gap = (f.gap_seconds == null ? 'Can’t be compared with ' : W.gap(f.gap_seconds) + ' from ') + first + '’s record';
                f._conf = W.CONF[f.confidence] || W.CONF.far;
                f._day = f.date && f.date !== it.date ? McFmt.day(f.date) : '';
                return f;
            });
        });
    }
    /* how many recordings there are to choose besides the one shown (0 = the quiet "no other recording" line) */
    vm.twinOthers = function (it) {
        var A = (vm.twin[it.key] || {}).alts, cur = tOf(it);
        return A && A.rows ? A.rows.filter(function (r) { return r.id !== cur; }).length : 0;
    };
    vm.twinChoose = function (it) {
        var T = vm.twin[it.key];
        if (!T) { return; }
        if (T.alts && T.alts.err) { T.choosing = true; twinAlts(it, true); return; }   // "Try again"
        T.choosing = !T.choosing;
    };
    /* swap the pair in place: the table, the money, the headline and how sure follow; null (or the suggested one) = back to it */
    vm.twinPick = function (it, row) {
        var T = vm.twin[it.key];
        if (!T) { return; }
        T.choosing = false;
        if (row && row.id === tOf(it)) { return; }
        T.pick = row && row.id !== it.t0 ? row : null;
        T.p = null; T.fin = ''; T.msg = null;
        if (vm.act && vm.act.key === it.key) { vm.act = null; }
        rebuild();
        twinLoad(it, T.src || 'manual');
    };

    var rowsCache = {};
    vm.twinRows = function (it) {
        var m = it.a, k = it.b, src = vm.twinOf(it).src, ck = it.key + '|' + src;
        if (!m || !k) { return []; }
        if (rowsCache[ck] && rowsCache[ck].m === m && rowsCache[ck].k === k) { return rowsCache[ck].rows; }
        rowsCache[ck] = { m: m, k: k, rows: twinRowsOf(m, k, src) };
        return rowsCache[ck].rows;
    };
    function twinRowsOf(m, k, src) {
        function r(l, a, b) { return { l: l, a: a, b: b, kept: src === 'tracker' ? 'b' : 'a', same: a === b }; }
        return [r('Brakes off', W.hm(m._t.off), W.hm(k._t.off)), r('Take-off', W.hm(m._t.tko), W.hm(k._t.tko)), r('Landing', W.hm(m._t.ldg), W.hm(k._t.ldg)), r('Brakes on', W.hm(m._t.on), W.hm(k._t.on)),
            r('Block time', m._block, k._block), r('Landings', m._land, k._land),
            { l: 'Pilot', a: m._who || 'Nobody', b: k._who || 'Nobody', kept: 'a', same: (m._who || '') === (k._who || '') },
            { l: 'Booking and invoice', a: m.invoice ? m.invoice.number : 'None', b: k.invoice ? k.invoice.number : 'None', kept: 'a', same: false },
            { l: 'Recording', a: m.recording ? 'On file' : 'None', b: k.recording ? 'On file' : 'None', kept: m.recording ? 'a' : 'b', same: m.recording === k.recording }];
    }
    vm.twinAsk = function (it) { vm.act = { key: it.key, k: 'twin', step: 'confirm' }; };
    vm.twinBack = function () { vm.act = null; };
    vm.twinGo = function (it) {
        var T = vm.twin[it.key] || { src: 'manual', upd: true }, A = vm.act = { key: it.key, k: 'twin', step: 'busy' }, p = T.p || { diff: 0 }, tr = tOf(it);
        var fin = !p.diff ? 'none' : p.paid ? (T.fin === 'waive' ? 'waive' : T.fin) : 'none';
        D.twinMerge(vm.club, it.m, { tracker_pls_id: tr, retained_source: T.src, update_invoice: !p.paid && p.diff && T.upd ? 1 : 0, financial_action: fin, merge_reason: (T.note || '').trim() || null }).then(function (r) {
            if (vm.act !== A) { return; }
            if (!r || !r.success) { vm.act = null; T.msg = (r && r.message) || 'The two records could not be merged. Nothing was changed.'; ToastService.handledInline(); return; }
            var keep = r.surviving_pls_id || (T.src === 'tracker' ? tr : it.m), gone = r.superseded_pls_id || (T.src === 'tracker' ? it.m : tr);
            var dn = vm.done[it.key] = { item: it, kind: 'twin', keep: keep, gone: gone, src: T.src, diff: p.diff, fin: fin, upd: T.upd, paid: p.paid, merge: r.merge_id || r.id, one: it.when.a + ' → ' + it.when.b };
            var amt = McFmt.money(Math.abs(p.diff || 0));
            dn.fx = [['fa-check', 'ok', 'The flight <span class="ta-ref">#' + (+keep) + '</span> now carries ' + (T.src === 'tracker' ? 'the tracker’s times and landings' : 'the member’s times and landings') + ', the booking, and the recording.'],
                ['fa-layer-group', 'quiet', 'The other record <span class="ta-ref">#' + (+gone) + '</span> is retired: gone from every list, kept in the records.'],
                !p.diff ? ['fa-file-invoice', 'quiet', 'The invoice is unchanged.']
                    : !p.paid ? ['fa-file-invoice', 'careful', T.upd ? 'The unpaid invoice was changed to match: ' + McFmt.money(p.after) + '.' : 'The unpaid invoice was left at ' + McFmt.money(p.now) + '.']
                    : ['fa-file-invoice', 'careful', fin === 'new_invoice' ? 'A new invoice for <b>' + amt + '</b> was sent to ' + esc(it.whoName) + '.' : fin === 'credit_account' ? '<b>' + amt + '</b> was credited to ' + esc(it.whoName) + '’s account.' : 'The <b>' + amt + '</b> difference was left as it was.'],
                ['fa-book', 'quiet', 'The aircraft’s airframe, engine and propeller logbooks were worked out again.']];
            vm.act = null;
            ToastService.success('Merged into one flight');
            rebuild();
        });
    };
    vm.twinNo = function (it) {
        var T = vm.twin[it.key] || {}, tr = tOf(it), at = (vm.queue || []).indexOf(it);
        D.notTwin(vm.club, it.m, { tracker_pls_id: tr, note: (T.note || '').trim() || null }).then(function (r) {
            if (!r || !r.success) { T.msg = r && r.error === 'NOT_AVAILABLE' ? 'This server can’t keep that answer yet.' : (r && r.message) || 'That could not be saved.'; vm.twin[it.key] = T; ToastService.handledInline(); return; }
            vm.open = null; vm.act = null;
            // the row stays for this visit as a quiet "Left as two flights · Undo" line (owner, 9 Dec 2026: the toast is not enough)
            vm.done[it.key] = { item: it, kind: 'not_twin', t: tr, at: at < 0 ? null : at };
            ToastService.success('Left as two flights', 'This pair won’t be suggested again.');
            reloadNeeds();
        });
    };
    vm.twinUndoNo = function (it) {
        var dn = vm.done[it.key];
        if (!dn || dn.kind !== 'not_twin' || dn.busy) { return; }
        dn.busy = true;
        D.undoNotTwin(vm.club, it.m, dn.t).then(function (r) {
            dn.busy = false;
            if (!r || !r.success) { ToastService.error('Not undone', (r && r.message) || 'Try again in a moment.'); return; }
            delete vm.done[it.key];
            ToastService.success('Undone', 'The two records are suggested again.');
            reloadNeeds().then(function () { if (alive) { rebuild(); } });
        });
    };

    /* a split not quite right: put it right (one row) */
    vm.halfAsk = function (it) { vm.act = { key: it.key, k: 'half', step: 'confirm' }; };
    vm.halfGo = function (it) {
        var A = vm.act; A.step = 'busy';
        D.repairHalf(vm.club, it.x.leg1_id).then(function (r) {
            if (vm.act !== A) { return; }
            if (!r || !r.success) { A.step = 'confirm'; A.msg = r && r.error === 'NOT_FOUND' ? 'This split no longer needs putting right.' : (r && r.message) || 'It could not be put right. Nothing was changed.'; ToastService.handledInline(); if (r && r.error === 'NOT_FOUND') { reloadNeeds(); } return; }
            var bId = it.b ? it.b.id : it.x.leg2_id;
            vm.done[it.key] = { item: it, kind: 'half', solo: it.solo, who: it.whoName, b: it.b,
                fx: it.solo ? [['fa-check', 'ok', 'The second half <span class="ta-ref">#' + (+bId) + '</span> is now ' + esc(it.whoName) + ', solo, as pilot in command.'], ['fa-graduation-cap', 'quiet', 'The training record is linked to it, and ' + esc(it.whoName) + '’s logbook counts it as solo time.'], ['fa-file-invoice', 'quiet', 'The invoice was not changed. If solo is charged differently, change the flight to work it out again.']]
                    : [['fa-check', 'ok', 'The split is put right: ' + esc(it.x.reason || '')], ['fa-file-invoice', 'quiet', 'The invoice was not changed. Change the flight to work it out again if it should be.']] };
            vm.act = null;
            ToastService.success(it.solo ? 'The second half is now solo' : 'The split is put right');
            rebuild();
        });
    };

    /* ─────────── Changes made ─────────── */
    function loadChanges(offset) {
        vm.ch.loading = true;
        D.changes(vm.club, { offset: offset, max: PER, pls_id: vm.ch.pls }).then(function (r) {
            if (!alive) { return; }
            vm.loading = false;
            vm.ch.loading = false;
            if (!r || !r.success) { vm.err = failOf(r); return; }
            vm.ch.offset = +r.offset || 0;
            vm.ch.more = !!r.more;
            vm.ch.page = Math.floor(vm.ch.offset / PER) + 1;
            vm.ch.rows = (r.changes || []).map(function (c) {
                // a time kept to the second by the engine ("09:55:00") reads like the one typed ("09:25"): to the minute
                c.fields = (c.fields || []).map(function (x) { return [x[0], hhmm(x[1]), hhmm(x[2])]; });
                var t = W.CHANGE[c.type] || ['fa-pen', 'Changed'], fl = c.flight || {}, tm = fl.times || {}, listed = !!fl.registration;
                var sum = (c.fields || []).slice(0, 2).map(function (x) { return x[0] + ' ' + (x[1] || 'None') + ' → ' + (x[2] || 'None'); }).join(', ') + ((c.fields || []).length > 2 ? ' and ' + ((c.fields || []).length - 2) + ' more' : '');
                var said = String(c.what || '').split('\n').filter(function (l) { return l && l.indexOf('Edit Type:') !== 0; });
                c.fields = c.fields || [];
                c.money = c.money || [];
                /* the row names the flight (its member, the day, off → on), as the mockup does; the number is only in the opened row's Reference */
                return angular.extend(c, { _fx: (c.money.length ? c.money : ['No money moved.']).map(function (m) { return ['fa-pound-sign', 'quiet', esc(m)]; }), _k: 'e:' + c.id, _ic: t[0], _t: t[1],
                    _sum: sum || said[0] || String(c.what || '').split('\n')[0] || '', _what: sum || said.join(' · ') || t[1],
                    _who: fl.who && fl.who.name ? fl.who.name : 'A flight', _when: listed ? (fl.date ? McFmt.day(fl.date) + ' · ' : '') + W.hm(tm.off || tm.tko) + ' → ' + W.hm(tm.on || tm.ldg) : 'No longer listed',
                    _gone: !!fl.deleted,   // a flight deleted since (9 Dec 2026): its facts come from the deletion record, there is nothing to open
                    _reg: fl.registration || '', _ref: '#' + String(c.id).split(':').pop(), _at: McFmt.day(c.at) + ', ' + McFmt.time(c.at),
                    _date: McFmt.date(c.at) + ', ' + McFmt.time(c.at), _by: c.by && c.by.name ? c.by.name : 'Someone' });
            });
            var mine = vm.ch.pls ? vm.ch.rows.filter(function (c) { return +c.pls_id === +vm.ch.pls && c.flight && c.flight.registration; })[0] : null;
            vm.ch.plsLabel = mine ? (mine._who !== 'A flight' ? mine._who + '’s flight, ' : 'the flight on ') + mine._when : null;
        });
    }
    function hhmm(v) { return typeof v === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(v) ? v.slice(0, 5) : v; }
    vm.chPage = function (d) { var o = Math.max(0, vm.ch.offset + d * PER); vm.open = null; loadChanges(o); };
    vm.showFlight = function (c) { $state.go('dashboard.v2.mc_flights', { day: c.flight && c.flight.date || null, open: c.pls_id }); };
    vm.allChanges = function () { vm.ch.pls = null; $state.go('.', { pls_id: null }, { notify: false, location: 'replace' }); loadChanges(0); };

    /* ─────────── Add a flight (a dialog) ─────────── */
    function blankAdd() {
        return { step: 'choose', mode: '', file: '', err: {}, more: false, dup: null, read: null,
            // the date of UTC times: the UTC day today (TaClock, 12 Dec 2026; McFmt.today() is the club's day)
            v: { plane: '', date: TaClock.utcToday(), off: '', tko: '', ldg: '', on: '', from: '', to: '', fs: 1, tng: 0, away: 0, tacho0: '', tacho1: '', fuel: '', oil: '', notes: '' } };
    }
    vm.addOpen = function () { vm.add = blankAdd(); vm.afList = []; vm.dlg = 'add'; vm.menu = null; };
    vm.addClose = function () { if (vm.add && vm.add.step === 'saving') { return; } vm.dlg = null; vm.add = null; };
    vm.addHand = function () { vm.add.step = 'form'; vm.add.mode = 'hand'; };
    vm.addBack = function () { vm.add = blankAdd(); };
    vm.addFile = function (files) {
        var file = files && files[0];
        if (!file) { return; }
        var A = vm.add; A.step = 'reading'; A.mode = 'log'; A.file = file.name;
        ManualFlightService.ParseFlightlog(vm.club, file).then(function (d) {
            if (vm.add !== A) { return; }
            if (!d || !d.success) {
                A.step = 'choose';
                A.readErr = d && (d.error === 'FORBIDDEN' || d.status === 403) ? 'Reading a SkyDemon log is for the club’s admins. Type the flight in instead.' : (d && d.message) || 'The log could not be read. Type the flight in instead.';
                ToastService.handledInline();
                return;
            }
            var p = d.prefill || {}, pr = d.parsed || {};
            A.step = 'form';
            A.v.date = p.flight_date || A.v.date;
            A.v.off = round5(p.brakes_off); A.v.tko = (p.takeoff_time || '').slice(0, 5); A.v.ldg = (p.landing_time || '').slice(0, 5); A.v.on = round5(p.brakes_on);
            A.v.fs = angular.isNumber(p.full_stop_landings) ? p.full_stop_landings : 1; A.v.tng = p.touch_and_go || 0;
            if (d.aircraft_match && d.aircraft_match.id) { A.v.plane = String(d.aircraft_match.id); }
            var cf = (d.from_airfield_candidates || [])[0], ct = (d.to_airfield_candidates || [])[0];
            vm.afList = [];
            [cf, ct].forEach(function (c) { if (c && c.id) { vm.afList.push(afItem(c)); } });
            if (p.from_airport_id || cf) { A.v.from = String(p.from_airport_id || cf.id); }
            if (p.to_airport_id || ct) { A.v.to = String(p.to_airport_id || ct.id); }
            A.read = { reg: pr.registration || (d.aircraft_match && d.aircraft_match.registration) || '', pilot: pr.pilot || pr.pilot_name || '', start_air: !p.brakes_off || pr.started_airborne,
                fromHint: cf ? 'Nearest to where the log starts: ' + (cf.code || '') + ' ' + (cf.title || '') + (cf.distance_nm != null ? ', ' + cf.distance_nm + ' nm.' : '.') : '',
                toHint: ct ? 'Nearest to where it ends: ' + (ct.code || '') + ' ' + (ct.title || '') + (ct.distance_nm != null ? ', ' + ct.distance_nm + ' nm.' : '.') : '' };
            if (d.possible_duplicate) { A.maybeDup = d.possible_duplicate; }
        });
    };
    function round5(t) { if (!t || !/^\d{1,2}:\d{2}/.test(t)) { return ''; } var m = Math.round(W.sec(String(t).length === 5 ? t + ':00' : t) / 300) * 5; return W.pad(Math.floor(m / 60) % 24) + ':' + W.pad(m % 60); }
    function afItem(a) { return { v: String(a.id), t: (a.code ? a.code + ' ' : '') + (a.title || a.name || ''), cs: a.code || '', s: a.code ? (a.title || a.name || '') : '', ic: 'fa-map-marker-alt' }; }
    vm.findAf = function (q) {
        q = String(q || '').trim();
        var p = q.length < 5 ? BookoutService.GetAirfieldsByCode(q.toUpperCase()) : BookoutService.GetAirfields(q.replace(/\s/g, '_'));
        return p.then(function (d) { return { items: ((d && d.airfields) || []).slice(0, 25).map(afItem) }; });
    };
    vm.addStep = function (k, n) { var v = vm.add.v; v[k] = Math.max(0, Math.min(k === 'tng' ? 40 : 30, (+v[k] || 0) + n)); delete vm.add.err.fs; };
    function okTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t || ''); }
    vm.addSave = function (allow) {
        var A = vm.add, v = A.v, e = {};
        if (!v.plane) { e.plane = 'Choose the aircraft'; }
        if (!okTime(v.off)) { e.off = 'A time like 10:50'; }
        if (!okTime(v.on)) { e.on = 'A time like 11:40'; }
        if (v.tko && !okTime(v.tko)) { e.tko = 'A time like 10:55'; }
        if (v.ldg && !okTime(v.ldg)) { e.ldg = 'A time like 11:35'; }
        if ((+v.fs || 0) + (+v.tng || 0) + (+v.away || 0) < 1) { e.fs = 'A flight needs at least one landing'; }
        if (v.tacho0 !== '' && v.tacho1 !== '' && parseFloat(v.tacho1) < parseFloat(v.tacho0)) { e.tacho1 = 'The end can’t be less than the start'; }
        A.err = e;
        if (Object.keys(e).length) { ToastService.warning('A few things to fill in first', e[Object.keys(e)[0]]); return; }
        A.step = 'saving'; A.dup = null;
        var body = { plane_id: +v.plane, flight_date: v.date, brakes_off: v.off, brakes_on: v.on, takeoff_time: v.tko || null, landing_time: v.ldg || null,
            from_airport_id: v.from ? +v.from : null, to_airport_id: v.to ? +v.to : null, full_stop_landings: +v.fs || 0, touch_and_go: +v.tng || 0, remote_landings: +v.away || 0,
            tacho_start: v.tacho0 === '' ? null : parseFloat(v.tacho0), tacho_end: v.tacho1 === '' ? null : parseFloat(v.tacho1),
            fuel_uplift_litres: v.fuel === '' ? null : parseFloat(v.fuel), oil_uplift_litres: v.oil === '' ? null : parseFloat(v.oil),
            flight_notes: (v.notes || '').trim() || null, source: A.mode === 'log' ? 'skydemon' : 'form', allow_duplicate: allow ? true : undefined };
        D.add(vm.club, body).then(function (r) {
            if (vm.add !== A) { return; }
            if (r && r.duplicate) { A.step = 'form'; A.dup = { msg: r.message || 'This flight is already recorded.' }; ToastService.handledInline(); return; }
            if (!r || !r.success) {
                A.step = 'form';
                if (r && r.field) { A.err[r.field === 'plane_id' ? 'plane' : r.field] = r.message || 'Check this'; }
                A.msg = (r && r.message) || 'The flight could not be added.';
                ToastService.handledInline();
                return;
            }
            var id = r.plane_log_sheet_id || r.pls_id || r.id || (r.flight && r.flight.id);
            var reg = (vm.fleet.filter(function (a) { return String(a.id) === String(v.plane); })[0] || {}).reg || '';
            vm.dlg = null; vm.add = null;
            vm.added = { id: id, reg: reg, date: v.date };
            vm.fresh = id;
            vm.f = 'all'; vm.q = ''; vm.ac = '';
            var d = dates();
            if (v.date < d.from || v.date > d.to) { vm.range = 'custom'; vm.from = v.date < d.from ? v.date : d.from; vm.to = v.date > d.to ? v.date : d.to; }
            sync();
            load('list');
            if (undoTimer) { $timeout.cancel(undoTimer); }
            undoTimer = $timeout(function () { if (vm.added && vm.added.id === id) { vm.added = null; vm.fresh = null; } }, 10000);
        });
    };
    vm.addUndo = function () {
        var u = vm.added; if (!u) { return; }
        if (undoTimer) { $timeout.cancel(undoTimer); }
        D.undoAdd(vm.club, u.id).then(function (r) {
            if (!r || !r.success) { ToastService.error('Not removed', (r && r.message) || 'The flight could not be taken off again.'); return; }
            vm.added = null; vm.fresh = null;
            ToastService.success('Flight removed');
            load('list');
        });
    };
    vm.addKeep = function () { if (undoTimer) { $timeout.cancel(undoTimer); } vm.added = null; };

    /* ─────────── Cancel the claim (a dialog: what it undoes → why and the money → done) ─────────── */
    vm.ccOpen = function (f) {
        var C = vm.cc = { f: f, step: 'load', reason: '', action: 'none', amount: '', err: {}, sure: false, ack: false };
        vm.dlg = 'cancel';
        D.cancelPreview(vm.club, f.id).then(function (p) {
            if (vm.cc !== C) { return; }
            if (!p || p.success === false) { C.step = 'error'; C.msg = (p && p.message) || 'What cancelling would undo could not be worked out.'; return; }
            C.p = p;
            var fin = p.financial || {}, split = p.split || null;
            C.paid = Math.round((+fin.total_paid || 0) * 100) / 100;
            C.card = !!fin.has_stripe_payment;
            C.refundable = +fin.stripe_refundable_amount || 0;
            C.action = C.paid > 0 ? 'credit_account' : 'no_refund';
            C.amount = C.paid > 0 ? C.paid.toFixed(2) : '';
            C.blocked = split && split.blockers && split.blockers.length ? split.blockers.map(function (b) { return b === 'other_leg_already_superseded' ? 'The other half has already been merged away: there is nothing to put back together.' : b === 'tpc_import_pair' ? 'Both halves came in with the training-records import. Use that import’s own undo instead.' : b; }) : [];
            C.theirs = !!(split && split.other_leg_claimed_by_other_user);
            C.first = (p.claiming_user && p.claiming_user.first_name) || String(f._who || 'their').split(' ')[0];
            C.name = p.claiming_user ? ((p.claiming_user.first_name || '') + ' ' + (p.claiming_user.last_name || '')).trim() : (f._who || 'The pilot');
            C.undo = ccUndo(C, f);
            C.dd = (f.invoices || []).some(function (i) { return /direct_debit|pending_submission|submitted/.test(i.status); });
            C.step = 'see';
        });
    };
    function ccUndo(C, f) {
        var p = C.p, ins = p.instructor ? ((p.instructor.first_name || '') + ' ' + (p.instructor.last_name || '')).trim() : '', out = [], split = p.split;
        // final fix 6 (30 Nov 2026; Fable 5.2 final-confirm5 nit 3): an imported lesson's user IS its instructor: never the same name twice
        var same = ins && ins === C.name;
        out.push([null, 'quiet', '<b>' + esc(C.name) + ' is taken off the flight.</b> It leaves their logbook and their account' + (same ? ', and their hours as its instructor' : (ins ? ', and ' + esc(ins) + '’s hours' : '')) + '.']);
        if (C.theirs) { out.push([null, 'careful', '<b>The other half’s pilot is taken off it too.</b> It leaves their logbook and their account.']); }
        if (split) { out.push([null, 'quiet', '<b>This is half of a split flight.</b> Both halves are released and put back together as one flight.']); }
        if (p.booking) { out.push([null, 'quiet', 'The booking is cancelled.']); }   // only a flight that has one (final fix 6)
        (f.invoices || []).forEach(function (i) {
            var paid = /^(paid|confirmed|paid_out)$/.test(i.status);
            if (/^(voided|void|credited|cancelled|refunded)$/.test(i.status)) { return; }
            out.push([null, 'quiet', 'Invoice <b>' + esc(i.number) + '</b> (' + McFmt.money(i.total) + ', ' + W.inv(i.status)[1].toLowerCase() + ') is ' + (paid ? 'marked refunded or credited, as you choose next' : 'voided') + '.']);
        });
        var tr = (p.training_records || []).length;
        if (tr) { out.push([null, 'quiet', '<b>' + McFmt.plural(tr, 'training record') + '</b> ' + (tr === 1 ? 'is' : 'are') + ' archived: kept with this cancellation, and off the student’s record.']); }
        if (p.voucher && p.voucher_restorable) { out.push([null, 'ok', 'The voucher it used can be flown again.']); }
        out.push([null, 'ok', 'The flight goes back to <b>Claim a flight</b> with the tracker’s own times, for the right person to claim.']);
        // the engine's warnings, less the two the list above already says in plainer words (each invoice voided, the records archived)
        (p.warnings || []).forEach(function (w) { var m = typeof w === 'string' ? w : w && w.message; if (m && !/^There is an outstanding unpaid invoice|training record\(s\) will be archived/i.test(m)) { out.push([null, 'careful', esc(m)]); } });
        return out;
    }
    vm.ccClose = function () { if (vm.cc && vm.cc.step === 'busy') { return; } var was = vm.cc && vm.cc.step === 'done'; vm.dlg = null; vm.cc = null; if (was) { load(); } };
    vm.ccNext = function () { vm.cc.step = 'confirm'; };
    vm.ccBack = function () { vm.cc.step = 'see'; vm.cc.sure = false; };
    vm.ccAct = function (a) { vm.cc.action = a; vm.cc.sure = false; vm.cc.err = {}; };
    vm.ccAsk = function () {
        var C = vm.cc, e = {};
        if (!(C.reason || '').trim()) { e.reason = 'Say why, for the record'; }
        if (C.paid && C.action !== 'no_refund') {
            var a = parseFloat(C.amount);
            if (!(a >= 0)) { e.amount = 'An amount in pounds'; }
            else if (a > (C.action === 'stripe_refund' && C.refundable ? C.refundable : C.paid) + 0.004) { e.amount = 'No more than ' + McFmt.money(C.action === 'stripe_refund' && C.refundable ? C.refundable : C.paid) + ', what was paid'; }
            else if (a === 0) { e.amount = 'For nothing back, choose “No refund”'; }
        }
        C.err = e;
        if (!Object.keys(e).length) { C.sure = true; }
    };
    vm.ccGo = function () {
        var C = vm.cc; C.step = 'busy';
        var body = { reason: C.reason.trim(), financial_action: C.paid ? C.action : 'no_refund' };
        if (C.paid && C.action !== 'no_refund') { body.refund_amount = parseFloat(C.amount); }
        if (C.theirs || C.ackServer) { body.acknowledge_other_leg = 1; }
        D.cancel(vm.club, C.f.id, body).then(function (r) {
            if (vm.cc !== C) { return; }
            if (!r || !r.success) {
                C.step = 'confirm'; C.sure = false;
                if (r && r.error === 'OTHER_LEG_ACKNOWLEDGEMENT_REQUIRED') { C.ackServer = true; C.theirs = true; C.step = 'see'; C.msg = r.message || 'The other half is someone else’s: tick to say you understand.'; }
                else if (r && r.error === 'BLOCKED') { C.step = 'see'; C.blocked = (r.blockers || ['It can’t be put back together.']).map(function (b) { return String(b).replace(/_/g, ' '); }); }
                else if (r && r.field) { C.err[r.field === 'refund_amount' ? 'amount' : r.field] = r.message || 'Check this'; }
                else { C.msg = (r && r.message) || 'The claim could not be cancelled. Nothing was changed.'; }
                ToastService.handledInline();
                return;
            }
            C.result = r;
            C.ref = r.cancellation_id || r.id || null;
            C.step = 'done';
        });
    };
    vm.ccPast = function () { vm.dlg = null; vm.cc = null; vm.go('changes'); };

    /* the phone's one sheet for aircraft, dates and times */
    vm.sheet = function () { vm.dlg = 'filters'; vm.menu = null; };
    vm.sheetClose = function () { vm.dlg = null; vm.menu = null; };
}

/* ═════════════ "Change a flight" — the form, and what it changes beside it, live ═════════════ */
app.controller('McFlightChangeController', McFlightChangeController);
McFlightChangeController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', '$window', 'McFlightsV2Data', 'McFlightWords', 'McClub', 'McRoles', 'McFmt',
    'TimeDisplayService', 'ToastService', 'BookoutService', 'CourseService', 'InstructorCharges', 'McPickLists', '$injector'];
function McFlightChangeController($scope, $state, $stateParams, $timeout, $q, $window, McFlightsV2Data, McFlightWords, McClub, McRoles, McFmt,
    TimeDisplayService, ToastService, BookoutService, CourseService, InstructorCharges, McPickLists, $injector) {
    var vm = this, D = McFlightsV2Data, W = McFlightWords, alive = true, previewTimer = null, seq = 0;
    var LABELS = { who: 'Student or member', ins: 'Instructor', pic: 'Pilot in command', put: 'Pilot under training', solo: 'Authorised solo', picus: 'PICUS', course: 'Course', tuition: 'Tuition',
        date: 'Date', off: 'Brakes off', tko: 'Take-off', ldg: 'Landing', on: 'Brakes on', tacho0: 'Tacho at the start', tacho1: 'Tacho at the end', from: 'From', to: 'To',
        fs: 'Full-stop landings', tng: 'Touch-and-gos', notes: 'Remarks', pay: 'Paid for by', why: 'Why it is not charged', vid: 'The voucher', vround: 'Rounded to the voucher' };
    var PAY = { member: 'The member', free: 'Nobody: a free flight', maint: 'Nobody: a maintenance flight', voucher: 'A voucher' };
    var OUTCOME = { amend: 'The invoice was changed to match.', invoice: 'A new invoice was sent for the difference.', waive: 'The money was left as it was.', credit: 'Their account was credited.', refund: 'The refund is on its way to their card.' };

    vm.fmt = McFmt;
    vm.W = W;
    vm.club = McClub.id('ops');
    vm.id = +$stateParams.pls_id || 0;
    vm.loading = true;
    vm.err = null;
    vm.step = 'form';            // form · saving · done
    vm.e = {};                   // field errors
    vm.settle = '';
    vm.sure = false;
    vm.pv = null;                // the server's preview
    vm.pvBusy = false;
    vm.clubMode = 'block_rounded';
    vm.people = [];              // the member picker's seed list
    vm.insList = [];
    vm.courses = [];
    vm.tuitions = [];
    vm.afList = [];
    vm.phone = $window.innerWidth <= 768;
    $scope.$on('$destroy', function () { alive = false; if (previewTimer) { $timeout.cancel(previewTimer); } });

    if (!vm.club || !vm.id) { vm.loading = false; vm.err = { icon: 'fa-plane', title: 'No flight to change', text: 'Open a flight in the list and choose “Change this flight”.', back: true }; return; }
    McRoles.load(vm.club);
    vm.memberSearch = McPickLists.memberSearch(vm.club);
    TimeDisplayService.loadClubMode(vm.club).then(function (m) { vm.clubMode = TimeDisplayService.getViewerOverride() || m || 'block_rounded'; });
    load();

    function load() {
        vm.loading = true;
        D.flight(vm.club, vm.id).then(function (r) {
            if (!alive) { return; }
            vm.loading = false;
            if (!r || !r.success) {
                vm.err = r && (r.error === 'FORBIDDEN' || r.error === 'NOT_A_MEMBER') ? { icon: 'fa-lock', title: 'Only the club’s office can change a flight', text: 'You can see every flight and book one in. Ask an admin or the Ops staff to put this one right.', back: true }
                    : r && r.error === 'NOT_FOUND' ? { icon: 'fa-plane', title: 'No flight to change', text: 'That flight is not one of this club’s, or it was merged into another record.', back: true }
                    : { icon: 'fa-exclamation-triangle', title: 'The flight could not be loaded', text: (r && r.message) || 'Try again in a moment.', retry: true, back: true };
                return;
            }
            vm.r = r;
            vm.f = r.flight || {};
            vm.f._crew = W.crew(vm.f);
            vm.booked = !!r.has_booking && !!(vm.f.crew && vm.f.crew.pilot);
            vm.cur = r.currency || 'GBP';
            start();
        });
    }
    vm.reload = load;
    function hhmm(t) { return t ? String(t).slice(0, 5) : ''; }
    // a sheet's time in UTC (12 Dec 2026): the read's <key>_utc (SheetClock: a sheet kept in club time is carried over), else the
    // kept value (an older backend)
    function utcOf(pls, k) { return Object.prototype.hasOwnProperty.call(pls, k + '_utc') ? pls[k + '_utc'] : pls[k]; }
    function start() {
        var r = vm.r, e = r.edit || {}, pls = (e.plane_log_sheets && e.plane_log_sheets[0]) || e.plane_log_sheet || {}, b = e.booking || {}, f = vm.f, c = f.crew || {};
        vm.pls = pls;
        vm.timesHow = pls.times_how || 'utc';
        var v = {
            who: String(e.student_user_id || b.user_id || pls.user_id || ''), ins: String(b.instructor_id || pls.instructor_id || ''),
            pic: String(pls.pic_id || ''), put: pls.put_id ? String(pls.put_id) : '', solo: +pls.authorised_solo === 1, picus: +pls.is_picus === 1,
            course: pls.course_id ? String(pls.course_id) : '', tuition: pls.tuition_id ? String(pls.tuition_id) : '',
            date: pls.flight_date_utc || pls.flight_date || f.date || '', off: hhmm(utcOf(pls, 'brakes_off')), tko: hhmm(utcOf(pls, 'takeoff_time')), ldg: hhmm(utcOf(pls, 'landing_time')), on: hhmm(utcOf(pls, 'brakes_on')),
            tacho0: pls.tacho_start == null ? '' : String(pls.tacho_start), tacho1: pls.tacho_end == null ? '' : String(pls.tacho_end),
            from: pls.from_airport_id ? String(pls.from_airport_id) : '', to: pls.to_airport_id ? String(pls.to_airport_id) : '',
            fs: +pls.full_stop_landings || 0, tng: +pls.touch_and_go || 0, notes: pls.flight_notes || '', pay: r.pay || 'member', why: r.free && r.free.reason || '',
            // "A voucher pays for it" (vouchers_customer, 20 Nov 2026): the voucher paying now, and whether its brakes on was rounded to it
            vid: r.voucher && r.voucher.id ? String(r.voucher.id) : '', vround: r.voucher ? !!r.voucher.rounded : true
        };
        vm.vReady = !!r.voucher_ready;
        // Q14 (owner, 21 Nov 2026): making a flight free, or charging a free flight after all, is for admins and super admins (the
        // server says so in `can.free`; an older backend sends none, and still refuses on save)
        vm.canFree = !r.can || r.can.free !== false;
        vm.freeWho = r.free_who || 'Only an admin or a super admin can make a flight free, or charge a free flight after all.';
        // owner, 9 Dec 2026: "Delete this flight" is drawn only for the club's super admins and ToAviate staff (the server says so)
        vm.canDelete = !!(r.can && r.can.delete);
        vm.vSuggest = r.voucher_suggest || null;
        vm.vNames = {};
        vm.vList = [r.voucher, r.voucher_suggest].filter(function (x) { return x && x.id; }).map(vItem);
        if (v.ins === '0') { v.ins = ''; }
        if (v.pic === '0') { v.pic = ''; }
        vm.v = v;
        vm.o = angular.copy(v);
        /* the names the pickers start with */
        var names = {};
        if (c.pilot) { names[c.pilot.id] = c.pilot.name; }
        if (c.instructor) { names[c.instructor.id] = c.instructor.name; }
        if (c.pic) { names[c.pic.id] = c.pic.name; }
        if (c.put) { names[c.put.id] = c.put.name; }
        if (e.user) { names[e.user.id] = ((e.user.first_name || '') + ' ' + (e.user.last_name || '')).trim(); }
        vm.names = names;
        vm.people = v.who ? McPickLists.people([{ v: v.who, name: names[v.who] || 'The member', sub: 'On this flight now' }]) : [];
        var ins = (e.available_instructors || []).map(function (i) { var n = ((i.first_name || '') + ' ' + (i.last_name || '')).trim(); names[i.id] = n; return { v: String(i.id), name: n, instructor: true }; });
        if (v.ins && !ins.some(function (i) { return i.v === v.ins; })) { ins.unshift({ v: v.ins, name: names[v.ins] || 'Instructor', instructor: true }); }
        vm.insList = McPickLists.people(ins);
        vm.afList = [];
        [f.from, f.to].forEach(function (a) { if (a && a.id && !vm.afList.some(function (x) { return x.v === String(a.id); })) { vm.afList.push({ v: String(a.id), t: a.code + ' ' + (a.name || ''), cs: a.code, s: a.name || '', ic: 'fa-map-marker-alt' }); } });
        vm.afNames = {};
        vm.afList.forEach(function (a) { vm.afNames[a.v] = a.t; });
        crewLists();
        if (vm.booked) {
            CourseService.GetCoursesByClubId(vm.club).then(function (d) {
                var list = (d && (d.items || d.courses)) || (angular.isArray(d) ? d : []);
                if (!alive || !angular.isArray(list)) { return; }
                vm.courses = list.map(function (x) { return { v: String(x.id), t: x.title, ic: 'fa-graduation-cap' }; });
                if (v.course && !vm.courses.some(function (x) { return x.v === v.course; })) { vm.courses.unshift({ v: v.course, t: e.tuition && e.tuition.course_id == v.course ? 'This flight’s course' : 'Course #' + v.course, ic: 'fa-graduation-cap' }); }
            });
            loadTuitions(v.course, true);
        }
        vm.history = historyOf(r);
        vm.problem = r.problem;
        vm.inv = f.invoice;
        vm.payments = (e.payments || []).filter(function (p) { return p && (p.status === 'succeeded' || p.status === 'paid'); });
        refresh();
    }
    function historyOf(r) {
        return (r.history || []).map(function (h) { var t = W.CHANGE[h.type] || ['fa-pen', 'Changed']; return [null, 'quiet', '<b>' + esc(t[1]) + '</b> by ' + esc(h.by && h.by.name || 'someone') + ', ' + McFmt.day(h.at) + (h.why ? ': “' + esc(h.why) + '”' : '')]; });
    }
    /* R2 (23 Nov 2026): the rental charge was corrected in its own card (<mc-flight-rental>). The money beside the form and the
       flight's history are read again; whatever is being changed in the form itself is left exactly as it is. */
    vm.rentalDone = function () {
        D.flight(vm.club, vm.id).then(function (r) {
            if (!alive || !r || !r.success) { return; }
            vm.r.rental = r.rental;
            if (r.flight) { vm.f.invoices = r.flight.invoices; vm.f.invoice = r.flight.invoice; vm.inv = r.flight.invoice; }
            vm.history = historyOf(r);
            if (vm.ch && vm.ch.length) { vm.changed(); }
        });
    };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function loadTuitions(course, first) {
        vm.tuitions = [];
        if (!course) { return; }
        var e = vm.r.edit || {};
        InstructorCharges.GetByCourseId(course).then(function (d) {
            var list = (d && (d.items || d.instructor_charges)) || (angular.isArray(d) ? d : []);
            if (!alive || !angular.isArray(list)) { list = []; }
            vm.tuitions = list.map(function (t) { return { v: String(t.id), t: t.title, s: t.price != null ? McFmt.money(t.price) + (t.charge_type === 'session' ? ' a session' : ' an hour') + (t.any_course ? ' · every course' : '') : '', ic: 'fa-chalkboard-teacher' }; });   // 23 Nov: a session price is not "an hour"; the club's own types are offered on every course
            if (first && vm.v.tuition && !vm.tuitions.some(function (t) { return t.v === vm.v.tuition; })) { vm.tuitions.unshift({ v: vm.v.tuition, t: e.tuition ? e.tuition.title : 'Tuition #' + vm.v.tuition, ic: 'fa-chalkboard-teacher' }); }
            if (!first && vm.tuitions.length && !vm.v.tuition) { vm.v.tuition = vm.tuitions[0].v; refresh(); }
        });
    }
    function crewLists() {
        var v = vm.v, n = vm.names;
        vm.picList = McPickLists.people([v.who ? { v: v.who, name: n[v.who] || 'The member', sub: 'Student' } : null, v.ins ? { v: v.ins, name: n[v.ins] || 'Instructor', sub: 'Instructor', instructor: true } : null].filter(Boolean));
        vm.putList = McPickLists.people(v.who ? [{ v: v.who, name: n[v.who] || 'The member', sub: 'Student' }] : []);
    }

    /* ─────────── what changed ─────────── */
    function say(k, x) {
        if (k === 'who' || k === 'ins' || k === 'pic' || k === 'put') { return x ? vm.names[x] || 'Someone' : 'Nobody'; }
        if (k === 'solo' || k === 'picus') { return x ? 'Yes' : 'No'; }
        if (k === 'pay') { return PAY[x] || 'The member'; }
        if (k === 'vid') { return x ? (vm.vNames[x] || 'Voucher #' + x) : 'None'; }
        if (k === 'vround') { return x ? 'Yes' : 'No'; }
        if (k === 'from' || k === 'to') { return x ? vm.afNames[x] || 'Airfield #' + x : 'Unknown'; }
        if (k === 'course') { var c = vm.courses.filter(function (y) { return y.v === x; })[0]; return x ? (c ? c.t : 'Course #' + x) : 'None'; }
        if (k === 'tuition') { var t = vm.tuitions.filter(function (y) { return y.v === x; })[0]; return x ? (t ? t.t : 'Tuition #' + x) : 'None'; }
        if (k === 'date') { return x ? McFmt.dayLong(x) : 'None'; }
        return x === '' || x == null ? 'None' : String(x);
    }
    function changes() {
        return Object.keys(LABELS).filter(function (k) { return k !== 'why' && !((k === 'vround' || k === 'vid') && vm.v.pay !== 'voucher') && String(vm.v[k]) !== String(vm.o[k]); }).map(function (k) { return [LABELS[k], say(k, vm.o[k]), say(k, vm.v[k]), k]; });
    }
    function okTime(t) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(t || ''); }
    function timeErrors(v) {
        var e = {}, order = ['off', 'tko', 'ldg', 'on'];
        order.forEach(function (k) { if (v[k] && !okTime(v[k])) { e[k] = 'A time like 10:50'; } });
        for (var i = 1; i < order.length; i++) {
            var a = order[i - 1], b = order[i];
            if (v[a] && v[b] && !e[a] && !e[b] && W.sec(v[b]) < W.sec(v[a])) { e[b] = LABELS[b] + ' can’t be before ' + LABELS[a].toLowerCase(); }
        }
        if (v.tacho0 !== '' && v.tacho1 !== '' && parseFloat(v.tacho1) < parseFloat(v.tacho0)) { e.tacho1 = 'The end can’t be less than the start'; }
        return e;
    }
    function body() {
        var v = vm.v, o = vm.o, bc = {}, pc = {};
        function diff(k) { return String(v[k]) !== String(o[k]); }
        if (vm.booked) {
            if (diff('who')) { bc.user_id = +v.who || null; pc.user_id = +v.who || null; }
            if (diff('ins')) { bc.instructor_id = +v.ins || null; pc.instructor_id = +v.ins || null; }
            if (diff('pic')) { pc.pic_id = +v.pic || null; }
            if (diff('put')) { pc.put_id = +v.put || null; }
            if (diff('solo')) { pc.authorised_solo = v.solo ? 1 : 0; }
            if (diff('picus')) { pc.is_picus = v.picus ? 1 : 0; }
            if (diff('course')) { pc.course_id = +v.course || null; }
            if (diff('tuition')) { pc.tuition_id = +v.tuition || null; }
            if (diff('fs')) { pc.full_stop_landings = +v.fs || 0; }
            if (diff('tng')) { pc.touch_and_go = +v.tng || 0; }
            if (diff('notes')) { pc.flight_notes = v.notes; }
        }
        if (diff('date')) { pc.flight_date = v.date; }
        [['off', 'brakes_off'], ['tko', 'takeoff_time'], ['ldg', 'landing_time'], ['on', 'brakes_on']].forEach(function (k) { if (diff(k[0])) { pc[k[1]] = v[k[0]]; } });
        if (diff('tacho0')) { pc.tacho_start = v.tacho0 === '' ? null : parseFloat(v.tacho0); }
        if (diff('tacho1')) { pc.tacho_end = v.tacho1 === '' ? null : parseFloat(v.tacho1); }
        if (diff('from')) { pc.from_airport_id = +v.from || null; }
        if (diff('to')) { pc.to_airport_id = +v.to || null; }
        // the times and the day on this page are UTC (12 Dec 2026, as1): the server stores them so, carries a club-time sheet's other
        // times over, and moves the booking in club time
        var out = { booking_changes: bc, pls_changes: pc, times_utc: true };
        if (vm.booked) { out.pay = v.pay; if (v.pay === 'free' || v.pay === 'maint') { out.why = (v.why || '').trim(); } }
        if (vm.booked && v.pay === 'voucher') { if (+v.vid) { out.voucher_id = +v.vid; } out.voucher_round = v.vround !== false; }
        return out;
    }

    /* everything a change touches: the table, the errors, the live preview (debounced, latest wins) */
    function refresh(now) {
        vm.ch = changes();
        vm.te = timeErrors(vm.v);
        vm.bad = Object.keys(vm.te).length > 0;
        vm.free = vm.v.pay === 'free' || vm.v.pay === 'maint';
        vm.vpay = vm.v.pay === 'voucher';
        vm.swap = vm.booked && String(vm.v.who) !== String(vm.o.who);
        vm.shown = W.tv({ off: vm.v.off, tko: vm.v.tko, ldg: vm.v.ldg, on: vm.v.on }, vm.clubMode);
        vm.M = W.MODES[vm.clubMode] || W.MODES.block_rounded;
        vm.mxAir = vm.v.tko && vm.v.ldg ? W.mins(Math.max(0, (W.sec(vm.v.ldg) - W.sec(vm.v.tko)) / 60)) : '—';
        vm.mxAirFrom = String(vm.v.tko) !== String(vm.o.tko) || String(vm.v.ldg) !== String(vm.o.ldg) || !vm.f.recording ? 'from the take-off and landing times' : 'from the recording · final';
        crewLists();
        if (previewTimer) { $timeout.cancel(previewTimer); }
        if (!vm.ch.length || vm.bad) { vm.pv = null; vm.pvBusy = false; vm.pvErr = null; return; }
        vm.pvBusy = true;
        previewTimer = $timeout(preview, now ? 0 : 300);
    }
    vm.changed = function () { vm.sure = false; vm.e = {}; vm.saveErr = null; refresh(); };
    // "Is this local time? Yes, change it to UTC" can move the day past midnight (<ta-time utc-day>): the day is part of the change
    $scope.$watch(function () { return vm.v && vm.v.date; }, function (n, o) { if (vm.v && vm.o && n !== o) { vm.changed(); } });
    function preview() {
        var n = ++seq;
        D.preview(vm.club, vm.id, body()).then(function (r) {
            if (!alive || n !== seq) { return; }
            vm.pvBusy = false;
            if (!r || r.success === false) {
                vm.pv = null; vm.pvVoucher = null; vm.pkg = null; vm.pvErr = (r && r.message) || 'What this changes could not be worked out.';
                if (r && r.field === 'voucher_id') { vm.e = angular.extend({}, vm.e, { voucher_id: r.message }); }   // a voucher refused (BOOKED_ELSEWHERE, USED …): said on its field
                return;
            }
            vm.pvVoucher = r.voucher || null;   // vouchers_customer: the voucher that will pay + what rounding does
            vm.pvErr = null;
            vm.pv = r;
            var fi = r.financial_impact || {};
            var bl = fi.billing || null, units = function (x) { return x && x.units != null && !isNaN(parseFloat(x.units)) ? McFmt.hm(parseFloat(x.units)) : null; };
            vm.money = { has: !!fi.has_impact, now: +fi.original_total || 0, after: +fi.new_total || 0, diff: Math.round((+fi.difference || 0) * 100) / 100,
                charged: bl && units(bl.after) ? { a: units(bl.before), b: units(bl.after) } : null };
            vm.opts = (r.money_options || []).map(optOf);
            if (vm.settle && !(r.money_options || []).some(function (k) { return k === vm.settle; })) { vm.settle = ''; }
            vm.warnings = (r.warnings || []).map(function (x) { return typeof x === 'string' ? x : x && x.message || ''; }).filter(Boolean);
            vm.wouldCost = r.would_cost;
            vm.pkg = pkgWords(r.package_use);   // Q36 (21 Nov 2026): back to the member, their package is used first
        });
    }
    /* the server's `package_use` {hours, units, all, packages [{title, hours}]} in words, or null (no package pays any of it) */
    function pkgWords(u) {
        if (!u || !(+u.hours > 0)) { return null; }
        var list = angular.isArray(u.packages) ? u.packages : [], first = String(vm.names[vm.v.who] || 'their').split(' ')[0];
        var rest = Math.max(0, (+u.units || 0) - (+u.hours || 0));
        return {
            t: 'Uses ' + McFmt.hm(+u.hours) + ' of ' + (first === 'their' ? 'their' : first + '’s') + ' package' + (list.length > 1 ? 's' : ''),
            which: list.map(function (p) { return p.title + (list.length > 1 ? ' ' + McFmt.hm(+p.hours) : ''); }).join(', '),
            s: u.all || rest < 0.0001 ? 'Nothing is charged for the time flown; landings still are.' : 'The other ' + McFmt.hm(rest) + ' is charged at the standard prices.'
        };
    }
    function optOf(k) {
        var m = vm.money || { diff: 0, after: 0, now: 0 }, amt = McFmt.money(Math.abs(m.diff)), no = vm.inv ? vm.inv.number : 'The invoice', first = String(vm.names[vm.o.who] || 'their').split(' ')[0];
        if (vm.swap) {
            if (k === 'credit') { return [k, 'Credit ' + first + '’s account', McFmt.money(m.now) + ' goes back to their club account', 'fa-piggy-bank']; }
            if (k === 'refund') { return [k, 'Refund their card', McFmt.money(m.now) + ' goes back to the card they paid with', 'fa-credit-card']; }
            if (k === 'amend') { return [k, 'Move the invoice to ' + String(vm.names[vm.v.who] || 'them').split(' ')[0], no + ' is put right for nothing paid yet', 'fa-file-invoice']; }
        }
        if (k === 'amend') { return [k, 'Change the invoice', no + ' becomes ' + McFmt.money(m.after) + ' before it is paid', 'fa-file-invoice']; }
        if (k === 'invoice') { return [k, 'Send a new invoice for ' + amt, 'They pay it like any other invoice', 'fa-file-invoice']; }
        if (k === 'credit') { return [k, 'Credit their account with ' + amt, 'It comes off their next invoice', 'fa-piggy-bank']; }
        if (k === 'refund') { return [k, 'Refund ' + amt + ' to their card', 'Back to the card they paid with', 'fa-credit-card']; }
        return [k, m.diff > 0 ? 'Leave it uncharged' : 'Leave it', m.diff > 0 ? 'The flight is corrected; the money is not asked for' : 'The flight is corrected; nothing is paid back', 'fa-hand-holding-heart'];
    }

    /* ─────────── the form's own moves ─────────── */
    vm.whoPicked = function () { if (vm.v.ins) { vm.v.put = vm.v.who; } else { vm.v.pic = vm.v.who; } vm.settle = ''; vm.changed(); };
    vm.insPicked = function () {
        var v = vm.v;
        if (!v.ins) { v.solo = false; v.picus = false; v.course = ''; v.tuition = ''; v.pic = v.who; v.put = ''; vm.tuitions = []; }
        else { v.pic = v.ins; v.put = v.who; }
        vm.changed();
    };
    vm.coursePicked = function () { vm.v.tuition = ''; loadTuitions(vm.v.course, false); vm.changed(); };
    vm.soloSet = function () { if (vm.v.solo) { vm.v.pic = vm.v.who; } vm.changed(); };
    vm.stepN = function (k, n) { var v = vm.v; v[k] = Math.max(0, Math.min(k === 'tng' ? 40 : 30, (+v[k] || 0) + n)); vm.changed(); };
    /* Q14: a choice this person may not make (into free, or out of free) is drawn locked, with who can */
    vm.payLocked = function (p) { var was = (vm.o || {}).pay; return !vm.canFree && p !== was && (p === 'free' || was === 'free'); };
    vm.setPay = function (p) {
        if (vm.payLocked(p)) { return; }
        vm.v.pay = p; if (p === 'member') { vm.v.why = ''; }
        if (p === 'voucher' && !vm.v.vid && vm.vSuggest && vm.vSuggest.id) { vm.v.vid = String(vm.vSuggest.id); }   // the booking's own voucher first
        vm.settle = ''; vm.changed();
    };
    /* "A voucher pays for it" (vouchers_customer): choose the voucher (the office's list, vouchers_office), round to it or keep */
    function vItem(x) {
        var who = (x.who && (x.who.name || x.who)) || '', title = (x.flight && x.flight.title) || x.title || '';
        var it = { v: String(x.id), t: (x.code_display || x.code || 'Voucher') + (who ? ' · ' + who : ''), s: title + (x.status && x.status.label ? ' · ' + x.status.label : (x.minutes ? ' · ' + x.minutes + ' minutes' : '')), ic: 'fa-gift' };
        if (vm.vNames) { vm.vNames[it.v] = it.t; }
        return it;
    }
    vm.findVoucher = function (q) {
        if (!$injector.has('VchData')) { return $q.when({ items: [] }); }
        return $injector.get('VchData').list(vm.club, { q: q, filter: 'all', per_page: 25 }).then(function (d) {
            var rows = (d && d.success !== false && (d.vouchers || d.items || d.rows)) || [];
            return { items: rows.map(vItem) };
        });
    };
    vm.vPicked = function () { delete vm.e.voucher_id; vm.changed(); };
    vm.setRound = function (on) { if (vm.v.vround === !!on) { return; } vm.v.vround = !!on; vm.changed(); };
    vm.vWords = function () {
        var x = vm.pvVoucher; if (!x) { return null; }
        var diff = +x.diff || 0, by = Math.abs(diff) + ' minute' + (Math.abs(diff) === 1 ? '' : 's');
        return { len: +x.minutes || 0, flown: +x.flown_minutes || 0, by: by, over: diff > 0, can: !!x.can_round, exact: !!x.exact, far: !!x.far || x.why_not === 'far', landing: x.why_not === 'landing_after',
            off: String(x.brakes_off || '').slice(0, 5), onFlown: String(x.brakes_on_flown || '').slice(0, 5), onRec: String(x.brakes_on_recorded || '').slice(0, 5) };
    };
    vm.setSettle = function (k) { vm.settle = k; vm.e = {}; };
    vm.findAf = function (q) {
        q = String(q || '').trim();
        var p = q.length < 5 ? BookoutService.GetAirfieldsByCode(q.toUpperCase()) : BookoutService.GetAirfields(q.replace(/\s/g, '_'));
        return p.then(function (d) {
            var items = ((d && d.airfields) || []).slice(0, 25).map(function (a) { var it = { v: String(a.id), t: (a.code ? a.code + ' ' : '') + (a.title || ''), cs: a.code || '', s: a.title || '', ic: 'fa-map-marker-alt' }; vm.afNames[it.v] = it.t; return it; });
            return { items: items };
        });
    };
    vm.afPicked = function () { vm.changed(); };
    vm.memberFound = function (q) { return vm.memberSearch(q).then(function (res) { (res.items || []).forEach(function (it) { vm.names[it.v] = it.t; }); return res; }); };
    vm.saveHint = function () {
        if (vm.step === 'saving') { return 'Saving…'; }
        if (!vm.ch || !vm.ch.length) { return 'Nothing changed yet'; }
        if (vm.bad) { return 'Put the times in order first'; }
        var s = McFmt.plural(vm.ch.length, 'change'), m = vm.money, first = String(vm.names[vm.o.who] || '').split(' ')[0];
        if (m && m.has && Math.abs(m.diff) > 0.004 && first) { return s + ' · ' + first + (m.diff > 0 ? ' owes ' : ' is owed ') + McFmt.money(Math.abs(m.diff)); }
        if (vm.swap) { return s + ' · moves to ' + String(vm.names[vm.v.who] || '').split(' ')[0]; }
        return s;
    };
    vm.canSave = function () { return vm.ch && vm.ch.length && !vm.bad && vm.step !== 'saving' && !vm.pvBusy; };
    vm.save = function () {
        if (!vm.canSave()) { return; }
        var v = vm.v;
        if (vm.booked && v.pay === 'free' && vm.o.pay !== 'free' && !(v.why || '').trim()) { vm.e = { why: 'Say why this flight is not charged' }; ToastService.warning('Say why this flight is not charged'); return; }
        if (vm.booked && v.pay === 'voucher' && !+v.vid) { vm.e = { voucher_id: 'Choose the voucher that pays for it' }; ToastService.warning('Choose the voucher that pays for it'); return; }
        if (vm.opts && vm.opts.length && !vm.settle) { vm.e = { settle: 'Choose what happens to the money' }; ToastService.warning('Choose what happens to the money'); return; }
        if (vm.swap && !vm.sure) { vm.sure = true; return; }
        vm.step = 'saving';
        var b = body();
        if (vm.opts && vm.opts.length) { b.settle = vm.settle; }
        var rows = vm.ch.slice();
        D.apply(vm.club, vm.id, b).then(function (r) {
            if (!alive) { return; }
            if (!r || !r.success) {
                vm.step = 'form'; vm.sure = false;
                if (r && r.error === 'VALIDATION_ERROR' && r.field === 'settle') { vm.e = { settle: r.message || 'Choose what happens to the money' }; preview(); }
                else if (r && r.field && (r.error === 'VALIDATION_ERROR' || r.field === 'voucher_id')) { vm.e = {}; vm.e[r.field] = r.message || 'Check this'; }   // voucher_id: BOOKED_ELSEWHERE, USED … (vouchers_customer)
                else if (r && r.error === 'NO_CHANGES') { vm.saveErr = vm.vpay && vm.v.vround ? 'Nothing has changed: rounded to the voucher, the flight already reads like this. Choose “Keep it as flown” to record the new time.' : 'Nothing has changed: the flight already reads like this.'; }
                else { vm.saveErr = (r && r.message) || 'The change could not be saved. Nothing was changed.'; }
                ToastService.handledInline();
                return;
            }
            vm.result = { rows: rows, ref: r.edit_id || null, money: r.settle ? OUTCOME[r.settle] || '' : '', fixed: !!vm.problem,
                voucher: r.voucher ? (r.voucher.rounded ? 'The voucher paid for it: brakes on was rounded to its length, and it is marked flown with its certificate made.' : 'The voucher paid for it: it is marked flown and its certificate is made.')
                    : r.voucher_released ? 'The voucher no longer pays for it: it is unused again, and its certificate is gone.' : '',
                pkg: r.package_hours_used && +r.package_hours_used.hours > 0 ? 'Their package paid ' + McFmt.hm(+r.package_hours_used.hours) + ' of the flight'
                    + (+r.package_hours_used.short > 0.0001 ? '; the other ' + McFmt.hm(+r.package_hours_used.short) + ' was charged at the standard prices.' : '.') : '' };
            vm.step = 'done';
            ToastService.success(vm.problem ? 'Fixed' : 'Flight changed');
            $window.scrollTo(0, 0);
        });
    };
    vm.again = function () { vm.step = 'form'; vm.settle = ''; vm.sure = false; load(); };
    vm.back = function () { $state.go('dashboard.v2.mc_flights', { open: vm.id, day: vm.v ? vm.v.date : null }); };
    vm.list = function () { $state.go('dashboard.v2.mc_flights', {}); };
    vm.replay = function () { $state.go('dashboard.flight_replay', { flight_id: vm.id }); };

    /* ─────────── Delete this flight (owner, 9 Dec 2026: the club's super admins and ToAviate staff) ───────────
       A dialog (views/v2/mc_flights/_delete.html): what deleting does, said by the server (POST …/delete_preview) → the money
       when something was paid (required), the other member's half (a tick), the reason, the declaration → the runway → back to
       the list. A flight that can't be deleted shows only the reasons. Every refusal is said in the dialog. */
    var DEL_STEPS = ['Undoing the claim and its charge', 'Removing the record', 'Putting the aircraft’s logbooks right'];
    var DEL_OPTS = {
        credit_account: ['fa-piggy-bank', 'Credit {f}’s account', 'It comes off their next invoice'],
        stripe_refund: ['fa-credit-card', 'Refund their card', 'Back to the card they paid with'],
        no_refund: ['fa-ban', 'Keep the money', 'The invoice is marked refunded, and nothing is given back']
    };
    var delTimers = [];
    vm.DEL_STEPS = DEL_STEPS;
    vm.del = null;
    function delStopTimers() { delTimers.forEach(function (t) { $timeout.cancel(t); }); delTimers = []; }
    $scope.$on('$destroy', delStopTimers);
    vm.delOpen = function () {
        var X = vm.del = { step: 'load', reason: '', ok: false, ack: false, act: '', amount: '', err: {}, msg: null, run: 0 };
        D.deletePreview(vm.club, vm.id).then(function (p) {
            if (!alive || vm.del !== X) { return; }
            if (!p || p.success === false) {
                X.step = 'error';
                X.msg = p && (p.error === 'FORBIDDEN' || p.error === 'NOT_A_MEMBER') ? 'Only a club super admin can delete a flight.' : (p && p.message) || 'What deleting it would do could not be worked out. Nothing was changed.';
                ToastService.handledInline();
                return;
            }
            delTake(X, p);
            X.step = 'ask';
        });
    };
    function delTake(X, p) {
        var m = p.money || {}, pilot = p.pilot && p.pilot.name ? p.pilot.name : '', first = pilot ? pilot.split(' ')[0] : 'the member';
        X.p = p;
        X.fx = (p.effects || []).map(function (e) { return [e.icon || null, e.tone || 'quiet', esc(e.text)]; });
        X.warn = (p.warnings || []).filter(Boolean);
        X.blocked = (p.blockers || []).map(function (b) { return b && b.text ? b.text : String(b); });
        X.paid = Math.round((+m.paid || 0) * 100) / 100;
        X.card = !!m.card;
        X.refundable = +m.refundable || 0;
        X.opts = ['credit_account', 'stripe_refund', 'no_refund'].filter(function (k) { return (m.options || []).indexOf(k) > -1; }).map(function (k) {
            var o = DEL_OPTS[k]; return { k: k, ic: o[0], t: o[1].replace('{f}', first), s: o[2] };
        });
        if (X.act && !X.opts.some(function (o) { return o.k === X.act; })) { X.act = ''; }
        if (X.paid > 0 && X.amount === '') { X.amount = X.paid.toFixed(2); }
        X.ackNeeded = !!p.needs_ack;
        X.other = p.other || 'another member';
        var f = p.flight || {}, t = f.times || {};
        X.sub = [f.registration, f.date ? McFmt.day(f.date) : '', W.hm(t.off || t.tko) + ' → ' + W.hm(t.on || t.ldg), pilot].filter(Boolean).join(' · ');
    }
    vm.delCap = function () { var X = vm.del; return X && X.act === 'stripe_refund' && X.refundable ? X.refundable : (X ? X.paid : 0); };
    vm.delAct = function (k) { var X = vm.del; X.act = k; delete X.err.act; delete X.err.amount; if (k !== 'no_refund' && !(parseFloat(X.amount) > 0)) { X.amount = vm.delCap().toFixed(2); } };
    function delAmountError() {
        var X = vm.del;
        if (!(X.paid > 0) || !X.act || X.act === 'no_refund') { return null; }
        var a = parseFloat(X.amount);
        if (!(a >= 0) || !/^\s*\d+(\.\d{1,2})?\s*$/.test(String(X.amount))) { return 'An amount in pounds, like 40.00'; }
        if (a === 0) { return 'For nothing back, choose “Keep the money”'; }
        if (a > vm.delCap() + 0.004) { return 'No more than ' + McFmt.money(vm.delCap()) + ', what was paid'; }
        return null;
    }
    /* the red button stays off until the form is complete */
    vm.delReady = function () {
        var X = vm.del;
        if (!X || X.step !== 'ask' || (X.blocked && X.blocked.length)) { return false; }
        if (!String(X.reason || '').trim() || String(X.reason).length > 500 || !X.ok) { return false; }
        if (X.paid > 0 && (!X.act || delAmountError())) { return false; }
        return !X.ackNeeded || X.ack;
    };
    vm.delAmountError = function () { return vm.del ? delAmountError() : null; };
    vm.delClose = function () {
        if (!vm.del || vm.del.step === 'busy') { return; }
        delStopTimers();
        vm.del = null;
        $timeout(function () { var b = $window.document.getElementById('fl-del-open'); if (b) { b.focus(); } }, 0);
    };
    vm.delGo = function () {
        var X = vm.del;
        if (!X || X.step !== 'ask') { return; }
        X.err = {}; X.msg = null;
        if (!String(X.reason || '').trim()) { X.err.reason = 'Say why it is being deleted, for the record'; }
        if (!X.ok) { X.err.ok = 'Tick to say you understand'; }
        if (X.paid > 0 && !X.act) { X.err.act = 'Choose what happens to the money'; }
        var ae = delAmountError(); if (ae) { X.err.amount = ae; }
        if (X.ackNeeded && !X.ack) { X.err.ack = 'Tick to say their claim is released too'; }
        if (Object.keys(X.err).length || !vm.delReady()) { return; }
        var body = { reason: String(X.reason).trim(), understood: true };
        if (X.paid > 0) { body.financial_action = X.act; if (X.act !== 'no_refund') { body.refund_amount = parseFloat(X.amount); } }
        if (X.ackNeeded && X.ack) { body.acknowledge_other_leg = 1; }
        X.step = 'busy'; X.run = 0;
        delStopTimers();
        delTimers.push($timeout(function () { X.run = 1; }, 900), $timeout(function () { X.run = 2; }, 1800));
        var day = X.p && X.p.flight ? X.p.flight.date : null;
        D.deleteFlight(vm.club, vm.id, body).then(function (r) {
            delStopTimers();
            if (!alive || vm.del !== X) { return; }
            if (r && r.success) {
                vm.del = null;
                ToastService.success('Flight deleted', r.money || '');
                $state.go('dashboard.v2.mc_flights', { day: day || null, open: null });
                return;
            }
            ToastService.handledInline();
            X.step = 'ask';
            var e = r && r.error;
            if (e === 'OTHER_LEG_ACKNOWLEDGEMENT_REQUIRED') { X.ackNeeded = true; X.other = r.other || X.other; X.ack = false; X.err.ack = r.message || 'Tick to say their claim is released too'; }
            else if (e === 'BLOCKED') { X.blocked = (r.blockers || []).map(function (b) { return b && b.text ? b.text : String(b); }); if (!X.blocked.length) { X.blocked = [r.message || 'It can’t be deleted yet.']; } }
            else if (e === 'VALIDATION_ERROR' && r.field) { var k = { reason: 'reason', understood: 'ok', financial_action: 'act', refund_amount: 'amount' }[r.field] || 'msg'; if (k === 'msg') { X.msg = r.message; } else { X.err[k] = r.message || 'Check this'; } }
            else if (e === 'PARTLY_DONE') { X.step = 'error'; X.retry = true; X.msg = r.message; }
            else if (e === 'NOT_FOUND') { X.step = 'error'; X.msg = 'That flight is no longer one of this club’s: someone else may have deleted or merged it.'; }
            else { X.msg = (r && r.message) || 'The flight could not be deleted. Nothing was changed.'; }
        });
    };
    vm.delRetry = function () { vm.del = null; vm.delOpen(); };
}

/* ═════════════ fl-file="vm.addFile(files)" — a file chosen (the input inside) or dropped on the element ═════════════ */
app.directive('flFile', FlFileDirective);
FlFileDirective.$inject = [];
function FlFileDirective() {
    return {
        restrict: 'A',
        link: function (scope, el, attrs) {
            function give(files) { if (files && files.length) { scope.$apply(function () { scope.$eval(attrs.flFile, { files: files }); }); } }
            var input = el[0].querySelector('input[type="file"]');
            if (input) { input.addEventListener('change', function () { give(input.files); input.value = ''; }); }
            el.on('dragover', function (ev) { ev.preventDefault(); el.addClass('ta-drop--over'); });
            el.on('dragleave', function () { el.removeClass('ta-drop--over'); });
            el.on('drop', function (ev) { ev.preventDefault(); el.removeClass('ta-drop--over'); var dt = ev.dataTransfer || (ev.originalEvent && ev.originalEvent.dataTransfer); give(dt && dt.files); });
        }
    };
}
