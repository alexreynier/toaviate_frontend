/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Safety › the registers (package `safety`; safety-register.js SG): the risk register (with the matrix),
   actions, changes (management of change), audits and findings. One URL per record: risk/:id, action/:id, change/:id,
   finding/:id open the list with that row open. Views views/v2/mc_safety/risks.html, actions.html, changes.html,
   audits.html (+ _register_dlgs.html: the score dialog). States in mc_safety.js; shell + API in SfyPage / SfyData.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ the risk register (GET risks · risk/{id}; POST risks · risk/{id}/{score|review|close|reopen|edit}) ═════════════ */
app.controller('McSafetyRisksController', McSafetyRisksController);
McSafetyRisksController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'SfyActionForm', 'McFmt'];
function McSafetyRisksController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, SfyActionForm, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'risks');
    SfyActionForm.attach(vm);   /* "Add an action" on a risk (vm.addAct below) uses the shared form */
    vm.okText = 'Every risk has been reviewed on time';
    vm.dlgView = 'views/v2/mc_safety/_register_dlgs.html';
    vm.wideDlg = { score: 1 };
    vm.mode = 'now';
    vm.mx = null;
    vm.kf = 'open';
    vm.q = '';
    vm.open = $state.current.data.sfyItem ? +$stateParams.id : null;
    vm.more = {};

    function due(k) { var s = k.st && k.st.key; return s === 'late' || s === 'soon'; }
    function at(k) { return vm.mode === 'now' ? (k.current || k.before) : k.before; }
    vm.load = function (keepOpen) {
        vm.st.loading = true;
        return SfyData.risks(vm.club).then(function (d) {
            vm.st.loading = false;
            if (!d || d.success === false) { if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { vm.st.locked = M.err(d); } else { vm.st.error = M.err(d); } return; }
            vm.st.error = null;
            vm.d = d;
            vm.rows = d.risks || [];
            if (vm.open && !keepOpen) {
                var x = vm.rows.filter(function (k) { return +k.id === vm.open; })[0];
                if (x) { vm.kf = x.status === 'closed' ? 'closed' : 'open'; vm.flash = x.id; vm.loadOne(x.id); }
            }
            build();
        });
    };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    function build() {
        var rows = vm.rows || [], open = rows.filter(function (k) { return k.status !== 'closed'; }), n = {};
        open.forEach(function (k) { var x = at(k); if (x) { var key = x.l + ':' + x.s; n[key] = (n[key] || 0) + 1; } });
        vm.counts = n;
        vm.openN = open.length;
        vm.chips = [['open', 'Open', open.length], ['due', 'Review due', rows.filter(due).length], ['closed', 'Closed', rows.length - open.length], ['all', 'All', rows.length]];
        var q = String(vm.q || '').trim().toLowerCase();
        vm.list = rows.filter(function (k) {
            var f = vm.kf === 'all' ? true : vm.kf === 'open' ? k.status !== 'closed' : vm.kf === 'due' ? due(k) : k.status === 'closed';
            var x = at(k), sq = !vm.mx || (k.status !== 'closed' && x && x.l + ':' + x.s === vm.mx);
            return f && sq && (!q || (k.title + ' ' + k.ref + ' ' + (k.owner ? k.owner.name : '')).toLowerCase().indexOf(q) > -1);
        }).sort(function (a, b) { return ((b.current && b.current.score) || 0) - ((a.current && a.current.score) || 0); });
    }
    vm.build = build;
    vm.setMode = function (m) { vm.mode = m; vm.mx = null; build(); };
    vm.mxPick = function (l, s) { var key = l + ':' + s; vm.mx = vm.mx === key ? null : key; if (vm.mx) { vm.kf = 'open'; } vm.open = null; build(); };
    vm.mxAll = function () { vm.mx = null; build(); };
    vm.setKf = function (k) { vm.kf = k; vm.open = null; build(); };
    vm.reset = function () { vm.kf = 'open'; vm.mx = null; vm.q = ''; build(); };
    vm.toggle = function (k) { vm.confirm = null; vm.open = vm.open === k.id ? null : k.id; if (vm.open) { vm.loadOne(k.id); } };
    /* the opened risk: its actions, reports and history (GET risk/{id}) */
    vm.loadOne = function (id) { SfyData.risk(vm.club, id).then(function (d) { if (d && d.risk) { vm.more[id] = d.risk; } }); };
    function fresh(d, words) {
        if (d && d.success !== false && d.risk) {
            var i = (vm.rows || []).map(function (k) { return +k.id; }).indexOf(+d.risk.id);
            if (i > -1) { vm.rows[i] = d.risk; } else { vm.rows.unshift(d.risk); }
            vm.more[d.risk.id] = d.risk;
            vm.flash = d.risk.id;
            build();
            vm.wrote(d);
            if (words) { ToastService.success(words); }
        } else if (d && d.success === false) { vm.refused(d); }
        return d;
    }

    /* ── add a risk: the form, then tap where it sits (SU.SAVE.risk → the score dialog) ── */
    vm.newRisk = function () {
        vm.openForm({ wide: true, icon: 'fa-th', eyebrow: 'Add a risk', title: 'Something that could go wrong', sub: 'You score it on the next step', go: 'Next: score it', goIc: 'fa-arrow-right',
            vals: { review: McFmt.addDays(McFmt.today(), 30), who: String((vm.me && vm.me.user_id) || '') },
            fields: [{ k: 'title', label: 'The risk, in a few words', type: 'text', req: true, ph: 'For example: tired instructors on long summer days', msg: 'Name the risk', max: 255 },
                { k: 'who', api: 'owner_user_id', label: 'Who owns it', type: 'person', req: true, msg: 'Choose who owns it' },
                { k: 'controls', label: 'What the club already does about it', type: 'area', opt: true, max: 4000 },
                { k: 'plan', label: 'What more is planned', type: 'area', opt: true, max: 4000 },
                { k: 'review', api: 'review_date', label: 'Look at it again', type: 'when', req: true, dopts: { allowPast: false } }],
            save: function (v) {
                vm.ks = { draft: { title: String(v.title).trim(), owner_user_id: +v.who, controls: String(v.controls || '').trim(), plan: String(v.plan || '').trim(), review_date: v.review }, which: 'before', pick: null, was: null, title: String(v.title).trim(), sub: 'A new risk · tap where it sits' };
                return { success: true, draft: true };
            },
            ok: function () { vm.dlg = 'score'; } });
    };
    /* ── score it: before anything was done, or as it is now ── */
    vm.score = function (k, which) {
        var cur = which === 'now' ? k.now : k.before;
        vm.ks = { id: k.id, which: which, pick: cur ? { l: cur.l, s: cur.s } : null, was: which === 'now' && k.before ? { l: k.before.l, s: k.before.s } : null, title: k.title, sub: k.ref + ' · tap where it sits', prev: which === 'now' ? (k.now || k.before) : k.before };
        vm.ks.delta = [];
        vm.ks.x = cur ? M.score(cur.l, cur.s) : null;
        vm.dlg = 'score';
    };
    vm.ksPick = function (l, s) {
        var K = vm.ks; K.pick = { l: l, s: s }; K.error = ''; K.x = M.score(l, s);
        var x = M.score(l, s), w = K.prev;
        K.delta = x && w && (w.l !== l || w.s !== s) ? [[K.which === 'now' ? 'Now' : 'Before', w.score + ' ' + w.word, x.score + ' ' + x.word]] : [];
    };
    vm.ksScore = function () { return vm.ks ? vm.ks.x || null : null; };
    vm.ksGo = function () {
        var K = vm.ks; if (!K || !K.pick || K.busy) { return; }
        K.busy = true;
        var p = K.draft ? SfyData.addRisk(vm.club, angular.extend({}, K.draft, { likelihood: K.pick.l, severity: K.pick.s }))
            : SfyData.riskAct(vm.club, K.id, 'score', { which: K.which, likelihood: K.pick.l, severity: K.pick.s });
        p.then(function (d) {
            K.busy = false;
            if (d && d.success === false) { K.error = M.err(d); if (ToastService.handledInline) { ToastService.handledInline(); } return; }
            vm.dlg = null;
            if (K.draft) { vm.kf = 'open'; vm.mx = null; vm.open = d.risk && d.risk.id; }
            var x = M.score(K.pick.l, K.pick.s);
            fresh(d, (K.draft ? ((d.risk && d.risk.ref) || 'The risk') + ' added: ' : 'Saved: ') + x.score + ', ' + x.word.toLowerCase() + '.');
        });
    };
    vm.review = function (k) {
        vm.openForm({ icon: 'fa-calendar-check', eyebrow: 'I have reviewed it', title: k.title, sub: k.ref + ' · is the score still right, and is the plan still the plan?', go: 'Save the review',
            vals: { next: McFmt.addDays(McFmt.today(), 90), plan: k.plan || '' }, squares: [k.before, k.now],
            fields: [{ k: 'next', api: 'next_review', label: 'Look at it again', type: 'when', req: true, dopts: { allowPast: false } }, { k: 'plan', label: 'What more is planned', type: 'area', opt: true, max: 4000 }],
            fx: [[null, 'quiet', 'Kept as “reviewed by you, today”. An auditor looks for reviews done on time.']],
            save: function (v) { return SfyData.riskAct(vm.club, k.id, 'review', { next_review: v.next, plan: String(v.plan || '').trim() }); },
            ok: function (d) { fresh(d, 'Reviewed. Next review ' + McFmt.date(d.risk && d.risk.review_date) + (k.review_date ? ' (it was ' + McFmt.date(k.review_date) + ').' : '.')); } });
    };
    vm.close = function (k) { SfyData.riskAct(vm.club, k.id, 'close', {}).then(function (d) { vm.confirm = null; if (d && d.success !== false) { vm.kf = 'all'; } fresh(d, k.ref + ' closed. It stays on record.'); }); };
    vm.reopen = function (k) { SfyData.riskAct(vm.club, k.id, 'reopen', {}).then(function (d) { if (d && d.success !== false) { vm.kf = 'open'; } fresh(d, k.ref + ' is open again.'); }); };
    vm.addAct = function (k) { vm.actionForm({ source_ref: k.ref, title: k.ref, sub: k.title }, function () { vm.loadOne(k.id); vm.load(true); }); };
    vm.qChanged = function () { build(); };
    vm.load();
}

/* the "Add an action" form, shared by the registers (risks, actions, findings, meetings) — POST actions {source_ref?} */
app.factory('SfyActionForm', SfyActionForm);
SfyActionForm.$inject = ['ToastService', 'SfyData', 'McFmt'];
function SfyActionForm(ToastService, SfyData, McFmt) {
    return {
        attach: function (vm) {
            vm.actionForm = function (src, after) {
                src = src || {};
                vm.openForm({ icon: 'fa-tasks', eyebrow: 'Add an action', title: src.title || 'A new action', sub: src.sub || 'Something to be done, by one person, by a date', go: 'Give it to them', goIc: 'fa-paper-plane',
                    vals: { priority: 'medium', due: McFmt.addDays(McFmt.today(), 14) },
                    fields: [{ k: 'title', label: 'What is to be done', type: 'text', req: true, ph: 'Start with a verb: replace, brief, add, ask…', msg: 'Say what is to be done', max: 255 },
                        { k: 'who', api: 'owner_user_id', label: 'Who will do it', type: 'person', req: true, msg: 'One person owns an action' },
                        { k: 'due', api: 'due_date', label: 'By when', type: 'when', req: true, dopts: { allowPast: false } },
                        { k: 'priority', label: 'How urgent', type: 'pick', opts: [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['critical', 'Critical']] }],
                    fx: [[null, 'ok', '<b>They are told</b> and it joins their worklist.'], [null, 'quiet', 'An instructor or a member who is given an action sees that action and nothing else of Safety.']],
                    save: function (v) { return SfyData.addAction(vm.club, { title: String(v.title).trim(), owner_user_id: +v.who, due_date: v.due, priority: v.priority || 'medium', source_ref: src.source_ref || undefined }); },
                    ok: function (d) { var a = d.action || {}; ToastService.success((a.ref || 'The action') + ' given to ' + ((a.owner && a.owner.name) || 'them') + ', due ' + McFmt.date(a.due_date) + '. They have been told.'); if (after) { after(d); } } });
            };
        }
    };
}

/* ═════════════ actions (GET actions?scope · action/{id}; POST actions · action/{id}/{move|done|cancel|start}) ═════════════ */
app.controller('McSafetyActionsController', McSafetyActionsController);
McSafetyActionsController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'SfyActionForm', 'McFmt'];
function McSafetyActionsController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, SfyActionForm, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'actions');
    SfyActionForm.attach(vm);
    vm.okText = 'No action is overdue or due in the next fortnight';
    vm.af = 'open';
    vm.scope = $stateParams.scope === 'mine' ? 'mine' : 'all';
    vm.q = '';
    vm.open = $state.current.data.sfyItem ? +$stateParams.id : null;
    vm.PR = M.PR;

    function key(a) { return (a.st && a.st.key) || 'open'; }
    function inF(a, k) { var s = key(a); return k === 'all' ? true : k === 'open' ? s !== 'done' : k === 'late' ? s === 'late' : k === 'soon' ? s === 'soon' : s === 'done'; }
    vm.load = function (keepOpen) {
        vm.st.loading = true;
        return SfyData.actions(vm.club, { scope: 'all' }).then(function (d) {
            vm.st.loading = false;
            if (!d || d.success === false) { if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { vm.st.locked = M.err(d); } else { vm.st.error = M.err(d); } return; }
            vm.st.error = null;
            vm.rows = d.actions || [];
            if (vm.open && !keepOpen) {
                var x = vm.rows.filter(function (a) { return +a.id === vm.open; })[0];
                if (x) { vm.af = key(x) === 'done' ? 'done' : 'open'; vm.scope = 'all'; vm.flash = x.id; }
            }
            build();
        });
    };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    function build() {
        var my = vm.me ? +vm.me.user_id : 0, base = (vm.rows || []).filter(function (a) { return vm.scope === 'all' || (a.owner && +a.owner.id === my); });
        var q = String(vm.q || '').trim().toLowerCase();
        vm.chips = [['open', 'To do', base.filter(function (a) { return inF(a, 'open'); }).length], ['late', 'Overdue', base.filter(function (a) { return inF(a, 'late'); }).length],
            ['soon', 'Due soon', base.filter(function (a) { return inF(a, 'soon'); }).length], ['done', 'Done', base.filter(function (a) { return inF(a, 'done'); }).length], ['all', 'All', base.length]];
        vm.list = base.filter(function (a) { return inF(a, vm.af) && (!q || (a.title + ' ' + a.ref + ' ' + ((a.source && a.source.ref) || '') + ' ' + (a.owner ? a.owner.name : '')).toLowerCase().indexOf(q) > -1); })
            .sort(function (a, b) { return ((key(a) === 'done' ? 1 : 0) - (key(b) === 'done' ? 1 : 0)) || (String(a.due_date || '9999') < String(b.due_date || '9999') ? -1 : String(a.due_date || '9999') > String(b.due_date || '9999') ? 1 : 0); });
    }
    vm.build = build;
    $scope.$watch(function () { return vm.me; }, function () { build(); });
    vm.setAf = function (k) { vm.af = k; vm.open = null; build(); };
    vm.setScope = function (s) { vm.scope = s; build(); };
    vm.reset = function () { vm.af = 'open'; vm.scope = 'all'; vm.q = ''; build(); };
    vm.toggle = function (a) { vm.confirm = null; vm.open = vm.open === a.id ? null : a.id; };
    vm.srcState = function (s) { return s ? srcLink(s) : null; };
    function srcLink(s) {
        var t = s.type;
        if (t === 'sms_hazard' || t === 'sms_occurrence') { return { st: 'dashboard.v2.mc_safety_report', p: { ref: s.ref || s.key } }; }
        if (t === 'sms_risk') { return { st: 'dashboard.v2.mc_safety_risk', p: { id: s.id } }; }
        if (t === 'sms_finding') { return { st: 'dashboard.v2.mc_safety_finding', p: { id: s.id } }; }
        if (t === 'sms_change') { return { st: 'dashboard.v2.mc_safety_change', p: { id: s.id } }; }
        if (t === 'sms_meeting') { return { st: 'dashboard.v2.mc_safety_meetings', p: { open: s.id } }; }
        return null;
    }
    vm.goSrc = function (s) { var l = srcLink(s); if (l) { $state.go(l.st, l.p); } };
    function fresh(d, words) {
        if (d && d.success !== false && d.action) {
            var i = (vm.rows || []).map(function (a) { return +a.id; }).indexOf(+d.action.id);
            if (i > -1) { vm.rows[i] = d.action; } else { vm.rows.unshift(d.action); }
            vm.flash = d.action.id; build(); vm.wrote(d);
            if (words) { ToastService.success(words); }
        } else if (d && d.success === false) { vm.refused(d); }
        return d;
    }
    vm.newAction = function () { vm.actionForm(null, function (d) { vm.af = 'open'; vm.open = d.action && d.action.id; vm.load(true); }); };
    vm.isOwner = function (a) { return !!(a.owner && vm.me && +a.owner.id === +vm.me.user_id); };
    vm.done = function (a) {
        vm.openForm({ edge: 'var(--ta-good)', icon: 'fa-check', eyebrow: 'Mark an action done', title: a.title, sub: [a.ref, a.owner && a.owner.name, a.due_date ? 'due ' + McFmt.date(a.due_date) : ''].filter(Boolean).join(' · '), go: 'It is done', goIc: 'fa-check',
            fields: [{ k: 'evidence', label: 'What was done', type: 'area', req: true, ph: 'What you did, and where the proof is: a workpack number, the new page of a manual, who was briefed and when', msg: 'Say what was done: “done” is not enough for an auditor', max: 4000 }],
            fx: [[null, 'quiet', 'Kept with the action, with your name and today’s date.'], [null, 'quiet', 'The owner of ' + ((a.source && a.source.ref) || 'where it came from') + ' is told.']],
            save: function (v) { return SfyData.actionAct(vm.club, a.id, 'done', { evidence: String(v.evidence).trim() }); },
            ok: function (d) { fresh(d, 'Done. ' + (vm.isOwner(a) ? 'The safety manager has been told.' : (a.owner ? a.owner.name + ' has been told.' : ''))); } });
    };
    vm.move = function (a) {
        vm.openForm({ icon: 'fa-exchange-alt', eyebrow: 'Change who or when', title: a.title, sub: a.ref + ' · ' + (a.owner ? a.owner.name : 'nobody') + (a.due_date ? ', due ' + McFmt.date(a.due_date) : ''), go: 'Save',
            vals: { who: a.owner ? String(a.owner.id) : '', due: '' },
            fields: [{ k: 'who', api: 'owner_user_id', label: 'Who will do it', type: 'person' }, { k: 'due', api: 'due_date', label: 'A new date', type: 'when', opt: true, dopts: { allowPast: false } }, { k: 'note', label: 'Why', type: 'text', opt: true, max: 255 }],
            fx: [[null, 'ok', 'Whoever gains it and whoever loses it are both told.'], [null, 'quiet', 'The old owner and the old date stay in its history: a date moved three times shows as moved three times.']],
            save: function (v) {
                var body = { note: String(v.note || '').trim() };
                if (v.who && (!a.owner || +v.who !== +a.owner.id)) { body.owner_user_id = +v.who; }
                if (v.due) { body.due_date = v.due; }
                if (!body.owner_user_id && !body.due_date) { return { success: false, message: 'Choose somebody else or a new date: nothing has changed yet.' }; }
                return SfyData.actionAct(vm.club, a.id, 'move', body);
            },
            ok: function (d) { var x = d.action || a; fresh(d, (x.owner && (!a.owner || +x.owner.id !== +a.owner.id) ? x.owner.name + ' has it now, due ' + McFmt.date(x.due_date) + '. Both have been told.' : 'Now due ' + McFmt.date(x.due_date) + '. ' + (x.owner ? x.owner.name : 'The owner') + ' has been told.')); } });
    };
    vm.cancel = function (a) {
        vm.openForm({ edge: 'var(--ta-bad)', icon: 'fa-ban', eyebrow: 'Cancel the action', title: a.title, sub: a.ref, go: 'Cancel the action', goIc: 'fa-ban', goCls: 'ta-btn--danger-solid',
            fields: [{ k: 'reason', label: 'Why', type: 'area', req: true, msg: 'Say why: it stays on record as cancelled, with your name', max: 2000 }],
            fx: [[null, 'quiet', 'It stays on record as cancelled, with your name and why.'], [null, 'ok', (a.owner ? vm.esc(a.owner.name) : 'The owner') + ' is told.']],
            save: function (v) { return SfyData.actionAct(vm.club, a.id, 'cancel', { reason: String(v.reason).trim() }); },
            ok: function (d) { fresh(d, a.ref + ' cancelled. ' + (a.owner ? a.owner.name + ' has been told.' : '')); } });
    };
    vm.start = function (a) { SfyData.actionAct(vm.club, a.id, 'start', {}).then(function (d) { fresh(d, a.ref + ' is under way.'); }); };
    vm.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
    vm.load();
}

/* ═════════════ changes (GET changes · change/{id}; POST changes · change/{id}/{next|assess|approve|turn_down|close|back}) ═════════════ */
app.controller('McSafetyChangesController', McSafetyChangesController);
McSafetyChangesController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'McFmt'];
function McSafetyChangesController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'changes');
    vm.okText = 'No change is waiting for an approval';
    vm.open = $state.current.data.sfyItem ? +$stateParams.id : null;
    vm.STEPS = M.MOC_STEPS;
    vm.load = function () {
        vm.st.loading = true;
        return SfyData.changes(vm.club).then(function (d) {
            vm.st.loading = false;
            if (!d || d.success === false) { if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { vm.st.locked = M.err(d); } else { vm.st.error = M.err(d); } return; }
            vm.st.error = null; vm.d = d; vm.rows = d.changes || [];
            vm.canApprove = !!d.can_approve;
            vm.approver = d.approver || null;
            if (vm.open) { vm.flash = vm.open; }
        });
    };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    vm.toggle = function (c) { vm.open = vm.open === c.id ? null : c.id; };
    vm.now = function (c) { return c.status === 'rejected' ? -1 : c.status === 'closed' ? 6 : (c.step == null ? 0 : +c.step); };
    vm.typeWords = function (t) { var s = String(t || '').replace(/^New /, 'A new '); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); };
    function fresh(d, words) {
        if (d && d.success !== false) {
            if (d.changes) { vm.rows = d.changes; } else if (d.change) { var i = vm.rows.map(function (c) { return +c.id; }).indexOf(+d.change.id); if (i > -1) { vm.rows[i] = d.change; } else { vm.rows.unshift(d.change); } vm.open = d.change.id; vm.flash = d.change.id; }
            vm.wrote(d);
            if (words) { ToastService.success(words); }
        } else if (d && d.success === false) { vm.refused(d); }
        return d;
    }
    vm.newChange = function () {
        vm.openForm({ wide: true, icon: 'fa-random', eyebrow: 'Propose a change', title: 'What is changing?', sub: 'Before it starts', go: 'Propose it',
            fields: [{ k: 'type', api: 'change_type', label: 'What kind', type: 'pick', req: true, opts: M.MOC_T.map(function (t) { return [t, t.replace('New ', '')]; }), msg: 'Choose one' },
                { k: 'title', label: 'In a few words', type: 'text', req: true, ph: 'For example: night flying from Oxford', max: 255 },
                { k: 'description', label: 'What changes, and for whom', type: 'area', opt: true, max: 4000 }],
            fx: [[null, 'quiet', 'It then takes six steps. It can’t be brought in until the accountable manager has approved it.']],
            save: function (v) { return SfyData.addChange(vm.club, { change_type: v.type, title: String(v.title).trim(), description: String(v.description || '').trim() }); },
            ok: function (d) { var c = d.change || {}; fresh(d); vm.load().then(function () { vm.open = c.id; vm.flash = c.id; }); ToastService.success((c.ref || 'The change') + ' proposed. Next: assess its risk.'); } });
    };
    vm.next = function (c) { SfyData.changeAct(vm.club, c.id, 'next', {}).then(function (d) { fresh(d, c.ref + ': ' + ((d.change && d.change.st && d.change.st.label) || 'moved on').toLowerCase() + '.'); }); };
    vm.inPlace = function (c) {
        vm.openForm({ icon: 'fa-check', eyebrow: 'It is in place', title: c.title, sub: c.ref, go: 'It is in place',
            fields: [{ k: 'notes', label: 'How it was brought in', type: 'area', opt: true, max: 4000 }],
            save: function (v) { return SfyData.changeAct(vm.club, c.id, 'next', { notes: String(v.notes || '').trim() }); },
            ok: function (d) { fresh(d, c.ref + ': being reviewed.'); } });
    };
    vm.assess = function (c) {
        var am = vm.approver;
        vm.openForm({ wide: true, icon: 'fa-th', eyebrow: 'The risk of this change', title: c.title, sub: c.ref, go: am ? 'Ask ' + String(am.name).split(' ')[0] + ' to approve it' : 'Save', goIc: 'fa-paper-plane',
            vals: { ra: c.risk_assessment || '' },
            fields: [{ k: 'ra', api: 'risk_assessment', label: 'What could go wrong because of it, and what you will do about that', type: 'area', req: true, ph: 'New risks, risks that get bigger, what you will put in place first', msg: 'Write the assessment first', max: 4000 }],
            fx: [am ? [null, 'ok', '<b>' + vm.esc(am.name) + ', the accountable manager, is asked to approve it.</b> Only they or a super admin can.'] : [null, 'no', '<b>Nobody is the accountable manager.</b> Choose one under Posts, or this waits for ever.']],
            save: function (v) { return SfyData.changeAct(vm.club, c.id, 'assess', { risk_assessment: String(v.ra).trim() }); },
            ok: function (d) { fresh(d, am ? 'Sent to ' + am.name + ' for approval.' : 'Saved. Nobody is the accountable manager, so nobody can approve it.'); } });
    };
    vm.approve = function (c) { SfyData.changeAct(vm.club, c.id, 'approve', {}).then(function (d) { fresh(d, 'Approved. ' + (c.proposer ? c.proposer.name + ' can bring it in.' : 'It can be brought in.')); }); };
    vm.turnDown = function (c) {
        vm.openForm({ edge: 'var(--ta-bad)', icon: 'fa-ban', eyebrow: 'Turn it down', title: c.title, sub: c.ref, go: 'Turn it down', goIc: 'fa-ban', goCls: 'ta-btn--danger-solid',
            fields: [{ k: 'reason', label: 'Why', type: 'area', req: true, msg: 'Say why: ' + (c.proposer ? String(c.proposer.name).split(' ')[0] : 'the proposer') + ' is told', max: 2000 }],
            save: function (v) { return SfyData.changeAct(vm.club, c.id, 'turn_down', { reason: String(v.reason).trim() }); },
            ok: function (d) { fresh(d, 'Turned down. ' + (c.proposer ? c.proposer.name + ' has been told why.' : '')); } });
    };
    /* one step back (owner's answer to Q71, 21 Nov 2026): back before approval clears the approval, so it is approved again
       before it goes on; the server says where it goes and whether that clears it (c.back {to, clears_approval}) */
    var BACK_WORDS = { proposal: 'proposed', risk_assessment: 'risk being assessed', approval: 'waiting for approval', implementation: 'being brought in', review: 'being reviewed' };
    vm.stepBack = function (c) {
        var b = c.back; if (!b || !b.to) { return; }
        var w = BACK_WORDS[b.to] || 'the step before';
        var who = c.approved && c.approved.by ? vm.esc(c.approved.by.name) : '';
        vm.openForm({ edge: 'var(--ta-warn)', icon: 'fa-undo', eyebrow: 'Move it back a step', title: c.title, sub: c.ref + ' · back to “' + w + '”', go: 'Move it back', goIc: 'fa-undo',
            note: b.clears_approval ? { tone: 'warn', icon: 'fa-exclamation-triangle', html: '<b>This clears the approval: it will need approving again.</b>' + (who ? ' ' + who + ' approved it' + (c.approved.at ? ' on ' + vm.esc(McFmt.date(c.approved.at)) : '') + '. The history keeps that.' : '') } : null,
            fields: [{ k: 'reason', label: 'Why it goes back', type: 'area', req: true, msg: 'Say why: the history keeps it', max: 2000 }],
            save: function (v) { return SfyData.changeAct(vm.club, c.id, 'back', { reason: String(v.reason).trim() }); },
            ok: function (d) { fresh(d, c.ref + ': back to “' + w + '”.' + (b.clears_approval ? ' It needs approving again.' : '')); } });
    };
    vm.closeIt = function (c) {
        vm.openForm({ icon: 'fa-check-double', eyebrow: 'Review and close', title: c.title, sub: c.ref, go: 'Close the change',
            fields: [{ k: 'outcome', label: 'How did it go?', type: 'area', req: true, ph: 'Did the risks you expected turn up? Anything you did not expect?', msg: 'A line on how it went', max: 4000 }],
            save: function (v) { return SfyData.changeAct(vm.club, c.id, 'close', { outcome: String(v.outcome).trim() }); },
            ok: function (d) { fresh(d, c.ref + ' closed.'); } });
    };
    vm.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]; }); };
    vm.load();
}

/* ═════════════ audits & findings (GET audits · finding/{id}; POST audits · audit/{id}/step · findings · finding/{id}/{fixed|sign_off|send_back}) ═════════════ */
app.controller('McSafetyAuditsController', McSafetyAuditsController);
McSafetyAuditsController.$inject = ['$scope', '$state', '$stateParams', 'ToastService', 'SfyPage', 'SfyData', 'SfyModel', 'SfyActionForm', 'McFmt'];
function McSafetyAuditsController($scope, $state, $stateParams, ToastService, SfyPage, SfyData, SfyModel, SfyActionForm, McFmt) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'audits');
    SfyActionForm.attach(vm);
    vm.okText = 'No finding is overdue or waiting for a sign-off';
    vm.ff = 'open';
    vm.openA = null;
    vm.openF = $state.current.data.sfyItem ? +$stateParams.id : null;
    vm.more = {};
    vm.FIND_T = M.FIND_T;
    vm.AUD_NEXT = M.AUD_NEXT;
    function fkey(f) { return (f.st && f.st.key) || 'open'; }
    function inF(f, k) { var s = fkey(f); return k === 'all' ? true : k === 'open' ? s !== 'done' && s !== 'ok' : k === 'sign' ? s === 'sign' : (s === 'done' || s === 'ok'); }
    vm.load = function (keep) {
        vm.st.loading = true;
        return SfyData.audits(vm.club).then(function (d) {
            vm.st.loading = false;
            if (!d || d.success === false) { if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { vm.st.locked = M.err(d); } else { vm.st.error = M.err(d); } return; }
            vm.st.error = null; apply(d);
            if (vm.openF && !keep) {
                var x = vm.finds.filter(function (f) { return +f.id === vm.openF; })[0];
                if (x) { vm.ff = inF(x, 'open') ? 'open' : 'all'; vm.flash = 'f' + x.id; vm.loadF(x.id); build(); }
            }
        });
    };
    vm.retry = function () { vm.st.error = null; vm.load(); };
    function apply(d) {
        vm.d = d;
        vm.audits = d.audits || [];
        vm.finds = d.findings || [];
        vm.canSign = !!d.can_sign;
        build();
    }
    function build() {
        vm.fchips = [['open', 'Open', vm.finds.filter(function (f) { return inF(f, 'open'); }).length], ['sign', 'Waiting for sign-off', vm.finds.filter(function (f) { return inF(f, 'sign'); }).length],
            ['done', 'Closed', vm.finds.filter(function (f) { return inF(f, 'done'); }).length], ['all', 'All', vm.finds.length]];
        vm.flist = vm.finds.filter(function (f) { return inF(f, vm.ff); });
    }
    vm.findsOf = function (a) { return vm.finds.filter(function (f) { return f.audit && +f.audit.id === +a.id; }); };
    vm.setFf = function (k) { vm.ff = k; vm.openF = null; build(); };
    vm.toggleA = function (a) { vm.openA = vm.openA === a.id ? null : a.id; };
    vm.toggleF = function (f) { vm.openF = vm.openF === f.id ? null : f.id; if (vm.openF) { vm.loadF(f.id); } };
    vm.loadF = function (id) { SfyData.finding(vm.club, id).then(function (d) { if (d && d.finding) { vm.more[id] = d.finding; } }); };
    vm.lvl = function (f) { var t = M.FIND_T[f.type] || M.FIND_T.observation; return { t: t[2], cls: f.type === 'level_1' ? 'ta-ic--bad' : f.type === 'level_2' ? 'ta-ic--warn' : 'sfy-lvl--quiet', title: t[1] }; };
    vm.audSt = function (a) { return a.st ? M.pill(a.st) : M.tri(M.AUD_ST[a.status]); };
    vm.blocked = function (a) { var n = vm.AUD_NEXT[a.status]; return !!(n && n[0] === 'closed' && +a.findings_open > 0); };
    function fresh(d, words) {
        if (d && d.success !== false) {
            if (d.audits || d.findings) { apply(d); }
            else if (d.finding) { var i = vm.finds.map(function (f) { return +f.id; }).indexOf(+d.finding.id); if (i > -1) { vm.finds[i] = d.finding; } else { vm.finds.unshift(d.finding); } vm.more[d.finding.id] = d.finding; vm.flash = 'f' + d.finding.id; build(); vm.load(true); }
            vm.wrote(d);
            if (words) { ToastService.success(words); }
        } else if (d && d.success === false) { vm.refused(d, d.error === 'SAME_PERSON' ? 'Somebody else signs it off' : d.error === 'FINDINGS_OPEN' ? 'It can’t be closed yet' : null); }
        return d;
    }
    vm.newAudit = function () {
        vm.openForm({ wide: true, icon: 'fa-clipboard-check', eyebrow: 'Plan an audit', title: 'A new audit', sub: '', go: 'Plan it',
            vals: { type: 'Internal', when: McFmt.addDays(McFmt.today(), 30) },
            fields: [{ k: 'title', label: 'What it is', type: 'text', req: true, ph: 'For example: fuel installation audit', msg: 'Name the audit', max: 255 },
                { k: 'type', api: 'audit_type', label: 'Who carries it out', type: 'pick', opts: [['Internal', 'The club'], ['External', 'Someone the club asks in'], ['CAA', 'The CAA']] },
                { k: 'who', api: 'auditor_user_id', label: 'The auditor', type: 'person', opt: true, none: 'Nobody named yet', hint: 'Not somebody who runs the thing being audited.' },
                { k: 'when', api: 'planned_date', label: 'When', type: 'when', req: true },
                { k: 'scope', label: 'What it covers', type: 'area', opt: true, max: 4000 }],
            save: function (v) { return SfyData.addAudit(vm.club, { title: String(v.title).trim(), audit_type: v.type || 'Internal', auditor_user_id: v.type === 'CAA' ? null : (+v.who || null), planned_date: v.when, scope: String(v.scope || '').trim() }); },
            ok: function (d) {
                var a = (d.audits || []).slice().sort(function (x, y) { return +y.id - +x.id; })[0];
                vm.openA = a ? a.id : null; vm.flash = a ? 'a' + a.id : null;
                fresh(d, a ? a.ref + ' planned for ' + McFmt.date(a.planned_date) + '.' : 'The audit is planned.');
            } });
    };
    vm.step = function (a) {
        var n = vm.AUD_NEXT[a.status]; if (!n) { return; }
        SfyData.auditStep(vm.club, a.id, { to: n[0] }).then(function (d) { fresh(d, a.ref + ': ' + (M.AUD_ST[n[0]] ? M.AUD_ST[n[0]][1] : 'moved on').toLowerCase() + '.'); });
    };
    vm.newFind = function (a) {
        vm.openForm({ wide: true, icon: 'fa-clipboard-list', eyebrow: 'Add a finding', title: a ? a.ref : 'A finding', sub: a ? a.title : '', go: 'Add the finding',
            vals: { type: 'level_2', due: McFmt.addDays(McFmt.today(), 30) },
            fields: [{ k: 'type', api: 'finding_type', label: 'How serious', type: 'pick', opts: Object.keys(M.FIND_T).map(function (k) { return [k, M.FIND_T[k][0]]; }), hint: 'Level 1: fix before carrying on. Level 2: a plan and a date. An observation or a recommendation is not a failure.' },
                { k: 'title', label: 'What was found', type: 'text', req: true, msg: 'Say what was found', max: 255 },
                { k: 'reg', api: 'regulation_ref', label: 'Against which rule or page', type: 'text', opt: true, ph: 'For example: Training manual 4.2', max: 255 },
                { k: 'who', api: 'assigned_to', label: 'Who will fix it', type: 'person', req: true, msg: 'Choose who' },
                { k: 'due', api: 'due_date', label: 'By when', type: 'when', req: true }],
            save: function (v) { return SfyData.addFinding(vm.club, { audit_id: a ? a.id : null, finding_type: v.type || 'observation', title: String(v.title).trim(), regulation_ref: String(v.reg || '').trim(), assigned_to: +v.who, due_date: v.due }); },
            ok: function (d) { var f = d.finding || {}; vm.ff = 'open'; vm.openF = f.id; fresh(d, (f.ref || 'The finding') + ' given to ' + ((f.owner && f.owner.name) || 'them') + ', due ' + McFmt.date(f.due_date) + '.'); } });
    };
    vm.fixed = function (f) {
        var by = vm.home && vm.home.posts && (vm.home.posts.cm || vm.home.posts.sm);
        vm.openForm({ icon: 'fa-check', eyebrow: 'Say it is fixed', title: f.title, sub: f.ref + ' · ' + (f.type_word || ''), go: 'Send it for sign-off', goIc: 'fa-paper-plane',
            vals: { fix: f.fix || '' },
            fields: [{ k: 'fix', api: 'evidence', label: 'What was done, and where the proof is', type: 'area', req: true, msg: 'Say what was done', max: 4000 }],
            fx: [[null, 'ok', '<b>Somebody else signs it off:</b> the safety or compliance manager, or a club admin.']],
            save: function (v) { return SfyData.findingAct(vm.club, f.id, 'fixed', { evidence: String(v.fix).trim() }); },
            ok: function (d) { fresh(d, 'Sent for sign-off' + (by ? ' to ' + by.name + '.' : '.')); } });
    };
    vm.sign = function (f) { SfyData.findingAct(vm.club, f.id, 'sign_off', {}).then(function (d) { if (d && d.success !== false) { vm.ff = 'all'; } fresh(d, f.ref + ' signed off by you, and closed. ' + (f.owner ? f.owner.name + ' has been told.' : '')); }); };
    vm.sendBack = function (f) {
        vm.openForm({ edge: 'var(--ta-warn)', icon: 'fa-undo', eyebrow: 'Send it back', title: f.title, sub: f.ref, go: 'Send it back', goIc: 'fa-undo',
            fields: [{ k: 'reason', label: 'What is still missing', type: 'area', req: true, msg: 'Say what is missing', max: 2000 }],
            save: function (v) { return SfyData.findingAct(vm.club, f.id, 'send_back', { reason: String(v.reason).trim() }); },
            ok: function (d) { fresh(d, 'Sent back to ' + (f.owner ? f.owner.name : 'them') + ' with your reason.'); } });
    };
    vm.isOwner = function (f) { return !!(f.owner && vm.me && +f.owner.id === +vm.me.user_id); };
    vm.load();
}
