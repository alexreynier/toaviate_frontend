/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 · Courses · "Before the first solo" (prefix crs-ps) · 28 Nov 2026 build · OWNER: package solo.
   Contract: mockups/v2-build/b28/CONTRACT.md §2.2, §5.1. Design: mockups/manage-club/courses.html (course-presolo.js, approved
   27 Nov; course-presolo-notes.js; course-lessons.js), the words exactly. Report: mockups/v2-build/b28/solo-fe.md.

   McCrsPs.mount(vm, $scope, o) → vm.ps: ONE list of requirements before a solo, the same drawing and dialogs on three owners
     scope 'course'  a course's own list (Requirements tab: the card replaces the built solo group)
           'lesson'  a later solo lesson's own extras (the lesson page's rail card "Before this solo")
           'tpl'     a ToAviate template's list (the Course library, ToAviate staff only)
     o = { scope, club(), cid(), lid(), tid(), short(), clubTitle(), changed(what) }
     Reads: course / lesson = GET manage_club/v2/courses/{club}/courses/{id}/requirements (groups.solo, lessons[].rows, choices,
     summary, usual); tpl = GET default_courses/{id}/presolo. Writes as solo-be.md: add / change / remove (archived 24 h) / put
     back / order (Done) / preview (what this changes, nothing written) / the usual ones. Every name that reaches <mc-delta> /
     <mc-effects> (they bind html) is escaped first.
   McCrsLibraryController — the Course library page (dashboard.v2.mc_course_library, ToAviate staff; library.html).
   Views: _c_presolo.html (the card, for the three owners), _c_presolo_dialogs.html (add / change, remove, the usual ones),
   library.html. Styles: css/v2/mc-courses.css section "28 Nov 2026: before the first solo".
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_course_library', {
        url: '/manage_club/course_library?course',
        templateUrl: 'views/v2/mc_courses/library.html',
        controller: 'McCrsLibraryController',
        controllerAs: 'vm',
        reloadOnSearch: false,
        // ToAviate staff only (CONTRACT §6): the guard lets only staff through mcArea 'staff' (as the pieces page)
        data: { mcArea: 'staff' }
    });
    // v2-only: with the switch off it falls back to the classic library (not mapped: import / export / new / delete stay there)
    DesignRoutesProvider.classic('dashboard.v2.mc_course_library', 'dashboard.super_admin.default_courses');
}]);

app.factory('McCrsPs', McCrsPs);
McCrsPs.$inject = ['$q', '$timeout', '$http', 'McCrsData', 'McCrsKit', 'McFmt', 'ToastService'];
function McCrsPs($q, $timeout, $http, McCrsData, McCrsKit, McFmt, ToastService) {
    var K = McCrsKit;
    /* what a requirement before a solo can be: [label, icon, how it ticks] (course-presolo.js KIND; the server's kind keys) */
    var KIND = {
        medical: ['A medical', 'fa-heartbeat', 'Ticks itself from the student’s medical: in date on the day of the flight, and of a class you accept'],
        exam: ['A written exam', 'fa-graduation-cap', 'Ticks itself when an admin enters a pass on the student, at the exam’s own pass mark'],
        questionnaire: ['A questionnaire', 'fa-clipboard-list', 'Ticks itself when an instructor marks the student’s attempt Passed on the review'],
        signoff: ['An instructor’s sign-off', 'fa-signature', 'You name it; an instructor signs it off for each student, in Student records'],
        age: ['A minimum age', 'fa-birthday-cake', 'Ticks itself from the date of birth, on the day of the flight'],
        licence: ['A licence or rating', 'fa-id-card', 'Ticks itself from the licences the club has checked'],
        hours: ['Flying hours', 'fa-hourglass-half', 'Ticks itself from the student’s logbook in ToAviate'],
        skill_test: ['A skill test', 'fa-clipboard-check', 'Met only by a Pass, or by passing the sections still to pass after a partial pass. The examiner or an admin records the result: it never ticks itself']
    };
    var KORDER = ['medical', 'exam', 'questionnaire', 'signoff', 'age', 'licence', 'hours', 'skill_test'];
    /* the certificate classes as words (the server's choices.classes carry `word`: Class 1 is two rows there) */
    var CLASSES = ['Class 1', 'Class 2', 'Class 3', 'LAPL medical', 'Pilot medical declaration'];
    var USUAL_CLASSES = ['Class 1', 'Class 2', 'LAPL medical'];
    var SINCE = [['any', 'All their flying', ''], ['licence', 'Only since their licence was issued', ''], ['course', 'Since they started this course', 'From the day they were enrolled on it']];
    var SINCE_LIST = SINCE.map(function (z) { return { v: z[0], t: z[1], s: z[2] }; });
    var SEEN = 'Instructors see this list, missing first, on the questionnaire review, the brief and the book-out.';
    function esc(t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function plural(n, w, ws) { return McFmt.plural(n, w, ws); }
    function list2(a) { return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    function orList(a) { return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1]; }
    function hrs(n) { var s = String(Math.round((parseFloat(n) || 0) * 10) / 10); return s; }
    function lc(s) { s = String(s || ''); return /^(Air Law|Navigation|Meteorology|Human|Principles|Operational|Flight|Aircraft|Communications)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
    /* names in a sentence: up to three, else "A, B and N more" */
    function names(arr) { var n = arr.map(function (s) { return s.name; }); return n.length <= 3 ? list2(n) : n.slice(0, 2).join(', ') + ' and ' + (n.length - 2) + ' more'; }
    /* "Of what": the kinds of flying, then this course's flight tags */
    function ofList(tags, short) {
        return K.HRS.map(function (h) { return { v: h[0], t: K.cap1(h[1]), grp: 'Kinds of flying', ic: 'fa-clock' }; })
            .concat((tags || []).filter(function (t) { return String(t.title || '').trim(); }).map(function (t) { return { v: 'tag:' + t.id, t: '“' + t.title + '” tag', s: 'Hours the instructor tags in the debrief', q: 'tagged tag ' + t.title, grp: 'This course’s flight tags', ic: 'fa-tag' }; }));
    }
    function ofWords(of, tags) {
        if (String(of || '').indexOf('tag:') === 0) { var id = String(of).slice(4), t = (tags || []).filter(function (z) { return String(z.id) === id; })[0]; return 'tagged “' + (t ? t.title : '') + '”'; }
        var h = K.HRS.filter(function (z) { return z[0] === of; })[0]; return h ? h[1] : 'total time';
    }
    function sinceWords(since, short) { return since === 'licence' ? (short ? ' since the licence' : ', since their licence was issued') : since === 'course' ? (short ? ' since starting the course' : ', since they started this course') : ''; }
    /* the words of the "Which test" picker (course-skilltest.js fields()) */
    function testRows(tests, counts) {
        return (tests || []).map(function (t) {
            var n = counts ? +counts[t.key] || 0 : null;
            return { v: t.key, t: t.title, ic: 'fa-clipboard-check',
                s: (t.check ? 'Report: form number to confirm' : t.prepared && t.code ? 'Report ' + t.code : 'No report form in ToAviate yet') + (n === null ? '' : ' · ' + (n ? plural(n, 'examiner') + ' at the club' : 'nobody examines it at the club yet')) };
        });
    }
    var api = { KIND: KIND, KORDER: KORDER, CLASSES: CLASSES, SINCE: SINCE, SINCE_LIST: SINCE_LIST, ofList: ofList, ofWords: ofWords, sinceWords: sinceWords, testRows: testRows, esc: esc, mount: mount };
    return api;

    function mount(vm, $scope, o) {
        var P = vm.ps = { scope: o.scope, r: null, err: null, rows: [], all: [], fs: null, lesson: null, sort: false, moved: false, gone: null, flash: null, nflash: false,
            dlg: null, x: null, pv: null, pvBusy: false, delta: [], fx: [], same: false, busy: false, u: null, counts: null };
        var flashT = null, pvT = null, pvSeq = 0, M = K.memo();
        P.KIND = KIND; P.SINCE_LIST = SINCE_LIST;
        function club() { return o.club ? +o.club() || 0 : 0; }
        function cid() { return o.cid ? +o.cid() || 0 : 0; }
        function lid() { return o.lid ? +o.lid() || 0 : 0; }
        function tid() { return o.tid ? +o.tid() || 0 : 0; }
        function short() { return P.scope === 'tpl' ? (P.r && P.r.course ? P.r.course.short : '') : (o.short ? o.short() : '') || 'the course'; }
        function lname() { return P.lesson ? P.lesson.name : ''; }
        function lcode() { return P.lesson ? (P.lesson.code || 'this lesson') : 'this lesson'; }
        $scope.$on('$destroy', function () { if (flashT) { $timeout.cancel(flashT); } if (pvT) { $timeout.cancel(pvT); } });

        /* ── the read ── */
        /* the course page reads the requirements once for the whole tab (its loadReqs hands the answer here: P.use) */
        P.use = function (d) { if (d && d.success !== false) { P.err = null; P.r = d; take(); } else if (d) { P.err = K.err(d, 'Before the first solo could not be read.'); } };
        P.load = function () {
            if (o.reload) { return $q.when(o.reload()); }
            var p = P.scope === 'tpl' ? $http.get('/api/v1/default_courses/' + tid() + '/presolo').then(function (res) { return res.data; }, function (res) { return (res && res.data) || { success: false, message: 'The course could not be read.' }; })
                : McCrsData.requirements(club(), cid());
            return p.then(function (d) {
                if (!d || d.success === false) { P.err = K.err(d, 'Before the first solo could not be read.'); return d; }
                P.err = null; P.r = d; take(); return d;
            });
        };
        function take() {
            var d = P.r;
            P.fs = d.first_solo || null;
            if (P.scope === 'tpl') { P.rows = (d.requirements || []).slice(); P.all = P.rows; }
            else {
                P.all = ((d.groups && d.groups.solo) || []).slice();
                if (P.scope === 'lesson') {
                    var L = (d.lessons || []).filter(function (z) { return +z.lesson_id === lid(); })[0] || null;
                    P.lesson = L; P.rows = L ? (L.rows || []).slice() : [];
                } else { P.rows = P.all; }
            }
            P.choices = d.choices || {};
            P.ofOpts = ofList(P.choices.tags, short());
            P.examOpts = null; P.qOpts = null;
        }
        P.ready = function () { return !!P.r; };
        P.can = function () { return P.scope === 'tpl' ? true : !!(P.r && P.r.can && P.r.can.manage); };

        /* ── words of the card ── */
        P.short = short;
        P.kindWord = function (k) { return (KIND[k] || KIND.signoff)[0]; };
        P.kindIc = function (k) { return (KIND[k] || KIND.signoff)[1]; };
        P.howWord = function (x) { return x.kind === 'signoff' ? 'Signed by an instructor' : x.kind === 'skill_test' ? 'Recorded by the examiner or an admin' : 'Ticks itself'; };
        P.howIc = function (x) { return x.kind === 'signoff' ? 'fa-signature' : x.kind === 'skill_test' ? 'fa-user-tie' : 'fa-magic'; };
        P.tplShort = function () { var s = P.r && P.r.summary; return s && s.template ? s.template.short : ''; };
        P.copiedOn = function (x) { var on = x.copied_from && x.copied_from.on ? x.copied_from.on : P.r && P.r.summary ? P.r.summary.copied_on : null; return on ? McFmt.date(on) : ''; };
        P.headSub = function () {
            if (P.scope === 'tpl') { return P.fs ? 'From ' + P.fs.name + ', the first solo lesson, on every copy' : 'This course has no solo lesson'; }
            if (P.scope === 'lesson') { return 'What this lesson asks on top of the course’s ' + plural(P.all.length, 'requirement'); }
            return P.fs ? 'From ' + P.fs.name + ', lesson ' + P.fs.n + ', the first solo lesson, and on every solo after it' : 'This course has no solo lesson';
        };
        /* the summary line (course scope, with rows) */
        P.sum = function () {
            var s = P.r && P.r.summary;
            if (!s || P.scope !== 'course' || !P.rows.length) { return M('sum', []); }
            var out = [];
            if (+s.from_template) { out.push({ ic: 'fa-book', n: s.from_template, t: ' came with ToAviate’s ' + (s.template ? s.template.short : 'course') + ' when the course was copied' + (s.copied_on ? ' on ' + McFmt.date(s.copied_on) : '') }); }
            if (+s.by_club) { out.push({ ic: 'fa-building', n: s.by_club, t: ' added by the club' }); }
            if (s.not_solo != null && +s.not_solo > 0) {
                out.push(+s.not_solo === 1
                    /* one student (Fable round 1, 29 Nov 2026): not "Of the 1 students not solo yet, 0 have everything" */
                    ? { ic: 'fa-user-graduate', pre: 'The ', n: 1, t: ' student not solo yet ' + (+s.ready ? 'has everything' : 'is still missing something') }
                    : { ic: 'fa-user-graduate', pre: 'Of the ', n: s.not_solo, t: ' students not solo yet, ', n2: s.ready || 0, t2: (+s.ready === 1 ? ' has' : ' have') + ' everything' });
            }
            return M('sum', out);
        };
        /* a row's "N of M students have it" (one student: "The 1 student has it / does not have it yet"; Fable round 1) */
        P.haveWords = function (x) {
            if (+x.of === 1) { return 'The 1 student ' + (+x.have ? 'has it' : 'does not have it yet'); }
            return x.have + ' of ' + x.of + ' students have it';
        };
        /* no solo lesson: a lesson with "solo" in its name? (the page passes its lessons) */
        P.waiting = function () { return (P.r && P.r.waiting) || []; };
        P.waitWords = function () { var w = P.waiting(); return plural(w.length, 'requirement') + ' set here ' + (w.length === 1 ? 'waits' : 'wait') + ' for a solo lesson: ' + list2(w.map(function (x) { return x.name; })) + '.'; };
        /* the fixed last row */
        P.authLine = function () {
            return (P.rows.length || P.scope === 'lesson' ? 'It opens only once everything above is met, whatever the club’s pilot-checks setting. ' : 'With nothing set above, this is the only step: the instructor’s own judgement. ')
                + 'It is the last step of the book-out, and only on a potential solo: “I authorise the student to fly solo today, if on the day I judge it right: the weather, the conditions, how they are flying and feeling.”';
        };
        P.footWords = function () {
            return P.scope === 'tpl' ? 'A change here reaches the clubs that copy it afterwards, never a copy already made.' : P.scope === 'lesson' ? 'For ' + lname() + ' only' : SEEN;
        };
        P.lline = function () {
            var all = P.all.map(function (x) { return lc(x.name); });
            return 'Looked at with the course’s own ' + (all.length ? '(' + list2(all) + ')' : '') + ' when the student is booked out solo on ' + lcode() + ' or a later lesson. Then the instructor authorises it, as every solo.';
        };
        P.lessonEmpty = function () {
            var n = P.all.length;
            return 'Nothing extra: the course’s ' + (n ? plural(n, 'requirement') + ' before the first solo ' + (n === 1 ? 'is' : 'are') : 'list before the first solo is') + ' enough for this lesson.';
        };

        /* ── glows once (a row just added, changed, moved or put back; the count pops) ── */
        function flash(id) {
            P.flash = id; P.nflash = true;
            if (flashT) { $timeout.cancel(flashT); }
            flashT = $timeout(function () { P.flash = null; P.nflash = false; }, 2100);
        }

        /* the keyboard to a control of this card once it is drawn (after a remove / put back the pressed button is gone) */
        function focusOn(sel) {
            $timeout(function () {
                var card = document.getElementById('crs-ps-' + P.scope), el = card && card.querySelector(sel);
                if (el && !el.disabled) { try { el.focus({ preventScroll: false }); } catch (e) { el.focus(); } }
            }, 0, false);
        }

        /* ── reorder: the handle (crs-sort) or the arrows; Done saves ── */
        P.toggleSort = function () {
            if (!P.sort) { P.sort = true; P.moved = false; P.gone = null; return; }
            if (!P.moved) { P.sort = false; return; }
            P.busy = true;
            var body = { ids: P.rows.map(function (x) { return x.id; }), moment: 'solo' };
            if (P.scope === 'lesson') { body.lesson_id = lid(); }
            var p = P.scope === 'tpl' ? $http.post('/api/v1/default_courses/' + tid() + '/requirements_order', body).then(function (r) { return r.data; }, function (r) { return r && r.data; })
                : McCrsData.reqOrder(club(), cid(), body);
            p.then(function (d) {
                P.busy = false;
                if (!d || d.success === false) { K.failed(d, 'The order was not saved'); P.load(); return; }
                P.sort = false; P.moved = false;
                ToastService.success(d.message || 'Order saved. Instructors see the list in this order, missing first.', '');
                P.load(); if (o.changed) { o.changed('order'); }
            });
        };
        P.move = function (from, to) {
            var L = P.rows;
            if (to < 0 || to >= L.length || from === to) { return; }
            L.splice(to, 0, L.splice(from, 1)[0]);
            P.moved = true; flash(L[to].id);
        };

        /* ── remove → put back ── */
        P.del = function (x) { P.gone = null; P.sort = false; P.x = { id: x.id, row: x }; P.dlg = 'psdel'; P.delta = removeDelta(x); P.fx = []; P.pv = null; preview('remove', x, null); };
        P.delGo = function () {
            var x = P.x && P.x.row;
            if (!x || P.busy) { return; }
            var i = P.rows.indexOf(x);
            P.busy = true;
            var p = P.scope === 'tpl' ? $http['delete']('/api/v1/default_courses/' + tid() + '/requirements/' + x.id).then(function (r) { return r.data; }, function (r) { return r && r.data; })
                : McCrsData.reqDel(club(), x.id, cid());
            p.then(function (d) {
                P.busy = false;
                if (!d || d.success === false) { K.failed(d, 'Not removed'); return; }
                P.dlg = null; P.x = null;
                P.gone = { row: x, i: i };
                focusOn('.crs-ps__undo .ta-link');   /* its trash button is gone with the row: the keyboard goes to "Put it back" */
                ToastService.success(x.name + ' removed. You can put it back.', '');
                P.load(); if (o.changed) { o.changed('remove'); }
            });
        };
        P.put = function () {
            var g = P.gone;
            if (!g || P.busy) { return; }
            P.busy = true;
            var p = P.scope === 'tpl' ? $http.post('/api/v1/default_courses/' + tid() + '/requirements/' + g.row.id + '/put_back', {}).then(function (r) { return r.data; }, function (r) { return r && r.data; })
                : McCrsData.reqPutBack(club(), g.row.id, { course_id: cid() });
            p.then(function (d) {
                P.busy = false;
                if (!d || d.success === false) { K.failed(d, d && d.error === 'EXPIRED' ? 'Too late to put it back' : 'Not put back'); if (d && d.error === 'EXPIRED') { P.gone = null; } return; }
                P.gone = null;
                ToastService.success(g.row.name + ' is asked for again', '');
                P.load().then(function () { flash(d.requirement_id || g.row.id); focusOn('[data-ps="' + (+(d.requirement_id || g.row.id)) + '"] .crs-chk__acts .ta-ib'); });
                if (o.changed) { o.changed('put_back'); }
            });
        };

        /* ── add / change ── */
        function classWords() {
            var out = [];
            ((P.choices && P.choices.classes) || []).forEach(function (c) { if (out.indexOf(c.word) < 0) { out.push(c.word); } });
            return CLASSES.filter(function (w) { return out.indexOf(w) > -1; });
        }
        function idsOf(words) {
            return ((P.choices && P.choices.classes) || []).filter(function (c) { return words.indexOf(c.word) > -1; }).map(function (c) { return c.id; });
        }
        function wordsOf(classes) {
            var byId = {}; ((P.choices && P.choices.classes) || []).forEach(function (c) { byId[c.id] = c.word; });
            var w = []; (classes || []).forEach(function (c) { var t = byId[c.id] || c.title; if (t && w.indexOf(t) < 0) { w.push(t); } });
            return CLASSES.filter(function (z) { return w.indexOf(z) > -1; });
        }
        function blank() { return { id: 0, kind: '', name: '', desc: '', classes: USUAL_CLASSES.slice(), exam: '', q: '', age: 16, lic: 'PPL(A) or LAPL(A)', rating: 'SEP (land)', hrs: '', of: 'total', since: 'any', test: 'ppl', err: null, msg: '' }; }
        P.classWords = function () { return M('cw', classWords()); };
        P.add = function () { P.sort = false; P.gone = null; P.x = blank(); P.dlg = 'ps'; P.pv = null; P.delta = []; P.fx = []; P.same = false; lists(); };
        P.edit = function (x) {
            var L = x.links || {}, b = blank();
            P.gone = null;
            b.id = x.id; b.row = x; b.kind = x.kind; b.desc = x.description || '';
            b.classes = x.kind === 'medical' ? wordsOf(L.classes) : b.classes;
            b.exam = L.exam ? String(L.exam.id) : ''; b.q = L.questionnaire ? String(L.questionnaire.id) : '';
            b.age = L.min_age != null ? +L.min_age : 16; b.lic = L.licence || b.lic; b.rating = L.licence ? (L.rating || '') : b.rating;
            b.hrs = L.min_hours != null ? hrs(L.min_hours) : ''; b.of = L.hours_of === 'tag' && L.hours_tag ? 'tag:' + L.hours_tag.id : (L.hours_of || 'total'); b.since = L.hours_since || 'any';
            b.test = L.test || 'ppl';
            /* a name that is the automatic one opens empty (it follows the choice) */
            b.name = x.kind !== 'signoff' && x.name === autoName(b) ? '' : x.name;
            P.x = b; P.dlg = 'ps'; P.pv = null; P.delta = []; P.fx = []; lists(); recompute();
        };
        function lists() {
            var c = P.choices || {}, mine = P.rows.concat(P.scope === 'lesson' ? P.all : []);
            var taken = function (k, v) { return mine.some(function (z) { return z.id !== (P.x && P.x.id) && z.kind === k && String(k === 'exam' ? (z.links.exam && z.links.exam.id) : (z.links.questionnaire && z.links.questionnaire.id)) === String(v); }); };
            P.examOpts = (c.exams || []).map(function (e) { return { v: String(e.id), t: e.title, s: e.pass_mark != null ? 'Pass mark ' + e.pass_mark + '%' : '', off: taken('exam', e.id) ? 'Already asked for' : '' }; });
            P.qOpts = (c.questionnaires || []).map(function (q) { return { v: String(q.id), t: q.title, s: K.cap1(q.where || '') + (q.draft ? ' · a draft' : ''), r: q.presolo ? 'The pre-solo one' : '', off: taken('questionnaire', q.id) ? 'Already asked for' : '' }; });
            P.licOpts = P.licOpts || K.pickList(K.LICS.map(function (l) { return [l, l]; }));
            P.ratOpts = P.ratOpts || K.pickList(K.RATS.map(function (r) { return [r[0], r[1]]; }));
            P.testOpts = testRows(c.tests, P.counts);
            if (P.scope !== 'tpl' && !P.countsAsked) {
                /* who examines each test at the club (examiners' read: counts per kind); the rows say so once it answers */
                P.countsAsked = true;
                McCrsData.examinerCounts(club()).then(function (d) {
                    if (d && d.success !== false && d.counts) { P.counts = d.counts; P.testOpts = testRows(c.tests, P.counts); }
                });
            }
        }
        P.kinds = function () { return M('kinds', KORDER.filter(function (k) { return (P.scope !== 'tpl' || k !== 'questionnaire') && (!P.choices || !P.choices.kinds || P.choices.kinds.indexOf(k) > -1); })); };
        P.pickKind = function (k) { if (P.x.id) { return; } P.x.kind = k; P.x.err = null; P.x.msg = ''; };
        P.cls = function (w) { var a = P.x.classes, i = a.indexOf(w); if (i > -1) { a.splice(i, 1); } else { a.push(w); } P.x.err = null; };
        P.age = function (d) { P.x.age = Math.max(14, Math.min(21, (parseInt(P.x.age, 10) || 16) + d)); };
        P.close = function () { if (P.busy) { return; } P.dlg = null; P.x = null; P.u = null; };
        P.eyebrow = function () {
            return (P.scope === 'tpl' ? 'ToAviate’s ' + short() : short()) + ' · ' + (P.scope === 'lesson' ? 'Before ' + lname() : 'Before the first solo');
        };
        P.dlgSub = function () { return P.scope === 'lesson' ? 'Asked on top of the course’s own, from this lesson on' : P.scope === 'tpl' ? 'Every club that copies it from now on starts with it' : 'What must be met before ' + short() + '’s first solo'; };
        P.ftWords = function () { return P.scope === 'tpl' ? 'For copies made from now on' : P.scope === 'lesson' ? 'For ' + lcode() + ' only' : 'For ' + short() + ' only'; };
        P.where = function () { return P.scope === 'tpl' ? 'this course' : short(); };
        P.testOf = function (k) { return ((P.choices && P.choices.tests) || []).filter(function (t) { return t.key === k; })[0] || null; };

        /* the draft's automatic name and its sentence (the server's words, for what is not saved yet) */
        function autoName(x) {
            var c = P.choices || {};
            if (x.kind === 'medical') { return 'Medical certificate'; }
            if (x.kind === 'exam') { var e = (c.exams || []).filter(function (z) { return String(z.id) === String(x.exam); })[0]; return e ? e.title + ' exam' : ''; }
            if (x.kind === 'questionnaire') { var q = (c.questionnaires || []).filter(function (z) { return String(z.id) === String(x.q); })[0]; return q ? q.title : ''; }
            if (x.kind === 'age') { return (parseInt(x.age, 10) || 16) + ' or older'; }
            if (x.kind === 'licence') { return x.rating ? x.lic + ' with a valid ' + x.rating + ' rating' : 'Holds a ' + x.lic; }
            if (x.kind === 'hours') { return parseFloat(x.hrs) > 0 ? hrs(x.hrs) + ' h ' + ofWords(x.of, c.tags) + sinceWords(x.since, 1) : ''; }
            if (x.kind === 'skill_test') { var t = P.testOf(x.test); return t ? t.title : ''; }
            return '';
        }
        function detail(x) {
            var c = P.choices || {};
            if (x.kind === 'medical') { return (x.classes.length ? orList(CLASSES.filter(function (w) { return x.classes.indexOf(w) > -1; })) : 'Any medical certificate') + ', in date on the day of the flight'; }
            if (x.kind === 'exam') { var e = (c.exams || []).filter(function (z) { return String(z.id) === String(x.exam); })[0]; return e ? (e.pass_mark != null ? 'Passed at ' + e.pass_mark + '% or more, entered by an admin' : 'Passed, entered by an admin') : 'Its exam is not on this course, so it can never be met'; }
            if (x.kind === 'questionnaire') {
                var q = (c.questionnaires || []).filter(function (z) { return String(z.id) === String(x.q); })[0], nm = String(x.name || '').trim() || (q ? q.title : '');
                return q ? K.cap1((q.title !== nm ? q.title + ': ' : '') + (q.where || 'attached to the course') + ', passed when an instructor marks it Passed') : 'No questionnaire chosen';
            }
            if (x.kind === 'age') { return 'At least ' + (parseInt(x.age, 10) || 16) + ' years old on the day of the flight'; }
            if (x.kind === 'licence') { return 'Holds ' + x.lic + (x.rating ? ' with a valid ' + x.rating + ' rating' : '') + ', checked by the club'; }
            if (x.kind === 'hours') { return 'At least ' + hrs(x.hrs) + ' h ' + ofWords(x.of, c.tags) + sinceWords(x.since); }
            if (x.kind === 'skill_test') { var t = P.testOf(x.test); return t ? 'A Pass on the examiner’s ' + t.title + ' report' + (t.check ? ' (form number to confirm)' : t.prepared && t.code ? ' (' + t.code + ')' : '') + ', or every section passed after a partial pass' : 'No test chosen'; }
            return String(x.desc || '').trim() || 'An instructor signs it off for each student';
        }
        P.auto = function () { return P.x ? autoName(P.x) : ''; };
        function invalid(x) {
            if (!x.kind) { return ''; }
            if (x.kind === 'medical' && !x.classes.length) { return 'classes'; }
            if (x.kind === 'exam' && !x.exam) { return 'exam'; }
            if (x.kind === 'questionnaire' && !x.q) { return 'q'; }
            if (x.kind === 'signoff' && !String(x.name || '').trim()) { return 'name'; }
            if (x.kind === 'hours' && !(parseFloat(String(x.hrs).replace(',', '.')) > 0)) { return 'hrs'; }
            if (x.kind === 'skill_test' && !x.test) { return 'test'; }
            return null;
        }
        P.valid = function () { return !!(P.x && P.x.kind && invalid(P.x) === null); };
        function body(x) {
            var b = { moment: 'solo', kind: x.kind, name: String(x.name || '').trim(), description: x.kind === 'signoff' ? String(x.desc || '').trim() : '' };
            if (x.kind === 'medical') { b.classes = idsOf(x.classes); }
            if (x.kind === 'exam') { b.exam_id = +x.exam; }
            if (x.kind === 'questionnaire') { b.questionnaire_id = +x.q; }
            if (x.kind === 'age') { b.min_age = parseInt(x.age, 10) || 16; }
            if (x.kind === 'licence') { b.licence = x.lic; b.rating = x.rating || ''; }
            if (x.kind === 'hours') {
                b.min_hours = parseFloat(String(x.hrs).replace(',', '.'));
                if (String(x.of).indexOf('tag:') === 0) { b.hours_of = 'tag'; b.hours_tag_id = +String(x.of).slice(4); } else { b.hours_of = x.of; }
                b.hours_since = x.since;
            }
            if (x.kind === 'skill_test') { b.test = x.test; }
            if (P.scope === 'lesson') { b.lesson_id = lid(); }
            if (P.scope === 'course') { b.lesson_id = null; }
            return b;
        }
        /* nothing changed yet? (a change: the row as it is vs the draft) */
        function sameAs(x) {
            var r = x.row; if (!r) { return false; }
            var nb = body(x), L = r.links || {};
            if (String(nb.name || autoName(x)) !== String(r.name)) { return false; }
            if (r.kind === 'signoff') { return String(nb.description) === String(r.description || ''); }
            if (r.kind === 'medical') { return angular.equals(wordsOf(L.classes), CLASSES.filter(function (w) { return x.classes.indexOf(w) > -1; })); }
            if (r.kind === 'exam') { return String(L.exam && L.exam.id) === String(x.exam); }
            if (r.kind === 'questionnaire') { return String(L.questionnaire && L.questionnaire.id) === String(x.q); }
            if (r.kind === 'age') { return +L.min_age === +x.age; }
            if (r.kind === 'licence') { return L.licence === x.lic && (L.rating || '') === (x.rating || ''); }
            if (r.kind === 'hours') { var of0 = L.hours_of === 'tag' && L.hours_tag ? 'tag:' + L.hours_tag.id : L.hours_of; return hrs(L.min_hours) === hrs(x.hrs) && of0 === x.of && (L.hours_since || 'any') === x.since; }
            if (r.kind === 'skill_test') { return L.test === x.test; }
            return false;
        }
        /* what this changes: the before → after rows now, the effects when the server's preview answers */
        function recompute() {
            var x = P.x;
            if (!x || P.dlg !== 'ps') { return; }
            if (!P.valid()) { P.delta = []; P.fx = []; P.pv = null; P.same = false; return; }
            P.same = !!x.id && sameAs(x);
            if (P.same) { P.delta = []; P.fx = []; return; }
            var nm = String(x.name || '').trim() || autoName(x), n0 = P.rows.length;
            var where = P.scope === 'lesson' ? 'Before ' + lcode() : 'Before the first solo', on = P.scope === 'tpl' ? ' on ToAviate’s ' + short() : ' on ' + short();
            P.delta = x.id ? [[esc(x.row.name), esc(x.row.detail), esc(detail(x))]].concat(x.row.name !== nm ? [['Called', esc(x.row.name), esc(nm)]] : [])
                : [[esc(where + on), plural(n0, 'requirement'), plural(n0 + 1, 'requirement')], ['Added', '', esc(nm) + ': ' + esc(detail(x))]];
            preview(x.id ? 'change' : 'add', x.row || null, body(x));
        }
        function preview(act, row, b) {
            var seq = ++pvSeq;
            if (pvT) { $timeout.cancel(pvT); }
            P.pvBusy = true;
            pvT = $timeout(function () {
                var req = { action: act };
                if (row) { req.id = row.id; }
                if (b) { req.row = b; }
                if (P.scope === 'lesson') { req.lesson_id = lid(); }
                var p = P.scope === 'tpl' ? $http.post('/api/v1/default_courses/' + tid() + '/requirements_preview', req).then(function (r) { return r.data; }, function (r) { return r && r.data; })
                    : McCrsData.reqPreview(club(), cid(), req);
                p.then(function (d) {
                    if (seq !== pvSeq || !P.dlg) { return; }
                    P.pvBusy = false;
                    if (!d || d.success === false) {
                        P.pv = null; P.fx = [];
                        if (d && d.field && P.x) { P.x.err = d.field === 'questionnaire_id' ? 'q' : d.field === 'exam_id' ? 'exam' : d.field === 'min_hours' ? 'hrs' : d.field; P.x.msg = K.err(d); }
                        return;
                    }
                    P.pv = d; P.fx = effects(act, row, d);
                    if (act === 'remove') { P.delta = removeDelta(row, d); }
                });
            }, act === 'remove' ? 0 : 280);
        }
        function removeDelta(row, d) {
            var n0 = P.rows.length, where = P.scope === 'lesson' ? 'Before ' + lcode() : 'Before the first solo', on = P.scope === 'tpl' ? ' on ToAviate’s ' + short() : ' on ' + short();
            return [[esc(where + on), plural(n0, 'requirement'), plural(Math.max(0, n0 - 1), 'requirement')], ['Removed', '', '<s>' + esc(row.name) + '</s>']];
        }
        /* the effects list (course-presolo.js consequences()) */
        function effects(act, row, d) {
            var fx = [], C = esc(short());
            if (P.scope === 'tpl') {
                var T = esc(short()), n = +d.copies || 0;
                fx.push(['fa-copy', 'ok', act === 'remove' ? 'Clubs that copy ' + T + ' from now on no longer get it.' : 'Every club that copies ' + T + ' from now on gets it' + (act === 'change' ? ' as changed' : '') + '.']);
                fx.push(['fa-lock', 'quiet', n ? 'The ' + plural(n, 'club') + ' that copied it already keep their own copy: nothing changes for them or their students.' : 'No club has copied it yet: nothing changes for anyone.']);
                fx.push(['fa-envelope', 'quiet', 'No club is e-mailed.']);
                return fx;
            }
            var st = d.students || [], when = P.scope === 'lesson' ? 'before ' + esc(lcode()) : 'before their first solo';
            if (!+d.enrolled) { fx.push(['fa-user-graduate', 'quiet', 'Nobody is on ' + C + ' yet: it applies to the first students enrolled.']); }
            else if (act === 'remove') {
                var freed = st.filter(function (s) { return s.met_before === false; });
                fx.push(freed.length ? ['fa-user-check', 'ok', '<b>' + plural(freed.length, 'student') + ' on ' + C + ' did not have it</b> and no longer need it ' + when + ': ' + esc(names(freed)) + '.'] : ['fa-check', 'quiet', 'Every student on ' + C + ' had it: nobody is held back or let through by this.']);
            } else {
                var newly = st.filter(function (s) { return s.met_after === false && s.met_before !== false; }), freed2 = st.filter(function (s) { return s.met_before === false && s.met_after === true; });
                var pre = newly.filter(function (s) { return !s.flown_solo; }), past = newly.filter(function (s) { return s.flown_solo; });
                if (!newly.length && !freed2.length) { fx.push(['fa-check', 'ok', act === 'add' ? 'Every student on ' + C + ' has it already: nobody is held back by it.' : 'The same students have it as before: nobody is held back or let through by the change.']); }
                if (newly.length) { fx.push(['fa-users', 'careful', '<b>' + newly.length + ' of the ' + d.enrolled + ' students on ' + C + ' ' + (newly.length === 1 ? 'is' : 'are') + ' affected' + (act === 'change' ? ' by the change' : '') + ':</b>']); }
                if (pre.length) { fx.push(['fa-user-graduate', 'careful', esc(names(pre)) + ' (' + plural(pre.length, 'student') + ' not solo yet) now ' + (pre.length === 1 ? 'needs' : 'need') + ' it ' + when + '.']); }
                if (past.length) { fx.push(['fa-exclamation-triangle', 'careful', esc(names(past)) + ' (' + plural(past.length, 'student') + ' already flying solo) ' + (past.length === 1 ? 'does' : 'do') + ' not have it: their next solo can’t be authorised until it is met.']); }
                else if (newly.length && P.scope === 'course') { fx.push(['fa-check', 'quiet', 'Every student already flying solo has it.']); }
                if (freed2.length) { fx.push(['fa-user-check', 'ok', esc(names(freed2)) + ' ' + (freed2.length === 1 ? 'meets' : 'meet') + ' it now.']); }
            }
            if (act === 'remove') {
                if (+d.enrolled) { fx.push(['fa-folder-open', 'quiet', 'Results and sign-offs already given stay on the students’ records.']); }
                if (row && row.origin === 'template') { fx.push(['fa-book', 'quiet', 'It came with ToAviate’s ' + esc(P.tplShort() || 'course') + ': only ' + esc(o.clubTitle ? o.clubTitle() : 'the club') + '’s copy changes. ToAviate’s course is not touched.']); }
                if (row && row.kind === 'medical') { fx.push(['fa-exclamation-triangle', 'careful', 'With no medical asked for, nothing checks the student’s medical before a solo: that is then the authorising instructor’s own check.']); }
            }
            fx.push(['fa-eye', 'quiet', act === 'remove' ? 'Instructors stop seeing it at once on the questionnaire review, the brief and the book-out.' : 'Instructors see it at once, missing first, on the questionnaire review, the brief and the book-out.']);
            fx.push(['fa-envelope', 'quiet', 'Nobody is e-mailed. ' + (act === 'remove' ? 'It leaves ' + C + '’s list' : 'Students see it on ' + C) + ' in My Account, Training.']);
            return fx;
        }
        $scope.$watch(function () { var x = P.x; return P.dlg === 'ps' && x ? [x.kind, x.name, x.desc, x.classes.join(','), x.exam, x.q, x.age, x.lic, x.rating, x.hrs, x.of, x.since, x.test].join('|') : ''; }, function (v) { if (v) { recompute(); } });

        P.save = function () {
            var x = P.x;
            if (!x || P.busy) { return; }
            if (!x.kind) { x.err = 'kind'; return; }
            var bad = invalid(x);
            if (bad) { x.err = bad; x.msg = ''; return; }
            if (x.id && sameAs(x)) { return; }
            var b = body(x), nm = b.name || autoName(x);
            P.busy = true;
            var p;
            if (P.scope === 'tpl') {
                p = (x.id ? $http.put('/api/v1/default_courses/' + tid() + '/requirements/' + x.id, b) : $http.post('/api/v1/default_courses/' + tid() + '/requirements', b)).then(function (r) { return r.data; }, function (r) { return r && r.data; });
            } else {
                p = x.id ? McCrsData.reqPut(club(), x.id, angular.extend({ course_id: cid() }, b)) : McCrsData.reqAdd(club(), cid(), b);
            }
            p.then(function (d) {
                P.busy = false;
                if (!d || d.success === false) {
                    ToastService.handledInline();
                    var f = d && d.field;
                    x.err = f === 'questionnaire_id' ? 'q' : f === 'exam_id' ? 'exam' : f === 'min_hours' ? 'hrs' : f === 'classes' || f === 'medical_component_ids' ? 'classes' : f === 'test' ? 'test' : f === 'name' ? 'name' : f === 'hours_tag_id' || f === 'hours_of' ? 'of' : f === 'hours_since' ? 'since' : '_';
                    x.msg = K.err(d, 'Not saved. Try again.');
                    return;
                }
                var name = (d.row && d.row.name) || nm;
                P.dlg = null; P.x = null; P.gone = null;
                if (x.id) { ToastService.success(name + ' saved. Instructors see the change at once.', ''); }
                else { ToastService.success(name + ' added ' + (P.scope === 'lesson' ? 'before ' + lcode() : 'before the first solo') + (P.scope === 'tpl' ? ', for copies made from now on' : ', for ' + short() + ' only'), ''); }
                var id = d.requirement_id || (d.row && d.row.id) || x.id;
                P.load().then(function () { flash(id); });
                if (o.changed) { o.changed(x.id ? 'change' : 'add'); }
            });
        };

        /* ── "Add the usual ones" (a course with no rows): what the server would add, asked first ── */
        P.usual = function () {
            var u = ((P.r && P.r.usual) || []).map(function (z) { return angular.extend({ fx: null }, z); });
            P.u = { rows: u, fx: [], delta: [[esc('Before the first solo on ' + short()), plural(P.rows.length, 'requirement'), plural(P.rows.length + u.length, 'requirement')]], busy: !!u.length };
            P.dlg = 'psusual';
            if (!u.length) { return; }
            $q.all(u.map(function (z) {
                var row = { moment: 'solo', kind: z.kind, lesson_id: null };
                if (z.kind === 'medical') { row.classes = z.classes; }
                if (z.kind === 'exam') { row.exam_id = z.exam_id; }
                if (z.kind === 'questionnaire') { row.questionnaire_id = z.questionnaire_id; }
                return McCrsData.reqPreview(club(), cid(), { action: 'add', row: row });
            })).then(function (all) {
                if (!P.u) { return; }
                var fx = [];
                all.forEach(function (d, i) {
                    var lack = d && d.success !== false ? (d.students || []).filter(function (s) { return s.met_after === false; }) : [];
                    if (lack.length) { fx.push(['fa-user-graduate', 'careful', '<b>' + esc(u[i].name) + ':</b> ' + plural(lack.length, 'student') + ' on ' + esc(short()) + ' ' + (lack.length === 1 ? 'does' : 'do') + ' not have it yet (' + esc(names(lack)) + ').']); }
                });
                fx.push(['fa-eye', 'quiet', 'Instructors see them at once, missing first, on the questionnaire review, the brief and the book-out.']);
                fx.push(['fa-envelope', 'quiet', 'Nobody is e-mailed.']);
                P.u.fx = fx; P.u.busy = false;
            });
        };
        P.usualGo = function () {
            if (!P.u || !P.u.rows.length || P.busy || P.u.busy) { return; }   /* the previews first (solo-review nit 10) */
            P.busy = true;
            McCrsData.usual(club(), cid()).then(function (d) {
                P.busy = false;
                if (!d || d.success === false) { K.failed(d, 'Nothing was added'); return; }
                var n = (d.added || []).length;
                P.dlg = null; P.u = null;
                ToastService.success(plural(n, 'requirement') + ' added before the first solo, for ' + short() + ' only', '');
                P.load().then(function () { if (d.added && d.added[0]) { flash(d.added[0].id); } });
                if (o.changed) { o.changed('usual'); }
            });
        };
        return P;
    }
}

/* ═════════════ the Course library — ToAviate staff (course-presolo.js vLibrary) ═════════════ */
app.controller('McCrsLibraryController', McCrsLibraryController);
McCrsLibraryController.$inject = ['$scope', '$state', '$stateParams', '$http', 'McCrsPs', 'McCrsKit', 'McFmt'];
function McCrsLibraryController($scope, $state, $stateParams, $http, McCrsPs, McCrsKit, McFmt) {
    var vm = this, K = McCrsKit;
    vm.K = K;
    vm.tid = +$stateParams.course || 0;
    vm.loading = true; vm.err = null;
    vm.who = [
        ['staff', '<b>Everything here</b>: what each of ToAviate’s courses brings to a club that copies it, the requirements before the first solo included.'],
        ['superadmin', 'Can’t open this page. They copy a course from Add a course and change their own copy.', 'no'],
        ['manager', 'The same as a club super admin: they copy, then change their own copy.', 'no']
    ];
    McCrsPs.mount(vm, $scope, { scope: 'tpl', tid: function () { return vm.tid; }, changed: function () { load(true); } });
    function load(quiet) {
        if (!vm.tid) {
            // no course asked for: the first template the read lists (any template's read carries the list)
            return $http.get('/api/v1/default_courses').then(function (res) {
                var d = res && res.data, rows = (d && (d.courses || d.items || d.default_courses || d.data)) || (angular.isArray(d) ? d : []);
                var first = rows.filter(function (c) { return /PPL\(A\)/.test(c.title || '') && /HCAP/.test(c.title || ''); })[0] || rows[0];
                if (!first) { vm.loading = false; vm.err = 'ToAviate has no courses in the library yet.'; return; }
                vm.tid = +first.id;
                return load(quiet);
            }, function () { vm.loading = false; vm.err = 'The course library could not be read.'; });
        }
        if (!quiet) { vm.loading = true; }
        return vm.ps.load().then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = K.err(d, 'The course library could not be read.'); return; }
            vm.err = null; vm.d = d;
        });
    }
    load();
    vm.pick = function (id) {
        if (+id === vm.tid) { return; }
        vm.tid = +id; vm.ps.sort = false; vm.ps.gone = null;
        $state.go('.', { course: id }, { notify: false, location: 'replace' });
        load();
    };
    vm.back = function () { $state.go('dashboard.super_admin'); };
    vm.solos = function () { return (vm.d && vm.d.solo_lessons) || []; };
    vm.brings = function () { return (vm.d && vm.d.brings) || {}; };
    vm.names = function () { var n = vm.brings().names || (vm.ps.rows || []).map(function (x) { return x.name; }); return n.length < 2 ? (n[0] || '') : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; };
    vm.plural = McFmt.plural;
    vm.reload = function () { load(); };
    var tplsMemo = K.memo();
    vm.tpls = function () { return tplsMemo('t', ((vm.d && vm.d.templates) || []).slice().sort(function (a, b) { return +a.id - +b.id; })); };
}
