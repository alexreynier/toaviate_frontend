/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Manage Club home and search · package `home` (wave 2), built 20 Nov 2026.
   Design: mockups/manage-club/home.html + home-index.js (the map: js/v2/mc_home/mc_home_index.js) + home-world.js + home-notes.js.
   Contract: mockups/v2-build/manage-club/home-be.md (every read / write under /api/v1/manage_club/v2/home/{club}/…).
   Report: mockups/v2-build/manage-club/home-fe.md. Styles css/v2/mc-home.css (prefix mch-), views views/v2/mc_home/.

   • The home: dashboard.v2.mc_home  /manage_club  (v1 dashboard.manage_club). Search first (actions, pages, single settings with
     their value now, people, aircraft, in the words people use; locked results last), then "Needs the club" (ONE ranked list from
     every area, the server's order), Today at a glance + Pick up where you left off, then the areas (by area / A to Z). A new club
     gets the set-up checklist in place of "Needs you". Each role's home is built from the areas it holds — a Safety post holder
     gets a home of their own (Safety only).
   • On every Manage Club v2 page (the shared <mc-bar>, js/v2/mc_core): the "Manage Club · Ops" tag is a MENU (this area's sections
     with what is waiting in each, then the person's other areas) and a Search button sits beside Back (<span mch-tag-menu>,
     <mch-find-btn>). The keys / and Ctrl / Cmd + K open the search on every dashboard.v2.mc_* state (the palette over the page;
     on the home, the hero's own box).
   • McHomeSearch keeps, per club, what the search needs (GET …/search, or the home read): who you are (`you`: role, areas, what
     you may see), pins, recents, the club's aircraft with ONE status each, single settings' words, members total. Pins
     (PUT …/pins) and recents (POST …/recent) are per person per club on the server; searches that found nothing are counted
     anonymously (POST …/missed). People come from GET …/find?q= as you type.
   No native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_home', {
        url: '/manage_club',
        templateUrl: 'views/v2/mc_home/home.html',
        controller: 'McHomeController',
        controllerAs: 'vm',
        // anyone holding a Manage Club area at a club, and the club's Safety post holders (their own home: decision 2)
        data: { mcArea: 'ops', mcOpen: ['accounting', 'admin', 'super_admin', 'sms_post'] }
    });
    DesignRoutesProvider.map('dashboard.manage_club', 'dashboard.v2.mc_home');
}]);

/* ═════════════ McHomeData — the package's API (home-be.md) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McHomeData', McHomeData);
McHomeData.$inject = ['$http'];
function McHomeData($http) {
    function base(club) { return '/api/v1/manage_club/v2/home/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false && d.error && d.error !== 'SERVER_ERROR' && d.error !== 'NETWORK_ERROR' && d.error !== 'REQUEST_FAILED') { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    return {
        home: function (club) { return $http.get(base(club)).then(ok, bad); },
        needs: function (club) { return $http.get(base(club) + '/needs').then(ok, bad); },
        counts: function (club, fresh) { return $http.get(base(club) + '/counts' + (fresh ? '?fresh=1' : '')).then(ok, bad); },
        search: function (club) { return $http.get(base(club) + '/search').then(ok, bad); },
        find: function (club, q, limit) { return $http.get(base(club) + '/find' + qs({ q: q, limit: limit })).then(ok, bad); },
        pins: function (club, pins) { return $http.put(base(club) + '/pins', { pins: pins }).then(ok, bad); },
        recent: function (club, key) { return $http.post(base(club) + '/recent', { key: key }).then(ok, bad); },
        setup: function (club, putAway) { return $http.post(base(club) + '/setup', { put_away: !!putAway }).then(ok, bad); },
        missed: function (club, q) { return $http.post(base(club) + '/missed', { q: q }).then(ok, bad); }
    };
}

/* ═════════════ McHomeSearch — what the search knows about the person, per club, and how anything is opened ═════════════ */
app.factory('McHomeSearch', McHomeSearch);
McHomeSearch.$inject = ['$rootScope', '$state', '$q', '$timeout', '$compile', 'McHomeData', 'McHomeIndex', 'McClub', 'McRoles', 'ToastService'];
function McHomeSearch($rootScope, $state, $q, $timeout, $compile, McHomeData, McHomeIndex, McClub, McRoles, ToastService) {
    var I = McHomeIndex, TTL = 60000;
    var cache = {};     // club → { d: the search keys, at, promise }
    var cnt = {};       // club → { c: counts, at, promise }
    var sent = {};      // missed searches already counted on this visit
    var pal = null;     // the open palette { el, scope }
    var ORDER = { super: ['ops', 'accounting', 'admin', 'safety', 'super_admin'], manager: ['ops', 'accounting', 'admin', 'safety'], admin: ['admin', 'ops', 'safety'],
        ops: ['ops'], accounts: ['accounting'], safety: ['safety'] };
    var KEYS = ['you', 'super_admins', 'pins', 'pins_default', 'max_pins', 'recent', 'aircraft', 'settings', 'members_total', 'ready', 'club'];
    var service = {
        club: function () { return McClub.id() || 0; },
        load: load, seed: seed, data: data, you: you, allowed: allowed, superName: superName, aircraft: aircraft, acEntries: acEntries,
        togglePin: togglePin, remember: remember, open: open, go: go, palette: palette, closePalette: closePalette, paletteOpen: function () { return !!pal; },
        counts: counts, find: find, missed: missed, keyOf: keyOf
    };
    $rootScope.$on('$stateChangeStart', function () { closePalette(); });
    return service;

    function me() { return ($rootScope.globals && $rootScope.globals.currentUser) || {}; }
    function entry(club) { var c = String(+club || 0); return cache[c] || (cache[c] = { d: null, at: 0, promise: null }); }
    function data(club) { return entry(club).d || {}; }
    function seed(club, read) {
        if (!read || read.success === false) { return; }
        var e = entry(club), d = e.d || {};
        KEYS.forEach(function (k) { if (read[k] !== undefined) { d[k] = read[k]; } });
        if (d.you) { d.you.feats = featsOf(d); }
        e.d = d; e.at = Date.now(); e.ac = null;
        if (read.counts) { cnt[String(+club)] = { c: read.counts, at: Date.now(), promise: null }; }
    }
    /* the club's own switches the index asks about (McHomeIndex.off; 22 Nov 2026: the workbook import, E32) — off until the
       home or search read says so */
    function featsOf(d) { var c = (d && d.club) || {}; return { workbook_import: c.workbook_import === true || c.workbook_import === 1 }; }
    function load(club, force) {
        var e = entry(club);
        if (!+club) { return $q.when(null); }
        if (!force && e.d && e.d.you && Date.now() - e.at < TTL) { return $q.when(e.d); }
        if (e.promise) { return e.promise; }
        e.promise = McHomeData.search(club).then(function (res) {
            e.promise = null;
            if (res && res.success !== false) { seed(club, res); return e.d; }
            e.err = res; return e.d || null;
        });
        return e.promise;
    }
    /* who the person is at the club: the server's `you`, else (until it answers) today's roles read (McRoles) */
    function you(club) {
        var d = entry(club).d;
        if (d && d.you && angular.isArray(d.you.areas)) { return d.you; }
        return provisional(club);
    }
    function provisional(club) {
        var r = McRoles.get(club) || {}, a = r.areas || [], u = me();
        var role = r.staff || r.super_admin ? 'super' : r.manager ? 'manager' : a.indexOf('admin') > -1 ? 'admin' : a.indexOf('ops') > -1 ? 'ops'
            : a.indexOf('accounting') > -1 ? 'accounts' : r.sms_post ? 'safety' : null;
        var areas = role ? ORDER[role].slice() : [];
        if (role === 'ops' && a.indexOf('accounting') > -1) { areas.push('accounting'); }
        if (role === 'accounts' && r.sms_post) { areas.push('safety'); }
        if (role === 'ops' && r.sms_post && areas.indexOf('safety') < 0) { areas.push('safety'); }
        function h(x) { return areas.indexOf(x) > -1; }
        return { provisional: true, user_id: u.id, first_name: u.first_name || '', name: [u.first_name, u.last_name].filter(Boolean).join(' '), role: role, areas: areas,
            staff: !!r.staff, super_admin: !!r.super_admin, manager: !!r.manager, instructor: !!r.instructor, sms_post: !!r.sms_post, accounting_staff: !!r.accounting_staff,
            see_people: h('ops') || h('accounting') || h('admin'), see_money: h('accounting'), see_aircraft: h('ops'), can_settings: h('ops') || h('accounting') || h('admin'), can_setup: h('admin'),
            feats: featsOf(entry(club).d) };
    }
    function allowed(club) { var y = you(club); return !!(+club && y && y.areas && y.areas.length); }
    function superName(club) { var l = data(club).super_admins || []; return l.length && l[0].name ? l[0].name : ''; }
    function aircraft(club) { return data(club).aircraft || []; }
    function title(s) { s = String(s || '').replace(/\s*-\s*$/, '').trim(); return s && s === s.toUpperCase() ? s.toLowerCase().replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }) : s; }
    /* the club's aircraft as search entries (built once per read) */
    function acEntries(club) {
        var e = entry(club);
        if (e.ac) { return e.ac; }
        e.ac = aircraft(club).map(function (p) {
            var reg = String(p.reg || ''), bare = reg.replace('-', '').toLowerCase(), model = title(p.model);
            var d = [p.type, model].filter(Boolean).join(' · ') + (p.hidden ? ' · hidden from booking' : '');
            return I.prep({ id: 'ac:' + p.plane_id, k: 'ac', t: reg, d: d, c: p.colour || '', st: p.st || null, area: 'ops', ic: 'fa-plane', plane_id: p.plane_id,
                kw: bare + ', ' + bare.slice(1) + ', ' + bare.slice(2) + ', ' + (p.type || '') + ', ' + model, w: 'Aircraft',
                to: { state: 'dashboard.v2.mc_aircraft', params: { plane_id: p.plane_id } } });
        });
        return e.ac;
    }
    /* the key a thing is remembered by (recents): an index key, who:<user_id>, ac:<plane_id>; null = not remembered */
    function keyOf(e) {
        if (!e) { return null; }
        if (e.k === 'who') { return e.person && e.person.kind === 'member' && e.person.user_id ? 'who:' + e.person.user_id : (e.recentKey || null); }
        if (e.k === 'ac') { return e.plane_id ? 'ac:' + e.plane_id : null; }
        return I.BY[e.id] ? e.id : null;
    }
    function togglePin(club, key) {
        var e = entry(club), d = e.d;
        var x = I.BY[key];
        if (!d || !x) { return $q.when(false); }
        var before = (d.pins || []).slice(), l = before.slice(), i = l.indexOf(key), max = +d.max_pins || 8, wasDefault = !!d.pins_default;
        if (i > -1) { l.splice(i, 1); }
        else if (l.length >= max) { ToastService.warning('You have ' + max + ' pinned already', 'Unpin one first.'); return $q.when(false); }
        else { l.push(key); }
        d.pins = l; d.pins_default = false;
        $rootScope.$broadcast('mch:pins', { club: club, key: key, on: i < 0 });
        return McHomeData.pins(club, l).then(function (res) {
            if (res && res.success !== false) {
                if (angular.isArray(res.pins)) { d.pins = res.pins; }
                d.pins_default = !!res.pins_default;
                ToastService.success(i > -1 ? '“' + x.t + '” unpinned' : '“' + x.t + '” pinned to your Manage Club home');
                $rootScope.$broadcast('mch:pins', { club: club });
                return true;
            }
            d.pins = before; d.pins_default = wasDefault;
            $rootScope.$broadcast('mch:pins', { club: club });
            if (res && res.error === 'NOT_AVAILABLE') { ToastService.warning('Pins can’t be kept yet', 'This part of ToAviate is still being updated. Try again later.'); }
            else if (res && res.error === 'VALIDATION_ERROR' && res.max) { ToastService.warning('You have ' + res.max + ' pinned already', 'Unpin one first.'); }
            else { ToastService.error('Not pinned', (res && res.message) || 'Something went wrong. Try again.'); }
            return false;
        });
    }
    /* "Pick up where you left off": fire and forget (the write guard keeps quiet: SILENT_URL_PATTERNS) */
    function remember(club, key) {
        if (!key || !+club) { return; }
        McHomeData.recent(club, key).then(function (res) {
            if (res && res.success !== false && angular.isArray(res.recent)) { var d = entry(club).d; if (d) { d.recent = res.recent; $rootScope.$broadcast('mch:recent', { club: club }); } }
        });
    }
    /* open anything the index, a need or a person row points at */
    function open(e, club, opt) {
        opt = opt || {};
        var y = you(club);
        if (I.off(e, y)) { ToastService.warning('“' + e.t + '” is not open to this club', 'Ask ToAviate if the club needs it.'); return false; }
        if (!I.can(e, y)) {
            var who = I.whoCan(e), sa = superName(club);
            ToastService.warning(who + ' can open “' + e.t + '”', who === 'ToAviate staff' ? 'Ask ToAviate.' : (sa ? sa + ', the club super admin, gives roles.' : 'A club super admin gives roles.'));
            return false;
        }
        var t = I.target(e, y, opt.area);
        if (!t) { return false; }
        var key = opt.key !== undefined ? opt.key : keyOf(e);
        if (key) { remember(club, key); }
        closePalette();
        $state.go(t.state, t.params || {});
        return true;
    }
    function go(state, params, club, key) {
        if (!$state.get(state)) { ToastService.warning('That page is not ready yet', 'It opens from its own area while it is being built.'); return false; }
        if (key) { remember(club, key); }
        closePalette();
        $state.go(state, params || {});
        return true;
    }
    function counts(club, fresh) {
        var c = String(+club || 0), e = cnt[c];
        if (!+c) { return $q.when(null); }
        if (e && e.c && !fresh && Date.now() - e.at < 55000) { return $q.when(e.c); }
        if (e && e.promise) { return e.promise; }
        e = cnt[c] = { c: e && e.c, at: e ? e.at : 0, promise: null };
        e.promise = McHomeData.counts(club, fresh).then(function (res) {
            e.promise = null;
            if (res && res.success !== false && res.counts) { e.c = res.counts; e.at = Date.now(); }
            return e.c || null;
        });
        return e.promise;
    }
    function find(club, q, limit) { return McHomeData.find(club, q, limit || 6); }
    /* a search that found nothing: the words only, once per visit (no person, no club is kept by the server) */
    function missed(club, q) {
        var k = String(q || '').trim().toLowerCase();
        if (k.length < 2 || sent[k] || !+club) { return; }
        sent[k] = 1;
        McHomeData.missed(club, k);
    }
    /* the search over any Manage Club page (the Search button, / or Ctrl K) */
    function palette() {
        if (pal) { $timeout(function () { var i = pal.el[0].querySelector('.ta-combo__in'); if (i) { i.focus(); } }); return; }
        var scope = $rootScope.$new(true);
        scope.close = function () { closePalette(); };
        scope.scrim = function (ev) { if (ev && ev.target === ev.currentTarget) { closePalette(); } };
        var el = $compile('<div class="ta-dlg-scrim mch-pal" ng-click="scrim($event)"><div class="mch-pal__box" role="dialog" aria-modal="true" aria-label="Search Manage Club">' +
            '<mch-find where="pal" on-close="close()"></mch-find></div></div>')(scope);
        angular.element(document.body).append(el);
        pal = { el: el, scope: scope, back: document.activeElement };
    }
    function closePalette() {
        if (!pal) { return; }
        var p = pal; pal = null;
        p.el.remove(); p.scope.$destroy();
        if (p.back && p.back.focus && document.body.contains(p.back)) { try { p.back.focus(); } catch (e) {} }
    }
}

/* ═════════════ <mch-find where="hero|pal" on-close> — the ONE search box (picker B, .ta-combo), on the home and as the palette ═════════════
   Built by hand like the mockup (rows are a flat list so ↑ ↓ only move a class and nothing redraws): before you type, Near here
   (palette), Pinned by you, Recent, People in your role often want, Or try; after, the groups (Actions · Pages · Settings · People ·
   Aircraft) with "show all", "With <name>", Not part of your role (locked, greyed, who can), Did you mean, Matching just …, Look
   inside a list, and always a way on (Browse the areas, Ask ToAviate). Keys: ↓ opens, ↑ ↓ move, Enter opens the lit row, Esc closes. */
app.directive('mchFind', mchFindDirective);
mchFindDirective.$inject = ['$rootScope', '$state', '$stateParams', '$timeout', '$window', '$document', 'McHomeSearch', 'McHomeIndex', 'McClub', 'EnquiryAsk'];
function mchFindDirective($rootScope, $state, $stateParams, $timeout, $window, $document, McHomeSearch, McHomeIndex, McClub, EnquiryAsk) {
    var I = McHomeIndex, E = McHomeIndex.esc, seq = 0;
    return {
        restrict: 'E',
        scope: { where: '@', onClose: '&?' },
        link: function (scope, element) {
            var where = scope.where === 'pal' ? 'pal' : 'hero', pal = where === 'pal', uid = 'mch-' + where + (++seq);
            var club = McHomeSearch.club();
            var F = { open: pal, q: '', hi: 0, more: {}, rows: [], people: [], peopleQ: '', peopleMore: false, peopleBusy: false, pop: null, fresh: false };
            var peopleTimer = null, missTimer = null, popTimer = null, alive = true;
            var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
            function phone() { return !!(mq && mq.matches); }

            /* ── the DOM ── */
            var root = document.createElement('div');
            root.className = 'ta-combo mch-find mch-find--' + where;
            root.innerHTML = '<label class="ta-combo__box" for="' + uid + '-q"><i class="fas fa-search ta-combo__ic" aria-hidden="true"></i>' +
                '<input class="ta-combo__in" id="' + uid + '-q" type="text" role="combobox" aria-expanded="false" aria-controls="' + uid + '-menu" aria-autocomplete="list" autocomplete="off" autocapitalize="off" spellcheck="false">' +
                '<span class="mch-find__end"></span></label><button type="button" class="ta-combo__cancel" no-busy-guard>Cancel</button>' +
                '<div class="ta-combo__menu mch-menu" id="' + uid + '-menu" role="listbox" aria-label="Search results" hidden></div>';
            element[0].appendChild(root);
            var input = root.querySelector('input'), end = root.querySelector('.mch-find__end'), menu = root.querySelector('.ta-combo__menu'), cancel = root.querySelector('.ta-combo__cancel');

            function Y() { return McHomeSearch.you(club); }
            function D() { return McHomeSearch.data(club); }
            function holds(a) { return I.holds(Y(), a); }
            function placeholder() {
                if (phone()) { return 'Search Manage Club'; }
                return Y().role === 'safety' ? 'Search Safety: a report, a risk, a bulletin, or something to do' : 'Search Manage Club: a page, a setting, a member, an aircraft, or something to do';
            }
            function drawBox() {
                input.setAttribute('placeholder', placeholder());
                input.setAttribute('aria-expanded', F.open ? 'true' : 'false');
                root.classList.toggle('ta-combo--open', F.open);
                end.innerHTML = F.q ? '<button type="button" class="ta-combo__x" data-x="1" aria-label="Clear the search" no-busy-guard><i class="fas fa-times" aria-hidden="true"></i></button>'
                    : '<kbd class="mch-key ta-desk-only" title="Press / on any Manage Club page">/</kbd>';
                document.body.classList.toggle('ta-combo-lock', F.open && phone());
            }

            /* ── a row ── */
            function lead(e, a) {
                if (e.k === 'who') {
                    var p = e.person || {}, ini = ((p.first_name || e.t || ' ').charAt(0) + (p.last_name || '').charAt(0)).toUpperCase();
                    return p.roles && p.roles.instructor ? '<span class="ta-av ta-combo__av" aria-hidden="true">' + E(ini) + '</span>'
                        : '<span class="ta-av ta-av--member ta-combo__av" aria-hidden="true"><i class="fas fa-user"></i></span>';
                }
                return '<span class="ta-combo__lead mch-lead mch-lead--' + (e.shape || e.k) + ' mch-z mch-z--' + a + '"><i class="fas ' + E(e.ic) + '" aria-hidden="true"></i></span>';
            }
            function pill(st) { return st && st.label ? '<span class="ta-pill ta-pill--' + E(st.tone || 'muted') + '">' + E(st.label) + '</span>' : ''; }
            function setVal(e) {
                var s = (D().settings || {})[e.id.split('.')[0]];
                if (!s || !s.words) { return ''; }
                if (e.part === false) { return ''; }
                if (e.part) { var bit = String(s.words).split(' · ').filter(function (x) { return e.part.test(x); })[0]; return bit || ''; }
                return String(s.words);
            }
            function row(e, o) {
                o = o || {};
                var you = Y(), pins = D().pins || [], a = e.k === 'who' || e.k === 'ac' ? (holds('ops') ? 'ops' : (you.areas || [])[0] || 'ops') : I.areaFor(e, you);
                var i = F.rows.length, hi = i === F.hi, pinned = pins.indexOf(e.id) > -1, isIdx = !!I.BY[e.id];
                var canPin = !o.locked && isIdx && (e.k === 'act' || e.k === 'page' || e.k === 'set') && !o.extra;
                var r = '', sub = '', val = e.k === 'set' ? setVal(e) : '';
                F.rows.push({ e: e, o: o });
                if (o.locked) { r = '<span class="mch-opt__lock"><i class="fas fa-lock" aria-hidden="true"></i><span class="ta-desk-only">' + E(I.whoCan(e)) + '</span></span>'; }
                else if (e.k === 'set') { r = val ? '<span class="mch-opt__val ta-desk-only">' + E(val) + '</span>' : ''; }
                else if (e.k === 'who' || e.k === 'ac') { r = pill(e.st); }
                if (o.locked) { sub = '<span class="ta-phone-only">' + E(I.whoCan(e)) + ' · </span>' + E(e.k === 'set' && !e.on ? I.AREAS[e.area].t + ' → ' + e.w : e.w); }
                else if (e.k === 'who' || e.k === 'ac') { sub = E(e.d || ''); }
                else {
                    sub = (e.k === 'set' && val ? '<span class="ta-phone-only mch-opt__pv">' + E(val) + ' · </span>' : '') +
                        '<span class="mch-opt__w">' + E(o.extra ? e.w : I.where(e, you)) + '</span>' + (e.d ? '<span class="ta-desk-only"> · ' + E(e.d) + '</span>' : '');
                }
                return '<div class="ta-combo__opt mch-opt mch-opt--' + (e.shape || e.k) + (hi ? ' ta-combo__opt--hi' : '') + (o.locked ? ' mch-opt--locked' : '') + (e.k === 'ac' ? ' ta-combo__opt--ac' : '') +
                    ' mch-z mch-z--' + a + '" role="option" id="' + uid + '-o-' + i + '" aria-selected="' + hi + '" data-i="' + i + '"' + (e.k === 'ac' && e.c ? ' style="--ac:' + E(e.c) + '"' : '') + '>' +
                    lead(e, a) + '<span class="ta-combo__txt"><span class="ta-combo__t">' + (o.lit ? I.mark(e.t, o.lit) : E(e.t)) + '</span><span class="ta-combo__s">' + sub + '</span></span>' +
                    (o.via ? '<span class="mch-opt__via ta-desk-only">' + E(o.via) + '</span>' : '') +
                    (r ? '<span class="ta-combo__r mch-opt__r">' + r + '</span>' : '') +
                    (canPin ? '<button type="button" class="mch-star' + (pinned ? ' mch-star--on' : '') + (F.pop === e.id ? ' mch-star--pop' : '') + '" data-pin="' + E(e.id) + '" aria-pressed="' + pinned +
                        '" aria-label="' + (pinned ? 'Unpin ' : 'Pin ') + E(e.t) + '" title="' + (pinned ? 'Pinned. Press to unpin' : 'Pin it to your Manage Club home') + '" no-busy-guard><i class="' + (pinned ? 'fas' : 'far') + ' fa-star" aria-hidden="true"></i></button>' : '') +
                    '<kbd class="mch-enter ta-desk-only" aria-hidden="true">↵</kbd></div>';
            }
            function grp(label, right) { return '<div class="ta-combo__grp" role="presentation"><span>' + label + '</span>' + (right ? '<span>' + right + '</span>' : '') + '</div>'; }
            function ids(list) { var you = Y(); return (list || []).map(function (id) { return I.BY[id]; }).filter(function (e) { return e && I.can(e, you); }); }

            /* recents: index keys, and the people / aircraft the server resolved */
            function recentEntries() {
                var acs = McHomeSearch.acEntries(club), by = {};
                acs.forEach(function (x) { by[x.id] = x; });
                return (D().recent || []).map(function (r) {
                    if (r.kind === 'index') { return I.BY[r.key] || null; }
                    if (r.kind === 'ac') { return by['ac:' + r.plane_id] || I.prep({ id: 'ac:' + r.plane_id, k: 'ac', t: r.reg, d: r.model || '', area: 'ops', ic: 'fa-plane', plane_id: r.plane_id, w: 'Aircraft', to: { state: 'dashboard.v2.mc_aircraft', params: { plane_id: r.plane_id } } }); }
                    if (r.kind === 'who') {
                        return I.prep({ id: 'who:' + r.user_id, k: 'who', t: r.name || '', d: r.tier || '', area: 'ops', ic: 'fa-user', recentKey: 'who:' + r.user_id, person: { kind: 'member', user_id: r.user_id, member_id: r.member_id, first_name: r.name },
                            to: r.member_id ? { state: 'dashboard.v2.mc_member', params: { member_id: r.member_id } } : null, w: 'Members' });
                    }
                    return null;
                }).filter(function (e) { return e && I.can(e, Y()); });
            }
            /* people from the server: one status each, the server's best match first */
            function peopleEntries() {
                return (F.people || []).map(function (p, n) {
                    var to = p.go === 'invoices' ? { state: 'dashboard.v2.mc_invoices', params: { q: p.name } }
                        : p.go === 'joining' ? { state: 'dashboard.v2.mc_joining', params: {} }
                        : p.member_id ? { state: 'dashboard.v2.mc_member', params: { member_id: p.member_id } } : null;
                    return I.prep({ id: 'who:' + (p.user_id || ('r' + p.request_id)), k: 'who', t: p.name || [p.first_name, p.last_name].join(' '), d: p.sub || p.tier || '', st: p.st || null,
                        area: 'ops', ic: 'fa-user', person: p, to: to, _srv: true, _rank: n, w: 'Members' });
                });
            }
            /* the page you are on and its section's other pages ("Near here", the palette) */
            function near() {
                if (!pal) { return null; }
                var pg = I.pageOf($state.current.name, $stateParams, null);
                if (!pg) { return null; }
                var sc = I.section(pg.area, pg.sec), you = Y();
                if (!sc) { return null; }
                var sibs = I.secPages(sc).filter(function (x) { return x.id !== pg.id && I.can(x, you); });
                return sibs.length ? { pg: pg, sc: sc, sibs: sibs } : null;
            }
            function inside(q) {   // the lists too big for a quick index: hand the words on to the list's own search
                var o = [], num = /^\d{3,}$/.test(q), mt = D().members_total, you = Y();
                var inv = { id: 'in:invoices', k: 'in', t: num ? 'Invoice ' + q : 'Invoices matching “' + q + '”', ic: 'fa-file-invoice-dollar', area: holds('accounting') ? 'accounting' : 'ops', w: 'Look in Invoices', d: '',
                    to: { state: 'dashboard.v2.mc_invoices', params: { q: q } } };
                if (num && (holds('accounting') || holds('ops'))) { o.push(inv); }
                if (holds('ops') || holds('admin') || holds('accounting')) { o.push({ id: 'in:members', k: 'in', t: 'Members matching “' + q + '”', ic: 'fa-users', area: holds('ops') ? 'ops' : holds('admin') ? 'admin' : 'accounting', d: '',
                    w: mt != null ? 'Look through all ' + mt + ' members' : 'Look through the members', to: { state: 'dashboard.v2.mc_members', params: { q: q } } }); }
                if (!num && holds('accounting')) { o.push(inv); }
                if (holds('ops')) {
                    o.push({ id: 'in:flights', k: 'in', t: 'Flights matching “' + q + '”', ic: 'fa-paper-plane', area: 'ops', w: 'Look in Flights', d: '', to: { state: 'dashboard.v2.mc_flights', params: { q: q } } });
                    o.push({ id: 'in:vouchers', k: 'in', t: 'Vouchers matching “' + q + '”', ic: 'fa-ticket-alt', area: 'ops', w: 'A voucher code or a name', d: '', to: { state: 'dashboard.v2.mc_vouchers', params: { q: q } } });
                }
                return o.filter(function (x) { return I.can(x, you); }).slice(0, 3);
            }
            function withTop(e) {
                var first = String(e.t).split(' ')[0], acts = [], p = e.person || {};
                function w(id, t, ic, area, whr, to) { acts.push({ id: 'with:' + id, k: 'with', shape: 'act', t: t, ic: ic, area: area, w: whr, d: '', to: to }); }
                if (e.k === 'ac') {
                    if (holds('ops')) {
                        w('a-check', 'Record a check on ' + e.t, 'fa-clipboard-check', 'ops', 'Ops → Maintenance', { state: 'dashboard.v2.mc_record_check', params: { plane_id: e.plane_id } });
                        w('flights', e.t + '’s flights', 'fa-paper-plane', 'ops', 'Ops → Flights', { state: 'dashboard.v2.mc_flights', params: { ac: e.plane_id } });
                        w('a-offline', 'Take ' + e.t + ' offline', 'fa-ban', 'ops', 'Ops → Maintenance', { state: 'dashboard.v2.mc_maintenance_aircraft', params: { plane_id: e.plane_id } });
                    }
                } else if (p.kind === 'member' || e.recentKey) {
                    if (holds('ops')) { w('a-pay', 'Take a payment from ' + first, 'fa-cash-register', 'ops', 'Ops → Take payment', { state: 'dashboard.v2.mc_take_payment', params: { q: e.t } }); }
                    if (holds('accounting')) { w('invoices', first + '’s invoices and payments', 'fa-file-invoice-dollar', 'accounting', 'Accounting → Invoices', { state: 'dashboard.v2.mc_invoices', params: { q: e.t } }); }
                    if (holds('admin') && p.member_id) { w('records', first + '’s training records', 'fa-file-signature', 'admin', 'Admin → Training', { state: 'dashboard.v2.mc_member', params: { member_id: p.member_id, tab: 'activity' } }); }
                }
                acts = acts.filter(function (x) { return I.can(x, Y()); }).slice(0, 3);
                if (!acts.length) { return ''; }
                return grp('With ' + E(e.t)) + acts.map(function (x) { return row(x, { extra: 1 }); }).join('');
            }
            function tryWords() {
                var you = Y(), l = (I.TRY[you.role] || I.TRY.ops).slice(), ac = McHomeSearch.aircraft(club);
                if (you.see_aircraft && ac.length && ac[0].reg) { l.splice(Math.min(3, l.length), 0, ac[0].reg); }
                return l;
            }
            /* "Try the everyday word for it, such as …" when nothing matched (E46, 22 Nov 2026): the role's own words to try, each
               one that finds something for this person here — never a word for something they can't do. Each is a link that tries it */
            function hintWords() {
                var you = Y(), out = [];
                (I.TRY[you.role] || I.TRY.ops).forEach(function (w) { if (out.length < 3 && I.search(w, you, { noPartial: 1 }).n) { out.push(w); } });
                return out;
            }
            function hintLine() {
                var l = hintWords().map(function (w) { return '“<button type="button" class="ta-link" data-try="' + E(w) + '" no-busy-guard>' + E(w) + '</button>”'; });
                var words = l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' + l[l.length - 1] : l.join('');
                return l.length ? 'Try the everyday word for it, such as ' + words + '.' : 'Try the everyday word for it.';
            }

            /* ── the menu ── */
            function build() {
                var you = Y(), d = D(), q = F.q.trim(), html = '', pins = d.pins || [];
                F.rows = [];
                if (!q) {
                    var nh = near(), nearIds = nh ? nh.sibs.map(function (x) { return x.id; }) : [];
                    var rec = recentEntries(), recIds = rec.map(function (x) { return x.id; });
                    if (nh) { html += grp('<i class="fas fa-map-marker-alt" aria-hidden="true"></i> Near here · ' + E(I.AREAS[nh.pg.area].t) + ' → ' + E(nh.sc.t)) + nh.sibs.map(function (e) { return row(e); }).join(''); }
                    var pl = ids(pins).filter(function (e) { return nearIds.indexOf(e.id) < 0; });
                    var rl = rec.filter(function (e) { return pins.indexOf(e.id) < 0 && nearIds.indexOf(e.id) < 0 && !(nh && e.id === nh.pg.id); }).slice(0, 4);
                    var sl = ids(I.SUGGEST[you.role] || []).filter(function (e) { return pins.indexOf(e.id) < 0 && recIds.indexOf(e.id) < 0; }).slice(0, 3);
                    if (pl.length) { html += grp('<i class="fas fa-star" aria-hidden="true"></i> Pinned by you') + pl.map(function (e) { return row(e); }).join(''); }
                    if (rl.length) { html += grp('<i class="fas fa-history" aria-hidden="true"></i> Recent') + rl.map(function (e) { return row(e); }).join(''); }
                    if (sl.length) { html += grp('<i class="fas fa-lightbulb" aria-hidden="true"></i> People in your role often want') + sl.map(function (e) { return row(e); }).join(''); }
                    html += '<div class="ta-combo__grp" role="presentation"><span>Or try</span></div><div class="ta-combo__chips"><div class="ta-chips">' +
                        tryWords().map(function (t) { return '<button type="button" class="ta-chip" data-try="' + E(t) + '" no-busy-guard>' + E(t) + '</button>'; }).join('') + '</div></div>';
                } else {
                    var res = I.search(q, you, { pins: pins, recent: (d.recent || []).map(function (r) { return r.key; }), more: F.more, people: you.see_people && F.peopleQ === q ? peopleEntries() : [],
                        aircraft: you.see_aircraft ? McHomeSearch.acEntries(club) : [], peopleTotal: F.peopleQ === q ? F.peopleTotal : 0 });
                    if (res.means) { html += '<div class="ta-combo__hint mch-means"><i class="fas fa-exchange-alt" aria-hidden="true"></i><span>“' + E(res.means[0]) + '” means <b>' + E(res.means[1]) + '</b> here.</span></div>'; }
                    res.groups.forEach(function (g, gi) {
                        var right = g.total > g.rows.length && !(g.k === 'who' && F.more.who) ? g.rows.length + ' of ' + g.total + ' · <button type="button" class="ta-link mch-more" data-more="' + g.k + '" no-busy-guard>show all</button>' : (g.total > 1 ? String(g.total) : '');
                        html += grp(g.label, right) + g.rows.map(function (h) { return row(h.e, { lit: h.lit, via: h.via }); }).join('');
                        if (gi === 0 && res.withTop) { html += withTop(res.withTop); }
                    });
                    if (res.locked.length) { html += grp('<i class="fas fa-lock" aria-hidden="true"></i> Not part of your role') + res.locked.map(function (h) { return row(h.e, { locked: 1, lit: h.lit }); }).join(''); }
                    if (!res.n) {
                        html += '<div class="ta-combo__none mch-none"><b>' + (res.locked.length ? 'Nothing else matches “' + E(q) + '”' : 'Nothing in Manage Club is called “' + E(q) + '”') + '</b>' +
                            (res.dym ? '<span>Did you mean <button type="button" class="ta-link" data-try="' + E(res.dym) + '" no-busy-guard>' + E(res.dym) + '</button>?</span>'
                                : '<span>' + hintLine() + (you.role !== 'super' ? ' Some things are only offered to other roles.' : '') + '</span>') + '</div>';
                    }
                    if (!res.n && res.partial) { html += grp('Matching just “' + E(res.partial.raw) + '”') + res.partial.rows.map(function (h) { return row(h.e, { lit: h.lit }); }).join(''); }
                    var ins = res.n && res.top >= 60 && !/^\d{3,}$/.test(q) ? [] : inside(q);
                    if (ins.length && q.length > 2) { html += grp(res.n ? 'Look inside a list' : 'It may be inside a list') + ins.map(function (e) { return row(e, { extra: 1 }); }).join(''); }
                    if (!res.n) {
                        html += '<div class="mch-none__more"><button type="button" class="ta-link" data-browse="1" no-busy-guard><i class="fas fa-th-large" aria-hidden="true"></i>Browse the areas instead</button>' +
                            '<button type="button" class="ta-link" data-ask="1" no-busy-guard><i class="fas fa-life-ring" aria-hidden="true"></i>Ask ToAviate where it is</button></div>';
                    }
                    countMiss(q, res);
                }
                if (F.hi >= F.rows.length) { F.hi = Math.max(0, F.rows.length - 1); }
                html += '<div class="ta-combo__foot ta-combo__foot--keys mch-keys"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span><span class="ta-sp"></span><span><kbd>/</kbd> or <kbd>Ctrl</kbd> <kbd>K</kbd> from any Manage Club page</span></div>';
                menu.innerHTML = html;
                menu.hidden = !F.open;
                if (F.fresh) { menu.classList.add('ta-combo__menu--in'); F.fresh = false; $timeout(function () { menu.classList.remove('ta-combo__menu--in'); }, 200); }
                input.setAttribute('aria-activedescendant', F.rows.length ? uid + '-o-' + F.hi : '');
            }
            function draw() { drawBox(); if (F.open) { build(); } else { menu.hidden = true; menu.innerHTML = ''; } }

            /* a search that found nothing (no index result and no person) is counted once, two seconds on */
            function countMiss(q, res) {
                if (missTimer) { $timeout.cancel(missTimer); missTimer = null; }
                if (res.n || res.locked.length || q.length < 2) { return; }
                if (Y().see_people && (F.peopleBusy || F.peopleQ !== q)) { return; }
                missTimer = $timeout(function () { if (F.q.trim() === q) { McHomeSearch.missed(club, q); } }, 2000);
            }
            function askPeople() {
                if (peopleTimer) { $timeout.cancel(peopleTimer); peopleTimer = null; }
                var q = F.q.trim();
                if (!Y().see_people || q.length < 2) { F.people = []; F.peopleQ = q; F.peopleMore = false; return; }
                F.peopleBusy = true;
                peopleTimer = $timeout(function () { fetchPeople(q, 6); }, 250);
            }
            function fetchPeople(q, limit) {
                McHomeSearch.find(club, q, limit).then(function (res) {
                    if (!alive || F.q.trim() !== q) { return; }
                    F.peopleBusy = false; F.peopleQ = q;
                    F.people = res && res.success !== false && angular.isArray(res.people) ? res.people : [];
                    F.peopleMore = !!(res && res.more); F.peopleTotal = res && res.total != null ? +res.total : F.people.length;
                    if (F.open) { build(); }
                });
            }

            /* ── doing things ── */
            function setOpen(on) {
                if (F.open === on) { return; }
                F.open = on; F.fresh = on;
                if (!on) { F.hi = 0; }
                draw();
            }
            function focusQ() { $timeout(function () { try { input.focus({ preventScroll: true }); var n = input.value.length; input.setSelectionRange(n, n); } catch (e) {} }); }
            function setQ(v) {
                F.q = v; input.value = v; F.hi = 0; F.more = {};
                askPeople();
                if (!F.open) { F.open = true; F.fresh = true; }
                draw(); focusQ();
            }
            function close() {
                var q = F.q.trim();
                if (q.length >= 2 && F.rows.length === 0) { McHomeSearch.missed(club, q); }
                if (pal) { if (scope.onClose) { scope.$applyAsync(function () { scope.onClose(); }); } return; }
                F.q = ''; input.value = ''; F.more = {}; F.people = []; F.peopleQ = '';
                setOpen(false);
                draw();
            }
            function moveHi(step) {
                var opts = menu.querySelectorAll('.ta-combo__opt');
                if (!opts.length) { return; }
                var i = F.hi + step;
                if (i < 0) { i = opts.length - 1; }
                if (i >= opts.length) { i = 0; }
                for (var k = 0; k < opts.length; k++) { opts[k].classList.toggle('ta-combo__opt--hi', k === i); opts[k].setAttribute('aria-selected', k === i ? 'true' : 'false'); }
                F.hi = i;
                input.setAttribute('aria-activedescendant', uid + '-o-' + i);
                if (opts[i].scrollIntoView) { opts[i].scrollIntoView({ block: 'nearest' }); }
            }
            function openRow(i) {
                var r = F.rows[i];
                if (!r) { return; }
                scope.$applyAsync(function () {
                    if (r.o.locked) { McHomeSearch.open(r.e, club); focusQ(); return; }
                    if (r.e.k === 'in' || r.e.k === 'with') { if (r.e.to) { McHomeSearch.go(r.e.to.state, r.e.to.params, club, null); } }
                    else { McHomeSearch.open(r.e, club); }
                    if (!pal) { close(); }
                });
            }
            function browse() {
                scope.$applyAsync(function () {
                    if ($state.current.name === 'dashboard.v2.mc_home' && !pal) {
                        close();
                        $timeout(function () { var el = document.getElementById('mch-areas'); if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
                    } else { McHomeSearch.go('dashboard.v2.mc_home', {}, club, null); }
                });
            }
            function ask() {
                var q = F.q.trim();
                scope.$applyAsync(function () {
                    if (pal && scope.onClose) { scope.onClose(); }
                    EnquiryAsk.open({ topic: 'general', message: 'Where do I find “' + q + '” in Manage Club?', clubId: club || null,
                        context: { source: 'mc_home_search', page: 'Manage Club search', items: [{ k: 'Searched for', v: q }, { k: 'Club', v: McClub.title(club) }] } });
                });
            }
            function pin(key) {
                scope.$applyAsync(function () {
                    McHomeSearch.togglePin(club, key).then(function (okd) {
                        if (okd && F.open) { F.pop = key; build(); if (popTimer) { $timeout.cancel(popTimer); } popTimer = $timeout(function () { F.pop = null; }, 400); }
                    });
                    if (F.open) { build(); }
                    focusQ();
                });
            }

            /* ── events ── */
            input.addEventListener('input', function () {
                F.q = input.value; F.hi = 0; F.more = {};
                askPeople();
                if (!F.open) { F.open = true; F.fresh = true; }
                draw();
            });
            input.addEventListener('click', function () { if (!F.open) { setOpen(true); } });
            input.addEventListener('keydown', function (ev) {
                if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
                    ev.preventDefault();
                    if (!F.open) { setOpen(true); return; }
                    moveHi(ev.key === 'ArrowDown' ? 1 : -1);
                } else if (ev.key === 'Enter') {
                    ev.preventDefault();
                    if (F.open) { openRow(F.hi); }
                } else if (ev.key === 'Escape' || ev.key === 'Esc') {
                    ev.preventDefault(); ev.stopPropagation();
                    if (pal) { close(); return; }
                    if (F.open) { setOpen(false); if (phone()) { input.blur(); } }
                }
            });
            end.addEventListener('click', function (ev) {
                if (ev.target.closest('[data-x]')) { ev.preventDefault(); F.q = ''; input.value = ''; F.hi = 0; F.more = {}; F.people = []; F.peopleQ = ''; draw(); focusQ(); }
            });
            cancel.addEventListener('click', function (ev) { ev.preventDefault(); close(); if (phone()) { input.blur(); } });
            menu.addEventListener('mousedown', function (ev) { if (!ev.target.closest('input')) { ev.preventDefault(); } });   // keep the cursor in the box
            menu.addEventListener('click', function (ev) {
                var t = ev.target, x;
                if ((x = t.closest('[data-pin]'))) { ev.stopPropagation(); pin(x.getAttribute('data-pin')); return; }
                if ((x = t.closest('[data-more]'))) {
                    var k = x.getAttribute('data-more'); F.more[k] = 1;
                    if (k === 'who' && F.peopleMore) { fetchPeople(F.q.trim(), 20); }
                    build(); focusQ(); return;
                }
                if ((x = t.closest('[data-try]'))) { setQ(x.getAttribute('data-try')); return; }
                if (t.closest('[data-browse]')) { browse(); return; }
                if (t.closest('[data-ask]')) { ask(); return; }
                if ((x = t.closest('[data-i]'))) { openRow(+x.getAttribute('data-i')); }
            });
            function outside(ev) {
                if (pal || !F.open) { return; }
                var t = ev.target;
                if (root.contains(t) || (t.closest && t.closest('.toast, .toast-container, #toast-container, .ta-dlg-scrim'))) { return; }
                setOpen(false);
            }
            $document[0].addEventListener('click', outside, true);
            function onMq() { drawBox(); }
            if (mq) { if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }

            var offFind = $rootScope.$on('mch:find', function () {
                if (pal) { return; }
                setOpen(true);
                $window.scrollTo(0, 0);
                focusQ();
            });
            var offFocus = $rootScope.$on('mch:find:focus', function () { if (!pal && !phone()) { focusQ(); } });
            var offPins = $rootScope.$on('mch:pins', function () { if (F.open) { build(); } });
            var offRecent = $rootScope.$on('mch:recent', function () { if (F.open && !F.q) { build(); } });
            var offLoad = $rootScope.$on('mch:loaded', function () { drawBox(); if (F.open) { build(); } });

            scope.$on('$destroy', function () {
                alive = false;
                [peopleTimer, missTimer, popTimer].forEach(function (t) { if (t) { $timeout.cancel(t); } });
                $document[0].removeEventListener('click', outside, true);
                if (mq) { if (mq.removeEventListener) { mq.removeEventListener('change', onMq); } else if (mq.removeListener) { mq.removeListener(onMq); } }
                offFind(); offFocus(); offPins(); offRecent(); offLoad();
                document.body.classList.remove('ta-combo-lock');
            });

            /* ── start ── */
            draw();
            if (pal) {
                McHomeSearch.load(club).then(function () { if (alive) { draw(); } });
                focusQ();
            }
        }
    };
}

/* ═════════════ the page bar on every Manage Club v2 page: the tag that is a menu, and Search beside Back ═════════════
   Mounted by the shared <mc-bar> (js/v2/mc_core): <span class="mch-tagwrap" mch-tag-menu area="ops"><mc-tag …></mc-tag></span> and
   <mch-find-btn>. For someone who holds no Manage Club area at the club (an instructor on Today, the CAA form) the tag stays
   the plain tag and there is no Search button. Counts: GET …/home/{club}/counts (≤ 60 s old), the same lines as the home. */
app.directive('mchTagMenu', mchTagMenuDirective);
mchTagMenuDirective.$inject = ['$state', '$stateParams', '$document', 'McHomeSearch', 'McHomeIndex', 'McFmt'];
function mchTagMenuDirective($state, $stateParams, $document, McHomeSearch, McHomeIndex, McFmt) {
    var I = McHomeIndex;
    return {
        restrict: 'A',
        scope: { area: '@' },
        template:
            '<span class="mch-am" ng-if="on()">' +
              '<button type="button" class="mc-tag mch-tagbtn" ng-click="toggle()" aria-haspopup="menu" aria-expanded="{{ open ? \'true\' : \'false\' }}" title="Move to another section or area" no-busy-guard>' +
                '<i class="fas fa-building" aria-hidden="true"></i>Manage Club<span ng-if="word()">{{ word() }}</span><i class="fas fa-chevron-down mch-tagbtn__chev" aria-hidden="true"></i></button>' +
              '<div class="ta-pickmenu-scrim" ng-if="open" ng-click="toggle()"></div>' +
              '<div class="ta-pickmenu mch-am__menu" ng-if="open" ng-class="{\'mch-am__menu--still\': still}" role="menu" aria-label="Move around Manage Club">' +
                '<div class="ta-pickmenu__grab"></div>' +
                '<div class="ta-pickmenu__hd"><b>Move around Manage Club</b><button type="button" class="ta-ib" ng-click="toggle()" aria-label="Close" no-busy-guard><i class="fas fa-times" aria-hidden="true"></i></button></div>' +
                '<ul class="ta-pickmenu__list">' +
                  '<li class="ta-pickmenu__grp">{{ m.here ? \'You are in \' + m.A.t : m.A.t }}</li>' +
                  '<li class="ta-pickmenu__opt" ng-repeat="s in m.secs" ng-class="{\'ta-pickmenu__opt--hi\': s.on}" role="menuitem" tabindex="0" ng-click="go(s)" ng-keydown="key($event, s)">' +
                    '<span class="ta-ic ta-ic--sm"><i class="fas {{ s.ic }}" aria-hidden="true"></i></span>' +
                    '<span class="ta-pickmenu__txt"><span class="ta-pickmenu__t">{{ s.t }}</span><span class="ta-pickmenu__s" ng-if="s.names">{{ s.names }}</span></span>' +
                    '<span class="mch-n" ng-if="s.n" title="{{ s.n }} waiting">{{ s.n }}</span>' +
                    '<i class="fas fa-map-marker-alt ta-pickmenu__chk" title="You are here" ng-if="s.on"></i></li>' +
                  '<li class="ta-pickmenu__grp" ng-if="m.others.length">{{ m.others.length > 1 ? \'Your other areas\' : \'Your other area\' }}</li>' +
                  '<li class="ta-pickmenu__opt" ng-repeat="o in m.others" role="menuitem" tabindex="0" ng-click="pick(o.k)" ng-keydown="keyArea($event, o.k)">' +
                    '<span class="mch-lead mch-lead--page mch-z mch-z--{{ o.k }}"><i class="fas {{ o.ic }}" aria-hidden="true"></i></span>' +
                    '<span class="ta-pickmenu__txt"><span class="ta-pickmenu__t">{{ o.t }}</span><span class="ta-pickmenu__s" ng-class="{\'ta-pickmenu__s--warn\': o.n}">{{ o.n ? o.n + \' waiting\' : o.sub }}</span></span>' +
                    '<i class="fas fa-chevron-right mch-am__go" aria-hidden="true"></i></li>' +
                '</ul>' +
                '<div class="ta-pickmenu__foot"><button type="button" class="ta-link" ng-click="home()" no-busy-guard><i class="fas fa-th-large" aria-hidden="true"></i>Manage Club home</button>' +
                  '<button type="button" class="ta-link" ng-click="search()" no-busy-guard><i class="fas fa-search" aria-hidden="true"></i>Search</button></div>' +
              '</div>' +
            '</span>' +
            '<mc-tag ng-if="!on()" area="{{ area }}"></mc-tag>',
        link: function (scope) {
            var club = McHomeSearch.club(), counts = null, cur = null;
            scope.open = false; scope.still = false; scope.m = { secs: [], others: [] };
            if (McHomeSearch.allowed(club)) { McHomeSearch.load(club); }
            scope.on = function () { return !!I.AREAS[scope.area] && McHomeSearch.allowed(club); };
            scope.word = function () { return McFmt.areaWord(scope.area); };
            function you() { return McHomeSearch.you(club); }
            function stateCount(states) {
                var by = (counts && counts.by_state) || {}, n = 0, seen = {};
                states.forEach(function (s) { if (!seen[s]) { seen[s] = 1; n += +by[s] || 0; } });
                return n;
            }
            function make() {
                var y = you(), area = scope.area, mine = y.areas || [];
                var a = cur || (I.holds(y, area) && I.AREAS[area] ? area : mine[0] || area), A = I.AREAS[a];
                if (!A) { scope.m = { secs: [], others: [] }; return; }
                var here = a === area, pg = I.pageOf($state.current.name, $stateParams, area);
                scope.m = {
                    A: A, here: here,
                    secs: A.secs.map(function (sc) {
                        var pages = I.secPages(sc).filter(function (x) { return I.can(x, y); });
                        if (!pages.length) { return null; }
                        var states = [];
                        pages.forEach(function (x) { states = states.concat(x.states); });
                        return { id: sc.id, t: sc.t, ic: sc.ic, first: pages[0], names: pages.length > 1 ? pages.map(function (x) { return x.t; }).join(' · ') : '',
                            n: stateCount(states), on: here && !!pg && pg.area === a && pg.sec === sc.id };
                    }).filter(Boolean),
                    others: mine.filter(function (x) { return x !== a && I.AREAS[x]; }).map(function (x) {
                        return { k: x, t: I.AREAS[x].t, ic: I.AREAS[x].ic, sub: I.AREAS[x].sub, n: counts && counts.by_area ? +counts.by_area[x] || 0 : 0 };
                    })
                };
            }
            function onKey(ev) { if (ev.key === 'Escape' || ev.key === 'Esc') { scope.$apply(function () { close(); }); } }
            function close() { if (!scope.open) { return; } scope.open = false; cur = null; $document.off('keydown', onKey); }
            scope.toggle = function () {
                if (scope.open) { close(); return; }
                scope.open = true; scope.still = false; cur = null;
                make();
                $document.on('keydown', onKey);
                McHomeSearch.load(club).then(function () { if (scope.open) { make(); } });
                McHomeSearch.counts(club).then(function (c) { counts = c; if (scope.open) { make(); } });
            };
            scope.pick = function (k) { cur = k; scope.still = true; make(); };
            scope.go = function (s) { var a = cur || scope.area; close(); McHomeSearch.open(s.first, club, { area: I.AREAS[a] ? a : undefined }); };
            scope.key = function (ev, s) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); scope.go(s); } };
            scope.keyArea = function (ev, k) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); scope.pick(k); } };
            scope.home = function () { close(); McHomeSearch.go('dashboard.v2.mc_home', {}, club, null); };
            scope.search = function () { close(); McHomeSearch.palette(); };
            scope.$on('$destroy', function () { $document.off('keydown', onKey); });
        }
    };
}

app.directive('mchFindBtn', mchFindBtnDirective);
mchFindBtnDirective.$inject = ['McHomeSearch'];
function mchFindBtnDirective(McHomeSearch) {
    return {
        restrict: 'E',
        scope: {},
        template: '<button type="button" class="mch-findbtn" ng-if="on()" ng-click="open()" aria-label="Search Manage Club" title="Search Manage Club" no-busy-guard>' +
            '<i class="fas fa-search" aria-hidden="true"></i><span class="mch-findbtn__t">Search</span><kbd class="mch-key">/</kbd></button>',
        link: function (scope) {
            var club = McHomeSearch.club();
            scope.on = function () { return McHomeSearch.allowed(club); };
            scope.open = function () { McHomeSearch.palette(); };
        }
    };
}

/* / and Ctrl / Cmd + K on every Manage Club v2 state: the home's own box, else the palette over the page */
app.run(['$rootScope', '$state', '$document', 'McHomeSearch', function ($rootScope, $state, $document, McHomeSearch) {
    $document[0].addEventListener('keydown', function (ev) {
        var name = ($state.current && $state.current.name) || '';
        if (!/^dashboard\.v2\.mc_/.test(name)) { return; }
        var t = ev.target, typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
        var isK = (ev.metaKey || ev.ctrlKey) && !ev.altKey && String(ev.key).toLowerCase() === 'k';
        var isSlash = ev.key === '/' && !typing && !ev.metaKey && !ev.ctrlKey && !ev.altKey;
        if (!isK && !isSlash) { return; }
        if (document.querySelector('.ta-dlg-scrim:not(.mch-pal), .modal.in')) { return; }   // a dialog is open: leave the key to it
        var club = McHomeSearch.club();
        if (!McHomeSearch.allowed(club)) { return; }
        ev.preventDefault();
        $rootScope.$apply(function () {
            if (name === 'dashboard.v2.mc_home') { $rootScope.$broadcast('mch:find'); } else { McHomeSearch.palette(); }
        });
    });
}]);

/* ═════════════ the home ═════════════ */
app.controller('McHomeController', McHomeController);
McHomeController.$inject = ['$scope', '$rootScope', '$state', '$interval', '$timeout', '$window', '$document', 'McHomeData', 'McHomeSearch', 'McHomeIndex', 'McClub', 'McRoles', 'McFmt', 'ToastService'];
function McHomeController($scope, $rootScope, $state, $interval, $timeout, $window, $document, McHomeData, McHomeSearch, McHomeIndex, McClub, McRoles, McFmt, ToastService) {
    var vm = this, I = McHomeIndex, E = McHomeIndex.esc;
    var timer = null, enterTimer = null, alive = true;

    vm.club = McHomeSearch.club();
    vm.loading = true;
    vm.err = null;              // the home read failed: { title, text, retry }
    vm.refused = null;          // the server says this is not their page
    vm.d = null;
    vm.nf = 'all';              // "Needs you" filter: all | an area
    vm.needsAll = false;
    vm.view = 'areas';          // areas | az
    vm.areaOpen = null;         // phones: the area card folded open
    vm.pinEdit = false;
    vm.dlg = null;              // 'rank'
    vm.enter = true;            // first render: the entrance
    vm.phone = false;
    vm.stale = false;           // the 1-minute refresh failed (the list is the last one)
    vm.who = [
        // one admin tier (owner, 21 Nov 2026): admins (is_manager) hold Ops, Accounting and Admin, money powers included
        ['superadmin', 'See <b>every area</b>, and are the only ones who give or take away a role.'],
        ['manager', 'See <b>Ops, Accounting, Admin and Safety</b>: everything Ops staff and Accounting staff do, plus setting the club up. Not Super admin.', 'part'],
        ['ops', 'See <b>Ops</b>: the day, aircraft, members, payments at the desk, vouchers, the shop. No totals of money.', 'part'],
        ['accounts', 'See <b>Accounting</b>: invoices, payments, direct debit, the books and reports.', 'part'],
        ['safety', 'See <b>Safety</b> only, with their own search and their own list of what is waiting.', 'part'],
        ['instructor', 'Don’t see Manage Club. Marking a questionnaire opens from their own dashboard.', 'no'],
        ['member', 'Don’t see Manage Club.', 'no']
    ];
    vm.rank = [
        ['fa-plane', 'bad', 'Safety of flight', 'An aircraft overdue back, a “do not fly” defect, a safety report nobody has read.'],
        ['fa-user-clock', 'warn', 'People who are waiting', 'Someone who asked to join, a pilot waiting for a fuel claim, a customer who asked for a date.'],
        ['fa-pound-sign', 'warn', 'Money', 'A payment that failed, a direct debit to decide before the next collection.'],
        ['fa-broom', 'group', 'Housekeeping', 'Records to file, a package about to run out, a bulletin to chase.']
    ];
    vm.rankFx = [['fa-bolt', 'no', '<b>“Now”</b> holds what gets worse by the hour. Everything else is under <b>“Waiting for you”</b>.'],
        ['fa-clock', 'quiet', 'Inside each kind, the one that has waited longest comes first.'],
        ['fa-list-ol', 'quiet', '<b>“Now”</b> shows its five most urgent; “And N more” opens the rest in place. The counts on the areas always count every one.'],
        ['fa-user-lock', 'quiet', 'You only see what your role can fix. An item belongs to the page that fixes it and leaves the list when it is sorted out there.']];

    /* ── who is looking ── */
    function you() { return McHomeSearch.you(vm.club); }
    vm.you = you;
    vm.role = function () {
        var y = you(), r = I.ROLES[y.role] || I.ROLES.super, label = y.staff && !y.super_admin ? 'ToAviate staff' : r.label;
        return { ic: y.staff && !y.super_admin ? 'fa-headset' : r.ic, label: label, line: r.line, name: y.name || '' };
    };
    function needWord() { return I.NEED_WORD[you().role] || 'you'; }
    vm.needWord = needWord;
    vm.title = function () { return (vm.d && vm.d.club && vm.d.club.title) || McClub.title(vm.club) || 'Manage Club'; };
    vm.today = function () { return McFmt.dayLong((vm.d && vm.d.today) || McFmt.today()); };
    vm.todayShort = function () { return McFmt.day((vm.d && vm.d.today) || McFmt.today()); };
    vm.isSetup = function () { return !!(vm.d && vm.d.setup); };
    vm.heroSub = function () {
        var w = needWord();
        if (!vm.club && McClub.staff()) { return 'Choose a club to look at'; }   // ToAviate staff with no club yet (22 Nov 2026)
        if (vm.loading) { return 'Gathering what needs ' + w + '…'; }
        if (vm.err || (vm.d && vm.d.needs_error)) { return 'We could not check what is waiting'; }
        if (vm.isSetup()) { var left = vm.setupLeft(); return left ? 'Welcome. ' + McFmt.plural(left, 'step') + ' and the club is ready to take bookings' : 'The club is set up'; }
        var n = vm.needs.length, now = vm.needs.filter(function (x) { return x.grp === 'now'; }).length;
        return n ? McFmt.plural(n, 'thing') + ' need' + (n === 1 ? 's ' : ' ') + w + (now ? ', ' + now + ' of them now' : '') : 'Nothing needs ' + w + ' right now';
    };
    vm.openWho = function () {
        $timeout(function () {
            var w = [].slice.call(document.querySelectorAll('.mch-page .mc-who')).filter(function (x) { return x.offsetParent; })[0];
            if (!w) { return; }
            if (!w.classList.contains('mc-who--open')) { var b = w.querySelector('.mc-who__hd'); if (b) { b.click(); } }
            if (w.scrollIntoView) { w.scrollIntoView({ block: 'nearest' }); }
        });
    };

    /* ── pinned ── */
    vm.pins = [];
    function makePins() {
        var y = you(), d = McHomeSearch.data(vm.club);
        vm.pins = (d.pins || []).map(function (id) { return I.BY[id]; }).filter(function (e) { return e && I.can(e, y); })
            .map(function (e) { return { id: e.id, t: e.t, ic: e.ic, w: I.where(e, y) }; });
    }
    vm.togglePinEdit = function () { vm.pinEdit = !vm.pinEdit; };
    vm.pin = function (key, ev) { if (ev) { ev.preventDefault(); ev.stopPropagation(); } McHomeSearch.togglePin(vm.club, key).then(function () { rebuild(); }); };
    vm.isPinned = function (key) { return (McHomeSearch.data(vm.club).pins || []).indexOf(key) > -1; };

    /* ── open things ── */
    vm.openKey = function (key, ev, area) {
        if (ev) { ev.preventDefault(); }
        var e = I.BY[key];
        if (e) { vm.pinEdit = false; McHomeSearch.open(e, vm.club, { area: area }); }
    };
    vm.goNeed = function (n, ev) {
        if (ev) { ev.preventDefault(); }
        McHomeSearch.go(n.state, n.params, vm.club, n.page ? n.page.id : null);
    };
    vm.tile = function (t) { if (t && t.page) { vm.openKey(t.page); } };
    vm.recentGo = function (r, ev) {
        if (ev) { ev.preventDefault(); }
        if (r.e.k === 'who' || r.e.k === 'ac') { if (r.e.to) { McHomeSearch.go(r.e.to.state, r.e.to.params, vm.club, r.key); } return; }
        vm.openKey(r.e.id);
    };

    /* ── "Needs you" ── */
    vm.needs = [];
    /* the section of area `ak` that lists page `pg` (as its own page or as a reference), or null */
    function secIn(pg, ak) {
        var A = I.AREAS[ak];
        if (!A || !pg) { return null; }
        for (var i = 0; i < A.secs.length; i++) { if (I.secPages(A.secs[i]).indexOf(pg) > -1) { return A.secs[i].id; } }
        return null;
    }
    /* E46 (owner, 22 Nov 2026: "as suggested"): an item is shown, filtered and COUNTED under the area whose page fixes it ("an
       item belongs to the page that fixes it"), so an area card always adds up to its sections. The server's area when one of
       that area's sections lists the page; else the first area the person holds that lists it (the page's own area, then the
       areas that also list it); a row whose page is in none of their areas keeps the server's area (counted on the card only).
       Before, a row filed under Ops whose page is Accounting's (a direct debit to collect) counted on the Ops card and in no Ops section. */
    function placeOf(pg, area, y) {
        var mine = y.areas || [], s = mine.indexOf(area) > -1 ? secIn(pg, area) : null;
        if (s || !pg) { return { area: area, sec: s }; }
        var cand = [pg.area].concat(pg.also || [], mine);
        for (var i = 0; i < cand.length; i++) {
            if (mine.indexOf(cand[i]) < 0 || !I.AREAS[cand[i]]) { continue; }
            s = secIn(pg, cand[i]);
            if (s) { return { area: cand[i], sec: s }; }
        }
        return { area: area, sec: null };
    }
    function needRows(list) {
        var y = you();
        return (list || []).map(function (n) {
            var area = I.AREAS[n.area] ? n.area : (y.areas || [])[0] || 'ops', pg = n.page_state ? I.pageOf(n.page_state, n.params || {}, area) : null;
            var at = placeOf(pg, area, y);
            area = at.area;
            var tone = n.tone === 'now' ? 'bad' : n.tone;
            // the button's words; a few packages send an internal key there ('sdx-pair', 'match', 'people:none'), never shown
            var go = n.go && (/^[A-Z]/.test(n.go) || / /.test(n.go)) ? n.go : 'Open';
            return { id: n.id, grp: n.grp === 'now' ? 'now' : 'soon', tone: tone || '', ic: n.icon || 'fa-exclamation-circle', t: n.text || '', s: n.sub || '', area: area, sec: at.sec,
                areaT: I.AREAS[area].t, areaIc: I.AREAS[area].ic, pageT: pg ? pg.t : '', age: n.age || '', go: go, state: n.page_state, params: n.params || {}, page: pg };
        });
    }
    vm.needChips = [];
    vm.list = function () { return vm.nf === 'all' ? vm.needs : vm.needs.filter(function (n) { return n.area === vm.nf; }); };
    vm.nowRows = function () { return vm.list().filter(function (n) { return n.grp === 'now'; }); };
    vm.soonAll = function () { return vm.list().filter(function (n) { return n.grp === 'soon'; }); };
    vm.cap = function () { return vm.needsAll ? 999 : (vm.phone ? 3 : 5); };
    vm.moreN = function () { return Math.max(0, vm.soonAll().length - vm.cap()); };
    /* Q78 (a), owner 21 Nov 2026: "Now" shows its first rows in the server's order (now_cap, 5), then "and N more", which opens
       the rest in place (McHome::now_shown is the same rule). The group's count, the chips and the area badges count every row. */
    vm.nowAll = false;
    vm.nowCap = function () { return vm.nowAll ? 999 : Math.max(1, +(vm.d && vm.d.now_cap) || 5); };
    vm.nowMore = function () { return Math.max(0, vm.nowRows().length - vm.nowCap()); };
    vm.setNf = function (a) { vm.nf = a; vm.needsAll = false; vm.nowAll = false; };
    vm.needsLine = function () {
        var areas = vm.needChips.filter(function (c) { return c.k !== 'all'; });
        return McFmt.plural(vm.needs.length, 'thing') + ' from ' + (areas.length > 1 ? areas.length + ' areas' : (areas[0] ? areas[0].t : (I.AREAS[(you().areas || [])[0]] || { t: 'your area' }).t)) + ', the most urgent first';
    };
    function makeChips() {
        var y = you(), present = (y.areas || []).filter(function (a) { return I.AREAS[a] && vm.needs.some(function (n) { return n.area === a; }); });
        vm.needChips = present.length > 1 ? [{ k: 'all', t: 'All', n: vm.needs.length }].concat(present.map(function (a) {
            return { k: a, t: I.AREAS[a].t, n: vm.needs.filter(function (n) { return n.area === a; }).length };
        })) : [];
        if (vm.nf !== 'all' && present.indexOf(vm.nf) < 0) { vm.nf = 'all'; }
    }
    function waitOn(f) { var l = vm.needs.filter(f); return { n: l.length, bad: l.some(function (x) { return x.tone === 'bad'; }) }; }

    /* ── today at a glance, recents, coming up ── */
    vm.tiles = [];
    function makeTiles() {
        vm.tiles = ((vm.d && vm.d.glance) || []).map(function (t) {
            var v = String(t.v == null ? '' : t.v);
            return { k: t.k, icon: t.ic, v: E(v), s: E(t.s || ''), tone: t.tone === 'attn' ? 'attn' : '', words: !!t.words || v.length > 9, act: !!t.page, id: t.id, page: t.page };
        });
    }
    vm.moneyRule = function () { var y = you(); return !y.see_money && I.holds(y, 'ops'); };
    vm.recents = [];
    function makeRecents() {
        var y = you(), d = McHomeSearch.data(vm.club), acs = McHomeSearch.acEntries(vm.club), byAc = {};
        acs.forEach(function (x) { byAc[x.id] = x; });
        vm.recents = (d.recent || []).map(function (r) {
            var e = null;
            if (r.kind === 'index') { e = I.BY[r.key]; if (!e || !I.can(e, y)) { return null; } return { key: r.key, e: e, kind: e.k, area: I.areaFor(e, y), ic: e.ic, t: e.t, sub: I.where(e, y) }; }
            if (r.kind === 'ac') {
                e = byAc['ac:' + r.plane_id] || { k: 'ac', id: 'ac:' + r.plane_id, t: r.reg, d: r.model || '', plane_id: r.plane_id, to: { state: 'dashboard.v2.mc_aircraft', params: { plane_id: r.plane_id } } };
                return y.see_aircraft ? { key: r.key, e: e, kind: 'ac', area: 'ops', ic: 'fa-plane', t: e.t, sub: e.d } : null;
            }
            if (r.kind === 'who') {
                e = { k: 'who', id: 'who:' + r.user_id, t: r.name || '', to: r.member_id ? { state: 'dashboard.v2.mc_member', params: { member_id: r.member_id } } : null };
                return y.see_people && e.to ? { key: r.key, e: e, kind: 'who', area: 'ops', ic: 'fa-user', t: e.t, sub: r.tier || 'Member' } : null;
            }
            return null;
        }).filter(Boolean).slice(0, 5);
    }
    vm.coming = function () { return (vm.d && vm.d.coming) || []; };
    vm.comingGo = function (c, ev) { vm.openKey(c.page, ev); };

    /* ── the set-up checklist (a new club) ── */
    vm.setupLeft = function () { var s = vm.d && vm.d.setup; return s ? s.steps.filter(function (x) { return !x.done; }).length : 0; };
    vm.setupMine = function () { var y = you(); return !!(y.can_setup || I.holds(y, 'admin')); };
    vm.setupPct = function () { var s = vm.d && vm.d.setup; return s && s.total ? Math.round(s.done / s.total * 100) : 0; };
    vm.setupSteps = [];
    vm.setupLater = [];
    function makeSetup() {
        var s = vm.d && vm.d.setup, y = you();
        if (!s) { vm.setupSteps = []; vm.setupLater = []; return; }
        var next = (s.steps || []).filter(function (x) { return !x.done; })[0];
        vm.setupSteps = (s.steps || []).map(function (x, i) {
            var pg = I.BY[x.page], area = I.AREAS[x.area] ? x.area : pg ? pg.area : 'admin';
            return { id: x.id, n: i + 1, t: x.t, s: x.s, go: x.go || 'Open', done: !!x.done, next: !!next && next.id === x.id, area: area, areaIc: I.AREAS[area].ic,
                w: pg ? pg.w : '', page: x.page, locked: !pg || !I.can(pg, y), who: pg ? I.whoCan(pg) : 'Club admins' };
        });
        vm.setupLater = (s.later || []).filter(function (l) { return I.BY[l[0]] && I.can(I.BY[l[0]], y); }).map(function (l) { return { page: l[0], t: l[1] }; });
    }
    vm.setupWho = function () { var n = McHomeSearch.superName(vm.club); return n ? n + ', the club super admin, is' : 'The club is'; };
    vm.scrim = function (ev) { if (ev && ev.target === ev.currentTarget) { vm.dlg = null; } };
    vm.putAway = function () {
        if (vm.putting) { return; }
        vm.putting = true;
        McHomeData.setup(vm.club, true).then(function (res) {
            vm.putting = false;
            if (res && res.success !== false) {
                vm.d.setup = res.setup || null; rebuild();
                ToastService.success('The checklist is put away', 'You can find every step again in Settings.');
                return;
            }
            if (res && res.error === 'SETUP_NOT_DONE') { ToastService.warning('Not every step is done yet', 'The checklist can be put away once all five steps are done.'); return; }
            if (res && res.error === 'FORBIDDEN') { ToastService.warning('Only club admins put the checklist away', res.message || ''); return; }
            if (res && res.error === 'NOT_AVAILABLE') { ToastService.warning('The checklist can’t be put away yet', 'This part of ToAviate is still being updated.'); return; }
            ToastService.error('Not put away', (res && res.message) || 'Something went wrong. Try again.');
        });
    };

    /* ── the areas ── */
    vm.cols = [];
    vm.az = [];
    vm.missing = '';
    vm.counted = function () { return !vm.loading && !vm.err && !vm.isSetup(); };
    function makeAreas() {
        var y = you(), mine = (y.areas || []).filter(function (a) { return !!I.AREAS[a]; }), counted = vm.counted();
        var cards = mine.map(function (ak, n) {
            var A = I.AREAS[ak], h = 3;
            var secs = A.secs.map(function (sc) {
                // a page the club has switched off (Imports, 22 Nov 2026) is not there at all: not listed, not "locked"
                var all = I.secPages(sc), every = all.filter(function (pg) { return !I.off(pg, y); }), pages = every.filter(function (pg) { return I.can(pg, y); }), lockedN = every.length - pages.length;
                if (all.length && !every.length) { return null; }
                if (!pages.length) { h += 1; return { id: sc.id, t: sc.t, ic: sc.ic, locked: true, who: every.length ? I.whoCan(every[0]) : WHO(ak) }; }
                // E46: the rows placed in THIS section (needRows → placeOf), so the card is the sum of its sections
                var sw = counted ? waitOn(function (x) { return x.area === ak && x.sec === sc.id; }) : { n: 0 };
                h += pages.length > 1 ? 1.2 + Math.ceil(pages.length / 2) : 1;
                if (pages.length === 1 && !lockedN) {
                    var p0 = pages[0];
                    return { id: sc.id, t: sc.t, ic: sc.ic, single: true, page: p0.id, small: p0.t.toLowerCase().indexOf(sc.t.toLowerCase()) === 0 ? '' : p0.t, n: sw.n, bad: sw.bad };
                }
                return { id: sc.id, t: sc.t, ic: sc.ic, multi: true, n: sw.n, bad: sw.bad, pages: pages.map(function (pg) {
                    var pw = counted ? waitOn(function (x) { return x.area === ak && x.page && x.page.id === pg.id; }) : { n: 0 };
                    return { id: pg.id, t: pg.t, n: pw.n, bad: pw.bad };
                }) };
            }).filter(Boolean);
            var w = counted ? waitOn(function (x) { return x.area === ak; }) : { n: 0 };
            return { k: ak, t: A.t, sub: A.sub, ic: A.ic, secs: secs, n: w.n, bad: w.bad, o: n, h: h };
        });
        /* up to three columns; each area goes to the shortest column so far (no hole beside a long area); on a phone the
           columns dissolve and the areas keep the role's own order (--o) */
        var nc = Math.min(cards.length, 3) || 1, cols = [], hs = [], i;
        for (i = 0; i < nc; i++) { cols.push([]); hs.push(0); }
        cards.forEach(function (c, n) { var k = n < nc ? n : hs.indexOf(Math.min.apply(null, hs)); cols[k].push(c); hs[k] += c.h; });
        vm.cols = cols; vm.nc = nc; vm.single = cards.length === 1;
        if (vm.single && vm.areaOpen === null) { vm.areaOpen = cards[0].k; }
        // A to Z (today's Flat view): every page the person can open, once, with its area
        var letters = {};
        I.PAGES.filter(function (pg) { return I.can(pg, y); }).slice().sort(function (a, b) { return a.t.localeCompare(b.t); }).forEach(function (pg) {
            var l = pg.t.charAt(0).toUpperCase(); (letters[l] = letters[l] || []).push({ id: pg.id, t: pg.t, area: I.areaFor(pg, y), areaT: I.AREAS[I.areaFor(pg, y)].t });
        });
        vm.az = Object.keys(letters).sort().map(function (l) { return { l: l, pages: letters[l] }; });
        var miss = I.AREA_ORDER.filter(function (a) { return mine.indexOf(a) < 0; }).map(function (a) { return I.AREAS[a].t; });
        var sa = McHomeSearch.superName(vm.club);
        vm.missing = miss.length ? miss.join(', ').replace(/, ([^,]*)$/, ' and $1') + (miss.length > 1 ? ' are' : ' is') + ' not part of your role, so ' + (miss.length > 1 ? 'they are' : 'it is') + ' not shown. ' +
            (y.role === 'manager' ? 'Super admin holds roles, club details and what the club is connected to: ask ' + (sa || 'a club super admin') + '.' : (sa ? sa + ', the club super admin, gives roles.' : 'A club super admin gives roles.')) : '';
    }
    function WHO(a) { return I.WHO_AREA[a] || 'Club admins'; }
    vm.areaHd = function (c) {
        if (vm.phone) { vm.areaOpen = vm.areaOpen === c.k ? null : c.k; return; }
        var y = you();
        for (var i = 0; i < I.AREAS[c.k].secs.length; i++) {
            var p0 = I.secPages(I.AREAS[c.k].secs[i]).filter(function (pg) { return I.can(pg, y); })[0];
            if (p0) { vm.openKey(p0.id, null, c.k); return; }
        }
    };
    vm.areasTitle = function () { return (you().areas || []).length > 1 ? 'The areas' : 'Your area'; };
    vm.areasLine = function () { return ((you().areas || []).length > 1 ? 'Everything in Manage Club, grouped by who does it. ' : '') + vm.role().line; };

    /* ── loading ── */
    function rebuild() {
        makePins(); makeChips(); makeTiles(); makeRecents(); makeSetup(); makeAreas();
    }
    function load(quiet) {
        if (!vm.club) {
            vm.loading = false;
            // ToAviate staff with no club chosen (22 Nov 2026): any club opens to them; <mc-staff-club> above offers the choice
            vm.refused = McClub.staff()
                ? { title: 'Choose a club to look at', text: 'As ToAviate staff you can open any club’s Manage Club. Press “Choose a club” above.', icon: 'fa-building' }
                : { title: 'Not one of your pages', text: 'Manage Club is for a club’s Ops staff, Accounting staff, admins, super admins and Safety post holders.' };
            return;
        }
        if (!quiet) { vm.loading = true; vm.err = null; }
        McRoles.load(vm.club).then(function () { if (alive && vm.loading) { rebuild(); } });
        return McHomeData.home(vm.club).then(function (res) {
            if (!alive) { return; }
            vm.loading = false;
            if (res && res.success !== false) {
                vm.d = res; vm.err = null; vm.refused = null; vm.stale = false;
                McHomeSearch.seed(vm.club, res);
                vm.needs = needRows(res.needs || []);
                rebuild();
                $rootScope.$broadcast('mch:loaded', { club: vm.club });
                startTimer();
                return;
            }
            if (res && (res.error === 'FORBIDDEN' || res.error === 'NOT_A_MEMBER' || res.error === 'NOT_FOUND')) {
                vm.refused = { title: 'Not one of your pages', text: res.message || 'This club’s Manage Club is not part of your role. A club super admin gives roles.' };
                rebuild();
                return;
            }
            vm.err = { text: (res && res.message) || 'ToAviate could not be reached.' };
            rebuild();
        });
    }
    vm.retry = function () { load(false); };
    function refresh() {
        if (!vm.d || document.visibilityState === 'hidden') { return; }
        McHomeData.needs(vm.club).then(function (res) {
            if (!alive) { return; }
            if (res && res.success !== false && angular.isArray(res.needs)) {
                vm.d.needs = res.needs; vm.d.counts = res.counts || vm.d.counts; vm.d.needs_error = false; vm.stale = false;
                vm.needs = needRows(res.needs);
                rebuild();
                return;
            }
            vm.stale = true;   // NEEDS_FAILED / the connection: keep the last list and say so
        });
    }
    function startTimer() {
        if (timer) { return; }
        var s = Math.max(30, +((vm.d && vm.d.refresh_seconds) || 60));
        timer = $interval(refresh, s * 1000);
    }
    function onVisible() { if (document.visibilityState === 'visible' && vm.d) { $scope.$applyAsync(refresh); } }

    /* ── start ── */
    var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
    function onMq() { $scope.$evalAsync(function () { vm.phone = !!(mq && mq.matches); }); }
    if (mq) { vm.phone = !!mq.matches; if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }
    function onKey(ev) {
        if (ev.key !== 'Escape' && ev.key !== 'Esc') { return; }
        if (vm.dlg) { $scope.$apply(function () { vm.dlg = null; }); }
        else if (vm.pinEdit) { $scope.$apply(function () { vm.pinEdit = false; }); }
    }
    $document[0].addEventListener('visibilitychange', onVisible);
    $document[0].addEventListener('keydown', onKey);
    var offPins = $rootScope.$on('mch:pins', function () { makePins(); makeAreas(); });
    var offRecent = $rootScope.$on('mch:recent', function () { makeRecents(); });
    $scope.$on('$destroy', function () {
        alive = false;
        if (timer) { $interval.cancel(timer); }
        if (enterTimer) { $timeout.cancel(enterTimer); }
        $document[0].removeEventListener('visibilitychange', onVisible);
        $document[0].removeEventListener('keydown', onKey);
        if (mq) { if (mq.removeEventListener) { mq.removeEventListener('change', onMq); } else if (mq.removeListener) { mq.removeListener(onMq); } }
        offPins(); offRecent();
    });
    rebuild();
    var first = load(false);
    if (first && first.then) {
        first.then(function () {
            enterTimer = $timeout(function () { vm.enter = false; }, 900);
            // decision 10: on a computer the cursor waits in the box, the list stays shut until you click, type or press ↓
            if (!vm.phone && !vm.loading) { $timeout(function () { $rootScope.$broadcast('mch:find:focus'); }, 60); }
        });
    }
}
