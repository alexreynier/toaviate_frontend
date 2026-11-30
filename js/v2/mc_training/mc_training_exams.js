/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Training › Exam results, and THE SHARED EXAM RESULT DIALOG (package `training_bs`, 20 Nov 2026).
   Design: mockups/manage-club/training-exams.js (examsPage, xRow / xDetail, pricesView, resultDlg).
   Contract: training_bs-be.md "Exam results" (GET …/exams?view=todo|all|log, exam_history, exam_prices, POST / PUT / DELETE
   …/exam_result, POST …/exam_sale/{id}/cancel); the certificate is v1's exam_record_files/* (ExamSalesService).

   ── The shared dialog (FACTS (f): courses, shop and members mount it) ────────────────────────────────────────────────
     MctExamResult.open(opts) → a promise of { saved: true, result } (or { saved: false } when closed). opts:
       { club_id,                                   the club (default McClub.id())
         row,                                       an exam SOLD, as …/exams lists it ({ id = purchase id, student, exam, course,
                                                    invoice, result }); a row with a result opens on "Change the result"
         purchase_id,                               …or only its id (the dialog then says "Exam result" without the exam's name)
         exam_record_id,                            change a result that has no sale behind it (with result: { … } if known)
         user_id, course_id, exam_id?, student?, course?   no sale: "sat elsewhere" (the exam is picked from the course) }
     <mct-exam-result club-id="{{ … }}" purchase-id="{{ … }}" | user-id="{{ … }}" course-id="{{ … }}" [exam-id] [row="x"]
                      [label="Enter a result"] [first="{{ the student's name }}"] [on-saved="vm.reload(result)"]>   a button that opens it
                      (attributes are text).
   The pass is worked out from the exam's pass mark (the server decides; the dialog says it as you type); "The sheet gives no
   percentage" asks Passed / Not passed by hand. Ops staff may use it (server: admin + ops); deleting a result is Admin only.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ MctExamResult — the dialog over the page ═════════════ */
app.factory('MctExamResult', MctExamResult);
MctExamResult.$inject = ['$rootScope', '$compile', '$q', '$timeout', '$http', '$sce', 'McClub', 'McFmt', 'McTrnData', 'ExamSalesService', 'ToastService', 'TaDocFull'];
function MctExamResult($rootScope, $compile, $q, $timeout, $http, $sce, McClub, McFmt, McTrnData, ExamSalesService, ToastService, TaDocFull) {
    var MAX = 20 * 1024 * 1024, OK_TYPES = { 'image/png': 'image', 'image/jpeg': 'image', 'application/pdf': 'pdf' };
    return { open: open, view: viewFile };

    function name(p) { return p ? ((p.first_name || '') + ' ' + (p.last_name || '')).trim() : ''; }
    function open(opts) {
        opts = opts || {};
        var d = $q.defer(), scope = $rootScope.$new(true), row = opts.row || null, res = row && row.result ? row.result : (opts.result || null);
        var club = +(opts.club_id || McClub.id('admin') || McClub.id()) || 0;
        var sold = !!(row ? row.id : opts.purchase_id);
        var R = scope.R = {
            club: club, sold: sold, purchase_id: row ? row.id : (+opts.purchase_id || 0), record_id: res ? +res.exam_record_id : (+opts.exam_record_id || 0),
            edit: !!(res || opts.exam_record_id), student: (row && row.student) || opts.student || null, course: (row && row.course) || opts.course || null,
            exam: (row && row.exam) || null, invoice: row && row.invoice ? row.invoice : null,
            user_id: +(opts.user_id || (row && row.student && row.student.id)) || 0, course_id: +(opts.course_id || (row && row.course && row.course.id)) || 0,
            exam_id: +(opts.exam_id || (row && row.exam && row.exam.id)) || 0,
            on: res && res.date ? res.date : McFmt.today(), score: res && res.score != null ? String(res.score) : '',
            nopct: !!(res && res.score == null && res.pass != null), pass: res && res.pass != null ? !!res.pass : null,
            sitting: res && +res.sitting ? +res.sitting : 1, set: res && res.set_no ? res.set_no : '', examiner: res && res.examiner ? res.examiner : '',
            notes: res && res.notes ? res.notes : '', why: '', where: res && res.where ? res.where : 'here', place: res && res.place ? res.place : '',
            files: [], newFile: null, err: {}, busy: false, step: 0, exams: [], today: McFmt.today()
        };
        scope.dateOpts = { allowPast: true, max: R.today };
        scope.mark = function () { return R.exam && +R.exam.pass_mark ? +R.exam.pass_mark : 75; };
        scope.nm = name;
        scope.scoreN = function () { var s = parseFloat(String(R.score).replace(',', '.')); return String(R.score).trim() !== '' && !isNaN(s) && s >= 0 && s <= 100 ? s : null; };
        scope.verdict = function () { if (R.nopct) { return R.pass; } var s = scope.scoreN(); return s == null ? null : s >= scope.mark(); };
        scope.first = function () { return (R.student && R.student.first_name) || 'the student'; };
        /* the same at the start of a sentence (29 Nov 2026: "… 75%). the student can sit it again") */
        scope.First = function () { var f = scope.first(); return f.charAt(0).toUpperCase() + f.slice(1); };
        scope.setPass = function (v) { R.pass = v; R.err = {}; };
        scope.noPct = function (v) { R.nopct = v; R.err = {}; if (v) { R.score = ''; } };
        scope.sit = function (n) { R.sitting = Math.max(1, R.sitting + n); };
        scope.close = function () { if (R.busy) { return; } finish({ saved: false }); };
        scope.examList = [];
        scope.pickExam = function (v) {
            var e = R.exams.filter(function (x) { return String(x.id) === String(v); })[0];
            R.exam_id = e ? +e.id : 0; R.exam = e ? { id: e.id, title: e.title, pass_mark: +e.pass_mark_percent || 75 } : null; R.err.exam = 0;
        };
        scope.file = function (files) {
            var f = files && files[0]; if (!f) { return; }
            if (!OK_TYPES[f.type]) { R.err.file = 'A PNG, JPG or PDF, please.'; scope.$applyAsync(); return; }
            if (f.size > MAX) { R.err.file = 'That file is over 20 MB.'; scope.$applyAsync(); return; }
            R.newFile = f; R.err.file = ''; scope.$applyAsync();
        };
        scope.dropFile = function () { R.newFile = null; };
        scope.pickFile = function () { var el = document.getElementById('mct-r-file'); if (el) { el.value = ''; el.click(); } };
        scope.viewFile = function (f) { viewFile(f, R.exam ? R.exam.title : 'Certificate'); };
        scope.removeFile = function (f) {
            f.busy = true;
            ExamSalesService.DeleteFile(f.id).then(function (x) {
                f.busy = false;
                if (x && x.success !== false) { R.files = R.files.filter(function (y) { return y !== f; }); ToastService.success('Certificate removed'); }
                else { ToastService.handledInline(); R.err.file = 'The certificate could not be removed: only admins and super admins can.'; }
            });
        };
        scope.save = save;

        /* what the dialog needs before it can show everything */
        if (!R.sold && R.course_id) {
            $http.get('/api/v1/exams/course/' + R.course_id).then(function (r) {
                var list = r && r.data; list = angular.isArray(list) ? list : (list && (list.exams || list.items)) || [];
                R.exams = list;
                scope.examList = list.map(function (e) { return { v: String(e.id), t: e.title, s: 'Pass mark ' + (+e.pass_mark_percent || 75) + '%' }; });
                if (R.exam_id) { scope.pickExam(R.exam_id); }
                R.examVal = R.exam_id ? String(R.exam_id) : '';
            }, function () { R.exams = []; });
        }
        if (R.record_id) {
            ExamSalesService.GetFilesForRecord(R.record_id).then(function (x) { R.files = (x && (x.files || x.items)) || (angular.isArray(x) ? x : []); });
        }

        // a host element around the include (ng-include replaces its own element with a comment, so removing it would leave the dialog behind)
        var el = $compile(angular.element('<div class="mct-xr-host"><div ng-include="\'views/v2/mc_training/exam_result.html\'"></div></div>'))(scope);
        angular.element(document.body).append(el);
        function key(e) { if (e.key === 'Escape' && !R.busy) { scope.$apply(scope.close); } }
        document.addEventListener('keydown', key);
        $timeout(function () { var x = document.getElementById('mct-r-score'); if (x) { x.focus(); } }, 80);
        function finish(out) {
            document.removeEventListener('keydown', key);
            el.remove(); scope.$destroy(); d.resolve(out);
        }

        function save() {
            var e = {}, s = scope.scoreN();
            if (!R.sold && !R.edit && !R.exam_id) { e.exam = 1; }
            if (R.nopct ? R.pass == null : s == null) { e[R.nopct ? 'pass' : 'score'] = 1; }
            if (!R.on) { e.on = 1; }
            if (!R.sold && R.where === 'away' && !String(R.place || '').trim()) { e.place = 1; }
            R.err = e;
            if (Object.keys(e).length) { return; }
            var body = { date: R.on, score: R.nopct ? null : s, sitting: String(R.sitting), set_no: R.set.trim(), examiner: R.examiner.trim(), notes: R.notes.trim() };
            if (R.nopct) { body.pass = R.pass ? 1 : 0; }
            if (!R.sold) { body.where = R.where; body.place = R.where === 'away' ? R.place.trim() : ''; }
            var call;
            if (R.edit) { body.reason = R.why.trim(); call = McTrnData.changeResult(R.club, R.record_id, body); }
            else if (R.sold) { body.purchase_id = R.purchase_id; call = McTrnData.enterResult(R.club, body); }
            else { angular.extend(body, { user_id: R.user_id, course_id: R.course_id, exam_id: R.exam_id }); call = McTrnData.enterResult(R.club, body); }
            R.busy = true; R.step = 0;
            call.then(function (x) {
                if (!x || !x.success) {
                    R.busy = false; ToastService.handledInline();
                    var f = x && x.field;
                    R.err = { msg: x && x.error === 'ALREADY_ENTERED' ? 'A result is already in for this exam: close this and change it instead.'
                        : x && x.error === 'SALE_CANCELLED' ? 'The sale of this exam was cancelled, so it can’t have a result.'
                        : x && x.error === 'NOT_A_MEMBER' ? 'They are not a member of this club.'
                        : (x && x.message) || 'The result was not saved. Try again.' };
                    if (f === 'score') { R.err.score = 1; } else if (f === 'date') { R.err.on = 1; } else if (f === 'pass') { R.err.pass = 1; } else if (f === 'place') { R.err.place = 1; }
                    return;
                }
                R.step = 1;
                var rid = +x.exam_record_id || (x.result && +x.result.exam_record_id) || R.record_id;
                var up = R.newFile ? ExamSalesService.UploadFile(R.newFile, rid) : $q.when(null);
                up.then(function (u) {
                    if (R.newFile && (!u || u.success === false)) { ToastService.warning('The result is saved', 'The certificate could not be added. Add it again from the exam.'); }
                    var r = x.result || {}, said = r.pass ? 'passed' : 'not passed';
                    ToastService.success((r.exam && r.exam.title ? r.exam.title : 'Exam') + ': ' + said + (r.score != null ? ', ' + r.score + '%' : ''));
                    finish({ saved: true, result: r, edit: R.edit });
                });
            });
        }
        return d.promise;
    }
    /* a certificate in the app's lightbox (it is encrypted on the server: GET exam_record_files/file/{id} → data_uri) */
    function viewFile(f, title) {
        ExamSalesService.GetFile(f.id).then(function (x) {
            if (!x || !(x.data_uri || x.file)) { ToastService.error('The certificate could not be opened'); return; }
            var uri = x.data_uri || ('data:' + x.mime_type + ';base64,' + x.file), mime = x.mime_type || String(uri).slice(5, String(uri).indexOf(';'));
            TaDocFull.open({ index: 0, count: 1, actions: false, at: function () { return { url: uri, kind: /pdf/.test(mime) ? 'pdf' : 'image', title: title || 'Certificate', sub: f.original_name || f.file_name || '', name: f.original_name || 'certificate', ext: /pdf/.test(mime) ? 'pdf' : 'jpg' }; } });
        });
    }
}

/* ═════════════ <mct-exam-result> — the button other pages mount (Members › Flying & training, Courses, Shop) ═════════════ */
app.directive('mctExamResult', mctExamResultDirective);
mctExamResultDirective.$inject = ['MctExamResult'];
function mctExamResultDirective(MctExamResult) {
    return {
        restrict: 'E',
        /* first = the student's name (optional, 29 Nov 2026): the dialog then names them ("Sam can sit it again") */
        scope: { clubId: '@', purchaseId: '@', recordId: '@', userId: '@', courseId: '@', examId: '@', label: '@', first: '@', row: '=?', onSaved: '&?' },
        template: '<button type="button" class="ta-btn ta-btn--sm mct-xr-btn" ng-click="go()" no-busy-guard><i class="fas fa-pen"></i>{{ words() }}</button>',
        link: function (scope) {
            scope.words = function () {
                if (scope.label) { return scope.label; }
                var r = scope.row;
                return r && r.result ? 'Change the result' : r || +scope.purchaseId ? 'Enter the result' : 'Enter an exam result';
            };
            scope.go = function () {
                MctExamResult.open({ club_id: +scope.clubId || undefined, row: scope.row || null, purchase_id: +scope.purchaseId || 0, exam_record_id: +scope.recordId || 0,
                    user_id: +scope.userId || 0, course_id: +scope.courseId || 0, exam_id: +scope.examId || 0,
                    student: scope.first ? { first_name: String(scope.first).trim().split(' ')[0], last_name: String(scope.first).trim().split(' ').slice(1).join(' ') } : null }).then(function (out) {
                    if (out && out.saved && scope.onSaved) { scope.onSaved({ result: out.result }); }
                });
            };
        }
    };
}

/* ═════════════ Exam results — four views (training-exams.js examsPage) ═════════════ */
app.controller('McTrnExamsController', McTrnExamsController);
McTrnExamsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$window', 'McTrnHub', 'McTrnData', 'McFmt', 'MctExamResult', 'ExamSalesService', 'ToastService', '$injector'];
function McTrnExamsController($scope, $state, $stateParams, $timeout, $window, McTrnHub, McTrnData, McFmt, MctExamResult, ExamSalesService, ToastService, $injector) {
    var vm = this, PER = 25, qTimer = null;
    var URL = { todo: 'outstanding', all: 'purchases', log: 'activity', prices: 'pricing' }, FROM = { outstanding: 'todo', purchases: 'all', activity: 'log', pricing: 'prices', todo: 'todo', all: 'all', log: 'log', prices: 'prices' };
    var PAY = { paid: ['good', 'Paid', 'fa-check'], requested: ['info', 'In next direct debit', 'fa-university'], unpaid: ['warn', 'Not paid', 'fa-exclamation-circle'], voided: ['muted', 'Invoice voided', 'fa-ban'] };
    var LOGIC = { purchased: 'fa-shopping-basket', purchase_cancelled: 'fa-ban', result_entered: 'fa-pen', created: 'fa-pen', updated: 'fa-exchange-alt', deleted: 'fa-trash-alt', file_uploaded: 'fa-file-upload', file_deleted: 'fa-file-excel' };
    var VERB = { purchased: 'sold', purchase_cancelled: 'cancelled the sale of', result_entered: 'entered the result of', created: 'entered the result of', updated: 'changed the result of', deleted: 'deleted the result of', file_uploaded: 'added a certificate to', file_deleted: 'removed a certificate from' };
    vm.club = McTrnHub.club();
    vm.who = McTrnHub.who();
    vm.sub = McTrnHub.SUB.exams;
    vm.PAY = PAY; vm.LOGIC = LOGIC;
    vm.nf = McTrnHub.nf; vm.plural = McTrnHub.pl; vm.nm = McTrnHub.name; vm.money = function (n) { return McFmt.money(n); };
    vm.view = FROM[$stateParams.tab] || 'todo';
    vm.q = ''; vm.status = ''; vm.action = ''; vm.page = 1;
    vm.open = null; vm.act = null; vm.hist = null; vm.done = {}; vm.doneList = [];
    vm.loading = true;
    McTrnHub.todo(vm.club).then(tabsOf);
    load();

    function tabsOf(d) { if (d && d.success) { vm.tabs = McTrnHub.tabs(d); } }
    vm.load = load;
    function load(keep) {
        vm.loading = !keep; vm.busy = true; vm.err = null;
        var seq = (vm.seq = (vm.seq || 0) + 1);
        if (vm.view === 'prices') {
            McTrnData.examPrices(vm.club).then(function (d) {
                if (seq !== vm.seq) { return; }
                vm.loading = false; vm.busy = false;
                if (!d || !d.success) { vm.err = McTrnHub.failure(d); return; }
                vm.courses = (d.courses || []).map(priceCourse);
                if (!vm.counts) { McTrnData.exams(vm.club, { view: 'todo', per_page: 1 }).then(function (x) { if (x && x.success) { vm.counts = x.counts || {}; chips(); } }); }
                chips();
            });
            return;
        }
        var p = { view: vm.view, q: vm.view === 'log' ? '' : vm.q.trim(), status: vm.view === 'all' ? vm.status : '', action: vm.view === 'log' ? vm.action : '', page: vm.page, per_page: PER };
        McTrnData.exams(vm.club, p).then(function (d) {
            if (seq !== vm.seq) { return; }
            vm.loading = false; vm.busy = false;
            if (!d || !d.success) { vm.err = McTrnHub.failure(d); return; }
            vm.d = d; vm.counts = d.counts || {}; vm.total = +d.total || 0; vm.page = +d.page || 1;
            vm.actions = d.actions || {};
            vm.rows = (d.rows || []).map(decorate);
            vm.events = (d.events || []).map(event);
            chips();
        });
    }
    function chips() {
        var c = vm.counts || {};
        vm.views = [['todo', 'To enter', +c.todo || 0, 1], ['all', 'Every exam sold', +c.all || 0], ['log', 'What was changed', 0], ['prices', 'Prices', 0]];
    }
    function decorate(x) {
        var days = +x.waiting_days || 0, r = x.result;
        x._pay = PAY[x.pay] || PAY.unpaid;
        x._late = x.status === 'awaiting' && days > 7;
        x._wait = x.status === 'awaiting' ? { t: days ? 'Waiting ' + McTrnHub.pl(days, 'day') : 'Sold today', s: 'since ' + McFmt.day(x.sold_at) }
            : { t: r ? 'Sat ' + McFmt.day(r.date) : 'Sold ' + McFmt.day(x.sold_at), s: r ? 'sold ' + McFmt.day(x.sold_at) : 'never sat' };
        x._res = x.status === 'cancelled' ? { tone: 'muted', t: 'Sale cancelled', ic: 'fa-ban' } : !r ? { tone: 'warn', t: 'No result yet', ic: 'fa-hourglass-half' }
            : { tone: r.pass ? 'good' : 'bad', t: (r.pass ? 'Passed' : 'Not passed') + (r.score != null ? ' · ' + r.score + '%' : ''), ic: r.pass ? 'fa-check' : 'fa-times' };
        x._name = McTrnHub.name(x.student);
        return x;
    }
    function event(e) {
        e._ic = LOGIC[e.action] || 'fa-circle';
        e._verb = VERB[e.action] || (e.label || '').toLowerCase();
        e._who = e.student ? McTrnHub.name(e.student) : '';
        e._at = e.at ? McFmt.date(e.at) + ', ' + McFmt.time(e.at) : '';
        e._by = angular.isObject(e.by) ? McTrnHub.name(e.by) : (e.by || 'Someone');
        return e;
    }

    vm.setView = function (v) {
        vm.view = v; vm.page = 1; vm.open = null; vm.act = null; vm.hist = null; vm.done = {}; vm.doneList = [];
        $state.go('.', { tab: URL[v] === 'outstanding' ? null : URL[v] }, { notify: false, location: 'replace' });
        load(true);
    };
    vm.typed = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(function () { vm.page = 1; vm.open = null; load(true); }, 300); };
    vm.setStatus = function (s) { vm.status = s; vm.page = 1; vm.open = null; load(true); };
    vm.setAction = function (a) { vm.action = vm.action === a ? '' : a; vm.page = 1; load(true); };
    vm.reset = function () { vm.q = ''; vm.status = ''; vm.page = 1; load(true); };
    vm.pages = function () { return Math.max(1, Math.ceil((vm.total || 0) / PER)); };
    vm.goPage = function (p) { vm.page = Math.max(1, Math.min(p, vm.pages())); vm.open = null; load(true); $window.scrollTo(0, 0); };
    vm.range = function () { return ((vm.page - 1) * PER + 1) + ' to ' + Math.min(vm.page * PER, vm.total) + ' of ' + vm.nf(vm.total); };
    vm.toggle = function (x) { vm.act = null; vm.hist = null; vm.open = vm.open === x.id ? null : x.id; };
    vm.sell = function () { $state.go('dashboard.manage_club.the_shop'); };
    vm.viewCert = function (x) {
        ExamSalesService.GetFilesForRecord(x.result.exam_record_id).then(function (d) {
            var f = ((d && (d.files || d.items)) || (angular.isArray(d) ? d : []))[0];
            if (f) { MctExamResult.view(f, x.exam.title + ' · ' + x._name); } else { ToastService.warning('No certificate on file'); }
        });
    };

    /* the result dialog */
    vm.enter = function (x) {
        MctExamResult.open({ club_id: vm.club, row: x }).then(function (out) {
            if (!out || !out.saved) { return; }
            var r = out.result || {}, pass = !!r.pass, said = pass ? 'passed' : 'not passed', first = (x.student && x.student.first_name) || '';
            vm.done[x.id] = { t: x._name + ': ' + (x.exam && x.exam.title) + ', ' + said + (r.score != null ? ' with ' + r.score + '%' : ''),
                s: pass ? 'Ticked on ' + first + '’s course requirements.' : first + ' can sit it again; the next sitting is sold on the Shop’s till.', tone: pass ? 'good' : 'bad', ic: pass ? 'fa-check' : 'fa-times' };
            vm.doneList.unshift(angular.extend({ id: x.id }, vm.done[x.id]));
            vm.open = null;
            McTrnHub.refresh(vm.club).then(tabsOf);
            load(true);
        });
    };
    vm.takePay = function (x) {
        if (!$injector.has('McPay')) { return; }
        $injector.get('McPay').take({ club_id: vm.club, user_id: x.student && x.student.id, invoices: x.invoice ? [x.invoice.id] : [], onDone: function () { load(true); } });
    };

    /* history inside the row (GET exam_history) */
    vm.history = function (x) {
        if (vm.hist && vm.hist.id === x.id) { vm.hist = null; return; }
        vm.hist = { id: x.id, busy: true, events: [] };
        McTrnData.examHistory(vm.club, x.id).then(function (d) { if (vm.hist && vm.hist.id === x.id) { vm.hist.busy = false; vm.hist.events = ((d && d.events) || []).map(function (e) { e = event(e); e._bare = true; return e; }); } });
    };

    /* delete the result / cancel the sale — asked in the row */
    vm.ask = function (x, kind) { vm.act = x ? { id: x.id, kind: kind, why: '' } : null; if (x) { $timeout(function () { var el = document.getElementById('mct-x-why'); if (el) { el.focus(); } }, 30); } };
    vm.actGo = function (x) {
        var A = vm.act, call = A.kind === 'delete' ? McTrnData.deleteResult(vm.club, x.result.exam_record_id, A.why.trim()) : McTrnData.cancelSale(vm.club, x.id, A.why.trim());
        A.busy = true;
        call.then(function (d) {
            A.busy = false;
            if (!d || !d.success) {
                ToastService.handledInline();
                A.err = d && d.error === 'HAS_RESULT' ? 'This exam has a result: delete the result first.' : d && d.error === 'SALE_CANCELLED' ? 'This sale is already cancelled.'
                    : d && d.error === 'FORBIDDEN' ? 'Only admins and super admins can do this.' : (d && d.message) || 'Nothing was changed. Try again.';
                return;
            }
            var first = (x.student && x.student.first_name) || '';
            vm.done[x.id] = A.kind === 'delete' ? { t: 'The result of ' + x.exam.title + ' is deleted', s: 'It is back under “To enter” for ' + x._name + '.', tone: 'warn', ic: 'fa-undo' }
                : { t: 'The sale of ' + x.exam.title + ' to ' + x._name + ' is cancelled', s: 'The invoice ' + (x.invoice ? x.invoice.number : '') + ' is unchanged. A refund goes through the invoice.', tone: 'warn', ic: 'fa-ban' };
            ToastService.warning(A.kind === 'delete' ? 'Result deleted' : 'Sale cancelled', A.kind === 'delete' ? 'The exam is waiting for its result again.' : 'The invoice is unchanged.');
            vm.doneList.unshift(angular.extend({ id: x.id }, vm.done[x.id]));
            vm.act = null; vm.open = null;
            McTrnHub.refresh(vm.club).then(tabsOf);
            load(true);
        });
    };

    /* prices */
    function priceCourse(c) {
        c._def = c.default_price != null ? String(c.default_price) : '';
        c._vat = c.vat_rate != null ? String(c.vat_rate) : '';
        (c.exams || []).forEach(function (e) { e._own = e.own_price != null ? String(e.own_price) : ''; e._on = e.own_price != null; });
        c._dirty = false; c._err = null;
        return c;
    }
    vm.defOf = function (c) { var v = parseFloat(c._def); return c._def !== '' && !isNaN(v) && v >= 0 ? v : null; };
    vm.priceOf = function (c, e) { if (e._on) { var v = parseFloat(e._own); return e._own !== '' && !isNaN(v) && v >= 0 ? v : null; } return vm.defOf(c); };
    vm.dirty = function (c) { c._dirty = true; c._err = null; };
    vm.own = function (c, e) { if (!e._on) { e._own = ''; } else { $timeout(function () { var el = document.getElementById('mct-p-' + e.id); if (el) { el.focus(); } }, 30); } vm.dirty(c); };
    vm.savePrices = function (c) {
        var def = parseFloat(c._def), vat = parseFloat(c._vat), bad;
        if (c._def !== '' && (isNaN(def) || def < 0)) { c._err = { k: 'def', msg: 'An amount of £0.00 or more, or empty for none.' }; return; }
        if (c._vat !== '' && (isNaN(vat) || vat < 0 || vat > 100)) { c._err = { k: 'vat', msg: 'A rate from 0 to 100.' }; return; }
        bad = (c.exams || []).filter(function (e) { return e._on && (e._own === '' || isNaN(parseFloat(e._own)) || parseFloat(e._own) < 0); })[0];
        if (bad) { c._err = { k: bad.id, msg: bad.title + ' is set to its own price, but has none.' }; return; }
        var body = { exam_default_price: c._def === '' ? null : def, exam_vat_rate: c._vat === '' ? 0 : vat,
            overrides: (c.exams || []).map(function (e) { return { exam_id: e.id, price: e._on ? parseFloat(e._own) : null }; }) };
        c._saving = true;
        McTrnData.savePrices(vm.club, c.course_id, body).then(function (d) {
            c._saving = false;
            if (!d || !d.success) {
                ToastService.handledInline();
                c._err = { k: d && d.field === 'exam_vat_rate' ? 'vat' : d && d.field === 'exam_default_price' ? 'def' : 'all', msg: (d && d.message) || 'The prices were not saved. Try again.' };
                return;
            }
            if (d.course) { var i = vm.courses.indexOf(c); vm.courses[i] = priceCourse(d.course); }
            ToastService.success('Prices saved for ' + c.title);
        });
    };
    $scope.$on('$destroy', function () { if (qTimer) { $timeout.cancel(qTimer); } });
}
