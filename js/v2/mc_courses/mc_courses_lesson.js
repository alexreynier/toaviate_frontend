/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Courses › ONE LESSON and A QUESTIONNAIRE (package `courses`, 20 Nov 2026).
   Design: course-lessons.js vLesson (Details · Objectives · The brief · Before and after; a solo hirers' check adds Records and
   says "check" / "hirer"), course-content.js vQuiz. Contract: courses-be.md (GET / PUT lessons/{id}, impact, records,
   questionnaires/{id}…) + today's lesson_items / lesson_bullets / lesson_tem / lesson_content_files / questions endpoints.
   McCrsRecord — one flight's record and that time's answers (course-hirers.js hrecDlg), shared with Solo hirers.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ McCrsRecord — the record of one flight with an instructor, and the answers given before it ═════════════
   McCrsRecord.mount(vm, club): vm.rec = { row, check, who, tab } while open; vm.recOpen(row, opts) / vm.recClose() / vm.recFind(…).
   A row = a lessons/{id}/records row (record_id, on, student, instructor, registration, type, remarks, grades, answers). */
app.factory('McCrsRecord', McCrsRecord);
McCrsRecord.$inject = ['$q', '$state', 'McCrsData', 'McCrsKit'];
function McCrsRecord($q, $state, McCrsData, McCrsKit) {
    return { mount: mount };
    function mount(vm, club) {
        vm.rec = null;
        vm.recOpen = function (row, o) { o = o || {}; vm.rec = { row: row, check: o.check || null, who: o.who || (row && row.student ? row.student.name : ''), tab: o.tab || 'rec', note: o.note || null }; };
        vm.recClose = function () { vm.rec = null; };
        /* a hirer's check flight: its full record is found among that check's records (newest first, two pages at most) */
        vm.recFind = function (lessonId, recordId, o) {
            vm.rec = { row: null, check: o.check || null, who: o.who || '', tab: o.tab || 'rec', loading: true };
            function page(offset) {
                return McCrsData.lessonRecords(club, lessonId, offset).then(function (d) {
                    if (!d || d.success === false) { return null; }
                    var hit = (d.records || []).filter(function (r) { return r.record_id === recordId; })[0];
                    if (hit || offset >= 50 || (d.records || []).length < 50) { return hit || null; }
                    return page(offset + 50);
                });
            }
            page(0).then(function (row) { if (!vm.rec) { return; } vm.rec.loading = false; vm.rec.row = row; if (!row) { vm.rec.missing = true; } });
        };
        vm.recPct = function (a) { return a && a.of > 0 && a.score != null ? Math.round(100 * a.score / a.of) : null; };
        vm.recReview = function (a) { $state.go('dashboard.v2.instructor_questionnaire_review', { attempt_id: a.attempt_id, from: 'courses' }); };   // 28 Nov 2026 (qreview)
    }
}

/* ═════════════ ONE LESSON ═════════════ */
app.controller('McCrsLessonController', McCrsLessonController);
McCrsLessonController.$inject = ['$scope', '$state', '$stateParams', '$document', '$window', '$q', '$timeout', 'McCrsData', 'McCrsKit', 'McCrsSlots', 'McCrsRecord', 'McCrsPs', 'McClub', 'McFmt', 'ToastService', 'TaDocFull'];
function McCrsLessonController($scope, $state, $stateParams, $document, $window, $q, $timeout, McCrsData, McCrsKit, McCrsSlots, McCrsRecord, McCrsPs, McClub, McFmt, ToastService, TaDocFull) {
    var vm = this, K = McCrsKit, TABS = ['details', 'items', 'brief', 'around', 'recs'], M = K.memo();
    var FIELDS = ['code', 'title', 'kind', 'dual', 'solo', 'phase', 'newph', 'aim', 'ref', 'desc', 'resets'];
    vm.K = K;
    vm.club = McClub.id('admin');
    vm.cid = +$stateParams.course_id || 0;
    vm.lid = +$stateParams.lesson_id || 0;
    vm.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'details';
    vm.bt = 'pre';
    vm.loading = true; vm.err = null; vm.busy = false; vm.ask = null; vm.dlg = null; vm.x = {};
    vm.grades = [];
    McCrsSlots.mount(vm, $scope, { club: vm.club, courseId: function () { return vm.cid; }, reload: function () { load(true); } });
    McCrsRecord.mount(vm, vm.club);
    /* "Before this solo" on a later solo lesson (28 Nov 2026, package solo): the lesson's own extras, the course card's drawing */
    McCrsPs.mount(vm, $scope, { scope: 'lesson', club: function () { return vm.club; }, cid: function () { return vm.cid; }, lid: function () { return vm.lid; },
        short: function () { return vm.course ? vm.course.short : ''; }, clubTitle: function () { return McClub.title(vm.club); }, changed: function () { load(true); } });
    load();
    McCrsData.grades(vm.club).then(function (d) { if (d && d.success !== false) { vm.grades = (d.set === 'own' ? d.own : d.toaviate) || []; } });

    function load(quiet) {
        if (!quiet) { vm.loading = true; }
        return McCrsData.lesson(vm.club, vm.lid).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = d || {}; return; }
            vm.err = null;
            vm.d = d; vm.l = d.lesson; vm.course = d.course; vm.can = d.can || {}; vm.hire = !!d.hire_check;
            vm.w = vm.hire ? { lesson: 'check', Lesson: 'Check', student: 'hirer', students: 'hirers', Students: 'Hirers' } : { lesson: 'lesson', Lesson: 'Lesson', student: 'student', students: 'students', Students: 'Students' };
            if (vm.cid !== vm.l.course_id) { vm.cid = vm.l.course_id; }
            vm.slots = [vm.slot('lesson', vm.lid, 'pre', vm.hire ? 'check' : 'lesson', vm.l.name, vm.l.before), vm.slot('lesson', vm.lid, 'post', vm.hire ? 'check' : 'lesson', vm.l.name, vm.l.after)];
            buildLists();
            if (!vm.ld || !quiet) { resetDraft(); }
            vm.phaseOpts = (vm.course.phases || []).filter(function (p) { return p; }).map(function (p) { return { v: p, t: p }; }).concat([{ v: '__new', t: 'A new phase…', ic: 'fa-plus' }]);
            if (vm.hire) { loadHire(); }
            if (vm.psIsLater()) { vm.ps.load(); }
            if (vm.tab === 'recs' && !vm.hire) { vm.tab = 'details'; }
            tabLoad();
            if (!quiet) { firstOpen(); }
        });
    }
    vm.load = function () { load(); };
    function tabLoad() {
        if (vm.tab === 'around') { vm.slMeta('lesson', vm.lid); }
        if (vm.tab === 'recs') { loadRecs(0); }
        if (vm.tab === 'details' && !vm.imp) { McCrsData.lessonImpact(vm.club, vm.lid).then(function (d) { if (d && d.success !== false) { vm.imp = d; } }); }
    }
    function firstOpen() {
        var o = String($stateParams.open || '').split(':');
        if (o[0] === 'acc' || o[0] === 'subs') {
            var ref = null;
            vm.slots.forEach(function (s) { s.refs.forEach(function (r) { if (String(r.id) === o[1] && r.kind === (o[0] === 'acc' ? 'm' : 'q')) { ref = { s: s, r: r }; } }); });
            if (ref) { vm.slDlg(o[0], ref.s, ref.r); }
            $state.go('.', { open: null }, { notify: false, location: 'replace' });
        }
    }
    /* a hirer's check: which one is flown after a break (hirer_settings.break_lesson_id) */
    function loadHire() {
        McCrsData.hirers(vm.club).then(function (d) {
            if (!d || d.success === false) { return; }
            vm.hset = d.settings || {};
            vm.isBreak = +vm.hset.break_lesson_id === vm.lid;
            if (vm.ld && !vm.ld._resetsTouched) { vm.ld.resets = vm.isBreak ? 'recent' : 'timer'; vm.orig.resets = vm.ld.resets; }
        });
    }
    vm.setTab = function (t) {
        vm.tab = t; vm.ask = null; vm.sl.it = null; vm.sl.ask = null;
        $state.go('.', { tab: t === 'details' ? null : t }, { notify: false, location: 'replace' });
        tabLoad();
    };
    vm.tabs = function () {
        var l = vm.l || {}, n = (l.before || []).length + (l.after || []).length;
        return M('tabs', [['details', 'fa-sliders-h', 'Details'], ['items', 'fa-star', 'Objectives', l.objectives], ['brief', 'fa-clipboard-list', 'The brief', K.briefCount(l)], ['around', 'fa-layer-group', 'Before and after', n]]
            .concat(vm.hire ? [['recs', 'fa-folder-open', 'Records', l.records]] : []));
    };
    vm.go = function (id) { if (!id) { return; } $state.go('dashboard.v2.mc_lesson', { course_id: vm.cid, lesson_id: id, tab: vm.tab === 'details' || vm.tab === 'recs' ? null : vm.tab }); };
    vm.back = function () {
        if (vm.hire) { $state.go('dashboard.v2.mc_courses', { tab: 'solo_hirers', view: 'checks' }); return; }
        $state.go('dashboard.v2.mc_course', { course_id: vm.cid, tab: 'lessons' });
    };
    /* ── before the first solo (28 Nov 2026, package solo; course-presolo.js headTag / lessonCard / kindNote) ── */
    vm.psIsFirst = function () { var p = vm.d && vm.d.presolo; return !!(p && !vm.hire && vm.l && vm.l.kind === 'solo' && p.is_first); };
    vm.psIsLater = function () { var p = vm.d && vm.d.presolo; return !!(p && !vm.hire && vm.l && vm.l.kind === 'solo' && !p.is_first); };
    vm.psIc = function (k) { return (McCrsPs.KIND[k] || McCrsPs.KIND.signoff)[1]; };
    vm.psToCourse = function () { $state.go('dashboard.v2.mc_course', { course_id: vm.cid, tab: 'req', open: 'presolo' }); };
    /* the note under "How it is flown" while the draft would move where the requirements start */
    var psN = { k: null, v: null };
    vm.psNote = function () {
        var p = vm.d && vm.d.presolo;
        if (!p || vm.hire || !vm.ld || !p.lessons) { return null; }
        var key = vm.ld.kind + '|' + vm.l.kind;
        if (psN.k === key) { return psN.v; }
        var L = p.lessons, k = -1, fs = -1, nf = -1, i, all = (p.course_rows || []).length, own = (p.own || []).length, C = vm.course.short;
        for (i = 0; i < L.length; i++) { if (+L[i].id === vm.lid) { k = i; } if (+L[i].id === +p.first_solo_id) { fs = i; } }
        for (i = 0; i < L.length; i++) { if ((i === k ? vm.ld.kind : L[i].kind) === 'solo') { nf = i; break; } }
        var ownT = own && vm.ld.kind !== 'solo' && k !== fs ? K.plural(own, 'requirement') + ' of its own stop being asked while it is not a solo lesson.' : '';
        var code = function (j) { return L[j].code || 'Lesson ' + (j + 1); }, v = null;
        if (nf === fs) { v = ownT ? { tone: 'warn', b: '', t: '', own: ownT } : null; }
        else if (nf < 0) { v = { tone: 'warn', b: C + ' would have no solo lesson.', t: all ? 'The ' + K.plural(all, 'requirement') + ' before the first solo wait until a lesson is marked Solo.' : '', own: ownT }; }
        else {
            var reqs = all ? 'the ' + K.plural(all, 'requirement') + ' before the first solo and the instructor’s authorisation' : 'the instructor’s authorisation';
            v = { tone: 'info', b: code(nf) + ' becomes the first solo on ' + C + '.', t: 'From then on ' + reqs + ' are looked at from ' + (L[nf].code || 'it') + (fs > -1 ? ', not ' + (L[fs].code || 'lesson ' + (fs + 1)) : '') + '.', own: ownT };
        }
        psN = { k: key, v: v };
        return v;
    };
    /* where the first solo is after this lesson's kind becomes `kind` (the save toast when it moves) */
    function firstSoloAfter(kind) {
        var p = vm.d && vm.d.presolo;
        if (!p || !p.lessons) { return { moved: false }; }
        var fs = null, nf = null;
        p.lessons.forEach(function (x) { if (+x.id === +p.first_solo_id) { fs = x; } });
        for (var i = 0; i < p.lessons.length; i++) { var x = p.lessons[i]; if ((+x.id === vm.lid ? kind : x.kind) === 'solo') { nf = x; break; } }
        return { moved: (fs ? fs.id : 0) !== (nf ? nf.id : 0), to: nf, n: nf ? p.lessons.indexOf(nf) + 1 : 0 };
    }
    vm.headLine = function () {
        var l = vm.l, out = [];
        out.push(vm.hire ? (vm.isBreak ? 'After a break in flying' : 'On a level’s timer') : (l.phase || 'No phase'));
        if (K.dur(l)) { out.push(K.dur(l) + ' planned'); }
        out.push(vm.hire ? (l.records ? 'Flown ' + K.plural(l.records, 'time') : 'Not flown yet') : (l.records ? K.plural(l.records, 'student') + ' with a record on it' : 'No records on it yet'));
        return M('head', out);
    };

    /* ── Details: one Save for the lesson's details (the mockup's "Not saved yet" / Undo / Save the lesson) ── */
    function resetDraft() {
        var l = vm.l;
        vm.orig = { code: l.code || '', title: l.title, kind: l.kind, dual: +((l.planned || {}).dual) || 0, solo: +((l.planned || {}).solo) || 0, phase: l.phase || '', newph: '',
            aim: l.aim || '', ref: l.ref || '', desc: l.description || '', resets: vm.isBreak ? 'recent' : 'timer' };
        vm.ld = angular.copy(vm.orig);
        vm.lerr = null;
    }
    vm.dirty = function () { if (!vm.ld) { return false; } for (var i = 0; i < FIELDS.length; i++) { if (String(vm.ld[FIELDS[i]]) !== String(vm.orig[FIELDS[i]])) { return true; } } return false; };
    vm.undo = function () { resetDraft(); };
    vm.setKind = function (k) { vm.ld.kind = k; if (k !== 'solo') { vm.ld.solo = 0; } };
    vm.setResets = function (k) { vm.ld.resets = k; vm.ld._resetsTouched = true; };
    vm.step = function (k, n) { vm.ld[k] = Math.max(0, (+vm.ld[k] || 0) + n); };
    vm.saveLesson = function () {
        var d = vm.ld;
        if (vm.busy) { return; }
        if (!String(d.title || '').trim()) { vm.lerr = { field: 'title', msg: vm.hire ? 'A check needs a name' : 'A lesson needs a title' }; return; }
        var phase = d.phase === '__new' ? String(d.newph || '').trim() : d.phase;
        if (d.phase === '__new' && !phase) { phase = vm.orig.phase; }
        var body = { title: d.title.trim(), aim: d.aim || '', description: d.desc || '', planned_dual_minutes: +d.dual || null, planned_solo_minutes: d.kind === 'solo' ? (+d.solo || null) : null };
        if (!vm.hire) { body.code = String(d.code || '').trim(); body.kind = d.kind; body.phase = phase; body.ref = d.ref || ''; }
        vm.busy = true;
        var wasKind = vm.orig.kind, calls = [McCrsData.lessonPut(vm.club, vm.lid, body)], fsMove = !vm.hire ? firstSoloAfter(d.kind) : { moved: false };
        if (vm.hire && d.resets !== vm.orig.resets) {
            calls.push(McCrsData.hirerSettings(vm.club, { break_lesson_id: d.resets === 'recent' ? vm.lid : (vm.isBreak ? null : +vm.hset.break_lesson_id || null) }));
        }
        $q.all(calls).then(function (rs) {
            vm.busy = false;
            var bad = rs.filter(function (r) { return !r || r.success === false; })[0];
            if (bad) {
                if (bad.field) { vm.lerr = { field: bad.field === 'planned_dual_minutes' ? 'dual' : bad.field === 'planned_solo_minutes' ? 'solo' : bad.field, msg: K.err(bad) }; ToastService.handledInline(); return; }
                K.failed(bad); return;
            }
            if (fsMove.moved && wasKind !== d.kind) {
                ToastService.success(fsMove.to ? 'Saved. The requirements before the first solo now start at ' + (fsMove.to.code || 'lesson ' + fsMove.n) + '.' : 'Saved. ' + vm.course.short + ' has no solo lesson now: the requirements before the first solo wait for one.', '');
            } else {
                ToastService.success(vm.hire ? 'Check saved' : wasKind !== 'solo' && d.kind === 'solo' ? 'Saved. ' + (d.code || d.title) + ' is now a solo lesson: its bookings turn to the solo colour.' : 'Lesson saved', '');
            }
            vm.ld = null;
            load(true).then(function () { resetDraft(); if (vm.hire) { loadHire(); } });
        });
    };
    vm.delLesson = function () {
        if (vm.ask !== 'lesdel') { vm.ask = 'lesdel'; return; }
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.lessonDel(vm.club, vm.lid).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not deleted'); return; }
            ToastService.success(vm.l.name + ' deleted.', vm.imp && vm.imp.students_with_records ? K.plural(vm.imp.students_with_records, vm.w.student) + ' keep their records on it.' : '');
            vm.back();
        });
    };

    /* ── the lists of this lesson: objectives, brief points (three parts), threats and errors ── */
    function res(d) { return d && d.success !== false ? { ok: true } : { ok: false, field: d && d.field, message: K.err(d) }; }
    function after(p) { return p.then(function (d) { var r = res(d); if (r.ok) { load(true); } else { ToastService.handledInline(); } return r; }); }
    function orderOf(rows) { return rows.map(function (r, i) { return { id: r.id, organise: i }; }); }
    function moved(fn, rows) { return function () { return fn(orderOf(rows())).then(function (d) { var r = res(d); if (!r.ok) { K.failed(d, 'The order was not saved'); } return r; }); }; }
    var BT = { pre: 'preflight', air: 'airex', deb: 'debrief' };
    function buildLists() {
        var l = vm.l, b = l.brief || {}, w = b.written || {};
        vm.itemRows = (l.objectives_list || []).map(function (x) { return { id: x.id, t: x.title, c: x.description || '' }; });
        vm.bul = {};
        Object.keys(BT).forEach(function (k) { vm.bul[k] = (w[BT[k]] || []).map(function (x) { return { id: x.id, t: x.title, h: x.heading ? 1 : 0 }; }); });
        vm.temRows = (b.threats || []).map(function (x) { return { id: x.id, t: x.threat, c: x.consequence, m: x.mitigation }; });
        vm.files = (b.documents || []).slice();
        vm.mode = b.mode_shown || 'written';
        var catList = K.CATS.map(function (c) { return { v: c, t: c }; });
        vm.L = {
            items: { key: 'items-' + vm.lid, noun: 'objective', add: 'Add an objective', sortable: true, blank: { t: '', c: K.CATS[0] },
                cols: [{ k: 't', label: 'Objective', w: '1.6fr', req: 1, ph: 'Standard stall recovery', max: 1000 }, { k: 'c', label: 'Kind', w: '1fr', type: 'pick', noun: 'kind', icon: 'fa-list', list: catList, noneRow: 'No kind', free: true }],
                gone: function () { return l.records ? 'Grades already given for it stay on students’ records but stop counting towards their progress.' : ''; },
                empty: l.kind === 'ground' ? 'Nothing to grade: the instructor files this lesson with remarks only. That is fine for ground school.' : '<b>Nothing to grade yet.</b> Without an objective the instructor can only write remarks, and the lesson adds nothing to “objectives competent”.',
                save: function (x, row) {
                    var body = { lesson_id: vm.lid, title: x.t, description: x.c || '' };
                    if (row) { body.id = row.id; return after(McCrsData.itemPut(body)); }
                    body.organise = vm.itemRows.length; return after(McCrsData.itemAdd(body));
                },
                del: function (row) { return after(McCrsData.itemDel(row.id)); },
                move: moved(McCrsData.itemOrder, function () { return vm.itemRows; }) },
            tem: { key: 'tem-' + vm.lid, noun: 'threat', add: 'Add a threat or error', sortable: true, blank: { t: '', c: '', m: '' },
                cols: [{ k: 't', label: 'Threat or error', w: '1fr', req: 1, ph: 'Other traffic in the circuit', max: 1000 }, { k: 'c', label: 'Consequence', w: '1fr', ph: 'Loss of separation', max: 1000 }, { k: 'm', label: 'Mitigation', w: '1.3fr', ph: 'Lookout before every turn', max: 1000 }],
                empty: 'No threats written for this ' + (vm.hire ? 'check' : 'lesson') + '.',
                save: function (x, row) {
                    var body = { lesson_id: vm.lid, threat: x.t, consequence: x.c || '', mitigation: x.m || '' };
                    if (row) { body.id = row.id; return after(McCrsData.temPut(body)); }
                    body.organise = vm.temRows.length; return after(McCrsData.temAdd(body));
                },
                del: function (row) { return after(McCrsData.temDel(row.id)); },
                move: moved(McCrsData.temOrder, function () { return vm.temRows; }) }
        };
        Object.keys(BT).forEach(function (k) {
            vm.L[k] = { key: k + '-' + vm.lid, noun: 'point', add: 'Add a point', sortable: true, blank: { t: '', h: 0 }, cls: function (r) { return r.h ? 'crs-el__r--h' : ''; },
                cols: [{ k: 't', label: 'Point', w: '1.7fr', req: 1, ph: k === 'pre' ? 'Weather, NOTAMs and airspace' : k === 'air' ? 'Demonstration of the standard stall recovery' : 'Height lost in each recovery', max: 1000 },
                    { k: 'h', label: 'Heading', w: '120px', type: 'check', on: 'A heading' }],
                empty: 'No points yet. The instructor’s brief and the student’s lesson page leave this part out.',
                save: function (x, row) {
                    var body = { lesson_id: vm.lid, title: x.t, bullet_format: x.h ? '1' : '0', bullet_type: BT[k] };
                    if (row) { body.id = row.id; return after(McCrsData.bulletPut(body)); }
                    body.organise = vm.bul[k].length; return after(McCrsData.bulletAdd(body));
                },
                del: function (row) { return after(McCrsData.bulletDel(row.id)); },
                move: moved(McCrsData.bulletOrder, function () { return vm.bul[k]; }) };
        });
    }
    vm.gradeHint = function (g, i, all) {
        if (g.not_covered) { return 'Not covered on that flight: it doesn’t count either way'; }
        var first = all[0] && all[0].not_covered ? 1 : 0;
        return i === all.length - 1 ? 'Meets the standard: counts as “competent”' : i === first ? 'Teach it again' : 'Practise it again: counts as “still to revise”';
    };

    /* ── The brief: written here, or an uploaded document (one or the other; the other is kept, not shown) ── */
    vm.parts = function () {
        return M('parts', [['pre', 'Pre-flight', vm.bul.pre.length, 'On the ground, before walking out'], ['air', 'Air exercise', vm.bul.air.length, 'What is flown, in order'],
            ['deb', 'Debrief points', vm.bul.deb.length, 'What to talk through after landing'], ['tem', 'Threats and errors', vm.temRows.length, 'What could go wrong, and how it is stopped']]);
    };
    vm.part = function () { return vm.parts().filter(function (p) { return p[0] === vm.bt; })[0]; };
    vm.nWritten = function () { return vm.bul.pre.length + vm.bul.air.length + vm.bul.deb.length + vm.temRows.length; };
    vm.setMode = function (m) {
        if (vm.mode === m || vm.busy) { return; }
        var was = vm.mode;
        vm.mode = m;
        McCrsData.lessonPut(vm.club, vm.lid, { brief_mode: m }).then(function (d) {
            if (!d || d.success === false) { vm.mode = was; K.failed(d); return; }
            ToastService.success(m === 'document' ? 'The brief is now the uploaded document.' + (vm.nWritten() ? ' The written points are kept, not shown.' : '') : 'The brief is now written here.' + (vm.files.length ? ' The files are kept, not shown.' : ''), '');
            load(true);
        });
    };
    vm.fileSub = function (f) { return (f.type === 'pdf' ? 'PDF' + (f.pages ? ' · pages ' + String(f.pages).replace(/[\[\]"]/g, '').replace(/,/g, ', ') : '') : 'Picture') + (f.size ? ' · ' + K.sizeOf(f.size) : ''); };
    vm.fileView = function (f) {
        var view = { url: null, kind: f.type === 'pdf' ? 'pdf' : 'image', title: f.name, sub: vm.l.name };
        var h = TaDocFull.open({ count: 1, at: function () { return view; } });
        McCrsData.fileGet(f.id).then(function (d) {
            if (!d || d.success === false) { h.close(); K.failed(d, 'The file could not be opened'); return; }
            view.url = f.type === 'pdf' ? (K.b64Url(d.file, d.mime_type || 'application/pdf') || d.data_uri) : (d.data_uri || K.b64Url(d.file, d.mime_type));
        });
    };
    vm.fileAsk = function (f) { vm.ask = vm.ask === 'file:' + f.id ? null : 'file:' + f.id; };
    vm.fileDel = function (f) {
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.fileDel(f.id).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not removed'); return; }
            vm.ask = null; ToastService.success('Removed from the brief', ''); load(true);
        });
    };
    vm.fileMove = function (from, to) {
        var F = vm.files;
        if (to < 0 || to >= F.length || from === to) { return; }
        F.splice(to, 0, F.splice(from, 1)[0]);
        McCrsData.fileOrder(F.map(function (f, i) { return { id: f.id, organise: i }; })).then(function (d) { if (!d || d.success === false) { K.failed(d, 'The order was not saved'); load(true); } });
    };
    /* Add a file to the brief (a picture, or one or two pages of a PDF, chosen from thumbnails) / Replace one in its place */
    var MAX = 20 * 1048576;
    vm.fileDlg = function (replace) { vm.dlg = { k: 'file', replace: replace || null }; vm.x = { file: null, pdf: false, pages: [], thumbs: [], err: '', loading: false }; };
    vm.closeDlg = function () { if (vm.busy) { return; } vm.dlg = null; if (vm.sl.dlg) { vm.slClose(); } if (vm.rec) { vm.recClose(); } };
    vm.pickFile = function () { var el = $window.document.getElementById('crs-brief-file'); if (el) { el.value = ''; el.click(); } };
    vm.fileChosen = function (files) {
        var f = files && files[0];
        if (!f) { return; }
        var x = vm.x, ok = { 'image/png': 1, 'image/jpeg': 1, 'image/jpg': 1, 'application/pdf': 1 };
        if (!ok[f.type]) { x.err = 'A PNG, JPG or PDF, please.'; return; }
        if (f.size > MAX) { x.err = 'That file is over 20 MB.'; return; }
        x.err = ''; x.file = f; x.pdf = f.type === 'application/pdf'; x.pages = []; x.thumbs = [];
        if (!x.pdf) { return; }
        if (typeof $window.pdfjsLib === 'undefined') { x.err = 'The PDF reader did not load. Refresh the page and try again.'; return; }
        x.loading = true;
        var reader = new FileReader();
        reader.onload = function (e) {
            $window.pdfjsLib.getDocument({ data: new Uint8Array(e.target.result) }).promise.then(function (pdf) {
                var n = Math.min(pdf.numPages, 30), jobs = [];
                for (var p = 1; p <= n; p++) { jobs.push(thumb(pdf, p)); }
                return $q.all(jobs).then(function (t) { x.thumbs = t; x.total = pdf.numPages; x.loading = false; });
            }).catch(function () { $scope.$applyAsync(function () { x.loading = false; x.err = 'That PDF could not be read.'; }); });
        };
        reader.readAsArrayBuffer(f);
    };
    function thumb(pdf, n) {
        return $q.when(pdf.getPage(n).then(function (page) {
            var vp = page.getViewport({ scale: 0.4 }), c = $window.document.createElement('canvas');
            c.width = vp.width; c.height = vp.height;
            return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () { return { n: n, src: c.toDataURL('image/png') }; });
        }));
    }
    vm.togglePage = function (n) {
        var p = vm.x.pages, i = p.indexOf(n);
        if (i > -1) { p.splice(i, 1); } else { if (p.length === 2) { p.shift(); } p.push(n); p.sort(function (a, b) { return a - b; }); }
    };
    vm.pagesHint = function () { var p = vm.x.pages; return p.length ? 'Only ' + (p.length === 1 ? 'page ' + p[0] : 'pages ' + p.join(' and ')) + ' will be kept.' : 'Choose the page that belongs in the brief. The rest of the PDF is not kept.'; };
    vm.addFile = function () {
        var x = vm.x, rep = vm.dlg.replace;
        if (!x.file || (x.pdf && !x.pages.length) || vm.busy) { return; }
        var fd = new FormData();
        fd.append('file', x.file); fd.append('lesson_id', vm.lid); fd.append('file_type', x.pdf ? 'pdf' : 'image');
        if (x.pdf) { fd.append('pdf_pages', JSON.stringify(x.pages)); }
        vm.busy = true;
        McCrsData.fileUpload(fd).then(function (d) {
            if (!d || d.success === false) { vm.busy = false; K.failed(d, 'Not added'); return; }
            if (!rep) { vm.busy = false; vm.dlg = null; ToastService.success('Added to the brief', ''); load(true); return; }
            /* Replace = the new file in the old one's place (v1 added a second one) */
            var at = vm.files.indexOf(rep), newId = +(d.id || (d.item && d.item.id) || 0);
            McCrsData.fileDel(rep.id).then(function () {
                return load(true);
            }).then(function () {
                vm.busy = false; vm.dlg = null;
                if (newId && at > -1) {
                    var F = vm.files, i = -1; F.forEach(function (f, k) { if (f.id === newId) { i = k; } });
                    if (i > -1 && i !== at) { vm.fileMove(i, Math.min(at, F.length - 1)); }
                }
                ToastService.success('Replaced: same position in the brief', '');
            });
        });
    };

    /* ── a check's Records ── */
    function loadRecs(offset) {
        vm.recs = vm.recs && offset ? vm.recs : { loading: true, rows: [], total: 0 };
        McCrsData.lessonRecords(vm.club, vm.lid, offset).then(function (d) {
            vm.recs.loading = false;
            if (!d || d.success === false) { vm.recs.err = K.err(d, 'The records could not be read.'); return; }
            vm.recs.total = d.total; vm.recs.rows = (offset ? vm.recs.rows : []).concat(d.records || []);
        });
    }
    vm.moreRecs = function () { loadRecs(vm.recs.rows.length); };
    vm.recLine = function (r) {
        var g = (r.grades || []).filter(function (x) { return !x.not_covered; }).map(function (x) { return x.n + ' ' + String(x.grade).toLowerCase(); }).join(', ');
        return 'With ' + (r.instructor.name || 'an instructor') + (r.type || r.registration ? ' in a ' + (r.type || r.registration) : '') + (g ? ' · ' + g : '') + (r.answers && r.answers.of ? ' · questionnaire ' + r.answers.score + ' of ' + r.answers.of : '');
    };
    vm.firstQ = function () { return (vm.l.before || []).filter(function (r) { return r.kind === 'q'; })[0] || null; };
    vm.openQ = function (r) { $state.go('dashboard.v2.mc_questionnaire', { questionnaire_id: r.id }); };

    function onKey(e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && (vm.dlg || vm.sl.dlg || vm.rec) && !$window.document.querySelector('.ta-combo--open') && !$window.document.querySelector('.ta-docfull')) { $scope.$evalAsync(vm.closeDlg); }
    }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $document[0].removeEventListener('keydown', onKey); });
}

/* ═════════════ A QUESTIONNAIRE: its questions and how it behaves (course-content.js vQuiz) ═════════════ */
app.controller('McCrsQuizController', McCrsQuizController);
McCrsQuizController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$document', '$window', '$q', 'McCrsData', 'McCrsKit', 'McCrsSlots', 'McClub', 'ToastService'];
function McCrsQuizController($scope, $rootScope, $state, $stateParams, $document, $window, $q, McCrsData, McCrsKit, McCrsSlots, McClub, ToastService) {
    var vm = this, K = McCrsKit;
    vm.K = K;
    vm.club = McClub.id('admin');
    vm.qid = +$stateParams.questionnaire_id || 0;
    vm.loading = true; vm.err = null; vm.busy = false; vm.qe = null; vm.ask = null; vm.dlg = null; vm.x = {};
    vm.minsList = K.pickList([[0, 'No guide'], [10, 'About 10 minutes'], [15, 'About 15 minutes'], [20, 'About 20 minutes'], [30, 'About 30 minutes'], [45, 'About 45 minutes'], [60, 'About an hour']]);
    vm.passList = K.pickList([[0, 'No pass mark'], [50, '50%'], [60, '60%'], [70, '70%'], [75, '75%'], [80, '80%'], [90, '90%'], [100, '100%']]);
    McCrsSlots.mount(vm, $scope, { club: vm.club, courseId: function () { return 0; }, reload: function () { load(true); } });
    /* where Back goes: the page it was opened from (kept for a refresh), else the first place it is used, else Courses */
    var KEY = 'crs_qfrom_' + vm.qid, prev = $rootScope.previousState;
    if (prev && /^dashboard\.v2\.mc_(course|lesson|courses)$/.test(prev.name)) { try { $window.sessionStorage.setItem(KEY, JSON.stringify(prev)); } catch (e) { /* private window */ } }
    load();

    function load(quiet) {
        if (!quiet) { vm.loading = true; }
        return McCrsData.questionnaire(vm.club, vm.qid).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = d || {}; return; }
            vm.err = null;
            vm.q = d.questionnaire; vm.qs = d.questions || []; vm.passReady = !!d.pass_mark_ready;
            vm.set = { title: vm.q.title, desc: vm.q.description, mins: String(vm.q.time_limit || 0), pass: String(vm.q.pass_mark || 0) };
            vm.from = from();
            if (!quiet && $state.current.data && $state.current.data.crsOpen === 'subs') { vm.answers(); }
            if (!quiet && $stateParams.open === 'subs') { vm.answers(); $state.go('.', { open: null }, { notify: false, location: 'replace' }); }
        });
    }
    vm.load = function () { load(); };
    function from() {
        var f = null;
        try { f = JSON.parse($window.sessionStorage.getItem(KEY) || 'null'); } catch (e) { f = null; }
        if (f && f.name) {
            var label = f.name === 'dashboard.v2.mc_lesson' ? 'The lesson' : f.name === 'dashboard.v2.mc_course' ? 'The course · Before and after' : f.params && f.params.tab === 'solo_hirers' ? 'Solo hirers' : 'Courses';
            var u = (vm.q.used_in || []).filter(function (x) { return (f.params.lesson_id && +f.params.lesson_id === x.lesson_id) || (!f.params.lesson_id && +f.params.course_id === x.course_id && !x.lesson_id); })[0];
            if (u) { label = u.lesson_id ? u.lesson_name : u.course_short + ' · Before and after'; }
            return { name: f.name, params: f.name === 'dashboard.v2.mc_course' ? angular.extend({}, f.params, { tab: 'before' }) : f.params, label: label };
        }
        var first = (vm.q.used_in || [])[0];
        if (first) {
            return first.lesson_id ? { name: 'dashboard.v2.mc_lesson', params: { course_id: first.course_id, lesson_id: first.lesson_id, tab: 'around' }, label: first.lesson_name }
                : { name: 'dashboard.v2.mc_course', params: { course_id: first.course_id, tab: 'before' }, label: first.course_short + ' · Before and after' };
        }
        return { name: 'dashboard.v2.mc_courses', params: {}, label: 'Courses' };
    }
    vm.back = function () { $state.go(vm.from.name, vm.from.params); };
    vm.goUsed = function (u) {
        if (u.lesson_id) { $state.go('dashboard.v2.mc_lesson', { course_id: u.course_id, lesson_id: u.lesson_id, tab: 'around' }); } else { $state.go('dashboard.v2.mc_course', { course_id: u.course_id, tab: 'before' }); }
    };
    vm.state = function () { return vm.q && vm.q.published ? ['good', 'Published', 'fa-eye'] : ['warn', 'Draft', 'fa-eye-slash']; };
    vm.points = function () { var t = 0; (vm.qs || []).forEach(function (x) { t += +x.points || 0; }); return Math.round(t * 10) / 10; };

    /* ── How it behaves: each change saves as it is made ── */
    function put(body, toast) {
        return McCrsData.qPut(vm.club, vm.qid, body).then(function (d) {
            if (d && d.error === 'NO_QUESTIONS') { ToastService.handledInline(); ToastService.warning('Add a question before publishing it', ''); load(true); return; }
            if (!d || d.success === false) { K.failed(d); load(true); return; }
            if (d.questionnaire) { vm.q = d.questionnaire; vm.qs = d.questions || vm.qs; }
            if (toast) { ToastService.success(toast, ''); }
        });
    }
    vm.saveTitle = function () { var t = String(vm.set.title || '').trim(); if (!t) { vm.set.title = vm.q.title; return; } if (t !== vm.q.title) { put({ title: t }, 'Saved'); } };
    vm.saveDesc = function () { if ((vm.set.desc || '') !== (vm.q.description || '')) { put({ description: vm.set.desc || '' }, 'Saved'); } };
    vm.saveMins = function (v) { put({ time_limit_minutes: +v ? +v : '' }, 'Saved'); };
    vm.savePass = function (v) { put({ pass_mark_percent: +v ? +v : '' }, 'Saved'); };
    vm.flip = function (k) {
        var body = {};
        if (k === 'instant') { body.instant_mc_score = vm.q.instant ? 1 : 0; }
        if (k === 'key') { body.show_correct_answers = vm.q.show_answers ? 1 : 0; }
        if (k === 'pub') { body.is_published = vm.q.published ? 1 : 0; }
        put(body, k === 'pub' ? (vm.q.published ? 'Published: students can take it' : 'Now a draft: hidden from students') : 'Saved');
    };

    /* ── the questions ── */
    vm.qNew = function (type) { vm.ask = null; vm.qe = { i: -1, d: type === 'mc' ? { type: 'mc', prompt: '', points: 1, required: 1, multi: 0, o: [['', 1], ['', 0]], help: '', link: '' } : { type: 'text', prompt: '', points: 1, required: 1, help: '', link: '', model: '' }, err: null }; };
    vm.qEdit = function (i) {
        var x = vm.qs[i];
        vm.ask = null;
        vm.qe = { i: i, id: x.id, d: { type: x.type, prompt: x.prompt, points: +x.points || 0, required: x.required ? 1 : 0, multi: x.multi ? 1 : 0, help: x.help || '', link: x.link || '', model: x.model_answer || '',
            o: (x.options || []).map(function (o) { return [o.label, o.correct ? 1 : 0]; }) }, err: null };
        if (x.type === 'mc' && vm.qe.d.o.length < 2) { while (vm.qe.d.o.length < 2) { vm.qe.d.o.push(['', 0]); } }
    };
    vm.qCancel = function () { vm.qe = null; };
    vm.qOk = function (k) { var d = vm.qe.d; if (d.multi) { d.o[k][1] = d.o[k][1] ? 0 : 1; } else { d.o.forEach(function (o, i) { o[1] = i === k ? 1 : 0; }); } };
    vm.qMulti = function () { var d = vm.qe.d; if (!d.multi) { var seen = false; d.o.forEach(function (o) { if (o[1] && seen) { o[1] = 0; } if (o[1]) { seen = true; } }); } };
    vm.qPts = function (n) { var d = vm.qe.d; d.points = Math.max(0, (+d.points || 0) + n); };
    vm.qSave = function () {
        var e = vm.qe, d = e.d;
        if (vm.busy) { return; }
        if (!String(d.prompt || '').trim()) { e.err = 'p'; return; }
        if (d.type === 'mc' && (d.o.filter(function (o) { return String(o[0]).trim(); }).length < 2 || d.o.some(function (o) { return !String(o[0]).trim(); }) || !d.o.some(function (o) { return o[1]; }))) { e.err = 'o'; return; }
        var opts = d.type === 'mc' ? d.o.map(function (o) { return { label: String(o[0]).trim(), is_correct: o[1] ? 1 : 0 }; }) : null;
        var body = { prompt: d.prompt.trim(), help_text: d.help || '', external_url: d.link || '', points: +d.points || 0, required: d.required ? 1 : 0 };
        if (d.type === 'mc') { body.multi_select = d.multi ? 1 : 0; }
        if (d.type !== 'mc') { body.model_answer = String(d.model || '').trim(); }   // 28 Nov 2026 (qreview): staff only, never sent to a student
        vm.busy = true;
        var p;
        if (e.i < 0) {
            body.type = d.type === 'mc' ? 'multiple_choice' : 'free_text';
            if (opts) { body.options = opts; }
            p = McCrsData.questionAdd(vm.qid, body);
        } else {
            p = McCrsData.questionPut(e.id, body).then(function (r) { return r && r.success !== false && opts ? McCrsData.questionOptions(e.id, opts) : r; });
        }
        p.then(function (r) {
            vm.busy = false;
            if (!r || r.success === false) { e.err = '_'; e.msg = K.err(r); ToastService.handledInline(); return; }
            vm.qe = null;
            ToastService.success(e.i < 0 ? 'Question added' : 'Question saved', '');
            load(true);
        });
    };
    vm.qDel = function (i) {
        if (vm.ask !== 'q:' + i) { vm.ask = 'q:' + i; vm.qe = null; return; }
        McCrsData.questionDel(vm.qs[i].id).then(function (d) {
            if (!d || d.success === false) { K.failed(d, 'Not deleted'); return; }
            vm.ask = null; ToastService.success('Question deleted', ''); load(true);
        });
    };
    vm.qDup = function (i) {
        McCrsData.qCopy(vm.club, vm.qs[i].id).then(function (d) {
            if (!d || d.success === false) { K.failed(d, 'Not copied'); return; }
            ToastService.success('Copied as question ' + (i + 2), ''); load(true);
        });
    };
    vm.qMove = function (from, to) {
        var Q = vm.qs;
        if (to < 0 || to >= Q.length || from === to) { return; }
        Q.splice(to, 0, Q.splice(from, 1)[0]);
        McCrsData.qOrder(vm.club, vm.qid, Q.map(function (x) { return x.id; })).then(function (d) { if (!d || d.success === false) { K.failed(d, 'The order was not saved'); load(true); } });
    };
    vm.qDelQuiz = function () {
        if (vm.ask !== 'quiz') { vm.ask = 'quiz'; return; }
        McCrsData.qDel(vm.club, vm.qid).then(function (d) {
            if (!d || d.success === false) { K.failed(d, 'Not deleted'); vm.ask = null; return; }
            ToastService.success('Questionnaire deleted', '');
            $state.go('dashboard.v2.mc_courses');
        });
    };
    /* See it as a student / the answers so far */
    vm.preview = function () { vm.dlg = { k: 'prev' }; vm.x = { i: 0 }; };
    vm.prevQ = function () { return vm.qs[vm.x.i] || {}; };
    vm.closeDlg = function () { vm.dlg = null; if (vm.sl.dlg) { vm.slClose(); } };
    vm.answers = function () { vm.slDlg('subs', null, { id: vm.qid, title: vm.q.title, kind: 'q' }); };

    function onKey(e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && (vm.dlg || vm.sl.dlg) && !$window.document.querySelector('.ta-combo--open')) { $scope.$evalAsync(vm.closeDlg); }
    }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $document[0].removeEventListener('keydown', onKey); });
}
