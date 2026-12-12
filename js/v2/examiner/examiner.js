/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   The examiner's own page (prefix exm-) · 28 Nov 2026 build · OWNER: package examiner.
   Contract: mockups/v2-build/b28/CONTRACT.md §2.2, §5.6, §6. Design: mockups/instructor-dashboard/examiner.html
   (examiner-page-world.js, examiner-page-notes.js, css/instructor-examiner.css). API: /api/v1/pub/v2/examiner/… (the
   public sign-in) and /api/v1/skill_tests/v2/… (the page) — mockups/v2-build/b28/examiner-be.md.

   States (none has a classic twin: they stay v2 with the switch off):
     examiner_signin              /examiner?t&s&e                 PUBLIC (app.js publicStates / publicPages): a visiting
                                                                  examiner's code sign-in on the built sign-in page (lg-)
     dashboard.v2.skill_tests     /dashboard/v2/skill_tests       their skill tests (every viewer: the server decides)
     dashboard.v2.skill_test      /dashboard/v2/skill_tests/:id   one test before the flight (page 4)
     dashboard.v2.skill_test_result  …/:id/result                 after the flight: the result (page 5)
     dashboard.v2.skill_test_form    …/:id/form                   the CAA form ToAviate prepares (page 6)
   One status per test: McCrsSkillTests.status(row, viewer) (skilltests' helper, contract §11). The CAA form is read and
   drawn with the CAA form page's own pieces (CffV2Data.page / readSections / matrix, views/v2/caa_form/_read.html +
   _matrix.html, <cff-pad>), so the examiner page and the CAA form page can never disagree on a line.
   Views views/v2/examiner/ · styles css/v2/examiner.css (only what nothing else draws). Named functions + $inject; every
   top-level name starts with Exm / exm (the Grunt build concatenates every js/v2 file).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', function ($stateProvider) {
    $stateProvider
        .state('examiner_signin', {
            url: '/examiner?t&s&e',
            reloadOnSearch: false,   // the page drops ?t / ?s from the address once read (review finding 15), without a reload
            templateUrl: 'views/v2/examiner/signin.html',
            controller: 'ExmSignInController', controllerAs: 'vm',
            data: { v2Login: true }
        })
        .state('dashboard.v2.skill_tests', {
            url: '/skill_tests?form',   // ?form = a CAA form's id: a visiting examiner's e-mail link lands on that test's form (app.js pin)
            reloadOnSearch: false,
            templateUrl: 'views/v2/examiner/tests.html',
            controller: 'ExmTestsController', controllerAs: 'vm'
        })
        .state('dashboard.v2.skill_test', {
            url: '/skill_tests/:id',
            templateUrl: 'views/v2/examiner/test.html',
            controller: 'ExmTestController', controllerAs: 'vm',
            data: { exmPage: 'test' }
        })
        .state('dashboard.v2.skill_test_result', {
            url: '/skill_tests/:id/result',
            templateUrl: 'views/v2/examiner/result.html',
            controller: 'ExmTestController', controllerAs: 'vm',
            data: { exmPage: 'result' }
        })
        .state('dashboard.v2.skill_test_form', {
            url: '/skill_tests/:id/form',
            templateUrl: 'views/v2/examiner/form.html',
            controller: 'ExmTestController', controllerAs: 'vm',
            data: { exmPage: 'form' }
        });
}]);


// ═══════════════════════════════════════════════════════════════════════
// ExmV2Data — the calls and the words (one place; raw values never reach the screen)
// ═══════════════════════════════════════════════════════════════════════
app.factory('ExmV2Data', ExmV2Data);
ExmV2Data.$inject = ['$http', 'InsCore', 'McCrsSkillTests'];
function ExmV2Data($http, InsCore, McCrsSkillTests) {
    var C = InsCore, W = McCrsSkillTests;
    var RES = { pass: { tone: 'good', t: 'Pass', ic: 'fa-check', k: 'pass' }, partial_pass: { tone: 'warn', t: 'Partial pass', ic: 'fa-adjust', k: 'partial' }, fail: { tone: 'bad', t: 'Fail', ic: 'fa-times', k: 'fail' } };
    var SEC = { pass: { tone: 'good', t: 'Passed', ic: 'fa-check' }, fail: { tone: 'warn', t: 'To fly again', ic: 'fa-redo' }, na: { tone: 'muted', t: 'Not taken', ic: '' } };
    var D = {
        C: C, W: W, RES: RES, SEC: SEC,
        // the public sign-in
        hello: function (t) { return C.get('pub/v2/examiner/hello/' + encodeURIComponent(t)); },
        code: function (b) { return C.post('pub/v2/examiner/code', b); },
        verify: function (b) { return C.post('pub/v2/examiner/verify', b); },
        link: function (b) { return C.post('pub/v2/examiner/link', b); },
        // the page
        mine: function (params) { return C.get('skill_tests/v2/mine', params); },
        test: function (id) { return C.get('skill_tests/v2/' + (+id || 0)); },
        record: function (id) { return C.get('skill_tests/v2/' + (+id || 0) + '/record'); },
        answers: function (id, att) { return C.get('skill_tests/v2/' + (+id || 0) + '/answers/' + (+att || 0)); },
        result: function (id, b) { return C.post('skill_tests/v2/' + (+id || 0) + '/result', b); },
        reopen: function (id) { return C.post('skill_tests/v2/' + (+id || 0) + '/result/reopen', {}); },
        prepare: function (id) { return C.post('skill_tests/v2/' + (+id || 0) + '/prepare', {}); },
        items: function (id, items) { return C.put('skill_tests/v2/' + (+id || 0) + '/form/items', { items: items }); },
        sign: function (id, b) { return C.post('skill_tests/v2/' + (+id || 0) + '/form/sign', b); },
        mail: function (id) { return C.post('skill_tests/v2/' + (+id || 0) + '/form/mail', {}); },
        paper: function (id, file) { return upload('skill_tests/v2/' + (+id || 0) + '/form/paper', file); },
        attach: function (id, file) { return upload('skill_tests/v2/' + (+id || 0) + '/attach', file); },
        number: function (testId, number) { return C.post('skill_tests/v2/examiner_number', { test_id: +testId || 0, number: number }); },
        pkLater: function () { return C.post('skill_tests/v2/passkey/later', {}); },
        docRoute: function (id) { return 'skill_tests/v2/' + (+id || 0) + '/doc'; },
        /* the document dialog's Download: the same file through the same route (the server keeps the look), saved by name */
        saveDoc: function (route, ref, name) {
            return $http.get('/api/v1/' + route + '/show_file/' + encodeURIComponent(ref), { responseType: 'blob' }).then(function (res) {
                var b = res.data, url = URL.createObjectURL(b), a = document.createElement('a'), ext = /pdf/.test(b.type || '') ? '.pdf' : /png/.test(b.type || '') ? '.png' : /jpe?g/.test(b.type || '') ? '.jpg' : '';
                a.href = url; a.download = String(name || 'Document').replace(/[\\/:*?"<>|]+/g, ' ') + ext; document.body.appendChild(a); a.click(); document.body.removeChild(a);
                setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
                return { success: true };
            }, function () { return { success: false }; });
        },
        // words
        first: function (n) { return C.firstName(n); },
        list: list, secList: secList, tidyModel: tidyModel, hmMin: function (m) { return C.hmMin(m); },
        /* the one status (McCrsSkillTests.status): on the day, before the book-in, the test is still "before the flight" even
           though the result window is open (it opens on the day: the examiner may enter it before the student books in) */
        status: function (t, vk) {
            var x = t;
            if (t && t.state === 'arranged' && String(t.date) === W.today && !(t.flown && t.flown.booked_in)) { x = angular.extend({}, t, { result_window: angular.extend({}, t.result_window, { state: 'early' }) }); }
            return W.status(x, vk === 'examiner' || vk === 'student' ? vk : 'hot');
        },
        res: function (r) { return RES[r] || null; },
        clock: function (s) { return C.fTime(s); },
        day: function (s) { return C.fDay(s); },
        dayLong: function (s) { return C.fDayLong(s); },
        date: function (s) { return C.fDate(s); },
        plural: function (n, a, b) { return C.plural(n, a, b); }
    };
    return D;

    /* a multipart upload (`file`): the v2 answer shape either way */
    function upload(path, file) {
        var fd = new FormData();
        fd.append('file', file);
        return $http.post('/api/v1/' + path, fd, { transformRequest: angular.identity, headers: { 'Content-Type': undefined } }).then(C.handleSuccess, C.handleError);
    }
    /* "1, 2, 4 and 5" */
    function list(a) { a = (a || []).filter(function (x) { return x !== '' && x !== null && x !== undefined; }).map(String); return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    function secList(a) { a = a || []; return (a.length === 1 ? 'section ' : 'sections ') + list(a); }
    /* "CESSNA AIRCRAFT COMPANY 152" → "Cessna 152" (the aircraft page's rule) */
    function tidyModel(m) {
        m = String(m || '').replace(/\s+-\s*$/, '').replace(/\b(aircraft|company|corporation|corp|inc|ltd|limited|industries)\b\.?/gi, '').replace(/\s{2,}/g, ' ').trim();
        if (!m || m === '-') { return ''; }
        if (m !== m.toUpperCase()) { return m; }
        return m.replace(/[A-Z0-9]+/g, function (w) { return !/[AEIOUY]/.test(w) || /\d/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase(); });
    }
}


// ═══════════════════════════════════════════════════════════════════════
// PAGE 2 — the sign-in (/examiner): an e-mailed 6-digit code, or the e-mail's "Sign me in" link, never a password
// ═══════════════════════════════════════════════════════════════════════
app.controller('ExmSignInController', ExmSignInController);
ExmSignInController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$timeout', '$location', 'ExmV2Data', 'AuthenticationService', 'ToastService', 'WebauthnService', 'TaClock'];
function ExmSignInController($scope, $rootScope, $state, $stateParams, $timeout, $location, ExmV2Data, AuthenticationService, ToastService, WebauthnService, TaClock) {
    var vm = this, D = ExmV2Data, REQ = 'toaviate_exm_request', TOK = 'toaviate_exm_t', PK = 'toaviate_exm_passkey', REQ_MS = 600000;
    var sentAt = 0, left = false;
    vm.year = new Date().getFullYear();
    vm.step = 'boot';
    vm.h = null;                 // the invitation link's hello (first name, address, what you can open)
    vm.email = $stateParams.e ? String($stateParams.e) : '';
    vm.sentTo = '';
    vm.code = '';
    vm.err = null;
    vm.emailErr = null;
    vm.tries = null;
    vm.stay = false;
    vm.busy = false;
    vm.runSteps = ['Checking it is you', 'Opening your skill tests'];
    vm.runStep = 0;
    vm.dead = null;
    vm.ended = null;
    vm.nf = null;
    vm.pk = false;
    try { vm.pk = WebauthnService.isSupported() && localStorage.getItem(PK) === '1'; } catch (e) { vm.pk = false; }
    vm.pkAny = WebauthnService.isSupported();   /* the "too many codes" card offers a passkey on any browser that can use one */
    vm.wait = '';                               /* "Wait 30 seconds between codes", said in the card too (fable usability, 29 Nov 2026) */
    var waitT = null;
    $scope.$on('$destroy', function () { left = true; if (waitT) { $timeout.cancel(waitT); } });
    function waitFor(secs) {
        var n = Math.max(1, Math.round(+secs || 30));
        vm.wait = 'Wait 30 seconds between codes. You can ask again in ' + n + (n === 1 ? ' second.' : ' seconds.');
        if (waitT) { $timeout.cancel(waitT); }
        waitT = $timeout(function () { vm.wait = ''; waitT = null; }, n * 1000);
    }
    /* TOO_MANY_REQUESTS: the 30 seconds (resend_in) are said in the card and a toast; the day's limit is its own card, with the
       passkey (fable security 29 Nov 2026, finding 3) */
    function tooMany(r) {
        if (!r || r.error !== 'TOO_MANY_REQUESTS') { return false; }
        if (r.resend_in === null || r.resend_in === undefined) { vm.step = 'toomany'; return true; }
        waitFor(r.resend_in);
        ToastService.warning(r.message || 'Wait 30 seconds between codes', '');
        return true;
    }

    function store(k, v) { try { if (v) { sessionStorage.setItem(k, v); } else { sessionStorage.removeItem(k); } } catch (e) { /* storage off */ } }
    function read(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } }
    /* The request id the server binds the e-mail's "Sign me in" to (with this browser's User-Agent), and the "Stay signed in" tick.
       Kept where EVERY tab of this browser sees it (localStorage), for the code's 10 minutes: a mail client opens the link in a new
       tab, whose sessionStorage is empty (review finding 1). Removed once used or out of date. */
    function reqSave(id) {
        try { if (id) { localStorage.setItem(REQ, JSON.stringify({ id: String(id), exp: Date.now() + REQ_MS, stay: !!vm.stay })); } else { localStorage.removeItem(REQ); } } catch (e) { /* storage off */ }
    }
    function reqRead() {
        var o = null;
        try { o = JSON.parse(localStorage.getItem(REQ) || 'null'); } catch (e) { o = null; }
        if (!o || !o.id || !(+o.exp > Date.now())) { if (o) { reqSave(null); } return null; }
        return o;
    }
    vm.stayChanged = function () { var o = reqRead(); if (o) { o.stay = !!vm.stay; try { localStorage.setItem(REQ, JSON.stringify(o)); } catch (e) { /* storage off */ } } };
    function focus(id) { $timeout(function () { var el = document.getElementById(id); if (el) { el.focus(); } }, 60, false); }
    function quiet() { ToastService.handledInline(); }
    /* an address in two parts, so it breaks before its "@" (<wbr> between them), never inside the domain */
    vm.at = function (e) { e = String(e || ''); var i = e.lastIndexOf('@'); return i > 0 ? [e.slice(0, i), e.slice(i)] : [e, '']; };

    var linkS = $stateParams.s ? String($stateParams.s) : '', linkT = $stateParams.t ? String($stateParams.t) : '';
    // the tokens leave the address bar once read (review finding 15): the invitation token is kept in this tab only, the link is used now
    if (linkS || linkT) { $location.search('s', null); $location.search('t', null); $location.replace(); }
    start();
    function start() {
        var cu = $rootScope.globals && $rootScope.globals.currentUser;
        if (cu && cu.id) {
            if (cu.access && cu.access.examiner_only) { $state.go('dashboard.v2.skill_tests', {}, { location: 'replace' }); return; }
            // a signed-in member opening /examiner (examiner.html page 2, "Not for Mark")
            var a = cu.access || {}, staff = (a.manager || []).length || (a.super_admin || []).length || a.show_manager, ins = (a.instructor || []).length;
            vm.nf = { first: cu.first_name || 'you', kind: staff ? 'admin' : ins ? 'ins' : 'student' };
            vm.step = 'notfor';
            return;
        }
        if (linkS) { return byLink(); }
        if (linkT) { store(TOK, linkT); return byHello(linkT); }
        var t = read(TOK);
        if (t) { return byHello(t); }
        vm.step = 'ask';
    }
    function byHello(t) {
        D.hello(t).then(function (r) {
            if (left) { return; }
            if (!r || r.success === false) { quiet(); vm.step = 'ask'; return; }
            vm.h = r;
            if (r.state === 'ok') { vm.step = 'start'; return; }
            if (r.state === 'ended') { vm.ended = endedOf(r); vm.step = 'ended'; return; }
            if (r.state === 'usual') { vm.step = 'usual'; return; }
            store(TOK, null); vm.step = 'ask';
        });
    }
    function endedOf(r) {
        return { until: r.until ? D.day(r.until) : '', last: r.last || null, lastDay: r.last && r.last.date ? D.day(r.last.date) : '',
            clubs: (r.clubs || []).filter(function (c) { return c && c.name; }) };
    }
    /* "What you can open": Hana Sato’s PPL(A), Fri 6 Nov, and 1 more */
    vm.canOpen = function () {
        var T = vm.h && vm.h.tests, n = T && T.next;
        if (!n) { return 'Only the skill tests clubs have asked you to examine. None is arranged right now.'; }
        return 'Only the skill tests clubs have asked you to examine: ' + n.student + '’s ' + n.short + ', ' + D.day(n.date) + (+T.more > 0 ? ', and ' + D.plural(+T.more, 'more') : '') + '.';
    };
    vm.notYou = function () { ToastService.warning('Only the address the club invited can sign in here: ask the club to invite another one', ''); };
    vm.toMembers = function () { exmReturnToMembers(); };   // the members' sign-in links: the page they opened comes with them (ui-sref still navigates)

    /* E-mail me a code (from the invitation link's address, or a typed one) */
    vm.send = function () {
        if (vm.busy) { return; }
        var t = (vm.h && vm.h.state === 'ok' && read(TOK)) || '', body = t ? { t: t } : { email: String(vm.email || '').trim() };
        vm.emailErr = null;
        if (!t && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email)) { vm.emailErr = 'Type your e-mail address, such as name@example.org'; focus('exm-email'); return; }
        vm.busy = true;
        D.code(body).then(function (r) {
            vm.busy = false;
            if (left) { return; }
            if (!r || r.success === false) {
                quiet();
                if (r && r.error === 'VALIDATION_ERROR') { vm.emailErr = r.message || 'Type your e-mail address'; vm.step = 'ask'; focus('exm-email'); return; }
                if (tooMany(r)) { return; }
                ToastService.warning((r && r.message) || 'No code was sent. Please try again.', ''); return;
            }
            reqSave(r.request_id || '');
            sentAt = Date.now();
            vm.sentTo = r.sent_to || '';
            vm.code = ''; vm.err = null; vm.tries = null; vm.wait = '';
            vm.step = 'code';
            ToastService.success('Code sent to ' + vm.sentTo, '', { confetti: false });
            focus('exm-code');
        });
    };
    vm.resend = function () {
        if (vm.busy) { return; }
        if (Date.now() - sentAt < 30000) { waitFor(30 - Math.floor((Date.now() - sentAt) / 1000)); ToastService.warning('Wait 30 seconds between codes', ''); return; }
        var t = read(TOK), body = t && vm.h && vm.h.state === 'ok' ? { t: t } : { email: String(vm.email || '').trim() };
        vm.busy = true;
        D.code(body).then(function (r) {
            vm.busy = false;
            if (left) { return; }
            if (!r || r.success === false) { quiet(); if (tooMany(r)) { return; } ToastService.warning((r && r.message) || 'No code was sent. Please try again.', ''); return; }
            reqSave(r.request_id || '');
            sentAt = Date.now(); vm.code = ''; vm.err = null; vm.tries = null; vm.wait = '';
            ToastService.success('New code sent: the one before no longer works', '', { confetti: false });
            focus('exm-code');
        });
    };
    vm.typed = function () { var c = String(vm.code || '').replace(/\D/g, '').slice(0, 6); if (c !== vm.code) { vm.code = c; } vm.err = null; };
    vm.back = function () { vm.err = null; vm.step = vm.h && vm.h.state === 'ok' ? 'start' : 'ask'; };
    vm.go = function () {
        if (vm.busy) { return; }
        if (String(vm.code || '').length !== 6) { vm.err = 'Type the 6 digits from the e-mail'; focus('exm-code'); return; }
        vm.busy = true;
        D.verify({ request_id: (reqRead() || {}).id || '', code: vm.code, stay: !!vm.stay }).then(function (r) {
            vm.busy = false;
            if (left) { return; }
            if (!r || r.success === false) { quiet(); return refused(r); }
            finish(r, !!vm.stay);
        });
    };
    function refused(r) {
        var e = r && r.error;
        if (e === 'ACCESS_ENDED') { vm.ended = endedOf(r); vm.step = 'ended'; return; }
        if (e === 'WRONG_CODE') { vm.tries = r.tries_left != null ? +r.tries_left : (r.data && r.data.tries_left != null ? +r.data.tries_left : null); vm.err = 'That code isn’t right.'; vm.code = ''; focus('exm-code'); return; }
        if (e === 'TOO_MANY_TRIES') { vm.tries = 0; vm.err = 'Too many tries: ask for a new code.'; vm.code = ''; return; }
        if (e === 'VALIDATION_ERROR') { vm.err = r.message || 'Type the 6 digits from the e-mail'; focus('exm-code'); return; }
        vm.err = (r && r.message) || 'That code no longer works: ask for a new one.';
    }
    /* "Sign me in" (?s=): works once, for 10 minutes, on the browser that asked for the code — any tab of it (the request id and
       the "Stay signed in" tick come from localStorage, review findings 1 and 10) */
    function byLink() {
        var o = reqRead();
        vm.step = 'busy'; vm.runStep = 0;
        D.link({ s: linkS, request_id: o ? o.id : '', stay: !!(o && o.stay) }).then(function (r) {
            if (left) { return; }
            if (!r || r.success === false) {
                quiet();
                if (r && r.error === 'ACCESS_ENDED') { vm.ended = endedOf(r); vm.step = 'ended'; return; }
                var d = (r && r.data) || r || {};
                // no code asked for in this browser in the last 10 minutes: it may be another phone or computer, so say that rule too
                vm.dead = { at: d.sent_at ? whenWords(d.sent_at) : '', email: d.email || '', other: !o };
                vm.step = 'dead';
                return;
            }
            finish(r, !!r.stay);
        });
    }
    /* "yesterday at 18:03" · "today at 09:12" · "Thu 5 Nov at 18:03" (the server sends UTC; shown on the club's clock, TaClock,
       12 Dec 2026: it was the browser's own zone) */
    function whenWords(utc) {
        var local = TaClock.clubOf(utc).slice(0, 16);
        if (!local) { return ''; }
        var w = D.C.dayWord(local);
        return (w ? w.toLowerCase() : 'on ' + D.day(local)) + ' at ' + local.slice(11, 16);
    }
    vm.deadSend = function () {
        if (read(TOK)) { vm.h = vm.h || { state: 'ok' }; return byHelloThenSend(read(TOK)); }
        vm.step = 'ask'; focus('exm-email');
    };
    function byHelloThenSend(t) {
        D.hello(t).then(function (r) { if (left) { return; } if (r && r.state === 'ok') { vm.h = r; vm.send(); } else { vm.step = 'ask'; } });
    }
    vm.passkey = function () {
        if (vm.busy) { return; }
        ToastService.success('Your phone asks for your face, your fingerprint or its screen lock', '', { confetti: false });
        vm.busy = true;
        WebauthnService.Login().then(function (r) {
            vm.busy = false;
            if (left) { return; }
            if (!r || r.success === false) { if (r && r.error !== 'CEREMONY_CANCELLED') { quiet(); ToastService.warning((r && r.message) || 'Passkey sign-in did not work. Use a code instead.', ''); } return; }
            finish(r, false);
        });
    };
    function finish(r, stay) {
        if (!r.user || !r.session) { vm.step = 'start'; return; }
        vm.nameNow = r.user.first_name || (vm.h && vm.h.first_name) || '';
        vm.step = 'busy'; vm.runStep = 0;
        reqSave(null); store(TOK, null);   // used: the request id and the invitation token go (review finding 15)
        if (r.first) { store('toaviate_exm_first', '1'); }
        $timeout(function () { vm.runStep = 1; }, 450);
        exmDeviceMark(r.user.id);
        AuthenticationService.SetCredentials2(r.user.email, '', r.user, r.session, function () {
            if (stay) { AuthenticationService.PersistGlobals({ days: 30 }); }
            $timeout(function () {
                if (left) { return; }
                ToastService.success(stay ? 'Signed in: for 30 days on this device' : 'Signed in: until you close the browser', '', { confetti: false });
                /* back to the page they were sent here from (signed out on a skill test, or the e-mail's form link), else the list */
                var back = exmReturnTake();
                if (back) { $location.url(back); $location.replace(); return; }
                $state.go('dashboard.v2.skill_tests', {}, { location: 'replace' });
            }, 500);
        });
    }
    vm.notForGo = function () { $state.go('dashboard.v2.skill_tests'); };
}


// ═══════════════════════════════════════════════════════════════════════
// PAGE 3 — their skill tests (/dashboard/v2/skill_tests)
// ═══════════════════════════════════════════════════════════════════════
app.controller('ExmTestsController', ExmTestsController);
ExmTestsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'ExmV2Data', 'DesignService', 'ToastService', 'WebauthnService'];
function ExmTestsController($scope, $state, $stateParams, $timeout, ExmV2Data, DesignService, ToastService, WebauthnService) {
    var vm = this, D = ExmV2Data, C = D.C, left = false;
    vm.st = 'loading';
    vm.skel = [0, 1, 2];
    vm.dlg = null;
    vm.doc = null;
    vm.D = D;
    $scope.$on('$destroy', function () { left = true; });

    if ((C.me().access || {}).examiner_only) { exmDeviceMark(C.myId()); }   // this browser is a visiting examiner's (signed out → /examiner)
    load();
    function load() {
        D.mine().then(function (r) {
            if (left) { return; }
            if (r && r.status === 401) { return; }   // the session ended: the "You've been logged out" overlay says so, not "ToAviate did not answer"
            if (!r || r.success === false) { vm.st = 'error'; vm.err = (r && r.message) || ''; return; }
            build(r);
            if ($stateParams.form) { toForm(+$stateParams.form, r.tests || []); }
        });
    }
    /* ?form=<CAA form id> (the "Form completed" e-mail's button, through app.js): that test's form page, else the list */
    function toForm(fid, tests) {
        var t = tests.filter(function (x) { return (x.form && +x.form.id === fid) || (x.forms || []).some(function (f) { return +f.id === fid; }); })[0];
        if (t) { $state.go('dashboard.v2.skill_test_form', { id: t.id }, { location: 'replace' }); return; }
        $state.go('dashboard.v2.skill_tests', { form: null }, { location: 'replace', notify: false });
    }
    vm.retry = function () { vm.st = 'loading'; load(); };

    function build(r) {
        var V = r.viewer || {}, today = r.today || C.today(), k = V.kind || 'none';
        if (k === 'none' && C.instructorClubs().length) { k = 'examiner'; }
        D.W.today = today;
        exmZone(V.zone, DesignService);
        vm.V = V; vm.k = k; vm.today = today;
        var club = (V.clubs && V.clubs.length === 1 && V.clubs[0].name) || ((r.tests || []).filter(function (t) { return t.club; })[0] || {}).club;
        var clubName = club && club.name ? club.name : (typeof club === 'string' ? club : 'the club');
        vm.bar = k === 'visiting' ? { t: 'Your skill tests', s: 'The tests clubs have asked you to examine. Nothing else is open to you.' }
            : k === 'examiner' ? { t: 'Skill tests you examine', s: 'Every test the club has arranged with you as its examiner.', back: 'Instructor Dashboard', ins: true }
            : k === 'student' ? { t: 'Your skill tests', s: 'When, where, and who examines you.', back: 'Training' }
            : k === 'hot' ? { t: 'Skill tests at the club', s: 'Every test arranged at ' + clubName + ': who examines it and where it stands.', back: 'Instructor Dashboard', ins: true }
            : k === 'admin' ? { t: 'Skill tests at the club', s: 'Every test arranged at ' + clubName + ': who examines it and where it stands.', back: 'Manage Club' }
            : { t: 'Your skill tests', s: 'When, where, and who examines you.', back: 'My Account' };
        // a visiting examiner whose sign-in window has closed everywhere: the ended card
        var si = V.sign_in || null;
        vm.ended = k === 'visiting' && si && si.allowed === false ? { until: si.until ? C.fDayLong(si.until) : '', last: si.last || null, lastDay: si.last && si.last.date ? D.day(si.last.date) : '', clubs: (si.clubs || []).filter(function (c) { return c && c.name; }) } : null;
        var live = [], cx = [], old = [];
        (r.tests || []).forEach(function (t) {
            if (t.state === 'called_off') { if (String(t.date) >= today) { cx.push(cxLine(t, k)); } return; }
            var w = (t.result_window || {}).state;
            var current = (t.state === 'arranged' && (String(t.date) >= today || w === 'open')) || (t.state === 'result' && w === 'open' && !done(t));
            (current ? live : old).push(t);
        });
        live.sort(function (a, b) { return (a.date + a.from).localeCompare(b.date + b.from); });
        old.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
        var yday = live.filter(function (t) { return String(t.date) < today; }), tday = live.filter(function (t) { return String(t.date) === today; }), next = live.filter(function (t) { return String(t.date) > today; });
        var ydSub = yday.some(function (t) { return t.viewer === 'examiner' && t.state === 'arranged'; }) ? 'A result can be entered on the day of the test or the next day: yours until midnight tonight.' : '';
        vm.groups = [
            { k: 'y', h: 'Yesterday', sub: ydSub, rows: yday.map(row) },
            { k: 't', h: 'Today', sub: '', rows: tday.map(row) },
            { k: 'n', h: 'Next', sub: '', rows: next.map(row) }
        ].filter(function (g) { return g.rows.length; });
        vm.cx = cx;
        vm.old = old.length ? { h: 'Earlier', sub: k === 'visiting' ? 'The forms you signed stay here while you can sign in; each finished PDF is also e-mailed to you.' : '', rows: old.map(row) } : null;
        vm.empty = live.length ? null : {
            h: k === 'student' || k === 'none' ? 'No skill test arranged for you yet' : 'Nothing arranged ' + (k === 'hot' || k === 'admin' ? 'at the club' : 'with you') + ' right now',
            p: k === 'visiting' ? 'When a club asks you to examine, you get an e-mail with a link, and the test appears here.'
                : k === 'examiner' ? 'When the club names you as the examiner of a skill test, it appears here and you get an e-mail.'
                : k === 'hot' || k === 'admin' ? 'Skill tests are arranged from a course’s skill test, or from an examiner in Manage Club → Instructors.'
                : 'Your instructor arranges it with the club when you are ready.'
        };
        vm.foot = k === 'visiting' ? { ic: 'fa-lock', t: 'You can sign in until 2 weeks after your last test and its paperwork are done, retests included. You see only the aircraft of each test and the student you test: each test, its aircraft and the student’s whole record open the moment a club puts you on it, and close 2 weeks after its paperwork (the signed form is e-mailed to you to keep). A test whose paperwork is not done closes 15 days after the test day. Every look is recorded for the club and the student.' }
            : k === 'examiner' ? { ic: 'fa-user-tie', t: 'What you may examine is kept on your examiner details, in Manage Club → Instructors.' } : null;
        var firstFlag = ''; try { firstFlag = sessionStorage.getItem('toaviate_exm_first') || ''; } catch (e) { firstFlag = ''; }
        vm.pkOffer = !!(V.passkey_offer && V.passkey_fresh && WebauthnService.isSupported()) || !!(firstFlag && V.passkey_offer && WebauthnService.isSupported() && V.passkey_fresh !== false);
        vm.st = 'ready';
    }
    function done(t) { return (t.forms || []).some(function (f) { return f.status === 'completed'; }) || (t.files || []).length > 0; }
    function row(t) {
        var k = vm.k, today = vm.today, d = C.daysBetween(today, t.date), past = t.state === 'result' || d < 0, mineEx = t.viewer === 'examiner' || t.viewer === 'closed';
        var subs = [], af = t.club && t.club.airfield ? [t.club.airfield.code, t.club.airfield.name].filter(Boolean).join(' ') : '';
        if (af) { subs.push(af); }
        if (k !== 'student') { subs.push('their instructor ' + ((t.instructor && t.instructor.name) || 'not named')); }
        if (!mineEx && t.examiner) { subs.push('examiner ' + t.examiner.name + (t.examiner.kind === 'visiting' ? ' (visiting)' : '')); }
        if (t.retest && (t.retest_sections || []).length) { subs.push('retest of ' + D.secList(t.retest_sections)); }
        var acc = null, w = t.window || {}, sf = (t.student && t.student.first_name) || D.first(t.student && t.student.name);
        if (k === 'visiting' && mineEx) {
            if (w.closes_on && !w.open && String(w.closes_on) <= today) { acc = { ic: 'fa-lock', t: sf + '’s record: closed on ' + D.day(w.closes_on) }; }
            else if (w.opens_on && String(w.opens_on) > today) { acc = { ic: 'fa-lock', t: sf + '’s record opens on ' + D.day(w.opens_on) }; }
            else { acc = { ic: 'fa-lock-open', t: sf + '’s record: open ' + (w.closes_on ? 'until ' + D.day(w.closes_on) : 'until 2 weeks after the test and its paperwork are done') }; }
        }
        /* a form the viewer can't open (Ops staff: `pdf` false, fable security 29 Nov 2026) is not offered: the row opens the test */
        var signed = (t.forms || []).filter(function (f) { return f.status === 'completed' && f.pdf !== false; })[0] || null;
        var out = (t.docs_out || [])[0];
        return {
            t: t, id: t.id,
            when: past ? { b: C.fDay(t.date).slice(4), s: C.fDay(t.date).slice(0, 3) + ' · ' + String(t.date).slice(0, 4), today: false }
                : { b: t.from, s: d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : C.fDay(t.date), today: d === 0 },
            title: k === 'student' ? t.title : (t.student ? t.student.name : 'A student') + ' · ' + t.title,
            club: k === 'visiting' || k === 'hot' || k === 'admin' ? (t.club && t.club.name) || '' : '',
            subs: subs.join(' · '), acc: acc,
            ac: t.plane ? { reg: t.plane.registration, type: t.plane.type, colour: t.plane.colour || '' } : null,
            pill: D.status(t, t.viewer === 'examiner' || t.viewer === 'closed' ? 'examiner' : k === 'student' ? 'student' : 'hot'),
            warn: out && t.state === 'arranged' && String(t.date) === today ? (out.title || 'A document') + ' out of date' : '',
            signed: past && signed ? signed : null
        };
    }
    function cxLine(t, k) {
        var c = t.called_off || {}, mine = t.viewer === 'former' || t.viewer === 'examiner' || t.viewer === 'closed';
        var told = mine ? 'We e-mailed you then.' : (c.told && c.told.length ? D.list(c.told) + ' were e-mailed then.' : '');
        var who = k === 'student' ? 'Your ' + (t.title || 'skill test') : ((t.student && t.student.name) || 'A student') + '’s ' + (t.title || 'skill test');
        return { id: t.id, lead: who + ', ' + D.day(t.date) + ': ', b: 'cancelled by ' + (typeof c.by_club === 'string' && c.by_club ? c.by_club : (t.club && t.club.name) || 'the club') + (c.on ? ' on ' + D.day(c.on) : ''), tail: '. ' + (told ? told + ' ' : '') + 'No result can be recorded for it.' };
    }
    vm.open = function (r) {
        if (r.signed) { vm.doc = { route: D.docRoute(r.id), file: 'caa-' + r.signed.id, eyebrow: 'CAA form · read only', title: r.signed.code + ' · ' + (r.t.result === 'pass' ? r.t.short + ' skill test report' : 'failure of test'), sub: (r.t.student ? r.t.student.name + ' · ' : '') + r.t.title + ', ' + D.day(r.t.date), edge: 'var(--ta-faint)', visiting: vm.k === 'visiting' }; vm.dlg = 'doc'; return; }
        $state.go('dashboard.v2.skill_test', { id: r.id });
    };
    vm.back = function () {
        var on = DesignService.isV2();
        if (vm.k === 'student') { $state.go(on ? 'dashboard.v2.syllabus' : 'dashboard.my_account'); return; }
        if (vm.k === 'admin') { $state.go('dashboard.manage_club'); return; }
        if (vm.k === 'none') { $state.go('dashboard.my_account'); return; }
        $state.go(on ? 'dashboard.v2.instructor_home' : 'dashboard.manage_user');
    };
    vm.close = function () { vm.dlg = null; vm.doc = null; };
    vm.docSave = function () { if (vm.doc) { D.saveDoc(vm.doc.route, vm.doc.file, vm.doc.title).then(function (r) { if (!r.success) { ToastService.error('Not downloaded', 'The document could not be fetched. Please try again.'); } }); } };
    vm.scrim = function (e) { if (e && e.target === e.currentTarget) { vm.close(); } };
    vm.addPasskey = function () {
        if (vm.pkBusy) { return; }
        vm.pkBusy = true;
        WebauthnService.RegisterVia('skill_tests/v2/passkey/options', 'skill_tests/v2/passkey/verify', 'Passkey').then(function (r) {
            vm.pkBusy = false;
            if (left) { return; }
            if (!r || r.success === false) {
                if (r && r.error === 'CEREMONY_CANCELLED') { return; }
                ToastService.handledInline(); ToastService.warning((r && r.message) || 'The passkey was not added. You can sign in with a code.', ''); return;
            }
            try { localStorage.setItem('toaviate_exm_passkey', '1'); sessionStorage.removeItem('toaviate_exm_first'); } catch (e) { /* storage off */ }
            vm.pkOffer = false;
            ToastService.success('Passkey added: next time, sign in with one touch', '', { confetti: false });
        });
    };
    vm.pkLater = function () {
        vm.pkOffer = false;
        try { sessionStorage.removeItem('toaviate_exm_first'); } catch (e) { /* storage off */ }
        D.pkLater();
        ToastService.success('No passkey for now: you sign in with a code. We offer it again the next time you sign in', '', { confetti: false });
    };
}

/* A visiting examiner's browser (29 Nov 2026, Fable 5.2 end to end: signed out, they landed on the members' password sign-in).
   exmDeviceMark: set at a code / link sign-in and while an examiner-only account uses the page; app.js reads the same key and
   sends a signed-out visit to a skill test (or a CAA form link) to /examiner, as do Sign out and the logged-out overlay.
   exmReturnTake: the page they were sent from (app.js stores it for 30 minutes), once. */
function exmDeviceMark(uid) { try { if (+uid > 0) { localStorage.setItem('toaviate_exm_device', JSON.stringify({ uid: +uid, at: Date.now() })); } } catch (e) { /* storage off */ } }
function exmReturnTake() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem('toaviate_exm_return') || 'null'); localStorage.removeItem('toaviate_exm_return'); } catch (e) { o = null; }
    var p = o && +o.exp > Date.now() ? String(o.p || '') : '';
    return /^\/dashboard\/(v2\/skill_tests(\/\d+(\/(result|form))?)?|v2\/skill_tests\?form=\d+)$/.test(p) ? p : '';
}
/* exmReturnToMembers: a club member on the examiner sign-in (a shared computer a visiting examiner once used sent their CAA form
   or skill-test link here) follows "sign in with their password": the page they opened goes to the members' sign-in as its return
   page (toaviate_return_url, read by LoginController), so the student or the Head of Training lands on it (Fable 5.2, 29 Nov 2026).
   m = the page as a member opens it (app.js); an older entry has only p, whose ?form=<id> is that CAA form's page. */
function exmReturnToMembers() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem('toaviate_exm_return') || 'null'); localStorage.removeItem('toaviate_exm_return'); } catch (e) { o = null; }
    if (!o || !(+o.exp > Date.now())) { return; }
    var f = /^\/dashboard\/v2\/skill_tests\?form=(\d+)$/.exec(String(o.p || '')), m = String(o.m || (f ? '/dashboard/caa_form/' + f[1] : o.p) || '');
    if (!/^\/dashboard\/(v2\/skill_tests(\/\d+(\/(result|form))?)?|caa_form\/\d+|v2\/caa_form\/\d+)$/.test(m)) { return; }
    try { localStorage.setItem('toaviate_return_url', m); } catch (e) { /* storage off */ }
}

/* the zone strip (body[data-zone]) the page sets itself from the server's viewer, like the CAA form page: only with the switch on */
function exmZone(z, DesignService) {
    if (!z || !DesignService || !DesignService.isV2()) { if (!z) { document.body.removeAttribute('data-zone'); } return; }
    document.body.setAttribute('data-zone', z);
}


// ═══════════════════════════════════════════════════════════════════════
// PAGES 4–6 — one test: before the flight · the result · the CAA form (data.exmPage)
// ═══════════════════════════════════════════════════════════════════════
app.controller('ExmTestController', ExmTestController);
ExmTestController.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$timeout', '$q', '$window', 'ExmV2Data', 'CffV2Data', 'TrnV2Data', 'StuV2Data',
    'DesignService', 'ToastService', 'TaDocFull', 'PrsWords', 'TaClock'];
function ExmTestController($scope, $rootScope, $state, $stateParams, $timeout, $q, $window, ExmV2Data, CffV2Data, TrnV2Data, StuV2Data,
    DesignService, ToastService, TaDocFull, PrsWords, TaClock) {
    var vm = this, D = ExmV2Data, C = D.C, F = CffV2Data, T = TrnV2Data, id = +$stateParams.id || 0, left = false, urls = [], itemTimer = null, itemsQ = {};
    var GRADE_HELP = { good: 'meets the standard', warn: 'practise it again', bad: 'teach it again', muted: 'not covered on that flight', info: 'graded' };
    vm.page = ($state.current.data && $state.current.data.exmPage) || 'test';
    vm.id = id;
    vm.st = 'loading';
    vm.D = D;
    vm.dlg = null;
    vm.fly = null;
    vm.W = { tab: 'flights', f: 'all', q: '', open: null, more: false, lopen: null, lq: '' };
    vm.examsOpen = false;
    vm.flash = null;
    $scope.$on('$destroy', function () { left = true; urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* gone */ } }); if (itemTimer) { $timeout.cancel(itemTimer); } });

    load();
    // "Starts · In 25 min" / "Now" / "not booked in yet" move on with the page open (the club's clock, TaClock, 12 Dec 2026)
    TaClock.every($scope, function () {
        if (left || vm.st !== 'ready' || !vm.t) { return; }
        var today = C.today(), now = C.now();
        if (now === vm.now && today === vm.today) { return; }
        vm.now = now;
        if (today !== vm.today) { vm.today = today; D.W.today = today; }
        hero();
    });
    function load(quiet) {
        if (!id) { vm.st = 'notfound'; return $q.when(); }
        if (!quiet) { vm.st = 'loading'; }
        return D.test(id).then(function (r) {
            if (left) { return; }
            if (r && r.status === 401) { return; }   // the session ended: the logged-out overlay speaks (Fable 5.2 end to end, 29 Nov 2026)
            if (!r || r.success === false) {
                if (quiet && vm.d) { ToastService.handledInline(); ToastService.error('Not up to date', (r && r.message) || 'The skill test could not be read again. Reload the page.'); return; }
                vm.st = r && (r.error === 'NOT_FOUND' || r.error === 'FORBIDDEN') ? 'notfound' : 'error';
                vm.err = (r && r.message) || '';
                return;
            }
            build(r);
            if (vm.page === 'test' && vm.V.ex && vm.d.record && vm.d.record.available !== false && !vm.X) { loadRecord(); }
            if (vm.page === 'form') { return loadForm(); }
        });
    }
    vm.retry = function () { load(); };

    /* ── who is looking, and the facts every page uses ── */
    function build(r) {
        vm.d = r; var t = r.test || {}, v = r.viewer || {};
        // today and now on the club's clock (TaClock, 12 Dec 2026), moving while the page is open (the tick below)
        vm.t = t; vm.K = t.kind || {}; vm.today = C.today(); vm.now = C.now();
        D.W.today = vm.today;
        var role = v.role || '';
        vm.V = { role: role, as: v.as || null, ex: role === 'examiner', visiting: (v.examiner_kind || (t.examiner && t.examiner.kind)) === 'visiting',
            student: role === 'student', other: role === 'hot' || role === 'staff' || role === 'instructor', former: role === 'former', closed: role === 'closed', me: +v.me || C.myId(),
            own: role === 'instructor' && !!v.own };   /* the student's own instructor: reads the result and the report (fable flows, 29 Nov 2026) */
        vm.V.zone = vm.V.student ? 'account' : (role === 'examiner' && !vm.V.visiting) || (role === 'hot' && (vm.V.as === 'hot' || !vm.V.as)) || role === 'instructor' ? 'instructor' : '';
        exmZone(vm.V.zone || null, DesignService);
        vm.sf = (t.student && t.student.first_name) || D.first(t.student && t.student.name) || 'The student';
        /* the student reads "you" / "your", never their own name (29 Nov 2026, polish fix "shared" 1): the pages' words about the
           student go through these four (who = subject, whose = possessive; capitalised for the start of a sentence) */
        vm.who = vm.V.student ? 'you' : vm.sf; vm.Who = vm.V.student ? 'You' : vm.sf;
        vm.whose = vm.V.student ? 'your' : vm.sf + '’s'; vm.Whose = vm.V.student ? 'Your' : vm.sf + '’s';
        vm.sn = (t.student && t.student.name) || 'The student';
        vm.exn = (t.examiner && t.examiner.name) || 'the examiner';
        vm.exf = (t.examiner && t.examiner.first_name) || D.first(vm.exn);
        vm.insn = (t.instructor && t.instructor.name) || 'their instructor';
        /* the reader IS the student's instructor (an in-house examiner who teaches them): "You", never their own name (polish fix) */
        vm.insMe = !vm.V.student && !!(t.instructor && +(t.instructor.user_id || t.instructor.id) > 0 && +(t.instructor.user_id || t.instructor.id) === +vm.V.me);
        vm.club = t.club || {};
        vm.tel = vm.club.phone || '';
        vm.ring = vm.club.name ? 'ring ' + vm.club.name + (vm.tel ? ' on ' + vm.tel : '') : 'ring the club';
        vm.af = vm.club.airfield ? [vm.club.airfield.code, vm.club.airfield.name].filter(Boolean).join(' ') : '';
        vm.model = D.tidyModel(t.plane && t.plane.model) || (t.plane && t.plane.type) || '';
        vm.reg = t.plane ? t.plane.registration : '';
        vm.acColour = t.plane && t.plane.colour ? t.plane.colour : '';
        vm.R0 = D.res(t.result);
        /* a closed record (role 'closed', the test's visiting examiner 2 weeks after its paperwork): the server sends no `form`, only
           the forms they signed (`forms`, pdf true), still theirs to read through the test's doc route (29 Nov 2026, Fable 5.2: the
           form page said "Not prepared yet" to the examiner who signed it) — the completed one, else the latest */
        vm.myForm = vm.V.closed ? ((t.forms || []).filter(function (x) { return x && x.pdf !== false && x.status !== 'cancelled' && x.status !== 'draft'; })
            .sort(function (a, b) { return (b.status === 'completed') - (a.status === 'completed') || (+b.id - +a.id); })[0] || null) : null;
        vm.code = codeNow();
        vm.prepared = !!(vm.K.report && vm.K.report.prepared);
        // the paperwork was done on paper (29 Nov 2026, polish carry-over): an admin recorded the result from the signed paper form,
        // or the signed form is attached to it; the server prepares no form for it (FORM_SIGNED), so the page offers none
        vm.paper = vm.prepared && t.state === 'result' && !t.form && (!!(t.recorded && t.recorded.how === 'paper') || (t.files || []).length > 0);
        vm.paperHow = !!(t.recorded && t.recorded.how === 'paper');
        vm.paperBy = vm.paperHow && t.recorded.by_name ? t.recorded.by_name : '';
        vm.flownNow = !!(t.flown && t.flown.booked_in);
        vm.stage = stage();
        vm.statusPill = D.status(t, vm.V.ex || vm.V.closed ? 'examiner' : vm.V.student ? 'student' : 'hot');
        // a visiting examiner is pinned to their skill tests (app.js): no button may lead to another page (review finding 4)
        vm.pinned = !!($rootScope.globals && $rootScope.globals.currentUser && ($rootScope.globals.currentUser.access || {}).examiner_only);
        if (vm.pinned) { exmDeviceMark(C.myId()); }
        // recorded.at is a UTC stamp: shown on the club's clock (TaClock.clubOf, 12 Dec 2026)
        vm.savedAt = t.recorded && t.recorded.at ? C.fTime(TaClock.clubOf(t.recorded.at) || t.recorded.at) : '';
        vm.savedOn = t.recorded && t.recorded.at ? C.fDay(TaClock.clubOf(t.recorded.at) || t.recorded.at) : '';
        vm.formSigned = !!(t.form && t.form.status && t.form.status !== 'draft' && t.form.status !== 'cancelled');
        earlierCard(); hero(); nowCard();
        if (vm.page === 'test') { acCard(); checksCard(); docsCard(); recCard(); accessCard(); }
        if (vm.page === 'result') { resultPage(); }
        vm.st = vm.V.former || t.state === 'called_off' ? 'cancelled' : 'ready';
        if (vm.st === 'cancelled') { cancelled(); }
    }
    /* the form a result prepares: the skill test report on a pass, the failure report otherwise */
    function codeNow() {
        var K = vm.K, r = vm.t.result, fm = vm.t.form || vm.myForm;
        if (fm && fm.code) { return fm.code; }
        if (r && r !== 'pass' && K.fail_form) { return 'SRG2129'; }
        return K.code || 'The form';
    }
    /* where a test stands: future · before · flown · late · past · result (examiner.html stage()) */
    function stage() {
        var t = vm.t, d = String(t.date), w = t.result_open || (t.result_window || {}).state;
        if (t.state === 'result') { return 'result'; }
        if (d > vm.today) { return 'future'; }
        if (d === vm.today) { return vm.flownNow ? 'flown' : 'before'; }
        return w === 'open' ? 'flown' : w === 'late' ? 'late' : 'past';
    }

    /* ── the hero ── */
    function hero() {
        var t = vm.t, V = vm.V, p = vm.page;
        var eb = V.student ? { ic: 'fa-graduation-cap', t: 'Training · skill test' } : V.zone === 'instructor' ? { ins: true } : { ic: 'fa-clipboard-check', t: 'Skill test', club: vm.club.name || 'the club' };   /* the club only on a computer: at 360 the eyebrow wrapped under Back (Fable 5.2, 29 Nov 2026) */
        /* "Your skill tests" for the student and the visiting examiner themselves; V.visiting is the TEST's examiner kind, so the Head of
           Training reading a visiting examiner's test read "Your skill tests" (29 Nov 2026, polish fix r2) */
        var H = { eb: eb, back: p === 'test' ? (V.student || (V.visiting && (V.ex || V.closed)) ? 'Your skill tests' : 'Skill tests') : p === 'result' ? 'The skill test' : 'The result' };
        H.sub1 = C.fDay(t.date) + ' · ' + t.from + '–' + t.to + ' · '; H.reg = vm.reg; H.regNw = true; H.sub2 = [vm.af, vm.club.name].filter(Boolean).join(' · ');   /* regNw: a registration never breaks at its hyphen (a name may: the form page) */
        if (p === 'test') {
            H.ic = 'fa-clipboard-check'; H.title = V.student ? 'Your ' + t.title : vm.sn + ' · ' + t.title;
            var dd = C.daysBetween(vm.today, t.date), mins = C.minutesBetween(vm.now, t.date + ' ' + t.from);
            /* a saved result means it was flown, booked in or not (29 Nov 2026, polish: it read "Now" all day after a pass) */
            var starts = dd > 0 ? (dd === 1 ? 'Tomorrow' : 'In ' + dd + ' days') : dd < 0 || vm.flownNow || t.state === 'result' ? 'Flown' : mins > 0 ? 'In ' + (mins >= 60 ? Math.floor(mins / 60) + 'h' + C.p2(mins % 60) : mins + ' min') : 'Now';
            /* past the aircraft's booked end with no book-in yet: never "Starts · Now" all afternoon (Fable 5.2, 29 Nov 2026) */
            var ended = starts === 'Now' && t.to && C.minutesBetween(vm.now, t.date + ' ' + t.to) <= 0;
            /* a person's name wraps rather than being cut (w: .ta-hero__fact-v--wrap); the student reads "Your instructor" */
            /* once flown the fact says so ("STARTS · Flown" read wrong: Fable 5.2 end to end, 29 Nov 2026); "recommended" only when the
               instructor arranged the test themselves (an admin may arrange it: owner question 12) */
            var rec = !!(t.arranged && t.arranged.by_instructor);
            H.facts = [starts === 'Flown' ? { k: 'Flown', v: dd === 0 ? 'Today' : C.fDay(t.date), s: 'booked ' + t.from + '–' + t.to } : ended ? { k: 'Booked', v: 'Today', s: t.from + '–' + t.to + ' · not booked in yet' } : { k: 'Starts', v: starts, s: t.from + ', aircraft until ' + t.to }, { k: 'Aircraft', v: vm.reg, s: vm.model },
                { k: V.student ? 'Your instructor' : 'Their instructor', v: vm.insMe ? 'You' : vm.insn, s: V.student ? (rec ? 'recommended you' : 'teaches you') : vm.insMe ? (rec ? 'you recommended them' : 'you teach them') : (rec ? 'recommended them' : 'teaches them'), w: true }, formFact()];
        } else if (p === 'result') {
            var f = t.flown;
            H.ic = 'fa-poll'; H.title = 'After the flight'; H.sub1 = vm.sn + ' · ' + t.title + ' · ' + C.fDay(t.date) + ' · '; H.sub2 = '';
            var unbooked = !vm.flownNow && t.state === 'result';   /* a saved result before the book-in (29 Nov 2026, polish: it read "Flown · Not yet") */
            /* never booked out (no sheet): the day, not "Flown … not booked in yet" (Fable 5.2 end to end, 29 Nov 2026) */
            H.facts = [{ k: unbooked && !f ? 'Test day' : 'Flown', v: vm.flownNow && f.brakes_off ? f.brakes_off + '–' + f.brakes_on : unbooked ? C.fDay(t.date) : 'Not yet', s: vm.flownNow ? 'brakes off to on' : unbooked ? (f ? 'not booked in yet' : 'not booked out in ToAviate') : C.fDay(t.date) },
                { k: 'Flight time', v: vm.flownNow && f.flight_minutes != null ? C.hmMin(f.flight_minutes) : '–', s: 'take-off to landing' },
                { k: 'Examiner', v: vm.exn, s: vm.V.visiting ? 'visiting' : 'of the club', w: true }, formFact()];
        } else {
            var pass = t.result === 'pass';
            H.ic = 'fa-file-signature'; H.title = t.state === 'result' && vm.prepared ? vm.code + (pass ? ' · ' + (t.short || '') + ' skill test report' : ' · failure of test') : 'The CAA form';
            /* no "My suggestion" pill: it was the mockup's note to the owner, not words for an examiner (Fable 5.2, 29 Nov 2026) */
            H.sub1 = 'for '; H.reg = vm.sn; H.regNw = false; H.sub2 = vm.club.name || '';
            H.facts = [{ k: 'For', v: vm.sn, s: (t.short || '') + ' skill test', w: true }, { k: 'Test', v: C.fDay(t.date), s: vm.reg }, { k: 'Examiner', v: vm.exn, s: vm.V.visiting ? 'visiting' : 'of the club', w: true },
                { k: 'Form number', v: (t.form || vm.myForm) ? String((t.form || vm.myForm).id) : 'Not yet', s: (t.form || vm.myForm) ? (vm.pinned ? 'quote it to the club' : 'on the CAA forms page') : 'made when prepared' }];   // a visiting examiner has no CAA forms page (polish fix); a closed record: the form they signed
        }
        vm.hero = H;
    }
    function formFact() { return vm.paper ? { k: 'The form', v: 'On paper', s: 'recorded by the club' } : vm.prepared ? { k: 'The form', v: vm.code, s: 'filled in for you' } : { k: 'The form', v: 'Their own', s: 'the examiner attaches it' }; }
    vm.goBack = function () {
        if (vm.page === 'form') { $state.go('dashboard.v2.skill_test_result', { id: id }); return; }
        if (vm.page === 'result') { $state.go('dashboard.v2.skill_test', { id: id }); return; }
        $state.go('dashboard.v2.skill_tests');
    };

    /* ── "Where it stands" + the people track (page 4; pages 5–6 keep the track's words) ── */
    function nowCard() {
        var t = vm.t, V = vm.V, g = vm.stage, sf = vm.sf, w, btn = null, chk = vm.checksWord();
        var R = vm.R0;
        if (V.student) {
            w = g === 'before' ? { tone: 'info', word: 'Today · before the flight', ic: 'fa-plane-departure', head: 'Your skill test with ' + vm.exn + ' at ' + t.from, next: 'Book out ' + vm.reg + ' as usual' + (chk ? ' and do the ' + chk + '. ' : ': no transit check is needed, nobody has flown it since its A check. ') + vm.exn + ' can see your training record for this test.' }
                : g === 'future' ? { tone: 'pend', word: 'Arranged', ic: 'fa-calendar-check', head: 'Your skill test: ' + C.fDay(t.date) + ' at ' + t.from, next: 'With ' + vm.exn + ', in ' + vm.reg + '. You book out as usual on the day.' }
                : g === 'result' ? { tone: R.tone, word: R.t, ic: R.ic, head: t.result === 'pass' ? 'You passed your ' + t.short + ' skill test' : t.result === 'partial_pass' ? 'A partial pass: ' + ((t.out || []).length === 1 ? 'one section' : D.plural((t.out || []).length, 'section')) + ' to fly again' : 'Not passed this time', next: 'Saved by ' + vm.exn + ' at ' + vm.savedAt + '. ' + (t.result === 'pass' && t.completed_course ? 'Your ' + t.short + ' course is now complete. ' : '') + 'The report is under “After the flight”.' }
                : { tone: 'info', word: 'Flown', ic: 'fa-hourglass-half', head: 'Waiting for ' + vm.exn + '’s result', next: 'You see it here as soon as it is saved.' };
            if (g === 'before' && t.booking && t.booking.id) { btn = { t: 'Book out ' + vm.reg, ic: 'fa-plane-departure', go: 'bookout' }; }
            if (g === 'result') { btn = { t: 'See the result', ic: 'fa-poll', go: 'result' }; }
        } else if (V.closed) {
            // the test's own visiting examiner outside their window (review finding 8): their own words, never "B28 examines this test"
            var wc = t.window || {}, opensLater = wc.opens_on && String(wc.opens_on) > vm.today;
            /* the form they signed stays theirs to read here while they can sign in, with a button (Fable 5.2, 29 Nov 2026: the
               sentence pointed at "Earlier" and the page had no way to it) */
            var shut = opensLater ? sf + '’s record opens on ' + C.fDay(wc.opens_on) + '.' : sf + '’s record closed' + (wc.closes_on ? ' on ' + C.fDay(wc.closes_on) : '') + ': 2 weeks after the test and its paperwork.'
                + (vm.myForm ? ' The ' + vm.code + ' you signed stays open to you here while you can sign in.' : '');
            w = g === 'result' ? { tone: vm.statusPill.tone, word: vm.statusPill.words, ic: vm.statusPill.icon, head: 'You examined this test: ' + R.t.toLowerCase(), next: 'Saved at ' + vm.savedAt + (vm.savedOn ? ', ' + vm.savedOn : '') + '. ' + shut }
                : { tone: 'pend', word: vm.statusPill.words, ic: 'fa-lock', head: 'You examine this test, ' + C.fDay(t.date) + ' at ' + t.from, next: shut };
            if (vm.myForm) { btn = { t: 'Read the ' + vm.code + ' you signed', ic: 'fa-file-pdf', go: 'mine' }; }
        } else if (!V.ex) {
            var asW = V.as === 'hot' ? 'the Head of Training' : V.as === 'admin' ? 'an admin' : V.as === 'ops' ? 'Ops staff' : 'an instructor';
            w = { tone: g === 'result' ? R.tone : 'info', word: vm.statusPill.words, ic: 'fa-user-tie', head: vm.exn + (vm.V.visiting ? ', a visiting examiner,' : '') + ' examines this test',
                next: g === 'result' ? 'Result saved' + (vm.savedAt ? ' at ' + vm.savedAt : '') + ': ' + R.t.toLowerCase() + '.' + (t.result === 'pass' && t.completed_course ? ' ' + sf + '’s ' + t.short + ' course is now complete.' : '')   /* no time for a viewer the read gives none (29 Nov 2026: read "saved at : pass") */
                    : g === 'late' ? 'The result was not entered by the day after the test: the club’s admins record it from ' + vm.exf + '’s paper result.'
                    : V.own ? 'The result and the form are ' + vm.exf + '’s to complete. As ' + vm.sf + '’s instructor you see the result and the report here once they are saved.'
                    : 'The result and the form are ' + vm.exf + '’s to complete. You see the arrangement as ' + asW + ' of the club.' };
            if (g === 'result') { btn = { t: 'See the result', ic: 'fa-poll', go: 'result' }; }
        } else if (g === 'future') {
            w = { tone: 'pend', word: 'Arranged', ic: 'fa-calendar-check', head: C.fDayLong(t.date) + ' at ' + t.from, next: 'On the day this page shows the aircraft’s checks of that morning. You can enter the result that day or the next day.' + (V.visiting && t.window && t.window.opens_on && String(t.window.opens_on) > vm.today ? ' ' + sf + '’s record opens on ' + C.fDay(t.window.opens_on) + '.' : '') };
        } else if (g === 'late') {
            w = { tone: 'warn', word: vm.statusPill.words, ic: 'fa-phone', head: 'Too late to enter the result here', next: 'A result can be entered on the day of the test or the next day. ' + (vm.club.name || 'The club') + '’s admins now record it from your paper result: ' + vm.ring + '.' };
        } else if (g === 'before') {
            var out = (vm.d.aircraft && vm.d.aircraft.docs_out) || t.docs_out || [];
            w = out.length ? { tone: 'bad', word: 'A document is out of date', ic: 'fa-exclamation-triangle', head: vm.reg + '’s ' + String(out[0].title || 'paper').toLowerCase() + ' ran out' + (out[0].ran_out ? ' ' + dayAgo(out[0].ran_out) : ''), next: 'ToAviate does not stop the flight: whether it flies is for the club and the pilot in command. If it matters to you, ' + vm.ring + '.' }
                : { tone: 'info', word: 'Before the flight', ic: 'fa-plane-departure', head: sf + ' books out ' + vm.reg + ' at ' + t.from, next: 'Everything you may want before you fly is on this page. Nothing here is flight-related for you: ' + sf + ' books out and does the ' + (chk === 'A check' ? 'A check' : 'checks') + '.' };
            btn = { t: 'After the flight: enter the result', ic: 'fa-poll', go: 'result' };
        } else if (g === 'flown') {
            var f = t.flown, yd = String(t.date) < vm.today;
            w = { tone: 'warn', word: vm.statusPill.words, ic: 'fa-pen', head: 'Flown' + (yd ? ' yesterday' : '') + (f && f.brakes_off && f.brakes_on ? ' from ' + f.brakes_off + ' to ' + f.brakes_on : '') + ': your result is next',
                next: (t.retest && vm.carry ? cap(D.secList(t.retest_sections)) + ' only: the rest passed on ' + C.fDay(vm.carry.date) + '. ' : '') + 'Mark each section, write your report, then save it.' + (yd ? ' You can enter it until midnight tonight; after that ' + (vm.club.name || 'the club') + '’s admins record it from your paper result.' : '') };
            btn = { t: 'Enter the result', ic: 'fa-poll', go: 'result' };
        } else if (g === 'result') {
            var form = t.form;
            /* a pass: "Nobody is e-mailed" about the result until the form is signed; once it is, the e-mails have gone (Fable 5.2, 29 Nov) */
            w = { tone: vm.statusPill.tone, word: vm.statusPill.words, ic: vm.statusPill.icon, head: R.t + (vm.paper ? ', recorded from the signed paper form' : ', saved at ' + vm.savedAt),
                next: (t.result === 'pass' && t.completed_course ? sf + '’s ' + t.short + ' course is now complete' + (form && form.status === 'completed' ? ': ' : '. Nobody is e-mailed: ') + sf + ' and ' + (vm.insMe ? 'you' : D.first(vm.insn)) + ' see it on ' + (vm.insMe ? 'your' : 'their') + ' pages. ' : '')
                    + (vm.paper ? (vm.paperBy || (vm.club.name || 'The club')) + ' recorded it from the signed paper form, so there is no form to prepare in ToAviate.'
                        : !vm.prepared ? 'No report form in ToAviate yet: you attach your own.' : !form ? 'ToAviate prepares the ' + vm.code + ' with everything filled in except your signature.'
                        /* the form's own state, never "on its way" once every signature is in (Fable 5.2 end to end, 29 Nov 2026) */
                        : form.status === 'completed' ? (t.result === 'pass' ? 'Every signature is in: the finished PDF was e-mailed to you.' : 'The ' + vm.code + ' is signed: the PDF was e-mailed to you and ' + sf + '.')
                        : form.status === 'draft' ? 'The ' + vm.code + ' is prepared: read it through, then sign it.' : 'The form is on its way: see who signs next.') };
            btn = vm.paper ? { t: 'See the result', ic: 'fa-poll', go: 'result' }
                : !vm.prepared ? { t: 'Attach the signed form', ic: 'fa-paperclip', go: 'result' } : { t: form ? 'Open the form' : 'Prepare the CAA form', ic: 'fa-file-signature', go: 'form' };
        } else {
            w = { tone: 'muted', word: 'Flown', ic: 'fa-check', head: 'Flown on ' + C.fDay(t.date), next: '' };
        }
        vm.nw = w; vm.nbtn = btn;
        // the people track: who arranged it → the student flies → the result → the form
        var forms = (t.forms || []).filter(function (x) { return x.status !== 'cancelled'; }), fdone = forms.some(function (x) { return x.status === 'completed'; }) || (t.files || []).length > 0;
        var ins = t.instructor || {}, ex = t.examiner || {}, arr = t.arranged || null, byOther = !!(arr && arr.by && !arr.by_instructor);
        vm.track = [
            /* who arranged it: the instructor, or the admin who did (Fable 5.2 end to end, 29 Nov 2026: an admin's test read "{instructor} · Arranged it") */
            byOther ? { ic: 'fa-user-shield', n: arr.by, r: 'Arranged it', l: arr.on ? C.fDay(arr.on) : '', s: 'done' } :
            { av: ins.name ? { code: C.initials(ins.name).toUpperCase(), colour: StuV2Data.avColour(ins.user_id) } : null, ic: 'fa-user', n: ins.name || 'The instructor', r: 'Arranged it', l: t.recommended && t.recommended.on ? C.fDay(t.recommended.on) : (t.window && t.window.opens_on ? C.fDay(t.window.opens_on) : ''), s: 'done' },
            { ic: 'fa-plane-departure', n: sf, r: 'Books out and flies', l: vm.flownNow || g === 'result' ? 'Flown' : C.fDay(t.date), s: vm.flownNow || g === 'result' ? 'done' : g === 'before' ? 'now' : 'wait' },
            { av: ex.kind === 'member' && ex.initials ? { code: ex.initials, colour: ex.colour || StuV2Data.avColour(ex.user_id) } : null, ic: 'fa-user-tie', n: vm.exn + (V.ex || V.closed ? ' (you)' : ''), r: 'The result', l: g === 'result' ? (vm.paper ? 'By the club' : 'Saved ' + vm.savedAt) : g === 'late' ? 'By the club' : 'After the flight', s: g === 'result' ? 'done' : g === 'flown' || g === 'late' ? 'now' : 'wait' },
            { ic: 'fa-flag-checkered', n: vm.prepared ? vm.code : 'The form', r: 'Signed', l: fdone ? 'Complete' : 'Then', s: fdone ? 'done' : g === 'result' ? 'now' : 'wait', end: true }
        ];
    }
    function dayAgo(ymd) { var n = C.daysBetween(ymd, vm.today); return n === 0 ? 'today' : n === 1 ? 'yesterday' : 'on ' + C.fDay(ymd); }
    function cap(x) { x = String(x || ''); return x.charAt(0).toUpperCase() + x.slice(1); }
    /* the check the student's book-out asks for: '' when none is (the A check done and nobody has flown it since: the server's
       transit 'not_needed'), so no page says "do the transit check" beside "asks for no transit check" (29 Nov 2026, polish fix) */
    vm.checksWord = function () { var ck = vm.d && vm.d.checks; return ck && ck.today && !ck.a_done ? 'A check' : ck && ck.transit === 'not_needed' ? '' : 'transit check'; };
    vm.act = function (go) {
        if (go === 'result') { $state.go('dashboard.v2.skill_test_result', { id: id }); return; }
        if (go === 'form') { $state.go('dashboard.v2.skill_test_form', { id: id }); return; }
        if (go === 'bookout') { $state.go('dashboard.v2.bookout_with_booking', { booking_id: vm.t.booking.id, lesson_id: 0 }); return; }
        if (go === 'mine') { vm.openMine(); }
    };

    /* ── the aircraft (the acs- card, as the aircraft page and the book-out show it) ── */
    function acCard() {
        var A = vm.d.aircraft || {}, m = A.maintenance || {}, docs = acDocs(A);
        var bad = docs.filter(function (x) { return x.tone === 'bad'; });
        var hrs = m.hours_remaining == null || m.hours_remaining_error ? null : parseFloat(m.hours_remaining), every = +A.hours_between_checks || 50;
        var days = m.next_maintenance ? +m.days_remaining : null, defs = (A.defects || []);
        var nofly = defs.some(function (x) { return /no fly/i.test(x.severity || ''); });
        var meterK = A.charge_type === 'hobbs' ? 'Hobbs' : 'Tacho', reading = A.location && A.location.meter_reading != null && A.location.meter_reading !== '' ? parseFloat(A.location.meter_reading) : null;
        vm.ac = {
            title: vm.reg + (vm.model ? ' · ' + vm.model : ''),
            sub: (String(vm.t.date) > vm.today ? 'As it stands today, ' + C.fDay(vm.today) + ' · ' : '') + 'Its papers and hours, as the book-out shows them',
            bad: bad, docs: docs,
            /* no papers on file: never "in date" (29 Nov 2026, usability: the pill said "Papers in date" over "No papers are on file") */
            pill: bad.length ? { tone: 'bad', t: D.plural(bad.length, 'document') + ' out of date', ic: 'fa-exclamation-triangle' } : docs.length ? { tone: 'good', t: 'Papers in date', ic: 'fa-check' } : { tone: 'muted', t: 'No papers on file', ic: 'fa-question-circle' },
            note: bad.length ? { t: bad[0].t + ': ran out on ' + C.fDayLong(bad[0].expiry) + '.' } : null,
            tiles: [
                { k: 'Hours to maintenance', v: hrs == null ? '—' : C.hm(hrs), s: hrs == null ? 'No record of the last check' : 'The next check is due within ' + every + ' hours', pct: hrs == null ? null : Math.max(hrs > 0 ? 4 : 0, Math.min(100, Math.round(hrs / every * 100))), attn: hrs != null && hrs < 5 },
                { k: 'Days to maintenance', v: days == null ? '—' : String(days), s: days == null ? 'No date on record' : 'by ' + C.fDate(m.next_maintenance), pct: days == null ? null : Math.max(days > 0 ? 4 : 0, Math.min(100, Math.round(days / 365 * 100))), attn: days != null && days <= 10 },
                { k: meterK, v: reading == null ? '—' : reading.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }), s: reading == null ? 'No reading yet' : 'the last reading' },
                { k: 'Reported defects', v: defs.length ? defs.length + ' open' : 'None', quiet: !defs.length, s: defs.length ? (nofly ? 'One marked “do not fly”' : 'None marked “do not fly”') : 'Nothing reported', attn: defs.length > 0 }
            ],
            defects: defs.map(function (x) { return { t: x.defect, s: (x.severity || 'Unsure of severity') + ' · reported by ' + (x.reported_by || 'a pilot') + ', ' + C.fDay(x.created_at) + ', ' + C.fTime(x.created_at) }; }),
            offline: A.offline || null
        };
    }
    /* the aircraft's papers in examiner.html's words: one pill each ("In date" · "Valid" · "Ran out 5 Nov" · "Released") */
    function acDocs(A) {
        var L = [], aw = A.airworthiness_document || A.arc || null, ptf = A.airworthiness_type === 'ptf';
        function ok(doc) { return doc && (doc.ref || doc.date_expiry || doc.certificate); }
        if (!ptf && ok(aw)) { L.push({ k: 'arc', t: aw.label || 'ARC', ic: 'fa-certificate', doc: aw }); }
        if (!ptf && A.certificate && ok(A.certificate)) { L.push({ k: 'cert', t: 'Certificate of airworthiness', ic: 'fa-stamp', doc: A.certificate, noExp: !A.certificate.date_expiry, sub0: 'Doesn’t expire: the ARC keeps it valid' }); }
        if (ptf && (aw || A.certificate)) { L.push({ k: 'cert', t: 'Permit to fly', ic: 'fa-stamp', doc: aw || A.certificate }); }
        if (A.validity_certificate && ok(A.validity_certificate)) { L.push({ k: 'validity', t: 'Certificate of validity', ic: 'fa-stamp', doc: A.validity_certificate }); }
        if (A.insurance && ok(A.insurance)) { L.push({ k: 'ins', t: 'Insurance', ic: 'fa-shield-alt', doc: A.insurance }); }
        if (A.radio_licence && ok(A.radio_licence)) { L.push({ k: 'radio', t: 'Radio licence', ic: 'fa-broadcast-tower', doc: A.radio_licence, noExp: !A.radio_licence.date_expiry, sub0: 'Doesn’t expire' }); }
        if (A.noise_certificate && ok(A.noise_certificate)) { L.push({ k: 'noise', t: 'Noise certificate', ic: 'fa-volume-down', doc: A.noise_certificate, noExp: true, sub0: 'Doesn’t expire' }); }
        if (A.crs && ok(A.crs)) { L.push({ k: 'crs', t: 'CRS', ic: 'fa-file-signature', doc: A.crs, crs: true }); }
        (A.documents || []).forEach(function (o) { L.push({ k: 'doc', t: o.title || 'Document', ic: 'fa-file-alt', doc: { ref: o.ref }, other: true, sub0: o.updated_at ? 'Updated ' + C.fDate(o.updated_at) : '' }); });
        L.forEach(function (x) {
            var d = x.doc || {};
            x.ref = d.ref || d.certificate || null;
            if (x.crs) { x.tone = 'good'; x.pill = { tone: 'good', t: 'Released', ic: 'fa-check' }; x.sub = 'Released ' + C.fDate(d.release_date) + (d.check_type ? ' after the ' + d.check_type + ' check' : ''); return; }
            if (x.other) { x.tone = 'good'; x.pill = null; x.sub = x.sub0; return; }
            if (x.noExp) { x.tone = 'good'; x.pill = { tone: 'good', t: 'Valid', ic: 'fa-check' }; x.sub = x.sub0; return; }
            var exp = d.effective_expiry || d.extended_until || d.date_expiry;
            if (!exp || String(exp).indexOf('0000') === 0) { x.tone = 'quiet'; x.pill = { tone: 'muted', t: 'No date on file', ic: 'fa-question-circle' }; x.sub = 'No expiry date on file'; return; }
            x.expiry = String(exp).slice(0, 10);
            var n = C.daysBetween(vm.today, x.expiry);
            if (n < 0) { x.tone = 'bad'; x.pill = { tone: 'bad', t: 'Ran out ' + C.fDay(x.expiry).slice(4), ic: 'fa-times-circle' }; x.sub = 'Ran out on ' + C.fDate(x.expiry); }
            else { x.tone = 'good'; x.pill = { tone: 'good', t: 'In date', ic: 'fa-check' }; x.sub = 'Runs out on ' + C.fDate(x.expiry); }
        });
        return L;
    }

    /* ── the A check and the transit check of the test's day ── */
    function checksCard() {
        var ck = vm.d.checks || {}, t = vm.t, list = (ck.list || []).filter(function (c) { return c.kind === 'a' || c.kind === 'transit'; });
        var K = { day: C.fDay(ck.day || t.date) + ' · done by the pilots at book-out' };
        if (String(t.date) > vm.today) { K.mode = 'future'; }
        else if (!list.length && String(t.date) === vm.today) { K.mode = 'none'; }
        else if (!list.length) { K.mode = 'future'; }
        else {
            K.mode = 'list';
            K.rows = list.map(function (c) {
                return { name: c.by || 'A pilot', pill: c.kind === 'a' ? 'A check' : 'Transit check', at: C.fDay(t.date) + ' at ' + C.fTime(c.at) + ' UTC', notes: c.notes || '', fuel: c.fuel_us_gal != null ? (+c.fuel_us_gal).toFixed(1) : '—', oil: c.oil_qt != null ? (+c.oil_qt).toFixed(1) : '—' };
            });
            var fl = ck.flights_since_a || [];
            K.since = fl.length ? D.plural(fl.length, 'flight') + ' since the A check: ' + fl.map(function (f) { return (f.pilot || 'a pilot') + ', ' + (f.solo ? 'solo' : 'dual') + ', ' + f.off + '–' + f.on; }).join('; ') + '.' : '';
            K.pending = ck.transit === 'pending';
            K.noTransit = ck.transit === 'not_needed' || (!fl.length && !vm.flownNow);
        }
        vm.ck = K;
    }

    /* ── the club's documents (not for the student) ── */
    function docsCard() {
        var cd = vm.d.club_docs || null;
        if (!cd || vm.V.student) { vm.cd = null; return; }
        vm.cd = { list: (cd.list || []).map(function (x) { return { id: x.id, ref: x.ref || ('club-' + x.id), t: x.title, s: x.description || x.sub || '', ext: String(x.ext || x.file_type || 'pdf').toUpperCase(), staff: x.audience === 'staff' || x.staff_only }; }),
            hidden: +cd.hidden || 0, visiting: vm.V.visiting && vm.V.ex };
    }

    /* ── a retest: the first attempt (the examiner only) ── */
    function earlierCard() {
        var e = vm.d.earlier || null, t = vm.t;
        vm.carry = e ? { date: e.test_date || e.date, examiner: e.examiner_name, same: !!e.same_examiner || (e.examiner_user_id && t.examiner && +e.examiner_user_id === +t.examiner.user_id) } : (t.carry ? { date: t.carry.date, examiner: t.carry.examiner_name, same: !!t.carry.same_examiner } : null);
        if (!e || !vm.V.ex) { vm.ea = null; return; }
        var secs = (vm.K.sections || []).filter(function (s) { return (e.sections || {})[s.key] && (e.sections || {})[s.key] !== 'na'; }).map(function (s) { var v = e.sections[s.key]; return { k: s.key, pass: v === 'pass' }; });
        var kept = secs.filter(function (s) { return s.pass; }).map(function (s) { return s.k; });
        var f = (e.forms || []).filter(function (x) { return x.status === 'completed'; })[0] || (e.form || null);
        var again = (t.retest_sections || []).filter(function (x) { return x !== '' && x != null; });
        vm.ea = { title: 'The first attempt, ' + C.fDay(e.test_date || e.date), sub: 'Examined by ' + (e.examiner_name || 'another examiner') + (e.registration ? ' · ' + e.registration : '') + ' · a partial pass',
            kept: D.list(kept), again: D.list(again), secs: secs,
            keptW: cap(D.secList(kept)) + (kept.length === 1 ? ' stays passed.' : ' stay passed.'),
            againW: 'Only ' + D.secList(again) + (again.length === 1 ? ' is' : ' are') + ' flown again', report: e.report || '', work: e.work_on || '', exf: D.first(e.examiner_name), form: f,
            line: vm.carry && vm.carry.same ? 'The same examiner does the retest, so the partial pass carries over.' : 'Usually the same examiner does the retest, so the partial pass simply carries over. Another examiner, as here, sees the first examiner’s ' + ((f && f.code) || 'SRG2129') + ' as it was signed.' };
    }

    /* when the examiner last opened the record (last_at is a UTC stamp, read here on the club's clock): "today at 09:12" */
    function openedWhen(at) { return String(at).slice(0, 10) === vm.today ? 'today at ' + C.fTime(at) : C.fDay(at) + ' at ' + C.fTime(at); }

    /* ── the student's record for this test ── */
    function recCard() {
        var t = vm.t, V = vm.V, rc = vm.d.record || null, sf = vm.sf;
        if (V.student) {
            var o = vm.d.opened || {};
            vm.rec = { mode: 'student', visiting: vm.V.visiting, opened: o.last_at ? vm.exf + ' opened your record ' + openedWhen(TaClock.clubOf(o.last_at) || o.last_at) + '.' : 'Not opened yet. You see each time it is.',
                win: vm.V.visiting && t.window ? 'From ' + C.fDay(t.window.opens_on) + ', when the club put ' + vm.exf + ' on your test, ' + untilWords() + '.' : '' };
            return;
        }
        if (!V.ex && !V.closed) {
            var mine = V.role === 'instructor' && t.instructor && +t.instructor.user_id === V.me;
            vm.rec = { mode: 'other', admin: V.as === 'admin' || V.as === 'ops', words: 'On this page ' + sf + '’s record is shown only to ' + vm.exn + ', who examines the test. ' + (V.as === 'admin' || V.as === 'ops' ? 'As an admin you see it in Manage Club → Members.' : 'As ' + (mine ? sf + '’s instructor' : 'an instructor of the club') + ' you see all of it in Student records.') };
            return;
        }
        var rcl = vm.d.record_closed || null;
        if (V.closed || !rc || rc.available === false) {
            var w = t.window || {}, opens = w.opens_on && String(w.opens_on) > vm.today;
            vm.rec = { mode: 'closed', h: opens ? 'Opens on ' + C.fDay(w.opens_on) : 'Closed on ' + C.fDay((rcl && rcl.closed_on) || w.closes_on), p: opens ? 'A student’s record opens the moment the club puts you on their test.' : 'A record stays open for 2 weeks after the test and its paperwork are done. The signed form was e-mailed to you, so nothing is lost.' };
            return;
        }
        var fig = rc.figures || {}, mins = rc.minimums || [], share = rc.share || {};
        var need = function (of) { var m = mins.filter(function (x) { return x.of === of; })[0]; return m ? +m.need : null; };
        var tile = function (k, ic, v, n, sub) { var met = n != null && v >= n; return { k: k, ic: ic, v: C.hmMin(v), met: met, need: n != null ? C.hmMin(n) : null, sub: sub, attn: n != null && !met, pct: n != null && n > 0 ? Math.min(100, Math.round(v / n * 100)) : null }; };
        var tiles = [tile('Total', 'fa-clock', +fig.total || 0, need('total') != null ? need('total') : need('course'), D.plural(+fig.flights || 0, 'flight')), tile('With an instructor', 'fa-user-friends', +fig.dual || 0, need('dual')), tile('Solo', 'fa-user', +fig.solo || 0, need('solo'), 'supervised')];
        mins.filter(function (x) { return x.of === 'tag'; }).forEach(function (x) { tiles.push(tile(x.tag || x.name, 'fa-route', +x.have || 0, +x.need, x.tag ? 'tagged ' + x.tag : '')); });
        if (fig.instrument != null) { tiles.push({ k: 'Instrument', ic: 'fa-tachometer-alt', v: C.hmMin(+fig.instrument), sub: 'No set minimum: taught on the course' }); }
        var ex = rc.exams || {}, med = rc.medical || {}, crs = rc.course || {}, sp = rc.since_partial || null;
        var pct = Math.round(+share.percent || 0), shareW = pct ? 'You gave ' + sf + ' ' + pct + '% of their instruction.' : 'You gave ' + sf + ' none of their instruction.';
        vm.rec = { mode: 'full', sub: (t.short || '') + ' course · from ' + sf + '’s training records',
            share: { warn: !!share.warn, words: shareW, notOwn: !vm.V.visiting && !share.own_student },
            tiles: tiles,
            tags: (rc.tags || []).map(function (x) { return { t: x.tag || x.title, total: C.hmMin(x.total), dual: C.hmMin(x.dual), solo: C.hmMin(x.solo) }; }),
            exams: { passed: +ex.passed || 0, of: +ex.of || 0, last: ex.last ? 'The last on ' + C.fDate(ex.last.date) + ' (' + ex.last.name + ')' : 'None passed yet', list: (ex.list || []).map(function (x) { return { t: x.name, pct: x.pct != null ? Math.round(+x.pct) + '%' : '—', d: x.date ? C.fDate(x.date) : 'Not taken', ok: !!x.passed }; }) },
            med: med.class ? { t: 'Medical: ' + med['class'] + (med.until ? ', valid until ' + C.fDate(med.until) : ''), s: med.checked_on ? 'The club checked it against the certificate on ' + C.fDate(med.checked_on) : 'Not checked by the club yet' } : { t: 'Medical: none on file', s: 'The club has no medical recorded for ' + sf },
            course: { t: 'The course: ' + (+crs.done || 0) + ' of ' + (+crs.of || 0) + ' lessons signed off', s: crs.last ? 'The last, ' + crs.last.title + ', on ' + C.fDay(crs.last.date) : 'None signed off yet', pct: +crs.of ? Math.round(+crs.done / +crs.of * 100) : 0 },
            rec: rc.recommended || t.recommended || null, arr: t.arranged && t.arranged.by && !t.arranged.by_instructor ? t.arranged : null,
            sp: sp ? { h: 'Since the partial pass on ' + C.fDay(vm.carry ? vm.carry.date : '').slice(4) + ': ' + D.plural((sp.list || []).length || +sp.flights || 0, 'training flight') + ', ' + C.hmMin(+sp.minutes || 0), list: (sp.list || []).map(function (f) { return C.fDay(f.date) + ' · ' + (f.registration || '') + ' · ' + C.hmMin(f.minutes) + ' with ' + (f.instructor || 'an instructor') + (f.remarks ? ': ' + f.remarks : ''); }) } : null,
            qxc: rc.qxc ? qxcOf(rc.qxc) : null,
            win: vm.V.visiting ? 'Open to you from ' + C.fDay(t.window && t.window.opens_on) + ', when the club put you on this test, ' + untilWords() + '. ' + sf + ' and the club can see each time you open it.' : sf + ' can see each time you open it.' };
    }
    /* the qualifying cross-country (the flight on the course's QXC lesson, SkillTestsExaminer::qxc): the drawn panel's words, with
       what ToAviate can't know said plainly (its distance) — "2 landings away · 2:30 solo · signed off. Needed: …" */
    function qxcOf(q) {
        var bits = [];
        if (q.landings_away != null) { bits.push(D.plural(+q.landings_away, 'landing') + ' away'); }
        if (+q.minutes > 0) { bits.push(C.hmMin(+q.minutes) + ' solo'); }
        if (q.registration) { bits.push(q.registration); }
        bits.push(q.signed_off ? 'signed off' : 'not signed off yet');
        return { date: q.date, met: !!q.signed_off, route: q.route || 'The route is not recorded in ToAviate',
            hint: bits.join(' · ') + '. Its distance is not recorded in ToAviate: check it in the logbook.' + (q.need ? ' Needed: ' + q.need + ' (' + (q.ref || 'Part-FCL') + ', to check).' : '') };
    }
    function untilWords() { var w = vm.t.window || {}; return w.closes_on ? 'until ' + C.fDay(w.closes_on) : 'until 2 weeks after the test and its paperwork are done'; }
    vm.toggleExams = function () { vm.examsOpen = !vm.examsOpen; };
    vm.openRecord = function () {
        var t = vm.t;
        if (vm.rec && vm.rec.admin) { $state.go('dashboard.v2.mc_member', { member_id: t.user_id }); return; }
        $state.go('dashboard.v2.instructor_students', { club_id: t.club_id, student_id: t.user_id, course_id: t.course && t.course.id });
    };

    /* ── the rail ── */
    function accessCard() {
        var V = vm.V, sf = vm.sf;
        vm.acc = V.ex && V.visiting ? 'visiting' : V.ex ? 'member' : null;
        vm.accRows = V.ex && V.visiting ? [['fa-check', vm.reg + '’s papers, hours, defects and the day’s checks'], ['fa-check', (vm.club.name || 'The club') + '’s documents for members who fly'],
            ['fa-check', sf + '’s whole training record, from ' + C.fDay(vm.t.window && vm.t.window.opens_on) + ' (when the club put you on this test) ' + untilWords()],
            ['fa-envelope', 'A copy of the signed form, e-mailed to you, so nothing is lost when this closes'], ['fa-times', 'Nothing else: other members, bookings, the scheduler, payments', 'warn'], ['fa-plane-slash', 'Nothing flight-related: ' + sf + ' books out, and does the checks', 'warn']]
            : [['fa-check', 'You see ' + sf + '’s whole training record on this page, and the club records each time you open it.'], ['fa-plane-slash', 'Nothing flight-related here: ' + sf + ' books out, and does the checks.', 'warn']];
        vm.only = V.ex && V.visiting ? 'You see ' + vm.reg + ' and ' + vm.sn + '’s record because you examine ' + sf + (String(vm.t.date) === vm.today ? ' today' : ' on ' + C.fDay(vm.t.date)) + '. Nothing about other aircraft, students or members.' : '';
        /* a closed record (29 Nov 2026, Fable 5.2): what is still open to them, in the same card, in place of "The flight is …’s" (this
           page no longer reads the flight) */
        if (V.closed) {
            var wc = vm.t.window || {}, later = wc.opens_on && String(wc.opens_on) > vm.today, rcl = vm.d.record_closed || {}, on = rcl.closed_on || wc.closes_on;
            vm.acc = 'visiting';
            vm.accRows = (vm.myForm ? [['fa-check', 'The ' + vm.code + ' you signed, while you can sign in']] : [])
                .concat([['fa-lock', sf + '’s record, ' + (vm.reg ? vm.reg + '’s papers' : 'the aircraft’s papers') + ' and the club’s documents: ' + (later ? 'open from ' + C.fDay(wc.opens_on) : 'closed' + (on ? ' on ' + C.fDay(on) : ''))]])
                .concat(vm.myForm && vm.myForm.status === 'completed' ? [['fa-envelope', 'The finished PDF, e-mailed to you, so nothing is lost']] : [])
                .concat([['fa-times', 'Nothing else: other members, bookings, the scheduler, payments', 'warn']]);
        }
    }

    /* ── a cancelled test (an old link) ── */
    function cancelled() {
        var t = vm.t, c = t.called_off || {}, mine = vm.V.former || vm.V.ex;
        vm.cx = { on: c.on ? C.fDay(c.on) : '', by: typeof c.by_club === 'string' && c.by_club ? c.by_club : vm.club.name || 'the club',
            told: mine ? 'We e-mailed you then.' : (c.told && c.told.length ? D.list(c.told) + ' were e-mailed then.' : ''),
            tail: mine ? ', and ' + vm.sf + '’s record is no longer open to you. If the club arranges it again with you, you get a new e-mail.' : '.' };
        vm.hero.ic = 'fa-ban';
        vm.hero.facts = [{ k: 'Was', v: C.fDay(t.date), s: t.from + '–' + t.to }, { k: 'Aircraft', v: vm.reg, s: vm.model }, { k: 'Cancelled', v: vm.cx.on, s: 'by ' + vm.cx.by }, { k: 'Result', v: 'None', s: 'can’t be recorded' }];
    }

    // ═══════════ the whole training record (the examiner, inside the window): Student records' own drawing, read only ═══════════
    function loadRecord() {
        vm.X = { st: 'loading' };
        D.record(id).then(function (r) {
            if (left) { return; }
            if (!r || r.success === false) { vm.X = { st: r && r.error === 'RECORD_CLOSED' ? 'closed' : 'error', msg: (r && r.message) || '' }; ToastService.handledInline(); return; }
            buildRecord(r);
        });
    }
    function buildRecord(r) {
        var payload = r.records || {}, sid = +vm.t.user_id;
        var lessons = T.lessonList(r.lessons || []), p = T.progress(lessons, payload, sid, null), G = p.G;
        var after = vm.carry ? String(vm.carry.date) : null;
        var insCol = {};
        (payload.log_sheets || []).forEach(function (ls) { var n = T.name(ls.instructor_first_name, ls.instructor_last_name); if (n && ls.instructor_colour) { insCol[n] = ls.instructor_colour; } });
        function av(n, uid) { return n ? { code: C.initials(n).toUpperCase(), colour: insCol[n] || StuV2Data.avColour(uid || n.length * 7), t: n + ' (instructor)' } : null; }
        var mainIns = {}, top = '';
        var flights = p.flights.slice().reverse().map(function (f) {
            var x = { id: f.id, kind: f.role === 'solo' ? 'solo' : 'dual', title: f.lesson ? [f.lesson.code, f.lesson.title].filter(Boolean).join(' · ') : f.title, date: f.date,   /* a lesson titled "3 - Air Experience" has no code (29 Nov 2026, polish: it read "null · 3 - …") */ dayLong: C.fDayLong(f.date), month: C.fMonth(f.date),
                reg: f.reg, type: f.type, model: f.model, acColour: f.acColour, from: f.from, to: f.to, mins: f.mins, hm: C.hmMin(f.mins), insName: f.insName, insAv: av(f.insName, f.tr && f.tr.instructor_id),
                remarks: f.remarks, tags: f.tags, lesson: f.lesson, completed: f.completed, grades: f.grades, hay: f.hay, recIns: f.recIns || f.insName, recAt: f.recordedAt,
                dep: f.dep, arr: f.arr };
            x.repeat = !!(f.lesson && !f.completed && f.tr && !f.ph);
            x.pills = after && f.date > after ? [{ tone: 'info', t: 'After the partial pass', ic: 'fa-redo' }] : !f.lesson && x.kind === 'solo' ? [{ tone: 'solo', t: 'Solo practice', ic: 'fa-user' }]
                : f.completed ? [{ tone: 'good', t: 'Lesson signed off', ic: 'fa-check' }] : f.lesson ? [{ tone: 'info', t: 'Lesson to repeat', ic: 'fa-redo' }] : [];
            x.counts = f.counts.map(function (c) { return { tone: c.g.tone, t: c.n + ' ' + c.g.name, ic: c.g.ic }; });
            x.work = f.work.length ? f.work[0].title + (f.work.length > 1 ? ' +' + (f.work.length - 1) + ' more' : '') : '';
            x.route = f.arr && f.arr.code && f.arr.code !== f.dep.code ? [f.dep.name || f.dep.code, f.arr.name || f.arr.code].join(' → ') : (f.dep.code ? f.dep.code + ' ' + (f.dep.name || '') + ' · a local flight' : '');
            if (f.insName) { mainIns[f.insName] = (mainIns[f.insName] || 0) + 1; }
            return x;
        });
        Object.keys(mainIns).forEach(function (n) { if (!top || mainIns[n] > mainIns[top]) { top = n; } });
        var comp = 0, items = 0;
        lessons.forEach(function (l, i) {
            var s = p.st[i], n = Math.max(l.items.length, l.itemsTotal || 0), graded = l.items.filter(function (it) { return it.last; }), cc = graded.filter(function (it) { return it.last.g.tone === 'good'; }).length;
            items += n; comp += cc;
            l.done = s.done; l.nRecs = s.recs.length; l.cc = cc; l.n = n; l.graded = graded.length;
            l.sub = s.done ? 'Signed off ' + C.fDate(s.done.date) + ' · ' + D.plural(s.recs.length, 'flight') : s.recs.length ? D.plural(s.recs.length, 'flight') + ' · not signed off' : (l.aim || '');
            l.who = s.done ? { av: av(s.done.insName), t: s.done.insName } : null;
            l.objs = l.items.map(function (it) { return it.last ? { t: it.title, pill: { tone: it.last.g.tone, t: it.last.g.name, ic: it.last.g.ic }, day: C.fDay(it.last.date), by: it.last.ins } : { t: it.title, none: true }; });
            l.hay = ((l.code || '') + ' ' + l.title + ' ' + (l.aim || '') + ' ' + l.items.map(function (it) { return it.title; }).join(' ')).toLowerCase();
            l.pct = n ? Math.round(cc / n * 100) : 0;
        });
        var groups = [];
        lessons.forEach(function (l) { var k = l.phase || 'Lessons', g = groups[groups.length - 1]; if (!g || g.t !== k) { groups.push({ t: k, ls: [] }); } groups[groups.length - 1].ls.push(l); });
        var ex = StuV2Data.examRows(payload.exams, payload.exam_records);
        var ps = (r.presolo && r.presolo.requirements) || [];
        var KIND = { medical: 'Medical', exam: 'Ground exam', questionnaire: 'Questionnaire', manual: 'Instructor sign-off', hours: 'Hours', skill_test: 'Skill test', age: 'Age', licence: 'Licence' };
        var firstSolo = null; p.flights.forEach(function (f) { if (!firstSolo && f.role === 'solo') { firstSolo = f.date; } });
        vm.X = { st: 'ready', flights: flights, legend: G.legend.map(function (g) { return { t: g.name, tone: g.tone, ic: g.ic, help: GRADE_HELP[g.tone] || 'graded' }; }),
            lessons: lessons, groups: groups, signed: p.signed, comp: comp, objs: items, course:   /* objs (29 Nov 2026, polish): it was `items`, which refresh() replaces with the Flights tab's rows, so the Lessons summary printed "0 of [] objectives" */ vm.t.course && vm.t.course.short ? vm.t.course.short : (vm.t.short || 'the'),
            since: flights.length ? C.fDate(flights[flights.length - 1].date) : '', mainIns: top || vm.insn,
            /* the shared first-solo drawing's words (PrsWords: one status word, one sentence from the row's facts), missing
               first, as the review and the brief say them (29 Nov 2026, polish fix: it printed the server's old sentences) */
            reqs: PrsWords.sorted(PrsWords.fromStatus(r.presolo)).map(function (q) { return { id: q.id, t: q.name, kw: KIND[q.kind] || KIND[q.raw && q.raw.auto_type] || 'Check', w: PrsWords.WORD[q.st] || PrsWords.WORD.missing, ic: PrsWords.IC[q.kind] || 'fa-check', d: PrsWords.line(q), ok: PrsWords.isMet(q) }; }),
            firstSolo: firstSolo,
            exams: ex.rows, notTaken: ex.notTaken, quiz: (payload.questionnaires || []).map(StuV2Data.quizRow),
            caa: (r.caa_forms || []).map(function (f) { return { id: f.id, ref: f.ref || ('caa-' + f.id), t: f.title || f.code, code: f.code, sub: 'Form ' + f.id + (f.completed_at ? ' · signed ' + C.fDate(f.completed_at) : '') + (f.signed_by && f.signed_by.length ? ' by ' + D.list(f.signed_by) : '') }; }) };
        vm.X.reqDone = vm.X.reqs.filter(function (q) { return q.ok; }).length;
        /* one count of the lessons on the page: the record card's line follows the Lessons tab's (a lesson signed off on a flight)
           once the whole record is read (Fable 5.2, 29 Nov 2026: "12 of 20" above "0 of 20" with records that had no flight) */
        if (vm.rec && vm.rec.mode === 'full' && lessons.length) {
            var lastDone = null;
            lessons.forEach(function (l, i) { var dn = p.st[i].done; if (dn && (!lastDone || String(dn.date) >= String(lastDone.date))) { lastDone = { title: l.title, date: dn.date }; } });
            vm.rec.course = { t: 'The course: ' + p.signed + ' of ' + lessons.length + ' lessons signed off', s: lastDone ? 'The last, ' + lastDone.title + ', on ' + C.fDay(lastDone.date) : 'None signed off yet',
                pct: Math.round(p.signed / lessons.length * 100) };
        }
        var byEx = {}, firstGo = true;
        ex.rows.forEach(function (e) { byEx[e.examId] = byEx[e.examId] || { pass: false }; if (e.pass === 1) { byEx[e.examId].pass = true; if (e.sitting > 1) { firstGo = false; } } });
        var exIds = Object.keys(byEx), exPassed = exIds.filter(function (k) { return byEx[k].pass; }).length, exTotal = exIds.length + ex.notTaken.length;
        vm.X.examSub = exTotal ? exPassed + ' of ' + exTotal + ' passed' + (exPassed && exPassed === exTotal && firstGo ? ', each at the first sitting' : '') : 'None on the course';
        wrList();
    }
    function wrList() {
        var X = vm.X, W = vm.W;
        if (!X || X.st !== 'ready') { return; }
        var q = String(W.q || '').toLowerCase().trim(), cnt = { all: X.flights.length, dual: 0, solo: 0, repeat: 0 };
        X.flights.forEach(function (f) { cnt[f.kind]++; if (f.repeat) { cnt.repeat++; } });
        X.chips = [['all', 'All'], ['dual', 'Dual'], ['solo', 'Solo'], ['repeat', 'To repeat']].map(function (c) { return { k: c[0], t: c[1], n: cnt[c[0]] }; });
        var list = X.flights.filter(function (f) {
            if (W.f === 'dual' && f.kind !== 'dual') { return false; }
            if (W.f === 'solo' && f.kind !== 'solo') { return false; }
            if (W.f === 'repeat' && !f.repeat) { return false; }
            return !q || String(f.hay || '').indexOf(q) > -1 || String(f.title).toLowerCase().indexOf(q) > -1;
        });
        var cap = W.more || q || W.f !== 'all' ? 100000 : 12, shown = list.slice(0, cap), items = [], byM = {}, months = [];
        shown.forEach(function (f) { if (!byM[f.month]) { byM[f.month] = []; months.push(f.month); } byM[f.month].push(f); });
        months.forEach(function (m) { items.push({ grp: true, key: 'm' + m, t: m, r: D.plural(byM[m].length, 'flight') + ' · ' + C.hmMin(byM[m].reduce(function (a, f) { return a + f.mins; }, 0)) }); byM[m].forEach(function (f) { items.push({ key: 'f' + f.id, f: f }); }); });
        X.items = items; X.empty = !list.length;
        X.more = list.length > shown.length ? { shown: shown.length, total: list.length, rest: list.length - shown.length } : null;
        // the lessons tab
        var lq = String(W.lq || '').toLowerCase().trim(), lit = [];
        X.groups.forEach(function (g, gi) {
            var ls = g.ls.filter(function (l) { return !lq || l.hay.indexOf(lq) > -1; });
            if (!ls.length) { return; }
            lit.push({ grp: true, key: 'p' + gi, t: g.t, r: g.ls.filter(function (l) { return l.done; }).length + ' of ' + g.ls.length + ' signed off' });
            ls.forEach(function (l) { lit.push({ key: 'l' + l.id, l: l }); });
        });
        X.litems = lit; X.lempty = !lit.length;
    }
    vm.wrTab = function (k) { vm.W.tab = k; };
    vm.wrF = function (k) { vm.W.f = k; vm.W.more = false; vm.W.open = null; wrList(); };
    vm.wrQ = function () { vm.W.more = false; wrList(); };
    vm.wrClear = function () { vm.W.q = ''; vm.W.f = 'all'; wrList(); };
    vm.wrMore = function () { vm.W.more = true; wrList(); };
    vm.wrRec = function (f) { vm.W.open = vm.W.open === f.id ? null : f.id; };
    vm.wrLq = function () { wrList(); };
    vm.wrLclear = function () { vm.W.lq = ''; wrList(); };
    vm.wrLesson = function (l) { vm.W.lopen = vm.W.lopen === l.id ? null : l.id; };
    vm.wrLessonGo = function (l) {
        if (!l) { return; }
        vm.W.tab = 'lessons'; vm.W.lq = ''; vm.W.lopen = l.id; wrList();
        $timeout(function () { var el = document.getElementById('exm-l' + l.id); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 60, false);
    };
    /* a questionnaire attempt's answers, read only */
    vm.openAnswers = function (q) {
        vm.ans = { st: 'loading', title: q.title };
        vm.dlg = 'answers';
        D.answers(id, q.id).then(function (r) {
            if (left || !vm.ans) { return; }
            if (!r || r.success === false) { ToastService.handledInline(); vm.ans = { st: 'error', title: q.title, msg: (r && r.message) || 'The answers could not be read.' }; return; }
            var a = r.attempt || {};
            vm.ans = { st: 'ready', title: a.title || q.title, sub: (a.submitted_at ? 'Submitted ' + C.fDate(a.submitted_at) : '') + (a.score && a.score.max ? ' · ' + a.score.got + ' of ' + a.score.max + ' marks' : ''),   /* "marks" (29 Nov 2026, polish): "· 1 of 4" alone said nothing */
                qs: (r.questions || []).map(function (x, i) {
                    var ans = x.answer || {}, sel = ans.selected || [];
                    return { n: i + 1, prompt: x.prompt, written: !(x.options || []).length, text: ans.text || '', model: x.model_answer || '', comment: ans.comment || '',
                        ok: ans.is_correct === true || +ans.is_correct === 1, marked: ans.awarded_points != null, pts: ans.awarded_points != null ? ans.awarded_points + ' of ' + (x.points || 1) : '',
                        opts: (x.options || []).map(function (o) { return { t: o.label, mine: sel.indexOf(o.id) > -1 || sel.indexOf(String(o.id)) > -1, right: !!o.is_correct }; }) };
                }) };
        });
    };

    // ═══════════ PAGE 5 — the result ═══════════
    var UI_SEC = { pass: 'pass', fail: 'again', na: 'na', prev: 'prev' }, API_SEC = { pass: 'pass', again: 'fail', na: 'na', prev: 'prev' };
    var UI_RES = { pass: 'pass', partial_pass: 'partial', fail: 'fail' }, API_RES = { pass: 'pass', partial: 'partial_pass', fail: 'fail' };
    var RESW = { pass: ['good', 'Pass', 'fa-check'], partial: ['warn', 'Partial pass', 'fa-adjust'], fail: ['bad', 'Fail', 'fa-times'] };
    vm.RESW = RESW;
    function resultPage() {
        var t = vm.t, K = vm.K, sec = {}, retest = (t.retest_sections || []).map(String), e0 = (vm.d.earlier && vm.d.earlier.sections) || {};
        vm.prevNa = {};
        (K.sections || []).forEach(function (s) {
            var v = (t.sections || {})[s.key];
            if (t.state === 'result') { sec[s.key] = UI_SEC[v] || ''; return; }
            /* a section not flown again keeps the first attempt's mark: passed, or not taken (a single-engine aircraft's section 6:
               it read "Passed 30 Oct" though it was not taken, Fable 5.2 end to end, 29 Nov 2026) */
            if (retest.length && retest.indexOf(String(s.key)) < 0) { sec[s.key] = 'prev'; if (e0[s.key] === 'na') { vm.prevNa[s.key] = true; } return; }
            sec[s.key] = s.key === K.multi_engine_section && !t.multi_engine ? 'na' : '';
        });
        vm.R = vm.R && vm.R.keep ? vm.R : (t.state !== 'result' && vm.V.ex && draftOf(sec)) || { r: UI_RES[t.result] || null, picked: !!t.result, sec: sec, report: t.report || '', work: t.work_on || '', err: {} };
        if (t.state === 'result') { draftDrop(); }
        vm.hasSecs = !!(K.sections && K.sections.length);
        /* a retest is passed or not passed (the server's rule): no partial pass to offer (Fable 5.2 end to end, 29 Nov 2026) */
        vm.resOpts = K.has_partial === false || t.retest ? ['pass', 'fail'] : ['pass', 'partial', 'fail'];
        if (t.retest && vm.R.r === 'partial') { vm.R.r = 'fail'; }
        vm.mode = t.state === 'result' ? 'saved' : !vm.V.ex ? (vm.stage === 'future' ? 'early' : 'wait') : vm.stage === 'future' ? 'early' : vm.stage === 'late' ? 'late' : vm.stage === 'past' ? 'past' : 'enter';
        vm.nextDay = vm.mode === 'enter' && String(t.date) < vm.today;
        /* the test day before the booked start: the page is open to fill in, the server saves it from the start or the book-out
           (TOO_EARLY): say so before, and keep what was typed (Fable 5.2 end to end, 29 Nov 2026: a refused save emptied it) */
        vm.soon = vm.mode === 'enter' && String(t.date) === vm.today && t.result_open === 'early'
            ? 'You can save the result from ' + t.from + ' today, when the test is booked to start, or as soon as ' + (vm.reg || 'the aircraft') + ' is booked out.' : '';
        vm.single = K.has_partial === false;
        earlierCard();
        var kept = (t.kept && t.kept.length ? t.kept : (vm.ea ? (vm.ea.kept ? String(vm.ea.kept).split(/, | and /) : []) : [])).map(String);
        vm.keptN = kept.length; vm.keptW = (kept.length === 1 ? 'Section ' : 'Sections ') + D.list(kept);
        vm.files = (t.files || []).map(function (f) { return { id: f.id, name: f.name || f.original_name || 'Signed form', ref: 'stf-' + f.id }; });
        resWords();
    }
    function derived() {
        var R = vm.R, keys = Object.keys(R.sec);
        if (!keys.length) { return null; }
        var un = keys.filter(function (n) { return !R.sec[n]; }).length, ag = keys.filter(function (n) { return R.sec[n] === 'again'; }).length;
        if (vm.t.retest) { return un ? null : ag === 0 ? 'pass' : 'fail'; }   // a retest: passed or not passed
        return un ? null : ag === 0 ? 'pass' : ag === 1 ? 'partial' : 'fail';
    }
    /* what the examiner has marked and written, kept in this tab until it is saved (a refused or interrupted save, a reload) */
    function draftKey() { return 'toaviate_exm_res_' + id; }
    function draftOf(sec) {
        var o = null;
        try { o = JSON.parse(sessionStorage.getItem(draftKey()) || 'null'); } catch (e) { o = null; }
        if (!o || !o.sec || !(+o.at > Date.now() - 3 * 86400000)) { return null; }
        var s = angular.copy(sec);
        Object.keys(s).forEach(function (n) { if (s[n] !== 'prev' && ['pass', 'again', 'na', ''].indexOf(o.sec[n]) > -1 && o.sec[n] !== undefined) { s[n] = o.sec[n]; } });
        return { r: RESW[o.r] ? o.r : null, picked: !!(o.picked && RESW[o.r]), sec: s, report: String(o.report || ''), work: String(o.work || ''), err: {} };
    }
    function draftSave() {
        var R = vm.R;
        if (!R || vm.mode !== 'enter') { return; }
        try { sessionStorage.setItem(draftKey(), JSON.stringify({ r: R.r, picked: R.picked, sec: R.sec, report: R.report, work: R.work, at: Date.now() })); } catch (e) { /* storage off */ }
    }
    function draftDrop() { try { sessionStorage.removeItem(draftKey()); } catch (e) { /* storage off */ } }
    function resWords() {
        var R = vm.R, K = vm.K, sf = vm.sf, needWork = R.r === 'partial' || R.r === 'fail', sug = derived(), miss = [];
        vm.needWork = needWork;
        draftSave();
        vm.sug = sug ? 'From the sections: ' + RESW[sug][1].toLowerCase() + (vm.t.retest ? (sug === 'fail' ? ', a section to fly again (a retest is passed or not passed).' : '.')
            : (sug === 'partial' ? ', one section to fly again' : sug === 'fail' ? ', more than one section to fly again' : '') + ' (to check against the CAA’s rule).') : '';
        vm.chose = R.r && sug && R.r !== sug ? 'You chose ' + RESW[R.r][1].toLowerCase() + '.' : '';
        if (!R.r) { miss.push(['exm-f-r', 'Choose the result']); }
        var un = Object.keys(R.sec).filter(function (n) { return !R.sec[n]; });
        if (un.length) { miss.push(['exm-f-s' + un[0], 'Mark every section']); }
        if (String(R.report || '').trim().length < 10) { miss.push(['exm-f-report', 'Write your report']); }
        if (needWork && String(R.work || '').trim().length < 10) { miss.push(['exm-f-work', 'Say what to work on']); }
        vm.miss = miss;
        vm.ctaSub = vm.soon ? 'You can save it from ' + vm.t.from + ' today' : R.r ? RESW[R.r][1] + (R.r === 'pass' ? ': the course is marked complete' + (vm.prepared ? ', then the ' + (K.code || 'form') : '') : vm.prepared && K.fail_form ? ': then the failure report' : vm.prepared ? ': then the ' + K.code : '') : 'Choose the result first';
        vm.finSub = sf + ' and ' + (vm.insMe ? 'you, as their instructor,' : vm.insn) + ' see it at once' + (R.r === 'pass' ? ', and ' + sf + '’s ' + (vm.t.short || '') + ' course is marked complete' : '') + '. Nobody is e-mailed until the form is signed.';
        vm.rsecs = (K.sections || []).map(function (s) {
            var v = R.sec[s.key];
            var na0 = v === 'prev' && !!vm.prevNa[s.key], me = s.key === K.multi_engine_section && !vm.t.multi_engine;
            /* retake: a section flown again at a retest is passed or to fly again (the server refuses "not taken" for it) */
            return { k: s.key, t: s.title, v: v, lock: v === 'prev', na0: na0, retake: !!vm.t.retest && v !== 'prev', err: R.err['s' + s.key] || '',
                hint: na0 ? (me ? 'Section ' + s.key + ' is for a multi-engine aircraft: not taken in a ' + (vm.model || 'single-engine aircraft') + '.' : 'Not taken on ' + C.fDay(vm.carry && vm.carry.date).slice(4) + ': not flown again')
                    : v === 'prev' ? 'Passed on ' + C.fDay(vm.carry && vm.carry.date).slice(4) + (vm.carry && vm.carry.examiner ? ' with ' + vm.carry.examiner : '') + ': not flown again'
                    : me ? 'Section ' + s.key + ' is for a multi-engine aircraft: not taken in a ' + (vm.model || 'single-engine aircraft') + '.'
                    : vm.t.retest ? 'Retaken today' : '' };
        });
    }
    vm.res = function (k) { var R = vm.R; R.r = R.r === k && R.picked ? null : k; R.picked = !!R.r; delete R.err.r; resWords(); };
    vm.sec = function (n, v) { var R = vm.R; R.sec[n] = R.sec[n] === v ? '' : v; delete R.err['s' + n]; if (!R.picked) { R.r = derived(); } delete R.err.r; resWords(); };
    vm.typed = function (k) { if (vm.R.err[k]) { delete vm.R.err[k]; } resWords(); };
    vm.jump = function (elId) { $timeout(function () { var el = document.getElementById(elId); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); var f = el.querySelector('textarea, button'); if (f && f.focus) { f.focus({ preventScroll: true }); } } }, 30, false); };
    function toErr() { $timeout(function () { var el = document.querySelector('.ta-page .ta-field--error, .ta-page .exm-sec--err, .ta-dlg .ta-field--error'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center', behavior: 'smooth' });
        /* the keyboard follows (29 Nov 2026, usability: it stayed on Save): the first control of the first wrong field takes the focus, a
           text field only where there is no touch keyboard to raise */
        var f = el.querySelector('button, textarea, input:not([type="hidden"])'), coarse = false;
        try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) { coarse = false; }
        if (f && f.focus && !(coarse && /^(TEXTAREA|INPUT)$/.test(f.tagName) && f.type !== 'checkbox')) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } } } }, 40, false); }
    vm.save = function () {
        var R = vm.R, sf = vm.sf, e = {}, keys = Object.keys(R.sec);
        keys.forEach(function (n) { if (!R.sec[n]) { e['s' + n] = 'Passed, to fly again, or not taken?'; } });
        var again = keys.some(function (n) { return R.sec[n] === 'again'; });
        if (!R.r) { e.r = 'Choose the result'; }
        else if (R.r === 'pass' && again) { e.r = 'A pass needs every section passed or not taken: one is marked “to fly again”'; }
        else if (R.r !== 'pass' && vm.hasSecs && !again && !Object.keys(e).length) { e.r = 'Mark the section or sections to fly again'; }
        if (String(R.report || '').trim().length < 10) { e.report = 'Write a few words: ' + sf + ' and their instructor read it'; }
        if ((R.r === 'partial' || R.r === 'fail') && String(R.work || '').trim().length < 10) { e.work = 'Say what to work on before the retest'; }
        R.err = e; resWords();
        if (Object.keys(e).length) { toErr(); ToastService.warning('One thing first: see what is marked in red', ''); return; }
        var sections = {};
        keys.forEach(function (n) { if (R.sec[n] !== 'prev') { sections[n] = API_SEC[R.sec[n]]; } });
        var body = { result: API_RES[R.r], sections: sections, report: String(R.report).trim(), work_on: String(R.work || '').trim() };
        var steps = ['Saving the result', 'Showing it to ' + sf + (vm.insMe ? '' : ' and ' + vm.insn)].concat(R.r === 'pass' ? ['Marking ' + sf + '’s ' + (vm.t.short || '') + ' course complete'] : []), was = R.r;
        fly(steps, function () { return D.result(id, body); }).then(function (r) {
            if (!r || r.success === false) {
                ToastService.handledInline();
                var code = r && r.error, field = r && (r.field || (r.data && r.data.field));
                if (code === 'VALIDATION_ERROR' && field) { R.err[field === 'work_on' ? 'work' : field === 'result' ? 'r' : field === 'sections' ? 'r' : field] = r.message; resWords(); toErr(); return; }
                if (code === 'PASS_WITH_AGAIN') { R.err.r = r.message || 'A pass needs every section passed or not taken: one is marked “to fly again”'; resWords(); toErr(); return; }
                ToastService.error('Not saved', (r && r.message) || 'The result could not be saved. Please try again.');
                if (code === 'TOO_EARLY') { R.keep = true; }   // read again (a book-out opens it) with what was typed kept
                if (code === 'TOO_EARLY' || code === 'TOO_LATE' || code === 'CANCELLED' || code === 'FORM_SIGNED') { load(true); }
                return;
            }
            vm.R = null; vm.justSaved = true; draftDrop();
            load(true).then(function () {
                if ($window.scrollTo) { $window.scrollTo(0, 0); }
                ToastService.success(RESW[was][1] + ' saved' + (was === 'pass' ? ': ' + sf + '’s course is complete.' + (vm.prepared ? ' Prepare the ' + (vm.K.code || 'form') + ' next' : '') : ''), '', { confetti: false });
                $timeout(function () { vm.justSaved = false; }, 1200);
            });
        });
    };
    vm.change = function () {
        var wasPass = vm.t.result === 'pass', hadForm = !!vm.t.form;
        // the marks as saved, so the examiner changes them rather than starting again (examiner.html: "Change it, then save it again")
        var keep = { r: UI_RES[vm.t.result] || null, sec: angular.copy(vm.R ? vm.R.sec : {}), report: vm.t.report || '', work: vm.t.work_on || '' };
        D.reopen(id).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not changed', (r && r.message) || 'The result could not be opened again.'); if (r && r.error === 'FORM_SIGNED') { load(true); } return; }
            vm.R = null;
            load(true).then(function () {
                if (vm.R) {
                    Object.keys(keep.sec).forEach(function (n) { if (vm.R.sec[n] !== 'prev' && keep.sec[n]) { vm.R.sec[n] = keep.sec[n]; } });
                    vm.R.r = keep.r; vm.R.picked = !!keep.r; vm.R.report = keep.report; vm.R.work = keep.work; vm.R.keep = true; resWords();
                }
                ToastService.success((hadForm ? 'Change it, then save it again: the form is prepared again from it' : 'Change it, then save it again') + (wasPass ? '. The course is marked complete again only on a pass' : ''), '', { confetti: false });
            });
        });
    };
    /* a kind ToAviate prepares no form for (LAPL(A), NPPL(A)): the examiner attaches the signed one */
    vm.attach = function (files) {
        var f = files && files[0];
        if (!f || vm.attaching) { return; }
        vm.attaching = true;
        D.attach(id, f).then(function (r) {
            vm.attaching = false;
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not attached', (r && r.message) || 'The file could not be attached. Please try again.'); return; }
            ToastService.success('The signed form is attached', '', { confetti: false });
            load(true);
        });
    };
    function prepWords() { return vm.blanks && vm.blanks.length ? 'Prepared: ' + D.plural(vm.blanks.length, 'box', 'boxes') + ' still empty, the rest is filled in' : 'Prepared: everything filled in except your signature'; }
    vm.prepare = function () {
        var sf = vm.sf;
        fly(['Reading ' + sf + '’s profile and the booking', 'Adding the times from the book-in', 'Filling in the ' + vm.code], function () { return D.prepare(id); }).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not prepared', (r && r.message) || 'The form could not be prepared. Please try again.'); return; }
            if (vm.page === 'form') { load(true).then(function () { ToastService.success(prepWords(), '', { confetti: false }); }); return; }
            $state.go('dashboard.v2.skill_test_form', { id: id }).then(function () { ToastService.success('Prepared: read it through, then sign it', '', { confetti: false }); });
        });
    };

    // ═══════════ PAGE 6 — the CAA form ═══════════
    function loadForm() {
        var t = vm.t;
        vm.fst = 'none';
        if (t.state !== 'result') { vm.fst = 'noresult'; return $q.when(); }
        if (!vm.prepared) { vm.fst = 'noform'; return $q.when(); }
        if (vm.paper) { vm.fst = 'paper'; return $q.when(); }   // done on paper: nothing to prepare (29 Nov 2026, polish carry-over)
        if (vm.V.closed) { closedForm(); return $q.when(); }   // a closed record: the form they signed, as it prints (never "Not prepared yet")
        if (!t.form) {
            if (vm.V.ex && !vm.autoPrep) { vm.autoPrep = true; vm.prepare(); }
            vm.fst = 'notprep';
            return $q.when();
        }
        vm.fst = 'loading';
        return F.page(t.form.id).then(function (P) {
            if (left) { return; }
            if (!P || P.success === false) { ToastService.handledInline(); vm.fst = 'error'; vm.ferr = (P && P.message) || ''; return; }
            buildForm(P);
        });
    }
    function buildForm(P) {
        var f = P.form || {}, V = vm.V, sf = vm.sf, pass = vm.t.result === 'pass';
        vm.P = P; vm.f = f;
        var box = function (r) { return (f.signatures || []).filter(function (b) { return b.role === r; })[0] || null; };
        var bx = box('examiner'), ba = box('applicant'), bh = box('hot');
        var exSigned = bx && bx.status === 'signed', appSigned = ba && ba.status === 'signed', hotSigned = bh && bh.status === 'signed';
        vm.fs = f.status === 'completed' ? 'done' : !exSigned ? 'prepared' : pass && !appSigned ? 'signed_ex' : pass && !hotSigned ? 'signed_app' : 'done';
        vm.edit = V.ex && f.status === 'draft';
        vm.secs = F.readSections({ form_data: f.form_data, sources: f.sources, boxes: f.boxes, form_type: f.type.form_type, locked: f.status !== 'draft', isSubject: V.student, initiator: vm.exn, mine: !!V.ex, subjectFirst: sf, meId: V.me });   // mine (29 Nov 2026, polish): the examiner reads "You are still filling the form in", not their own name
        vm.mx = F.matrix(f.type);
        if (vm.mx && !vm.edit && !(f.form_data && f.form_data.sections)) { vm.mx = null; }
        vm.mxChip = F.srcChip((f.sources || {}).sections || (f.sources || {}).result, sf, V.me);
        vm.hotName = (bh && bh.signer && bh.signer.name) || (f.hot && f.hot.name) || 'the Head of Training';
        vm.boxes = { ex: bx, app: ba, hot: bh };
        /* who gets the finished PDF, in the reader's words: "you" first, never the reader's own name (29 Nov 2026, polish fix "shared") */
        // …and the club's Head of Training reading it before their box names anyone (final fix 3, 29 Nov 2026: they read "You, the
        // Head of Training" on "Who can see it afterwards", not their own name)
        var hotMe = !!(bh && bh.signer && +bh.signer.user_id > 0 ? +bh.signer.user_id === +V.me : (f.hot && +f.hot.user_id > 0 && +f.hot.user_id === +V.me));
        vm.pdfTo = function (withHot) {
            var me = [], them = [];
            (V.student ? me : them).push(sf);
            if (withHot) { (hotMe ? me : them).push(vm.hotName); }
            (V.ex ? me : them).push(vm.exn);
            return D.list((me.length ? ['you'] : []).concat(them));
        };
        vm.signer = vm.fs === 'prepared' && V.ex ? 'examiner' : ba && ba.can_sign && vm.fs === 'signed_ex' ? 'applicant' : bh && bh.can_sign && vm.fs === 'signed_app' ? 'hot' : null;
        var exW = exSigned ? (bx.on_paper || bx.paper_file_id ? 'Signed on paper' : 'Signed ' + C.fTime(bx.signed_at)) : 'Signs first';
        var w;
        /* the boxes that print blank, named (Fable 5.2 end to end, 29 Nov 2026: "Everything is filled in" stood above five of them) */
        /* the empty boxes by what happens to them (the box facts of CaaFormsV2::boxes_out): still filling in from the book-in or
           the profile while the form is unsigned, or printing blank */
        vm.blanks = []; var bk = [], pf = [], bl = [], bxs = f.boxes || {};
        (vm.secs || []).forEach(function (sx) { (sx.rows || []).forEach(function (r) { if (!r.miss) { return; } var b = bxs[r.k] || {}; vm.blanks.push(r.l); (b.fills && b.from === 'bookin' ? bk : b.fills && b.from === 'profile' ? pf : bl).push(r.l); }); });
        var few = function (a) { return a.length > 4 ? a.slice(0, 3).join(', ') + ' and ' + (a.length - 3) + ' more' : D.list(a); };
        var fills = function (a, from) { return few(a) + (a.length === 1 ? ' fills' : ' fill') + ' in from ' + from + '. '; };
        vm.blankW = (bk.length ? fills(bk, sf + '’s book-in once ' + sf + ' has booked in') : '') + (pf.length ? fills(pf, sf + '’s profile once it is added there') : '')
            + (bl.length ? 'Empty, so ' + (bl.length === 1 ? 'it prints' : 'they print') + ' blank: ' + few(bl) + '. ' : '');
        /* the sign sheet: what signing now leaves blank (a signed form is not filled in again) */
        vm.signBlank = vm.blanks.length ? (bk.length + pf.length ? few(bk.concat(pf)) + (bk.length + pf.length === 1 ? ' is' : ' are') + ' not in yet: signed now, ' + (bk.length + pf.length === 1 ? 'it prints' : 'they print') + ' blank. ' : '')
            + (bl.length ? (bl.length === 1 ? '1 box prints' : bl.length + ' boxes print') + ' blank: ' + few(bl) + '. ' : '') + 'You can still sign it.' : '';
        if (vm.fs === 'prepared') { w = V.ex ? { tone: 'warn', word: 'Ready for your signature', ic: 'fa-pen-nib', head: vm.blanks.length ? 'Filled in, except ' + D.plural(vm.blanks.length, 'box', 'boxes') + ' and your signature' : 'Everything is filled in except your signature',
                next: vm.blankW + 'Check the lines below: each one says where it came from. Then sign it here, print it, or e-mail it to yourself.' } : { tone: 'info', word: 'Waiting for ' + vm.exf, ic: 'fa-hourglass-half', head: 'Prepared: waiting for ' + vm.exn + ' to sign', next: pass ? 'Then ' + sf + ' signs the applicant’s declaration, and ' + vm.hotName + ' completes section 3.' : 'Only the examiner signs it.' }; }
        else if (vm.fs === 'signed_ex') { w = vm.signer === 'applicant' ? { tone: 'warn', word: 'Needs your signature', ic: 'fa-pen-nib', head: 'Your declaration as the applicant', next: 'Read it through: if a detail about you is wrong, don’t sign, tell ' + vm.insn + '. Then ' + vm.hotName + ' completes section 3.' } : { tone: 'info', word: 'Waiting for ' + sf, ic: 'fa-hourglass-half', head: (V.ex ? 'Signed by you' : 'Signed by ' + vm.exn) + ': now ' + sf + ' signs', next: 'Then ' + vm.hotName + ' completes section 3 for the training organisation and countersigns. The finished PDF goes to ' + vm.pdfTo(true) + '.' }; }
        else if (vm.fs === 'signed_app') { w = vm.signer === 'hot' ? { tone: 'warn', word: 'Needs your signature', ic: 'fa-stamp', head: 'Complete section 3 and countersign', next: 'As Head of Training, for ' + (vm.club.name || 'the club') + '. Yours is the last signature.' } : { tone: 'info', word: 'With the Head of Training', ic: 'fa-user-tie', head: 'Waiting for ' + vm.hotName + ' to complete section 3', next: 'Then the form is complete and the PDF goes out by e-mail.' }; }
        else { w = pass ? { tone: 'good', word: 'Completed', ic: 'fa-check-double', head: 'Every signature is in', next: 'The PDF went to ' + vm.pdfTo(true) + '.' + (vm.pinned ? ' You can read it here while you can sign in.' : ' It lives on the CAA form page, with its history.') } : { tone: 'good', word: 'Signed', ic: 'fa-check', head: 'The failure report is signed', next: (V.student ? 'You' : sf) + ' and ' + (vm.insMe ? 'you' : D.first(vm.insn)) + ' see it now; the PDF was e-mailed to ' + vm.pdfTo(false) + '.' }; }
        vm.fw = w;
        var exB = vm.t.examiner || {};
        vm.ftrack = [{ av: exB.kind === 'member' && exB.initials ? { code: exB.initials, colour: exB.colour || StuV2Data.avColour(exB.user_id) } : null, ic: 'fa-user-tie', n: vm.exn + (V.ex ? ' (you)' : ''), r: 'Examiner', l: exW, s: exSigned ? 'done' : 'now' }];
        if (pass) {
            vm.ftrack.push({ ic: 'fa-user', n: vm.sn + (V.student ? ' (you)' : ''), r: 'Applicant', l: appSigned ? 'Signed ' + C.fTime(ba.signed_at) : exSigned ? 'Signs now' : 'Then', s: appSigned ? 'done' : exSigned ? 'now' : 'wait' });
            vm.ftrack.push({ ic: 'fa-stamp', n: vm.hotName + (vm.signer === 'hot' ? ' (you)' : ''), r: 'Head of Training · section 3', l: hotSigned ? 'Signed ' + C.fTime(bh.signed_at) : appSigned ? 'Signs now' : 'Last', s: hotSigned ? 'done' : appSigned ? 'now' : 'wait' });
        }
        vm.ftrack.push({ ic: 'fa-flag-checkered', n: 'Complete', r: 'The PDF', l: vm.fs === 'done' ? 'E-mailed' : 'E-mailed then', s: vm.fs === 'done' ? 'done' : 'wait', end: true });
        vm.pages = f.type && +f.type.pages > 0 ? D.plural(+f.type.pages, 'page') : '';
        vm.noNumber = V.ex && vm.fs === 'prepared' && !(exB.number || (bx && bx.signer && bx.signer.number));
        /* "5 · The examiner" as drawn (examiner.html page 6; fable uniformity 29 Nov 2026): the name, the number (typed in its row when
           ToAviate has none), the signature and date; numbered after the form's own sections */
        vm.exSec = { t: ((vm.secs || []).length + 1) + ' · The examiner', signed: !!exSigned, name: vm.exn,
            number: exB.number || (bx && bx.signer && bx.signer.number) || '',
            src: V.ex ? 'Your examiner details' : vm.exf + '’s examiner details', typedSrc: V.ex ? 'Typed by you' : 'Typed by ' + vm.exf,
            sig: exSigned ? (bx.on_paper || bx.paper_file_id ? 'Signed on paper, the scan attached' : 'Signed ' + (bx.signed_at ? C.fDay(String(bx.signed_at).slice(0, 10)) + ' at ' + C.fTime(bx.signed_at) : '')) : '',
            when: 'When ' + (V.ex ? 'you sign' : vm.exf + ' signs') };
        /* "Who can see it afterwards": the owner, 29 Nov 2026, word for word, "the student in question + any club staff + the
           examiner themselves" (CaaForms::can_view on the server), in the reader's own words ("You" for the reader) */
        var clubN = esc(vm.club.name || 'the club');
        vm.see = [['fa-user-graduate', (V.student ? '<b>You</b>, in My Account → Training → CAA forms' + (pass ? ', where you sign the applicant’s declaration.' : '.')
                : '<b>' + esc(vm.sn) + '</b>, the student, in My Account → Training → CAA forms' + (pass ? ', where they sign the applicant’s declaration.' : '.'))],
            ['fa-chalkboard-teacher', (vm.insMe ? '<b>You</b> and every other instructor of ' + clubN : '<b>' + esc(vm.insn) + '</b> and every other instructor of ' + clubN) + ', on the Instructor Dashboard’s CAA forms page.']];
        if (pass) { vm.see.push(['fa-stamp', (vm.signer === 'hot' || hotMe ? '<b>You</b>, the Head of Training, who complete section 3 for ' + clubN + ' and countersign.' : '<b>' + esc(vm.hotName) + '</b>, the Head of Training, who completes section 3 for ' + clubN + ' and countersigns.')]); }
        vm.see.push(['fa-user-shield', 'Any staff of ' + clubN + ': its super admins, admins, Ops staff and Accounting staff.']);
        vm.see.push(['fa-user-tie', V.ex ? '<b>You</b>, the examiner' + (vm.V.visiting ? ', under Earlier on your skill tests while you can sign in (2 weeks after your last test and its paperwork); the finished PDF is e-mailed to you.' : ', under Skill tests.')
            : '<b>' + esc(vm.exn) + '</b>, the examiner' + (vm.V.visiting ? ', under Earlier on their skill tests while they can sign in (2 weeks after their last test and its paperwork); the finished PDF is e-mailed to them.' : ', under Skill tests.')]);
        vm.see.push(['fa-lock', 'Nobody else: not other members, and no one outside ' + clubN + '.']);
        vm.fst = 'ready';
    }
    /* the form page of a closed record (role 'closed'; Fable 5.2, 29 Nov 2026): the CAA form's own read is the club's again (the
       server refuses it), so the page shows the form they signed as it prints, through the test's doc route — the same PDF the list's
       Earlier row and the e-mail carry — in the form page's own "finished PDF" card (cff-doc) */
    function closedForm() {
        var m = vm.myForm, t = vm.t, w = t.window || {}, rc = vm.d.record_closed || {}, on = rc.closed_on || w.closes_on;
        vm.fst = 'closed';
        var done = !!(m && m.status === 'completed'), pass = t.result === 'pass', shut = vm.sf + '’s record closed' + (on ? ' on ' + C.fDay(on) : '') + ', 2 weeks after the test and its paperwork.';
        /* the ready page's words for the same form (buildForm): "Completed" / "Signed", else still waiting for a signature */
        vm.fc = { on: on ? C.fDay(on) : '', shut: shut, tone: done ? 'good' : 'info', ic: done ? (pass ? 'fa-check-double' : 'fa-check') : 'fa-hourglass-half',
            word: done ? (pass ? 'Completed' : 'Signed') : 'Signed by you',
            next: m ? (done ? 'Every signature is on it' + (m.completed_at ? ', since ' + C.fDay(String(m.completed_at).slice(0, 10)) : '') + '. ' : 'Not every signature is on it yet. ')
                + shut + ' The form you signed stays open to you here while you can sign in' + (done ? '; the finished PDF was also e-mailed to you.' : '.') : '' };
    }
    function mineDoc() {
        var m = vm.myForm, t = vm.t;
        return m ? { ref: 'caa-' + m.id, t: m.code + ' · ' + (t.result === 'pass' ? (t.short || '') + ' skill test report' : 'failure of test'), s: vm.sn + ' · ' + t.title + ', ' + C.fDay(t.date) } : null;
    }
    vm.openMine = function () { var x = mineDoc(); if (x) { vm.openDoc('caa', x); } };
    vm.saveMine = function () {
        var x = mineDoc();
        if (!x) { return; }
        /* the ready page's Download name: "SRG2129, {student}" */
        D.saveDoc(D.docRoute(id), x.ref, pdfName()).then(function (r) { if (!r.success) { ToastService.error('Not downloaded', 'The form could not be fetched. Please try again.'); } });
    };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    vm.cellOf = function (cid) { var s = vm.f && vm.f.form_data && vm.f.form_data.sections; return (s && s[cid]) || ''; };
    vm.cellWords = function (cid) { var v = vm.cellOf(cid); return v === 'pass' ? 'pass' : v === 'fail' ? 'fail' : v === 'na' ? 'not applicable' : 'not marked'; };
    vm.resOf = function (key) { return F.RES[vm.cellOf(key)] || F.RES['']; };
    vm.allPassed = function () { return F.allPassed(vm.mx, vm.cellOf); };
    /* the examiner taps an item while the form is prepared: pass → fail → not applicable → blank, saved a moment later */
    vm.cell = function (cid) {
        if (!vm.edit) { return; }
        var fd = vm.f.form_data || (vm.f.form_data = {}), sx = fd.sections || (fd.sections = {}), o = ['', 'pass', 'fail', 'na'], n = o[(o.indexOf(sx[cid] || '') + 1) % 4];
        if (n) { sx[cid] = n; } else { delete sx[cid]; }
        itemsQ[cid] = n;
        if (itemTimer) { $timeout.cancel(itemTimer); }
        itemTimer = $timeout(saveItems, 600);
    };
    function saveItems() {
        var q = itemsQ; itemsQ = {}; itemTimer = null;
        D.items(id, q).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not saved', (r && r.message) || 'The items could not be saved. Please try again.'); load(true); }
        });
    }
    vm.noDraft = ''; vm.noErr = null;
    vm.noSave = function () {
        var v = String(vm.noDraft || '').trim();
        if (v.length < 3) { vm.noErr = 'Type your examiner number, as on your certificate'; return; }
        D.number(id, v).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); vm.noErr = (r && r.message) || 'Not saved. Please try again.'; return; }
            vm.noErr = null; vm.typedNo = v; vm.noNumber = false;
            if (vm.t.examiner) { vm.t.examiner.number = r.number || v; }
            ToastService.success('On the form, and remembered for your next one', '', { confetti: false });
        });
    };

    /* ── signing (the examiner on this page's endpoint; the applicant and the Head of Training on the CAA form's own) ── */
    vm.openSign = function (role) {
        var u = C.me(), ex = vm.t.examiner || {}, box = role === 'examiner' ? vm.boxes.ex : role === 'applicant' ? vm.boxes.app : vm.boxes.hot;
        var no = role === 'examiner' ? (vm.typedNo || ex.number || '') : '';
        vm.sg = { role: role, name: ((u.first_name || '') + ' ' + (u.last_name || '')).trim(), num: no,
            numFrom: role === 'examiner' && no ? (vm.typedNo ? 'Typed by you on this form' : vm.V.visiting ? 'From your examiner details' : 'From your examiner details (Manage Club → Instructors)') : '',
            decl: false, saved: false, stamp: null, stampLoad: role !== 'applicant', keep: false, sig: '', err: {}, refused: null, blank: vm.signBlank || '',
            declText: (box && box.declaration) || (role === 'hot' ? 'I confirm that the applicant completed the course of training at this training organisation and was recommended for this test.' : 'I hold a valid UK examiner certificate appropriate to this test and have complied with Part-FCL and the applicable UK CAA procedures.'),
            title: role === 'examiner' ? 'Sign as the examiner' : role === 'hot' ? 'Complete section 3 and countersign' : 'Sign your declaration',
            after: role === 'examiner' ? (vm.t.result === 'pass' ? 'Then ' + vm.sf + ' signs the applicant’s declaration, and ' + vm.hotName + ' completes section 3.' : 'Yours is the only signature: the PDF then goes by e-mail to ' + vm.sf + ' and to you.') : role === 'applicant' ? 'Then ' + vm.hotName + ' completes section 3 and countersigns.' : 'Yours is the last signature: the form is then complete.' };
        /* the Head of Training's number: "From your instructor details" (and the pre-filled tint) only once it is filled from them
           below (29 Nov 2026, polish: both showed on an empty box); empty, the hint says where it goes (_answers.html) */
        vm.dlg = 'sign';
        if (role !== 'applicant') {
            F.mySignature().then(function (r) {
                if (!vm.sg || vm.sg.role !== role) { return; }
                vm.sg.stampLoad = false;
                if (r && r.exists && r.signature && r.signature.signature_image) {
                    vm.sg.stamp = r.signature;
                    // a visiting examiner's kept signature is OFFERED with the pad still there (off by default); an instructor's is on
                    vm.sg.saved = !(role === 'examiner' && vm.V.visiting);
                    vm.sg.keptSince = r.signature.updated_at ? C.fDay(r.signature.updated_at) : '';
                    if (role === 'hot' && r.signature.instructor_number && !vm.sg.num) { vm.sg.num = r.signature.instructor_number; vm.sg.numFrom = 'From your instructor details'; }
                }
            });
        }
    };
    vm.signWho = function () { var G = vm.sg; return G ? (G.name || '') + ' · ' + (G.role === 'examiner' ? 'Examiner' : G.role === 'hot' ? 'Head of Training' : 'Applicant') + ' · ' + C.fDayLong(vm.today) : ''; };
    vm.signGo = function () {
        var G = vm.sg, e = {}, useSaved = !!(G.stamp && G.saved);
        if (G.role !== 'applicant' && !G.decl) { e.decl = 'Tick the declaration to confirm it applies to you'; }
        if (G.role !== 'applicant' && !String(G.name || '').trim()) { e.name = 'Type your full name as it should appear on the form'; }
        if (G.role === 'examiner' && String(G.num || '').trim().length < 3) { e.num = 'Your examiner number goes on the form: it is remembered for next time'; }
        if (!useSaved && !G.sig) { e.sig = 'Draw your signature in the box'; }
        G.err = e; G.refused = null;
        if (Object.keys(e).length) { toErr(); return; }
        var last = G.role === 'hot' || (G.role === 'examiner' && vm.t.result !== 'pass');
        var call;
        if (G.role === 'examiner') {
            var b = { declaration_accepted: true, name: String(G.name).trim(), number: String(G.num).trim(), keep_signature: !!(G.keep && !useSaved) };
            if (useSaved) { b.use_saved_signature = true; } else { b.signature_image = G.sig; }
            call = function () { return D.sign(id, b); };
        } else {
            var cb = { role: G.role, name: String(G.name || '').trim() || undefined };
            if (G.role === 'hot') { cb.declaration_accepted = true; cb.number = String(G.num || '').trim() || null; }
            if (useSaved) { cb.use_saved_signature = true; } else { cb.signature_image = G.sig; }
            call = function () { return F.sign(vm.f.id, cb); };
        }
        var kept = !!(G.role === 'examiner' && G.keep && !useSaved), role = G.role;
        vm.dlg = null;
        fly(['Saving your signature', 'Putting it on the form', last ? 'Completing the form' : 'Telling who signs next'], call).then(function (r) {
            if (!r || r.success === false) {
                ToastService.handledInline();
                var field = r && (r.field || (r.data && r.data.field)), map = { signature: 'sig', declaration: 'decl', name: 'name', number: 'num' };
                vm.sg = G; vm.dlg = 'sign';
                if (field && map[field]) { G.err[map[field]] = r.message; } else { G.refused = (r && r.message) || 'Your signature was not saved. Please try again.'; }
                return;
            }
            load(true).then(function () {
                var pass = vm.t.result === 'pass', done = vm.fs === 'done';
                vm.signedInfo = { title: done ? 'Signed: the form is complete' : 'Signed', p: vm.V.student ? 'Your signature is on your ' + vm.code + '.' : 'Your signature is on the ' + vm.code + ' for ' + vm.sn + '.',
                    next: (role === 'examiner' && pass ? vm.sf + ' is e-mailed to sign the applicant’s declaration in My Account. Then ' + vm.hotName + ' completes section 3. You don’t need to do anything else.'
                        : role === 'applicant' ? vm.hotName + ', the Head of Training, is e-mailed to complete section 3. Nothing else for you to do.'
                        : role === 'examiner' ? 'Yours was the only signature, so it is done. The PDF goes by e-mail to ' + vm.sf + ' and to you.'
                        : 'Every signature is in. The PDF goes by e-mail to ' + vm.pdfTo(true) + (vm.pinned ? '; you can read it here while you can sign in.' : '; it is also on the CAA form page.')) + (kept ? ' Your signature is kept with your account for your next form.' : '') };
                vm.dlg = 'signed';
                if ($window.scrollTo) { $window.scrollTo(0, 0); }
            });
        });
    };
    vm.caaPage = function () { vm.close(); $state.go('dashboard.v2.caa_form', { id: vm.f.id }); };
    vm.openPrint = function () { vm.dlg = 'print'; };
    vm.openMail = function () { vm.mailTo = C.me().email || 'your address'; vm.dlg = 'mail'; };
    vm.mailGo = function () {
        vm.dlg = null;
        D.mail(id).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not e-mailed', (r && r.message) || 'The PDF could not be e-mailed. Please try again.'); return; }
            ToastService.success('E-mailed to ' + (r.sent_to || vm.mailTo) + ': the PDF, not signed yet', '', { confetti: false });
        });
    };
    vm.paper = function (files) {
        var f = files && files[0];
        if (!f || vm.paperBusy) { return; }
        vm.paperBusy = true;
        D.paper(id, f).then(function (r) {
            vm.paperBusy = false;
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not attached', (r && r.message) || 'The signed copy could not be attached. Please try again.'); return; }
            vm.dlg = null;
            ToastService.success('The signed copy is attached to the form', '', { confetti: false });
            load(true);
        });
    };
    /* the PDF as it prints (the CAA form's own renderer, "DRAFT" across it until every signature is in) */
    function pdfName() { return (vm.code || 'CAA form') + ', ' + vm.sn; }
    vm.readPdf = function () {
        if (vm.pdfBusy || !vm.f) { return; }
        var phone = $window.matchMedia && $window.matchMedia('(max-width: 768px)').matches;
        vm.pdfBusy = true;
        if (phone && vm.f.pdf && vm.f.pdf.pages_available) {
            F.pages(vm.f.id).then(function (r) {
                vm.pdfBusy = false;
                if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('No PDF', (r && r.message) || 'The PDF could not be made. Please try again.'); return; }
                var pg = r.pages || [];
                TaDocFull.open({ count: pg.length, actions: false, at: function (i) { return { url: pg[i] && pg[i].image, kind: 'image', title: pdfName(), sub: 'Page ' + (i + 1) + ' of ' + pg.length }; } });
            });
            return;
        }
        /* a phone with no page images: the browser's own reader in a new tab (opened now, filled when the PDF arrives), as the CAA
           form page does — a phone draws no PDF inside a frame */
        var tab = null;
        if (phone) { try { tab = $window.open('', '_blank'); } catch (e) { tab = null; } }
        F.pdf(vm.f.id, 'preview', pdfName() + '.pdf').then(function (r) {
            vm.pdfBusy = false;
            if (!r || r.success === false) { if (tab) { tab.close(); } ToastService.handledInline(); ToastService.error('No PDF', (r && r.message) || 'The PDF could not be made. Please try again.'); return; }
            var url = URL.createObjectURL(r.blob); urls.push(url);
            if (phone) { if (tab) { tab.location.href = url; } else { F.saveBlob(r.blob, r.filename || pdfName() + '.pdf'); } return; }
            /* no frameUrl: the lightbox trusts the url itself ($sce.trustAsResourceUrl); a plain blob: string there was refused
               ($sce:insecurl) and the sheet stayed white (Fable 5.2 end to end, 29 Nov 2026) */
            TaDocFull.open({ count: 1, at: function () { return { url: url, kind: 'pdf', title: pdfName(), sub: vm.fs === 'done' ? 'Every signature is on it' : '“DRAFT” is printed across it until every signature is in', name: pdfName() }; } });
        });
    };
    vm.savePdf = function () {
        if (vm.pdfBusy || !vm.f) { return; }
        vm.pdfBusy = true;
        F.pdf(vm.f.id, vm.fs === 'done' ? 'download' : 'preview', pdfName() + '.pdf').then(function (r) {
            vm.pdfBusy = false;
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('No PDF', (r && r.message) || 'The PDF could not be made. Please try again.'); return; }
            F.saveBlob(r.blob, r.filename || pdfName() + '.pdf');
        });
    };

    // ═══════════ the document dialog (the aircraft's papers, the club's documents, a CAA form, a signed file) ═══════════
    vm.openDoc = function (kind, x) {
        var V = vm.V, ac = kind === 'ac';
        vm.doc = { route: D.docRoute(id), file: x.ref, title: x.t, sub: ac ? vm.reg + ' · ' + (x.sub || '') : x.s || x.sub || '', eyebrow: ac ? vm.reg + ' · document' : kind === 'caa' ? 'CAA form · read only' : (vm.club.name || 'The club') + ' · document',
            edge: ac && vm.acColour ? vm.acColour : 'var(--ta-faint)', pill: ac ? x.pill : null, expiry: ac ? x.sub : '', visiting: V.visiting && V.ex };
        vm.dlg = 'doc';
    };
    vm.close = function () { if (vm.fly) { return; } vm.dlg = null; vm.doc = null; vm.ans = null; };
    vm.docSave = function () { if (vm.doc) { D.saveDoc(vm.doc.route, vm.doc.file, vm.doc.title).then(function (r) { if (!r.success) { ToastService.error('Not downloaded', 'The document could not be fetched. Please try again.'); } }); } };
    vm.scrim = function (e) { if (e && e.target === e.currentTarget) { vm.close(); } };

    /* the runway while something is saved: steps tick by, the call answers at the end */
    function fly(steps, call) {
        var d = $q.defer(), started = Date.now(), answer = null, answered = false;
        vm.fly = { steps: steps, step: 0 };
        call().then(function (r) { answer = r; answered = true; });
        function tick() {
            if (left) { return; }
            var min = 700 * steps.length;
            if (vm.fly.step < steps.length - 1) { vm.fly.step++; $timeout(tick, 650); return; }
            if (!answered || Date.now() - started < min) { $timeout(tick, 200); return; }
            vm.fly = null; d.resolve(answer);
        }
        $timeout(tick, 650);
        return d.promise;
    }
}


/* ═════ <exm-my-test> — "Your skill test" on My Account › Training (mounted in views/v2/training/syllabus.html): one line per test
   the signed-in student has arranged (or flown in the last two weeks), with a way to its page. Draws nothing otherwise. ═════ */
app.directive('exmMyTest', exmMyTestDirective);
exmMyTestDirective.$inject = ['ExmV2Data'];
function exmMyTestDirective(ExmV2Data) {
    return {
        restrict: 'E',
        scope: {},
        template: '<div class="ta-note ta-note--info" ng-repeat="x in rows track by x.id"><i class="fas fa-clipboard-check"></i><div><b>Your skill test:</b> {{ x.t }} '
            + '<a class="ta-link" ui-sref="dashboard.v2.skill_test({id: x.id})">See your skill test <i class="fas fa-arrow-right"></i></a></div></div>',
        link: function (scope) {
            var D = ExmV2Data, C = D.C;
            scope.rows = [];
            D.mine({ as: 'student' }).then(function (r) {   // only the student's own tests (review finding 17)
                if (!r || r.success === false || !angular.isArray(r.tests)) { return; }
                var today = r.today || C.today(), since = C.addDays(today, -14);
                scope.rows = r.tests.filter(function (t) { return t.viewer === 'student' && t.state !== 'called_off' && (t.state === 'arranged' || String(t.date) >= since); }).map(function (t) {
                    var p = D.status(t, 'student');
                    return { id: t.id, t: t.title + ', ' + C.fDay(t.date) + ' at ' + t.from + (t.examiner && t.examiner.name ? ', with ' + t.examiner.name : '') + ' · ' + p.words + '.' };
                });
            });
        }
    };
}
