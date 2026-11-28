/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Airfield: club page + public pilot form and tower board
   Package `airfield` (wave 1) · mockups: manage-club/airfield.html, airfield-public.html, airfield-world.js, my-account/book-out-airfields.html
   Contract: mockups/v2-build/manage-club/airfield-be.md (+ airfield-fix.md). Report: airfield-fe.md (same folder).
   Rules: mockups/v2-build/manage-club/FACTS.md — states dashboard.v2.mc_* with data.mcArea (+ mcOpen), the v1 state each one
   replaces mapped with DesignRoutesProvider.map, named functions + $inject, no top-level name another v2 file uses.
   Views views/v2/mc_airfield/ · styles css/v2/mc-airfield.css (prefix arf-, apf-, atb-, apr-) · shared pieces js/v2/mc_core (FACTS.md (e)).

   This file: the states (club page + the two public pages), McAirfieldV2Data (every call of the package, the pilot's side
   too), ArfWords (the words every screen shares: a line's status, where it is going, the board's copy text, the code),
   the route drawing <span arf-route>, the QR square <span arf-qr>, and the club page (McAirfieldController).
   The public pilot form and tower board: mc_airfield_public.js. The pilot's side of the v2 book-out (<apr-know>,
   <apr-airfields>): mc_airfield_pilot.js. Same folder, registered beside this file.

   OWNER, 17 Nov 2026: PPR at the destination is, and stays, the captain's job. A movement's ONE status on the club page is
   what OUR OWN airfield has done with it (the API's `home`). PPR tracking for the office is a LATER stage: not built here.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        // Manage Club → Ops → Airfield: Today · Tower board and pilot form · AirfieldHub (?tab = today | setup | hub)
        .state('dashboard.v2.mc_airfield', {
            url: '/manage_club/airfield/bookout?tab',
            templateUrl: 'views/v2/mc_airfield/airfield.html',
            controller: 'McAirfieldController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'ops' }
        })
        // the classic "AirfieldHub (PPR)" tab's twin: the same page on its AirfieldHub tab (its own URL, so the switch-off
        // redirect of this URL goes back to the classic AirfieldHub page; the other tabs move to dashboard.v2.mc_airfield)
        .state('dashboard.v2.mc_airfield_hub', {
            url: '/manage_club/airfield/airfield_hub',
            templateUrl: 'views/v2/mc_airfield/airfield.html',
            controller: 'McAirfieldController',
            controllerAs: 'vm',
            data: { mcArea: 'ops', tab: 'hub' }
        })
        // PUBLIC (no login; in app.js publicStates / publicPages): the pilot form and the tower board, v2
        .state('airfield_bookout_form_v2', {
            url: '/v2/bookout/:icao',
            templateUrl: 'views/v2/mc_airfield/form.html',
            controller: 'AirfieldFormV2Controller',
            controllerAs: 'vm',
            data: { arfPublic: 'form' }
        })
        .state('airfield_bookout_display_v2', {
            url: '/v2/bookout-display/:token',
            templateUrl: 'views/v2/mc_airfield/board.html',
            controller: 'AirfieldBoardV2Controller',
            controllerAs: 'vm',
            data: { arfPublic: 'board' }
        });
    DesignRoutesProvider
        .map('dashboard.manage_club.airfield_bookout', 'dashboard.v2.mc_airfield')
        .map('dashboard.manage_club.airfield_hub', 'dashboard.v2.mc_airfield_hub')
        .map('airfield_bookout_form', 'airfield_bookout_form_v2')
        .map('airfield_bookout_display', 'airfield_bookout_display_v2');
}]);

/* the two public pages live outside the app shell: no body padding (there is no fixed #main_header2), their own ground.
   body.apf-body = the pilot form (the theme's grey ground) · body.atb-body = the tower board (always dark) */
app.run(['$rootScope', function ($rootScope) {
    $rootScope.$on('$stateChangeSuccess', function (event, toState) {
        var k = toState && toState.data && toState.data.arfPublic;
        document.body.classList.toggle('apf-body', k === 'form');
        document.body.classList.toggle('atb-body', k === 'board');
    });
}]);

/* ngAnimate off inside the two public pages (as <main class="ta-page"> has): a card ng-if removes would otherwise linger
   for its entrance animation's length */
app.directive('apf', ['$animate', function ($animate) {
    return { restrict: 'C', link: function (scope, element) { $animate.enabled(element, false); } };
}]);
app.directive('atb', ['$animate', function ($animate) {
    return { restrict: 'C', link: function (scope, element) { $animate.enabled(element, false); } };
}]);

/* ═════════════ McAirfieldV2Data — every call the package makes ═════════════
   Club page: manage_club/v2/airfield/{club}/… (gate 'ops'). Public: pub/v2/airfield/… (no login). Pilot's side:
   plane_log_sheets/v2/airfields/… + today's airfield search. Every call RESOLVES: the body, or {success:false, error, message,
   field, status} (status 0 / -1 = no connection). Contract: airfield-be.md. */
app.factory('McAirfieldV2Data', McAirfieldV2Data);
McAirfieldV2Data.$inject = ['$http'];
function McAirfieldV2Data($http) {
    var A = '/api/v1/';
    function enc(s) { return encodeURIComponent(String(s == null ? '' : s)); }
    function club(c) { return A + 'manage_club/v2/airfield/' + (+c || 0); }
    function form(icao) { return A + 'pub/v2/airfield/form/' + enc(icao); }
    function board(token) { return A + 'pub/v2/airfield/board/' + enc(token); }
    function pilot(x) { return A + 'plane_log_sheets/v2/airfields/' + x; }
    function ok(res) { var d = res && res.data; return (d === undefined || d === null || d === '') ? { success: true } : d; }
    function err(res) {
        var d = (res && res.data && typeof res.data === 'object') ? res.data : {};
        return { success: false, error: d.error || (res && res.status > 0 ? 'REQUEST_FAILED' : 'NETWORK_ERROR'), field: d.field,
            message: (typeof d.message === 'string' && d.message) || (res && res.status > 0 ? 'The server could not do that just now.' : 'The server could not be reached.'),
            status: res ? res.status : 0 };
    }
    function get(u) { return $http.get(u).then(ok, err); }
    function post(u, b) { return $http.post(u, b || {}).then(ok, err); }
    function put(u, b) { return $http.put(u, b || {}).then(ok, err); }
    function qs(o) {
        var out = [];
        angular.forEach(o || {}, function (v, k) { if (v !== undefined && v !== null && v !== '' && v !== 0) { out.push(enc(k) + '=' + enc(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    return {
        /* the club page (airfield-be.md §1) */
        page: function (c) { return get(club(c)); },
        today: function (c, date) { return get(club(c) + '/today' + qs({ date: date })); },
        search: function (c, q) { return get(club(c) + '/airfields' + qs({ q: q })); },
        makeScreen: function (c, name) { return post(club(c) + '/screens', { name: name }); },
        screenOff: function (c, id) { return post(club(c) + '/screens/' + (+id) + '/off', {}); },
        rule: function (c, key, value) { return put(club(c) + '/rules', { key: key, value: value }); },
        home: function (c, airfieldId) { return put(club(c) + '/home', { airfield_id: +airfieldId }); },
        hub: function (c, on) { return post(club(c) + '/hub', { on: !!on }); },
        share: function (c) { return post(club(c) + '/hub/share', {}); },
        ask: function (c, note) { return post(club(c) + '/hub/ask', note ? { note: note } : {}); },
        /* the public pilot form (§2) */
        form: function (icao) { return get(form(icao)); },
        formAdd: function (icao, body) { return post(form(icao) + '/add', body); },
        formFind: function (icao, code) { return post(form(icao) + '/find', { code: code }); },
        formChange: function (icao, id, body) { return post(form(icao) + '/change/' + (+id), body); },
        formCancel: function (icao, id, body) { return post(form(icao) + '/cancel/' + (+id), body); },
        /* the public tower board (§2) */
        board: function (token, date) { return get(board(token) + qs({ date: date })); },
        boardAct: function (token, action, id, body) { return post(board(token) + '/' + action + '/' + (+id), body || {}); },
        boardAdd: function (token, body) { return post(board(token) + '/add', body); },
        /* the pilot's side (§3) */
        plan: function (bookingId, fromId, toId) { return get(pilot('plan/' + (+bookingId)) + qs({ from: +fromId || 0, to: +toId || 0 })); },
        booked: function (plsId) { return get(pilot(+plsId)); },
        retry: function (plsId) { return post(pilot((+plsId) + '/retry'), {}); },
        destination: function (plsId, body) { return post(pilot((+plsId) + '/destination'), body); },
        openSheets: function (userId) { return get(A + 'plane_log_sheets/incomplete/' + (+userId)); },
        /* today's airfield search for a signed-in pilot (the v2 book-out's own: by code for 3–4 letters, by name from 5) */
        airfieldsByCode: function (q) { return get(A + 'airfields/code/' + enc(q)); },
        airfieldsByName: function (q) { return get(A + 'airfields/all/' + enc(String(q).replace(/\s/g, '_'))); }
    };
}

/* ═════════════ ArfWords — the words every Airfield screen shares (the mockup's airfield-world.js AW.*) ═════════════ */
app.factory('ArfWords', ArfWords);
ArfWords.$inject = [];
function ArfWords() {
    /* a tower line's status: the board, the club page and the pilot form all say it this way */
    var LINE_ST = {
        planned: { w: 'Planned', tone: 'muted', say: 'A student solo the instructor has not sent yet' },
        'new': { w: 'New', tone: 'warn', say: 'The tower has not picked it up yet' },
        copied: { w: 'Copied', tone: 'info', say: 'The tower has it on the log' },
        confirmed: { w: 'Confirmed', tone: 'good', say: 'Confirmed by the tower' },
        cancelled: { w: 'Cancelled', tone: 'bad', say: 'Cancelled' }
    };
    /* where a line came from */
    var SRC = { club: { ic: 'fa-users', w: 'ToAviate club' }, form: { ic: 'fa-mobile-alt', w: 'Pilot form' }, tower: { ic: 'fa-broadcast-tower', w: 'Added by the tower' } };
    /* the board's order: what needs the tower first */
    var RANK = { 'new': 0, planned: 1, copied: 2, confirmed: 3, cancelled: 4 };
    var W = {
        LINE_ST: LINE_ST, SRC: SRC, RANK: RANK,
        st: function (k) { return LINE_ST[k] || LINE_ST['new']; },
        plural: plural, first: first, place: place, routeWords: routeWords, copyText: copyText, fmtCode: fmtCode,
        local: local, kindOf: kindOf, hm: hm, mins: mins
    };
    return W;

    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
    function first(name) { return String(name || '').split(' ')[0] || 'The pilot'; }
    /* LOCAL / CCTS / a code (with its name when known) */
    function place(code, name) { return code === 'LOCAL' ? 'Local' : code === 'CCTS' ? 'Circuits' : (name || code || ''); }
    function local(l) { return l.out_to === 'LOCAL' || l.out_to === 'CCTS'; }
    /* the line in plain words: "To Turweston", "Arriving from Enstone", "Circuits", "Local flight" */
    function routeWords(l) {
        if (!l) { return ''; }
        if (l.dir === 'in') { return 'Arriving from ' + (l.in_name || l.in_from || 'elsewhere'); }
        if (l.out_to === 'LOCAL') { return 'Local flight'; }
        if (l.out_to === 'CCTS') { return 'Circuits'; }
        if (!l.out_to) { return 'Leaving'; }
        return 'To ' + (l.out_name || l.out_to) + (l.in_from === '' ? ', not back today' : '');
    }
    /* what "Copy" puts on the tower's clipboard: "G-BYEM C172 OKAFOR to EGBT 2 POB" */
    function copyText(l) {
        var where = l.dir === 'in' ? (l.in_from ? 'from ' + l.in_from : 'arriving') : l.out_to === 'LOCAL' ? 'local' : l.out_to === 'CCTS' ? 'circuits' : l.out_to ? 'to ' + l.out_to : 'leaving';
        return [l.reg, l.type || '', String(l.pic || '').toUpperCase(), where, (l.pob || 1) + ' POB'].filter(function (x) { return x !== ''; }).join(' ');
    }
    /* "K7M2QX4P" → "K7M2 QX4P" (what a pilot types, spaces and small letters allowed) */
    function fmtCode(v) { var c = String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); return c.length > 4 ? c.slice(0, 4) + ' ' + c.slice(4) : c; }
    /* the four questions' answer from a line: local | ccts | to | from */
    function kindOf(l) { return l.dir === 'in' ? 'from' : l.out_to === 'CCTS' ? 'ccts' : l.out_to === 'LOCAL' ? 'local' : 'to'; }
    /* minutes since midnight ↔ 'HH:MM' */
    function hm(m) { m = ((m % 1440) + 1440) % 1440; var h = Math.floor(m / 60), n = m % 60; return (h < 10 ? '0' : '') + h + ':' + (n < 10 ? '0' : '') + n; }
    function mins(s) { var p = String(s || '').split(':'); return p.length > 1 ? (+p[0]) * 60 + (+p[1]) : null; }
}

/* ═════════════ <span class="arf-route" arf-route from to home away fly> — one flight's two ends and the line between ═════════════
   from / to = { code, name } (to may also be 'LOCAL' | 'CCTS' or null = "the destination"); home / away = a tone (good | info |
   warn | bad | muted); fly = the little aircraft travels along the line. The host element IS .arf-route (a grid item of the row). */
app.directive('arfRoute', arfRouteDirective);
arfRouteDirective.$inject = [];
function arfRouteDirective() {
    return {
        restrict: 'A',
        scope: { from: '=', to: '=', home: '@', away: '@', fly: '=?', homeSub: '@', awaySub: '@' },
        template:
            '<span class="arf-route__end" ng-class="\'arf-route__end--\' + (home || \'muted\')"><b>{{ from.code || \'—\' }}</b><span>{{ from.name }}</span><em ng-if="homeSub">{{ homeSub }}</em></span>' +
            '<span class="arf-route__line" aria-hidden="true"><i class="fas" ng-class="loc() ? (to === \'CCTS\' ? \'fa-sync-alt\' : \'fa-undo-alt\') : \'fa-plane\'"></i></span>' +
            '<span class="arf-route__end arf-route__end--loc" ng-if="loc()"><b>{{ to === \'CCTS\' ? \'Circuits\' : \'Local\' }}</b><span>back to {{ from.name }}</span></span>' +
            '<span class="arf-route__end" ng-if="!loc()" ng-class="\'arf-route__end--\' + (away || \'muted\')"><b>{{ (to && to.code) || \'Away\' }}</b><span>{{ (to && to.name) || \'the destination\' }}</span><em ng-if="awaySub">{{ awaySub }}</em></span>',
        link: function (scope, element) {
            scope.loc = function () { return scope.to === 'LOCAL' || scope.to === 'CCTS'; };
            element.addClass('arf-route');
            scope.$watch(function () { return scope.loc(); }, function (v) { element.toggleClass('arf-route--loc', !!v); });
            scope.$watch('fly', function (v) { element.toggleClass('arf-route--fly', !!v); });
        }
    };
}

/* ═════════════ <span arf-qr="url" cls="arf-qr" label="…"> — a real QR square (libs/js/qrcode-generator.js, global qrcode) ═════════════
   Drawn on white whatever the theme: it is scanned off a screen or printed. Nothing is drawn while the url is empty. */
app.directive('arfQr', arfQrDirective);
arfQrDirective.$inject = ['$window'];
function arfQrDirective($window) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            scope.$watch(attrs.arfQr, function (url) {
                element.empty();
                if (!url || typeof $window.qrcode !== 'function') { return; }
                try {
                    var q = $window.qrcode(0, 'M');
                    q.addData(String(url));
                    q.make();
                    element.html(q.createSvgTag({ cellSize: 4, margin: 8, scalable: true, title: attrs.label || 'QR code' }));
                    var svg = element[0].querySelector('svg');
                    if (svg) { svg.setAttribute('class', attrs.cls || 'arf-qr'); svg.setAttribute('role', 'img'); }
                } catch (e) { element.empty(); }
            });
        }
    };
}

/* ═════════════ the club page: Manage Club → Ops → Airfield (mockup manage-club/airfield.html) ═════════════ */
app.controller('McAirfieldController', McAirfieldController);
McAirfieldController.$inject = ['$scope', '$state', '$stateParams', '$interval', '$timeout', '$window', '$document', '$q', 'McAirfieldV2Data', 'McClub', 'McRoles', 'McFmt', 'McFleet', 'ToastService', 'ArfWords'];
function McAirfieldController($scope, $state, $stateParams, $interval, $timeout, $window, $document, $q, McAirfieldV2Data, McClub, McRoles, McFmt, McFleet, ToastService, ArfWords) {
    var vm = this, D = McAirfieldV2Data, W = ArfWords;
    var TABS = ['today', 'setup', 'hub'];
    var SAVED_MS = 2600, POLL_MS = 45000;

    vm.W = W;
    vm.fmt = McFmt;
    vm.club = McClub.id('ops');
    var fixedTab = ($state.current.data && $state.current.data.tab) || null;   // dashboard.v2.mc_airfield_hub = the AirfieldHub tab
    vm.tab = fixedTab || (TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'today');
    vm.p = null;                    // the page read (GET manage_club/v2/airfield/{club})
    vm.loading = true;
    vm.err = '';
    vm.needs = undefined;
    vm.filter = 'all';
    vm.open = null;                 // the opened movement (sheet id)
    vm.justOpen = null;             // one render of the opening motion
    vm.dlg = null;                  // 'home' | 'poster' | 'scrOff' | 'hubOff'
    vm.x = {};                      // the open dialog's state
    vm.scr = { name: '', err: '', busy: false, fresh: null };
    vm.saved = null;                // which rule shows "Saved" for a moment
    vm.rules = { mode: 'list', tower_add: false, any_edit: false };
    vm.hubOn = false;
    vm.tick = false;                // the steps' tick motion, one render
    vm.where = { q: '', more: [], busy: false };
    vm.colours = {};
    vm.flows = null;
    vm.steps = [];

    /* "Who can do what here" (the mockup's WHO; one admin tier since 21 Nov 2026, FACTS (c)) */
    vm.who = [
        ['ops', '<b>Everything on these pages</b>: the home airfield, the pilot form, the tower’s links and rules, and AirfieldHub on or off.'],
        ['manager', 'The same as Ops staff.'],
        ['superadmin', 'The same as Ops staff.'],
        ['staff', '<b>Connect a club to AirfieldHub</b> (the keys, and whether it talks to the test or the live system). A club never sees those.', 'part'],
        ['member', 'Do not see these pages. A pilot sees what each airfield said on their own book-out.', 'no']
    ];

    vm.setTab = setTab;
    vm.goNeed = function (item) { setTab((item && item.params && item.params.tab) || 'setup'); };
    vm.reload = function () { load(); };

    load();
    McRoles.load(vm.club);

    var poll = $interval(function () {
        if (vm.tab !== 'today' || !vm.p || !vm.p.home || $document[0].hidden) { return; }
        D.today(vm.club).then(function (res) {
            if (!res.success || !vm.p) { return; }
            vm.p.today = { date: res.date, today: res.today, flights: res.flights || [], counts: res.counts || {} };
            if (res.tower) { vm.p.tower = res.tower; }
            decorate();
        });
    }, POLL_MS);
    $scope.$on('$destroy', function () { $interval.cancel(poll); });

    /* ═══ the read ═══ */
    function load(quiet) {
        if (!quiet) { vm.loading = true; vm.err = ''; }
        return D.page(vm.club).then(function (res) {
            vm.loading = false;
            if (!res.success) {
                if (!quiet) { vm.err = res.error === 'FORBIDDEN' ? 'This page is for the club’s Ops staff, admins and super admins.' : (res.message || 'The airfield could not be loaded.'); }
                return;
            }
            vm.p = res;
            McClub.setTitle(vm.club, res.club && res.club.title);
            vm.rules = { mode: (res.board && res.board.mode) || 'list', tower_add: !!(res.board && res.board.tower_add), any_edit: !!(res.board && res.board.any_edit) };
            vm.hubOn = !!(res.hub && res.hub.on);
            decorate();
        });
    }
    function reloadQuiet() { return load(true); }

    /* ═══ the words worked out once per read (never a new object per digest) ═══ */
    function decorate() {
        var p = vm.p;
        if (!p) { return; }
        var flights = (p.today && p.today.flights) || [];
        flights.forEach(decorateFlight);
        /* "Needs you": the API's rows; nothing at all while a book-out reached nobody (the strip would claim too much) */
        var needs = (p.needs || []).map(function (n) { return { tone: n.tone === 'now' ? 'bad' : n.tone, icon: n.icon, t: n.text, s: n.sub, go: n.go, params: n.params || {} }; });
        vm.needs = needs.length ? needs : (flights.some(function (f) { return f.home && f.home.key === 'none'; }) || !p.home ? undefined : []);
        vm.flows = flowWords();
        vm.steps = stepWords();
        vm.whereList = whereList();
        vm.hubTo = hubRouteTo();
    }
    function homeName() { return (vm.p && vm.p.home && vm.p.home.name) || 'your airfield'; }
    vm.homeName = homeName;
    function whereHub(code) {
        var list = (vm.p && vm.p.where && vm.p.where.airfields) || [];
        for (var i = 0; i < list.length; i++) { if (list[i].code === code) { return list[i].hub === undefined ? null : list[i].hub; } }
        return null;
    }
    function decorateFlight(f) {
        var p = vm.p, hn = homeName(), first = W.first(f.pilot), key = (f.home && f.home.key) || 'none', loc = f.to === 'LOCAL' || f.to === 'CCTS';
        var pob = W.plural(+f.pob || 1, 'person', 'people'), h, a;
        if (key === 'none') {
            h = { k: 'At ' + hn, t: 'Nobody told', s: hn + '’s tower has no screen from you, so it does not see this book-out. ' + first + ' books out with the tower the way they always have.' };
        } else if (key.indexOf('hub_') === 0) {
            h = { k: 'At ' + hn + ' · AirfieldHub', pill: f.home, t: key === 'hub_sent' ? 'On its way to ' + hn : key === 'hub_ok' ? hn + ' has the departure' : hn + ' did not take it',
                s: f.reg + ', ' + pob + ' on board. ' + hn + ' runs AirfieldHub, so its answer comes back by itself.' };
        } else {
            var stk = (f.line && f.line.st) || { sent: 'new', 'with': 'copied', confirmed: 'confirmed', cancelled: 'cancelled' }[key] || 'new', L = W.st(stk);
            var soloWaits = !!(f.line && (f.line.kids || []).some(function (k) { return k.st === 'planned'; }));
            h = { k: 'At ' + hn + ' · tower board', pill: { tone: L.tone, w: L.w }, t: L.say,
                s: stk === 'cancelled' ? (f.line && f.line.why ? 'Withdrawn: ' + f.line.why + '.' : 'Withdrawn from the tower’s board.') : f.reg + ', ' + pob + ' on board' + (soloWaits ? ', and a student solo waiting to be sent' : '') + '.' };
        }
        if (loc) {
            a = { k: 'Away from ' + hn, t: 'Nowhere else to tell', s: (f.to === 'CCTS' ? 'Circuits' : 'A local flight') + ': it comes back to ' + hn + '.' };
        } else {
            var dn = (f.dest && f.dest.name) || f.to || 'the destination', on = !!(p.hub && p.hub.on), hub = whereHub(f.dest ? f.dest.code : f.to), s;
            if (on && hub === true) { s = dn + ' is on AirfieldHub, so booking out asked them for ' + first + ', and the answer goes to ' + first + '. '; }
            else if (on && hub === null) { s = 'Where ' + dn + ' is on AirfieldHub, booking out asks them for ' + first + ' and the answer goes to ' + first + '; otherwise ' + first + ' arranges it with them. '; }
            else { s = first + ' arranges it with ' + dn + '. '; }
            a = { k: 'At ' + dn, t: 'PPR is the captain’s to arrange', s: s + 'Nothing for the office to follow.' };
        }
        f._h = h;
        f._a = a;
        f._loc = loc;
        f._to = loc ? f.to : (f.dest ? { code: f.dest.code, name: f.dest.name } : { code: f.to, name: '' });
        f._tone = f.home && (f.home.tone === 'good' || f.home.tone === 'info') ? f.home.tone : 'muted';
        /* the log in this stage: what our own airfield did (the PPR lines are the captain's) */
        f._log = (f.log || []).filter(function (l) { return !/PPR|Arrived at/.test(l[1] || ''); }).map(function (l) {
            return { t: l[0], w: l[1], d: l[2], cls: /refused|could not|withdrawn|cancel/i.test(l[1] || '') ? 'is-bad' : /approved|Arrived|Confirmed|OK at/.test(l[1] || '') ? 'is-good' : '' };
        });
        f._c = vm.colours[f.reg] || '';
    }

    /* ═══ the tabs ═══ */
    function setTab(t) {
        if (TABS.indexOf(t) < 0) { t = 'today'; }
        if (fixedTab) { if (t !== fixedTab) { $state.go('dashboard.v2.mc_airfield', { tab: t === 'today' ? null : t }); } return; }
        vm.tab = t; vm.dlg = null; vm.open = null;
        $state.go('.', { tab: t === 'today' ? null : t }, { notify: false, location: 'replace' });
        $window.scrollTo(0, 0);
    }

    /* ═══ TODAY ═══ */
    vm.flights = function () { return (vm.p && vm.p.today && vm.p.today.flights) || []; };
    vm.shown = function () {
        var f = vm.filter;
        return vm.flights().filter(function (x) { var g = x.home && x.home.grp; return f === 'all' || g === f || (f === 'ok' && g === 'done'); });
    };
    vm.count = function (k) {
        if (k === 'all') { return vm.flights().length; }
        return vm.flights().filter(function (x) { var g = x.home && x.home.grp; return g === k || (k === 'ok' && g === 'done'); }).length;
    };
    vm.setFilter = function (k) { vm.filter = k; vm.open = null; };
    vm.chipWords = function (k) {
        var hub = vm.p && vm.p.tower === 'hub';
        if (k === 'wait') { return hub ? 'On its way' : 'Not confirmed yet'; }
        if (k === 'ok') { return hub ? 'OK at ' + homeName() : 'Confirmed'; }
        return 'All';
    };
    vm.toggle = function (f) {
        vm.open = vm.open === f.id ? null : f.id;
        vm.justOpen = vm.open;
        if (vm.open) {
            $timeout(function () {
                vm.justOpen = null;
                var el = $document[0].getElementById('arf-fl-' + f.id);
                if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
            }, 60);
        }
    };
    /* "Opens the book-out of G-…" (mockup): Ops → Today with that flight's row open (its ?flight=<sheet>; a flight already
       booked in is not on Today's open list, so the page just opens). The v2 state directly: the classic Booked Out state
       declares no ?flight, so the switch's redirect would drop it. (E2E 22 Nov 2026) */
    vm.openBookout = function (f) { $state.go('dashboard.v2.mc_today', { flight: f && f.id ? f.id : null }); };
    vm.todayWords = function () {
        var d = vm.p && vm.p.today && vm.p.today.date;
        return (d ? McFmt.dayLong(d) : 'Today') + ' · every book-out, and what ' + homeName() + ' has done with it';
    };
    vm.okText = function () { return 'Every book-out today reached ' + homeName() + (vm.p && vm.p.tower === 'hub' ? '' : ' tower'); };

    /* the three stops (club → home tower → where you fly to) */
    function flowWords() {
        var p = vm.p, hn = homeName(), b = p.board || {}, h = p.hub || {}, n = (p.today && p.today.counts && p.today.counts.all) || vm.flights().length;
        var hubN = ((p.where && p.where.airfields) || []).filter(function (x) { return x.hub === true; }).length;
        var tower = p.home ? p.tower : 'none';
        return {
            n: W.plural(n, 'book-out', 'book-outs') + ' today',
            towerOn: tower === 'hub' || tower === 'board',
            towerT: p.home ? hn + ' tower' : 'No home airfield yet',
            towerLive: tower === 'hub' ? 'On · ' + hn + ' runs AirfieldHub' : tower === 'board' ? 'On · ' + W.plural(+b.all_screens || (b.screens || []).length, 'screen') : (p.home ? 'No screen yet' : 'Not chosen'),
            towerS: !p.home ? 'Choose where your aircraft live first: book-outs start there.'
                : tower === 'hub' ? 'Every book-out goes to ' + hn + '’s own AirfieldHub screen, and its OK comes back here.'
                : tower === 'board' ? 'Every book-out is on the tower board the moment it is made. The tower marks it confirmed there.'
                : 'The tower does not see your book-outs. It takes a minute: make a link, open it on the tower’s computer.',
            hubOn: !!h.on,
            hubLive: h.on ? ('On' + (hubN ? ' · at ' + W.plural(hubN, 'airfield') + ' you fly to' : '')) : (h.connected ? 'Off' : 'Not connected'),
            hubWarn: !h.on && !!h.connected
        };
    }

    /* ═══ TOWER BOARD AND PILOT FORM ═══ */
    vm.formUrl = function () { var b = vm.p && vm.p.board; return b && b.form_path ? $window.location.origin + b.form_path : ''; };
    vm.formShown = function () { return vm.formUrl().replace(/^https?:\/\//, ''); };
    vm.screenUrl = function (x) { return x && x.path ? $window.location.origin + x.path : ''; };
    vm.othersWords = function () {
        var o = (vm.p && vm.p.others_here) || [];
        if (!o.length) { return ''; }
        return o.length === 1 ? o[0] : o.slice(0, -1).join(', ') + ' and ' + o[o.length - 1];
    };
    vm.seenWords = function (x) {
        var b = vm.p && vm.p.board;
        if (b && b.seen_known === false) { return ''; }
        if (x.open_now) { return 'now'; }
        if (!x.last_open) { return 'Not opened yet'; }
        return 'Last open ' + when(x.last_open);
    };
    vm.madeWords = function (x) { var d = isoDate(x.made); return d ? 'made ' + McFmt.day(d) : ''; };
    vm.leftWords = function (x) {
        var who = x.maker ? 'Left by ' + x.maker + ', which has moved away' : 'Left by a club no longer on ToAviate', seen = vm.seenWords(x);
        return who + (seen && seen !== 'now' ? ' · ' + seen : '');
    };
    function isoDate(s) { if (!s) { return null; } var d = new Date(s); return isNaN(d.getTime()) ? null : d; }
    function when(s) {
        var d = isoDate(s);
        if (!d) { return ''; }
        var now = new Date(), same = d.toDateString() === now.toDateString();
        return same ? 'today at ' + McFmt.p2(d.getHours()) + ':' + McFmt.p2(d.getMinutes()) : 'on ' + McFmt.day(d);
    }
    vm.copy = function (text, said) {
        if (!text) { return; }
        writeClipboard(text).then(function () { ToastService.success(said || 'Copied', ''); }, function () { ToastService.warning('Copy did not work', 'Select the link and copy it yourself.'); });
    };
    vm.copyForm = function () { vm.copy(vm.formUrl(), 'Link copied'); };
    vm.copyScreen = function (x) { vm.copy(vm.screenUrl(x), 'Link for ' + x.name + ' copied'); };
    vm.openUrl = function (u) { if (u) { $window.open(u, '_blank', 'noopener'); } };
    vm.openBoard = function () { var s = vm.p && vm.p.board && vm.p.board.screens; if (s && s.length) { vm.openUrl(vm.screenUrl(s[0])); } };
    vm.hasScreens = function () { return !!(vm.p && vm.p.board && (vm.p.board.screens || []).length); };

    vm.scrAdd = function () {
        var name = String(vm.scr.name || '').trim();
        if (!name) {
            vm.scr.err = 'Say where the screen is first: Tower, FISO desk…';
            $timeout(function () { var el = $document[0].getElementById('arf-scr-name'); if (el) { el.focus(); } });
            return;
        }
        vm.scr.busy = true;
        D.makeScreen(vm.club, name).then(function (res) {
            vm.scr.busy = false;
            if (!res.success) {
                ToastService.handledInline && ToastService.handledInline();
                vm.scr.err = res.error === 'NO_HOME' ? 'Choose your home airfield first: a link belongs to an airfield.' : (res.message || 'The link could not be made.');
                return;
            }
            if (res.board) { vm.p.board = res.board; }
            vm.scr.fresh = res.screen && res.screen.id;
            vm.scr.name = ''; vm.scr.err = '';
            ToastService.success('Link made', 'Copy it and open it on the ' + name + ' screen.');
            $timeout(function () { vm.scr.fresh = null; }, 1600);
            reloadQuiet();
        });
    };
    vm.scrOff = function (x, left) {
        var b = vm.p.board || {}, all = +b.all_screens || ((b.screens || []).length + (b.left_screens || []).length + (+b.other_screens || 0)), others = Math.max(0, all - 1);
        vm.dlg = 'scrOff';
        vm.x = { s: x, left: !!left, busy: false, fx: [
            ['fa-times-circle', 'no', '<b>That screen stops showing the board straight away.</b> The link never works again.'],
            ['fa-check-circle', 'ok', others ? 'The other ' + (others === 1 ? 'screen carries' : others + ' screens carry') + ' on.' : 'Pilots can still book out; the tower just has no screen until you make a new link.'],
            ['fa-plus-circle', 'quiet', 'Make a new link for it whenever you like.']
        ] };
    };
    vm.scrOffYes = function () {
        var x = vm.x.s;
        vm.x.busy = true;
        D.screenOff(vm.club, x.id).then(function (res) {
            vm.x.busy = false;
            if (!res.success) { ToastService.error('The link is still on', res.error === 'NOT_FOUND' ? 'That link is not one this club can turn off, or it is off already.' : res.message); reloadQuiet(); vm.dlg = null; return; }
            if (res.board) { vm.p.board = res.board; }
            vm.dlg = null;
            ToastService.warning('The link for ' + x.name + ' is off', 'That screen stops showing the board.');
            reloadQuiet();
        });
    };

    /* the airfield's rules: each saves as it is flipped (one PUT per rule), for every club at the airfield */
    vm.setRule = function (key, value) {
        var before = key === 'mode' ? (vm.p.board.mode || 'list') : !!vm.p.board[key];
        if (key === 'mode') { vm.rules.mode = value; }
        D.rule(vm.club, key, value).then(function (res) {
            if (!res.success) {
                ToastService.handledInline && ToastService.handledInline();
                vm.rules[key] = before;
                ToastService.error('Not saved', res.error === 'NO_HOME' ? 'Choose your home airfield first: the rules belong to an airfield.' : (res.message || 'The rule could not be saved.'));
                return;
            }
            var r = res.rules || {};
            vm.p.board.mode = r.mode || vm.p.board.mode; vm.p.board.tower_add = !!r.tower_add; vm.p.board.any_edit = !!r.any_edit;
            vm.rules = { mode: vm.p.board.mode, tower_add: vm.p.board.tower_add, any_edit: vm.p.board.any_edit };
            vm.saved = key;
            $timeout(function () { if (vm.saved === key) { vm.saved = null; } }, SAVED_MS);
            ToastService.success('Saved for ' + homeName(), (res.shared_with && res.shared_with.length) ? 'The clubs based there see it too.' : '');
        });
    };

    /* your home airfield: a dialog with the shared picker, then what moves */
    vm.homeOpen = function () {
        vm.dlg = 'home';
        vm.x = { pick: '', af: {}, err: '', busy: false };
        vm.x.list = ((vm.p.where && vm.p.where.airfields) || []).filter(function (a) { return !vm.p.home || a.id !== vm.p.home.id; }).map(afItem);
    };
    function afItem(a) {
        vm.x.af = vm.x.af || {};
        vm.x.af[String(a.id)] = a;
        return { v: String(a.id), t: a.full || a.name, s: a.code + (a.hub === true ? ' · On AirfieldHub' : a.hub === false ? ' · Not on AirfieldHub' : ''), q: a.code + ' ' + a.name, ic: 'fa-map-marker-alt', cs: a.code };
    }
    vm.homeSearch = function (q) {
        return D.search(vm.club, q).then(function (res) {
            if (!res.success) { return []; }
            return (res.airfields || []).filter(function (a) { return !vm.p.home || a.id !== vm.p.home.id; }).map(afItem);
        });
    };
    vm.homeTo = function () { return vm.x && vm.x.pick ? vm.x.af[String(vm.x.pick)] || null : null; };
    var NO_EFFECTS = [];   // one array, so the '=' binding of <mc-effects> never sees a new one each digest
    vm.homeEffects = function () {
        var to = vm.homeTo();
        if (!to) { return NO_EFFECTS; }
        if (vm.x.fx && vm.x.fx.id === to.id) { return vm.x.fx.items; }
        var mine = (vm.p.board && vm.p.board.screens) || [], n = mine.length, hn = homeName();
        var items = [
            [null, 'careful', 'Book-outs start from <b>' + esc(to.name) + '</b> unless an aircraft’s last flight landed somewhere else.'],
            ['fa-broadcast-tower', 'careful', 'Your flights go on <b>' + esc(to.name) + '’s</b> tower board, and you share its rules with the clubs already there' + (vm.p.home ? '. ' + esc(hn) + ' stops hearing from you.' : '.')],
            ['fa-envelope', 'quiet', 'The clubs already based at ' + esc(to.name) + ' are told by e-mail.']
        ];
        // owner, 21 Nov 2026 (Q57): the club's own links at the old airfield are turned off and made again at the new one
        if (vm.p.home && n) {
            items.push(['fa-tv', 'careful', '<b>' + W.plural(n, 'tower link', 'tower links') + ' at ' + esc(hn) + ' ' + (n === 1 ? 'is' : 'are') + ' turned off; ' + (n === 1 ? 'a new one is' : n + ' new ones are') + ' made at ' + esc(to.name) + '</b> (' +
                mine.map(function (s) { return esc(s.name); }).join(', ') + '): send the new ' + (n === 1 ? 'link' : 'links') + ' to the tower.']);
        } else if (vm.p.home) {
            items.push(['fa-tv', 'quiet', 'You have no tower links at ' + esc(hn) + ', so none are made at ' + esc(to.name) + '.']);
        }
        if (vm.p.home && vm.p.board && ((vm.p.board.other_screens || 0) + ((vm.p.board.left_screens || []).length))) {
            items.push(['fa-tv', 'quiet', 'Links other clubs made at ' + esc(hn) + ' stay with ' + esc(hn) + '.']);
        }
        vm.x.fx = { id: to.id, items: items };
        return items;
    };
    vm.homeSave = function () {
        var to = vm.homeTo();
        if (!to) { return; }
        vm.x.busy = true; vm.x.err = '';
        D.home(vm.club, to.id).then(function (res) {
            vm.x.busy = false;
            if (!res.success) {
                ToastService.handledInline && ToastService.handledInline();
                vm.x.err = res.message || (res.error === 'TOO_MANY_CHANGES' ? 'The home airfield has been changed three times in the last 30 days. Ask ToAviate to move it.' : 'The home airfield could not be changed.');
                return;
            }
            vm.dlg = null;
            if (res.already) { ToastService.success('Nothing to change', 'That is already your home airfield.'); return; }
            ToastService.success('Home airfield is now ' + ((res.home && res.home.full) || to.full), res.told ? W.plural(res.told, 'club') + ' based there ' + (res.told === 1 ? 'was' : 'were') + ' told.' : '');
            // what happened to the tower links (Q57): said on the Tower tab until the page is left
            var lk = res.links || null;
            vm.moved = lk && ((lk.off || []).length || (lk.made || []).length) ? {
                from: (res.moved_from && res.moved_from.name) || '', to: (res.home && res.home.name) || to.name,
                off: (lk.off || []).length, made: (lk.made || []).map(function (s) { return s.name; }), kept: lk.kept || []
            } : null;
            load();
        });
    };

    /* the door poster: print only the poster (css/v2/mc-airfield.css @media print, body.arf-printing) */
    vm.printPoster = function () {
        var b = $document[0].body;
        b.classList.add('arf-printing');
        $timeout(function () {
            try { $window.print(); } finally { $timeout(function () { b.classList.remove('arf-printing'); }, 400); }
        }, 60);
    };

    /* ═══ AIRFIELDHUB ═══ */
    vm.hubFlip = function () {
        var on = vm.hubOn;
        if (!on) {   // turning off asks first
            vm.hubOn = true; vm.dlg = 'hubOff';
            vm.x = { busy: false, fx: [
                ['fa-phone', 'careful', '<b>Your pilots arrange PPR themselves again.</b> At book-out they are told to ring the airfield.'],
                ['fa-hourglass-half', 'careful', 'A PPR already sent still gets its answer, and the answer still goes to the pilot.'],
                ['fa-check-circle', 'ok', esc(homeName()) + '’s tower board carries on: it does not depend on AirfieldHub.']
            ] };
            return;
        }
        D.hub(vm.club, true).then(function (res) {
            if (!res.success) {
                ToastService.handledInline && ToastService.handledInline();
                vm.hubOn = false;
                ToastService.error('AirfieldHub is still off', res.error === 'NOT_CONNECTED' ? 'ToAviate has not connected the club yet. Ask ToAviate below.' : (res.message || 'The switch could not be saved.'));
                return;
            }
            if (res.hub) { vm.p.hub = res.hub; }
            vm.hubOn = true; vm.saved = 'hub'; vm.tick = true;
            $timeout(function () { vm.tick = false; if (vm.saved === 'hub') { vm.saved = null; } }, SAVED_MS);
            decorate();
            ToastService.success('AirfieldHub is on', 'PPR is filed for your pilots from now.');
        });
    };
    vm.hubOffYes = function () {
        vm.x.busy = true;
        D.hub(vm.club, false).then(function (res) {
            vm.x.busy = false;
            if (!res.success) { ToastService.error('AirfieldHub is still on', res.message || 'The switch could not be saved.'); return; }
            if (res.hub) { vm.p.hub = res.hub; }
            vm.hubOn = false; vm.dlg = null;
            decorate();
            ToastService.warning('AirfieldHub is off', 'Pilots arrange PPR with the airfield themselves.' + (res.waiting ? ' ' + W.plural(res.waiting, 'PPR', 'PPRs') + ' already sent still get an answer.' : ''));
        });
    };
    vm.share = function () {
        D.share(vm.club).then(function (res) {
            if (res.hub) { vm.p.hub = res.hub; decorate(); }
            if (!res.success) {
                ToastService.handledInline && ToastService.handledInline();
                ToastService.error('Not shared', res.error === 'HUB_OFF' ? 'Switch AirfieldHub on first.' : res.error === 'NOT_CONNECTED' ? 'ToAviate has not connected the club yet.' : (res.message || 'AirfieldHub did not answer. Try again in a minute.'));
                return;
            }
            vm.tick = true; $timeout(function () { vm.tick = false; }, SAVED_MS);
            ToastService.success(W.plural(+res.shared || 0, 'registration') + ' shared with AirfieldHub', '');
        });
    };
    vm.ask = function () {
        D.ask(vm.club).then(function (res) {
            if (res.hub) { vm.p.hub = res.hub; decorate(); }
            if (!res.success) {
                ToastService.handledInline && ToastService.handledInline();
                ToastService.error('Not asked', res.error === 'ALREADY_CONNECTED' ? 'The club is connected already.' : (res.message || 'The request could not be sent.'));
                return;
            }
            ToastService.success(res.already ? 'You have asked already' : 'Asked', 'ToAviate will write to you when ' + clubTitle() + ' is connected.');
        });
    };
    function clubTitle() { return (vm.p && vm.p.club && vm.p.club.title) || McClub.title(vm.club) || 'the club'; }
    vm.clubTitle = clubTitle;
    function stepWords() {
        var h = (vm.p && vm.p.hub) || {}, hn = homeName(), ct = clubTitle();
        var shared = h.shared;
        var steps = [
            { k: 'connect', t: 'ToAviate has connected ' + ct, s: h.connected ? 'Done by ToAviate. Nothing for you to keep or type.' : h.asked ? 'You asked ToAviate on ' + McFmt.day(isoDate(h.asked.at)) + (h.asked.by ? ' (' + h.asked.by + ')' : '') + '. It takes about a day.' : 'ToAviate sets up the connection for you. It takes about a day.', done: !!h.connected,
                ask: !h.connected && h.can_ask !== false && h.ask_ready !== false && !h.asked },
            { k: 'home', t: (vm.p && vm.p.home ? hn : 'Your home airfield') + ' is on AirfieldHub', s: !h.connected ? 'Checked when you are connected.' : h.home_on ? 'Your home airfield takes departures from ToAviate.' : hn + ' is not on AirfieldHub yet. Its tower board carries on as it is.', done: !!(h.connected && h.home_on) },
            { k: 'share', t: 'Your aircraft are known to AirfieldHub', s: shared ? W.plural(+shared.n || 0, 'registration') + ', shared ' + when(shared.at) + '. A movement the tower adds for one of them comes back to you.' + (shared.stale ? ' Your fleet has changed since: it is shared again by itself tonight.' : '') + (shared.error ? ' The last share did not go through: ' + shared.error : '') : 'Shared by itself when you are connected, and again whenever your fleet changes.', done: !!shared, share: !!shared },
            { k: 'on', t: 'Switched on', s: h.on ? (h.on_since ? 'Since ' + McFmt.date(isoDate(h.on_since)) + '.' : 'On.') : 'The switch above.', done: !!h.on }
        ];
        var now = -1;
        for (var i = 0; i < steps.length; i++) { if (!steps[i].done) { now = i; break; } }
        steps.forEach(function (x, i) { x.cls = x.done ? 'arf-step--done' : i === now ? 'arf-step--now' : 'arf-step--wait'; x.n = i + 1; });
        steps.sub = now < 0 ? 'All four are done.' : 'Four steps. ' + (now === 0 ? 'The first is ToAviate’s.' : 'Step ' + (now + 1) + ' is next.');
        return steps;
    }
    /* the hero's drawing: home → the airfield your pilots fly to most (one on AirfieldHub first); worked out in decorate() */
    function hubRouteTo() {
        var w = (vm.p && vm.p.where && vm.p.where.airfields) || [];
        var pick = w.filter(function (a) { return a.hub === true; })[0] || w[0];
        return pick ? { code: pick.code, name: pick.name } : null;
    }

    /* where it works: the airfields your pilots flew to (the read), plus any other found by name or code */
    function whereList() {
        var q = String(vm.where.q || '').toLowerCase().trim(), base = (vm.p && vm.p.where && vm.p.where.airfields) || [], seen = {};
        var list = base.filter(function (a) {
            if (vm.p.home && a.id === vm.p.home.id) { return false; }
            return !q || (a.code + ' ' + a.name + ' ' + a.full).toLowerCase().indexOf(q) > -1;
        });
        list.forEach(function (a) { seen[a.id] = 1; });
        if (q.length >= 2) { (vm.where.more || []).forEach(function (a) { if (!seen[a.id] && (!vm.p.home || a.id !== vm.p.home.id)) { seen[a.id] = 1; list.push(a); } }); }
        return list;
    }
    var whereSeq = 0;
    vm.whereQ = function () {
        var q = String(vm.where.q || '').trim(), seq = ++whereSeq;
        vm.where.more = [];
        vm.whereList = whereList();
        if (q.length < 2) { return; }
        vm.where.busy = true;
        D.search(vm.club, q).then(function (res) {
            if (seq !== whereSeq) { return; }
            vm.where.busy = false;
            vm.where.more = res.success ? (res.airfields || []) : [];
            vm.whereList = whereList();
        });
    };
    vm.hubWord = function (a) { return a.hub === true ? 'PPR filed for you' : a.hub === false ? 'Arrange it with them' : 'Not known yet'; };

    /* dialogs */
    vm.close = function () { vm.dlg = null; };
    vm.scrim = function (e) { if (e && e.target === e.currentTarget && !(vm.x && vm.x.busy)) { vm.dlg = null; } };
    function onKey(e) { if (e.keyCode === 27 && vm.dlg && !(vm.x && vm.x.busy)) { $scope.$apply(function () { vm.dlg = null; }); } }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () { $document.off('keydown', onKey); });

    /* each aircraft's own colour square (the scheduler's colours, McFleet) */
    McFleet.list(vm.club).then(function (rows) {
        (rows || []).forEach(function (r) { if (r.reg && r.c) { vm.colours[r.reg] = r.c; } });
        if (vm.p) { vm.flights().forEach(function (f) { f._c = vm.colours[f.reg] || ''; }); }
    });

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function writeClipboard(text) {
        if ($window.navigator.clipboard && $window.navigator.clipboard.writeText) { return $q.when($window.navigator.clipboard.writeText(text)); }
        return $q(function (resolve, reject) {
            try {
                var ta = $document[0].createElement('textarea');
                ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
                $document[0].body.appendChild(ta); ta.select();
                var okCopy = $document[0].execCommand('copy');
                $document[0].body.removeChild(ta);
                if (okCopy) { resolve(); } else { reject(); }
            } catch (e) { reject(e); }
        });
    }
}
