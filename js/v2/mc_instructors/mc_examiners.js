/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 · Instructors · Examiners (prefix mci-) · 28 Nov 2026 build · OWNER: package examiners.
   Contract: mockups/v2-build/b28/CONTRACT.md §2.2, §5.3, §6. Design: mockups/manage-club/instructors.html
   (instructors-examiners.js, examiner-world.js, css/instructors-examiners.css; approved 27 Nov, re-approved 28 Nov 2026).
   API (examiners-be.md): /api/v1/manage_club/v2/examiners/{club}/… — reads for Ops staff, Accounting staff, any instructor
   of the club and the Head of Training; every change for the club's staff and the Head of Training (`can.change`).

   What lives here (views/v2/mc_instructors/, styles: the "Examiners (28 Nov 2026)" section of css/v2/mc-instructors.css):
     • McxData / McxModel           the E1–E11 calls; the mockup's words (EXI) on the API's facts (status words are made HERE,
                                    from facts: the server sends none)
     • the Examiners view           the team page's third view (dashboard.v2.mc_instructors?view=exam): _examiners.html,
                                    McExaminersController as ex (inside the team page's scope: vm = McInstructorsTeamController)
     • a visiting examiner's page   dashboard.v2.mc_examiner /manage_club/examiners/:examiner_id, examiner.html,
                                    McExaminerController (v2 only; classic → the Instructors page)
     • the Examining card           One instructor › What they teach: _examining.html, McExaminingController as xm
     • <mci-ex-dialogs>             the six dialogs (Make an examiner, Change, take a test away, Switch off, Take away their
                                    access, Invite a visiting examiner) and every write, ONE copy for the three places above
     • <mci-ex-test>                one skill test row (the date badge, who, the examiner's share of the instruction)
   Taking an examiner away (a test kind, the Examiner switch, a visiting examiner's access) CANCELS the skill tests arranged
   with them: the dialog names them; the server answers CONFIRM_REQUIRED + `tests` when it holds others, and the press is sent
   again with confirm only when the tests the dialog showed are exactly the server's. No native <select>, alert, confirm, prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_examiner', {
        // not under /manage_club/instructors/:user_id (dashboard.v2.mc_instructor would swallow it)
        url: '/manage_club/examiners/:examiner_id',
        templateUrl: 'views/v2/mc_instructors/examiner.html',
        controller: 'McExaminerController',
        controllerAs: 'vm',
        data: { mcArea: 'ops', mcOpen: ['accounting', 'instructor'] }
    });
    DesignRoutesProvider.classic('dashboard.v2.mc_examiner', 'dashboard.manage_instructor_bookings');
}]);

/* ═════════════ McxData — the package's API (examiners-be.md E1–E11) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McxData', McxData);
McxData.$inject = ['$http'];
function McxData($http) {
    function base(club) { return '/api/v1/manage_club/v2/examiners/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function get(club, path) { return $http.get(base(club) + path).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    return {
        page: function (club) { return get(club, ''); },
        visiting: function (club, id) { return get(club, '/visiting/' + (+id || 0)); },
        instructor: function (club, uid) { return get(club, '/instructor/' + (+uid || 0)); },
        switchOn: function (club, uid, body) { return post(club, '/instructor/' + (+uid || 0), body); },
        save: function (club, id, body) { return $http.put(base(club) + '/examiner/' + (+id || 0), body || {}).then(ok, bad); },
        tick: function (club, id, body) { return post(club, '/examiner/' + (+id || 0) + '/kinds', body); },
        switchOff: function (club, id, confirm) { return $http['delete'](base(club) + '/examiner/' + (+id || 0) + (confirm ? '?confirm=1' : '')).then(ok, bad); },
        invite: function (club, body) { return post(club, '/visiting', body); },
        resend: function (club, id) { return post(club, '/visiting/' + (+id || 0) + '/resend'); },
        revoke: function (club, id, body) { return post(club, '/visiting/' + (+id || 0) + '/revoke', body); },
        reinvite: function (club, id) { return post(club, '/visiting/' + (+id || 0) + '/reinvite'); }
    };
}

/* ═════════════ McxModel — the mockup's helpers (instructors-examiners.js EXI) on the API's facts ═════════════ */
app.factory('McxModel', McxModel);
McxModel.$inject = ['$rootScope', 'McClub', 'McFmt', 'MciModel'];
function McxModel($rootScope, McClub, McFmt, MciModel) {
    var SHARE_MAX = 0.25;
    var NOPE = 'Only the club’s staff can change who examines';
    var m = {
        NOPE: NOPE, SHARE_MAX: SHARE_MAX, club: club, esc: esc, list2: list2, ukDay: ukDay, kindsOf: kindsOf, order: order, words: words,
        formWords: formWords, formShort: formShort, tip: tip, first: first, live: live, status: status, decorate: decorate, test: test,
        tests: tests, shareWords: shareWords, testWords: testWords, when: when, mailedTo: mailedTo, toldWords: toldWords, loseFx: loseFx,
        accessWords: accessWords, logWords: logWords, canSee: canSee, cxLine: cxLine, earlierLine: earlierLine, ruleTail: ruleTail,
        ahead: ahead, limits: limits, mail: mail
    };
    return m;

    /* an e-mail address in two parts, so a long one breaks before its "@" first (a <wbr> between them in the markup), then anywhere
       (the waiting note, the visiting page's Access card, the invitation's step 2; polish pass, 29 Nov 2026) */
    function mail(s) { s = String(s || ''); var at = s.indexOf('@'); return at > 0 ? [s.slice(0, at), s.slice(at)] : [s, '']; }

    /* which club: the one the person holds Ops at, else Accounting, else the club they instruct at (a plain instructor or the
       Head of Training holds no Manage Club area: McClub.id() can't find their club) */
    function club() {
        var cu = ($rootScope.globals && $rootScope.globals.currentUser) || {}, cci = cu.current_club_instructor;
        return McClub.id('ops') || McClub.id('accounting') || +((cci && (cci.id || cci)) || 0) || 0;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    function list2(a) { a = (a || []).filter(function (x) { return x; }); return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    /* a UTC time of the API ('Y-m-d H:i:s') → the club's day ('Y-m-d', UK); a bare day stays as it is */
    function ukDay(ts) {
        var s = String(ts || '');
        if (!s) { return ''; }
        if (!/\d\d:\d\d/.test(s)) { return s.slice(0, 10); }
        try {
            var d = new Date(s.replace(' ', 'T').slice(0, 19) + 'Z');
            if (!isNaN(d.getTime())) { return d.toLocaleDateString('en-CA', { timeZone: 'Europe/London' }); }
        } catch (e) { /* an old browser: the UTC day */ }
        return s.slice(0, 10);
    }
    /* the API's kinds list ({key, title, short, code, check, form_title, has_partial}) with each one's words */
    function kindsOf(list) {
        var K = { list: [], by: {}, keys: [] };
        (list || []).forEach(function (k) {
            k._form = formShort(k);
            k._formWords = formWords(k);
            k._tip = tip(k);
            K.list.push(k);
            K.by[k.key] = k;
            K.keys.push(k.key);
        });
        return K;
    }
    function order(keys, K) { var o = K.keys; return (keys || []).filter(function (k) { return o.indexOf(k) > -1; }).sort(function (a, b) { return o.indexOf(a) - o.indexOf(b); }); }
    function words(keys, K) { var ks = order(keys, K); return ks.length ? list2(ks.map(function (k) { return K.by[k].short; })) : 'Nothing'; }
    /* the CAA report a test kind prepares (NPPL(A)'s form number is still to confirm; a LAPL(A)'s SRG2127 was withdrawn by the
       CAA, so its kind reads prepared: false and the examiner attaches their own, as on the course page) */
    function hasForm(k) { return !!k.code && k.prepared !== false; }
    function formWords(k) { return k.check ? 'Report: form number to confirm' : hasForm(k) ? 'Report ' + k.code : 'No CAA form in ToAviate yet'; }
    function formShort(k) { return k.check ? 'No. to confirm' : hasForm(k) ? k.code : 'No form yet'; }
    function tip(k) { return k.title + ': ' + (k.check ? k.form_title + ', its CAA form number to confirm' : hasForm(k) ? k.form_title + ' (' + k.code + ')' : 'no CAA form in ToAviate yet: the examiner attaches their own'); }
    function first(e) { return (e && (e.first_name || String(e.name || '').split(' ')[0])) || ''; }
    /* a visiting examiner whose access was taken away counts nowhere */
    function live(e) { return !!e && (e.kind !== 'visiting' || e.access !== 'none'); }
    /* ONE status per examiner (no certificate expiry: the club holds none, owner 27 Nov) */
    function status(e, today) {
        if (e.kind === 'visiting' && e.access === 'none') {
            return { k: 'none', tone: 'muted', hero: 'muted', label: 'No access', ic: 'fa-user-slash', s: 'Access taken away ' + McFmt.day(ukDay(e.off && e.off.at) || today) };
        }
        if (e.kind === 'visiting' && e.access === 'invited') {
            var rs = e.resent && ukDay(e.resent.at);
            return { k: 'inv', tone: 'info', hero: 'warn', label: 'Invited, not signed in yet', ic: 'fa-envelope',
                s: rs ? 'Sent again ' + (rs === today ? 'today' : McFmt.day(rs)) : 'Invited ' + McFmt.day(ukDay(e.invited && e.invited.at)) };
        }
        if (e.kind === 'visiting') {
            return { k: 'ok', tone: 'good', hero: '', label: 'Examines', ic: 'fa-check', s: e.last_signin_at ? 'Signed in · last visit ' + McFmt.day(ukDay(e.last_signin_at)) : 'Signed in' };
        }
        return { k: 'ok', tone: 'good', hero: '', label: 'Examines', ic: 'fa-check', s: 'Instructor here' };
    }
    /* an examiner row of the API, drawn: its ticks, words, colour; `team` = may open the instructor's page (Ops') */
    function decorate(e, K, today, team) {
        e._first = first(e);
        e._live = live(e);
        e._on = {};
        (e.tests || []).forEach(function (k) { e._on[k] = true; });
        e._tests = order(e.tests, K);
        e._shorts = e._tests.map(function (k) { return K.by[k].short; });
        e._st = status(e, today);
        e._member = e.kind === 'member';
        e._c = e._member ? MciModel.colourOf(e) : '';
        e._sub = e._member ? 'Instructor' + ((e.roles || []).length ? ' · ' + e.roles.join(' · ') : '') : 'Visiting examiner';
        e._open = e._member ? !!team : true;
        return e;
    }
    function arr(v) {
        if (angular.isArray(v)) { return v.map(String).filter(function (x) { return x; }); }
        return String(v || '').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x; });
    }
    function nameOf(p) { return angular.isObject(p) ? String(p.name || ((p.first_name || '') + ' ' + (p.last_name || '')).trim()) : String(p || ''); }
    /* one skill test, from either shape: a skill-test ROW (McSkillTests::for_club / for_examiner) or an examiner's arranged
       test (McExaminers::arranged_tests: what taking them away cancels) */
    function test(x, K, today, exById) {
        var kind = String(x.test_key || x.kind || ''), k = (K && K.by[kind]) || {};
        var ex = x.examiner && angular.isObject(x.examiner) ? x.examiner : null;
        var share = x.share != null && x.share !== '' ? +x.share : x.share_percent != null && x.share_percent !== '' ? +x.share_percent / 100 : null;
        var t = {
            id: +x.id, kind: kind, short: x.short || k.short || kind, title: k.title || '', retest: !!(x.retest || +x.retest_of),
            sections: arr(x.retest_sections || x.sections_flown), out: arr(x.out),
            student: nameOf(x.student) || x.student_name || '', studentId: +(x.user_id || (x.student && x.student.id) || 0),
            instructor: nameOf(x.instructor), examinerId: +((ex && ex.id) || x.examiner_id || 0),
            examinerName: (ex && ex.name) || x.examiner_name || '', examinerKind: (ex && ex.kind) || '',
            date: String(x.date || x.test_date || '').slice(0, 10), from: String(x.from || '').slice(0, 5), to: String(x.to || '').slice(0, 5),
            reg: (x.plane && (x.plane.reg || x.plane.registration)) || x.registration || '', share: isNaN(share) ? null : share,
            state: x.state || 'arranged', result: x.result || null, courseId: +(x.course_id || (x.course && x.course.id) || 0),
            reason: (x.called_off && x.called_off.reason) || x.called_off_reason || '', told: (x.called_off && x.called_off.told) || x.told || null
        };
        var e = exById && t.examinerId ? exById[t.examinerId] : null;
        if (e) { t.examinerName = e.name; t.examinerKind = e.kind; }
        t.studentFirst = t.student.split(' ')[0];
        t.examinerFirst = e ? first(e) : t.examinerName.split(' ')[0];
        var b = MciModel.badge(t.date);
        t._b = { dow: t.date === today ? 'Today' : b.dow, n: b.n, mon: b.mon };
        t._t = t.student + ' · ' + t.short + (t.retest ? ' retest' : ' skill test');
        t._time = t.from ? t.from + '–' + t.to : '';
        var base = [t.reg, t.instructor ? t.instructor + '’s student' : ''].filter(function (s) { return s; }).join(' · ');
        var tail = t.sections.length ? ' · section ' + t.sections.join(', ') + ' only' : '';
        t._n = base + tail;
        t._nEx = base + (t.examinerName ? (base ? ' · ' : '') + 'examined by ' + t.examinerName + (t.examinerKind === 'visiting' ? ' (visiting)' : '') : '') + tail;
        t._flown = t.state !== 'arranged';
        t._share = !t._flown && t.examinerName && t.share !== null ? shareWords(t, t.examinerFirst) : '';
        t._shareBad = (t.share || 0) > SHARE_MAX;
        var fly = toFly(t);
        t._res = { pass: { tone: 'good', label: 'Pass', ic: 'fa-check' }, partial_pass: { tone: 'warn', label: 'Partial pass: ' + fly, ic: 'fa-adjust' },
            partial: { tone: 'warn', label: 'Partial pass: ' + fly, ic: 'fa-adjust' }, fail: { tone: 'bad', label: 'Fail', ic: 'fa-times' } }[t.result] || null;
        t._fly = fly;
        return t;
    }
    function tests(list, K, today, exById) { return (list || []).map(function (x) { return test(x, K, today, exById); }); }
    /* the tests still AHEAD: arranged, today or later (the mockup's upcoming()). The skill-test reads' `upcoming` is every arranged
       test whatever its day: one on a past day waits for its result (or the admins' paper result) and is not "next", nor
       something taking the examiner away cancels (review 28 Nov, finding 2) */
    function ahead(list, today) { return (list || []).filter(function (t) { return t.state === 'arranged' && !!t.date && t.date >= today; }); }
    /* the server's figures (examiners-be: limits {share_max, access_days_after}): one source for the 25 % */
    function limits(l) { var x = l && +l.share_max; if (x > 0 && x < 1) { SHARE_MAX = x; m.SHARE_MAX = x; } }
    /* the sections still to pass after a partial pass */
    function toFly(t) { return t.out.length ? (t.out.length === 1 ? 'section ' : 'sections ') + list2(t.out) + ' to fly again' : 'some sections to fly again'; }
    function shareWords(t, F) {
        var p = Math.round((t.share || 0) * 100), s = t.studentFirst;
        F = F || 'The examiner';
        return p === 0 ? F + ' gave none of ' + s + '’s instruction' : F + ' gave ' + p + '% of ' + s + '’s instruction' + ((t.share || 0) > SHARE_MAX ? ': more than 25%, a warning only' : '');
    }
    function testWords(t) { return t.student + '’s ' + t.short + (t.retest ? ' retest' + (t.sections.length ? ' of section ' + t.sections.join(', ') : '') : ' skill test'); }
    function when(t, today) { return (t.date === today ? 'today' : McFmt.day(t.date)) + (t.from ? ', ' + t.from + '–' + t.to : ''); }
    /* who is e-mailed when a test is cancelled: the examiner (owner, 28 Nov: "lets keep them in the loop"), the student, their instructor */
    function mailedTo(who, t, firstOnly) {
        var seen = [], out = [];
        [who, t.student, t.instructor].forEach(function (n) { if (n && seen.indexOf(n) < 0) { seen.push(n); out.push(firstOnly ? String(n).split(' ')[0] : n); } });
        return list2(out);
    }
    function toldWords(F, n) { return F + (n === 1 ? ', the student and their instructor are e-mailed' : ', the students and their instructors are e-mailed'); }
    /* what each arranged test becomes when its examiner can no longer examine it (mc-effects rows; html, names escaped) */
    function loseFx(xs, who, again, today) {
        return (xs || []).map(function (x) {
            return ['fa-calendar-times', 'careful', '<b>' + esc(testWords(x)) + '</b>, ' + esc(when(x, today)) + (x.reg ? ' in ' + esc(x.reg) : '') + ', is <b>cancelled</b>: the booking goes, and <b>' + esc(mailedTo(who, x)) + '</b> are e-mailed.'];
        }).concat(xs && xs.length ? [['fa-redo', 'quiet', 'Staff can arrange ' + (xs.length === 1 ? 'it' : 'them') + ' again on the course: with another examiner' + (again ? ', or ' + esc(again) : '') + '.']] : []);
    }
    function seesWords(F) { return 'Each test, its aircraft and the student’s whole training record open to ' + F + ' the moment ' + F + ' is put on the test, until 2 weeks after its paperwork'; }
    /* how long a visiting examiner can sign in (owner, 27 + 28 Nov), from the window's facts {state, until, last, open_n, by}.
       29 Nov 2026 (Fable 5.2 review, skilltests): a test whose paperwork is never done still ends the window 15 days after the
       test (by = that day while open; last.unfinished when it ended that way) */
    function accessWords(e, W) {
        var F = first(e) || 'They';
        W = W || {};
        if (e.access === 'none' || W.state === 'none') { return F + ' has no access. “Invite again” opens it for the next test arranged with ' + F + '.'; }
        var L = W.last || {};
        if (W.state === 'open' && L.student_name) {
            return F + ' can sign in until 2 weeks after ' + L.student_name + '’s ' + (L.retest ? 'retest' : 'test') + ((+W.open_n || 0) > 1 ? ' (the last of ' + W.open_n + ')' : '') + ' and its paperwork are done'
                + (W.by ? ', and until ' + McFmt.day(W.by) + ' at the latest' : '') + '. A retest arranged with ' + F + ' keeps it open. ' + seesWords(F) + '.';
        }
        var after = L.unfinished ? '15 days after ' + L.student_name + '’s ' + (L.retest ? 'retest' : 'test') + ', as its paperwork was not done' : '2 weeks after ' + L.student_name + '’s paperwork was signed';
        if (W.state === 'closing' && L.student_name) {
            return F + ' can sign in until ' + McFmt.day(W.until) + ', ' + after + '. Until then ' + F + ' still sees that test, its aircraft and ' + String(L.student_name).split(' ')[0] + '’s whole training record.';
        }
        if (W.state === 'ended' && L.student_name) {
            return F + '’s access ended on ' + McFmt.day(W.until) + ', ' + after + '. It opens again when a test is arranged with ' + F + '.';
        }
        return F + ' can sign in from the invitation, but sees only the club’s documents until a test is arranged with ' + F + '. The moment ' + F + ' is put on a test, that test, its aircraft and the student’s whole training record open, until 2 weeks after its paperwork. Sign-in stays open until 2 weeks after the last test and its paperwork are done.';
    }
    /* a visiting examiner's history line */
    function logWords(l) {
        var by = l.by && l.by.name ? ' by ' + l.by.name : '';
        return { invited: 'Invited' + by, resent: 'Invitation sent again' + by, first_signin: 'Signed in for the first time', revoked: 'Access taken away' + by, reinvited: 'Invited again' + by }[l.action] || '';
    }
    /* what a visiting examiner can see and do (the mockup's canSee, word for word) */
    function canSee(F) {
        return {
            ok: [['fa-plane', 'ok', '<b>The aircraft each of their tests is booked on:</b> its legalities (hours and days to maintenance, every document, as at book-out) and its documents'],
                ['fa-clipboard-list', 'ok', '<b>The A check and the transit check</b> of that aircraft on the day of the test'],
                ['fa-folder-open', 'ok', '<b>The club’s documents</b> (the ones every member can read)'],
                ['fa-user-graduate', 'ok', '<b>The student they test: their whole training record,</b> as an instructor sees it in Student records (every flight with its lesson, grades and debrief, the lessons, pre-solo checks, exams, and the totals: total time, solo, solo navigation, instrument and every other logbook tag)'],
                ['fa-pen-nib', 'ok', '<b>Record the result</b> (pass, partial pass or fail) with a report, and <b>sign the CAA form</b>, filled in by ToAviate; or print it, or e-mail it']],
            no: [['fa-times', 'no', 'Book out, book in or anything else to do with the flight: that is the student’s job'],
                ['fa-times', 'no', 'Any other aircraft or any other student'],
                ['fa-times', 'no', 'Other members, the scheduler, money, or anything outside the tests arranged with ' + esc(F)]]
        };
    }
    /* "Hana Sato’s test today was cancelled when Peter Hale’s access was taken away. Peter, Hana and Kate were e-mailed" */
    function cxLine(t, today) {
        var why = /^when /i.test(t.reason) ? ' ' + t.reason : '';
        var told = angular.isArray(t.told) && t.told.length ? list2(t.told) : mailedTo(t.examinerName, t, true);
        return t.student + '’s ' + (t.retest ? 'retest' : 'test') + ' ' + (t.date === today ? 'today' : 'on ' + McFmt.day(t.date)) + ' was cancelled' + why + '. ' + (told ? told + ' were e-mailed' : '');
    }
    /* "Earlier: Tom Okafor, Thu 22 Oct, examined by Peter Hale: partial pass, section 3 to fly again." */
    function earlierLine(xs) {
        if (!xs || !xs.length) { return ''; }
        return 'Earlier: ' + xs.map(function (t) {
            var r = t.result === 'partial_pass' || t.result === 'partial' ? 'partial pass, ' + t._fly : t.result || 'flown';
            return t.student + ', ' + McFmt.day(t.date) + (t.examinerName ? ', examined by ' + t.examinerName : '') + ': ' + r;
        }).join('; ') + '.';
    }
    /* the rule box's last sentence, from the club's own arranged tests (the mockup's names its sample; built only when an
       instructor here examines another instructor's student): "So an instructor who examines usually tests the other
       instructors’ students: Mark examines Tom (Alex’s student) and Priya (Kate’s)." */
    function ruleTail(up, exById) {
        var by = {}, firstEx = null;
        (up || []).forEach(function (t) {
            var e = exById[t.examinerId];
            if (!e || e.kind !== 'member' || !t.instructor || t.instructor === e.name) { return; }
            if (!by[e.id]) { by[e.id] = { e: e, rows: [] }; if (!firstEx) { firstEx = e.id; } }
            by[e.id].rows.push(t);
        });
        if (!firstEx) { return ''; }
        var g = by[firstEx];
        return ' So an instructor who examines usually tests the other instructors’ students: ' + first(g.e) + ' examines ' + list2(g.rows.map(function (t, i) {
            return t.studentFirst + ' (' + t.instructor.split(' ')[0] + '’s' + (i === 0 ? ' student' : '') + ')';
        })) + '.';
    }
}

/* ═════════════ <mci-ex-test x with-ex> — one skill test (the mockup's testRow) ═════════════ */
app.directive('mciExTest', mciExTestDirective);
mciExTestDirective.$inject = [];
function mciExTestDirective() {
    return {
        restrict: 'E',
        scope: { x: '=', withEx: '=?' },
        template:
            '<div class="mci-slot">' +
              '<span class="mci-date"><small>{{ x._b.dow }}</small><b>{{ x._b.n }}</b><span>{{ x._b.mon }}</span></span>' +
              '<span class="mci-slot__txt"><span class="mci-slot__t">{{ x._t }} <small ng-if="x._time">{{ x._time }}</small></span>' +
                '<span class="mci-slot__n" ng-if="(withEx ? x._nEx : x._n)">{{ withEx ? x._nEx : x._n }}</span>' +
                '<span class="mci-slot__n mci-exshare" ng-if="x._share" ng-class="{\'mci-exshare--bad\': x._shareBad}"><i class="fas fa-balance-scale" aria-hidden="true"></i>{{ x._share }}</span></span>' +
              '<span class="mci-slot__acts">' +
                '<span class="ta-pill ta-pill--good" ng-if="!x._flown"><i class="fas fa-user-tie" aria-hidden="true"></i>Examiner set</span>' +
                '<span class="ta-pill ta-pill--wrap ta-pill--{{ x._res.tone }}" ng-if="x._flown && x._res"><i class="fas {{ x._res.ic }}" aria-hidden="true"></i>{{ x._res.label }}</span>' +
              '</span>' +
            '</div>'
    };
}

/* ═════════════ <mci-ex-dialogs> — the six dialogs and every write (ONE copy) ═════════════
   <mci-ex-dialogs api="x.dl" club="x.club" club-title="x.clubTitle" kinds="x.K" can="x.can.change" today="x.today"
                   examiners="x.list" on-saved="x.saved(examiner, what, res)" on-close="x.closed()">
   The directive fills `api` with: tick(e, k, arranged) · edit(e, arranged) · off(e, arranged) · drop(e, k, tests) · fresh(person,
   number) · revoke(e, arranged, signed) · resend(e) · reinvite(e) · invite(). `e` = an examiner as McxModel.decorate draws it;
   `arranged` = the tests arranged with them (McxModel.test rows), from the page's read. */
app.directive('mciExDialogs', mciExDialogsDirective);
mciExDialogsDirective.$inject = ['$timeout', 'McxData', 'McxModel', 'McFmt', 'ToastService'];
function mciExDialogsDirective($timeout, McxData, McxModel, McFmt, ToastService) {
    var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    var EMOJI = 'UNSUPPORTED_CHARACTERS';
    /* the mobile is only for a text, and ToAviate texts UK mobiles only (the server's McExaminers::uk_mobile; Fable review 29 Nov) */
    var PHONE_MSG = 'A UK mobile number, such as 07700 900417: the text goes to UK mobiles only';
    function ukMobile(v) {
        var d = String(v == null ? '' : v).replace(/[\s().\-]/g, '').replace(/^(\+44|0044|44)0/, '$1');
        var m = /^(?:\+44|0044|44|0)(7\d{9})$/.exec(d);
        return !!m && /^7(?:[1-57-9]\d{8}|624\d{6})$/.test(m[1]);
    }
    /* a mobile was given but the daily text limits held the text back: the toast says so (the e-mail has the same link) */
    var HELD_SUB = 'No text this time: ToAviate sends an examiner one text a day, and a club ten a day. The e-mail has the same link.';
    return {
        restrict: 'E',
        scope: { api: '=', club: '=', clubTitle: '=', kinds: '=', can: '=', today: '=', examiners: '=?', onSaved: '&?', onClose: '&?' },
        templateUrl: 'views/v2/mc_instructors/_ex_dialogs.html',
        link: function (scope) {
            var X = McxModel, timers = [];
            var dl = scope.dl = { k: null, x: null, isteps: ['Their details', 'What they can see'], seeOk: [], seeNo: [], mail: X.mail };
            scope.esc = X.esc;
            function K() { return scope.kinds || { list: [], by: {}, keys: [] }; }
            function words(ks) { return X.words(ks, K()); }
            function T() { return scope.today || McFmt.today(); }
            function F(e) { return X.first(e) || 'They'; }
            function saved(e, what, d) { if (scope.onSaved) { scope.onSaved({ examiner: e, what: what, res: d }); } }
            function ids(xs) { return (xs || []).map(function (x) { return +x.id; }).sort(function (a, b) { return a - b; }).join(','); }
            function nope() { ToastService.warning(X.NOPE); }
            dl.close = function () {
                if (dl.busy) { return; }
                dl.k = null; dl.x = null;
                if (scope.onClose) { scope.onClose(); }
            };
            dl.has = function (list, k) { return (list || []).indexOf(k) > -1; };
            dl.toggle = function (list, k) { var j = list.indexOf(k); if (j > -1) { list.splice(j, 1); } else { list.push(k); } };
            function fail(d, title) {
                if (d && d.error === EMOJI) { return; }   // the write guard says it, naming the field
                ToastService.error(title || 'Not saved', (d && d.message) || 'Nothing was changed.');
            }
            /* a press that takes an examiner away: sent without confirm; when the server answers CONFIRM_REQUIRED with exactly the
               tests the dialog shows, sent again with confirm; with other tests, the dialog shows those and waits for a new press */
            function confirmFlow(call, done) {
                dl.busy = true;
                return call(false).then(function (d) {
                    if (d && d.success === false && d.error === 'CONFIRM_REQUIRED') {
                        var now = X.tests(d.tests, K(), T());
                        if (ids(now) === ids(dl.x.lost)) { return call(true); }
                        dl.x.server = now;
                        dl.x.lost = now;
                        dl.refresh();
                        ToastService.warning('The skill tests changed meanwhile', 'Check the ones listed, then press again.');
                        return null;
                    }
                    return d;
                }).then(function (d) {
                    dl.busy = false;
                    if (d === null) { return; }
                    done(d);
                });
            }
            function cancelledN(d) { return (d && angular.isArray(d.cancelled)) ? d.cancelled.length : 0; }

            /* ── a tick (the table, the Examining card, the visiting page): saves at once ── */
            scope.api = scope.api || {};
            var api = scope.api;
            api.tick = function (e, k, arranged) {
                if (!scope.can) { nope(); return; }
                var t = K().by[k] || { short: k };
                if (!e._on[k]) {
                    e._on[k] = true;
                    McxData.tick(scope.club, e.id, { kind: k, on: true }).then(function (d) {
                        if (!d || d.success === false) { e._on[k] = false; fail(d); return; }
                        ToastService.success(t.short + ': ' + F(e) + ' examines it from now');
                        saved(d.examiner, 'tick', d);
                    });
                    return;
                }
                if (Object.keys(e._on).filter(function (z) { return e._on[z]; }).length === 1) { last(e, arranged); return; }
                var hits = (arranged || []).filter(function (x) { return x.kind === k; });
                if (hits.length) { api.drop(e, k, hits); return; }
                e._on[k] = false;
                McxData.tick(scope.club, e.id, { kind: k, on: false }).then(function (d) {
                    if (d && d.success === false && d.error === 'CONFIRM_REQUIRED') { e._on[k] = true; api.drop(e, k, X.tests(d.tests, K(), T())); return; }
                    if (d && d.success === false && d.error === 'LAST_KIND') { e._on[k] = true; last(e, arranged); return; }
                    if (!d || d.success === false) { e._on[k] = true; fail(d); return; }
                    ToastService.success(t.short + ': not with ' + F(e));
                    saved(d.examiner, 'tick', d);
                });
            };
            /* the last test kind: an instructor is switched off (asks first); a visiting examiner keeps it */
            function last(e, arranged) {
                if (e.kind === 'member') { api.off(e, arranged); return; }
                ToastService.warning('A visiting examiner examines at least one test. To stop ' + F(e) + ' altogether, take away their access.');
            }

            /* ── exDrop: "Peter no longer examines PPL(A)?" ── */
            api.drop = function (e, k, xs) {
                if (!scope.can) { nope(); return; }
                var t = K().by[k] || { short: k, title: k };
                dl.x = { e: e, kind: k, t: t, lost: xs || [] };
                dl.k = 'drop';
                dl.refresh();
            };
            dl.dropSave = function () {
                var x = dl.x, e = x.e, k = x.kind;
                confirmFlow(function (c) { return McxData.tick(scope.club, e.id, { kind: k, on: false, confirm: c || undefined }); }, function (d) {
                    if (d && d.success === false && d.error === 'LAST_KIND') { dl.k = null; last(e, x.lost); return; }
                    if (!d || d.success === false) { fail(d); return; }
                    var n = cancelledN(d);
                    ToastService.warning(x.t.short + ': not with ' + F(e) + (n ? '. ' + McFmt.plural(n, 'skill test') + ' cancelled; ' + X.toldWords(F(e), n) : ''));
                    dl.k = null; dl.x = null;
                    saved(d.examiner, 'drop', d);
                });
            };

            /* ── exOff: "Switch off Mark Giachi as an examiner?" ── */
            api.off = function (e, arranged) {
                if (!scope.can) { nope(); return; }
                dl.x = { e: e, lost: (arranged || []).slice() };
                dl.k = 'off';
                dl.refresh();
            };
            dl.offSave = function () {
                var e = dl.x.e;
                confirmFlow(function (c) { return McxData.switchOff(scope.club, e.id, c); }, function (d) {
                    if (!d || d.success === false) { fail(d); return; }
                    var n = cancelledN(d);
                    (n ? ToastService.warning : ToastService.success)(F(e) + ' no longer examines' + (n ? '. ' + McFmt.plural(n, 'skill test') + ' cancelled; ' + X.toldWords(F(e), n) : ''));
                    dl.k = null; dl.x = null;
                    saved(d.examiner, 'off', d);
                });
            };

            /* ── exNew: "Make Sophie Tran an examiner" (the Examining card's switch) ── */
            api.fresh = function (p, number) {
                if (!scope.can) { nope(); return; }
                dl.x = { p: p, no: number || '', tests: [], err: null, errN: null };
                dl.k = 'new';
            };
            dl.newT = function (k) { dl.toggle(dl.x.tests, k); dl.x.err = null; };
            dl.newSave = function () {
                var x = dl.x;
                if (!x.tests.length) { x.err = 'Choose at least one test.'; return; }
                dl.busy = true;
                McxData.switchOn(scope.club, x.p.user_id, { tests: X.order(x.tests, K()), number: String(x.no || '').trim() }).then(function (d) {
                    dl.busy = false;
                    if (d && d.success === false && d.error === 'VALIDATION_ERROR' && (d.field === 'tests' || d.field === 'number')) {
                        if (d.field === 'tests') { x.err = d.message; } else { x.errN = d.message; }
                        ToastService.handledInline();
                        return;
                    }
                    if (!d || d.success === false) { fail(d); return; }
                    ToastService.success(x.p.first_name + ' is an examiner: ' + words(d.examiner ? d.examiner.tests : x.tests));
                    dl.k = null; dl.x = null;
                    saved(d.examiner, 'new', d);
                });
            };

            /* ── exEdit: an examiner's number and tests (+ a visiting examiner's e-mail, mobile, about) ── */
            api.edit = function (e, arranged) {
                if (!scope.can) { nope(); return; }
                dl.x = { e: e, vis: e.kind === 'visiting', no: e.number || '', tests: X.order(e.tests, K()), email: e.email || '', phone: e.phone || '', about: e.about || '',
                    arranged: arranged || [], lost: [], rows: [], fx: [], err: {} };
                dl.k = 'edit';
                dl.refresh();
            };
            dl.editT = function (k) { dl.toggle(dl.x.tests, k); dl.x.err.tests = null; dl.refresh(); };
            dl.editIn = function (f) { if (dl.x.err) { dl.x.err[f] = null; } dl.refresh(); };
            function trim(v) { return String(v == null ? '' : v).trim(); }
            function editChanges() {
                var x = dl.x, e = x.e, b = {};
                if (trim(x.no) !== trim(e.number)) { b.number = trim(x.no); }
                if (words(x.tests) !== words(e.tests)) { b.tests = X.order(x.tests, K()); }
                if (x.vis) {
                    if (trim(x.email).toLowerCase() !== trim(e.email).toLowerCase()) { b.email = trim(x.email); }
                    if (trim(x.phone) !== trim(e.phone)) { b.phone = trim(x.phone); }
                    if (trim(x.about) !== trim(e.about)) { b.about = trim(x.about); }
                }
                return b;
            }
            dl.editSave = function () {
                var x = dl.x, e = x.e, b = editChanges();
                if (!x.tests.length) { x.err.tests = 'Choose at least one test. ' + (x.vis ? 'To stop ' + F(e) + ' examining, take away their access.' : 'To stop ' + F(e) + ' examining, switch Examiner off on their page.'); return; }
                if (x.vis && !EMAIL.test(trim(x.email))) { x.err.email = 'An e-mail address, such as name@example.org'; focus('mci-exe-email'); return; }
                if (x.vis && b.phone && !ukMobile(b.phone)) { x.err.phone = PHONE_MSG; focus('mci-exe-phone'); return; }
                if (!Object.keys(b).length) { return; }
                confirmFlow(function (c) { return McxData.save(scope.club, e.id, angular.extend({}, b, c ? { confirm: true } : {})); }, function (d) {
                    if (d && d.success === false && (d.error === 'VALIDATION_ERROR' || d.error === 'IS_INSTRUCTOR_HERE' || d.error === 'ALREADY_EXAMINER') && (d.field || d.error !== 'VALIDATION_ERROR')) {
                        var f = d.error === 'VALIDATION_ERROR' ? d.field : 'email';
                        x.err[f === 'number' ? 'no' : f] = d.message || 'Check this.';
                        ToastService.handledInline();
                        if (f === 'email') { focus('mci-exe-email'); } else if (f === 'phone') { focus('mci-exe-phone'); }
                        return;
                    }
                    if (d && d.success === false && d.error === EMOJI) { return; }
                    if (!d || d.success === false) { fail(d); return; }
                    var n = cancelledN(d);
                    (n ? ToastService.warning : ToastService.success)('Saved' + (n ? '. ' + McFmt.plural(n, 'skill test') + ' cancelled; ' + X.toldWords(F(e), n) : ''));
                    dl.k = null; dl.x = null;
                    saved(d.examiner, 'edit', d);
                });
            };

            /* ── exRevoke: "Take away Peter Hale’s access?" ── */
            api.revoke = function (e, arranged, signed) {
                if (!scope.can) { nope(); return; }
                dl.x = { e: e, lost: (arranged || []).slice(), signed: signed || [] };
                dl.k = 'revoke';
                dl.refresh();
            };
            dl.revokeSave = function () {
                var e = dl.x.e;
                confirmFlow(function (c) { return McxData.revoke(scope.club, e.id, c ? { confirm: true } : {}); }, function (d) {
                    if (!d || d.success === false) { fail(d); return; }
                    var n = cancelledN(d);
                    (n ? ToastService.warning : ToastService.success)(F(e) + '’s access is taken away' + (n ? '. ' + McFmt.plural(n, 'skill test') + ' cancelled; ' + X.toldWords(F(e), n) : ''));
                    dl.k = null; dl.x = null;
                    saved(d.examiner, 'revoke', d);
                });
            };

            /* ── Send the invitation again · Invite again: no dialog ── */
            function sentTo(e, d) { return (e.email || '') + (d && d.text_sent && e.phone ? ' and ' + e.phone : ''); }
            api.resend = function (e) {
                if (!scope.can) { nope(); return; }
                McxData.resend(scope.club, e.id).then(function (d) {
                    if (d && d.success === false && (d.error === 'NOT_INVITED' || d.error === 'TOO_MANY')) { ToastService.warning('Not sent', d.message); saved(null, 'resend', d); return; }
                    if (!d || d.success === false) { fail(d, 'Not sent'); return; }
                    if (d.email_sent === false) { ToastService.warning('The e-mail could not be sent', 'Try again in a moment.'); } else { ToastService.success('Invitation sent again to ' + sentTo(d.examiner || e, d), d.text_held ? HELD_SUB : undefined); }
                    saved(d.examiner, 'resend', d);
                });
            };
            api.reinvite = function (e) {
                if (!scope.can) { nope(); return; }
                McxData.reinvite(scope.club, e.id).then(function (d) {
                    if (d && d.success === false && (d.error === 'NOT_REVOKED' || d.error === 'TOO_MANY')) { ToastService.warning('Not sent', d.message); saved(null, 'reinvite', d); return; }
                    if (!d || d.success === false) { fail(d, 'Not sent'); return; }
                    if (d.email_sent === false) { ToastService.warning('Access given back, but the e-mail could not be sent', 'Send the invitation again in a moment.'); } else { ToastService.success('Invitation sent to ' + sentTo(d.examiner || e, d), d.text_held ? HELD_SUB : undefined); }
                    saved(d.examiner, 'reinvite', d);
                });
            };

            /* ── Invite a visiting examiner: two steps, then the runway ── */
            api.invite = function () {
                if (!scope.can) { nope(); return; }
                dl.x = { step: 'who', name: '', no: '', email: '', phone: '', about: '', tests: [], err: {} };
                dl.k = 'invite';
            };
            dl.invIn = function (f) { if (dl.x.err) { dl.x.err[f] = null; } };
            dl.invT = function (k) { dl.toggle(dl.x.tests, k); dl.x.tests = X.order(dl.x.tests, K()); dl.x.err.tests = null; };
            dl.invFirst = function () { var f = trim(dl.x && dl.x.name).split(/\s+/)[0]; return f || ''; };
            function focus(id) { $timeout(function () { var el = document.getElementById(id); if (el) { el.focus(); } }, 0); }
            dl.invNext = function () {
                var x = dl.x, er = {}, em = trim(x.email).toLowerCase();
                var twin = (scope.examiners || []).filter(function (e) { return e.kind === 'visiting' && trim(e.email).toLowerCase() === em; })[0];
                if (trim(x.name).split(/\s+/).length < 2) { er.name = 'Their first and last name, as on their examiner certificate'; }
                if (!EMAIL.test(em)) { er.email = 'An e-mail address, such as name@example.org'; } else if (twin) { er.email = twin.name + ' already has this address: open them from Examiners instead'; }
                if (trim(x.phone) && !ukMobile(x.phone)) { er.phone = PHONE_MSG; }
                if (!x.tests.length) { er.tests = 'Choose at least one test.'; }
                x.err = er;
                if (Object.keys(er).length) { if (er.name) { focus('mci-exi-name'); } else if (er.email) { focus('mci-exi-email'); } else if (er.phone) { focus('mci-exi-phone'); } return; }
                var cs = X.canSee(dl.invFirst());
                dl.seeOk = cs.ok;
                dl.seeNo = cs.no;
                x.step = 'see';
                top();
            };
            dl.invBack = function () { dl.x.step = 'who'; top(); };
            /* a new step starts at its top (the sheet kept the scroll of the step before) */
            /* …and the keyboard with it: the button pressed went with its step, so the dialog takes the focus (Tab → ×, then the step) */
            function top() {
                $timeout(function () {
                    var d = document.querySelector('.ta-dlg-scrim .ta-dlg');
                    if (!d) { return; }
                    d.scrollTop = 0;
                    if (!d.contains(document.activeElement)) { try { d.focus({ preventScroll: true }); } catch (e) { d.focus(); } }
                }, 0);
            }
            dl.invSend = function () {
                var x = dl.x, started = Date.now(), first = dl.invFirst();
                x.steps = ['Saving ' + first + ' as an examiner', 'Sending the e-mail to ' + trim(x.email)].concat(trim(x.phone) ? ['Sending a text to ' + trim(x.phone)] : []);
                x.stepN = 0;
                x.step = 'send';
                top();
                dl.busy = true;
                for (var i = 1; i < x.steps.length; i++) { timers.push($timeout((function (n) { return function () { if (dl.x === x && x.step === 'send') { x.stepN = Math.max(x.stepN, n); } }; })(i), 650 * i)); }
                var parts = trim(x.name).replace(/\s+/g, ' ').split(' ');
                var body = { first_name: parts[0], last_name: parts.slice(1).join(' '), email: trim(x.email), phone: trim(x.phone), about: trim(x.about), number: trim(x.no), tests: X.order(x.tests, K()) };
                McxData.invite(scope.club, body).then(function (d) {
                    // a refusal is said at once (within the write guard's 150 ms, so its generic toast stays quiet: ONE toast);
                    // only a success waits for the runway's steps
                    var wait = (!d || d.success === false) ? 0 : Math.max(0, 650 * x.steps.length - (Date.now() - started));
                    timers.push($timeout(function () {
                        dl.busy = false;
                        if (dl.x !== x) { return; }
                        if (d && d.success === false && (d.error === 'VALIDATION_ERROR' || d.error === 'ALREADY_EXAMINER' || d.error === 'IS_INSTRUCTOR_HERE')) {
                            var f = d.error === 'VALIDATION_ERROR' ? (d.field || 'name') : 'email';
                            if (f === 'first_name' || f === 'last_name') { f = 'name'; }
                            x.step = 'who';
                            x.err = {};
                            x.err[f === 'number' ? 'no' : f] = d.message || 'Check this.';
                            ToastService.handledInline();
                            focus('mci-exi-' + ({ name: 'name', email: 'email', phone: 'phone', about: 'from', number: 'no', no: 'no' }[f] || 'name'));
                            return;
                        }
                        if (d && d.success === false && d.error === EMOJI) { x.step = 'who'; return; }
                        if (!d || d.success === false) { x.step = 'see'; fail(d, 'Not sent'); return; }
                        x.stepN = x.steps.length;
                        var e = d.examiner || {};
                        if (d.email_sent === false) { ToastService.warning(first + ' is saved, but the e-mail could not be sent', 'Send the invitation again from their page.'); }
                        else { ToastService.success('Invitation sent to ' + trim(x.email) + (d.text_sent && trim(x.phone) ? ' and ' + trim(x.phone) : ''), d.text_held ? HELD_SUB : undefined); }
                        dl.k = null; dl.x = null;
                        saved(e, 'invite', d);
                    }, wait));
                });
            };

            /* ── what each dialog shows: the before → after rows and the effects (built when something changes, never per digest) ── */
            dl.refresh = function () {
                var x = dl.x;
                if (!x) { return; }
                var e = x.e, f = F(e), club = scope.clubTitle || 'the club';
                if (dl.k === 'drop') {
                    var left = (e.tests || []).filter(function (z) { return z !== x.kind; });
                    x.rows = [['May examine', X.esc(words(e.tests)), X.esc(words(left))]];
                    x.fx = X.loseFx(x.lost, e.name, 'with ' + f + ' once ' + x.t.short + ' is ticked again', T()).concat([['fa-file-signature', 'quiet', 'Forms ' + X.esc(f) + ' has already signed stay as they are.']]);
                    x.sub = x.t.title + ': ' + McFmt.plural(x.lost.length, 'skill test') + ' arranged with ' + f;
                }
                if (dl.k === 'off') {
                    x.rows = [['Examiner', 'Yes', 'No'], ['May examine', X.esc(words(e.tests)), 'Nothing']];
                    x.fx = X.loseFx(x.lost, e.name, 'with ' + f + ' once Examiner is switched on again', T()).concat([['fa-file-signature', 'quiet', 'Forms ' + X.esc(f) + ' has signed as examiner stay as they are.'],
                        ['fa-id-card', 'quiet', X.esc(f) + '’s examiner number is kept, in case ' + X.esc(f) + ' examines again.']]);
                }
                if (dl.k === 'revoke') {
                    x.rows = [['Signs in to ToAviate', e.access === 'invited' ? 'Invited' : 'Yes', 'No'], ['Examines at ' + X.esc(club), X.esc(words(e.tests)), 'Nothing']];
                    x.fx = X.loseFx(x.lost, e.name, 'with ' + f + ' once invited again', T()).concat([
                        ['fa-file-signature', 'ok', x.signed.length ? 'What ' + X.esc(f) + ' has already signed stays signed and on file (' + x.signed.map(function (s) { return X.esc(s.student_name) + ', ' + McFmt.day(s.date); }).join('; ') + ').' : 'Nothing ' + X.esc(f) + ' signed is touched.'],
                        ['fa-undo', 'quiet', '“Invite again” gives the access back, with the same ticks.']]);
                }
                if (dl.k === 'edit') {
                    var rows = [], gone = (e.tests || []).filter(function (k) { return x.tests.indexOf(k) < 0; });
                    if (trim(x.no) !== trim(e.number)) { rows.push(['Examiner number', e.number ? X.esc(e.number) : 'Not entered', trim(x.no) ? X.esc(trim(x.no)) : 'Not entered']); }
                    if (words(x.tests) !== words(e.tests)) { rows.push(['May examine', X.esc(words(e.tests)), X.esc(words(x.tests))]); }
                    if (x.vis && trim(x.email).toLowerCase() !== trim(e.email).toLowerCase()) { rows.push(['E-mail', X.esc(e.email), X.esc(trim(x.email))]); }
                    if (x.vis && trim(x.phone) !== trim(e.phone)) { rows.push(['Mobile', e.phone ? X.esc(e.phone) : 'Not given', trim(x.phone) ? X.esc(trim(x.phone)) : 'Not given']); }
                    if (x.vis && trim(x.about) !== trim(e.about)) { rows.push(['About them', e.about ? X.esc(e.about) : 'Nothing', trim(x.about) ? X.esc(trim(x.about)) : 'Nothing']); }
                    // the tests of the kinds taken away: from the page's read, or the server's list once it has answered CONFIRM_REQUIRED
                    x.lost = (x.server || x.arranged).filter(function (t) { return gone.indexOf(t.kind) > -1; });
                    x.rows = rows;
                    x.fx = X.loseFx(x.lost, e.name, 'with ' + f + ' once the test is ticked again', T())
                        .concat(x.vis && rows.some(function (r) { return r[0] === 'E-mail'; }) ? [['fa-envelope', 'quiet', 'E-mails to ' + X.esc(f) + ' go to the new address from now on. A sign-in link already sent to the old one stops working.']] : []);
                }
            };
            dl.plural = McFmt.plural;
            dl.words = words;
            dl.first = F;
            scope.$on('$destroy', function () { timers.forEach(function (t) { $timeout.cancel(t); }); });
        }
    };
}

/* ═════════════ THE EXAMINERS VIEW (the team page's third view) ═════════════
   Inside the team page: `vm` = McInstructorsTeamController (vm.club, vm.q, vm.phone, vm.teamOk). ex = this view's own read (E1). */
app.controller('McExaminersController', McExaminersController);
McExaminersController.$inject = ['$scope', '$rootScope', '$state', '$timeout', '$window', 'McxData', 'McxModel', 'McClub', 'McFmt'];
function McExaminersController($scope, $rootScope, $state, $timeout, $window, McxData, McxModel, McClub, McFmt) {
    var ex = this, X = McxModel, team = $scope.vm || {};
    var BACK = 'mcx_back';   // sessionStorage: the examiner opened from this view (this tab only)
    ex.club = team.club || X.club();
    ex.loading = true;
    ex.err = null;
    ex.d = null;
    ex.can = {};
    ex.dl = {};
    ex.flash = null;
    ex.list = [];
    var flashTimer = null;

    function load(quiet) {
        if (!quiet) { ex.loading = !ex.d; }
        return McxData.page(ex.club).then(function (d) {
            ex.loading = false;
            if (!d || d.success === false) {
                if (!quiet || !ex.d) {
                    var e = (d && d.error) || 'REQUEST_FAILED';
                    ex.err = { code: e, icon: e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'fa-lock' : e === 'NOT_AVAILABLE' ? 'fa-tools' : 'fa-exclamation-triangle',
                        title: e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'Not one of your pages' : e === 'NOT_AVAILABLE' ? 'Examiners aren’t ready here yet' : 'The examiners could not be loaded',
                        text: (d && d.message) || 'Try again in a moment.', retry: ['FORBIDDEN', 'NOT_A_MEMBER', 'NOT_AVAILABLE'].indexOf(e) < 0 };
                }
                return;
            }
            ex.err = null;
            build(d);
            if (!quiet) { cameBack(); }
        });
    }
    ex.retry = function () { ex.err = null; ex.loading = true; load(); };

    /* back from an examiner's page (their "All examiners", or the browser's Back): the page starts at the top (app.js), so their
       row is brought into view and marked once, and a keyboard user's focus lands on their name (polish pass, 29 Nov 2026) */
    function cameBack() {
        var id = 0, prev = $rootScope.previousState;
        try { id = +$window.sessionStorage.getItem(BACK) || 0; $window.sessionStorage.removeItem(BACK); } catch (e) { id = 0; }
        if (!id || !ex.byId[id] || !prev || ['dashboard.v2.mc_examiner', 'dashboard.v2.mc_instructor'].indexOf(prev.name) < 0) { return; }
        $timeout(function () {
            var el = Array.prototype.filter.call(document.querySelectorAll('[data-mcx-row="' + id + '"]'), function (x) { return x.getBoundingClientRect().height > 0; })[0];
            if (!el) { return; }
            if (el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); }
            var b = el.querySelector('.mci-tb__name, .mci-exc__hd');
            if (b && b.focus) { try { b.focus({ preventScroll: true }); } catch (e) { /* an old browser */ } }
            ex.flash = id;
            if (flashTimer) { $timeout.cancel(flashTimer); }
            flashTimer = $timeout(function () { ex.flash = null; }, 2200);
        }, 0);
    }

    function build(d) {
        ex.d = d;
        ex.can = d.can || {};
        ex.today = d.today || McFmt.today();
        ex.clubTitle = String((d.club && d.club.title) || McClub.title(ex.club) || 'the club').trim();
        ex.K = X.kindsOf(d.kinds);
        var byId = {};
        ex.list = (d.examiners || []).map(function (e) { byId[e.id] = e; return X.decorate(e, ex.K, ex.today, ex.can.team); });
        ex.byId = byId;
        X.limits(d.limits);
        var T = d.tests || {};
        ex.up = X.ahead(X.tests(T.upcoming, ex.K, ex.today, byId), ex.today);
        ex.cx = X.tests(T.cancelled, ex.K, ex.today, byId);
        ex.earlier = X.tests(T.earlier, ex.K, ex.today, byId);
        ex.earlierLine = X.earlierLine(ex.earlier);
        ex.ruleTail = X.ruleTail(ex.up, byId);
        ex.cxLines = ex.cx.map(function (t) { return { t: t, line: X.cxLine(t, ex.today) }; });
        // what the examiner's column headings say: "Nobody" · "Only Mark" · 2
        var live = ex.list.filter(X.live);
        ex.K.list.forEach(function (k) {
            var by = live.filter(function (e) { return e._on[k.key]; });
            k._by = by;
            k._nTxt = !by.length ? 'Nobody' : by.length === 1 ? 'Only ' + by[0]._first : String(by.length);
            k._nCls = !by.length ? 'mci-tb__n--bad' : by.length === 1 ? 'mci-tb__n--warn' : '';
        });
        var nm0 = ex.list.filter(function (e) { return e._member; }).length, nv0 = ex.list.filter(function (e) { return !e._member && e._live; }).length;
        var one = ex.K.list.filter(function (k) { return k._by.length === 1; }), none = ex.K.list.filter(function (k) { return !k._by.length; }), nx = ex.up[0];
        ex.tiles = [
            { icon: 'fa-user-tie', k: 'Examiners', v: String(nm0 + nv0), s: McFmt.plural(nm0, 'instructor') + ' · ' + nv0 + ' visiting' },
            { icon: 'fa-clipboard-check', k: 'Next skill test', v: nx ? (nx.date === ex.today ? 'Today ' : McFmt.day(nx.date) + ' ') + nx.from : 'None', words: true,
                s: nx ? nx.student + ' · ' + nx.short + (nx.examinerName ? ' with ' + nx.examinerName : '') : 'Nothing arranged' },
            { icon: 'fa-user', k: 'Rest on one examiner', v: String(one.length), tone: one.length ? 'attn' : '', s: one.length ? one.map(function (k) { return k.short + ': ' + k._by[0]._first; }).join(' · ') : 'Every test has two or more' },
            { icon: 'fa-user-slash', k: 'Nobody examines', v: String(none.length), tone: none.length ? 'bad' : '', s: none.length ? X.list2(none.map(function (k) { return k.short; })) : 'Every test has an examiner' }
        ];
        ex.waiting = ex.list.filter(function (e) { return e.kind === 'visiting' && e.access === 'invited'; }).map(function (e) {
            var rs = e.resent && X.ukDay(e.resent.at);
            return { e: e, when: 'Invited ' + McFmt.day(X.ukDay(e.invited && e.invited.at)) + (rs ? ', sent again ' + (rs === ex.today ? 'today' : McFmt.day(rs)) : ''),
                // the address in two parts: a long one breaks before its "@" first (a <wbr> between them), then anywhere (.ta-break)
                mail: X.mail(e.email) };
        });
        ex.coursesOk = McClub.staff() || ['ops', 'accounting', 'admin'].some(function (a) { return McClub.holds(ex.club, a); });
        // the team page learns what the server said (a viewer without can.team sees this view only)
        if (team && team.examinersRead) { team.examinersRead(d, ex.list.length); }
        rows();
    }
    /* the find box (the team page's) narrows the examiners by name too */
    function rows() {
        var q = String(team.q || '').trim().toLowerCase();
        var shown = ex.list.filter(function (e) { return !q || String(e.name || '').toLowerCase().indexOf(q) > -1; });
        ex.mem = shown.filter(function (e) { return e._member; });
        ex.vis = shown.filter(function (e) { return !e._member; });
        ex.groups = [{ k: 'mem', t: 'Instructors at the club', rows: ex.mem }, { k: 'vis', t: 'Visiting examiners', rows: ex.vis }].filter(function (g) { return g.rows.length; });
        // the table: a <tbody> per group (its line, then its examiners)
        ex.groups.forEach(function (g) { g.lines = g.rows.map(function (e) { return { key: 'e-' + e.id, e: e }; }); });
        ex.shownN = shown.length;
        ex.q = q;
    }
    $scope.$watch(function () { return team.q; }, function (v, was) { if (v !== was && ex.d) { rows(); } });

    /* the tests arranged with one examiner (what taking them away cancels) */
    ex.arrOf = function (e) { return (ex.up || []).filter(function (t) { return t.examinerId === +e.id; }); };
    ex.open = function (e) {
        if (!e._open) { return; }
        try { $window.sessionStorage.setItem(BACK, String(e.id)); } catch (err) { /* a private window: back at the top */ }
        if (e._member) { $state.go('dashboard.v2.mc_instructor', { user_id: e.user_id, tab: 'teach', at: 'exam' }); return; }
        $state.go('dashboard.v2.mc_examiner', { examiner_id: e.id });
    };
    ex.goCourses = function () { $state.go('dashboard.v2.mc_courses'); };
    ex.again = function (t) {
        if (t.courseId && $state.get('dashboard.v2.mc_course')) { $state.go('dashboard.v2.mc_course', { course_id: t.courseId, tab: 'req', open: 'starr:' + t.studentId }); return; }
        $state.go('dashboard.v2.mc_courses');
    };
    /* after a write: the read again (quietly), the new examiner marked once, the team's week told (tags, needs, the visiting line) */
    ex.saved = function (e, what) {
        if (what === 'invite' && e && e.id) {
            ex.flash = e.id;
            if (flashTimer) { $timeout.cancel(flashTimer); }
            flashTimer = $timeout(function () { ex.flash = null; }, 2200);
        }
        load(true);
        $scope.$emit('mcx:changed');
    };
    $scope.$on('$destroy', function () { if (flashTimer) { $timeout.cancel(flashTimer); } });
    load();
}

/* ═════════════ A VISITING EXAMINER'S PAGE (dashboard.v2.mc_examiner) ═════════════ */
app.controller('McExaminerController', McExaminerController);
McExaminerController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McxData', 'McxModel', 'McClub', 'McFmt'];
function McExaminerController($scope, $state, $stateParams, $timeout, McxData, McxModel, McClub, McFmt) {
    var vm = this, X = McxModel;
    vm.club = X.club();
    vm.id = +$stateParams.examiner_id || 0;
    vm.loading = true;
    vm.err = null;
    vm.d = null;
    vm.can = {};
    vm.dl = {};
    vm.mail = X.mail;   // the address breaks before its "@" first (polish pass, 29 Nov 2026)

    function load(quiet) {
        return McxData.visiting(vm.club, vm.id).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) {
                if (!quiet || !vm.d) {
                    var e = (d && d.error) || 'REQUEST_FAILED';
                    vm.err = { code: e, icon: e === 'NOT_FOUND' ? 'fa-user-tie' : e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'fa-lock' : 'fa-exclamation-triangle',
                        title: e === 'NOT_FOUND' ? 'Not a visiting examiner here' : e === 'FORBIDDEN' || e === 'NOT_A_MEMBER' ? 'Not one of your pages' : e === 'NOT_AVAILABLE' ? 'Examiners aren’t ready here yet' : 'This examiner could not be loaded',
                        text: (d && d.message) || 'Try again in a moment.', retry: ['NOT_FOUND', 'FORBIDDEN', 'NOT_A_MEMBER', 'NOT_AVAILABLE'].indexOf(e) < 0 };
                }
                return;
            }
            vm.err = null;
            build(d);
        });
    }
    vm.retry = function () { vm.loading = true; vm.err = null; load(); };

    function build(d) {
        vm.d = d;
        vm.can = d.can || {};
        vm.today = d.today || McFmt.today();
        vm.clubTitle = String((d.club && d.club.title) || McClub.title(vm.club) || 'the club').trim();
        vm.K = X.kindsOf(d.kinds);
        var e = vm.e = X.decorate(d.examiner || {}, vm.K, vm.today, vm.can.team), byId = {};
        byId[e.id] = e;
        vm.first = e._first || 'They';
        vm.st = e._st;
        var T = d.tests || {};
        // the tests with them: the skill-test reads, else the examiner's own list of what is arranged
        X.limits(d.limits);
        var up = X.ahead(X.tests(T.upcoming, vm.K, vm.today, byId), vm.today);
        vm.arranged = X.ahead(X.tests(d.arranged, vm.K, vm.today, byId), vm.today);
        vm.up = up.length ? up : vm.arranged;
        vm.past = X.tests(T.earlier, vm.K, vm.today, byId).filter(function (t) { return t._flown; });
        vm.all = vm.up.concat(vm.past);
        vm.cxLines = X.tests(T.cancelled, vm.K, vm.today, byId).map(function (t) { return { t: t, line: X.cxLine(t, vm.today) }; });
        var done = (e.signed || []).length;
        vm.facts = [
            { k: 'May examine', v: McFmt.plural((e.tests || []).length, 'test') },
            { k: 'Examiner number', v: e.number || 'Not yet', wrap: true },
            { k: 'Last visit', v: e.access === 'none' ? 'No access' : e.last_signin_at ? McFmt.day(X.ukDay(e.last_signin_at)) : 'Not signed in yet', wrap: true },
            { k: 'Skill tests here', v: vm.up.length + ' next · ' + Math.max(done, vm.past.length) + ' done' }
        ];
        vm.access = X.accessWords(e, e.window);
        vm.invitedOn = e.invited ? McFmt.date(X.ukDay(e.invited.at)) : '—';
        vm.invitedBy = e.invited && e.invited.by && e.invited.by.name ? 'By ' + e.invited.by.name : '';
        vm.signedIn = e.access === 'none' ? 'No access' : e.last_signin_at ? 'Last visit ' + McFmt.day(X.ukDay(e.last_signin_at)) : 'Not yet';
        vm.sig = e.saved_signature && e.saved_signature.since
            ? 'Saved signature: kept with ' + vm.first + '’s account since ' + McFmt.day(X.ukDay(e.saved_signature.since)) + ', offered on ' + vm.first + '’s next form.'
            : 'Saved signature: none yet. ' + vm.first + ' can keep one with their account when signing a form.';
        vm.log = (e.log || []).map(function (l) { return { day: McFmt.day(X.ukDay(l.at)), t: X.logWords(l) }; }).filter(function (l) { return l.t; });
        var cs = X.canSee(vm.first);
        vm.seeOk = cs.ok;
        vm.seeNo = cs.no;
    }
    vm.back = function () { $state.go('dashboard.v2.mc_instructors', { view: 'exam' }); };
    vm.sees = function () {
        $timeout(function () { var el = document.getElementById('mci-exsee'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 0);
    };
    vm.again = function (t) {
        if (t.courseId && $state.get('dashboard.v2.mc_course')) { $state.go('dashboard.v2.mc_course', { course_id: t.courseId, tab: 'req', open: 'starr:' + t.studentId }); return; }
        $state.go('dashboard.v2.mc_courses');
    };
    vm.coursesOk = function () { return McClub.staff() || ['ops', 'accounting', 'admin'].some(function (a) { return McClub.holds(vm.club, a); }); };
    vm.saved = function () { load(true); };

    if (!vm.id) { vm.loading = false; vm.err = { icon: 'fa-user-tie', title: 'Not a visiting examiner here', text: 'This address names no examiner.', retry: false }; }
    else { load(); }
}

/* ═════════════ ONE INSTRUCTOR › What they teach › the Examining card ═════════════
   Inside the instructor page: `vm` = McInstructorController (vm.club, vm.uid, vm.first, vm.clubTitle). xm = this card (E3).
   ?at=exam (from Examiners): scrolled into view once it is drawn, then the address forgets it. */
app.controller('McExaminingController', McExaminingController);
McExaminingController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McxData', 'McxModel', 'McFmt'];
function McExaminingController($scope, $state, $stateParams, $timeout, McxData, McxModel, McFmt) {
    var xm = this, X = McxModel, page = $scope.vm || {};
    xm.club = page.club || X.club();
    xm.uid = +page.uid || 0;
    xm.loading = true;
    xm.err = null;
    xm.d = null;
    xm.dl = {};
    xm.sw = false;
    var wantScroll = $stateParams.at === 'exam';

    function load() {
        return McxData.instructor(xm.club, xm.uid).then(function (d) {
            xm.loading = false;
            // before the examiner tables exist (publish-before-migrate) the card is simply not there
            if (d && d.error === 'NOT_AVAILABLE') { xm.hidden = true; return; }
            if (!d || d.success === false) { xm.err = { text: (d && d.message) || 'Try again in a moment.', retry: !d || ['FORBIDDEN', 'NOT_A_MEMBER', 'NOT_AN_INSTRUCTOR'].indexOf(d.error) < 0 }; scroll(); return; }
            xm.err = null;
            build(d);
            scroll();
        });
    }
    xm.retry = function () { xm.loading = true; xm.err = null; load(); };
    function build(d) {
        xm.d = d;
        xm.can = (d.can && d.can.change) || false;
        xm.today = d.today || McFmt.today();
        xm.clubTitle = String((d.club && d.club.title) || page.clubTitle || 'the club').trim();
        xm.K = X.kindsOf(d.kinds);
        var p = d.person || {};
        xm.person = { user_id: p.user_id || xm.uid, first_name: p.first_name || page.first || 'They', name: p.name || '' };
        xm.first = xm.person.first_name;
        var e = d.examiner && d.examiner.active ? X.decorate(d.examiner, xm.K, xm.today, true) : null, byId = {};
        xm.kept = d.examiner && !d.examiner.active ? d.examiner : null;   // switched off: the number is kept for next time
        xm.e = e;
        if (e) { byId[e.id] = e; }
        X.limits(d.limits);
        var up = X.ahead(X.tests((d.tests || {}).upcoming, xm.K, xm.today, byId), xm.today);
        xm.arranged = X.ahead(X.tests(d.arranged, xm.K, xm.today, byId), xm.today);
        xm.up = up.length ? up : xm.arranged;
        xm.nextLine = xm.next();
        xm.sync();
    }
    /* the switch follows the examiner row (a dialog closed without saving puts it back) */
    xm.sync = function () { xm.sw = !!xm.e; };
    xm.switched = function () {
        if (!xm.can) { xm.sync(); return; }
        if (xm.sw && !xm.e) { xm.dl.fresh(xm.person, xm.kept ? xm.kept.number : ''); return; }
        if (!xm.sw && xm.e) { xm.dl.off(xm.e, xm.arranged); return; }
    };
    xm.next = function () {
        var n = xm.up[0];
        return n ? 'Next: ' + n.student + ', ' + X.when(n, xm.today) : 'Arranged on a course';
    };
    xm.all = function () { $state.go('dashboard.v2.mc_instructors', { view: 'exam' }); };
    xm.saved = function () { load(); $scope.$emit('mcx:changed'); };
    function scroll() {
        if (!wantScroll) { return; }
        wantScroll = false;
        $timeout(function () {
            var el = document.getElementById('mci-exam');
            if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'start' }); }
            $state.go('.', { at: null }, { notify: false, location: 'replace' });
        }, 60);
    }
    if (!xm.uid) { xm.loading = false; xm.err = { text: 'This address names no instructor.', retry: false }; }
    else { load(); }
}
