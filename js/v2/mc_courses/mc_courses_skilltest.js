/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 · Courses · the Skill test card (prefix crs-st) · 28 Nov 2026 build · OWNER: package skilltests.
   Contract: mockups/v2-build/b28/CONTRACT.md §2.2, §5.4. Design: mockups/manage-club/courses.html (course-skilltest.js,
   course-students.js). API: /api/v1/manage_club/v2/skill_tests/{club}/… (mockups/v2-build/b28/skilltests-be.md).

   McCrsSkillTests   the calls, the words (when, secWords, stWords, emailed, carry, formOf, window …), the ONE status of a
                     test per viewer (status(row, viewer): the examiner page uses it too), and the two dialogs' opener
                     (.arrange(opts) / .paper(opts): each dialog is compiled onto <body>, so a row, a card, the Students tab
                     and the Instructor Dashboard open the same one).
   <crs-st-card club-id course-id short reqs on-changed on-req on-ask>     a course › Requirements › Skill test
                     (mounted in views/v2/mc_courses/_c_req.html). on-req({arg}) opens the course's requirement dialog on the
                     skill-test row; on-ask({test}) opens it on a new "A skill test" before finishing. Deep links (?open=):
                     st (scroll to the card) · starr:<user_id> (Arrange for that student) · strec:<test_id> (Paper result).
   <crs-st-line club-id course-id student mode on-see on-changed>           one student's skill test, ONE line:
                     mode="course" = the opened row of the Students tab (student = that row); mode="instructor" = Instructor
                     Dashboard › Students › Exams & forms (student = the page's student; its own read, a card of its own).
   <crs-st-arrange opts on-close>   Arrange a skill test / Change {Hana}’s skill test (views/v2/mc_courses/_st_arrange.html)
   <crs-st-paper opts on-close>     Record a skill test / Record the retest, from a paper form (admins; _st_paper.html)
   Styles: the "28 Nov 2026: the skill test" section of css/v2/mc-courses.css. Named functions + $inject; every top-level
   name starts with McCrsSt / crsSt (the Grunt build concatenates every js/v2 file).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ McCrsSkillTests — calls, words, the one status, the dialogs ═════════════ */
app.factory('McCrsSkillTests', McCrsSkillTests);
McCrsSkillTests.$inject = ['$http', '$q', '$rootScope', '$compile', '$timeout', 'McFmt', 'McCrsData', 'ToastService'];
function McCrsSkillTests($http, $q, $rootScope, $compile, $timeout, McFmt, McCrsData, ToastService) {
    var cards = {}, current = null;
    /* what a booking in the way is (the API's `what`) */
    // 'solo' = a potential solo (bookings.solo or its lesson's solo flag, as the scheduler; final fix 3): flown dual first (owner, 29 Nov 2026), so "dual lesson, potential solo"
    var WHAT = { dual: 'dual lesson', solo: 'dual lesson, potential solo', hire: 'hire', trial: 'trial lesson', maint: 'maintenance', skill_test: 'skill test' };
    var MOMENT = { start: 'before starting', solo: 'before the first solo', finish: 'before finishing' };
    /* "The aircraft is booked for": the four usual lengths + Other (every half hour from 1:00 to 8:00) */
    var LENS = [['120', '2:00'], ['180', '3:00'], ['240', '4:00'], ['300', '5:00'], ['other', 'Other']];
    var LEN_ALL = [];
    (function () { for (var m = 60; m <= 480; m += 30) { LEN_ALL.push({ v: String(m), t: hm(m), q: String(m / 60) + ' ' + hm(m).replace(':', '') }); } })();
    var RES = { pass: ['good', 'Pass', 'fa-check'], partial_pass: ['warn', 'Partial pass', 'fa-adjust'], fail: ['bad', 'Fail', 'fa-times'] };
    var s = {
        LENS: LENS, LEN_ALL: LEN_ALL, WHAT: WHAT, today: McFmt.today(),
        /* calls */
        card: card, cardFor: cardFor, student: student, options: options, slot: slot, file: file, arrangeSave: arrangeSave, changeSave: changeSave,
        callOff: callOff, upload: upload, paperSave: paperSave, setLength: setLength, changed: changed,
        /* words */
        esc: esc, list2: list2, first: first, hm: hm, dayWords: dayWords, when: when, secList: secList, secWords: secWords, stWords: stWords,
        emailed: emailed, formOf: formOf, failForm: failForm, window: windowWords, carry: carry, moment: moment, bkWords: bkWords,
        moveWords: moveWords, exLine: exLine, nextWords: nextWords, formWords: formWords, resPill: resPill, status: status, hoursOn: hoursOn,
        /* the dialogs */
        arrange: function (o) { return openDlg('crs-st-arrange', o); },
        paper: function (o) { return openDlg('crs-st-paper', o); },
        isOpen: function () { return !!current; },
        closeOnLeave: closeOnLeave,
        focusTo: focusTo,
        /* the Students tab's "See it →": the card scrolls to itself once it is drawn */
        focus: null
    };
    return s;

    /* ── calls (HTTP 200 {success…}; a failure resolves {success:false, error, message}) ── */
    function base(club) { return '/api/v1/manage_club/v2/skill_tests/' + (+club || 0); }
    function ok(res) { var d = res && res.data; if (angular.isObject(d) && d.today) { s.today = d.today; } return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        if (angular.isObject(d) && (d.message || d.error)) { return { success: false, error: d.error || 'REQUEST_FAILED', message: d.message || String(d.error), status: res.status }; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function card(club, cid) {
        var k = (+club || 0) + ':' + (+cid || 0), p = get(club, '/course/' + (+cid || 0));
        cards[k] = { at: Date.now(), p: p };
        return p;
    }
    /* the card's read, shared by the Students tab's lines (one read per course, kept 30 s or until something changes) */
    function cardFor(club, cid) {
        var k = (+club || 0) + ':' + (+cid || 0), c = cards[k];
        if (c && Date.now() - c.at < 30000) { return c.p; }
        return card(club, cid);
    }
    function changed(cid) {
        cards = {};
        $rootScope.$broadcast('crsSt:changed', { course_id: +cid || 0 });
    }
    function student(club, uid, cid) { return get(club, '/student/' + (+uid || 0), { course_id: +cid || '' }); }
    function options(club, p) { return get(club, '/options', p); }
    function slot(club, p) { return get(club, '/slot', p); }
    function file(club, fid) { return get(club, '/files/' + (+fid || 0)); }
    function arrangeSave(club, body) { return post(club, '/tests', body); }
    function changeSave(club, id, body) { return $http.put(base(club) + '/tests/' + (+id || 0), body || {}).then(ok, bad); }
    function callOff(club, id, body) { return post(club, '/tests/' + (+id || 0) + '/call_off', body); }
    function paperSave(club, id, body) { return post(club, +id ? '/tests/' + (+id) + '/paper' : '/paper', body); }
    function upload(club, f) {
        var fd = new FormData();
        fd.append('file', f);
        return $http.post(base(club) + '/files', fd, { headers: { 'Content-Type': undefined }, transformRequest: angular.identity, timeout: 120000 }).then(ok, bad);
    }
    /* the course's "The aircraft is booked for" (admins; the courses PUT key skill_test_minutes) */
    function setLength(club, cid, minutes) { return McCrsData.updateCourse(club, cid, { skill_test_minutes: minutes }); }

    /* ── the dialogs: one at a time, compiled onto <body> (the row's stacking can't trap it) ── */
    function openDlg(tag, o) {
        if (current) { current.scope.$broadcast('crsSt:close'); }
        var d = $q.defer(), scope = $rootScope.$new(true), me = { scope: scope }, host, back = document.activeElement, tries = 0;
        scope.o = o || {};
        scope.closed = function (r) {
            r = r || { done: false };
            if (current === me) { current = null; }
            $timeout(function () {
                scope.$destroy(); if (host) { host.remove(); }
                /* the keyboard goes back to the button that opened it, when that is still on the page */
                if (back && back.focus && back !== document.body && document.body.contains(back)) { back.focus(); }
            });
            if (r.done) { changed(scope.o.course_id); }
            d.resolve(r);
        };
        current = me;
        host = $compile('<' + tag + ' opts="o" on-close="closed(result)"></' + tag + '>')(scope);
        document.body.appendChild(host[0]);
        /* the keyboard moves into the dialog (its × first, as McPay does) once its template is drawn */
        (function focusIn() {
            var x = host[0].querySelector('.ta-dlg__x');
            if (x) { x.focus(); return; }
            if (++tries < 20 && current === me) { $timeout(focusIn, 50, false); }
        })();
        return d.promise;
    }
    /* the keyboard to a control once the page has drawn it: after "Keep it" or a call-off the pressed button is gone, and the
       focus would fall to the page's body (28 Nov 2026, skilltests usability) */
    function focusTo(sel, tries) {
        var list = angular.isArray(sel) ? sel : [sel];
        tries = tries || 0;
        $timeout(function () {
            for (var i = 0; i < list.length; i++) {
                var el = document.querySelector(list[i]);
                if (el && !el.disabled && el.offsetParent !== null) {
                    if (!/^(BUTTON|A|INPUT)$/.test(el.tagName) && !el.hasAttribute('tabindex')) { el.setAttribute('tabindex', '-1'); }   /* a card: focusable, not a Tab stop */
                    try { el.focus({ preventScroll: false }); } catch (e) { el.focus(); }
                    return;
                }
            }
            if (tries < 20) { focusTo(sel, tries + 1); }
        }, tries ? 100 : 0, false);
    }
    /* leaving the page (a link, Back) closes the dialog, as McPay's does: it lives on <body>, so nothing else would. Never while
       it is saving or sending a file: then the move is refused and a toast says why (skilltests-review 2) */
    function closeOnLeave(scope, busy, close, sub) {
        var off = $rootScope.$on('$stateChangeStart', function (ev) {
            if (ev.defaultPrevented) { return; }      // another guard refused the move already
            if (busy()) { ev.preventDefault(); ToastService.warning('One moment', angular.isFunction(sub) ? sub() : sub); return; }
            close();
        });
        scope.$on('$destroy', off);
    }

    /* ── words (the mockup's own; every name comes from the API) ── */
    function esc(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function list2(a) { a = (a || []).filter(function (v) { return v !== '' && v != null; }); return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    function first(name) { return String(name || '').trim().split(/\s+/)[0] || ''; }
    function hm(m) { m = Math.round(+m || 0); return Math.floor(m / 60) + ':' + McFmt.p2(m % 60); }
    function dayWords(d) { return d && d === s.today ? 'Today' : McFmt.day(d); }
    function when(t) { return dayWords(t.date) + (t.from ? ', ' + t.from + '–' + t.to : ''); }
    function secList(a) { a = a || []; return (a.length === 1 ? 'section ' : 'sections ') + list2(a); }
    function secWords(out) { out = out || []; return out.length ? (out.length === 1 ? 'Section ' + out[0] : 'Sections ' + list2(out)) + ' to fly again' : ''; }
    /* where a student stands: {st: pass | partial | fail | none, out, retest} */
    function stWords(x) {
        var st = x && (x.st || x.state);
        return st === 'pass' ? (x.retest ? 'Passed after a retest' : 'Passed') : st === 'partial' ? 'Partial pass: ' + secWords(x.out).toLowerCase()
            : st === 'fail' ? (x.retest ? 'Failed the retest: the whole test again' : 'Fail') : 'Not taken';
    }
    /* "Peter Hale, Hana Sato and Kate Ellis are e-mailed" (each person once) */
    function emailed(names) {
        var n = (names || []).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
        return n.length ? list2(n) + (n.length > 1 ? ' are' : ' is') + ' e-mailed' : '';
    }
    function moment(m) { return MOMENT[m] || MOMENT.solo; }
    /* the test's report, as the card's first row says it */
    function formOf(T) {
        var r = (T && T.report) || {};
        if (!r.prepared) { return 'No report form in ToAviate yet: the examiner attaches their own.'; }
        return 'The examiner’s report is ' + (r.code || T.code) + ', which ToAviate fills in' + (r.fail ? '. ' + (T.has_partial ? 'A partial pass or a fail adds ' : 'A fail adds ') + String(r.fail).toUpperCase() : '') + '.';
    }
    /* "the SRG2129" a retest's examiner reads: the earlier test's failure form, else the kind's, else "the report" */
    function failForm(forms, T) {
        var f = (forms || []).filter(function (x) { return x.form_type === 'srg2129'; })[0] || (forms || [])[0];
        if (f && f.code) { return 'the ' + f.code; }
        var r = (T && T.report) || {};
        return r.fail ? 'the ' + String(r.fail).toUpperCase() : 'the report';
    }
    /* the examiner enters the result on the day of the test or the next day */
    function windowWords(t) {
        var w = t.result_window || {};
        return t.date === s.today ? 'today or tomorrow' : 'on ' + McFmt.day(w.from || t.date) + ' or ' + McFmt.day(w.until || McFmt.addDays(t.date, 1));
    }
    /* a retest's carry-over: "The partial pass of 22 Oct 2026 carries over: sections 1, 2, 4 and 5 stay passed. …" */
    function carry(c, exName, T, withWho) {
        if (!c) { return ''; }
        var k = c.kept || [], same = c.same_examiner;
        return 'The partial pass of ' + McFmt.date(c.date) + ' carries over: ' + secList(k) + (k.length === 1 ? ' stays' : ' stay') + ' passed.'
            + (withWho === false ? '' : same ? ' Usually the same examiner does the retest: ' + c.examiner_name + ' gave it.' : ' ' + (exName || 'The examiner') + ' sees ' + failForm(c.forms, T) + ' ' + c.examiner_name + ' filled in.');
    }
    function bkWords(z) {
        if (z.kind === 'skill_test') { return (z.who || 'Another student') + '’s skill test ' + z.from + '–' + z.to; }
        return 'Booked ' + z.from + '–' + z.to + ' by ' + (z.other_club || !z.who ? 'another club' : z.who) + (WHAT[z.what] ? ', ' + WHAT[z.what] : '');
    }
    function moveWords(w) {
        w = w || [];
        return list2(w.map(function (z) { return (z.other_club || !z.who ? 'Another club' : z.who) + '’s booking ' + z.from + '–' + z.to; })) + (w.length > 1 ? ' need' : ' needs') + ' moving';
    }
    /* an examiner's line: "Instructor at The Pilot Centre · examiner number 4127" / "Independent examiner, based at Oxford" */
    function exLine(e, clubTitle) {
        if (!e) { return ''; }
        return (e.kind === 'visiting' ? (e.about || 'A visiting examiner') : 'Instructor at ' + (clubTitle || 'the club')) + (e.number ? ' · examiner number ' + e.number : '');
    }
    /* what happens next on an arranged test */
    function nextWords(t) {
        var e = t.examiner || {}, n = e.name || 'The examiner';
        return (e.kind === 'visiting'
            ? n + (e.access === 'active' ? ' signs in with the link they were e-mailed' : ' has the invitation e-mail to sign in') + ': ' + t.student.name + '’s record and the aircraft are on their page, and they record the result there ' + windowWords(t) + '.'
            : n + ' sees it on their examiner page in the Instructor Dashboard, and records the result there ' + windowWords(t) + '.') + ' After that, an admin records it from their paper form.';
    }
    /* a CAA form of a result, as its button says it: "SRG2128 · Signed" · "SRG2128 · Signed by Peter Hale, Hana to sign" · "To sign" */
    function formWords(f, t) {
        if (f.status === 'completed') { return f.code + ' · Signed'; }
        if (f.status === 'declined') { return f.code + ' · Declined'; }
        var stu = t && t.student ? t.student.name : '', by = (f.signed_by || []).map(function (n) { return n === stu ? first(n) : n; });
        if (!by.length) { return f.code + ' · To sign'; }
        var still = f.status === 'awaiting_signatures' && stu && (f.signed_by || []).indexOf(stu) < 0;
        return f.code + ' · Signed by ' + list2(by) + (still ? ', ' + first(stu) + ' to sign' : '');
    }
    /* a result's pill: [tone, words, icon] */
    function resPill(t) {
        if (t.retest) { return (t.out || []).length || t.result === 'fail' ? ['bad', 'Retest: not passed', 'fa-times'] : ['good', 'Retest: pass', 'fa-check']; }
        return RES[t.result] || RES.pass;
    }
    /* THE one status of a test, per viewer (staff | instructor | examiner | student | hot): {tone, words, icon}. The server
       sends facts (state, result, result_window, forms, called_off, paperwork_done_at); the words are made here, once, for
       every page. The examiner page's viewers (examiner, student, hot) get examiner.html's status() word for word (29 Nov 2026,
       Fable 5.2 review): "Arranged" is the dashed pending pill there (the club's own pages keep courses.html's info pill), and a
       result whose paperwork was finished before today is an earlier one: "Partial pass · report signed" or "Done" (muted). */
    function status(t, viewer) {
        viewer = viewer || 'staff';
        if (!t) { return { tone: '', words: '', icon: '' }; }
        if (t.state === 'called_off') { return { tone: 'muted', words: 'Called off', icon: 'fa-ban' }; }
        var ex = viewer === 'examiner', club = viewer === 'staff' || viewer === 'instructor', w = (t.result_window || {}).state;
        if (t.state === 'arranged') {
            if (w === 'early' || !w) {
                if (t.date === s.today) { return { tone: 'info', words: 'Today · before the flight', icon: 'fa-plane-departure' }; }
                return { tone: club ? 'info' : 'pend', words: 'Arranged', icon: 'fa-calendar-check' };
            }
            if (w === 'open') {
                if (ex) { return { tone: 'warn', words: t.date === s.today ? 'Flown · enter the result' : 'Flown yesterday · enter the result', icon: 'fa-pen' }; }
                return { tone: 'info', words: 'Flown · result to come', icon: 'fa-hourglass-half' };
            }
            return ex ? { tone: 'warn', words: 'Flown · the club records the result', icon: 'fa-phone' } : { tone: 'info', words: 'Flown · result to come', icon: 'fa-hourglass-half' };
        }
        var p = resPill(t), forms = (t.forms || []).filter(function (f) { return f.status !== 'cancelled'; });
        /* the club's own pages (the card, the Students tab, an instructor) say the result itself */
        if (club) { return { tone: p[0], words: p[1], icon: p[2] }; }
        /* the examiner page (examiner.html 1.6): where the paperwork stands */
        var done = forms.length ? forms.every(function (f) { return f.status === 'completed'; }) : (t.files || []).length > 0;
        var doneDay = t.paperwork_done_at ? String(t.paperwork_done_at).slice(0, 10) : (done ? String(t.date || '') : '');
        if (done && doneDay && doneDay < s.today) {
            return t.result === 'partial_pass' && !t.retest ? { tone: 'muted', words: 'Partial pass · report signed', icon: 'fa-check' } : { tone: 'muted', words: 'Done', icon: 'fa-check' };
        }
        if (!forms.length) {
            if ((t.files || []).length) { return { tone: p[0], words: p[1], icon: p[2] }; }
            return ex ? { tone: 'warn', words: p[1] + ' · form to sign', icon: 'fa-pen-nib' } : { tone: 'info', words: p[1] + ' · form to come', icon: 'fa-hourglass-half' };
        }
        if (forms.some(function (f) { return f.status === 'awaiting_hot'; })) { return { tone: 'info', words: 'With the Head of Training', icon: 'fa-user-tie' }; }
        if (done) {
            /* a pass (a first attempt, or a retest passed: resPill's 'good') ends on SRG2128 with every signature = Completed;
               a partial pass or a fail ends on its one-signature report (29 Nov 2026: a passed retest said "Report signed") */
            return p[0] === 'good' ? { tone: 'good', words: 'Completed', icon: 'fa-check-double' } : { tone: 'good', words: 'Report signed', icon: 'fa-check' };
        }
        var mine = forms.filter(function (f) { return f.status === 'awaiting_signatures' && (f.signed_by || []).length; })[0];
        /* the student reads that it waits for THEM, never "Waiting for <their own name>" (29 Nov 2026, polish fix "shared") */
        if (mine) { return viewer === 'student' ? { tone: 'warn', words: 'Needs your signature', icon: 'fa-pen-nib' } : { tone: 'info', words: 'Waiting for ' + first(t.student && t.student.name), icon: 'fa-hourglass-half' }; }
        return ex ? { tone: 'warn', words: p[1] + ' · form to sign', icon: 'fa-pen-nib' } : { tone: 'info', words: p[1] + ' · form to come', icon: 'fa-hourglass-half' };
    }
    /* the club's day on a date ({open, close} 'HH:MM'): its opening hours, else 08:00–20:00 (the server's own rule) */
    function hoursOn(oh, ymd, dflt) {
        var d = McFmt.pd(ymd), w = d ? String(d.getDay() === 0 ? 7 : d.getDay()) : '', h = oh && w ? oh[w] : null;
        if (h && h.open && h.close) { return { open: h.open, close: h.close === '00:00' ? '24:00' : h.close }; }
        return { open: (dflt && dflt.open) || '08:00', close: (dflt && dflt.close) || '20:00' };
    }
}

/* ═════════════ <crs-st-card> — a course › Requirements › Skill test ═════════════ */
app.directive('crsStCard', crsStCardDirective);
crsStCardDirective.$inject = [];
function crsStCardDirective() {
    return {
        restrict: 'E',
        scope: { clubId: '=', courseId: '=', short: '@', reqs: '=?', onChanged: '&?', onReq: '&?', onAsk: '&?' },
        templateUrl: 'views/v2/mc_courses/_st_card.html',
        controller: 'McCrsStCardController',
        controllerAs: 'st',
        bindToController: true
    };
}
app.controller('McCrsStCardController', McCrsStCardController);
McCrsStCardController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$window', 'McCrsSkillTests', 'McCrsKit', 'McClub', 'McFmt', 'ToastService', 'TaDocFull'];
function McCrsStCardController($scope, $state, $stateParams, $timeout, $window, McCrsSkillTests, McCrsKit, McClub, McFmt, ToastService, TaDocFull) {
    var st = this, W = McCrsSkillTests, K = McCrsKit, firstLoad = true, flashT = null;
    st.W = W; st.K = K; st.LENS = W.LENS; st.LEN_ALL = W.LEN_ALL;
    st.d = null; st.err = null; st.ask = null; st.flash = null; st.lenSaved = false; st.lenOther = false; st.lenX = '';
    st.busy = false;
    load();
    $scope.$on('crsSt:changed', function () { load(true); });

    function load(quiet) {
        if (!quiet) { st.err = null; }
        return W.card(st.clubId, st.courseId).then(function (d) {
            if (!d || d.success === false) {
                if (d && ['NOT_AVAILABLE', 'FORBIDDEN', 'NOT_A_MEMBER', 'NOT_FOUND'].indexOf(d.error) > -1) { st.d = null; st.err = null; return; }
                st.err = K.err(d, 'The skill test could not be read.'); return;
            }
            st.err = null; st.d = d;
            build();
            if (firstLoad) { firstLoad = false; deepLink(); }
        });
    }
    st.load = function () { load(); };
    /* everything the template repeats, made once per read (never a new array per digest) */
    function build() {
        var d = st.d, short = {};
        (d.kinds || []).forEach(function (k) { short[k.key] = k.short; });
        st.clubTitle = (d.club && d.club.title) || McClub.title(st.clubId);
        st.C = (d.course && d.course.short) || st.short;
        st.exs = (d.examiners || []).map(function (e) {
            return { e: e, line: W.exLine(e, st.clubTitle), also: W.list2((e.also || []).map(function (k) { return short[k] || k; })),
                last: e.access === 'active' && e.last_signin_at ? McFmt.date(e.last_signin_at) : '' };
        });
        var arrBy = {}, latest = {};
        st.go = !!$state.get('dashboard.v2.skill_test');      /* before the rows: their names link with it (it was set after them, so the first read drew no links) */
        (d.arranged || []).forEach(function (t) { arrBy[t.user_id] = t; });
        (d.results || []).forEach(function (t) { if (!latest[t.user_id]) { latest[t.user_id] = t.id; } });
        st.arr = (d.arranged || []).map(function (t) { return arrRow(t); });
        st.res = (d.results || []).map(function (t) { return resRow(t, latest[t.user_id] === t.id, arrBy[t.user_id]); });
        st.isStd = st.LENS.some(function (o) { return o[0] === String(d.minutes); });
        if (!st.isStd) { st.lenOther = true; }
        st.lenX = String(d.minutes);
    }
    function arrRow(t) {
        var e = t.examiner || {}, T = st.d.test;
        return { t: t, title: t.student.name + ' · ' + t.title + (t.retest ? ', retest of ' + W.secList(t.retest_sections) : ''),
            line: W.when(t) + (t.plane ? ' · ' + t.plane.registration : '') + ' · ' + (e.name || 'the examiner') + (e.kind === 'visiting' ? ', visiting examiner' : ', examiner here') + (t.instructor ? ' · ' + t.instructor.name + '’s student' : ''),
            waiting: 'Waiting for ' + (e.name || 'the examiner') + '’s result',
            carry: t.carry ? W.carry(t.carry, e.name, T) : '', seeIt: t.carry && !t.carry.same_examiner ? seeForm(t.carry.forms) : null,
            next: W.nextWords(t), move: (t.needs_moving || []).length ? W.moveWords(t.needs_moving) : '',
            ro: 'Only admins, Ops staff and ' + W.first(t.student.name) + '’s instructor can change this',
            q: 'Call off ' + t.student.name + '’s skill test?',
            told: 'The booking is cancelled. ' + W.emailed([e.name, t.student.name, t.instructor ? t.instructor.name : '']) + '.',
            href: st.go ? $state.href('dashboard.v2.skill_test', { id: t.id }) : '' };
    }
    function resRow(t, latest, arranged) {
        var e = t.examiner || {}, out = t.out || [], p = W.resPill(t), again = latest && !arranged && (t.result !== 'pass' || (t.retest && out.length));
        var flown = (t.retest_sections || []).length ? t.retest_sections : Object.keys(t.sections || {}).filter(function (k) { return t.sections[k] === 'pass' || t.sections[k] === 'fail'; });
        var forms = (t.forms || []).filter(function (f) { return f.status !== 'cancelled'; }).map(function (f) { return { f: f, words: W.formWords(f, t) }; });
        return { t: t, pill: p, tone: t.result === 'pass' && !out.length ? 'good' : t.result === 'fail' || (t.retest && out.length) ? 'bad' : 'warn',
            title: t.student.name + ' · ' + t.title + (t.retest ? ', the retest' : ''),
            line: McFmt.day(t.date) + ' · ' + (e.name || 'the examiner') + (e.kind === 'visiting' ? ' (visiting examiner)' : '') + (t.plane ? ' · ' + t.plane.registration : '')
                + (out.length && !t.retest ? ' · ' + W.secWords(out) : t.retest && flown.length ? ' · ' + K.cap1(W.secList(flown)) + ' flown again' : ''),
            forms: forms, files: (t.files || []).map(function (f) { return { f: f, ic: /^image\//.test(f.mime || '') ? 'fa-file-image' : 'fa-file-pdf' }; }),
            retestOn: latest && arranged ? 'Retest arranged for ' + W.dayWords(arranged.date) : '',
            rec: t.recorded ? (t.recorded.how === 'paper' ? 'Recorded by ' + (t.recorded.by_name || 'an admin') + ' from ' + (e.name || 'the examiner') + '’s paper form' : 'Recorded by ' + (t.recorded.by_name || e.name || 'the examiner') + ' on their examiner page') : '',
            again: t.can && t.can.retest ? (t.result === 'partial_pass' ? 'Arrange the retest' : 'Arrange it again') : '',
            ro: !(t.can && t.can.retest) && again && st.d.can.arrange !== 'any' ? 'Only admins, Ops staff and ' + W.first(t.student.name) + '’s instructor can arrange the retest' : '',
            href: st.go ? $state.href('dashboard.v2.skill_test', { id: t.id }) : '' };
    }
    function seeForm(forms) { var f = (forms || []).filter(function (x) { return x.form_type === 'srg2129'; })[0] || (forms || [])[0]; return f || null; }

    /* ?open=st | starr:<user_id> | strec:<test_id> (and the Students tab's "See it →") */
    function deepLink() {
        var o = String($stateParams.open || '').split(':'), focus = W.focus;
        W.focus = null;
        if (['st', 'starr', 'strec'].indexOf(o[0]) < 0 && !focus) { return; }
        if (['st', 'starr', 'strec'].indexOf(o[0]) > -1) { $state.go('.', { open: null }, { notify: false, location: 'replace' }); }
        if (!st.d.shown) { return; }
        scrollIn();
        if (o[0] === 'starr' && +o[1] && st.d.can.arrange) { st.arrange(+o[1]); }
        if (o[0] === 'strec' && +o[1] && st.d.can.paper) {
            var t = (st.d.arranged || []).filter(function (x) { return x.id === +o[1]; })[0];
            if (t) { st.paper(t); } else { flash(+o[1]); }
        }
    }
    function scrollIn() {
        $timeout(function () { var el = $window.document.querySelector('[data-card="st"]'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 150, false);
    }
    function flash(id) {
        st.flash = id;
        if (flashT) { $timeout.cancel(flashT); }
        flashT = $timeout(function () { st.flash = null; }, 2200);
    }
    function after(r) {
        if (r && r.done) {
            if (r.test) { flash(r.test.id); }
            if (st.onChanged) { st.onChanged(); }
        }
    }

    /* ── the test: Change the test (the course's requirement dialog), Ask for it before finishing ── */
    st.reqRow = function () {
        var q = st.d && st.d.requirement, g = st.reqs && st.reqs.groups;
        if (!q || !g || (q.moment !== 'start' && q.moment !== 'finish')) { return null; }
        return (g[q.moment] || []).filter(function (x) { return x.id === q.id; })[0] || null;
    };
    st.changeReq = function () { var row = st.reqRow(); if (row && st.onReq) { st.onReq({ arg: { row: row } }); } };
    st.askReq = function () { if (st.onAsk) { st.onAsk({ test: st.d.test ? st.d.test.key : 'ppl' }); } };

    /* ── The aircraft is booked for (admins; saved at once) ── */
    st.lenSel = function () { return st.lenOther ? 'other' : String(st.d.minutes); };
    st.lenPick = function (v) {
        if (v === 'other') { st.lenOther = true; st.lenX = String(st.d.minutes); return; }
        st.lenOther = false;
        saveLen(+v);
    };
    st.lenPicked = function (v) {
        if (!v) { return; }
        st.lenOther = !st.LENS.some(function (o) { return o[0] === String(v); });
        saveLen(+v);
    };
    function saveLen(m) {
        if (!m || m === +st.d.minutes || st.busy) { return; }
        var was = st.d.minutes;
        st.busy = true; st.d.minutes = m; st.lenSaved = false;
        W.setLength(st.clubId, st.courseId, m).then(function (d) {
            st.busy = false;
            if (!d || d.success === false) { st.d.minutes = was; st.lenOther = !st.LENS.some(function (o) { return o[0] === String(was); }); st.lenX = String(was); K.failed(d); return; }
            st.lenSaved = true; st.lenX = String(m);
            ToastService.success('Saved. A skill test on ' + st.C + ' books the aircraft for ' + W.hm(m) + ' to start with.', '');
        });
    }

    /* ── Arranged: Change · Paper result · Call off (asked in place) ── */
    st.arrange = function (uid) {
        W.arrange({ club: st.clubId, course_id: st.courseId, short: st.C, user_id: uid || null }).then(after);
    };
    st.change = function (t) { W.arrange({ club: st.clubId, course_id: st.courseId, short: st.C, edit: t }).then(after); };
    st.paper = function (t) { W.paper({ club: st.clubId, course_id: st.courseId, short: st.C, test: t || null }).then(after); };
    st.offAsk = function (t) { st.ask = st.ask === 'off:' + t.id ? null : 'off:' + t.id; };
    st.keep = function (t) { st.ask = null; W.focusTo('[data-card="st"] [data-st-off="' + (+t.id) + '"]'); };
    st.callOff = function (t) {
        if (st.busy) { return; }
        st.busy = true;
        W.callOff(st.clubId, t.id, {}).then(function (d) {
            st.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not called off'); return; }
            st.ask = null;
            ToastService.success('Called off. ' + (W.emailed(d.emailed) || 'Nobody is e-mailed') + '.', '');
            W.focusTo('[data-card="st"] .crs-foot .ta-btn--primary');      /* the row is gone: the keyboard to "Arrange a skill test" */
            W.changed(st.courseId);
            if (st.onChanged) { st.onChanged(); }
        });
    };
    st.scheduler = function (t) { $state.go('dashboard.scheduler_v2', { date: t.date }); };
    st.toInstructors = function () { $state.go('dashboard.v2.mc_instructors', { view: 'exam' }); };
    st.openForm = function (f) { if (f && f.id) { $state.go('dashboard.v2.caa_form', { id: f.id }); } };
    /* an attached file, in the app's document viewer */
    st.openFile = function (f) {
        var image = /^image\//.test(f.mime || ''), view = { url: null, kind: image ? 'image' : 'pdf', title: f.name, sub: image ? 'Image' : 'PDF', name: f.name };
        var h = TaDocFull.open({ count: 1, at: function () { return view; }, actions: true });
        W.file(st.clubId, f.id).then(function (d) {
            if (!d || d.success === false) { h.close(); K.failed(d, 'The file could not be opened'); return; }
            view.url = K.b64Url(d.data, d.mime || f.mime) || d.data_uri;
        });
    };
}

/* ═════════════ <crs-st-line> — one student's skill test, one line (the Students tab · the Instructor Dashboard) ═════════════ */
app.directive('crsStLine', crsStLineDirective);
crsStLineDirective.$inject = [];
function crsStLineDirective() {
    return {
        restrict: 'E',
        scope: { clubId: '=', courseId: '=', student: '=', mode: '@', onSee: '&?', onChanged: '&?' },
        templateUrl: 'views/v2/mc_courses/_st_line.html',
        controller: 'McCrsStLineController',
        controllerAs: 'sl',
        bindToController: true
    };
}
app.controller('McCrsStLineController', McCrsStLineController);
McCrsStLineController.$inject = ['$scope', '$state', 'McCrsSkillTests', 'McCrsKit', 'McFmt', 'ToastService'];
function McCrsStLineController($scope, $state, McCrsSkillTests, McCrsKit, McFmt, ToastService) {
    var sl = this, W = McCrsSkillTests, K = McCrsKit;
    sl.W = W; sl.lines = []; sl.ask = null; sl.busy = false;
    sl.ins = sl.mode === 'instructor';
    load();
    $scope.$on('crsSt:changed', function () { load(); });
    $scope.$watch(function () { var r = sl.student || {}; return [r.user_id || r.id, r.status, r.skill_test ? r.skill_test.state + '|' + r.skill_test.test_id : '', sl.courseId].join(':'); }, function (n, o) { if (n !== o) { load(); } });

    function uid() { var r = sl.student || {}; return +(r.user_id || r.id) || 0; }
    function load() {
        if (!uid() || !sl.clubId) { sl.lines = []; return; }
        if (sl.ins) {
            W.student(sl.clubId, uid(), sl.courseId).then(function (d) {
                if (!d || d.success === false) { sl.lines = []; return; }
                var list = d.courses ? d.courses : [d];
                sl.lines = list.filter(function (x) { return x.shown && x.test; }).map(function (x) {
                    return line(x.test, x.line, x.enrolment ? x.enrolment.status : 'on', x.lessons, x.can && x.can.arrange, x.course, x.tests || [], x.enrolment);
                }).filter(Boolean);
                /* after a call-off the row's buttons are gone: the keyboard to the line's next button, else to the page's tab */
                if (sl.refocus) { sl.refocus = false; W.focusTo(['[data-e2e="stu-skilltest"] .crs-chk__acts .ta-btn', '[data-e2e="stu-skilltest"]']); }
            });
            return;
        }
        var r = sl.student;
        W.cardFor(sl.clubId, sl.courseId).then(function (c) {
            if (!c || c.success === false || !c.shown || !c.test) { sl.lines = []; return; }
            var close = c.limits ? c.limits.close_lessons : 3;
            var one = line(c.test, r.skill_test || null, r.status, { signed: r.signed, of: r.of, to_go: Math.max(0, (r.of || 0) - (r.signed || 0)), close: (r.of || 0) - (r.signed || 0) <= close },
                c.can && c.can.arrange === 'any', c.course, null, { finished_skill_test_id: r.finished_skill_test_id });
            sl.lines = one ? [one] : [];
        });
    }
    /* the line (course-students.js / course-skilltest.js stuLine): tone, words, sub, the button */
    function line(T, L, status, les, may, course, tests, en) {
        L = L || { state: 'none', result_state: 'none', out: [], last: null, arranged: null };
        if (status === 'left') { return null; }
        var res = L.result_state || (L.state !== 'arranged' ? L.state : 'none'), a = L.arranged, name = (sl.student && (sl.student.name || '')) || '', s = W.first(name) || 'the student';
        if (status !== 'on' && res === 'none' && !a) { return null; }
        var o = { T: T, course: course, tone: '', words: '', sub: '', btn: null, ro: '', test: null };
        if (a) {
            o.tone = 'info'; o.words = 'Arranged' + (a.retest ? ': the retest' : '');
            o.sub = W.when(a) + (a.registration ? ' in ' + a.registration : '') + ' with ' + (a.examiner_name || 'the examiner') + '. Waiting for their result.';
            o.test = (tests || []).filter(function (t) { return t.id === a.id; })[0] || null;
            if (!sl.ins) { o.btn = { k: 'see', t: 'See it' }; }
        } else if (res !== 'none') {
            o.tone = res === 'pass' ? 'good' : res === 'partial' ? 'warn' : 'bad';
            o.words = W.stWords({ st: res, out: L.out, retest: L.last && L.last.retest });
            var byTest = L.completed || (status === 'finished' && en && L.last && +en.finished_skill_test_id === L.last.id);
            o.sub = (L.last ? McFmt.date(L.last.date) + ' with ' + (L.last.examiner_name || 'the examiner') : '') + (res === 'pass' ? (byTest ? '. It completed the course: nobody was e-mailed.' : '. It meets the course’s skill test.') : '.');
            if (res !== 'pass' && status === 'on') {
                if (may) { o.btn = { k: 'arr', t: res === 'partial' ? 'Arrange the retest' : 'Arrange it again', ic: 'fa-redo', primary: true }; }
                else { o.ro = 'Only admins, Ops staff and ' + s + '’s instructor can arrange the retest'; }
            }
        } else if (les && les.close) {
            o.words = 'Not taken yet';
            o.sub = (les.to_go <= 0 ? 'Every lesson is signed off' : K.plural(les.to_go, 'lesson') + ' to go') + ': close to finishing.';
            if (may) { o.btn = { k: 'arr', t: 'Arrange a skill test', ic: 'fa-calendar-plus', primary: true }; }
            else { o.ro = 'Only admins, Ops staff and ' + s + '’s instructor can arrange it'; }
        } else {
            o.words = 'Not taken yet';
            o.sub = 'Arranged once they are close to finishing: ' + K.plural(les ? les.to_go : 0, 'lesson') + ' to go.';
        }
        o.title = T.title + ' · ' + o.words;
        o.q = 'Call off ' + (name || 'their') + '’s skill test?';
        return o;
    }
    sl.act = function (o) {
        if (!o.btn) { return; }
        if (o.btn.k === 'see') { W.focus = 'st'; if (sl.onSee) { sl.onSee(); } return; }
        W.arrange({ club: sl.clubId, course_id: o.course ? o.course.id : sl.courseId, short: o.course ? o.course.short : '', user_id: uid() }).then(done);
    };
    /* the Instructor Dashboard: the instructor changes or calls off their own student's test from here (owner C8) */
    sl.change = function (o) { W.arrange({ club: sl.clubId, course_id: o.course.id, short: o.course.short, edit: o.test }).then(done); };
    sl.offAsk = function (o) { sl.ask = sl.ask === o.test.id ? null : o.test.id; };
    sl.keep = function (o) { sl.ask = null; W.focusTo('[data-e2e="stu-skilltest"] [data-st-off="' + (+o.test.id) + '"]'); };
    sl.callOff = function (o) {
        if (sl.busy) { return; }
        sl.busy = true;
        W.callOff(sl.clubId, o.test.id, {}).then(function (d) {
            sl.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not called off'); return; }
            sl.ask = null;
            ToastService.success('Called off. ' + (W.emailed(d.emailed) || 'Nobody is e-mailed') + '.', '');
            sl.refocus = true;      /* once the line is read again (load) */
            W.changed(o.course.id);
            if (sl.onChanged) { sl.onChanged(); }
        });
    };
    sl.goTest = function (o) { if (o.test && $state.get('dashboard.v2.skill_test')) { $state.go('dashboard.v2.skill_test', { id: o.test.id }); } };
    sl.hasTestPage = function () { return !!$state.get('dashboard.v2.skill_test'); };
    function done(r) { if (r && r.done && sl.onChanged) { sl.onChanged(); } }
}

/* ═════════════ <crs-st-arrange> — Arrange a skill test / Change {Hana}’s skill test ═════════════ */
app.directive('crsStArrange', crsStArrangeDirective);
crsStArrangeDirective.$inject = ['$animate'];
function crsStArrangeDirective($animate) {
    return {
        restrict: 'E',
        scope: { opts: '=', onClose: '&?' },
        templateUrl: 'views/v2/mc_courses/_st_arrange.html',
        controller: 'McCrsStArrangeController',
        controllerAs: 'dl',
        bindToController: true,
        link: function (scope, el) {
            if (el[0].parentNode !== document.body) { document.body.appendChild(el[0]); }
            $animate.enabled(el, false);
            scope.$on('$destroy', function () { el.remove(); });
        }
    };
}
app.controller('McCrsStArrangeController', McCrsStArrangeController);
McCrsStArrangeController.$inject = ['$scope', '$q', '$timeout', 'McCrsSkillTests', 'McCrsKit', 'McFmt', 'McPickLists', 'ToastService'];
function McCrsStArrangeController($scope, $q, $timeout, McCrsSkillTests, McCrsKit, McFmt, McPickLists, ToastService) {
    var dl = this, W = McCrsSkillTests, K = McCrsKit, E = W.esc, o = dl.opts || {}, slotSeq = 0, slotT = null, optSeq = 0;
    dl.W = W; dl.LENS = W.LENS; dl.LEN_ALL = W.LEN_ALL;
    dl.loading = true; dl.err = null; dl.busy = false; dl.saving = false;
    dl.editing = !!o.edit; dl.old = o.edit || null;
    dl.C = o.short || '';
    dl.x = { who: '', re: 'sections', date: '', from: '', len: '', lenOther: false, ac: '', ex: '', ack: false, mv: false, err: null, msg: '' };
    dl.slot = null; dl.op = null;
    dl.students = []; dl.times = []; dl.acList = []; dl.free = []; dl.exRows = [];
    /* the day: the app's date picker, days before today dimmed and not chosen */
    dl.dayOpts = { allowPast: false, dots: false };
    $scope.$on('crsSt:close', function () { finish({ done: false }, true); });
    W.closeOnLeave($scope, function () { return dl.saving; }, function () { finish({ done: false }, true); }, 'The skill test is being saved: leave the page once it is done.');
    readOptions(true);

    function readOptions(firstTime) {
        var my = ++optSeq;
        var p = { course_id: o.course_id, user_id: dl.editing ? dl.old.user_id : (dl.x.who || o.user_id || ''), edit_id: dl.editing ? dl.old.id : '' };
        return W.options(o.club, p).then(function (d) {
            if (my !== optSeq) { return; }
            dl.loading = false;
            if (!d || d.success === false) {
                if (firstTime) { dl.err = K.err(d, 'The skill test could not be prepared.'); ToastService.handledInline(); return; }
                if (d && d.field === 'who' || (d && ['NOT_ENROLLED', 'NOT_YOUR_STUDENT', 'NOT_ARRANGED'].indexOf(d.error) > -1)) { dl.x.err = 'who'; dl.x.msg = K.err(d); ToastService.handledInline(); }
                return;
            }
            dl.op = d; dl.T = d.test || {}; dl.C = (d.course && d.course.short) || dl.C;
            /* the club's clock (UK) as the server read it, kept ticking: today's past starts are not offered */
            dl.clock = d.day && d.day.today && d.day.now ? { today: d.day.today, now: mins(d.day.now), at: Date.now() } : null;
            if (firstTime) { init(d); }
            build();
            if (dl.x.who && !d.chosen && !dl.editing) { /* a student chosen meanwhile */ }
            if (firstTime && dl.x.from) { readSlot(); }
        });
    }
    function init(d) {
        var x = dl.x;
        if (dl.editing) {
            var t = dl.old;
            x.who = String(t.user_id); x.date = t.date; x.from = t.from; x.len = String(t.minutes || d.minutes);
            x.ac = t.plane ? String(t.plane.id) : ''; x.ex = t.examiner ? String(t.examiner.id) : '';
            x.mv = (t.needs_moving || []).length > 0;
            var e = exOf(x.ex); x.ack = !!(e && e.share && e.share.warn);
        } else {
            x.who = o.user_id ? String(o.user_id) : '';
            x.date = d.day ? d.day['default'] : McFmt.addDays(McFmt.today(), 3);
            x.len = String(d.minutes || 240);
            x.ex = prevEx(d) || '';
        }
        x.lenOther = !dl.LENS.some(function (l) { return l[0] === x.len; });
        dl.lenX = x.len;
    }
    /* the examiner a retest starts with: the one who gave the partial pass, when they may still examine the test */
    function prevEx(d) { var p = d && d.chosen && d.chosen.partial; return p && p.examiner_can && p.examiner_id ? String(p.examiner_id) : ''; }
    function exOf(id) { return ((dl.op && dl.op.examiners) || []).filter(function (e) { return String(e.id) === String(id); })[0] || null; }
    function planeOf(id) { return ((dl.op && dl.op.aircraft) || []).filter(function (p) { return String(p.plane_id) === String(id); })[0] || null; }
    function stuOf(id) { return ((dl.op && dl.op.students) || []).filter(function (r) { return String(r.user_id) === String(id); })[0] || null; }

    /* everything the dialog draws, made once per change (the pickers keep their lists) */
    function build() {
        var d = dl.op, x = dl.x, ch = d.chosen;
        dl.students = (d.students || []).map(function (r) {
            var st = { st: r.state, out: r.out, retest: r.retest };
            return { v: String(r.user_id), t: r.name, av: 'member',
                s: (r.signed >= r.of && r.of ? 'Every lesson signed off' : r.signed + ' of ' + r.of + ' lessons signed off') + (r.state && r.state !== 'none' ? ' · ' + W.stWords(st) : ''),
                off: r.off === 'arranged' && r.arranged && !(dl.editing && r.arranged.id === dl.old.id) ? 'Arranged for ' + W.dayWords(r.arranged.date) : r.off === 'passed' ? 'Passed already' : r.off === 'not_yours' ? 'Not your student' : '' };
        });
        dl.stu = ch || null;
        dl.first = W.first(ch ? ch.name : (stuOf(x.who) || {}).name);
        dl.partial = !dl.editing && ch && ch.state === 'partial' ? ch.partial : null;
        dl.failed = !dl.editing && ch && ch.state === 'fail';
        dl.retest = dl.editing ? !!dl.old.retest : !!(dl.partial && x.re === 'sections');
        dl.secs = dl.editing ? (dl.old.retest_sections || []) : dl.partial ? (dl.partial.out || []) : [];
        dl.reSeg = dl.partial ? [['sections', W.secWords(dl.partial.out).replace(' to fly again', ' only'), 'fa-redo'], ['whole', 'The whole test', 'fa-clipboard-check']] : [];
        /* the partial pass a retest carries over (its examiner first: "usually would be the same examiner") */
        dl.prev = dl.editing ? (dl.old.carry || null) : dl.retest ? { test_id: dl.partial.test_id, date: dl.partial.date, examiner_id: dl.partial.examiner_id, examiner_name: dl.partial.examiner_name, kept: dl.partial.kept, out: dl.partial.out, forms: dl.partial.forms } : null;
        times();
        fleet();
        examiners();
        words();
    }
    function hours() { var d = dl.op.day || {}; return dl.slot && dl.slot.date === dl.x.date && dl.slot.hours ? dl.slot.hours : W.hoursOn(d.opening_hours, dl.x.date, d); }
    function mins(t) { var a = String(t || '0:0').split(':'); return +a[0] * 60 + +a[1]; }
    function hhmm(m) { return McFmt.p2(Math.floor(m / 60) % 24) + ':' + McFmt.p2(m % 60); }
    /* the club's minute of the day now, on the day chosen when it is today (else null) */
    function nowOn(ymd) {
        var c = dl.clock, today = c ? c.today : McFmt.today();
        if (ymd !== today) { return null; }
        if (!c) { var n = new Date(); return n.getHours() * 60 + n.getMinutes(); }
        return c.now + Math.floor((Date.now() - c.at) / 60000);
    }
    function times() {
        var h = hours(), L = +dl.x.len || 240, open = mins(h.open), last = Math.max(open, mins(h.close) - L), first = open, now = nowOn(dl.x.date);
        /* today: the first start after now, on the same half hours as the day (the server refuses a start at or before now) */
        if (now !== null && now >= open) { first = open + (Math.floor((now - open) / 30) + 1) * 30; }
        var list = first <= last ? McPickLists.times(hhmm(first), hhmm(last), 30) : [];
        dl.lateToday = now !== null && first > last;
        if (dl.x.from && !list.some(function (t) { return t.v === dl.x.from; })) { list = list.concat(McPickLists.times(dl.x.from, dl.x.from, 30)).sort(function (a, b) { return a.v < b.v ? -1 : 1; }); }
        if (!angular.equals((dl.times || []).map(function (t) { return t.v; }), list.map(function (t) { return t.v; }))) { dl.times = list; }
        dl.to = dl.x.from ? hhmm(mins(dl.x.from) + L) : '';
    }
    function slotFor(pid) { return ((dl.slot && dl.slot.aircraft) || []).filter(function (a) { return String(a.plane_id) === String(pid); })[0] || null; }
    function fleet() {
        var x = dl.x, has = dl.slot && dl.slot.from === x.from && dl.slot.date === x.date;
        /* a start that has passed (the server's slot says so; an edit keeping its own time may stay): no aircraft is "free" then */
        dl.past = !!(has && dl.slot.in_the_past && !(dl.editing && dl.old.date === x.date && dl.old.from === x.from));
        if (dl.past) { has = false; }
        var rows = (dl.op.aircraft || []).map(function (p) {
            var a = has ? slotFor(p.plane_id) : null, w = a ? a.in_way || [] : [], tst = w.filter(function (z) { return z.kind === 'skill_test'; })[0];
            return { id: String(p.plane_id), reg: p.registration, type: p.type, model: p.model, c: p.colour || undefined,
                off: tst ? W.bkWords(tst) : a && a.state === 'offline' ? 'Offline then' : p.offline && !a ? 'Offline' : '',
                sub: !x.from || !a ? '' : w.length === 1 ? W.bkWords(w[0]) : w.length ? 'Booked ' + W.list2(w.map(function (z) { return z.from + '–' + z.to; })) + ' (' + w.length + ' bookings)' : 'Free ' + x.from + '–' + dl.to };
        });
        if (!angular.equals(rows, dl.acList)) { dl.acList = rows; }
        var free = has ? (dl.slot.aircraft || []).filter(function (a) { return a.state === 'free'; }).map(function (a) { return String(a.plane_id); }) : [];
        if (!angular.equals(free, dl.free)) { dl.free = free; }
        dl.freeLabel = x.from && !dl.past ? 'Free ' + x.from + '–' + dl.to : '';
        var ca = x.ac ? slotFor(x.ac) : null;
        dl.inWay = has && ca ? (ca.in_way || []).filter(function (z) { return z.kind === 'booking'; }) : [];
        dl.held = has && ca ? (ca.in_way || []).filter(function (z) { return z.kind === 'skill_test'; })[0] || null : null;
        dl.nearest = has && !free.length ? dl.slot.nearest : null;
        dl.noneFree = has && !free.length && (dl.slot.aircraft || []).length > 0;
        dl.slotReady = has;
    }
    function busyOf(id) { return ((dl.slot && dl.slot.from === dl.x.from && dl.slot.date === dl.x.date && dl.slot.examiners_busy) || []).filter(function (b) { return String(b.examiner_id) === String(id); })[0] || null; }
    function examiners() {
        var p = dl.prev, ch = dl.stu, fn = dl.first || 'the student';
        var rows = (dl.op.examiners || []).map(function (e) {
            var b = busyOf(e.id), sh = e.share || {}, was = p && +p.examiner_id === +e.id;
            var why = e.kind === 'member' && ch && sh.warn ? (sh.own_instructor ? fn + '’s instructor: ' : 'Taught ' + fn + ' ') + Math.round(+sh.percent || 0) + '% of their instruction' : '';
            return { v: String(e.id), t: e.name,
                s: was ? 'Gave the partial pass on ' + McFmt.date(p.date) + (e.kind === 'visiting' ? ' · visiting examiner' : '') : e.kind === 'visiting' ? 'Visiting · gets an e-mail to sign in' : why || 'Instructor here',
                off: b ? (b.kind === 'skill_test' ? 'Examining ' + (b.who || 'someone else') + ' ' + b.from + '–' + b.to : 'Booked to fly with someone else ' + b.from + '–' + b.to) : '',
                grp: was ? 'Usually the same examiner' : e.kind === 'visiting' ? 'Visiting examiners' : 'Instructors who examine',
                av: e.kind === 'member' ? { code: e.initials, colour: e.colour || undefined } : null, ic: e.kind === 'member' ? null : 'fa-user-tie' };
        });
        var g = function (n) { return rows.filter(function (r) { return r.grp === n; }); };
        rows = g('Usually the same examiner').concat(g('Instructors who examine'), g('Visiting examiners'));
        if (!angular.equals(rows, dl.exRows)) { dl.exRows = rows; }
    }
    /* the notes, the effects and the before → after (mc-effects / mc-delta take html: every name escaped) */
    function words() {
        var x = dl.x, T = dl.T || {}, e = exOf(x.ex), p = dl.prev, stu = dl.stu, name = stu ? stu.name : (stuOf(x.who) || {}).name || '', fn = W.first(name);
        dl.exHint = !p ? 'Everyone who may examine the ' + T.title + ', as kept in Instructors'
            : x.ex && +x.ex === +p.examiner_id ? 'Usually the same examiner does the retest: ' + p.examiner_name + ' gave the partial pass, so it carries over'
            : x.ex ? 'Any examiner who may examine the ' + T.title + ' can do the retest' : 'Usually the same examiner as the partial pass: ' + p.examiner_name;
        dl.otherEx = p && e && +e.id !== +p.examiner_id ? '<b>Another examiner for the retest.</b> ' + E(e.name) + ' sees ' + E(W.failForm(p.forms, T)) + ' ' + E(p.examiner_name) + ' filled in on ' + McFmt.date(p.date)
            + ', and the partial pass carries over: ' + W.secList(p.kept) + ((p.kept || []).length === 1 ? ' stays' : ' stay') + ' passed.' : '';
        dl.editCarry = dl.editing && dl.old.retest ? '<b>The retest of ' + W.secList(dl.secs) + '.</b> ' + (p ? E(W.carry(p, '', T, false)) : 'The sections passed before stay passed.') : '';
        /* FCL.1005: an examiner who is the student's instructor, or gave more than a quarter of the instruction (warns, never refuses) */
        var sh = e && e.kind === 'member' && e.share && e.share.warn ? e.share : null;
        dl.share = null;
        if (sh) {
            var rest = (sh.others || []).filter(function (z) { return z.minutes > 0; }).map(function (z) { return z.name; });
            dl.share = '<b>' + E(e.name) + (sh.own_instructor ? ' is ' + E(fn) + '’s instructor and gave ' : ' gave ') + Math.round(+sh.percent || 0) + '% of ' + E(fn) + '’s flight instruction</b>'
                + (sh.total_minutes > 0 ? ' (' + W.hm(sh.minutes) + ' of ' + W.hm(sh.total_minutes) + ' on ' + E(dl.C) + (rest.length ? '; ' + E(W.list2(rest)) + ' the rest' : '') + ')' : '') + '.'
                + ' The rule as we read it (Part-FCL FCL.1005, a suggestion to check with the CAA): an examiner does not test a student they gave more than a quarter of the instruction to.';
            dl.shareTick = 'Arrange it with ' + e.name + ' all the same';
        }
        var plane = planeOf(x.ac), w = dl.inWay || [];
        dl.move = w.length && plane ? '<b>' + E(plane.registration) + ' is booked ' + w.map(function (z) { return z.from + '–' + z.to + ' by ' + E(z.other_club || !z.who ? 'another club' : z.who) + (W.WHAT[z.what] ? ', ' + W.WHAT[z.what] : ''); }).join(' and ') + '.</b> The test needs it '
            + x.from + '–' + dl.to + '. Nothing is moved by itself: the booking' + (w.length > 1 ? 's are' : ' is') + ' moved by hand, in the scheduler.' : '';
        dl.moveTick = w.length === 1 ? 'I’ll move ' + (w[0].other_club || !w[0].who ? 'that' : w[0].who + '’s') + ' booking' : 'I’ll move these ' + w.length + ' bookings';
        dl.lenHint = +x.len === +dl.op.minutes ? W.hm(dl.op.minutes) + ', the course’s usual length' : 'The course’s usual length is ' + W.hm(dl.op.minutes);
        dl.near = dl.nearest ? dl.nearest.registration + ' is free ' + dl.nearest.from + '–' + dl.nearest.to + ': ' : '';
        var bad = valid(), ins = stu && stu.instructor_id ? insName(stu.instructor_id) : (stuOf(x.who) && stuOf(x.who).instructor ? stuOf(x.who).instructor.name : '');
        dl.fx = null; dl.delta = null; dl.same = false;
        if (!bad || bad === 'ack' || bad === 'mv') {
            if (dl.editing) {
                var t = dl.old, rows = [], nw = { date: x.date, from: x.from, to: dl.to };
                if (t.date !== x.date || t.from !== x.from || t.to !== dl.to) { rows.push(['When', E(W.when(t)), E(W.when(nw))]); }
                if (!t.plane || String(t.plane.id) !== String(x.ac)) { rows.push(['Aircraft', E(t.plane ? t.plane.registration : ''), E(plane ? plane.registration : '')]); }
                var changedEx = !t.examiner || String(t.examiner.id) !== String(x.ex);
                if (changedEx) { rows.push(['Examiner', E(t.examiner ? t.examiner.name : ''), E(e ? e.name : '')]); }
                dl.same = !rows.length;
                if (rows.length) {
                    dl.delta = rows;
                    dl.fx = [['fa-envelope', 'quiet', E(W.emailed([e ? e.name : '', changedEx && t.examiner ? t.examiner.name + ' (who no longer examines it)' : '', t.student.name, t.instructor ? t.instructor.name : ''])) + '.'],
                        ['fa-calendar-check', 'quiet', 'The booking moves with it.']];
                }
            } else {
                var fx = [];
                if (dl.retest) {
                    fx.push(['fa-redo', 'careful', 'Only ' + W.secList(dl.secs) + ' is flown. The sections passed on ' + McFmt.date(dl.partial.date) + ' stay passed.']);
                    if (p && e && +e.id !== +p.examiner_id) { fx.push(['fa-file-signature', 'quiet', E(e.name) + ' sees ' + E(W.failForm(p.forms, T)) + ' ' + E(p.examiner_name) + ' filled in, on their examiner page.']); }
                }
                fx.push(['fa-calendar-check', 'ok', '<b>' + E(plane ? plane.registration : '') + ' is booked for ' + E(name) + '</b>, ' + McFmt.day(x.date) + ', ' + x.from + '–' + dl.to + ', as a skill test with ' + E(e ? e.name : '') + '.']);
                if (w.length) { fx.push(['fa-random', 'careful', E(W.moveWords(w)) + ': the test shows it until it is done.']); }
                fx.push(e && e.kind === 'visiting' ? ['fa-envelope', 'quiet', E(e.name) + ' is e-mailed an invitation to sign in: the test, the aircraft and ' + E(name) + '’s record are on their page.']
                    : ['fa-user-tie', 'quiet', E(e ? e.name : '') + ' sees it on their examiner page in the Instructor Dashboard.']);
                /* the student is e-mailed the day and time (E4, CONTRACT §12.9) and has the booking. Their instructor is not on the
                   booking, nor e-mailed on arranging: they see it on the student's page in the Instructor Dashboard (Fable 5.2 review,
                   29 Nov 2026: the drawn "sees it in their bookings" was not true for the instructor) */
                fx.push(['fa-user-graduate', 'quiet', E(name) + ' is e-mailed the day and time, and sees it in their bookings.' + (ins ? ' ' + E(ins) + ', their instructor, sees it under Exams & forms on ' + E(W.first(name)) + '’s page in the Instructor Dashboard.' : '')]);
                fx.push(['fa-hourglass-half', 'quiet', 'Until the result is in, ' + E(dl.C) + ' shows “Waiting for ' + E(e ? e.name : '') + '’s result”.']);
                dl.fx = fx;
            }
        }
    }
    function insName(id) { var r = ((dl.op && dl.op.students) || []).filter(function (z) { return z.instructor && +z.instructor.user_id === +id; })[0]; return r ? r.instructor.name : ''; }
    /* the dialog's own order: who → from → aircraft → held by a test → examiner → examiner busy → share tick → move tick */
    function valid() {
        var x = dl.x;
        if (!x.who) { return 'who'; }
        if (!x.from) { return 'from'; }
        if (dl.past) { return 'past'; }
        if (!x.ac) { return 'ac'; }
        if (dl.held) { return 'acbusy'; }
        if (!x.ex) { return 'ex'; }
        if (busyOf(x.ex)) { return 'exbusy'; }
        if (dl.share && !x.ack) { return 'ack'; }
        if ((dl.inWay || []).length && !x.mv) { return 'mv'; }
        return null;
    }
    var MSG = { who: 'Choose the student', from: 'Choose the time', past: 'That time has passed: choose a later one.', ac: 'Choose the aircraft', acbusy: 'Another skill test has it then: choose another', ex: 'Choose the examiner',
        exbusy: 'Examining someone else then: choose another', ack: 'Tick it to go on, or choose another examiner', mv: 'Tick it to go on, or choose a free aircraft' };
    dl.msg = function (k) { var x = dl.x; return x.err === k || (k === 'from' && x.err === 'past') || (k === 'ac' && x.err === 'acbusy') || (k === 'ex' && x.err === 'exbusy') ? (x.msg || msgOf(x.err)) : ''; };
    /* an examiner who instructs here may be busy teaching rather than examining: the server's own words for each */
    function msgOf(k) { var b = k === 'exbusy' ? busyOf(dl.x.ex) : null; return b && b.kind === 'booking' ? 'Booked to fly with someone else then: choose another' : MSG[k]; }
    dl.bad = function (k) { return !!dl.msg(k); };

    /* which aircraft and examiners are free for the day + start + length (latest wins, 200 ms) */
    function readSlot() {
        var x = dl.x;
        if (slotT) { $timeout.cancel(slotT); }
        if (!x.from || !x.date) { dl.slot = null; build(); return; }
        slotT = $timeout(function () {
            var my = ++slotSeq;
            W.slot(o.club, { course_id: o.course_id, date: x.date, from: x.from, minutes: x.len, user_id: x.who, edit_id: dl.editing ? dl.old.id : '' }).then(function (d) {
                if (my !== slotSeq) { return; }
                if (!d || d.success === false) { dl.slot = null; if (d && d.field) { x.err = d.field; x.msg = K.err(d); ToastService.handledInline(); } build(); return; }
                dl.slot = d;
                build();
                /* a start kept from earlier that has passed meanwhile is said at once, under Starts at */
                if (dl.past && !x.err) { x.err = 'past'; x.msg = ''; }
            });
        }, 200);
    }
    /* ── what the person changes ── */
    dl.whoPicked = function (v) {
        var x = dl.x;
        x.who = v || ''; x.err = null; x.msg = ''; x.ack = false; x.re = 'sections';
        if (!v) { build(); return; }
        readOptions(false).then(function () { var pe = prevEx(dl.op); if (pe) { x.ex = pe; } build(); readSlot(); });
    };
    dl.rePick = function (v) { dl.x.re = v; build(); };
    dl.datePicked = function () { var x = dl.x; x.err = null; x.msg = ''; x.mv = false; times(); readSlot(); };
    dl.fromPicked = function (v) { var x = dl.x; x.from = v || ''; x.err = null; x.msg = ''; x.mv = false; times(); readSlot(); };
    dl.lenPick = function (v) {
        var x = dl.x;
        if (v === 'other') { x.lenOther = true; dl.lenX = x.len; return; }
        x.len = v; x.lenOther = false; x.err = null; x.mv = false; dl.lenX = v; times(); readSlot();
    };
    dl.lenPicked = function (v) { var x = dl.x; if (!v) { return; } x.len = String(v); x.lenOther = true; x.mv = false; x.err = null; times(); readSlot(); };
    dl.lenSel = function () { return dl.x.lenOther ? 'other' : dl.x.len; };
    dl.acPicked = function (v) { var x = dl.x; x.ac = v || ''; x.mv = false; x.err = null; x.msg = ''; build(); };
    dl.exPicked = function (v) { var x = dl.x; x.ex = v || ''; x.ack = false; x.err = null; x.msg = ''; build(); };
    dl.useNearest = function () { var x = dl.x, n = dl.nearest; if (!n) { return; } x.from = n.from; x.ac = String(n.plane_id); x.mv = false; x.err = null; times(); readSlot(); };
    dl.tick = function () { dl.x.err = null; dl.x.msg = ''; build(); };

    /* ── Arrange it / Save the changes ── */
    dl.save = function () {
        var x = dl.x, bad = valid();
        if (bad) { x.err = bad; x.msg = ''; return; }
        if (dl.saving || (dl.editing && dl.same)) { return; }
        dl.saving = true;
        var body = { date: x.date, from: x.from, minutes: +x.len, plane_id: +x.ac, examiner_id: +x.ex, share_ack: x.ack ? 1 : 0, move_ack: x.mv ? 1 : 0 };
        var p = dl.editing ? W.changeSave(o.club, dl.old.id, body)
            : W.arrangeSave(o.club, angular.extend(body, { course_id: +o.course_id, user_id: +x.who, what: dl.partial ? x.re : 'whole' }));
        p.then(function (d) {
            dl.saving = false;
            if (!d || d.success === false) { refused(d); return; }
            var e = exOf(x.ex), mv = d.moves || [];
            var msg = d.message || '';
            if (dl.editing) { msg += ' ' + (W.emailed(d.emailed) ? W.emailed(d.emailed) + '.' : ''); }
            else { msg += ' ' + (W.emailed(d.emailed) ? W.emailed(d.emailed) + '.' : e && e.kind === 'visiting' ? e.name + ' is e-mailed an invitation to sign in.' : (e ? e.name : 'The examiner') + ' sees it on their examiner page.'); }
            if (mv.length) { msg += ' ' + W.moveWords(mv) + (dl.editing ? ', by hand.' : ', by hand in the scheduler.'); }
            if (d.waiting_list) { msg += ' The test’s booking waits on the aircraft’s waiting list until the other booking moves.'; }
            ToastService.success(msg.replace(/\s+/g, ' ').trim(), '');
            finish({ done: true, test: d.test });
        });
    };
    var FIELDS = { who: 'who', from: 'from', date: 'from', minutes: 'from', ac: 'ac', ex: 'ex', ack: 'ack', mv: 'mv' };
    function refused(d) {
        var x = dl.x, f = d && d.field && FIELDS[d.field];
        if (d && d.error === 'NOTHING_CHANGED') { dl.same = true; ToastService.handledInline(); return; }
        if (d && d.error === 'AIRCRAFT_HELD_BY_TEST') { f = 'acbusy'; }
        if (d && d.error === 'EXAMINER_BUSY') { f = 'exbusy'; }
        if (f) {
            x.err = f; x.msg = K.err(d); ToastService.handledInline();
            if (d.error === 'SHARE_ACK_REQUIRED' || d.error === 'MOVE_ACK_REQUIRED' || d.error === 'AIRCRAFT_HELD_BY_TEST' || d.error === 'EXAMINER_BUSY' || d.error === 'IN_THE_PAST' || d.error === 'STUDENT_BUSY') { readSlot(); }
            if (d.error === 'SHARE_ACK_REQUIRED' || d.error === 'MOVE_ACK_REQUIRED') { x.msg = ''; }
            return;
        }
        K.failed(d, dl.editing ? 'Not changed' : 'Not arranged');
    }
    function finish(r, quiet) { if (dl.saving && !quiet) { return; } if (dl.onClose) { dl.onClose({ result: r }); } }
    dl.close = function () { finish({ done: false }); };
}

/* ═════════════ <crs-st-paper> — Record a skill test / Record the retest, from a paper form (admins) ═════════════ */
app.directive('crsStPaper', crsStPaperDirective);
crsStPaperDirective.$inject = ['$animate'];
function crsStPaperDirective($animate) {
    return {
        restrict: 'E',
        scope: { opts: '=', onClose: '&?' },
        templateUrl: 'views/v2/mc_courses/_st_paper.html',
        controller: 'McCrsStPaperController',
        controllerAs: 'dl',
        bindToController: true,
        link: function (scope, el) {
            if (el[0].parentNode !== document.body) { document.body.appendChild(el[0]); }
            $animate.enabled(el, false);
            scope.$on('$destroy', function () { el.remove(); });
        }
    };
}
app.controller('McCrsStPaperController', McCrsStPaperController);
McCrsStPaperController.$inject = ['$scope', 'McCrsSkillTests', 'McCrsKit', 'McFmt', 'ToastService'];
function McCrsStPaperController($scope, McCrsSkillTests, McCrsKit, McFmt, ToastService) {
    var dl = this, W = McCrsSkillTests, K = McCrsKit, E = W.esc, o = dl.opts || {}, optSeq = 0;
    dl.W = W; dl.loading = true; dl.err = null; dl.saving = false; dl.uploading = false;
    dl.a = o.test || null;
    dl.C = o.short || '';
    dl.x = { who: dl.a ? String(dl.a.user_id) : '', date: '', ex: '', ac: '', res: '', sec: {}, files: [], err: null, msg: '' };
    dl.students = []; dl.exRows = []; dl.acList = []; dl.secRows = [];
    /* Flown on: today and earlier (a picker FOR past days) */
    dl.dayOpts = { max: McFmt.today(), dimPast: false, dots: false };
    $scope.$on('crsSt:close', function () { finish({ done: false }, true); });
    W.closeOnLeave($scope, function () { return dl.saving || dl.uploading; }, function () { finish({ done: false }, true); },
        function () { return dl.uploading ? 'The signed form is being sent: leave the page once it is done.' : 'The result is being saved: leave the page once it is done.'; });
    read(true);

    function read(firstTime) {
        var my = ++optSeq;
        return W.options(o.club, { course_id: o.course_id, user_id: dl.x.who || '' }).then(function (d) {
            if (my !== optSeq) { return; }
            dl.loading = false;
            if (!d || d.success === false) {
                if (firstTime && !dl.x.who) { dl.err = K.err(d, 'The skill test could not be prepared.'); ToastService.handledInline(); return; }
                if (firstTime && dl.a) { dl.err = K.err(d, 'The skill test could not be prepared.'); ToastService.handledInline(); return; }
                dl.x.err = 'who'; dl.x.msg = K.err(d); ToastService.handledInline(); return;
            }
            dl.op = d; dl.T = d.test || {}; dl.C = (d.course && d.course.short) || dl.C;
            if (firstTime) { init(); }
            build();
        });
    }
    function init() {
        var x = dl.x, a = dl.a, today = (dl.op.day && dl.op.day.today) || McFmt.today();
        dl.today = today; dl.dayOpts.max = today;
        x.date = a && a.date && a.date <= today ? a.date : today;
        x.ex = a && a.examiner ? String(a.examiner.id) : '';
        x.ac = a && a.plane ? String(a.plane.id) : '';
        resetSecs();
    }
    /* a retest records only its sections flown again (Passed · Not passed); a first test every section (6 = not taken) */
    function retestOf() {
        if (dl.a) { return dl.a.retest ? { secs: dl.a.retest_sections || [], date: dl.a.carry ? dl.a.carry.date : '', out: dl.a.carry ? dl.a.carry.out : dl.a.retest_sections } : null; }
        var ch = dl.op && dl.op.chosen;
        return ch && ch.state === 'partial' && ch.partial ? { secs: ch.partial.out || [], date: ch.partial.date, out: ch.partial.out || [] } : null;
    }
    function resetSecs() {
        var x = dl.x, re = retestOf(), me = (dl.T && dl.T.multi_engine_section) || '6';
        x.sec = {};
        if (re) { re.secs.forEach(function (k) { x.sec[k] = ''; }); }
        else { (dl.T.sections || []).forEach(function (s) { x.sec[s.key] = s.key === me ? 'na' : ''; }); }
    }
    function build() {
        var d = dl.op, x = dl.x, T = dl.T;
        dl.students = (d.students || []).map(function (r) {
            return { v: String(r.user_id), t: r.name, av: 'member', s: r.state && r.state !== 'none' ? W.stWords({ st: r.state, out: r.out, retest: r.retest }) : '',
                off: dl.a ? '' : r.off === 'arranged' ? 'Arranged: record it from its row' : r.off === 'passed' ? 'Passed already' : '' };
        });
        var ex = (d.examiners || []).slice();
        if (dl.a && dl.a.examiner && !ex.some(function (e) { return +e.id === +dl.a.examiner.id; })) { ex.push(dl.a.examiner); }
        var rows = ex.map(function (e) {
            return { v: String(e.id), t: e.name, s: e.kind === 'visiting' ? 'Visiting examiner' : 'Instructor here', grp: e.kind === 'visiting' ? 'Visiting examiners' : 'Instructors who examine',
                av: e.kind === 'member' ? { code: e.initials, colour: e.colour || undefined } : null, ic: e.kind === 'member' ? null : 'fa-user-tie' };
        });
        rows = rows.filter(function (r) { return r.grp === 'Instructors who examine'; }).concat(rows.filter(function (r) { return r.grp !== 'Instructors who examine'; }));
        if (!angular.equals(rows, dl.exRows)) { dl.exRows = rows; }
        var ac = (d.aircraft || []).map(function (p) { return { id: String(p.plane_id), reg: p.registration, type: p.type, model: p.model, c: p.colour || undefined }; });
        if (!angular.equals(ac, dl.acList)) { dl.acList = ac; }
        dl.re = retestOf();
        dl.partialOk = !!T.has_partial;
        dl.resSeg = T.has_partial ? [['pass', 'Pass', 'fa-check'], ['partial_pass', 'Partial pass', 'fa-adjust'], ['fail', 'Fail', 'fa-times']] : [['pass', 'Pass', 'fa-check'], ['fail', 'Fail', 'fa-times']];
        var keys = dl.re ? dl.re.secs : null;
        dl.secRows = (T.sections || []).filter(function (s) { return !keys || keys.indexOf(s.key) > -1; });
        dl.secOpts = dl.re ? [['pass', 'Passed'], ['fail', 'Not passed']] : [['pass', 'Passed'], ['fail', 'To fly again'], ['na', 'Not taken']];
        dl.showSecs = T.has_partial && (dl.re || (x.res && x.res !== 'pass'));
        var name = stuName(), fn = W.first(name), fails = Object.keys(x.sec).filter(function (k) { return x.sec[k] === 'fail'; });
        dl.stuName = name;
        dl.arrNote = dl.a ? '<b>' + E(dl.a.student.name) + '’s test, arranged for ' + E(W.when(dl.a)) + ' with ' + E(dl.a.examiner ? dl.a.examiner.name : 'the examiner') + '.</b> Normally '
            + E(dl.a.examiner ? dl.a.examiner.name : 'the examiner') + ' records the result on their own page, on the day or the next day. Record it here only from their signed paper form.' : '';
        dl.reNote = dl.re && name ? '<b>' + E(name) + '’s retest.</b> The partial pass of ' + McFmt.date(dl.re.date) + ' left ' + W.secWords(dl.re.out).toLowerCase() + '. Only ' + (dl.re.secs.length === 1 ? 'that section is' : 'those are') + ' flown now.' : '';
        var code = T.report && T.report.prepared ? T.report.code : (T.code && !T.check ? T.code : '');
        dl.sub = (T.title || '') + (code ? ' · ' + code : '');
        var failing = dl.re ? fails.length > 0 : x.res && x.res !== 'pass';
        dl.fileHint = 'A photo or a PDF of the examiner’s signed ' + (code || 'report') + (failing && T.report && T.report.fail ? ', and the failure form (' + String(T.report.fail).toUpperCase() + ')' : failing ? ', and the failure form' : '') + '. Kept on the student’s record, Exams & forms.';
        /* when valid: what this changes */
        dl.delta = null; dl.fx = null;
        if (!valid()) {
            var now = dl.re ? { st: fails.length ? 'fail' : 'pass', out: [], retest: true } : { st: x.res === 'partial_pass' ? 'partial' : x.res, out: x.res === 'partial_pass' ? fails : [] };
            var ch = d.chosen || {}, was = { st: ch.state || 'none', out: ch.out || [], retest: ch.retest };
            var e = exRow(x.ex), rows = [[E(name) + ' · ' + E(T.title), E(W.stWords(was)), E(W.stWords(now))]];
            if (now.st === 'pass') { rows.push([E(name) + ' · the ' + E(dl.C) + ' course', 'On the course', 'Completed ' + McFmt.date(x.date)]); }
            var ins = ch.instructor_id ? insName(ch.instructor_id) : '';
            var fx = [now.st === 'pass' ? ['fa-check', 'ok', '<b>' + E(fn) + '’s “' + E(T.title) + '” is met.</b>'] : now.st === 'partial' ? ['fa-adjust', 'careful', '<b>Not met yet.</b> ' + E(W.secWords(now.out)) + ': arrange the retest from the result.'] : ['fa-times', 'no', '<b>Not met.</b> The whole test is flown again.']];
            if (now.st === 'pass') { fx.push(['fa-flag-checkered', 'ok', '<b>' + E(fn) + '’s ' + E(dl.C) + ' course is marked complete</b>, on ' + McFmt.date(x.date) + ', the day of the test.']); }
            fx.push(['fa-folder-open', 'quiet', 'The signed form is kept on ' + E(fn) + '’s record, Exams &amp; forms.']);
            if (dl.a) { fx.push(['fa-user-tie', 'quiet', E(e ? e.t : '') + '’s page shows it as recorded by the club.']); }
            /* flown before the day it was arranged for: that later booking goes (skilltests-review 6) */
            if (dl.a && dl.a.booking && dl.a.date && x.date < dl.a.date) {
                fx.push(['fa-calendar-times', 'careful', '<b>The booking on ' + E(McFmt.day(dl.a.date)) + ' is cancelled</b>' + (dl.a.plane ? ': ' + E(dl.a.plane.registration) + ' is free again then' : '') + '.']);
            }
            fx.push(now.st === 'pass' ? ['fa-eye', 'quiet', 'Nobody is e-mailed: ' + E(fn) + (ins ? ' and ' + E(W.first(ins)) + ' see it on their pages.' : ' sees it on their page.')]
                : ['fa-eye', 'quiet', E(fn) + ' sees the result on ' + E(dl.C) + ' in My Account, Training. Nobody else is e-mailed.']);
            dl.delta = rows; dl.fx = fx; dl.now = now;
        }
    }
    function stuName() { var x = dl.x; if (dl.a) { return dl.a.student.name; } var r = ((dl.op && dl.op.students) || []).filter(function (z) { return String(z.user_id) === String(x.who); })[0]; return r ? r.name : ''; }
    function exRow(id) { return (dl.exRows || []).filter(function (r) { return String(r.v) === String(id); })[0] || null; }
    function insName(id) { var r = ((dl.op && dl.op.students) || []).filter(function (z) { return z.instructor && +z.instructor.user_id === +id; })[0]; return r ? r.instructor.name : ''; }
    /* the dialog's own order: who → examiner → aircraft → result → sections → the signed form */
    function valid() {
        var x = dl.x, T = dl.T || {};
        if (!x.who) { return 'who'; }
        if (!x.ex) { return 'ex'; }
        if (!x.ac) { return 'ac'; }
        if (!dl.re && !x.res) { return 'res'; }
        var keys = Object.keys(x.sec);
        if (T.has_partial && !dl.re && x.res !== 'pass' && !keys.some(function (k) { return x.sec[k] === 'fail'; })) { return 'sec'; }
        if (T.has_partial && !dl.re && x.res !== 'pass' && keys.some(function (k) { return !x.sec[k]; })) { return 'sec'; }
        if (dl.re && keys.some(function (k) { return !x.sec[k]; })) { return 'sec'; }
        if (!x.files.length) { return 'file'; }
        return null;
    }
    var MSG = { who: 'Choose the student', ex: 'Choose the examiner', ac: 'Choose the aircraft', res: 'Pass, partial pass or fail?', file: 'Attach the signed form' };
    dl.msg = function (k) {
        var x = dl.x;
        if (x.err !== k) { return ''; }
        if (x.msg) { return x.msg; }
        if (k === 'res' && !dl.partialOk) { return 'Pass or fail?'; }
        if (k === 'sec') { var keys = Object.keys(x.sec); return dl.re || (keys.some(function (z) { return x.sec[z] === 'fail'; }) && keys.some(function (z) { return !x.sec[z]; })) ? 'Say how each section went' : 'A partial pass or a fail has at least one section to fly again'; }
        return MSG[k] || '';
    };
    dl.whoPicked = function (v) { var x = dl.x; x.who = v || ''; x.err = null; x.msg = ''; x.res = ''; read(false).then(function () { resetSecs(); build(); }); };
    dl.picked = function () { dl.x.err = null; dl.x.msg = ''; build(); };
    dl.resPick = function (v) { var x = dl.x; x.res = v; x.err = null; x.msg = ''; resetSecs(); build(); };
    dl.secPick = function (k, v) { dl.x.sec[k] = v; dl.x.err = null; dl.x.msg = ''; build(); };
    /* the signed form: a photo or a PDF, sent at once (a pending file of this admin's until the result is saved) */
    dl.files = function (files) {
        var list = Array.prototype.slice.call(files || []);
        if (!list.length || dl.uploading) { return; }
        dl.uploading = true;
        if (dl.x.err === 'file') { dl.x.err = null; dl.x.msg = ''; }
        var next = function () {
            var f = list.shift();
            if (!f) { dl.uploading = false; build(); return; }
            W.upload(o.club, f).then(function (d) {
                if (!d || d.success === false) { dl.uploading = false; dl.x.err = 'file'; dl.x.msg = K.err(d, 'The file could not be sent.'); ToastService.handledInline(); build(); return; }
                d.file.ic = /^image\//.test(d.file.mime || '') ? 'fa-file-image' : 'fa-file-pdf';   /* as the card's result tags */
                dl.x.files.push(d.file); dl.x.err = null; dl.x.msg = '';
                next();
            });
        };
        next();
    };
    dl.pick = function () { var el = document.getElementById('crs-st-file'); if (el && !dl.uploading) { el.value = ''; el.click(); } };
    dl.dropFile = function (f) { dl.x.files = dl.x.files.filter(function (z) { return z.id !== f.id; }); build(); };
    dl.save = function () {
        var x = dl.x, bad = valid();
        if (bad) { x.err = bad; x.msg = ''; return; }
        if (dl.saving) { return; }
        dl.saving = true;
        var fails = Object.keys(x.sec).filter(function (k) { return x.sec[k] === 'fail'; });
        var result = dl.re ? (fails.length ? 'fail' : 'pass') : x.res;
        var sections = {};
        if (dl.re || result !== 'pass') { Object.keys(x.sec).forEach(function (k) { sections[k] = x.sec[k]; }); }
        var body = { course_id: +o.course_id, date: x.date, examiner_id: +x.ex, plane_id: +x.ac, result: result, sections: sections, file_ids: x.files.map(function (f) { return f.id; }) };
        if (!dl.a) { body.user_id = +x.who; }
        W.paperSave(o.club, dl.a ? dl.a.id : 0, body).then(function (d) {
            dl.saving = false;
            if (!d || d.success === false) {
                var f = d && d.field, map = { who: 'who', date: 'date', ex: 'ex', ac: 'ac', result: 'res', sections: 'sec', file: 'file' };
                if (f && map[f]) { x.err = map[f]; x.msg = K.err(d); ToastService.handledInline(); return; }
                K.failed(d, 'Not recorded'); return;
            }
            var name = stuName(), C = dl.C;
            ToastService.success(name + ': ' + (dl.re ? (result === 'pass' ? 'retest passed. The skill test is met' : 'retest not passed. The whole test is flown again')
                : result === 'pass' ? 'Pass recorded. The skill test is met' : result === 'partial_pass' ? 'Partial pass recorded' : 'Fail recorded')
                + (d.completed_course ? '. The ' + C + ' course is marked complete; nobody is e-mailed' : '')
                + (d.booking_cancelled ? '. The booking on ' + McFmt.day(d.booking_cancelled) + ' is cancelled' : ''), '');
            finish({ done: true, test: d.test });
        });
    };
    function finish(r, quiet) { if ((dl.saving || dl.uploading) && !quiet) { return; } if (dl.onClose) { dl.onClose({ result: r }); } }
    dl.close = function () { finish({ done: false }); };
}
