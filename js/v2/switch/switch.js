// ═══════════════════════════════════════════════════════════════════════
// v2 TAKE ANOTHER AIRCRAFT (owner, 14 Nov 2026) — design: mockups/my-account/switch-aircraft.html.
//
// A crew gives up on the aircraft of their booking (after the check, on start-up, at the hold) and takes another
// one for the SAME flight. Starts from My Account ("Not flying G-…?" on the flight they are booked out on) or from
// the book-out page's Reject sheet; ends on the normal book-out page of the new aircraft with what they had
// entered carried over.
//
//   dashboard.v2.switch_aircraft   /dashboard/v2/my_account/switch_aircraft/:booking_id   (v2 only; classic falls
//                                  back to the book-out page)
//   SwitchV2Data                   GET / POST bookout_switch/{booking}, DELETE plane_log_sheets/{id}?reason=
//   <swa-not-flying>               the one sheet both starting points open
//
// Backend: Models\BookoutSwitch (who may, the fleet for the slot in "closest match" order, the all-or-nothing
// switch). Styles css/v2/switch.css (.swa-*) on ta-base.css.
// ═══════════════════════════════════════════════════════════════════════

app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.switch_aircraft', {
            url: '/my_account/switch_aircraft/:booking_id',
            templateUrl: 'views/v2/switch/switch.html',
            controller: 'SwitchV2Controller',
            controllerAs: 'vm'
        });
    // a v2-only page: with the switch off, the classic book-out page of the same booking
    DesignRoutesProvider.classic('dashboard.v2.switch_aircraft', 'dashboard.my_account.bookout_with_booking');
}]);

// ───────────────────────────────────────────────────────────────────────
// the calls
// ───────────────────────────────────────────────────────────────────────
app.factory('SwitchV2Data', SwitchV2Data);
SwitchV2Data.$inject = ['$http'];
function SwitchV2Data($http) {
    var service = {};
    service.Options = Options;
    service.Switch = Switch;
    service.CancelBookout = CancelBookout;
    service.money = money;
    return service;

    // the booking, the aircraft given up and the club's other aircraft for the booking's time
    function Options(bookingId) {
        return $http.get('/api/v1/bookout_switch/' + encodeURIComponent(bookingId)).then(handleSuccess, handleError2);
    }
    // body: { plane_id, why: 'fault' | 'other', text, no_fly, ack, from_plane_id }
    function Switch(bookingId, body) {
        return $http.post('/api/v1/bookout_switch/' + encodeURIComponent(bookingId), body).then(handleSuccess, handleError2);
    }
    // the plain "Cancel the book-out", with the optional reason (the airfield lines are withdrawn by the server)
    function CancelBookout(sheetId, reason) {
        var q = (reason && String(reason).trim()) ? '?reason=' + encodeURIComponent(String(reason).trim()) : '';
        return $http['delete']('/api/v1/plane_log_sheets/' + encodeURIComponent(sheetId) + q).then(handleSuccess, handleError2);
    }
    function money(n) {
        var v = Number(n) || 0;
        return '£' + Math.abs(v).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    function handleSuccess(res) { return res.data; }
    function handleError2(res) {
        var d = res.data;
        if (d && typeof d === 'object' && (d.error || d.reason)) { return angular.extend({ success: false, status: res.status }, d); }
        return { success: false, message: d, status: res.status };
    }
}

// ───────────────────────────────────────────────────────────────────────
// <swa-not-flying reg sub before can-switch busy fixed on-switch on-amend on-cancel(reason) on-close>
// fixed (optional, 29 Nov 2026, polish-joins): a sentence = the booking itself can't be changed or cancelled from here (an arranged
// skill test: bookings PUT / DELETE answer SKILL_TEST_BOOKING); before booking out the sheet then offers only "Take another aircraft"
// and says the sentence. Left out = as before.
// ───────────────────────────────────────────────────────────────────────
app.directive('swaNotFlying', ['$document', '$timeout', function ($document, $timeout) {
    return {
        restrict: 'E',
        // lines: how many tower lines cancelling this book-out withdraws (plane_log_sheets/incomplete switch.airfield_lines; final fix
        // 29 Nov 2026): 0 → "the airfield is not told" (the recorded solo told it nothing); left out → today's words
        scope: { reg: '@', sub: '@', before: '=?', canSwitch: '=?', busy: '=?', fixed: '@', lines: '=?', onSwitch: '&', onAmend: '&', onCancel: '&', onClose: '&' },
        templateUrl: 'views/v2/switch/_not_flying.html',
        controllerAs: 'nf',
        bindToController: true,
        controller: ['$scope', '$element', 'ToastService', function ($scope, $element, ToastService) {
            var nf = this;
            nf.choice = null;
            nf.reason = '';
            nf.choose = function (c) { nf.choice = c; };
            nf.dismiss = function () { if (!nf.busy) { nf.onClose(); } };
            nf.scrim = function (e) { if (e.target === e.currentTarget) { nf.dismiss(); } };
            nf.nudge = function () { ToastService.warning('Choose one', 'Pick what you would like to do first.'); };
            nf.goClass = function () { return nf.choice === 'cancel' ? 'ta-btn--danger-solid' : (nf.choice ? 'ta-btn--primary' : 'ta-cta--wait'); };
            nf.goLabel = function () {
                if (nf.choice === 'switch') { return 'Choose the aircraft'; }
                if (nf.choice === 'amend') { return 'Open the booking'; }
                if (nf.choice === 'cancel') { return nf.before ? 'Cancel the booking' : 'Cancel the book-out'; }
                return 'Continue';
            };
            nf.go = function () {
                if (!nf.choice) { nf.nudge(); return; }
                if (nf.choice === 'switch') { nf.onSwitch(); }
                else if (nf.choice === 'amend') { nf.onAmend(); }
                else if (nf.choice === 'cancel') { nf.onCancel({ reason: nf.reason }); }
            };
            function onKey(e) { if (e.keyCode === 27) { $scope.$apply(nf.dismiss); } }
            $document.on('keydown', onKey);
            $scope.$on('$destroy', function () { $document.off('keydown', onKey); });
            $timeout(function () { var d = $element[0].querySelector('.ta-dlg'); if (d && d.focus) { d.focus(); } }, 0, false);
        }]
    };
}]);

// ───────────────────────────────────────────────────────────────────────
// the page
// ───────────────────────────────────────────────────────────────────────
app.controller('SwitchV2Controller', SwitchV2Controller);
SwitchV2Controller.$inject = ['SwitchV2Data', 'ToastService', '$rootScope', '$state', '$stateParams', '$timeout', '$window', 'TaClock'];
function SwitchV2Controller(SwitchV2Data, ToastService, $rootScope, $state, $stateParams, $timeout, $window, TaClock) {
    var vm = this;
    var FOLD_FROM = 7;                 // groups fold only in a long list: a club of four never hides one row behind a button
    var bookingId = $stateParams.booking_id;

    vm.user = $rootScope.globals.currentUser;
    vm.loading = true;
    vm.error = null;
    vm.problem = null;
    vm.o = null;
    vm.why = null; vm.text = ''; vm.noFly = false;
    vm.pick = null; vm.picked = null; vm.ack = false;
    vm.q = ''; vm.ty = ''; vm.more = {};
    vm.showErr = false; vm.busy = false;
    vm.groups = []; vm.types = []; vm.effects = [];
    vm.visCount = 0; vm.filtering = false; vm.qText = '';

    vm.refresh = refresh;
    vm.setWhy = function (w) { if (vm.why !== w) { vm.why = w; vm.text = ''; vm.noFly = false; } refresh(); };
    vm.textMissing = function () { return vm.why === 'fault' && !String(vm.text || '').trim(); };
    vm.setType = function (t) { vm.ty = t; refresh(); };
    vm.clearFind = function () { vm.q = ''; vm.ty = ''; refresh(); focusSearch(); };
    vm.showMore = function (key) { vm.more[key] = true; refresh(); };
    vm.choose = choose;
    vm.searchKey = searchKey;
    vm.step = function () { return vm.why ? 2 : 1; };
    vm.ready = ready;
    vm.go = go;
    vm.back = back;

    load();

    function load(keepChoice) {
        return SwitchV2Data.Options(bookingId).then(function (data) {
            vm.loading = false;
            if (!data || !data.success) {
                vm.o = null;
                vm.error = text(data && data.message) || 'This flight cannot move to another aircraft.';
                ToastService.handledInline();
                return;
            }
            vm.error = null;
            vm.o = data;
            angular.forEach(data.fleet, decorate);
            var b = data.booking;
            vm.slot = hm(b.start) + '–' + hm(b.end);
            vm.dayWord = dayWord(b.start);
            var ex = data.fleet.length ? data.fleet[0] : null;
            vm.example = ex ? (String(ex.registration).replace(/^G-?/i, '').slice(-3) + (ex.type ? ' or ' + ex.type : '')) : 'SDP or 172';
            if (!keepChoice || !find(vm.pick) || !find(vm.pick).can_take) { vm.pick = null; vm.ack = false; }
            refresh();
        });
    }

    // ── one aircraft, as the list words it ──
    function decorate(a) {
        var o = vm.o, old = o.from.registration, pilotFirst = first(o.booking.pilot.name) || 'The pilot';
        a._tone = '';
        if (a.state === 'free') {
            a._when = a.free_until ? 'Free for your slot, and until ' + a.free_until : 'Free for your slot, and for the rest of the day';
        } else if (a.state === 'booked') {
            a._when = 'Booked for ' + a.held.by + (a.held['with'] ? ' with ' + a.held['with'] : '') + ', ' + a.held.from + ' until ' + a.held.to;
            a._tone = 'warn';
        } else if (a.state === 'out') {
            a._outAt = localHm(a.out.at);
            a._when = 'Still booked out: ' + a.out.by + ' went out' + (a._outAt ? ' at ' + a._outAt : '') + ' and has not booked in' + (a.out.due ? ' (due back ' + a.out.due + ')' : '');
            a._tone = 'bad';
        } else {
            var off = a.offline || {};
            a._when = 'Offline' + (off.notes ? ': ' + off.notes : '') + (off.until ? ', back ' + backWord(off.until) : '');
        }
        if (a.why_not === 'not_cleared') {
            a._when = pilotFirst + ' is not cleared to fly the ' + a.model + (o.booking.kind === 'dual' ? '' : ' alone') + '. Ask the club.';
        } else if (a.why_not === 'no_instruct') {
            a._when = (o.booking.instructor ? o.booking.instructor.name : 'The instructor') + ' does not instruct on the ' + a.model + ' at this club.';
        } else if (a.why_not === 'staff_only') {
            a._when = (a.state === 'out' ? 'Still booked out.' : 'Booked during your slot.') + ' At this club only an instructor or a club admin can take a booked aircraft.';
        }

        var f = [];
        if (a.rate !== null && a.rate !== undefined && a.rate_diff !== null && a.rate_diff !== undefined) {
            if (Math.abs(a.rate_diff) < 0.005) { f.push({ icon: 'fa-pound-sign', text: 'Same price' }); }
            else { f.push({ icon: 'fa-pound-sign', text: SwitchV2Data.money(a.rate) + ' an hour, ' + SwitchV2Data.money(a.rate_diff) + (a.rate_diff > 0 ? ' more' : ' less') + ' than ' + old, tone: 'warn' }); }
        }
        if (a.hours_left !== null && a.hours_left !== undefined) {
            f.push({ icon: 'fa-hourglass-half', text: Number(a.hours_left).toFixed(1) + ' h to its next check', tone: a.hours_left < 5 ? 'warn' : '' });
        }
        if (a.no_fly > 0) { f.push({ icon: 'fa-ban', text: 'A “do not fly” report to read', tone: 'bad' }); }
        else if (a.defects > 0) { f.push({ icon: 'fa-tools', text: a.defects + ' defect' + (a.defects > 1 ? 's' : '') + ' to read', tone: 'warn' }); }
        else { f.push({ icon: 'fa-check', text: 'No open defects', tone: 'good' }); }
        if (a.check && a.check.needed === 'transit') {
            // a_at is UTC (the server reads the check through its own clock, 12 Dec 2026): said so
            f.push({ icon: 'fa-clipboard-check', text: 'Transit check only (Check A done ' + (a.check.a_at ? 'at ' + a.check.a_at + ' UTC' : 'today') + ')', tone: 'good' });
        } else if (a.check && a.check.needed === 'check_a') {
            f.push({ icon: 'fa-clipboard-check', text: 'First flight today: Check A to do' });
        }
        a._facts = f;

        if (a.state === 'booked') {
            var hf = first(a.held.by);
            a._askTitle = a.registration + ' is booked for ' + a.held.by + ' from ' + a.held.from + ' until ' + a.held.to + '. Are you sure?';
            a._askText = 'Take it only if it is already back, or you have agreed it with ' + hf + ' or with the ops team. Their booking is not changed. ' + hf + ' and the ops team are told you took it.';
        } else if (a.state === 'out') {
            a._askTitle = a.registration + ' has not been booked in from its last flight (' + a.out.by + (a._outAt ? ', out at ' + a._outAt : '') + '). Are you sure?';
            a._askText = 'Take it only if it is on the ground and you have spoken to ' + first(a.out.by) + '. Its meter reading is not in yet, so you read the meter yourself.';
        }
    }

    // ── the list: a search, a chip per type, groups (folded only in a long list) ──
    function norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
    function matches(a, q) {
        var n = norm(q);
        if (!n) { return true; }
        var reg = norm(a.registration);
        return [reg, reg.slice(1), norm(a.type), norm(a.model)].some(function (h) { return h.indexOf(n) > -1; });
    }
    function find(planeId) {
        if (!vm.o || planeId === null) { return null; }
        for (var i = 0; i < vm.o.fleet.length; i++) { if (vm.o.fleet[i].plane_id === planeId) { return vm.o.fleet[i]; } }
        return null;
    }

    function refresh() {
        if (!vm.o) { return; }
        var fleet = vm.o.fleet, old = vm.o.from, q = String(vm.q || '').trim(), ty = vm.ty || '';
        var fold = fleet.length >= FOLD_FROM;
        vm.qText = q;
        vm.filtering = !!(q || ty);
        vm.picked = find(vm.pick);
        vm.anyFree = fleet.some(function (a) { return a.can_take && a.state === 'free'; });
        vm.anyTakeable = fleet.some(function (a) { return a.can_take; });

        // a chip per type: the booked type first, then the ones the club has most of
        var count = {};
        fleet.forEach(function (a) { if (a.type) { count[a.type] = (count[a.type] || 0) + 1; } });
        vm.types = Object.keys(count).sort(function (x, y) {
            var sx = norm(x) === norm(old.type) ? 0 : 1, sy = norm(y) === norm(old.type) ? 0 : 1;
            return (sx - sy) || (count[y] - count[x]) || (x < y ? -1 : 1);
        }).map(function (t) { return { t: t, n: count[t], label: norm(t) === norm(old.type) ? t + ' · same as ' + old.registration : t }; });
        if (ty && !count[ty]) { ty = vm.ty = ''; vm.filtering = !!q; }

        var vis = fleet.filter(function (a) { return matches(a, q) && (!ty || a.type === ty); });   // the server's order: closest first
        vm.visCount = vis.length;
        var free = function (a) { return a.can_take && a.state === 'free'; };
        var same = vis.filter(function (a) { return free(a) && a.same_type; });
        var other = vis.filter(function (a) { return free(a) && !a.same_type; });
        var taken = vis.filter(function (a) { return a.can_take && a.state !== 'free'; });
        var off = vis.filter(function (a) { return !a.can_take; });

        vm.groups = [];
        group('same', 'fa-check-circle', 'Free for your slot · same type' + (old.type ? ' (' + old.type + ')' : ''), '', same, 3, function (n) { return 'Show ' + n + ' more of the same type'; });
        group('other', 'fa-check-circle', 'Free for your slot · another type', 'The price and the check can differ', other, 3, function (n) { return 'Show ' + n + ' more free aircraft'; });
        group('taken', 'fa-user-clock', 'Booked during your slot', 'It may already be back', taken, vm.anyFree ? 0 : 3, function (n) {
            return taken.length === n ? 'Show the ' + n + ' aircraft that ' + (n === 1 ? 'is' : 'are') + ' booked' : 'Show ' + n + ' more that are booked';
        });
        group('off', 'fa-ban', 'Cannot be taken', '', off, 0, function (n) { return 'Show the ' + n + ' that cannot be taken, and why'; });

        function group(key, icon, label, note, list, limit, moreText) {
            if (!list.length) { return; }
            var shown = list;
            if (fold && !vm.filtering && !vm.more[key] && list.length > limit) {
                shown = list.slice(0, limit);
                if (vm.picked && list.indexOf(vm.picked) > -1 && shown.indexOf(vm.picked) < 0) { shown = shown.concat([vm.picked]); }   // the chosen one stays in view
            }
            var hidden = list.length - shown.length;
            vm.groups.push({ key: key, icon: icon, label: label, note: note, total: list.length, shown: shown, hidden: hidden, moreText: hidden ? moreText(hidden) : '' });
        }

        vm.effects = effects();
    }

    // what the switch does, as the list under the cards
    function effects() {
        var o = vm.o, old = o.from.registration, a = vm.picked, n = a ? a.registration : 'the aircraft you choose', li = [];
        function b(t) { return { b: true, t: t }; }
        function s(t) { return { t: t }; }
        if (o.booking.booked_out) {
            li.push({ icon: 'fa-undo', parts: [b(old + ':'), s(' your book-out is cancelled. No flight is recorded on it and nothing is charged.')] });
        }
        if (vm.why === 'fault') {
            li.push({ icon: 'fa-tools', parts: [b(old + ':'), s(' what you found goes on its defect list, where the club sees it'
                + (vm.noFly ? ' marked “do not fly”. The next crew is shown it before they can book out.' : ' and the next crew reads it at book-out.'))] });
        }
        li.push({ icon: 'fa-exchange-alt', parts: [b('Your booking'), s(' moves to '), b(n), s(': same time, same people, same lesson. ' + old + ' becomes free in the diary for ' + vm.slot + '.')] });
        if (o.booking.booked_out && o.airfield && o.airfield.lines > 0) {
            var names = (o.airfield.names || []).filter(function (x) { return !!x; }).join(' and ') || 'The airfield';
            li.push({ icon: 'fa-broadcast-tower', parts: [b(names), s(' is told ' + old + ' is not flying. Your new book-out is sent when you book out ' + (a ? a.registration : 'the new aircraft') + '.')] });
        }
        if (a && a.needs_ack) {
            var who = a.state === 'booked' ? a.held.by : a.out.by;
            li.push({ icon: 'fa-user-clock', parts: a.state === 'booked'
                ? [b(who), s('’s booking on ' + a.registration + ' is not changed. ' + first(who) + ' and the club’s ops team are told you took the aircraft.')]
                : [b(who), s(' and the club’s ops team are told you took ' + a.registration + ' before it was booked in.')] });
        }
        li.push({ icon: 'fa-clipboard-check', parts: [b('Next:'), s(' you read ' + (a ? a.registration + '’s' : 'its') + ' status and defects, do its check if it needs one, and book out.')] });
        return li;
    }

    function choose(a) {
        if (!a.can_take) { return; }
        if (vm.pick !== a.plane_id) { vm.pick = a.plane_id; vm.ack = false; }
        vm.problem = null;
        refresh();
    }

    // Enter in the search takes the aircraft when only one can be taken
    function searchKey(e) {
        if (e.keyCode !== 13) { return; }
        e.preventDefault();
        var one = [];
        vm.groups.forEach(function (g) { g.shown.forEach(function (a) { if (a.can_take) { one.push(a); } }); });
        if (one.length === 1) { choose(one[0]); }
    }
    function focusSearch() { $timeout(function () { var el = $window.document.getElementById('swa-q'); if (el) { el.focus(); } }, 0, false); }

    function ready() {
        return !!(vm.why && !vm.textMissing() && vm.picked && (!vm.picked.needs_ack || vm.ack));
    }

    function go() {
        if (vm.busy) { return; }
        if (!ready()) {
            vm.showErr = true;
            var id = (!vm.why || vm.textMissing()) ? 'swa-why' : 'swa-which';
            $timeout(function () { var el = $window.document.getElementById(id); if (el && el.scrollIntoView) { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }, 0, false);
            return;
        }
        vm.busy = true; vm.problem = null;
        var a = vm.picked;
        SwitchV2Data.Switch(bookingId, {
            plane_id: a.plane_id, from_plane_id: vm.o.from.plane_id,
            why: vm.why, text: String(vm.text || '').trim(), no_fly: (vm.why === 'fault' && vm.noFly) ? 1 : 0, ack: vm.ack ? 1 : 0
        }).then(function (data) {
            vm.busy = false;
            if (data && data.success) {
                ToastService.success('Now on ' + data.to.registration, 'Read its status, do its check and book out.', { confetti: false });
                $state.go('dashboard.my_account.bookout_with_booking', { booking_id: bookingId });
                return;
            }
            // the diary moved while they were choosing: say so, and show the list as it is now
            vm.problem = text(data && data.message) || 'The aircraft could not be changed. Nothing was changed.';
            ToastService.handledInline();
            vm.showErr = true;
            load(true).then(function () {
                $timeout(function () { $window.scrollTo(0, 0); }, 0, false);
            });
        });
    }

    function back() {
        if (vm.busy) { return; }
        if (vm.o && vm.o.booking && !vm.o.booking.booked_out) { $state.go('dashboard.my_account.bookout_with_booking', { booking_id: bookingId }); }
        else { $state.go('dashboard.my_account'); }
    }

    // ── words ──
    function text(m) { if (!m) { return ''; } if (typeof m === 'string') { return m; } return m.message || m.error || ''; }
    function first(n) { return String(n || '').split(' ')[0]; }
    function hm(s) { return (typeof s === 'string' && s.length >= 16) ? s.substr(11, 5) : ''; }                 // club wall-clock: the digits as stored
    // a UTC stamp (when the other crew booked out) on the club's clock; today / tomorrow on it too (TaClock, 12 Dec 2026:
    // these were the device's own zone and day)
    function localHm(utc) { return utc ? TaClock.clubOf(utc).slice(11, 16) : ''; }
    function dayWord(s) {
        var d = String(s || '').substr(0, 10), now = TaClock.club(), today = now.format('YYYY-MM-DD');
        if (d === today) { return 'today'; }
        if (d === now.clone().add(1, 'day').format('YYYY-MM-DD')) { return 'tomorrow'; }
        var m = moment(d, 'YYYY-MM-DD');
        return m.isValid() ? 'on ' + m.format('ddd D MMM') : '';
    }
    function backWord(until) {
        var m = moment(String(until).replace(' ', 'T'));
        if (!m.isValid()) { return ''; }
        return m.format('YYYY-MM-DD') === TaClock.clubToday() ? 'at ' + m.format('HH:mm') : m.format('ddd D MMM');
    }
}
