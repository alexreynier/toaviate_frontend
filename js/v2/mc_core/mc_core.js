/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — the SHARED PIECES and the shell (foundation, 19 Nov 2026).
   Design: mockups/manage-club/components.html + world.js (MC.*) + zone.js (CZ.*) + css/club.css → css/v2/mc-core.css (mc-).
   Plan / rules: mockups/v2-build/manage-club/FACTS.md (b, c, e) and PLAN.md. The pickers are js/v2/mc_core/mc_pick.js.

   ── A Manage Club v2 page ─────────────────────────────────────────────────────────────────────────────────────────────
   State `dashboard.v2.mc_<page>`, URL under /manage_club/… with the v1 state's param names, controllerAs 'vm', and
     data: { mcArea: 'ops' | 'accounting' | 'admin' | 'super_admin', mcOpen: ['sms_post', 'instructor', 'accounting', …] }
   (mcArea = the lowest area that opens it; mcOpen = more areas / roles). The Manage Club guard in js/app.js reads them (the
   person needs mcArea or one of mcOpen in access.mc_areas of some club, or the role; ToAviate staff always pass). While the
   v2 switch is on, a v1 Manage Club state mapped with DesignRoutesProvider.map(v1, v2) is judged by its v2 page, so a role
   holder reaches v2 pages from v1 links, e-mails and bookmarks; with the switch off every v1 page (its hub parent, the
   entered-area memory `ta_mc_area`) works exactly as before. design.js gives dashboard.v2.mc_* the graphite zone
   (body[data-zone="club"]) and lights "Manage Club" in the menu. The page is
     <main class="ta-page">
       <mc-bar icon="fa-plane" area="ops" title="Aircraft" sub="…">            row 1 by the directive: icon, tag, title, hint, Back
         <div class="ta-bar__row ta-bar__row--tools mc-bartools">              row 2 (optional): the section's tabs left,
           <div class="ta-tabs">…</div><span class="mc-baracts">…</span>      the page's actions right
         </div>
         <div class="ta-bar__row ta-bar__row--tools"><mc-needs …></mc-needs></div>   row 3 (optional): "Needs you"
       </mc-bar>
       <mc-who rows="vm.who"></mc-who>
       … the page's cards …
     </main>
   Which club: McClub.id(area). What this person may do: McRoles.load(clubId) → McRoles.can('accounting'), McRoles.is('super_admin').
   Draw only what they may do; a quiet .mc-rule line says who can. Nothing here uses a native <select>, alert, confirm or prompt.

   ── The pieces (each host element is display: contents, so the markup is the mockup's) ──────────────────────────────
     <mc-bar icon area title sub back-state back-params back-label on-back>   page bar (MC.bar); Back on the right, a 36px arrow on
                     phones; default Back = "Manage Club" (dashboard.manage_club). Rows 2–3 are the element's content.
     <mc-tag area="ops">                               "MANAGE CLUB · OPS" (CZ.tag); area = a key (ops / accounting / admin /
                                                       super_admin / safety) or any word ("Reference")
     <mc-needs items="vm.needs" ok-text="Every aircraft is serviceable" on-go="vm.go(item)">   (MC.needs) items = [{ tone 'bad' |
                     'warn' | 'now' | '', icon, t, s, go, state?, params? }] or McNeeds rows ({ text, tone, icon, page_state, params });
                     3 shown + "+N more"; [] = the ok line; undefined (loading) = nothing. Without on-go an item with a state opens it.
     <mc-who rows="vm.who">                            "Who can do what here" (CZ.who): rows [[roleKey, html, 'no' | 'part']];
                     keys: superadmin admin ops accounts manager instructor engineer member staff post (Safety post holders)
     <mc-tiles items="vm.tiles" cls="mc-tiles--4 mc-tiles--lead" on-act="vm.tile(item)">   figures (MC.tiles): items = [{ k, v,
                     s, icon, tone 'attn' | 'bad' | 'good' | 'progress', words, quiet, wide, go, act, on, id, cls }]; a tile with act
                     is a button (a filter / a way in), on = pressed; v and s may hold <small> / <b>
     <mc-view options="[['chart', 'Chart', 'fa-chart-bar'], ['table', 'Table', 'fa-table']]" value="vm.view" on-change="…(value)">
     <mc-steps steps="['Ordered', 'On its way', 'Arrived']" now="1" bad="null">   the step track (MC.steps)
     <mc-delta rows="[['Due back', '16:00', '16:30']]" title="What this changes" mod="stack">   before → after (MC.delta);
                     before '' = no strike-through; title="false" = no heading
     <mc-effects items="[[null, 'ok' | 'careful' | 'no' | 'quiet', '<b>…</b> html']]">   what will happen (MC.effects)
     <mc-skel n="3" cls="">                            grey rows inside a .ta-list while a list loads (MC.skel)
     <mc-empty icon="fa-satellite-dish" title="No trackers yet" text="…">buttons</mc-empty>   an empty state (MC.empty)
     The runway: <ta-runway text steps step compact> (js/v2/core/runway.js) — drive `step` from the controller; the slow-wait
     float (RunwayWait) is automatic. Dialogs: ta-base .ta-dlg-scrim > .ta-dlg markup. Documents: <ta-doc-view> / TaDocFull.
   ── Services ─────────────────────────────────────────────────────────────────────────────────────────────────────────
     McClub    .id(area?) the club a page works on · .title(id?) · .currency() · .postClub() (Safety for post holders)
     McRoles   .load(clubId?) → promise · .get(clubId?) · .can(area | 'sms_post' | 'instructor', clubId?) · .is('super_admin' |
               'manager' | 'staff' | 'instructor' | 'sms_post' | 'accounting_staff' | 'ops_staff' | 'admin_staff', clubId?)
               (GET manage_club/v2/roles/{club}; until it answers / without it: today's rule from currentUser.access)
               ONE admin tier (owner, 21 Nov 2026): super admin > ADMIN (= 'manager', members.is_manager, the Administrator
               switch: everything Ops staff and Accounting staff do, accounting_staff included) > Ops staff, Accounting staff.
               'admin_staff' = the old Admin-staff grant (no longer given; one given before still opens Admin + Ops). ToAviate
               staff: .can() and .is('super_admin' | 'manager' | 'accounting_staff') are true at every club.
     McFmt     .money(n, cur?) "£1,234.50" · .day(s) "Fri 6 Nov" · .dayLong · .date "6 Nov 2026" · .time · .inDays(n) · .plural ·
               .hm(hours) · .ymd / .pd / .today / .addDays / .addMonths / .daysFrom · .areaWord('ops') → 'Ops'
               filters: {{ x | mcMoney }} {{ d | mcDay }} {{ d | mcDayLong }} {{ d | mcDate }} {{ n | mcInDays }}
     McFleet   .list(clubId, { defects: true }?) → promise of [{ id, reg, type, model, c, hidden, nav_only, dual_only, st: { k, tone,
               label, ic, why } }] in the scheduler's order · .peek(clubId) · .seed(clubId, rows) · .drop(clubId) · .statusOf(row)
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* the hidden demo page that draws every piece (staff only; not linked anywhere) */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_pieces', {
        url: '/manage_club/pieces?tab&fleet&club',
        templateUrl: 'views/v2/mc_core/pieces.html',
        controller: 'McPiecesController',
        controllerAs: 'vm',
        reloadOnSearch: false,
        data: { mcArea: 'staff' }       // no club role holds 'staff': only ToAviate staff open it
    });
    DesignRoutesProvider.classic('dashboard.v2.mc_pieces', 'dashboard.manage_club');
}]);

/* ═════════════ McFmt — one wording for every Manage Club page (the mockup kit's helpers) ═════════════ */
app.factory('McFmt', McFmt);
McFmt.$inject = ['McClub', 'TaClock'];
function McFmt(McClub, TaClock) {
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var AREA = { ops: 'Ops', accounting: 'Accounting', admin: 'Admin', super_admin: 'Super admin', safety: 'Safety', staff: 'ToAviate' };
    var SYM = { GBP: '£', EUR: '€', USD: '$' };
    var f = {
        money: money, pd: pd, ymd: ymd, today: today, nowDate: nowDate, addDays: addDays, addMonths: addMonths, daysFrom: daysFrom,
        day: day, dayLong: dayLong, date: date, time: time, inDays: inDays, plural: plural, hm: hm, areaWord: areaWord, p2: p2, card: card, sym: sym
    };
    return f;

    /* Q160: a card as the money endpoints send it ({brand, last4, funding}) → "Visa debit •••• 4242" (short: "Visa •••• 4242");
       '' without the last four (an old payment: nothing is said) */
    function card(c, short) {
        if (!c || !c.last4) { return ''; }
        return [c.brand || 'Card', short ? '' : (c.funding || ''), '•••• ' + c.last4].filter(Boolean).join(' ');
    }

    function p2(n) { return (n < 10 ? '0' : '') + n; }
    /* "−£1,234.50" in the club's currency (the kit's Kit.money) */
    function money(n, cur) {
        var x = parseFloat(n);
        if (isNaN(x)) { return ''; }
        return (x < 0 ? '−' : '') + sym(cur) + Math.abs(x).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
    /* the symbol money() writes for a currency ('' for one it does not know): for a shortened figure such as "£12.4k" */
    function sym(cur) { return SYM[cur || McClub.currency()] || ''; }
    /* 'YYYY-MM-DD[ HH:MM[:SS]]' → a local Date, never shifted (club wall-clock time) */
    function pd(s) {
        if (!s) { return null; }
        if (s instanceof Date) { return s; }
        var p = String(s).replace('T', ' ').split(' '), d = p[0].split('-').map(Number), t = (p[1] || '00:00').split(':').map(Number);
        if (!d[0] || !d[1] || !d[2]) { return null; }
        return new Date(d[0], d[1] - 1, d[2], t[0] || 0, t[1] || 0, t[2] || 0);
    }
    function ymd(d) { d = pd(d); return d ? d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) : ''; }
    /* today, and now as a Date whose local fields are the club's time (to compare with pd() of a booking's time): the CLUB's
       clock, TaClock (12 Dec 2026), never the device's, which is another day / zone for anyone abroad */
    function today() { return TaClock.clubToday(); }
    function nowDate() { return TaClock.clubDate(); }
    function addDays(s, n) { var d = pd(s); if (!d) { return ''; } d.setDate(d.getDate() + n); return ymd(d); }
    function addMonths(s, n) { var d = pd(s); if (!d) { return ''; } d.setMonth(d.getMonth() + n); return ymd(d); }
    /* whole days from today to s (negative = gone) */
    function daysFrom(s) { var a = pd(today()), b = pd(ymd(s)); return a && b ? Math.round((b - a) / 86400000) : null; }
    function day(s) { var d = pd(s); return d ? DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()] : ''; }
    function dayLong(s) { var d = pd(s); return d ? day(d) + ' ' + d.getFullYear() : ''; }
    function date(s) { var d = pd(s); return d ? d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear() : ''; }
    function time(s) { return (String(s || '').replace('T', ' ').split(' ')[1] || '').slice(0, 5); }
    function inDays(n) { n = +n; return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 1 ? 'in ' + n + ' days' : n === -1 ? 'yesterday' : Math.abs(n) + ' days ago'; }
    function plural(n, w, ws) { return n + ' ' + (n === 1 ? w : (ws || w + 's')); }
    /* decimal hours → 'h:mm' */
    function hm(h) { var m = Math.round((+h || 0) * 60), sign = m < 0 ? '−' : ''; m = Math.abs(m); return sign + Math.floor(m / 60) + ':' + p2(m % 60); }
    function areaWord(k) { return AREA[k] || (k ? String(k) : ''); }
}
app.filter('mcMoney', mcMoneyFilter);
mcMoneyFilter.$inject = ['McFmt'];
function mcMoneyFilter(McFmt) { return function (n, cur) { return McFmt.money(n, cur); }; }
app.filter('mcDay', mcDayFilter);
mcDayFilter.$inject = ['McFmt'];
function mcDayFilter(McFmt) { return function (s) { return McFmt.day(s); }; }
app.filter('mcDayLong', mcDayLongFilter);
mcDayLongFilter.$inject = ['McFmt'];
function mcDayLongFilter(McFmt) { return function (s) { return McFmt.dayLong(s); }; }
app.filter('mcDate', mcDateFilter);
mcDateFilter.$inject = ['McFmt'];
function mcDateFilter(McFmt) { return function (s) { return McFmt.date(s); }; }
app.filter('mcInDays', mcInDaysFilter);
mcInDaysFilter.$inject = ['McFmt'];
function mcInDaysFilter(McFmt) { return function (n) { return McFmt.inDays(n); }; }

/* ═════════════ McClub — which club a Manage Club page works on ═════════════
   The selected Manage Club club (currentUser.current_club_admin, chosen in the header's club switcher) when the person holds
   the area there; else the first club where they do (access.mc_areas — a role holder who is not a manager has no
   current_club_admin); else the selected club; else the first SMS post club. postClub() = the post club (Safety pages).
   load() → promise: the titles of every club whose v2 Manage Club pages this person opens (GET manage_club/v2/roles/clubs, once),
   so title(id) knows a club that is not the selected one (a role holder who is a plain member has no current_club_admin).
   ToAviate staff (22 Nov 2026, owner: "ToAviate staff have access to everything"): they may look at ANY club. staffView(id) =
   staff looking at a club where they hold nothing of their own; clubs() = the clubs they belong to (roles/clubs); findAll(q) =
   every club from the server (GET manage_club/v2/roles/all_clubs: staff only); choose(club) makes it the selected club: one of
   their own admin clubs keeps its full row and the remembered choice (as the header's switcher does); any other is kept as
   {id, title} in currentUser.current_club_admin + the slim session cookie, and Rehydrate keeps it on a reload while the
   server says they are staff (authenticationService.js). The chooser itself is <mc-staff-club> (below). */
app.factory('McClub', McClub);
McClub.$inject = ['$rootScope', '$http', '$q', '$injector'];
function McClub($rootScope, $http, $q, $injector) {
    var titles = {}, currencies = {}, asked = null, mine = [];
    return { id: id, title: title, setTitle: setTitle, currency: currency, row: row, postClub: postClub, holds: holds, load: load,
        staff: staff, staffView: staffView, clubs: function () { return mine; }, findAll: findAll, choose: choose };

    function load() {
        if (!asked) {
            asked = $http.get('/api/v1/manage_club/v2/roles/clubs').then(function (res) {
                mine = (res && res.data && res.data.clubs) || [];
                mine.forEach(function (c) { setTitle(c.club_id, c.title, c.currency); });
                return titles;
            }, function () { asked = null; return titles; });
        }
        return asked;
    }

    /* staff only: every club whose name, trading name, town or airfield matches q (25 a time; one club with { id: n }). Resolves
       { clubs: [{ club_id, title, trading_as, city, currency, airfield, yours }], more, total } — or { clubs: [], failed: true } */
    function findAll(q, opts) {
        if (!staff()) { return $q.when({ clubs: [], more: false, total: 0 }); }
        var params = { q: q || '', limit: (opts && opts.limit) || 25 };
        if (opts && opts.id) { params = { id: opts.id }; }
        return $http.get('/api/v1/manage_club/v2/roles/all_clubs', { params: params }).then(function (res) {
            var d = (res && res.data) || {};
            if (d.success === false || !angular.isArray(d.clubs)) { return { clubs: [], more: false, total: 0, failed: true, error: d.error }; }
            d.clubs.forEach(function (c) { setTitle(c.club_id, c.title, c.currency); });
            return { clubs: d.clubs, more: !!d.more, total: +d.total || d.clubs.length };
        }, function () { return { clubs: [], more: false, total: 0, failed: true }; });
    }

    /* staff: look at this club ({ club_id | id, title, currency }). Resolves the club id that is now selected. */
    function choose(club) {
        var cid = +((club && (club.club_id || club.id)) || 0);
        if (!cid || !staff()) { return $q.when(0); }
        var auth = $injector.get('AuthenticationService');
        setTitle(cid, club.title, club.currency);
        return $q.when(auth.Rehydrate()).then(function (h) {
            var cu = me(), own = ((h && h.clubs && h.clubs.clubs) || []).filter(function (c) { return c && String(c.id) === String(cid); })[0];
            if (!cu || !cu.id) { return 0; }
            if (own) {
                cu.current_club_admin = own;           // one of their own admin clubs: as the header's switcher does
                try { localStorage.setItem('toaviate_selected_club_id', String(cid)); } catch (e) {}
            } else {
                cu.current_club_admin = { id: cid, title: String(club.title || titles[String(cid)] || '').trim() };
            }
            auth.PersistGlobals();
            return cid;
        });
    }

    function me() { return ($rootScope.globals && $rootScope.globals.currentUser) || {}; }
    function access() { return me().access || {}; }
    function staff() { return !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff()); }
    function areasAt(clubId) {
        var a = access(), m = a.mc_areas || {};
        if (m[String(clubId)]) { return m[String(clubId)]; }
        if ((a.super_admin || []).map(String).indexOf(String(clubId)) > -1) { return ['ops', 'accounting', 'admin', 'super_admin']; }
        if ((a.manager || []).map(String).indexOf(String(clubId)) > -1) { return ['ops', 'accounting', 'admin']; }
        return [];
    }
    function holds(clubId, area) { var l = areasAt(clubId); return area ? l.indexOf(area) > -1 : l.length > 0; }
    function clubIds() {
        var a = access(), seen = {}, out = [];
        Object.keys(a.mc_areas || {}).concat((a.super_admin || []).map(String), (a.manager || []).map(String)).forEach(function (c) { if (!seen[c]) { seen[c] = 1; out.push(c); } });
        return out;
    }
    function id(area) {
        var cur = me().current_club_admin && me().current_club_admin.id;
        if (cur && (staff() || holds(cur, area))) { return +cur; }
        var list = clubIds();
        for (var i = 0; i < list.length; i++) { if (holds(list[i], area)) { return +list[i]; } }
        if (cur) { return +cur; }
        var posts = access().sms_post || [];
        return posts.length ? +posts[0] : 0;
    }
    function postClub() { var posts = access().sms_post || []; return posts.length ? +posts[0] : id(); }
    /* ToAviate staff looking at a club where they hold no area, post or instructor role of their own */
    function staffView(clubId) {
        clubId = clubId || id();
        if (!staff() || !+clubId) { return false; }
        var a = access(), c = String(clubId);
        return !holds(c) && (a.sms_post || []).map(String).indexOf(c) < 0 && (a.instructor || []).map(String).indexOf(c) < 0;
    }
    function row(clubId) { var c = me().current_club_admin; return c && (!clubId || String(c.id) === String(clubId)) ? c : null; }
    function title(clubId) { clubId = clubId || id(); var r = row(clubId); return (r && r.title) || titles[String(clubId)] || ''; }
    function setTitle(clubId, t, cur) {
        if (clubId && t) { titles[String(clubId)] = String(t).trim(); }
        if (clubId && cur) { currencies[String(clubId)] = String(cur); }
    }
    function currency(clubId) { var r = row(clubId); return (r && (r.currency || r.currency_code)) || currencies[String(clubId || id())] || 'GBP'; }
}

/* ═════════════ McRoles — what this person may do at a club (FACTS.md (c)) ═════════════
   The ladder (owner, 21 Nov 2026): club super admin (everything + roles, Stripe / Xero / QuickBooks, club details, the two-step
   sign-in rule, job times, delete for good) > ADMIN (`manager` = is_manager: areas ops + accounting + admin AND accounting_staff:
   void, fees, Collect now, close / reopen a month, export, statistics costs, voucher refunds) > Ops staff (grant ops), Accounting
   staff (grant accounting + accounting_staff). "Admin staff" (grant admin) is retired: never given again, an old grant still
   counts (admin + ops, not accounting_staff). ToAviate staff hold every area and capability at every club. */
app.factory('McRoles', McRoles);
McRoles.$inject = ['$http', '$q', '$rootScope', 'McClub'];
function McRoles($http, $q, $rootScope, McClub) {
    var AREAS = ['ops', 'accounting', 'admin', 'super_admin'];
    /* the "Who can do what here" role words (CZ.ROLES + the Safety post holders) */
    var WORDS = {
        // one admin tier (21 Nov 2026): "manager" rows are the club's admins (is_manager); an "admin" row (the retired Admin
        // staff role) is folded into them by <mc-who>
        manager: { ic: 'fa-user-shield', label: 'Admins' },
        superadmin: { ic: 'fa-crown', label: 'Club super admins' },
        instructor: { ic: 'fa-chalkboard-teacher', label: 'Instructors' },
        engineer: { ic: 'fa-tools', label: 'Engineers' },
        member: { ic: 'fa-user', label: 'Members' },
        accounts: { ic: 'fa-calculator', label: 'Accounting staff' },
        ops: { ic: 'fa-concierge-bell', label: 'Ops staff' },
        admin: { ic: 'fa-user-shield', label: 'Admins' },
        staff: { ic: 'fa-headset', label: 'ToAviate staff' },
        post: { ic: 'fa-shield-alt', label: 'Safety post holders' },
        safety: { ic: 'fa-shield-alt', label: 'Safety post holders' },
        student: { ic: 'fa-user-graduate', label: 'The student' }   // 28 Nov 2026 build (CONTRACT §7.3-9): the skill test card's "Who can do what here"
    };
    var cache = {};      // club id → { roles, promise, at }
    /* ToAviate staff hold every capability at every club (owner, 21 Nov 2026: Q24) — the super admin's keys included.
       Kept ABOVE `return service` on purpose: a var after the return is hoisted but never given its value. */
    var STAFF_HOLDS = { super_admin: 1, manager: 1, accounting_staff: 1, can_grant: 1 };
    var service = { AREAS: AREAS, WORDS: WORDS, load: load, get: get, can: can, is: is, drop: function (c) { if (c) { delete cache[String(c)]; } else { cache = {}; } } };
    return service;

    function me() { return ($rootScope.globals && $rootScope.globals.currentUser) || {}; }
    function staff() { return !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff()); }
    function inList(list, c) { return (list || []).map(String).indexOf(String(c)) > -1; }
    function grantAreas(grants) { return (grants || []).map(function (g) { return angular.isString(g) ? g : (g && (g.area || g.role)) || ''; }).filter(Boolean); }
    function shape(c, src, r) {
        var grants = grantAreas(r.grants), out = {
            club_id: +c, source: src, grants: grants, areas: [],
            staff: !!r.staff, super_admin: !!r.super_admin, manager: !!r.manager, instructor: !!r.instructor, sms_post: !!r.sms_post
        };
        out.areas = angular.isArray(r.areas) ? r.areas.map(String)
            : out.staff || out.super_admin ? AREAS.slice() : out.manager ? ['ops', 'accounting', 'admin'] : [];
        if (out.staff && out.areas.length < AREAS.length) { out.areas = AREAS.slice(); }
        // an admin (manager) is accounting staff too (owner, 21 Nov 2026: Q2)
        out.accounting_staff = r.accounting_staff != null ? !!r.accounting_staff : (out.staff || out.super_admin || out.manager || grants.indexOf('accounting') > -1);
        if (out.staff) { out.accounting_staff = true; }
        out.ops_staff = grants.indexOf('ops') > -1;
        out.admin_staff = grants.indexOf('admin') > -1;
        // the server's extras (manage_club/v2/roles/{club}): member, can_grant (super admin / staff), roles_ready (table there)
        out.member = r.member != null ? !!r.member : null;
        out.can_grant = r.can_grant != null ? !!r.can_grant : (out.staff || out.super_admin);
        out.roles_ready = r.roles_ready != null ? !!r.roles_ready : null;
        return out;
    }
    /* until the server answers (or when it can't): today's rule, from the access read */
    function fallback(c) {
        var a = me().access || {};
        var m = (a.mc_areas || {})[String(c)], g = (a.mc_grants || {})[String(c)];
        return shape(c, 'access', { staff: staff(), super_admin: inList(a.super_admin, c), manager: inList(a.manager, c), instructor: inList(a.instructor, c),
            sms_post: inList(a.sms_post, c), areas: m || undefined, grants: g || [] });
    }
    function load(clubId, force) {
        var c = String(clubId || McClub.id());
        if (!+c) { return $q.when(fallback(0)); }
        var e = cache[c];
        if (e && e.promise && !force) { return e.promise; }
        e = cache[c] = { roles: (e && e.roles) || null, promise: null };
        e.promise = $http.get('/api/v1/manage_club/v2/roles/' + c).then(function (res) {
            var d = res.data || {};
            var r = d.roles || d.me || d;
            // only the real answer counts (areas as a list); anything else = today's rule, asked again next time
            if (d.success === false || !angular.isArray(r.areas)) { e.roles = fallback(c); e.promise = null; return e.roles; }
            if (r.club && r.club.title) { McClub.setTitle(c, r.club.title); }
            e.roles = shape(c, 'server', r);
            return e.roles;
        }, function () { e.roles = fallback(c); e.promise = null; return e.roles; });
        return e.promise;
    }
    function get(clubId) { var c = String(clubId || McClub.id()), e = cache[c]; return (e && e.roles) || fallback(c); }
    function can(what, clubId) {
        var r = get(clubId);
        if (r.staff) { return true; }
        if (what === 'sms_post' || what === 'instructor') { return !!r[what]; }
        return r.areas.indexOf(what) > -1;
    }
    function is(flag, clubId) { var r = get(clubId); if (flag === 'staff') { return r.staff; } return !!r[flag] || (!!r.staff && !!STAFF_HOLDS[flag]); }
}

/* ═════════════ McFleet — the club's aircraft and ONE status per aircraft ═════════════
   The member aircraft page's order (js/v2/aircraft acStatus), in Manage Club's words (mockups/manage-club/fleet-core.js
   FL.status): Offline → No maintenance record → Check overdue → Document / Insurance expired → No-fly defect → Check due soon →
   Document expiring → Defect open → Serviceable. Today's reads: planes/club_maintenance/{club} (every current aircraft, its
   maintenance and documents; club members and staff) + the scheduler's day for each aircraft's colour, model and order.
   Open defects only with { defects: true } (one plane_tech_log_sheets/open_issues call per aircraft). A package with its own
   v2 read hands its rows to McFleet.seed(clubId, rows) (picker shape) and every picker on the page uses them. */
app.factory('McFleet', McFleet);
McFleet.$inject = ['$http', '$q', 'SchedulerV2Service', 'McFmt', 'McRoles'];
function McFleet($http, $q, SchedulerV2Service, McFmt, McRoles) {
    var TTL = 60000, cache = {}, seeded = {};
    var SEV_NOFLY = 'No Fly Item - Ground the plane';
    var service = { list: list, peek: peek, seed: seed, drop: drop, statusOf: statusOf };
    return service;

    function data(res) { return res && res.data; }
    function list(clubId, opts) {
        var c = String(+clubId || 0), withDefects = !!(opts && opts.defects), k = c + (withDefects ? ':d' : '');
        if (!+c) { return $q.when([]); }
        if (seeded[c]) { return $q.when(seeded[c]); }
        var e = cache[k];
        if (e && (Date.now() - e.at) < TTL) { return e.promise; }
        e = cache[k] = { at: Date.now(), rows: null, promise: null };
        var maint = $http.get('/api/v1/planes/club_maintenance/' + c).then(data, function () { return null; });
        function colours() {
            return SchedulerV2Service.GetDay({ date: McFmt.today(), days: 1, club_id: +c }).then(function (res) {
                var out = {};
                ((res && res.resources && res.resources.aircraft) || []).forEach(function (a) { out[+a.id] = a; });
                // an aircraft hidden from the scheduler has no row today: its details come apart (final fix 10, 1 Dec 2026)
                ((res && res.hidden_aircraft) || []).forEach(function (a) { if (!out[+a.id]) { out[+a.id] = a; } });
                return out;
            }, function () { return {}; });
        }
        // the scheduler's day refuses ToAviate staff who are not a member of the club (FORBIDDEN, E2E 22 Nov 2026): when the
        // server's roles answer says so (staff, member false) that read is skipped and the aircraft have no colour; everyone
        // else (and any roles answer that is not the server's) reads it as before
        var extras = McRoles.load(c).then(function (r) {
            return (r && r.staff && r.member === false) ? {} : colours();
        }, colours);
        e.promise = $q.all([maint, extras]).then(function (r) {
            var rows = angular.isArray(r[0]) ? r[0] : [], x = r[1] || {};
            var out = rows.map(function (p, i) {
                var id = +(p.plane_id || p.id), a = x[id] || {};
                return { id: id, reg: p.registration || a.reg || '', type: p.plane_type || a.type || '', model: a.model || '', c: a.colour || '', order: a.order || (1000 + i),
                    hidden: +p.hidden_from_booking === 1, nav_only: +p.nav_only === 1, dual_only: +p.dual_only === 1, raw: p };
            });
            if (!withDefects) {
                out.forEach(function (a) { a.st = statusOf(a.raw); });
                return sortRows(out);
            }
            return $q.all(out.map(function (a) {
                return $http.get('/api/v1/plane_tech_log_sheets/open_issues/' + a.id).then(function (res) { a.raw.defects = angular.isArray(res.data) ? res.data : []; }, function () {});
            })).then(function () { out.forEach(function (a) { a.st = statusOf(a.raw); }); return sortRows(out); });
        });
        e.promise.then(function (rows) { e.rows = rows; if (!rows.length) { delete cache[k]; } });
        return e.promise;
    }
    function sortRows(rows) { return rows.sort(function (a, b) { return a.order - b.order || (a.reg < b.reg ? -1 : 1); }); }
    function peek(clubId) { var c = String(+clubId || 0); if (seeded[c]) { return seeded[c]; } var e = cache[c] || cache[c + ':d']; return (e && e.rows) || null; }
    function seed(clubId, rows) { seeded[String(+clubId || 0)] = rows || []; }
    function drop(clubId) { var c = String(+clubId || 0); delete cache[c]; delete cache[c + ':d']; delete seeded[c]; }

    /* ── the status ── */
    function realDate(s) { var d = McFmt.pd(s); return !!(d && d.getFullYear() >= 1950); }
    function docs(p) {
        var L = [], ptf = p.airworthiness_type === 'ptf', aw = p.airworthiness_document || p.arc || null;
        if (!ptf) { if (aw && (aw.certificate || aw.date_expiry)) { L.push({ k: 'arc', t: aw.label || 'The ARC', doc: aw }); } }
        else { var pc = aw || p.certificate; if (pc) { L.push({ k: 'permit', t: 'The permit to fly', doc: pc }); } }
        if (p.insurance) { L.push({ k: 'insurance', t: 'The insurance', doc: p.insurance }); }
        if (p.radio_licence && p.radio_licence.date_expiry) { L.push({ k: 'radio', t: 'The radio licence', doc: p.radio_licence }); }
        L.forEach(function (d) {
            if (!d.doc || !d.doc.date_expiry || !realDate(d.doc.date_expiry)) { d.tone = 'none'; return; }
            var ext = d.doc.extended_until && realDate(d.doc.extended_until) && String(d.doc.extended_until).slice(0, 10) > String(d.doc.date_expiry).slice(0, 10) ? String(d.doc.extended_until).slice(0, 10) : null;
            d.expiry = ext || String(d.doc.date_expiry).slice(0, 10);
            d.days = McFmt.daysFrom(d.expiry);
            d.tone = d.days < 0 ? 'bad' : d.days <= 30 ? 'warn' : 'good';
        });
        return L;
    }
    function statusOf(p) {
        p = p || {};
        var m = p.maintenance || {}, dl = docs(p), bad = dl.filter(function (d) { return d.tone === 'bad'; }), soon = dl.filter(function (d) { return d.tone === 'warn'; });
        var open = (p.defects || []).filter(function (d) { return !d.status || d.status === 'open'; });
        var nofly = open.filter(function (d) { return d.severity === SEV_NOFLY; });
        var none = !m.next_maintenance;
        var h = m.hours_remaining === null || m.hours_remaining === undefined || m.hours_remaining === '' ? null : parseFloat(m.hours_remaining);
        var dd = none || !realDate(m.next_maintenance) ? null : parseInt(m.days_remaining, 10);
        if (!!p.grounded || +p.in_maintenance === 1) {
            return { k: 'offline', tone: 'bad', label: 'Offline', ic: 'fa-ban', why: 'Offline for maintenance' + (p.grounded_until ? ' until ' + McFmt.day(p.grounded_until) + ' ' + McFmt.time(p.grounded_until) : '') + '. Nobody can book it or book it out.' };
        }
        if (none) { return { k: 'norecord', tone: 'bad', label: 'No maintenance record', ic: 'fa-question-circle', why: 'There is no check on record, so nothing can be counted down. Record the last check.' }; }
        if (h !== null && h <= 0) { return { k: 'overdue', tone: 'bad', label: 'Check overdue', ic: 'fa-exclamation-circle', why: 'The next check is overdue by ' + McFmt.hm(-h) + ' hours.' }; }
        if (dd !== null && (dd < 0 || (dd === 0 && !m.due_today))) { return { k: 'overdue', tone: 'bad', label: 'Check overdue', ic: 'fa-exclamation-circle', why: 'The next check was due ' + McFmt.plural(Math.abs(dd), 'day') + ' ago.' }; }
        if (bad.length) { return { k: 'doc', tone: 'bad', label: bad[0].k === 'insurance' ? 'Insurance expired' : 'Document expired', ic: 'fa-file-excel', why: bad[0].t + ' expired on ' + McFmt.date(bad[0].expiry) + '.' }; }
        if (nofly.length) { return { k: 'nofly', tone: 'bad', label: 'No-fly defect', ic: 'fa-ban', why: '“' + nofly[0].defect + '” was reported as a no-fly item. It does not stop bookings by itself.' }; }
        if ((h !== null && h <= 5) || (dd !== null && dd <= 10)) {
            return { k: 'soon', tone: 'warn', label: 'Check due soon', ic: 'fa-hourglass-half', why: 'The next check is due ' + (h !== null && h <= 5 ? 'in ' + McFmt.hm(h) + ' flying hours' : (m.due_today ? 'today' : 'in ' + McFmt.plural(dd, 'day'))) + '.' };
        }
        if (soon.length) { return { k: 'docsoon', tone: 'warn', label: 'Document expiring', ic: 'fa-file-alt', why: soon[0].t + (soon[0].days === 0 ? ' expires today.' : ' expires in ' + McFmt.plural(soon[0].days, 'day') + '.') }; }
        if (open.length) { return { k: 'defect', tone: 'warn', label: 'Defect open', ic: 'fa-tools', why: McFmt.plural(open.length, 'defect') + ' reported and not yet resolved.' }; }
        return { k: 'ok', tone: 'good', label: 'Serviceable', ic: 'fa-check', why: 'In hours, documents in date' + (p.defects ? ', no open defects.' : '.') };
    }
}

/* ═════════════ the directives ═════════════ */
/* a `title` attribute would also be the host element's tooltip: read it, then take it off the element */
function mcStripTitle(element, attrs, scope, prop) {
    attrs.$observe('title', function (v) {
        if (v !== undefined) { scope[prop] = v; }
        if (element[0].hasAttribute('title')) { element[0].removeAttribute('title'); }
    });
}

app.directive('mcTag', mcTagDirective);
mcTagDirective.$inject = ['$timeout', 'McFmt', 'McClub'];
function mcTagDirective($timeout, McFmt, McClub) {
    return {
        restrict: 'E',
        scope: { area: '@' },
        // ToAviate staff (22 Nov 2026): on a page with no <mc-bar> (one aircraft, one member, a lesson …) the tag is followed by a
        // small "ToAviate staff · <club>" pill that opens the same club chooser (<mc-staff-club compact>); nothing for anyone else
        template: '<span class="mc-tag"><i class="fas fa-building" aria-hidden="true"></i>Manage Club<span ng-if="word()">{{ word() }}</span></span>' +
            '<mc-staff-club compact ng-if="pill"></mc-staff-club>',
        link: function (scope, element) {
            scope.word = function () { return McFmt.areaWord(scope.area); };
            scope.pill = false;
            if (McClub.staff()) {
                $timeout(function () {
                    var el = element[0], page = (el.closest && el.closest('.ta-page')) || document;
                    scope.pill = !!el.closest && !el.closest('.mc-bar, .mch-hero, .ta-dlg') && !page.querySelector('mc-bar, .mc-bar');
                });
            }
        }
    };
}

app.directive('mcBar', mcBarDirective);
mcBarDirective.$inject = ['$state'];
function mcBarDirective($state) {
    return {
        restrict: 'E',
        transclude: true,
        scope: { icon: '@', area: '@', sub: '@', backState: '@', backParams: '=?', backLabel: '@', onBack: '&?' },
        template:
            // home package (20 Nov): the tag is a menu (mch-tag-menu; the plain <mc-tag> inside stays when the directive isn't there)
            // and a Search button sits beside Back (<mch-find-btn>) — js/v2/mc_home/mc_home.js, css/v2/mc-home.css section 5
            '<section class="ta-bar mc-bar mch-anybar">' +
              '<div class="ta-bar__row">' +
                '<div class="ta-bar__title"><span class="ta-bar__icon"><i class="fas {{ icon || \'fa-building\' }}" aria-hidden="true"></i></span>' +
                  // `staff-page` (28 Nov 2026, package solo: the Course library, a ToAviate page of no club): the "ToAviate staff" tag
                  // in place of the Manage Club one, and no Search or club band (course-presolo.js vLibrary). Without it: unchanged.
                  '<div><span class="mc-tag" ng-if="staffPage"><i class="fas fa-headset" aria-hidden="true"></i>ToAviate staff</span>' +
                  '<span class="mch-tagwrap" ng-if="!staffPage" mch-tag-menu area="{{ area }}"><mc-tag area="{{ area }}"></mc-tag></span><h2>{{ heading }}</h2><p ng-if="sub">{{ sub }}</p></div></div>' +
                '<span class="mch-barnav"><mch-find-btn ng-if="!staffPage"></mch-find-btn>' +
                '<a class="ta-back" ng-href="{{ href() }}" ng-click="back($event)" aria-label="Back to {{ label() }}"><i class="fas fa-arrow-left" aria-hidden="true"></i><span class="ta-back__txt">{{ label() }}</span></a></span>' +
              '</div>' +
              // ToAviate staff only (22 Nov 2026): which club this is, that they are here as staff, and "Change club"
              '<mc-staff-club ng-if="!staffPage"></mc-staff-club>' +
            '</section>',
        link: function (scope, element, attrs, ctrl, transclude) {
            mcStripTitle(element, attrs, scope, 'heading');
            scope.staffPage = attrs.staffPage !== undefined;
            function to() { return scope.backState || 'dashboard.manage_club'; }
            scope.label = function () { return scope.backLabel || 'Manage Club'; };
            scope.href = function () { try { return $state.href(to(), scope.backParams || {}) || ''; } catch (e) { return ''; } };
            scope.back = function (ev) {
                if (ev && (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button === 1)) { return; }   // a new tab keeps the href
                if (ev) { ev.preventDefault(); }
                if (scope.onBack) { scope.onBack(); } else { $state.go(to(), scope.backParams || {}); }
            };
            // rows 2–3: the element's own content, straight into the bar (the parent page's scope)
            transclude(function (clone) { angular.element(element[0].querySelector('section')).append(clone); });
        }
    };
}

/* ═════════════ <mc-staff-club> — the ToAviate staff club chooser (22 Nov 2026) ═════════════
   Owner, 22 Nov 2026: "lets make ToAviate staff have access to everything". Draws NOTHING (and asks nothing) for anyone who is not
   ToAviate staff by the server's flag (access.toaviate_staff, refreshed by Rehydrate before the first Manage Club page). For staff:
   the club this page works on, that they are here as ToAviate staff (not as a member) unless it is one of their own clubs, and
   "Change club" → one <mc-pick> of every club (their own first; GET manage_club/v2/roles/all_clubs, staff only, searched on the
   server). Choosing one (McClub.choose) reloads the page on that club; a page about ONE thing (an aircraft, a member: a state
   with a :param) goes to the Manage Club home instead, so club A's record is never shown under club B. In every <mc-bar> and on
   the home (views/v2/mc_home/home.html). Styles .mc-staffclub* in css/v2/mc-core.css section 9. */
app.directive('mcStaffClub', mcStaffClubDirective);
mcStaffClubDirective.$inject = ['$rootScope', '$state', '$stateParams', '$q', '$timeout', 'McClub', 'McPick', 'ToastService'];
function mcStaffClubDirective($rootScope, $state, $stateParams, $q, $timeout, McClub, McPick, ToastService) {
    var seq = 0;
    return {
        restrict: 'E',
        scope: {},
        template:
            // compact (inside <mc-tag> on a page with no <mc-bar>): one pill that opens the chooser
            '<button type="button" class="mc-staffpill" ng-if="on() && compact" ng-click="open()" no-busy-guard data-e2e="mc-staffclub-pill" ' +
              'title="{{ away() ? \'You are looking at this club as ToAviate staff, not as a member. Change club\' : \'Change club\' }}">' +
              '<i class="fas fa-headset" aria-hidden="true"></i><span>{{ away() ? \'ToAviate staff\' : \'Your club\' }} · {{ cid() ? name() : \'no club\' }}</span>' +
              '<i class="fas fa-exchange-alt" aria-hidden="true"></i></button>' +
            '<div class="mc-staffclub" ng-if="on() && !compact" ng-class="{\'mc-staffclub--none\': !cid(), \'mc-staffclub--own\': cid() && !away()}" data-e2e="mc-staffclub">' +
              '<span class="mc-staffclub__ic" aria-hidden="true"><i class="fas fa-headset"></i></span>' +
              '<span class="mc-staffclub__txt"><b data-e2e="mc-staffclub-name">{{ cid() ? name() : \'No club chosen yet\' }}</b><span>{{ line() }}</span></span>' +
              '<button type="button" class="ta-btn ta-btn--sm mc-staffclub__btn" ng-click="open()" no-busy-guard data-e2e="mc-staffclub-change">' +
                '<i class="fas fa-exchange-alt" aria-hidden="true"></i>{{ cid() ? \'Change club\' : \'Choose a club\' }}</button>' +
            '</div>' +
            // Esc = × (the shared ta-esc, js/v2/core/esc.js); the club list opens by itself, so Esc closes the dialog through it
            // unless something has been typed in it (22 Nov 2026: one Esc only closed the list)
            '<div class="ta-dlg-scrim" ng-if="dlg" ng-click="close()" ta-esc="close()" ta-esc-over-pick>' +
              '<div class="ta-dlg mc-staffdlg" role="dialog" aria-modal="true" aria-labelledby="{{ tid }}" ng-click="$event.stopPropagation()" data-e2e="mc-staffclub-dlg">' +
                '<div class="ta-dlg__hd"><div class="ta-dlg__grab"></div><button type="button" class="ta-dlg__x" ng-click="close()" aria-label="Close" no-busy-guard>×</button>' +
                  '<div class="ta-dlg__eyebrow"><i class="fas fa-headset" aria-hidden="true"></i>ToAviate staff</div>' +
                  '<div class="ta-dlg__title" id="{{ tid }}">Which club do you want to look at?</div>' +
                  '<div class="ta-dlg__sub">As ToAviate staff you can open every club’s Manage Club pages and do what a club super admin does, '
                    + 'except sign a CAA form or sign off a check flight you did not fly. Where you are not a member, what you change is recorded as ToAviate.</div></div>' +
                '<div class="ta-dlg__body ta-stack">' +
                  '<mc-pick ng-model="s.v" list="list" on-search="search(q)" more="{{ more }}" noun="club" icon="fa-building" label="Club" pick-id="{{ pid }}" ' +
                    'placeholder="Type a club’s name, town or airfield" wide></mc-pick>' +
                  '<div class="mc-rule" ng-if="failed" role="alert"><i class="fas fa-exclamation-circle" aria-hidden="true"></i><span>We could not load the list of clubs. Close this and try again in a moment.</span></div>' +
                '</div>' +
                '<div class="ta-dlg__ft"><button type="button" class="ta-btn" ng-click="close()" no-busy-guard>Cancel</button>' +
                  '<button type="button" class="ta-btn ta-btn--primary" ng-click="go()" ng-disabled="!s.v || busy" no-busy-guard data-e2e="mc-staffclub-go">' +
                    '<i class="fas fa-building" aria-hidden="true"></i>{{ goWord() }}</button></div>' +
              '</div>' +
            '</div>',
        link: function (scope, element, attrs) {
            seq++;
            scope.compact = attrs.hasOwnProperty('compact');
            scope.tid = 'mc-staffclub-t' + seq;
            scope.pid = 'mc-staffclub-pick' + seq;
            scope.s = { v: '' };
            scope.list = [];
            scope.more = '';
            scope.dlg = false;
            scope.busy = false;
            scope.failed = false;
            var rows = {}, askedTitle = {};

            scope.on = function () { return McClub.staff(); };
            /* the club this page works on: ?club= on the pages that take one from ToAviate's own screens (Trackers), else McClub */
            scope.cid = function () { var p = +($stateParams && $stateParams.club); return p > 0 ? p : McClub.id(); };
            scope.away = function () { return McClub.staffView(scope.cid()); };
            scope.name = function () {
                var c = scope.cid(), t = McClub.title(c);
                if (!t && c && !askedTitle[c]) { askedTitle[c] = true; McClub.findAll('', { id: c }); }   // its name, once (staff only)
                return t || ('Club ' + c);
            };
            scope.line = function () {
                if (!scope.cid()) { return 'You can open any club’s Manage Club pages. Choose the club to look at.'; }
                if (!scope.away()) { return 'One of your own clubs. As ToAviate staff you can open any club.'; }
                var g = $rootScope.globals && $rootScope.globals.currentUser, pilot = ((g && g.access && g.access.pilot) || []).map(String);
                return pilot.indexOf(String(scope.cid())) > -1 ? 'You fly here as a member; you see Manage Club as ToAviate staff.'
                    : 'You are looking at this club as ToAviate staff, not as a member.';
            };

            function rowOf(c) {
                var bits = [c.trading_as && c.trading_as !== c.title ? c.trading_as : '', c.city || '',
                    c.airfield ? [c.airfield.code, c.airfield.title].filter(Boolean).join(' ') : ''].filter(Boolean);
                var v = String(c.club_id);
                rows[v] = c;
                // two clubs can share a name: with nothing else to tell them apart, their number does
                return { v: v, t: String(c.title || ('Club ' + v)).trim(), s: bits.join(' · ') || ('Club number ' + v), q: v, ic: 'fa-building',
                    grp: c.yours ? 'Your clubs' : 'Every other club', r: +v === +scope.cid() ? 'Open now' : '' };
            }
            function moreWord(d) { return d.more ? 'Showing ' + d.clubs.length + ' of ' + d.total + ' clubs: type to find the rest' : ''; }
            var moved = null;
            function unmove() { if (moved && moved.parentNode) { moved.parentNode.removeChild(moved); } moved = null; }
            scope.$watch('dlg', function (v) { if (!v) { unmove(); } });
            scope.$on('$destroy', unmove);
            scope.open = function () {
                scope.dlg = true; scope.failed = false; scope.s.v = ''; scope.busy = false;
                // the dialog is drawn on <body> (a hero or a bar can be animated or clip), as TaDocFull does; ng-if still removes it
                $timeout(function () {
                    moved = element[0].querySelector('.ta-dlg-scrim');
                    if (moved) { document.body.appendChild(moved); }
                });
                // their own clubs (roles/clubs) and the first 25 of every club, own first (the server's order)
                $q.all([McClub.load(), McClub.findAll('', { limit: 25 })]).then(function (r) {
                    var d = r[1] || { clubs: [] }, seen = {}, mine = {}, byId = {};
                    (McClub.clubs() || []).forEach(function (c) { mine[String(c.club_id)] = c; });
                    d.clubs.forEach(function (c) { byId[String(c.club_id)] = c; });
                    var list = [];
                    Object.keys(mine).forEach(function (k) {
                        seen[k] = 1;
                        list.push(rowOf(angular.extend({ club_id: +k, title: mine[k].title, currency: mine[k].currency }, byId[k] || {}, { yours: true })));
                    });
                    d.clubs.forEach(function (c) { if (!seen[String(c.club_id)]) { seen[String(c.club_id)] = 1; list.push(rowOf(c)); } });
                    list.sort(function (a, b) { return (a.grp === 'Your clubs' ? 0 : 1) - (b.grp === 'Your clubs' ? 0 : 1); });
                    scope.list = list;
                    scope.more = moreWord(d);
                    scope.failed = !!d.failed;
                    $timeout(function () { McPick.open(scope.pid); }, 60);
                });
            };
            scope.search = function (q) {
                return McClub.findAll(q, { limit: 25 }).then(function (d) {
                    return { items: d.clubs.map(rowOf), more: !!d.more };
                });
            };
            scope.close = function () { if (!scope.busy) { scope.dlg = false; } };
            scope.goWord = function () {
                var c = rows[scope.s.v];
                return c ? 'Open ' + String(c.title || '').trim() : 'Open the club';
            };
            scope.go = function () {
                var c = rows[scope.s.v];
                if (!c || scope.busy) { return; }
                if (+c.club_id === +scope.cid()) { scope.dlg = false; return; }
                scope.busy = true;
                McClub.choose(c).then(function (cid) {
                    scope.busy = false;
                    scope.dlg = false;
                    if (!cid) { return; }
                    ToastService.success('Now looking at ' + McClub.title(cid), McClub.staffView(cid) ? 'As ToAviate staff, not as a member.' : 'One of your own clubs.');
                    // the same page on the new club; a page about ONE thing (a :param in its address) → the Manage Club home
                    var st = $state.current || {}, one = /[:{]/.test(String(st.url || ''));
                    if (one || !st.name) { $state.go('dashboard.v2.mc_home', {}, { reload: true, inherit: false }); }
                    else { $state.go(st.name, {}, { reload: true, inherit: false }); }
                });
            };
        }
    };
}

app.directive('mcNeeds', mcNeedsDirective);
mcNeedsDirective.$inject = ['$state'];
function mcNeedsDirective($state) {
    return {
        restrict: 'E',
        scope: { items: '=', okText: '@', onGo: '&?' },
        template:
            '<div class="mc-needs" ng-if="items && !items.length"><span class="mc-needs__k mc-needs__k--ok"><i class="fas fa-check-circle" aria-hidden="true"></i>{{ okText || \'Nothing waiting for you\' }}</span></div>' +
            '<div class="mc-needs" role="group" aria-label="Needs you" ng-if="items && items.length">' +
              '<span class="mc-needs__k"><i class="fas fa-exclamation-circle" aria-hidden="true"></i>Needs you · {{ items.length }}</span>' +
              '<button type="button" class="mc-need" ng-repeat="x in items | limitTo: (all ? items.length : 3)" ng-class="tone(x)" ng-click="go(x)">' +
                '<span class="mc-need__ic"><i class="fas {{ x.icon || \'fa-exclamation\' }}" aria-hidden="true"></i></span>' +
                '<span><span class="mc-need__t">{{ x.t || x.text }}</span><span class="mc-need__s">{{ x.s || x.sub }}</span></span>' +
                '<span class="mc-need__go">{{ x.go || \'Open\' }} <i class="fas fa-arrow-right" aria-hidden="true"></i></span>' +
              '</button>' +
              '<button type="button" class="mc-need mc-need--more" ng-if="!all && items.length > 3" ng-click="showAll()"><span class="mc-need__t">+{{ items.length - 3 }} more</span></button>' +
            '</div>',
        link: function (scope) {
            scope.all = false;
            // "+N more" sits inside two ng-if scopes: `all = true` there set a copy the list never read (22 Nov 2026, final check)
            scope.showAll = function () { scope.all = true; };
            scope.tone = function (x) { var t = x.tone === 'now' ? 'bad' : x.tone; return t ? 'mc-need--' + t : ''; };
            scope.go = function (x) {
                if (scope.onGo) { scope.onGo({ item: x }); return; }
                var st = x.state || x.page_state;
                if (st) { $state.go(st, x.params || {}); }
            };
        }
    };
}

app.directive('mcWho', mcWhoDirective);
mcWhoDirective.$inject = ['McRoles'];
function mcWhoDirective(McRoles) {
    return {
        restrict: 'E',
        scope: { rows: '=' },
        template:
            '<section class="mc-who" ng-class="{\'mc-who--open\': open}" aria-label="Who can do what on this page">' +
              '<button type="button" class="mc-who__hd" ng-click="open = !open" aria-expanded="{{ open ? \'true\' : \'false\' }}" no-busy-guard>' +
                '<i class="fas fa-user-lock" aria-hidden="true"></i><span class="mc-who__t">Who can do what here</span>' +
                '<span class="mc-who__sum">{{ sum() }}</span><i class="fas fa-chevron-down mc-who__chev" aria-hidden="true"></i></button>' +
              '<div class="mc-who__list" ng-if="open">' +
                '<div class="mc-who__row" ng-repeat="r in list" ng-class="r[2] ? \'mc-who__row--\' + r[2] : \'\'">' +
                  '<span class="mc-who__role"><i class="fas {{ role(r[0]).ic }}" aria-hidden="true"></i>{{ role(r[0]).label }}</span>' +
                  '<span class="mc-who__can" ng-bind-html="r[1]"></span></div>' +
              '</div>' +
            '</section>',
        link: function (scope) {
            scope.open = false;
            scope.list = [];
            scope.role = function (k) { return McRoles.WORDS[k] || { ic: 'fa-user', label: String(k) }; };
            /* one admin tier (owner, 21 Nov 2026): "Admin staff" is no longer a role, so a page's 'admin' row is dropped when it
               has a 'manager' (Admins) row, and shown as the admins' row when it has none — every page reads right without
               editing it */
            scope.$watch('rows', function (rows) {
                rows = rows || [];
                var hasMgr = rows.some(function (r) { return r && r[0] === 'manager'; });
                scope.list = rows.filter(function (r) { return r && !(r[0] === 'admin' && hasMgr); });
                scope.summary = scope.list.filter(function (r) { return r[2] !== 'no'; }).map(function (r) { return scope.role(r[0]).label; })
                    .filter(function (l, i, a) { return a.indexOf(l) === i; }).join(' · ');
            }, true);
            scope.sum = function () { return scope.summary || ''; };
        }
    };
}

/* tiles are built by hand: a tile is a <div>, or a <button> when it does something, and must stay a DIRECT child of .ta-tiles
   (ta-base's and mc-core's .ta-tiles > .ta-tile rules) — ng-repeat can't switch the tag */
app.directive('mcTiles', mcTilesDirective);
mcTilesDirective.$inject = ['$sanitize'];
function mcTilesDirective($sanitize) {
    return {
        restrict: 'E',
        scope: { items: '=', cls: '@', onAct: '&?' },
        link: function (scope, element) {
            function safe(h) { try { return $sanitize(String(h == null ? '' : h)); } catch (e) { return String(h == null ? '' : h).replace(/[&<>"]/g, ''); } }
            function el(tag, cls, html) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (html != null) { e.innerHTML = html; } return e; }
            function build() {
                var root = el('div', 'ta-tiles' + (scope.cls ? ' ' + scope.cls : ''));
                (scope.items || []).forEach(function (t) {
                    var b = el(t.act ? 'button' : 'div', 'ta-tile' + (t.tone ? ' ta-tile--' + t.tone : '') + (t.wide ? ' ta-tile--wide' : '') + (t.act ? ' mc-tile--act' : '') + (t.on ? ' mc-tile--on' : '') + (t.cls ? ' ' + t.cls : ''));
                    if (t.id) { b.setAttribute('data-tile', t.id); }
                    if (t.act) {
                        b.type = 'button';
                        b.setAttribute('no-busy-guard', '');
                        if (t.on != null) { b.setAttribute('aria-pressed', t.on ? 'true' : 'false'); }
                        b.addEventListener('click', function () { scope.$apply(function () { if (scope.onAct) { scope.onAct({ item: t }); } }); });
                    }
                    var k = el('span', 'ta-tile__k');
                    if (t.icon) { var i = el('i', 'fas ' + t.icon); i.setAttribute('aria-hidden', 'true'); k.appendChild(i); }
                    k.appendChild(document.createTextNode(t.k == null ? '' : String(t.k)));
                    b.appendChild(k);
                    b.appendChild(el('span', 'ta-tile__v' + (t.words ? ' ta-tile__v--words' : '') + (t.quiet ? ' ta-tile__v--quiet' : ''), safe(t.v)));
                    if (t.s) { b.appendChild(el('span', 'ta-tile__s', safe(t.s))); }
                    if (t.go) { var g = el('span', 'ta-tile__go'); g.appendChild(document.createTextNode(String(t.go) + ' ')); var a = el('i', 'fas fa-arrow-right'); a.setAttribute('aria-hidden', 'true'); g.appendChild(a); b.appendChild(g); }
                    root.appendChild(b);
                });
                element.empty();
                element[0].appendChild(root);
            }
            scope.$watch('items', build, true);
            scope.$watch('cls', build);
        }
    };
}

app.directive('mcView', mcViewDirective);
mcViewDirective.$inject = ['$parse'];
function mcViewDirective($parse) {
    return {
        restrict: 'E',
        scope: { options: '=', value: '=?', onChange: '&?', cls: '@' },
        template: '<span class="mc-view {{ cls }}" role="group"><button type="button" ng-repeat="o in options" aria-pressed="{{ o[0] === value ? \'true\' : \'false\' }}" ng-click="pick(o[0])" no-busy-guard>' +
            '<i class="fas {{ o[2] }}" aria-hidden="true" ng-if="o[2]"></i>{{ o[1] }}</button></span>',
        link: function (scope, element, attrs) {
            var assignable = !!(attrs.value && $parse(attrs.value).assign);
            scope.pick = function (v) {
                if (assignable) { scope.value = v; }
                if (scope.onChange) { scope.onChange({ value: v }); }
            };
        }
    };
}

app.directive('mcSteps', mcStepsDirective);
mcStepsDirective.$inject = [];
function mcStepsDirective() {
    return {
        restrict: 'E',
        scope: { steps: '=', now: '=', bad: '=?' },
        template: '<span class="ta-steps"><span class="mc-steps__i" ng-repeat="s in steps track by $index">' +
            '<span class="ta-steps__line" ng-if="$index" ng-class="{\'ta-steps__line--done\': $index <= now}"></span>' +
            '<span class="ta-steps__s" ng-class="cls($index)"><i></i>{{ s }}</span></span></span>',
        link: function (scope) {
            scope.cls = function (i) {
                return scope.bad === i ? 'ta-steps__s--bad' : i < scope.now ? 'ta-steps__s--done' : i === scope.now ? 'ta-steps__s--now' : '';
            };
        }
    };
}

app.directive('mcDelta', mcDeltaDirective);
mcDeltaDirective.$inject = [];
function mcDeltaDirective() {
    return {
        restrict: 'E',
        scope: { rows: '=', mod: '@' },
        template: '<div class="mc-delta" ng-class="mod ? \'mc-delta--\' + mod : \'\'">' +
            '<span class="mc-delta__k" ng-if="heading !== \'false\'">{{ heading || \'What this changes\' }}</span>' +
            '<div class="mc-delta__row" ng-repeat="r in rows"><span ng-bind-html="h(r[0])"></span>' +
              '<b><s ng-if="has(r[1])" ng-bind-html="h(r[1])"></s><i class="fas fa-arrow-right" aria-hidden="true" ng-if="has(r[1])"></i><span ng-bind-html="h(r[2])"></span></b></div>' +
            '</div>',
        link: function (scope, element, attrs) {
            mcStripTitle(element, attrs, scope, 'heading');
            scope.h = function (x) { return x == null ? '' : String(x); };
            scope.has = function (x) { return x !== '' && x !== null && x !== undefined; };
        }
    };
}

app.directive('mcEffects', mcEffectsDirective);
mcEffectsDirective.$inject = [];
function mcEffectsDirective() {
    var IC = { ok: 'fa-check', careful: 'fa-exclamation-triangle', no: 'fa-times', quiet: 'fa-circle' };
    return {
        restrict: 'E',
        scope: { items: '=' },
        template: '<ul class="mc-effects"><li ng-repeat="x in items"><i class="fas {{ x[0] || ic(x[1]) }} mc-{{ x[1] || \'ok\' }}" aria-hidden="true"></i><span ng-bind-html="x[2]"></span></li></ul>',
        link: function (scope) { scope.ic = function (t) { return IC[t] || 'fa-check'; }; }
    };
}

app.directive('mcSkel', mcSkelDirective);
mcSkelDirective.$inject = [];
function mcSkelDirective() {
    return {
        restrict: 'E',
        scope: { n: '@', cls: '@' },
        template: '<div class="mc-skelrow {{ cls }}" ng-repeat="i in rows track by $index"><span class="ta-skel mc-skelrow__a"></span><span class="ta-skel mc-skelrow__b"></span><span class="ta-skel mc-skelrow__c"></span></div>',
        link: function (scope) {
            scope.rows = [];
            scope.$watch('n', function (n) { var k = Math.max(1, Math.min(20, parseInt(n, 10) || 4)); scope.rows = new Array(k); });
        }
    };
}

app.directive('mcEmpty', mcEmptyDirective);
mcEmptyDirective.$inject = [];
function mcEmptyDirective() {
    return {
        restrict: 'E',
        transclude: true,
        scope: { icon: '@', text: '@', cls: '@' },
        template: '<div class="ta-empty {{ cls }}"><span class="ta-empty__ic"><i class="fas {{ icon || \'fa-inbox\' }}" aria-hidden="true"></i></span><h4>{{ heading }}</h4><p ng-if="text">{{ text }}</p></div>',
        link: function (scope, element, attrs, ctrl, transclude) {
            mcStripTitle(element, attrs, scope, 'heading');
            transclude(function (clone) { angular.element(element[0].querySelector('.ta-empty')).append(clone); });
        }
    };
}

/* ═════════════ the pieces page (dashboard.v2.mc_pieces): components.html in the app, sample data ═════════════ */
app.controller('McPiecesController', McPiecesController);
McPiecesController.$inject = ['$state', '$stateParams', '$interval', '$timeout', '$scope', 'ToastService', 'McPickLists', 'McAcWords', 'McRoles', 'McClub', 'McFleet', 'McFmt', 'McPick', 'McPay'];
function McPiecesController($state, $stateParams, $interval, $timeout, $scope, ToastService, McPickLists, McAcWords, McRoles, McClub, McFleet, McFmt, McPick, McPay) {
    var vm = this;
    vm.tab = ['aircraft', 'anything', 'pieces'].indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'aircraft';
    vm.fleetKind = ['small', 'big', 'club'].indexOf($stateParams.fleet) > -1 ? $stateParams.fleet : 'small';
    vm.go = function (t) { vm.tab = t; $state.go('.', { tab: t }, { notify: false, location: 'replace' }); };

    /* the mockup's sample world (mockups/_kit/kit.js Kit.AC / AF / INSTRUCTORS, world.js MC.TIERS) */
    var AC = [['G-BMTJ', 'C152', 'Cessna 152', '#2563eb'], ['G-GFIG', 'C152', 'Cessna 152', '#db2777'], ['G-BSDP', 'C152', 'Cessna 152', '#059669'],
        ['G-BYEM', 'C172', 'Cessna 172', '#ea580c'], ['G-BOYH', 'PA28', 'Piper PA-28', '#0891b2'], ['G-BXTP', 'PA28', 'Piper PA-28-161', '#7c3aed']];
    var MORE = [['G-BOJS', 'C152', 'Cessna 152', '#0891b2'], ['G-BOYH', 'PA28', 'Piper PA-28-161', '#ca8a04'], ['G-WARV', 'PA28', 'Piper PA-28-161', '#be123c'], ['G-BNKP', 'C152', 'Cessna 152', '#4d7c0f'],
        ['G-BRNE', 'C152', 'Cessna 152', '#9333ea'], ['G-BSZV', 'C152', 'Cessna 152', '#0f766e'], ['G-BIDH', 'C152', 'Cessna 152', '#b45309'], ['G-BONW', 'C152', 'Cessna 152', '#1d4ed8'],
        ['G-OPJC', 'C152', 'Cessna 152', '#a21caf'], ['G-ENNA', 'PA28', 'Piper PA-28-161', '#15803d'], ['G-LORC', 'PA28', 'Piper PA-28-161', '#c2410c'], ['G-BZHV', 'PA28', 'Piper PA-28-161', '#4338ca'],
        ['G-BTNT', 'PA28', 'Piper PA-28-151', '#0e7490'], ['G-CDON', 'PA28', 'Piper PA-28-161', '#be185d'], ['G-UFCL', 'C172', 'Cessna 172', '#65a30d'], ['G-SHSP', 'C172', 'Cessna 172', '#7c2d12'], ['G-ZACE', 'C172', 'Cessna 172', '#1e40af']];
    var RATE = { C152: '£159', C172: '£189', PA28: '£205' };
    var ST = { 'G-BSDP': { off: 'Offline until Thu 12 Nov' }, 'G-BYEM': { sub: '50-hour check in 4 hours' } };
    function sample(kind) {
        var l = AC.map(function (a) { var x = ST[a[0]] || {}; return { reg: a[0], type: a[1], model: a[2], c: a[3], sub: x.sub, off: x.off, r: RATE[a[1]] + '<small>an hour</small>' }; });
        if (kind === 'big') { MORE.forEach(function (m) { l.push({ reg: m[0], type: m[1], model: m[2].replace('-151', '-161'), c: m[3], r: RATE[m[1]] + '<small>an hour</small>' }); }); }
        return l;
    }
    vm.fleet = sample('small');
    vm.plain = [];
    function setFleet() {
        if (vm.fleetKind === 'club') {
            vm.fleet = [];
            McFleet.list(McClub.id('ops')).then(function (rows) {
                vm.fleet = rows.map(function (a) { return { reg: a.reg, type: a.type, model: a.model, c: a.c, id: a.id, sub: a.st && a.st.k !== 'ok' ? a.st.label : '' }; });
                vm.plain = vm.fleet.map(function (a) { return { reg: a.reg, type: a.type, model: a.model, c: a.c }; });
            });
        } else {
            vm.fleet = sample(vm.fleetKind);
            vm.plain = vm.fleet.map(function (a) { return { reg: a.reg, type: a.type, model: a.model, c: a.c }; });
        }
    }
    setFleet();
    vm.setFleet = function (k) { vm.fleetKind = k; $state.go('.', { fleet: k }, { notify: false, location: 'replace' }); setFleet(); };
    vm.fleetOpts = [['small', 'A fleet of five'], ['big', 'Twenty-two'], ['club', 'The club’s fleet']];

    var S = vm.s = { one: 'G-BMTJ', none: '', filter: '', free: '', many: ['G-BMTJ', 'type:C172'], err: '', view: 'chart', metric: 'hours',
        g: { member: '', ins: '', af: 'EGTK', tier: '11', cur: 'GBP', from: '09:00', to: '17:30', many: ['Sam Carter', 'Priya Nair'], eng: '' } };
    vm.recentAc = ['G-GFIG', 'G-BYEM'];
    vm.words = function () { return McAcWords.words(S.many, vm.fleet); };
    vm.covered = function () { return McAcWords.regs(S.many, vm.fleet).length; };
    vm.save = function () {
        if (!S.none) { S.err = 'Choose the aircraft first.'; return; }
        ToastService.success('Saved for ' + S.none, 'Sample only: nothing was saved.');
    };
    vm.noneChanged = function () { S.err = ''; };

    /* "Choosing anything else" */
    vm.people = McPickLists.people([{ name: 'Aisha Rahman', sub: 'Flying member', email: 'aisha.rahman@example.com' }, { name: 'Ben Astley', sub: 'Student pilot', email: 'ben.astley@example.com' },
        { name: 'Bob Hartley', sub: 'Flying member', email: 'bob.hartley@example.com' }, { name: 'Ella Novak', sub: 'Flying member (annual)', email: 'ella.novak@example.com' },
        { name: 'Helen Brooks', sub: 'Flying member', email: 'helen.brooks@example.com' }, { name: 'José Álvarez', sub: 'Student pilot', email: 'jose.alvarez@example.com' },
        { name: 'Luca Bianchi', sub: 'Flying member', email: 'luca.bianchi@example.com' }, { name: 'Maya Lindqvist', sub: 'Student pilot', email: 'maya.lindqvist@example.com' },
        { name: 'Owen Pryce', sub: 'Flying member', email: 'owen.pryce@example.com', off: 'membership ended 30 Sep' }, { name: 'Priya Nair', sub: 'Student pilot', email: 'priya.nair@example.com' },
        { name: 'Sam Carter', sub: 'Student pilot', email: 'sam.carter@example.com' }, { name: 'Zara Khan', sub: 'Passenger', email: 'zara.khan@example.com' }]);
    vm.ins = McPickLists.people([{ name: 'Alex Reynier', sub: 'Teaches PPL, night', instructor: { code: 'AR', colour: '#2563eb' }, v: 'alex' },
        { name: 'Kate Ellis', sub: 'Teaches PPL, LAPL', instructor: { code: 'KE', colour: '#db2777' }, v: 'kate' }, { name: 'Mark Giachi', sub: 'Head of training', instructor: { code: 'MG', colour: '#059669' }, v: 'mark' }]);
    vm.afs = McPickLists.airfields({ EGLD: 'Denham', EGTK: 'Oxford', EGBJ: 'Gloucestershire', EGKB: 'Biggin Hill', EGTF: 'Fairoaks', EGSC: 'Cambridge' });
    vm.tiers = [{ v: '11', t: 'Flying member', s: '£35.00 a month' }, { v: '12', t: 'Flying member (annual)', s: '£360.00 a year' }, { v: '13', t: 'Student pilot', s: '£25.00 a month' },
        { v: '14', t: 'Life member', s: '£1,500.00 once, for life' }, { v: '15', t: 'Staff', s: 'Free' }, { v: '16', t: 'Passenger', s: 'Free' }];
    vm.curs = McPickLists.simple([['GBP', 'Pounds', '£'], ['EUR', 'Euros', '€'], ['USD', 'US dollars', '$']]);
    vm.times = McPickLists.times('06:00', '22:00', 30);
    vm.engs = McPickLists.people([{ name: 'Marek Dudek', sub: 'B1 · Denham Aero Engineering' }, { name: 'Sue Whitlock', sub: 'B1 / B2 · Denham Aero Engineering' }, { name: 'Tony Marsh', sub: 'B1 · Wycombe Air Services' }]);
    vm.label = McPickLists.label;
    vm.recentAf = ['EGTK', 'EGBJ'];
    /* the real member search (the club's current members; staff only on the server) */
    vm.clubId = McClub.id('ops');
    vm.findMembers = McPickLists.memberSearch(vm.clubId);
    vm.realMember = '';

    /* "The other pieces" */
    vm.who = [['superadmin', 'see and change everything'], ['admin', 'see and change everything but money'], ['ops', 'run the day; no prices', 'part'],
        ['accounts', 'the money pages'], ['manager', 'what exists today: everything'], ['instructor', 'only where a page says so', 'no']];
    vm.needs = [{ tone: 'bad', icon: 'fa-volume-mute', t: 'G-GFIG · quiet for 6 days', s: '7 flights not recorded', go: 'Tell ToAviate', toast: 'A “Needs you” item goes to the thing itself' }];
    vm.noNeeds = [];
    vm.needGo = function (x) { ToastService.success(x.toast || x.t); };
    /* a picker inside a dialog (app only): the list is laid over the window instead of being cut off by the dialog */
    vm.dlg = false;
    vm.dlgAc = '';
    vm.dlgWho = '';
    vm.openDlg = function () { vm.dlg = true; };
    vm.closeDlg = function () { vm.dlg = false; };
    vm.lead = [{ k: 'Hours flown', icon: 'fa-clock', v: '228:00', s: 'Brakes off to brakes on, on 180 flights.' }, { k: 'Income', icon: 'fa-coins', v: '£45,137', s: 'Invoiced in these days, VAT left out.' },
        { k: 'Aircraft in use', icon: 'fa-tachometer-alt', v: '20%', s: 'Of the hours the club was open.' }, { k: 'Members who flew', icon: 'fa-users', v: '40 <small>of 312</small>', s: 'At least one flight as pilot or student.' }];
    vm.figs = [{ k: 'With a tracker', icon: 'fa-plane', v: '4 <small>of 5</small>', s: 'G-BXTP has none' }, { k: 'Recorded', icon: 'fa-wave-square', v: '83', s: 'flights in the last 14 days', tone: 'progress' },
        { k: 'Not recorded', icon: 'fa-volume-mute', v: '7', s: 'booked in by hand', tone: 'bad', act: true, on: false, av: 'A tile that filters the list' }, { k: 'Running out', icon: 'fa-hourglass-half', v: '2', s: 'within 30 days', tone: 'attn' }];
    vm.tile = function (t) { t.on = !t.on; ToastService.success(t.av || t.k); };
    vm.viewOpts = [['chart', 'Chart', 'fa-chart-bar'], ['table', 'Table', 'fa-table']];
    vm.metricOpts = [['hours', 'Hours'], ['income', 'Income']];
    vm.steps1 = ['Ordered', 'Being prepared', 'On its way', 'Arrived'];
    vm.steps2 = ['Asked for', 'With the bank', 'Paid'];
    vm.delta = [['Due back', '16:00', '16:30'], ['The booking', '12:00–16:00', '12:00–16:30'], ['Reason', '', 'Stopping for fuel']];
    vm.effects = [[null, 'ok', '<b>Rohan sees “Return by 16:30”</b> on their own page.'], [null, 'careful', '<b>Luca’s 16:15 booking starts late.</b> Ring Luca.'], [null, 'no', 'Nothing is charged.']];
    vm.runSteps = ['Saving the change', 'Telling the members', 'Done'];
    vm.wait = false; vm.step = 0;
    var ticker = null;
    vm.fly = function () {
        vm.wait = true; vm.step = 0;
        if (ticker) { $interval.cancel(ticker); }
        ticker = $interval(function () {
            vm.step++;
            if (vm.step >= vm.runSteps.length) { $interval.cancel(ticker); ticker = null; $timeout(function () { vm.wait = false; }, 500); }
        }, 720);
    };
    vm.toast = function (t) { ToastService.success(t); };
    $scope.$on('$destroy', function () { if (ticker) { $interval.cancel(ticker); } });

    /* Take payment (McPay, js/v2/mc_core/mc_pay.js): a REAL member of the club (?club= another club, e.g. a test fixture) */
    vm.payClub = +$stateParams.club || vm.clubId;
    vm.findPayers = McPickLists.memberSearch(vm.payClub);
    vm.payer = '';
    vm.payLast = null;
    vm.takePay = function (record) {
        if (!vm.payer) { return; }
        var o = { club_id: vm.payClub, user_id: +vm.payer, onDone: function (r) { vm.payLast = r; } };
        (record ? McPay.record(o) : McPay.take(o)).then(function (r) { vm.payLast = r; });
    };

    /* who is really looking (McRoles over manage_club/v2/roles, or today's rule while that endpoint is not there) */
    vm.me = ($scope.$root.globals && $scope.$root.globals.currentUser) || {};
    vm.roles = McRoles.get(vm.clubId);
    McRoles.load(vm.clubId).then(function (r) { vm.roles = r; });
    vm.areaWords = function () { return (vm.roles.areas || []).map(McFmt.areaWord).join(', ') || 'none'; };
    vm.clubTitle = function () { return McClub.title(vm.clubId) || ('club ' + vm.clubId); };
}
