/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Fleet · PLANNED MAINTENANCE (owner, 9 Dec 2026: "book an aircraft out for maintenance, ie: it needs a 50h
   check which is booked in for Friday this week and it'll take 6 hours … known maintenance bookings for the aircraft"; the same
   day: "the option to 'put bookings on waiting list' or 're-allocate affected bookings to other aircraft of the same type when
   possible'"). Server: Models\PlannedMaintenance through Models\McFleet (backend ops/design_endpoints/planned_maintenance.md).

   ONE dialog for every place that books maintenance ahead (views/v2/mc_fleet/_plan_dialog.html, styles .flt-plan* in
   css/v2/mc-fleet.css):
     <flt-plan-dialog ng-if="vm.plan" plan="vm.plan" on-close="vm.plan = null" on-saved="vm.planSaved(result)">
       plan = { club: id, plane: id | null (null = chosen in the dialog), fixed: true (the aircraft can't be changed),
                item: the planned maintenance being changed ({booking_id, from, until, what, notes, …}) | null,
                day: 'YYYY-MM-DD' (the day it starts on, default tomorrow), what: words to start with (a new one only) }
   Used by Maintenance › What's due (the bar's "Book maintenance"), one aircraft's maintenance (its Planned maintenance card), the
   v2 scheduler (its bar button and the booking card's Change). Bookings in the way: the office CHOOSES each time (neither option
   chosen at first): move them to another aircraft of the same type where one is free, or put them on the waiting list; a tick
   then says what will happen. FltPlan holds the words the three places share.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ FltPlan — the planned-maintenance words every place uses ═════════════ */
app.factory('FltPlan', FltPlan);
FltPlan.$inject = ['McFmt', 'FltCore'];
function FltPlan(McFmt, FltCore) {
    return { minutes: minutes, lenWords: lenWords, win: win, line: line, whatList: whatList, isEod: isEod, outcomeWords: outcomeWords, cancelWords: cancelWords };

    /* the end of a day ("23:59", "23:59:59", "24:00") counts as the next midnight, as the server stores it (23:59:59) */
    function isEod(s) { var t = String(s || '').replace('T', ' ').slice(11, 16); return t === '23:59' || t === '24:00'; }
    function ms(s, end) {
        var d = McFmt.pd(String(s || '').replace(' 24:00', ' 00:00'));
        if (!d) { return null; }
        var t = d.getTime();
        if (end && / 24:00/.test(String(s))) { t += 86400000; }
        else if (end && isEod(s)) { t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(); }
        return t;
    }
    /* wall-clock minutes between two 'YYYY-MM-DD HH:MM[:SS]' (a summer-time change never adds or loses an hour here) */
    function minutes(from, until) {
        var a = ms(from), b = ms(until, true);
        if (a === null || b === null) { return null; }
        var da = new Date(a), db = new Date(b);
        var wa = Date.UTC(da.getFullYear(), da.getMonth(), da.getDate(), da.getHours(), da.getMinutes());
        var wb = Date.UTC(db.getFullYear(), db.getMonth(), db.getDate(), db.getHours(), db.getMinutes());
        return Math.round((wb - wa) / 60000);
    }
    /* "6 hours" · "16 days" · "1 day 4 hours" · "2 hours 30 minutes" */
    function lenWords(min) {
        min = +min || 0;
        if (min <= 0) { return ''; }
        var d = Math.floor(min / 1440), h = Math.floor((min % 1440) / 60), m = min % 60, out = [];
        if (d) { out.push(McFmt.plural(d, 'day')); }
        if (h) { out.push(McFmt.plural(h, 'hour')); }
        if (m && !d) { out.push(McFmt.plural(m, 'minute')); }
        return out.join(' ') || McFmt.plural(m, 'minute');
    }
    /* a day, with its year when it is not this year ("Sun 10 Jan 2027") */
    function day(s) { return String(s || '').slice(0, 4) === McFmt.today().slice(0, 4) ? McFmt.day(s) : McFmt.dayLong(s); }
    /* "Fri 11 Dec 09:00 to 15:00" · "Sun 10 Jan 2027 to Mon 25 Jan 2027" (whole days) · "Fri 11 Dec 18:00 to Sat 12 Dec 09:00" */
    function win(from, until) {
        var f = String(from || ''), u = String(until || ''), same = f.slice(0, 10) === u.slice(0, 10), ft = McFmt.time(f), eod = isEod(u);
        if (ft === '00:00' && eod) { return same ? 'all day ' + day(f) : day(f) + ' to ' + day(u); }
        var ut = eod ? 'the end of the day' : McFmt.time(u);
        if (same) { return day(f) + ' ' + ft + ' to ' + ut; }
        return day(f) + ' ' + ft + ' to ' + (eod ? 'the end of ' + day(u) : day(u) + ' ' + McFmt.time(u));
    }
    /* What's due's quiet line: "Maintenance booked · Fri 11 Dec 09:00 to 15:00 · 50-hour check" */
    function line(p) { return (p.current ? 'In maintenance now' : 'Maintenance booked') + ' · ' + win(p.from, p.until) + (p.what ? ' · ' + p.what : ''); }
    /* the app's own check types (FltCore.CHECK), the one that is due marked; anything else is typed (mc-pick `free`) */
    function whatList(next) {
        return FltCore.CHECK_KEYS.map(function (k) {
            var c = FltCore.CHECK[k];
            return { v: c.t, t: c.t, s: k === next ? 'The one that is due' : (c.hours ? 'Usually every ' + c.hours + ' h or ' + c.months + ' months' : 'Between the scheduled checks'), ic: c.ic };
        });
    }
    /* the toast after a save: "2 bookings moved to G-BSDP, 1 to the waiting list. Their members are e-mailed." */
    function outcomeWords(d) {
        var re = (d && d.reallocated) || [], wt = (d && d.waiting) || [], parts = [];
        if (re.length) {
            var regs = re.map(function (x) { return x.to_registration; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
            parts.push(McFmt.plural(re.length, 'booking') + ' moved to ' + (regs.length === 1 ? regs[0] : 'other aircraft of the same type'));
        }
        if (wt.length) { parts.push((re.length ? wt.length : McFmt.plural(wt.length, 'booking')) + ' to the waiting list'); }
        var s = parts.length ? parts.join(', ') + '. Their members are e-mailed.' : '';
        if (d && d.promoted && d.promoted.length) { s += (s ? ' ' : '') + McFmt.plural(d.promoted.length, 'waiting booking') + (d.promoted.length === 1 ? ' came' : ' came') + ' back.'; }
        return s;
    }
    /* what cancelling says: "2 bookings on the waiting list come back. The 3 moved to other aircraft stay there." */
    function cancelWords(p) {
        var cb = +(p && p.comes_back) || 0, mv = +(p && p.moved_away) || 0, out = [];
        out.push(cb ? McFmt.plural(cb, 'booking') + ' on the waiting list ' + (cb === 1 ? 'comes' : 'come') + ' back.' : 'No booking on the waiting list comes back.');
        if (mv) { out.push((mv === 1 ? 'The one' : 'The ' + mv) + ' moved to ' + (mv === 1 ? 'another aircraft stays' : 'other aircraft stay') + ' there.'); }
        return out.join(' ');
    }
}

/* ═════════════ <flt-plan-dialog> ═════════════ */
app.directive('fltPlanDialog', fltPlanDialogDirective);
fltPlanDialogDirective.$inject = ['$timeout', 'McFleetV2Data', 'FltPage', 'FltCore', 'FltPlan', 'McFmt', 'ToastService'];
function fltPlanDialogDirective($timeout, McFleetV2Data, FltPage, FltCore, FltPlan, McFmt, ToastService) {
    return {
        restrict: 'E',
        scope: { plan: '=', onClose: '&', onSaved: '&' },
        templateUrl: 'views/v2/mc_fleet/_plan_dialog.html',
        link: function (scope) {
            var D = McFleetV2Data, P = scope.plan || {}, pseq = 0, ptimer = null, sig = '';
            var item = P.item && P.item.booking_id ? P.item : null;
            var tomorrow = McFmt.addDays(McFmt.today(), 1);
            var day = P.day && P.day >= McFmt.today() ? P.day : tomorrow;
            scope.F = FltCore; scope.fmt = McFmt; scope.T = FltPlan;
            var s = scope.s = { club: +P.club || 0, edit: !!item, item: item, fixed: !!(P.fixed || item), step: 'form', err: {}, msg: null,
                pv: null, pvErr: null, checking: false, ack: false, affected: null, rows: [], acList: [], row: null, run: 0 };
            var x = scope.x = { plane: P.plane ? String(P.plane) : '', what: '', notes: '', whole: false, from: day, fromT: '09:00', until: day, untilT: '15:00' };
            if (!item && P.what) { x.what = String(P.what); }   /* one aircraft's "Book maintenance": the next check's words */
            if (item) {
                x.what = item.what || ''; x.notes = item.notes || '';
                x.from = String(item.from).slice(0, 10); x.fromT = McFmt.time(item.from);
                x.until = String(item.until).slice(0, 10); x.untilT = FltPlan.isEod(item.until) ? '23:59' : McFmt.time(item.until);
                x.whole = !!item.whole_days || (x.fromT === '00:00' && FltPlan.isEod(item.until));
                if (x.whole) { x.fromT = '09:00'; x.untilT = '15:00'; }
            }
            s.futureOpts = { min: McFmt.today() };
            s.whatList = FltPlan.whatList(null);

            /* the club's fleet: the aircraft picker and the chosen aircraft's facts */
            FltPage.fleet(s.club).then(function (d) {
                s.rows = (d && d.rows) || [];
                s.acList = s.rows.map(function (r) {
                    var nx = (r.planned || [])[0];
                    return { id: String(r.id), reg: r.reg, type: r.type, model: r.model, c: r.c, sub: nx ? FltPlan.line(nx) : r.st.label };
                });
                pickRow();
            });
            function pickRow() {
                s.row = s.rows.filter(function (r) { return String(r.id) === String(x.plane); })[0] || null;
                s.whatList = FltPlan.whatList(s.row && s.row.m ? s.row.m.next_check_type : null);
            }
            scope.reg = function () { return s.row ? s.row.reg : (item && s.pv ? s.pv.registration : (s.pv ? s.pv.registration : '')); };

            /* the window the server is sent: 'YYYY-MM-DD HH:MM'; "Whole days" = 00:00 of the first day to the end of the last */
            function fromStr() { return x.from && (x.whole || x.fromT) ? x.from + ' ' + (x.whole ? '00:00' : x.fromT) : ''; }
            function untilStr() { return x.until && (x.whole || x.untilT) ? x.until + ' ' + (x.whole ? '24:00' : x.untilT) : ''; }
            scope.minutes = function () { var f = fromStr(), u = untilStr(); return f && u ? FltPlan.minutes(f, u) : null; };
            scope.lenWords = function () { var m = scope.minutes(); return m > 0 ? FltPlan.lenWords(m) : ''; };
            scope.winWords = function () { var f = fromStr(), u = untilStr(); return f && u && scope.minutes() > 0 ? FltPlan.win(f, u.replace(' 24:00', ' 23:59')) : ''; };
            /* what the window is wrong with, said on its field before anything is asked */
            function localErr() {
                var e = {};
                if (!x.from) { e.from = 'Choose the day it starts.'; }
                else if (!x.whole && !x.fromT) { e.from = 'Choose the time it starts.'; }
                if (!x.until) { e.until = 'Choose the day it ends.'; }
                else if (!x.whole && !x.untilT) { e.until = 'Choose the time it ends.'; }
                var m = scope.minutes();
                if (!e.from && !e.until && m !== null && m <= 0) { e.until = 'The end must be after the start.'; }
                return e;
            }
            scope.dayChanged = function (k) {
                /* the end follows the start while it would be before it */
                if (k === 'from' && x.from && (!x.until || x.until < x.from)) { x.until = x.from; }
                s.err[k] = null;
            };

            /* ── the preview: who is in the way, as the window changes (debounced, the latest wins) ── */
            function body() {
                var b = { from: fromStr(), until: untilStr() };
                if (item) { b.booking_id = item.booking_id; }
                return b;
            }
            function schedule() {
                if (ptimer) { $timeout.cancel(ptimer); }
                var le = localErr();
                if (!x.plane || le.from || le.until) { pseq++; s.checking = false; s.pv = null; s.pvErr = null; return; }
                s.checking = true;
                ptimer = $timeout(run, 350);
            }
            function run() {
                var seq = ++pseq;
                D.planPreview(s.club, +x.plane, body()).then(function (d) {
                    if (seq !== pseq || scope.$$destroyed) { return; }
                    s.checking = false;
                    if (!d || d.success === false) {
                        s.pv = null;
                        if (d && d.field && (d.field === 'from' || d.field === 'until')) { s.err[d.field] = d.message; s.pvErr = null; }
                        else { s.pvErr = (d && d.message) || 'Who is in the way could not be worked out. Try again.'; }
                        return;
                    }
                    s.pvErr = null; s.err.from = null; s.err.until = null;
                    var ns = (d.moves || []).map(function (m) { return m.booking_id; }).join(',');
                    if (ns !== sig) { sig = ns; s.ack = false; if (!d.move_count) { s.affected = null; } }
                    s.pv = d;
                    outcomes();
                });
            }
            scope.$watch(function () { return [x.plane, x.from, x.fromT, x.until, x.untilT, x.whole ? 1 : 0].join('|'); }, function (n, o) {
                if (n !== o) { pickRow(); }
                schedule();
            });
            scope.planeChanged = function () { s.err.plane = null; };

            /* the two options and what each would do here, in numbers */
            scope.moves = function () { return (s.pv && s.pv.moves) || []; };
            scope.optWords = function (k) {
                var o = s.pv && s.pv.options ? s.pv.options[k] : null, n = s.pv ? s.pv.move_count : 0;
                if (!o) { return ''; }
                if (k === 'waiting_list') { return n === 1 ? 'Put it on the waiting list' : 'Put all ' + n + ' on the waiting list'; }
                if (!o.reallocated) { return 'None can move: ' + (n === 1 ? 'it goes' : 'all ' + n + ' go') + ' to the waiting list'; }
                var regs = (s.pv.moves || []).filter(function (m) { return m.to; }).map(function (m) { return m.to.registration; })
                    .filter(function (v, i, a) { return a.indexOf(v) === i; });
                return (o.reallocated === n ? (n === 1 ? 'It moves' : 'All ' + n + ' move') : o.reallocated + ' ' + (o.reallocated === 1 ? 'moves' : 'move'))
                    + ' to ' + (regs.length === 1 ? regs[0] : 'other ' + scope.typeWord() + 's')
                    + (o.waiting ? ', ' + o.waiting + ' ' + (o.waiting === 1 ? 'goes' : 'go') + ' to the waiting list' : '');
            };
            scope.typeWord = function () { return (s.row && s.row.type) || 'aircraft of the same type'; };
            scope.choose = function (k) { s.affected = k; s.err.affected = null; s.ack = false; outcomes(); };
            /* each booking's outcome under the option chosen, kept on the row (m._out): a function handing ng-if a new object
               on every digest loops the digest */
            function outcomes() {
                angular.forEach((s.pv && s.pv.moves) || [], function (m) {
                    if (!s.affected) { m._out = null; return; }
                    if (s.affected === 'reallocate' && m.to) { m._out = { k: 'moved', t: 'Moves to ' + m.to.registration }; return; }
                    m._out = { k: 'wait', t: m.waiting ? 'One place further down the waiting list' : 'Waiting list', why: s.affected === 'reallocate' ? m.why : '' };
                });
            }
            /* the tick's sentence and the button's words say what will happen */
            scope.ackWords = function () {
                var pv = s.pv || {}, n = pv.move_count || 0, o = pv.options && s.affected ? pv.options[s.affected] : null;
                if (!o) { return ''; }
                var who = pv.people === 1 ? 'the member' : 'the members';
                if (s.affected === 'reallocate' && o.reallocated) {
                    return 'Yes, move ' + (o.reallocated === 1 ? 'that booking' : 'those ' + o.reallocated + ' bookings') + ' to another ' + scope.typeWord()
                        + (o.waiting ? ', put ' + (o.waiting === 1 ? 'the other one' : 'the other ' + o.waiting) + ' on the waiting list' : '') + ', and e-mail ' + who;
                }
                return 'Yes, put ' + (n === 1 ? 'that booking' : 'those ' + n + ' bookings') + ' on the waiting list and e-mail ' + who;
            };
            scope.goWords = function () {
                if (s.edit) { return 'Save the changes'; }
                var r = scope.reg(), w = scope.winWords();
                return 'Book maintenance' + (r ? ' for ' + r : '') + (w ? ' · ' + w : '');
            };
            scope.blocked = function () { return s.checking || !s.pv || (s.pv.move_count > 0 && (!s.affected || !s.ack)); };

            /* ── save ── */
            function focusErr() {
                $timeout(function () {
                    var el = document.querySelector('.flt-plan .ta-field--error input, .flt-plan .ta-field--error textarea, .flt-plan .ta-field--error button');
                    if (el) { try { el.focus({ preventScroll: false }); } catch (e) { el.focus(); } }
                }, 30);
            }
            scope.save = function () {
                if (s.step === 'busy') { return; }
                s.err = angular.extend({}, localErr()); s.msg = null;
                if (!x.plane) { s.err.plane = 'Choose the aircraft.'; }
                if (!String(x.what || '').trim()) { s.err.what = 'Say what the maintenance is, for example a 50-hour check.'; }
                else if (String(x.what).trim().length > 80) { s.err.what = 'Keep it to 80 characters. Anything longer goes in the notes.'; }
                if (String(x.notes || '').length > 2000) { s.err.notes = 'The notes can be at most 2000 characters.'; }
                if (s.pv && s.pv.move_count > 0) {
                    if (!s.affected) { s.err.affected = 'Choose what happens to the ' + (s.pv.move_count === 1 ? 'booking' : 'bookings') + ' in the way.'; }
                    else if (!s.ack) { s.err.ack = 'Tick to say you understand what happens to them.'; }
                }
                if (Object.keys(s.err).some(function (k) { return !!s.err[k]; })) { focusErr(); return; }
                if (s.checking || !s.pv) { s.msg = 'Still checking who is in the way. Try again in a moment.'; return; }
                var b = body(); delete b.booking_id;
                b.what = String(x.what).trim(); b.notes = String(x.notes || '').trim();
                if (s.pv.move_count > 0) { b.affected = s.affected; b.understood = !!s.ack; }
                var n = s.pv.move_count || 0;
                s.steps = n ? [s.edit ? 'Changing the booking' : 'Booking the aircraft out', s.affected === 'reallocate' ? 'Moving the bookings in the way' : 'Moving them to the waiting list', 'E-mailing the members']
                    : [s.edit ? 'Changing the booking' : 'Booking the aircraft out', 'Updating the scheduler'];
                s.step = 'busy'; s.run = 0;
                var t = $timeout(function () { if (s.step === 'busy') { s.run = 1; } }, 500);
                var go = s.edit ? D.planChange(s.club, item.booking_id, b) : D.planBook(s.club, +x.plane, b);
                go.then(function (d) {
                    $timeout.cancel(t);
                    if (!d || d.success === false) {
                        ToastService.handledInline();
                        s.step = 'form';
                        var f = d && d.field;
                        if (d && d.error === 'CONFIRM_REQUIRED') { s.err.ack = d.message || 'Bookings are in the way: tick to say you understand.'; s.ack = false; run(); }
                        else if (f === 'from' || f === 'until' || f === 'what' || f === 'notes' || f === 'affected') { s.err[f] = d.message; }
                        else if (f === 'understood') { s.err.ack = d.message; }
                        else { s.msg = (d && d.message) || 'Nothing was saved. Please try again.'; }
                        focusErr();
                        return;
                    }
                    s.run = s.steps.length - 1;
                    var reg = d.registration || scope.reg(), w = d.booking ? FltPlan.win(d.booking.from, d.booking.until) : scope.winWords();
                    ToastService.success(s.edit ? 'Maintenance changed' : 'Maintenance booked for ' + reg, (s.edit ? reg + ' · ' : '') + w + '. ' + FltPlan.outcomeWords(d));
                    $timeout(function () { scope.onSaved({ result: d }); }, 350);
                });
            };
            scope.close = function () { if (s.step === 'busy') { return; } scope.onClose(); };
            scope.$on('$destroy', function () { if (ptimer) { $timeout.cancel(ptimer); } pseq++; });
        }
    };
}
