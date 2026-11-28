/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Ops → Today (Booked out) · package `today` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/booked-out.html + booked-out-world.js (BK.*). Contract: mockups/v2-build/manage-club/today-be.md
   (+ today-fix.md): every read and write is a v2 route under /api/v1/manage_club/v2/today/{club}/…
   Report: mockups/v2-build/manage-club/today-fe.md.

   ONE page (views/v2/mc_today/today.html, styles css/v2/mc-today.css, prefix bko-), mapped from the classic Booked Out page:
     dashboard.v2.mc_today   /manage_club/flying?flight&booking   (v1 dashboard.manage_club.flying)
   The screen that stays open on the ops desk: is this screen alive → Needs you → the fleet right now → Out now → Next →
   Today so far. ONE status per flight / booking / aircraft, all from the server (BK.state / nextState / acNow there).
   It checks `version` every 30 s while it is in view and reads `day` again when it changed; when the connection drops a
   band says since when, due-back times keep counting on this screen's own clock and every button that changes something
   waits. ADS-B is looked up only when someone asks (or an overdue flight's row is opened), through our server.
   Who: the server answers `can` (the page: office / instructor_only; each flight: change, book_in, cancel, press, message);
   only what is true is drawn and a quiet line says who can. ?flight= / ?booking= (from "Needs you" on the home page) open
   that row. No native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_today', {
        url: '/manage_club/flying?flight&booking',
        templateUrl: 'views/v2/mc_today/today.html',
        controller: 'McTodayController',
        controllerAs: 'vm',
        reloadOnSearch: false,
        data: { mcArea: 'ops', mcOpen: ['instructor'] }
    });
    DesignRoutesProvider.map('dashboard.manage_club.flying', 'dashboard.v2.mc_today');
}]);

/* ═════════════ McTodayV2Data — the package's API (today-be.md) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message, status } when the request failed
   (error NETWORK_ERROR = the connection, which the page treats as "lost"). */
app.factory('McTodayV2Data', McTodayV2Data);
McTodayV2Data.$inject = ['$http'];
function McTodayV2Data($http) {
    function base(club) { return '/api/v1/manage_club/v2/today/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false && d.error && d.error !== 'SERVER_ERROR' && d.error !== 'NETWORK_ERROR' && d.error !== 'REQUEST_FAILED') { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function get(club, path, p) {
        var q = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { q.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return $http.get(base(club) + path + (q.length ? '?' + q.join('&') : '')).then(ok, bad);
    }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    function fl(id) { return '/flights/' + (+id || 0); }
    return {
        day: function (club) { return get(club, '/day'); },
        version: function (club) { return get(club, '/version'); },
        adsb: function (club, id) { return get(club, fl(id) + '/adsb'); },
        duePreview: function (club, id, at) { return get(club, fl(id) + '/due', { at: at }); },
        moveDue: function (club, id, body) { return post(club, fl(id) + '/due', body); },
        press: function (club, id, action) { return post(club, fl(id) + '/' + action, {}); },
        nok: function (club, id) { return post(club, fl(id) + '/nok', {}); },
        message: function (club, id, body) { return post(club, fl(id) + '/message', body); },
        cancel: function (club, id, body) { return post(club, fl(id) + '/cancel', body); },
        bookInFor: function (club, id) { return post(club, fl(id) + '/book_in_for', {}); },
        settings: function (club, body) { return put(club, '/settings', body); }
    };
}

/* ═════════════ <bko-scope a="f.adsb" f="f" home="EGLD" lost="vm.lost"> — where an ADS-B sighting was, drawn simply ═════════════
   The mockup's BK.scope: the home airfield in the middle, a ring every few miles, the destination (route.to.x_nm / y_nm,
   an arrow at the edge when it is further than the drawing), and the aircraft (heading up = north). Only for a sighting
   (k 'seen'); the caption says what was heard, how long ago, and the credit adsb.lol asks for. Built as SVG text (the
   sanitizer strips SVG), every value a number or escaped. */
app.directive('bkoScope', bkoScopeDirective);
bkoScopeDirective.$inject = [];
function bkoScopeDirective() {
    var CREDIT = 'Position from adsb.lol contributors (ODbL)';
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function num(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }
    function span(m) { m = Math.abs(Math.round(m)); if (m < 60) { return m + ' min'; } var h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + r + ' min' : ''); }
    return {
        restrict: 'E',
        scope: { a: '=', f: '=', home: '@', lost: '=?' },
        link: function (scope, element) {
            function draw() {
                var a = scope.a, f = scope.f || {};
                if (!a || a.k !== 'seen') { element.html(''); return; }
                var to = (f.route && f.route.to) || {}, loc = !!(f.route && (f.route.local || f.route.circuits)), hasDest = !loc && to.x_nm != null && to.y_nm != null;
                var dp = hasDest ? [num(to.x_nm), num(to.y_nm)] : null, x = num(a.x_nm), y = num(a.y_nm), ago = a._ago == null ? 0 : a._ago;
                var far = Math.max(3, Math.sqrt(x * x + y * y) * 1.35);
                if (dp) { far = Math.max(far, Math.min(Math.sqrt(dp[0] * dp[0] + dp[1] * dp[1]) * 1.25, 16)); }
                var ring = far <= 4 ? 1 : far <= 9 ? 2 : 5, R = 92, C = 110, k = R / far;
                function X(v) { return (C + v * k).toFixed(1); }
                function Y(v) { return (C - v * k).toFixed(1); }
                var rings = '';
                for (var r = ring; r <= far; r += ring) { rings += '<circle class="bko-scope__ring" cx="' + C + '" cy="' + C + '" r="' + (r * k).toFixed(1) + '"/><text class="bko-scope__nm" x="' + (C + 3) + '" y="' + (C - r * k - 3).toFixed(1) + '">' + r + ' nm</text>'; }
                var destSvg = '';
                if (dp) {
                    var dist = Math.max(0.01, Math.sqrt(dp[0] * dp[0] + dp[1] * dp[1])), off = dist > far, ux = dp[0] / dist, uy = dp[1] / dist, px = off ? ux * far * 0.94 : dp[0], py = off ? uy * far * 0.94 : dp[1];
                    destSvg = '<line class="bko-scope__plan" x1="' + C + '" y1="' + C + '" x2="' + X(px) + '" y2="' + Y(py) + '"/>'
                        + (off ? '<path class="bko-scope__arrow" d="M0,-6 L5,5 L-5,5 Z" transform="translate(' + X(px) + ',' + Y(py) + ') rotate(' + (Math.atan2(ux, uy) * 180 / Math.PI).toFixed(0) + ')"/>'
                            : '<rect class="bko-scope__dest" x="' + (X(px) - 4) + '" y="' + (Y(py) - 4) + '" width="8" height="8" rx="2"/>')
                        + '<text class="bko-scope__lbl" x="' + X(px * (off ? 0.78 : 1)) + '" y="' + (+Y(py * (off ? 0.78 : 1)) + (py < 0 ? -8 : 16)) + '" text-anchor="middle">' + esc(to.code || '') + (off ? ' · ' + Math.round(dist) + ' nm' : '') + '</text>';
                }
                var old = ago > 10, hdg = num(a.hdg);
                var dot = '<g class="bko-scope__ac' + (old ? ' bko-scope__ac--old' : '') + '" transform="translate(' + X(x) + ',' + Y(y) + ')">' + (old ? '' : '<circle class="bko-scope__pulse" r="9"/>') + '<path d="M0,-8 L5.5,6 L0,3 L-5.5,6 Z" transform="rotate(' + hdg + ')"/></g>';
                var heard = String(a.heard_at || '').replace('T', ' ').split(' ')[1] || '';
                heard = heard.slice(0, 5);
                var alt = a.alt_ft != null ? Math.round(num(a.alt_ft)).toLocaleString('en-GB') + ' ft' : '';
                var kt = a.kt != null ? Math.round(num(a.kt)) + ' kt' : '';
                element.html('<figure class="bko-scope"><svg viewBox="0 0 220 220" role="img" aria-label="' + esc(a.say) + '">' + rings
                    + '<line class="bko-scope__axis" x1="' + C + '" y1="14" x2="' + C + '" y2="24"/><text class="bko-scope__n" x="' + C + '" y="11" text-anchor="middle">N</text>'
                    + destSvg + '<rect class="bko-scope__home" x="' + (C - 4.5) + '" y="' + (C - 4.5) + '" width="9" height="9" rx="2"/><text class="bko-scope__lbl" x="' + C + '" y="' + (C + 19) + '" text-anchor="middle">' + esc(scope.home || '') + '</text>' + dot + '</svg>'
                    + '<figcaption><b>' + esc(a.say) + '</b><span>' + [alt, kt].filter(Boolean).join(' · ') + (alt || kt ? ' · ' : '') + 'heard ' + (scope.lost ? 'at ' + heard : ago <= 0 ? 'just now' : 'at ' + heard + ', ' + span(ago) + ' ago') + '</span>'
                    + '<span class="bko-scope__warn">' + (old ? 'This is where it WAS. Nothing has heard it since.' : 'From a ground station that heard it. It can stop at any moment.') + '</span>'
                    + '<span class="bko-credit">' + CREDIT + '</span></figcaption></figure>');
            }
            scope.$watch(function () { var a = scope.a; return a ? [a.k, a.heard_at, a._ago, a.x_nm, a.y_nm, !!scope.lost].join('|') : ''; }, draw);
        }
    };
}

/* ═════════════ the page ═════════════ */
app.controller('McTodayController', McTodayController);
McTodayController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$interval', '$timeout', '$window', '$document', '$q', 'McTodayV2Data', 'McClub', 'McRoles', 'McFmt', 'ToastService'];
function McTodayController($scope, $rootScope, $state, $stateParams, $interval, $timeout, $window, $document, $q, McTodayV2Data, McClub, McRoles, McFmt, ToastService) {
    var vm = this, D = McTodayV2Data;
    var OFFICE_WORDS = 'Ops staff, admins and super admins';
    var POLL_S = 30, RETRY_S = 10;
    var TPL_ORDER = ['bookin', 'where', 'call'];
    var TPL_LABEL = { bookin: 'Please book in', where: 'When are you back?', call: 'Ring the office' };
    var WHY = ['Weather', 'A problem with the aircraft', 'Pilot not well', 'The airfield said no', 'Booked out by mistake', 'Something else'];
    var offset = 0;             // server club clock − this screen's clock (ms): due-back times count on the screen's own clock
    var heardAt = 0;            // when this screen last heard from ToAviate (this screen's ms)
    var pollTimer = null, tick = null, previewTimer = null, flashTimer = null, backTimer = null, alive = true;
    var seenOverdue = null;     // the overdue flights already known (for the chime)

    vm.fmt = McFmt;
    vm.club = clubId();
    vm.loading = true;
    vm.err = null;              // { icon, title, text, retry }
    vm.d = null;                // the day read
    vm.lost = null;             // { since: 'HH:MM' } while the connection is down
    vm.trying = false;
    vm.backOnline = false;
    vm.checking = false;
    vm.sec = 0;
    vm.row = null;              // the opened flight (out now / to book in)
    vm.nrow = null;             // the opened booking (next)
    vm.drow = null;             // the opened row of today so far
    vm.df = 'all';              // today so far: all | chase | in | can
    vm.looking = null;          // the flight being looked up on ADS-B
    vm.looked = {};             // flights looked up on this visit (an overdue row looks itself up once)
    vm.nok = {};                // flight id → { user_id: [nok rows] } shown on this visit
    vm.nokBusy = null;
    vm.flash = null;            // a row just changed: one flash
    vm.findIn = null;           // the "Where is …?" block just opened: one entrance
    vm.alarmIn = false;
    vm.dlg = null;              // 'ac' | 'msg' | 'due' | 'bookin' | 'cancel'
    vm.G = {};                  // the open dialog's state
    vm.phone = false;
    vm.WHY = WHY;
    vm.TPL_ORDER = TPL_ORDER;
    vm.TPL_LABEL = TPL_LABEL;
    vm.me = myName();
    vm.who = [
        ['ops', 'see everyone who is out with their numbers, ring or message a crew, change a due-back time, book in for a crew, cancel a book-out that never flew, <b>say an aircraft has not returned, start the overdue actions and stand down</b>, and <b>open, move or cancel a booking</b> on the scheduler (overrides stay with the admins)'],
        ['manager', 'the same, and the overrides on the scheduler'], ['superadmin', 'the same, and the overrides on the scheduler'],
        ['instructor', 'see everything here, look an aircraft up and ring anyone; book in for a crew or cancel a book-out that never flew, on any flight; change the due-back time of <b>the flights they are on</b>. They can’t mark an aircraft as not returned: they see it once the office has', 'part'],
        ['member', 'don’t see this page. Their own flight is on My Account, with the same due-back time (their “Return by”)', 'no']
    ];
    vm.OFFICE_WORDS = OFFICE_WORDS;

    /* ── public ── */
    vm.reload = function () { load(false); };
    vm.refresh = refresh;
    vm.tryNow = tryNow;
    vm.jump = jump;
    vm.needGo = needGo;
    vm.openRow = openRow;
    vm.toggleRow = toggleRow;
    vm.toggleNrow = function (b) { vm.nrow = vm.nrow === b.id ? null : b.id; };
    vm.toggleDrow = function (x) { var k = x.type + x.id; vm.drow = vm.drow === k ? null : k; };
    vm.setDf = function (k) { vm.df = k; };
    vm.look = look;
    vm.toggleNok = toggleNok;
    vm.press = press;
    vm.acOpen = acOpen;
    vm.close = close;
    vm.openMsg = openMsg;
    vm.pickTpl = pickTpl;
    vm.sendMsg = sendMsg;
    vm.openDue = openDue;
    vm.dueStep = dueStep;
    vm.dueAdd = dueAdd;
    vm.saveDue = saveDue;
    vm.openBookin = openBookin;
    vm.goBookin = goBookin;
    vm.openCancel = openCancel;
    vm.cancelWhy = function (w) { vm.G.why = w; vm.G.err = ''; };
    vm.goCancel = goCancel;
    vm.chime = chime;
    vm.go = go;
    vm.tel = function (n) { return 'tel:' + String(n || '').replace(/[^0-9+]/g, ''); };
    vm.hm = hm;
    vm.span = span;
    vm.t = function (s) { return McFmt.time(s); };
    vm.canOps = function () { return McRoles.can('ops', vm.club); };
    /* Back: Manage Club for the office; an instructor (who reaches this page from the Instructor Dashboard and can't open
       Manage Club) goes back there. Before the read answers, the roles the guard already read decide (review fix 20 Nov). */
    function instructorOnly() {
        if (vm.d && vm.d.can) { return !vm.d.can.office; }
        var staff = !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff());
        return !!vm.club && !staff && !McClub.holds(vm.club, 'ops');
    }
    vm.backTo = function () { return instructorOnly() ? 'dashboard.manage_user' : ''; };
    vm.backLabel = function () { return instructorOnly() ? 'Instructor Dashboard' : ''; };
    vm.canSafety = function () { return McRoles.can('admin', vm.club) || McRoles.is('sms_post', vm.club); };
    vm.homeTower = function () { return ((vm.d && vm.d.home && (vm.d.home.short || vm.d.home.name)) || 'The home') + ' tower'; };
    /* the airfields' numbers (ToAviate staff set them; owner 21 Nov 2026, Q53): null = none on file */
    vm.homeTel = function (f) { return (f && f.tower && f.tower.airfield && f.tower.airfield.tel) || (vm.d && vm.d.home && vm.d.home.tel) || null; };
    vm.destTel = function (f) { return (f && f.route && f.route.to && f.route.to.tel) || null; };
    vm.barSub = function () {
        return (vm.dayLabel || McFmt.day(McFmt.today())) + (vm.phone ? ' · who is out, and who goes next' : ' · who is out, who goes next, and what still needs booking in');
    };
    vm.rowCls = function (f) {
        return 'ta-row bko-anchor' + (f._rowCls ? ' ' + f._rowCls : '') + (vm.row === f.id ? ' ta-row--open' : '') + (vm.flash === f.id ? ' bko-row--flash' : '');
    };
    /* next of kin: inline once the overdue actions are open (stage 2), else after "Show next of kin" (recorded) */
    vm.kinOf = function (f, a) { var m = f._kin || vm.nok[f.id]; return m ? m[a.user_id] : undefined; };
    vm.kinCount = function (f, a) { var l = vm.kinOf(f, a); return l ? l.length : 0; };
    vm.kinShown = function (f) { return !!(f._kin || vm.nok[f.id]); };
    /* an ADS-B position is drawn in an opened flight only when one exists and it is the newest thing known (not on a late
       flight: its "Where is …?" draws it; not on a flight that is back) */
    vm.scope3 = function (f) { return f.state.k !== 'back' && !f._late && !!f.where && f.where.src === 'adsb' && !!f.adsb && f.adsb.k === 'seen' && vm.looking !== f.id; };
    vm.adsbLine = function (f) { return f.state.k !== 'back' && !f._late && !vm.scope3(f); };
    vm.tplOn = function (k) { return vm.G.tpl === k && vm.G.f && vm.G.text === tplText(k, vm.G.f); };
    vm.clearErr = function (min, field) { if (vm.G.err && String(vm.G[field] || '').trim().length >= min) { vm.G.err = ''; } };

    /* ═══ start ═══ */
    var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
    function onMq() { $scope.$evalAsync(function () { vm.phone = !!(mq && mq.matches); }); }
    if (mq) { vm.phone = !!mq.matches; if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }

    if (!vm.club) {
        vm.loading = false;
        vm.err = { icon: 'fa-user-lock', title: 'Not one of your pages', text: 'This page is for a club’s ops desk: Ops staff, admins, super admins, and the club’s instructors.', retry: false };
    } else {
        McRoles.load(vm.club);
        load(false).then(function () { arrive(); });
    }
    tick = $interval(onTick, 1000);
    $document[0].addEventListener('visibilitychange', onVisible);
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () {
        alive = false;
        $interval.cancel(tick);
        if (pollTimer) { $timeout.cancel(pollTimer); }
        if (previewTimer) { $timeout.cancel(previewTimer); }
        if (flashTimer) { $timeout.cancel(flashTimer); }
        if (backTimer) { $timeout.cancel(backTimer); }
        $document[0].removeEventListener('visibilitychange', onVisible);
        $document[0].removeEventListener('keydown', onKey);
        if (mq) { if (mq.removeEventListener) { mq.removeEventListener('change', onMq); } else if (mq.removeListener) { mq.removeListener(onMq); } }
    });

    /* which club: the Manage Club club when this person works the Ops area there; else the club they instruct at */
    function clubId() {
        var u = ($rootScope.globals && $rootScope.globals.currentUser) || {}, acc = u.access || {}, inst = (acc.instructor || []).map(String);
        var staff = !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff());
        var c = McClub.id('ops');
        if (c && (staff || McClub.holds(c, 'ops'))) { return +c; }
        if (u.current_club_instructor && inst.indexOf(String(u.current_club_instructor)) > -1) { return +u.current_club_instructor; }
        if (inst.length) { return +inst[0]; }
        return +c || 0;
    }
    function myName() {
        var u = ($rootScope.globals && $rootScope.globals.currentUser) || {};
        return ((u.first_name || '') + ' ' + (u.last_name || '')).trim() || 'you';
    }

    /* ═══ the clock ═══ */
    function nowMs() { return Date.now() + offset; }
    function ms(s) { var d = McFmt.pd(s); return d ? d.getTime() : 0; }
    function minsFromNow(s) { return Math.round((ms(s) - nowMs()) / 60000); }
    function nowHM() { var d = new Date(nowMs()); return McFmt.p2(d.getHours()) + ':' + McFmt.p2(d.getMinutes()); }
    function hm(m) { m = Math.max(0, Math.round(+m || 0)); return Math.floor(m / 60) + ':' + McFmt.p2(m % 60); }
    function span(m) { m = Math.abs(Math.round(+m || 0)); if (m < 60) { return m + ' min'; } var h = Math.floor(m / 60), r = m % 60; return h + ' h' + (r ? ' ' + r + ' min' : ''); }
    function onTick() {
        if (!vm.d) { return; }
        vm.sec = Math.max(0, Math.round((Date.now() - heardAt) / 1000));
        if (vm.sec % 10 === 0 || vm.lost) { clockWords(); }
    }
    function onVisible() { if (!$document[0].hidden && vm.d && !vm.lost) { $scope.$evalAsync(function () { schedulePoll(0); }); } }
    function onKey(e) {
        if (e.key !== 'Escape' || !vm.dlg) { return; }
        $scope.$evalAsync(function () { close(); });
    }

    /* ═══ the read ═══ */
    function load(quiet) {
        if (!quiet) { vm.loading = !vm.d; vm.err = null; }
        else { vm.busy = true; }
        return D.day(vm.club).then(function (res) {
            vm.busy = false;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR' && vm.d) { goLost(); return; }
                if (quiet && vm.d) { return; }
                vm.loading = false;
                vm.err = refusal(res);
                return;
            }
            vm.loading = false;
            vm.err = null;
            heard(res.now);
            apply(res);
            schedulePoll(POLL_S);
        });
    }
    function refusal(res) {
        if (res.error === 'FORBIDDEN' || res.error === 'NOT_A_MEMBER') {
            return { icon: 'fa-user-lock', title: 'Not one of your pages', text: res.message || 'This page is for a club’s ops desk: Ops staff, admins, super admins, and the club’s instructors.', retry: false };
        }
        if (res.error === 'NOT_FOUND') { return { icon: 'fa-question-circle', title: 'This club could not be found', text: 'Choose another club in the bar at the top.', retry: false }; }
        return { icon: 'fa-plug', title: 'Today’s flights could not be loaded', retry: true,
            text: 'This screen could not reach ToAviate, so it can’t say who is out. Nothing is wrong with the flights themselves: book-outs and book-ins made on other devices are safe. Check this computer’s connection, then try again.' };
    }
    function heard(serverNow) {
        var s = ms(serverNow);
        if (s) { offset = s - Date.now(); }
        heardAt = Date.now();
        vm.sec = 0;
    }
    function apply(res) {
        var wasOpen = vm.row;
        vm.d = res;
        McClub.setTitle(vm.club, res.club);
        if (res.rules) { POLL_S = +res.rules.poll_seconds || 30; RETRY_S = +res.rules.retry_seconds || 10; }
        decorate();
        chimeCheck();
        if (wasOpen && !findFlight(wasOpen)) { vm.row = null; }
    }

    /* ═══ the 30-second check (and the lost connection) ═══ */
    function schedulePoll(sec) {
        if (pollTimer) { $timeout.cancel(pollTimer); }
        if (!alive) { return; }
        pollTimer = $timeout(poll, Math.max(0, sec) * 1000);
    }
    function poll() {
        pollTimer = null;
        if (!alive || !vm.d) { return; }
        if (vm.lost) { tryNow(); return; }
        if ($document[0].hidden) { schedulePoll(POLL_S); return; }
        vm.checking = true;
        D.version(vm.club).then(function (res) {
            vm.checking = false;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                schedulePoll(POLL_S);
                return;
            }
            if (res.version && res.version !== vm.d.version) { load(true); return; }
            heard(res.now);
            clockWords();
            schedulePoll(POLL_S);
        });
    }
    function refresh() {
        if (vm.lost) { tryNow(); return; }
        load(true).then(function () { if (vm.d && !vm.lost) { ToastService.success('Up to date', 'As of ' + nowHM() + ', club time.'); } });
    }
    function goLost() {
        if (!vm.lost) {
            var d = new Date(heardAt + offset);
            vm.lost = { since: McFmt.p2(d.getHours()) + ':' + McFmt.p2(d.getMinutes()), at: heardAt };
            clockWords();
        }
        vm.trying = false;
        schedulePoll(RETRY_S);
    }
    function tryNow() {
        if (vm.trying) { return; }
        vm.trying = true;
        D.day(vm.club).then(function (res) {
            vm.trying = false;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                vm.lost = null; schedulePoll(POLL_S); return;
            }
            vm.lost = null;
            heard(res.now);
            apply(res);
            vm.backOnline = nowHM();
            if (backTimer) { $timeout.cancel(backTimer); }
            backTimer = $timeout(function () { vm.backOnline = false; }, 8000);
            schedulePoll(POLL_S);
        });
    }
    vm.lostAgo = function () { var m = vm.lost ? (Date.now() - vm.lost.at) / 60000 : 0; return m < 1 ? 'under a minute' : span(m); };

    /* ═══ the words, worked out once per read (never a new object per digest) ═══ */
    function rank(s) {
        if (!s) { return 9; }
        return s.k === 'overdue' ? (s.stage ? -1 : 0) : s.k === 'back' ? 1 : s.k === 'away' ? (s.late ? 1.5 : 5) : s.k === 'now' ? 1.8 : s.k === 'soon' ? 2 : 4;
    }
    function isLate(s) { return !!s && (s.k === 'overdue' || !!s.late); }
    function initials(n) { return String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
    function place(a) { return a ? (a.short || a.name || a.code || '') : ''; }
    function lc1(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
    function decorate() {
        var d = vm.d;
        d.fleet = d.fleet || []; d.out = d.out || []; d.next = d.next || []; d.done = d.done || [];
        d.out.forEach(decorateFlight);
        d.next.forEach(decorateBooking);
        d.done.forEach(decorateDone);
        d.fleet.forEach(decoratePlane);
        var sorted = d.out.slice().sort(function (a, b) { return (rank(a.state) - rank(b.state)) || (ms(a.due) - ms(b.due)); });
        vm.outs = sorted.filter(function (f) { return f.state.k !== 'back'; });
        vm.chase = sorted.filter(function (f) { return f.state.k === 'back'; });
        vm.alarms = d.out.filter(function (f) { return f.state.k === 'overdue' && f.state.stage === 2; });
        vm.fin = d.done.filter(function (x) { return x.type !== 'cancelled'; });
        vm.cans = d.done.filter(function (x) { return x.type === 'cancelled'; });
        vm.flownToday = vm.fin.reduce(function (n, x) { return n + (+x.flown_minutes || 0); }, 0);
        vm.onBoard = vm.outs.reduce(function (n, f) { return n + (+f.pob || 0); }, 0);
        vm.nOut = d.fleet.filter(function (p) { return p.now && p.now.out; }).length;
        vm.nCant = d.fleet.filter(function (p) { return p.now && p.now.k === 'cant'; }).length;
        vm.nextNeeds = d.next.filter(function (b) { return b.state && b.state.grp === 'needs'; }).length;
        vm.jumpOut = vm.alarms.length || vm.outs.some(function (f) { return f.state.k === 'overdue' && f.state.stage; }) ? 'is-bad' : vm.outs.some(function (f) { return f.state.k === 'overdue'; }) ? 'is-warn' : '';
        vm.isNew = !d.fleet.length && !d.out.length && !d.next.length && !d.done.length;
        vm.dayLabel = McFmt.day(d.today);
        vm.needs = (d.needs || []).map(function (n) {
            return { tone: n.tone === 'now' ? 'bad' : n.tone, icon: n.icon, t: n.text, s: n.sub, go: n.go, params: n.params || {}, flight_id: n.flight_id, booking_id: n.booking_id, status: n.status };
        });
        vm.okText = d.out.length ? 'Nothing needs you: everyone who is out is within their time' : 'Nothing needs you: nothing is out';
        vm.outWords = vm.outs.length ? McFmt.plural(vm.outs.length, 'aircraft', 'aircraft') + ' · ' + McFmt.plural(vm.onBoard, 'person', 'people') + ' on board' : 'Nothing is booked out';
        var nx = d.next[0];
        vm.emptyOut = nx ? 'The next one out is ' + nx.plane.reg + ' at ' + nx._start + ', with ' + nx.crew_line + '. It appears here the moment it is booked out.'
            : 'Nothing else is booked today. A flight appears here the moment it is booked out.';
        var back = vm.fin.length + vm.chase.length;
        vm.doneWords = back ? McFmt.plural(back, 'flight') + ' back · ' + hm(vm.flownToday) + ' flown and booked in' : 'No flight has come back yet';
        vm.finWords = McFmt.plural(vm.fin.length, 'flight') + ' · ' + hm(vm.flownToday) + ' flown';
        vm.top = topNeed();
        clockWords();
    }
    function decorateFlight(f) {
        var s = f.state || {}, d = vm.d, p = f.plane || {}, to = (f.route && f.route.to) || {}, from = (f.route && f.route.from) || d.home || {};
        f._late = isLate(s);
        f._ac = '--ac:' + (p.colour || 'var(--ta-line-2)');
        f._edge = '--edge:' + (p.colour || 'var(--ta-brand-2)');
        f._from = from.code || (d.home && d.home.code) || '';
        f._loc = !!(f.route && (f.route.local || f.route.circuits));
        f._routeIc = f.route && f.route.circuits ? 'fa-sync-alt' : f._loc ? 'fa-undo-alt' : 'fa-plane';
        f._destB = f.route && f.route.circuits ? 'Circuits' : f._loc ? 'Local' : (to.code || '');
        f._destS = f._loc ? 'back to ' + place(from.code === (d.home && d.home.code) ? d.home : from) : place(to);
        f._routeWords = (f.route && f.route.words) || '';
        f._cap = f.captain || (f.aboard || [])[0] || { name: '', first: '' };
        f._pilot = f.pilot || f._cap;
        f._dueHM = McFmt.time(f.due);
        f._bookedOut = McFmt.time(f.booked_out_at);
        f._rowCls = s.tone === 'bad' ? 'bko-row--bad' : f._late ? 'bko-row--warn' : '';
        f._pillCls = 'ta-pill--' + (s.tone || 'info');
        f._ab = (f.aboard || []).map(function (a) {
            return angular.extend({}, a, { inst: /^Instructor/.test(a.role || ''), ini: initials(a.name), roleLc: lc1(a.role) });
        });
        f._tower = f.tower ? { w: f.tower.w, cls: 'ta-pill--' + (f.tower.tone || 'info'), ic: f.tower.ic || 'fa-broadcast-tower' } : null;
        f._events = (f.events || []).map(function (e) { return { t: McFmt.time(e.at), text: e.text, sub: e.sub }; });
        var c = f.check;
        f._check = c ? { fuel: gal(c.fuel_gal), oil: c.oil_qt != null ? (+c.oil_qt).toLocaleString('en-GB') + ' qt oil' : '', sub: [c.kind, McFmt.time(c.at), c.by && c.by.name].filter(Boolean).join(' · '), kindLc: lc1(c.kind), at: McFmt.time(c.at) } : null;
        var en = f.endurance || { src: 'none' };
        f._fuel = { src: en.src, how: en.how || '', until: McFmt.time(en.until), hm: en.minutes != null ? hm(en.minutes) : '', minutes: en.minutes };
        f._rec = f.rec ? { place: f.rec.home ? place(d.home) : place(f.rec.airfield), off: McFmt.time(f.rec.off), on: McFmt.time(f.rec.on), got: McFmt.time(f.rec.got), flown: hm(f.rec.flown_minutes), home: !!f.rec.home } : null;
        f._dueWas = f.due_was ? McFmt.time(f.due_was) : '';
        f._bookEnd = McFmt.time(f.booking_end);
        f._start = McFmt.time(f.start);
        f._stageBy = s.stage_by ? (angular.isObject(s.stage_by) ? s.stage_by.name : s.stage_by) : '';
        f._stageAt = s.stage_at ? McFmt.time(s.stage_at) : '';
        f._nudged = f.nudged_at ? McFmt.time(f.nudged_at) : '';
        f._since = s.since ? McFmt.time(s.since) : '';
        f._noteBy = (f.booked_out_by && f.booked_out_by.first) || (f._pilot && f._pilot.first) || '';
        f._planned = String(f._routeWords || '').replace(/^To /, 'to ').replace(/^Local/, 'a local').replace(/^Circuits/, 'circuits');
        f._routeLc = String(f._routeWords || '').replace(/^To /, 'to ');
        f._kin = f.nok ? nokMap(f.nok) : null;
        f._canMsg = !!(f.can && f.can.message);
        if (f.adsb && f.adsb.k === 'seen' && f.adsb.heard_at) { f.adsb._heard = McFmt.time(f.adsb.heard_at); }
        if (f.adsb && f.adsb.looked_at) { f.adsb._looked = McFmt.time(f.adsb.looked_at); }
        if (f.adsb && f.adsb.k !== 'ask' && f.adsb.k !== 'nohex') { vm.looked[f.id] = true; }
    }
    function nokMap(rows) { var m = {}; (rows || []).forEach(function (r) { m[r.user_id] = r.nok || []; }); return m; }
    function gal(n) { return n == null ? '' : (Math.round((+n) * 10) / 10).toLocaleString('en-GB') + ' US gal'; }
    function decorateBooking(b) {
        var p = b.plane || {};
        b._ac = '--ac:' + (p.colour || 'var(--ta-line-2)');
        b._start = McFmt.time(b.start);
        b._end = McFmt.time(b.end);
        b._pillCls = 'ta-pill--' + ((b.state && b.state.tone) || 'muted');
    }
    function decorateDone(x) {
        var p = x.plane || {};
        x._ac = '--ac:' + (p.colour || 'var(--ta-line-2)');
        x._key = x.type + x.id;
        if (x.type === 'cancelled') {
            x._when = McFmt.time(x.cancelled_at);
            x._out = McFmt.time(x.booked_out_at);
            x._by = (x.cancelled_by && x.cancelled_by.name) || 'the office';
        } else {
            x._when = McFmt.time(x.on);
            x._off = McFmt.time(x.off);
            x._flown = hm(x.flown_minutes);
            x._inAt = x.in_at ? McFmt.time(x.in_at) : '';
            x._by = x.for_crew ? ((x.in_by && x.in_by.name) || 'the office') + ', for ' + x.for_crew.name : ((x.in_by && x.in_by.name) || '');
            x._ldg = McFmt.plural(+x.landings || 0, 'landing');
        }
    }
    function decoratePlane(p) {
        var n = p.now || {};
        p._ac = '--ac:' + (p.colour || 'var(--ta-line-2)');
        p._edge = '--edge:' + (p.colour || 'var(--ta-brand-2)');
        p._cls = n.out ? 'bko-ac--out' + (n.tone === 'bad' ? ' bko-ac--bad bko-ac--overdue' : n.tone === 'warn' ? ' bko-ac--warn' : n.k === 'soon' || n.k === 'now' ? ' bko-ac--pend' : '') : 'bko-ac--' + (n.tone || 'good');
    }
    /* the words that follow the clock: "in 40 min" / "10 min ago", how far through its time, an ADS-B sighting's age */
    function clockWords() {
        if (!vm.d) { return; }
        vm.nowHM = nowHM();
        (vm.d.out || []).forEach(function (f) {
            var s = f.state || {}, m = minsFromNow(f.due);
            f._dueS = m < 0 ? span(-m) + ' ago' : 'in ' + span(m);
            f._dueTone = s.tone === 'bad' ? 'bad' : f._late ? 'warn' : s.k === 'soon' || s.k === 'now' ? 'pend' : '';
            var a = ms(f.booked_out_at), b = ms(f.due), n = nowMs();
            f._pv = '--v:' + Math.max(4, Math.min(100, Math.round(((n - a) / Math.max(60000, b - a)) * 100))) + '%';
            if (s.late || s.k === 'overdue') { f._lateW = span(Math.max(0, -m)); }
            if (f.adsb && f.adsb.k === 'seen' && f.adsb.heard_at) { f.adsb._ago = Math.max(0, -minsFromNow(f.adsb.heard_at)); }
            f._adsbW = adsbWords(f);
            f._where = whereOf(f);
            f._whereLc = lc1(f._where.t);
            f._noHeard = noHeard(f);
        });
    }
    /* "Nothing has heard G-…": what the tracker and ADS-B have (not) said, for a flight said not to have returned */
    function noHeard(f) {
        var a = f.adsb || { k: 'ask' };
        var trk = f._rec ? 'Its tracker has sent nothing since ' + f._rec.on + ', ' : f.plane && f.plane.tracked ? 'Its tracker has sent no record, ' : 'It has no tracker, ';
        return trk + (a.k === 'unseen' ? 'and it was not seen on ADS-B' + (a._looked ? ' when looked up at ' + a._looked : '') + '.'
            : a.k === 'nohex' ? 'and there is no ADS-B address on file to look for.'
            : a.k === 'spent' ? 'and the ADS-B look-ups are used up for today: use the link.'
            : a.k === 'ask' ? 'and it has not been looked up on ADS-B yet.'
            : 'and ADS-B is not looked up here: use the link.');
    }
    function whereOf(f) {
        var w = f.where || { src: 'typed', t: f._routeWords, s: '', ic: 'fa-keyboard' };
        if (w.src === 'adsb' && f.adsb && f.adsb.k === 'seen') {
            var ago = f.adsb._ago || 0;
            return { src: 'adsb', t: w.t, ic: w.ic, s: 'ADS-B · heard ' + (vm.lost ? 'at ' + f.adsb._heard : ago <= 0 ? 'just now' : span(ago) + ' ago') };
        }
        return w;
    }
    function adsbWords(f) {
        var a = f.adsb || { k: 'ask' }, reg = (f.plane && f.plane.reg) || '';
        if (a.k === 'seen') {
            var alt = a.alt_ft != null ? ', ' + Math.round(+a.alt_ft).toLocaleString('en-GB') + ' ft' : '';
            return (vm.lost ? 'Heard at ' + a._heard : 'Last heard at ' + a._heard + ', ' + span(a._ago || 0) + ' ago') + ': ' + (a.say || 'heard') + alt + '.';
        }
        if (a.k === 'unseen') { return (a._looked ? 'Looked up at ' + a._looked + ': not seen.' : 'Not seen.') + ' Not every aircraft shows: it needs ADS-B out, switched on, and a ground station in range.'; }
        if (a.k === 'nohex') { return 'No ADS-B address is on file for ' + reg + ', so it can’t be looked for.'; }
        if (a.k === 'spent') { return 'ADS-B look-ups are used up for today: use the link.'; }
        if (a.k === 'error') { return 'ADS-B could not be reached just now: use the link.'; }
        if (a.k === 'off') { return 'ADS-B is not looked up from this server: use the link. Many aircraft never show there either.'; }
        return 'Not looked up yet.';
    }
    function topNeed() {
        var n = (vm.needs || [])[0];
        if (!n || !n.flight_id) { return null; }
        var f = findFlight(n.flight_id);
        if (!f) { return null; }
        var s = f.state, reg = f.plane.reg, k = s.k;
        return {
            f: f, k: k,
            hint: k === 'overdue' ? (s.stage ? reg + ' not returned' : reg + ' overdue') : k === 'back' ? reg + ' to book in' : reg + ' late back',
            act: k === 'back' ? 'nudge' : k === 'overdue' && !s.stage ? 'look' : 'ring'
        };
    }
    function findFlight(id) { return ((vm.d && vm.d.out) || []).filter(function (f) { return String(f.id) === String(id); })[0] || null; }
    function findBooking(id) { return ((vm.d && vm.d.next) || []).filter(function (b) { return String(b.id) === String(id); })[0] || null; }
    vm.findFlight = findFlight;
    vm.bookingsOn = function (planeId) { return ((vm.d && vm.d.next) || []).filter(function (b) { return b.plane && +b.plane.id === +planeId; }); };
    vm.nextOn = function (planeId) { return vm.bookingsOn(planeId)[0] || null; };

    /* ═══ arriving from "Needs you" elsewhere (?flight= / ?booking=) ═══ */
    function arrive() {
        if (!vm.d) { return; }
        if ($stateParams.flight && findFlight($stateParams.flight)) { openRow(+$stateParams.flight, true); }
        else if ($stateParams.booking && findBooking($stateParams.booking)) { vm.nrow = +$stateParams.booking; scrollTo('bko-n-' + $stateParams.booking); }
        if ($stateParams.flight || $stateParams.booking) { $state.go('.', { flight: null, booking: null }, { notify: false, location: 'replace' }); }
    }

    /* ═══ moving about the page ═══ */
    function scrollTo(id) {
        $timeout(function () { var el = $document[0].getElementById(id); if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 60);
    }
    function jump(id) { scrollTo(id); }
    function flash(id) {
        vm.flash = id;
        if (flashTimer) { $timeout.cancel(flashTimer); }
        flashTimer = $timeout(function () { vm.flash = null; vm.findIn = null; vm.alarmIn = false; }, 1700);
    }
    function needGo(item) {
        if (item.flight_id || (item.params && item.params.flight)) {
            var id = item.flight_id || item.params.flight;
            vm.df = 'all';
            openRow(+id, true);
            return;
        }
        var b = item.booking_id || (item.params && item.params.booking);
        if (b) { vm.nrow = +b; scrollTo('bko-n-' + b); }
    }
    /* opening a flight that is OVERDUE (or late and landed away) looks it up on ADS-B by itself, once per visit */
    function openRow(id, scroll) {
        var f = findFlight(id);
        vm.row = id;
        if (!f) { return; }
        vm.findIn = id;
        if (scroll) { flash(id); scrollTo((f.state.k === 'back' ? 'bko-c-' : 'bko-f-') + id); }
        if (f._late && f.adsb && f.adsb.k === 'ask' && !vm.looked[f.id] && !vm.lost) { look(f); }
    }
    function toggleRow(f) {
        if (vm.row === f.id) { vm.row = null; return; }
        openRow(f.id, false);
    }

    /* ═══ ADS-B, asked for ═══ */
    function look(f) {
        if (vm.looking || vm.lost || !f || !f.plane || !f.plane.has_hex) { return; }
        vm.looking = f.id;
        vm.looked[f.id] = true;
        var t0 = Date.now();
        D.adsb(vm.club, f.id).then(function (res) {
            // a short wait reads as a look-up, not a flicker (the mockup's 900 ms)
            return $timeout(function () { return res; }, Math.max(0, 700 - (Date.now() - t0)));
        }).then(function (res) {
            vm.looking = null;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                ToastService.handledInline();
                ToastService.error('ADS-B', res.message || 'The look-up did not work.');
                return;
            }
            var cur = findFlight(f.id) || f;
            cur.adsb = angular.extend({}, res, { looked_at: res.looked_at || null });
            if (cur.adsb.looked_at) { cur.adsb._looked = McFmt.time(cur.adsb.looked_at); }
            if (cur.adsb.k === 'seen' && cur.adsb.heard_at) { cur.adsb._heard = McFmt.time(cur.adsb.heard_at); }
            // 21 Nov 2026 (owner, Q51): a sighting is "where is the aircraft" only: it never makes the flight flown,
            // never hides Cancel and never changes a status (those follow the tracker's record, from the server)
            clockWords();
            // the server keeps the answer on the flight: read the day again so "last known" follows it
            if (res.k === 'seen' || res.k === 'unseen') { load(true); }
        });
    }

    /* ═══ next of kin, behind a press (the showing is recorded) ═══ */
    function toggleNok(f) {
        if (vm.nok[f.id]) { delete vm.nok[f.id]; return; }
        vm.nokBusy = f.id;
        D.nok(vm.club, f.id).then(function (res) {
            vm.nokBusy = null;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                ToastService.handledInline();
                ToastService.error('Next of kin not shown', res.message || 'Try again.');
                return;
            }
            vm.nok[f.id] = nokMap(res.nok);
            vm.flash = null;
        });
    }

    /* ═══ the two presses, and the way back (the office only; the server refuses anyone else) ═══ */
    function press(f, action) {
        if (vm.lost || !f) { return; }
        D.press(vm.club, f.id, action).then(function (res) {
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                ToastService.handledInline();
                ToastService.error(action === 'stand_down' ? 'Not stood down' : 'Not marked', res.message || 'Try again.');
                load(true);
                return;
            }
            if (res.flight) { replaceFlight(res.flight); }
            if (action === 'overdue_actions') { vm.alarmIn = true; vm.row = f.id; flash(f.id); scrollTo('bko-alarm-' + f.id); }
            else if (action === 'not_returned') { vm.row = f.id; vm.findIn = f.id; flash(f.id); }
            else { vm.row = f.id; flash(f.id); scrollTo('bko-f-' + f.id); ToastService.success(f.plane.reg + ' is back to “Overdue”', 'Nothing else has changed.'); }
            load(true);
        });
    }
    function replaceFlight(nf) {
        var d = vm.d, i;
        for (i = 0; i < d.out.length; i++) { if (String(d.out[i].id) === String(nf.id)) { d.out[i] = nf; break; } }
        decorate();
    }

    /* ═══ dialogs ═══ */
    function close() {
        if (vm.G && vm.G.busy) { return; }
        if (previewTimer) { $timeout.cancel(previewTimer); previewTimer = null; }
        vm.dlg = null; vm.G = {};
    }
    function acOpen(p) {
        var n = p.now || {};
        if (n.flight_id && findFlight(n.flight_id)) { vm.df = 'all'; openRow(n.flight_id, true); return; }
        var st = p.status || {}, tone = st.tone === 'bad' ? 'bad' : st.tone === 'warn' ? 'warn' : 'good';
        vm.G = { p: p, tone: tone, noteCls: 'ta-note--' + tone, stuck: st.tone === 'bad', nx: vm.bookingsOn(p.plane_id),
            nofly: p.nofly && st.k !== 'nofly' ? p.nofly : null, noflyDay: p.nofly ? McFmt.day(p.nofly.reported_at) : '' };
        vm.dlg = 'ac';
    }

    /* ring or message */
    function tplText(k, f) {
        var first = (f._cap && f._cap.first) || '', reg = f.plane.reg, club = (vm.d && vm.d.club) || '';
        // the ops desk's number (Settings → The club, owner 21 Nov 2026, Q53): in the text when the club has set one
        var tel = (vm.d && vm.d.desk_phone) || '', ring = tel ? ' on ' + tel : '';
        if (k === 'bookin') { return 'Hello ' + first + ', ' + reg + ' is back but not booked in. Please book it in now, so the next pilot can take it. Thank you, ' + (club ? club + ' ops desk' : 'the ops desk') + '.'; }
        if (k === 'where') { return 'Hello ' + first + ', ' + reg + ' was due back at ' + f._dueHM + '. Please ring the ops desk' + ring + ' as soon as you see this.'; }
        return 'Hello ' + first + ', please ring the ops desk' + ring + ' when you are on the ground.';
    }
    function openMsg(f, tpl) {
        var s = f.state || {};
        tpl = tpl || (s.k === 'back' ? 'bookin' : f._late ? 'where' : 'call');
        vm.G = { f: f, tpl: tpl, text: tplText(tpl, f), err: '', note: '' };
        vm.dlg = 'msg';
    }
    function pickTpl(k) { var G = vm.G; G.tpl = k; G.text = tplText(k, G.f); G.err = ''; G.note = ''; }
    function sendMsg() {
        var G = vm.G, f = G.f, txt = String(G.text || '').trim();
        if (vm.lost) { return; }
        if (!txt) { G.err = 'Write the message first, or pick one of the three above.'; return; }
        var body = { text: txt, to: f._cap && f._cap.id };
        if (G.tpl && txt === tplText(G.tpl, f)) { body.tpl = G.tpl; }
        G.note = '';
        D.message(vm.club, f.id, body).then(function (res) {
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { G.note = 'The message could not be sent: this screen has no connection. Ringing still works.'; goLost(); return; }
                ToastService.handledInline();
                if (res.error === 'VALIDATION_ERROR' && res.field === 'text') { G.err = res.message || 'Write the message first.'; return; }
                G.note = res.message || 'The message could not be sent. Ring instead.';
                return;
            }
            var to = (res.to && res.to.first) || (f._cap && f._cap.first) || '';
            close();
            vm.row = f.id; flash(f.id);
            ToastService.success('Sent to ' + to + ' as a text', res.nudged_at ? 'Nudged to book in at ' + McFmt.time(res.nudged_at) + '.' : 'It is kept on the flight with your name.');
            load(true);
        });
    }

    /* change the due-back time (the dialog draws from the server's preview: moves_booking, clashes) */
    function dayMin(s) { var t = McFmt.pd(s), b = McFmt.pd(vm.d.today); return t && b ? Math.round((t - b) / 60000) : 0; }
    function nowMin() { var b = McFmt.pd(vm.d.today); return b ? Math.floor((nowMs() - b.getTime()) / 60000) : 0; }
    function minHM(m) { m = ((m % 1440) + 1440) % 1440; return McFmt.p2(Math.floor(m / 60)) + ':' + McFmt.p2(m % 60); }
    function minAt(m) { return McFmt.addDays(vm.d.today, Math.floor(m / 1440)) + ' ' + minHM(m); }
    function openDue(f) {
        if (vm.lost) { return; }
        var floor5 = Math.ceil(nowMin() / 5) * 5, base = Math.max(dayMin(f.due), floor5);
        vm.G = { f: f, base: base, t: base + 30, why: '', err: '', atErr: '', p: null, loading: true, overdue: f.state.k === 'overdue' };
        vm.dlg = 'due';
        dueWords();
        preview();
    }
    function dueStep(n) { var G = vm.G, lo = Math.ceil(nowMin() / 5) * 5 + 5; G.t = Math.max(lo, G.t + n); G.atErr = ''; dueWords(); preview(); }
    function dueAdd(m) { var G = vm.G; G.t = G.base + m; G.atErr = ''; dueWords(); preview(); }
    vm.dueMinusOff = function () { return vm.G.t - 15 <= nowMin(); };
    function preview() {
        var G = vm.G, f = G.f, t = G.t;
        G.loading = true;
        if (previewTimer) { $timeout.cancel(previewTimer); }
        previewTimer = $timeout(function () {
            previewTimer = null;
            D.duePreview(vm.club, f.id, minAt(t)).then(function (res) {
                if (vm.dlg !== 'due' || vm.G !== G || G.t !== t) { return; }
                G.loading = false;
                if (!res.success) {
                    if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                    G.p = null; G.atErr = res.message || 'That time can’t be used.';
                    return;
                }
                G.p = res;
                dueWords();
            });
        }, 250);
    }
    function dueWords() {
        var G = vm.G, f = G.f, p = G.p, nu = minHM(G.t), was = f._dueHM, me = vm.me, now = nowHM();
        var first = (f._cap && f._cap.first) || '', inst = f.instructor && f.instructor.name;
        G.nu = nu; G.was = was;
        G.from = span(G.t - nowMin()) + ' from now';
        G.chips = [30, 60, 120].map(function (m) { return { m: m, t: m < 60 ? '+' + m + ' min' : '+' + (m / 60) + ' h', on: G.t === G.base + m }; });
        G.placeholder = 'e.g. ' + first + ' rang at ' + now + ': stopping for fuel';
        if (!p) { return; }
        var start = McFmt.time(p.booking && p.booking.start) || f._start, end = McFmt.time(p.booking && p.booking.end) || f._bookEnd, newEnd = McFmt.time(p.booking && p.booking.new_end) || nu;
        var hist = [null, 'quiet', 'Kept on the flight: ' + E(me) + ', ' + now + ', and what they said.'];
        G.moves = !!p.moves_booking;
        G.btn = G.moves ? 'Move due back and the booking to ' + nu : 'Move due back to ' + nu;
        if (p.moves_booking) {
            G.title = p.earlier ? 'What this changes: the booking gets shorter' : 'What this changes: the booking moves with it';
            G.delta = [['Due back', was, nu], ['The booking', start + '–' + end, start + '–' + newEnd]];
            G.clashes = [];
            G.effects = [
                ['fa-check', 'ok', (p.earlier ? 'An earlier time shortens the booking, and frees ' + E(f.plane.reg) + ' from ' + nu + '.' : 'Nothing else needs ' + E(f.plane.reg) + (inst ? ' or ' + E(inst) : '') + ' before ' + nu + ', so the booking’s end moves too.') + ' The scheduler shows ' + start + '–' + newEnd + '.'],
                ['fa-user', 'quiet', E(first) + ' sees “Return by ' + nu + '” on their own page.'],
                ['fa-history'].concat(hist.slice(1))];
        } else if (p.free) {
            G.title = 'What this changes: the due-back time only';
            G.delta = [['Due back', was, nu], ['The booking', '', 'stays ' + start + '–' + end]];
            G.clashes = [];
            G.effects = [
                ['fa-calendar-alt', 'careful', 'The booking starts at ' + start + ', so a due-back time before then does not shorten it: only the due-back time changes.'],
                ['fa-history'].concat(hist.slice(1))];
        } else {
            var cl = p.clashes || [];
            G.title = 'What this changes: the due-back time only';
            G.delta = [['Due back', was, nu], ['The booking', '', 'stays ' + start + '–' + end]];
            G.clashes = cl.map(function (x) {
                return { t: x.t, s: x.s, pilot: x.pilot && x.pilot.phone ? x.pilot : null, nameOnly: x.pilot && !x.pilot.phone ? x.pilot : null,
                    role: x.what === 'instructor' ? 'next lesson' : 'has ' + f.plane.reg + ' next' };
            });
            var one = cl.length === 1 ? cl[0] : null, oneFirst = one && one.pilot ? one.pilot.first : '';
            G.effects = [
                ['fa-calendar-alt', 'careful', 'The booking is <b>not moved</b>: it can’t run into the next one. The aircraft will be late whatever the diary says, so only the due-back time changes.'],
                ['fa-clock', 'quiet', (one ? (oneFirst ? E(oneFirst) + '’s booking' : 'That booking') + ' is marked “' + (one.what === 'instructor' ? 'Instructor' : 'Aircraft') + ' running late”' : 'Those bookings are marked “running late”') + (one && one.other_club ? ' at the other club.' : ' under Next.') + ' Nobody is told by itself: ring them.'],
                ['fa-history'].concat(hist.slice(1))];
        }
    }
    function saveDue() {
        var G = vm.G, f = G.f, note = String(G.why || '').trim();
        if (vm.lost || G.busy) { return; }
        if (note.length < 3) { G.err = 'Say who told you and what they said: it is kept with the flight.'; focus('bko-due-why'); return; }
        G.busy = true;
        D.moveDue(vm.club, f.id, { at: minAt(G.t), note: note }).then(function (res) {
            G.busy = false;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                ToastService.handledInline();
                if (res.error === 'VALIDATION_ERROR' && res.field === 'note') { G.err = res.message; return; }
                if (res.error === 'VALIDATION_ERROR' && res.field === 'at') { G.atErr = res.message; return; }
                G.atErr = res.message || 'The due-back time was not changed.';
                return;
            }
            var nu = McFmt.time(res.due) || G.nu, reg = f.plane.reg, cl = res.clashes || [];
            vm.dlg = null; vm.G = {};
            if (res.flight) { replaceFlight(res.flight); }
            vm.row = f.id; flash(f.id); scrollTo('bko-f-' + f.id);
            ToastService.success(reg + ' is now due back at ' + nu, res.booking_moved ? 'The booking moved with it.' : cl.length ? 'The booking did not move: ring ' + ((cl[0].pilot && cl[0].pilot.first) || 'them') + '.' : 'The booking stays as it was.');
            load(true);
        });
    }
    function focus(id) { $timeout(function () { var el = $document[0].getElementById(id); if (el) { el.focus(); } }, 30); }

    /* book in for the crew: the crew's own v2 book-in form */
    function openBookin(f) {
        if (vm.lost) { return; }
        var cap = f._cap || {}, r = f._rec;
        vm.G = { f: f, eyebrow: f.plane.reg + (r ? ' · back since ' + r.on : ' · on the apron'), effects: [
            ['fa-file-alt', 'quiet', 'It opens <b>the book-in form the crew uses</b>, on this flight.'],
            // E2E 22 Nov 2026: the form OFFERS the tracker's flight at the top ("Use this flight"); it does not fill the times by itself
            r ? ['fa-satellite-dish', 'ok', 'The tracker’s record is waiting at the top of the form: brakes off ' + r.off + ', on ' + r.on + ', ' + r.flown + ' flown. Press “Use this flight”, then add the meter reading, fuel and oil.']
                : ['fa-keyboard', 'careful', 'There is no tracker record for this flight: you type the times and the meter reading. Ask ' + E(cap.first) + ', or read the aircraft’s tech log.'],
            ['fa-receipt', 'quiet', 'The flight is charged to <b>' + E((f._pilot && f._pilot.name) || cap.name) + '</b> exactly as if they had booked in themselves. You are not asked to pay.'],
            ['fa-history', 'quiet', 'The flight says “Booked in by ' + E(vm.me) + ' for ' + E(cap.name) + '”.'],
            ['fa-plane', 'ok', E(f.plane.reg) + ' is free for the next pilot the moment it is done.']] };
        vm.dlg = 'bookin';
    }
    function goBookin() {
        var G = vm.G, f = G.f;
        if (vm.lost || G.busy) { return; }
        G.busy = true;
        D.bookInFor(vm.club, f.id).then(function (res) {
            G.busy = false;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                ToastService.handledInline();
                G.note = res.message || 'The book-in form could not be opened.';
                return;
            }
            vm.dlg = null; vm.G = {};
            $state.go(res.state || 'dashboard.v2.book_in', res.params || { id: f.id });
        });
    }

    /* cancel a book-out that never flew */
    function openCancel(f) {
        if (vm.lost) { return; }
        var nx = vm.nextOn(f.plane.id), cap = f._cap || {};
        var eff = [];
        if (f._tower) { eff.push(['fa-broadcast-tower', 'quiet', E(vm.homeTower()) + '’s line for ' + E(f.plane.reg) + ' is withdrawn, with the reason.']); }
        eff.push(['fa-user-friends', 'quiet', 'The ' + McFmt.plural(+f.pob || 0, 'person', 'people') + ' on board are taken off: nobody is shown as on board.']);
        if (!cap.id || String(cap.id) !== String(myId())) { eff.push(['fa-envelope', 'quiet', E(cap.name) + ' is told it was cancelled, by whom and why.']); }
        eff.push(['fa-plane', 'ok', E(f.plane.reg) + ' shows as on the ground' + (nx && nx.pilot ? ', ready for ' + E(nx.pilot.name) + ' at ' + nx._start : '') + '.']);
        eff.push(['fa-history', 'quiet', 'Kept: ' + E(vm.me) + ', ' + nowHM() + ', and the reason.']);
        vm.G = { f: f, why: '', text: '', err: '', note: '', busy: false, step: 0,
            delta: [[E(cap.first || 'The pilot') + '’s booking', 'Booked out', 'Ready to book out again']], effects: eff,
            steps: ['Cancelling ' + f.plane.reg + '’s book-out'].concat(f._tower ? ['Telling ' + vm.homeTower() + ' it is not flying'] : []).concat(['Telling ' + (cap.first || 'the crew')]) };
        vm.dlg = 'cancel';
    }
    function myId() { var u = ($rootScope.globals && $rootScope.globals.currentUser) || {}; return u.id; }
    function goCancel() {
        var G = vm.G, f = G.f, text = String(G.text || '').trim();
        if (vm.lost || G.busy) { return; }
        if (!G.why) { G.err = 'Choose why it is not flying.'; return; }
        if (G.why === 'Something else' && !text) { G.err = 'Say what happened.'; focus('bko-can-text'); return; }
        G.busy = true; G.step = 0; G.note = '';
        var t0 = Date.now(), steps = $interval(function () { if (G.step < G.steps.length - 1) { G.step++; } }, 720);
        D.cancel(vm.club, f.id, { why: G.why, text: text }).then(function (res) {
            return $timeout(function () { return res; }, Math.max(0, 1500 - (Date.now() - t0)));
        }).then(function (res) {
            $interval.cancel(steps);
            G.busy = false;
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); G.note = 'This screen has lost its connection: nothing was cancelled.'; return; }
                ToastService.handledInline();
                if (res.error === 'VALIDATION_ERROR') { G.err = res.message || 'Choose why it is not flying.'; return; }
                if (res.error === 'FLEW') { G.flew = true; }
                G.note = res.message || 'The book-out was not cancelled.';
                return;
            }
            G.step = G.steps.length;
            var reg = f.plane.reg, cap = (f._cap && f._cap.first) || 'the crew';
            vm.dlg = null; vm.G = {};
            vm.row = null; vm.df = 'all';
            var told = [res.airfield_lines ? vm.homeTower() : '', res.told ? cap : ''].filter(Boolean);
            ToastService.success(reg + '’s book-out is cancelled', told.length === 2 ? told[0] + ' and ' + told[1] + ' have been told.' : told.length ? told[0] + ' has been told.' : 'The booking is ready to book out again.');
            load(true).then(function () {
                var x = (vm.cans || []).filter(function (c) { return String(c.id) === String(f.id) || String(c.booking_id) === String(f.booking_id); })[0];
                if (x) { vm.drow = x._key; flash(x._key); scrollTo('bko-d-' + x._key); }
            });
        });
    }
    vm.bookInInstead = function () { var f = vm.G.f; vm.G.busy = false; close(); if (f && f.can && f.can.book_in) { openBookin(f); } };

    /* the chime: one switch that saves at once (office only); this screen chimes once when a flight becomes overdue */
    function chime() {
        if (vm.lost || !vm.d || !vm.d.can || !vm.d.can.chime) { return; }
        var on = !(vm.d.settings && vm.d.settings.chime);
        D.settings(vm.club, { chime: on }).then(function (res) {
            if (!res.success) {
                if (res.error === 'NETWORK_ERROR') { goLost(); return; }
                ToastService.handledInline();
                ToastService.error('The chime was not changed', res.message || 'Try again.');
                return;
            }
            vm.d.settings = res.settings || { chime: on };
            ToastService.success(vm.d.settings.chime ? 'The chime is on' : 'The chime is off', vm.d.settings.chime ? 'This screen will chime once when a flight becomes overdue.' : 'No sound when a flight becomes overdue.');
            if (vm.d.settings.chime) { beep(true); }
        });
    }
    function chimeCheck() {
        var now = {};
        (vm.d.out || []).forEach(function (f) { if (f.state && f.state.k === 'overdue') { now[f.id] = 1; } });
        if (seenOverdue && vm.d.settings && vm.d.settings.chime) {
            if (Object.keys(now).some(function (id) { return !seenOverdue[id]; })) { beep(false); }
        }
        seenOverdue = now;
    }
    var audio = null;
    function beep(soft) {
        try {
            var AC = $window.AudioContext || $window.webkitAudioContext;
            if (!AC) { return; }
            audio = audio || new AC();
            var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
            o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(660, t + 0.18);
            g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(soft ? 0.05 : 0.2, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
            o.connect(g); g.connect(audio.destination); o.start(t); o.stop(t + 0.55);
        } catch (e) { /* no sound: nothing else changes */ }
    }

    /* ═══ links to the pages that own each thing (v2 when it exists, else the classic page the switch maps) ═══ */
    function go(what, a, b) {
        var today = vm.d && vm.d.today;
        if (what === 'scheduler') { $state.go('dashboard.scheduler_v2', { date: today }); return; }
        if (what === 'booking') { $state.go('dashboard.scheduler_v2.edit', { booking_id: a, date: today }); return; }
        if (what === 'aircraft') {
            if ($state.get('dashboard.v2.mc_aircraft')) { $state.go('dashboard.v2.mc_aircraft', { plane_id: a, tab: b || null }); } else { $state.go('dashboard.manage_club.edit_plane', { plane_id: a }); }
            return;
        }
        if (what === 'add_plane') { $state.go($state.get('dashboard.v2.mc_aircraft_add') ? 'dashboard.v2.mc_aircraft_add' : 'dashboard.manage_club.add_plane'); return; }
        if (what === 'flights') { $state.go($state.get('dashboard.v2.mc_flights') ? 'dashboard.v2.mc_flights' : 'dashboard.manage_club.flights'); return; }
        if (what === 'airfield') { $state.go($state.get('dashboard.v2.mc_airfield') ? 'dashboard.v2.mc_airfield' : 'dashboard.manage_club.airfield_bookout'); return; }
        if (what === 'erp') { $state.go('dashboard.manage_club.sms_erp'); }
    }

    /* text into ng-bind-html: everything that came from people is escaped first */
    function E(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
}
