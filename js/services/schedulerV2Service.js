// ─────────────────────────────────────────────────────────────────────────
// SchedulerV2Service — the Scheduler v2 READ endpoints (scheduler/v2/*) plus
// the copy / formatting helpers shared by the v2 page, the booking card and
// the waiting-list modals. Mutations deliberately stay on the legacy booking
// endpoints (BookingService.updateBooking / DeleteBooking) — they carry the
// conflict and override rules. Contract: backend FRONTEND_SCHEDULER_V2_GUIDE.md §1 / §5.
// ─────────────────────────────────────────────────────────────────────────
app.factory('SchedulerV2Service', SchedulerV2Service);
SchedulerV2Service.$inject = ['$http', '$location', '$q', 'TaClock'];
function SchedulerV2Service($http, $location, $q, TaClock) {
    var service = {};

    // localStorage / sessionStorage keys (one place, read by the v1 toggle too)
    service.FLAG_KEY = 'toaviate_design_v2';              // the global v2 switch (js/v2/core/design.js) — replaced the scheduler's own flag 8 Nov
    service.DAYS_KEY = 'toaviate_sv2_days';               // remembered day count (1|3|7)
    service.VIEW_KEY = 'toaviate_sv2_view';               // sessionStorage {date, days} — the return trip from add-booking
    service.SHOW_ALL_KEY = 'toaviate_bookings_show_all_instructors';   // v1's viewer override (read once as a seed)
    service.HIDE_KEY = 'toaviate_sv2_hide_unavailable';                 // '1'|'0' — the viewer's "hide instructors not working today" choice
    service.LIST_KEY = 'toaviate_sv2_list';               // localStorage {view, range, ac, free} — the List view (10 Dec 2026)

    service.lastSettings = null;                            // settings of the last day response (day_start/day_end, clubs[] with opening_hours…)
    service.openingHoursFor = openingHoursFor;
    service.openingHoursOn = openingHoursOn;
    service.clubNow = clubNow;                            // a moment of "now" on the club's clock: compare booking times with THIS (TaClock.club())
    service.clockKnown = function () { return TaClock.synced(); };   // the server's clock has been seen (before it, clubNow() is the device's)
    service.GetDay = GetDay;
    service.GetAvailability = GetAvailability;            // GET scheduler/v2/availability — the List view (10 Dec 2026)
    service.GetBooking = GetBooking;
    service.GetMonth = GetMonth;
    service.GetVersion = GetVersion;
    service.InvalidateMonths = InvalidateMonths;
    service.Reallocate = Reallocate;                      // POST scheduler/v2/reallocate {club_id, date, apply}
    service.ReallocateBatch = ReallocateBatch;            // POST scheduler/v2/reallocate_batch {club_id, days}

    service.kindLabel = kindLabel;
    service.kindColour = kindColour;
    service.potentialSolo = potentialSolo;                 // 29 Nov 2026 (the owner): a potential solo is flown DUAL first
    service.flownAs = flownAs;
    service.kindWords = kindWords;
    service.statusLabel = statusLabel;
    service.isGround = isGround;                           // 9 Dec 2026: a ground session (an instructor booked with no aircraft)
    service.groundWords = groundWords;
    service.fmtTime = fmtTime;
    service.fmtRange = fmtRange;
    service.fmtDuration = fmtDuration;
    service.fmtLongDate = fmtLongDate;
    service.fmtShortDate = fmtShortDate;
    service.toLegacyDateTime = toLegacyDateTime;
    service.toWallClock = toWallClock;
    service.parse = parse;
    service.initials = initials;
    service.busyLevel = busyLevel;

    // state + tables (declared BEFORE the return — a `var` below it is hoisted but never assigned)
    var monthCache = {};                 // 'club|YYYY-MM' → { at, data }
    var MONTH_TTL = 10 * 60 * 1000;
    // a booking of the 'solo' kind is a lesson that MAY go solo: "Potential solo", never "Solo" (owner, 27 Nov 2026; 29 Nov polish fix)
    // 'ground' (owner, 9 Dec 2026): an instructor booked with NO aircraft — ground school, a briefing, an exam (Bookings::is_ground)
    var KIND_LABELS = { dual: 'Dual lesson', solo: 'Potential solo', hire: 'Self-fly hire', trial: 'Trial lesson', maint: 'Maintenance', ground: 'Ground session' };
    var KIND_COLOURS = { dual: '#2d5a8e', solo: '#7c3aed', hire: '#0d9488', trial: '#d97706', maint: '#94a3b8', ground: '#9d174d' };
    var WALL_RE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/;   // the wall-clock digits of any API/lib datetime string
    var OFFSET_RE = /(Z|[+-]\d{2}:?\d{2})$/;                                      // …and whether it carries a zone suffix
    return service;

    // ── Reads ──────────────────────────────────────────────────────────

    // GET scheduler/v2/day?date&days&club_id&show_all_instructors&hide_unavailable
    //   hide_unavailable=1   → the viewer's "hide instructors not working today" (works whatever the club setting)
    //   show_all_instructors → the viewer's override of a club that hides them
    function GetDay(params) {
        return $http.get('/api/v1/scheduler/v2/day' + query(params)).then(function (res) {
            var data = handleSuccess(res);
            // the booking panel (a child state) reads the hours the scheduler shows (day_start / day_end) from here
            if (data && data.success && data.settings) { service.lastSettings = data.settings; }
            clubNowInto(data);
            return data;
        }, handleError2);
    }

    // ── The club's clock (owner, 12 Dec 2026: the now-line and the "has this ended" checks were an hour out in summer) ──
    // A booking's time is the CLUB's wall-clock time. clubNow() = TaClock.club() (js/v2/core/clock.js): the server's moment from
    // the X-Server-Time header of every answer plus the real time gone by since, as a moment whose digits are the club's. Compare
    // a booking's time with clubNow(), never with moment(): the browser's own clock is another zone for anyone abroad, and a
    // device clock can simply be wrong. Before the first answer it is the browser's clock.
    function clubNow() {
        return TaClock.club();
    }
    // the read's `now` (what the library draws the now-line from) becomes the club's clock of this very answer (its headers),
    // so the page never depends on which clock an endpoint wrote into its body
    function clubNowInto(data) {
        if (data && data.success && TaClock.synced()) { data.now = TaClock.clubNowString(); }
    }

    // GET scheduler/v2/availability?date&days(1..31)&club_id&plane_ids — the List view (owner, 10 Dec 2026): per day and aircraft
    // the bookings, the FREE time and one state, per aircraft its runs of whole free days; the server works all of it out (the
    // day read's own scope and names). plane_ids = ids and / or 'type:C152' (every aircraft of that type), comma-separated.
    // Its settings are the day read's: the booking panel reads them (lastSettings) the same way.
    function GetAvailability(params) {
        return $http.get('/api/v1/scheduler/v2/availability' + query(params)).then(function (res) {
            var data = handleSuccess(res);
            if (data && data.success && data.settings) { service.lastSettings = data.settings; }
            clubNowInto(data);
            return data;
        }, handleError2);
    }

    // ── Re-allocate aircraft (owner, 10 Nov 2026; managers only; Models\ReallocateAircraftV2) ──
    // apply 0 = the preview (never writes): {eligible, reason, bookings, movable, moves[], kept[]};
    // apply 1 = make those moves: + {applied: 1, moved}. An ineligible day answers NOT_ELIGIBLE on apply.
    // opts.instructors_first (owner, 11 Nov): a hire holding an instructor's slot is moved off instead (to an aircraft with nothing
    // on it first), or the instructor's whole programme goes to an aircraft free for every slot; moves carry `displaced_for`.
    function Reallocate(club_id, date, apply, opts) {
        var body = { club_id: parseInt(club_id, 10), date: date, apply: apply ? 1 : 0, instructors_first: (opts && opts.instructors_first) ? 1 : 0 };
        return $http.post('/api/v1/scheduler/v2/reallocate', body).then(handleSuccess, handleError2);
    }
    // the next N days (1..31, default 10), applied directly: {from, days, moved, results: [{date, eligible, reason, bookings, moves, moved, detail?}]}
    function ReallocateBatch(club_id, days, opts) {
        var body = { club_id: parseInt(club_id, 10), days: parseInt(days, 10) || 10, instructors_first: (opts && opts.instructors_first) ? 1 : 0 };
        return $http.post('/api/v1/scheduler/v2/reallocate_batch', body).then(handleSuccess, handleError2);
    }

    // GET scheduler/v2/booking/{id}
    function GetBooking(id) {
        return $http.get('/api/v1/scheduler/v2/booking/' + id).then(handleSuccess, handleError2);
    }

    // GET scheduler/v2/month?month=YYYY-MM&club_id — cached per month (+club)
    // for the date picker's busy dots. The cache is dropped by InvalidateMonths()
    // whenever the schedule changes (refetch after a move / cancel / version bump).
    function GetMonth(month, club_id) {
        var key = (club_id || 0) + '|' + month;
        var hit = monthCache[key];
        if (hit && (Date.now() - hit.at) < MONTH_TTL) { return $q.when(hit.data); }
        return $http.get('/api/v1/scheduler/v2/month' + query({ month: month, club_id: club_id })).then(handleSuccess, handleError2)
            .then(function (data) {
                if (data && data.success) { monthCache[key] = { at: Date.now(), data: data }; }
                return data;
            });
    }
    function InvalidateMonths() { monthCache = {}; }

    // GET scheduler/v2/version?club_id
    function GetVersion(club_id) {
        return $http.get('/api/v1/scheduler/v2/version' + query({ club_id: club_id })).then(handleSuccess, handleError2);
    }

    // ── Club opening hours (settings.clubs[].opening_hours of the last day response) ──
    // {"1"(Mon)…"7"(Sun): {open:'HH:MM', close:'HH:MM'} | null (closed all day)}; a missing weekday = not set;
    // null = the club has no opening hours configured. The panel's hours note reads these.
    function openingHoursFor(club_id) {
        var st = service.lastSettings, clubs = st && angular.isArray(st.clubs) ? st.clubs : [];
        club_id = parseInt(club_id, 10);
        if (!(club_id > 0)) { return null; }
        for (var i = 0; i < clubs.length; i++) {
            if (parseInt(clubs[i].id, 10) === club_id) { return (clubs[i].opening_hours && angular.isObject(clubs[i].opening_hours)) ? clubs[i].opening_hours : null; }
        }
        return null;
    }
    // the entry for a date: { state: 'closed' } | { state: 'open', open, close, openMin, closeMin } | { state: 'unset' }
    // (close '00:00' = midnight → 1440); `hours` null → 'unset'
    function openingHoursOn(hours, date) {
        if (!hours || !angular.isObject(hours)) { return { state: 'unset' }; }
        var m = moment(date);
        if (!m.isValid()) { return { state: 'unset' }; }
        var key = String(m.isoWeekday());
        if (!hours.hasOwnProperty(key)) { return { state: 'unset' }; }
        var e = hours[key];
        if (e === null || e === false) { return { state: 'closed' }; }
        if (!e || !e.open || !e.close) { return { state: 'unset' }; }
        var toMin = function (t) { var p = String(t).split(':'); var h = parseInt(p[0], 10), mi = parseInt(p[1] || '0', 10); return (isNaN(h) || isNaN(mi)) ? null : h * 60 + mi; };
        var o = toMin(e.open), c = toMin(e.close);
        if (o === null || c === null) { return { state: 'unset' }; }
        if (c === 0) { c = 1440; }
        return { state: 'open', open: String(e.open).slice(0, 5), close: String(e.close).slice(0, 5), openMin: o, closeMin: c };
    }

    // ── Copy helpers (name a kind / status through these, never ad hoc) ──

    function kindLabel(kind) { return KIND_LABELS[kind] || 'Booking'; }
    function kindColour(kind) { return KIND_COLOURS[kind] || KIND_COLOURS.dual; }
    /* What a booking of the 'solo' kind is (29 Nov 2026), the owner: "potential solo means that the student MIGHT be good enough
       to go solo. This is assessed first by a DUAL flight … So they are "potential solo", yet booked out DUAL for the first
       flight". With its instructor on it, it IS a dual lesson: it reads "Dual lesson" (the dual icon and colour where a page shows
       the kind) with "potential solo" beside it as the lesson's marker (the solo pill, or "Dual lesson · potential solo" where
       the kind is said in one line). With no instructor on it, it stays a "Potential solo". "Supervised solo" only once the
       instructor has sent the student solo (Send solo / a split): the pages that know it say so themselves. */
    function potentialSolo(kind, hasInstructor) { return kind === 'solo' && !!hasInstructor; }
    function flownAs(kind, hasInstructor) { return potentialSolo(kind, hasInstructor) ? 'dual' : kind; }
    function kindWords(kind, hasInstructor) { return potentialSolo(kind, hasInstructor) ? KIND_LABELS.dual + ' · potential solo' : kindLabel(kind); }
    function statusLabel(status) { return status === 'pending' ? 'Awaiting instructor confirmation' : 'Confirmed'; }
    /* A ground session (kind 'ground', 9 Dec 2026): an instructor with no aircraft. ONE place for its words: "Ground session ·
       <the member it is with>", or, with nobody named, "Ground session · <its title>" (never "lesson" / "flight").
       isGround(b): the kind, or the read's own `ground: true`. groundWords(name, title): the line. */
    function isGround(b) { return !!b && (b.kind === 'ground' || b.ground === true); }
    function groundWords(name, title) {
        var w = String(name || '').trim() || String(title || '').trim();
        return KIND_LABELS.ground + (w ? ' · ' + w : '');
    }

    // ── Times ──────────────────────────────────────────────────────────
    // The app's convention (v1 FullCalendar `timezone:'UTC'`): a stored booking
    // time is CLUB WALL-CLOCK time and is never shifted. Every string the API
    // hands us ('2026-11-24 11:00:00', the lib's 'YYYY-MM-DD HH:mm:ss', or a
    // '…+00:00' suffixed one) must therefore read back as the same digits in any
    // browser timezone — a plain moment(str) on an offset-suffixed string would
    // convert it to local time (11:00+00:00 → 12:00 in BST). parse() keeps the
    // digits: offset strings go through moment.parseZone (fixed offset, no
    // conversion), plain strings through moment() (local, no offset involved).
    function parse(dt) {
        if (dt === null || dt === undefined || dt === '') { return moment.invalid(); }
        if (typeof dt === 'string') { return OFFSET_RE.test(dt) && WALL_RE.test(dt) ? moment.parseZone(dt) : moment(dt); }
        return moment(dt);
    }
    // 'YYYY-MM-DD HH:mm:ss' wall-clock, by string slicing when the input is a string
    // (nothing to convert, nothing to get wrong) — Dates/moments are formatted local.
    function toWallClock(dt) {
        if (typeof dt === 'string') {
            var m = WALL_RE.exec(dt);
            if (m) { return m[1] + '-' + m[2] + '-' + m[3] + ' ' + (m[4] || '00') + ':' + (m[5] || '00') + ':' + (m[6] || '00'); }
        }
        var mm = parse(dt);
        return mm.isValid() ? mm.format('YYYY-MM-DD HH:mm:ss') : '';
    }
    // The legacy PUT bookings/{id}/{user} gets v1's exact date wire format:
    // FullCalendar 3 moments are "ambiguously zoned" (no `timezone` option on the
    // v1 calendar) so moment.toJSON → 'YYYY-MM-DD[T]HH:mm:ss' with no offset.
    function toLegacyDateTime(dt) { var w = toWallClock(dt); return w ? w.replace(' ', 'T') : ''; }

    function fmtTime(dt) { return dt ? parse(dt).format('HH:mm') : ''; }
    function fmtRange(start, end) { return fmtTime(start) + ' – ' + fmtTime(end); }
    function fmtDuration(start, end) {
        if (!start || !end) { return ''; }
        var mins = Math.round(moment(toWallClock(end)).diff(moment(toWallClock(start)), 'minutes'));
        if (mins <= 0) { return ''; }
        var h = Math.floor(mins / 60), m = mins % 60;
        if (m === 0) { return h + ' h'; }
        return (h > 0 ? h + ' h ' : '') + (m < 10 ? '0' + m : m) + (h > 0 ? '' : ' min');
    }
    function fmtLongDate(d) { return d ? parse(d).format('dddd D MMMM YYYY') : ''; }
    function fmtShortDate(d) { return d ? parse(d).format('ddd D MMM') : ''; }

    function initials(name) {
        if (!name) { return ''; }
        var parts = String(name).replace(/\./g, '').trim().split(/\s+/);
        var out = '';
        for (var i = 0; i < parts.length && out.length < 2; i++) { if (parts[i]) { out += parts[i].charAt(0).toUpperCase(); } }
        return out;
    }

    // bookings-per-day → the date picker's 0..3 dot level
    function busyLevel(count) {
        count = parseInt(count, 10) || 0;
        if (count <= 0) { return 0; }
        if (count <= 3) { return 1; }
        if (count <= 8) { return 2; }
        return 3;
    }

    // ── private ──
    function query(params) {
        var q = [];
        angular.forEach(params || {}, function (v, k) {
            if (v !== null && v !== undefined && v !== '') { q.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); }
        });
        return q.length ? '?' + q.join('&') : '';
    }

    function handleSuccess(res) { return res.data; }
    function handleError2(res) {
        if (res.status == 401) { $location.path('/login'); }
        return { success: false, message: res.data, status: res.status };
    }
}
