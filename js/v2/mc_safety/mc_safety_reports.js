/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Safety › Reports and ONE report's life (package `safety`; safety-reports.js SR.vReports / SR.vReport).
   States in mc_safety.js; shell + API in SfyPage / SfyData. Views views/v2/mc_safety/reports.html, report.html, _report_dlgs.html.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ Reports: hazards and occurrences in ONE list (GET reports?status&kind&category&q) ═════════════ */
app.controller('McSafetyReportsController', McSafetyReportsController);
McSafetyReportsController.$inject = ['$scope', '$state', '$stateParams', '$timeout', 'SfyPage', 'SfyData', 'SfyModel'];
function McSafetyReportsController($scope, $state, $stateParams, $timeout, SfyPage, SfyData, SfyModel) {
    var vm = this, M = SfyModel, timer = null, seq = 0;
    SfyPage.init(vm, $scope, 'reports');
    vm.okText = 'Every open report has somebody and is moving';
    var KIND = { hazard: 'hazard', haz: 'hazard', occurrence: 'occurrence', occ: 'occurrence' };
    vm.f = { status: ['received', 'under_review', 'action_taken', 'closed'].indexOf($stateParams.status) > -1 ? $stateParams.status : 'all', kind: KIND[$stateParams.kind] || 'all', category: '', q: '' };
    vm.cats = M.CATS.map(function (c) { return { v: c, t: c }; });
    vm.rows = null;
    vm.KINDS = [['all', 'Both'], ['hazard', 'Hazards'], ['occurrence', 'Occurrences']];

    function shape(r) {
        var occ = r.kind === 'occurrence', closed = +r.stage === 6;
        r._ic = { ic: occ ? 'fa-bolt' : 'fa-exclamation-triangle', cls: closed ? '' : occ ? 'ta-ic--warn' : 'ta-ic--brand' };
        r._sub = [r.ref, r.category, M.fDT(r.at).split(',')[0], r.anonymous ? 'Anonymous' : (r.reporter ? r.reporter.name : '')].filter(Boolean).join(' · ');
        r._pill = M.repPill(r);
        r._risk = r.after || r.risk || null;
        r._next = r.next || { tone: '', label: '' };
        r._closed = closed;
        return r;
    }
    vm.load = function () {
        var my = ++seq;
        vm.st.loading = true;
        return SfyData.reports(vm.club, { status: vm.f.status, kind: vm.f.kind, category: vm.f.category, q: vm.f.q }).then(function (d) {
            if (my !== seq) { return; }
            vm.st.loading = false;
            if (!d || d.success === false) { vm.st.error = d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') ? null : M.err(d); if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { vm.st.locked = M.err(d); } return; }
            vm.st.error = null;
            vm.d = d;
            vm.rows = (d.reports || []).map(shape);
            var c = d.counts || {};
            vm.chips = [['all', 'All', c.all || 0], ['received', 'Received', c.received || 0], ['under_review', 'Under review', c.under_review || 0], ['action_taken', 'Action taken', c.action_taken || 0], ['closed', 'Closed', c.closed || 0]];
            vm.none = !vm.f.q && !vm.f.category && vm.f.status === 'all' && vm.f.kind === 'all' && !(c.all || 0);
            vm.canRecord = !d.can || d.can.record !== false;
        });
    };
    vm.retry = function () { vm.st.error = null; vm.reloadHome(true); vm.load(); };
    vm.setSt = function (k) { vm.f.status = k; vm.load(); };
    vm.setKind = function (k) { vm.f.kind = k; vm.load(); };
    vm.setCat = function () { vm.load(); };
    vm.typed = function () { if (timer) { $timeout.cancel(timer); } timer = $timeout(vm.load, 300); };
    vm.reset = function () { vm.f = { status: 'all', kind: 'all', category: '', q: '' }; vm.load(); };
    vm.open = function (r) { $state.go('dashboard.v2.mc_safety_report', { ref: r.ref || r.key }); };
    $scope.$on('$destroy', function () { if (timer) { $timeout.cancel(timer); } });
    vm.load();
}

/* ═════════════ ONE report: its whole life on one page (GET report/{key}; POST report/{key}/{action}) ═════════════ */
app.controller('McSafetyReportController', McSafetyReportController);
McSafetyReportController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt', 'McFleet'];
function McSafetyReportController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, McFmt, McFleet) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'report');
    vm.dlgView = 'views/v2/mc_safety/_report_dlgs.html';
    vm.wideDlg = { assess: 1 };
    vm.key = $stateParams.ref || '';
    vm.r = null;
    vm.back = { state: 'dashboard.v2.mc_safety_reports', label: 'Reports' };
    vm.stages = M.STAGES.slice(1);

    function first(name) { return String(name || '').split(' ')[0] || 'the reporter'; }
    function openActs(r) { return (r.actions || []).filter(function (a) { return !a.done && a.status !== 'cancelled' && a.status !== 'completed' && !(a.st && a.st.key === 'done'); }); }
    function apply(r) {
        vm.r = r;
        var occ = r.kind === 'occurrence', stage = +r.stage || 1, oa = openActs(r), mor = r.mor && r.mor.required && r.mor.state !== 'reported' ? r.mor : null;
        vm.act = !!(r.can && r.can.act);
        vm.occ = occ;
        vm.first = r.anonymous ? 'The reporter' : first(r.reporter && r.reporter.name);
        vm.kindWords = occ ? 'Occurrence' + (r.occurrence && r.occurrence.type ? ' · ' + String(M.OCC_TYPE[r.occurrence.type] || r.occurrence.type).toLowerCase() : '') : 'Hazard';
        vm.sub = vm.kindWords + ' · step ' + stage + ' of 6, ' + String(M.STAGES[stage] || '').toLowerCase();
        vm.rp = M.repPill(r);
        vm.stageCls = function (i) { var n = i + 1; return n < stage || stage === 6 ? 'done' : n === stage ? 'now' : 'todo'; };
        vm.openActs = oa;
        vm.mor = mor;
        vm.sevN = occ && r.occurrence ? M.sevN(r.occurrence.severity) : 0;
        vm.inv = (occ && r.occurrence && r.occurrence.investigation) || null;
        /* the one sentence that says what it is waiting for, and the ONE button that does it (SR.nextWords / SR.nextBtn) */
        var w = { b: '', t: '' }, btn = null;
        if (stage < 6) {
            if (mor) {
                w.b = 'This must be reported to the CAA within 72 hours of it happening:';
                w.t = ' by ' + M.fDT(mor.due_at) + (mor.state === 'late' ? ' (the 72 hours have run out).' : '.') + ' File it on the CAA’s reporting portal, then record its reference here.';
                btn = { k: 'mor', t: 'Record the CAA report', ic: 'fa-landmark' };
            } else if (stage === 1) {
                w.b = 'Nobody has picked this up.';
                w.t = ' It came in ' + McFmt.inDays(McFmt.daysFrom(r.at)) + '. Whoever picks it up owns it until it is closed, and ' + (r.anonymous ? 'the reporter' : vm.first) + ' sees “Under review”.';
                btn = { k: 'pickup', t: 'Pick it up', ic: 'fa-hand-paper' };
            } else if (stage === 2) { w.b = 'Next: assess the risk.'; w.t = ' How likely is it to cause harm, and how bad would that be?'; btn = { k: 'assess', t: 'Assess the risk', ic: 'fa-th' }; }
            else if (stage === 3) { w.b = 'Next: agree what will be done about it,'; w.t = ' who will do it, and by when.'; btn = { k: 'addAct', t: 'Add an action', ic: 'fa-plus' }; }
            else if (stage === 4) {
                if (oa.length) { w.b = McFmt.plural(oa.length, 'action') + ' still open.'; w.t = ' When they are done, score the risk again to see whether they worked.'; btn = { k: 'done', t: 'Mark an action done', ic: 'fa-check', a: oa[0] }; }
                else { w.b = 'Every action is done.'; w.t = ' Score the risk again: did they work?'; btn = { k: 'after', t: 'Score the risk again', ic: 'fa-th' }; }
            } else { w.b = 'The risk has come down.'; w.t = ' If it has stayed down, close the report and tell ' + (r.anonymous ? 'the reporter' : vm.first) + ' what changed.'; btn = { k: 'close', t: 'Close it', ic: 'fa-check-double' }; }
        }
        vm.words = w;
        vm.next = vm.act ? btn : null;
        vm.nextWarn = !!(mor || stage === 1);
        vm.days = Math.max(0, Math.round(((McFmt.pd(String((r.closed && r.closed.at) || McFmt.today()).slice(0, 10)) - McFmt.pd(String(r.at).slice(0, 10))) / 86400000)));
        vm.tl = (r.timeline || []).map(function (e) { return { d: McFmt.day(e.at), w: e.w, by: e.by ? e.by.name : (r.anonymous ? 'The reporter' : '') }; });
        vm.nextLine = stage < 6 && r.next ? r.next.label : '';
        vm.riskBtn = !vm.act || stage < 2 || stage >= 6 ? '' : !r.risk ? 'Assess the risk' : stage >= 4 ? (r.after ? 'Change the “after” score' : 'Score it after the actions') : 'Change the score';
        vm.down = r.risk && r.after ? (r.risk.score > r.after.score ? 'Down from ' + r.risk.score + ' to ' + r.after.score + '.' : r.risk.score === r.after.score ? 'The same as before: ' + r.after.score + '.' : 'Up from ' + r.risk.score + ' to ' + r.after.score + '.') : '';
        vm.ac = null;
        if (r.plane && r.plane.registration) {
            vm.ac = { reg: r.plane.registration, type: '', c: '' };
            McFleet.list(vm.club).then(function (l) { var a = (l || []).filter(function (x) { return +x.id === +r.plane.id; })[0]; if (a && vm.ac) { vm.ac.type = a.type; vm.ac.c = a.c; } });
        }
    }
    vm.load = function () {
        vm.st.loading = true;
        return SfyData.report(vm.club, vm.key).then(function (d) {
            vm.st.loading = false;
            if (!d || d.success === false) {
                if (d && d.error === 'NOT_FOUND') { vm.missing = true; return; }
                if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { vm.st.locked = M.err(d); return; }
                vm.st.error = M.err(d); return;
            }
            vm.st.error = null;
            apply(d.report);
        });
    };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    /* a POST report/{key}/{action} that answers with the fresh page */
    function act(a, body, okWords) {
        return SfyData.act(vm.club, vm.r.key || vm.key, a, body).then(function (d) {
            if (d && d.success !== false && d.report) { apply(d.report); vm.wrote(d); if (okWords) { ToastService.success(okWords); } }
            return d;
        });
    }
    function plain(d) { if (d && d.success === false) { vm.refused(d); } return d; }

    vm.doNext = function () {
        var b = vm.next; if (!b) { return; }
        if (b.k === 'pickup') { vm.pickup(); } else if (b.k === 'assess') { vm.assess('before'); } else if (b.k === 'after') { vm.assess('after'); } else if (b.k === 'addAct') { vm.addAct(); }
        else if (b.k === 'done') { vm.actDone(b.a); } else if (b.k === 'mor') { vm.morForm(); } else if (b.k === 'close') { vm.closeRep(); }
    };
    vm.pickup = function () { act('pickup', {}, 'It is yours. ' + (vm.r.anonymous ? 'The report' : vm.first + '’s report') + ' now shows “Under review”.').then(plain); };
    vm.reopen = function () { act('reopen', {}, vm.r.ref + ' is open again.').then(plain); };
    vm.mandatory = function (on) { act('mandatory', { required: !!on }, on ? 'Marked as a mandatory report: the 72-hour clock runs from when it happened.' : 'No longer a mandatory report.').then(plain); };

    vm.give = function () {
        var r = vm.r, cur = r.owner;
        vm.openForm({ icon: 'fa-exchange-alt', eyebrow: cur ? 'Give it to someone else' : 'Give it to someone', title: r.ref, sub: r.title, go: 'Give it to them', goIc: 'fa-exchange-alt',
            vals: { who: cur ? '' : String(vm.me.user_id || '') },
            fields: [{ k: 'who', api: 'user_id', label: 'Who should have it', type: 'person', req: true, msg: 'Choose who' }, { k: 'note', label: 'A word to them', type: 'text', opt: true, ph: 'For example: you know the aircraft best', max: 255 }],
            fx: [[null, 'ok', '<b>They are told</b> by email and it joins their worklist.']].concat(cur ? [[null, 'quiet', 'Its actions stay with whoever was given them.'], [null, 'quiet', vm.esc(cur.name) + ' stays in the history as the owner until today.']] : []),
            save: function (v) {
                if (cur && +v.who === +cur.id) { return { success: false, field: 'user_id', message: cur.name + ' has it now: choose somebody else.' }; }
                return act('give', { user_id: +v.who, note: String(v.note || '').trim() });
            },
            ok: function () { ToastService.success((vm.r.owner ? vm.r.owner.name : 'They') + ' has it now, and has been told.'); } });
    };
    vm.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

    /* ── the risk: tap where it sits (the assess dialog) ── */
    vm.assess = function (which) {
        var r = vm.r, after = which === 'after', cur = after ? r.after : r.risk;
        vm.as = { which: after ? 'after' : 'before', pick: cur ? { l: cur.l, s: cur.s } : null, was: after ? (r.risk ? { l: r.risk.l, s: r.risk.s } : null) : null, reg: true, busy: false, error: '' };
        vm.as.x = cur ? M.score(cur.l, cur.s) : null;
        vm.as.delta = [];
        vm.dlg = 'assess';
    };
    vm.asPick = function (l, s) { vm.as.pick = { l: l, s: s }; vm.as.error = ''; vm.as.x = M.score(l, s); var x = vm.as.x, b = vm.r.risk; vm.as.delta = x && b ? [['Risk', b.score + ' ' + b.word, x.score + ' ' + x.word]] : []; };
    /* the score of the square tapped (kept on vm.as: a fresh object on every digest would never settle) */
    vm.asScore = function () { return vm.as ? vm.as.x || null : null; };
    vm.amName = function () { var am = vm.home && vm.home.posts && vm.home.posts.am; return am ? am.name : 'The accountable manager'; };
    vm.asGo = function () {
        var A = vm.as; if (!A || !A.pick || A.busy) { return; }
        A.busy = true;
        var reg = A.which === 'before' && !vm.r.risk_link && !!A.reg;
        act('assess', { which: A.which, likelihood: A.pick.l, severity: A.pick.s, register: reg }).then(function (d) {
            A.busy = false;
            if (d && d.success === false) { A.error = M.err(d); if (ToastService.handledInline) { ToastService.handledInline(); } return; }
            vm.dlg = null;
            ToastService.success(A.which === 'after' ? 'Saved. The report can be closed when you are sure it has stayed down.' : 'Saved' + (reg ? ', and in the risk register.' : '.'));
        });
    };

    /* ── actions on the report ── */
    vm.addAct = function () {
        var r = vm.r;
        vm.openForm({ icon: 'fa-tasks', eyebrow: 'Add an action', title: r.ref, sub: r.title, go: 'Give it to them', goIc: 'fa-paper-plane',
            vals: { priority: 'medium', due: McFmt.addDays(McFmt.today(), 14) },
            fields: [{ k: 'title', label: 'What is to be done', type: 'text', req: true, ph: 'Start with a verb: replace, brief, add, ask…', msg: 'Say what is to be done', max: 255 },
                { k: 'who', api: 'owner_user_id', label: 'Who will do it', type: 'person', req: true, msg: 'One person owns an action' },
                { k: 'due', api: 'due_date', label: 'By when', type: 'when', req: true, dopts: { allowPast: false } },
                { k: 'priority', label: 'How urgent', type: 'pick', opts: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['critical', 'Critical']] }],
            fx: [[null, 'ok', '<b>They are told</b> and it joins their worklist.'], [null, 'quiet', 'An instructor or a member who is given an action sees that action and nothing else of Safety.']],
            save: function (v) { return act('action', { title: String(v.title).trim(), owner_user_id: +v.who, due_date: v.due, priority: v.priority || 'medium' }); },
            ok: function () { ToastService.success('The action is given, and its owner has been told.'); } });
    };
    vm.actDone = function (a) {
        if (!a) { return; }
        vm.openForm({ edge: 'var(--ta-good)', icon: 'fa-check', eyebrow: 'Mark an action done', title: a.title, sub: [a.ref, a.owner && a.owner.name, a.due_date ? 'due ' + McFmt.date(a.due_date) : ''].filter(Boolean).join(' · '), go: 'It is done', goIc: 'fa-check',
            fields: [{ k: 'evidence', label: 'What was done', type: 'area', req: true, ph: 'What you did, and where the proof is: a workpack number, the new page of a manual, who was briefed and when', msg: 'Say what was done: “done” is not enough for an auditor' }],
            fx: [[null, 'quiet', 'Kept with the action, with your name and today’s date.'], [null, 'quiet', 'The owner of ' + vm.r.ref + ' is told.']],
            save: function (v) { return SfyData.actionAct(vm.club, a.id, 'done', { evidence: String(v.evidence).trim() }); },
            ok: function () { ToastService.success('Done.'); vm.load(); } });
    };
    vm.tell = function () {
        var r = vm.r, anon = r.anonymous;
        vm.openForm({ icon: 'fa-reply', eyebrow: anon ? 'Post a reply' : 'Tell the reporter', title: anon ? r.ref : (r.reporter ? r.reporter.name : 'The reporter'), sub: r.title, go: anon ? 'Post it on the reference' : 'Send it to ' + vm.first, goIc: 'fa-paper-plane',
            vals: { text: anon ? '' : 'Thank you, ' + vm.first + '. ' },
            fields: [{ k: 'text', label: 'What happened because of the report', type: 'area', req: true, ph: 'What you found, what has changed, what happens next', msg: 'Write a line or two', max: 4000 }],
            fx: anon ? [[null, 'ok', '<b>No name, no email.</b> It is posted on the reference; whoever sent the report reads it under My Account → Safety → “Look up a reference”.']]
                : [[null, 'ok', '<b>' + vm.esc(vm.first) + ' gets it by email,</b> and it stays on their report under My Account → Safety.'], [null, 'quiet', 'They don’t see the risk scores, the notes or who owns each action.']],
            save: function (v) { return act('tell', { text: String(v.text).trim() }); },
            ok: function () { ToastService.success(anon ? 'Posted on ' + r.ref + '.' : vm.first + ' has been told, by email and on their Safety page.'); } });
    };
    vm.addNote = function () {
        var r = vm.r;
        vm.openForm({ icon: 'fa-sticky-note', eyebrow: 'A note for the safety team', title: r.ref, sub: 'The reporter never sees it', go: 'Add the note',
            fields: [{ k: 'text', label: 'Note', type: 'area', req: true, ph: 'What you found out, who you spoke to', max: 4000 }],
            save: function (v) { return act('note', { text: String(v.text).trim() }); },
            ok: function () { ToastService.success('Note added. The reporter never sees it.'); } });
    };
    vm.morForm = function () {
        var r = vm.r;
        vm.openForm({ edge: 'var(--ta-warn)', icon: 'fa-landmark', eyebrow: 'Reported to the CAA', title: r.ref, sub: 'A mandatory occurrence report, within 72 hours', go: 'Record it',
            note: { tone: 'info', icon: 'fa-info-circle', html: 'ToAviate does not send the report for you. File it on the CAA’s reporting portal, then put the reference it gives you here.' },
            fields: [{ k: 'reference', label: 'The reference the CAA gave', type: 'text', req: true, ph: 'For example: ECCAIRS-2026-118842', msg: 'Put the reference from the portal', max: 100 }],
            fx: [[null, 'ok', 'The 72-hour warning stops.'], [null, 'quiet', 'The reference shows in the auditor’s view.']],
            save: function (v) { return act('mor', { reference: String(v.reference).trim() }); },
            ok: function () { ToastService.success('Recorded. The 72-hour clock has stopped.'); } });
    };
    vm.invForm = function () {
        var r = vm.r, i = vm.inv || {};
        vm.openForm({ wide: true, icon: 'fa-search', eyebrow: 'What was found', title: r.ref, sub: r.title, go: 'Save',
            vals: { root: i.root || '', factors: i.factors || '', lessons: i.lessons || '', completed: !!i.completed_at },
            fields: [{ k: 'root', label: 'Why it happened', type: 'area', ph: 'The root cause, in plain words', max: 4000 },
                { k: 'factors', label: 'What else played a part', type: 'area', opt: true, ph: 'Weather, tiredness, a confusing page, the time of day…', max: 4000 },
                { k: 'lessons', label: 'What we learned', type: 'area', opt: true, ph: 'What you would tell every pilot at the club', max: 4000 },
                { k: 'completed', label: 'The investigation is finished', type: 'yes', hint: 'Kept with today’s date and your name.' }],
            save: function (v) { return act('investigation', { root: String(v.root || '').trim(), factors: String(v.factors || '').trim(), lessons: String(v.lessons || '').trim(), completed: !!v.completed }); },
            ok: function () { ToastService.success('Saved.'); } });
    };
    /* a photo or a file on the report (POST files, after the upload) */
    vm.addFile = function () {
        var r = vm.r;
        vm.openForm({ icon: 'fa-paperclip', eyebrow: 'Add a photo or a file', title: r.ref, sub: r.title, go: 'Add it', file: { label: 'Choose the photo or the file', hint: 'A photo, a PDF or a document' },
            fields: [],
            save: function () {
                var f = vm.form.file;
                if (!f.raw) { return { success: false, message: 'Choose the photo or the file first.' }; }
                return SfyData.upload(f.raw).then(function (u) {
                    if (!u.success) { return { success: false, message: u.message }; }
                    return SfyData.addFile(vm.club, { entity_type: r.kind === 'occurrence' ? 'sms_occurrence' : 'sms_hazard', entity_id: r.id, temp_path: u.temp_path, file_name: u.name });
                });
            },
            ok: function () { ToastService.success('Added to ' + r.ref + '.'); vm.load(); } });
    };
    vm.isImg = function (f) { return /^image\//.test((f && f.mime_type) || '') || /\.(png|jpe?g|gif|webp|heic)$/i.test((f && f.file_name) || ''); };
    vm.openFile = function (f) { SfyData.file(vm.club, f.id).then(function (d) { vm.showFile(d, f.file_name || 'File'); }); };

    /* ── close it (the close dialog) ── */
    vm.closeRep = function () { vm.cl = { note: '', tell: true, err: '', busy: false, error: '' }; vm.dlg = 'close'; };
    vm.clGo = function () {
        var C = vm.cl; if (C.busy) { return; }
        if (!String(C.note || '').trim()) { C.err = 'Say what was done: an auditor reads this first'; return; }
        C.busy = true;
        act('close', { note: String(C.note).trim(), tell: !!C.tell }).then(function (d) {
            C.busy = false;
            if (d && d.success === false) { C.error = M.err(d); if (ToastService.handledInline) { ToastService.handledInline(); } return; }
            vm.dlg = null;
            ToastService.success(vm.r.ref + ' is closed' + (C.tell ? (vm.r.anonymous ? ', and your words are on the reference.' : ', and ' + vm.first + ' has been told.') : '.'));
        });
    };
    vm.load();
}
