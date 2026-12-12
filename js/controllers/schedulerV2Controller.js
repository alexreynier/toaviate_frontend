// ─────────────────────────────────────────────────────────────────────────
// SchedulerV2Controller — the Scheduler v2 page (dashboard.scheduler_v2,
// /dashboard/bookings_v2?date&days). Feeds the framework-agnostic
// ToAviateScheduler (via <ta-scheduler>) with GET scheduler/v2/day, keeps the
// URL in sync (location:'replace'), polls scheduler/v2/version while the tab
// is visible, and routes every mutation through the LEGACY booking endpoints
// exactly as v1 does (see changeBooking — the payload mirrors
// bookingsController.check_before_changing_event field for field).
// Contract: backend FRONTEND_SCHEDULER_V2_GUIDE.md §5.
// ─────────────────────────────────────────────────────────────────────────
app.controller('SchedulerV2Controller', SchedulerV2Controller);

SchedulerV2Controller.$inject = ['$rootScope', '$scope', '$state', '$stateParams', '$uibModal', '$q', '$interval', '$timeout',
    'SchedulerV2Service', 'WaitingRequestsService', 'BookingService', 'MemberService', 'ToastService', 'McRoles'];
function SchedulerV2Controller($rootScope, $scope, $state, $stateParams, $uibModal, $q, $interval, $timeout,
    SchedulerV2Service, WaitingRequestsService, BookingService, MemberService, ToastService, McRoles) {

    var vm = this;
    var STATE = 'dashboard.scheduler_v2';
    var POLL_MS = 30000;
    var REFRESH_MS = 10 * 60 * 1000;    // a quiet re-read of a page left open (see checkVersion)
    var page_left = false;

    vm.user = $rootScope.globals.currentUser;
    vm.day = null;              // the last GET scheduler/v2/day response (verbatim, handed to the directive)
    vm.settings = {};
    vm.loading = false;
    vm.error = null;
    // first load (owner, 11 Nov): the shared runway (<ta-runway>) instead of a spinner line, held for a moment so it
    // reads as an opening, not a flicker — the board appears once the day is in AND BOOT_HOLD_MS have passed
    var BOOT_HOLD_MS = 1400, bootAt = Date.now();
    vm.booting = true;
    vm.bootSteps = ['Fetching the bookings', 'Drawing the schedule'];
    vm.bootStep = 0;
    function bootDone() {
        if (!vm.booting) { return; }
        vm.bootStep = 1;
        $timeout(function () { vm.booting = false; }, Math.max(0, BOOT_HOLD_MS - (Date.now() - bootAt)));
    }
    vm.isStaff = isStaffAnywhere();
    vm.isManager = isManagerAnywhere();   // Re-allocate aircraft is managers-only (the backend gates per club)
    vm.waitingBadge = 0;
    vm.match = null;            // { count, slot } — "people on the waiting list could take this slot" banner
    vm.scheduler = null;        // directive api
    vm.libReady = (typeof window.ToAviateScheduler !== 'undefined');
    vm.pickerReady = (typeof window.ToAviateDatePicker !== 'undefined');

    // ── Which day / how many ──
    // URL params win; else the view remembered for the add-booking round trip;
    // else today + the remembered day count.
    var remembered = readJson(sessionStorage, SchedulerV2Service.VIEW_KEY) || {};
    vm.date = validDate($stateParams.date) || validDate(remembered.date) || SchedulerV2Service.clubNow().format('YYYY-MM-DD');   // the club's today (TaClock)
    // a day chosen before any answer brought the server's clock (this page loaded first) is the DEVICE's today: put right on the
    // first answer when the club's day is another one (a device abroad near midnight; 12 Dec 2026)
    var dateGuessed = !validDate($stateParams.date) && !validDate(remembered.date) && !SchedulerV2Service.clockKnown();
    function redateAfterClock() {
        if (!dateGuessed) { return false; }
        dateGuessed = false;
        var d = SchedulerV2Service.clubNow().format('YYYY-MM-DD');
        if (d === vm.date) { return false; }
        vm.onDateChange(d);
        return true;
    }
    vm.days = validDays($stateParams.days) || validDays(remembered.days) || validDays(readLocal(SchedulerV2Service.DAYS_KEY)) || 1;
    // ── The List view (owner, 10 Dec 2026: "view aircraft availability as a list … all the bookings on 1 or more aircraft (or
    // all?)", for everyone). Drawn by the library (toaviate-scheduler.js 1.5.0, view 'avail') from GET scheduler/v2/availability.
    // URL ?view=list&range=7|14|30&ac=12,type:C152&free=1 (kept only while the list is shown), else the view remembered for
    // this tab (VIEW_KEY), else this browser's last (LIST_KEY), else the timeline, 14 days, every aircraft.
    var listMem = readJson(localStorage, SchedulerV2Service.LIST_KEY) || {};
    vm.view = ($stateParams.view === 'list' || $stateParams.view === 'time') ? $stateParams.view
        : ((remembered.view === 'list' || remembered.view === 'time') ? remembered.view : (listMem.view === 'list' ? 'list' : 'time'));
    vm.listRange = validRange($stateParams.range) || validRange(remembered.range) || validRange(listMem.range) || 14;
    vm.listAc = cleanAc(isSet($stateParams.ac) ? $stateParams.ac : (isSet(remembered.ac) ? remembered.ac : listMem.ac));
    vm.listFree = isSet($stateParams.free) ? $stateParams.free === '1' : (isSet(remembered.free) ? !!remembered.free : !!listMem.free);
    vm.avail = null;            // the last GET scheduler/v2/availability response (verbatim, handed to the directive)
    vm.listFleet = [];          // the aircraft picker's list (every aircraft in scope + any chosen one seen before)
    var knownAc = {};           // id → picker row, every aircraft seen in a list answer (a chosen one out of range keeps its name)
    // "Hide instructors not working today" — the viewer's choice (localStorage), else
    // v1's "show all" override as a seed, else null = "the club setting decides" until
    // the first day response tells us what that is (settings.hide_unavailable_instructors).
    vm.hideUnavailable = readHideChoice();
    // Club filter: 0 = every club the viewer belongs to (the default), else one club id.
    // Only shown when the viewer has more than one club; remembered per browser.
    var CLUB_KEY = 'toaviate_sv2_club';
    vm.clubs = [];
    vm.clubFilter = parseInt(readLocal(CLUB_KEY), 10) || 0;
    // ToAviate staff (owner, 22 Nov 2026: a super admin of every club): the club chosen in Manage Club
    // (current_club_admin) is offered as one more chip, "as ToAviate staff", beside their own clubs. The server
    // shows it to staff only (settings.clubs[].staff_view); access.* is never touched. With no own club the page
    // opens on it; with no club chosen either, a card says where to choose one (vm.noClub).
    vm.staffClub = staffChosenClub();
    vm.noClub = false;
    (function () {
        if (!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff())) { return; }
        var own = ownClubIds();
        if (vm.clubFilter && own.indexOf(vm.clubFilter) < 0) {     // a club chosen earlier: follow today's choice
            vm.clubFilter = vm.staffClub ? vm.staffClub.id : 0;
        }
        if (!own.length) {
            if (vm.staffClub) { vm.clubFilter = vm.staffClub.id; } else { vm.noClub = true; vm.booting = false; }
        }
        writeLocal(CLUB_KEY, String(vm.clubFilter || 0));
    })();
    vm.setClub = function (id) {
        id = parseInt(id, 10) || 0;
        if (id === vm.clubFilter) { return; }
        vm.clubFilter = id;
        writeLocal(CLUB_KEY, String(id));
        monthAsked = {}; monthBusy = {};          // busy dots are per club
        vm.refetch();
    };
    vm.showAll = (vm.hideUnavailable === false);     // kept for the directive's legacy `show-all` binding

    // init() runs at the very end of this function: the `var` state below
    // (fetchSeq, inFlight, poll, picker…) must be assigned before the first fetch.

    // ═══════════════════════════════════════════════════════════════════
    // Data
    // ═══════════════════════════════════════════════════════════════════
    /* 29 Nov 2026 (the owner: a potential solo "is assessed first by a DUAL flight … booked out DUAL for the first flight"): a
       'solo' booking with its instructor on it is a dual lesson. Its chip keeps the solo colour as the potential solo's marker,
       with the dual glyph and the words "Dual lesson · potential solo" (toaviate-scheduler.js 1.3.6 `what`); a booking the
       server already names (a skill test) keeps its own words */
    function markPotentialSolos(day) {
        angular.forEach((day && day.bookings) || [], function (b) {
            if (b && !b.what && SchedulerV2Service.potentialSolo(b.kind, +b.instructor_id > 0)) {
                b.what = { text: SchedulerV2Service.kindWords(b.kind, true), icon: 'dual' };
            }
        });
    }

    var fetchSeq = 0;
    var lastAnswerAt = 0;       // when the last good read arrived (the quiet refresh below)
    // quiet = the refresh of a page left open: nothing dims, and an error leaves what is drawn alone
    function fetch(quiet) {
        var seq = ++fetchSeq;
        quiet = quiet === true;
        if (!quiet) {
            vm.loading = true;
            vm.error = null;
        }
        if (vm.view === 'list') { return fetchList(seq, quiet); }
        // hide_unavailable=1 applies the one availability rule whatever the club setting;
        // show_all_instructors=1 is the viewer's override of a club that hides them.
        var params = { date: vm.date, days: vm.days };
        if (vm.clubFilter) { params.club_id = vm.clubFilter; }
        if (vm.hideUnavailable === true) { params.hide_unavailable = 1; }
        else if (vm.hideUnavailable === false) { params.show_all_instructors = 1; }
        return SchedulerV2Service.GetDay(params)
            .then(function (data) {
                if (seq !== fetchSeq || page_left) { return data; }
                vm.loading = false;
                if (quiet && (!data || !data.success)) { return data; }
                if (!data || !data.success) {
                    vm.error = textOf(data && data.message) || 'The schedule could not be loaded.';
                    vm.booting = false;      // the error card, not the runway
                    return data;
                }
                if (redateAfterClock()) { return data; }
                markPotentialSolos(data);
                vm.day = data;
                bootDone();
                applyAnswer(data);
                return data;
            });
    }
    // The List view's read (the same club filter; plane_ids = the picker's choice, ids and 'type:<type>')
    var askedAc = null;         // the aircraft choice the last list read asked for ('' = every aircraft)
    function fetchList(seq, quiet) {
        var params = { date: vm.date, days: vm.listRange };
        if (vm.clubFilter) { params.club_id = vm.clubFilter; }
        askedAc = vm.listAc.join(',');
        if (vm.listAc.length) { params.plane_ids = askedAc; }
        return SchedulerV2Service.GetAvailability(params)
            .then(function (data) {
                if (seq !== fetchSeq || page_left) { return data; }
                vm.loading = false;
                if (quiet && (!data || !data.success)) { return data; }
                if (!data || !data.success) {
                    // the last list stays drawn under the error card ("Try again")
                    vm.error = textOf(data && data.message) || 'The list could not be loaded.';
                    vm.booting = false;
                    return data;
                }
                if (redateAfterClock()) { return data; }
                // a potential solo with its instructor reads "Dual lesson · potential solo", as its chip on the timeline
                angular.forEach(data.dates || [], function (d) { angular.forEach(d.aircraft || [], function (a) { markPotentialSolos(a); }); });
                vm.avail = data;
                vm.listFleet = listFleetOf(data);
                bootDone();
                applyAnswer(data);
                return data;
            });
    }
    // what both reads carry: settings, the version, the clubs (chips), the waiting-list badge
    function applyAnswer(data) {
                lastAnswerAt = Date.now();
                vm.settings = data.settings || {};
                vm.version = data.schedule_version;
                if (typeof vm.settings.is_staff !== 'undefined') { vm.isStaff = !!vm.settings.is_staff; }
                // no choice yet → the toggle starts where the club setting puts it
                if (vm.hideUnavailable === null) { vm.hideUnavailable = parseInt(vm.settings.hide_unavailable_instructors, 10) === 1; vm.showAll = !vm.hideUnavailable; }
                // the viewer's clubs (independent of the filter) → the club chips; ToAviate staff's chosen club is a
                // chip of its own (staff: true), whether or not the day was asked for it
                if (vm.settings.clubs && vm.settings.clubs.length) {
                    var staffShown = vm.settings.clubs.filter(function (c) { return c.staff_view; })[0];
                    if (staffShown && (!vm.staffClub || parseInt(staffShown.id, 10) !== vm.staffClub.id)) {
                        vm.clubFilter = vm.staffClub ? vm.staffClub.id : 0; writeLocal(CLUB_KEY, String(vm.clubFilter));
                        vm.refetch();
                        return data;
                    }
                    vm.clubs = vm.settings.clubs.filter(function (c) { return !c.staff_view; })
                        .map(function (c) { return { id: parseInt(c.id, 10), title: String(c.title || '').trim() }; });
                    if (vm.staffClub && !vm.clubs.some(function (c) { return c.id === vm.staffClub.id; })) {
                        if (staffShown && String(staffShown.title || '').trim()) { vm.staffClub.title = String(staffShown.title).trim(); }
                        vm.clubs.push(vm.staffClub);
                    }
                    if (vm.clubFilter && !vm.clubs.some(function (c) { return c.id === vm.clubFilter; })) { vm.clubFilter = 0; writeLocal(CLUB_KEY, '0'); }
                }
                // Re-allocate aircraft follows the server for the chosen club (its super admin, as ToAviate staff)
                vm.isManager = isManagerAnywhere() || !!staffShown;
                refreshOpsClubs();
                // staff: the club's open requests; member: their own open ones (backend counts both)
                if (typeof data.waiting_requests_open !== 'undefined') { vm.waitingBadge = parseInt(data.waiting_requests_open, 10) || 0; }
                return data;
    }

    // ── URL ↔ state (replace, never push: the page is one stop in history) ──
    // The List view's choices ride in the URL only while it is shown (a timeline URL stays ?date&days).
    function syncUrl() {
        if (page_left || $state.current.name !== STATE) { return; }
        var p = { date: vm.date, days: String(vm.days), view: null, range: null, ac: null, free: null };
        if (vm.view === 'list') {
            p.view = 'list'; p.range = String(vm.listRange);
            p.ac = vm.listAc.length ? vm.listAc.join(',') : null;
            p.free = vm.listFree ? '1' : null;
        }
        $state.go(STATE, p, { notify: false, location: 'replace' });
    }
    function rememberView() {
        writeJson(sessionStorage, SchedulerV2Service.VIEW_KEY, { date: vm.date, days: vm.days, view: vm.view, range: vm.listRange, ac: vm.listAc.join(','), free: vm.listFree });
        writeLocal(SchedulerV2Service.DAYS_KEY, String(vm.days));
        writeJson(localStorage, SchedulerV2Service.LIST_KEY, { view: vm.view, range: vm.listRange, ac: vm.listAc.join(','), free: vm.listFree });
    }

    // ── The List view: which view, how many days, which aircraft, "Only free time" ──
    vm.onViewChange = function (view) {
        view = view === 'list' ? 'list' : 'time';
        if (view === vm.view) { return; }
        vm.view = view;
        vm.error = null;
        rememberView(); syncUrl(); fetch();
    };
    vm.onListRange = function (range) {
        range = validRange(range);
        if (!range || range === vm.listRange) { return; }
        vm.listRange = range;
        rememberView(); syncUrl(); fetch();
    };
    // drawn from the same answer: nothing to fetch
    vm.onListFree = function (on) {
        on = !!on;
        if (on === vm.listFree) { return; }
        vm.listFree = on;
        rememberView(); syncUrl();
    };
    // the picker (<mc-ac-pick multi types key="id">): '' / [] = every aircraft. Its ng-model has already written vm.listAc by
    // the time on-change runs, so the choice is compared with what the last read asked for.
    vm.onListAircraft = function (values) {
        vm.listAc = cleanAc(values);
        if (vm.listAc.join(',') === askedAc) { return; }
        rememberView(); syncUrl(); fetch();
    };
    // the picker's rows: every aircraft of the answer's scope (resources.aircraft, the timeline's rows), plus a chosen one not in
    // these days (kept by name: "not on the scheduler in these days"), so a chip never shows a bare id
    function listFleetOf(data) {
        var out = [], seen = {};
        angular.forEach(((data && data.resources) || {}).aircraft || [], function (a) {
            var row = { id: String(a.id), reg: a.reg, type: a.type || '', model: String(a.model || '').replace(/[\s-]+$/, ''), c: a.colour || '',
                sub: a.hidden ? 'Hidden from the scheduler' : '' };
            knownAc[row.id] = row; seen[row.id] = true; out.push(row);
        });
        angular.forEach(vm.listAc, function (v) {
            if (v.indexOf('type:') === 0 || seen[v] || !knownAc[v]) { return; }
            out.push(angular.extend({}, knownAc[v], { sub: 'Not on the scheduler in these days' }));
        });
        return out;
    }

    vm.onDateChange = function (date) {
        date = validDate(date);
        if (!date || date === vm.date) { return; }
        vm.date = date;
        rememberView(); syncUrl(); fetch();
    };
    vm.onDaysChange = function (days) {
        days = validDays(days);
        if (!days || days === vm.days) { return; }
        vm.days = days;
        rememberView(); syncUrl(); fetch();
    };
    // The library's hide toggle (hideToggle:{on} / on.hideToggle). The choice is
    // remembered per browser and the day is refetched with the matching param.
    vm.toggleHide = function (on) {
        on = !!on;
        if (on === vm.hideUnavailable) { return; }
        vm.hideUnavailable = on;
        vm.showAll = !on;
        writeLocal(SchedulerV2Service.HIDE_KEY, on ? '1' : '0');
        fetch();
    };
    // the library's older "show all" switch is the same choice, inverted
    vm.toggleShowAll = function (on) { vm.toggleHide(!on); };
    vm.groupToggle = function () { /* the library remembers its own group state */ };

    // ── Version polling (30 s, visible tab only) ──
    var poll = null;
    function startPolling() {
        poll = $interval(checkVersion, POLL_MS);
        document.addEventListener('visibilitychange', onVisibility);
    }
    function onVisibility() { if (document.visibilityState === 'visible') { checkVersion(); } }
    function checkVersion() {
        if (page_left || document.visibilityState !== 'visible' || vm.loading || !(vm.view === 'list' ? vm.avail : vm.day)) { return; }
        // A page left open (12 Dec 2026): the library moves its own now-line, but what the SERVER works out from the clock
        // (which bookings may still be changed, today's free time on the List view, the day itself) is only as fresh as
        // the last read. With nothing changing on the schedule nothing asked again, so after REFRESH_MS the page reads
        // quietly; coming back to the tab after that long does the same at once (onVisibility).
        if (lastAnswerAt && Date.now() - lastAnswerAt > REFRESH_MS) { fetch(true); return; }
        SchedulerV2Service.GetVersion(vm.clubFilter || undefined).then(function (data) {
            if (page_left || !data || !data.success) { return; }
            if (typeof vm.version !== 'undefined' && String(data.schedule_version) !== String(vm.version)) {
                vm.version = data.schedule_version;
                vm.refetch();
            }
        });
    }

    $scope.$on('$destroy', function () {
        page_left = true;
        if (poll) { $interval.cancel(poll); poll = null; }
        offRefresh(); offWaiting(); offChildExit();
        document.removeEventListener('visibilitychange', onVisibility);
        if (picker) { try { picker.destroy(); } catch (e) {} picker = null; }
    });

    // ═══════════════════════════════════════════════════════════════════
    // Date picker (library popover anchored on the toolbar's date button)
    // ═══════════════════════════════════════════════════════════════════
    var picker = null, pickerAnchor = null;
    var monthBusy = {};     // 'YYYY-MM' → { 'YYYY-MM-DD': count }
    var monthAsked = {};
    // Synchronous 0..3 for a day's dots (the picker AND the phone strip ask this);
    // a month seen for the first time is fetched and the picker redrawn.
    vm.busyFor = function (dateStr) {
        if (!dateStr) { return 0; }
        var ym = String(dateStr).substr(0, 7);
        var m = monthBusy[ym];
        if (!m && !monthAsked[ym]) { loadMonth(ym); }
        return m ? SchedulerV2Service.busyLevel(m[dateStr]) : 0;
    };
    // `anchor` is { el } — the toolbar's date button (the library re-renders its
    // toolbar, so the element changes; a fresh element gets a fresh popover).
    // attach() binds its own click-toggle on the button, so once attached the
    // button's later clicks are the library's; only the first press opens here,
    // deferred past the click that is still bubbling.
    vm.pickDate = function (anchor) {
        var el = anchor && anchor.el;
        if (!vm.pickerReady || !el) { return; }
        if (picker && pickerAnchor === el) { return; }
        if (picker) { try { picker.destroy(); } catch (e) {} picker = null; }
        pickerAnchor = el;
        picker = window.ToAviateDatePicker.attach(el, {
                value: vm.date,
                weekStart: parseInt(vm.settings.week_start, 10) === 0 ? 0 : 1,
                dots: true,
                today: function () { return SchedulerV2Service.clubNow().format('YYYY-MM-DD'); },     // the club's day, not the device's
                getBusy: vm.busyFor,
                onMonthChange: function (yyyyMm) { loadMonth(yyyyMm); },
                onPick: function (dateStr) { $scope.$evalAsync(function () { vm.onDateChange(dateStr); }); }
        });
        var handle = picker;
        $timeout(function () { if (handle === picker && !handle.isOpen()) { handle.open(); } }, 0, false);
    };
    function loadMonth(yyyyMm) {
        if (!/^\d{4}-\d{2}$/.test(yyyyMm) || monthAsked[yyyyMm]) { return; }
        monthAsked[yyyyMm] = true;
        // asked from library callbacks (no digest running) — $evalAsync gets $http going
        $scope.$evalAsync(function () {
            SchedulerV2Service.GetMonth(yyyyMm, vm.clubFilter || undefined).then(function (data) {
                if (page_left || !data || !data.success) { delete monthAsked[yyyyMm]; return; }
                monthBusy[yyyyMm] = data.days || {};
                if (picker) { picker.picker.refresh(); }
                if (vm.scheduler && vm.scheduler.instance && vm.scheduler.instance.render) { vm.scheduler.instance.render(); }
            });
        });
    }
    vm.refetch = function () { SchedulerV2Service.InvalidateMonths(); monthBusy = {}; monthAsked = {}; return fetch(); };

    // ═══════════════════════════════════════════════════════════════════
    // Create / edit → the booking form, a slide-out PANEL over this page
    // ═══════════════════════════════════════════════════════════════════
    // The form (Bookings2Controller, snazzy templates — owned by the form agent) lives in
    // CHILD states of this one, rendered into <ui-view name="panel"> at the end of
    // scheduler_v2.html: dashboard.scheduler_v2.add (/new?plane_id&instructor_id&start&duration)
    // and dashboard.scheduler_v2.edit (/edit/:booking_id). Entering a child is a state
    // change (not a search change), so the parent's reloadOnSearch:false does not block
    // it, and the parent controller is NOT re-instantiated (no `reload` on the transition).
    // The panel broadcasts `sv2:refresh` {date} after a save; leaving it back to the parent
    // also refetches (once — see onChildExit). Until those states are registered the
    // legacy pages are the fallback so the buttons never go dead.
    var ADD_STATE = STATE + '.add', EDIT_STATE = STATE + '.edit';
    function hasState(name) { try { return !!$state.get(name); } catch (e) { return false; } }

    // draft = { plane_id, instructor_id, start, end, source: 'button'|'gap'|'drag' } from the library:
    // a drag-select on an aircraft row carries plane_id, on an instructor row {plane_id:0, instructor_id}.
    // The "+ New booking" button means "a booking on the day I'm looking at": the current date at
    // day_start, 60 min. Times are wall-clock strings end to end (no moment() on a zoned string).
    vm.create = function (draft) {
        draft = draft || {};
        var dayStart = /^\d{2}:\d{2}/.test(vm.settings.day_start || '') ? vm.settings.day_start.substr(0, 5) : '09:00';
        var start, duration;
        if (draft.source === 'button' || !draft.start) {
            start = vm.date + 'T' + dayStart + ':00';
            // today: the next half hour, never a start that has already gone (07:00 at 11:10 → "Booking in the past")
            // (the club's clock, SchedulerV2Service.clubNow(): the browser's own is another zone for anyone abroad)
            var clubNow = SchedulerV2Service.clubNow();
            if (vm.date === clubNow.format('YYYY-MM-DD')) {
                var next = clubNow.clone().startOf('minute');
                next.add((30 - (next.minutes() % 30)) % 30 || 30, 'minutes');
                if (next.format('HH:mm') > dayStart && next.isSame(clubNow, 'day')) { start = next.format('YYYY-MM-DD[T]HH:mm:00'); }
            }
            duration = 60;
        } else {
            start = SchedulerV2Service.toLegacyDateTime(draft.start);
            var mins = draft.end ? moment(SchedulerV2Service.toWallClock(draft.end)).diff(moment(SchedulerV2Service.toWallClock(draft.start)), 'minutes') : 0;
            duration = mins > 0 ? Math.max(30, mins) : 60;
        }
        var planeId = parseInt(String(draft.plane_id || '').replace(/w$/, ''), 10);
        var instructorId = parseInt(draft.instructor_id, 10);
        rememberView();
        var params = {
            plane_id: planeId > 0 ? String(planeId) : null,
            instructor_id: instructorId > 0 ? String(instructorId) : null,
            start: start,
            duration: duration
        };
        if (hasState(ADD_STATE)) {
            $state.go(ADD_STATE, params);                 // date/days inherit from this state
        } else {
            console.log('SchedulerV2: ' + ADD_STATE + ' is not registered yet — falling back to dashboard.add_booking');
            $state.go('dashboard.add_booking', angular.extend(params, { from: 'v2' }));
        }
    };
    vm.edit = function (bookingId) {
        rememberView();
        if (hasState(EDIT_STATE)) { $state.go(EDIT_STATE, { booking_id: bookingId }); }
        else {
            console.log('SchedulerV2: ' + EDIT_STATE + ' is not registered yet — falling back to dashboard.edit_booking');
            $state.go('dashboard.edit_booking', { booking_id: bookingId });
        }
    };

    // The panel says "I saved something" → show that day, fresh. A child → parent
    // transition (panel closed) refetches too, unless the refresh just did.
    var lastRefreshAt = 0;
    var offRefresh = $rootScope.$on('sv2:refresh', function (e, payload) {
        if (page_left) { return; }
        payload = payload || {};
        var d = validDate(payload.date);
        // the List view keeps its start while the booking's day is in the days it lists (a booking made from it appears where it was)
        var inList = vm.view === 'list' && d && d >= vm.date && d < moment(vm.date, 'YYYY-MM-DD').add(vm.listRange, 'days').format('YYYY-MM-DD');
        if (d && d !== vm.date && !inList) { vm.date = d; rememberView(); syncUrl(); }
        lastRefreshAt = Date.now();
        vm.refetch();
    });
    var offChildExit = $rootScope.$on('$stateChangeSuccess', function (e, to, toParams, from) {
        if (page_left || !to || !from) { return; }
        var fromChild = String(from.name).indexOf(STATE + '.') === 0;
        if (fromChild && to.name === STATE && (Date.now() - lastRefreshAt) > 1500) { vm.refetch(); }
        // the way back from the panel keeps only some of the query (seen 10 Dec 2026: "?view=list"): put the page's own back
        if (fromChild && to.name === STATE) { $timeout(syncUrl, 0); }
    });

    // ═══════════════════════════════════════════════════════════════════
    // Move / resize — the SAME request v1 sends from a FullCalendar drop
    // ═══════════════════════════════════════════════════════════════════
    // v1 (bookingsController.alertOnDrop/alertOnResize → check_before_changing_event
    // → BookingService.updateBooking) PUTs the whole FullCalendar event object
    // minus a handful of keys. That event is the legacy `bookings_to_events2`
    // shape — user_id, instructor {…}, passengers, free_seats, rental_items,
    // description, tuition_id, course_id, maintenance_flight … all of which the
    // backend's booking_change reads back and REWRITES. The v2 day payload is
    // slimmer, so we fetch the legacy shape for that one booking
    // (GET bookings/edit/{user}/{id} — the edit page's own fetch) and apply the
    // drop to it. Nothing is lost and the wire payload is v1's.
    var inFlight = false;
    vm.move = function (change) { return changeBooking(change, 'move'); };
    vm.resize = function (change) { return changeBooking(change, 'resize'); };

    function changeBooking(change, kind) {
        if (!change || !change.booking) { return $q.reject({ ok: false }); }
        if (inFlight) {
            ToastService.warning('One at a time', 'Another change is still saving — wait for it to finish.');
            return $q.reject({ ok: false, busy: true });
        }
        inFlight = true;
        var booking = change.booking;
        return BookingService.GetEdit(vm.user.id, booking.id).then(function (data) {
            if (!data || !data.success || !data.booking) {
                ToastService.error('Cannot change booking', textOf(data && data.message) || 'You cannot edit this booking.');
                return $q.reject({ ok: false });
            }
            var original = data.booking;
            // a ground session (9 Dec 2026: an instructor booked with no aircraft) moves along its instructor's row or onto
            // another instructor's: no aircraft key at all, `ground: true` + its club (groundPayload)
            var ground = isGroundBooking(booking, original);
            var evnt = ground ? groundPayload(original, change) : buildLegacyPayload(original, change, kind);
            if (!ground && !evnt.plane_id) {
                // never PUT an empty aircraft id — the backend answers "not assigned to aircraft ID ."
                ToastService.error('Cannot change booking', 'The aircraft for this booking could not be worked out — reload the page and try again.');
                return $q.reject({ ok: false });
            }

            // v1 guard 1: the role-based edit window (mirrors backend is_within_edit_window)
            if (!isWithinEditWindow(evnt.end)) {
                ToastService.warning('Past Booking', 'The edit window for this booking has passed — you can no longer amend it.');
                return $q.reject({ ok: false });
            }
            // v1 guard 2: a booking that started > 30 min ago keeps its start time
            // (v1 asked with confirm(); here it is the same question, restyled)
            var pre = $q.when(evnt);
            if (moment(SchedulerV2Service.toWallClock(change.start)).add(30, 'minutes') < SchedulerV2Service.clubNow()) {
                pre = openDialog({
                    mode: 'question',
                    title: 'This booking has already started',
                    message: 'You cannot amend the start date or time of a booking in the past. Would you like to amend the end time along with any other changes you have made?',
                    buttons: [{ label: 'Change the end time only', value: 'keep_start', primary: true }]
                }).then(function (answer) {
                    if (answer !== 'keep_start') { return $q.reject({ ok: false, cancelled: true }); }
                    evnt.start = SchedulerV2Service.toLegacyDateTime(original.start);
                    return evnt;
                });
            }
            return pre.then(function () { return putWithOverrides(evnt, original, [], booking, kind); });
        }).finally(function () { inFlight = false; });
    }

    // Copies check_before_changing_event(event) from bookingsController.js, with two
    // things FullCalendar gave v1 for free worked out here:
    //  • the aircraft. v1 read event.resourceId (the row the chip sits on). The legacy
    //    edit shape (bookings_to_events2) has NEITHER resourceId NOR plane_id — only
    //    plane:{id}. So: the row the chip was dropped on (change.plane_id, a move) →
    //    the legacy plane.id → the v2 booking's plane_id. Never an empty string: the
    //    backend turns that into "not assigned to aircraft ID ." and the edit fails.
    //  • the instructor. A drop onto another instructor's row carries
    //    change.instructor_id; the payload then gets instructor_id AND instructor:{id}
    //    (booking_change prefers instructor->id). Unchanged → left exactly as v1 sends
    //    it (instructor_id absent from the legacy shape → omitted).
    function buildLegacyPayload(legacy, change, kind) {
        var event = angular.extend({}, legacy);           // v1: jQuery.extend({}, event)
        var booking = change.booking || {};
        var legacyPlane = (legacy.plane && legacy.plane.id) || legacy.plane_id || legacy.resourceId || '';
        var planeId = '';
        if (kind === 'move' && change.plane_id !== null && change.plane_id !== undefined && String(change.plane_id) !== '' && String(change.plane_id) !== '0') {
            planeId = String(change.plane_id);
        } else {
            planeId = String(legacyPlane || booking.plane_id || change.plane_id || '');
        }
        // the waiting-list sub-row is "{plane_id}w" → changed_to_waiting_list + strip the w
        var toWaiting = (kind === 'move') ? !!(change.waiting_list || /w$/.test(planeId)) : (parseInt(booking.waiting_list, 10) > 0);
        if (toWaiting) { event.changed_to_waiting_list = true; }
        event.resourceId = planeId.replace(/w$/, '');
        if (event.resourceId === '0') { event.resourceId = ''; }
        event.start = SchedulerV2Service.toLegacyDateTime(change.start);
        event.end = SchedulerV2Service.toLegacyDateTime(change.end);

        var evnt = angular.extend({}, event);
        evnt.plane_id = event.resourceId;
        if (event.instructor_id !== "") {                  // (undefined on the legacy shape → omitted, exactly as v1)
            evnt.instructor_id = event.instructor_id;
        } else {
            evnt.instructor_id = "0";
        }
        // instructor re-assignment (a drop onto another instructor's row)
        var currentIns = parseInt((legacy.instructor && legacy.instructor.id) || booking.instructor_id || 0, 10) || 0;
        var newIns = parseInt(change.instructor_id, 10);
        if (change.instructor_id !== null && change.instructor_id !== undefined && !isNaN(newIns) && newIns !== currentIns) {
            evnt.instructor_id = String(newIns);
            evnt.instructor = newIns > 0 ? { id: newIns } : "";
        }
        delete evnt._start;
        delete evnt._end;
        delete evnt._id;
        delete evnt.source;
        delete evnt._allDay;
        delete evnt.allDay;
        delete evnt.className;
        delete evnt.plane;
        delete evnt.title;
        delete evnt.editable;
        delete evnt.resourceIds;
        evnt.update_rental_items = true;
        // Rental items (23 Nov 2026): this page can ask. A rental item that is not left at the new time comes back as a
        // conflict that names it; "Move it without them" re-sends with rental_items_ack (never dropped silently).
        evnt.rental_items_strict = true;
        return evnt;                                       // updateBooking adds person_editing
    }

    // ── a ground session (owner, 9 Dec 2026: an instructor booked with NO aircraft; Bookings::is_ground, CONTRACT §3) ──
    // The day read says kind 'ground' (and ground: true); the legacy edit shape has no aircraft for it (plane null).
    function isGroundBooking(booking, legacy) {
        return SchedulerV2Service.isGround(booking) || !!(legacy && legacy.ground === true);
    }
    // The drop on the legacy edit shape, as a ground edit: NO aircraft key (plane_id / resourceId / resourceIds / plane), none
    // of what a ground session cannot have (waiting list, rental items, passengers, voucher, maintenance, solo), `ground: true`
    // and its club. A drop onto another instructor's row moves it to them; with nobody named (its pilot is its own instructor)
    // the pilot follows, so it stays "nobody named" (the library never offers an aircraft row: refused there, 1.4.0).
    function groundPayload(legacy, change) {
        var booking = change.booking || {};
        var evnt = angular.extend({}, legacy);
        ['_start', '_end', '_id', 'source', '_allDay', 'allDay', 'className', 'plane', 'title', 'editable', 'resourceIds', 'resourceId',
            'plane_id', 'color', 'opacity', 'passengers', 'rental_items', 'free_seats', 'voucher_id', 'maintenance_flight', 'solo',
            'waiting_list', 'changed_to_waiting_list', 'tuition_required'].forEach(function (k) { delete evnt[k]; });
        var curIns = parseInt((legacy.instructor && legacy.instructor.id) || booking.instructor_id || 0, 10) || 0;
        var newIns = parseInt(change.instructor_id, 10);
        var ins = (!isNaN(newIns) && newIns > 0) ? newIns : curIns;
        var nobody = booking.no_student === true || (curIns > 0 && parseInt(legacy.user_id, 10) === curIns);
        evnt.ground = true;
        evnt.club_id = parseInt(legacy.club_id || booking.club_id, 10) || 0;
        evnt.start = SchedulerV2Service.toLegacyDateTime(change.start);
        evnt.end = SchedulerV2Service.toLegacyDateTime(change.end);
        evnt.instructor_id = String(ins);
        evnt.instructor = ins > 0 ? { id: ins } : '';
        if (nobody && ins > 0) { evnt.user_id = ins; }
        return evnt;                                       // updateBooking adds person_editing
    }

    // PUT, and on a conflict re-PUT with the override the user chose (v1:
    // override_booking_change(flag) sets vm.error_event[flag] = true and resubmits).
    // Overrides are CUMULATIVE: `evnt` is the same object on every round, so every
    // flag granted so far rides along with the new one. The dialog shows only what
    // the LATEST response reports; an error whose flag was already granted (the
    // backend repeats "instructor is not available" even when it is being
    // overridden) is shown as applied, with no second button.
    // `granted` = the override flags the user has pressed so far (update_rental_items
    // is always on the payload, as v1 sends it, but only counts once confirmed).
    // `kind` ('move' | 'resize') only chooses the words for a rental item left behind: a booking made longer was not "moved"
    function putWithOverrides(evnt, original, granted, booking, kind) {
        return BookingService.updateBooking(evnt, vm.user.id).then(function (data) {
            if (data && data.success == true) {
                // say what happened, in the scheduler's words: "Booking updated · Thu 12 Nov · 11:00 – 13:00"
                // (ONE toast: two raised together sit on top of each other, so when a rental item was left behind the
                // warning below is the one shown — it says the booking moved, and without what)
                if (!(angular.isArray(data.rental_items_dropped) && data.rental_items_dropped.length)) {
                    ToastService.success('Booking updated', SchedulerV2Service.fmtShortDate(evnt.start) + ' · ' + SchedulerV2Service.fmtRange(evnt.start, evnt.end) + (evnt.changed_to_waiting_list ? ' · on the waiting list' : ''));
                }
                // Rental items (23 Nov 2026): what could not follow the booking, said once it has moved
                if (angular.isArray(data.rental_items_dropped) && data.rental_items_dropped.length) {
                    // "Headset" (its only one) · "Headset × 2" (both) · "Headset × 1 of 2" (one stayed on the booking)
                    ToastService.warning((kind === 'resize' ? 'Saved without ' : 'Moved without ') + data.rental_items_dropped.map(function (d) {
                        var asked = parseInt(d.asked, 10) || 0, kept = Math.max(0, parseInt(d.kept, 10) || 0), lost = Math.max(1, asked - kept);
                        return d.rental_item_title + (kept > 0 ? ' × ' + lost + ' of ' + asked : (lost > 1 ? ' × ' + lost : ''));
                    }).join(', '),
                        'Not left at the new time. The rest of the booking is unchanged.');
                }
                var freed = { club_id: original.club_id || booking.club_id, start: original.start || booking.start, end: original.end || booking.end,
                    plane_id: (original.plane && original.plane.id) || original.plane_id || booking.plane_id,
                    instructor_id: (original.instructor && original.instructor.id) || booking.instructor_id || 0 };
                return vm.refetch().then(function () { checkFreedSlot(freed); return { ok: true }; });
            }
            // clubs.double_booking_by: the drop would put the booking on the waiting list (a second
            // booking on a taken slot) and this club does not let this user do that. Never overridable,
            // so no conflict dialog — one friendly toast and the chip reverts. (The library already refuses
            // the drop client-side when the day payload says can_wait:false; this is the backend's word.)
            if (data && data.error === 'DOUBLE_BOOKING_NOT_ALLOWED') {
                var who = (data.double_booking_by === 'admins') ? 'admins' : 'instructors and admins';
                ToastService.error('Slot already taken', 'This club only lets ' + who + ' add a second booking on a taken slot (the waiting list).');
                return $q.reject({ ok: false });
            }
            var errors = conflictErrors(data || {}, granted, kind);
            if (!errors.length) {
                ToastService.error('Booking not changed', textOf(data && data.message) || 'The booking could not be changed. It is back where it was.');
                return $q.reject({ ok: false });
            }
            ToastService.handledInline();             // the conflict dialog IS the message — keeps the write guard's "Not saved" quiet
            return openDialog({ mode: 'conflict', errors: errors, response: data, granted: granted }).then(function (override) {
                if (!override) { return $q.reject({ ok: false, cancelled: true }); }
                evnt[override] = true;                          // cumulative: every earlier flag is still on evnt
                if (granted.indexOf(override) < 0) { granted.push(override); }
                return putWithOverrides(evnt, original, granted, booking, kind);
            });
        });
    }

    // v1's error → dialog mapping, verbatim (message, api detail, override flag, button),
    // plus the aircraft clash v1 never named. `granted` = flags already on the payload.
    function conflictErrors(data, granted, kind) {
        granted = granted || [];
        var errors = [];
        // 21 Nov 2026: someone let in only as Ops staff brings no override (the server drops it): the server says so with
        // can_currency_override:false + admin_can_override:true, and the dialog says who can instead of offering a button
        var ADMIN_CAN = data.admin_can_override === true ? 'An admin can override this.' : '';
        function push(e) {
            e.granted = granted.indexOf(e.override) > -1;
            if (e.granted) { e.button = ""; }
            errors.push(e);
        }
        if (data.instructor !== true && typeof data.instructor !== 'undefined') {
            push({
                type: "instructor",
                message: "It looks like your instructor is not available on the updated date and time",
                api: data.instructor,
                override: "instructor_override",
                // v1 never offers this one from a drag; the backend now says who may
                // override (can_override) — only then is the button shown.
                button: (data.can_override === true) ? "Override & Save" : "",
                note: (data.can_override === true) ? "" : ADMIN_CAN
            });
        }
        if (data.plane !== true && typeof data.plane !== 'undefined') {
            push({
                type: "plane",
                message: "The aircraft is not available at the new date and time",
                api: data.plane,
                override: "",
                button: ""
            });
        }
        if (data.check_user !== true && typeof data.check_user !== 'undefined') {
            if (String(data.check_user).indexOf("self-certify") > -1) {
                push({
                    type: "check_user",
                    message: "It would appear that you are not within the currency requirements to book this aircraft for this flight.",
                    api: data.check_user,
                    override: "currency_override",
                    button: (data.can_currency_override === false) ? "" : "I am Current",
                    note: (data.can_currency_override === false) ? ADMIN_CAN : ""
                });
            } else if (data.check_user_reason === "no_payment_method") {
                // no payment method in the club (2026-11-08) — an admin of the club may book it anyway
                push({
                    type: "check_user",
                    message: "No payment method is set up for this flight.",
                    api: data.check_user,
                    override: (data.can_payment_override === true) ? "payment_override" : "",
                    button: (data.can_payment_override === true) ? "Book without a payment method" : ""
                });
            } else {
                push({
                    type: "check_user",
                    message: "It looks like your user account does not allow this booking to happen",
                    api: data.check_user,
                    override: "",
                    button: ""
                });
            }
        } else if (data.rental_items !== true && typeof data.rental_items !== 'undefined') {
            push({
                type: "rental_items",
                message: (angular.isArray(data.rental_items) && data.rental_items.length > 1) ? "Rental items on this booking are not left at the new time" : "A rental item on this booking is not left at the new time",
                api: data.rental_items,
                override: "rental_items_ack",
                button: (kind === 'resize' ? "Save without " : "Move it without ") + (data.rental_items.length === 1 && +data.rental_items[0].required_number - Math.max(0, +data.rental_items[0].number_available) === 1 ? "it" : "them")
            });
        }
        return errors;
    }

    function openDialog(dialog) {
        return $uibModal.open({
            templateUrl: 'views/modals/scheduler_conflict.html',
            controller: 'SchedulerConflictController',
            controllerAs: 'vm',
            windowClass: 'sv2-modal-window',
            backdrop: 'static',
            resolve: { dialog: function () { return dialog; } }
        }).result.then(function (v) { return v; }, function () { return null; });
    }

    // Mirrors bookingsController.isWithinEditWindow (backend is_within_edit_window).
    function isWithinEditWindow(bookingEnd) {
        // on the club's clock (12 Dec 2026): the server's rule reads the end as club time against \ClubClock
        var endMoment = moment(SchedulerV2Service.toWallClock(bookingEnd)), nowMoment = SchedulerV2Service.clubNow();
        if (endMoment.isAfter(nowMoment)) { return true; }
        var club = vm.user.current_club_admin;
        if (!club) { return false; }
        if (vm.user.access.super_admin && vm.user.access.super_admin.indexOf(parseInt(club.id)) > -1) { return true; }
        // ToAviate staff at the club they chose: its super admin there (the server's settings.clubs[].staff_view)
        if (((vm.settings && vm.settings.clubs) || []).some(function (c) { return c.staff_view && parseInt(c.id, 10) === parseInt(club.id, 10); })) { return true; }
        var windowMinutes;
        if (vm.user.access.manager.indexOf(parseInt(club.id)) > -1) {
            windowMinutes = parseInt(club.edit_window_admin_minutes) || 0;
        } else if (vm.user.access.instructor.indexOf(parseInt(club.id)) > -1) {
            windowMinutes = parseInt(club.edit_window_instructor_minutes) || 0;
        } else {
            windowMinutes = parseInt(club.edit_window_member_minutes);
            if (isNaN(windowMinutes)) { windowMinutes = 60; }
        }
        if (windowMinutes === 0) { return true; }
        return nowMoment.isSameOrBefore(endMoment.clone().add(windowMinutes, 'minutes'));
    }

    // ═══════════════════════════════════════════════════════════════════
    // Booking card
    // ═══════════════════════════════════════════════════════════════════
    vm.openBooking = function (booking) {
        if (!booking || !booking.id) { return; }
        var ctx = { userId: vm.user.id, isStaff: vm.isStaff, now: vm.day && vm.day.now, summary: booking };
        $uibModal.open({
            templateUrl: 'views/modals/scheduler_booking_card.html',
            controller: 'SchedulerBookingCardController',
            controllerAs: 'vm',
            windowClass: 'sv2-modal-window sv2-sheet-window',
            resolve: { bookingId: function () { return booking.id; }, ctx: function () { return ctx; } }
        }).result.then(function (res) {
            res = res || {};
            if (res.action === 'edit') {
                vm.edit(res.booking.id);
            } else if (res.action === 'bookout') {
                $state.go('dashboard.my_account.bookout_with_booking', { booking_id: res.booking.id });
            } else if (res.action === 'bookin') {
                if (res.booking.plane_log_sheet_id) { $state.go('dashboard.my_account.book_in', { id: res.booking.plane_log_sheet_id }); }
                else { $state.go('dashboard.my_account'); }
            } else if (res.action === 'records') {
                // Student records: previousState is this state with ?date&days, so its BACK lands
                // back on the same day (CLAUDE.md "Student records — return path"). Without a course
                // the page shows its course picker.
                var rb = res.booking || {}, rp = { club_id: rb.club_id, student_id: rb.pilot && rb.pilot.id };
                if (parseInt(rb.course_id, 10) > 0) { rp.course_id = rb.course_id; }
                $state.go('dashboard.manage_user.student_records', rp);
            } else if (res.action === 'history') {
                $state.go('dashboard.my_account.booking_audit_trail', { booking_id: res.booking.id });
            } else if (res.action === 'rental') {
                // Rental items (23 Nov 2026): "Who has what" on that booking's day (Manage Club v2, the club's staff)
                $state.go('dashboard.v2.mc_rental_who', { day: String(res.booking.start || '').slice(0, 10) || null, item: (res.booking.rental_items && res.booking.rental_items[0] && res.booking.rental_items[0].id) || null });
            } else if (res.action === 'cancelled') {
                var b = res.booking || {};
                vm.refetch().then(function () {
                    checkFreedSlot({ club_id: b.club_id, start: b.start, end: b.end, plane_id: b.plane_id, instructor_id: b.instructor_id });
                });
            } else if (res.action === 'refetch') {
                vm.refetch();
            } else if (res.action === 'plan_change') {
                vm.planChange(res.booking || {});
            }
        }, function () {});
    };

    // ═══════════════════════════════════════════════════════════════════
    // Waiting list
    // ═══════════════════════════════════════════════════════════════════
    // Staff: after a cancel or move, who on the waiting list could take the freed slot?
    function checkFreedSlot(slot) {
        if (!vm.isStaff || !slot || !slot.start || !slot.end) { return; }
        var params = {
            club_id: slot.club_id,
            start: SchedulerV2Service.toWallClock(slot.start),      // wall-clock strings, never shifted
            end: SchedulerV2Service.toWallClock(slot.end),
            plane_id: slot.plane_id,
            instructor_id: slot.instructor_id || 0
        };
        WaitingRequestsService.Matches(params).then(function (data) {
            if (page_left || !data || !data.success) { return; }
            var list = data.matches || [];
            if (!list.length) { return; }
            vm.match = { count: list.length, slot: params, date: String(params.start).substr(0, 10), label: SchedulerV2Service.fmtShortDate(slot.start) + ' · ' + SchedulerV2Service.fmtRange(slot.start, slot.end) };
            ToastService.success('Waiting list', list.length + (list.length === 1 ? ' person' : ' people') + ' on the waiting list could take this slot', { confetti: false });
        });
    }
    vm.dismissMatch = function () { vm.match = null; };

    // opts: { date } = open the staff panel on that day (the booking panel's "back to the waiting list" link)
    vm.openWaitingList = function (slot, opts) {
        var clubsP = loadClubs();
        var opener = vm.isStaff ? openStaffPanel : openMemberForm;
        clubsP.then(function (clubs) { opener(clubs, slot, opts || {}); });
    };
    vm.openMatches = function () { if (vm.match) { vm.openWaitingList(vm.match.slot); } };

    // Cancellations (staff): recent cancellations + the fee decision (CancellationFeesService). Only the clubs the
    // viewer is staff at; the scheduler's club filter wins when it is one of them.
    vm.openCancellations = function () {
        loadClubs().then(function (clubs) {
            var a = (vm.user && vm.user.access) || {};
            var staffIds = [].concat(a.manager || [], a.instructor || [], a.super_admin || []).map(function (x) { return parseInt(x, 10); });
            var mine = (clubs || []).filter(function (c) { return c.staff_view || staffIds.indexOf(parseInt(c.id, 10)) > -1; });
            if (!mine.length) { mine = clubs || []; }
            var pick = (vm.clubFilter && mine.some(function (c) { return parseInt(c.id, 10) === vm.clubFilter; })) ? vm.clubFilter : defaultClubId(mine);
            if (!mine.some(function (c) { return parseInt(c.id, 10) === parseInt(pick, 10); })) { pick = mine.length ? parseInt(mine[0].id, 10) : 0; }
            $uibModal.open({
                templateUrl: 'views/modals/cancellations_panel.html',
                controller: 'CancellationsPanelController',
                controllerAs: 'vm',
                windowClass: 'sv2-modal-window sv2-wide-window',
                resolve: { ctx: function () { return { clubs: mine, club_id: pick }; } }
            }).result.then(angular.noop, angular.noop);
        });
    };

    // Re-allocate aircraft (owner, 10 Nov 2026; managers only): one aircraft per instructor per type for a day,
    // previewed then applied, or the next N days in one go. Only the clubs the viewer manages; the scheduler's club
    // filter wins when it is one of them. The panel starts on the scheduler's day and refetches on a change.
    vm.openReallocate = function () {
        loadClubs().then(function (clubs) {
            var a = (vm.user && vm.user.access) || {};
            var managerIds = [].concat(a.manager || [], a.super_admin || []).map(function (x) { return parseInt(x, 10); });
            // c.staff_view: ToAviate staff's chosen club (its super admin there; the server decides)
            var mine = (clubs || []).filter(function (c) { return c.staff_view || managerIds.indexOf(parseInt(c.id, 10)) > -1; });
            if (!mine.length) { ToastService.warning('Admins only', 'Only a club admin can re-allocate aircraft.'); return; }
            var pick = (vm.clubFilter && mine.some(function (c) { return parseInt(c.id, 10) === vm.clubFilter; })) ? vm.clubFilter : defaultClubId(mine);
            if (!mine.some(function (c) { return parseInt(c.id, 10) === parseInt(pick, 10); })) { pick = parseInt(mine[0].id, 10); }
            // the day's bookings, so the panel can say WHICH booking stays put (kept rows carry only an id + reason)
            var byId = {};
            angular.forEach((vm.day && vm.day.bookings) || [], function (b) { if (b && b.id) { byId[b.id] = b; } });
            $uibModal.open({
                templateUrl: 'views/modals/reallocate_panel.html',
                controller: 'ReallocatePanelController',
                controllerAs: 'vm',
                windowClass: 'sv2-modal-window sv2-wide-window',
                resolve: { ctx: function () { return { clubs: mine, club_id: pick, date: vm.date, bookings: byId, schedulerDate: vm.date }; } }
            }).result.then(function (r) { if (r && r.changed) { vm.refetch(); } }, function (r) { if (r && r.changed) { vm.refetch(); } });
        });
    };

    // Book maintenance (owner, 9 Dec 2026): for the clubs where the viewer holds the Ops area (Ops staff, admins, super admins,
    // ToAviate staff: McRoles, the server's answer); the club is chosen the way Re-allocate chooses it (the scheduler's club filter
    // when it is one of them, else the default club, else the first). The shared dialog (js/v2/mc_fleet/mc_fleet_plan.js) asks
    // for the aircraft; the scheduler refetches after a save. The booking card's "Change" opens it on that maintenance.
    vm.opsClubs = [];
    var opsAsked = '';
    function refreshOpsClubs() {
        var ids = (vm.clubs || []).map(function (c) { return parseInt(c.id, 10); }).filter(function (id) { return id > 0; });
        var key = ids.join(',');
        if (key === opsAsked) { return; }
        opsAsked = key;
        $q.all(ids.map(function (id) { return McRoles.load(id).then(function () { return McRoles.can('ops', id) ? id : 0; }, function () { return 0; }); }))
            .then(function (list) { if (!page_left && opsAsked === key) { vm.opsClubs = list.filter(function (id) { return id > 0; }); } });
    }
    function planClub() {
        var mine = vm.opsClubs.map(function (id) { return { id: id }; });
        if (!mine.length) { return 0; }
        var pick = (vm.clubFilter && vm.opsClubs.indexOf(vm.clubFilter) > -1) ? vm.clubFilter : defaultClubId(mine);
        return vm.opsClubs.indexOf(parseInt(pick, 10)) > -1 ? parseInt(pick, 10) : vm.opsClubs[0];
    }
    vm.plan = null;
    vm.openPlan = function () {
        var club = planClub();
        if (!club) { ToastService.warning('Ops staff and admins only', 'Booking maintenance is for the club’s Ops staff, admins and super admins.'); return; }
        vm.plan = { club: club, plane: null, fixed: false, day: vm.date };
    };
    vm.planChange = function (b) {
        var m = (b && b.maintenance) || {};
        vm.plan = { club: parseInt(b.club_id, 10), plane: parseInt(m.plane_id || (b.aircraft && b.aircraft.id), 10), fixed: true,
            item: { booking_id: b.id, from: m.from || b.start, until: m.until || b.end, what: m.what, notes: m.notes, whole_days: m.whole_days } };
    };
    vm.planSaved = function () { vm.plan = null; vm.refetch(); };

    function openStaffPanel(clubs, slot, opts) {
        opts = opts || {};
        var bookingIds = {};
        angular.forEach((vm.day && vm.day.bookings) || [], function (b) { if (b && b.id) { bookingIds[b.id] = true; } });
        if (vm.view === 'list' && vm.avail) {     // the List view's bookings open their card from the panel too
            angular.forEach(vm.avail.dates || [], function (d) { angular.forEach(d.aircraft || [], function (a) { angular.forEach(a.bookings || [], function (b) { if (b && b.id) { bookingIds[b.id] = true; } }); }); });
        }
        $uibModal.open({
            templateUrl: 'views/modals/waiting_requests_panel.html',
            controller: 'WaitingRequestsPanelController',
            controllerAs: 'vm',
            windowClass: 'sv2-modal-window sv2-wide-window',
            resolve: { ctx: function () { return {
                userId: vm.user.id, clubs: clubs, club_id: defaultClubId(clubs), slot: slot || null,
                // the panel shows ONE day (status lives per date, 2026-11-05): the freed slot's day, else the scheduler's current date
                date: (slot && slot.start) ? String(SchedulerV2Service.toWallClock(slot.start)).substr(0, 10) : (validDate(opts.date) || vm.date),
                view: opts.view || 'day',
                bookingIds: bookingIds,                 // a "Booked · G-XXXX 09:00" pill links to the card when the booking is on this day
                fleet: fleetTypes(), instructors: instructorList()
            }; } }
        }).result.then(function (res) {
            afterPanel();
            res = res || {};
            if (res.action === 'book' && res.request) { bookFromRequest(res.request, res.date, res.day); }
            else if (res.action === 'open_booking' && res.booking_id) { vm.openBooking({ id: res.booking_id }); }
        }, afterPanel);
        // the banner is a nudge — opening the list for that slot is its job done
        function afterPanel() { if (slot) { vm.match = null; } refreshWaitingBadge(); }
    }
    // "Book" on a waiting-list row → the booking panel pre-filled from the request (CLAUDE.md "Scheduler v2" → Waiting
    // list → Book). Times from the day's preference — AM 09:00–11:00, PM 13:00–15:00, any 10:00–12:00 — clipped into
    // the club's opening hours for that weekday when it has them. The panel fetches the request itself (?request_id) for
    // the member / aircraft type / notes and PUTs the day fulfilled after the save; the instructor rides as ?instructor_id
    // so the existing instructor-first pre-select runs.
    function bookFromRequest(request, date, day) {
        date = validDate(date) || (day && validDate(day.date)) || vm.date;
        var pref = (day && day.preference) || (WaitingRequestsService.dayOf(request, date) || {}).preference || 'any';
        var startMin = { am: 9 * 60, pm: 13 * 60, any: 10 * 60 }[pref] || 10 * 60, duration = 120;
        var hours = SchedulerV2Service.openingHoursOn(SchedulerV2Service.openingHoursFor(request.club_id), date);
        if (hours && hours.state === 'open') {
            if (startMin < hours.openMin) { startMin = hours.openMin; }
            if (startMin + duration > hours.closeMin) { startMin = Math.max(hours.openMin, hours.closeMin - duration); }
            if (startMin + duration > hours.closeMin) { duration = Math.max(30, hours.closeMin - startMin); }
        }
        var hh = Math.floor(startMin / 60), mm = startMin % 60;
        var start = date + 'T' + (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ':00';
        var instructorId = (request.kind === 'dual' && parseInt(request.instructor_id, 10) > 0) ? String(request.instructor_id) : null;
        rememberView();
        $state.go(ADD_STATE, { plane_id: null, instructor_id: instructorId, start: start, duration: duration, request_id: String(request.id), request_date: date });
    }
    // the booking panel's "Cancel — back to the waiting list" link (Bookings2Controller broadcasts after closing)
    var offWaiting = $rootScope.$on('sv2:waiting', function (e, payload) {
        if (page_left || !vm.isStaff) { return; }
        payload = payload || {};
        $timeout(function () { vm.openWaitingList(null, { date: payload.date }); }, 50);
    });
    function openMemberForm(clubs) {
        $uibModal.open({
            templateUrl: 'views/modals/waiting_request_form.html',
            controller: 'WaitingRequestFormController',
            controllerAs: 'vm',
            windowClass: 'sv2-modal-window',
            resolve: { ctx: function () { return {
                userId: vm.user.id, clubs: clubs, club_id: defaultClubId(clubs),
                fleet: fleetTypes(), instructors: instructorList(), date: vm.date
            }; } }
        }).result.then(function () { refreshWaitingBadge(); }, function () { refreshWaitingBadge(); });
    }

    // The badge (waiting_requests_open) rides on every day response — a modal
    // closing just refetches the day so the count and the chips are both fresh.
    function refreshWaitingBadge() { if (!page_left) { fetch(); } }

    // settings.clubs comes with the day response; the legacy clubs list is the fallback.
    function loadClubs() {
        var fromDay = (vm.settings && vm.settings.clubs) || [];
        if (fromDay.length) { return $q.when(angular.copy(fromDay)); }
        return MemberService.GetUserClubs(vm.user.id).then(function (data) {
            var clubs = (data && data.clubs) || [];
            if (!clubs.length) {
                angular.forEach(resourceClubIds(), function (id) { clubs.push({ id: id, title: 'Club ' + id }); });
            }
            return clubs;
        });
    }
    function defaultClubId(clubs) {
        var ids = resourceClubIds();
        if (ids.length === 1) { return ids[0]; }
        if (vm.user.current_club_admin && vm.user.current_club_admin.id) { return parseInt(vm.user.current_club_admin.id, 10); }
        if (vm.user.current_club_instructor) { return parseInt(vm.user.current_club_instructor, 10); }
        return clubs.length ? parseInt(clubs[0].id, 10) : null;
    }
    // the rows of the answer on show (the List view's answer carries the day read's resources too)
    function currentRes() { var src = (vm.view === 'list' && vm.avail) ? vm.avail : vm.day; return (src && src.resources) || {}; }
    function resourceClubIds() {
        var seen = {}, out = [];
        var r = currentRes();
        angular.forEach((r.aircraft || []).concat(r.instructors || []), function (x) {
            var id = parseInt(x.club_id, 10);
            if (id && !seen[id]) { seen[id] = 1; out.push(id); }
        });
        return out;
    }
    function fleetTypes() {
        var seen = {}, out = [];
        angular.forEach(currentRes().aircraft || [], function (a) {
            if (a.hidden) { return; }   // hidden from the scheduler, drawn only for its booking: never offered (final fix 10, 1 Dec 2026)
            // the model as the registry spells it, minus the trailing " -" some imports carry ("CESSNA AIRCRAFT COMPANY -")
            var model = String(a.model || '').replace(/[\s-]+$/, '');
            if (a.type && !seen[a.type]) { seen[a.type] = 1; out.push({ type: a.type, label: a.type + (model ? ' · ' + model : ''), club_id: a.club_id }); }
        });
        return out;
    }
    function instructorList() {
        return angular.copy(currentRes().instructors || []);
    }

    // ═══════════════════════════════════════════════════════════════════
    // Back to v1
    // ═══════════════════════════════════════════════════════════════════
    vm.classic = function () {   // 8 Nov: clears the global v2 switch (FLAG_KEY is toaviate_design_v2)
        try { localStorage.removeItem(SchedulerV2Service.FLAG_KEY); } catch (e) {}
        $rootScope.designV2 = false;
        $state.go('dashboard.bookings');
    };

    // ── helpers ──
    function isManagerAnywhere() {
        var a = (vm.user && vm.user.access) || {};
        return !!((a.manager && a.manager.length) || (a.super_admin && a.super_admin.length));
    }
    function isStaffAnywhere() {
        var a = (vm.user && vm.user.access) || {};
        return !!((a.manager && a.manager.length) || (a.instructor && a.instructor.length) || (a.super_admin && a.super_admin.length));
    }
    // the clubs the viewer belongs to (any role), as numbers
    function ownClubIds() {
        var a = (vm.user && vm.user.access) || {}, out = [];
        angular.forEach([].concat(a.pilot || [], a.instructor || [], a.manager || [], a.super_admin || []), function (x) {
            x = parseInt(x, 10); if (x > 0 && out.indexOf(x) < 0) { out.push(x); }
        });
        return out;
    }
    // ToAviate staff's chosen Manage Club club ({id, title, staff: true}), else null
    function staffChosenClub() {
        if (!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff())) { return null; }
        var c = vm.user && vm.user.current_club_admin, id = parseInt(c && c.id, 10) || 0;
        return id > 0 ? { id: id, title: String((c && c.title) || '').trim() || ('Club ' + id), staff: true } : null;
    }
    function validDate(d) { return (d && /^\d{4}-\d{2}-\d{2}$/.test(String(d)) && moment(d, 'YYYY-MM-DD', true).isValid()) ? String(d) : null; }
    function validDays(n) { n = parseInt(n, 10); return (n === 1 || n === 3 || n === 7) ? n : null; }
    // the List view: 7 | 14 | 30 days; the aircraft chosen as ids ('12') and whole types ('type:C152'), '' / [] = every aircraft
    function validRange(n) { n = parseInt(n, 10); return (n === 7 || n === 14 || n === 30) ? n : null; }
    function cleanAc(v) {
        var parts = angular.isArray(v) ? v : String(v === null || v === undefined ? '' : v).split(','), out = [];
        angular.forEach(parts, function (p) {
            p = String(p === null || p === undefined ? '' : p).trim();
            if ((/^\d+$/.test(p) && parseInt(p, 10) > 0) || /^type:[A-Za-z0-9 _\-]{1,20}$/.test(p)) { if (out.indexOf(p) < 0) { out.push(p); } }
        });
        return out;
    }
    function isSet(v) { return v !== undefined && v !== null; }
    // a message fit to show: never a server error page (HTML from a PHP fatal / 500), a raw code (NOT_FOUND) or a dump
    function textOf(m) { if (!m) { return ''; } if (typeof m === 'string') { return (/<[a-z!\/]/i.test(m) || /^[A-Z0-9_]+$/.test(m) || m.length > 300) ? '' : m; } return textOf(m.message || m.error || ''); }
    function readLocal(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function readHideChoice() {
        var v = readLocal(SchedulerV2Service.HIDE_KEY);
        if (v === '1') { return true; }
        if (v === '0') { return false; }
        return readLocal(SchedulerV2Service.SHOW_ALL_KEY) === '1' ? false : null;
    }
    function writeLocal(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function readJson(store, k) { try { return JSON.parse(store.getItem(k)); } catch (e) { return null; } }
    function writeJson(store, k, v) { try { store.setItem(k, JSON.stringify(v)); } catch (e) {} }

    // ═══════════════════════════════════════════════════════════════════
    // Init (last, so every `var` above is assigned)
    // ═══════════════════════════════════════════════════════════════════
    // 8 Nov: the global v2 switch decides (js/v2/core/design.js maps dashboard.bookings and
    // dashboard.add_booking here while it is on); being on this page no longer sets it.
    rememberView();
    syncUrl();
    if (!vm.noClub) {           // ToAviate staff with no club of their own and none chosen: the card says where to choose one
        fetch();
        startPolling();
    }
}
