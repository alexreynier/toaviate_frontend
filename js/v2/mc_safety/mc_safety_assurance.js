/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Safety › checks, members, posts and the auditor's view (package `safety`; safety-assurance.js SA):
   meetings, instructors & students, the emergency plan, to acknowledge, bulletins, safety documents, people & posts, the
   auditor's view (+ the evidence pack). And the member side's additions on My Account → Safety (SfyMemberController):
   "Safety: yours to do", "Look up a reference", "Who to ring in an emergency".
   Views views/v2/mc_safety/meetings.html … auditor.html, _assurance_dlgs.html, _member_*.html. States in mc_safety.js.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ meetings (GET meetings; POST meetings · meeting/{id}/{held|minutes|close}) ═════════════ */
app.controller('McSafetyMeetingsController', McSafetyMeetingsController);
McSafetyMeetingsController.$inject = ['$scope', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'SfyActionForm', 'McFmt'];
function McSafetyMeetingsController($scope, $stateParams, ToastService, SfyPage, SfyData, SfyModel, SfyActionForm, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'meetings');
    SfyActionForm.attach(vm);
    vm.okText = 'No meeting is waiting for its minutes';
    vm.open = +$stateParams.open || null;
    vm.flash = vm.open;
    function apply(d) { vm.rows = d.meetings || []; }
    vm.load = function () { return vm.loadInto(SfyData.meetings(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.toggle = function (m) { vm.open = vm.open === m.id ? null : m.id; };
    vm.came = function (m) { return (m.here || []).length; };
    function fresh(d, words) { if (d && d.success !== false) { if (d.meetings) { apply(d); } vm.wrote(d); if (words) { ToastService.success(words); } } else if (d) { vm.refused(d); } return d; }
    vm.newMeet = function () {
        var am = vm.home && vm.home.posts && vm.home.posts.am;
        vm.openForm({ wide: true, icon: 'fa-users', eyebrow: 'Plan a meeting', title: 'A safety meeting', sub: '', go: 'Plan it',
            vals: { title: 'Safety review board', when: McFmt.addDays(McFmt.today(), 30), chair: am ? String(am.id) : String((vm.me && vm.me.user_id) || '') },
            fields: [{ k: 'title', label: 'What it is', type: 'text', req: true, max: 255 }, { k: 'when', api: 'meeting_date', label: 'When', type: 'when', req: true },
                { k: 'where', api: 'location', label: 'Where', type: 'text', opt: true, ph: 'Briefing room 1', max: 255 },
                { k: 'chair', api: 'chair_user_id', label: 'Who chairs it', type: 'person', req: true, msg: 'Choose who chairs it' },
                { k: 'agenda', label: 'To talk about', type: 'area', opt: true, max: 4000 }],
            save: function (v) { return SfyData.addMeeting(vm.club, { title: String(v.title).trim(), meeting_date: v.when, location: String(v.where || '').trim(), chair_user_id: +v.chair || null, agenda: String(v.agenda || '').trim() }); },
            ok: function (d) { fresh(d); var m = (vm.rows || []).slice().sort(function (a, b) { return +b.id - +a.id; })[0]; if (m) { vm.open = m.id; vm.flash = m.id; ToastService.success(m.ref + ' planned for ' + McFmt.date(m.at) + '.'); } } });
    };
    vm.minutes = function (m) {
        var here = (m.here || []).filter(function (p) { return p && p.id; }).map(function (p) { return String(p.id); });
        var sorry = (m.sorry || []).filter(function (p) { return p && p.id; }).map(function (p) { return String(p.id); });
        vm.openForm({ wide: true, icon: 'fa-pen', eyebrow: 'Write the minutes', title: m.title, sub: m.ref + ' · ' + M.fDT(m.at), go: 'Save the minutes',
            vals: { minutes: m.minutes || '', here: here, sorry: sorry },
            fields: [{ k: 'minutes', label: 'What was decided', type: 'area', req: true, msg: 'A few lines on what was decided', max: 50000 },
                { k: 'here', label: 'Who came', type: 'people', opt: true, noun: 'member' }, { k: 'sorry', label: 'Sent apologies', type: 'people', opt: true, noun: 'member' }],
            fx: [[null, 'quiet', 'Add each thing somebody agreed to do as an action: it then has an owner and a date.']],
            save: function (v) {
                var att = (v.here || []).map(function (id) { return { user_id: +id, attended: 1, apologies: 0 }; }).concat((v.sorry || []).filter(function (id) { return (v.here || []).indexOf(id) < 0; }).map(function (id) { return { user_id: +id, attended: 0, apologies: 1 }; }));
                return SfyData.meetingAct(vm.club, m.id, 'minutes', { minutes: String(v.minutes).trim(), attendees: att });
            },
            ok: function (d) { fresh(d, 'Minutes saved.'); vm.open = m.id; vm.flash = m.id; } });
    };
    vm.close = function (m) { SfyData.meetingAct(vm.club, m.id, 'close', {}).then(function (d) { fresh(d, m.ref + ' closed.'); }); };
    vm.addAct = function (m) { vm.actionForm({ source_ref: m.ref, title: m.ref, sub: m.title }, function () { vm.load(); }); };
    vm.load();
}

/* ═════════════ instructors & students (GET oversight; POST papers · checks · students · student/{id}/status) ═════════════ */
app.controller('McSafetyOversightController', McSafetyOversightController);
McSafetyOversightController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyOversightController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'oversight');
    vm.okText = 'Every instructor’s papers are in date';
    vm.tab = $stateParams.ov === 'stud' || $state.current.name === 'dashboard.v2.mc_safety_oversight' && $stateParams.ov === 'students' ? 'stud' : 'inst';
    vm.open = +$stateParams.open || null;
    vm.openS = null;
    vm.STU_T = M.STU_T; vm.STU_ST = M.STU_ST; vm.CHK_R = M.CHK_R;
    function apply(d) {
        vm.d = d;
        vm.ins = d.instructors || [];
        vm.studs = d.students || [];
        vm.studOpen = vm.studs.filter(function (s) { return s.status !== 'closed'; }).length;
        vm.insList = vm.ins.map(function (i) { return { v: String(i.user.id), t: i.user.name, s: vm.postsOf(i.user) || 'Instructor', av: { code: M.initials(i.user.name) } }; });
    }
    vm.load = function () { return vm.loadInto(SfyData.oversight(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.setTab = function (t) { vm.tab = t; };
    vm.toggle = function (i) { vm.open = vm.open === i.user.id ? null : i.user.id; };
    vm.toggleS = function (s) { vm.openS = vm.openS === s.id ? null : s.id; };
    vm.first = function (i) { return i.first ? M.pill(i.first.st) : { cls: 'ta-pill--muted', ic: 'fa-question', label: 'No papers' }; };
    vm.lastCheck = function (i) { var c = (i.checks || [])[0]; return c ? c.type + ', ' + McFmt.date(c.at) : 'None on record'; };
    vm.chk = function (c) { return M.tri(M.CHK_R[c.result] || M.CHK_R.pending); };
    vm.stu = function (s) { return M.tri(M.STU_ST[s.status] || M.STU_ST.open); };
    vm.ins4 = function (uid) { $state.go('dashboard.v2.mc_instructor', { user_id: uid }); };
    function fresh(d, words, keep) { if (d && d.success !== false) { if (d.instructors || d.students) { apply(d); } vm.wrote(d); if (words) { ToastService.success(words); } if (keep) { keep(); } } else if (d) { vm.refused(d); } return d; }
    vm.newCheck = function (uid) {
        vm.openForm({ icon: 'fa-clipboard-check', eyebrow: 'Record a check', title: uid ? (vm.ins.filter(function (i) { return +i.user.id === +uid; })[0] || { user: { name: 'An instructor' } }).user.name : 'An instructor’s check', sub: 'Flown with you', go: 'Record it',
            vals: { who: uid ? String(uid) : '', type: 'Standardisation', res: 'pass', at: McFmt.today() },
            fields: [{ k: 'who', api: 'instructor_user_id', label: 'The instructor', type: 'person', list: vm.insList, noun: 'instructor', req: true, msg: 'Choose the instructor' },
                { k: 'type', api: 'check_type', label: 'What kind', type: 'pick', opts: M.CHK_T },
                { k: 'res', api: 'result', label: 'How it went', type: 'pick', opts: [['pass', 'Passed'], ['partial', 'Passed, with points to work on'], ['fail', 'Not passed']] },
                { k: 'at', api: 'check_date', label: 'When it was flown', type: 'when', req: true, dopts: { allowPast: true } },
                { k: 'note', api: 'notes', label: 'Notes', type: 'area', opt: true, max: 4000 }],
            fx: [[null, 'quiet', 'The next one is due a year after it was flown.']],
            save: function (v) { vm.lastIns = v.who; return SfyData.addCheck(vm.club, { instructor_user_id: +v.who, check_type: v.type, result: v.res, check_date: v.at, notes: String(v.note || '').trim() }); },
            ok: function (d) { vm.tab = 'inst'; vm.open = +vm.lastIns || vm.open; fresh(d, 'Check recorded.'); } });
    };
    vm.newPaper = function (i) {
        vm.openForm({ icon: 'fa-id-card', eyebrow: 'Add a paper', title: i.user.name, sub: 'Something that runs out', go: 'Add it',
            vals: { type: 'Medical' },
            fields: [{ k: 'type', api: 'record_type', label: 'What it is', type: 'pick', opts: M.PAPER_T },
                { k: 'label', api: 'record_label', label: 'Its name', type: 'text', opt: true, ph: 'For example: Class 2 medical', max: 255 },
                { k: 'no', api: 'reference_number', label: 'Its number', type: 'text', opt: true, max: 100 },
                { k: 'exp', api: 'expiry_date', label: 'Runs out', type: 'when', req: true, msg: 'When does it run out?' }],
            save: function (v) { vm.lastExp = v.exp; return SfyData.addPaper(vm.club, { instructor_user_id: +i.user.id, record_type: v.type, record_label: String(v.label || '').trim(), reference_number: String(v.no || '').trim(), expiry_date: v.exp }); },
            ok: function (d) { vm.open = i.user.id; fresh(d, 'Added. It runs out ' + McFmt.date(vm.lastExp) + '.'); } });
    };
    vm.dropPaper = function (i, p) {
        SfyData.delPaper(vm.club, p.id).then(function (d) { vm.confirm = null; vm.open = i.user.id; fresh(d, '“' + (p.label || p.type) + '” taken off the club’s record. It stays in the history.'); });
    };
    vm.newStu = function () {
        vm.openForm({ wide: true, icon: 'fa-user-graduate', eyebrow: 'A note about a student', title: 'For the safety team only', sub: 'The student doesn’t see it', go: 'Add the note',
            vals: { type: 'supervision', sup: false },
            fields: [{ k: 'who', api: 'student_user_id', label: 'The student', type: 'person', noun: 'member', req: true, msg: 'Choose the student' },
                { k: 'type', api: 'record_type', label: 'What kind', type: 'pick', opts: Object.keys(M.STU_T).map(function (k) { return [k, M.STU_T[k]]; }) },
                { k: 'title', label: 'In a few words', type: 'text', req: true, max: 255 },
                { k: 'text', api: 'details', label: 'What happened, and what you want done', type: 'area', opt: true, max: 4000 },
                { k: 'sup', api: 'requires_supervision', label: 'Needs extra supervision', type: 'yes', hint: 'Instructors see a flag on this student’s bookings, not the reason.' }],
            save: function (v) { return SfyData.addStudent(vm.club, { student_user_id: +v.who, record_type: v.type, title: String(v.title).trim(), details: String(v.text || '').trim(), requires_supervision: !!v.sup }); },
            ok: function (d) { vm.tab = 'stud'; fresh(d, 'Noted. Only the safety team sees it.'); } });
    };
    vm.stuSt = function (s, st) {
        SfyData.studentStatus(vm.club, s.id, { status: st }).then(function (d) { vm.openS = s.id; fresh(d, st === 'closed' ? 'Closed.' + (s.supervision ? ' The flag is off ' + String(s.student ? s.student.name : '').split(' ')[0] + '’s bookings.' : '') : 'Still being watched.'); });
    };
    vm.load();
}

/* ═════════════ the emergency plan (GET erp; POST contacts · drills · drill/{id}/done; PUT contact/{id} · contacts/order; DELETE contact/{id}) ═════════════ */
app.controller('McSafetyErpController', McSafetyErpController);
McSafetyErpController.$inject = ['$scope', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyErpController($scope, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'erp');
    vm.okText = 'A practice run was held in the last year';
    function apply(d) { vm.d = d; vm.contacts = (d.contacts || []).slice().sort(function (a, b) { return (+a.order || 0) - (+b.order || 0); }); vm.drills = d.drills || []; }
    /* the full plan = the club's Safety document of the kind "Emergency response plan" (doc_type ERP; in force first, a draft
       next, never a withdrawn one). undefined while the documents read is out or when it failed (nothing is said), null = the
       club has none (say so, and where to add it) */
    vm.plan = undefined;
    function findPlan() {
        if (!vm.club) { return; }
        SfyData.docs(vm.club).then(function (d) {
            if (!d || d.success === false) { return; }
            var rows = (d.docs || []).filter(function (x) { return x.type === 'ERP' && x.status !== 'archived'; });
            vm.plan = rows.filter(function (x) { return x.status === 'active'; })[0] || rows[0] || null;
        });
    }
    vm.openPlan = function () { if (vm.plan) { vm.go('docs', { open: vm.plan.id }); } else { vm.go('docs'); } };
    vm.load = function () { findPlan(); return vm.loadInto(SfyData.erp(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.drillSt = function (x) { return x.st ? M.pill(x.st) : M.tri(M.DRILL_ST[x.status] || M.DRILL_ST.planned); };
    function fresh(d, words) { if (d && d.success !== false) { if (d.contacts || d.drills) { apply(d); } vm.wrote(d); if (words) { ToastService.success(words); } } else if (d) { vm.refused(d); } return d; }
    function contactForm(c) {
        vm.openForm({ icon: 'fa-phone-alt', eyebrow: c ? 'Change a contact' : 'Add a contact', title: c ? c.name : 'Somebody to ring', sub: 'In an emergency', go: c ? 'Save' : 'Add them',
            vals: c ? { name: c.name, role: c.role || '', phone: c.phone, email: c.email || '', note: c.notes || '' } : {},
            fields: [{ k: 'name', label: 'Who', type: 'text', req: true, ph: 'A person or an organisation', max: 255 }, { k: 'role', label: 'What for', type: 'text', opt: true, max: 255 },
                { k: 'phone', label: 'Phone number', type: 'text', req: true, msg: 'A number to ring', max: 50 }, { k: 'email', label: 'Email', type: 'text', opt: true, max: 255 },
                { k: 'note', api: 'notes', label: 'Anything to know', type: 'text', opt: true, ph: 'For example: any hour', max: 255 }],
            fx: c ? [] : [[null, 'quiet', 'It goes last in the list; every member can open the list from My Account → Safety.']],
            save: function (v) {
                var body = { name: String(v.name).trim(), role: String(v.role || '').trim(), phone: String(v.phone).trim(), email: String(v.email || '').trim(), notes: String(v.note || '').trim() };
                return c ? SfyData.saveContact(vm.club, c.id, body) : SfyData.addContact(vm.club, body);
            },
            ok: function (d) { fresh(d, c ? 'Saved.' : 'Added, last in the list.'); } });
    }
    vm.newContact = function () { contactForm(null); };
    vm.editContact = function (c) { contactForm(c); };
    vm.dropContact = function (c) { SfyData.delContact(vm.club, c.id).then(function (d) { vm.confirm = null; fresh(d, c.name + ' taken off the list.'); }); };
    vm.moveContact = function (c, dir) {
        var ids = vm.contacts.map(function (x) { return +x.id; }), i = ids.indexOf(+c.id), j = i + dir;
        if (j < 0 || j >= ids.length) { return; }
        ids.splice(i, 1); ids.splice(j, 0, +c.id);
        SfyData.orderContacts(vm.club, ids).then(function (d) { fresh(d); });
    };
    vm.newDrill = function () {
        vm.openForm({ wide: true, icon: 'fa-clipboard-list', eyebrow: 'A practice run', title: 'Plan one, or write one up', sub: '', go: 'Save',
            vals: { when: McFmt.addDays(McFmt.today(), 14) },
            fields: [{ k: 'title', label: 'What you will pretend has happened', type: 'text', req: true, ph: 'For example: an aircraft is overdue from a solo flight', max: 255 },
                { k: 'when', api: 'exercise_date', label: 'When', type: 'when', req: true }, { k: 'scen', api: 'scenario', label: 'How it will run', type: 'area', opt: true, max: 4000 },
                { k: 'who', api: 'participants', label: 'Who took part', type: 'text', opt: true, max: 1000 },
                { k: 'learned', api: 'lessons_learned', label: 'What you learned', type: 'area', opt: true, hint: 'Fill this in once it has been held.', max: 4000 }],
            save: function (v) { return SfyData.addDrill(vm.club, { title: String(v.title).trim(), exercise_date: v.when, scenario: String(v.scen || '').trim(), participants: String(v.who || '').trim(), lessons_learned: String(v.learned || '').trim() }); },
            ok: function (d) { fresh(d, (vm.form && vm.form.vals && vm.form.vals.learned) ? 'Written up. The year’s practice run is done.' : 'Saved.'); } });
    };
    vm.drillDone = function (x) {
        vm.openForm({ wide: true, icon: 'fa-check', eyebrow: 'It was held', title: x.title, sub: 'Write it up while it is fresh', go: 'Save the write-up',
            fields: [{ k: 'who', api: 'participants', label: 'Who took part', type: 'text', opt: true, max: 1000 }, { k: 'learned', api: 'lessons_learned', label: 'What you learned', type: 'area', req: true, msg: 'What would you do differently?', max: 4000 }],
            save: function (v) { return SfyData.drillDone(vm.club, x.id, { participants: String(v.who || '').trim(), lessons_learned: String(v.learned).trim() }); },
            ok: function (d) { fresh(d, 'Written up. The year’s practice run is done.'); } });
    };
    vm.load();
}

/* ═════════════ to acknowledge — bulletins, safety documents and club documents in ONE list (GET acks · ack/{key}; POST remind; PUT date) ═════════════ */
app.controller('McSafetyAcksController', McSafetyAcksController);
McSafetyAcksController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyAcksController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'acks');
    vm.okText = 'Nothing is past its date';
    vm.dlgView = 'views/v2/mc_safety/_assurance_dlgs.html';
    vm.kf = 'all';
    vm.open = $stateParams.open || null;
    vm.flash = vm.open;
    vm.ppl = {};
    vm.tab = 'not';
    vm.KIND = M.ACK_KIND;
    function key(a) { return (a.st && a.st.key) || 'open'; }
    function inF(a, k) { var s = key(a); return k === 'all' ? true : k === 'late' ? s === 'late' : k === 'open' ? s !== 'done' && s !== 'ok' : (s === 'done' || s === 'ok'); }
    function apply(d) {
        vm.d = d; vm.rows = d.acks || [];
        vm.chips = [['all', 'All', vm.rows.length], ['late', 'Overdue', vm.rows.filter(function (a) { return inF(a, 'late'); }).length], ['open', 'Still collecting', vm.rows.filter(function (a) { return inF(a, 'open'); }).length], ['done', 'Everyone has', vm.rows.filter(function (a) { return inF(a, 'done'); }).length]];
        build();
        if (vm.open) { var x = vm.rows.filter(function (a) { return a.key === vm.open; })[0]; if (x) { vm.loadPpl(x); } }
    }
    function build() { vm.list = (vm.rows || []).filter(function (a) { return inF(a, vm.kf); }); }
    vm.load = function () { return vm.loadInto(SfyData.acks(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.setKf = function (k) { vm.kf = k; vm.open = null; build(); };
    vm.toggle = function (a) { vm.open = vm.open === a.key ? null : a.key; if (vm.open) { vm.tab = 'not'; vm.all = false; vm.find = ''; vm.loadPpl(a); } };
    vm.pct = function (a) { return a.of ? Math.round(a.done / a.of * 100) : 0; };
    vm.meterCls = function (a) { var t = a.st && a.st.tone; return t === 'bad' ? 'ta-meter--bad' : t === 'warn' ? 'ta-meter--warn' : t === 'good' ? 'ta-meter--good' : ''; };
    vm.left = function (a) { return Math.max(0, (+a.of || 0) - (+a.done || 0)); };
    /* who has confirmed, opened, not opened: names and the day only */
    vm.loadPpl = function (a) { SfyData.ackPeople(vm.club, a.key, {}).then(function (d) { if (d && d.success !== false) { vm.ppl[a.key] = d; } }); };
    vm.setTab = function (t) { vm.tab = t; vm.all = false; };
    vm.tiles = function (a) {
        var p = vm.ppl[a.key], c = p ? p.counts : { done: a.done, open: a.opened, not: a.not_opened };
        if (!a._tiles || a._tc !== JSON.stringify([c, vm.tab])) {
            a._tc = JSON.stringify([c, vm.tab]);
            a._tiles = [{ act: 1, av: 'done', on: vm.tab === 'done', icon: 'fa-check-circle', k: 'Confirmed', v: c.done || 0 }, { act: 1, av: 'open', on: vm.tab === 'open', icon: 'fa-envelope-open', k: 'Opened, not confirmed', v: c.open || 0 },
                { act: 1, av: 'not', on: vm.tab === 'not', icon: 'fa-envelope', k: 'Not opened', v: c.not || 0 }];
        }
        return a._tiles;
    };
    vm.names = function (a) {
        var p = vm.ppl[a.key]; if (!p) { return []; }
        var l = (p.people && p.people[vm.tab]) || [], q = String(vm.find || '').trim().toLowerCase();
        if (q) { l = l.filter(function (x) { return String(x.name).toLowerCase().indexOf(q) > -1; }); }
        return vm.all || q ? l : l.slice(0, 8);
    };
    vm.namesN = function (a) { var p = vm.ppl[a.key]; return p && p.people && p.people[vm.tab] ? p.people[vm.tab].length : 0; };
    vm.openThing = function (a) {
        if (a.kind === 'cdoc') { $state.go('dashboard.v2.mc_documents', { document_id: a.entity_id }); return; }
        if (a.kind === 'bulletin') { $state.go('dashboard.v2.mc_safety_bulletins', { open: a.entity_id }); return; }
        $state.go('dashboard.v2.mc_safety_docs', {});
    };
    vm.askAck = function () { vm.dlg = 'ask'; };
    vm.askGo = function (k) { vm.dlg = null; if (k === 'cdoc') { $state.go('dashboard.v2.mc_documents', {}); } else { vm.go(k); } };
    vm.dateForm = function (a) {
        vm.openForm({ icon: 'fa-calendar-alt', eyebrow: 'Change the date', title: a.title, sub: a.due ? 'Asked for by ' + McFmt.date(a.due) : 'No date', go: 'Save the date',
            vals: { due: a.due || McFmt.addDays(McFmt.today(), 14) },
            fields: [{ k: 'due', api: 'due_date', label: 'Confirm by', type: 'when', opt: true, dopts: { allowPast: false } }],
            fx: [[null, 'ok', 'The ' + vm.left(a) + ' who have not confirmed see the new date on their list.']],
            save: function (v) { vm.lastDue = v.due || null; return SfyData.ackDate(vm.club, a.key, { due_date: v.due || null }); },
            ok: function (d) { if (d.acks) { apply(d); } vm.open = a.key; vm.flash = a.key; ToastService.success((vm.lastDue ? 'Now by ' + McFmt.date(vm.lastDue) : 'No date now') + (a.due ? ' (it was ' + McFmt.date(a.due) + ').' : '.')); } });
    };
    vm.remind = function (a) { vm.rm = a; vm.dlg = 'remind'; };
    /* the server sends one reminder per member per thing per day (sms_safety_notices), so a second Remind on the same day e-mails
       nobody: the dialog and the toast say so (E2E 22 Nov 2026: they said "25 now, the rest within the hour" again) */
    vm.remindedToday = function (a) { return !!(a && a.reminded && String(a.reminded).slice(0, 10) === McFmt.today()); };
    vm.remindGo = function () {
        var a = vm.rm, left = vm.left(a), again = vm.remindedToday(a);
        vm.fly('Reminding ' + left + ' members', a.title, ['Finding who has not confirmed', again ? 'Checking who was reminded today' : 'Sending the emails', 'Done'], function () { return SfyData.ackRemind(vm.club, a.key); }).then(function (d) {
            if (d && d.success === false) { vm.refused(d, d.error === 'NOTHING_TO_DO' ? 'Nobody to remind' : null); return; }
            if (d.acks) { apply(d); }
            vm.open = a.key; vm.flash = a.key; vm.loadPpl(a);
            if (again && !d.emailed_now) { ToastService.success('Already reminded today', 'Nobody gets a second email about it on the same day. Remind them again tomorrow.'); return; }
            ToastService.success((d.reminded || left) + ' members reminded.', d.emailed_now != null && d.reminded > d.emailed_now ? d.emailed_now + ' emailed now, the rest within the hour.' : '');
        });
    };
    vm.load();
}

/* ═════════════ bulletins (GET bulletins; POST bulletins · bulletin/{id}/{publish|withdraw}) ═════════════ */
app.controller('McSafetyBulletinsController', McSafetyBulletinsController);
McSafetyBulletinsController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyBulletinsController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'bulletins');
    vm.okText = 'Nothing is waiting';
    vm.dlgView = 'views/v2/mc_safety/_assurance_dlgs.html';
    vm.q = '';
    vm.open = +$stateParams.open || null;
    vm.flash = vm.open;
    vm.BUL_T = M.BUL_T; vm.BUL_IC = M.BUL_IC;
    function apply(d) { vm.d = d; vm.rows = d.bulletins || []; vm.members = d.members || 0; build(); }
    function build() { var q = String(vm.q || '').trim().toLowerCase(); vm.list = (vm.rows || []).filter(function (b) { return !q || (b.title + ' ' + (M.BUL_T[b.type] || '')).toLowerCase().indexOf(q) > -1; }); }
    vm.build = build;
    vm.load = function () { return vm.loadInto(SfyData.bulletins(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.toggle = function (b) { vm.confirm = null; vm.open = vm.open === b.id ? null : b.id; };
    vm.pct = function (a) { return a && a.of ? Math.round(a.done / a.of * 100) : 0; };
    vm.meterCls = function (a) { var t = a && a.st && a.st.tone; return t === 'bad' ? 'ta-meter--bad' : t === 'warn' ? 'ta-meter--warn' : t === 'good' ? 'ta-meter--good' : ''; };
    vm.shows = function (b) { return (b.valid_from ? 'from ' + McFmt.date(b.valid_from) : b.published_at ? 'from ' + McFmt.date(b.published_at) : 'once published') + (b.valid_until ? ' until ' + McFmt.date(b.valid_until) : ', with no end'); };
    function fresh(d, words) { if (d && d.success !== false) { if (d.bulletins) { apply(d); } vm.wrote(d); if (words) { ToastService.success(words); } } else if (d) { vm.refused(d); } return d; }
    vm.newBul = function () {
        vm.openForm({ wide: true, icon: 'fa-pen', eyebrow: 'Write a bulletin', title: 'Something every member should know', sub: 'Saved as a draft first', go: 'Save the draft',
            vals: { type: 'safety_bulletin', ack: false },
            fields: [{ k: 'type', api: 'bulletin_type', label: 'What kind', type: 'pick', opts: Object.keys(M.BUL_T).map(function (k) { return [k, M.BUL_T[k], M.BUL_IC[k]]; }) },
                { k: 'title', label: 'Title', type: 'text', req: true, msg: 'Give it a title', max: 255 },
                { k: 'body', label: 'What you want to say', type: 'area', req: true, msg: 'Write the bulletin', max: 4000 },
                // E42 (owner, 22 Nov 2026): "Start showing it on", as the classic form had (valid_from; members see "Upcoming" until then)
                { k: 'from', api: 'valid_from', label: 'Start showing it on', type: 'when', opt: true, dopts: { allowPast: false }, ph: 'As soon as it is published', hint: 'Members see it as “Upcoming” until then. Its email goes out on that day.' },
                { k: 'until', api: 'valid_until', label: 'Stop showing it', type: 'when', opt: true, dopts: { allowPast: false } },
                { k: 'ack', api: 'requires_ack', label: 'Members confirm they have read it', type: 'yes', hint: 'You choose the date when you publish.' }],
            fx: [[null, 'quiet', 'Nobody sees a draft. You publish it from the list.']],
            save: function (v) { return SfyData.addBulletin(vm.club, { bulletin_type: v.type, title: String(v.title).trim(), body: String(v.body).trim(), valid_from: v.from || null, valid_until: v.until || null, requires_ack: !!v.ack }); },
            ok: function (d) { fresh(d, 'Saved as a draft. Nobody sees it until you publish.'); vm.open = d.bulletin_id; vm.flash = d.bulletin_id; } });
    };
    vm.pubDays = [[7, 'A week'], [14, '2 weeks'], [30, 'A month']];
    // a bulletin that starts showing on a later day (E42): it reads "Shows from …", and its email goes out on that day
    vm.pub = function (b) {
        var later = b.valid_from && String(b.valid_from).slice(0, 10) > McFmt.today() ? String(b.valid_from).slice(0, 10) : null;
        vm.pb = { b: b, ack: !!b.requires_ack, days: 14, email: true, later: later };
        vm.pb.delta = [['Status', 'Draft', later ? 'Shows from ' + McFmt.dayLong(later) : 'Showing']]; vm.dlg = 'pub';
    };
    vm.pubDue = function () { return McFmt.addDays(McFmt.today(), vm.pb.days); };
    vm.pubGo = function () {
        var P = vm.pb, b = P.b;
        vm.fly('Publishing', b.title, ['Putting it on every member’s Safety page', P.email ? (P.later ? 'The emails go out on ' + McFmt.dayLong(P.later) : 'Sending the emails (with the hourly run)') : 'No emails', P.ack ? 'Adding it to “To acknowledge”' : 'Done'], function () {
            return SfyData.bulletinAct(vm.club, b.id, 'publish', { requires_ack: !!P.ack, due_date: P.ack ? vm.pubDue() : null, email: !!P.email });
        }).then(function (d) { if (d && d.success === false) { vm.refused(d); return; } if (d.bulletins) { apply(d); } vm.open = b.id; vm.flash = b.id; ToastService.success('Published to ' + (vm.members || 'every') + ' members.' + (d.asked ? ' ' + d.asked + ' asked to confirm.' : '')); });
    };
    vm.withdraw = function (b) { SfyData.bulletinAct(vm.club, b.id, 'withdraw', {}).then(function (d) { vm.confirm = null; fresh(d, 'Withdrawn. Members no longer see it.'); }); };
    vm.seeAcks = function (b) { $state.go('dashboard.v2.mc_safety_acks', { open: b.ack.key }); };
    vm.load();
}

/* ═════════════ safety documents (GET docs · doc/{id}/file; POST docs · doc/{id}/{version|live}) ═════════════ */
app.controller('McSafetyDocsController', McSafetyDocsController);
McSafetyDocsController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyDocsController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'docs');
    vm.okText = 'Nothing is waiting';
    vm.open = +$stateParams.open || null;
    vm.flash = vm.open;
    vm.docType = M.docType;
    function apply(d) { vm.d = d; vm.rows = d.docs || []; }
    vm.load = function () { return vm.loadInto(SfyData.docs(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.toggle = function (x) { vm.open = vm.open === x.id ? null : x.id; };
    vm.pct = function (a) { return a && a.of ? Math.round(a.done / a.of * 100) : 0; };
    vm.meterCls = function (a) { var t = a && a.st && a.st.tone; return t === 'bad' ? 'ta-meter--bad' : t === 'warn' ? 'ta-meter--warn' : t === 'good' ? 'ta-meter--good' : ''; };
    function fresh(d, words) { if (d && d.success !== false) { if (d.docs) { apply(d); } vm.wrote(d); if (words) { ToastService.success(words); } } else if (d) { vm.refused(d, d.error === 'NEEDS_VERSION' ? 'Add its first version first' : null); } return d; }
    vm.newDoc = function () {
        vm.openForm({ icon: 'fa-book', eyebrow: 'Add a document', title: 'A manual the club runs on', sub: 'It starts as a draft: the file comes with its first version', go: 'Add it',
            fields: [{ k: 'type', api: 'doc_type', label: 'What kind', type: 'pick', req: true, opts: M.DOC_T.map(function (t) { return [t, M.DOC_W[t] || t]; }), msg: 'Choose one' },
                { k: 'title', label: 'Its title', type: 'text', req: true, max: 255 }, { k: 'who', api: 'owner_user_id', label: 'Who looks after it', type: 'person', opt: true, none: 'Nobody named' }],
            save: function (v) { return SfyData.addDoc(vm.club, { doc_type: v.type, title: String(v.title).trim(), owner_user_id: +v.who || null }); },
            ok: function (d) { fresh(d, 'Added as a draft.'); vm.open = d.doc_id; vm.flash = d.doc_id; } });
    };
    vm.newVer = function (x) {
        var cur = x.current, nv = cur ? (parseFloat(cur.label) ? (parseFloat(cur.label) + 0.1).toFixed(1) : '') : '1.0';
        vm.openForm({ wide: true, icon: 'fa-file-upload', eyebrow: cur ? 'A new version' : 'Its first version', title: x.title, sub: cur ? 'Version ' + cur.label + ' is in force' : 'It comes into force today', go: 'Bring it into force',
            vals: { label: nv, ack: !!x.requires_ack, due: McFmt.addDays(McFmt.today(), 30) },
            file: { label: 'Choose the file', hint: 'A PDF, or a document' },
            fields: [{ k: 'label', api: 'version_label', label: 'Version', type: 'text', req: true, max: 12 },
                { k: 'sum', api: 'change_summary', label: 'What changed', type: 'area', req: true, msg: 'Say what changed: members read this line', max: 4000 },
                { k: 'ack', label: 'Members confirm they have read it', type: 'yes', hint: 'Everyone is asked again, for this version.' },
                { k: 'due', api: 'due_date', label: 'Confirm by', type: 'when', opt: true, dopts: { allowPast: false } }],
            fx: cur ? [[null, 'ok', '<b>Version ' + String(cur.label).replace(/[<>&"]/g, '') + ' is kept</b> and can still be opened; it is marked as replaced.'], [null, 'quiet', 'Members see the new version at once.']] : [[null, 'quiet', 'Members see it at once.']],
            save: function (v) {
                var f = vm.form.file, body = { version_label: String(v.label).trim(), change_summary: String(v.sum).trim(), ack: !!v.ack, due_date: v.ack ? (v.due || null) : null };
                if (!f.raw) { return SfyData.docAct(vm.club, x.id, 'version', body); }
                return SfyData.upload(f.raw).then(function (u) {
                    if (!u.success) { return { success: false, message: u.message }; }
                    body.temp_path = u.temp_path; body.file_name = u.name;
                    return SfyData.docAct(vm.club, x.id, 'version', body);
                });
            },
            ok: function (d) { vm.open = x.id; vm.flash = x.id; var y = (d.docs || []).filter(function (z) { return +z.id === +x.id; })[0]; fresh(d, 'Version ' + ((y && y.current && y.current.label) || '') + ' is in force.' + (d.asked ? ' ' + d.asked + ' members are asked to confirm it.' : '') + (y && y.earlier && y.earlier.length ? ' The one it replaces is kept.' : '')); } });
    };
    vm.live = function (x) { SfyData.docAct(vm.club, x.id, 'live', {}).then(function (d) { fresh(d, '“' + x.title + '” is in force from today.'); }); };
    vm.openVer = function (x, v) { SfyData.docFile(vm.club, x.id, v ? v.id : (x.current ? x.current.id : 0)).then(function (d) { vm.showFile(d, x.title + (v ? ', version ' + v.label : '')); }); };
    vm.load();
}

/* ═════════════ people & posts (GET posts · post/{key}/held; PUT post/{key} · posts/org · posts/tell) ═════════════ */
app.controller('McSafetyPostsController', McSafetyPostsController);
McSafetyPostsController.$inject = ['$scope', '$stateParams', '$timeout', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyPostsController($scope, $stateParams, $timeout, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'posts');
    vm.dlgView = 'views/v2/mc_safety/_assurance_dlgs.html';
    vm.wideDlg = { hand: 1 };
    vm.flash = $stateParams.post || null;
    vm.HELD = [['reports', 'open report', 'open reports', 'fa-exclamation-triangle'], ['risks', 'open risk', 'open risks', 'fa-th'], ['findings', 'finding to fix', 'findings to fix', 'fa-clipboard-list'], ['actions', 'action to do', 'actions to do', 'fa-tasks']];
    vm.ORG = [['ATO', 'Approved (ATO)'], ['DTO', 'Declared (DTO)'], ['none', 'Neither']];
    function apply(d) {
        vm.d = d;
        vm.cards = (d.posts || []).map(function (p) {
            var meta = M.post(p.key) || { ic: 'fa-user', can: [], none: '' }, h = p.holder;
            var held = h && h.held ? vm.HELD.filter(function (t) { return h.held[t[0]]; }).map(function (t) { return { ic: t[3], w: McFmt.plural(h.held[t[0]], t[1], t[2]) }; }) : [];
            return { key: p.key, t: p.title, does: p.does, ic: meta.ic, can: meta.can, none: meta.none, h: h && h.live !== false ? h : null, gone: h && h.live === false ? h : null, held: held,
                also: h && h.also ? h.also.map(function (k) { var x = M.post(k); return x ? x.t.toLowerCase() : k; }).join(', ') : '' };
        });
        vm.empty = vm.cards.filter(function (c) { return !c.h; }).length;
        vm.org = angular.copy(d.org || { type: 'none', ref: '' });
        vm.orgRef = vm.org.ref || '';
        vm.tell = angular.copy(d.tell || {});
        // Q69 (21 Nov 2026): the new-report e-mail goes to the safety manager post holder: with the post empty nobody gets it
        vm.smEmpty = !vm.cards.some(function (c) { return c.key === 'sm' && c.h; });
        vm.canChange = !!(d.can && d.can.change);
        vm.history = (d.history || []).slice(0, 12);
        if (vm.flash) { $timeout(function () { var el = document.getElementById('sfy-post-' + vm.flash); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); } }, 300); }
    }
    vm.load = function () { return vm.loadInto(SfyData.posts(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    function fresh(d, words) { if (d && d.success !== false) { if (d.posts) { apply(d); } vm.wrote(d); if (words) { ToastService.success(words); } } else if (d) { vm.refused(d); } return d; }
    /* each switch and the organisation save as they are chosen */
    vm.setOrg = function (t) { if (!vm.canChange || vm.org.type === t) { return; } var was = vm.org.type; vm.org.type = t; SfyData.saveOrg(vm.club, { org_type: t }).then(function (d) { if (d && d.success === false) { vm.org.type = was; } fresh(d, 'Saved.'); }); };
    vm.saveRef = function () { SfyData.saveOrg(vm.club, { org_type: vm.org.type, caa_approval_ref: String(vm.orgRef || '').trim() }).then(function (d) { fresh(d, 'Saved.'); }); };
    vm.setTell = function (k) { var body = {}; body[k] = !!vm.tell[k]; SfyData.saveTell(vm.club, body).then(function (d) { if (d && d.success === false) { vm.tell[k] = !vm.tell[k]; } fresh(d, 'Saved.'); }); };
    vm.orgWords = function () { var t = vm.org && vm.org.type; return t === 'ATO' ? 'Approved by the CAA: a safety management system is required, and it is audited.' : t === 'DTO' ? 'Declared to the CAA: lighter rules, the same tools.' : 'Not a training organisation. The same tools, for the club’s own good.'; };

    /* ── change who holds a post: asks first and shows what moves (SA.overlay 'hand') ── */
    vm.hand = function (c) {
        var old = c.h ? c.h.user : null;
        vm.hd = { c: c, old: old, to: '', move: { reports: true, risks: true, findings: false, actions: false }, held: null, err: '', error: '', busy: false };
        vm.loadPeople().then(function () {
            vm.hd.list = vm.people.map(function (p) { return angular.extend({}, p, { off: old && p.v === String(old.id) ? 'Holds this post today' : undefined }); });
        });
        vm.hd.list = vm.people.slice();
        if (old) { SfyData.held(vm.club, c.key, old.id).then(function (d) { if (vm.hd && d && d.held) { vm.hd.held = d.held; vm.hdPlan(); } }); }
        vm.hdPlan();
        vm.dlg = 'hand';
    };
    vm.hdNone = { v: '0', t: 'Nobody for now', s: 'Leave the post empty', ic: 'fa-user-slash' };
    vm.hdTo = function () { vm.hd.err = ''; vm.hdPlan(); };
    vm.hdName = function () { var H = vm.hd; if (!H || !H.to) { return ''; } if (H.to === '0') { return 'Nobody'; } return vm.nameOf(H.to) || 'them'; };
    vm.hdFirst = function () { return String(vm.hdName()).split(' ')[0]; };
    vm.hdGroups = function () { var H = vm.hd; return H && H.held ? vm.HELD.filter(function (t) { return (H.held[t[0]] || []).length; }) : []; };
    vm.hdTotal = function () { var H = vm.hd; return H && H.held ? vm.HELD.reduce(function (s, t) { return s + (H.held[t[0]] || []).length; }, 0) : 0; };
    vm.hdMoving = function () { var H = vm.hd; return H && H.held && H.to && H.to !== '0' ? vm.HELD.reduce(function (s, t) { return s + (H.move[t[0]] ? (H.held[t[0]] || []).length : 0); }, 0) : 0; };
    vm.hdPlan = function () {
        var H = vm.hd; if (!H) { return; }
        var c = H.c, old = H.old, of = old ? String(old.name).split(' ')[0] : '', moving = vm.hdMoving(), total = vm.hdTotal(), to = H.to;
        H.delta = to ? [[c.t, old ? old.name : 'Nobody', to === '0' ? 'Nobody' : vm.hdName()]].concat(moving ? [['Open items that move', '', moving + ' of ' + total]] : []) : [];
        var keeps = old && ((vm.d.posts || []).filter(function (p) { return p.key !== c.key && p.holder && p.holder.user && +p.holder.user.id === +old.id; }).length > 0);
        H.fx = !to ? [] : [[to === '0' ? 'fa-user-slash' : 'fa-key', to === '0' ? 'careful' : 'ok', to === '0' ? '<b>Nobody holds the post.</b>' + (c.key === 'sm' ? ' New reports wait on the worklist.' : '') : '<b>' + vm.esc(vm.hdFirst()) + ' can open the Safety pages</b> from today, without being a club admin.']]
            .concat(old ? [[keeps ? 'fa-check' : 'fa-lock', keeps ? 'quiet' : 'careful', keeps ? vm.esc(of) + ' keeps the Safety pages: they still hold another post.' : '<b>' + vm.esc(of) + ' no longer opens the Safety pages through this post</b> (unless they are a club admin). They keep what is still in their name, under My Account → Safety.'],
                ['fa-history', 'quiet', 'Everything ' + vm.esc(of) + ' did keeps ' + vm.esc(of) + '’s name and date. The change of post is kept too, with yours.']] : [])
            .concat([['fa-envelope', 'ok', (old && to !== '0' ? 'Both are told' : to === '0' ? vm.esc(of) + ' is told' : vm.esc(vm.hdFirst()) + ' is told') + ', with the list of what moved.']]);
        H.go = !to ? 'Choose somebody first' : to === '0' ? 'Leave the post empty' : 'Make ' + vm.hdFirst() + ' the ' + c.t.toLowerCase() + (moving ? ' and move ' + McFmt.plural(moving, 'item') : '');
    };
    vm.hdItems = function (k) { var l = (vm.hd && vm.hd.held && vm.hd.held[k]) || []; return l.slice(0, 2).map(function (x) { return x.title; }).join(' · ') + (l.length > 2 ? ' and ' + (l.length - 2) + ' more' : ''); };
    vm.handGo = function () {
        var H = vm.hd; if (!H) { return; }
        if (!H.to) { H.err = 'Choose who'; return; }
        var c = H.c, to = H.to, old = H.old, name = vm.hdName();
        var steps = to === '0' ? ['Taking ' + String(old ? old.name : '').split(' ')[0] + ' off the post', 'Changing who can open Safety', 'Telling them'] : ['Changing the post', H.held && vm.hdMoving() ? 'Moving the open items' : 'Opening the Safety pages to ' + String(name).split(' ')[0], 'Telling ' + (old ? 'both of them' : String(name).split(' ')[0])];
        vm.fly(to === '0' ? 'Leaving the post empty' : name + ', ' + c.t.toLowerCase(), old ? 'Taking over from ' + old.name : '', steps, function () {
            return SfyData.handOver(vm.club, c.key, { user_id: +to, move: H.move, note: '' });
        }).then(function (d) {
            if (d && d.success === false) { vm.dlg = 'hand'; H.error = vm.M.err(d); return; }
            if (d.posts) { apply(d); }
            vm.flash = c.key;
            var mv = d.moved ? (d.moved.reports || 0) + (d.moved.risks || 0) + (d.moved.findings || 0) + (d.moved.actions || 0) : 0;
            ToastService.success(to === '0' ? 'Nobody is the ' + c.t.toLowerCase() + ' now.' : name + ' is the ' + c.t.toLowerCase() + (mv ? '. ' + McFmt.plural(mv, 'open item') + ' moved.' : '.'));
        });
    };
    vm.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); };
    vm.load();
}

/* ═════════════ the auditor's view (GET auditor · auditor/pack) — read only ═════════════ */
app.controller('McSafetyAuditorController', McSafetyAuditorController);
McSafetyAuditorController.$inject = ['$scope', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyAuditorController($scope, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'auditor');
    vm.back = { state: 'dashboard.v2.mc_safety', label: 'Safety' };
    vm.nowTime = McFmt.time(new Date().getHours() + ':' + ('0' + new Date().getMinutes()).slice(-2));
    function apply(d) {
        vm.a = d;
        vm.orgLine = !d.club || d.club.org_type === 'none' || !d.club.org_type ? 'Not a training organisation' : (d.club.org_type === 'ATO' ? 'Approved training organisation' : 'Declared training organisation') + ' · ' + (d.club.caa_ref || 'no reference');
        var r = d.reports || {}, rk = d.risks || {}, au = d.audits || {}, al = d.actions_late || {}, pp = d.papers || {}, mt = d.meetings || {}, dc = d.documents || {}, ch = d.changes || {}, erp = d.erp || {}, ps = d.posts || {};
        var drillOld = !erp.last_drill || McFmt.daysFrom(erp.last_drill) < -365;
        vm.ev = {
            posts: { v: ps.vacant ? McFmt.plural(ps.vacant, 'post') + ' empty' : 'All five posts are held', tone: ps.vacant ? 'warn' : '' },
            papers: { v: pp.count ? pp.count + ' running out within 90 days' : 'All in date', tone: pp.out ? 'bad' : pp.count ? 'warn' : '' },
            reports: { v: (r.in_12_months || 0) + ' in 12 months · ' + (r.closed || 0) + ' closed · ' + (r.open || 0) + ' open' + (r.not_picked_up ? ' · ' + r.not_picked_up + ' not picked up' : ''), tone: r.not_picked_up ? 'warn' : '' },
            risks: { v: (rk.open || 0) + ' open · ' + (rk.high || 0) + ' still high or extreme' + (rk.reviews_late ? ' · ' + McFmt.plural(rk.reviews_late, 'review') + ' overdue' : ''), tone: rk.reviews_late ? 'warn' : '' },
            audits: { v: McFmt.plural(au.count || 0, 'audit') + ' · ' + (au.findings_open || 0) + ' findings open', tone: (au.rows || []).some(function (f) { return f.type_word === 'Level 1'; }) ? 'warn' : '' },
            late: { v: al.count ? al.count + ' of ' + (al.open || 0) + ' open actions' : 'None', tone: al.count ? 'bad' : '' },
            meetings: { v: (mt.held || 0) + ' held in 12 months', tone: '' },
            docs: { v: dc.acks_late ? McFmt.plural(dc.acks_late, 'request') + ' past its date' : 'Up to date', tone: dc.acks_late ? 'warn' : '' },
            changes: { v: McFmt.plural((ch.rows || []).length, 'change') + ' · last practice run ' + (erp.last_drill ? McFmt.date(erp.last_drill) : 'never'), tone: drillOld ? 'warn' : '' }
        };
    }
    vm.icon = function (e, ic) { return e && e.tone ? ic : 'fa-check'; };
    vm.iconCls = function (e) { return e && e.tone === 'warn' ? 'ta-card__icon--warn' : e && e.tone === 'bad' ? 'ta-card__icon--bad' : 'ta-card__icon--done'; };
    vm.load = function () { return vm.loadInto(SfyData.auditor(vm.club), apply); };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.pack = function () {
        vm.fly('Making the evidence pack', 'A PDF of this page, as it stands now', ['Gathering twelve months of records', 'Leaving out every reporter’s name', 'Stamping it with today and your name'], function () { return SfyData.pack(vm.club); })
            .then(function (d) {
                if (d && d.success === false) { vm.refused(d, 'The pack wasn’t made'); return; }
                vm.packed = d;
                ToastService.success('The evidence pack is ready.');
            });
    };
    vm.openPack = function () { if (vm.packed) { vm.showFile(vm.packed, vm.packed.file_name || 'Evidence pack'); } };
    vm.load();
}

/* ═════════════ the member side (My Account → Safety, the hot js/v2/safety page): mounted by ng-include in its views ═════════════
   <div ng-controller="SfyMemberController as sm" ng-include="'views/v2/mc_safety/_member_work.html'"> — "Safety: yours to do"
   (GET sms/v2/my_work, POST sms/v2/my_actions/{id}/done), "Who to ring in an emergency" (GET sms/v2/emergency_contacts) and "Look
   up a reference" (GET sms/v2/lookup). The club is the page's own (vm.club_id of SafetyV2Controller, read through the scope). */
app.controller('SfyMemberController', SfyMemberController);
SfyMemberController.$inject = ['$scope', 'ToastService', 'SfyData', 'SfyModel', 'McFmt'];
function SfyMemberController($scope, ToastService, SfyData, SfyModel, McFmt) {
    var sm = this, M = SfyModel, lastClub = null;
    sm.F = McFmt;
    sm.pill = M.pill;
    sm.work = null; sm.contacts = null; sm.look = { ref: '', busy: false, res: null, err: '' };
    sm.dlg = null;
    function club() { var v = $scope.vm; return v && v.club_id ? +v.club_id : null; }
    function load() {
        var c = club(); if (!c) { return; }
        lastClub = c;
        SfyData.member.myWork(c).then(function (d) {
            if (!d || d.success === false) { sm.work = null; return; }
            var ac = d.actions || [], open = ac.filter(function (a) { return !a.done; });
            sm.work = { actions: ac, open: open, findings: d.findings || [], reports: d.reports || [], papers: d.papers || [] };
            sm.any = ac.length + sm.work.findings.length + sm.work.reports.length + sm.work.papers.length > 0;
        });
        SfyData.member.contacts(c).then(function (d) {
            var cl = d && d.clubs ? d.clubs.filter(function (x) { return +x.club_id === c; })[0] || d.clubs[0] : null;
            sm.contacts = cl ? (cl.contacts || []).slice().sort(function (a, b) { return (+a.order || 0) - (+b.order || 0); }) : [];
        });
    }
    $scope.$watch(function () { return club(); }, function (c) { if (c && c !== lastClub) { load(); } });
    sm.toggle = function (a) { sm.open = sm.open === a.id ? null : a.id; };
    sm.doneDlg = function (a) { sm.dn = { kind: 'done', x: a, t: a.title, sub: a.ref + (a.due_date ? ' · due ' + McFmt.date(a.due_date) : ''), evidence: '', err: '', busy: false }; sm.dlg = 'done'; };
    sm.fixedDlg = function (f) { sm.dn = { kind: 'fixed', x: f, t: f.title, sub: f.ref, evidence: '', err: '', busy: false }; sm.dlg = 'fixed'; };
    sm.noteDlg = function (r) { sm.dn = { kind: 'note', x: r, t: r.title, sub: r.ref + ' · the person who sent it never sees your note', evidence: '', err: '', busy: false }; sm.dlg = 'note'; };
    sm.close = function () { if (sm.dn && sm.dn.busy) { return; } sm.dlg = null; };
    sm.doneGo = function () {
        var D = sm.dn; if (!D || D.busy) { return; }
        var text = String(D.evidence || '').trim();
        if (!text) { D.err = D.kind === 'note' ? 'Write a line or two' : 'Say what was done: “done” is not enough for an auditor'; return; }
        D.busy = true;
        var x = D.x, c = +x.club_id || club(),
            p = D.kind === 'done' ? SfyData.member.done(x.id, { evidence: text })
                : D.kind === 'fixed' ? SfyData.findingAct(c, x.id, 'fixed', { evidence: text }) : SfyData.act(c, x.key || x.ref, 'note', { text: text });
        p.then(function (d) {
            D.busy = false;
            if (!d || d.success === false) { D.err = M.err(d); if (ToastService.handledInline) { ToastService.handledInline(); } return; }
            sm.dlg = null;
            ToastService.success(D.kind === 'done' ? 'Done. The safety team has been told.' : D.kind === 'fixed' ? 'Sent for sign-off.' : 'Note added for the safety team.');
            load();
        });
    };
    sm.lookup = function () {
        // Q70 (21 Nov 2026): a hazard's reference ends in four letters / numbers (HAZ-2026-0041-K7QD); spaces, lower case and a
        // pasted dash are fine (the server tidies them the same way); somebody else's anonymous report needs the whole reference
        var L = sm.look, ref = String(L.ref || '').trim().toUpperCase().replace(/[\s_‐-―−]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
        L.err = ''; L.res = null;
        if (!/^(HAZ|OCC)-\d{4}-\d+(-[A-Z0-9]{4,8})?$/.test(ref)) { L.err = 'A reference looks like HAZ-2026-0041-K7QD or OCC-2026-0007.'; return; }
        L.busy = true;
        SfyData.member.lookup(ref, club()).then(function (d) {
            L.busy = false;
            if (!d || d.success === false) { L.err = d && d.error === 'NOT_FOUND' ? 'There is no report with that reference that you can read. Check the letters and numbers, the last four too.' : M.err(d); return; }
            L.res = d.report;
            var x = M.REP_ST[d.report.status_key] || M.REP_ST.received;
            L.res._pill = { cls: 'ta-pill--' + x[0], ic: x[1], label: d.report.status_label };
        });
    };
}
