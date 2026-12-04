/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Training hub: records, missing students, exams, imports (Admin) · package `training_bs`, built 20 Nov 2026.
   Design: mockups/manage-club/training.html (+ training.js, training-exams.js, training-import.js, training-notes.js).
   Contract: mockups/v2-build/manage-club/training_bs-be.md (every read and write is a v2 route under
   /api/v1/manage_club/v2/training/{club}/…; imports' row actions stay v1's tpc_import/*). Report: training_bs-fe.md.

   Files of this hub (views/v2/mc_training/, styles css/v2/mc-training.css, prefix mct-; the mockup's trn- is My Account's):
     mc_training.js          states, McTrnData (the API), McTrnHub (tabs, who-can, the club), <mct-resolver> (finding the
                             student, one piece for a flight and for a name), To do, Records to file, Missing students
     mc_training_exams.js    Exam results + the SHARED exam result dialog (MctExamResult.open / <mct-exam-result>)
     mc_training_import.js   Imports, one import, moving records to another course, the red take-back dialog
   States (every one data.mcArea 'admin': owner 17 Nov "club admins only, for now"; the server gates the same):
     dashboard.v2.mc_training           /manage_club/training                       To do (v2 only; classic → Records to file)
     dashboard.v2.mc_records_to_file    /manage_club/records_to_file?tab&q&ins        ← dashboard.manage_club.records_to_file
     dashboard.v2.mc_missing_students   /manage_club/missing_students?q             ← dashboard.manage_club.missing_students
     dashboard.v2.mc_exam_results       /manage_club/exam_results?tab               ← dashboard.manage_club.exam_results
     dashboard.v2.mc_data_import        /manage_club/data_import?view               ← dashboard.manage_club.data_import (view=move)
     dashboard.v2.mc_import_run         /manage_club/data_import/run/:run_id?…      ← dashboard.manage_club.tpc_import_run
   No native <select>, alert, confirm or prompt: pickers are <mc-pick>, dates <ta-date-picker>, confirmations in the row.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    function st(name, url, tpl, ctrl, tab) {
        $stateProvider.state('dashboard.v2.' + name, {
            url: url, templateUrl: 'views/v2/mc_training/' + tpl, controller: ctrl, controllerAs: 'vm',
            reloadOnSearch: false, data: { mcArea: 'admin', mctTab: tab }
        });
    }
    st('mc_training', '/manage_club/training', 'todo.html', 'McTrnTodoController', 'home');
    st('mc_records_to_file', '/manage_club/records_to_file?tab&q&ins', 'file.html', 'McTrnFileController', 'file');
    st('mc_missing_students', '/manage_club/missing_students?q', 'students.html', 'McTrnStudentsController', 'students');
    st('mc_exam_results', '/manage_club/exam_results?tab', 'exams.html', 'McTrnExamsController', 'exams');
    st('mc_data_import', '/manage_club/data_import?view', 'imports.html', 'McTrnImportsController', 'import');
    st('mc_import_run', '/manage_club/data_import/run/:run_id?status&action&issue&q&edited&page', 'run.html', 'McTrnRunController', 'import');
    DesignRoutesProvider.map('dashboard.manage_club.records_to_file', 'dashboard.v2.mc_records_to_file');
    DesignRoutesProvider.map('dashboard.manage_club.missing_students', 'dashboard.v2.mc_missing_students');
    DesignRoutesProvider.map('dashboard.manage_club.exam_results', 'dashboard.v2.mc_exam_results');
    DesignRoutesProvider.map('dashboard.manage_club.data_import', 'dashboard.v2.mc_data_import');
    DesignRoutesProvider.map('dashboard.manage_club.tpc_import_run', 'dashboard.v2.mc_import_run');
    DesignRoutesProvider.classic('dashboard.v2.mc_training', 'dashboard.manage_club.records_to_file');
}]);

/* ═════════════ McTrnData — the hub's API (training_bs-be.md "Training") ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McTrnData', McTrnData);
McTrnData.$inject = ['$http'];
function McTrnData($http) {
    function base(club) { return '/api/v1/manage_club/v2/training/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    return {
        todo: function (club) { return get(club, '/todo'); },
        toFile: function (club, p) { return get(club, '/to_file', p); },
        students: function (club, q) { return get(club, '/students', { q: q }); },
        people: function (club, q) { return get(club, '/people', { q: q }); },
        resolve: function (club, body) { return post(club, '/resolve', body); },
        resolveNew: function (club, body) { return post(club, '/resolve_new', body); },
        dismiss: function (club, body) { return post(club, '/dismiss', body); },
        exams: function (club, p) { return get(club, '/exams', p); },
        examHistory: function (club, pid) { return get(club, '/exam_history/' + (+pid || 0)); },
        examPrices: function (club) { return get(club, '/exam_prices'); },
        savePrices: function (club, courseId, body) { return put(club, '/exam_prices/' + (+courseId || 0), body); },
        enterResult: function (club, body) { return post(club, '/exam_result', body); },
        changeResult: function (club, id, body) { return put(club, '/exam_result/' + (+id || 0), body); },
        deleteResult: function (club, id, reason) { return $http['delete'](base(club) + '/exam_result/' + (+id || 0) + qs({ reason: reason })).then(ok, bad); },
        cancelSale: function (club, pid, reason) { return post(club, '/exam_sale/' + (+pid || 0) + '/cancel', { reason: reason || '' }); },
        imports: function (club) { return get(club, '/imports'); },
        importRows: function (club, run, p) { return get(club, '/imports/' + (+run || 0) + '/rows', p); },
        takeBackPreview: function (club, run) { return get(club, '/imports/' + (+run || 0) + '/take_back'); },
        takeBack: function (club, run) { return post(club, '/imports/' + (+run || 0) + '/take_back', { confirm: true }); },
        readAgainPreview: function (club, run) { return get(club, '/imports/' + (+run || 0) + '/read_again'); },
        readAgain: function (club, run) { return post(club, '/imports/' + (+run || 0) + '/read_again', { confirm: true }); },
        /* Choose the lesson in the review (22 Nov 2026): the rows to choose, and the choices (lesson_id | none | clear) */
        lessonChoices: function (club, run) { return get(club, '/imports/' + (+run || 0) + '/lessons'); },
        chooseLessons: function (club, run, choices) { return post(club, '/imports/' + (+run || 0) + '/lessons', { choices: choices }); },
        /* An aircraft for training records only (owner, 4 Dec 2026): {registration, plane_type?, engines?}; never part of the fleet */
        addRecordsAircraft: function (club, run, body) { return post(club, '/imports/' + (+run || 0) + '/records_aircraft', body); },
        /* …and what its panel opens with: {registration, register (the UK register's card) | null, in_fleet, records_only} */
        recordsAircraftLookup: function (club, run, reg) { return get(club, '/imports/' + (+run || 0) + '/records_aircraft', { reg: reg }); }
    };
}

/* ═════════════ McTrnHub — what every page of the hub shares: the club, the tabs and their numbers, who can, words ═════════════ */
app.factory('McTrnHub', McTrnHub);
McTrnHub.$inject = ['$q', '$state', 'McClub', 'McFmt', 'McFleet', 'McTrnData'];
function McTrnHub($q, $state, McClub, McFmt, McFleet, McTrnData) {
    var STATES = { home: 'dashboard.v2.mc_training', file: 'dashboard.v2.mc_records_to_file', students: 'dashboard.v2.mc_missing_students',
        exams: 'dashboard.v2.mc_exam_results', import: 'dashboard.v2.mc_data_import' };
    var SUB = { home: 'Records, students, exams and imports: what needs doing, across every course', file: 'Flights that taught someone and have no training record yet',
        students: 'Flights where nobody knows who the student was', exams: 'Results to enter, every exam sold, and what an exam costs', import: 'Training records brought in from a workbook' };
    var TABS = [['home', 'fa-tasks', 'To do', null], ['file', 'fa-file-signature', 'Records to file', 'file'], ['students', 'fa-user-tag', 'Missing students', 'students'],
        ['exams', 'fa-graduation-cap', 'Exam results', 'exams'], ['import', 'fa-file-import', 'Imports', 'imports']];
    var cache = {};      // club → { todo, at }
    var colours = {};    // club → { reg: colour }
    var hub = {
        STATES: STATES, SUB: SUB,
        club: function () { return McClub.id('admin'); },
        todo: todo, refresh: function (club) { delete cache[club]; return todo(club); }, tabs: tabs, go: go, who: who,
        name: name, first: first, title: title, when: when, ins: ins, insState: insState, acColour: acColour, loadFleet: loadFleet,
        nf: nf, pl: pl, failure: failure
    };
    return hub;

    function nf(n) { return (+n || 0).toLocaleString('en-GB'); }
    /* "1,921 flights" (McFmt.plural with the thousands said) */
    function pl(n, w, ws) { n = +n || 0; return nf(n) + ' ' + (n === 1 ? w : (ws || w + 's')); }

    /* the To do read: the tabs' numbers come from it (one read for the whole hub; kept for 60 s) */
    function todo(club) {
        var c = cache[club];
        if (c && (Date.now() - c.at) < 60000) { return $q.when(c.todo); }
        return McTrnData.todo(club).then(function (d) {
            if (d && d.success) { cache[club] = { todo: d, at: Date.now() }; }
            return d;
        });
    }
    /* the five tabs with their numbers (Records to file = ready + waiting, Missing students = names, Exams = to enter, Imports = rows to look at) */
    function tabs(d) {
        var t = (d && d.tabs) || {};
        /* no Imports tab where the club can't bring in a workbook (clubs.workbook_import, 22 Nov 2026: The Pilot Centre only) */
        return TABS.filter(function (x) { return x[0] !== 'import' || !d || d.imports_on !== false; })
            .map(function (x) { return { k: x[0], ic: x[1], t: x[2], n: x[3] ? (+t[x[3]] || 0) : 0 }; });
    }
    function go(k, params) { $state.go(STATES[k] || STATES.home, params || {}); }
    /* "Who can do what here" (the mockup's rows; an older Admin-area grant reads as the admins' row in <mc-who>) */
    function who() {
        return [['manager', 'file a record for an instructor, match a student to a flight, enter exam results, run an import'],
            ['superadmin', 'the same, and <b>confirm a record for an instructor</b> who can’t do it themselves'],
                ['instructor', 'not on this page, for now. Their own records to write, and the students of their own flights, stay in the Instructor Dashboard', 'no'],
            ['member', 'can’t open this page', 'no']];
    }
    function name(p) { return p ? ((p.first_name || '') + ' ' + (p.last_name || '')).trim() : ''; }
    function first(p) { return p ? (p.first_name || String(name(p)).split(' ')[0]) : ''; }
    function title(s) { return String(s || '').toLowerCase().replace(/(^|[\s'-])([a-z])/g, function (a, b, c) { return b + c.toUpperCase(); }); }
    /* "Fri 6 Nov", with the year when it is not this year */
    function when(d) {
        var x = McFmt.pd(d); if (!x) { return ''; }
        return McFmt.day(d) + (x.getFullYear() !== new Date().getFullYear() ? ' ' + x.getFullYear() : '');
    }
    /* an instructor as the rows draw them: initials circle (instructor colour) or the grey "?" for none named */
    function ins(i) {
        if (!i) { return { none: true, name: 'No instructor', code: '', state: 'ok' }; }
        var n = name(i), code = ((i.first_name || '').charAt(0) + (i.last_name || '').charAt(0)).toUpperCase();
        return { id: i.id, name: n, first: i.first_name || n, code: code, c: 'hsl(' + ((+i.id || 0) * 47 % 360) + ', 45%, 42%)', state: i.state || 'ok', temp: +i.temp === 1 };
    }
    function insState(i) { return !i || !i.state || i.state === 'ok' ? '' : i.state === 'left' ? 'Left the club' : 'No longer teaching'; }
    function loadFleet(club) {
        if (colours[club]) { return $q.when(colours[club]); }
        return McFleet.list(club).then(function (rows) {
            var m = {}; (rows || []).forEach(function (a) { m[a.reg] = { c: a.c, type: a.type, model: a.model }; });
            colours[club] = m; return m;
        }, function () { return {}; });
    }
    function acColour(club, reg) { var m = colours[club]; return m && m[reg] ? m[reg].c : ''; }
    /* a read that failed: the words for the error card (never "all done" — training-notes.js "Found") */
    function failure(d) {
        var e = d && d.error;
        if (e === 'FORBIDDEN') { return { icon: 'fa-lock', title: 'Not one of your pages', text: (d && d.message) || 'Training is for the club’s admins and super admins.' }; }
        if (e === 'NOT_A_MEMBER') { return { icon: 'fa-user-slash', title: 'Not a member here', text: 'You are not a member of this club, so its training can’t be shown.' }; }
        return { icon: 'fa-exclamation-triangle', title: 'This could not be loaded', text: (d && d.message) || 'Something went wrong. Try again in a moment.', retry: true };
    }
}

/* ═════════════ mct-file="vm.fn(files)" on an <input type="file"> · mct-drop="vm.fn(files)" on a drop zone ═════════════ */
app.directive('mctFile', mctFileDirective);
mctFileDirective.$inject = [];
function mctFileDirective() {
    return {
        restrict: 'A',
        link: function (scope, el, attrs) {
            /* the drop zone opens the picker with input.click() from inside its ng-click: that click must not bubble on to an
               ancestor's ng-click (the exam dialog's scrim) while the digest is running ($rootScope:inprog) */
            el.on('click', function (e) { e.stopPropagation(); });
            el.on('change', function () {
                var files = el[0].files ? Array.prototype.slice.call(el[0].files) : [];
                scope.$apply(function () { scope.$eval(attrs.mctFile, { files: files }); });
            });
        }
    };
}
app.directive('mctDrop', mctDropDirective);
mctDropDirective.$inject = [];
function mctDropDirective() {
    return {
        restrict: 'A',
        link: function (scope, el, attrs) {
            function stop(e) { e.preventDefault(); e.stopPropagation(); }
            el.on('dragover dragenter', function (e) { stop(e); el.addClass('ta-drop--over'); });
            el.on('dragleave dragend', function (e) { stop(e); el.removeClass('ta-drop--over'); });
            el.on('drop', function (e) {
                stop(e); el.removeClass('ta-drop--over');
                var dt = e.dataTransfer || (e.originalEvent && e.originalEvent.dataTransfer), files = dt && dt.files ? Array.prototype.slice.call(dt.files) : [];
                if (files.length) { scope.$apply(function () { scope.$eval(attrs.mctDrop, { files: files }); }); }
            });
        }
    };
}

/* ═════════════ <mct-tabs page="file" counts="vm.tabs"> — the hub's five tabs (row 2 of the bar, left) ═════════════ */
app.directive('mctTabs', mctTabsDirective);
mctTabsDirective.$inject = ['McTrnHub'];
function mctTabsDirective(McTrnHub) {
    return {
        restrict: 'E',
        scope: { page: '@', tabs: '=' },
        template: '<div class="mct-tabs"><div class="ta-tabs" role="tablist" aria-label="Training">' +
            '<button type="button" class="ta-tab" ng-repeat="t in tabs track by t.k" ng-class="{\'ta-tab--on\': t.k === page}" role="tab" aria-selected="{{ t.k === page ? \'true\' : \'false\' }}" ng-click="go(t)" no-busy-guard>' +
            '<i class="fas {{ t.ic }}"></i>{{ t.t }}<span class="ta-tab__n" ng-if="t.n">{{ nf(t.n) }}</span></button></div></div>',
        link: function (scope) {
            scope.nf = McTrnHub.nf;
            scope.go = function (t) { McTrnHub.go(t.k); };
        }
    };
}

/* ═════════════ <mct-resolver opts="row._res" on-done="vm.resolved(row, res)"> — finding the student (training.js resolver) ═════════════
   ONE piece, on a flight (Records to file: opts.single) and on a name (Missing students). opts (built once by the page, never
   per digest): { club, single, says (the sheet's words, may be ''), nameKey, ids: [pls ids in scope], others (single: the
   other flights that say the same), guess: [candidates], picked: n ticked }. on-done gets res = { n, person, made, all }. */
app.directive('mctResolver', mctResolverDirective);
mctResolverDirective.$inject = ['McTrnData', 'McTrnHub', 'McFmt', 'ToastService', '$timeout'];
function mctResolverDirective(McTrnData, McTrnHub, McFmt, ToastService, $timeout) {
    var SCORE = { 2: ['good', 'Same name'], 1: ['info', 'Close match'], 0: ['muted', 'Same surname'] };
    return {
        restrict: 'E',
        scope: { opts: '=', onDone: '&' },
        templateUrl: 'views/v2/mc_training/_resolver.html',
        link: function (scope) {
            var found = {};      // last search results by value
            scope.R = { step: 'pick' };
            scope.nm = McTrnHub.name;
            scope.plural = McTrnHub.pl;
            scope.score = function (c) { return SCORE[+c.score] || null; };
            scope.sheet = function () { var o = scope.opts || {}; return o.says ? '“' + McTrnHub.title(o.says) + '”' : 'no name anyone can read'; };
            scope.n = function () { return ((scope.opts || {}).ids || []).length; };
            scope.all = function () { var o = scope.opts || {}; return o.single ? (+o.others || 0) + 1 : scope.n(); };
            /* a name: every flight with it (the list shows at most 200), or the ticked ones */
            scope.total = function () { var o = scope.opts || {}; return o.single ? scope.n() : o.picked ? scope.n() : (+o.count || scope.n()); };
            scope.pickVal = '';
            /* the people picker's server search: the club's members, people on its records, anyone else by exact e-mail */
            scope.search = function (q) {
                return McTrnData.people((scope.opts || {}).club, q).then(function (d) {
                    var rows = (d && d.people) || [];
                    found = {};
                    return rows.map(function (p) {
                        found['u:' + p.id] = p;
                        return { v: 'u:' + p.id, t: McTrnHub.name(p), s: (p.email || 'No email on file') + (+p.temp ? ' · temporary member' : +p.instructor ? ' · instructor' : ''), q: p.email || '', av: 'member' };
                    });
                });
            };
            scope.picked = function (v) {
                if (!v) { return; }
                var p = found[v];
                scope.pickVal = '';
                if (p) { return scope.pick(p); }
                var parts = McTrnHub.title(String(v)).trim().split(/\s+/);
                newPerson(parts.length > 1 ? parts[0] : '', parts.length > 1 ? parts.slice(1).join(' ') : parts[0] || '');
            };
            scope.pick = function (p) { scope.R = { step: 'confirm', p: p, err: '' }; };
            scope.back = function () { scope.R = { step: 'pick' }; };
            scope.newFromSheet = function () {
                var parts = McTrnHub.title((scope.opts || {}).says || '').trim().split(/\s+/);
                newPerson(parts.length > 1 ? parts[0] : '', parts.length > 1 ? parts.slice(1).join(' ') : parts[0] || '');
            };
            function newPerson(f, l) {
                scope.R = { step: 'create', first: f, last: l, email: '', err: {} };
                $timeout(function () { var el = document.getElementById(scope.uid + '-first'); if (el) { el.focus(); } }, 30);
            }
            scope.uid = 'mct-r-' + Math.floor(Math.random() * 1e6);
            function target(all) {
                var o = scope.opts || {};
                if (all && o.nameKey) { return { name_key: o.nameKey, all: true }; }
                return { plane_log_sheet_ids: (o.ids || []).slice() };
            }
            /* "Yes, …" / "This and the N other flights" (all) / "This flight only" */
            scope.go = function (which) {
                var o = scope.opts || {}, p = scope.R.p, all = o.single ? which === 'all' : !o.picked;
                var body = angular.extend({ user_id: p.id }, target(all));
                scope.R.step = 'busy'; scope.R.all = all; scope.R.name = McTrnHub.name(p);
                scope.R.count = o.single ? (all ? scope.all() : 1) : scope.total();
                McTrnData.resolve(o.club, body).then(function (d) { done(d, p, false, all); });
            };
            scope.create = function (which) {
                var o = scope.opts || {}, R = scope.R, e = {};
                if (!String(R.first || '').trim()) { e.first = 1; }
                if (!String(R.last || '').trim()) { e.last = 1; }
                if (String(R.email || '').trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(R.email).trim())) { e.email = 1; }
                R.err = e;
                if (e.first || e.last || e.email) { return; }
                var all = o.single ? which !== 'one' : !o.picked;
                var body = angular.extend({ first_name: R.first.trim(), last_name: R.last.trim(), email: String(R.email || '').trim() }, target(all));
                var keep = angular.copy(R);
                scope.R = { step: 'busy', all: all, name: body.first_name + ' ' + body.last_name, keep: keep, count: o.single ? (all ? scope.all() : 1) : scope.total() };
                McTrnData.resolveNew(o.club, body).then(function (d) { done(d, d && d.user ? d.user : { first_name: body.first_name, last_name: body.last_name }, true, all, keep); });
            };
            function done(d, p, made, all, keep) {
                if (d && d.success) {
                    var n = +d.flights_assigned || ((d.plane_log_sheet_ids || []).length);
                    scope.R = { step: 'pick' };
                    scope.onDone({ res: { n: n, person: d.user || p, made: made, existing: !!d.existing, all: all, ids: d.plane_log_sheet_ids || [] } });
                    return;
                }
                ToastService.handledInline();
                var msg = d && d.error === 'NO_FLIGHTS' ? 'None of these flights is waiting for a student any more. The list is out of date: it has been refreshed.'
                    : d && d.error === 'NOT_A_MEMBER' ? 'They are not a member of this club. Choose someone else, or add them as a temporary member.'
                    : d && d.error === 'INVALID_EMAIL' ? 'That doesn’t look like an email address. Leave it empty if you are not sure.'
                    : (d && d.message) || 'Nothing was saved. Try again.';
                if (made) {
                    scope.R = angular.extend(keep || {}, { step: 'create', err: d && (d.error === 'INVALID_EMAIL' || d.field === 'email') ? { email: 1, msg: msg } : { msg: msg } });
                } else {
                    scope.R = { step: 'confirm', p: p, err: msg };
                }
                if (d && d.error === 'NO_FLIGHTS') { scope.onDone({ res: { stale: true } }); }
            }
        }
    };
}

/* ═════════════ To do — where the training records stand (training.js homePage) ═════════════ */
app.controller('McTrnTodoController', McTrnTodoController);
McTrnTodoController.$inject = ['$state', 'McTrnHub', 'McFmt'];
function McTrnTodoController($state, McTrnHub, McFmt) {
    var vm = this;
    vm.club = McTrnHub.club();
    vm.who = McTrnHub.who();
    vm.sub = McTrnHub.SUB.home;
    vm.loading = true;
    vm.nf = McTrnHub.nf;
    vm.plural = McTrnHub.pl;
    vm.load = load;
    vm.go = function (k, p) { McTrnHub.go(k, p); };
    vm.fview = function (v) { $state.go('dashboard.v2.mc_records_to_file', { tab: v === 'await' ? 'awaiting' : v }); };
    vm.fins = function (r) { $state.go('dashboard.v2.mc_records_to_file', { tab: 'all', ins: r.instructor ? r.instructor.id : 'none' }); };
    vm.also = [
        { ic: 'fa-random', t: 'Move records to another course', s: 'For records filed under the wrong course, often after an import', state: 'dashboard.v2.mc_data_import', params: { view: 'move' } },
        { ic: 'fa-graduation-cap', t: 'Courses and checks', s: 'What is taught: courses, lessons, pilot checks, solo hirers, grades', state: 'dashboard.manage_club.courses', out: 1 },
        { ic: 'fa-file-contract', t: 'CAA forms', s: 'Course completion certificates and test reports, signed in the app', state: 'dashboard.manage_user.caa_forms', out: 1 },
        { ic: 'fa-book-reader', t: 'A student’s whole record', s: 'Every lesson, exam and requirement of one student', state: 'dashboard.manage_user.student_records', out: 1 },
        { ic: 'fa-hourglass-half', t: 'Packages', s: 'Hours bought ahead at a fixed price: set up on their own page', state: 'dashboard.manage_club.package', out: 1 }
    ];
    vm.open = function (a) { $state.go(a.state, a.params || {}); };
    load();

    function load() {
        vm.loading = true; vm.err = null;
        McTrnHub.refresh(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || !d.success) { vm.err = McTrnHub.failure(d); return; }
            vm.d = d; vm.tabs = McTrnHub.tabs(d); vm.fresh = true;
            build(d);
        });
    }
    function build(d) {
        var p = d.pipeline || {}, q = d.queues || {}, lost = +p.lost || 0, ready = +p.ready || 0, wait = +p.await || 0, on = +p.on_record || 0;
        vm.c = { lost: lost, ready: ready, await: wait, on: on, all: +p.all || (lost + ready + wait + on), left: lost + ready + wait };
        vm.since = McFmt.date(p.since || '');
        vm.segs = [
            { k: 'lost', n: lost, tone: 'bad', icon: 'fa-user-tag', label: 'Nobody knows the student', sub: 'Say who flew, under Missing students', go: function () { vm.go('students'); } },
            { k: 'ready', n: ready, tone: 'warn', icon: 'fa-file-signature', label: 'Ready for their record', sub: 'File it for the instructor', go: function () { vm.fview('ready'); } },
            { k: 'await', n: wait, tone: 'info', icon: 'fa-user-clock', label: 'Waiting for the instructor', sub: 'Filed by the office, not confirmed yet', go: function () { vm.fview('await'); } },
            { k: 'on', n: on, tone: 'good', icon: 'fa-check', label: 'On record', sub: 'Nothing to do', go: null }];
        vm.aria = vm.segs.map(function (s) { return s.n + ' ' + s.label.toLowerCase(); }).join(', ');
        var st = q.students || {}, ex = q.exams || {}, im = q.imports || {}, run = im.run || null;
        vm.qs = [
            { k: 'file', icon: 'fa-file-signature', t: 'Records to file', n: ready, s: ready === 1 ? 'flight is ready for its record' : 'flights are ready for their record',
                lines: [].concat(wait ? [['fa-user-clock', McTrnHub.pl(wait, 'record') + ' waiting for an instructor to confirm']] : []).concat(lost ? [['fa-user-tag', vm.nf(lost) + ' more need a student first']] : []),
                calm: 'All filed', calmS: 'Every flight with a known student has its record', go: function () { vm.go('file'); } },
            { k: 'students', icon: 'fa-user-tag', t: 'Missing students', n: +st.names || 0, s: (+st.names === 1 ? 'name' : 'names') + ' to match to a member',
                lines: +st.names ? [['fa-plane', McTrnHub.pl(+st.flights || 0, 'flight') + ' are waiting on them']].concat(+st.look_like_member ? [['fa-user-check', McTrnHub.pl(+st.look_like_member, 'name') + ' already look like a member']] : []) : [],
                calm: 'All matched', calmS: 'Every flight has a student', go: function () { vm.go('students'); } },
            { k: 'exams', icon: 'fa-graduation-cap', t: 'Exam results', n: +ex.to_enter || 0, s: (+ex.to_enter === 1 ? 'result' : 'results') + ' to enter',
                lines: +ex.to_enter ? [['fa-hourglass-half', 'The oldest was sold ' + (+ex.oldest_days ? McTrnHub.pl(+ex.oldest_days, 'day') + ' ago' : 'today')]].concat(+ex.unpaid ? [['fa-exclamation-circle', (+ex.unpaid === 1 ? 'One is' : ex.unpaid + ' are') + ' not paid for yet']] : []) : [],
                calm: 'All entered', calmS: 'No exam is waiting for its result', go: function () { vm.go('exams'); } },
            { k: 'import', icon: 'fa-file-import', t: 'Imports', n: +im.need || 0, s: (+im.need === 1 ? 'row needs' : 'rows need') + ' a look before they go in',
                lines: run ? [['fa-file-excel', run.file_name + ': ' + McTrnHub.pl(+run.ready || 0, 'row') + ' ready to go in']] : [],
                calm: !run ? 'No import yet' : (+im.ready ? vm.nf(+im.ready) + ' ready' : 'Nothing waiting'),
                calmS: !run ? 'Records can be brought in from a workbook' : (+im.ready ? McTrnHub.pl(+im.ready, 'row') + ' can go in; none needs a look' : 'The last import is all in'),
                go: function () { vm.go('import'); } }];
        /* no Imports card, no "Move records" (it lives on the Imports page) and no "imports" in the line under the title where
           the club can't bring in a workbook (clubs.workbook_import, 22 Nov 2026) */
        if (d.imports_on === false) {
            vm.qs = vm.qs.filter(function (x) { return x.k !== 'import'; });
            vm.also = vm.also.filter(function (x) { return x.state !== 'dashboard.v2.mc_data_import'; });
            vm.sub = 'Records, students and exams: what needs doing, across every course';
        }
        vm.by = (d.by_instructor || []).map(function (r) {
            var i = McTrnHub.ins(r.instructor);
            return { r: r, i: i, pill: McTrnHub.insState(r.instructor), instructor: r.instructor,
                s: [r.ready ? McTrnHub.pl(+r.ready, 'flight') + ' to file' : '', r.await ? McTrnHub.pl(+r.await, 'record') + ' to confirm' : '', r.lost ? vm.nf(r.lost) + ' with no student yet' : ''].filter(Boolean).join(' · ') };
        });
        vm.byTotal = ready + wait + lost;
    }
}

/* ═════════════ Records to file — one list, four views (training.js filePage) ═════════════ */
app.controller('McTrnFileController', McTrnFileController);
McTrnFileController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$window', 'McTrnHub', 'McTrnData', 'McFmt', 'McRoles', 'RecordsToFileService', 'ToastService'];
function McTrnFileController($scope, $state, $stateParams, $timeout, $window, McTrnHub, McTrnData, McFmt, McRoles, RecordsToFileService, ToastService) {
    var vm = this, PER = 25, WHY = ['The instructor has left the club', 'The instructor no longer teaches here', 'The instructor can’t be reached'], qTimer = null;
    var KIND = { dual: ['dual', 'Dual lesson', 'fa-user-friends'], solo: ['solo', 'Supervised solo', 'fa-user'], inst: ['dual', 'Instructional flight', 'fa-user-friends'] };
    vm.club = McTrnHub.club();
    vm.who = McTrnHub.who();
    vm.sub = McTrnHub.SUB.file;
    vm.WHY = WHY;
    vm.nf = McTrnHub.nf;
    vm.plural = McTrnHub.pl;
    vm.nm = McTrnHub.name;
    vm.when = McTrnHub.when;
    vm.view = ({ ready: 'ready', lost: 'lost', awaiting: 'await', await: 'await', all: 'all' })[$stateParams.tab] || 'ready';
    vm.q = $stateParams.q || '';
    vm.ins = $stateParams.ins || '';
    vm.rec = ''; vm.age = ''; vm.page = 1;
    vm.open = null; vm.done = []; vm.conf = null;
    vm.loading = true;

    McTrnHub.todo(vm.club).then(function (d) { if (d && d.success) { vm.tabs = McTrnHub.tabs(d); } });
    McTrnHub.loadFleet(vm.club);
    load();

    function sync() {
        $state.go('.', { tab: vm.view === 'ready' ? null : vm.view === 'await' ? 'awaiting' : vm.view, q: vm.q || null, ins: vm.ins || null }, { notify: false, location: 'replace' });
    }
    function params() {
        return { view: vm.view, q: vm.q.trim(), instructor_id: vm.ins || '', record: vm.view === 'await' ? '' : vm.rec, age: vm.view === 'await' ? '' : vm.age, page: vm.page, per_page: PER };
    }
    vm.load = load;
    function load(keep) {
        vm.loading = !keep; vm.busy = true; vm.err = null;
        var p = params(), seq = (vm.seq = (vm.seq || 0) + 1);
        McTrnData.toFile(vm.club, p).then(function (d) {
            if (seq !== vm.seq) { return; }
            vm.loading = false; vm.busy = false;
            if (!d || !d.success) {
                if (d && d.error === 'VALIDATION_ERROR' && vm.ins) { vm.ins = ''; return load(); }
                vm.err = McTrnHub.failure(d); return;
            }
            vm.d = d; vm.can = d.can || {}; vm.counts = d.counts || {};
            vm.total = +d.total || 0; vm.page = +d.page || 1;
            vm.rows = (d.rows || []).map(decorate);
            vm.chips = [['ready', 'Ready to file', vm.counts.ready, 1], ['lost', 'Needs a student', vm.counts.lost, 0], ['await', 'Waiting for the instructor', vm.counts.await, 0], ['all', 'All', vm.counts.all, 0]];
            vm.insList = (d.by_instructor || []).map(function (b) {
                var i = McTrnHub.ins(b.instructor);
                return b.instructor ? { v: String(b.instructor.id), t: i.name, s: McTrnHub.insState(b.instructor), r: String(b.count), av: { code: i.code, colour: i.c } }
                    : { v: 'none', t: 'No instructor named', r: String(b.count), ic: 'fa-question' };
            });
            bulk();
            vm.empty = !(+vm.counts.ready || +vm.counts.lost || +vm.counts.await) && !vm.done.length;
        });
    }
    function decorate(r) {
        var i = McTrnHub.ins(r.instructor), k = r.kind === 'await' ? ['dual', 'Record', 'fa-user-clock'] : KIND[r.flight_kind] || KIND.inst;
        r._i = i;
        r._insPill = McTrnHub.insState(r.instructor);
        r._title = r.kind === 'lost' ? (r.sheet_says && (r.sheet_says.first_name || r.sheet_says.last_name) ? 'Sheet says ' + McTrnHub.title(McTrnHub.name(r.sheet_says)) : r.name_key ? 'Sheet says ' + McTrnHub.title(String(r.name_key).replace('|', ' ')) : 'No name anyone can read') : McTrnHub.name(r.student);
        r._says = r.kind === 'lost' ? (r.sheet_says ? McTrnHub.name(r.sheet_says) : String(r.name_key || '').replace('|', ' ').trim()) : '';
        r._sub = r.kind === 'await' ? (r.lesson_title || 'No lesson') : k[1] + (r.kind === 'lost' ? ' · no student yet' : r.student && +r.student.temp ? ' · temporary member' : '');
        r._kind = k;
        r._when = McTrnHub.when(r.flight_date);
        r._times = r.brakes_off ? String(r.brakes_off).slice(0, 5) + ' → ' + String(r.brakes_on || '').slice(0, 5) : '';
        r._ac = McTrnHub.acColour(vm.club, r.registration);
        r._cta = r.kind === 'await' ? (vm.can.confirm_for_instructor ? 'Confirm' : 'Open') : r.kind === 'lost' ? 'Find the student' : +r.needs_book_in ? 'Book it in first' : 'File the record';
        return r;
    }
    function bulk() {
        var wl = (vm.rows || []).filter(function (r) { return r.kind === 'await'; });
        vm.bulkIns = vm.view === 'await' && wl.length > 1 && vm.can.confirm_for_instructor && wl.every(function (r) { return r.instructor && wl[0].instructor && r.instructor.id === wl[0].instructor.id; }) ? wl[0] : null;
        vm.bulkRows = wl;
    }

    /* the toolbar */
    vm.setView = function (v) { vm.view = v; vm.page = 1; vm.open = null; vm.conf = null; vm.done = []; sync(); load(true); };
    vm.typed = function () { if (qTimer) { $timeout.cancel(qTimer); } qTimer = $timeout(function () { vm.page = 1; vm.open = null; sync(); load(true); }, 300); };
    vm.setIns = function (v) { vm.ins = v || ''; vm.page = 1; vm.open = null; vm.conf = null; sync(); load(true); };
    vm.setRec = function (v) { vm.rec = v; vm.page = 1; vm.open = null; load(true); };
    vm.setAge = function (v) { vm.age = v; vm.page = 1; vm.open = null; load(true); };
    vm.filtered = function () { return !!(vm.q || vm.ins || vm.rec || vm.age); };
    vm.reset = function () { vm.q = ''; vm.ins = ''; vm.rec = ''; vm.age = ''; vm.page = 1; sync(); load(true); };
    vm.pages = function () { return Math.max(1, Math.ceil(vm.total / PER)); };
    vm.goPage = function (p) { vm.page = Math.max(1, Math.min(p, vm.pages())); vm.open = null; load(true); $window.scrollTo(0, 0); };
    vm.range = function () { return ((vm.page - 1) * PER + 1) + ' to ' + Math.min(vm.page * PER, vm.total) + ' of ' + vm.nf(vm.total); };

    /* a row */
    vm.toggle = function (r) {
        vm.conf = null;
        if (vm.open === r.key) { vm.open = null; return; }
        vm.open = r.key;
        if (r.kind === 'lost' && !r._res) { resOpts(r); }
    };
    function resOpts(r) {
        r._res = { club: vm.club, single: true, says: r._says, nameKey: r.name_key || '', ids: [r.plane_log_sheet_id], others: Math.max(0, (+r.same_name_flights || 1) - 1), guess: [], picked: 0 };
        if (r.name_key) {
            McTrnData.students(vm.club, r._says || String(r.name_key).replace('|', ' ')).then(function (d) {
                var g = ((d && d.names) || []).filter(function (x) { return x.name_key === r.name_key; })[0];
                if (g) { r._res.guess = g.candidates || []; }
            });
        }
    }
    vm.resolved = function (r, res) {
        if (res && res.stale) { McTrnHub.refresh(vm.club).then(tabsOf); load(true); return; }
        var p = res.person, n = res.n || 1, line = (res.made ? McTrnHub.name(p) + (res.existing ? ' (already a temporary member) ' : ' was added as a temporary member, and ') : '') + McTrnHub.pl(n, 'flight') + (n === 1 ? ' is' : ' are') + ' now ' + McTrnHub.first(p) + '’s';
        vm.done.unshift({ key: r.key, t: line.charAt(0).toUpperCase() + line.slice(1), s: 'Under “Ready to file”, waiting for ' + (n === 1 ? 'its record' : 'their records') + '.' });
        vm.open = null;
        ToastService.success(McTrnHub.pl(n, 'flight') + ' given to ' + McTrnHub.name(p));
        McTrnHub.refresh(vm.club).then(tabsOf);
        load(true);
    };
    function tabsOf(d) { if (d && d.success) { vm.tabs = McTrnHub.tabs(d); } }
    vm.fileRecord = function (r) {
        $state.go('dashboard.manage_user.debriefing', { booking_id: +r.booking_id > 0 ? +r.booking_id : 0, plane_log_sheet_id: r.plane_log_sheet_id, split_next_id: null, split_booking_id: null, from: 'records_to_file' });
    };
    vm.bookIn = function (r) { $state.go('dashboard.my_account.book_in', { id: r.plane_log_sheet_id }); };
    vm.openFlight = function (r) { $state.go('dashboard.flight_replay', { flight_id: r.plane_log_sheet_id }); };
    vm.openRecord = function (r) {
        $state.go('dashboard.manage_user.student_records', { club_id: vm.club, student_id: r.student && r.student.id, course_id: r.course_id, flight: r.plane_log_sheet_id });
    };

    /* confirming for the instructor (super admins + ToAviate staff: can.confirm_for_instructor) */
    function whyFor(i) { return i && i.state === 'left' ? WHY[0] : i && i.state === 'not_instructor' ? WHY[1] : ''; }
    vm.confAsk = function (r) { vm.conf = { ids: [r.record_id], rows: [r], why: whyFor(r.instructor), err: '' }; focusWhy(); };
    vm.confAll = function () { var wl = vm.bulkRows; vm.open = null; vm.conf = { ids: wl.map(function (r) { return r.record_id; }), rows: wl, why: whyFor(wl[0].instructor), err: '', bulk: true }; focusWhy(); };
    vm.confNo = function () { vm.conf = null; };
    vm.confWhy = function (w) { vm.conf.why = w; vm.conf.err = ''; };
    function focusWhy() { $timeout(function () { var el = document.getElementById('mct-c-why'); if (el) { el.focus(); } }, 30); }
    vm.confGo = function () {
        var C = vm.conf, why = String(C.why || '').trim();
        if (why.length < 5) { C.err = 'Give a reason: five letters or more.'; return; }
        C.busy = true;
        var p = C.ids.length === 1 ? RecordsToFileService.Confirm(C.ids[0], why) : RecordsToFileService.ConfirmMany(C.ids, why);
        p.then(function (d) {
            C.busy = false;
            if (d && d.success !== false) {
                var i = C.rows[0]._i;
                C.rows.forEach(function (r) { vm.done.unshift({ key: r.key, t: 'Confirmed for ' + i.name + ' by you', s: McTrnHub.name(r.student) + ' · ' + (r.lesson_title || 'No lesson') + ' · “' + why + '”' }); });
                ToastService.success(C.ids.length === 1 ? 'Record confirmed for ' + i.name : C.ids.length + ' records confirmed for ' + i.name);
                vm.conf = null; vm.open = null;
                McTrnHub.refresh(vm.club).then(tabsOf);
                load(true);
            } else {
                ToastService.handledInline();
                C.err = (d && (d.message && angular.isString(d.message) ? d.message : d.error)) || 'Nothing was confirmed. Try again.';
            }
        });
    };
    vm.isDone = function (r) { return vm.done.some(function (x) { return x.key === r.key; }); };
    $scope.$on('$destroy', function () { if (qTimer) { $timeout.cancel(qTimer); } });
}

/* ═════════════ Missing students — the lost flights by the name on the sheet (training.js studentsPage) ═════════════ */
app.controller('McTrnStudentsController', McTrnStudentsController);
McTrnStudentsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'McTrnHub', 'McTrnData', 'McFmt', 'ToastService'];
function McTrnStudentsController($scope, $state, $stateParams, $timeout, McTrnHub, McTrnData, McFmt, ToastService) {
    var vm = this, qTimer = null, undoTimer = null;
    var SCORE = { 2: ['good', 'Looks like'], 1: ['info', 'Looks like'], 0: ['muted', 'Looks like'] };
    vm.club = McTrnHub.club();
    vm.who = McTrnHub.who();
    vm.sub = McTrnHub.SUB.students;
    vm.nf = McTrnHub.nf;
    vm.plural = McTrnHub.pl;
    vm.nm = McTrnHub.name;
    vm.when = McTrnHub.when;
    vm.q = $stateParams.q || '';
    vm.open = null; vm.done = []; vm.undo = null; vm.drop = null;
    vm.loading = true;
    McTrnHub.todo(vm.club).then(tabsOf);
    McTrnHub.loadFleet(vm.club);
    load();

    function tabsOf(d) { if (d && d.success) { vm.tabs = McTrnHub.tabs(d); } }
    vm.load = load;
    function load(keep) {
        vm.loading = !keep; vm.err = null;
        var seq = (vm.seq = (vm.seq || 0) + 1);
        McTrnData.students(vm.club, vm.q.trim()).then(function (d) {
            if (seq !== vm.seq) { return; }
            vm.loading = false;
            if (!d || !d.success) { vm.err = McTrnHub.failure(d); return; }
            vm.d = d;
            vm.groups = (d.names || []).map(decorate);
        });
    }
    function decorate(g) {
        g._key = 'g:' + g.name_key;
        g._name = g.name_key ? (g.display || McTrnHub.title(McTrnHub.name(g))) : 'A name nobody can read';
        g._says = g.name_key ? McTrnHub.name(g) : '';
        /* "26 Nov to 18 Dec 2026"; the first date keeps its year when the two years differ ("26 Nov 2025 to 18 Apr 2026") */
        var gFrom = McFmt.date(g.first_date), gTo = McFmt.date(g.last_date);
        g._range = g.first_date === g.last_date ? gFrom : (gFrom.slice(-4) === gTo.slice(-4) ? gFrom.replace(/ \d{4}$/, '') : gFrom) + ' to ' + gTo;
        g._ins = (g.instructors || []).map(McTrnHub.ins);
        g._insWords = g._ins.length ? g._ins.map(function (i) { return i.first; }).join(', ') : 'No instructor named';
        var c = g.candidates || [];
        g._best = c.length === 1 ? { tone: (SCORE[+c[0].score] || SCORE[0])[0], t: 'Looks like ' + McTrnHub.name(c[0]), ic: 'fa-user-check' }
            : c.length ? { tone: 'info', t: c.length + ' possible members', ic: 'fa-users' } : { tone: 'muted', t: 'Nobody similar', ic: 'fa-question' };
        g._sel = {};
        (g.flights || []).forEach(function (f) {
            f._i = McTrnHub.ins(f.instructor); f._when = McTrnHub.when(f.flight_date);
            f._times = f.brakes_off ? String(f.brakes_off).slice(0, 5) + ' → ' + String(f.brakes_on || '').slice(0, 5) : 'no times';
            f._ac = McTrnHub.acColour(vm.club, f.registration);
        });
        return g;
    }
    function scopeIds(g) {
        var picked = (g.flights || []).filter(function (f) { return g._sel[f.plane_log_sheet_id]; });
        return { picked: picked, ids: (picked.length ? picked : (g.flights || [])).map(function (f) { return f.plane_log_sheet_id; }) };
    }
    function resOpts(g) {
        var s = scopeIds(g);
        g._res = { club: vm.club, single: false, says: g._says, nameKey: g.name_key || '', ids: s.ids, others: 0, guess: g.candidates || [], picked: s.picked.length, count: +g.flight_count || s.ids.length };
    }
    vm.typed = function () {
        if (qTimer) { $timeout.cancel(qTimer); }
        qTimer = $timeout(function () { vm.open = null; $state.go('.', { q: vm.q || null }, { notify: false, location: 'replace' }); load(true); }, 300);
    };
    vm.reset = function () { vm.q = ''; vm.typed(); };
    vm.toggle = function (g) { vm.drop = null; if (vm.open === g._key) { vm.open = null; return; } vm.open = g._key; resOpts(g); };
    vm.tick = function (g) { resOpts(g); };
    vm.clearTicks = function (g) { g._sel = {}; resOpts(g); };
    vm.picked = function (g) { return scopeIds(g).picked.length; };
    vm.resolved = function (g, res) {
        if (res && res.stale) { load(true); McTrnHub.refresh(vm.club).then(tabsOf); return; }
        var p = res.person, n = res.n || 0, line = (res.made && !res.existing ? McTrnHub.name(p) + ' was added as a temporary member, and ' : '') + McTrnHub.pl(n, 'flight') + (n === 1 ? ' is' : ' are') + ' now ' + McTrnHub.first(p) + '’s';
        vm.done.unshift({ t: line.charAt(0).toUpperCase() + line.slice(1), s: n === 1 ? 'It is in ' + McTrnHub.first(p) + '’s logbook, and ready for its record.' : 'They are in ' + McTrnHub.first(p) + '’s logbook, and ready for their records.', name: McTrnHub.name(p) });
        vm.open = null;
        ToastService.success(McTrnHub.pl(n, 'flight') + ' given to ' + McTrnHub.name(p));
        McTrnHub.refresh(vm.club).then(tabsOf);
        load(true);
    };
    vm.fileTheirs = function (x) { $state.go('dashboard.v2.mc_records_to_file', { q: x.name }); };

    /* "No record needed" — asks in the row, then Undo for ten seconds */
    vm.dropAsk = function (g) { vm.drop = g ? g._key : null; };
    vm.dropGo = function (g) {
        var s = scopeIds(g), body = !s.picked.length && g.name_key ? { name_key: g.name_key, all: true } : { plane_log_sheet_ids: s.ids };
        vm.dropBusy = true;
        McTrnData.dismiss(vm.club, body).then(function (d) {
            vm.dropBusy = false;
            if (!d || !d.success) {
                ToastService.handledInline();
                vm.dropErr = d && d.error === 'NO_FLIGHTS' ? 'None of these flights is waiting for a student any more.' : (d && d.message) || 'Nothing was changed. Try again.';
                return;
            }
            vm.drop = null; vm.dropErr = ''; vm.open = null;
            var ids = d.plane_log_sheet_ids || s.ids, n = +d.flights_updated || ids.length;
            setUndo({ ids: ids, n: n, label: (g.name_key ? g._name : 'A name nobody can read') + ': the flights stay, and nobody is asked for a record.' });
            McTrnHub.refresh(vm.club).then(tabsOf);
            load(true);
        });
    };
    function setUndo(u) {
        if (undoTimer) { $timeout.cancel(undoTimer); }
        vm.undo = u;
        undoTimer = $timeout(function () { if (vm.undo === u) { vm.undo = null; } }, 10000);
    }
    vm.undoGo = function () {
        var u = vm.undo; if (!u || u.busy) { return; }
        u.busy = true;
        McTrnData.dismiss(vm.club, { plane_log_sheet_ids: u.ids, restore: true }).then(function (d) {
            u.busy = false;
            if (d && d.success) {
                vm.undo = null;
                ToastService.success(McTrnHub.pl(+d.flights_updated || u.ids.length, 'flight') + ' back in the list');
                McTrnHub.refresh(vm.club).then(tabsOf);
                load(true);
            }
        });
    };
    vm.undoX = function () { vm.undo = null; };
    $scope.$on('$destroy', function () { if (qTimer) { $timeout.cancel(qTimer); } if (undoTimer) { $timeout.cancel(undoTimer); } });
}
