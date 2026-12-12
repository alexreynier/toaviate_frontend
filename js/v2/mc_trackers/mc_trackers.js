/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Trackers (Ops) · package `trackers_tv_docs` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/trackers.html + trackers-world.js (TW.state) + trackers-ui.js, STAGE v2 "now" ONLY (owner,
   18 Nov: "Step 1 (aka v2) is only the view / stats / contact ToAviate if an error"): one page, no tabs, no money. A club sees
   its trackers (one row per aircraft, ONE status each, the figures behind it) and tells ToAviate when something is wrong.
   ToAviate staff also see the "ToAviate staff only" strip, the Support · trackers card and fit / move / take out (one dialog,
   a dry run first). The v2.1 pages (shop, orders, returns, paying, Activity) are hidden: their ten classic states map here.
   Contract: mockups/v2-build/manage-club/trackers_tv_docs-be.md §1 — every call is /api/v1/manage_club/v2/trackers/{club}/…
   Report: mockups/v2-build/manage-club/trackers_tv_docs-fe.md.

     • dashboard.v2.mc_trackers            /manage_club/trackers?tracker&id&club   (v1 dashboard.manage_club.trackers + 9 more)
         ?tracker=32 opens that row (a "Needs you" item from the home page); ?club= lets ToAviate staff open another club
     • dashboard.super_admin.tracker_support   /super_admin/tracker_support?status&q&id   (ToAviate staff: every club's messages)
   Views views/v2/mc_trackers/ · styles css/v2/mc-trackers.css (prefix mtk-; the mockup's trk- is the classic css/trackers.css).
   No native <select>, alert, confirm or prompt: pickers are <mc-pick> / <mc-ac-pick>, the day <ta-date-picker>, the time <ta-time>.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_trackers', {
            url: '/manage_club/trackers?tracker&id&club',
            templateUrl: 'views/v2/mc_trackers/trackers.html',
            controller: 'McTrackersController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops', mcOpen: ['accounting'] }
        })
        .state('dashboard.super_admin.tracker_support', {
            url: '/tracker_support?status&q&id',
            templateUrl: 'views/v2/mc_trackers/support.html',
            controller: 'McTrackerSupportController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { v2Design: true }
        });
    // the club's ten classic tracker pages: the list, Activity, one unit, and the v2.1 sales pages (hidden until v2.1, decided)
    ['trackers', 'trackers_activity', 'trackers_unit_detail', 'trackers_shop', 'trackers_orders', 'trackers_order_detail',
        'trackers_billing', 'trackers_dd_confirm', 'trackers_returns', 'trackers_return_detail'].forEach(function (s) {
        DesignRoutesProvider.map('dashboard.manage_club.' + s, 'dashboard.v2.mc_trackers');
    });
}]);

/* ═════════════ McTrkData — the package's calls (every one resolves: the body, or { success: false, error, message }) ═════════════ */
app.factory('McTrkData', McTrkData);
McTrkData.$inject = ['$http'];
function McTrkData($http) {
    function base(club) { return '/api/v1/manage_club/v2/trackers/' + (+club || 0); }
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
    return {
        health: function (club) { return $http.get(base(club) + '/health').then(ok, bad); },
        tell: function (club, body) { return $http.post(base(club) + '/messages', body).then(ok, bad); },
        close: function (club, id, line) { return $http.put(base(club) + '/messages/' + (+id || 0) + '/close', { line: line || '' }).then(ok, bad); },
        support: function (club, p) { return $http.get(base(club) + '/support' + qs(p)).then(ok, bad); },
        move: function (club, body) { return $http.post(base(club) + '/move', body).then(ok, bad); }
    };
}

/* ═════════════ McTrkModel — the mockup's words and helpers (trackers-ui.js), on the API's shapes ═════════════ */
app.factory('McTrkModel', McTrkModel);
McTrkModel.$inject = ['McFmt'];
function McTrkModel(McFmt) {
    /* "Tell ToAviate": what it is about (TELL) — five large choices, the words the dialog and the rows use */
    var TELL = {
        quiet: { ic: 'fa-volume-mute', t: 'It has gone quiet', s: 'The aircraft is flying and nothing is arriving from the tracker.', need: 't', ph: 'For example: nothing since Saturday, and it has flown every day' },
        battery: { ic: 'fa-battery-quarter', t: 'The battery', s: 'It is low, it is not charging, or the tracker keeps switching itself off.', need: 't', ph: 'What you have seen, and since when' },
        where: { ic: 'fa-exchange-alt', t: 'It is in the wrong aircraft, or we have moved it', s: 'ToAviate sets which aircraft a tracker is in. Say where it is now.', need: 't', ph: 'For example: our engineer moved it on Tuesday at about 5pm' },
        'new': { ic: 'fa-plane', t: 'We have an aircraft that needs one', s: 'A new aircraft, or one that has never had a tracker.', need: 'a', ph: 'Anything ToAviate should know about the aircraft' },
        other: { ic: 'fa-comment-dots', t: 'Something else', s: 'Anything about a tracker that is not in this list.', need: '', ph: 'What would you like ToAviate to know or do?' }
    };
    var TELL_ORDER = ['quiet', 'battery', 'where', 'new', 'other'];
    /* where a recorded flight stands */
    var FST = { 'in': ['good', 'Booked in', 'fa-check'], claimed: ['good', 'Claimed', 'fa-check'], waiting: ['info', 'In Claim a Flight', 'fa-hand-paper'], 'float': ['warn', 'No aircraft yet', 'fa-question-circle'] };
    /* the list's chips (v2: no "Sent back") */
    var FILTERS = [['all', 'All'], ['needs', 'Needs you'], ['told', 'Told ToAviate'], ['ok', 'Recording'], ['none', 'No tracker'], ['off', 'Not in an aircraft']];
    var NONE = { k: 'none', tone: 'none', grp: 'none', label: 'No tracker', ic: 'fa-plane-slash' };

    var m = {
        TELL: TELL, FILTERS: FILTERS, NONE: NONE,
        lower: lower, first: first, mins: mins, ago: ago, when: when, dayOf: dayOf, hm: hm, kindOf: kindOf, kinds: kinds,
        aircraftNeed: aircraftNeed, about: about, flight: flight, bars: bars, battSeq: battSeq, tone: tone, pill: pill
    };
    return m;

    function lower(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
    function first(n) { return String(n || '').split(' ')[0]; }
    /* minutes from a to b ('Y-m-d H:i[:s]', club wall-clock time) */
    function mins(a, b) { var x = McFmt.pd(a), y = McFmt.pd(b); return x && y ? Math.round((y - x) / 60000) : null; }
    /* "8 days ago" against the server's own "now" */
    function ago(dt, now) {
        if (!dt) { return 'Never'; }
        var n = mins(dt, now);
        if (n === null) { return ''; }
        return n < 1 ? 'Just now' : n < 60 ? McFmt.plural(n, 'minute') + ' ago' : n < 1440 ? McFmt.plural(Math.floor(n / 60), 'hour') + ' ago' : McFmt.plural(Math.floor(n / 1440), 'day') + ' ago';
    }
    /* "today, 15:20" · "yesterday, 15:20" · "Fri 6 Nov, 15:20" */
    function when(dt, now) {
        if (!dt) { return ''; }
        var d = McFmt.ymd(dt), t = McFmt.ymd(now);
        return (d === t ? 'today' : d === McFmt.addDays(t, -1) ? 'yesterday' : McFmt.day(dt)) + ', ' + McFmt.time(dt);
    }
    function dayOf(dt) { return McFmt.day(dt); }
    function hm(minutes) { var x = Math.round(+minutes || 0); return Math.floor(x / 60) + ':' + McFmt.p2(x % 60); }
    /* which choice a status pre-sets ('' = the person chooses) — v2: "Aircraft not set" / "Not fitted" choose for themselves */
    function kindOf(s) { var k = s && s.k; return k === 'quiet' ? 'quiet' : k === 'battery' || k === 'nocharge' ? 'battery' : k === 'gps' ? 'other' : ''; }
    /* the choices that exist: a club with none = "We would like trackers" + something else; v2 never asks for a tracker for an
       aircraft, and a tracker in no aircraft can't be "in the wrong aircraft" (decided 4/5) */
    function kinds(hasTrackers, t) {
        return TELL_ORDER.filter(function (k) { return !hasTrackers ? (k === 'new' || k === 'other') : k === 'new' ? false : k === 'where' ? (!t || !!t.plane_id) : true; });
    }
    /* the aircraft chooser: only for "we have moved it" about a tracker that is in an aircraft (optional) */
    function aircraftNeed(hasTrackers, kind, t) { return hasTrackers && kind === 'where' && t && t.plane_id ? 'optional' : null; }
    /* "it has gone quiet" / "you would like trackers" */
    function about(x, hasTrackers) {
        if (!x) { return ''; }
        if (x.kind === 'new' && !hasTrackers) { return 'you would like trackers'; }
        return x.about ? lower(x.about) : TELL[x.kind] ? lower(TELL[x.kind].t) : '';
    }
    function tone(s) { return !s || s.tone === 'none' ? 'muted' : s.tone; }
    function pill(s) { return { tone: tone(s), label: s ? s.label : '', ic: s ? s.ic : '' }; }
    /* a recorded flight, for a row (FST pill, the length, the landings) */
    function flight(f) {
        var st = FST[f.state] || FST.waiting;
        return angular.extend({}, f, { _day: McFmt.day(f.date), _len: hm(f.minutes), _ldg: McFmt.plural(+f.landings || 0, 'landing'), route: f.route || 'No route recorded',
            _pill: { tone: st[0], label: st[1], ic: st[2] } });
    }
    /* the last 14 days, one bar a day (oldest first, today last): height as a % of the busiest day */
    function bars(spark, now) {
        var list = angular.isArray(spark) ? spark : [], max = Math.max.apply(null, list.concat([1])), today = McFmt.ymd(now) || McFmt.today();
        return list.map(function (n, i) {
            var day = McFmt.addDays(today, i - (list.length - 1));
            return { n: n, h: Math.round(n / max * 100), zero: !n, title: McFmt.day(day) + ': ' + (n ? McFmt.plural(n, 'flight') : 'no flights'), d: (McFmt.pd(day) || new Date()).getDate() };
        });
    }
    /* the end-of-flight figures, oldest first, with the direction of each change */
    function battSeq(b) {
        b = angular.isArray(b) ? b : [];
        return b.map(function (x, i) { var p = i ? b[i - 1] : null; return { v: x, dir: i === 0 ? '' : x > p ? 'up' : x < p ? 'down' : 'right' }; });
    }
}

/* ═════════════ the page ═════════════ */
app.controller('McTrackersController', McTrackersController);
McTrackersController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$timeout', '$interval', '$window', 'McTrkData', 'McTrkModel', 'McClub', 'McRoles', 'McFleet', 'McFmt', 'ToastService', 'TaClock'];
function McTrackersController($scope, $rootScope, $state, $stateParams, $timeout, $interval, $window, McTrkData, McTrkModel, McClub, McRoles, McFleet, McFmt, ToastService, TaClock) {
    var vm = this, M = McTrkModel;
    var me = ($rootScope.globals && $rootScope.globals.currentUser) || {};
    var staffViewer = !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff());
    vm.clubId = staffViewer && +$stateParams.club ? +$stateParams.club : McClub.id('ops') || McClub.id('accounting');
    vm.load = 'loading';            // loading | done | failed
    vm.data = null;
    vm.f = 'all'; vm.q = ''; vm.row = null; vm.fx = {};
    vm.groups = []; vm.chips = []; vm.tiles = []; vm.needs = undefined;
    vm.dlg = null;                  // 'tell' | 'close' | 'move'
    vm.confirm = null;              // 'closeTell:<id>'
    vm.czWhy = '';
    vm.FILTERS = M.FILTERS;
    vm.TELL = M.TELL;
    vm.colour = {};                 // reg → the aircraft's colour (McFleet: the scheduler's colours)
    vm.myEmail = me.email || '';
    vm.who = [
        ['staff', '<b>ToAviate fits, moves and swaps trackers.</b> Here you can see them and report a problem.'],
        ['superadmin', 'see every tracker, what it records and whether it is working, and tell ToAviate about a problem'],
        ['manager', 'the same'], ['ops', 'the same'], ['accounts', 'the same']
    ];

    /* ── load ── */
    vm.reload = function (keep) {
        if (!keep) { vm.load = 'loading'; }
        return McTrkData.health(vm.clubId).then(function (d) {
            if (!d || d.success === false) {
                vm.load = 'failed';
                vm.failWhy = d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') ? (d.message || 'This page is for Ops staff, Accounting staff, admins and super admins.') : null;
                return d;
            }
            take(d);
            vm.load = 'done';
            return d;
        });
    };
    function take(d) {
        vm.data = d;
        vm.now = d.now || (McFmt.today() + ' 12:00:00');
        vm.can = d.can || {};
        vm.staff = !!vm.can.staff;
        vm.hasTrackers = (d.trackers || []).length > 0;
        var byId = {};
        (d.trackers || []).forEach(function (t) { byId[t.id] = decorate(t); });
        vm.byId = byId;
        vm.spares = (d.trackers || []).filter(function (t) { return !t.plane_id; }).map(function (t) { return byId[t.id]; });
        vm.trackerOpts = (d.trackers || []).map(function (x) {
            return { v: String(x.id), t: x._label, s: x.registration ? 'in ' + x.registration : 'not in an aircraft', q: (x.serial || '') + ' ' + (x.fox_id || ''), ic: 'fa-satellite-dish' };
        });
        build();
    }
    /* one tracker, ready to draw (computed once per read: nothing is worked out in a digest) */
    function decorate(t) {
        var s = t.state || M.NONE, now = vm.now;
        t._s = s;
        t._pill = M.pill(s);
        t._label = t.name || t.label || ('Tracker ' + t.id);   // name = the registry label, or FOX-<fox_id> when the label is the default
        t._ago = t.heard ? M.ago(t.heard, now) : '';
        t._agoL = t._ago ? t._ago.toLowerCase() : '';
        t._when = t.heard ? M.when(t.heard, now) : '';
        t._bars = M.bars(t.spark, now);
        t._sum = (t.spark || []).reduce(function (a, b) { return a + (+b || 0); }, 0);
        // a flight it recorded in ANOTHER aircraft (before ToAviate moved or swapped it) says which (E2E 21 Nov 2026)
        t._fls = (t.flights || []).slice(0, 5).map(function (f) { var x = M.flight(f); x._other = f.registration && f.registration !== t.registration ? f.registration : ''; return x; });
        t._last = t._fls[0] || null;
        t._seq = t.heard ? M.battSeq(t.batt) : [];
        t._low = !!(t.heard && t.battery !== null && t.battery !== undefined && +t.battery < 20);
        t._down = s.k === 'nocharge' || (t._seq.length >= 3 && t._seq[2].dir === 'down' && t._seq[1].dir === 'down');
        t._kind = M.kindOf(s);
        t._hist = (t.history || []).map(function (h) { return { reg: h.registration, from: McFmt.date(h.from), to: h.to ? McFmt.date(h.to) : 'now', by: h.by || '' }; });
        t._since = t.since ? McFmt.date(t.since) : '';
        t._inFleet = !!(t.plane_id && t.in_fleet !== false);
        t._closedLine = t.closed && t.closed.closed && t.closed.closed.staff ? t.closed.closed : null;
        return t;
    }
    /* items: one per aircraft (fleet order), then every tracker not in one of the club's aircraft */
    function build() {
        var d = vm.data, out = [], seen = {};
        (d.fleet || []).forEach(function (p) {
            var t = p.tracker_id ? vm.byId[p.tracker_id] : null;
            if (t) { seen[t.id] = 1; }
            out.push(item(p, t, 'in'));
        });
        (d.trackers || []).forEach(function (t) { if (!seen[t.id]) { out.push(item(null, vm.byId[t.id], 'off')); } });
        vm.items = out;
        vm.counts = {};
        M.FILTERS.forEach(function (c) { vm.counts[c[0]] = out.filter(function (it) { return inFilter(it, c[0]); }).length; });
        vm.chips = M.FILTERS.filter(function (c) { return c[0] === 'all' || vm.f === c[0] || vm.counts[c[0]] > 0; });
        vm.needs = needsOf();
        vm.tiles = tilesOf();
        vm.support = (d.support || []).map(supportRow);
        regroup();
    }
    function item(p, t, g) {
        var s = t ? t._s : M.NONE, told = t ? t.told : (p && p.told) || null;
        var it = { key: t ? 't' + t.id : 'p' + p.plane_id, p: p, t: t, g: g, s: s, pill: M.pill(s), told: told,
            toldAbout: told ? M.about(told, vm.hasTrackers) : '', toldBy: told && told.by ? M.first(told.by.name || told.by) : '' };
        it.reg = p ? p.registration : (t && t.registration) || '';
        it.model = p ? (p.model || p.type || '') : '';
        it.type = p ? p.type : (t && t.registration ? '' : '');
        it.offline = !!(p && p.offline);
        it.sub = p ? (t ? t._label + (t.heard ? ' · heard ' + t._agoL : '') : 'Flights are typed in by hand')
            : t.registration && !t._inFleet ? 'Set to ' + t.registration + ', no longer in your fleet' : t.heard ? 'Heard ' + t._agoL : 'Not in an aircraft';
        it.deskSub = p ? it.model : t.registration && !t._inFleet ? 'Set to ' + t.registration + ', no longer in your fleet' : 'Not in an aircraft';
        it.q = ((p ? p.registration + ' ' + it.model + ' ' + (p.type || '') : '') + ' ' + (t ? t._label + ' ' + (t.serial || '') + ' ' + (t.fox_id || '') + ' ' + (t.registration || '') : '')).toLowerCase();
        return it;
    }
    function inFilter(it, f) {
        var s = it.t ? it.t._s : null;
        return f === 'all' ? true : f === 'needs' ? !!s && s.grp === 'needs' : f === 'told' ? !!it.told : f === 'ok' ? !!s && s.grp === 'ok'
            : f === 'none' ? !it.t : f === 'off' ? it.g === 'off' : false;
    }
    function regroup() {
        var q = String(vm.q || '').trim().toLowerCase();
        var list = (vm.items || []).filter(function (it) { return inFilter(it, vm.f) && (!q || it.q.indexOf(q) > -1); });
        vm.shown = list.length;
        vm.groups = [['in', 'In your aircraft', 'one row for each aircraft'], ['off', 'Not in an aircraft', 'with you, not set to an aircraft']].map(function (g) {
            return { k: g[0], title: g[1], sub: g[2], rows: list.filter(function (it) { return it.g === g[0]; }) };
        }).filter(function (g) { return g.rows.length; });
        vm.chips = M.FILTERS.filter(function (c) { return c[0] === 'all' || vm.f === c[0] || vm.counts[c[0]] > 0; });
    }
    vm.setF = function (f) { vm.f = vm.f === f ? 'all' : f; vm.row = null; regroup(); };
    vm.search = function () { vm.row = null; regroup(); };
    vm.reset = function () { vm.f = 'all'; vm.q = ''; regroup(); };

    /* the four figures (MC.tiles, mc-tiles--lead) */
    function tilesOf() {
        var d = vm.data, trackers = d.trackers || [], fleet = d.fleet || [];
        var fitted = fleet.filter(function (p) { return !!p.tracker_id; }), bare = fleet.filter(function (p) { return !p.tracker_id; });
        var rec = trackers.reduce(function (n, t) { return n + (t._sum || 0); }, 0), missed = trackers.reduce(function (n, t) { return n + (+t.missed || 0); }, 0);
        var today = McFmt.ymd(vm.now), heard = fitted.filter(function (p) { var t = vm.byId[p.tracker_id]; return t && t.heard && McFmt.ymd(t.heard) === today; }).length;
        var cover = '<span class="mtk-cover" aria-hidden="true">' + fleet.map(function (p) {
            var t = p.tracker_id ? vm.byId[p.tracker_id] : null, s = t ? t._s : null;
            return '<i class="' + (!s ? 'mtk-cover--no' : s.tone === 'good' ? '' : 'mtk-cover--' + s.tone) + '" title="' + esc(p.registration) + ': ' + esc(s ? s.label : 'no tracker') + '"></i>';
        }).join('') + '</span>';
        var regs = bare.map(function (p) { return p.registration; });
        var bareWords = regs.length > 3 ? regs.slice(0, 2).join(', ') + ' and ' + (regs.length - 2) + ' more have none' : regs.length ? regs.join(' and ') + (regs.length === 1 ? ' has none' : ' have none') : 'Every aircraft has one';
        return [
            { id: 'with', k: 'With a tracker', icon: 'fa-plane', v: fitted.length + ' <small>of ' + McFmt.plural(fleet.length, 'aircraft', 'aircraft') + '</small>', s: esc(bareWords) + cover,
                act: bare.length ? 'none' : '', on: vm.f === 'none' },
            { id: 'rec', k: 'Recorded · last 14 days', icon: 'fa-wave-square', v: rec + ' <small>' + (rec === 1 ? 'flight' : 'flights') + '</small>', s: 'Each one went straight to Claim a Flight and book-in' },
            { id: 'missed', k: 'Not recorded', icon: 'fa-volume-mute', v: missed + ' <small>' + (missed === 1 ? 'flight' : 'flights') + '</small>',
                s: missed ? 'Booked in by hand while a tracker was quiet' : 'Every flight in a tracked aircraft was recorded', tone: missed ? 'bad' : '', act: missed ? 'needs' : '', on: vm.f === 'needs' },
            { id: 'heard', k: 'Heard from today', icon: 'fa-broadcast-tower', v: heard + ' <small>of ' + fitted.length + ' fitted</small>', s: 'Trackers that have sent something since midnight' }
        ];
    }
    vm.tile = function (t) { if (t.act) { vm.setF(t.act); build(); } };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    /* "Needs you": the server's rows (already filtered to what this person may act on); each ends in "Tell ToAviate" */
    function needsOf() {
        return (vm.data.needs || []).map(function (n) {
            var t = n.tracker_id ? vm.byId[n.tracker_id] : null, s = t ? t._s : null;
            return { tone: n.tone === 'now' ? 'bad' : n.tone, icon: n.icon || (s && s.ic), go: 'Tell ToAviate', raw: n,
                t: t ? (t.registration ? t.registration + ' · ' : '') + t._label : n.text,
                s: t ? (s.k === 'quiet' ? s.label + ': ' + McFmt.plural(+t.missed || 0, 'flight') + ' not recorded' : s.label) : (n.sub || '') };
        });
    }
    vm.needGo = function (x) {
        var t = x.raw && x.raw.tracker_id ? vm.byId[x.raw.tracker_id] : null;
        vm.openTell(t ? t.id : null, x.raw && x.raw.kind && x.raw.kind !== 'other' ? x.raw.kind : (t ? t._kind : ''));
    };

    /* ── rows ── */
    vm.toggle = function (it) { vm.row = vm.row === it.key ? null : it.key; vm.confirm = null; vm.czWhy = ''; };
    function show(key) {
        if (!key) { return; }
        vm.f = 'all'; vm.q = ''; regroup();
        vm.row = key; vm.fx = { flash: key };
        $timeout(function () { var el = $window.document.getElementById('mtk-' + key); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 80);
        $timeout(function () { vm.fx = {}; }, 1500);
    }

    /* ═════ Tell ToAviate — a club's one way out ═════ */
    function acList(exceptPlane) {
        var d = vm.data;
        return (d.fleet || []).filter(function (p) { return +p.plane_id !== +exceptPlane; }).map(function (p) {
            var o = p.tracker_id ? vm.byId[p.tracker_id] : null;
            return { id: String(p.plane_id), reg: p.registration, type: p.type || '', model: p.model || '', c: vm.colour[p.registration] || '', sub: o ? 'has ' + o._label : 'no tracker' };
        });
    }
    vm.openTell = function (tid, kind) {
        var t = tid ? vm.byId[tid] : null;
        var T = vm.tl = { tid: t ? String(t.id) : '', pick: !t, kind: '', reg: '', text: '', name: ((me.first_name || '') + ' ' + (me.last_name || '')).trim(), phone: '', err: null, stage: 'form' };
        if (!vm.hasTrackers) { T.kind = 'new'; T.pick = false; }
        if (kind && M.kinds(vm.hasTrackers, t).indexOf(kind) > -1) { T.kind = kind; }
        if (t && t._s.k === 'gps') { T.text = 'Its flights arrive with times but no track.'; }
        tellRefresh();
        vm.dlg = 'tell'; vm.confirm = null;
    };
    function tellT() { return vm.tl && vm.tl.tid ? vm.byId[vm.tl.tid] : null; }
    function tellRefresh() {
        var T = vm.tl, t = tellT();
        T.t = t;
        T.kinds = M.kinds(vm.hasTrackers, t).map(function (k) {
            var o = M.TELL[k], club = !vm.hasTrackers && k === 'new';
            return { k: k, ic: o.ic, t: club ? 'We would like trackers' : o.t, s: club ? 'ToAviate replies with what happens next.' : o.s };
        });
        if (T.kind && !T.kinds.some(function (x) { return x.k === T.kind; })) { T.kind = ''; }
        T.need = M.aircraftNeed(vm.hasTrackers, T.kind, t);
        if (!T.need) { T.reg = ''; }
        T.acs = T.need ? acList(t && t.plane_id) : [];
        T.ph = T.kind && M.TELL[T.kind] ? M.TELL[T.kind].ph : 'What would you like ToAviate to know or do?';
        T.title = t ? t._label + (t.registration ? ' · in ' + t.registration : ' · not in an aircraft') : 'About your trackers';
        var p = T.reg ? (vm.data.fleet || []).filter(function (x) { return String(x.plane_id) === String(T.reg); })[0] : null;
        var other = p && p.tracker_id && (!t || +p.tracker_id !== +t.id) ? vm.byId[p.tracker_id] : null;
        T.otherHint = other ? p.registration + ' has ' + other._label + ' at the moment. Say in a few words what happened to that one.' : '';
        T.facts = t ? factsOf(t) : [];
        var floats = t ? (+t.floats || 0) : 0;
        T.effects = [['fa-envelope', 'ok', '<b>ToAviate will reply by e-mail</b> to ' + esc(vm.myEmail || 'you') + '.'],
            ['fa-user-shield', 'quiet', '<b>ToAviate fits, moves and swaps trackers.</b> Nothing on this page changes until they have done it.']]
            .concat(floats ? [['fa-exchange-alt', 'quiet', 'When ToAviate sets which aircraft it is in, the ' + McFmt.plural(floats, 'flight') + ' it has recorded with no aircraft ' + (floats === 1 ? 'goes' : 'go') + ' to that aircraft.']] : [])
            .concat([['fa-check', 'quiet', 'It stays open until ToAviate closes it, or you do.']]);
    }
    /* what ToAviate is sent with a message about a tracker (also on the staff Support card) */
    function factsOf(t) {
        var out = [['Tracker', esc(t._label) + ' <small>' + esc(t.serial || '') + '</small>'],
            ['Set to', t.registration ? esc(t.registration) + ' <small>since ' + esc(t._since) + '</small>' : 'No aircraft'],
            ['Last heard from', t.heard ? esc(t._when) : 'Not yet']];
        if (+t.missed) { out.push(['Flights not recorded', t.missed + ' <small>since ' + esc(McFmt.day(t.missed_since || t.heard)) + '</small>']); }
        if (+t.floats) { out.push(['Flights with no aircraft', t.floats + ' <small>since ' + esc(McFmt.day(t.floats_since)) + '</small>']); }
        if (t.heard && t.batt && t.batt.length > 1) { out.push(['Battery after its last flights', t.batt.map(function (x) { return x + '%'; }).join(' → ')]); }
        else if (t.heard && t.battery !== null && t.battery !== undefined) { out.push(['Battery after its last flight', t.battery + '%']); }
        return out;
    }
    vm.factsOf = factsOf;
    vm.tellPick = function () { vm.tl.err = null; tellRefresh(); };
    vm.tellKind = function (k) { vm.tl.kind = k; vm.tl.err = null; tellRefresh(); };
    vm.tellReg = function () { vm.tl.err = null; tellRefresh(); };
    function tellErr(T) {
        var K = M.TELL[T.kind], t = tellT();
        if (!K) { return 'kind'; }
        if (K.need.indexOf('t') > -1 && !t) { return 'tracker'; }
        if (T.kind === 'other' && !String(T.text || '').trim()) { return 'text'; }
        if (String(T.text || '').length > 2000) { return 'text'; }
        if (!String(T.name || '').trim()) { return 'name'; }
        if (!/\d{5,}/.test(String(T.phone || '').replace(/\s/g, ''))) { return 'phone'; }
        return null;
    }
    var FIELD = { kind: 'kind', tracker_id: 'tracker', text: 'text', name: 'name', phone: 'phone', plane_id: 'reg' };
    vm.tellGo = function () {
        var T = vm.tl, e = tellErr(T);
        if (T.stage !== 'form') { return; }
        if (e) { T.err = e; focusErr('mtk-tl-' + e); return; }
        var t = tellT();
        var body = { kind: T.kind, text: String(T.text || '').trim(), name: String(T.name || '').trim(), phone: String(T.phone || '').trim() };
        if (t) { body.tracker_id = t.id; }
        if (T.need && T.reg) { body.plane_id = +T.reg; }
        T.stage = 'busy'; T.step = 0;
        T.steps = ['Putting your message together', t ? 'Adding what ' + t._label + ' last sent' : 'Adding your club’s details', 'Sent to ToAviate'];
        var tick = $interval(function () { if (T.step < 1) { T.step++; } }, 600);
        McTrkData.tell(vm.clubId, body).then(function (r) {
            $interval.cancel(tick);
            if (!r || r.success === false) {
                T.stage = 'form';
                var f = r && FIELD[r.field];
                if (r && (r.error === 'VALIDATION_ERROR' || r.error === 'NOT_FOUND') && f) { T.err = f; T.errMsg = r.message || ''; ToastService.handledInline && ToastService.handledInline(); focusErr('mtk-tl-' + f); return; }
                ToastService.error('Not sent', (r && r.message) || 'Your message could not be sent. Nothing was changed.');
                return;
            }
            T.step = 2;
            $timeout(function () {
                vm.dlg = null;
                ToastService.success('Sent. Reference ' + (r.ref || (r.message && r.message.ref) || '') + '.', 'ToAviate will reply by e-mail.');
                vm.reload(true).then(function () { show(t ? 't' + t.id : (body.plane_id ? 'p' + body.plane_id : null)); });
            }, 700);
        });
    };
    function focusErr(id) { $timeout(function () { var el = $window.document.getElementById(id); if (el && el.focus) { el.focus(); } }, 60); }

    /* the club closes its own message: "It is sorted: close this" (any role that can open the page; one optional word) */
    vm.askClose = function (x) { vm.confirm = 'closeTell:' + x.id; vm.czWhy = ''; };
    vm.keepOpen = function () { vm.confirm = null; };
    vm.closeMine = function (x, it) {
        if (vm.closing) { return; }
        vm.closing = true;
        McTrkData.close(vm.clubId, x.id, String(vm.czWhy || '').trim()).then(function (r) {
            vm.closing = false;
            if (!r || r.success === false) {
                if (r && r.error === 'ALREADY_CLOSED') { ToastService.warning('Already closed', 'ToAviate or someone at the club closed it first.'); vm.confirm = null; vm.reload(true); return; }
                ToastService.error('Not closed', (r && r.message) || 'It is still open.');
                return;
            }
            vm.confirm = null; vm.czWhy = '';
            ToastService.success('Closed.', 'ToAviate has been told it is sorted.');
            vm.reload(true).then(function () { show(it && it.key); });
        });
    };

    /* ═════ ToAviate staff: close a message with the line the club reads (Support card) ═════ */
    vm.openStaffClose = function (x) {
        var t = x.tracker_id ? vm.byId[x.tracker_id] : null;
        vm.cl = { x: x, t: t, line: '', err: false, busy: false,
            effects: [t ? ['fa-eye', 'ok', '<b>The club sees this line</b> on the tracker’s row for a week. After that it is gone from their view (a club has no Activity page in v2); it stays in the log.']
                : ['fa-eye-slash', 'quiet', '<b>The club has no screen for this line in v2:</b> what they read is your e-mail. It stays in the log.'],
                ['fa-check', 'quiet', t ? esc(t._label) + ' no longer reads “Told ToAviate”. Its status is whatever it is then.' : 'The message leaves the open list.'],
                ['fa-envelope', 'quiet', 'Closing does not send an e-mail: reply first if they are waiting for an answer.']] };
        vm.dlg = 'close';
    };
    vm.staffCloseGo = function () {
        var C = vm.cl;
        if (!String(C.line || '').trim()) { C.err = true; focusErr('mtk-cl-line'); return; }
        C.busy = true;
        McTrkData.close(vm.clubId, C.x.id, String(C.line).trim()).then(function (r) {
            C.busy = false;
            if (!r || r.success === false) {
                if (r && r.error === 'VALIDATION_ERROR') { C.err = true; ToastService.handledInline && ToastService.handledInline(); return; }
                if (r && r.error === 'ALREADY_CLOSED') { ToastService.warning('Already closed', 'The club closed it first.'); vm.dlg = null; vm.reload(true); return; }
                ToastService.error('Not closed', (r && r.message) || 'It is still open.');
                return;
            }
            vm.dlg = null;
            ToastService.success('Closed.', C.t ? 'The club sees your line on the tracker’s row.' : 'It has left the open list.');
            vm.reload(true).then(function () { show(C.t ? 't' + C.t.id : null); });
        });
    };
    function supportRow(x) {
        var t = x.tracker_id ? vm.byId[x.tracker_id] : null;
        return { x: x, t: t, ic: (M.TELL[x.kind] || M.TELL.other).ic,
            about: (t ? t._label + (t.registration ? ' in ' + t.registration : ', not in an aircraft') : x.registration || vm.clubTitle() || x.club_title || 'The club') + ': ' + M.about(x, vm.hasTrackers),
            meta: [x.ref, x.by && x.by.name, M.when(x.at, vm.now), 'ring ' + (x.name || (x.by && x.by.name) || '') + (x.phone ? ' on ' + x.phone : '')].filter(Boolean).join(' · '),
            facts: t ? factsOf(t) : [], mail: mailOf(x) };
    }
    function mailOf(x) {
        var to = x.by && x.by.email;
        return to ? 'mailto:' + encodeURIComponent(to) + '?subject=' + encodeURIComponent((x.ref || 'Your message') + ' · ' + (M.TELL[x.kind] ? M.TELL[x.kind].t : 'Your trackers')) : '';
    }
    vm.clubTitle = function () { return String(McClub.title(vm.clubId) || '').trim(); };

    /* ═════ ToAviate staff: fit, move, take out (a dry run first; the server's plan) ═════ */
    vm.openMove = function (tid, mode, planeId) {
        // the dialog's day ("At, club time") is the club's today when it opens (TaClock, 12 Dec 2026), not the day the page was read
        var t = tid ? vm.byId[tid] : null, today = TaClock.clubToday();
        vm.mv = { pick: !t, tid: t ? String(t.id) : '', mode: mode || (t && t.plane_id ? 'move' : 'fit'), target: planeId ? String(planeId) : '', whenK: 'now', day: today,
            time: '', note: '', err: null, errMsg: '', stage: 'form', plan: null, planning: false };
        if (t && !t.plane_id) {
            var first = (t.flights || []).filter(function (f) { return f.state === 'float'; }).slice(-1)[0];
            if (first) { vm.mv.whenK = 'earlier'; vm.mv.day = first.date; vm.mv.time = '08:00'; vm.mv.firstFloat = first; }
            var bare = (vm.data.fleet || []).filter(function (p) { return !p.tracker_id; });
            if (!vm.mv.target && bare.length === 1) { vm.mv.target = String(bare[0].plane_id); }
        }
        vm.dayOpts = { allowPast: true, max: today };
        mvRefresh();
        // a preset day / time (the first flight with no aircraft, 08:00) that is earlier than allowed starts at the earliest instead
        if (vm.mv.whenK === 'earlier' && vm.mv.min && mvAt() && mvAt() + ':00' < vm.mv.min.min) { vm.mv.day = vm.mv.min.day; vm.mv.time = vm.mv.min.time; mvRefresh(); }
        vm.dlg = 'move';
    };
    function mvT() { return vm.mv && vm.mv.tid ? vm.byId[vm.mv.tid] : null; }
    function mvAt() {
        var X = vm.mv;
        if (X.whenK === 'now') { return 'now'; }
        return X.day && /^\d{1,2}:\d{2}$/.test(X.time || '') ? X.day + ' ' + (X.time.length === 4 ? '0' + X.time : X.time) : '';
    }
    /* The earliest moment the change can be dated (owner, 22 Nov 2026, N3: no two periods overlap): nothing goes into an aircraft
       before its last tracker came out, nor before this tracker came out of its last aircraft; a tracker comes out only AFTER it
       went in. The later of them wins. The server says the same (TRACKER_PERIOD_OVERLAP); this only makes the right answer easy.
       Times are club (UK) wall clock 'Y-m-d H:i:s', as the health read sends them (`since`, `last_out.at`, staff only). */
    function firstMinute(at, after) {
        var d = McFmt.pd(at);
        if (!d) { return String(at || ''); }
        var s = d.getSeconds();
        if (s || after) { d = new Date(d.getTime() - s * 1000 + 60000); }
        return McFmt.ymd(d) + ' ' + McFmt.p2(d.getHours()) + ':' + McFmt.p2(d.getMinutes()) + ':00';
    }
    function clockOf(at) { var x = String(at || '').replace('T', ' ').split(' ')[1] || ''; return /:00$/.test(x) ? x.slice(0, 5) : x.slice(0, 8); }
    function mvFleetRow(id) { return id ? (vm.data.fleet || []).filter(function (x) { return String(x.plane_id) === String(id); })[0] || null : null; }
    function mvEarliest(t, X) {
        var c = [], p = X.mode !== 'out' ? mvFleetRow(X.target) : null, home = t.plane_id ? mvFleetRow(t.plane_id) : null;
        var other = p && p.tracker_id && +p.tracker_id !== +t.id ? vm.byId[p.tracker_id] : null;
        if (t.plane_id && t.since) { c.push({ at: t.since, after: true, words: t._label + ' went into ' + (t.registration || 'its aircraft') }); }
        else if (t.last_out && t.last_out.at) { c.push({ at: t.last_out.at, words: t._label + ' came out of ' + (t.last_out.registration || 'its last aircraft') }); }
        if (p) {
            if (other && other.since) { c.push({ at: other.since, after: true, words: other._label + ' went into ' + p.registration }); }
            if (p.last_out && p.last_out.at) { c.push({ at: p.last_out.at, words: 'The last tracker came out of ' + p.registration }); }
            if (other && t.plane_id) {   // a two-way swap: the other one goes into this one's aircraft at the same moment
                if (other.last_out && other.last_out.at) { c.push({ at: other.last_out.at, words: other._label + ' came out of ' + (other.last_out.registration || 'its last aircraft') }); }
                if (home && home.last_out && home.last_out.at) { c.push({ at: home.last_out.at, words: 'The last tracker came out of ' + home.registration }); }
            }
        }
        if (!c.length) { return null; }
        c.forEach(function (x) { x.min = firstMinute(x.at, x.after); });
        c.sort(function (a, b) { return a.min < b.min ? 1 : a.min > b.min ? -1 : 0; });
        var e = c[0], same = e.min.slice(0, 16) === String(e.at).slice(0, 16);
        e.day = e.min.slice(0, 10); e.time = e.min.slice(11, 16);
        e.text = e.words + ' on ' + McFmt.day(e.at) + ' at ' + clockOf(e.at) + '.'
            + (same ? '' : (e.after ? ' It can come out from ' : ' The first whole minute after that is ') + e.time + (e.day !== String(e.at).slice(0, 10) ? ' on ' + McFmt.day(e.day) : '') + '.');
        e.use = same ? 'Use that time' : 'Use ' + e.time;
        return e;
    }
    var planSeq = 0, planTimer = null;
    function mvRefresh() {
        var X = vm.mv, t = mvT();
        X.t = t;
        if (t && t.plane_id && X.mode === 'fit') { X.mode = 'move'; }
        if (t && !t.plane_id && X.mode !== 'fit') { X.mode = 'fit'; }
        X.acs = t ? acList(t.plane_id) : [];
        X.ready = !!t && (X.mode === 'out' || !!X.target);
        X.eyebrow = 'ToAviate staff only · ' + (t && t.plane_id ? 'move a tracker' : 'set a tracker to an aircraft');
        X.title = t ? t._label + (t.plane_id ? ' · in ' + t.registration : ' · not in an aircraft') : 'Which tracker?';
        // the earliest allowed moment: the date picker greys the days before it, the time field the times before it on that day
        X.min = t ? mvEarliest(t, X) : null;
        var minDay = X.min ? X.min.day : undefined;
        if (vm.dayOpts && vm.dayOpts.min !== minDay) { vm.dayOpts = angular.extend({}, vm.dayOpts, { min: minDay }); }
        X.minTime = X.min && X.day === X.min.day ? X.min.time : '';
        // the aircraft still has a tracker: this is a swap, never a second one in the same aircraft
        var p = X.mode !== 'out' ? mvFleetRow(X.target) : null, o = p && p.tracker_id && t && +p.tracker_id !== +t.id ? vm.byId[p.tracker_id] : null;
        X.fitted = o ? { reg: p.registration, lbl: o._label, two: !!(t && t.plane_id), home: t ? t.registration : '' } : null;
        if (planTimer) { $timeout.cancel(planTimer); }
        X.plan = X.ready && (X.whenK === 'now' || mvAt()) ? X.plan : null;
        if (!X.ready || (X.whenK === 'earlier' && !mvAt())) { X.plan = null; return; }
        // too early: said here, before the server is asked
        if (X.min && X.whenK === 'earlier' && mvAt() + ':00' < X.min.min) {
            X.plan = null; X.err = 'overlap'; X.errMsg = X.min.text + ' Choose that time or a later one.';
            return;
        }
        if (X.err === 'overlap') { X.err = null; X.errMsg = ''; }
        planTimer = $timeout(plan, 250);
    }
    vm.mvUseMin = function () {
        var X = vm.mv;
        if (!X || !X.min) { return; }
        X.whenK = 'earlier'; X.day = X.min.day; X.time = X.min.time; X.err = null; X.errMsg = '';
        mvRefresh();
    };
    /* the server's TRACKER_PERIOD_OVERLAP names the earliest moment too (UK clock): when it is later than the page's own (the
       page's read is older than a change made elsewhere), "Use that time" offers the server's */
    function mvServerMin(X, r) {
        if (!r || r.error !== 'TRACKER_PERIOD_OVERLAP' || !r.earliest_uk) { return; }
        var m = firstMinute(r.earliest_uk, false);
        if (X.min && X.min.min >= m) { return; }
        X.min = { at: r.earliest_uk, min: m, day: m.slice(0, 10), time: m.slice(11, 16), text: r.message || '',
            use: m.slice(0, 16) === String(r.earliest_uk).slice(0, 16) ? 'Use that time' : 'Use ' + m.slice(11, 16) };
        X.minTime = X.day === X.min.day ? X.min.time : '';
        if (vm.dayOpts && vm.dayOpts.min !== X.min.day) { vm.dayOpts = angular.extend({}, vm.dayOpts, { min: X.min.day }); }
    }
    function moveBody(dry) {
        var X = vm.mv, t = mvT(), b = { tracker_id: t.id, mode: X.mode, at: mvAt(), dry_run: !!dry };
        if (X.mode !== 'out') { b.plane_id = +X.target; }
        if (String(X.note || '').trim()) { b.note = String(X.note).trim(); }
        return b;
    }
    function plan() {
        var X = vm.mv, seq = ++planSeq;
        X.planning = true;
        McTrkData.move(vm.clubId, moveBody(true)).then(function (r) {
            if (seq !== planSeq || vm.mv !== X) { return; }
            X.planning = false;
            if (!r || r.success === false) {
                X.plan = null;
                X.err = r && r.field === 'at' ? (r.reason === 'future' ? 'future' : r.reason === 'early' ? 'early' : r.reason === 'overlap' ? 'overlap' : 'time') : r && r.field === 'plane_id' ? 'target' : 'other';
                X.errMsg = (r && r.message) || 'That move can’t be worked out.';
                mvServerMin(X, r);
                ToastService.handledInline && ToastService.handledInline();
                return;
            }
            X.err = null; X.errMsg = '';
            X.plan = shapePlan(r.plan || {});
        });
    }
    function shapePlan(P) {
        var reg = function (x) { return x && (x.registration || x.reg) || ''; };
        var lbl = function (id, name) { var t = id ? vm.byId[id] : null; return (t && t._label) || name || ''; };
        var t = mvT(), from = reg(P.from), to = reg(P.to), other = P.other ? lbl(P.other.tracker_id, P.other.name) : '';
        P._from = from; P._to = to; P._other = other; P._me = t ? t._label : (P.tracker || '');
        P._before = [];
        P._after = [];
        P._before.push(from ? { reg: from, lbl: P._me } : { reg: '', lbl: P._me });
        if (to) { P._before.push({ reg: to, lbl: other || '', none: !other }); }
        if (from) { P._after.push({ reg: from, lbl: P.swap ? other : '', none: !P.swap }); }
        if (to) { P._after.push({ reg: to, lbl: P._me }); }
        if (other && !P.swap) { P._after.push({ reg: '', lbl: other }); }
        if (!to) { P._after.push({ reg: '', lbl: P._me }); }
        P._at = P.now ? 'now' : McFmt.day(P.at) + ', ' + McFmt.time(P.at);
        P._moved = (P.moved || []).map(function (f) {
            var x = M.flight(f), to = f.to_reg || (f.fate === 'goes_on' ? (angular.isObject(f.to) ? reg(f.to) : f.to) : null);
            x._dest = to ? (f.from_reg ? 'moves to ' : 'goes on ') + to : 'comes off ' + (f.from_reg || '');
            if (f.tracker) { x._dest += ' (' + f.tracker + ')'; }
            return x;
        });
        P._stay = (P.stay || []).map(function (f) { var x = M.flight(f); x._dest = 'stays on ' + (angular.isObject(f.on) ? reg(f.on) : (f.on || f.registration || '')); return x; });
        var regs = [from, to].filter(Boolean).join(' and '), n = P._moved.length, k = P._stay.length;
        P._effects = [];
        if (n) { P._effects.push(['fa-exchange-alt', 'ok', '<b>' + McFmt.plural(n, 'flight') + ' ' + (n === 1 ? 'moves' : 'move') + '</b> with the tracker, and ' + (n === 1 ? 'waits' : 'wait') + ' in Claim a Flight under the right aircraft.']); }
        if (k) { P._effects.push(['fa-exclamation-triangle', 'careful', '<b>' + McFmt.plural(k, 'flight') + ' already claimed or booked in ' + (k === 1 ? 'stays' : 'stay') + ' where ' + (k === 1 ? 'it is' : 'they are') + '.</b> If one was really flown in the other aircraft, correct it in Flights.']); }
        if (n) { P._effects.push(['fa-book', 'quiet', 'The journey log and the airframe, engine and propeller hours of ' + esc(regs) + ' are worked out again.']); }
        if (!to && from) { P._effects.push(['fa-plane-slash', 'no', '<b>' + esc(from) + ' is no longer recorded.</b> Its flights are booked in by hand until a tracker goes in.']); }
        P._effects.push(['fa-history', 'quiet', 'Kept in the log with your name. (A club has no Activity page in v2.)']);
        P._button = P.button || (!to ? 'Take ' + P._me + ' out' : P.swap ? 'Swap ' + P._me + ' and ' + other : from ? 'Move ' + P._me + ' to ' + to : 'Fit ' + P._me + ' to ' + to);
        return P;
    }
    vm.mvPick = function () { vm.mv.plan = null; vm.mv.err = null; mvRefresh(); };
    vm.mvMode = function (m) { vm.mv.mode = m; vm.mv.err = null; mvRefresh(); };
    vm.mvChanged = function () { vm.mv.err = null; mvRefresh(); };
    vm.mvWhen = function (k) { vm.mv.whenK = k; vm.mv.err = null; if (k === 'earlier' && !vm.mv.time) { vm.mv.time = '08:00'; } mvRefresh(); };
    $scope.$watch(function () { return vm.mv && vm.dlg === 'move' ? [vm.mv.day, vm.mv.time].join('|') : null; }, function (n, o) { if (n && n !== o && vm.mv.whenK === 'earlier') { vm.mv.err = null; mvRefresh(); } });
    vm.mvGo = function () {
        var X = vm.mv;
        if (X.stage !== 'form' || !X.plan || X.planning) { return; }
        X.stage = 'busy'; X.step = 0;
        X.steps = [X.plan._to ? 'Setting ' + X.plan._me + ' to ' + X.plan._to : 'Taking ' + X.plan._me + ' out', X.plan._moved.length ? 'Moving ' + McFmt.plural(X.plan._moved.length, 'flight') : 'Checking its flights', 'Working out the hours again'];
        var tick = $interval(function () { if (X.step < 1) { X.step++; } }, 700);
        McTrkData.move(vm.clubId, moveBody(false)).then(function (r) {
            $interval.cancel(tick);
            if (!r || r.success === false) {
                X.stage = 'form';
                X.err = r && r.error === 'TRACKER_PERIOD_OVERLAP' ? 'overlap' : 'other';
                X.errMsg = r && r.error === 'MOVE_FAILED' ? 'ToAviate could not finish it: ' + (r.message || 'one step was refused') + '. Check the tracker’s row before trying again.' : (r && r.message) || 'Nothing was changed.';
                if (X.err === 'overlap') { X.plan = null; mvServerMin(X, r); }
                ToastService.handledInline && ToastService.handledInline();
                if (r && r.error === 'MOVE_FAILED') { vm.reload(true); }
                return;
            }
            X.step = 2;
            var P = X.plan, n = +r.moved || 0, k = +r.stayed || 0;
            $timeout(function () {
                X.stage = 'done';
                X.res = { title: P._to ? P._me + ' is in ' + P._to : P._me + ' is out of ' + P._from, when: 'From ' + P._at, moved: n,
                    list: [n ? ['fa-exchange-alt', 'ok', '<b>' + McFmt.plural(n, 'flight') + ' went with the tracker.</b> ' + (P._to ? 'They are waiting in Claim a Flight under the right aircraft.' : 'They wait with no aircraft until it is set again.')] : ['fa-check', 'ok', 'No flight had to move.']]
                        .concat(k ? [['fa-exclamation-triangle', 'careful', '<b>' + McFmt.plural(k, 'flight') + ' already claimed or booked in stayed where ' + (k === 1 ? 'it was' : 'they were') + '.</b> Check ' + (k === 1 ? 'it' : 'them') + ' in Flights.']] : [])
                        .concat(n ? [['fa-book', 'quiet', 'The journey log and the hours of ' + esc([P._from, P._to].filter(Boolean).join(' and ')) + ' have been worked out again.']] : [])
                        .concat([['fa-wave-square', 'quiet', P._to ? 'From now on, what ' + esc(P._me) + ' records goes to ' + esc(P._to) + '.' : esc(P._from) + ' is no longer recorded: its flights are booked in by hand.'],
                            ['fa-history', 'quiet', 'Kept in the log. The club sees the tracker’s aircraft change on its row.']]) };
            }, 600);
        });
    };
    vm.mvDone = function () { var tid = vm.mv && vm.mv.tid; vm.dlg = null; vm.reload(true).then(function () { show(tid ? 't' + tid : null); }); };

    /* ── dialogs ── */
    vm.busy = function () { return (vm.dlg === 'tell' && vm.tl && vm.tl.stage === 'busy') || (vm.dlg === 'move' && vm.mv && vm.mv.stage === 'busy') || (vm.dlg === 'close' && vm.cl && vm.cl.busy); };
    vm.closeDlg = function () { if (vm.busy()) { return; } if (vm.dlg === 'move' && vm.mv && vm.mv.stage === 'done') { vm.mvDone(); return; } vm.dlg = null; };
    function onKey(ev) {
        if (ev.key !== 'Escape' || ev.defaultPrevented) { return; }
        if (vm.dlg) { $scope.$applyAsync(vm.closeDlg); } else if (vm.confirm) { $scope.$applyAsync(function () { vm.confirm = null; }); }
    }
    $window.document.addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $window.document.removeEventListener('keydown', onKey); });

    /* the aircraft's colours (the scheduler's), when they come */
    McFleet.list(vm.clubId).then(function (rows) { (rows || []).forEach(function (a) { if (a.reg && a.c) { vm.colour[a.reg] = a.c; } }); });
    McRoles.load(vm.clubId);
    McClub.load();
    vm.reload().then(function () {
        if ($stateParams.tracker && vm.byId && vm.byId[$stateParams.tracker]) { show('t' + $stateParams.tracker); }
    });
}

/* ═════════════ ToAviate staff: the Support list — every club's messages about trackers (dashboard.super_admin.tracker_support) ═════════════ */
app.controller('McTrackerSupportController', McTrackerSupportController);
McTrackerSupportController.$inject = ['$scope', '$state', '$stateParams', '$location', '$timeout', '$window', 'McTrkData', 'McTrkModel', 'McFmt', 'ToastService'];
function McTrackerSupportController($scope, $state, $stateParams, $location, $timeout, $window, McTrkData, McTrkModel, McFmt, ToastService) {
    var vm = this, M = McTrkModel;
    vm.status = ['open', 'closed', 'all'].indexOf($stateParams.status) > -1 ? $stateParams.status : 'open';
    vm.q = $stateParams.q || '';
    vm.open = $stateParams.id ? +$stateParams.id : null;
    vm.load = 'loading';
    vm.rows = [];
    vm.CHIPS = [['open', 'Open'], ['closed', 'Closed'], ['all', 'All']];
    function sync() { $location.search({ status: vm.status !== 'open' ? vm.status : null, q: vm.q || null, id: vm.open || null }).replace(); }
    var seq = 0;
    vm.reload = function () {
        var my = ++seq;
        vm.load = vm.rows.length ? 'refresh' : 'loading';
        return McTrkData.support(0, { status: vm.status, q: vm.q }).then(function (d) {
            if (my !== seq) { return; }
            if (!d || d.success === false) { vm.load = 'failed'; vm.failWhy = d && d.error === 'FORBIDDEN' ? 'Only ToAviate staff see the Support list.' : (d && d.message) || ''; return; }
            vm.ready = d.messages_ready !== false;
            var now = McFmt.today() + ' ' + new Date().toTimeString().slice(0, 8);
            vm.rows = (d.messages || []).map(function (x) {
                return { x: x, ic: (M.TELL[x.kind] || M.TELL.other).ic, club: x.club_title || ('Club ' + x.club_id),
                    about: (x.facts && x.facts.tracker ? x.facts.tracker + (x.facts.registration ? ' in ' + x.facts.registration : ', not in an aircraft') + ': '
                        : x.registration ? x.registration + ': ' : '') + M.about(x, x.kind !== 'new'),
                    meta: [x.ref, x.by && x.by.name, M.when(x.at, now), 'ring ' + (x.name || (x.by && x.by.name) || '') + (x.phone ? ' on ' + x.phone : '')].filter(Boolean).join(' · '),
                    facts: factRows(x.facts), mail: mailOf(x), open: x.status === 'open' };
            });
            vm.counts = { shown: vm.rows.length };
            vm.load = 'done';
        });
    };
    function factRows(f) {
        if (!f) { return []; }
        var out = [];
        if (f.tracker) { out.push(['Tracker', esc(f.tracker) + (f.serial ? ' <small>' + esc(f.serial) + '</small>' : '')]); }
        out.push(['Set to', f.registration ? esc(f.registration) + (f.since ? ' <small>since ' + esc(McFmt.date(f.since)) + '</small>' : '') : 'No aircraft']);
        out.push(['Last heard from', f.heard ? esc(McFmt.day(f.heard) + ', ' + McFmt.time(f.heard)) : 'Not yet']);
        if (+f.missed) { out.push(['Flights not recorded', f.missed + (f.missed_since ? ' <small>since ' + esc(McFmt.day(f.missed_since)) + '</small>' : '')]); }
        if (+f.floats) { out.push(['Flights with no aircraft', f.floats + (f.floats_since ? ' <small>since ' + esc(McFmt.day(f.floats_since)) + '</small>' : '')]); }
        if (f.batt && f.batt.length > 1) { out.push(['Battery after its last flights', f.batt.map(function (x) { return x + '%'; }).join(' → ')]); }
        else if (f.battery !== null && f.battery !== undefined) { out.push(['Battery after its last flight', f.battery + '%']); }
        if (f.status) { out.push(['Its status then', esc(f.status)]); }
        return out;
    }
    function mailOf(x) {
        var to = x.by && x.by.email;
        return to ? 'mailto:' + encodeURIComponent(to) + '?subject=' + encodeURIComponent((x.ref || 'Your message') + ' · ' + (M.TELL[x.kind] ? M.TELL[x.kind].t : 'Your trackers')) : '';
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    vm.setStatus = function (s) { vm.status = s; vm.open = null; sync(); vm.reload(); };
    var qTimer = null;
    vm.search = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(function () { sync(); vm.reload(); }, 300); };
    vm.toggle = function (r) { vm.open = vm.open === r.x.id ? null : r.x.id; sync(); };
    vm.clubPage = function (r) { $state.go('dashboard.v2.mc_trackers', { club: r.x.club_id, tracker: r.x.tracker_id || null }); };
    vm.openClose = function (r) { vm.cl = { r: r, line: '', err: false, busy: false }; vm.dlg = 'close'; };
    vm.closeGo = function () {
        var C = vm.cl;
        if (!String(C.line || '').trim()) { C.err = true; return; }
        C.busy = true;
        McTrkData.close(C.r.x.club_id, C.r.x.id, String(C.line).trim()).then(function (r) {
            C.busy = false;
            if (!r || r.success === false) {
                if (r && r.error === 'VALIDATION_ERROR') { C.err = true; ToastService.handledInline && ToastService.handledInline(); return; }
                if (r && r.error === 'ALREADY_CLOSED') { ToastService.warning('Already closed', 'The club closed it first.'); vm.dlg = null; vm.reload(); return; }
                ToastService.error('Not closed', (r && r.message) || 'It is still open.');
                return;
            }
            vm.dlg = null;
            ToastService.success('Closed.', C.r.x.tracker_id ? 'The club sees your line on the tracker’s row for a week.' : 'It has left the open list.');
            vm.reload();
        });
    };
    vm.closeDlg = function () { if (vm.cl && vm.cl.busy) { return; } vm.dlg = null; };
    function onKey(ev) { if (ev.key === 'Escape' && vm.dlg) { $scope.$applyAsync(vm.closeDlg); } }
    $window.document.addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $window.document.removeEventListener('keydown', onKey); });
    vm.reload();
}
