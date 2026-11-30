/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Courses hub › PILOT CHECKS · GRADES · SOLO HIRERS (package `courses`, 20 Nov 2026).
   Design: course-rules.js vChecks / vGrades, course-hirers.js vHirers (+ hrecDlg). Contract: courses-be.md "Pilot checks ·
   Grades" and "Solo hirers". Each is a tab of the hub (views/v2/mc_courses/hub.html): its own controller as vm, the hub as hub.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ PILOT CHECKS: what a solo book-out does, and what each course asks for (nothing is edited here) ═════════════ */
app.controller('McCrsChecksController', McCrsChecksController);
McCrsChecksController.$inject = ['$scope', '$state', 'McCrsData', 'McCrsKit', 'McClub', 'ToastService'];
function McCrsChecksController($scope, $state, McCrsData, McCrsKit, McClub, ToastService) {
    var vm = this, K = McCrsKit, hub = $scope.hub;
    vm.K = K;
    vm.club = hub ? hub.club : McClub.id('admin');
    vm.who = K.whoRows();
    vm.loading = true; vm.err = null; vm.busy = false;
    vm.load = load;
    load();
    function load() {
        vm.loading = true;
        McCrsData.pilotChecks(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = d || {}; return; }
            vm.err = null; vm.d = d; vm.policy = d.policy || 'allow';
            vm.rows = (d.courses || []).filter(function (c) { return c.offered; }).map(function (c) {
                var n = function (w) { return ((c.groups || {})[w] || []).filter(function (x) { return x.active; }).length; };
                return { id: c.id, short: c.short, chips: ['start', 'solo', 'finish'].map(function (w) {
                    var none = w === 'solo' && !c.first_solo, v = n(w);
                    return { w: w, none: none, v: v, words: none ? 'no solo lesson' : v || 'nothing', quiet: none || !v };
                }), tot: n('start') + n('solo') + n('finish') };
            });
        });
        McCrsData.hirers(vm.club).then(function (d) { if (d && d.success !== false) { vm.hire = { n: (d.hirers || []).length, levels: (d.levels || []).length }; } });
    }
    vm.setPolicy = function (p) {
        if (vm.policy === p || vm.busy) { return; }
        var was = vm.policy;
        vm.policy = p; vm.busy = true;
        McCrsData.policy(vm.club, p).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { vm.policy = was; K.failed(d); return; }
            ToastService.success('A licensed pilot’s checks at book-out: ' + K.POLICY.filter(function (x) { return x[0] === p; })[0][1].toLowerCase(), '');
        });
    };
    vm.open = function (r) { $state.go('dashboard.v2.mc_course', { course_id: r.id, tab: 'req' }); };
    vm.fleet = function () { $state.go('dashboard.manage_club.planes'); };
}

/* ═════════════ GRADES: ToAviate's four, or the club's own (name, icon, colour, order, "not covered") ═════════════ */
app.controller('McCrsGradesController', McCrsGradesController);
McCrsGradesController.$inject = ['$scope', 'McCrsData', 'McCrsKit', 'McClub', 'ToastService'];
function McCrsGradesController($scope, McCrsData, McCrsKit, McClub, ToastService) {
    var vm = this, K = McCrsKit, hub = $scope.hub;
    vm.K = K;
    vm.club = hub ? hub.club : McClub.id('admin');
    vm.who = K.whoRows();
    vm.loading = true; vm.err = null; vm.busy = false; vm.ge = null; vm.ask = null;
    vm.load = load;
    load();
    function load() {
        return McCrsData.grades(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = d || {}; return; }
            vm.err = null; vm.d = d; vm.set = d.set;
            vm.own = d.set === 'own';
            vm.list = (vm.own ? d.own : d.toaviate) || [];
        });
    }
    vm.meaning = function (g, i) {
        var all = vm.list, first = all[0] && all[0].not_covered ? 1 : 0;
        return g.not_covered ? 'Not covered on that flight: it doesn’t count either way' : i === all.length - 1 ? 'Meets the standard: counts as “competent”' : i === first ? 'Teach it again' : 'Practise it again: counts as “still to revise”';
    };
    vm.setSet = function (s) {
        if (vm.busy || (s === 'own') === vm.own) { return; }
        vm.busy = true;
        McCrsData.gradesSet(vm.club, s).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d); return; }
            ToastService.success(s === 'own' ? 'The club’s own grades: change them below' : 'Back to ToAviate’s four grades', '');
            vm.ge = null; load();
        });
    };
    vm.edit = function (g) { if (!vm.own) { return; } vm.ask = null; vm.ge = vm.ge && vm.ge.id === g.id ? null : { id: g.id, title: g.title, icon: g.icon || 'fa-minus', colour: g.colour || '#94a3b8', not_covered: g.not_covered ? 1 : 0 }; };
    vm.done = function () {
        var e = vm.ge;
        if (!e || vm.busy) { return; }
        if (!String(e.title || '').trim()) { e.err = 'A grade needs a name'; return; }
        vm.busy = true;
        McCrsData.gradePut(vm.club, e.id, { title: e.title.trim(), icon: e.icon, colour: e.colour, not_covered: e.not_covered ? 1 : 0 }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { e.err = K.err(d); ToastService.handledInline(); return; }
            vm.ge = null; load();
        });
    };
    vm.add = function () {
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.gradeAdd(vm.club, { title: 'Practised', icon: 'fa-redo', colour: '#d97706', not_covered: 0 }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not added'); return; }
            load().then(function () {
                var id = +(d.grade_id || (d.grade && d.grade.id) || 0), g = vm.list.filter(function (x) { return x.id === id; })[0] || vm.list[vm.list.length - 1];
                /* a new step goes just below the top grade ("meets the standard" stays last) */
                var i = vm.list.indexOf(g);
                if (i === vm.list.length - 1 && vm.list.length > 1) { vm.move(i, i - 1); }
                vm.edit(g);
            });
        });
    };
    vm.del = function (g) {
        if (vm.ask !== g.id) { vm.ask = g.id; vm.ge = null; return; }
        McCrsData.gradeDel(vm.club, g.id).then(function (d) {
            vm.ask = null;
            if (!d || d.success === false) { K.failed(d, d && d.error === 'IN_USE' ? 'It can’t be deleted' : 'Not deleted'); return; }
            ToastService.success('Grade deleted', ''); load();
        });
    };
    vm.move = function (from, to) {
        var L = vm.list;
        if (!vm.own || to < 0 || to >= L.length || from === to) { return; }
        L.splice(to, 0, L.splice(from, 1)[0]);
        McCrsData.gradeOrder(vm.club, L.map(function (g) { return g.id; })).then(function (d) { if (!d || d.success === false) { K.failed(d, 'The order was not saved'); load(); } });
    };
}

/* ═════════════ SOLO HIRERS: the checks, the levels and their rules, aircraft types, and where each hirer stands ═════════════ */
app.controller('McCrsHirersController', McCrsHirersController);
McCrsHirersController.$inject = ['$scope', '$state', '$document', '$window', 'McCrsData', 'McCrsKit', 'McCrsRecord', 'McClub', 'McFmt', 'McPickLists', 'ToastService'];
function McCrsHirersController($scope, $state, $document, $window, McCrsData, McCrsKit, McCrsRecord, McClub, McFmt, McPickLists, ToastService) {
    var vm = this, K = McCrsKit, hub = $scope.hub, M = K.memo();
    vm.K = K;
    vm.club = hub ? hub.club : McClub.id('admin');
    vm.ht = hub && ['checks', 'levels'].indexOf(hub.view) > -1 ? hub.view : 'who';
    vm.today = McFmt.today();
    vm.loading = true; vm.err = null; vm.busy = false; vm.hf = 'all'; vm.hq = ''; vm.hp = null; vm.hd = {}; vm.hl = null; vm.ask = null; vm.dlg = null; vm.x = {};
    vm.who = K.WHO.map(function (r) {
        return r[0] === 'manager' ? ['manager', '<b>Everything here</b>: the checks and what is in them, the levels and their rules, each hirer’s level (always with a reason), and which course checks a pilot out on each aircraft type.']
            : r[0] === 'admin' ? ['admin', 'The same as admins, except a hirer’s level: an admin or a super admin changes that.', 'part']
            : r[0] === 'instructor' ? ['instructor', 'Can’t open these pages. They fly the checks and the type checkouts and file them from the Instructor Dashboard, <b>finish a type checkout in the debrief of its last lesson</b>, see a hirer’s level in the brief, and <b>tell the office when a level should change</b>; an admin records it here.', 'part']
            : r[0] === 'accounts' ? ['accounts', 'Nothing here.', 'no'] : r[0] === 'member' ? ['member', 'See their own level, what it asks of them and their past checks in My Account. Nothing here.', 'no'] : r;
    });
    McCrsRecord.mount(vm, vm.club);
    vm.load = load;
    load();

    function load() {
        return McCrsData.hirers(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = d || {}; return; }
            vm.err = null; vm.d = d; vm.can = d.can || {};
            vm.set = d.settings || {};
            vm.levels = d.levels || [];
            vm.LM = {}; vm.levels.forEach(function (l) { vm.LM[l.id] = l; });
            vm.checks = d.checks || [];
            vm.CM = {}; vm.checks.forEach(function (c) { vm.CM[c.lesson_id] = c; });
            vm.timers = vm.checks.filter(function (c) { return !c.is_break; });
            vm.brk = vm.checks.filter(function (c) { return c.is_break; })[0] || null;
            vm.hirers = d.hirers || [];
            vm.types = d.types || [];
            vm.cover = {}; vm.types.forEach(function (t) { vm.cover[t.type] = (t.counts_for || [t.type]).slice(); });
            vm.levelRows = vm.levels.map(function (l) { return { id: l.id, t: l.name, d: l.who_for, chk: l.check_lesson_id ? String(l.check_lesson_id) : '', m: l.months != null ? String(l.months) : '0', r: l.break_days != null ? String(l.break_days) : '0', colour: l.colour, n: l.hirers, why_not: l.why_not, can_delete: l.can_delete }; });
            vm.levelList = vm.levels.map(function (l) { return { v: String(l.id), t: l.name, s: l.who_for, c: l.colour }; });
            vm.startId = d.start_level_id ? String(d.start_level_id) : '';
            vm.stop = !!vm.set.stop_when_out; vm.byType = !!vm.set.by_type;
            vm.tiles = tiles();
            vm.L = { levels: levelOpts() };
            vm.insList = [];
            McPickLists.memberSearch(vm.club, { instructors: true })('').then(function (r) { vm.insList = (r && r.items) || []; });
        });
    }
    vm.setHt = function (t) { vm.ht = t; vm.ask = null; vm.hl = null; if (hub) { hub.setView(t === 'who' ? '' : t); } };
    function n(k) {
        return vm.hirers.filter(function (p) { var s = p.standing.k; return k === 'need' ? s === 'over' || s === 'rusty' || s === 'none' : s === k; }).length;
    }
    vm.n = n;
    function tiles() {
        var T = vm.d.tiles || {};
        return [{ k: 'Solo hirers', icon: 'fa-key', v: vm.hirers.length, s: 'Members who may hire without an instructor', tone: 'progress' },
            { k: 'Current', icon: 'fa-check', v: n('ok'), s: 'Checked on time and flown recently' },
            { k: 'Due within 30 days', icon: 'fa-clock', v: n('soon'), s: 'A check to book soon' },
            { k: 'Need a flight with an instructor', icon: 'fa-exclamation-circle', v: n('need'), s: (T.over || 0) + ' overdue for a check · ' + (T.rusty || 0) + ' not flown recently enough', tone: n('need') ? 'attn' : '' }];
    }
    vm.chips = function () {
        var nTy = vm.hirers.filter(function (p) { return (p.types_not_current || []).length; }).length;
        return M('chips', [['all', 'All', vm.hirers.length], ['need', 'Need a flight with an instructor', n('need')], ['soon', 'Due soon', n('soon')], ['type', 'Not current on a type', nTy]].filter(function (c) { return c[0] === 'all' || c[2]; }));
    };
    vm.shown = function () {
        var q = String(vm.hq || '').trim().toLowerCase(), f = vm.hf;
        return vm.hirers.filter(function (p) {
            var s = p.standing.k;
            var ok = f === 'all' || (f === 'need' && (s === 'over' || s === 'rusty' || s === 'none')) || (f === 'soon' && s === 'soon') || (f === 'type' && (p.types_not_current || []).length);
            return ok && (!q || String(p.name).toLowerCase().indexOf(q) > -1);
        });
    };
    vm.lv = function (id) { return vm.LM[id] || { name: '—', colour: '#94a3b8' }; };
    vm.chk = function (id) { return vm.CM[id] || null; };
    vm.st = function (p) { return K.HST[p.standing.k] || K.HST.ok; };
    vm.rule = function (L) {
        var c = L && vm.chk(L.check_lesson_id);
        return (c ? 'the ' + c.title : 'a check with an instructor') + (+L.months ? ' every ' + L.months + ' months' : ' on no timer') + ', and a check flight after ' + (+L.break_days ? L.break_days + ' days without flying' : 'no set time');
    };
    vm.idleWords = function (p) { var i = p.standing.idle; return i == null ? 'never' : i ? K.plural(i, 'day') + ' ago' : 'today'; };
    vm.nextCheck = function (p) { var L = vm.lv(p.level_id), c = vm.chk(L.check_lesson_id); return c ? c.title : 'No check set'; };
    vm.lastWhat = function (p) {
        var lc = p.standing.last_check;
        if (!lc) { return ''; }
        var d = vm.hd[p.user_id], f = d && d.flights && d.flights[0];
        return (f ? (f.check ? f.check.title : f.lesson ? f.lesson.name : 'A flight with an instructor') : 'With an instructor') + (vm.byType && lc.type ? ' · ' + lc.type : '');
    };
    /* one hirer: opening the row reads their history (hirers/{user}) */
    vm.toggle = function (p) {
        vm.hp = vm.hp === p.user_id ? null : p.user_id; vm.hl = null; vm.ask = null;
        if (vm.hp) { vm.lvPick[p.user_id] = String(p.level_id); detail(p.user_id); }
    };
    function detail(uid) {
        if (vm.hd[uid]) { return; }
        McCrsData.hirer(vm.club, uid).then(function (d) { if (d && d.success !== false) { vm.hd[uid] = d.hirer; } else { vm.hd[uid] = { err: K.err(d) }; } });
    }
    vm.flights = function (p) { var d = vm.hd[p.user_id]; return d && d.flights ? d.flights.slice(0, 4) : []; };
    vm.flightLine = function (f) {
        var g = (f.grades || []).map(function (x) { return x.n + ' ' + String(x.grade).toLowerCase(); }).join(', ');
        return 'With ' + (f.instructor || 'an instructor') + (f.type ? ' in a ' + f.type : '') + (f.check ? (g ? ' · ' + g : '') : ' · a lesson on a course' + (f.lesson ? ', ' + f.lesson.course : '') + ', signed off');
    };
    vm.history = function (p) { var d = vm.hd[p.user_id]; return d && d.history ? d.history : []; };
    vm.openFlight = function (p, f, tab) {
        if (f.check && f.record_id) { vm.recFind(f.check.lesson_id, f.record_id, { check: { title: f.check.title }, who: p.name, tab: tab }); return; }
        vm.recOpen(null, { who: p.name, note: { what: f.lesson ? f.lesson.name : 'A lesson on a course', on: f.on, instructor: f.instructor } });
    };
    /* a hirer's level: never changed in one tap — choosing another opens "why" (admins / super admins; owner, 16 Nov) */
    vm.lvPick = {};
    vm.pickLevel = function (p, v) {
        if (String(v) === String(p.level_id)) { vm.hl = null; return; }
        vm.hl = { uid: p.user_id, to: +v, why: vm.hl && vm.hl.uid === p.user_id ? vm.hl.why : '', rec: vm.hl && vm.hl.uid === p.user_id ? vm.hl.rec : '', err: false };
    };
    vm.cancelLevel = function (p) { vm.hl = null; vm.lvPick[p.user_id] = String(p.level_id); };
    vm.due2 = function (p) { var N = vm.lv(vm.hl.to), lc = p.standing.last_check; return lc && +N.months ? McFmt.addMonths(lc.on, +N.months) : null; };
    vm.saveLevel = function (p) {
        var h = vm.hl;
        if (!String(h.why || '').trim()) { h.err = true; return; }
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.hirerLevel(vm.club, p.user_id, { level_id: h.to, reason: h.why.trim(), asked_by: +h.rec || null }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { if (d && d.field === 'reason') { h.err = true; ToastService.handledInline(); return; } K.failed(d); return; }
            var L = vm.lv(h.to);
            ToastService.success(p.name + ' is now ' + L.name + ': ' + vm.rule(L) + '.', 'Kept with your reason.');
            vm.hl = null; delete vm.hd[p.user_id];
            load().then(function () { vm.lvPick[p.user_id] = String(h.to); if (vm.hp === p.user_id) { detail(p.user_id); } });
        });
    };
    /* aircraft types (when the club keeps currency by type) */
    vm.typeKind = function (y) { return y.ok ? 'ok' : y.out ? 'lapsed' : y.on ? 'on' : 'no'; };
    vm.typeIcon = function (y) { var k = vm.typeKind(y); return k === 'ok' ? 'fa-check' : k === 'lapsed' ? 'fa-exclamation-triangle' : k === 'on' ? 'fa-user-graduate' : 'fa-plus'; };
    vm.typeOf = function (t) { return vm.types.filter(function (x) { return x.type === t; })[0] || null; };
    vm.typeFrom = function (t) { return vm.types.filter(function (x) { return (vm.cover[x.type] || []).indexOf(t) > -1; }).map(function (x) { return x.type; }).join(' or '); };
    vm.typeWords = function (y) {
        var co = vm.typeOf(y.type);
        if (y.ok) { return y.until && y.until < '9999' ? 'until ' + McFmt.date(y.until) : 'current'; }
        if (y.out) { return 'needs a dual flight in a ' + (vm.typeFrom(y.type) || y.type); }
        if (y.on) { return 'on the checkout course'; }
        return co && co.checkout ? 'not checked out' : 'no checkout course yet';
    };
    vm.typeClick = function (p, y) {
        var co = vm.typeOf(y.type);
        if ((y.out || y.on) && co && co.checkout) { $state.go('dashboard.v2.mc_course', { course_id: co.checkout.course_id, tab: 'students' }); return; }
        var k = 'enr:' + p.user_id + '|' + y.type;
        vm.ask = vm.ask === k ? null : k;
    };
    vm.askType = function (p) { var a = String(vm.ask || ''); return a.indexOf('enr:' + p.user_id + '|') === 0 ? a.split('|')[1] : null; };
    vm.enrolOn = function (p, t) {
        var co = vm.typeOf(t);
        if (!co || !co.checkout || vm.busy) { return; }
        vm.busy = true;
        McCrsData.enrol(vm.club, co.checkout.course_id, { user_ids: [p.user_id] }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not enrolled'); return; }
            vm.ask = null; delete vm.hd[p.user_id]; detail(p.user_id);
            ToastService.success(p.name + ' is enrolled on ' + co.checkout.short + '.', 'Their first lesson can be booked with an instructor.');
            load();
        });
    };
    vm.holds = function (p, t, remove) {
        if (vm.busy) { return; }
        vm.busy = true;
        (remove ? McCrsData.unheld(vm.club, p.user_id, t) : McCrsData.held(vm.club, p.user_id, t)).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d); return; }
            vm.ask = null; delete vm.hd[p.user_id]; detail(p.user_id);
            ToastService.success(remove ? 'Taken back: ' + p.name + ' no longer holds the ' + t + ' checkout here.' : p.name + ' holds the ' + t + ' checkout, recorded as held before ToAviate.', remove ? '' : 'They are current on the ' + t + ' once a dual flight in date counts for it.');
            load();
        });
    };
    vm.held = function (p) { var d = vm.hd[p.user_id]; return d && d.held ? d.held : []; };
    vm.book = function () { $state.go('dashboard.bookings'); };
    vm.sendQ = function (p, check) {
        var q = check && (check.before || []).filter(function (r) { return r.kind === 'q'; })[0];
        if (!q || vm.busy) { return; }
        vm.busy = true;
        McCrsData.share({ item_type: 'questionnaire', item_id: q.id, student_ids: [p.user_id], attach_type: 'lesson', attach_id: check.lesson_id, timing: 'pre', send_email: 1, message: '' }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not sent'); return; }
            ToastService.success('“' + q.title + '” sent to ' + p.name + ', to answer before the flight', '');
        });
    };
    vm.nextFor = function (p) { var s = p.standing.k, L = vm.lv(p.level_id); return s === 'rusty' ? vm.brk : vm.chk(L.check_lesson_id); };
    vm.qBefore = function (c) { return c ? (c.before || []).filter(function (r) { return r.kind === 'q'; })[0] || null : null; };

    /* ── the checks ── */
    vm.checkUsed = function (c) { return vm.levels.filter(function (l) { return l.check_lesson_id === c.lesson_id; }); };
    vm.checkQs = function (c) { return (c.before || []).concat(c.after || []).filter(function (r) { return r.kind === 'q'; }); };
    vm.checkMats = function (c) { return (c.before || []).concat(c.after || []).filter(function (r) { return r.kind === 'm'; }).length; };
    vm.checkBrief = function (c) { var n = K.briefCount(c); return n ? K.plural(n, 'point') : 'not written'; };
    vm.openCheck = function (c, tab) { $state.go('dashboard.v2.mc_lesson', { course_id: vm.set.course_id, lesson_id: c.lesson_id, tab: tab || null }); };
    vm.openQuiz = function (r) { $state.go('dashboard.v2.mc_questionnaire', { questionnaire_id: r.id }); };
    vm.addCheck = function () { vm.dlg = { k: 'check' }; vm.x = { title: '', resets: 'timer', err: false }; };
    vm.closeDlg = function () { if (!vm.busy) { vm.dlg = null; } if (vm.rec) { vm.recClose(); } };
    vm.saveCheck = function () {
        var x = vm.x;
        if (!String(x.title || '').trim()) { x.err = true; return; }
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.lessonAdd(vm.club, { course_id: vm.set.course_id, title: x.title.trim(), kind: 'dual' }).then(function (d) {
            if (!d || d.success === false) { vm.busy = false; K.failed(d, 'The check was not added'); return; }
            var go = function () { vm.busy = false; vm.dlg = null; ToastService.success(x.title.trim() + ' added. Say what the instructor looks at.', ''); $state.go('dashboard.v2.mc_lesson', { course_id: vm.set.course_id, lesson_id: d.lesson_id, tab: 'items' }); };
            if (x.resets === 'recent') { McCrsData.hirerSettings(vm.club, { break_lesson_id: d.lesson_id }).then(go); } else { go(); }
        });
    };
    vm.setup = function () {
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.hirersSetup(vm.club).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Not set up'); return; }
            ToastService.success('Solo hirers set up: four levels and three checks to make your own', '');
            load();
        });
    };

    /* ── levels and rules ── */
    function res(d) { return d && d.success !== false ? { ok: true } : { ok: false, field: d && ({ name: 't', who_for: 'd', check_lesson_id: 'chk', months: 'm', break_days: 'r', colour: 'colour' })[d.field], message: K.err(d) }; }
    function after(p) { return p.then(function (d) { var r = res(d); if (r.ok) { load(); } else { ToastService.handledInline(); } return r; }); }
    function levelOpts() {
        var chk = vm.timers.length ? vm.timers.map(function (c) { return { v: String(c.lesson_id), t: c.title }; }) : [{ v: '', t: 'No check yet' }];
        return { key: 'levels', noun: 'level', add: 'Add a level', sortable: true, readonly: !vm.can.manage,
            blank: function () { return { t: '', d: '', chk: vm.timers.length ? String(vm.timers[0].lesson_id) : '', m: '6', r: '28', colour: '#0ea5e9', n: 0 }; },
            keep: function (r) { return r.why_not || ''; },
            cols: [{ k: 't', label: 'Level', w: 'minmax(96px, 0.6fr)', req: 1, ph: 'Blue', type: 'level', colour: 'colour', max: 40 },
                { k: 'd', label: 'Who it is for', w: '1.5fr', ph: 'New to the club, or newly licensed', max: 255 },
                { k: 'chk', label: 'The check', w: '1fr', type: 'pick', noun: 'check', icon: 'fa-clipboard-check', list: chk },
                { k: 'm', label: 'How often', w: '0.9fr', type: 'pick', noun: 'interval', icon: 'fa-clock', list: K.pickList([[3, 'Every 3 months'], [6, 'Every 6 months'], [12, 'Every 12 months'], [24, 'Every 24 months'], [0, 'No timer']]) },
                { k: 'r', label: 'A check flight after', w: '1.1fr', type: 'pick', noun: 'limit', icon: 'fa-history', list: K.pickList([[14, '14 days without flying'], [21, '21 days without flying'], [28, '28 days without flying'], [42, '6 weeks without flying'], [60, '60 days without flying'], [90, '90 days without flying'], [0, 'No limit']]) },
                { k: 'n', label: 'Hirers', w: '0.5fr', lock: 1, read: function (r) { return K.plural(+r.n || 0, 'hirer'); } },
                { k: 'colour', label: 'Colour', type: 'swatch', swatches: K.LV_COLS, editOnly: 1, wide: 1 }],
            save: function (x, row) {
                var body = { name: x.t, who_for: x.d || '', check_lesson_id: +x.chk || null, months: +x.m || null, break_days: +x.r || null, colour: x.colour || '#0ea5e9' };
                return after(row ? McCrsData.levelPut(vm.club, row.id, body) : McCrsData.levelAdd(vm.club, body));
            },
            del: function (row) { return after(McCrsData.levelDel(vm.club, row.id)); },
            move: function () { return McCrsData.levelOrder(vm.club, vm.levelRows.map(function (r) { return r.id; })).then(function (d) { var r = res(d); if (!r.ok) { K.failed(d, 'The order was not saved'); } return r; }); } };
    }
    function settings(body, words, undo) {
        McCrsData.hirerSettings(vm.club, body).then(function (d) {
            if (!d || d.success === false) { if (undo) { undo(); } K.failed(d); return; }
            if (words) { ToastService.success(words, ''); }
            load();
        });
    }
    vm.setStart = function (v) { var L = vm.lv(+v); settings({ start_level_id: +v }, 'A new solo hirer now starts at ' + L.name); };
    vm.setStop = function () { var v = vm.stop; settings({ stop_when_out: v ? 1 : 0 }, v ? 'Solo bookings are now stopped for a hirer who is out of currency' : 'Nothing is stopped: a hirer who is out of currency is warned', function () { vm.stop = !v; }); };
    vm.setByType = function () { var v = vm.byType; settings({ by_type: v ? 1 : 0 }, v ? 'Currency is now kept by aircraft type' : 'One club solo currency: types are checked by hand', function () { vm.byType = !v; }); };
    vm.others = function (x) { return vm.types.filter(function (t) { return t.type !== x.type; }); };
    vm.doneTypes = function (p) { return ((p.standing && p.standing.cover) || []).filter(function (y) { return y.held || y.finished; }); };
    vm.covers = function (x, t) { return (vm.cover[x] || []).indexOf(t) > -1; };
    vm.toggleCover = function (x, t) {
        var c = (vm.cover[x] || [x]).slice(), i = c.indexOf(t);
        if (i > -1) { c.splice(i, 1); } else { c.push(t); }
        if (c.indexOf(x) < 0) { c.unshift(x); }
        var all = angular.copy(vm.cover); all[x] = c;
        vm.cover = all;
        settings({ type_cover: all }, 'A dual flight in a ' + x + (i > -1 ? ' no longer counts for the ' : ' now also counts for the ') + t);
    };
    vm.makeCheckout = function (t) {
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.createCourse(vm.club, { title: t + ' checkout', short_title: t + ' checkout' }).then(function (d) {
            if (!d || d.success === false) { vm.busy = false; K.failed(d, 'Not created'); return; }
            McCrsData.updateCourse(vm.club, d.course_id, { checkout_type: t, description: 'Type checkout for a licensed pilot: flown with an instructor before hiring the ' + t + ' on their own.' }).then(function () {
                vm.busy = false;
                ToastService.success(t + ' checkout created: finishing it checks a pilot out on the ' + t + '.', 'Add its lessons.');
                $state.go('dashboard.v2.mc_course', { course_id: d.course_id, tab: 'lessons' });
            });
        });
    };
    vm.openCourse = function (id, tab) { $state.go('dashboard.v2.mc_course', { course_id: id, tab: tab || null }); };

    function onKey(e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && (vm.dlg || vm.rec) && !$window.document.querySelector('.ta-combo--open')) { $scope.$evalAsync(vm.closeDlg); }
    }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $document[0].removeEventListener('keydown', onKey); });
}
