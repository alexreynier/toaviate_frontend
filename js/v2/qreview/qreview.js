/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   The questionnaire review, v2 (prefix qrv-) · 28 Nov 2026 build · OWNER: package qreview.
   Contract: mockups/v2-build/b28/CONTRACT.md §2.2, §5.2, §6. Design: mockups/manage-club/questionnaire-review.html
   (review-world.js, review-ui.js, review-prep.js, review-notes.js, css/club-review.css). API: /api/v1/questionnaires/v2/…
   (Models\QuestionnaireReviewV2 E1–E5, Models\LessonPrep E6–E7; mockups/v2-build/b28/qreview-be.md has every shape).

   States
     dashboard.v2.instructor_questionnaire_review  /manage_user/questionnaire/attempt/:attempt_id/review?from&booking_id
         the marking desk, for EVERY questionnaire. The classic dashboard.manage_club.questionnaire_review is mapped to it
         (the redirect carries only attempt_id: the way in then comes from bo_return, else the page before). `from` =
         questionnaires · courses · bookout · brief · ready · record: Back says where it goes, and the chrome follows (from
         Courses the Manage Club zone, else the Instructor Dashboard's): the page sets body[data-zone] / [data-nav] itself
         (design.js leaves them to it, CONTRACT §7.3-4).
     dashboard.v2.instructor_before_lesson  /manage_user/students/:student_id/before_next_lesson?club_id&booking_id&from
         "Before their next lesson" (from the scheduler's booking card and the student's record); classic = student records.
   QrvData   every call of the two pages (E1–E7 + the first-solo status read); resolves, never rejects.
   Who does what is the server's: `can` on E1 (mark / decide / change / send: an instructor of the club as themselves, never
   their own attempt) and on E6 (remind / review). Marks save one by one as they are pressed (E2); a changed decision sends
   its marks, notes and decision in ONE call (E4, with `expect` = the version on screen). The "Before this lesson" words and
   pieces are js/v2/qreview/qreview_prep.js (QrvWords). Styles: css/v2/questionnaire-review.css.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.instructor_questionnaire_review', {
        url: '/manage_user/questionnaire/attempt/:attempt_id/review?from&booking_id',
        templateUrl: 'views/v2/qreview/review.html',
        controller: 'QrvReviewController',
        controllerAs: 'vm',
        reloadOnSearch: false
    });
    $stateProvider.state('dashboard.v2.instructor_before_lesson', {
        url: '/manage_user/students/:student_id/before_next_lesson?club_id&booking_id&from',
        templateUrl: 'views/v2/qreview/before.html',
        controller: 'QrvBeforeController',
        controllerAs: 'vm',
        reloadOnSearch: false
    });
    // the classic review (every v1 / e-mail / bookmark link) opens this page while the switch is on
    DesignRoutesProvider.map('dashboard.manage_club.questionnaire_review', 'dashboard.v2.instructor_questionnaire_review');
    // a v2-only page: with the switch off it falls back to the classic student records
    DesignRoutesProvider.classic('dashboard.v2.instructor_before_lesson', 'dashboard.manage_user.student_records');
}]);

/* ═════════════ QrvData — the two pages' reads and writes ═════════════ */
app.factory('QrvData', QrvData);
QrvData.$inject = ['$http'];
function QrvData($http) {
    var B = '/api/v1/questionnaires/v2/';
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d)) { if (d.success === undefined) { d.success = false; } if (res.status && d.status == null) { d.status = res.status; } return d; }
        return { success: false, error: res && res.status === 403 ? 'FORBIDDEN' : res && res.status === 404 ? 'NOT_FOUND' : 'REQUEST_FAILED',
            message: 'The connection dropped.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    var id = function (x) { return +x || 0; };
    return {
        review: function (aid) { return $http.get(B + 'review/' + id(aid)).then(ok, bad); },
        mark: function (aid, qid, body) { return $http.post(B + 'review/' + id(aid) + '/answer/' + id(qid), body).then(ok, bad); },
        notes: function (aid, notes) { return $http.put(B + 'review/' + id(aid) + '/notes', { notes: notes }).then(ok, bad); },
        decide: function (aid, body) { return $http.post(B + 'review/' + id(aid) + '/decide', body).then(ok, bad); },
        send: function (aid) { return $http.post(B + 'review/' + id(aid) + '/send', {}).then(ok, bad); },
        prep: function (club, student, o) { o = o || {}; return $http.get(B + 'prep/' + id(club) + '/' + id(student) + qs({ booking_id: o.booking_id, short: o.short ? 1 : null })).then(ok, bad); },
        remind: function (club, student, body) { return $http.post(B + 'prep/' + id(club) + '/' + id(student) + '/remind', body).then(ok, bad); }
    };
}

/* the score counting up (one render; nothing moves under reduced motion): <b qrv-count="vm.sc.got"></b> */
app.directive('qrvCount', qrvCountDirective);
qrvCountDirective.$inject = ['$window'];
function qrvCountDirective($window) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var raf = $window.requestAnimationFrame, still = $window.matchMedia && $window.matchMedia('(prefers-reduced-motion: reduce)').matches, run = 0;
            function show(v) { element.text(String(Math.round((+v || 0) * 100) / 100)); }
            scope.$watch(attrs.qrvCount, function (b, a) {
                if (b === undefined || b === null) { element.text(''); return; }
                if (a === undefined || a === null || a === b || still || !raf) { show(b); return; }
                var t0 = null, me = ++run;
                var step = function (ts) {
                    if (me !== run) { return; }
                    if (t0 === null) { t0 = ts; }
                    var p = Math.min(1, (ts - t0) / 420), v = (+a) + ((+b) - (+a)) * (1 - Math.pow(1 - p, 3));
                    element.text(String(Math.round(v * 2) / 2));
                    if (p < 1) { raf(step); } else { show(b); }
                };
                raf(step);
            });
        }
    };
}

/* ═════════════ the marking desk ═════════════ */
app.controller('QrvReviewController', QrvReviewController);
QrvReviewController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$timeout', '$interval', '$window', '$document', 'QrvData', 'QrvWords',
    'PrsData', 'PrsWords', 'PrsSheets', 'SoloRequirementsService', 'CourseService', 'McFmt', 'ToastService', 'DesignService'];
function QrvReviewController($scope, $rootScope, $state, $stateParams, $timeout, $interval, $window, $document, QrvData, QrvWords,
    PrsData, PrsWords, PrsSheets, SoloRequirementsService, CourseService, McFmt, ToastService, DesignService) {
    var vm = this, W = QrvWords, aid = +$stateParams.attempt_id || 0, seq = 0, timers = {}, notesTimer = null, tick = null, dead = false;
    var ORIGIN_KEY = 'qrv_origin_' + aid;
    var FROMS = ['questionnaires', 'courses', 'bookout', 'brief', 'ready', 'record'];
    vm.W = W; vm.P = PrsWords;
    vm.load = 'loading';
    vm.r = null;
    vm.f = 'all'; vm.ci = null; vm.open = {}; vm.ovr = {}; vm.cmtOn = {}; vm.anim = null; vm.flash = null;
    vm.cmp = true; vm.sheet = false; vm.dlg = null; vm.notesSt = ''; vm.notes = '';
    vm.d = fresh();
    vm.ps = null; vm.psRows = null; vm.psUnset = false; vm.psIn = null;
    vm.changes = {};

    function fresh() { return { dec: null, send: true, retake: true, sure: false, saving: null, step: 0, done: null, changing: false, wasDone: null }; }
    function me() { var g = $rootScope.globals; return (g && g.currentUser) || {}; }
    function myName() { var u = me(); return ((u.first_name || '') + ' ' + (u.last_name || '')).trim() || 'You'; }
    function num(n) { return String(Math.round((+n || 0) * 100) / 100); }
    function pctOf(a, b) { return b ? Math.round(100 * a / b) : 0; }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function pl(n, w, ws) { return W.plural(n, w, ws); }
    function listOf(n) { n = n || []; return n.length === 1 ? 'question ' + n[0] : 'questions ' + n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]; }
    function sentIn(dt) { var w = W.when(dt); return 'sent in ' + (/^(today|yesterday)/.test(w) ? '' : 'on ') + w; }
    function staffNow() { return !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff()); }
    function inList(list, c) { return (list || []).map(String).indexOf(String(c)) > -1; }

    // ── where it was opened from (Back, and the chrome) ──
    function readBo() {
        var ret = null;
        try { ret = JSON.parse($window.sessionStorage.getItem('bo_return') || 'null'); } catch (e) { ret = null; }
        if (!ret || !ret.state || !ret.at || (Date.now() - ret.at) > 3 * 60 * 60 * 1000) { return null; }
        if (ret.attempt_id && String(ret.attempt_id) !== String(aid)) { return null; }
        var st = $state.get(ret.state);
        return (st && !st.abstract) ? ret : null;
    }
    function fromPrev(p) {
        var n = p && p.name || '';
        if (/instructor_questionnaires|student_questionnaires/.test(n)) { return 'questionnaires'; }
        if (/mc_course|manage_club\.(course|questionnaire)/.test(n)) { return 'courses'; }
        if (/bookout/.test(n)) { return 'bookout'; }
        if (/instructor_briefing/.test(n)) { return 'brief'; }
        if (/instructor_before_lesson/.test(n)) { return 'ready'; }
        if (/instructor_students|student_records/.test(n)) { return 'record'; }
        return null;
    }
    var stored = null;
    try { stored = JSON.parse($window.sessionStorage.getItem(ORIGIN_KEY) || 'null'); } catch (e) { stored = null; }
    var prev = $rootScope.previousState && $rootScope.previousState.name !== 'dashboard.v2.instructor_questionnaire_review' ? $rootScope.previousState : null;
    vm.bo = readBo();
    vm.from = FROMS.indexOf($stateParams.from) > -1 ? $stateParams.from : vm.bo ? 'bookout' : fromPrev(prev) || (stored && stored.from) || 'questionnaires';
    if (prev && fromPrev(prev) === vm.from) { stored = { from: vm.from, prev: prev }; }
    else if (!stored || stored.from !== vm.from) { stored = { from: vm.from, prev: null }; }
    try { $window.sessionStorage.setItem(ORIGIN_KEY, JSON.stringify(stored)); } catch (e) {}
    vm.club = vm.from === 'courses';
    var BACK = { questionnaires: 'Questionnaires', courses: 'Answers', bookout: 'Book-out', brief: 'Brief', ready: 'Before their lesson' };
    vm.backLabel = function () { return vm.from === 'record' ? (vm.r && vm.r.student.first) || 'Student records' : BACK[vm.from]; };
    vm.backLong = function () { return vm.from === 'bookout' ? 'Back to the book-out' : vm.from === 'record' ? 'Back to ' + vm.backLabel() : 'Back to ' + vm.backLabel(); };
    vm.back = function () {
        if (vm.from === 'bookout' && vm.bo) {
            var b = vm.bo;
            try { $window.sessionStorage.removeItem('bo_return'); } catch (e) {}
            $state.go(b.state, b.params || {});
            return;
        }
        if (stored && stored.prev && stored.prev.name && $state.get(stored.prev.name)) { $state.go(stored.prev.name, stored.prev.params || {}); return; }
        var r = vm.r, cid = r && r.club ? r.club.id : null, sid = r ? r.student.id : null;
        if (vm.from === 'courses') { $state.go(r && r.why.course ? 'dashboard.v2.mc_course' : 'dashboard.v2.mc_courses', r && r.why.course ? { course_id: r.why.course.id, tab: 'before' } : {}); return; }
        if (vm.from === 'brief' && r && r.why.next && r.why.next.booking_id && attachOf(r).type === 'lesson') {
            $state.go('dashboard.v2.instructor_briefing_lesson', { booking_id: r.why.next.booking_id, lesson_id: attachOf(r).id, club_id: cid }); return;
        }
        if (vm.from === 'brief') { $state.go('dashboard.v2.instructor_briefings'); return; }
        if (vm.from === 'ready' && sid) { $state.go('dashboard.v2.instructor_before_lesson', { student_id: sid, club_id: cid, booking_id: $stateParams.booking_id || null }); return; }
        if (vm.from === 'record' && sid) { $state.go('dashboard.v2.instructor_students', { club_id: cid, student_id: sid }); return; }
        $state.go('dashboard.v2.instructor_questionnaires');
    };
    function zone() {
        if (dead || !DesignService.isV2()) { return; }
        document.body.setAttribute('data-zone', vm.club ? 'club' : 'instructor');
        document.body.setAttribute('data-nav', vm.club ? 'manage_club' : 'instructor');
    }
    zone();

    // ── the read ──
    function load(keep) {
        var my = ++seq;
        if (!keep) { vm.load = 'loading'; }
        return QrvData.review(aid).then(function (d) {
            if (my !== seq || dead) { return; }
            if (!d || d.success === false) {
                var e = d && d.error;
                vm.load = e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'forbidden' : e === 'NOT_FOUND' ? 'notfound' : e === 'NOT_SUBMITTED' ? 'notsubmitted' : 'error';
                vm.err = d || {};
                return;
            }
            take(d);
            vm.load = 'ok';
            loadPresolo();
            pictures();
        });
    }
    function take(d) {
        vm.r = d;
        vm.notes = d.attempt.notes || '';
        vm.notesSt = (d.attempt.notes ? 'Saved. ' : '');
        vm.M = d.questions.map(baseMark);
        vm.changes = {};
        refresh();
    }
    vm.img = {};
    function pictures() {
        (vm.r.questions || []).forEach(function (q) {
            if (q.image_file_id && !vm.img[q.id]) { CourseService.GetLessonContentFileData(q.image_file_id).then(function (x) { if (!dead && x && x.data_uri) { vm.img[q.id] = x.data_uri; } }); }
        });
    }
    function baseMark(q) {
        var a = q.answer || {}, txt = String(a.text || '').trim(), m = { points: a.points, by: a.by, comment: a.comment || '', auto: a.auto_points };
        if (q.type === 'mc') {
            if (m.auto == null) { m.auto = m.points != null ? m.points : 0; }
            if (m.points == null) { m.points = m.auto; }
            m.by = m.by === 'instructor' ? 'instructor' : 'auto';
        } else if (!(+q.points)) { m.by = 'none'; }
        else if (!txt) { m.points = 0; m.by = 'skip'; }
        return m;
    }

    // ── the state of an answer, the score, the rows (built once per change, never inside the template) ──
    function stOf(q, m) {
        if (q.type === 'text' && !(+q.points)) { return 'nopts'; }
        if (m.by === 'skip') { return 'skip'; }
        if (m.points === null || m.points === undefined) { return 'tomark'; }
        return +m.points >= +q.points ? 'right' : +m.points <= 0 ? 'wrong' : 'part';
    }
    var ST = { right: ['good', 'Right', 'fa-check'], wrong: ['bad', 'Wrong', 'fa-times'], part: ['warn', 'Part', 'fa-adjust'], tomark: ['pend', 'To mark', 'fa-pen'],
        skip: ['muted', 'Not answered', ''], nopts: ['info', 'Written', 'fa-comment-dots'] };
    function pillOf(q, m) {
        var st = stOf(q, m), t = ST[st];
        return { tone: t[0], icon: t[2], label: st === 'tomark' ? 'To mark · ' + pl(+q.points, 'point') : st === 'skip' ? 'Not answered · optional' : st === 'nopts' ? 'Written · no points' : t[1] + ' · ' + num(m.points) + ' of ' + num(q.points) };
    }
    function score(M) {
        var qs = vm.r.questions, s = { got: 0, max: 0, mcG: 0, mcM: 0, wG: 0, wM: 0, tomark: 0, more: 0, n: qs.length, list: [], c: { right: 0, wrong: 0, part: 0, tomark: 0, skip: 0, nopts: 0 }, cm: 0, mcChanged: false };
        qs.forEach(function (q, i) {
            var m = M[i], st = stOf(q, m), p = +m.points || 0;
            s.c[st]++; s.max += +q.points || 0; s.got += p;
            if (q.type === 'mc') { s.mcM += +q.points || 0; s.mcG += p; if (m.by === 'instructor' && +m.points !== +m.auto) { s.mcChanged = true; } } else { s.wM += +q.points || 0; s.wG += p; }
            if (st === 'tomark') { s.tomark++; s.more += +q.points || 0; s.list.push(i + 1); }
            if (String(m.comment || '').trim()) { s.cm++; }
        });
        s.got = Math.round(s.got * 100) / 100;
        s.pct = pctOf(s.got, s.max);
        return s;
    }
    function same(a, b) { a = (a || []).map(String).sort(); b = (b || []).map(String).sort(); return a.join() === b.join(); }
    function prevAns(q) { var p = vm.r.previous; return p && p.answers ? p.answers[q.id] || p.answers[String(q.id)] || null : null; }
    function diffLast(q) {
        var y = prevAns(q), x = q.answer || {};
        if (!vm.r.previous) { return false; }
        if (!y) { return true; }
        return q.type === 'mc' ? !same(x.selected, y.selected) : String(x.text || '') !== String(y.text || '');
    }
    function prevMark(q) {
        var y = prevAns(q) || {}, txt = String(y.text || '').trim(), m = { points: y.points, by: y.by, comment: y.comment || '' };
        if (q.type === 'text' && +q.points && !txt) { m.points = 0; m.by = 'skip'; }
        if (q.type === 'mc' && m.points == null) { m.points = 0; }
        return m;
    }
    function nameOf(x) { return x == null ? '' : angular.isString(x) ? x : x.name || ''; }
    vm.noPts = function () { return !!(vm.r && (vm.r.questionnaire.no_points || !vm.sc.max)); };
    vm.isIns = function () {
        var r = vm.r;
        if (!r) { return false; }
        if (r.can.mark || r.can.decide || r.can.change || r.can.send) { return true; }
        return !r.can.own_attempt && inList((me().access || {}).instructor, r.club ? r.club.id : 0) && !!(me().access);
    };
    vm.decided = function () { return !!vm.d.done || (vm.r && vm.r.attempt.status === 'reviewed'); };
    vm.canMark = function () {
        var r = vm.r;
        if (!r || vm.d.done || vm.d.saving) { return false; }
        return r.attempt.status === 'reviewed' ? !!(vm.d.changing && r.can.change) : !!r.can.mark;
    };
    /* the one deciding now (the decision card stays while it saves): an own instructor, on an undecided attempt or a change */
    vm.deciding = function () {
        var r = vm.r;
        if (!r || vm.d.done) { return false; }
        return r.attempt.status === 'reviewed' ? !!(vm.d.changing && r.can.change) : !!r.can.decide;
    };
    function refresh() {
        var r = vm.r, M = vm.M, mark = vm.canMark(), sc = vm.sc = score(M), cmp = !!(r.previous && vm.cmp);
        var nDiff = r.previous ? r.questions.filter(function (q) { return diffLast(q); }).length : 0;
        vm.chips = [['all', 'All', sc.n], ['tomark', 'To mark', sc.c.tomark], ['wrong', 'Wrong', sc.c.wrong], ['part', 'Part marks', sc.c.part], ['right', 'Right', sc.c.right], ['changed', 'Changed since last time', nDiff]]
            .filter(function (c) { return c[0] === 'all' || c[2]; });
        if (!vm.chips.some(function (c) { return c[0] === vm.f; })) { vm.f = 'all'; }
        var first = r.student.first || 'The student';
        vm.rows = r.questions.map(function (q, i) {
            var m = M[i], st = stOf(q, m), dl = diffLast(q), pm = r.previous ? prevMark(q) : null, dif = cmp && (dl || (pm && stOf(q, pm) !== 'right'));
            var show = vm.f === 'all' || vm.f === st || (vm.f === 'changed' && dl);
            var defOpen = st === 'tomark' || st === 'wrong' || st === 'part' || st === 'nopts' || !!String(m.comment || '').trim() || dif;
            var row = { id: q.id, i: i, q: q, m: m, st: st, show: show, open: vm.open[i] != null ? vm.open[i] : defOpen, cur: vm.ci === i, dif: dif, pill: pillOf(q, m),
                meta: (q.type === 'mc' ? (q.multi ? 'Several right answers' : 'Multiple choice') : 'Written answer') + ' · ' + (+q.points ? pl(+q.points, 'point') : 'no points')
                    + (q.required ? '' : ' · optional') + (q.type === 'mc' ? (m.by === 'instructor' ? ' · mark changed by an instructor' : ' · marked automatically') : '') };
            if (q.type === 'mc') {
                var sel = (q.answer && q.answer.selected) || [];
                row.opts = (q.options || []).map(function (o) {
                    var picked = sel.map(String).indexOf(String(o.id)) > -1, right = !!o.correct;
                    return { label: o.label, cls: picked && right ? 'qx-ro--right' : picked ? 'qx-ro--wrong' : right ? 'qx-ro--key' : '',
                        ic: picked ? (right ? 'fas fa-check-circle' : 'fas fa-times-circle') : right ? 'far fa-check-circle' : 'far fa-circle',
                        tag: picked && right ? first + '’s answer · right' : picked ? first + '’s answer' : right ? 'The right answer' : '' };
                });
            } else {
                row.said = String((q.answer && q.answer.text) || '').trim();
            }
            if (dif && pm) {
                var y = prevAns(q) || {};
                row.last = { lt: q.type === 'mc' ? (y.selected || []).map(function (id) { var o = (q.options || []).filter(function (x) { return String(x.id) === String(id); })[0]; return o ? o.label : ''; }).filter(Boolean).join(' · ') || 'Left out'
                    : (String(y.text || '').trim() ? '“' + String(y.text).trim() + '”' : 'Left out'), pill: pillOf(q, pm), c: y.comment || '' };
            }
            row.btns = mark && +q.points && st !== 'skip' && (q.type === 'text' || m.by === 'instructor' || vm.ovr[i]);
            row.auto = mark && +q.points && st !== 'skip' && q.type === 'mc' && !row.btns;
            row.undo = row.btns && q.type === 'mc' && m.by === 'instructor';
            row.autoLabel = (+m.auto >= +q.points ? 'Right' : 'Wrong') + ' · ' + num(m.auto) + ' of ' + num(q.points);
            row.partV = st === 'part' ? num(m.points) : num(+q.points - 1);
            row.cOpen = !!String(m.comment || '').trim() || !!vm.cmtOn[i];
            row.cWrong = st === 'wrong' || st === 'part';
            return row;
        });
        vm.visible = vm.rows.filter(function (x) { return x.show; });
        vm.needs = needs(sc);
        psLive(sc);
        vm.fx = vm.d.dec ? fx() : null;
        vm.choices = choices();
        vm.sug = r.questionnaire.pass_mark && !sc.tomark ? (sc.pct >= r.questionnaire.pass_mark ? 'passed' : 'not_passed') : null;
        vm.headSub = 'Attempt ' + vm.attNo() + ' · ' + sentIn(r.attempt.submitted_at) + (vm.decided() && !vm.d.changing ? ' · decided' : mark ? (vm.noPts() ? ' · read it, then mark it read' : ' · mark the answers, then decide') : '');
        vm.who = whoRows();
        vm.bon = vm.boNote();
        vm.brief = vm.briefLink();
        vm.hist = (r.history || []).map(function (h) { var l = vm.histLine(h); l.when = W.when(h.at); return l; });
        vm.doneE = vm.doneEff();
    }
    vm.refresh = refresh;
    vm.listOf = listOf;
    vm.numWord = num;
    vm.barTitle = function () {
        if (vm.load === 'loading') { return 'Opening the answers'; }
        if (vm.load === 'forbidden') { var fc = vm.err && vm.err.club; return fc && fc.title ? 'A questionnaire at ' + fc.title : 'A questionnaire at another club'; }   /* a member of THIS club (named by the server) is not told it is another club */
        if (vm.load !== 'ok' || !vm.r) { return 'The answers'; }
        return (vm.r.student.name || 'The student') + ' · ' + vm.r.questionnaire.title;
    };
    vm.barSub = function () {
        if (vm.load === 'loading') { return 'Reading the attempt…'; }
        if (vm.load === 'forbidden') { return 'You can’t open this one'; }
        if (vm.load !== 'ok' || !vm.r) { return vm.load === 'error' ? 'They didn’t load' : 'You can’t open this one'; }
        return vm.headSub || '';
    };
    /* "Not yours": the other club is named only for a member there (the server sends club {title} then; ids are sequential) */
    vm.forbidTitle = function () { var c = vm.err && vm.err.club; return c && c.title ? 'This attempt is at ' + c.title : 'This attempt is at a club where you are not an instructor'; };
    vm.forbidText = function () {
        var c = vm.err && vm.err.club;
        return c && c.title ? 'You are not an instructor at ' + c.title + ', so you can’t open its students’ answers. If you teach there too, ask ' + c.title + '’s admins to add you as an instructor.'
            : 'You can’t open its students’ answers. If you teach there too, ask its admins to add you as an instructor.';
    };
    vm.backToList = function () { $state.go('dashboard.v2.instructor_questionnaires'); };
    vm.whatLine = function () {
        var s = vm.r.student, i = s.instructor;
        return [s.what, i ? 'their instructor: ' + i.name : ''].filter(Boolean).join(' · ');
    };
    vm.barWord = function () {
        var a = vm.r.attempt;
        if (vm.sc.tomark && vm.canMark()) { return vm.sc.tomark + ' to mark'; }
        if (vm.decided() && !vm.d.changing) { return vm.noPts() ? 'Read' : a.outcome === 'passed' ? 'Passed' : a.outcome === 'not_passed' ? 'Not passed' : 'Reviewed'; }
        return vm.noPts() ? 'to read' : vm.sc.pct + '%';
    };
    vm.meterTone = function () { var p = vm.r.questionnaire.pass_mark; return vm.sc.tomark || !p ? '' : vm.sc.pct >= p ? 'ta-meter--good' : 'ta-meter--warn'; };
    vm.scoreLine = function () {
        var p = vm.r.questionnaire.pass_mark, sc = vm.sc;
        if (sc.tomark) { return pl(sc.tomark, 'answer') + ' still to mark: up to ' + pl(sc.more, 'more point') + '.'; }
        if (!p) { return 'No pass mark is set for this questionnaire: the decision is yours.'; }
        return (sc.pct >= p ? sc.pct + '% is at or above the ' + p + '% pass mark.' : sc.pct + '% is below the ' + p + '% pass mark.') + ' The pass mark guides you; the decision is yours.';
    };

    // ── the bar's "Needs you" ──
    function needs(sc) {
        var out = [], r = vm.r, noPts = vm.noPts(), first = r.student.first || 'The student';
        if (!vm.isIns()) { return undefined; }
        if (!vm.decided() || vm.d.changing) {
            if (!vm.canMark()) { return []; }
            if (sc.tomark) { out.push({ icon: 'fa-pen', t: pl(sc.tomark, 'written answer') + ' to mark', s: 'Up to ' + pl(sc.more, 'more point') + ' · ' + listOf(sc.list), go: 'Mark', act: 'nextMark' }); }
            out.push({ icon: 'fa-gavel', t: noPts ? 'Read it and mark it read' : 'The decision: Passed or Not passed', s: noPts ? 'Comment where it helps, then mark it read' : sc.tomark ? 'Once every answer is marked' : 'Everything is marked', go: noPts ? 'Mark it read' : 'Decide', act: 'toDec' });
        } else if (!r.attempt.released && r.can.send) {
            out.push({ icon: 'fa-paper-plane', t: first + ' hasn’t had the result yet', s: 'You held it back when you decided', go: 'Send it', act: 'send' });
        }
        return out;
    }
    vm.needsOk = function () { return vm.decided() && !vm.d.changing ? 'Decided: nothing waiting here' : 'Nothing waiting'; };
    vm.needGo = function (x) { if (x.act === 'nextMark') { vm.nextMark(); } else if (x.act === 'toDec') { vm.toDec(); } else if (x.act === 'send') { vm.send(); } };

    function whoRows() {
        return [['instructor', '<b>Mark the answers, write notes and decide</b> Passed or Not passed, for any student of the club. The decision is recorded under your name. Before a first solo, an exam result is entered by an admin.'],
            ['manager', 'Read it, and <b>enter an exam result</b> on the list before a first solo. Marking and the decision are for instructors; an admin who is also an instructor does those as an instructor.', 'part'],
            ['staff', 'Read it, and enter an exam result, to help the club. Marking and the decision stay with the club’s instructors.', 'part'],
            ['student', 'Sees the result once it is sent: the score, your notes, your comments and, if this questionnaire allows it, the right answers.', 'part']];
    }

    // ── viewer notes above the desk ──
    vm.viewer = function () {
        if (!vm.r) { return ''; }
        if (vm.isIns()) { return vm.r.student.instructor && +vm.r.student.instructor.id !== +me().id ? 'other' : 'own'; }
        if (vm.r.can.own_attempt) { return 'self'; }
        return staffNow() ? 'staff' : 'admin';
    };
    vm.insFirst = function () { var i = vm.r && vm.r.student.instructor; return i ? String(i.name || '').split(' ')[0] : ''; };
    vm.boNote = function () {
        if (vm.from !== 'bookout' || !vm.r) { return null; }
        var r = vm.r, n = r.why.next, ok = r.attempt.status === 'reviewed' && r.attempt.outcome === 'passed', first = r.student.first || 'the student';
        var reg = n && n.reg ? n.reg : 'their flight', at = n && n.at ? McFmt.time(n.at) : '';
        if (!ok) { return { ok: false, b: 'You came here from ' + first + '’s book-out for ' + reg + (at ? ' at ' + at : '') + '.', t: '' }; }
        if (vm.pre()) {
            var c = PrsWords.count(vm.psRows || []);
            return { ok: true, b: 'Passed: ' + PrsWords.words(vm.psRows || []) + ' before their first solo. Next, back to the book-out.', t: c.all ? 'It checks again, and the solo can be authorised there.' : 'It checks again, and still shows what is missing.' };
        }
        return { ok: true, b: 'Passed. Next, back to the book-out.', t: 'Its pre-solo list checks again and shows the questionnaire as met.' };
    };

    // ── the answers ──
    vm.filt = function (f) { vm.f = f; refresh(); };
    vm.toggle = function (row) {
        var was = row.open;
        vm.open[row.i] = !was; vm.ci = row.i;
        if (!was) { oneRender('anim', 'open:' + row.i); }
        refresh();
    };
    function oneRender(k, v) { vm[k] = v; $timeout(function () { if (vm[k] === v) { vm[k] = null; } }, 700); }
    vm.step = function (d) {
        var vis = vm.visible.map(function (x) { return x.i; });
        if (!vis.length) { return; }
        var at = vis.indexOf(vm.ci), nx = at < 0 ? (d > 0 ? 0 : vis.length - 1) : at + d;
        if (nx < 0 || nx >= vis.length) { return; }
        vm.ci = vis[nx]; refresh(); scrollTo('qrv-a-' + vm.ci);
    };
    vm.atStart = function () { var vis = vm.visible || []; return !vis.length || vm.ci === null || vm.ci === vis[0].i; };
    vm.atEnd = function () { var vis = vm.visible || []; return !vis.length || vm.ci === vis[vis.length - 1].i; };
    function scrollTo(id) {
        $timeout(function () {
            var el = document.getElementById(id);
            if (el && el.scrollIntoView) {
                var still = $window.matchMedia && $window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                /* 28 Nov 2026 (qreview usability): on a phone a tall answer or done card centred put its title under the header;
                   it starts just under it (scroll-margin), and an answer's mark buttons are then brought above the bottom bar */
                if (isPhone()) {
                    el.scrollIntoView({ block: 'start', behavior: 'auto' });
                    var mk = el.querySelector('.qrv-mark'), bar = document.querySelector('.qrv-bar');
                    if (mk && bar && mk.getBoundingClientRect().bottom > bar.getBoundingClientRect().top - 8) { mk.scrollIntoView({ block: 'end', behavior: 'auto' }); }
                } else { el.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); }
            }
        }, 30);
    }
    vm.nextMark = function () {
        var n = vm.r.questions.length, start = vm.ci === null ? 0 : vm.ci + 1;
        for (var k = 0; k < n; k++) {
            var i = (start + k) % n;
            if (stOf(vm.r.questions[i], vm.M[i]) === 'tomark') { vm.ci = i; vm.open[i] = true; if (vm.f !== 'tomark') { vm.f = 'all'; } oneRender('anim', 'open:' + i); refresh(); scrollTo('qrv-a-' + i); return; }
        }
        vm.toDec();
    };
    vm.toDec = function () {
        if (vm.sc.tomark) { vm.nextMark(); return; }
        if (isPhone()) { if (!vm.d.dec && vm.noPts()) { vm.d.dec = 'read'; } vm.sheet = true; refresh(); return; }
        scrollTo('qrv-dec');
    };
    function isPhone() { return $window.innerWidth <= 768; }

    // a mark: saved as it is pressed (E2), or held for the change of a decision (E4)
    function setMark(i, set, label) {
        var q = vm.r.questions[i], m = vm.M[i], before = angular.copy(m);
        angular.extend(m, set);
        vm.ci = i; vm.open[i] = true;
        oneRender('flash', i);
        refresh();
        if (vm.d.changing) { keepChange(q, set); return; }
        var body = set.by === 'auto' ? { auto: true } : { points: set.points };
        QrvData.mark(aid, q.id, body).then(function (d) {
            if (dead) { return; }
            if (!d || d.success === false) { angular.extend(m, before); refresh(); refused(d, 'The mark was not saved.'); return; }
            applyAnswer(i, d);
            if (label) { ToastService.success(label, ''); }
        });
    }
    function keepChange(q, set) {
        var c = vm.changes[q.id] || { question_id: q.id };
        if (set.by === 'auto') { delete c.points; c.auto = true; }
        else if (set.points !== undefined) { delete c.auto; c.points = set.points; }
        if (set.comment !== undefined) { c.comment = set.comment; }
        vm.changes[q.id] = c;
    }
    function applyAnswer(i, d) {
        var q = vm.r.questions[i];
        if (d.answer) {
            q.answer = d.answer;
            var keepC = vm.M[i].comment;
            vm.M[i] = baseMark(q);
            if (timers[q.id]) { vm.M[i].comment = keepC; }   // a comment still being typed stays as typed
        }
        if (d.version != null) { vm.r.version = d.version; }
        refresh();
    }
    function refused(d, fallback) {
        var e = d && d.error, msg = (d && d.message) || fallback;
        if (['DECIDED', 'OWN_ATTEMPT', 'NOT_SUBMITTED', 'ATTEMPT_CHANGED', 'UNMARKED', 'OUTCOME_REQUIRED', 'CANT_UNDECIDE', 'NOT_DECIDED', 'FORBIDDEN', 'NOT_A_MEMBER', 'NOT_FOUND', 'VALIDATION_ERROR', 'NOT_AVAILABLE', 'SAVE_FAILED', 'NOTHING_CHANGED'].indexOf(e) > -1) {
            ToastService.warning('Not saved', msg);
            if (e === 'DECIDED' || e === 'OWN_ATTEMPT' || e === 'NOT_SUBMITTED') { load(true); }
        }
    }
    vm.mark = function (row, kind) {
        if (!vm.canMark() || !row.btns) { return; }
        var q = row.q, pts = +q.points, m = row.m;
        var p = kind === 'right' ? pts : kind === 'wrong' ? 0 : (+m.points > 0 && +m.points < pts ? +m.points : pts - 1);
        setMark(row.i, { points: p, by: 'instructor' });
    };
    vm.partBy = function (row, d) {
        if (!vm.canMark()) { return; }
        var pts = +row.q.points, v = Math.max(1, Math.min(pts - 1, (+row.m.points || 0) + d));
        setMark(row.i, { points: v, by: 'instructor' });
    };
    vm.ovrOn = function (row) { vm.ovr[row.i] = true; vm.open[row.i] = true; vm.ci = row.i; refresh(); };
    vm.unOvr = function (row) { vm.ovr[row.i] = false; setMark(row.i, { points: +row.m.auto, by: 'auto' }, 'The automatic mark is back'); };
    vm.cmtOpen = function (row) {
        vm.cmtOn[row.i] = true; vm.ci = row.i; refresh();
        $timeout(function () { var el = document.getElementById('qrv-c-' + row.i); if (el) { el.focus(); } }, 30);
    };
    vm.cmtChange = function (row) {
        var q = row.q, i = row.i, v = vm.M[i].comment;
        vm.sc = score(vm.M);
        if (vm.d.changing) { keepChange(q, { comment: v }); return; }
        if (timers[q.id]) { $timeout.cancel(timers[q.id]); }
        timers[q.id] = $timeout(function () { saveComment(i); }, 700);
    };
    function saveComment(i) {
        var q = vm.r.questions[i], v = vm.M[i].comment;
        delete timers[q.id];
        return QrvData.mark(aid, q.id, { comment: v }).then(function (d) {
            if (dead) { return; }
            if (!d || d.success === false) { refused(d, 'The comment was not saved.'); return; }
            if (d.version != null) { vm.r.version = d.version; }
            if (d.answer) { vm.r.questions[i].answer = d.answer; }
        });
    }
    vm.notesChange = function () {
        if (vm.d.changing) { return; }
        vm.notesSt = '';
        if (notesTimer) { $timeout.cancel(notesTimer); }
        notesTimer = $timeout(saveNotes, 800);
    };
    function saveNotes() {
        notesTimer = null;
        var v = vm.notes;
        return QrvData.notes(aid, v).then(function (d) {
            if (dead) { return; }
            if (!d || d.success === false) { vm.notesSt = 'Not saved: ' + ((d && d.message) || 'try again') + ' '; ToastService.handledInline(); return; }
            if (d.version != null) { vm.r.version = d.version; }
            vm.notesSt = 'Saved. ';
        });
    }
    vm.cmpSet = function () { refresh(); };

    // ── the ONE decision ──
    vm.pre = function () { return !!(vm.r && vm.r.why.presolo && vm.r.presolo); };
    function choices() {
        var r = vm.r, first = r.student.first || 'The student';
        if (vm.noPts()) { return [{ k: 'read', t: 'Mark it read', ic: 'fa-check', s: first + ' sees your notes and comments', key: 'read' }]; }
        return [{ k: 'passed', t: 'Passed', ic: 'fa-check-double', key: 'pass', s: vm.pre() && vm.psRows ? 'Clears ' + first + '’s pre-solo questionnaire: ' + PrsWords.words(simRows('passed')) + ' before their first solo' : first + ' sees Passed with their result' },
            { k: 'not_passed', t: 'Not passed', ic: 'fa-times', key: 'fail', s: first + ' is asked to take it again' }];
    }
    vm.decide = function (v) {
        if (!vm.isIns() || vm.sc.tomark || vm.d.saving) { return; }
        vm.d.dec = v; vm.d.sure = false;
        if (v === 'not_passed') { vm.d.retake = true; }
        refresh();
        /* 28 Nov 2026 (qreview usability): the card grows downwards as a decision is chosen; on a computer its button comes into view
           (the rail scrolls on its own when it is taller than the screen: .ta-rail--fit). Phones decide in the sheet. */
        if (!isPhone()) { inView('.qrv-dec .qrv-rec, .qrv-dec .qrv-sure'); }
    };
    /* the decision's button, or the "Record it?" ask that takes its place, brought into view inside the fitting rail or the
       phone's sheet (29 Nov 2026, qreview polish: the ask opened below the rail's edge, its "Yes" out of sight) */
    function inView(sel) {
        $timeout(function () {
            var b = document.querySelector(sel);
            var still = $window.matchMedia && $window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (b && b.scrollIntoView) { b.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }); }
        }, 40);
    }
    vm.sheetOpen = function (v) { vm.decide(v); if (vm.d.dec) { vm.sheet = true; } };
    vm.sheetClose = function () { if (vm.d.saving) { return; } vm.sheet = false; };
    vm.unsure = function () { vm.d.sure = false; };
    vm.toggleSw = function () { refresh(); };
    function nowWord(dec) { return dec === 'passed' ? 'Passed' : dec === 'not_passed' ? 'Not passed' : dec === 'read' ? 'Read' : 'Reviewed, no pass or fail'; }
    function wasWord() {
        var a = vm.r.attempt;
        if (a.status !== 'reviewed') { return vm.noPts() ? 'Waiting for you to read it' : 'Waiting for review'; }
        return vm.noPts() ? 'Read' : a.outcome === 'passed' ? 'Passed' : a.outcome === 'not_passed' ? 'Not passed' : 'Reviewed';
    }
    function simRows(dec) {
        var rows = angular.copy(vm.psRows || []);
        rows.forEach(function (x) { if (x.kind === 'questionnaire' && isThis(x)) { x.st = dec === 'passed' ? 'met' : 'notpassed'; } });
        return rows;
    }
    function isThis(x) { return (x.f && +x.f.attempt_id === aid) || +x.questionnaire_id === +(vm.r && vm.r.questionnaire.id) || (vm.r && vm.r.presolo && +x.id === +vm.r.presolo.requirement_id); }
    /* this attempt's row in "Before <first>'s first solo" follows the marks as they are made: its "1 written answer waits for
       review" and its button ("Mark it, then decide" → "Decide it") were the read made on opening, while the Needs-you strip and
       the score moved at once (polish fix 29 Nov 2026, Fable 5.2 look should-fix 1). Whenever the count to mark changes, a new
       rows array (`tm` = the count it was drawn with), so <prs-view> and <prs-mini> draw the row and its button again; the
       sentence's count changes only on the row that IS this attempt (its facts name it), never another attempt's */
    function psLive(sc) {
        var rows = vm.psRows;
        if (!rows || !vm.r || vm.r.attempt.status !== 'submitted' || vm.d.done || rows.tm === sc.tomark) { return; }
        var moved = false, next = rows.map(function (x) {
            if (x.kind !== 'questionnaire' || x.st !== 'review' || !x.f || +x.f.attempt_id !== aid || +x.f.left === sc.tomark) { return x; }
            moved = true;
            return angular.extend({}, x, { f: angular.extend({}, x.f, { left: sc.tomark }) });
        });
        if (rows.tm === undefined && !moved) { rows.tm = sc.tomark; return; }   /* the read just made: drawn as it is */
        next.tm = sc.tomark;
        vm.psRows = next;
    }
    function fx() {
        var r = vm.r, a = r.attempt, d = vm.d, dec = d.dec, sc = vm.sc, first = esc(r.student.first || 'The student'), noPts = vm.noPts(), sent = a.released || d.send;
        var rows = [], eff = [], was = wasWord(), now = nowWord(dec);
        rows.push(['This attempt', was === now ? '' : was, now]);
        if (vm.pre() && dec !== 'reviewed' && vm.psRows) {
            /* the row as it reads now: it may read ANOTHER attempt (one sent in from a link that named no lesson, or the lesson's
               retake beside it): then its own word, "Met" → "Not passed" (29 Nov 2026, polish fix qreview round 2: it said
               "Waiting for review → Not passed" while the first solo was Met on a Passed of the other attempt) */
            var qr = (vm.psRows || []).filter(function (x) { return x.kind === 'questionnaire' && isThis(x); })[0];
            var b4q = a.status === 'reviewed' ? (a.outcome === 'passed' ? 'Met' : 'Not passed') : 'Waiting for review', afq = dec === 'passed' ? 'Met' : 'Not passed';
            if (qr && qr.f && +qr.f.attempt_id > 0 && +qr.f.attempt_id !== aid && PrsWords.WORD[qr.st]) { b4q = qr.st === 'review' ? 'Waiting for review' : PrsWords.WORD[qr.st][1]; }
            rows.push(['Pre-solo questionnaire', b4q === afq ? '' : b4q, afq]);
            var b4 = PrsWords.words(vm.psRows), af = PrsWords.words(simRows(dec));
            rows.push(['Before ' + first + '’s first solo', b4 === af ? '' : b4, af]);
        }
        if (dec === 'not_passed' && d.retake) { rows.push(['A fresh attempt', '', 'Set for ' + first]); }
        var sees = noPts ? 'Your notes and comments' : (dec === 'passed' ? 'Passed' : dec === 'not_passed' ? 'Not passed' : 'The score') + ', ' + num(sc.got) + ' of ' + num(sc.max);
        if (!d.changing) { rows.push(['What ' + first + ' sees', a.released && !noPts ? 'The score, ' + num(sc.got) + ' of ' + num(sc.max) : 'Waiting for their instructor', sent ? sees : 'Nothing yet']); }
        if (dec === 'passed' && vm.pre() && vm.psRows) {
            var sim = simRows('passed'), c = PrsWords.count(sim), au = authOf(), today = au && au.today;
            eff.push(c.all ? [null, 'ok', 'Everything is then in place for ' + first + '’s first solo: ' + (au && !au.you && au.by ? esc(au.by) + ' authorises' : 'you authorise') + ' it explicitly before the flight' + (today ? ' today' : '') + ', on the brief or at the book-out. Both show the same list.']
                : [null, 'careful', esc(PrsWords.left(sim, { first: r.student.first || 'The student', auth: au })) + ' The brief and the book-out show the same list.']);
        }
        if (dec === 'not_passed' && vm.pre()) { eff.push([null, 'careful', first + ' can’t fly the first solo until they pass a new attempt: the checklist on the brief and the book-out shows Not passed.']); }
        if (dec === 'not_passed') {
            eff.push(d.retake ? ['fa-redo', 'ok', 'A fresh attempt waits in their Training › To do. This one stays in their history, and the next time you mark, you see the two side by side.']
                : [null, 'careful', 'No fresh attempt is set. You can set one later from here or from Questionnaires.']);
        }
        if (d.changing) {
            if (a.released) { eff.push([null, 'careful', first + ' sees the change straight away: their result was sent ' + esc(W.day(a.on)) + '.']); }
            var nx = r.why.next;
            if (nx && nx.kind === 'flown') { eff.push([null, 'quiet', first + ' flew their first solo ' + esc(W.day(nx.at)) + (nx.instructor ? ' with ' + esc(nx.instructor) : '') + ': that flight stays as flown.']); }
            eff.push(['fa-history', 'quiet', 'The history keeps both decisions, with who made them and when.']);
        } else if (sent) {
            var extra = [].concat(String(vm.notes || '').trim() ? ['your notes'] : [], sc.cm ? [pl(sc.cm, 'comment')] : []);
            eff.push(['fa-paper-plane', 'ok', first + ' sees ' + (noPts ? (extra.length ? extra.join(' and ') : 'that you have read it')
                : (a.released ? 'your decision beside the score they already have' : num(sc.got) + ' of ' + num(sc.max) + ' (' + sc.pct + '%)') + (extra.length ? ', ' + extra.join(' and ') : '')) + ', in My Account › Training › Questionnaires.']);
            if (!noPts) {
                eff.push(r.questionnaire.show_answers ? ['fa-eye', 'ok', 'They see the right answers: this questionnaire shows them once the result is out.']
                    : ['fa-eye-slash', 'quiet', 'The right answers stay hidden from them: this questionnaire is set that way (admins change it in Courses).']);
            }
            eff.push(['fa-envelope', 'quiet', 'No e-mail is sent.']);
        } else { eff.push(['fa-pause', 'careful', first + ' sees nothing yet. Send the result from this page when you are ready.']); }
        if (vm.viewer() === 'other') { eff.push(['fa-user', 'quiet', 'Recorded under your name. ' + esc(r.student.instructor.name) + ' sees it on ' + first + '’s questionnaires.']); }
        var plain = r.student.first || 'The student';
        var btn = d.changing ? 'Change it to ' + now
            : dec === 'read' ? 'Mark it read' + (sent && !a.released ? ' and send it to ' + plain : '')
            : dec === 'reviewed' ? 'Mark it reviewed' + (sent && !a.released ? ' and send it to ' + plain : '')
            : 'Record ' + now + (dec === 'not_passed' && d.retake ? ', set a fresh attempt' : '') + (sent && !a.released ? (dec === 'not_passed' ? ' and tell ' + plain : ' and send it to ' + plain) : '');
        var steps = ['Saving your marks', 'Recording ' + now].concat(dec === 'not_passed' && d.retake ? ['Setting a fresh attempt'] : [], sent && !a.released && !d.changing ? ['Sending ' + plain + ' the result'] : []);
        var short = d.changing ? 'Change it to ' + now : dec === 'read' ? 'Mark it read' : dec === 'reviewed' ? 'Mark it reviewed' : 'Record ' + now;
        return { rows: rows, eff: eff, btn: btn, short: short, steps: steps, now: now };
    }
    vm.sureWords = function () { return 'Passed clears ' + (vm.r.student.first || 'the student') + '’s pre-solo questionnaire for the first solo' + (vm.pre() && vm.psRows ? ': then ' + PrsWords.words(simRows('passed')) : '') + '.'; };
    vm.record = function (sure) {
        var r = vm.r, d = vm.d;
        if (!d.dec || d.saving || !vm.isIns() || vm.sc.tomark) { return; }
        if (vm.pre() && d.dec === 'passed' && !sure && !d.changing) { d.sure = true; inView(vm.sheet ? '.qrv-sheet .qrv-sure' : '.qrv-dec .qrv-sure'); return; }
        var f = fx(), changed = !!d.changing, was = r.attempt.outcome;
        d.saving = f.steps; d.step = 0; d.sure = false;
        $rootScope.taRunwayInline = ($rootScope.taRunwayInline || 0) + 1;
        if (tick) { $interval.cancel(tick); }
        tick = $interval(function () { if (d.step < d.saving.length - 1) { d.step++; } }, 480);
        if (notesTimer) { $timeout.cancel(notesTimer); notesTimer = null; }
        var marks = [];
        if (changed) { angular.forEach(vm.changes, function (c) { marks.push(c); }); }
        else { Object.keys(timers).forEach(function (qid) { $timeout.cancel(timers[qid]); delete timers[qid]; var i = indexOfQ(qid); if (i > -1) { marks.push({ question_id: +qid, comment: vm.M[i].comment }); } }); }
        var body = { decision: d.dec, send: changed ? !!r.attempt.released : (r.attempt.released ? true : !!d.send), retake: d.dec === 'not_passed' && !!d.retake, notes: vm.notes || '', expect: r.version };
        if (marks.length) { body.marks = marks; }
        var t0 = Date.now();
        QrvData.decide(aid, body).then(function (res) {
            var wait = Math.max(0, 900 - (Date.now() - t0));
            $timeout(function () {
                if (tick) { $interval.cancel(tick); tick = null; }
                $rootScope.taRunwayInline = Math.max(0, ($rootScope.taRunwayInline || 1) - 1);
                if (dead) { return; }
                if (!res || res.success === false) {
                    d.saving = null;
                    if (res && res.error === 'ATTEMPT_CHANGED' && res.review) { take(res.review); vm.d = fresh(); ToastService.warning('Changed meanwhile', res.message || 'Someone else changed this attempt while you had it open.'); return; }
                    if (res && res.error === 'UNMARKED') { ToastService.warning('Not recorded', res.message); refresh(); return; }
                    if (res && res.error === 'NOTHING_CHANGED') { ToastService.warning('Nothing changed', res.message); vm.unchange(); return; }
                    refused(res, 'The decision could not be recorded. Nothing was saved.');
                    refresh();
                    return;
                }
                d.step = d.saving.length - 1;
                take(res.review);
                var nd = fresh(), out = res.review.attempt.outcome;
                nd.done = { outcome: out, decision: body.decision, at: McFmt.ymd(McFmt.nowDate()) + ' ' + McFmt.p2(McFmt.nowDate().getHours()) + ':' + McFmt.p2(McFmt.nowDate().getMinutes()), by: (res.review.attempt.by && res.review.attempt.by.name) || myName(), retake: !!(res.retake && res.retake.set), changed: changed, was: was };
                vm.d = nd; vm.sheet = false;
                oneRender('anim', 'done');
                refresh();
                if (vm.pre()) { loadPresolo(true); }
                scrollTo('qrv-dec');
                /* 28 Nov 2026 (qreview usability): the pressed button went with the card; the keyboard carries on from the done card
                   (it is aria-live), not from the top of the page */
                $timeout(function () {
                    var ae = document.activeElement, dc = document.querySelector('.qrv-done');
                    if (dc && (!ae || ae === document.body || !document.body.contains(ae))) { dc.setAttribute('tabindex', '-1'); try { dc.focus({ preventScroll: true }); } catch (e) { dc.focus(); } }
                }, 60);
                var a = res.review.attempt;
                ToastService.success(f.now + (changed ? ': changed' : ': recorded'), a.released && !changed ? (r.student.first || 'The student') + ' has the result.' : '');
            }, wait);
        });
    };
    function indexOfQ(qid) { var i = -1; vm.r.questions.forEach(function (q, k) { if (String(q.id) === String(qid)) { i = k; } }); return i; }
    vm.change = function () {
        if (!vm.r.can.change && !vm.d.done) { return; }
        vm.d.wasDone = vm.d.done; vm.d.done = null; vm.d.changing = true; vm.d.sure = false;
        vm.d.dec = vm.noPts() ? 'read' : (vm.r.attempt.outcome || 'passed');
        vm.changes = {};
        refresh();
        if (isPhone()) { vm.sheet = true; }
    };
    vm.unchange = function () {
        vm.d.changing = false; vm.d.dec = null; vm.d.done = vm.d.wasDone || null; vm.d.wasDone = null; vm.sheet = false;
        vm.M = vm.r.questions.map(baseMark); vm.changes = {}; vm.ovr = {};
        refresh();
    };
    vm.send = function () {
        var r = vm.r;
        if (!r || r.attempt.released) { return; }
        QrvData.send(aid).then(function (res) {
            if (dead) { return; }
            if (!res || res.success === false) { refused(res, 'The result was not sent.'); return; }
            var keep = vm.d.done;
            take(res.review);
            vm.d = fresh(); vm.d.done = keep;
            refresh();
            ToastService.success('Sent: ' + (r.student.first || 'the student') + ' has the result now', '');
        });
    };
    vm.nextOne = function () {
        var n = vm.r && vm.r.queue && vm.r.queue.next;
        if (n) { $state.go('dashboard.v2.instructor_questionnaire_review', { attempt_id: n.attempt_id, from: vm.from, booking_id: null }); }
    };
    vm.retry = function () { load(); };
    vm.waitingLeft = function () { var q = vm.r && vm.r.queue; return q ? +q.waiting || 0 : 0; };

    // the decided card's history, in sentences
    vm.histLine = function (h) {
        var first = vm.r.student.first || 'The student', by = h.by_name || 'An instructor', o = function (k) { return k === 'passed' ? 'Passed' : k === 'not_passed' ? 'Not passed' : k === 'read' ? 'read' : 'reviewed'; };
        if (h.kind === 'submitted') { return { ic: 'fa-paper-plane', t: (h.by_name || first) + ' submitted it' }; }
        if (h.kind === 'marked') {
            var parts = [].concat(h.count ? ['the ' + (h.count === 1 ? 'written answer' : pl(h.count, 'written answer'))] : [], h.changed ? [pl(h.changed, 'automatic mark') + ' changed'] : []);
            return { ic: 'fa-pen', t: by + ' marked ' + (parts.length ? parts.join(' and ') : 'the answers') };
        }
        if (h.kind === 'decided') {
            var w = h.outcome === 'passed' || h.outcome === 'not_passed' ? 'recorded ' + o(h.outcome) : h.outcome === 'read' ? 'marked it read' : 'marked it reviewed';
            var tail = [].concat(h.retake ? ['set a fresh attempt'] : [], h.released ? ['sent ' + first + ' the result'] : []);
            return { ic: h.outcome === 'not_passed' ? 'fa-times' : 'fa-check-double', t: by + ' ' + w + (tail.length === 2 ? ', ' + tail[0] + ' and ' + tail[1] : tail.length ? ' and ' + tail[0] : '') };
        }
        if (h.kind === 'changed' && h.previous === h.outcome) { return { ic: 'fa-pen', t: by + ' changed the marks and kept ' + o(h.outcome) + (h.released ? ', and sent ' + first + ' the result' : '') }; }
        if (h.kind === 'changed') { return { ic: 'fa-pen', t: by + ' changed the decision from ' + o(h.previous) + ' to ' + o(h.outcome) }; }
        if (h.kind === 'sent') { return { ic: 'fa-paper-plane', t: by + ' sent ' + first + ' the result' }; }
        if (h.kind === 'retake') { return { ic: 'fa-redo', t: by + ' set a fresh attempt' }; }
        return { ic: 'fa-circle', t: by };
    };
    vm.madeWord = function () { var a = vm.r.attempt; return vm.noPts() ? 'Read' : a.outcome === 'passed' ? 'Passed' : a.outcome === 'not_passed' ? 'Not passed' : 'Reviewed'; };
    vm.headPill = function () {
        var a = vm.r.attempt, noPts = vm.noPts();
        if (a.status !== 'reviewed') { return { tone: 'warn', label: noPts ? 'To read' : 'To review', icon: 'fa-inbox' }; }
        if (noPts) { return { tone: 'good', label: 'Read', icon: 'fa-check' }; }
        return a.outcome === 'passed' ? { tone: 'good', label: 'Passed', icon: 'fa-check-double' } : a.outcome === 'not_passed' ? { tone: 'bad', label: 'Not passed', icon: 'fa-times' } : { tone: 'good', label: 'Reviewed', icon: 'fa-check' };
    };
    vm.doneTitle = function () { var n = vm.d.done; if (!n) { return ''; } return (vm.noPts() ? 'Marked read' : n.outcome === 'passed' ? 'Passed' : n.outcome === 'not_passed' ? 'Not passed' : 'Marked reviewed') + (n.changed ? ' · changed' : ' · recorded'); };
    vm.doneEff = function () {
        var n = vm.d.done, a = vm.r.attempt, first = esc(vm.r.student.first || 'The student'), eff = [];
        if (!n) { return []; }
        if (n.retake) { eff.push(['fa-redo', 'ok', 'A fresh attempt is in ' + first + '’s Training › To do.']); }
        eff.push(a.released ? ['fa-paper-plane', 'ok', first + ' has the result in My Account › Training › Questionnaires.'] : ['fa-pause', 'careful', first + ' has not had the result yet.']);
        if (!n.changed) { var w = vm.waitingLeft(); eff.push(['fa-inbox', 'quiet', 'It left the review list' + (w ? ': ' + w + ' more waiting for you.' : '.')]); }
        return eff;
    };
    vm.whenWord = function (dt) { return W.when(dt); };
    vm.dayWord = function (dt) { return W.day(dt); };
    vm.secsWord = function (s) { return W.secs(s); };
    vm.prevBy = function () { return nameOf(vm.r.previous && vm.r.previous.by); };
    /* "last time" is said as it is (final fix, 29 Nov 2026, finding 4): an attempt still waiting for review is "To review", its score
       only the answers marked so far; a decided one its decision. The read's status / decision / to_mark (an older read: outcome) */
    vm.prevWaits = function () { var p = vm.r.previous; return !!(p && p.status === 'submitted'); };
    vm.prevScore = function () {
        var p = vm.r.previous, s = p && p.score;
        return s ? num(s.got) + ' of ' + num(s.max) + ' (' + s.pct + '%)' + (vm.prevWaits() && +p.to_mark ? ' so far' : '') : '';
    };
    vm.prevState = function () {
        var p = vm.r.previous, d = p ? p.decision || p.outcome : null;
        if (!p) { return ''; }
        if (vm.prevWaits()) { return 'not reviewed yet' + (+p.to_mark ? ' · ' + pl(+p.to_mark, 'written answer') + ' to mark' : ''); }
        return d === 'not_passed' ? 'Not passed' : d === 'passed' ? 'Passed' : d === 'read' ? 'Read' : 'Reviewed';
    };
    vm.prevPill = function () {
        var p = vm.r.previous, d = p ? p.decision || p.outcome : null;
        if (vm.prevWaits()) { return { tone: 'ta-pill--warn', icon: 'fa-inbox', t: 'To review' }; }   /* the attempt's own status pill (above) */
        return d === 'not_passed' ? { tone: 'ta-pill--bad', icon: 'fa-times', t: 'Not passed' } : { tone: 'ta-pill--good', icon: 'fa-check-double', t: vm.prevState() };
    };
    /* its number as its own review shows it (attNo's rule): with no lesson or course, the student's count of this questionnaire */
    vm.prevNo = function () {
        var p = vm.r && vm.r.previous, sb = p ? +p.sent_before || 0 : 0;
        if (!p) { return 1; }
        return p.attached === false && sb >= +p.n ? sb + 1 : +p.n;
    };
    vm.sentWord = function () { var a = vm.r.attempt; return a.on ? 'Sent to ' + (vm.r.student.first || 'the student') + ' ' + W.day(a.on) + '.' : 'Sent to ' + (vm.r.student.first || 'the student') + '.'; };
    vm.whyNext = function () {
        var n = vm.r.why.next;
        if (!n) { return ''; }
        var at = n.at ? W.when(n.at) : '', withI = n.instructor ? ' with ' + n.instructor : '', reg = n.reg ? ', ' + n.reg : '';
        var lesson = W.lessonName(n.lesson_code, n.lesson);
        if (n.kind === 'first_solo') { return 'First solo: ' + at + withI + reg; }
        if (n.kind === 'next_lesson') { return 'Next lesson: ' + at + (lesson ? ', ' + lesson : ''); }
        if (n.kind === 'flown') { return 'Flew their first solo ' + W.day(n.at) + withI; }
        return (n.label || 'Next booking') + ': ' + at + withI + reg;
    };
    vm.whySlot = function () {
        var w = vm.r.why, at = w.attach || {}, t = at.type === 'course' ? 'the ' + ((w.course && w.course.short) || at.title || 'course') : W.lessonName(at.number, at.title);
        if (!at.type) { return 'Taken on its own, not for a lesson'; }   /* no attachment: it read "Before" and nothing (29 Nov 2026) */
        return (w.timing === 'post' ? 'After ' : 'Before ') + t;
    };
    /* the attempt's number: its own lesson's or course's count; with neither, the student's own count of this questionnaire (the
       server's sent_before: it read "Attempt 1 · the first" after two sent in for the lesson; 29 Nov 2026) */
    vm.attNo = function () {
        var r = vm.r, a = r && r.attempt, sb = a ? +a.sent_before || 0 : 0;
        if (!a) { return 1; }
        return !attachOf(r).type && sb >= +a.n ? sb + 1 : +a.n;
    };
    vm.whySet = function () {
        var s = vm.r.why.set;
        if (!s) { return ''; }
        return (s.retake ? 'Set again as a retake' : 'Set') + ' by ' + (s.by || 'an instructor') + (s.on ? ' on ' + McFmt.day(s.on) : '');
    };
    vm.whyDue = function () { var s = vm.r.why.set; return s && s.due ? ' · due ' + W.when(s.due).replace(/ at.*/, '') : ''; };

    // ── before the first solo: the shared list (js/v2/presolo/presolo.js) with this page's actions ──
    function loadPresolo(flash) {
        var r = vm.r;
        vm.psUnset = false;
        if (!r) { return; }
        var p = r.presolo, attach = r.why.attach || {};
        if (!p && !(attach.solo && r.why.course)) { vm.ps = null; vm.psRows = null; return; }
        var club = p ? p.club_id : r.club.id, course = p ? p.course_id : r.why.course.id;
        PrsData.status(club, r.student.id, course, { date: p ? p.date : McFmt.today() }).then(function (s) {
            if (dead || !s || s.success === false) { return; }
            if (!p) { vm.psUnset = !(s.requirements && s.requirements.length); vm.ps = null; vm.psRows = null; return; }
            var rows = PrsWords.fromStatus(s);
            rows.forEach(function (x) { if (x.kind === 'questionnaire' && isThis(x)) { x.f = angular.extend({}, x.f, { self: true }); } });
            vm.ps = s; vm.psRows = rows;
            vm.psAuth = authOf();
            if (flash) { var q = rows.filter(function (x) { return x.kind === 'questionnaire' && isThis(x); })[0]; if (q) { oneRender('psIn', q.id); } }
            refresh();
        });
    }
    function authOf() {
        var r = vm.r, s = vm.ps || {}, a = s.authorisation, nx = r.why.next, ins = r.student.instructor, today = !!(nx && nx.at && McFmt.daysFrom(nx.at) === 0);
        var by = (nx && nx.instructor) || (ins && ins.name) || null, you = !!(ins && +ins.id === +me().id) || (nx && nx.instructor && nx.instructor === myName());
        return { by: by, you: you, where: 'later', today: today, done: a ? { at: a.at || a.authorised_at, met: a.met, by: a.by || a.name, name: a.name } : null };
    }
    /* a row's buttons, and (review finding 10) its read-only line when the viewer has no button there: <prs-view> draws an act
       with `note` as the quiet locked line (.prs-lock), as the mockup's qrv-ps__ro */
    vm.psActs = function (row) {
        var acts = psButtons(row), ro = acts.length ? '' : vm.psRo(row);
        if (ro) {
            acts = [{ note: true, label: ro, icon: (row.kind === 'age' || row.kind === 'hours') && row.st !== 'nodob' ? 'fa-magic' : row.kind === 'licence' && row.st === 'missing' ? 'fa-info-circle' : 'fa-lock' }];
        }
        return acts;
    };
    function psButtons(row) {
        var r = vm.r, ins = vm.isIns(), adm = vm.viewer() === 'admin' || vm.viewer() === 'staff';
        if (row.kind === 'medical') { return (ins || adm) && vm.opensStudent() ? [{ label: 'View medical', icon: 'fa-heartbeat', act: 'med' }] : []; }
        if (row.kind === 'exam' && row.st !== 'met') { return adm ? [{ label: 'Enter the result', icon: 'fa-pen', act: 'exam', primary: true }, { label: 'Exams & forms', icon: 'fa-graduation-cap', act: 'exams' }] : []; }
        if ((row.kind === 'signoff' || row.kind === 'lessons') && row.st !== 'met') { return ins ? [{ label: 'Sign off now', icon: 'fa-signature', act: 'sign', primary: true }] : []; }
        if (row.kind === 'questionnaire' && isThis(row) && row.st === 'review' && vm.canMark()) { return [{ label: vm.sc.tomark ? 'Mark it, then decide' : 'Decide it', icon: vm.sc.tomark ? 'fa-pen' : 'fa-gavel', act: 'decide', primary: true }]; }
        return [];
    }
    vm.psRo = function (row) {
        var ins = vm.isIns(), first = vm.r.student.first || 'The student';
        if (row.kind === 'exam' && row.st !== 'met' && ins) { return 'An admin enters exam results.'; }
        if ((row.kind === 'signoff' || row.kind === 'lessons') && row.st !== 'met' && !ins) { return 'An instructor signs this off.'; }
        if (row.kind === 'licence' && row.st === 'unchecked') { return 'An admin checks licences.'; }
        if (row.kind === 'licence' && row.st === 'missing') { return first + ' adds it in My Account › Licences; an admin then checks it.'; }
        if (row.kind === 'age' && row.st === 'nodob') { return 'An admin enters the date of birth.'; }
        if (row.kind === 'age' && row.st !== 'met') { return 'Ticks itself from the date of birth, on the day.'; }
        if (row.kind === 'hours' && row.st !== 'met') { return 'Ticks itself from the logbook as they fly.'; }
        return '';
    };
    vm.psAct = function (row, act) {
        var r = vm.r, club = r.presolo ? r.presolo.club_id : r.club.id, course = r.presolo ? r.presolo.course_id : null;
        if (act === 'med') { PrsSheets.medical({ club: club, user: r.student.id, course_id: course, first: r.student.first, name: r.student.name }); return; }
        if (act === 'exam') {
            var c = PrsWords.count(vm.psRows || []);
            PrsSheets.examResult({ club: club, user: r.student.id, course_id: course, exam_id: row.exam_id, exam: String(row.name || '').replace(/ exam$/, ''), pass: row.pass_mark != null ? row.pass_mark : (row.f && row.f.pass),
                first: r.student.first, before: c.met + ' of ' + c.of + ' met', after: (c.met + 1) + ' of ' + c.of + ' met' }).then(function (res) { if (res && res.saved) { loadPresolo(); oneRender('psIn', row.id); } });
            return;
        }
        if (act === 'exams') { $state.go('dashboard.v2.instructor_students', { club_id: club, student_id: r.student.id, course_id: course, tab: 'exams' }); return; }
        if (act === 'sign') {
            SoloRequirementsService.SignOff({ club_id: club, user_id: r.student.id, requirement_id: row.id }).then(function (res) {
                if (res && res.success) { ToastService.success('Signed off on ' + (r.student.first || 'the student') + '’s record, under your name', ''); loadPresolo(); oneRender('psIn', row.id); return; }
                ToastService.error('Not signed off', (res && res.message && angular.isString(res.message) ? res.message : '') || 'The sign-off could not be recorded. Try again.');
            });
            return;
        }
        if (act === 'decide') { vm.toDec(); }
    };
    /* an attempt opened with no attachment (a questionnaire started from a link that carried none) reads why.attach = null: the
       page opens as usual, with no link to a brief (polish fix 29 Nov 2026, Fable 5.2 solo e2e M1a: the review never loaded) */
    function attachOf(r) { return (r && r.why && r.why.attach) || {}; }
    vm.briefLink = function () {
        var r = vm.r, n = r.why.next;
        if (!n || !n.booking_id || attachOf(r).type !== 'lesson' || !n.at || McFmt.daysFrom(n.at) < 0) { return null; }
        return { today: McFmt.daysFrom(n.at) === 0, t: (r.student.first || 'Their') + '’s ' + (McFmt.daysFrom(n.at) === 0 ? 'brief for today' : 'next brief') };
    };
    vm.goBrief = function () { var r = vm.r; $state.go('dashboard.v2.instructor_briefing_lesson', { booking_id: r.why.next.booking_id, lesson_id: attachOf(r).id, club_id: r.club.id }); };
    vm.goRecord = function () { var r = vm.r; $state.go('dashboard.v2.instructor_students', { club_id: r.club.id, student_id: r.student.id, course_id: r.why.course ? r.why.course.id : null, tab: 'presolo' }); };
    vm.canSetReqs = function () { return vm.viewer() === 'admin' || vm.viewer() === 'staff' || inList((me().access || {}).manager, vm.r.club.id); };
    // the student's brief, medical and record open for the club's instructors, admins, super admins and ToAviate staff; a holder of
    // the retired "Admin staff" grant reads this review but each of those pages refuses them, so no button leads there (29 Nov 2026,
    // polish carry-over; Fable 5.2 solo confirm nit)
    vm.opensStudent = function () {
        var r = vm.r, a = me().access || {}, c = r && r.club ? r.club.id : 0;
        return !!r && (vm.isIns() || staffNow() || inList(a.manager, c) || inList(a.super_admin, c));
    };

    // ── "See it as <first> will" ──
    vm.preview = function () {
        var r = vm.r, d = vm.d, dec = d.dec || r.attempt.outcome || (r.attempt.status === 'reviewed' ? 'reviewed' : null), sc = vm.sc, first = r.student.first || 'The student';
        var head = vm.noPts() ? 'Your notes and comments' : (dec === 'passed' ? 'Passed' : dec === 'not_passed' ? 'Not passed' : dec === 'reviewed' || r.attempt.status === 'reviewed' ? 'Reviewed' : 'Once you decide') + ' · ' + num(sc.got) + ' of ' + num(sc.max) + ' (' + sc.pct + '%)';
        vm.pv = { head: head, before: !(d.dec || r.attempt.status === 'reviewed'), first: first,
            rows: vm.rows.map(function (x) {
                var q = x.q, sel = (q.answer && q.answer.selected) || [];
                var yours = q.type === 'mc' ? (q.options || []).filter(function (o) { return sel.map(String).indexOf(String(o.id)) > -1; }).map(function (o) { return o.label; }).join(' · ') || 'Left out' : (x.said || 'Left out');
                var key = q.type === 'mc' && x.st !== 'right' && r.questionnaire.show_answers ? (q.options || []).filter(function (o) { return o.correct; }).map(function (o) { return o.label; }).join(' · ') : '';
                return { n: x.i + 1, p: q.prompt, yours: yours, wait: x.st === 'tomark', pill: x.pill, key: key, c: String(x.m.comment || '').trim() };
            }) };
        vm.dlg = 'preview';
    };
    vm.closeDlg = function () { vm.dlg = null; };

    // ── keys (a computer): ↑ ↓ 1 2 3 C N P X, only when no field or dialog has the focus ──
    function onKey(ev) {
        if (ev.metaKey || ev.ctrlKey || ev.altKey || vm.load !== 'ok') { return; }
        var t = ev.target, tag = t && t.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable) || document.querySelector('.ta-dlg-scrim')) { return; }
        var k = ev.key && ev.key.length === 1 ? ev.key.toLowerCase() : ev.key, row = vm.ci !== null && vm.rows ? vm.rows[vm.ci] : null, did = true;
        $scope.$apply(function () {
            if (k === 'ArrowDown' || k === 'j') { vm.step(1); }
            else if (k === 'ArrowUp' || k === 'k') { vm.step(-1); }
            else if ((k === '1' || k === '2' || k === '3') && row && row.btns && row.open) { if (k === '2' && +row.q.points <= 1) { did = false; } else { vm.mark(row, k === '1' ? 'right' : k === '2' ? 'part' : 'wrong'); } }
            else if (k === 'c' && row && vm.canMark()) { vm.open[row.i] = true; vm.cmtOpen(row); }
            else if (k === 'n' && vm.canMark()) { vm.nextMark(); }
            else if (k === 'p' && vm.isIns() && !vm.noPts() && !vm.decided()) { vm.decide('passed'); scrollTo('qrv-dec'); }
            else if (k === 'x' && vm.isIns() && !vm.noPts() && !vm.decided()) { vm.decide('not_passed'); scrollTo('qrv-dec'); }
            else { did = false; }
        });
        if (did) { ev.preventDefault(); }
    }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () {
        dead = true;
        $document.off('keydown', onKey);
        if (tick) { $interval.cancel(tick); }
        // a comment or the notes still waiting to save go now (leaving the page loses nothing)
        if (vm.r && !vm.d.changing) {
            Object.keys(timers).forEach(function (qid) { $timeout.cancel(timers[qid]); var i = indexOfQ(qid); if (i > -1) { QrvData.mark(aid, +qid, { comment: vm.M[i].comment }); } });
            if (notesTimer) { $timeout.cancel(notesTimer); QrvData.notes(aid, vm.notes); }
        }
    });
    $scope.$watch(function () { return DesignService.isV2(); }, function () { zone(); });

    load();
}

/* ═════════════ "Before their next lesson" ═════════════ */
app.controller('QrvBeforeController', QrvBeforeController);
QrvBeforeController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', 'QrvData', 'QrvWords', 'McFmt', 'DesignService'];
function QrvBeforeController($scope, $rootScope, $state, $stateParams, QrvData, QrvWords, McFmt, DesignService) {
    var vm = this, W = vm.W = QrvWords, seq = 0;
    vm.load = 'loading';
    vm.d = null; vm.rem = null;
    vm.from = $stateParams.from === 'scheduler' ? 'scheduler' : 'record';
    vm.club = +$stateParams.club_id || 0;
    vm.sid = +$stateParams.student_id || 0;
    vm.staff = function () { return !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff()); };
    function load() {
        var my = ++seq;
        vm.load = 'loading';
        QrvData.prep(vm.club, vm.sid, { booking_id: +$stateParams.booking_id || null }).then(function (d) {
            if (my !== seq) { return; }
            if (!d || d.success === false) { vm.load = d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER' || d.error === 'NOT_FOUND') ? 'forbidden' : 'error'; vm.err = d || {}; return; }
            vm.d = d; vm.load = 'ok';
            build();
        });
    }
    function build() {
        var d = vm.d, items = d.items || [];
        vm.items = items.map(function (x) {
            var f = W.info(x);
            return { x: x, f: f, ic: W.KIC[x.kind] || 'fa-file', short: W.line(x, d.since), rem: W.reminded(x) };
        });
        vm.lesson = vm.items.filter(function (y) { return y.x.grp === 'lesson'; });
        vm.before = vm.items.filter(function (y) { return y.x.grp !== 'lesson'; });
        vm.n = items.length;
        vm.nd = vm.items.filter(function (y) { return y.f.done; }).length;
        vm.hd = W.head(items, d.student.first, d.since);
        vm.one = W.oneLine(d.summary) || { tone: 'muted', label: 'Nothing set', icon: 'fa-minus' };
        vm.remindable = items.filter(function (x) { return x.remindable; });
        vm.pct = Math.round(100 * vm.nd / Math.max(1, vm.n));
        vm.dash = Math.round(144.5 * (1 - vm.nd / Math.max(1, vm.n)) * 10) / 10;   // the ring's r = 23 (the app's rings): 2πr = 144.5
    }
    vm.sub = function () {
        var d = vm.d, b = d && d.booking;
        if (!d) { return ''; }
        if (!b) { return d.student.name + ' · no lesson booked'; }
        var n = McFmt.daysFrom(b.start), lesson = b.lesson ? W.lessonName(b.lesson.number, b.lesson.title) : 'a lesson';
        return d.student.name + ' · ' + lesson + ', ' + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : McFmt.day(b.start)) + ' at ' + McFmt.time(b.start) + (b.instructor ? ' with ' + b.instructor.name : '');
    };
    vm.lessonWord = function () { var b = vm.d && vm.d.booking; return b && b.lesson ? W.lessonName(b.lesson.number, b.lesson.title) : 'this lesson'; };
    vm.courseWord = function () { var b = vm.d && vm.d.booking; return b && b.course ? b.course.short || b.course.title : 'course'; };   /* after "the" in the words (it read "the the course") */
    vm.backLabel = function () { return vm.from === 'scheduler' ? 'Scheduler' : (vm.d && vm.d.student.first) || 'Student records'; };
    vm.back = function () {
        if (vm.from === 'scheduler') { $state.go('dashboard.scheduler_v2', { date: vm.d && vm.d.booking ? String(vm.d.booking.start).slice(0, 10) : null }); return; }
        $state.go('dashboard.v2.instructor_students', { club_id: vm.club, student_id: vm.sid });
    };
    vm.review = function (y) {
        var t = y.x.take;
        if (t && t.attempt_id) { $state.go('dashboard.v2.instructor_questionnaire_review', { attempt_id: t.attempt_id, from: 'ready', booking_id: vm.d.booking ? vm.d.booking.id : null }); }
    };
    vm.remind = function (list) { list = (list || []).filter(function (x) { return x && x.remindable; }); if (list.length) { vm.rem = list; } };
    vm.closeRem = function () { vm.rem = null; };
    vm.afterSent = function () { vm.rem = null; build(); };
    vm.retry = function () { load(); };
    function zone() { if (DesignService.isV2()) { document.body.setAttribute('data-zone', 'instructor'); } }
    zone();
    load();
}
