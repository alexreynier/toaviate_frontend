// ─────────────────────────────────────────────────────────────────────────
// Scheduler v2 modals ($uibModal, opened by SchedulerV2Controller):
//   SchedulerBookingCardController  — views/modals/scheduler_booking_card.html
//   SchedulerConflictController     — views/modals/scheduler_conflict.html (v1's booking_errors dialog, restyled)
//   WaitingRequestFormController    — views/modals/waiting_request_form.html (member)
//   WaitingRequestsPanelController  — views/modals/waiting_requests_panel.html (staff: first-come-first-served queue, one day / everyone; status per date)
// Contract: backend FRONTEND_SCHEDULER_V2_GUIDE.md §1 / §2 / §5.
// ─────────────────────────────────────────────────────────────────────────

// ═══════════════════════════════════════════════════════════════════════
// Booking card
// ═══════════════════════════════════════════════════════════════════════
app.controller('SchedulerBookingCardController', SchedulerBookingCardController);
SchedulerBookingCardController.$inject = ['$scope', '$uibModalInstance', 'SchedulerV2Service', 'BookingService', 'CancellationFeesService', 'ToastService', 'bookingId', 'ctx', 'McClub', '$state', 'McFleetV2Data', 'FltPlan'];
function SchedulerBookingCardController($scope, $uibModalInstance, SchedulerV2Service, BookingService, CancellationFeesService, ToastService, bookingId, ctx, McClub, $state, McFleetV2Data, FltPlan) {
    var vm = this;
    vm.ctx = ctx || {};
    vm.loading = true;
    vm.error = null;
    vm.b = null;
    vm.step = 'card';            // 'card' | 'cancel'
    vm.cancelling = false;

    // The reasons + the club's cancellation fees come from <cancel-reason-fields> (CancellationFeesService.Policy):
    // v1's reasons verbatim, plus "Late cancellation" / "No-show" for club staff.
    vm.cancel = { reason: '', notes: '' };
    vm.cancelPreset = null;
    vm.noShow = false;

    // What the chip already told us keeps the header meaningful while the detail loads.
    var summary = vm.ctx.summary || {};
    vm.kind = summary.kind || 'dual';
    vm.flown = SchedulerV2Service.flownAs(vm.kind, +summary.instructor_id > 0);   // a potential solo is flown dual first (below)
    load();

    function load() {
        vm.loading = true;
        vm.error = null;
        SchedulerV2Service.GetBooking(bookingId).then(function (data) {
            vm.loading = false;
            if (!data || !data.success) {
                // a 404 arrives as {message: {error:'NOT_FOUND'}, status: 404} (the service's handleError2)
                var code = data && (data.error || (data.message && data.message.error));
                vm.gone = (code === 'NOT_FOUND' || (data && data.status === 404));
                vm.error = vm.gone ? 'This booking is no longer on the schedule. It may have been cancelled or moved.'
                    : (textOf(data && data.message) || 'The booking could not be loaded.');
                return;
            }
            vm.b = data.booking || data;
            decorate(vm.b);
        });
    }

    function decorate(b) {
        b.aircraft = b.aircraft || {};
        b.instructor = b.instructor || null;
        b.pilot = b.pilot || {};
        vm.kind = b.kind || 'dual';
        // 29 Nov 2026 (the owner: a potential solo is "booked out DUAL for the first flight"): with its instructor on it, the card
        // says what is flown, "Dual lesson" (the dual icon and colour), and the Potential solo pill beside it is the lesson's marker
        vm.flown = SchedulerV2Service.flownAs(vm.kind, !!(b.instructor && (+b.instructor.id > 0 || b.instructor.name)));
        vm.kindLabel = SchedulerV2Service.kindLabel(vm.flown);
        vm.kindColour = SchedulerV2Service.kindColour(vm.flown);
        vm.acColour = b.aircraft.colour || '#94a3b8';
        vm.dateText = SchedulerV2Service.fmtLongDate(b.start);
        vm.rangeText = SchedulerV2Service.fmtRange(b.start, b.end);
        vm.durationText = SchedulerV2Service.fmtDuration(b.start, b.end);
        vm.isMaint = vm.kind === 'maint';
        // a ground session (owner, 9 Dec 2026): an instructor booked with no aircraft. The header says "Ground session" in place
        // of a registration; with nobody named (no_student, or its pilot is its own instructor) the card shows its title in
        // place of the pilot. Never Book out / Book in / No-show (the server sends those false; the card does not offer them).
        vm.isGround = SchedulerV2Service.isGround(b);
        vm.noStudent = vm.isGround && (b.no_student === true || (parseInt(b.pilot.id, 10) > 0 && b.instructor && parseInt(b.pilot.id, 10) === parseInt(b.instructor.id, 10)));
        // "Booked" placeholder: the club's booking_name_visibility hides this pilot from the viewer
        // (guide §1 matrix) — neutral avatar, no sub-line, and the backend has already blanked the
        // notes / passengers / contact / course, so none of those boxes render.
        vm.hiddenPilot = !vm.isMaint && !vm.noStudent && !(parseInt(b.pilot.id, 10) > 0);
        vm.pilotName = vm.hiddenPilot ? (b.pilot.name || 'Booked') : (b.pilot.full_name || b.pilot.name);
        vm.pilotInitials = vm.hiddenPilot ? '' : (b.pilot.initials || SchedulerV2Service.initials(b.pilot.full_name || b.pilot.name));
        vm.instructorInitials = b.instructor ? (b.instructor.code || SchedulerV2Service.initials(b.instructor.name)) : '';
        vm.instructorColour = (b.instructor && b.instructor.colour) || '#94a3b8';
        // "Student" only when the backend says so (pilot.is_student; an older payload without the flag keeps the old word)
        vm.pilotSub = vm.hiddenPilot ? '' : (vm.kind === 'dual' || vm.kind === 'solo' ? (b.course || (b.pilot.is_student === false ? '' : 'Student')) : (vm.kind === 'trial' ? 'Trial lesson' : (vm.kind === 'hire' ? 'Self-fly hire' : '')));
        vm.noInstructorSub = vm.kind === 'solo' ? 'Potential solo' : (vm.kind === 'hire' ? 'Self-fly hire' : (vm.kind === 'trial' ? 'To be assigned' : ''));
        // 29 Nov 2026 (skilltests, Fable 5.2 review): a skill test's booking says so — "PPL(A) skill test", the examiner in place
        // of "Instructor: None" — and an arranged one is changed or called off on the course's Skill test card (the server sends
        // can_edit / can_cancel false; course_id only to the club's admins and Ops staff, the link only while Manage Club is on
        // the booking's club)
        vm.skillTest = b.skill_test || null;
        if (vm.skillTest) {
            vm.kindLabel = vm.skillTest.title || 'Skill test';
            vm.pilotSub = vm.hiddenPilot ? '' : 'Student';
            vm.skillTestLink = +vm.skillTest.course_id > 0 && String(McClub.id('ops')) === String(b.club_id);
        }
        // Potential solo (bookings.solo OR the lesson's solo flag — guide §1): why it is one
        vm.soloTip = !b.solo ? '' : (b.solo_source === 'lesson' ? 'The lesson is a solo lesson' : 'Flagged as a potential solo by club staff');
        // BookedScheduler import references ("[BS:AE040641]") stay in the data but are not shown (owner, 9 Nov)
        vm.notes = String(b.description || b.notes || '').replace(/\[BS:[^\]]*\]/g, '').trim();
        if (vm.isGround) {
            // the title is the description with nobody named (CONTRACT §1); the day read's `title` already follows the club's name rule
            vm.groundTitle = String(b.title || (vm.noStudent ? vm.notes : '') || '').replace(/\[BS:[^\]]*\]/g, '').trim();
            vm.pilotSub = vm.hiddenPilot ? '' : (b.course || '');
            vm.groundLine = SchedulerV2Service.groundWords(vm.noStudent ? '' : (vm.hiddenPilot ? '' : vm.pilotName), vm.groundTitle);
            if (vm.noStudent && vm.notes === vm.groundTitle) { vm.notes = ''; }   // said once, as the title
        }
        vm.passengers = angular.isArray(b.passengers) ? b.passengers : [];
        vm.rentalItems = angular.isArray(b.rental_items) ? b.rental_items : [];
        // "Who has what" (Manage Club v2 › Rental items) is for the people who can open that page at the booking's club —
        // and only while that page would open ON the booking's club (it works on the Manage Club club, McClub.id: someone
        // with two clubs, looking at a booking of the other one, would land on the wrong club's day)
        vm.canRentalWho = vm.rentalItems.length > 0 && (McClub.staff() || McClub.holds(b.club_id, 'ops') || McClub.holds(b.club_id, 'accounting'))
            && String(McClub.id('ops') || McClub.id('accounting')) === String(b.club_id);
        // contact comes ONLY from the endpoint (club staff of the booking's club) — never inferred from a role. Final fix 15 (3 Dec
        // 2026): drawn by <ta-contact size="block"> right under the people (Call · Text · E-mail · Copy; a temporary member's real
        // details from BookedScheduler), and kept when nothing is held so the block can say so
        vm.contact = b.contact || null;
        vm.pilotFirst = String(vm.pilotName || '').trim().split(/\s+/)[0] || '';
        // 28 Nov 2026 (qreview): "Before this lesson" — sent to the club's instructors and admins only, like the contact details
        vm.beforeLine = b.before_line && b.before_link ? b.before_line : null;
        vm.beforeLink = b.before_link || null;
        var bookedParts = [];
        if (b.created_at) { bookedParts.push(SchedulerV2Service.fmtShortDate(b.created_at)); }
        if (b.booked_by) { bookedParts.push('by ' + b.booked_by); }
        vm.bookedText = bookedParts.join(' · ');
        // Every action is an endpoint flag (owner / booking's instructor / manager / super-admin
        // for edit + cancel; staff-only for the records link; staff + participants for history).
        vm.canEdit = !!b.can_edit;
        vm.canCancel = !!b.can_cancel;
        vm.canBookOut = !!b.can_book_out && !vm.isGround;
        vm.canRecordSolo = !vm.canBookOut && !vm.isGround && !!(b.solo_to_record && b.solo_to_record.can_record);   // 29 Nov 2026, round 2 (Models\SoloToRecord)
        vm.canBookIn = !!b.can_book_in && !vm.isGround;
        vm.canViewRecords = !!b.can_view_records && !vm.noStudent;
        vm.canViewHistory = !!b.can_view_history;
        vm.canMarkNoShow = !!b.can_mark_no_show && !vm.isGround;   // staff, booking started, never booked out (never a ground session)
        // planned maintenance (9 Dec 2026): what it is, when, how long, who booked it; the club's Ops area (maintenance.can_manage)
        // gets Change (the shared dialog, on the page) and Cancel maintenance INSTEAD of the ordinary Edit / Cancel. Nobody is offered
        // Book out on it (the server never sends can_book_out for a maintenance booking).
        // (planned = a maintenance booking of the aircraft itself; the booking panel's "Free flight" tick also makes a maint booking,
        // with its crew: that one keeps the card it had)
        vm.mx = (vm.isMaint && b.maintenance && b.maintenance.planned) ? b.maintenance : null;
        vm.mxManage = !!(vm.mx && vm.mx.can_manage);
        if (vm.mx) {
            vm.mxWhen = vm.mx.from && vm.mx.until ? FltPlan.win(vm.mx.from, vm.mx.until) : '';
            vm.mxLen = vm.mx.minutes ? FltPlan.lenWords(vm.mx.minutes) : (vm.durationText || '');
            vm.mxCancelWords = FltPlan.cancelWords(vm.mx);
            if (vm.mx.what) { vm.notes = ''; }   // said once, in the Maintenance block (what + notes)
        }
        if (vm.mxManage) { vm.canEdit = false; vm.canCancel = false; vm.canMarkNoShow = false; }
        // a maintenance booking's "pilot" is the person who booked it: no "How to reach" block (who booked it is said above)
        if (vm.mx) { vm.contact = null; }
        vm.statusLabel = SchedulerV2Service.statusLabel(b.status);
        vm.waiting = parseInt(b.waiting_list, 10) > 0;
        vm.inProgress = !!b.booked_out && !b.complete;
        vm.done = !!b.complete;
    }

    // ── actions (the page controller acts on the result) ──
    vm.edit = function () { $uibModalInstance.close({ action: 'edit', booking: vm.b }); };
    vm.bookOut = function () { $uibModalInstance.close({ action: 'bookout', booking: vm.b }); };
    vm.bookIn = function () { $uibModalInstance.close({ action: 'bookin', booking: vm.b }); };
    // Student records (staff) / booking history (staff + participants): the page controller
    // navigates once the modal has closed, so BACK on those pages returns to the scheduler.
    vm.trainingRecord = function () { $uibModalInstance.close({ action: 'records', booking: vm.b }); };
    vm.history = function () { $uibModalInstance.close({ action: 'history', booking: vm.b }); };
    // Rental items (23 Nov 2026): the club's staff (vm.contact is only sent to them) open "Who has what" on the booking's day
    vm.rentalWho = function () { $uibModalInstance.close({ action: 'rental', booking: vm.b }); };
    // "See what is set" → Before their next lesson (js/v2/qreview), for this booking; Back there returns to the scheduler
    vm.beforeOpen = function () {
        var l = vm.beforeLink;
        if (!l) { return; }
        $uibModalInstance.dismiss('before');
        $state.go('dashboard.v2.instructor_before_lesson', { student_id: l.student_id, club_id: l.club_id, booking_id: l.booking_id, from: 'scheduler' });
    };
    // 29 Nov 2026 (skilltests): the course's Skill test card, where a test's booking is changed or called off
    vm.skillTestOpen = function () {
        var t = vm.skillTest;
        if (!t || !(+t.course_id > 0)) { return; }
        $uibModalInstance.dismiss('skill_test');
        $state.go('dashboard.v2.mc_course', { course_id: +t.course_id, tab: 'req', open: 'st' });
    };
    // a booking that has gone (cancelled / moved elsewhere) → close AND refresh the schedule behind
    vm.close = function () { if (vm.gone) { $uibModalInstance.close({ action: 'refetch' }); } else { $uibModalInstance.dismiss('cancel'); } };
    vm.retry = load;

    // planned maintenance: Change opens the shared dialog on the page; Cancel is asked here, then POST …/maintenance_bookings/{id}/cancel
    vm.mxChange = function () { $uibModalInstance.close({ action: 'plan_change', booking: vm.b }); };
    vm.mxCancelAsk = function () { vm.step = 'mxcancel'; };
    vm.mxCancel = function () {
        if (vm.cancelling) { return; }
        vm.cancelling = true;
        McFleetV2Data.planCancel(vm.b.club_id, vm.b.id).then(function (d) {
            vm.cancelling = false;
            if (!d || d.success === false) {
                ToastService.handledInline();
                ToastService.error('Not cancelled', textOf(d && d.message) || 'The maintenance could not be cancelled. Try again.');
                return;
            }
            var back = (d.promoted || []).length, away = +d.moved_away || 0;
            ToastService.success(d.back_online ? (vm.b.aircraft.reg || 'The aircraft') + ' is back online' : 'Maintenance cancelled',
                (back ? back + (back === 1 ? ' waiting booking came' : ' waiting bookings came') + ' back.' : 'No waiting booking came back.')
                + (away ? ' ' + (away === 1 ? 'The one' : 'The ' + away) + ' moved to ' + (away === 1 ? 'another aircraft stays' : 'other aircraft stay') + ' there.' : ''), { confetti: false });
            $uibModalInstance.close({ action: 'refetch' });
        });
    };

    vm.startCancel = function () { vm.cancel = { reason: '', notes: '' }; vm.cancelPreset = null; vm.noShow = false; vm.step = 'cancel'; };
    vm.startNoShow = function () { vm.cancel = { reason: '', key: 'no_show', notes: '' }; vm.cancelPreset = 'no_show'; vm.noShow = true; vm.step = 'cancel'; };
    vm.backToCard = function () { vm.step = 'card'; };
    vm.clearErr = ToastService.clearFieldError;
    vm.confirmLabel = function () {
        if (vm.cancel.claim && vm.cancel.fee > 0) { return (vm.noShow ? 'Mark no-show' : 'Cancel') + ' & charge ' + CancellationFeesService.money(vm.cancel.fee, vm.cancel.currency); }
        return vm.noShow ? 'Mark as no-show' : 'Yes, cancel it';
    };
    vm.confirmCancel = function () {
        if (!vm.cancel.reason) {
            ToastService.warning('Pick a reason', 'Choose why this booking is being cancelled.');
            return;
        }
        if (vm.cancel.key === 'other' && !String(vm.cancel.notes || '').trim()) {
            ToastService.warning('Please specify', 'Add a short note explaining the cancellation.');
            ToastService.highlightField('sbk-cancel-notes');
            return;
        }
        vm.cancelling = true;
        // DELETE bookings/{id}?user_id=&reason=&notes= (the reason lands on the audit trail's "Deleted" entry and the
        // cancelled_bookings archive row), then — switch on + a fee for the reason — POST cancellations/{id}/claim.
        CancellationFeesService.CancelBooking(vm.ctx.userId, vm.b.id, vm.cancel).then(function (res) {
            vm.cancelling = false;
            if (!res.success) {
                ToastService.error(vm.noShow ? 'Not saved' : 'Not cancelled', textOf(res.message) || 'The booking could not be cancelled. Try again, or refresh the schedule.');
                return;
            }
            var title = vm.cancel.key === 'no_show' ? 'Marked as a no-show' : 'Booking cancelled';
            if (res.claim && res.claim.success) {
                ToastService.success(title, CancellationFeesService.outcomeText(res.claim, vm.cancel.currency), { confetti: false });
            } else if (res.claim) {
                ToastService.warning(title + ', fee not added', CancellationFeesService.outcomeText(res.claim) + ' You can claim it from Cancellations.');
            } else {
                ToastService.success(title, vm.cancel.key === 'no_show' ? 'The booking has been recorded as a no-show.' : 'It is off the schedule.', { confetti: false });
            }
            $uibModalInstance.close({ action: 'cancelled', booking: vm.b, reason: vm.cancel.reason, notes: vm.cancel.notes, fee: res.claim });
        });
    };

    // a message fit to show: never a server error page (HTML from a PHP fatal / 500), a raw code (NOT_FOUND) or a dump
    function textOf(m) { if (!m) { return ''; } if (typeof m === 'string') { return (/<[a-z!\/]/i.test(m) || /^[A-Z0-9_]+$/.test(m) || m.length > 300) ? '' : m; } return textOf(m.message || m.error || ''); }
    // passengers: the backend's invitation status in the panel's words
    vm.paxLabel = function (p) {
        var st = p && p.status;
        if (st === 'accepted' || st === 'member') { return 'Ready to fly'; }
        if (st === 'declined') { return 'Declined'; }
        return 'Invited';
    };
    vm.paxTone = function (p) {
        var st = p && p.status;
        if (st === 'accepted' || st === 'member') { return 'ok'; }
        if (st === 'declined') { return 'no'; }
        return 'wait';
    };
}

// ═══════════════════════════════════════════════════════════════════════
// Conflict / override dialog (v1 "Booking Error" popup, one modal)
// ═══════════════════════════════════════════════════════════════════════
app.controller('SchedulerConflictController', SchedulerConflictController);
SchedulerConflictController.$inject = ['$uibModalInstance', 'dialog'];
function SchedulerConflictController($uibModalInstance, dialog) {
    var vm = this;
    vm.d = dialog || {};
    vm.mode = vm.d.mode || 'conflict';                  // 'conflict' | 'question'
    vm.errors = vm.d.errors || [];
    vm.response = vm.d.response || {};
    vm.buttons = vm.d.buttons || [];
    vm.isArray = angular.isArray;
    // overrides already granted on earlier rounds (cumulative — see putWithOverrides)
    vm.granted = vm.d.granted || [];
    var FLAG_LABELS = { instructor_override: 'instructor availability', currency_override: 'currency', update_rental_items: 'rental items', rental_items_ack: 'rental items', payment_override: 'no payment method' };
    vm.grantedLabels = vm.granted.map(function (f) { return FLAG_LABELS[f] || f; }).join(', ');
    vm.hasOverride = false;
    for (var i = 0; i < vm.errors.length; i++) {
        if (vm.errors[i].button) { vm.hasOverride = true; }
        // the rental-items error carries an array; the others a string (ng-repeat over a string = dupes)
        vm.errors[i].rentals = (vm.errors[i].type === 'rental_items' && angular.isArray(vm.errors[i].api)) ? vm.errors[i].api : [];
    }
    // The API's detail is shown only when it adds something: v1's message already says
    // "is not available", so a bare "is not available" from the backend is noise.
    vm.detail = function (err) {
        if (!err || typeof err.api !== 'string') { return ''; }
        var api = err.api.trim(), msg = (err.message || '').toLowerCase();
        if (api.length < 25 && msg.indexOf(api.toLowerCase()) > -1) { return ''; }
        return api;
    };

    vm.override = function (flag) { $uibModalInstance.close(flag); };   // → evnt[flag] = true; re-PUT
    vm.answer = function (value) { $uibModalInstance.close(value); };
    vm.decline = function () { $uibModalInstance.dismiss('cancel'); };  // v1 decline_booking_change: revert
}

// ═══════════════════════════════════════════════════════════════════════
// Member: new waiting request + my requests
// ═══════════════════════════════════════════════════════════════════════
app.controller('WaitingRequestFormController', WaitingRequestFormController);
WaitingRequestFormController.$inject = ['$scope', '$uibModalInstance', '$timeout', 'WaitingRequestsService', 'MemberService', 'CourseService', 'ToastService', 'ctx', 'TaClock'];
function WaitingRequestFormController($scope, $uibModalInstance, $timeout, WaitingRequestsService, MemberService, CourseService, ToastService, ctx, TaClock) {
    var vm = this;
    vm.ctx = ctx || {};
    vm.enums = WaitingRequestsService.enums;
    vm.clubs = vm.ctx.clubs || [];
    // Staff mode (opened from the waiting-list panel): the request is for a MEMBER the
    // instructor / admin picks — the backend takes `user_id` from club staff only.
    vm.staff = !!vm.ctx.staff;
    vm.member = null;               // {user_id, first_name, last_name}
    vm.memberSearch = '';
    vm.members = [];
    vm.membersLoading = false;
    vm.tab = 'new';                 // 'new' | 'mine'
    vm.saving = false;
    vm.loadingMine = false;
    vm.mine = [];
    vm.changed = false;
    vm.labelOf = { kind: WaitingRequestsService.kindLabel, notice: WaitingRequestsService.noticeLabel, pref: WaitingRequestsService.preferenceLabel, status: WaitingRequestsService.statusLabel, tone: WaitingRequestsService.statusTone,
        dateTone: WaitingRequestsService.dateTone, dateStatus: WaitingRequestsService.dateLabel };
    // status lives per date (2026-11-05): "My requests" shows each day with its own state + the request's derived summary
    vm.liveDays = WaitingRequestsService.liveDays;
    vm.settledDays = function (r) { return ((r && r.dates) || []).length - WaitingRequestsService.liveDays(r); };

    vm.form = {
        club_id: vm.ctx.club_id || (vm.clubs.length ? parseInt(vm.clubs[0].id, 10) : null),
        kind: 'dual',
        plane_type: '',            // '' = any type
        instructor_id: '',         // '' = any instructor
        notice: '60',
        notes: '',
        course_id: null,           // batch 21: null = no particular course, else a live course of the club
        slots_needed: 1,           // batch 21: 2 = double slot (two club slots back to back)
        dates: []                  // [{date, preference}]
    };
    vm.fleetFor = function () {
        var out = [];
        angular.forEach(vm.ctx.fleet || [], function (f) { if (!vm.form.club_id || !f.club_id || String(f.club_id) === String(vm.form.club_id)) { out.push(f); } });
        return out;
    };
    vm.instructorsFor = function () {
        var out = [];
        angular.forEach(vm.ctx.instructors || [], function (i) { if (!vm.form.club_id || !i.club_id || String(i.club_id) === String(vm.form.club_id)) { out.push(i); } });
        return out;
    };
    vm.setKind = function (k) { vm.form.kind = k; if (k !== 'dual') { vm.form.instructor_id = ''; vm.instructor = null; vm.instructorSearch = ''; } };

    // ── course picker (batch 21): the club's live courses — the same courses/club list the booking panel and
    //    Find a slot v2 use; a club change empties the pick (a course belongs to one club) ──
    vm.courses = [];                // {id, title}
    vm.coursesLoading = false;
    var coursesFor = null;
    function loadCourses() {
        var cid = parseInt(vm.form.club_id, 10) || 0;
        if (!cid || coursesFor === cid) { return; }
        coursesFor = cid; vm.coursesLoading = true; vm.courses = [];
        CourseService.GetCoursesByClubId(cid).then(function (data) {
            if (coursesFor !== cid) { return; }
            vm.coursesLoading = false;
            var items = (data && data.items) ? data.items : (angular.isArray(data) ? data : []);
            vm.courses = (CourseService.sortByDisplayOrder ? CourseService.sortByDisplayOrder(items) : items)
                .filter(function (c) { return c && !(+c.deleted) && (!c.club_id || String(c.club_id) === String(cid)); })
                .map(function (c) { return { id: parseInt(c.id, 10), title: String(c.title || '').trim() }; });
            if (vm.form.course_id && !courseOf(vm.form.course_id)) { vm.form.course_id = null; }
        });
    }
    function courseOf(id) { for (var i = 0; i < vm.courses.length; i++) { if (vm.courses[i].id === parseInt(id, 10)) { return vm.courses[i]; } } return null; }
    // "PPL course · double slot" — for the confirmation toast; '' when neither is set
    function extrasLine() {
        var c = vm.form.course_id ? courseOf(vm.form.course_id) : null, out = [];
        if (c) { out.push(c.title); }
        if (vm.form.slots_needed === 2) { out.push('double slot'); }
        return out.join(' · ');
    }
    loadCourses();
    $scope.$watch('vm.form.club_id', function (n, o) { if (n !== o) { vm.form.course_id = null; loadCourses(); } });

    // ── staff: member picker — every CURRENT member of the chosen club, searched on the server as you type
    //    (members/search/{club}?q=; the old active_club list only held members with a paid tier) ──
    var searchSeq = 0, searchTimer = null, lastQ = null;
    vm.memberResults = [];
    function searchMembers(q) {
        var cid = parseInt(vm.form.club_id, 10) || 0;
        q = String(q || '').trim();
        if (!vm.staff || !cid) { return; }
        if (q.length < 2) { vm.memberResults = []; vm.membersLoading = false; lastQ = null; return; }
        if (q === lastQ) { return; }
        lastQ = q; vm.membersLoading = true;
        var seq = ++searchSeq;
        MemberService.SearchClubMembers(cid, q, 25).then(function (data) {
            if (seq !== searchSeq) { return; }
            vm.membersLoading = false;
            vm.memberResults = ((data && data.members) || []).filter(function (m) { return parseInt(m.user_id, 10) !== parseInt(vm.ctx.userId, 10); });
            vm.memberMore = !!(data && data.more);
        });
    }
    $scope.$watch('vm.memberSearch', function (q) {
        if (searchTimer) { $timeout.cancel(searchTimer); }
        if (vm.member) { return; }
        searchTimer = $timeout(function () { searchMembers(q); }, 250);
    });
    vm.memberMatches = function () { return (vm.member || String(vm.memberSearch || '').trim().length < 2) ? [] : vm.memberResults; };
    if (vm.staff) {
        $scope.$watch('vm.form.club_id', function (n, o) { if (n !== o) { vm.member = null; vm.memberResults = []; lastQ = null; } });
    }
    // ── instructor picker (dual requests): every CURRENT instructor of the club, whatever their availability —
    //    the request is about future dates, so the scheduler's "working today" rows are the wrong source ──
    vm.instructors = [];            // {user_id, first_name, last_name, name}
    vm.instructor = null;           // picked, or null = any instructor
    vm.instructorSearch = '';
    vm.instructorsLoading = false;
    var instructorsFor = null;
    function loadInstructors() {
        var cid = parseInt(vm.form.club_id, 10) || 0;
        if (!cid || instructorsFor === cid) { return; }
        instructorsFor = cid; vm.instructorsLoading = true; vm.instructors = [];
        MemberService.SearchClubMembers(cid, '', 50, true).then(function (data) {
            vm.instructorsLoading = false;
            var list = (data && data.success && data.members) || [];
            if (!list.length) {   // fallback: whoever the scheduler listed for the club
                angular.forEach(vm.ctx.instructors || [], function (i) { if (!i.club_id || String(i.club_id) === String(cid)) { list.push({ user_id: parseInt(i.id, 10), first_name: '', last_name: '', name: i.name }); } });
            }
            vm.instructors = list;
            // an instructor_id already on the form (e.g. re-opened) → resolve to the row
            if (vm.form.instructor_id) { for (var k = 0; k < list.length; k++) { if (String(list[k].user_id) === String(vm.form.instructor_id)) { vm.instructor = list[k]; } } }
        });
    }
    vm.instructorMatches = function () {
        var q = String(vm.instructorSearch || '').trim().toLowerCase();
        if (vm.instructor) { return []; }
        return vm.instructors.filter(function (i) { return !q || (i.name || (i.first_name + ' ' + i.last_name)).toLowerCase().indexOf(q) > -1; });
    };
    vm.pickInstructor = function (i) { vm.instructor = i; vm.form.instructor_id = i ? String(i.user_id) : ''; vm.instructorSearch = ''; };
    vm.clearInstructor = function () { vm.instructor = null; vm.form.instructor_id = ''; vm.instructorSearch = ''; };
    vm.instructorInitials = function (i) { var n = (i && (i.name || (i.first_name + ' ' + i.last_name))) || ''; return n.split(/\s+/).filter(Boolean).map(function (w) { return w[0]; }).join('').slice(0, 3).toUpperCase(); };
    loadInstructors();
    $scope.$watch('vm.form.club_id', function (n, o) { if (n !== o) { vm.clearInstructor(); instructorsFor = null; loadInstructors(); } });

    vm.pickMember = function (m) { vm.member = m; vm.memberSearch = ''; unflag('wrq-member'); };
    function unflag(id) { var el = document.getElementById(id); if (el) { el.classList.remove('field-error-highlight'); } }
    vm.clearMember = function () { vm.member = null; vm.memberSearch = ''; $timeout(function () { var el = document.getElementById('wrq-member'); if (el) { el.focus(); } }, 0); };
    vm.memberName = function (m) { return m ? (m.first_name + ' ' + m.last_name).trim() : ''; };

    // ── dates: the library date picker on the "Add a date" button ──
    var attached = null;
    vm.pickerReady = (typeof window.ToAviateDatePicker !== 'undefined');
    vm.nativeDate = '';
    $timeout(function () {
        var btn = document.getElementById('wrq-add-date');
        if (!vm.pickerReady || !btn) { return; }
        attached = window.ToAviateDatePicker.attach(btn, {
            value: vm.ctx.date || null,
            allowPast: false,
            today: function () { return TaClock.clubToday(); },      // the club's day (TaClock), not the device's
            dots: false,
            shortcuts: true,
            onPick: function (dateStr) { $scope.$evalAsync(function () { vm.addDate(dateStr); }); }
        });
    }, 0);
    vm.addDate = function (dateStr) {
        if (!dateStr) { return; }
        dateStr = String(dateStr).substr(0, 10);
        if (dateStr < TaClock.clubToday()) { ToastService.warning('Past date', 'Pick today or a later date.'); return; }   // the club's today
        for (var i = 0; i < vm.form.dates.length; i++) { if (vm.form.dates[i].date === dateStr) { return; } }
        if (vm.form.dates.length >= 10) { ToastService.warning('That is plenty', 'Up to 10 dates per request.'); return; }
        vm.form.dates.push({ date: dateStr, preference: 'any' });
        unflag('wrq-add-date');                       // the "Add a date" warning's red ring goes once there is a day
        vm.form.dates.sort(function (a, b) { return a.date < b.date ? -1 : (a.date > b.date ? 1 : 0); });
        vm.nativeDate = '';
    };
    vm.addNativeDate = function () { if (vm.nativeDate) { vm.addDate(moment(vm.nativeDate).format('YYYY-MM-DD')); } };
    vm.removeDate = function (d) { var i = vm.form.dates.indexOf(d); if (i > -1) { vm.form.dates.splice(i, 1); } };
    vm.setPref = function (d, p) { d.preference = p; };
    vm.dateLabel = function (d) { return moment(d).format('ddd D MMM'); };

    // ── submit ──
    vm.submit = function () {
        var f = vm.form;
        if (!f.club_id) { ToastService.warning('Pick a club', 'Which club is this request for?'); return; }
        if (vm.staff && !vm.member) { ToastService.warning('Who is it for?', 'Pick the member this request is for.'); ToastService.highlightField('wrq-member'); return; }
        if (!f.dates.length) { ToastService.warning('Add a date', 'Pick at least one day you could fly.'); ToastService.highlightField('wrq-add-date'); return; }
        if (!f.notice) { ToastService.warning('Notice needed', 'How much notice do you need to get to the airfield?'); return; }
        var body = {
            club_id: parseInt(f.club_id, 10),
            kind: f.kind,
            plane_type: f.plane_type || null,
            plane_id: null,
            instructor_id: (f.kind === 'dual' && f.instructor_id) ? parseInt(f.instructor_id, 10) : null,
            notice: f.notice,
            notes: String(f.notes || '').trim(),
            course_id: f.course_id ? parseInt(f.course_id, 10) : null,
            slots_needed: f.slots_needed === 2 ? 2 : 1,
            dates: f.dates.map(function (d) { return { date: d.date, preference: d.preference }; })
        };
        if (vm.staff) { body.user_id = vm.member.user_id; }
        var extras = extrasLine();
        vm.saving = true;
        WaitingRequestsService.Create(body).then(function (data) {
            vm.saving = false;
            if (data && data.success) {
                vm.changed = true;
                if (vm.staff) {
                    // back to the panel, which reloads its list
                    ToastService.success('Added to the waiting list', (extras ? extras + ' — ' : '') + vm.memberName(vm.member) + ' will get a confirmation email.', { confetti: false });
                    $uibModalInstance.close({ changed: true, request: data.request || null });
                    return;
                }
                ToastService.success('On the waiting list', (extras ? extras + ' — w' : 'W') + "e'll call you if a matching slot comes up.", { confetti: false });
                vm.form.dates = []; vm.form.notes = '';
                vm.showMine();
            } else {
                ToastService.error('Not saved', textOf(data && data.message) || 'The request could not be saved.');
            }
        });
    };

    // ── my requests ──
    vm.showMine = function () { vm.tab = 'mine'; loadMine(); };
    vm.showNew = function () { vm.tab = 'new'; };
    function loadMine() {
        var clubs = vm.clubs.length ? vm.clubs : (vm.form.club_id ? [{ id: vm.form.club_id }] : []);
        vm.loadingMine = true;
        vm.mine = [];
        var pending = clubs.length;
        if (!pending) { vm.loadingMine = false; return; }
        angular.forEach(clubs, function (c) {
            WaitingRequestsService.List({ club_id: c.id, status: 'live' }).then(function (data) {
                if (data && data.success) { vm.mine = vm.mine.concat(data.requests || []); }
                if (--pending === 0) {
                    vm.loadingMine = false;
                    vm.mine.sort(function (a, b) { return String(a.first_date) < String(b.first_date) ? -1 : 1; });
                }
            });
        });
    }
    vm.cancelRequest = function (r) {
        if (!r || r._busy) { return; }
        r._busy = true;
        WaitingRequestsService.Update(r.id, { status: 'cancelled' }).then(function (data) {
            r._busy = false;
            if (data && data.success) {
                vm.changed = true;
                ToastService.success('Request cancelled', 'You are off the waiting list for those dates.', { confetti: false });
                loadMine();
            } else {
                ToastService.error('Not cancelled', textOf(data && data.message) || 'The request could not be cancelled.');
            }
        });
    };

    vm.close = function () { if (vm.changed) { $uibModalInstance.close({ changed: true }); } else { $uibModalInstance.dismiss('cancel'); } };
    // Esc / the scrim / × / Close on a half-filled request: ask before throwing it away (an inline bar — no confirm())
    vm.confirmDiscard = false;
    var discardOk = false;
    function unsaved() {
        return vm.tab === 'new' && !vm.saving && (vm.form.dates.length > 0 || !!String(vm.form.notes || '').trim() || !!(vm.staff && vm.member) || !!vm.form.course_id || vm.form.slots_needed === 2);
    }
    $scope.$on('modal.closing', function (e, reason, closing) {
        if (closing || discardOk || !unsaved()) { return; }
        e.preventDefault();
        $scope.$evalAsync(function () { vm.confirmDiscard = true; });
        // the form can be taller than the screen: bring the question into view
        $timeout(function () { var q = document.querySelector('.wrq__discard'); if (q && q.scrollIntoView) { q.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } }, 30, false);
    });
    vm.keepEditing = function () { vm.confirmDiscard = false; };
    vm.discard = function () { discardOk = true; vm.close(); };
    $scope.$on('$destroy', function () { if (attached) { try { attached.destroy(); } catch (e) {} attached = null; } });

    // a message fit to show: never a server error page (HTML from a PHP fatal / 500), a raw code (NOT_FOUND) or a dump
    function textOf(m) { if (!m) { return ''; } if (typeof m === 'string') { return (/<[a-z!\/]/i.test(m) || /^[A-Z0-9_]+$/.test(m) || m.length > 300) ? '' : m; } return textOf(m.message || m.error || ''); }
}

// ═══════════════════════════════════════════════════════════════════════
// Staff: waiting requests panel — a FIRST-COME-FIRST-SERVED queue
//
// Two views (vm.view):
//   'day'      the requests that include vm.day, oldest first, each with THAT
//              day's state (`r.day`) and `queue_position` (#1 = waiting longest).
//              Filter: Waiting · Contacted · Booked · Couldn't take it · All =
//              that day's status (backend `date=` + `status=`).
//   'everyone' every live request of the club (open / contacted on at least one
//              day), oldest first, all day chips shown; click a chip to pick the
//              day the buttons act on (`r._pick`).
// Actions per row act on ONE day (PUT {status, date}): Contacted (stamps who /
// when, the member stays in the queue), Book (closes the panel → the scheduler
// opens the booking form pre-filled from the request; the save PUTs fulfilled),
// Couldn't take it (= declined). A settled day shows its state + Undo (→ open).
// Every PUT updates the row IN PLACE from the response; a row that no longer
// fits the filter slides out — no reload needed.
// Matches for a freed slot render as the top block of the day view, in queue order.
// ═══════════════════════════════════════════════════════════════════════
app.controller('WaitingRequestsPanelController', WaitingRequestsPanelController);
WaitingRequestsPanelController.$inject = ['$scope', '$uibModalInstance', '$uibModal', '$timeout', 'WaitingRequestsService', 'SchedulerV2Service', 'ToastService', 'ctx', 'TaClock'];
function WaitingRequestsPanelController($scope, $uibModalInstance, $uibModal, $timeout, WaitingRequestsService, SchedulerV2Service, ToastService, ctx, TaClock) {
    var vm = this;
    var WRS = WaitingRequestsService;
    vm.ctx = ctx || {};
    vm.clubs = vm.ctx.clubs || [];
    vm.club_id = vm.ctx.club_id || (vm.clubs.length ? parseInt(vm.clubs[0].id, 10) : null);
    vm.today = TaClock.clubToday();       // the club's day (TaClock, 12 Dec 2026), never the device's
    // the day shown: the slot's day when opened for a freed slot, else the scheduler's current date
    vm.day = (vm.ctx.slot && vm.ctx.slot.start) ? String(SchedulerV2Service.toWallClock(vm.ctx.slot.start)).substr(0, 10)
        : (vm.ctx.date || vm.ctx.from || vm.today);
    vm.view = (vm.ctx.view === 'everyone') ? 'everyone' : 'day';
    vm.status = 'open';             // 'open' | 'contacted' | 'fulfilled' | 'declined' | 'all' — THAT day's status
    vm.filters = [
        { id: 'open',      label: 'Waiting' },
        { id: 'contacted', label: 'Contacted' },
        { id: 'fulfilled', label: 'Booked' },
        { id: 'declined',  label: "Couldn't take it" },
        { id: 'all',       label: 'All' }
    ];
    vm.loading = false;
    vm.requests = [];               // the day view
    vm.everyone = [];               // the "everyone waiting" view
    vm.loadingEveryone = false;
    vm.matches = null;              // when opened for a freed slot
    vm.slot = vm.ctx.slot || null;
    vm.changed = false;
    vm.pickerOptions = { allowPast: true, dots: false, shortcuts: true };
    vm.bookingIds = vm.ctx.bookingIds || {};   // {id: true} — the bookings on the scheduler's current day (a Booked pill links to those)
    vm.labelOf = { kind: WRS.kindLabel, notice: WRS.noticeLabel, pref: WRS.preferenceLabel,
        status: WRS.statusLabel, tone: WRS.statusTone, dateTone: WRS.dateTone, dateStatus: WRS.dateLabel };
    vm.fmtShort = SchedulerV2Service.fmtShortDate;
    vm.fmtRange = SchedulerV2Service.fmtRange;
    vm.addedAgo = function (r) { return WRS.addedAgo(r && r.created_at); };

    // how to reach a member: <ta-contact> (js/v2/core/contact.js) draws r.user's contact (final fix 16)
    vm.dateLabel = function (d) { return moment(d).format('ddd D MMM'); };
    vm.dayTitle = function () {
        var m = moment(vm.day);
        if (vm.day === vm.today) { return 'Today · ' + m.format('ddd D MMM'); }
        if (vm.day === moment(vm.today, 'YYYY-MM-DD').add(1, 'day').format('YYYY-MM-DD')) { return 'Tomorrow · ' + m.format('ddd D MMM'); }
        return m.format('dddd D MMMM');
    };
    vm.isToday = function () { return vm.day === vm.today; };
    vm.isPast = function () { return vm.day < vm.today; };
    vm.isLive = function (r) { return r && r.status !== 'cancelled' && r.status !== 'expired'; };
    vm.isDay = function (d) { return d && String(d.date).substr(0, 10) === vm.day; };
    vm.firstName = function (name) { return String(name || '').trim().split(/\s+/)[0] || 'The member'; };

    // ── the day a row's buttons act on ──
    // day view: the day shown (backend `day`, else found in dates[]); everyone view: the picked chip (default: the first live day)
    vm.dayOf = function (r) { return (r && r.day && String(r.day.date).substr(0, 10) === vm.day) ? r.day : WRS.dayOf(r, vm.day); };
    vm.rowDay = function (r) {
        if (!r) { return null; }
        if (vm.view === 'everyone' || r._everyone) {
            if (r._pick) { var cur = WRS.dayOf(r, r._pick); if (cur) { return cur; } }
            var live = (r.dates || []).filter(function (d) { return WRS.isLiveStatus(d.status); });
            return live[0] || (r.dates && r.dates[0]) || null;
        }
        return vm.dayOf(r);
    };
    vm.isPicked = function (r, d) { var cur = vm.rowDay(r); return !!(cur && d && String(cur.date).substr(0, 10) === String(d.date).substr(0, 10)); };
    vm.pickDay = function (r, d) { if (r && d) { r._pick = String(d.date).substr(0, 10); } };
    vm.dayStatus = function (r) { var d = vm.rowDay(r); return (d && d.status) || 'open'; };
    vm.isSettled = function (r) { var st = vm.dayStatus(r); return st === 'fulfilled' || st === 'declined'; };
    vm.isContacted = function (r) { return vm.dayStatus(r) === 'contacted'; };
    // the day's pill — always a label (never blank): the row's state through the shared copy helpers
    vm.dayPill = function (r) { var d = vm.rowDay(r); return d ? WRS.dateLabel(d) : WRS.dateLabel('open'); };
    vm.dayTone = function (r) { var d = vm.rowDay(r); return d ? WRS.dateTone(d) : 'open'; };
    vm.isElsewhere = function (d) { return !!(d && d.status === 'fulfilled' && parseInt(d.fulfilled_elsewhere, 10) === 1); };
    // "Contacted · 10:32 by Alex"
    // status_at is a UTC stamp: shown on the club's clock (TaClock.clubOf, 12 Dec 2026)
    vm.stamp = function (d) {
        if (!d || !d.status_at) { return ''; }
        var m = moment(TaClock.clubOf(d.status_at), 'YYYY-MM-DD HH:mm:ss');
        var when = m.isValid() ? (m.format('YYYY-MM-DD') === TaClock.clubToday() ? m.format('HH:mm') : m.format('D MMM HH:mm')) : '';
        var who = d.status_by_user && d.status_by_user.name ? vm.firstName(d.status_by_user.name) : '';
        return (when ? ' · ' + when : '') + (who ? ' by ' + who : '');
    };
    // "Booked · G-BMTJ 09:00" — the booking that satisfied the day (links to the card when it is on the scheduler's day)
    vm.bookedLabel = function (d) {
        if (!d) { return ''; }
        var b = d.booking;
        var base = vm.isElsewhere(d) ? WRS.enums.elsewhereLabel : WRS.dateLabel('fulfilled');
        if (!b) { return base; }
        var t = b.start ? moment(String(b.start).replace(' ', 'T')) : null;
        return base + ' · ' + (b.registration || ('#' + b.id)) + (t && t.isValid() ? ' ' + t.format('HH:mm') : '');
    };
    vm.bookingVisible = function (d) { return !!(d && d.booking && vm.bookingIds[d.booking.id]); };
    vm.openBooking = function (d) {
        if (!vm.bookingVisible(d)) { return; }
        $uibModalInstance.close({ changed: vm.changed, action: 'open_booking', booking_id: d.booking.id });
    };
    vm.otherLive = function (r) {
        var cur = vm.rowDay(r), n = 0;
        angular.forEach((r && r.dates) || [], function (d) { if ((!cur || d.date !== cur.date) && WRS.isLiveStatus(d.status)) { n++; } });
        return n;
    };
    vm.liveDays = WRS.liveDays;

    var loadSeq = 0, everyoneSeq = 0;      // declared BEFORE the first load() — `var` hoists the name, not the value
    load();
    if (vm.slot) { loadMatches(); }
    if (vm.view === 'everyone') { loadEveryone(); }

    function load() {
        if (!vm.club_id || !vm.day) { return; }
        vm.loading = true;
        var seq = ++loadSeq;
        // "Waiting" = the day's open AND contacted rows (owner, 9 Nov: a contacted member keeps their place, nobody
        // vanishes from the queue) — the backend's status=live (open OR contacted, alex-3e C31); narrowed here as well.
        var asked = (vm.status === 'open') ? 'live' : vm.status;
        WRS.List({ club_id: vm.club_id, date: vm.day, status: asked }).then(function (data) {
            if (seq !== loadSeq) { return; }   // a newer day / filter has been asked for
            vm.loading = false;
            if (data && data.success) { vm.requests = (data.requests || []).filter(function (r) { return vm.status !== 'open' || isWaiting(r); }); vm.error = null; }
            else { vm.requests = []; vm.error = (data && data.error === 'FORBIDDEN') ? "You don't have access to this club's waiting list." : (textOf(data && data.message) || 'The waiting list could not be loaded.'); }
        });
    }
    // every live request of the club (open or contacted on at least one day), oldest first
    function loadEveryone() {
        if (!vm.club_id) { return; }
        vm.loadingEveryone = true;
        var seq = ++everyoneSeq;
        WRS.List({ club_id: vm.club_id, status: 'live' }).then(function (data) {
            if (seq !== everyoneSeq) { return; }
            vm.loadingEveryone = false;
            if (data && data.success) {
                vm.everyone = (data.requests || []).map(function (r) { r._everyone = true; return r; });
                vm.errorEveryone = null;
            } else { vm.everyone = []; vm.errorEveryone = (data && data.error === 'FORBIDDEN') ? "You don't have access to this club's waiting list." : (textOf(data && data.message) || 'The waiting list could not be loaded.'); }
        });
    }
    function loadMatches() {
        var s = vm.slot;
        vm.loadingMatches = true;
        WRS.Matches({ club_id: s.club_id || vm.club_id, start: s.start, end: s.end, plane_id: s.plane_id, instructor_id: s.instructor_id || 0 }).then(function (data) {
            vm.loadingMatches = false;
            if (data && data.success) {
                vm.matches = data.matches || [];
                vm.slotSummary = data.slot_summary || null;
                // a match acts on the matched day (backend `day`; fallback: the first matched date / the slot's day)
                angular.forEach(vm.matches, function (r) { if (!r.day) { r.day = (r.matched_dates && r.matched_dates[0]) || WRS.dayOf(r, vm.slotSummary && vm.slotSummary.date) || null; } });
                // first come first served, like everything else in the panel (the score stays as a chip)
                vm.matches.sort(function (a, b) { var c = String(a.created_at || '').localeCompare(String(b.created_at || '')); return c !== 0 ? c : (a.id - b.id); });
            } else { vm.matches = []; }
        });
    }
    vm.reload = function () { load(); if (vm.view === 'everyone') { loadEveryone(); } if (vm.slot) { loadMatches(); } };
    vm.setStatus = function (s) { if (s === vm.status) { return; } vm.status = s; load(); };
    vm.setView = function (v) {
        if (v === vm.view) { return; }
        vm.view = v;
        if (v === 'everyone') { loadEveryone(); }
    };
    vm.setClub = function () { load(); if (vm.view === 'everyone' || vm.everyone.length) { loadEveryone(); } if (vm.slot) { loadMatches(); } };
    vm.setDay = function (d) { if (d && d !== vm.day) { vm.day = String(d).substr(0, 10); } };
    vm.prevDay = function () { vm.setDay(moment(vm.day).subtract(1, 'day').format('YYYY-MM-DD')); };
    vm.nextDay = function () { vm.setDay(moment(vm.day).add(1, 'day').format('YYYY-MM-DD')); };
    vm.goToday = function () { vm.setDay(vm.today); };
    // jump the day view to a chip's day (from the everyone view)
    vm.showDay = function (d) { if (!d) { return; } vm.view = 'day'; vm.status = 'all'; vm.setDay(String(d.date).substr(0, 10)); if (vm.day === String(d.date).substr(0, 10)) { load(); } };
    $scope.$watch('vm.day', function (n, o) { if (n !== o) { load(); } });
    vm.clearSlot = function () { vm.slot = null; vm.matches = null; };
    vm.filterLabel = function () { for (var i = 0; i < vm.filters.length; i++) { if (vm.filters[i].id === vm.status) { return vm.filters[i].label; } } return ''; };
    vm.countLine = function () {
        var n = vm.requests.length, what = (vm.status === 'all') ? 'request' : vm.filterLabel().toLowerCase();
        if (vm.status === 'open') { return n + ' waiting for this day'; }
        if (vm.status === 'all') { return n + ' request' + (n === 1 ? '' : 's') + ' include this day'; }
        return n + ' ' + what + ' for this day';
    };
    vm.emptyLine = function () {
        var day = vm.dateLabel(vm.day);
        return { open: 'Nobody is waiting for ' + day + '.', contacted: 'Nobody has been contacted about ' + day + ' yet.',
            fulfilled: 'Nobody has been booked from the list for ' + day + '.', declined: "Nobody said they couldn't take " + day + '.',
            all: 'No requests include ' + day + '.' }[vm.status] || 'Nothing here.';
    };

    // Add a request on a member's behalf (instructor / admin) — the member form in staff mode, stacked over the panel
    vm.addRequest = function () {
        $uibModal.open({
            templateUrl: 'views/modals/waiting_request_form.html',
            controller: 'WaitingRequestFormController',
            controllerAs: 'vm',
            windowClass: 'sv2-modal-window sv2-stacked-window',
            resolve: { ctx: function () { return {
                staff: true, userId: vm.ctx.userId, clubs: vm.clubs, club_id: vm.club_id,
                fleet: vm.ctx.fleet || [], instructors: vm.ctx.instructors || [], date: vm.day || vm.ctx.date
            }; } }
        }).result.then(function (res) {
            if (!res || !res.changed) { return; }
            vm.changed = true;
            if (vm.status !== 'open' && vm.status !== 'all') { vm.status = 'open'; }
            // Show what was just added: jump the panel to the first of the new request's days
            // (the $watch on vm.day reloads; same day → reload here).
            var r = res.request, first = (r && r.dates && r.dates.length) ? String(r.dates[0].date).substr(0, 10) : null;
            vm.view = 'day';
            if (first && first !== vm.day) { vm.day = first; } else { load(); }
            if (vm.everyone.length) { loadEveryone(); }
            if (vm.slot) { loadMatches(); }
        }, function () {});
    };

    // ── in-place update ──
    // Replace the row from the PUT response (dates / day / status / counts), keep the row's transient state,
    // then let it leave the list if it no longer fits (the filter, or — everyone view — no live day left).
    function apply(r, fresh, date) {
        if (!fresh) { return; }
        var keep = { _pick: r._pick, _everyone: r._everyone, _busy: false };
        angular.extend(r, fresh, keep);
        r.day = WRS.dayOf(r, date) || r.day || null;
        // the same request may sit in the other view's list too — keep both in step
        angular.forEach([vm.requests, vm.everyone, vm.matches || []], function (list) {
            angular.forEach(list, function (x) { if (x !== r && x && x.id === r.id) { angular.extend(x, fresh, { _pick: x._pick, _everyone: x._everyone, _busy: false }); x.day = WRS.dayOf(x, x._everyone ? (x._pick || date) : vm.day) || x.day || null; } });
        });
    }
    function fits(r, list) {
        if (list === vm.everyone) { return vm.isLive(r) && WRS.liveDays(r) > 0; }
        if (list === vm.matches) { var d = r.day; return !!(d && WRS.isLiveStatus(d.status)); }
        if (vm.status === 'all') { return true; }
        if (vm.status === 'open') { return isWaiting(r); }
        return vm.isLive(r) && vm.dayStatus(r) === vm.status;
    }
    // still in the day's queue: a live request whose day is open or contacted
    function isWaiting(r) { var d = vm.dayOf(r), st = (d && d.status) || 'open'; return vm.isLive(r) && (st === 'open' || st === 'contacted'); }
    function settle(r) {
        angular.forEach([vm.requests, vm.everyone, vm.matches || []], function (list) {
            angular.forEach(list.slice(), function (x) {
                if (x.id !== r.id || fits(x, list)) { return; }
                x._out = true;                                   // .wrp__req--out slides it away
                $timeout(function () { var i = list.indexOf(x); if (i > -1) { list.splice(i, 1); } x._out = false; }, 320);
            });
        });
    }

    // Mark contacted / couldn't take it (declined) / back to waiting (open) — on the row's day (a match: its matched day)
    vm.mark = function (r, status, dayRow) {
        if (!r || r._busy) { return; }      // the Undo links opt out of the busy guard — one PUT at a time per row
        var d = dayRow || vm.rowDay(r);
        var date = d ? String(d.date).substr(0, 10) : vm.day;
        var who = (r.user && r.user.name) || 'The member';
        r._busy = true;
        WRS.Update(r.id, { status: status, date: date }).then(function (data) {
            r._busy = false;
            if (!(data && data.success)) { ToastService.error('Not updated', textOf(data && data.message) || 'The request could not be updated.'); return; }
            vm.changed = true;
            apply(r, data.request, date);
            var others = vm.otherLive(r), when = moment(date).format('ddd D MMM');
            var tail = others > 0 ? ' Still waiting on ' + others + ' other day' + (others === 1 ? '' : 's') + '.' : '';
            // the "Waiting" filter shows open days only, so a contacted row slides out of view: say where it went
            var leaves = vm.view === 'day' && vm.requests.indexOf(r) > -1 && !fits(r, vm.requests);
            if (status === 'contacted') { ToastService.success('Contacted', vm.firstName(who) + ' knows about ' + when + (leaves ? '. Still in the queue, now under Contacted.' : ' — still in the queue.'), { confetti: false }); }
            else if (status === 'declined') { ToastService.success("Couldn't take it", who + ' · ' + when + '.' + (tail || (r.status === 'declined' ? ' No days left — the request is closed.' : '')), { confetti: false }); }
            else if (status === 'open') { ToastService.success('Back in the queue', who + ' is waiting again for ' + when + '.', { confetti: false }); }
            else { ToastService.success(WRS.statusLabel(status), who + ' · ' + when + ' is now ' + WRS.statusLabel(status).toLowerCase() + '.' + tail, { confetti: false }); }
            settle(r);
        });
    };
    vm.undo = function (r, dayRow) { vm.mark(r, 'open', dayRow); };
    vm.decline = function (r, dayRow) { vm.mark(r, 'declined', dayRow); };
    vm.contact = function (r, dayRow) { vm.mark(r, 'contacted', dayRow); };
    // Book: the scheduler opens the booking form pre-filled from this request for that day; the save marks it Booked
    vm.book = function (r, dayRow) {
        var d = dayRow || vm.rowDay(r);
        var date = d ? String(d.date).substr(0, 10) : vm.day;
        $uibModalInstance.close({ changed: vm.changed, action: 'book', request: r, date: date, day: d || null });
    };

    vm.close = function () { if (vm.changed) { $uibModalInstance.close({ changed: true }); } else { $uibModalInstance.dismiss('cancel'); } };

    // a message fit to show: never a server error page (HTML from a PHP fatal / 500), a raw code (NOT_FOUND) or a dump
    function textOf(m) { if (!m) { return ''; } if (typeof m === 'string') { return (/<[a-z!\/]/i.test(m) || /^[A-Z0-9_]+$/.test(m) || m.length > 300) ? '' : m; } return textOf(m.message || m.error || ''); }
}

// ═══════════════════════════════════════════════════════════════════════
// Cancellations (staff) — views/modals/cancellations_panel.html
// Recent cancellations for one club with the fee decision on each: charge the club's fee for the
// reason (an invoice for the pilot), waive it, or — admins — reverse a charge that hasn't been
// collected yet. Contract: CancellationFeesService (backend models/cancellation_fees.model.php).
// ═══════════════════════════════════════════════════════════════════════
app.controller('CancellationsPanelController', CancellationsPanelController);
CancellationsPanelController.$inject = ['$uibModalInstance', 'CancellationFeesService', 'ToastService', 'ctx', 'TaClock'];
function CancellationsPanelController($uibModalInstance, CancellationFeesService, ToastService, ctx, TaClock) {
    var vm = this;
    ctx = ctx || {};
    vm.clubs = (ctx.clubs || []).map(function (c) { return { id: parseInt(c.id, 10), title: String(c.title || '').trim() }; });
    vm.club_id = parseInt(ctx.club_id, 10) || (vm.clubs.length ? vm.clubs[0].id : 0);
    vm.status = 'due';
    vm.range = '30';
    vm.ranges = [{ id: '7', label: 'Last 7 days' }, { id: '30', label: 'Last 30 days' }, { id: '90', label: 'Last 90 days' }, { id: '365', label: 'Last 12 months' }];
    vm.tabs = [{ id: 'due', label: 'Fees to decide' }, { id: 'claimed', label: 'Charged' }, { id: 'waived', label: 'Waived' }, { id: 'all', label: 'All cancellations' }];
    vm.rows = [];
    vm.loading = true;
    vm.error = null;
    vm.anyFees = true;
    vm.confirmReverse = null;     // row id awaiting the second "Reverse" press

    vm.money = function (n) { return CancellationFeesService.money(n, vm.currency); };
    vm.statusLabel = CancellationFeesService.statusLabel;
    vm.tone = function (r) {
        var s = r.fee && r.fee.status;
        if (s === 'claimed') { return 'claimed'; }
        if (s === 'waived' || s === 'reversed') { return 'quiet'; }
        return (r.fee && r.fee.due > 0) ? 'due' : 'none';
    };
    vm.when = function (r) {
        var s = moment(r.start, 'YYYY-MM-DD HH:mm:ss'), e = moment(r.end, 'YYYY-MM-DD HH:mm:ss');
        return s.isValid() ? s.format('ddd D MMM') + ' · ' + s.format('HH:mm') + (e.isValid() ? '–' + e.format('HH:mm') : '') : '';
    };
    // cancelled_at is a UTC stamp (cancelled_bookings.deleted_at): shown on the club's clock (TaClock.clubOf, 12 Dec 2026)
    vm.cancelledText = function (r) {
        var m = moment(TaClock.clubOf(r.cancelled_at), 'YYYY-MM-DD HH:mm:ss');
        var who = (r.cancelled_by && r.cancelled_by.name) ? ' by ' + r.cancelled_by.name : '';
        return 'Cancelled ' + (m.isValid() ? m.format('D MMM HH:mm') : '') + who;
    };
    vm.feeText = function (r) {
        var f = r.fee || {};
        if (f.status === 'claimed') {
            var how = f.invoice && f.invoice.status === 'direct_debit' ? 'by direct debit' : (f.invoice && f.invoice.status === 'paid' ? 'paid' : 'on account');
            return vm.money(f.amount) + ' charged' + (f.invoice ? ' · ' + f.invoice.number + ' · ' + how : '') + (f.by ? ' · ' + f.by : '');
        }
        if (f.status === 'waived') { return 'Waived' + (f.by ? ' by ' + f.by : ''); }
        if (f.status === 'reversed') { return 'Charge reversed' + (f.by ? ' by ' + f.by : '') + (f.invoice ? ' · ' + f.invoice.number + ' voided' : ''); }
        if (f.due > 0) { return 'The club\'s fee for this reason is ' + vm.money(f.due); }
        return 'No fee for this reason';
    };

    vm.setStatus = function (s) { if (vm.status !== s) { vm.status = s; load(); } };
    vm.reload = load;
    vm.close = function () { $uibModalInstance.dismiss('close'); };

    vm.claim = function (r) {
        vm.confirmReverse = null;
        return CancellationFeesService.Claim(r.id).then(function (res) {
            if (res && res.success) {
                ToastService.success('Fee charged', (r.pilot.name ? r.pilot.name + ': ' : '') + CancellationFeesService.outcomeText(res, vm.currency), { confetti: false });
                load();
            } else {
                ToastService.error('Fee not charged', textOf(res && res.message) || 'The fee could not be charged.');
            }
        });
    };
    vm.waive = function (r) {
        vm.confirmReverse = null;
        return CancellationFeesService.Waive(r.id).then(function (res) {
            if (res && res.success) { ToastService.success('Fee waived', 'No fee for ' + (r.pilot.name || 'this cancellation') + '.', { confetti: false }); load(); }
            else { ToastService.error('Not waived', textOf(res && res.message) || 'The fee could not be waived.'); }
        });
    };
    vm.reverse = function (r) {
        if (vm.confirmReverse !== r.id) { vm.confirmReverse = r.id; return; }
        vm.confirmReverse = null;
        return CancellationFeesService.Reverse(r.id).then(function (res) {
            if (res && res.success) { ToastService.success('Charge reversed', 'Invoice ' + ((r.fee.invoice && r.fee.invoice.number) || '') + ' has been voided.', { confetti: false }); load(); }
            else { ToastService.error('Not reversed', textOf(res && res.message) || 'The charge could not be reversed.'); }
        });
    };

    function load() {
        if (!vm.club_id) { vm.loading = false; vm.error = 'Pick a club.'; return; }
        vm.loading = true;
        vm.error = null;
        var today = TaClock.club();      // the club's day (TaClock)
        var from = today.clone().subtract(parseInt(vm.range, 10) || 30, 'days').format('YYYY-MM-DD');
        var to = today.format('YYYY-MM-DD');
        CancellationFeesService.Policy(vm.club_id).then(function (p) {
            vm.anyFees = !!(p && p.success && (p.reasons || []).some(function (r) { return parseFloat(r.fee) > 0; }));
        });
        CancellationFeesService.List({ club_id: vm.club_id, from: from, to: to, status: vm.status }).then(function (data) {
            vm.loading = false;
            if (!data || !data.success) {
                vm.rows = [];
                vm.error = (data && data.error === 'FORBIDDEN') ? 'Only club staff can see cancellations for this club.' : (textOf(data && data.message) || 'The cancellations could not be loaded.');
                return;
            }
            vm.currency = data.currency;
            vm.canClaim = !!data.can_claim;
            vm.isAdmin = !!data.is_admin;
            vm.rows = data.cancellations || [];
        });
    }
    vm.changeClub = function () { vm.confirmReverse = null; load(); };
    vm.changeRange = function () { vm.confirmReverse = null; load(); };
    load();

    // a message fit to show: never a server error page (HTML from a PHP fatal / 500), a raw code (NOT_FOUND) or a dump
    function textOf(m) { if (!m) { return ''; } if (typeof m === 'string') { return (/<[a-z!\/]/i.test(m) || /^[A-Z0-9_]+$/.test(m) || m.length > 300) ? '' : m; } return textOf(m.message || m.error || ''); }
}

/* ═══════════════════════════════════════════════════════════════════
   Re-allocate aircraft (owner, 10 Nov 2026) — managers only.
   One aircraft per instructor per type for the day (the one their bookings use most; a booking without an
   instructor follows the pilot's own aircraft of the day), same type, same times, only onto an aircraft that is
   free — so members are never told; every move is in the booking's history. One day: preview → Apply. Next N
   days: applied in one go (the backend offers no preview for the batch), behind a second press.
   Backend: POST scheduler/v2/reallocate {club_id, date, apply} · scheduler/v2/reallocate_batch {club_id, days}.
   ═══════════════════════════════════════════════════════════════════ */
app.controller('ReallocatePanelController', ReallocatePanelController);
ReallocatePanelController.$inject = ['$scope', '$uibModalInstance', 'SchedulerV2Service', 'ToastService', 'ctx', 'TaClock'];
function ReallocatePanelController($scope, $uibModalInstance, SchedulerV2Service, ToastService, ctx, TaClock) {
    var vm = this;
    ctx = ctx || {};
    vm.clubs = (ctx.clubs || []).map(function (c) { return { id: parseInt(c.id, 10), title: String(c.title || '').trim() }; });
    vm.club_id = parseInt(ctx.club_id, 10) || (vm.clubs.length ? vm.clubs[0].id : 0);
    vm.today = TaClock.clubToday();       // the club's day (TaClock, 12 Dec 2026), never the device's
    vm.day = validDate(ctx.date) || vm.today;
    vm.mode = 'day';                    // 'day' | 'batch'
    vm.pickerOptions = { allowPast: false, dots: false, shortcuts: true };
    vm.plan = null;                     // the preview (apply 0) for vm.day
    vm.loading = false;
    vm.error = null;
    vm.applying = false;
    vm.done = null;                     // after Apply: { moved, moves }
    vm.showKept = false;
    vm.changed = false;                 // something was applied → the scheduler refetches on close
    vm.batch = { days: 10, options: [5, 7, 10, 14, 31], confirm: false, busy: false, result: null, error: null, open: {} };
    var bookings = ctx.bookings || {};  // the scheduler's day, keyed by booking id (only for its own date)
    // "Prioritise the instructors' allocations" (owner, 11 Nov): remembered per browser
    var IF_KEY = 'toaviate_sv2_realloc_instructors_first';
    vm.instructorsFirst = readLocal(IF_KEY) === '1';
    vm.instructorsFirstChanged = function () {
        writeLocal(IF_KEY, vm.instructorsFirst ? '1' : '0');
        vm.batch.result = null; vm.batch.confirm = false;
        preview();
    };
    function opts() { return { instructors_first: vm.instructorsFirst }; }
    var req = 0;

    // ── words ──
    vm.dayLabel = function () {
        var m = moment(vm.day, 'YYYY-MM-DD');
        return (vm.day === vm.today ? 'Today · ' : '') + m.format('ddd D MMM YYYY');
    };
    vm.isToday = function () { return vm.day === vm.today; };
    vm.time = function (m) { return SchedulerV2Service.fmtRange(m.start, m.end); };
    vm.who = function (m) {
        var p = (m.pilot && m.pilot.name) || 'Unnamed booking';
        return m.instructor && m.instructor.name ? p + ' with ' + m.instructor.name : p;
    };
    vm.keptRow = function (k) {
        // the backend now sends kept rows in the move's shape (start, end, registration, pilot, instructor); older replies
        // carry only an id + reason, so the scheduler's own day is the fallback and "Booking #id" the last resort
        var b = (k && k.start) ? k : ((vm.day === ctx.schedulerDate) ? bookings[k.booking_id] : null);
        if (!b) { return { time: 'Booking #' + k.booking_id, who: '', reg: '' }; }
        var pilot = (b.pilot && b.pilot.name) || b.pilot_name || '';
        var inst = (b.instructor && b.instructor.name) || b.instructor_name || '';
        return { time: SchedulerV2Service.fmtRange(b.start, b.end), who: inst ? pilot + ' with ' + inst : pilot, reg: b.registration || (b.plane && b.plane.registration) || '' };
    };
    vm.summary = function () {
        var p = vm.plan;
        if (!p || !p.eligible) { return ''; }
        var n = (p.moves || []).length, k = (p.kept || []).length;
        if (!n) { return 'Nothing to move — ' + plural(p.bookings, 'booking') + ' already on the right aircraft.'; }
        return plural(n, 'booking') + ' of ' + p.bookings + ' would move' + (k ? ' · ' + k + ' stay' + (k === 1 ? 's' : '') + ' put' : '') + '.';
    };
    vm.dayResult = function (r) {
        if (!r.eligible) { return r.reason || 'Not eligible'; }
        if (!r.bookings) { return 'Nothing booked'; }
        return r.moved > 0 ? plural(r.moved, 'booking') + ' moved' : 'Nothing to move';
    };
    vm.dayTone = function (r) { return !r.eligible ? 'skip' : (r.moved > 0 ? 'moved' : 'quiet'); };
    vm.fmtDay = function (d) { var m = moment(d, 'YYYY-MM-DD'); return m.isValid() ? m.format('ddd D MMM') : d; };

    // ── one day ──
    vm.setDay = function (d) { d = validDate(d); if (d && d !== vm.day) { vm.day = d; } };
    vm.prevDay = function () { vm.setDay(moment(vm.day).subtract(1, 'day').format('YYYY-MM-DD')); };
    vm.nextDay = function () { vm.setDay(moment(vm.day).add(1, 'day').format('YYYY-MM-DD')); };
    vm.goToday = function () { vm.setDay(vm.today); };
    vm.canPrev = function () { return vm.day > vm.today; };
    vm.setMode = function (m) { vm.mode = m; };
    vm.changeClub = function () { vm.batch.result = null; vm.batch.confirm = false; preview(); };
    vm.reload = preview;
    vm.close = function () { $uibModalInstance.close({ changed: vm.changed }); };

    vm.apply = function () {
        var p = vm.plan;
        if (!p || !p.eligible || !(p.moves || []).length || vm.applying) { return; }
        vm.applying = true;
        var planned = p.moves.slice();
        return SchedulerV2Service.Reallocate(vm.club_id, vm.day, 1, opts()).then(function (res) {
            vm.applying = false;
            if (res && res.success) {
                var moved = parseInt(res.moved, 10) || 0;
                vm.changed = vm.changed || moved > 0;
                vm.done = { moved: moved, planned: planned.length, moves: res.moves || planned };
                vm.plan = res;      // the day as it stands after the moves (apply returns the plan it acted on)
                ToastService.success('Aircraft re-allocated', moved === planned.length ? plural(moved, 'booking') + ' moved on ' + vm.fmtDay(vm.day) + '.' : plural(moved, 'booking') + ' moved; ' + (planned.length - moved) + ' had changed since the preview.', { confetti: false });
                return;
            }
            var code = res && res.error;
            if (code === 'NOT_ELIGIBLE') { vm.plan = angular.extend({}, p, { eligible: false, reason: textOf(res && res.message) || 'That day can no longer be re-allocated.' }); return; }
            ToastService.error('Not re-allocated', textOf(res && res.message) || 'The moves could not be made.');
        });
    };

    // ── the next N days ──
    vm.runBatch = function () {
        if (vm.batch.busy) { return; }
        if (!vm.batch.confirm) { vm.batch.confirm = true; return; }
        vm.batch.confirm = false; vm.batch.busy = true; vm.batch.error = null; vm.batch.result = null;
        return SchedulerV2Service.ReallocateBatch(vm.club_id, vm.batch.days, opts()).then(function (res) {
            vm.batch.busy = false;
            if (!res || !res.success) { vm.batch.error = textOf(res && res.message) || 'The days could not be re-allocated.'; ToastService.error('Not re-allocated', vm.batch.error); return; }
            vm.batch.result = res;
            var moved = parseInt(res.moved, 10) || 0;
            vm.changed = vm.changed || moved > 0;
            ToastService.success('Aircraft re-allocated', moved ? plural(moved, 'booking') + ' moved over the next ' + plural(res.days || vm.batch.days, 'day') + '.' : 'Nothing to move over the next ' + plural(res.days || vm.batch.days, 'day') + '.', { confetti: false });
            if (vm.plan) { preview(); }   // the one-day view may be stale now
        });
    };
    vm.cancelBatch = function () { vm.batch.confirm = false; };
    vm.toggleDetail = function (r) { vm.batch.open[r.date] = !vm.batch.open[r.date]; };
    vm.hasDetail = function (r) { return !!(r.detail && r.detail.length); };

    function preview() {
        if (!vm.club_id) { vm.plan = null; vm.error = 'Pick a club.'; return; }
        var mine = ++req;
        vm.loading = true; vm.error = null; vm.done = null; vm.showKept = false;
        return SchedulerV2Service.Reallocate(vm.club_id, vm.day, 0, opts()).then(function (res) {
            if (mine !== req) { return; }
            vm.loading = false;
            if (!res || !res.success) { vm.plan = null; vm.error = textOf(res && res.message) || 'The preview could not be loaded.'; return; }
            vm.plan = res;
        });
    }
    function plural(n, w) { n = parseInt(n, 10) || 0; return n + ' ' + w + (n === 1 ? '' : 's'); }
    function readLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function writeLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function validDate(d) { return (d && /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && moment(d, 'YYYY-MM-DD', true).isValid()) ? String(d).substr(0, 10) : null; }
    function textOf(m) { if (!m) { return ''; } if (typeof m === 'string') { return (/<[a-z!\/]/i.test(m) || /^[A-Z0-9_]+$/.test(m) || m.length > 300) ? '' : m; } return textOf(m.message || m.error || ''); }

    $scope.$watch('vm.day', function (n, o) { if (n !== o) { preview(); } });
    preview();
}
