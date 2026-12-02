/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Members › one member — THE PERIOD (final fix 11, 1 Dec 2026). Shared by the Money tab's "Invoices and
   payments" view (mc_member_statement.js) and the Logbook tab (mc_member_logbook.js), so both show the same days.
   The server's rule is Models\MemberPeriod (backend models/mc_member_period.model.php): it turns {period, from, to} into
   the days, and every read answers with that `range` {key, from, to, label}; the host prints McMbrPeriod.words(range).

   McMbrPeriod
     .list            [{k, t}] in the page's order (Last 30 days … Custom dates)
     .sel             ONE object {key, from, to} for the page visit (Money and Logbook read the same one)
     .reset()         back to Last 12 months
     .visit(member)   reset when another member is opened (also done by itself when the page is left)
     .params()        {period[, from, to]} for $http params (from / to only for custom dates)
     .words(range)    "1 Dec 2025 to 30 Nov 2026" from a server range ('' when it has no days; range.first, when a read
                      sends it, stands in for an "All time" range's missing first day)

   <mbr-period on-change="vm.periodChanged()"> … host's words … </mbr-period>
     the chips (wrapping; one scrolling row on phones, the chosen chip kept in sight in it) and, for Custom dates, two <ta-date-picker> fields + Apply (pressable
     only when both days are valid and differ from what is shown). on-change runs after McMbrPeriod.sel has changed. What is
     put inside the element (the host's range words) is drawn beside the chips. Styles .mbr-period* in css/v2/mc-members.css.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.factory('McMbrPeriod', McMbrPeriod);
McMbrPeriod.$inject = ['$rootScope', 'McFmt'];
function McMbrPeriod($rootScope, McFmt) {
    var LIST = [{ k: '30d', t: 'Last 30 days' }, { k: '3m', t: 'Last 3 months' }, { k: '6m', t: 'Last 6 months' }, { k: '12m', t: 'Last 12 months' },
        { k: 'ytd', t: 'This year' }, { k: 'last_year', t: 'Last year' }, { k: 'all', t: 'All time' }, { k: 'custom', t: 'Custom dates' }];
    var DEFAULT = '12m';
    var sel = { key: DEFAULT, from: null, to: null };
    var cur = null;
    var service = { list: LIST, sel: sel, reset: reset, visit: visit, params: params, words: words, label: label, DEFAULT: DEFAULT };

    /* a new page visit starts on the default: leaving the member page (or opening another member) forgets the choice */
    $rootScope.$on('$stateChangeSuccess', function (e, to, toParams) {
        var mid = to && to.name === 'dashboard.v2.mc_member' ? +(toParams && toParams.member_id) || 0 : null;
        if (mid !== cur) { reset(); cur = mid; }
    });
    return service;

    function reset() { sel.key = DEFAULT; sel.from = null; sel.to = null; }
    function visit(mid) { mid = +mid || 0; if (mid !== cur) { reset(); cur = mid; } }
    function params() {
        var p = { period: sel.key };
        if (sel.key === 'custom') { p.from = sel.from; p.to = sel.to; }
        return p;
    }
    function label(k) { var o = LIST.filter(function (x) { return x.k === k; })[0]; return o ? o.t : ''; }
    function words(r) {
        if (!r) { return ''; }
        var a = r.from || r.first || null, b = r.to || (r.from || r.first ? McFmt.today() : null);
        if (!a || !b) { return ''; }
        return a === b ? McFmt.date(a) : McFmt.date(a) + ' to ' + McFmt.date(b);
    }
}

app.directive('mbrPeriod', mbrPeriodDirective);
mbrPeriodDirective.$inject = ['$window', 'McMbrPeriod', 'McFmt'];
function mbrPeriodDirective($window, McMbrPeriod, McFmt) {
    return {
        restrict: 'E',
        transclude: true,
        scope: { onChange: '&?' },
        template:
            '<div class="mbr-period" ng-class="{\'mbr-period--custom\': editing || p.sel.key === \'custom\'}">' +
              '<div class="mbr-period__row">' +
                '<div class="ta-chips mbr-period__chips" role="group" aria-label="Period">' +
                  '<button type="button" class="ta-chip" ng-repeat="o in p.list track by o.k" ng-class="{\'ta-chip--on\': on(o.k)}" aria-pressed="{{ on(o.k) ? \'true\' : \'false\' }}" ' +
                    'ng-click="pick(o.k)" data-period="{{ o.k }}" no-busy-guard>{{ o.t }}</button>' +
                '</div>' +
                '<div class="mbr-period__words" ng-transclude></div>' +
              '</div>' +
              '<div class="mbr-period__custom" ng-if="editing || p.sel.key === \'custom\'">' +
                '<div class="mbr-period__f"><span class="ta-label">From</span><ta-date-picker ng-model="c.from" block="true" format="short" sr-label="From" placeholder="First day" options="optsFrom" ng-change="changed()"></ta-date-picker></div>' +
                '<div class="mbr-period__f"><span class="ta-label">To</span><ta-date-picker ng-model="c.to" block="true" format="short" sr-label="To" placeholder="Last day" options="optsTo" ng-change="changed()"></ta-date-picker></div>' +
                '<button type="button" class="ta-btn ta-btn--primary mbr-period__apply" ng-disabled="!canApply()" ng-click="apply()" data-e2e="mbr-period-apply" no-busy-guard><i class="fas fa-check"></i>Apply</button>' +
                '<span class="ta-hint mbr-period__why" ng-if="why()"><i class="fas fa-info-circle"></i> {{ why() }}</span>' +
              '</div>' +
            '</div>',
        link: function (scope, element) {
            scope.p = McMbrPeriod;
            /* On a phone the chips are one scrolling row: keep the chosen one in sight (fix round, 2 Dec 2026). Only the row is
               scrolled (its scrollLeft), never the page, and only when the choice changes or the row gets a new width: first
               laid out, a hidden container shown, a phone rotated, a window narrowed (the ResizeObserver; a window resize where
               there is none). Manual scrolling and keyboard focus are left alone. Measured with getBoundingClientRect, not
               offsetLeft (wrong whenever the row is the chip's offsetParent). A row with no width yet (hidden, not laid out) is
               tried again on the next animation frames, up to about two seconds; the observer catches anything later. */
            var raf = $window.requestAnimationFrame ? function (f) { return $window.requestAnimationFrame(f); } : function (f) { return $window.setTimeout(f, 16); };
            var caf = $window.cancelAnimationFrame ? function (id) { $window.cancelAnimationFrame(id); } : function (id) { $window.clearTimeout(id); };
            var frame = null, tries = 0, lastW = -1, ro = null;
            function chipsRow() { return element[0].querySelector('.mbr-period__chips'); }
            /* false = the row has no width yet: try again */
            function show() {
                var row = chipsRow(), on = row && row.querySelector('.ta-chip--on');
                if (!row || !on) { return true; }
                if (!row.clientWidth) { return false; }
                if (row.scrollWidth <= row.clientWidth + 1) { return true; }
                var a = row.getBoundingClientRect(), c = on.getBoundingClientRect();
                var l = c.left - a.left - row.clientLeft + row.scrollLeft, r = l + c.width;   // the chip in the row's scrolled content
                if (l < row.scrollLeft) { row.scrollLeft = Math.max(0, l - 16); }
                else if (r > row.scrollLeft + row.clientWidth) { row.scrollLeft = Math.min(row.scrollWidth - row.clientWidth, r - row.clientWidth + 16); }
                return true;
            }
            function step() { frame = null; if (!show() && ++tries < 120) { frame = raf(step); } }
            function inSight() { tries = 0; if (frame === null) { frame = raf(step); } }
            function resized() { var row = chipsRow(), w = row ? row.clientWidth : 0; if (w !== lastW) { lastW = w; if (w > 0) { inSight(); } } }
            if ($window.ResizeObserver && chipsRow()) {
                ro = new $window.ResizeObserver(resized);
                ro.observe(chipsRow());
            } else {
                angular.element($window).on('resize orientationchange', resized);
            }
            scope.$on('$destroy', function () {
                if (ro) { ro.disconnect(); } else { angular.element($window).off('resize orientationchange', resized); }
                if (frame !== null) { caf(frame); frame = null; }
            });
            scope.editing = false;
            scope.c = { from: McMbrPeriod.sel.from, to: McMbrPeriod.sel.to };
            scope.optsFrom = { allowPast: true, dimPast: false, max: McFmt.today() };
            scope.optsTo = { allowPast: true, dimPast: false, max: McFmt.today() };
            function bounds() {
                var today = McFmt.today();
                scope.optsFrom = { allowPast: true, dimPast: false, max: scope.c.to && scope.c.to < today ? scope.c.to : today };
                scope.optsTo = { allowPast: true, dimPast: false, min: scope.c.from || null, max: today };
            }
            scope.on = function (k) { return scope.editing ? k === 'custom' : McMbrPeriod.sel.key === k; };
            scope.pick = function (k) {
                if (k === 'custom') {
                    scope.editing = true;
                    scope.c = { from: McMbrPeriod.sel.from, to: McMbrPeriod.sel.to };
                    bounds();
                    return;
                }
                scope.editing = false;
                if (McMbrPeriod.sel.key === k) { return; }
                McMbrPeriod.sel.key = k; McMbrPeriod.sel.from = null; McMbrPeriod.sel.to = null;
                if (scope.onChange) { scope.onChange(); }
            };
            scope.changed = function () { bounds(); };
            function ok(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s || ''); }
            scope.why = function () {
                var f = scope.c.from, t = scope.c.to;
                if (ok(f) && ok(t) && f > t) { return 'The first day must be on or before the last day.'; }
                if (ok(t) && t > McFmt.today()) { return 'The last day can’t be after today.'; }
                return '';
            };
            scope.canApply = function () {
                var f = scope.c.from, t = scope.c.to, s = McMbrPeriod.sel;
                if (!ok(f) || !ok(t) || scope.why()) { return false; }
                return !(s.key === 'custom' && s.from === f && s.to === t);
            };
            scope.apply = function () {
                if (!scope.canApply()) { return; }
                McMbrPeriod.sel.key = 'custom'; McMbrPeriod.sel.from = scope.c.from; McMbrPeriod.sel.to = scope.c.to;
                scope.editing = false;
                if (scope.onChange) { scope.onChange(); }
            };
            /* another tab (or a reset) moved the shared choice: follow it */
            scope.$watch(function () { return McMbrPeriod.sel.key + '|' + McMbrPeriod.sel.from + '|' + McMbrPeriod.sel.to; }, function () {
                if (!scope.editing) { scope.c = { from: McMbrPeriod.sel.from, to: McMbrPeriod.sel.to }; bounds(); }
                inSight();
            });
            scope.$watch('editing', inSight);
        }
    };
}
