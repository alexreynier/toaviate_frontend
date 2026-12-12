/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Training › Imports (package `training_bs`, 20 Nov 2026). Design: mockups/manage-club/training-import.js
   (importPage, runPage, movePage, the red take-back overlay).
   Reads: GET manage_club/v2/training/{club}/imports, …/imports/{run}/rows, take_back + read_again previews (training_bs-be.md
   "Imports"). Row work stays v1's tpc_import/* (TpcImportService, widened to the v2 Admin area): upload, row/{id}/action (reject =
   "Leave it out", restore = "Put it back", match, insert, assign_person, create_person, unsplit), row/{id} PUT (change what
   the row says), apply/{run} (detached: the run's status is followed), cleanup_duplicates, training_records/search + reassign.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ Training records: what an import files, in words (22 Nov 2026) ═════════════
   The server says, per row, what record it gets (record_plan: record · made · trial · no_student · private · has_one ·
   no_course) and, per import, how many (counts.records: in / ready / need). Outside The Pilot Centre most clubs have no course
   the import files records under by itself, so the page says so before anything goes in, and never "with their records"
   when none was made. */
function mcTrnRecCounts(x) {
    var z = function (o) { o = o || {}; var k = ['record', 'made', 'trial', 'no_student', 'private', 'has_one', 'no_course', 'lesson_ambiguous', 'lesson_unknown', 'none_chosen'], out = {}; k.forEach(function (n) { out[n] = +o[n] || 0; }); return out; };
    x = x || {};
    return { 'in': z(x['in']), ready: z(x.ready), need: z(x.need) };
}
function mcTrnN(n, w, ws) { n = +n || 0; return n.toLocaleString('en-GB') + ' ' + (n === 1 ? w : (ws || w + 's')); }
/* the "In" figure's line: never "with their records" unless every one has its record */
function mcTrnInWords(n, made) {
    if (!n) { return 'Nothing in yet'; }
    if (made >= n) { return n === 1 ? 'A flight with its training record' : 'Flights with their training records'; }
    if (!made) { return n === 1 ? 'A flight, with no training record' : 'Flights, with no training record'; }
    return mcTrnN(made, 'with a training record', 'with a training record') + ', ' + (n - made).toLocaleString('en-GB') + ' without';
}
/* "Put N rows in?": what each becomes, counted */
function mcTrnPutInWords(r, n) {
    var none = r.trial + r.private + r.has_one + r.no_student + r.none_chosen;
    if (!n) { return ''; }
    var nolesson = r.lesson_ambiguous + r.lesson_unknown;
    if (!r.no_course && !nolesson && !none) { return 'Each becomes a flight with its student, instructor and training record.'; }
    var s = 'Each becomes a flight with its student and instructor.';
    if (r.record) { s += ' ' + mcTrnN(r.record, 'also gets a training record', 'also get a training record') + '.'; }
    if (r.no_course) { s += ' ' + mcTrnN(r.no_course, 'goes', 'go') + ' in without one, because no course of the club fits.'; }
    /* the rows whose lesson is still to choose are said once, in the card's own bold line with "Choose them now" (vm.noLessonReady) */
    if (none) { s += ' ' + mcTrnN(none, 'needs', 'need') + ' no new record (a trial lesson, private hire, the flight has one already, or you chose none).'; }
    return s;
}
/* one row: the record it gets (before) or got (after). r._who is the student's name as the page shows it. */
function mcTrnRecordWords(r, rule) {
    var p = r.record_plan, lesson = r.lesson_title ? ', lesson ' + r.lesson_title : ', with no lesson';
    var why = rule && !rule.default_course ? ' This club has no course called PPL, and none whose lessons are called Exercise 1, 2 and on, or A1, A2 and on.' : '';
    var det = r.record_detail || {}, nums = (det.numbers || []).join(', ') || (r.exercise || ''), cands = (det.lessons || []).join('; ');
    var course = rule && rule.default_course && rule.default_course.title ? rule.default_course.title : 'the course';
    if (r.state === 'in') {
        return {
            made: { tone: 'good', t: r._who + ' has the flight and its training record.' },
            trial: { tone: 'good', t: 'It made a flight. A trial lesson has no student record.' },
            no_student: { tone: 'good', t: 'It made a flight with no student, so no training record.' },
            private: { tone: 'good', t: 'It made a flight. Private hire: no training record is due.' },
            has_one: { tone: 'good', t: r._who + ' has the flight. Its training record is not from this import.' },
            no_course: { tone: 'warn', t: r._who + ' has the flight. No training record was made for it: no course of the club fits this row.' + why },
            lesson_ambiguous: { tone: 'warn', t: r._who + ' has the flight. No training record was made for it: exercise ' + nums + ' fits more than one lesson of ' + course + ' (' + cands + ').' },
            lesson_unknown: { tone: 'warn', t: r._who + ' has the flight. No training record was made for it: no lesson of ' + course + ' is numbered ' + nums + '.' },
            none_chosen: { tone: 'good', t: r._who + ' has the flight. No training record: that was chosen in the review.' }
        }[p] || { tone: 'good', t: r._who + ' has the flight.' };
    }
    if (r.state !== 'ready' && r.state !== 'need' && r.state !== 'failed') { return null; }
    return {
        record: { tone: 'info', ic: 'fa-file-signature', t: 'A training record goes on ' + (r.course_title || 'the club’s course') + lesson + '.' },
        trial: { tone: '', ic: 'fa-ban', t: 'A trial lesson: no student record is made.' },
        no_student: { tone: '', ic: 'fa-user-tag', t: 'No training record until the student is found.' },
        private: { tone: '', ic: 'fa-ban', t: 'No training record: flown as pilot in command with no instructor named (private hire).' },
        has_one: { tone: '', ic: 'fa-check', t: 'The flight already has a training record, so none is added.' },
        no_course: { tone: 'warn', ic: 'fa-exclamation-triangle', t: 'It goes in as a flight with no training record: no course of the club fits.' + why },
        /* a club whose lessons are named "12,13 - Circuits" (22 Nov 2026): the exercise fits several lessons, or none */
        lesson_ambiguous: { tone: 'warn', ic: 'fa-exclamation-triangle', t: 'It goes in as a flight with no training record: exercise ' + nums + ' fits more than one lesson of ' + course + ' (' + cands + '), and the import never guesses.' },
        lesson_unknown: { tone: 'warn', ic: 'fa-exclamation-triangle', t: 'It goes in as a flight with no training record: no lesson of ' + course + ' is numbered ' + nums + '.' },
        none_chosen: { tone: '', ic: 'fa-ban', t: 'It goes in as a flight with no training record: that was chosen in the review.' }
    }[p] || null;
}

/* The workbook import is per club (clubs.workbook_import; owner, 22 Nov 2026: The Pilot Centre only in this release). A deep
   link to Imports or to one import at a club where it is off: the server answers NOT_AVAILABLE, and the page goes to the
   Training page (replacing the address, so Back does not bounce) instead of drawing an error. True when it went. */
function mcTrnImportsClosed(d, $state) {
    if (!d || d.success !== false || d.error !== 'NOT_AVAILABLE') { return false; }
    $state.go('dashboard.v2.mc_training', {}, { location: 'replace' });
    return true;
}

/* ═════════════ Imports + Move records (dashboard.v2.mc_data_import, ?view=move) ═════════════ */
app.controller('McTrnImportsController', McTrnImportsController);
McTrnImportsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$interval', 'McTrnHub', 'McTrnData', 'McFmt', 'TpcImportService', 'ToastService', 'McPickLists', 'TaClock'];
function McTrnImportsController($scope, $state, $stateParams, $timeout, $interval, McTrnHub, McTrnData, McFmt, TpcImportService, ToastService, McPickLists, TaClock) {
    var vm = this, poll = null, wTimer = null;
    vm.club = McTrnHub.club();
    vm.who = McTrnHub.who();
    vm.sub = McTrnHub.SUB.import;
    vm.view = $stateParams.view === 'move' ? 'move' : 'list';
    vm.nf = McTrnHub.nf; vm.plural = McTrnHub.pl;
    vm.up = null; vm.open = null; vm.reread = null; vm.del = null; vm.dup = null;
    vm.loading = true;
    McTrnHub.todo(vm.club).then(function (d) { if (d && d.success) { vm.tabs = McTrnHub.tabs(d); } });
    load();
    if (vm.view === 'move') { moveInit(); }

    vm.load = load;
    function load(quiet) {
        if (!quiet) { vm.loading = true; }
        vm.err = null;
        return McTrnData.imports(vm.club).then(function (d) {
            vm.loading = false;
            if (mcTrnImportsClosed(d, $state)) { return d; }
            if (!d || !d.success) { if (!quiet) { vm.err = McTrnHub.failure(d); } return d; }
            vm.d = d; vm.maxMb = +d.max_upload_mb || 30;
            vm.runs = (d.runs || []).map(runOf);
            var busy = vm.runs.some(function (r) { return r._busy; });
            if (busy && !poll) { poll = $interval(function () { load(true); }, 3000); }
            if (!busy && poll && !vm.up) { $interval.cancel(poll); poll = null; }
            return d;
        });
    }
    /* one status per import: Being read · Going in · Could not be read · To review · All in (stuck after 30 min without news).
       updated_at / created_at are UTC stamps: aged on the server's clock and shown on the club's (TaClock, 12 Dec 2026; read
       as local time, every running import read as stuck the moment it started, all summer) */
    function runOf(r) {
        var upd = r.updated_at ? TaClock.utcMs(r.updated_at) : null;
        var c = r.counts || {}, left = (+c.ready || 0) + (+c.need || 0), age = upd !== null ? (TaClock.instant() - upd) / 60000 : 0;
        r._busy = r.status === 'processing' || r.status === 'uploaded' || r.status === 'applying';
        r._stuck = r._busy && age > 30;
        r._st = r._stuck ? ['bad', 'Stopped', 'fa-exclamation-triangle'] : r.status === 'failed' ? ['bad', 'Could not be read', 'fa-times-circle'] : r.status === 'applying' ? ['info', 'Going in', 'fa-spinner']
            : r._busy ? ['info', 'Being read', 'fa-spinner'] : left ? ['warn', 'To review', 'fa-search'] : ['good', 'All in', 'fa-check'];
        r._ic = r.status === 'failed' || r._stuck ? 'ta-ic--bad' : left || r._busy ? 'ta-ic--warn' : 'ta-ic--good';
        r._by = r.created_by_name || McTrnHub.name({ first_name: r.created_by_first_name, last_name: r.created_by_last_name }) || 'Someone';
        r._when = McFmt.date(TaClock.clubOf(r.created_at) || r.created_at) + ', ' + McFmt.time(TaClock.clubOf(r.created_at) || r.created_at);
        r._left = left;
        r._inWords = mcTrnInWords(+c['in'] || 0, mcTrnRecCounts(c.records)['in'].made).toLowerCase();
        return r;
    }

    /* ── upload: .xlsx up to 30 MB, then follow the reading ── */
    vm.choose = function () { var el = document.getElementById('mct-i-file'); if (el) { el.value = ''; el.click(); } };
    vm.files = function (files) {
        var f = files && files[0]; vm.upErr = '';
        if (!f) { return; }
        if (!/\.xlsx$/i.test(f.name)) { vm.upErr = 'That is not an Excel workbook (.xlsx). Save it as .xlsx and try again.'; return; }
        if (f.size > vm.maxMb * 1024 * 1024) { vm.upErr = 'That workbook is over ' + vm.maxMb + ' MB.'; return; }
        vm.up = { step: 0, name: f.name };
        TpcImportService.Upload(vm.club, f).then(function (d) {
            if (!d || d.success === false || !d.run_id) {
                vm.up = null; ToastService.handledInline();
                vm.upErr = d && d.error === 'TOO_LARGE' ? 'That workbook is over ' + vm.maxMb + ' MB.' : d && d.error === 'NOT_XLSX' ? 'That is not an Excel workbook (.xlsx).' : (d && d.message && angular.isString(d.message) ? d.message : 'The workbook could not be uploaded. Try again.');
                return;
            }
            vm.up.step = 1; vm.up.run = d.run_id;
            follow(d.run_id);
        });
    };
    function follow(runId) {
        if (poll) { $interval.cancel(poll); }
        poll = $interval(function () {
            load(true).then(function () {
                var r = (vm.runs || []).filter(function (x) { return +x.id === +runId; })[0];
                if (!r) { return; }
                if (vm.up) { vm.up.step = r.stage && /match|find|resolv/i.test(r.stage) ? 2 : (r.progress && +r.progress.done > 0 ? 2 : 1); }
                if (r.status === 'ready' || r.status === 'failed') {
                    $interval.cancel(poll); poll = null;
                    var was = vm.up; vm.up = null;
                    if (r.status === 'ready') { ToastService.success('The workbook is read', 'Nothing is written yet.'); if (was) { $state.go('dashboard.v2.mc_import_run', { run_id: r.id }); } }
                    else { vm.open = r.id; }
                }
            });
        }, 2500);
    }

    /* ── one import in the list ── */
    vm.toggle = function (r) { vm.del = null; vm.reread = null; vm.open = vm.open === r.id ? null : r.id; };
    vm.review = function (r) { $state.go('dashboard.v2.mc_import_run', { run_id: r.id }); };
    vm.rereadAsk = function (r) {
        vm.del = null;
        if (!r) { vm.reread = null; return; }
        vm.reread = { id: r.id, busy: true };
        McTrnData.readAgainPreview(vm.club, r.id).then(function (d) {
            if (!vm.reread || vm.reread.id !== r.id) { return; }
            vm.reread.busy = false;
            if (!d || !d.success) { vm.reread.err = (d && d.message) || 'The workbook can’t be read again just now.'; return; }
            vm.reread.p = d;
        });
    };
    vm.rereadGo = function (r) {
        var R = vm.reread; R.going = true;
        McTrnData.readAgain(vm.club, r.id).then(function (d) {
            R.going = false;
            if (!d || !d.success) {
                ToastService.handledInline();
                R.err = d && d.error === 'FILE_MISSING' ? 'The workbook is no longer on the server: upload it again.' : d && d.error === 'RUN_BUSY' ? 'This import is being read or put in right now. Try again when it has finished.' : (d && d.message) || 'It was not read again. Try again.';
                return;
            }
            vm.reread = null;
            ToastService.warning('Being read again', 'Nothing decided on its rows is kept.');
            follow(r.id);
            load(true);
        });
    };
    vm.delAsk = function (r) { vm.reread = null; vm.del = r ? r.id : null; };
    vm.delGo = function (r) {
        vm.delBusy = true;
        TpcImportService.DeleteRun(r.id).then(function (d) {
            vm.delBusy = false;
            if (d && d.success !== false) { vm.del = null; vm.open = null; ToastService.success('Import deleted from the list'); load(true); }
            else { ToastService.handledInline(); vm.delErr = (d && d.message && angular.isString(d.message) ? d.message : 'It could not be deleted.'); }
        });
    };

    /* ── flights that came in twice (v1 cleanup_duplicates: GET preview → POST batches until none remain) ── */
    vm.dupScan = function () {
        vm.dup = { step: 'scan' };
        TpcImportService.CleanupPreview(vm.club).then(function (d) {
            if (!d || d.success === false) { ToastService.handledInline(); vm.dup = { step: 'err', msg: d && (d.error === 'RUN_BUSY' || d.error === 'CLEANUP_BUSY') ? 'An import or a tidy-up is working right now. Try again when it has finished.' : (d && d.message && angular.isString(d.message) ? d.message : 'The flights could not be compared.') }; return; }
            vm.dup = { step: (+d.duplicate_flights || 0) > 0 ? 'found' : 'none', p: d, sample: (d.sample || []).slice(0, 3), more: Math.max(0, (+d.duplicate_flights || 0) - 3) };
        });
    };
    vm.dupSure = function (v) { vm.dup.sure = !!v; };
    vm.dupGo = function () {
        var D = vm.dup, t = { flights: 0, records: 0 }, n = 0, start = +D.p.duplicate_flights || 0;
        D.step = 'del'; D.done = 0; D.total = start;
        (function batch(token) {
            if (++n > 40) { D.step = 'done'; D.t = t; return; }
            TpcImportService.CleanupRun(vm.club, token, 500).then(function (d) {
                if (d && d.success !== false && d.result) {
                    t.flights += +d.result.deleted_flights || 0; t.records += +d.result.deleted_training_records || 0; D.done = t.flights;
                    if ((+d.remaining || 0) > 0) { return TpcImportService.CleanupPreview(vm.club).then(function (p) { if (p && p.confirm_token && +p.duplicate_flights > 0) { batch(p.confirm_token); } else { D.step = 'done'; D.t = t; D.kept = +(p && p.kept_for_review) || 0; } }); }
                    D.step = 'done'; D.t = t; D.kept = +D.p.kept_for_review || 0;
                    return;
                }
                if (d && d.error === 'STATE_CHANGED') { return TpcImportService.CleanupPreview(vm.club).then(function (p) { if (p && p.confirm_token) { batch(p.confirm_token); } }); }
                ToastService.handledInline(); D.step = 'err'; D.msg = (d && d.message && angular.isString(d.message) ? d.message : 'The tidy-up stopped. Look again to carry on.');
            });
        })(D.p.confirm_token);
    };
    vm.dupClose = function () { vm.dup = null; };
    vm.toMove = function () { $state.go('.', { view: 'move' }, { location: 'replace', notify: false }); vm.view = 'move'; moveInit(); };
    vm.toList = function () { $state.go('.', { view: null }, { location: 'replace', notify: false }); vm.view = 'list'; };

    /* ═══ Move records to another course (training_records/search + reassign; owner: the confirmation its guide asks for) ═══ */
    function moveInit() {
        if (vm.mv) { return; }
        vm.mv = { from: '', who: '', reg: '', words: '', imported: true, nolesson: false, sel: {}, to: '', lesson: '', rows: [], total: 0, page: 1 };
        vm.findPeople = McPickLists.memberSearch(vm.club);
        TpcImportService.CoursesForClub(vm.club).then(function (d) {
            vm.courses = (d && d.courses) || [];
            vm.courseList = vm.courses.map(function (c) { return { v: String(c.id), t: c.title }; });
        });
    }
    vm.mvChanged = function () { var M = vm.mv; M.sel = {}; M.sure = false; M.done = ''; if (wTimer) { $timeout.cancel(wTimer); } wTimer = $timeout(search, 300); };
    vm.mvTo = function () { var M = vm.mv; M.err = false; M.sure = false; M.lesson = ''; var c = courseOf(M.to); vm.lessonList = [{ v: 'none', t: 'No lesson', ic: 'fa-ban' }].concat(((c && c.lessons) || []).map(function (l) { return { v: String(l.id), t: l.title }; })); };
    function courseOf(id) { return (vm.courses || []).filter(function (c) { return String(c.id) === String(id); })[0]; }
    vm.courseName = function (id) { var c = courseOf(id); return c ? c.title : ''; };
    function search() {
        var M = vm.mv;
        if (!M.from) { M.rows = []; M.total = 0; return; }
        M.busy = true;
        TpcImportService.SearchRecords({ club_id: vm.club, course_id: M.from, student_user_id: M.who || '', registration: M.reg || '', q: M.words.trim(), imported_only: M.imported ? 1 : '', lesson_id: M.nolesson ? '0' : '', per_page: 200, page: 1 }).then(function (d) {
            M.busy = false;
            if (!d || d.success === false) { M.rows = []; M.total = 0; M.searchErr = (d && d.message && angular.isString(d.message) ? d.message : 'The records could not be searched.'); return; }
            M.searchErr = '';
            M.rows = (d.items || []).map(function (r) { r._imp = /\[TPC import/.test(r.general_remarks || ''); r._ex = String(r.general_remarks || '').replace(/\s*\[TPC import[^\]]*\]\s*/g, ' ').trim() || 'No remarks'; return r; });
            M.total = +d.total || M.rows.length;
        });
    }
    vm.mvPicked = function () { var M = vm.mv; return (M.rows || []).filter(function (r) { return M.sel[r.id]; }); };
    vm.mvAll = function (on) { var M = vm.mv; M.sel = {}; if (on) { M.rows.forEach(function (r) { M.sel[r.id] = true; }); } M.sure = false; M.done = ''; };
    vm.mvAllOn = function () { var M = vm.mv; return M.rows.length && vm.mvPicked().length === M.rows.length; };
    vm.mvTick = function () { vm.mv.sure = false; vm.mv.done = ''; };
    vm.mvStudents = function () { var p = vm.mvPicked(), u = {}; p.forEach(function (r) { u[r.user_id] = 1; }); return Object.keys(u).length; };
    vm.mvSure = function (v) { var M = vm.mv; if (v && !M.to) { M.err = true; return; } M.sure = !!v; };
    vm.mvGo = function () {
        var M = vm.mv, ids = vm.mvPicked().map(function (r) { return r.id; }), moved = 0, skipped = 0, i = 0, to = vm.courseName(M.to);
        M.moving = true; M.sure = false;
        (function next() {
            if (i >= ids.length) {
                M.moving = false; M.sel = {};
                M.done = McTrnHub.pl(moved, 'record') + ' moved to ' + to + (skipped ? ', ' + skipped + ' skipped' : '') + '.';
                ToastService.success(McTrnHub.pl(moved, 'record') + ' moved to ' + to);
                search(); return;
            }
            var b = ids.slice(i, i + 500); i += 500;
            TpcImportService.ReassignRecords(vm.club, b, +M.to, M.lesson && M.lesson !== 'none' ? +M.lesson : null).then(function (d) {
                if (!d || d.success === false) { M.moving = false; ToastService.handledInline(); M.moveErr = (d && d.message && angular.isString(d.message) ? d.message : 'The records could not be moved.'); return; }
                var r = d.result || {}; moved += +r.moved || 0; skipped += +r.skipped || 0; next();
            });
        })();
    };
    $scope.$on('$destroy', function () { if (poll) { $interval.cancel(poll); } if (wTimer) { $timeout.cancel(wTimer); } });
}

/* ═════════════ One import (dashboard.v2.mc_import_run) — training-import.js runPage ═════════════ */
app.controller('McTrnRunController', McTrnRunController);
McTrnRunController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$interval', '$window', 'McTrnHub', 'McTrnData', 'McFmt', 'TpcImportService', 'ToastService'];
function McTrnRunController($scope, $state, $stateParams, $timeout, $interval, $window, McTrnHub, McTrnData, McFmt, TpcImportService, ToastService) {
    var vm = this, PER = 50, poll = null, qTimer = null;
    var STATES = ['need', 'ready', 'in', 'out', 'cant', 'failed', 'already', 'all', 'choose'];   /* choose: the review's "Lesson to choose" */
    var LEAD = { ready: ['ta-ic--info', 'fa-link'], need: ['ta-ic--warn', 'fa-search'], in: ['ta-ic--good', 'fa-check'], out: ['', 'fa-ban'], cant: ['', 'fa-ban'], failed: ['ta-ic--bad', 'fa-times'], already: ['', 'fa-check-double'] };
    var ICON = { time_review: 'fa-clock', student_unresolved: 'fa-user-tag', instructor_unresolved: 'fa-user-tie', unknown_aircraft: 'fa-plane-slash', dup_in_sheet: 'fa-clone', already_imported: 'fa-check-double' };
    var SAYS = { time_review: 'The workbook and the tracker are too far apart to be sure it is the same flight', student_unresolved: 'No member has this name', instructor_unresolved: 'No instructor has this name', unknown_aircraft: 'This registration is not one of the club’s aircraft' };
    vm.club = McTrnHub.club();
    vm.runId = +$stateParams.run_id || 0;
    vm.st = STATES.indexOf($stateParams.status) > -1 ? $stateParams.status : '';
    vm.issue = $stateParams.issue || '';
    vm.q = $stateParams.q || '';
    vm.page = +$stateParams.page || 1;
    vm.nf = McTrnHub.nf; vm.plural = McTrnHub.pl; vm.ICON = ICON;
    vm.open = null; vm.sel = {}; vm.fix = null; vm.edit = null; vm.all = false; vm.applying = null; vm.rev = null;
    vm.loading = true;
    McTrnHub.loadFleet(vm.club).then(function (m) { vm.fleet = m; vm.acList = Object.keys(m).map(function (reg) { return { reg: reg, type: m[reg].type, model: m[reg].model, c: m[reg].c }; }); });
    loadRun().then(function () { load(); });

    function loadRun() {
        return McTrnData.imports(vm.club).then(function (d) {
            if (mcTrnImportsClosed(d, $state)) { return; }
            if (!d || !d.success) { vm.loading = false; vm.err = McTrnHub.failure(d); return; }
            vm.words = d.reason_words || {};
            vm.run = (d.runs || []).filter(function (r) { return +r.id === vm.runId; })[0] || null;
            if (!vm.run) { vm.loading = false; vm.none = true; return; }
            vm.c = vm.run.counts || {};
            vm.rule = d.record_rule || null;
            vm.rec = mcTrnRecCounts(vm.c.records);
            vm.allWords = mcTrnPutInWords(vm.rec.ready, +vm.c.ready || 0);
            /* the club files records under no course by itself (no PPL, no Exercise N / A1 lessons) and rows go in without one */
            vm.noCourse = !!(vm.rule && !vm.rule.default_course) && (vm.rec.ready.no_course + vm.rec.need.no_course + vm.rec.in.no_course) > 0;
            var readyNone = vm.rec.ready.no_course + vm.rec.ready.lesson_ambiguous + vm.rec.ready.lesson_unknown;
            vm.runSub = 'Import ' + vm.run.id + ' · ' + McFmt.date(vm.run.created_at) + ' by ' + (vm.run.created_by_name || 'someone') + ' · ' + McTrnHub.pl(+vm.c.rows || 0, 'row');
            vm.tiles = [
                { k: 'Ready to go in', v: vm.nf(vm.c.ready), s: readyNone ? vm.nf(readyNone) + ' of them without a training record' : 'Nothing wrong with them', tone: 'progress', act: 'ready', on: vm.st === 'ready' },
                { k: 'Need a look', v: vm.nf(vm.c.need), s: 'A time, a person or an aircraft to settle', tone: +vm.c.need ? 'attn' : '', act: 'need', on: vm.st === 'need' },
                { k: 'In', v: vm.nf(vm.c.in), s: mcTrnInWords(+vm.c.in || 0, vm.rec.in.made), tone: +vm.c.in ? 'good' : '', act: 'in', on: vm.st === 'in' },
                { k: 'Left out', v: vm.nf((+vm.c.out || 0) + (+vm.c.cant || 0) + (+vm.c.failed || 0)), s: 'On purpose, unreadable, or failed', act: 'out', on: vm.st === 'out' }];
            vm.chips = [['need', 'Need a look', +vm.c.need || 0, 1], ['ready', 'Ready', +vm.c.ready || 0], ['in', 'In', +vm.c.in || 0], ['out', 'Left out', +vm.c.out || 0],
                ['cant', 'Can’t go in', +vm.c.cant || 0], ['failed', 'Did not go in', +vm.c.failed || 0], ['already', 'Already brought in', +vm.c.already || 0], ['all', 'All', +vm.c.rows || 0]]
                .filter(function (x) { return x[0] === 'all' || x[0] === 'need' || x[0] === 'ready' || x[2]; });
            /* Choose the lesson (22 Nov 2026): rows that would have no lesson only because it could not be decided */
            vm.cz = vm.c.choose || { to_choose: 0, suggested: 0 };
            vm.noLessonReady = vm.rec.ready.lesson_ambiguous + vm.rec.ready.lesson_unknown;
            if (+vm.cz.to_choose || vm.st === 'choose') { vm.chips.splice(2, 0, ['choose', 'Lesson to choose', +vm.cz.to_choose || 0, 1]); }
            vm.reasons = (vm.c.reasons || []).filter(function (x) { return +x.count; });
            if (!vm.st) { vm.st = +vm.c.need ? 'need' : 'all'; }
            reasonChips();   // after the default: with no ?status the chips must follow 'need' / 'all' on arrival
            var busy = vm.run.status === 'applying' || vm.run.status === 'processing';
            if (busy && !poll) { poll = $interval(watch, 2500); }
            vm.applying = vm.run.status === 'applying' ? { done: +(vm.run.progress && vm.run.progress.done) || 0, total: +(vm.run.progress && vm.run.progress.total) || 0, step: 1 } : (vm.applying && vm.applying.local ? vm.applying : null);
            vm.reading = vm.run.status === 'processing' || vm.run.status === 'uploaded';
        });
    }
    function watch() {
        loadRun().then(function () {
            if (vm.run && vm.run.status !== 'applying' && vm.run.status !== 'processing') {
                $interval.cancel(poll); poll = null;
                if (vm.applying) { ToastService.success('The rows are in'); }
                vm.applying = null; load(true);
            }
        });
    }
    function sync() { $state.go('.', { status: vm.st || null, issue: vm.issue || null, q: vm.q || null, page: vm.page > 1 ? vm.page : null }, { notify: false, location: 'replace' }); }
    vm.load = load;
    function load(keep) {
        if (!vm.run) { return; }
        vm.loading = !keep; vm.busy = true;
        var seq = (vm.seq = (vm.seq || 0) + 1);
        McTrnData.importRows(vm.club, vm.runId, { state: vm.st, reason: vm.issue, q: vm.q.trim(), page: vm.page, per_page: PER }).then(function (d) {
            if (seq !== vm.seq) { return; }
            vm.loading = false; vm.busy = false;
            if (!d || !d.success) { if (d && d.error === 'VALIDATION_ERROR' && vm.issue) { vm.issue = ''; return load(); } vm.err = McTrnHub.failure(d); return; }
            vm.total = +d.total || 0; vm.page = +d.page || 1;
            vm.rows = (d.rows || []).map(decorate);
        });
    }
    function decorate(r) {
        var nt = r.new_times || {}, ot = r.old_times || null, m = r.match || null, rs = r.reasons || [];
        r._lead = LEAD[r.state] || ['', 'fa-circle'];
        /* a found person by their own name (r.student / r.instructor), not the name the workbook gives */
        r._who = r.student_kind === 'trial' ? 'A trial lesson' : r.student_user_id ? (McTrnHub.name(r.student) || McTrnHub.title(McTrnHub.name(r))) : '“' + (McTrnHub.name(r) || 'No name') + '”';
        r._found = !!r.student_user_id || r.student_kind === 'trial';
        /* "PRIVATE HIRE" / "NO CHARGE" in the instructor column is not a person the import failed to find (the server's rule) */
        r._hire = !r.instructor_user_id && /^(private( hire)?|no charge)$/i.test(String(r.instructor_name || '').trim());
        r._ins = r.instructor_user_id ? (McTrnHub.name(r.instructor) || McTrnHub.title(r.instructor_name || '')) : r._hire ? (/charge/i.test(r.instructor_name) ? 'No charge' : 'Private hire') : '“' + (r.instructor_name || 'No instructor') + '”';
        r._times = nt.brakes_off ? nt.brakes_off + ' → ' + nt.brakes_on : 'no times';
        r._when = McTrnHub.when(r.flight_date);   // "Fri 6 Nov", with the year when it is not this year (rows run over years)
        r._ac = vm.fleet && vm.fleet[r.registration] ? vm.fleet[r.registration].c : '';
        r._ex = r.exercise || r.lesson_title || 'Nothing said about what was taught';
        r._rec = mcTrnRecordWords(r, vm.rule);   /* the training record it gets or got, in words (record_plan) */
        r._look = rs.filter(function (x) { return x.kind === 'look'; }).map(function (x) { return x.key; });
        r._dead = rs.filter(function (x) { return x.kind === 'dead'; })[0] || null;
        r._pill = r.state === 'in' ? ['good', 'In', 'fa-check'] : r.state === 'failed' ? ['bad', 'Did not go in', 'fa-times-circle'] : r.state === 'out' ? ['muted', 'Left out', 'fa-ban']
            : r.state === 'cant' ? ['muted', 'Can’t go in', 'fa-ban'] : r.state === 'already' ? ['muted', 'Already brought in', 'fa-check-double']
            : rs.length ? ['warn', rs[0].label, ICON[rs[0].key] || 'fa-search'] : [r.proposed_action === 'insert' ? 'info' : 'info', r.proposed_action === 'insert' ? 'New flight' : 'Matched', r.proposed_action === 'insert' ? 'fa-plus' : 'fa-link'];
        /* the lesson: to choose (r.choose: why, candidates, suggestion), chosen in the review, or "None of these" */
        r._ch = r.choose || null;
        r._chosen = +r.course_id > 0 && +r.lesson_id > 0 && r.state !== 'in' ? (r.lesson_title || 'a lesson') : '';
        r._none = +r.course_id === -1;
        if (r._ch) {
            r._sug = r._ch.suggestion || null;
            r._cands = (r._ch.candidates || []).map(function (l) { return { v: String(l.id), t: l.title, s: +l.solo ? 'Solo lesson' : 'Dual lesson' }; });
            r._few = r._cands.length >= 2 && r._cands.length <= 4;
        }
        r._tick = r.state === 'ready';
        r._delta = m && m.delta_min != null ? +m.delta_min : null;
        r._pls = (m && m.pls_id) || (ot && ot.pls_id) || null;
        r._ot = ot;
        r._split = r.split || null;
        return r;
    }

    /* the toolbar */
    vm.setSt = function (s) { vm.st = vm.st === s && s !== 'all' ? 'all' : s; vm.issue = ''; vm.page = 1; vm.open = null; vm.sel = {}; sync(); load(true); vm.tiles.forEach(function (t) { t.on = t.act === vm.st; }); reasonChips(); };
    /* the reasons that can be asked for in this view: needs a look → the "look" ones, can't go in → the "dead" ones, all → every one */
    function reasonChips() {
        vm.reasonChips = (vm.reasons || []).filter(function (x) { return vm.st === 'all' || (vm.st === 'need' ? x.kind === 'look' : vm.st === 'cant' ? x.kind === 'dead' : false); });
    }
    vm.tile = function (t) { vm.setSt(t.act); };
    vm.setIssue = function (k) { vm.issue = k; vm.page = 1; vm.open = null; sync(); load(true); };
    vm.typed = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(function () { vm.page = 1; vm.open = null; sync(); load(true); }, 300); };
    vm.reset = function () { vm.q = ''; vm.issue = ''; vm.st = 'all'; vm.page = 1; sync(); load(true); };
    vm.pages = function () { return Math.max(1, Math.ceil((vm.total || 0) / PER)); };
    vm.goPage = function (p) { vm.page = Math.max(1, Math.min(p, vm.pages())); vm.open = null; sync(); load(true); $window.scrollTo(0, 0); };
    vm.range = function () { return ((vm.page - 1) * PER + 1) + ' to ' + Math.min(vm.page * PER, vm.total) + ' of ' + vm.nf(vm.total); };
    vm.toggle = function (r) { vm.fix = null; vm.edit = null; vm.open = vm.open === r.id ? null : r.id; };
    vm.ticked = function () { return Object.keys(vm.sel).filter(function (k) { return vm.sel[k]; }); };
    vm.says = function (k) { return SAYS[k] || ''; };

    /* a row's actions (v1 tpc_import/row/{id}/action) */
    function act(r, body, okMsg) {
        r._busy = true;
        return TpcImportService.RowAction(r.id, body).then(function (d) {
            r._busy = false;
            if (d && d.success !== false) { if (okMsg) { ToastService.success(okMsg); } vm.fix = null; vm.edit = null; refresh(); return d; }
            ToastService.handledInline(); r._err = (d && d.message && angular.isString(d.message) ? d.message : 'Nothing was changed. Try again.');
            return null;
        });
    }
    function refresh() { loadRun().then(function () { load(true); }); }

    /* ── Choose the lesson (owner, 22 Nov 2026: "the importer should be able to ascertain what happened on this flight and
       allocate it properly … part of the import confirmation"). A choice is saved on the row (the reviewer's course / lesson);
       nothing goes in until the row is put in. A suggestion is never used without a press. ── */
    vm.pick = {};
    function choose(choices, okMsg, r) {
        if (r) { r._busy = true; r._err = ''; }
        return McTrnData.chooseLessons(vm.club, vm.runId, choices).then(function (d) {
            if (r) { r._busy = false; }
            if (d && d.success) { ToastService.success(okMsg); refresh(); return d; }
            ToastService.handledInline();
            var msg = (d && d.message) || 'Nothing was saved. Try again.';
            if (r) { r._err = msg; }
            return d;
        });
    }
    vm.useLesson = function (r, id) {
        var l = (r._cands || []).filter(function (x) { return +x.v === +id; })[0];
        if (!l) { return; }
        choose([{ row_id: r.id, lesson_id: +id }], 'Row ' + r.import_key + ': ' + l.t, r);
    };
    vm.noLesson = function (r) { choose([{ row_id: r.id, none: true }], 'Row ' + r.import_key + ': no training record', r); };
    vm.clearLesson = function (r) { choose([{ row_id: r.id, clear: true }], 'Row ' + r.import_key + ': the lesson is to choose again', r); };

    /* "Use the N suggestions": a dialog listing them (student, day, the lesson, why), each can be unticked */
    vm.sgOpen = function () {
        vm.sg = { loading: true, rows: [], sel: {} };
        McTrnData.lessonChoices(vm.club, vm.runId).then(function (d) {
            if (!vm.sg) { return; }
            vm.sg.loading = false;
            if (!d || !d.success) { vm.sg.err = (d && d.message) || 'The suggestions could not be read.'; return; }
            vm.sg.rows = (d.rows || []).filter(function (x) { return x.suggestion; }).map(function (x) {
                x._when = McTrnHub.when(x.flight_date); x._kind = +x.solo ? 'Solo' : 'Dual'; vm.sg.sel[x.row_id] = true; return x;
            });
        });
    };
    vm.sgClose = function () { if (!(vm.sg && vm.sg.busy)) { vm.sg = null; } };
    vm.sgTicked = function () { return vm.sg ? vm.sg.rows.filter(function (x) { return vm.sg.sel[x.row_id]; }) : []; };
    vm.sgGo = function () {
        var S = vm.sg, list = vm.sgTicked();
        if (!list.length || S.busy) { return; }
        S.busy = true; S.err = '';
        McTrnData.chooseLessons(vm.club, vm.runId, list.map(function (x) { return { row_id: x.row_id, lesson_id: x.suggestion.id }; })).then(function (d) {
            S.busy = false;
            if (d && d.success) { vm.sg = null; ToastService.success(McTrnHub.pl(list.length, 'lesson') + ' chosen', 'They go in with the rows.'); refresh(); return; }
            ToastService.handledInline(); S.err = (d && d.message) || 'Nothing was saved. Try again.';
        });
    };
    /* from "Put them in?": the rows that would go in with no record, to choose first */
    vm.chooseNow = function () { vm.all = false; vm.setSt('choose'); };
    vm.out = function (r) { act(r, { action: 'reject' }, 'Row ' + r.import_key + ' is left out. It can be put back.').then(function () { delete vm.sel[r.id]; vm.open = null; }); };
    vm.back = function (r) { act(r, { action: 'restore' }, 'Row ' + r.import_key + ' is back'); };
    vm.same = function (r) { act(r, { action: 'match', pls_id: r._pls }, 'Matched to flight #' + r._pls + ' by you'); };
    vm.fresh = function (r) { act(r, { action: 'insert' }, 'It will be made as a new flight'); };
    vm.unsplit = function (r) { act(r, { action: 'unsplit' }, 'They are two flights now'); };
    vm.addPlane = function () { $state.go('dashboard.manage_club.add_plane'); };
    /* an aircraft for training records only (owner, 4 Dec 2026): never in the fleet, no documents or engines; every row that
       names it is checked again (POST …/imports/{run}/records_aircraft) */
    /* "super-smooth entry, path of least resistance" (owner, 4 Dec 2026): the panel opens on what the UK register says, with
       the type and the engines filled in and the Add button focused (Enter adds); the fields show only off the register */
    /* the panel is vm.rac (vm.rec holds the run's training-record counts: the two shared one name, so opening any panel
       emptied the "no training record" note above the list) */
    vm.recOpen = function (r) {
        vm.edit = null; vm.fix = null;
        if (!r) { vm.rac = null; return; }
        var R = vm.rac = { id: r.id, reg: r.registration, type: '', engines: 1, busy: false, err: '', looking: true, card: null, change: false, fleet: false };
        McTrnData.recordsAircraftLookup(vm.club, vm.runId, r.registration).then(function (d) {
            if (vm.rac !== R) { return; }
            R.looking = false;
            /* already one of the club's aircraft (it joined the fleet after the workbook was read): nothing to add, its rows
               are checked again at once (owner, 4 Dec 2026: "if the aircraft was added later … re-check and re-match them") */
            if (d && d.success && d.in_fleet) { R.fleet = true; send(R, { registration: R.reg }); return; }
            if (d && d.success && d.register) { R.card = d.register; R.type = d.register.plane_type || ''; R.engines = +d.register.engines > 1 ? 2 : 1; }
            else { R.change = true; }
            $timeout(function () { var b = $window.document.getElementById('mct-rec-go'); if (b) { b.focus(); } }, 0);
        });
    };
    vm.recGo = function () {
        var R = vm.rac; if (!R || R.busy) { return; }
        /* before the look-up answers, nothing is said about the type or engines: the server takes them from the register */
        var body = { registration: R.reg };
        if (R.card || R.change) { body.plane_type = R.type; body.engines = R.engines; }
        send(R, body);
    };
    function send(R, body) {
        R.busy = true; R.err = '';
        McTrnData.addRecordsAircraft(vm.club, vm.runId, body).then(function (d) {
            R.busy = false;
            if (d && d.success) {
                if (vm.rac === R) { vm.rac = null; }
                if (d.already_in_fleet) { ToastService.success(d.registration + ' is one of the club’s aircraft', recheckWords(d)); }
                else { ToastService.success(d.registration + ' added for training records', d.rows_checked ? McTrnHub.pl(d.rows_checked, 'row') + ' checked again' : 'Its rows were already on it.'); }
                refresh(); return;
            }
            ToastService.handledInline();
            R.err = (d && d.message && angular.isString(d.message)) ? d.message : (R.fleet ? 'Its rows were not checked again. Try again.' : R.reg + ' was not added. Try again.');
        });
    }
    /* what checking its rows again did, in words (the server's checked: matched · new_flights · to_check · left_out · other) */
    function recheckWords(d) {
        var n = +d.rows_checked || 0, c = d.checked || {}, one = n === 1;
        if (!n) { return 'Its rows were already up to date.'; }
        var head = one ? 'Its row was checked again' : 'Its ' + n + ' rows were checked again';
        var kinds = [
            [+c.matched || 0, one ? 'and matched to one of the club’s flights' : 'and matched to the club’s flights', 'matched to a flight', 'matched to flights'],
            [+c.new_flights || 0, one ? 'and will go in as a new flight' : 'and will go in as new flights', 'new flight', 'new flights'],
            [+c.to_check || 0, one ? 'and its time needs a look' : 'and their times need a look', 'time to check', 'times to check'],
            [+c.left_out || 0, one ? 'and stays left out' : 'and stay left out', 'left out', 'left out'],
            [+c.other || 0, one ? 'but still can’t go in' : 'but still can’t go in', 'can’t go in', 'can’t go in']];
        var some = kinds.filter(function (k) { return k[0]; });
        if (!some.length) { return head + '.'; }
        if (some.length === 1) { return head + ' ' + some[0][1] + '.'; }
        return head + ': ' + some.map(function (k) { return k[0] + ' ' + (k[0] === 1 ? k[2] : k[3]); }).join(', ') + '.';
    }
    vm.openFlight = function (r) { $state.go('dashboard.flight_replay', { flight_id: r.applied_pls_id }); };
    vm.apply = function (r) {
        var ids = [r.id]; if (r._split && r._split.partner_row_id) { ids.push(r._split.partner_row_id); }
        startApply({ row_ids: ids }, ids.length);
    };
    vm.retry = function (r) { startApply({ row_ids: [r.id] }, 1); };
    /* "One flight, never twice" (4 Dec 2026): the import no longer makes a flight the aircraft already has. It stops the row
       ("Not made twice: …" / "Not made: …", the reason names the flight) and somebody may say it really is another flight:
       the row is put back, marked "a new flight" (the server lets it past the check then) and put in. */
    /* only the "the aircraft already has this flight" reasons: times that are not a flight ("Not made: the workbook says
       12:05 to 11:15 …") and a pair that is not one flight are put right in the row, not by making a new flight */
    vm.twice = function (r) { return /^Not made twice:|^Not made: .* was already flying then/.test(r.error || ''); };
    vm.freshFailed = function (r) {
        r._busy = true; r._err = '';
        TpcImportService.RowAction(r.id, { action: 'restore' }).then(function (d) {
            if (!d || d.success === false) { return null; }
            return TpcImportService.RowAction(r.id, { action: 'insert' });
        }).then(function (d) {
            r._busy = false;
            if (!d || d.success === false) { ToastService.handledInline(); r._err = (d && d.message && angular.isString(d.message)) ? d.message : 'Nothing was changed. Try again.'; refresh(); return; }
            startApply({ row_ids: [r.id] }, 1);
        });
    };
    vm.allAsk = function (v) { vm.all = !!v; if (v) { $window.scrollTo(0, 0); } };
    /* only the ready ones: the rows that need a look stay as they are (the sentence says so; plain all:true took them too) */
    vm.allGo = function () { vm.all = false; startApply({ all: true, state: 'ready' }, +vm.c.ready || 0); };
    vm.bulk = function (what) {
        var ids = vm.ticked().map(Number);
        if (what === 'clear') { vm.sel = {}; return; }
        if (what === 'in') { vm.sel = {}; startApply({ row_ids: ids }, ids.length); return; }
        var i = 0; vm.bulkBusy = true;
        (function next() {
            if (i >= ids.length) { vm.bulkBusy = false; vm.sel = {}; ToastService.success(McTrnHub.pl(ids.length, 'row') + ' left out'); refresh(); return; }
            TpcImportService.RowAction(ids[i++], { action: 'reject' }).then(next);
        })();
    };
    function startApply(body, n) {
        vm.applying = { done: 0, total: n, step: 0, local: true }; vm.open = null; vm.sel = {};
        TpcImportService.Apply(vm.runId, body).then(function (d) {
            if (!d || d.success === false) { vm.applying = null; ToastService.handledInline(); vm.applyErr = (d && d.message && angular.isString(d.message) ? d.message : 'The rows were not put in. Try again.'); return; }
            vm.applying.step = 1;
            if (!poll) { poll = $interval(watch, 2500); }
        });
    }

    /* finding a student / an instructor the workbook names */
    vm.fixOpen = function (r, kind) { vm.edit = null; vm.rac = null; vm.fix = r ? { id: r.id, kind: kind, all: true, val: '' } : null; };
    vm.findPeople = function (q) {
        return TpcImportService.People(vm.club, q).then(function (d) {
            var rows = (d && d.people) || []; vm._found = {};
            return rows.filter(function (p) { return vm.fix && vm.fix.kind === 'instructor' ? true : true; }).map(function (p) {
                vm._found['u:' + p.id] = p;
                return { v: 'u:' + p.id, t: McTrnHub.name(p), s: (p.email || 'No email on file') + (+p.instructor ? ' · instructor' : '') + (+p.temp ? ' · temporary member' : ''), av: 'member' };
            });
        });
    };
    vm.fixPick = function (r, v) {
        var p = vm._found && vm._found[v]; if (!p) { return; }
        act(r, { action: 'assign_person', target: vm.fix.kind, user_id: p.id, apply_to_same_name: !!vm.fix.all }, McTrnHub.name(p) + ' set' + (vm.fix.all ? ' on every row with that name' : ''));
    };
    vm.fixNew = function (r) { act(r, { action: 'create_person', target: 'student', apply_to_same_name: !!vm.fix.all }, McTrnHub.title(McTrnHub.name(r)) + ' added as a temporary member'); };

    /* changing what the row says (only this import's copy; the workbook is not touched) */
    vm.editOpen = function (r) {
        vm.fix = null; vm.rac = null;
        if (!r) { vm.edit = null; return; }
        var nt = r.new_times || {};
        vm.edit = { id: r.id, date: r.flight_date, reg: r.registration, off: nt.brakes_off || '', on: nt.brakes_on || '', ldg: +r.landings || 0, cap: r.capacity || 'PUT', err: '' };
        vm.capList = [{ v: 'PUT', t: 'Under training (Pu/t)' }, { v: 'P1', t: 'Pilot in command (P1)' }, { v: 'P1S', t: 'Supervised solo (P1/S)' }];
        if (vm.capList.every(function (c) { return c.v !== vm.edit.cap; })) { vm.capList.push({ v: vm.edit.cap, t: vm.edit.cap }); }
    };
    vm.ldg = function (n) { vm.edit.ldg = Math.max(0, vm.edit.ldg + n); };
    vm.editGo = function (r) {
        var X = vm.edit, t = /^([01]\d|2[0-3]):[0-5]\d$/;
        if (!t.test(X.off) || !t.test(X.on)) { X.err = 'Both times are needed, like 10:50.'; return; }
        if (X.on <= X.off) { X.err = 'Brakes on has to be after brakes off.'; return; }
        X.busy = true;
        TpcImportService.EditRow(r.id, { flight_date: X.date, registration: String(X.reg || '').toUpperCase(), brakes_off: X.off, brakes_on: X.on, landings: X.ldg, capacity: X.cap }).then(function (d) {
            X.busy = false;
            if (d && d.success !== false) { vm.edit = null; ToastService.success('Row ' + r.import_key + ' is changed'); refresh(); }
            else { ToastService.handledInline(); X.err = (d && d.message && angular.isString(d.message) ? d.message : 'The row was not changed.'); }
        });
    };

    /* taking the import back: the red dialog (counts from GET …/take_back, one large tick switches the button on) */
    vm.revAsk = function (v) {
        if (vm.rev && vm.rev.busy) { return; }
        if (!v) { vm.rev = null; return; }
        vm.all = false;
        vm.rev = { ack: false, busy: false, step: 0, loading: true };
        McTrnData.takeBackPreview(vm.club, vm.runId).then(function (d) {
            if (!vm.rev) { return; }
            vm.rev.loading = false;
            if (!d || !d.success) { vm.rev.err = (d && d.message) || 'The import can’t be taken back just now.'; return; }
            vm.rev.p = d.counts || {}; vm.rev.isBusy = !!d.busy;
        });
    };
    vm.revGo = function () {
        var R = vm.rev; if (!R.ack || R.busy) { return; }
        R.busy = true; R.step = 0; $window.scrollTo(0, 0);
        var t1 = $timeout(function () { R.step = 1; }, 900), t2 = $timeout(function () { R.step = 2; }, 1800);
        McTrnData.takeBack(vm.club, vm.runId).then(function (d) {
            $timeout.cancel(t1); $timeout.cancel(t2);
            if (!d || !d.success) {
                R.busy = false; ToastService.handledInline();
                R.err = d && d.error === 'RUN_BUSY' ? 'This import is being read or put in right now. Try again when it has finished.' : d && d.error === 'NOTHING_TO_TAKE_BACK' ? 'Nothing of this import is in, so there is nothing to take back.' : (d && d.message) || 'The import was not taken back. Try again.';
                return;
            }
            vm.rev = null;
            ToastService.warning('The import is taken back', McTrnHub.pl(+d.rows_taken_back || 0, 'row') + ' undone');
            vm.st = 'all'; refresh();
        });
    };
    $scope.$on('$destroy', function () { if (poll) { $interval.cancel(poll); } if (qTimer) { $timeout.cancel(qTimer); } });
}
