/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Club statistics (Accounting; Ops / Admin see hours only) · package `statistics` (wave 2), built 20 Nov 2026.
   Design: mockups/manage-club/statistics.html (+ statistics-world.js, -ui.js, -views.js, -more.js, css/club-statistics.css).
   Contract (every read and write is a v2 route under /api/v1/manage_club/v2/statistics/{club}/…):
   mockups/v2-build/manage-club/statistics-be.md. Report: mockups/v2-build/manage-club/statistics-fe.md.

   ONE page, five tabs (the mockup's five pages), state dashboard.v2.mc_statistics
     /manage_club/club_stats?tab&period&from&to&compare&clock&angle                     (v1 dashboard.manage_club.club_stats)
       tab      glance (default) · aircraft · instructors · money · more
       period   last_30 (default) · this_month · last_month · this_quarter · last_quarter · last_90 · this_year · last_12 · custom (+ from, to)
       compare  prev (default) · year · none          clock  brakes (default) · air · charged          angle  the More tab's angle
   ONE read (`figures`) answers every tab for the period, its comparison, the chart's buckets and the clock. Who sees money is
   decided BY THE SERVER (`can.money`, `can.costs`, `can.bill`, `seen_as`): money keys never reach someone who may not see them, so
   the page only draws what came back. "Behind this figure" (`behind?key`), every Export (`export?what`, a CSV made by the server
   with money left out by role) and the maintenance bill (`PUT bills`, `DELETE bills/{id}`) are the other calls.
   Views views/v2/mc_statistics/ (statistics.html + one partial per tab + _dialogs.html), styles css/v2/mc-statistics.css (stt-).
   Charts are plain HTML + CSS (the mockup's dataviz rules: one axis, a table view for every chart, colour never alone).
   No native <select>, alert, confirm or prompt: the scope strip is .ta-pick + .ta-pickmenu, dates <ta-date-picker>.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_statistics', {
        url: '/manage_club/club_stats?tab&period&from&to&compare&clock&angle',
        templateUrl: 'views/v2/mc_statistics/statistics.html',
        controller: 'McStatisticsController',
        controllerAs: 'vm',
        reloadOnSearch: false,
        data: { mcArea: 'accounting', mcOpen: ['ops', 'admin'] }
    });
    DesignRoutesProvider.map('dashboard.manage_club.club_stats', 'dashboard.v2.mc_statistics');
}]);

/* ═════════════ McStatisticsV2Data — the package's API (statistics-be.md). Every call resolves: the body, or
   { success: false, error, message } when the request failed. ═════════════ */
app.factory('McStatisticsV2Data', McStatisticsV2Data);
McStatisticsV2Data.$inject = ['$http'];
function McStatisticsV2Data($http) {
    function base(club) { return '/api/v1/manage_club/v2/statistics/' + (+club || 0); }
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
        figures: function (club, p) { return $http.get(base(club) + '/figures' + qs(p)).then(ok, bad); },
        behind: function (club, p) { return $http.get(base(club) + '/behind' + qs(p)).then(ok, bad); },
        exportFile: function (club, p) { return $http.get(base(club) + '/export' + qs(p)).then(ok, bad); },
        visits: function (club, p) { return $http.get(base(club) + '/visits' + qs(p)).then(ok, bad); },
        saveBill: function (club, body) { return $http.put(base(club) + '/bills', body || {}).then(ok, bad); },
        removeBill: function (club, id) { return $http.delete(base(club) + '/bills/' + (+id || 0)).then(ok, bad); }
    };
}

/* ═════════════ McStatisticsWords — the mockup's words (statistics-world.js STW.*, statistics-ui.js STU.BASIS), one place.
   The ORDER of the kinds and the sources is part of the colour check (css/v2/mc-statistics.css): keep it. ═════════════ */
app.factory('McStatisticsWords', McStatisticsWords);
McStatisticsWords.$inject = [];
function McStatisticsWords() {
    var PRESETS = [['last_30', 'Last 30 days'], ['this_month', 'This month'], ['last_month', 'Last month'], ['this_quarter', 'This quarter'], ['last_quarter', 'Last quarter'],
        ['last_90', 'Last 90 days'], ['this_year', 'This year'], ['last_12', 'Last 12 months'], ['custom', 'Other dates']];
    /* [name, what it is, in a sentence, the pick's sub-line] */
    var BASIS = {
        brakes: ['Brakes off to brakes on', 'From the moment the aircraft moves to the moment it parks. What pilots log.', 'brakes off to brakes on', 'What pilots log'],
        air: ['Airborne', 'Take-off to landing. What the engine and airframe logbooks count.', 'airborne', 'What the logbooks count'],
        charged: ['Charged time', 'The time each flight was charged on, by the club’s own rule for that aircraft.', 'charged time', 'What the club charges on']
    };
    var CLOCKS = ['brakes', 'air', 'charged'];
    var KINDS = [{ k: 'dual', t: 'Lessons', one: 'Lesson' }, { k: 'solo', t: 'Supervised solos', one: 'Supervised solo' }, { k: 'trial', t: 'Voucher flights', one: 'Voucher flight' },
        { k: 'hire', t: 'Self-fly hire', one: 'Self-fly hire' }, { k: 'unclaimed', t: 'Not claimed yet', one: 'Not claimed yet' }, { k: 'maint', t: 'Maintenance flights', one: 'Maintenance flight' }];
    var SOURCES = [
        { k: 'hire', t: 'Aircraft hire', s: 'The aircraft lines of flight invoices: lessons, supervised solos and self-fly hire' },
        { k: 'voucher', t: 'Voucher flights', s: 'Vouchers sold, counted on the day each was bought' },
        { k: 'instr', t: 'Instruction', s: 'The instructor lines of lesson invoices' },
        { k: 'member', t: 'Memberships', s: 'Joining and renewals' },
        { k: 'land', t: 'Landing fees', s: 'Landing and touch-and-go fees added at book-in' },
        { k: 'other', t: 'Shop and other', s: 'Shop sales, packages, exams and cancellation fees' }
    ];
    var REASONS = { weather: 'Weather', pilot_unavailable: 'Pilot unavailable', pilot_unwell: 'Pilot unwell', aircraft: 'Aircraft unserviceable', instructor: 'Instructor unavailable',
        late_cancellation: 'Late cancellation', no_show: 'No-show', airfield: 'Airfield closed', other: 'Other' };
    var WHOSE = { weather: 'nobody', airfield: 'nobody', aircraft: 'club', instructor: 'club', pilot_unavailable: 'member', pilot_unwell: 'member', late_cancellation: 'member', no_show: 'member', other: 'unsaid' };
    var SIDE = { nobody: 'nobody’s doing', club: 'the club’s side', member: 'the member’s side', unsaid: 'no reason given' };
    var PAY = { dd: 'Direct debit', card: 'Card, online', machine: 'Card machine', credit: 'Account credit', cash: 'Cash', transfer: 'Bank transfer', other: 'Other' };
    var DUE = { pay: 'To pay', dd: 'Next direct debit', bank: 'With the bank', attn: 'Failed or on hold' };
    var ANGLES = [['members', 'fa-user-friends', 'Members'], ['busy', 'fa-calendar-week', 'Busiest times'], ['cancel', 'fa-calendar-times', 'Cancellations'],
        ['courses', 'fa-graduation-cap', 'Courses'], ['tiers', 'fa-id-card', 'Membership types'], ['vouchers', 'fa-star', 'Voucher flights']];
    var TABS = [['glance', 'fa-tachometer-alt', 'At a glance'], ['aircraft', 'fa-plane', 'Aircraft'], ['instructors', 'fa-chalkboard-teacher', 'Instructors'],
        ['money', 'fa-coins', 'Money'], ['more', 'fa-compass', 'More to look at']];
    var DAYS = ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'];
    var DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    /* "What counts": [id, icon, title, counts, leaves out] — the same rules on every page, chart and export */
    var DEFS = [
        ['hours', 'fa-clock', 'Hours flown', 'Every flight on its day, by the clock you chose at the top: brakes off to brakes on, airborne, or charged time. Flights and hours count every flight, <b>claimed or not</b>, and say how many of them are not claimed yet.', 'Flights merged into another, cancelled book-outs, ground runs.'],
        /* Q77 (owner, 21 Nov 2026): unclaimed tracker flights are counted, never silently */
        ['claimed', 'fa-satellite-dish', 'Claimed, and not claimed yet', 'A flight is <b>claimed</b> once someone has booked it in or claimed it on Claim a Flight. <b>Not claimed yet</b> = a flight a tracker recorded that nobody has claimed or booked in. Both count in the flights, the hours and the aircraft’s use; wherever they are added up, the part not claimed yet is shown apart (hatched in the charts) and the two add up to the total.', 'Money: a flight not claimed yet has no invoice, so it brings in nothing until it is claimed, and it counts for no member or instructor. Income an hour is worked out on claimed hours only.'],
        ['income', 'fa-coins', 'Income', 'Invoice lines raised in the period, <b>VAT left out</b>, whether or not they are paid yet. So a lesson flown on Friday and collected by direct debit on Monday counts on Friday.', 'Voided and refunded invoices. What is still to come in is shown apart, on Money. A tracker flight not claimed yet: it has no invoice.'],
        ['used', 'fa-tachometer-alt', 'Aircraft: used', 'Hours flown ÷ the hours it could have flown. “Could have” = the club’s opening hours on every day the aircraft was in the fleet and not in maintenance. Every flight counts, claimed or not.', 'Days in maintenance (a check, an inspection, a defect being fixed): they are shown, hatched, beside the hours flown.'],
        ['made', 'fa-balance-scale', 'Aircraft: income and what it made', '<b>Income</b> = its hire lines, its landing fees, and the voucher flights flown in it at the voucher’s price. <b>An hour</b> = that income ÷ its <b>claimed</b> hours. <b>What it made</b> = income − the fuel pilots recorded at book-in (at the club’s home price) − the maintenance bills entered for the period.', 'The instructor’s fee (that is the instructor’s). Flights not claimed yet (no invoice yet). Insurance, hangarage, finance and staff: ToAviate does not hold them.'],
        ['taught', 'fa-chalkboard-teacher', 'Instructor: taught', 'Lessons they instructed on, <b>supervised solos they sent a student on</b>, and voucher flights.', 'Their own flying, and briefing time on the ground.'],
        ['diary', 'fa-calendar-check', 'Instructor: diary booked', 'The bookings they had, flown or cancelled (the length of each booking) ÷ the time they said they were available, holidays left out.', 'An instructor who has given no availability has no diary figure.'],
        ['flew', 'fa-users', 'Members who flew', 'Members with at least one flight as pilot or student. A lesson counts for the student.', 'Passengers, voucher guests, and an instructor’s teaching.'],
        ['cx', 'fa-calendar-times', 'Cancelled bookings', 'Bookings cancelled, counted on the day they were due to fly, with the reason given.', 'Bookings moved to another time.'],
        ['cmp', 'fa-exchange-alt', 'The arrows', 'Each figure against the same figure for the period you compare with: the days just before, or the same dates a year earlier. Green = better for the club, red = worse; the arrow and the number say which way. Flights and hours compare <b>all flights with all flights</b>, claimed or not, on both sides.', 'Nothing is compared when ToAviate has no records that far back.']
    ];
    var WHO = [
        ['superadmin', 'see everything: hours, income, costs and what each aircraft made, and enter the maintenance bills'],
        ['manager', 'see everything and enter the maintenance bills, as super admins do'],
        ['accounts', 'see everything and enter the maintenance bills, as super admins do'],
        ['ops', 'see hours, how much each aircraft and instructor was used, and cancellations. No money', 'part'],
        ['instructor', 'can’t open this page. Their own hours are on the Instructor Dashboard, under Hours instructed', 'no'],
        ['member', 'can’t open this page', 'no']
    ];
    function by(list) { var o = {}; list.forEach(function (x) { o[x.k] = x; }); return o; }
    return { PRESETS: PRESETS, BASIS: BASIS, CLOCKS: CLOCKS, KINDS: KINDS, KIND: by(KINDS), SOURCES: SOURCES, SOURCE: by(SOURCES), REASONS: REASONS, WHOSE: WHOSE,
        SIDE: SIDE, PAY: PAY, DUE: DUE, ANGLES: ANGLES, TABS: TABS, DAYS: DAYS, DOW: DOW, MON: MON, DEFS: DEFS, WHO: WHO };
}

/* ═════════════ the chart pieces. Each replaces its element (the mockup's own markup), so the page's CSS selectors hold. ═════════════ */
/* <stt-delta d="x">: the change against the comparison — an arrow and a number, never colour alone. d = { cls, ic, txt, vs, title } */
app.directive('sttDelta', McStatisticsDeltaDirective);
McStatisticsDeltaDirective.$inject = [];
function McStatisticsDeltaDirective() {
    return {
        restrict: 'E',
        replace: true,
        scope: { d: '=' },
        template: '<span class="stt-d {{ d.cls }}" ng-show="d" title="{{ d.title }}"><i class="fas {{ d.ic }}" aria-hidden="true" ng-if="d.ic"></i>{{ d.txt }}<span class="stt-d__vs" ng-if="d.vs">{{ d.vs }}</span></span>'
    };
}
/* <stt-split parts sm label on-open="vm.behind(key)" [static="true"]>: one whole in parts, a thin bar. parts = [{ k, t, v, w, title, key }].
   static = plain spans (a bar inside a row that is itself a button: no button inside a button) */
app.directive('sttSplit', McStatisticsSplitDirective);
McStatisticsSplitDirective.$inject = [];
function McStatisticsSplitDirective() {
    return {
        restrict: 'E',
        replace: true,
        scope: { parts: '=', sm: '@', label: '@', onOpen: '&?' },
        template: function (el, attrs) {
            var seg = attrs.static === 'true'
                ? '<span class="stt-seg stt-k--{{ p.k }}" ng-repeat="p in parts | filter: shown" style="--w: {{ p.w }}" title="{{ p.title }}"></span>'
                : '<button type="button" class="stt-seg stt-k--{{ p.k }}" ng-repeat="p in parts | filter: shown" style="--w: {{ p.w }}" title="{{ p.title }}" ng-disabled="!p.key" tabindex="{{ p.key ? 0 : -1 }}" ng-click="open(p)" no-busy-guard></button>';
            return '<div class="stt-bar" ng-class="{\'stt-bar--sm\': sm === \'true\'}" role="img" aria-label="{{ aria() }}">' + seg + '</div>';
        },
        link: function (scope) {
            scope.shown = function (p) { return p.v > 0; };
            scope.open = function (p) { if (p.key && scope.onOpen) { scope.onOpen({ key: p.key }); } };
            scope.aria = function () { return (scope.label || '') + ': ' + (scope.parts || []).filter(scope.shown).map(function (p) { return p.title; }).join(', '); };
        }
    };
}
/* <stt-legs parts cols on-open>: the split bar's legend — each part with its colour, figure, share and change; a click opens what is behind it */
app.directive('sttLegs', McStatisticsLegsDirective);
McStatisticsLegsDirective.$inject = [];
function McStatisticsLegsDirective() {
    return {
        restrict: 'E',
        replace: true,
        scope: { parts: '=', cols: '@', onOpen: '&?' },
        template: '<div class="stt-legs" ng-class="cols ? \'stt-legs--\' + cols : \'\'">' +
            '<button type="button" class="stt-leg" ng-repeat="p in parts" ng-class="{\'stt-leg--zero\': !p.v}" ng-click="open(p)" no-busy-guard>' +
              '<span class="stt-leg__k"><i class="stt-sw stt-k--{{ p.k }}" aria-hidden="true"></i>{{ p.t }}</span><span class="stt-leg__v">{{ p.show }}</span>' +
              '<span class="stt-leg__s"><span ng-if="p.share">{{ p.share }}</span><stt-delta d="p.d"></stt-delta></span></button></div>',
        link: function (scope) { scope.open = function (p) { if (p.key && scope.onOpen) { scope.onOpen({ key: p.key }); } }; }
    };
}
/* <stt-ranks rows lg>: ranked rows with a bar under each. row = { t, tsub, rank, sw, av {code, colour, name}, ac {reg, type, c, model}, s, small, w, k } */
app.directive('sttRanks', McStatisticsRanksDirective);
McStatisticsRanksDirective.$inject = [];
function McStatisticsRanksDirective() {
    return {
        restrict: 'E',
        replace: true,
        scope: { rows: '=', lg: '@' },
        template: '<ul class="stt-ranks" ng-class="{\'stt-ranks--lg\': lg === \'true\'}"><li ng-repeat="r in rows">' +
            '<span><span class="stt-rank" ng-if="r.rank">{{ r.rank }}</span><i class="stt-sw stt-k--{{ r.sw }}" ng-if="r.sw" aria-hidden="true"></i>' +
              '<span class="ta-av ta-av--sm" ng-if="r.av" style="--av: {{ r.av.colour }}" title="{{ r.av.name }} (instructor)">{{ r.av.code }}</span>' +
              '<span class="ta-ac" ng-if="r.ac" style="--ac: {{ r.ac.c }}" title="{{ r.ac.reg }}{{ r.ac.model ? \' · \' + r.ac.model : \'\' }}">{{ r.ac.reg }}<span>{{ r.ac.type }}</span></span>' +
              '<span class="stt-ranks__t" ng-if="r.t">{{ r.t }}</span><small class="ta-muted" ng-if="r.tsub">· {{ r.tsub }}</small></span>' +
            '<b>{{ r.s }} <small ng-if="r.small">· {{ r.small }}</small></b>' +
            '<span class="stt-rb" ng-class="r.k ? \'stt-k--\' + r.k : \'\'"><i style="--v: {{ r.w }}%"></i></span></li></ul>'
    };
}
/* <stt-kv rows>: a SUM read downwards (lines, then a ruled total). row = { t, lines: [sub lines], v, neg, sum } */
app.directive('sttKv', McStatisticsKvDirective);
McStatisticsKvDirective.$inject = [];
function McStatisticsKvDirective() {
    return {
        restrict: 'E',
        replace: true,
        scope: { rows: '=' },
        template: '<dl class="stt-kv"><div ng-repeat="r in rows" ng-class="{\'stt-kv__sum\': r.sum}"><dt>{{ r.t }}<small ng-if="r.lines.length"><span ng-repeat="l in r.lines track by $index">{{ l }}<br ng-if="!$last"></span></small></dt>' +
            '<dd><span ng-class="{\'stt-neg\': r.neg}">{{ r.v }}</span></dd></div></dl>'
    };
}
/* <stt-tiles items cls on-fig="vm.behind(key)" on-link="vm.tileLink(item)">: a row of figures. The tiles are built here (not with <mc-tiles>)
   because a figure is a button that opens what is behind it. item = { icon, k, v, of, key, d, dLine, s, link, tone, words, quiet } */
app.directive('sttTiles', McStatisticsTilesDirective);
McStatisticsTilesDirective.$inject = [];
function McStatisticsTilesDirective() {
    return {
        restrict: 'E',
        replace: true,
        scope: { items: '=', cls: '@', onFig: '&?', onLink: '&?' },
        template: '<div class="ta-tiles {{ cls }}"><div class="ta-tile" ng-repeat="t in items" ng-class="t.tone ? \'ta-tile--\' + t.tone : \'\'">' +
            '<span class="ta-tile__k"><i class="fas {{ t.icon }}" aria-hidden="true" ng-if="t.icon"></i>{{ t.k }}</span>' +
            '<span class="ta-tile__v" ng-class="{\'ta-tile__v--words\': t.words, \'ta-tile__v--quiet\': t.quiet}">' +
              '<button type="button" class="stt-fig" ng-if="t.key" ng-click="fig(t)" title="See what is behind this figure" no-busy-guard>{{ t.v }}</button><span ng-if="!t.key">{{ t.v }}</span><small ng-if="t.of"> {{ t.of }}</small></span>' +
            /* Q77: a figure that counts flights or hours, split into claimed + not claimed yet (bar + words, never colour alone) */
            '<span class="stt-kpi__split" ng-if="t.split"><stt-split static="true" sm="true" parts="t.split" label="{{ t.splitLabel }}"></stt-split>' +
              '<span class="stt-kpi__sp"><span ng-repeat="p in t.split track by p.k"><i class="stt-sw stt-k--{{ p.k }}" aria-hidden="true"></i>{{ p.words }}</span></span></span>' +
            '<span class="ta-tile__s" ng-if="t.s || t.d || t.link"><span class="stt-kpi__d" ng-if="t.d && t.dLine"><stt-delta d="t.d"></stt-delta></span>{{ t.s }}' +
              '<span ng-if="t.d && !t.dLine"> <stt-delta d="t.d"></stt-delta></span><span ng-if="t.link"> <button type="button" class="ta-link" ng-click="link(t)" no-busy-guard>{{ t.link }}</button></span></span>' +
            '</div></div>',
        link: function (scope) {
            scope.fig = function (t) { if (scope.onFig) { scope.onFig({ key: t.key }); } };
            scope.link = function (t) { if (scope.onLink) { scope.onLink({ item: t }); } };
        }
    };
}

/* ═════════════ the page ═════════════ */
app.controller('McStatisticsController', McStatisticsController);
McStatisticsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$window', '$document', '$q',
    'McStatisticsV2Data', 'McStatisticsWords', 'McClub', 'McFleet', 'McRoles', 'ToastService'];
function McStatisticsController($scope, $state, $stateParams, $timeout, $window, $document, $q,
    Data, W, McClub, McFleet, McRoles, ToastService) {
    var vm = this;
    var P = $stateParams;
    var TAB_KEYS = W.TABS.map(function (t) { return t[0]; });
    var ANGLE_KEYS = W.ANGLES.map(function (a) { return a[0]; });
    var PRESET_KEYS = W.PRESETS.map(function (p) { return p[0]; });
    var SYM = { GBP: '£', EUR: '€', USD: '$' };
    var DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

    vm.W = W;
    vm.club = clubId();
    vm.clubTitle = McClub.title(vm.club) || '';
    /* what this person may open from here (the page's way-outs are drawn only for pages their role opens, FACTS.md (c)) */
    var rolesReady = vm.club ? McRoles.load(vm.club) : $q.when(null);
    vm.tab = TAB_KEYS.indexOf(P.tab) > -1 ? P.tab : 'glance';
    vm.angle = ANGLE_KEYS.indexOf(P.angle) > -1 ? P.angle : 'members';
    /* what is CHOSEN (the strip) — the read answers what is SHOWN (vm.R.period / compare / query) */
    vm.sel = {
        period: PRESET_KEYS.indexOf(P.period) > -1 ? P.period : (DATE_RX.test(P.from || '') && DATE_RX.test(P.to || '') ? 'custom' : 'last_30'),
        cmp: ['prev', 'year', 'none'].indexOf(P.compare) > -1 ? P.compare : 'prev',
        clock: W.CLOCKS.indexOf(P.clock) > -1 ? P.clock : (P.clock === 'tpc' ? 'charged' : 'brakes')
    };
    vm.custom = { from: DATE_RX.test(P.from || '') ? P.from : '', to: DATE_RX.test(P.to || '') ? P.to : '' };
    if (vm.sel.period === 'custom' && (!vm.custom.from || !vm.custom.to)) { vm.sel.period = 'last_30'; }
    vm.R = null;               // the answer on the page
    vm.V = null;               // what the page draws from it
    vm.err = null;             // the page could not load { title, text, icon, retry }
    vm.busy = false;           // a new period / comparison / clock is being added up (the last picture stays, dimmed)
    vm.first = true;           // nothing has arrived yet
    vm.menu = null;            // 'period' | 'cmp' | 'basis'
    vm.customOpen = false;     // the period menu shows the two dates
    vm.row = null;             // the opened row ('ac:12', 'type:C152', 'ins:4', 'mem:511')
    vm.D = null;               // the opened row's detail
    vm.acGroup = 'each';
    vm.metric = 'hours';
    vm.tbl = { trend: false, heat: false };
    vm.memSort = 'hours';
    vm.memN = 10;
    vm.dlg = null;             // { k: 'behind' | 'means' | 'export' | 'bill', … }
    vm.anim = true;            // bars grow once (a one-render class)
    vm.phone = false;
    vm.who = W.WHO;
    vm.fleetC = {};
    var reqId = 0, animTimer = null, scrollTimer = null;

    /* ── phone or computer ── */
    var mq = $window.matchMedia ? $window.matchMedia('(max-width: 768px)') : null;
    function onMq() { $scope.$evalAsync(function () { vm.phone = !!(mq && mq.matches); if (vm.R) { build(); } }); }
    if (mq) { vm.phone = mq.matches; if (mq.addEventListener) { mq.addEventListener('change', onMq); } else if (mq.addListener) { mq.addListener(onMq); } }

    /* ═════════════ small helpers ═════════════ */
    function clubId() {
        var c = McClub.id('accounting');
        if (McClub.holds(c, 'accounting')) { return c; }
        var o = McClub.id('ops');
        if (McClub.holds(o, 'ops')) { return o; }
        var a = McClub.id('admin');
        if (McClub.holds(a, 'admin')) { return a; }
        return c || o || a;
    }
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    function pd(s) { var p = String(s || '').slice(0, 10).split('-').map(Number); return p[0] ? new Date(p[0], (p[1] || 1) - 1, p[2] || 1) : null; }
    function iso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
    function today() { return iso(new Date()); }
    function addDays(s, n) { var d = pd(s); d.setDate(d.getDate() + n); return iso(d); }
    function addMonths(s, n) {
        var d = pd(s), y = d.getFullYear(), m = d.getMonth() + n, day = d.getDate();
        var x = new Date(y, m, 1), last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate();
        x.setDate(Math.min(day, last));
        return iso(x);
    }
    function diff(a, b) { return Math.round((pd(b) - pd(a)) / 86400000); }
    function fD(s) { var d = pd(s); return d ? d.getDate() + ' ' + W.MON[d.getMonth()] : ''; }
    function fDY(s) { var d = pd(s); return d ? fD(s) + ' ' + d.getFullYear() : ''; }
    function fDay(s) { var d = pd(s); return d ? W.DOW[(d.getDay() + 6) % 7] + ' ' + fD(s) : ''; }
    function span(a, b) { return a === b ? fDY(a) : a.slice(0, 4) === b.slice(0, 4) ? fD(a) + ' to ' + fDY(b) : fDY(a) + ' to ' + fDY(b); }
    function num(n) { return Number(+n || 0).toLocaleString('en-GB'); }
    function plural(n, w, ws) { return num(n) + ' ' + (+n === 1 ? w : (ws || w + 's')); }
    function sym() { return SYM[(vm.R && vm.R.club && vm.R.club.currency) || McClub.currency(vm.club)] || ''; }
    function m0(n) { n = +n || 0; return (n < -0.5 ? '−' : '') + sym() + Math.round(Math.abs(n)).toLocaleString('en-GB'); }
    function m2(n) { n = +n || 0; return (n < 0 ? '−' : '') + sym() + Math.abs(n).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
    function hm(mins) { mins = Math.round(+mins || 0); var neg = mins < 0; mins = Math.abs(mins); return (neg ? '−' : '') + Math.floor(mins / 60).toLocaleString('en-GB') + ':' + p2(mins % 60); }
    function pct(x) { return Math.round((+x || 0) * 100) + '%'; }
    function cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
    function lc1(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
    function w100(v, max) { return max ? Math.max(0, Math.min(100, v / max * 100)).toFixed(1) : '0'; }
    vm.hm = hm; vm.m0 = m0; vm.m2 = m2; vm.pct = pct; vm.plural = plural; vm.fDay = fDay;

    /* the periods, worked out here the server's way (period_of / compare_of), so the strip answers at once */
    function periodOf(key, from, to) {
        var T = today(), t = pd(T), y = t.getFullYear(), mo = t.getMonth(), qs = Math.floor(mo / 3) * 3, f, e = T;
        if (key === 'this_month') { f = iso(new Date(y, mo, 1)); }
        else if (key === 'last_month') { f = iso(new Date(y, mo - 1, 1)); e = iso(new Date(y, mo, 0)); }
        else if (key === 'this_quarter') { f = iso(new Date(y, qs, 1)); }
        else if (key === 'last_quarter') { f = iso(new Date(y, qs - 3, 1)); e = iso(new Date(y, qs, 0)); }
        else if (key === 'last_90') { f = addDays(T, -89); }
        else if (key === 'this_year') { f = y + '-01-01'; }
        else if (key === 'last_12') { f = addDays(addMonths(T, -12), 1); }
        else if (key === 'custom' && from && to) { f = from <= to ? from : to; e = from <= to ? to : from; if (e > T) { e = T; } }
        else { key = 'last_30'; f = addDays(T, -29); }
        var label = W.PRESETS.filter(function (x) { return x[0] === key; })[0][1];
        return { key: key, from: f, to: e, days: diff(f, e) + 1, label: label, span: span(f, e),
            short: key === 'this_month' || key === 'last_month' ? W.MON[pd(f).getMonth()] : label.toLowerCase() };
    }
    function compareOf(p, mode) {
        if (mode === 'none') { return null; }
        if (mode === 'year') { var a = addMonths(p.from, -12), b = addMonths(p.to, -12); return { mode: 'year', from: a, to: b, span: span(a, b), label: 'the same dates a year earlier', short: 'a year earlier' }; }
        var whole = p.key === 'this_month' || p.key === 'last_month', f, e, label;
        if (whole) { f = addMonths(p.from, -1); e = p.key === 'last_month' ? addDays(p.from, -1) : addMonths(p.to, -1); label = 'the month before'; }
        else { f = addDays(p.from, -p.days); e = addDays(p.from, -1); label = 'the ' + p.days + ' days before'; }
        return { mode: 'prev', from: f, to: e, span: span(f, e), label: label, short: whole ? W.MON[pd(f).getMonth()] : label };
    }
    function selPeriod() { return periodOf(vm.sel.period, vm.custom.from, vm.custom.to); }
    function query() {
        var p = selPeriod(), q = { period: p.key, compare: vm.sel.cmp, clock: vm.sel.clock };
        if (p.key === 'custom') { q.from = p.from; q.to = p.to; }
        return q;
    }
    function shownQuery() {
        var r = vm.R, q = { period: r.period.key, clock: (r.query && r.query.clock) || vm.sel.clock };
        if (r.period.key === 'custom') { q.from = r.period.from; q.to = r.period.to; }
        return q;
    }
    function syncUrl() {
        var p = selPeriod();
        $state.go('.', {
            tab: vm.tab === 'glance' ? null : vm.tab,
            period: p.key === 'last_30' ? null : p.key,
            from: p.key === 'custom' ? p.from : null,
            to: p.key === 'custom' ? p.to : null,
            compare: vm.sel.cmp === 'prev' ? null : vm.sel.cmp,
            clock: vm.sel.clock === 'brakes' ? null : vm.sel.clock,
            angle: vm.tab === 'more' && vm.angle !== 'members' ? vm.angle : null
        }, { notify: false, location: 'replace' });
    }
    /* a phone's tab row scrolls sideways: keep the tab that is on in sight (the mockup's render does the same) */
    function tabInView() {
        $timeout(function () {
            var t = document.querySelector('.stt .ta-tabs .ta-tab--on');
            if (t && t.parentElement && t.parentElement.scrollWidth > t.parentElement.clientWidth) { t.parentElement.scrollLeft = t.offsetLeft - 16; }
        }, 0);
    }
    function grow() {
        tabInView();
        vm.anim = true;
        if (animTimer) { $timeout.cancel(animTimer); }
        animTimer = $timeout(function () { vm.anim = false; animTimer = null; }, 900);
    }
    function scrollToId(id, block) {
        if (scrollTimer) { $timeout.cancel(scrollTimer); }
        scrollTimer = $timeout(function () {
            scrollTimer = null;
            var el = document.getElementById(id);
            if (!el) { return; }
            var reduce = $window.matchMedia && $window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            el.scrollIntoView({ block: block || 'center', behavior: reduce ? 'auto' : 'smooth' });
        }, 140);
    }
    function idOf(key) { return 'stt-r-' + String(key).replace(/[^a-zA-Z0-9]+/g, '-'); }
    vm.idOf = idOf;

    /* ═════════════ the read ═════════════ */
    function load() {
        var id = ++reqId;
        if (vm.R) { vm.busy = true; }
        vm.err = vm.R ? null : vm.err;
        return Data.figures(vm.club, query()).then(function (r) {
            if (id !== reqId) { return; }
            vm.busy = false;
            if (!r || r.success === false) {
                if (!vm.R) { vm.err = errOf(r); return; }
                ToastService.error('The figures did not change', (r && r.message) || 'They could not be added up just now. The last ones are still showing.');
                if (ToastService.handledInline) { ToastService.handledInline(); }
                return;
            }
            vm.R = r;
            vm.first = false;
            vm.err = null;
            if (r.club && r.club.title) { vm.clubTitle = r.club.title; McClub.setTitle(vm.club, r.club.title); }
            if (r.period && r.period.key === 'custom') { vm.custom = { from: r.period.from, to: r.period.to }; }
            vm.dateOpts = { allowPast: true, dimPast: false, max: today(), min: (r.club && r.club.start) || undefined };   // E46: past days are what you pick
            build();
            grow();
        });
    }
    function errOf(r) {
        var code = r && r.error;
        if (code === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: (r && r.message) || 'Club statistics are for Accounting staff, admins and super admins, and for Ops staff (hours only).' }; }
        if (code === 'NOT_A_MEMBER' || code === 'NOT_FOUND') { return { icon: 'fa-building', title: 'Not one of your clubs', text: (r && r.message) || 'Choose one of your clubs in the switcher at the top.' }; }
        if (code === 'VALIDATION_ERROR') { return { retry: true, title: 'Those dates can’t be shown', text: (r && r.message) || 'Pick other dates.', dates: true }; }
        return { retry: true, title: 'The statistics did not load', text: 'Nothing is wrong with your club’s records: the figures could not be fetched just now.' };
    }
    vm.retry = function () {
        if (vm.err && vm.err.dates) { vm.sel.period = 'last_30'; syncUrl(); }
        vm.err = null; vm.first = true; load();
    };
    vm.back = function () { $state.go('dashboard.manage_club'); };

    /* the aircraft's colours (the scheduler's), when the fleet read answers; the statistics read's own colour otherwise */
    McFleet.list(vm.club).then(function (rows) {
        var m = {};
        (rows || []).forEach(function (a) { m[+a.id] = { c: a.c, model: a.model }; });
        vm.fleetC = m;
        if (vm.R) { build(); }
    });

    /* ═════════════ the scope strip ═════════════ */
    /* the menus' rows are worked out when a menu opens (never a function in an ng-repeat) */
    vm.mRows = { period: [], cmp: [], basis: [] };
    vm.toggleMenu = function (k) {
        vm.menu = vm.menu === k ? null : (k || null);
        vm.customOpen = vm.menu === 'period' && vm.sel.period === 'custom';
        if (vm.menu) { vm.mRows = { period: periodRows(), cmp: cmpRows(), basis: basisRows() }; }
    };
    vm.closeMenu = function () { vm.menu = null; vm.customOpen = false; };
    function periodRows() {
        return W.PRESETS.map(function (x) { return { k: x[0], t: x[1], s: x[0] === 'custom' ? 'Pick the first and the last day' : periodOf(x[0]).span }; });
    }
    vm.setPeriod = function (k) {
        if (k === 'custom') {
            if (!vm.customOpen) {
                if (!vm.custom.from || !vm.custom.to) { var p = vm.R ? vm.R.period : selPeriod(); vm.custom = { from: p.from, to: p.to }; }
                vm.customOpen = true;
                return;
            }
            if (!vm.custom.from || !vm.custom.to) { return; }
        }
        vm.sel.period = k;
        rescope();
    };
    vm.nudge = function (which, days) {
        var d = addDays(vm.custom[which] || today(), days), T = today(), start = vm.R && vm.R.club && vm.R.club.start;
        if (d > T) { d = T; }
        if (start && d < start) { d = start; }
        vm.custom[which] = d;
        if (vm.custom.from && vm.custom.to && vm.custom.from > vm.custom.to) { vm.custom[which === 'from' ? 'to' : 'from'] = d; }
    };
    vm.customDays = function () { return vm.custom.from && vm.custom.to ? Math.abs(diff(vm.custom.from, vm.custom.to)) + 1 : 0; };
    vm.customSpan = function () { if (!vm.custom.from || !vm.custom.to) { return ''; } var a = vm.custom.from <= vm.custom.to ? vm.custom.from : vm.custom.to, b = a === vm.custom.from ? vm.custom.to : vm.custom.from; return span(a, b); };
    vm.dateOpts = { allowPast: true, dimPast: false, max: today() };
    function cmpRows() {
        var p = selPeriod(), start = vm.R && vm.R.club && vm.R.club.start;
        return ['prev', 'year'].map(function (m) {
            var c = compareOf(p, m), no = start && c.from < start;
            return { k: m, t: m === 'prev' ? cap(c.label) : 'The same dates a year earlier', s: no ? 'Nothing recorded that far back' : c.span, warn: !!no };
        }).concat([{ k: 'none', t: 'Nothing', s: 'Just this period, no arrows' }]);
    }
    vm.setCmp = function (k) { vm.sel.cmp = k; rescope(); };
    function basisRows() { return W.CLOCKS.map(function (k) { return { k: k, t: W.BASIS[k][0], s: W.BASIS[k][1] }; }); }
    vm.setBasis = function (k) { vm.sel.clock = k; rescope(); };
    function rescope() {
        vm.menu = null; vm.customOpen = false;
        syncUrl();
        load();
    }
    /* the picks' words (what is chosen, at once) */
    vm.pickPeriod = function () { var p = selPeriod(); return { nm: p.label, sub: p.span }; };
    vm.pickCmp = function () {
        if (vm.sel.cmp === 'none') { return { nm: 'Nothing', sub: 'Just this period' }; }
        var why = vm.R && vm.R.compare_why && vm.R.query && vm.R.query.compare === vm.sel.cmp && !vm.busy;
        if (why) { return { nm: 'Nothing to compare with yet', sub: vm.R.compare_why }; }
        var c = compareOf(selPeriod(), vm.sel.cmp);
        return { nm: vm.sel.cmp === 'year' ? 'The same dates a year earlier' : cap(c.label), sub: c.span };
    };
    vm.pickBasis = function () { return { nm: W.BASIS[vm.sel.clock][0], sub: W.BASIS[vm.sel.clock][3] }; };

    /* ═════════════ the tabs ═════════════ */
    vm.go = function (t) {
        if (TAB_KEYS.indexOf(t) < 0) { return; }
        vm.tab = t; vm.row = null; vm.D = null; vm.menu = null;
        syncUrl(); grow();
        $window.scrollTo(0, 0);
    };
    vm.setAngle = function (a) { vm.angle = a; vm.row = null; vm.D = null; vm.memN = 10; syncUrl(); grow(); };
    vm.setAcGroup = function (g) { vm.acGroup = g; vm.row = null; vm.D = null; build(); grow(); };
    vm.setMetric = function (m) { vm.metric = m; build(); grow(); };
    vm.setTbl = function (k, v) { vm.tbl[k] = v === 'table'; build(); };
    vm.setMemSort = function (s) { vm.memSort = s; vm.row = null; vm.D = null; vm.memN = 10; build(); grow(); };
    vm.showMoreMembers = function () { vm.memN += 10; build(); };
    vm.toggleRow = function (key) { vm.row = vm.row === key ? null : key; vm.D = vm.row ? detailOf(vm.row) : null; };
    /* "Worth a look" and "Choose what to look at": a page, then a row or an angle */
    vm.look = function (v) {
        var p = String(v || '').split('|'), page = p[0], arg = p[1] || '';
        if (TAB_KEYS.indexOf(page) < 0) { return; }
        vm.tab = page; vm.menu = null;
        if (page === 'more') {
            vm.angle = ANGLE_KEYS.indexOf(arg) > -1 ? arg : 'members';
            if (arg === 'spend') { vm.memSort = vm.V && vm.V.money ? 'spend' : 'hours'; }
            vm.row = null; vm.D = null; vm.memN = 10;
            if (vm.R) { build(); }
            if (arg === 'less') { scrollToId('stt-less', 'start'); } else { $window.scrollTo(0, 0); }
        } else if (arg) {
            if (arg.indexOf('ac:') === 0 && vm.acGroup !== 'each') { vm.acGroup = 'each'; if (vm.R) { build(); } }
            vm.row = arg; vm.D = detailOf(arg);
            if (!vm.D) { vm.row = null; }
            scrollToId(idOf(arg));
        } else {
            vm.row = null; vm.D = null;
            $window.scrollTo(0, 0);
        }
        syncUrl(); grow();
    };
    vm.lookOf = function (l) { return l.k === 'flying_less' ? 'more|less' : l.page + '|' + (l.row || l.angle || ''); };

    /* ═════════════ links out (the other v2 pages, same days where they take them) ═════════════ */
    /* vm.canGo(state): may this person open that page? A Manage Club v2 page says who opens it (data.mcArea + data.mcOpen, the
       guard's rule in app.js), judged here for THIS club with McRoles — Accounting staff hold Accounting only, so the Ops pages
       (Aircraft, Members, Instructors, Flights) are not drawn for them. Any other page (not dashboard.v2.mc_*) is always drawn. */
    vm.canGo = function (name) {
        if (!/^dashboard\.v2\.mc_/.test(String(name || ''))) { return true; }
        var st = $state.get(name);
        if (!st) { return false; }
        var d = st.data || {}, need = [d.mcArea || 'admin'].concat(angular.isArray(d.mcOpen) ? d.mcOpen : []);
        return need.some(function (a) { return McRoles.can(a, vm.club); });
    };
    vm.openAircraft = function (id) { $state.go('dashboard.v2.mc_aircraft', { plane_id: id }); };
    vm.openInstructor = function (id, tab) { $state.go('dashboard.v2.mc_instructor', { user_id: id, tab: tab || null }); };
    vm.openMember = function (name) { $state.go('dashboard.v2.mc_members', { q: name || null }); };
    vm.openHours = function () { $state.go('dashboard.v2.mc_settings_hours'); };
    vm.openInvoices = function () { var r = vm.R; $state.go('dashboard.v2.mc_invoices', r ? { period: 'custom', from: r.period.from, to: r.period.to } : {}); };
    vm.openAccounts = function () { $state.go('dashboard.v2.mc_accounting'); };
    vm.openVouchers = function () { $state.go('dashboard.v2.mc_vouchers', { tab: vm.V && vm.V.money ? 'sales' : null }); };
    vm.tileLink = function (t) { if (t.go === 'hours') { vm.openHours(); } };

    /* ═════════════ Needs you ═════════════ */
    vm.needGo = function (item) {
        var n = item.row || {};
        if (n.act === 'behind' && n.key) { vm.behind(n.key); return; }
        if (n.act === 'bill' && n.visit) { vm.billAsk(n.visit, n.plane_id); }
    };

    /* ═════════════ the change against the comparison ═════════════ */
    function delta(a, b, o) {
        o = o || {};
        var C = vm.V && vm.V.C;
        if (!C || b === null || b === undefined) { return null; }
        a = +a || 0; b = +b || 0;
        if (!b) { return a ? { cls: '', txt: 'none ' + (C.mode === 'year' ? 'a year earlier' : 'before'), title: 'Nothing in ' + C.label + ' (' + C.span + ')' } : null; }
        /* Q77: flights and hours compare all with all (claimed or not, on both sides), and say so (o.all) */
        var allW = o.all ? ', all flights' : '', allT = o.all ? ': all flights with all flights, claimed or not' : '';
        if (b < 0 || a < 0) { return signed(a, b, o.up, o.vs ? C.short + allW : '', 'Against ' + C.label + ' (' + C.span + ')' + allT); }
        var p = (a - b) / Math.abs(b) * 100, flat = Math.abs(p) < 0.5, good = o.up === null ? null : (p > 0) === (o.up !== false);
        return { cls: flat || good === null ? '' : good ? 'stt-d--good' : 'stt-d--bad', ic: flat ? 'fa-equals' : p > 0 ? 'fa-arrow-up' : 'fa-arrow-down',
            txt: flat ? 'the same' : p >= 200 ? Math.round(a / b) + ' times' : Math.round(Math.abs(p)) + '%',
            vs: o.vs ? (flat ? ' as ' : ' on ') + C.short + allW : '', title: 'Against ' + C.label + ' (' + C.span + ')' + allT };
    }
    /* a figure below zero on either side (credit notes can make a period's income negative): a share of it means nothing, so the
       arrow says up or down only — still never colour alone */
    function signed(a, b, up, vs, title) {
        var same = Math.abs(a - b) < 0.005, rise = a > b, good = up === null ? null : rise === (up !== false);
        return { cls: same || good === null ? '' : good ? 'stt-d--good' : 'stt-d--bad', ic: same ? 'fa-equals' : rise ? 'fa-arrow-up' : 'fa-arrow-down',
            txt: same ? 'the same' : rise ? 'up' : 'down', vs: vs ? (same ? ' as ' : ' on ') + vs : '', title: title };
    }
    /* against a named period (the Money page shows both, whatever "Compared with" says) */
    function chg(a, b) {
        if (b === null || b === undefined) { return null; }
        a = +a || 0; b = +b || 0;
        if (!b) { return a ? { cls: '', txt: 'none then' } : null; }
        if (b < 0 || a < 0) { return signed(a, b, true, '', ''); }
        var p = (a - b) / Math.abs(b) * 100, flat = Math.abs(p) < 0.5;
        return { cls: flat ? '' : p > 0 ? 'stt-d--good' : 'stt-d--bad', ic: flat ? 'fa-equals' : p > 0 ? 'fa-arrow-up' : 'fa-arrow-down',
            txt: flat ? 'the same' : p >= 200 ? Math.round(a / b) + ' times' : Math.round(Math.abs(p)) + '%' };
    }

    /* ═════════════ what the page draws (built once per answer, and again when a view switch changes) ═════════════ */
    function person(id) { var p = vm.R && vm.R.people && vm.R.people[String(id)]; return p || { name: 'Someone', first: 'Someone' }; }
    function plane(id) {
        var p = (vm.R && vm.R.planes && vm.R.planes[String(id)]) || {}, f = vm.fleetC[+id] || {};
        return { id: +id, reg: p.reg || '', type: p.type || '', type_name: p.type_name || p.type || '', c: f.c || p.colour || '', model: f.model || p.type_name || '' };
    }
    function chip(id) { var a = plane(id); return { reg: a.reg, type: a.type, c: a.c, model: a.model }; }
    function avOf(i) { var p = person(i.user_id); return { code: i.code || initials(p.name), colour: i.colour || 'var(--ta-zone, var(--ta-brand-2))', name: p.name }; }
    function initials(n) { return String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); }
    function kindParts(src, cmpKinds, keyOf) {
        var tot = 0;
        W.KINDS.forEach(function (x) { tot += +(src[x.k] || 0); });
        return W.KINDS.filter(function (x) { return (x.k !== 'unclaimed' && x.k !== 'maint') || (src[x.k] || 0) > 0; }).map(function (x) {
            var v = +(src[x.k] || 0);
            return { k: x.k === 'maint' ? 'mflt' : x.k, t: x.t, v: v, w: (v / (tot || 1) * 1000).toFixed(0), show: hm(v), share: tot ? pct(v / tot) : '',
                title: x.t + ' · ' + hm(v) + ' · ' + pct(v / (tot || 1)), key: keyOf ? keyOf(x.k) : 'kind:' + x.k,
                // E39 (owner, 22 Nov 2026): fewer flights "not claimed yet" is better (green), more is worse (red), the same neutral
                d: cmpKinds ? delta(v, cmpKinds[x.k] || 0, x.k === 'unclaimed' ? { up: false } : undefined) : null };
        });
    }
    function srcParts(src, cmpSrc) {
        var tot = 0;
        W.SOURCES.forEach(function (s) { tot += +(src[s.k] || 0); });
        return W.SOURCES.map(function (s) {
            var v = +(src[s.k] || 0);
            return { k: s.k, t: s.t, v: v, w: (v / (tot || 1) * 1000).toFixed(0), show: m0(v), share: tot ? pct(v / tot) : '',
                title: s.t + ' · ' + m0(v) + ' · ' + pct(v / (tot || 1)), key: 'src:' + s.k, d: cmpSrc ? delta(v, cmpSrc[s.k] || 0) : null };
        });
    }
    function bar3(flown, maint, free) {
        var tot = flown + maint + free || 1;
        return [{ k: 'flown', t: 'Flown', v: flown }, { k: 'maint', t: 'In maintenance', v: maint }, { k: 'idle', t: 'Free', v: free }].map(function (p) {
            p.w = (p.v / tot * 1000).toFixed(0); p.title = p.t + ' · ' + hm(p.v) + ' · ' + pct(p.v / tot); return p;
        });
    }
    /* Q77 (owner, 21 Nov 2026): flights and hours are counted claimed or not, and wherever they are a headline the part not
       claimed yet is shown apart. The server sends claimed / unclaimed {n, mins} on every window, aircraft, type and column
       (they add up to the total); null = an answer without them (nothing is said, nothing is guessed). */
    function splitOf(x) {
        var c = x && x.claimed, u = x && x.unclaimed;
        if (!c || !u || c.n === undefined || u.n === undefined) { return null; }
        return { cn: +c.n || 0, cm: +c.mins || 0, un: +u.n || 0, um: +u.mins || 0 };
    }
    /* the two parts of a split bar: claimed solid (the flown colour), not claimed yet hatched (the page's own unclaimed hatch) */
    function splitParts(S, unit) {
        var hours = unit !== 'flights', c = hours ? S.cm : S.cn, u = hours ? S.um : S.un, tot = c + u || 1;
        var show = function (v) { return hours ? hm(v) : num(v); };
        return [{ k: 'flown', t: 'Claimed', v: c, w: (c / tot * 1000).toFixed(0), words: show(c) + ' claimed', title: 'Claimed · ' + show(c) },
            { k: 'unclaimed', t: 'Not claimed yet', v: u, w: (u / tot * 1000).toFixed(0), words: show(u) + ' not claimed yet', title: 'Not claimed yet · ' + show(u) }];
    }
    function splitWords(S) { return plural(S.cn, 'claimed', 'claimed') + ' (' + hm(S.cm) + '), ' + num(S.un) + ' not claimed yet (' + hm(S.um) + ')'; }
    vm.splitWords = splitWords;
    function niceMax(v) {
        var steps = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 250000, 500000, 1000000], i;
        for (i = 0; i < steps.length; i++) { if (v / steps[i] <= 4) { return { step: steps[i], n: Math.max(1, Math.ceil(v / steps[i])) }; } }
        return { step: 1000000, n: Math.ceil(v / 1000000) };
    }

    function build() {
        var r = vm.R; if (!r || !r.now) { return; }
        var N = r.now, money = !!(r.can && r.can.money), costs = !!(r.can && r.can.costs);
        var V = vm.V = {
            money: money, costs: costs, bill: !!(r.can && r.can.bill), canExport: !(r.can && r.can.export === false),
            P: r.period, C: r.compare_why ? null : r.compare, why: r.compare_why || null, thin: !!r.thin, club: r.club || {}, N: N, B: r.cmp || null
        };
        if (!money && vm.metric === 'income') { vm.metric = 'hours'; }
        if (!money && vm.memSort === 'spend') { vm.memSort = 'hours'; }
        V.basis = W.BASIS[(r.query && r.query.clock) || vm.sel.clock] || W.BASIS.brakes;
        V.sub = (vm.clubTitle || 'The club') + ' in figures: the aircraft, the instructors, the money';
        V.needs = (r.needs || []).map(function (n) { return { tone: n.tone, icon: n.icon, t: n.t, s: n.s, go: n.go, row: n }; });
        V.needsOk = 'Nothing waiting: every flight in these days is claimed' + (costs ? ' and every maintenance bill is in' : '');
        V.roleNote = !money ? 'hours' : !costs ? 'income' : null;
        V.fleetUse = N.used || null;
        /* Q77: the split of this period and of the comparison (total is always compared with total) */
        V.S = splitOf(N);
        V.split = !!(V.S && V.S.un > 0);
        V.BS = V.C ? splitOf(V.B) : null;
        V.splitAny = V.split || !!(V.BS && V.BS.un > 0);
        V.splitLine = V.split ? num(V.S.cn) + ' claimed for ' + hm(V.S.cm) + ', ' + num(V.S.un) + ' not claimed yet for ' + hm(V.S.um) : '';
        buildGlance(V, N);
        buildAircraft(V, N);
        buildInstructors(V, N);
        if (money) { buildMoney(V, N); }
        buildMore(V, N);
        buildExports(V, N);
        if (vm.row) { vm.D = detailOf(vm.row); if (!vm.D) { vm.row = null; } }
        if (vm.dlg && vm.dlg.k === 'bill') { refreshBill(); }
    }

    /* ───── At a glance ───── */
    function buildGlance(V, N) {
        var B = V.B, money = V.money, use = N.used, flew = N.members_flew || 0;
        var due = money && N.money ? (+N.money.due_total || 0) : 0;
        /* Q77: hours and flights say how many are not claimed yet (a bar + words under the figure); the arrows compare all with all */
        var S = V.S, sp = V.split, all = V.splitAny, none = S && N.flights && !sp ? ' All of them are claimed.' : '';
        V.kpis = [
            { icon: 'fa-clock', k: 'Hours flown', v: hm(N.mins), key: 'all', d: delta(N.mins, B && B.mins, { vs: true, all: all }), dLine: true,
                split: sp ? splitParts(S, 'hours') : null, splitLabel: 'Hours flown, claimed and not claimed yet',
                s: V.basis[0] + ', on ' + plural(N.flights, 'flight') + '.' + (sp ? ' Every flight counts, claimed or not.' : none) },
            money ? { icon: 'fa-coins', k: 'Income', v: m0(N.income), key: 'income', d: delta(N.income, B && B.income, { vs: true }), dLine: true,
                s: 'Invoiced in these days, VAT left out. ' + (due > 1 ? m0(due) + ' of it is still to come in.' : 'All of it has come in.')
                    + (sp ? ' The ' + plural(S.un, 'flight') + ' not claimed yet ' + (S.un === 1 ? 'has' : 'have') + ' no invoice yet.' : '') }
                : { icon: 'fa-plane-departure', k: 'Flights', v: num(N.flights), key: 'all', d: delta(N.flights, B && B.flights, { vs: true, all: all }), dLine: true,
                    split: sp ? splitParts(S, 'flights') : null, splitLabel: 'Flights, claimed and not claimed yet',
                    s: plural(N.landings, 'landing') + '. A flight is one book-out and book-in, or one tracker flight.' + none },
            use ? { icon: 'fa-tachometer-alt', k: 'Aircraft in use', v: pct(use.used), key: 'used', d: delta(use.used, B && B.used ? B.used.used : null, { vs: true }), dLine: true,
                s: 'Of the ' + hm(use.avail) + ' the club was open and the aircraft were not in maintenance.' + (sp ? ' Every flight counts, claimed or not.' : '') }
                : { icon: 'fa-tachometer-alt', k: 'Aircraft in use', v: 'Not worked out yet', words: true, quiet: true, s: 'It needs the club’s opening hours.', link: vm.canGo('dashboard.v2.mc_settings_hours') ? 'Set them' : null, go: 'hours' },
            { icon: 'fa-users', k: 'Members who flew', v: num(flew), of: V.club.members != null ? 'of ' + num(V.club.members) : '', key: 'flew', d: delta(flew, B && B.members_flew, { vs: true }), dLine: true,
                s: 'Members with at least one flight as pilot or student.' + (sp ? ' A flight not claimed yet counts for nobody.' : '') }
        ];
        V.metric = money ? vm.metric : 'hours';
        V.chart = V.thin ? null : chartOf(V, V.metric);
        V.looks = (vm.R.looks || []).map(function (l) { return { ic: l.icon || 'fa-binoculars', t: l.t, s: l.s, v: vm.lookOf(l) }; });
        V.kinds = kindParts(N.kinds || {}, null);
        V.kindLegs = kindParts(N.kinds || {}, B && B.kinds);
        V.kindCols = (N.kinds && ((N.kinds.unclaimed || 0) > 0 || (N.kinds.maint || 0) > 0)) ? '' : '4';
        if (money) { V.src = srcParts(N.src || {}, null); V.srcLegs = srcParts(N.src || {}, B && B.src); }
        V.asks = asksOf(V, N);
    }
    function chartOf(V, metric) {
        var ser = vm.R.series || { by: 'day', list: [] }, list = ser.list || [], money = metric === 'income';
        var val = function (b) { return money ? (+b.income || 0) : (+b.mins || 0) / 60; };
        var show = function (v) { return money ? m0(v) : hm(v * 60); };
        var hasWas = list.some(function (b) { return b.was; });
        var was = hasWas ? list.map(function (b) { return b.was ? (money ? (+b.was.income || 0) : (+b.was.mins || 0) / 60) : null; }) : null;
        var max = Math.max.apply(null, list.map(val).concat((was || []).filter(function (x) { return x !== null; })).concat([0]));
        var nm = niceMax(max || 1), top = nm.step * nm.n, i, ticks = [], grid = [];
        for (i = 0; i <= nm.n; i++) {
            var y = (i / nm.n * 100).toFixed(1), v = i * nm.step;
            ticks.push({ y: y, t: i === 0 ? '0' : money ? (top >= 10000 ? sym() + (v / 1000) + 'K' : sym() + v.toLocaleString('en-GB')) : String(v) });
            if (i) { grid.push(y); }
        }
        var every = list.length <= 14 ? 1 : Math.ceil(list.length / (vm.phone ? 5 : 9));
        var by = ser.by, unit = by === 'day' ? 'day by day' : by === 'week' ? 'week by week' : 'month by month';
        function title(b) {
            if (by === 'day') { return fDay(b.from); }
            if (by === 'week') { return b.from === b.to ? fD(b.from) : fD(b.from) + ' to ' + fD(b.to); }
            var d = pd(b.from); return W.MON[d.getMonth()] + ' ' + d.getFullYear() + (b.part ? ' (part)' : '');
        }
        function xOf(b) { var d = pd(b.from); return by === 'month' ? W.MON[d.getMonth()] : every > 1 || by === 'week' ? fD(b.from) : String(d.getDate()); }
        var cols = list.map(function (b, k) {
            var v = val(b), side = k < list.length * 0.22 ? 'stt-tip--l' : k > list.length * 0.78 ? 'stt-tip--r' : '';
            return { h: (v / top * 100).toFixed(1), zero: !v, part: !!b.part, i: k, key: 'bucket:' + b.from + ':' + b.to, side: side,
                tipV: show(v), tipT: title(b) + ' · ' + plural(b.n, 'flight'), aria: title(b) + ': ' + show(v) + ', ' + plural(b.n, 'flight'),
                was: was && was[k] !== null ? (was[k] / top * 100).toFixed(1) : null, wasT: was && was[k] !== null ? 'A year earlier: ' + show(was[k]) : '' };
        });
        var xs = list.map(function (b, k) { return { t: k % every === 0 ? xOf(b) : '', we: !!b.weekend && by === 'day' }; });
        /* Q77: an hours column is claimed (solid, from the baseline) + not claimed yet (hatched, on top); the tip, the aria label and
           the table say both. Income is never split: a flight not claimed yet has no invoice. */
        var anyUn = list.some(function (b) { var s = splitOf(b); return s && s.un > 0; }), split = !money && anyUn;
        if (split) {
            cols.forEach(function (c, k) {
                var s = splitOf(list[k]), v = val(list[k]);
                if (!s || !s.un || !v) { return; }
                c.u = Math.min(100, s.um / 60 / v * 100).toFixed(1);
                c.tipU = plural(s.cn, 'claimed', 'claimed') + ' (' + hm(s.cm) + ') · ' + num(s.un) + ' not claimed yet (' + hm(s.um) + ')';
                c.aria += ': ' + c.tipU;
            });
        }
        var rows = list.map(function (b, k) {
            var s = splitOf(b) || { cn: b.n, cm: b.mins, un: 0, um: 0 };
            return { t: title(b), n: b.n, h: hm(b.mins), cn: num(s.cn), un: num(s.un), ch: hm(s.cm), uh: hm(s.um), inc: money || V.money ? m0(b.income) : '', was: was ? (was[k] === null ? '' : show(was[k])) : null };
        });
        var S = V.S || { cn: 0, cm: 0, un: 0, um: 0 };
        return { unit: unit, by: by, ticks: ticks, grid: grid, cols: cols, xs: xs, rows: rows, was: !!was, parts: list.some(function (b) { return b.part; }),
            split: split, tsplit: anyUn, tot: { cn: num(S.cn), un: num(S.un), ch: hm(S.cm), uh: hm(S.um) },
            colT: by === 'day' ? 'Day' : by === 'week' ? 'Week' : 'Month', wasT: (money ? 'Income' : 'Hours') + ' a year earlier' + (anyUn && !money ? ', all flights' : ''),
            label: (money ? 'Income' : 'Hours flown') + ', ' + unit, partWord: by === 'week' ? 'week' : 'month' };
    }
    function asksOf(V, N) {
        var acs = (N.aircraft || []).slice().sort(function (p, q) { return q.mins - p.mins; });
        var low = acs.filter(function (a) { return a.used !== null && a.used !== undefined; }).sort(function (p, q) { return p.used - q.used; })[0];
        var ins = (N.instructors || []).filter(function (i) { return i.diary !== null && i.diary !== undefined; }).sort(function (p, q) { return q.diary - p.diary; });
        var top = acs.filter(function (a) { return a.mins > 0; })[0], less = N.less || [], cx = N.cx || { n: 0, by: {} }, heat = N.heat || {}, bz = (heat.top || [])[0];
        var inc = N.income || 0, src = N.src || {};
        var asks = [
            ['aircraft|', 'fa-plane', 'Is each aircraft earning its keep?', top ? top.reg + ' flew most (' + hm(top.mins) + ').' + (low ? ' ' + low.reg + ' was used ' + pct(low.used) + ' of the time.' : '') : 'No flights yet.'],
            ['instructors|', 'fa-chalkboard-teacher', 'Is each instructor busy?', ins.length ? person(ins[0].user_id).first + '’s diary was ' + pct(Math.min(1, ins[0].diary)) + ' booked' + (ins.length > 1 ? '; ' + person(ins[ins.length - 1].user_id).first + '’s ' + pct(Math.min(1, ins[ins.length - 1].diary)) + '.' : '.') : 'Hours taught are there. Diaries need the instructors’ availability.'],
            ['money|', 'fa-coins', 'Where does the money come from?', V.money ? 'Aircraft hire is ' + pct(inc ? (src.hire || 0) / inc : 0) + ' of it; memberships ' + pct(inc ? (src.member || 0) / inc : 0) + '.' : null],
            ['more|members', 'fa-user-friends', 'Who is flying, and who has stopped?', num(N.members_flew) + ' members flew.' + (less.length ? ' ' + plural(less.length, 'regular') + ' flew far less than before.' : ' Nobody has dropped away.')],
            ['more|busy', 'fa-calendar-week', 'When is the club busiest?', bz && bz[2] && !V.thin ? W.DAYS[bz[0]] + ', ' + p2(bz[1]) + ':00 to ' + p2(bz[1] + 1) + ':00.' : 'Not enough flying to say.'],
            ['more|cancel', 'fa-calendar-times', 'Why were bookings cancelled?', cx.n ? num(cx.n) + ' of ' + num(cx.booked) + ' bookings (' + pct(cx.booked ? cx.n / cx.booked : 0) + ')' + ((cx.by || {}).weather ? ', ' + cx.by.weather + ' for weather.' : '.') : 'None were.'],
            ['more|courses', 'fa-graduation-cap', 'Which courses are flying?', hm((N.kinds.dual || 0) + (N.kinds.solo || 0)) + ' of lessons and supervised solos.'],
            ['more|tiers', 'fa-id-card', 'Which memberships do the flying?', 'Members who flew, and hours, for each membership type.'],
            ['more|vouchers', 'fa-star', 'Are vouchers being flown?', num((N.vouchers || {}).sold || 0) + ' sold, ' + num((N.vouchers || {}).flown || 0) + ' flown in these days.']
        ];
        return asks.map(function (a, i) { return { v: a[0], ic: a[3] === null ? 'fa-lock' : a[1], q: a[2], a: a[3] === null ? 'For Accounting staff, admins and super admins.' : a[3], lock: a[3] === null, i: i }; });
    }

    /* ───── Aircraft ───── */
    function buildAircraft(V, N) {
        var isType = vm.acGroup === 'type', money = V.money, costs = V.costs;
        var src = isType ? (N.types || []) : (N.aircraft || []);
        var list = src.slice().sort(function (p, q) { return q.mins - p.mins; });
        var mx = Math.max.apply(null, list.map(function (r) { return r.mins; }).concat([1]));
        V.acType = isType;
        V.acCols = costs ? '158px minmax(96px, 0.8fr) minmax(170px, 1.3fr) 84px 76px 84px 92px 18px' : money ? '158px minmax(110px, 0.9fr) minmax(190px, 1.4fr) 92px 84px 70px 18px' : '158px minmax(120px, 1fr) minmax(190px, 1.4fr) 70px 80px 76px 18px';
        V.acSp = costs ? 3 : 2;
        V.acRows = list.map(function (a) {
            var key = isType ? 'type:' + a.type : 'ac:' + a.plane_id, used = a.used === null || a.used === undefined ? null : +a.used;
            var inc = a.income || {}, c = a.costs || {}, noBill = +(c.no_bill || 0), S = splitOf(a), un = !!(S && S.un > 0);
            return {
                key: key, id: idOf(key), type: isType, a: a,
                ac: isType ? null : chip(a.plane_id),
                tname: isType ? (a.type_name || a.type) : '', regs: isType ? (a.plane_ids || []).map(function (id) { return plane(id).reg; }).filter(Boolean).join(' · ') : '',
                hrs: hm(a.mins), w: w100(a.mins, mx),
                /* Q77: the hours bar is claimed (solid) + not claimed yet (hatched), and the hidden part is said in words */
                un: un ? hm(S.um) + ' not claimed yet' : '', unN: un ? num(S.un) + ' not claimed yet' : '',
                wc: un ? w100(S.cm, mx) : null, wu: un ? w100(S.um, mx) : null,
                used: used === null ? null : { parts: bar3(+a.mins || 0, +a.down_mins || 0, Math.max(0, (+a.avail_mins || 0) - (+a.mins || 0))), pct: pct(used) + ' used',
                    line: (+a.days_down || 0) ? plural(a.days_down, 'day') + ' in maintenance' : 'no maintenance' },
                /* income an hour: on claimed hours (the server's per_hour, Q77); none claimed = nothing to divide by */
                inc: m0(inc.total), perHour: inc.per_hour !== null && inc.per_hour !== undefined && (S ? S.cm : a.mins) ? m0(inc.per_hour) : '—',
                cost: (+c.total || 0) ? m0(c.total) : '—', noBill: noBill, made: m0(c.made), neg: (+c.made || 0) < 0,
                n: num(a.n), ldg: num(a.landings), pilots: isType ? '' : num(a.pilots_n)
            };
        });
        var tot = { n: N.flights, mins: N.mins, ldg: N.landings, inc: 0, cost: 0, made: 0, noBill: 0 };
        (N.aircraft || []).forEach(function (a) { var inc = a.income || {}, c = a.costs || {}; tot.inc += +inc.total || 0; tot.cost += +c.total || 0; tot.made += +c.made || 0; tot.noBill += +c.no_bill || 0; });
        var use = N.used, FS = V.S, claimedMins = FS ? FS.cm : N.mins;
        V.acTotal = { hrs: hm(N.mins), used: use ? pct(use.used) + ' used' : '—', usedLine: use ? 'of ' + hm(use.avail) + ' it could have flown' : '', inc: m0(tot.inc),
            perHour: claimedMins ? m0(tot.inc / (claimedMins / 60)) : '—', cost: tot.cost ? m0(tot.cost) : '—', noBill: tot.noBill, made: m0(tot.made), neg: tot.made < 0,
            n: num(N.flights), ldg: num(N.landings), pilots: num(N.members_flew),
            un: V.split ? hm(FS.um) + ' not claimed yet' : '', unN: V.split ? num(FS.un) + ' not claimed yet' : '' };
        V.acSplit = V.split;
        V.acCount = isType ? plural(list.length, 'type') : plural(list.length, 'aircraft', 'aircraft');
    }
    function visitsFor(planeIds) {
        var out = [];
        (vm.R.now.aircraft || []).forEach(function (a) {
            if (planeIds.indexOf(+a.plane_id) < 0) { return; }
            (a.visits || []).forEach(function (v) { out.push({ v: v, a: a }); });
        });
        return out;
    }
    function visitSpan(v) { return (v.from === v.to ? fD(v.from) : fD(v.from) + ' to ' + fD(v.to)); }
    function acDetail(row) {
        var a = row.a, isType = row.type, V = vm.V, N = vm.R.now, money = V.money, costs = V.costs;
        var ids = isType ? (a.plane_ids || []).map(Number) : [+a.plane_id];
        var vis = visitsFor(ids), down = vis.filter(function (x) { return x.v.offline; });
        var D = { kind: 'ac', type: isType, key: row.key, a: a, ac: row.ac, name: isType ? (a.type_name || a.type) : row.ac.reg, n: +a.n || 0 };
        var AS = splitOf(a), aun = !!(AS && AS.un > 0);   // Q77
        D.usedNull = a.used === null || a.used === undefined;
        if (!D.usedNull) {
            D.time = [
                { t: 'The club was open', v: hm(a.open_mins), lines: [plural(a.days, 'day') + ' of opening hours' + (isType ? ', for ' + plural(ids.length, 'aircraft', 'aircraft') : '')] },
                { t: 'In maintenance', v: (+a.down_mins || 0) ? '−' + hm(a.down_mins) : 'None', lines: down.map(function (x) { return (isType ? x.a.reg + ' · ' : '') + x.v.what + ', ' + visitSpan(x.v); }) },
                { t: 'It could have flown', v: hm(a.avail_mins), lines: [] },
                { t: 'It flew', v: hm(a.mins), lines: [plural(a.n, 'flight') + ' · ' + plural(a.landings, 'landing')].concat(aun ? [splitWords(AS) + ': every flight counts here, claimed or not'] : []) },
                { t: 'Used', v: pct(a.used), lines: ['Flown ÷ could have flown'], sum: true }
            ];
        }
        D.kinds = kindParts(a.kinds || {}, null);
        D.kindRanks = D.kinds.filter(function (p) { return p.v > 0; }).map(function (p) { return { sw: p.k, t: p.t, s: p.show, w: w100(p.v, Math.max.apply(null, D.kinds.map(function (x) { return x.v; }))), k: p.k }; });
        if (!isType) {
            var pmx = Math.max.apply(null, (a.pilots || []).map(function (p) { return p.mins; }).concat([1]));
            D.pilotsN = +a.pilots_n || 0;
            D.pilots = (a.pilots || []).slice(0, 5).map(function (p) { return { t: person(p.user_id).name, s: hm(p.mins), small: plural(p.n, 'flight') + (money && p.spend !== undefined ? ' · ' + m0(p.spend) : ''), w: w100(p.mins, pmx) }; });
            D.pilotsMore = Math.max(0, D.pilotsN - D.pilots.length);
            var imx = Math.max.apply(null, (a.instructors || []).map(function (i) { return i.mins; }).concat([1]));
            D.instr = (a.instructors || []).slice(0, 4).map(function (i) { var ir = (N.instructors || []).filter(function (x) { return +x.user_id === +i.user_id; })[0] || { user_id: i.user_id }; return { av: avOf(ir), t: person(i.user_id).name, s: hm(i.mins), small: plural(i.n, 'flight'), w: w100(i.mins, imx) }; });
        } else {
            var acs = (N.aircraft || []).filter(function (x) { return ids.indexOf(+x.plane_id) > -1; }).sort(function (p, q) { return q.mins - p.mins; });
            var amx = Math.max.apply(null, acs.map(function (x) { return x.mins; }).concat([1]));
            D.regs = acs.map(function (x) { return { ac: chip(x.plane_id), s: hm(x.mins), small: (x.used === null || x.used === undefined ? plural(x.n, 'flight') : pct(x.used) + ' used') + (money && x.income ? ' · ' + m0(x.income.total) : ''), w: w100(x.mins, amx) }; });
            D.regCount = plural(acs.length, 'aircraft', 'aircraft');
        }
        if (money) {
            var inc = a.income || {}, c = a.costs || {}, fp = vm.R.now.fuel_price;
            D.money = [
                { t: 'Aircraft hire', v: m0(inc.hire), lines: ['The aircraft lines of its flights'] },
                { t: 'Landing fees', v: m0(inc.land), lines: [] },
                { t: 'Voucher flights flown in it', v: m0(inc.voucher), lines: ['At the voucher’s price, on the day it flew'] },
                { t: 'Income', v: m0(inc.total), lines: (inc.per_hour !== null && inc.per_hour !== undefined && (AS ? AS.cm : a.mins) ? [m0(inc.per_hour) + ' for each claimed hour flown'] : [])
                    .concat(aun ? [hm(AS.um) + ' not claimed yet: no invoice yet, so it brings in nothing until it is claimed'] : []), sum: true }
            ];
            if (costs) {
                var fuelL = +c.fuel_l || 0, unpriced = +c.fuel_unpriced_l || 0, price = fp ? (V.club.vat_registered ? fp.net : fp.price) : null;
                var fl = fuelL ? [num(fuelL) + ' litres recorded at book-in × the home price' + (price ? ', ' + m2(price) + ' a litre' + (V.club.vat_registered ? ' without VAT' : '') : '')] : ['No uplift was recorded at book-in'];
                if (unpriced) { fl.push(num(unpriced) + ' litres were bought on days with no home price set: not counted'); }
                D.money.push({ t: 'Fuel', v: fuelL ? '−' + m0(c.fuel) : 'None recorded', lines: fl });
                var billed = vis.filter(function (x) { return x.v.bill && x.v.counted !== false; });
                D.money.push({ t: 'Maintenance bills', v: (+c.no_bill || 0) ? ((+c.bills || 0) ? '−' + m0(c.bills) + ' so far' : 'Not entered') : (+c.bills || 0) ? '−' + m0(c.bills) : 'None',
                    lines: billed.map(function (x) { return (isType ? x.a.reg + ' · ' : '') + x.v.what + ' ' + m0(x.v.bill.net); }) });
                D.money.push({ t: 'What it made', v: m0(c.made), neg: (+c.made || 0) < 0, lines: ['Income − fuel − maintenance bills'], sum: true });
                D.noBill = +c.no_bill || 0;
                D.unbilled = vis.filter(function (x) { return !x.v.bill && x.v.counted !== false; }).map(function (x) { return { visit: x.v.id, plane_id: x.a.plane_id, t: 'Enter the bill for ' + (isType ? x.a.reg + '’s ' : 'the ') + lc1(x.v.what) }; });
                D.billed = vis.filter(function (x) { return x.v.bill; }).map(function (x) { return { visit: x.v.id, plane_id: x.a.plane_id, t: (isType ? x.a.reg + ' · ' : '') + x.v.what + ', ' + visitSpan(x.v) + ': ' + m2(x.v.bill.amount) + (x.v.counted === false ? ' (counted in an earlier period)' : '') }; });
            }
        }
        return D;
    }

    /* ───── Instructors ───── */
    function buildInstructors(V, N) {
        var money = V.money, list = (N.instructors || []).slice().sort(function (p, q) { return (q.dual + q.solo + q.trial) - (p.dual + p.solo + p.trial); });
        V.insCols = money ? '190px 70px minmax(170px, 1.2fr) minmax(150px, 1fr) 70px 80px 84px 18px' : '190px 70px minmax(180px, 1.2fr) minmax(160px, 1fr) 70px 70px 80px 18px';
        var tot = { t: 0, n: 0, cx: 0, inc: 0 };
        V.insRows = list.map(function (i) {
            var taught = (+i.dual || 0) + (+i.solo || 0) + (+i.trial || 0), key = 'ins:' + i.user_id, diary = i.diary === null || i.diary === undefined ? null : Math.min(1, +i.diary), ttot = taught || 1;
            tot.t += taught; tot.n += +i.n || 0; tot.cx += +(i.cancelled && i.cancelled.n) || 0; tot.inc += +i.income || 0;
            var parts = [{ k: 'dual', t: 'Lessons', v: +i.dual || 0 }, { k: 'solo', t: 'Supervised solos', v: +i.solo || 0 }, { k: 'trial', t: 'Voucher flights', v: +i.trial || 0 }].map(function (p) {
                p.w = (p.v / ttot * 1000).toFixed(0); p.title = p.t + ' · ' + hm(p.v) + ' · ' + pct(p.v / ttot); return p;
            });
            return { key: key, id: idOf(key), i: i, av: avOf(i), name: person(i.user_id).name, taught: hm(taught), has: taught > 0, parts: parts,
                dual: hm(i.dual), solo: hm(i.solo), trial: hm(i.trial), diary: diary, diaryW: diary === null ? 0 : (diary * 100).toFixed(1), diaryPct: diary === null ? '' : pct(diary) + ' booked',
                offered: hm(i.offered), students: num(i.students_n), n: num(i.n), cx: num(i.cancelled ? i.cancelled.n : 0), inc: m0(i.income) };
        });
        V.insTotal = { t: hm(tot.t), n: num(tot.n), cx: num(tot.cx), inc: m0(tot.inc) };
        V.insCount = plural(list.length, 'instructor');
    }
    function insDetail(row) {
        var i = row.i, V = vm.V, N = vm.R.now, acs = (i.aircraft || []).slice().sort(function (p, q) { return q.mins - p.mins; }), types = {}, order = [];
        var amx = Math.max.apply(null, acs.map(function (x) { return x.mins; }).concat([1]));
        acs.forEach(function (x) { var t = plane(x.plane_id).type_name || 'Other'; if (!types[t]) { types[t] = { n: 0, mins: 0 }; order.push(t); } types[t].n += +x.n || 0; types[t].mins += +x.mins || 0; });
        var tmx = Math.max.apply(null, order.map(function (t) { return types[t].mins; }).concat([1]));
        var studs = (i.students || []), smx = Math.max.apply(null, studs.map(function (s) { return s.mins; }).concat([1]));
        var cx = i.cancelled || { n: 0, mins: 0, by: {} }, first = person(i.user_id).first;
        var D = { kind: 'ins', key: row.key, i: i, name: row.name, first: first, n: +i.n || 0,
            acs: acs.map(function (x) { return { ac: chip(x.plane_id), s: hm(x.mins), small: plural(x.n, 'flight') + ' · ' + plural(x.landings, 'landing'), w: w100(x.mins, amx) }; }),
            types: order.sort(function (a, b) { return types[b].mins - types[a].mins; }).map(function (t) { return { t: t, s: hm(types[t].mins), small: plural(types[t].n, 'flight'), w: w100(types[t].mins, tmx) }; }),
            studsN: +i.students_n || 0, studs: studs.slice(0, 6).map(function (s) { return { t: person(s.user_id).name, s: hm(s.mins), w: w100(s.mins, smx) }; }) };
        D.studsMore = Math.max(0, D.studsN - D.studs.length);
        if (i.diary !== null && i.diary !== undefined && (+i.offered || 0) > 0) {
            var reasons = Object.keys(cx.by || {}).sort(function (a, b) { return cx.by[b] - cx.by[a]; }).map(function (k) { return cx.by[k] + ' ' + (W.REASONS[k] || k).toLowerCase(); });
            D.diary = [
                { t: 'Time offered', v: hm(i.offered), lines: ['From the availability ' + first + ' gave; holidays left out'] },
                { t: 'Booked', v: hm(i.booked), lines: ['The length of each booking they had in these days, 12 hours at most'] },
                { t: 'Booked, then cancelled', v: hm(cx.mins), lines: [cx.n ? reasons.join(' · ') : 'None'] },
                { t: 'Diary booked', v: pct(Math.min(1, +i.diary)), lines: ['Booked ÷ offered'], sum: true }
            ];
        }
        return D;
    }

    /* ───── Money ───── */
    function buildMoney(V, N) {
        var M = N.money || {}, mc = vm.R.money_cmp || {}, prev = mc.prev || null, year = mc.year || null;
        V.mSum = { v: m0(M.income), lines: plural(M.lines || 0, 'invoice line'),
            prev: prev ? { d: chg(M.income, prev.income), t: 'on ' + prev.short + ' (' + m0(prev.income) + ')' } : null,
            year: year ? { d: chg(M.income, year.income), t: 'on a year earlier (' + m0(year.income) + ')' } : null,
            none: !prev && !year ? 'Nothing to compare with yet: ' + (vm.R.compare_why || 'ToAviate has nothing from before ' + fDY(V.club.start || V.P.from)) + '.' : '' };
        V.mPrevT = prev ? cap(prev.short) : 'The days before';
        var smx = Math.max.apply(null, W.SOURCES.map(function (s) { return +(M.src || {})[s.k] || 0; }).concat([1]));
        V.mRows = W.SOURCES.map(function (s) {
            var v = +(M.src || {})[s.k] || 0;
            return { k: s.k, t: s.t, s: s.s, v: m0(v), w: w100(v, smx), key: 'src:' + s.k,
                prev: prev && prev.src ? { v: m0(prev.src[s.k]), d: chg(v, prev.src[s.k]) } : null, year: year && year.src ? { v: m0(year.src[s.k]), d: chg(v, year.src[s.k]) } : null };
        });
        V.mTotal = { v: m0(M.income), prev: prev ? { v: m0(prev.income), d: chg(M.income, prev.income) } : null, year: year ? { v: m0(year.income), d: chg(M.income, year.income) } : null };
        var paid = M.paid || {}, payT = +M.paid_total || 0, pays = Object.keys(paid).filter(function (k) { return (+paid[k] || 0) > 0; }).sort(function (a, b) { return paid[b] - paid[a]; });
        var pmx = Math.max.apply(null, pays.map(function (k) { return +paid[k]; }).concat([1]));
        V.paid = { total: m0(payT), rows: pays.map(function (k) { return { t: W.PAY[k] || k, s: m0(paid[k]), small: pct(payT ? paid[k] / payT : 0), w: w100(+paid[k], pmx) }; }), n: pays.length };
        var due = M.due || {}, dueT = +M.due_total || 0;
        V.due = { total: dueT, words: dueT > 1 ? m0(dueT) + ' of these days’ invoices is not in the bank yet.' : 'Everything invoiced in these days has come in.',
            tiles: [
                { icon: 'fa-exclamation-circle', k: 'To pay', v: m0(due.pay), s: 'Nobody is collecting these yet', tone: (+due.pay || 0) > 1 ? 'attn' : '' },
                { icon: 'fa-university', k: 'Next direct debit', v: m0(due.dd), s: M.next_dd ? 'Goes out on ' + fDay(M.next_dd) : 'No collection is set up yet' },
                { icon: 'fa-exchange-alt', k: 'With the bank', v: m0(due.bank), s: 'Requested, not confirmed yet' }
            ] };
        if ((+due.attn || 0) > 0) { V.due.tiles.push({ icon: 'fa-times-circle', k: 'Failed or on hold', v: m0(due.attn), s: 'A direct debit that failed, or one on hold', tone: 'bad' }); }
        V.dueCls = V.due.tiles.length === 4 ? 'mc-tiles--4' : 'mc-tiles--3';
        var top = M.top || [], tmx = Math.max.apply(null, top.map(function (t) { return +t.spend || 0; }).concat([1]));
        V.top = top.slice(0, 10).map(function (t, i) { return { rank: i + 1, t: person(t.user_id).name, s: m0(t.spend), small: (+t.n || 0) ? plural(t.n, 'flight') : 'no flights', w: w100(+t.spend || 0, tmx) }; });
        V.spenders = +M.spenders || top.length;
        var shop = (M.shop || []).slice().sort(function (a, b) { return b.amt - a.amt; }), shmx = Math.max.apply(null, shop.map(function (s) { return +s.amt || 0; }).concat([1]));
        V.shop = shop.slice(0, 10).map(function (s) { return { t: s.t, s: m0(s.amt), small: num(s.n) + ' sold', w: w100(+s.amt || 0, shmx) }; });
        V.shopN = shop.length;
        V.otherWords = m0((M.src || {}).other);
    }

    /* ───── More to look at ───── */
    function courseOf(id) { var c = (vm.R.now.courses || []).filter(function (x) { return +x.course_id === +id; })[0]; return c ? c.title : ''; }
    function memberSub(m) { var c = m && +m.course_id ? courseOf(m.course_id) : ''; return c ? 'Student · ' + c : ((m && m.tier) || 'No membership type'); }
    function buildMore(V, N) {
        var money = V.money;
        /* members */
        var sort = vm.memSort === 'spend' && !money ? 'hours' : vm.memSort;
        var all = (N.members || []).filter(function (m) { return (+m.n || 0) > 0 || (sort === 'spend' && (+m.spend || 0) > 0); });
        all.sort(function (p, q) { return sort === 'flights' ? q.n - p.n : sort === 'spend' ? (q.spend || 0) - (p.spend || 0) : q.mins - p.mins; });
        var mx = Math.max.apply(null, all.map(function (m) { return m.mins; }).concat([1])), shown = all.slice(0, vm.memN);
        V.memSort = sort;
        V.memOpts = [['hours', 'Most hours'], ['flights', 'Most flights']].concat(money ? [['spend', 'Spent most']] : []);
        V.memAll = all.length;
        V.memRows = shown.map(function (m, i) {
            var key = 'mem:' + m.user_id;
            return { key: key, id: idOf(key), m: m, rank: i + 1, name: person(m.user_id).name, sub: memberSub(m), hrs: hm(m.mins), w: w100(m.mins, mx), n: num(m.n), ldg: num(m.landings),
                last: money ? m0(m.spend) : num(m.aircraft_n) };
        });
        V.memMore = Math.max(0, all.length - shown.length);
        V.memNext = Math.min(10, V.memMore);
        var byUser = {}; (N.members || []).forEach(function (m) { byUser[+m.user_id] = m; });
        V.less = (N.less || []).slice(0, 8).map(function (x) {
            return { t: person(x.user_id).name, s: (byUser[+x.user_id] ? memberSub(byUser[+x.user_id]) + ' · ' : '') + 'last flew ' + (x.last ? fDY(x.last) : 'never'), v: hm(x.now), was: 'usually ' + hm(x.was) };
        });
        V.lessN = (N.less || []).length;
        /* busiest times */
        var heat = N.heat || { hours: [], grid: [], top: [] }, hours = heat.hours || [], grid = heat.grid || [], hmx = 0, tot = 0, wk = 0;
        grid.forEach(function (row, w) { (row || []).forEach(function (v) { v = +v || 0; hmx = Math.max(hmx, v); tot += v; if (w >= 5) { wk += v; } }); });
        var topSet = {}; (heat.top || []).forEach(function (t) { topSet[t[0] + ':' + t[1]] = true; });
        var H = hours.length;
        V.heat = { ok: !V.thin && tot > 0, hours: hours.map(function (h) { return p2(h); }), n: H, max: hm(hmx),
            rows: W.DOW.map(function (d, w) {
                return { d: d, cells: hours.map(function (h, j) {
                    var v = +((grid[w] || [])[j] || 0), top = !!topSet[w + ':' + h];
                    return { v: v, s: v ? Math.max(1, Math.ceil(v / (hmx || 1) * 5)) : 0, top: top, t: v ? hm(v) : '—', key: 'heat:' + w + ':' + h,
                        side: j < 3 ? 'stt-tip--l' : j > H - 4 ? 'stt-tip--r' : '', aria: d + ' ' + p2(h) + ':00, ' + hm(v) + ' flown', tip: W.DAYS[w] + ', ' + p2(h) + ':00 to ' + p2(h + 1) + ':00' };
                }) };
            }) };
        if (V.heat.ok) {
            var dayTot = grid.map(function (row) { return (row || []).reduce(function (s, v) { return s + (+v || 0); }, 0); });
            while (dayTot.length < 7) { dayTot.push(0); }
            var q = dayTot.indexOf(Math.min.apply(null, dayTot)), bz = (heat.top || [])[0] || [0, hours[0] || 8, 0];
            V.heat.tiles = [
                { k: 'Busiest hour', v: W.DAYS[bz[0]].slice(0, -1) + ' ' + p2(bz[1]) + ':00', s: hm(bz[2]) + ' flown in that hour across the period', words: true },
                { k: 'Quietest day', v: W.DAYS[q].slice(0, -1), s: hm(dayTot[q]) + ' flown, ' + pct(tot ? dayTot[q] / tot : 0) + ' of the week', words: true },
                { k: 'At the weekend', v: pct(tot ? wk / tot : 0), s: hm(wk) + ' of the ' + hm(tot) + ' flown' }
            ];
        }
        /* cancellations */
        var cx = N.cx || { n: 0, mins: 0, by: {}, side: {}, booked: 0 }, B = V.B, side = cx.side || {};
        var keys = Object.keys(cx.by || {}).sort(function (a, b) { return cx.by[b] - cx.by[a]; }), cmx = Math.max.apply(null, keys.map(function (k) { return cx.by[k]; }).concat([1]));
        V.cx = { n: +cx.n || 0,
            tiles: [
                { icon: 'fa-calendar-times', k: 'Cancelled', v: num(cx.n), key: 'cx', s: 'of ' + num(cx.booked) + ' bookings: ' + pct(cx.booked ? cx.n / cx.booked : 0), d: delta(cx.n, B && B.cx ? B.cx.n : null, { up: false, vs: true }) },
                { icon: 'fa-clock', k: 'Booked time lost', v: hm(cx.mins), s: 'The length of the bookings that did not fly' },
                { icon: 'fa-cloud-rain', k: 'Nobody’s doing', v: num(side.nobody), s: 'Weather and airfield closures' },
                money ? { icon: 'fa-receipt', k: 'Fees charged', v: m0(cx.fees), s: 'No-show and late-cancellation fees, VAT left out' }
                    : { icon: 'fa-user', k: 'The member’s side', v: num(side.member), s: 'Unwell, unavailable, late or did not turn up' }
            ],
            rows: keys.map(function (k) { return { t: W.REASONS[k] || cap(k), tsub: W.SIDE[W.WHOSE[k] || 'unsaid'], s: num(cx.by[k]), small: pct(cx.n ? cx.by[k] / cx.n : 0) + (B && B.cx ? ' · ' + num((B.cx.by || {})[k] || 0) + ' before' : ''), w: w100(cx.by[k], cmx) }; }) };
        /* courses */
        V.courses = (N.courses || []).slice().sort(function (a, b) { return (b.dual + b.solo) - (a.dual + a.solo); }).map(function (c) {
            var t = (+c.dual || 0) + (+c.solo || 0), ct = t || 1;
            return { t: c.title || 'A course', parts: [{ k: 'dual', t: 'Lessons', v: +c.dual || 0 }, { k: 'solo', t: 'Supervised solos', v: +c.solo || 0 }].map(function (p) { p.w = (p.v / ct * 1000).toFixed(0); p.title = p.t + ' · ' + hm(p.v); return p; }),
                kv: [{ t: 'Students who flew', v: num(c.students), lines: [] }, { t: 'Lessons', v: hm(c.dual), lines: [plural(c.nd, 'flight')] }, { t: 'Supervised solos', v: hm(c.solo), lines: [plural(c.ns, 'flight')] },
                    { t: 'Hours on the course', v: hm(t), lines: c.students ? [hm(t / c.students) + ' a student'] : [], sum: true }] };
        });
        /* membership types */
        V.tiers = (N.tiers || []).slice().sort(function (a, b) { return (b.mins || 0) - (a.mins || 0); }).map(function (t) {
            var kv = [{ t: 'Members who flew', v: num(t.flew), lines: [] }, { t: 'Hours they flew', v: hm(t.mins), lines: t.flew ? [hm(t.mins / t.flew) + ' each'] : [] },
                { t: 'Renewals in these days', v: t.renewals ? num(t.renewals) : 'None', lines: [] }];
            if (money) { kv.push({ t: 'Renewals brought in', v: m0(t.amount), lines: ['VAT left out'], sum: true }); }
            return { t: t.title || 'No membership type', kv: kv };
        });
        /* voucher flights */
        var vc = N.vouchers || {};
        V.vch = [
            { icon: 'fa-shopping-cart', k: 'Sold', v: num(vc.sold), key: money ? 'src:voucher' : null, s: (money ? m0((N.src || {}).voucher) + ', VAT left out. ' : '') + 'Counted on the day each was bought', d: delta(vc.sold, B ? B.vsold : null) },
            { icon: 'fa-plane-departure', k: 'Flown', v: num(vc.flown), key: 'kind:trial', s: hm(vc.flown_mins) + ' flown with ' + plural(vc.instructors || 0, 'instructor') },
            { icon: 'fa-hourglass-half', k: 'Sold in the last year, not flown', v: num(vc.open_12m), s: 'Of ' + num(vc.sold_12m) + ' sold since ' + fDY(vc.since), tone: (+vc.open_12m || 0) > 30 ? 'attn' : '' }
        ];
    }
    function memDetail(row) {
        var m = row.m, V = vm.V, acs = (m.aircraft || []).slice().sort(function (p, q) { return q.mins - p.mins; }), types = {}, order = [];
        var amx = Math.max.apply(null, acs.map(function (x) { return x.mins; }).concat([1]));
        acs.forEach(function (x) { var t = plane(x.plane_id).type_name || 'Other'; if (!types[t]) { types[t] = { n: 0, mins: 0 }; order.push(t); } types[t].n += +x.n || 0; types[t].mins += +x.mins || 0; });
        var tmx = Math.max.apply(null, order.map(function (t) { return types[t].mins; }).concat([1]));
        var course = +m.course_id ? courseOf(m.course_id) : '';
        return { kind: 'mem', key: row.key, m: m, name: row.name, first: person(m.user_id).first, n: +m.n || 0,
            acs: acs.map(function (x) { return { ac: chip(x.plane_id), s: hm(x.mins), small: plural(x.n, 'flight') + ' · ' + plural(x.landings, 'landing') + (V.money && x.spend !== undefined ? ' · ' + m0(x.spend) : ''), w: w100(x.mins, amx) }; }),
            types: order.sort(function (a, b) { return types[b].mins - types[a].mins; }).map(function (t) { return { t: t, s: hm(types[t].mins), small: plural(types[t].n, 'flight'), w: w100(types[t].mins, tmx) }; }),
            kv: [{ t: 'Membership', v: m.tier || 'No membership type', lines: [] }, { t: course ? 'Course' : 'Flies as', v: course || 'A licensed pilot', lines: [] }] };
    }
    function detailOf(key) {
        var V = vm.V; if (!V) { return null; }
        var k = String(key || ''), list = k.indexOf('ins:') === 0 ? V.insRows : k.indexOf('mem:') === 0 ? V.memRows : V.acRows;
        var row = (list || []).filter(function (x) { return x.key === k; })[0];
        if (!row) { return null; }
        return k.indexOf('ins:') === 0 ? insDetail(row) : k.indexOf('mem:') === 0 ? memDetail(row) : acDetail(row);
    }

    /* ───── the Export dialog's list ───── */
    function buildExports(V, N) {
        V.exports = [
            { what: 'aircraft', ic: 'fa-plane', t: 'Aircraft', s: 'One line an aircraft: flights, landings, hours, days in maintenance' + (V.money ? ', income' : '') + (V.costs ? ', costs, what it made' : ''), n: (N.aircraft || []).length },
            { what: 'instructors', ic: 'fa-chalkboard-teacher', t: 'Instructors', s: 'One line an instructor: flights, students, hours taught by kind, diary' + (V.money ? ', instruction income' : ''), n: (N.instructors || []).length },
            { what: 'members', ic: 'fa-user-friends', t: 'Members', s: 'One line a member who flew: flights, landings, hours' + (V.money ? ', spent' : ''), n: (N.members || []).filter(function (m) { return m.n > 0; }).length },
            { what: 'flights', ic: 'fa-list', t: 'Every flight', s: 'One line a flight: date, brakes off, aircraft, kind, member, instructor, from, to, hours, landings' + (V.money ? ', invoiced' : ''), n: N.flights || 0 },
            { what: 'cancellations', ic: 'fa-calendar-times', t: 'Cancelled bookings', s: 'One line a booking: when, who, aircraft, instructor, reason', n: (N.cx && N.cx.n) || 0 }
        ];
        if (V.money) { V.exports.push({ what: 'income', ic: 'fa-coins', t: 'Income', s: 'By source, with the days before and a year earlier', n: 6 }); }
    }

    /* ═════════════ Behind this figure ═════════════ */
    var PER = 10;
    vm.behind = function (key) {
        if (!vm.R || !key) { return; }
        vm.menu = null;
        vm.dlg = { k: 'behind', key: key, R: null, rows: [], loading: true, err: null, page: 1 };
        fetchBehind(1);
    };
    function fetchBehind(page) {
        var d = vm.dlg; if (!d || d.k !== 'behind') { return; }
        d.loading = true;
        var q = angular.extend(shownQuery(), { key: d.key, page: page, per: PER });
        return $q.all([Data.behind(vm.club, q), rolesReady]).then(function (a) {
            var r = a[0];
            if (vm.dlg !== d) { return; }
            d.loading = false;
            if (!r || r.success === false) { d.err = (r && r.message) || 'What is behind this figure could not be fetched just now.'; if (ToastService.handledInline) { ToastService.handledInline(); } return; }
            d.R = r; d.page = r.page || page; d.more = !!r.more;
            d.rows = (page > 1 ? d.rows : []).concat((r.rows || []).map(behindRow));
            d.where = r.where || '';
            d.whereShort = String(d.where).split(' → ')[0];
            d.open = r.open && r.open.state ? { state: r.open.state, params: angular.isArray(r.open.params) ? {} : (r.open.params || {}) } : null;
            if (d.open && !vm.canGo(d.open.state)) { d.open = null; }   // a page their role does not open: no "Open in …"
            d.sub = (r.period ? r.period.span : vm.V.P.span) + (r.sum !== null && r.sum !== undefined && r.sum !== '' ? ' · ' + (r.unit === 'lines' ? m0(r.sum) : r.sum) + ' in all' : '');
            /* Q77: a flight list says how many of its flights (all of them, not this page) are not claimed yet */
            var bs = r.unit === 'flights' ? splitOf(r.split) : null;
            d.split = bs && bs.un > 0 && bs.cn > 0 ? { parts: splitParts(bs, 'hours'), words: splitWords(bs) } : null;
        });
    }
    function behindRow(x) {
        var V = vm.V;
        if (x.type === 'flight') {
            var who = x.member ? x.member.name : x.kind === 'trial' ? 'A voucher guest' : 'Nobody yet';
            var ins = x.instructor ? (x.kind === 'solo' ? ' · sent solo by ' : ' with ') + x.instructor.name : '';
            var v2 = x.kind === 'unclaimed' ? (V.money && x.worth !== undefined && x.worth !== null ? 'about ' + m2(x.worth) + ', not invoiced' : 'not invoiced')
                : V.money && x.amount !== undefined && x.amount !== null ? m2(x.amount) : plural(x.landings || 0, 'landing');
            var un = x.claimed === false || x.kind === 'unclaimed';
            return { t: fDay(x.day) + (x.time ? ' · ' + x.time : ''), ac: x.reg ? chip(x.plane_id) : null, un: un,
                s: who + ins + (un ? '' : ' · ' + (x.kind_words || '')) + (x.route ? ' · ' + x.route : ''), v: hm(x.mins), v2: v2 };
        }
        if (x.type === 'line') {
            return { t: fDay(x.day) + ' · ' + (x.title || 'Invoice line'), s: (x.member ? x.member.name + ' · ' : '') + (x.number || '') + ' · ' + (x.due ? W.DUE[x.due] || x.due : 'Paid'), v: m2(x.net), v2: (W.SOURCE[x.source] || {}).t || '' };
        }
        if (x.type === 'booking') {
            return { t: fDay(x.day) + (x.time ? ' · ' + x.time : ''), ac: x.reg ? chip(x.plane_id) : null, s: (x.member ? x.member.name : 'A voucher guest') + (x.instructor ? ' with ' + x.instructor.name : ''),
                v: x.reason_words || W.REASONS[x.reason] || 'Other', v2: x.fee && V.money ? 'fee ' + m2(x.fee) : hm(x.mins) + ' booked' };
        }
        if (x.type === 'member') { return { t: x.name || 'A member', s: x.sub || '', v: hm(x.mins), v2: plural(x.n || 0, 'flight') }; }
        if (x.type === 'aircraft') {
            return { t: '', ac: chip(x.plane_id), s: hm(x.mins) + ' flown of ' + hm(x.avail) + ' it could have · ' + plural(x.days_down || 0, 'day') + ' in maintenance', v: x.used === null || x.used === undefined ? '—' : pct(x.used), v2: '' };
        }
        return { t: x.title || '', s: '', v: '', v2: '' };
    }
    vm.behindMore = function () { var d = vm.dlg; if (d && d.k === 'behind' && d.more && !d.loading) { fetchBehind((d.page || 1) + 1); } };
    vm.behindOpen = function () { var d = vm.dlg; if (!d || !d.open) { return; } vm.dlg = null; $state.go(d.open.state, d.open.params); };

    /* ═════════════ What counts ═════════════ */
    vm.means = function (id) {
        var V = vm.V; if (!V) { return; }
        vm.menu = null;
        vm.dlg = { k: 'means', defs: W.DEFS.filter(function (x) { return (V.money || x[0] !== 'income') && (V.money || x[0] !== 'made'); }).map(function (x) {
            /* hours-only viewers: the claimed rule without its money sentence */
            var not = x[0] === 'claimed' && !V.money ? 'A flight not claimed yet counts for no member or instructor until it is claimed.' : x[4];
            return { id: x[0], ic: x[1], t: x[2], counts: x[0] === 'made' && !V.costs ? x[3].split(' <b>What it made</b>')[0] : x[3], not: not };
        }) };
        if (id) { scrollToId('stt-def-' + id, 'start'); }
    };

    /* ═════════════ Export ═════════════ */
    vm.exportDlg = function () { if (!vm.V) { return; } vm.menu = null; vm.dlg = { k: 'export' }; };
    function saveFile(name, content) {
        var blob = new Blob([content === null || content === undefined ? '' : content], { type: 'text/csv;charset=utf-8' });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = name || 'statistics.csv';
        document.body.appendChild(a); a.click();
        $timeout(function () { URL.revokeObjectURL(url); if (a.parentNode) { a.parentNode.removeChild(a); } }, 1500);
    }
    vm.exporting = null;
    vm.exportOne = function (what, key) {
        if (!vm.R || vm.exporting) { return; }
        var q = angular.extend(shownQuery(), { what: what, compare: (vm.R.query && vm.R.query.compare) || vm.sel.cmp });
        if (key) { q.key = key; }
        vm.exporting = what + (key ? ':' + key : '');
        return Data.exportFile(vm.club, q).then(function (r) {
            vm.exporting = null;
            if (!r || r.success === false || !r.file) {
                ToastService.error('Nothing was downloaded', (r && r.message) || 'The file could not be made just now. Try again.');
                if (ToastService.handledInline) { ToastService.handledInline(); }
                return;
            }
            saveFile(r.file.name, r.file.content);
            ToastService.success('Downloaded “' + (r.file.title || r.file.name) + '”', plural(r.file.row_count || 0, 'line') + ' (CSV)' + (r.money_left_out ? '. Money columns are left out of yours.' : r.costs_left_out ? '. Cost columns are left out of yours.' : '.'));
        });
    };
    vm.isExporting = function (what, key) { return vm.exporting === what + (key ? ':' + key : ''); };

    /* ═════════════ the maintenance bill ═════════════ */
    function findVisit(visitId, planeId) {
        var out = null;
        (vm.R.now.aircraft || []).forEach(function (a) {
            if (planeId && +a.plane_id !== +planeId) { return; }
            (a.visits || []).forEach(function (v) { if (v.id === visitId) { out = { a: a, v: v }; } });
        });
        return out;
    }
    vm.billAsk = function (visitId, planeId) {
        if (!vm.R || !vm.V || !vm.V.bill) { return; }
        var f = findVisit(visitId, planeId);
        if (!f) { ToastService.warning('That visit is not in these days', 'Pick a period that holds it, then enter the bill.'); return; }
        vm.menu = null;
        vm.dlg = { k: 'bill', visit: visitId, plane_id: +f.a.plane_id, amt: f.v.bill ? String(f.v.bill.amount) : '', err: null, saving: false, sure: false };
        refreshBill();
        $timeout(function () { var el = document.getElementById('stt-bill'); if (el) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } } }, 240);
    };
    function amountOf(s) { var x = parseFloat(String(s || '').replace(/[£€$,\s]/g, '')); return isNaN(x) ? null : x; }
    function netOf(amt) { var c = vm.V.club; return c.vat_registered ? amt / (1 + (+c.vat_rate || 20) / 100) : amt; }
    function refreshBill() {
        var d = vm.dlg; if (!d || d.k !== 'bill' || !vm.R) { return; }
        var f = findVisit(d.visit, d.plane_id);
        if (!f) { return; }
        var a = f.a, v = f.v, c = a.costs || {}, amt = amountOf(d.amt), ok = amt !== null && amt > 0, oldNet = v.bill ? +v.bill.net || 0 : 0, net = ok ? netOf(amt) : 0;
        var counted = v.counted !== false;
        d.reg = a.reg; d.what = v.what; d.v = v;
        d.title = a.reg + ' · ' + v.what;
        d.sub = span(v.from, v.to) + ' · ' + (v.offline ? plural(v.days || 1, 'day') + ' out of the air' : 'a check recorded on the day');
        d.ok = ok; d.amount = amt;
        d.delta = counted ? [[a.reg + ' · maintenance bills', (+c.bills || 0) ? m0(c.bills) : 'Not entered', ok ? m0((+c.bills || 0) - oldNet + net) : '…'],
            [a.reg + ' · what it made', m0(c.made), ok ? m0((+c.made || 0) + oldNet - net) : '…']] : null;
        d.deltaTitle = 'What this changes, for ' + vm.V.P.span;
        d.effects = [['fa-eye-slash', 'quiet', 'Only Accounting staff, admins and super admins see it.'], ['fa-history', 'quiet', 'Kept with who entered it and when. Enter it again here to change it.'],
            ['fa-percent', 'quiet', vm.V.club.vat_registered ? 'Statistics count it without its VAT' + (ok ? ': ' + m2(net) : '') + '.' : 'Counted as it is: the club is not registered for VAT.']];
        if (!counted) { d.effects.unshift([null, 'careful', 'This visit started before these days, so its bill counts in the period that holds its first day (' + fDY(v.from) + ').']); }
        d.byLine = v.bill ? 'Entered as ' + m2(v.bill.amount) + (v.bill.by && v.bill.by.name ? ' by ' + v.bill.by.name : '') + (v.bill.changed_at || v.bill.entered_at ? ' on ' + fDY(v.bill.changed_at || v.bill.entered_at) : '') + '.' : '';
    }
    vm.billTyped = function () { var d = vm.dlg; if (d) { d.err = null; d.sure = false; refreshBill(); } };
    vm.billSave = function () {
        var d = vm.dlg; if (!d || d.k !== 'bill' || d.saving) { return; }
        if (!d.ok) { d.err = 'Type the amount on the bill, in pounds.'; return; }
        d.saving = true;
        return Data.saveBill(vm.club, { visit: d.visit, amount: d.amount }).then(function (r) {
            d.saving = false;
            if (!r || r.success === false) {
                d.err = r && r.error === 'NOT_AVAILABLE' ? 'Bills can’t be kept yet: ToAviate has not switched this on for the club.' : (r && r.message) || 'The bill was not saved. Try again.';
                if (ToastService.handledInline) { ToastService.handledInline(); }
                return;
            }
            vm.dlg = null;
            ToastService.success('Saved', d.reg + '’s figures now count the bill of ' + m2(d.amount) + '.');
            load();
        });
    };
    vm.billRemove = function () {
        var d = vm.dlg; if (!d || d.k !== 'bill' || !d.v || !d.v.bill || d.saving) { return; }
        if (!d.sure) { d.sure = true; return; }
        d.saving = true;
        return Data.removeBill(vm.club, d.v.bill.id).then(function (r) {
            d.saving = false;
            if (!r || r.success === false) { d.err = (r && r.message) || 'The bill was not taken off. Try again.'; if (ToastService.handledInline) { ToastService.handledInline(); } return; }
            vm.dlg = null;
            ToastService.success('Bill taken off', d.reg + '’s figures no longer count it.');
            load();
        });
    };

    vm.closeDlg = function () { if (vm.dlg && vm.dlg.saving) { return; } vm.dlg = null; };

    /* Esc closes the open menu, else the dialog */
    function onKey(e) {
        if (e.key !== 'Escape' && e.keyCode !== 27) { return; }
        if (!vm.menu && !vm.dlg) { return; }
        if (document.querySelector('.tadp-pop:not([hidden])')) { return; }
        $scope.$evalAsync(function () { if (vm.menu) { vm.closeMenu(); } else { vm.closeDlg(); } });
    }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () {
        $document.off('keydown', onKey);
        if (mq) { if (mq.removeEventListener) { mq.removeEventListener('change', onMq); } else if (mq.removeListener) { mq.removeListener(onMq); } }
        if (animTimer) { $timeout.cancel(animTimer); }
        if (scrollTimer) { $timeout.cancel(scrollTimer); }
        reqId++;
    });

    if (!vm.club) {
        vm.err = { icon: 'fa-building', title: 'Not one of your clubs', text: 'Choose one of your clubs in the switcher at the top.' };
    } else {
        load();
    }
}
