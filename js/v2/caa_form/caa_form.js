/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 build — package `caa` (20 Nov 2026): the v2 UK CAA form page + the public signing page.
   Design: mockups/instructor-dashboard/caa-form.html (+ caa-form-world.js, caa-form-pad.js) — awaiting the owner's review,
   built because the owner asked (19 Nov 2026: "Please also build the v2 UK CAA forms"). Report: mockups/v2-build/
   manage-club/caa-fe.md. API contract: mockups/v2-build/manage-club/caa-be.md (backend/ops/design_endpoints/caa.md).

   States (the v1 param names; the switch moves between the two designs):
     dashboard.v2.caa_form   /dashboard/v2/caa_form/:id        ← dashboard.caa_form          (any signed-in person: the server decides)
     caa_form_confirm_v2     /v2/caa_form_confirm/:token       ← caa_form_confirm  ALWAYS, switch on or off (22 Nov 2026, E34)
                                                                  (PUBLIC: no login, no app menu; in app.js
                                                                  publicStates / publicPages, /api/v1/pub/v2/ in unauthEndpoints)
   ONE page for everyone who touches a form (whoever started it, the member it is about, the people asked to sign, the Head of
   Training): what changes with the person is the one status, the one button and what they may do — always from the server's
   `viewer`, `actions` and each box's can_* flags, never guessed from a role. Not a Manage Club page: no zone from design.js;
   the page sets body[data-zone="instructor"] itself when viewer.zone says so.

   Reads / writes (CffV2Data):
     GET  caa_forms/v2/{id}                    the page in one read (form, sources, boxes, check, hours, signatures, history)
     GET  caa_forms/v2/{id}/pages              the PDF as page images (phones; NOT_AVAILABLE → a new tab)
     POST caa_forms/v2/{id}/submit|decline|revert|cancel|remind|caa_sent · DELETE …/caa_sent
     PUT  caa_forms/{id} (draft) · POST caa_forms/{id}/sign · send_external · resend_external · files · GET …/pdf?purpose=
     GET  logbook_endorsements/my_signature · POST logbook_endorsements/sign (endorse a training flight)
     GET  pub/v2/caa/{token} · POST …/sign · POST …/decline · GET …/copy (the public page)
   Views views/v2/caa_form/ · styles css/v2/caa-form.css (prefix cff-; the list's cfm-dpw date field is reused as drawn).
   Named functions + $inject; every top-level name starts with Cff / cff (the Grunt build concatenates every js/v2 file).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.caa_form', {
            url: '/caa_form/:id',
            templateUrl: 'views/v2/caa_form/form.html',
            controller: 'CffFormV2Controller', controllerAs: 'vm'
        })
        .state('caa_form_confirm_v2', {
            url: '/v2/caa_form_confirm/:token',
            templateUrl: 'views/v2/caa_form/public.html',
            controller: 'CffPublicV2Controller', controllerAs: 'vm',
            data: { v2Design: true, cffPublic: true }
        });
    // The public signing page is NOT on the switch (owner, 22 Nov 2026, E34: "yes - always v2"): an outside examiner's
    // browser never chose v2, so the e-mailed address (/caa_form_confirm/{token}, baked into e-mails already sent) always
    // forwards to the v2 page (the run block below), and the v2 page never goes back to the classic one with the switch off.
    DesignRoutesProvider
        .map('dashboard.caa_form', 'dashboard.v2.caa_form');
}]);

// /caa_form_confirm/{token} (the classic public state, app.js) → /v2/caa_form_confirm/{token} for everyone, whatever the switch
// says. Same params; a typed / e-mailed address is REPLACED (Back never returns to the classic URL), an in-app go is pushed.
app.run(['$rootScope', '$state', '$location', function ($rootScope, $state, $location) {
    $rootScope.$on('$stateChangeStart', function (event, toState, toParams) {
        if (event.defaultPrevented || toState.name !== 'caa_form_confirm') { return; }
        event.preventDefault();
        var href = ($state.href(toState, toParams) || '').split('?')[0].replace(/^#/, '');
        $state.go('caa_form_confirm_v2', { token: toParams && toParams.token }, { location: href && $location.path() === href ? 'replace' : true });
    });
}]);

// body.cff-public while the public signing page shows: no app header, so no body padding (css/v2/caa-form.css)
app.run(['$rootScope', function ($rootScope) {
    $rootScope.$on('$stateChangeSuccess', function (event, toState) {
        document.body.classList.toggle('cff-public', !!(toState.data && toState.data.cffPublic));
    });
}]);


// ═══════════════════════════════════════════════════════════════════════
// CffV2Data — the calls and the words (one place; raw values never reach the screen)
// ═══════════════════════════════════════════════════════════════════════
app.factory('CffV2Data', CffV2Data);
CffV2Data.$inject = ['$http', '$q', 'InsCore', 'CaaFormsService', 'CfmV2Data', 'LogbookEndorsementsService'];
function CffV2Data($http, $q, InsCore, CaaFormsService, CfmV2Data, LogbookEndorsementsService) {
    var C = InsCore;
    var ROLE = { applicant: 'Applicant', instructor: 'Instructor', examiner: 'Examiner', hot: 'Head of Training' };
    var FCL = 'Training Flight(s) iaw FCL.740.A(b)(1)(ii)';
    /* the page's words for the editor schema's labels (the mockup's), by key; group titles by the schema's title */
    var LABELS = {
        total_hours_validity: 'Total hours in the validity period', total_hours_12m: 'Total hours in the last 12 months',
        pic_hours_12m: 'Hours as pilot in command, last 12 months', ato_dto_name: 'Training organisation', ato_dto_ref: 'Organisation reference',
        purpose: 'What the copy is for', document_notes: 'Notes about the documents',
        /* 28 Nov 2026 (caatpl): SRG2129 in examiner.html's words */
        failure_rows: 'Sections to fly again', retest_details: 'Further training'
    };
    var REVAL_LABELS = { previous_expiry_date: 'Rating runs out on' };
    var GROUPS = { 'Test details': 'The test', 'Aircraft / FSTD': 'Aircraft', 'Failure details': 'Not passed',
        'Training organisation': 'Section 3 of the form: the training organisation' };
    var OPTION_WORDS = { reval_proficiency_check: 'Revalidation or proficiency check' };
    /* where a box came from → [words, icon]; {first} = the member's first name.
       28 Nov 2026 (caatpl, examiner.html's words): a form prepared from a skill test says `booking` (the test as arranged),
       `bookin` (the times from the book-in), `result` (the examiner's result: typed, so not "records") and `earlier` (a
       retest's first attempt; the detail is its date). The detail of `bookin` and `club` belongs with the value ("13:36 ·
       brakes off", "UK.DTO.0123 · DTO"), not the chip. */
    var ORIGIN = { profile: ['{first}’s profile', 'fa-id-badge'], licence: ['Licence on file', 'fa-id-card'], rating: ['Rating on file', 'fa-id-card'],
        logbook: ['{first}’s logbook', 'fa-book'], records: ['Training records', 'fa-graduation-cap'], tags: ['Flight tags', 'fa-tags'],
        course: ['The course', 'fa-graduation-cap'], club: ['Club details', 'fa-building'],
        booking: ['The booking', 'fa-calendar-check'], bookin: ['{first}’s book-in', 'fa-plane-arrival'], earlier: ['The first attempt', 'fa-history'] };
    var VALUE_DETAIL = { bookin: true, club: true };
    var RES = { pass: { tone: 'good', t: 'Pass', ic: 'fa-check' }, fail: { tone: 'bad', t: 'Fail', ic: 'fa-times' }, na: { tone: 'muted', t: 'Not taken', ic: '' }, '': { tone: 'muted', t: 'Not marked', ic: '' } };
    var schemaCache = {};

    var S = {
        ROLE: ROLE, FCL: FCL, RES: RES,
        // words
        roleThe: roleThe, list: list, plural: plural, hm: C.hm, first: C.firstName, fDate: C.fDate, fDay: C.fDay, fDayLong: C.fDayLong, fTime: C.fTime,
        when: when, size: size, initials: C.initials, me: C.me, myId: C.myId, empty: empty, parseHours: CaaFormsService.parseHours, why: why,
        typeWords: typeWords, schema: schema, readSections: readSections, srcChip: srcChip, fmtValue: fmtValue, matrix: matrix, allPassed: allPassed, elig: elig, ext: ext,
        hotSection: hotSection, hidden: hidden,
        // the page
        page: page, pages: pages, save: save, submit: submit, sign: sign, decline: decline, revert: revert, cancel: cancel, remind: remind,
        sendExternal: sendExternal, resendExternal: resendExternal, caaSent: caaSent, caaUndo: caaUndo,
        upload: upload, file: file, removeFile: removeFile, pdf: pdf, saveBlob: saveBlob, blobUrl: blobUrl,
        mySignature: mySignature, endorse: endorse,
        // the public page
        pubRead: pubRead, pubSign: pubSign, pubDecline: pubDecline, pubCopy: pubCopy
    };
    return S;

    // ── words ──
    function empty(v) { return v === '' || v === null || v === undefined || (angular.isArray(v) && !v.some(rowFilled)); }
    /* a row of a table box (SRG2129's reasons) with anything typed in it */
    function rowFilled(r) { return !!r && Object.keys(r).some(function (k) { return k.charAt(0) !== '$' && String(r[k] === null || r[k] === undefined ? '' : r[k]).trim() !== ''; }); }
    function roleThe(r) { return r === 'hot' ? 'the Head of Training' : 'the ' + String(ROLE[r] || r || '').toLowerCase(); }
    function list(a) { a = (a || []).filter(Boolean); return a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : (a[0] || ''); }
    function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
    /* 'Tue 4 Nov, 10:05' */
    function when(s) { return s ? C.fDay(s) + (C.fTime(s) ? ', ' + C.fTime(s) : '') : ''; }
    function size(b) { b = +b || 0; return b >= 1048576 ? (Math.round(b / 104857.6) / 10) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
    /* the form kind in the lists' words (CfmV2Data, the v2 CAA list): short name, code, issue, icon, family */
    function typeWords(type, files) {
        type = type || {};
        var w = CfmV2Data.typeOf(type.form_type), fromList = w && w.short && w.short !== w.title;
        var short = fromList ? w.short : (type.short || type.title || 'CAA form');
        var docs = (files || []).map(function (x) { return String(x.document_label || '').toLowerCase(); }).filter(Boolean).join(', ');
        var icon = type.form_type === 'caa5017' ? 'fa-moon' : ({ reval: 'fa-sync-alt', skill: 'fa-clipboard-check', copy: 'fa-copy', cert: 'fa-graduation-cap', club_cert: 'fa-certificate' }[type.fam] || 'fa-file-contract');
        var title = short + (type.fam === 'copy' && docs ? ': ' + docs : '');
        return { short: short, title: title, Title: title.charAt(0).toUpperCase() + title.slice(1), code: type.code || '', issue: type.issue || '', icon: icon, fam: type.fam || '' };
    }

    /* the editor schema (CaaFormsService.schema, shared with v1) in the page's words */
    function schema(formType) {
        if (schemaCache[formType]) { return schemaCache[formType]; }
        var reval = CaaFormsService.isRevalType(formType);
        var groups = angular.copy(CaaFormsService.schema(formType, true)).map(function (g) {
            g.title = GROUPS[g.title] || g.title;
            g.fields.forEach(function (d) {
                /* section 3 of a skill test report (group 'org') keeps the schema's words: "Organisation", "Approval reference" */
                d.label = (reval && REVAL_LABELS[d.key]) || (g.key !== 'org' && LABELS[d.key]) || d.label;
                if (d.type === 'select') {
                    d.opts = (d.options || []).map(function (o) { return { v: o, t: OPTION_WORDS[o] || (d.optionLabels && d.optionLabels[o]) || o }; });
                }
                d.wide = d.type === 'textarea' || d.type === 'bool' || !!d.full;
            });
            return g;
        });
        schemaCache[formType] = groups;
        return groups;
    }
    function fmtValue(d, v) {
        if (d.type === 'bool') { return { v: v && v !== '0' ? 'Yes' : 'No' }; }
        if (d.type === 'date') { return { v: C.fDate(v) || String(v) }; }
        if (d.type === 'hours') { var h = CaaFormsService.parseHours(v); return h === null ? { v: String(v) } : { v: C.hm(h), sm: '· prints as ' + (+h) }; }
        if (d.type === 'select') { var o = (d.opts || []).filter(function (x) { return x.v === v; })[0]; return { v: o ? o.t : String(v) }; }
        return { v: String(v) };
    }
    /* where a box came from: { rec, ic, l, d, vs } or null (empty box · source not recorded). d = a short count beside the
       chip ("58 flights"); vs = words that go with the value instead ("brakes off"). */
    /* you (29 Nov 2026, polish fix "shared"): the reader is the member the form is about: "Your profile", never "B28’s profile" */
    function srcChip(src, subjectFirst, meId, you) {
        if (!src || src.origin === 'unknown') { return null; }
        var by = src.by || {}, mine = meId && +by.user_id === +meId;
        if (src.origin === 'typed') {
            return { rec: false, ic: 'fa-keyboard', l: mine ? 'Typed by you' : 'Typed by ' + (C.firstName(by.name) || 'hand') };
        }
        if (src.origin === 'result') {   // its detail goes with the value: "cut to fit the form: the first 2,000 characters …" (caatpl fix)
            return { rec: false, ic: 'fa-poll', l: mine ? 'Your result' : (C.firstName(by.name) ? C.firstName(by.name) + '’s result' : 'The examiner’s result'), vs: src.detail || null };
        }
        var L = ORIGIN[src.origin] || ['ToAviate’s records', 'fa-database'], l = you ? L[0].replace('{first}’s', 'Your') : L[0].replace('{first}', subjectFirst || 'The member');
        if (src.origin === 'earlier') {   // "The first attempt, 22 Oct" (the year only when it is not this year's)
            var ed = src.detail ? C.fDate(src.detail) : '';
            if (ed && ed.slice(-4) === String(new Date().getFullYear())) { ed = ed.slice(0, -5); }
            return { rec: true, ic: L[1], l: l + (ed ? ', ' + ed : '') };
        }
        if (VALUE_DETAIL[src.origin]) { return { rec: true, ic: L[1], l: l, vs: src.detail || null }; }
        return { rec: true, ic: L[1], l: l, d: src.detail || null };
    }
    /* a box the page leaves out (caatpl fix, 28 Nov 2026): SRG2129's old "Failed items" block once a reasons row is filled in
       (the PDF then never prints it: hideWith), and a first attempt's empty retest rows (hideEmpty, when reading) */
    function hidden(d, data, editing) {
        if (d.hideWith && angular.isArray((data || {})[d.hideWith]) && data[d.hideWith].some(rowFilled)) { return true; }
        return !editing && !!d.hideEmpty && empty((data || {})[d.key]);
    }
    /* What an EMPTY box's line says after its reason: only what can still happen, for THIS reader (29 Nov 2026, polish fix
       caaform r1; Fable 5.2: "You are still filling the form in" to an examiner with no box to type in, "… by taking the form back
       to a draft" to people who can't, and on completed forms). The facts come with the box (CaaFormsV2::boxes_out): done, and on
       a skill-test form skill / from ('bookin' | 'profile') / fills (still fills in by itself) / booked_in / frozen (signed). */
    function missTail(o, d, b) {
        var first = o.subjectFirst || 'the member', isSub = !!o.isSubject;
        if (b && b.done) { return 'It is blank on the finished form.'; }
        if (b && b.skill) {
            if (b.fills && b.from === 'bookin') { return isSub ? 'It fills in from your book-in once you have booked in.' : 'It fills in from ' + first + '’s book-in once ' + first + ' has booked in.'; }
            if (b.fills && b.from === 'profile') { return isSub ? 'Add it under My Account → Profile and it fills in here.' : 'It fills in from ' + first + '’s profile once it is added there.'; }
            var why = !b.frozen && b.from === 'bookin' && b.booked_in ? (isSub ? 'It is not on your book-in.' : 'It is not on ' + first + '’s book-in.') + ' ' : '';
            if (b.frozen) {
                return o.manage ? 'To add it, take the form back to a draft (signatures so far are cancelled)' + (b.from ? ': it then fills in again from the ' + (b.from === 'bookin' ? 'book-in' : 'profile') + '.' : '.')
                    : o.outsider ? 'If it matters, decline and say so.' : 'It prints blank: the form was signed without it. Only the Head of Training or an admin can take the form back to a draft to add it.';
            }
            if (!o.manage) { return why + 'It prints blank.'; }
            return why + (o.locked ? 'To add it, take the form back to a draft.' : 'Type it in while the form is a draft.');
        }
        return o.locked
            ? (o.manage ? 'To add it, take the form back to a draft (signatures so far are cancelled).' : o.outsider ? 'If it matters, decline and say so.' : o.mine ? 'You can add it by taking the form back to a draft.' : (o.initiator || 'Whoever started it') + ' can add it by taking the form back to a draft.')
            : (isSub && d.key === 'caa_reference_number' ? 'Add it under My Account → Profile and it fills in here.' : o.mine ? 'You are still filling the form in.' : (o.initiator || 'Whoever started it') + ' is still filling the form in.');
    }
    /* The form read through, section by section (the page when it isn't being edited, and the public page).
       o = { form_data, sources, boxes, form_type, locked, manage, outsider, isSubject, initiator, mine, subjectFirst, meId }
       mine = the reader started the form (29 Nov 2026, final review): the lines then say "You", never their own name */
    function readSections(o) {
        var data = o.form_data || {}, boxes = o.boxes || {};
        return schema(o.form_type).map(function (g, gi) {
            var miss = 0;
            var rows = g.fields.map(function (d) {
                var v = data[d.key], b = boxes[d.key] || null, f;
                if (hidden(d, data)) { return null; }
                if (d.type === 'bool') { return { k: d.key, l: d.label, v: fmtValue(d, v).v }; }
                if (empty(v)) {
                    if (d.type === 'textarea') { return null; }
                    if (!b || b.state === 'optional' || b.state === 'tick') { return { k: d.key, l: d.label, na: true, v: 'Left empty', sm: b && b.ok ? '· ' + b.ok : '' }; }
                    miss++;
                    return { k: d.key, l: d.label, miss: true, v: 'Not filled in', why: ((b && b.why) || 'Not filled in.') + ' ' + missTail(o, d, b) };
                }
                var chip = srcChip((o.sources || {})[d.key], o.subjectFirst, o.meId, !!o.isSubject);
                /* a table box (SRG2129's reasons for failure): one line per row, as the CAA's table prints them */
                if (d.type === 'rows') {
                    return v.filter(rowFilled).map(function (r, i) {
                        return { k: d.key + '.' + i, l: 'Section ' + (r.section || '?') + (r.sub ? ' · ' + r.sub : ''), v: r.reason || 'No reason given', na: !r.reason, chip: i === 0 ? chip : null };
                    });
                }
                f = fmtValue(d, v);
                if (chip && chip.vs) { f.sm = (f.sm ? f.sm + ' ' : '') + '· ' + chip.vs; }
                return { k: d.key, l: d.label, v: f.v, sm: f.sm, long: d.type === 'textarea', chip: chip };
            }).filter(Boolean);
            rows = [].concat.apply([], rows.map(function (r) { return angular.isArray(r) ? r : [r]; }));
            return { gi: gi, id: 'cff-sec-' + gi, key: g.key || '', t: (gi + 1) + ' · ' + g.title, icon: g.icon || 'fa-list', rows: rows, miss: miss };
        });
    }
    /* a skill test's sections and items: SRG2128 / SRG2130 = sections 1–6 × a–h; SRG1157 / SRG1176 = the printed item ids.
       28 Nov 2026 (caatpl): the grid comes from the page read's type.matrix when there is one ({sections, letters, na}:
       the NPPL(A) report is 5 × a–i; the cells the CAA pre-prints "N/A" are drawn as such and never tapped); else as before.
       t = the page read's type (or a form type, as before). */
    function matrix(t) {
        var formType = angular.isObject(t) ? t.form_type : t, M = angular.isObject(t) ? t.matrix : null;
        if (M && M.sections && M.letters) {
            var letters = String(M.letters).split(''), na = {};
            (M.na || []).forEach(function (c) { na[c] = true; });
            return { kind: 'letters', n: M.sections.length, wide: letters.length > 8, rows: M.sections.map(function (n) {
                n = String(n);
                return { key: n, label: 'Section ' + n, cells: letters.map(function (l) { return { id: n + l, l: l, pre: !!na[n + l] }; }) };
            }) };
        }
        if (CaaFormsService.isMatrixType(formType)) {
            return { kind: 'letters', n: CaaFormsService.matrix.sections.length, rows: CaaFormsService.matrix.sections.map(function (n) {
                return { key: n, label: 'Section ' + n, cells: CaaFormsService.matrix.letters.map(function (l) { return { id: n + l, l: l }; }) };
            }) };
        }
        var g = CaaFormsService.grids[formType];
        if (!g) { return null; }
        return { kind: 'grid', rows: g.map(function (s) { return { key: s.key, label: s.label.replace(/\s+—.*$/, ''), sub: s.label.replace(/^[^—]*—\s*/, ''), cells: s.items.map(function (i) { return { id: i, l: i }; }) }; }) };
    }
    /* "All six sections passed" when every section taken is a pass (a section not taken, e.g. the multi-engine section on a
       single-engine test, is left out of the count), else '' */
    function allPassed(mx, cellOf) {
        var NUM = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];   // inside: code after `return S` never runs
        if (!mx || mx.kind !== 'letters') { return ''; }
        var taken = mx.rows.filter(function (r) { return cellOf(r.key) !== 'na'; });
        if (!taken.length || !taken.every(function (r) { return cellOf(r.key) === 'pass'; })) { return ''; }
        var n = taken.length;
        return n === 1 ? 'The section passed' : 'All ' + (NUM[n] || n) + ' sections passed';
    }
    /* the part of the form the Head of Training completes, from type.hot_section ("section 3, the training organisation"):
       { sec: 'section 3', what: 'the training organisation' } or null (the form only has them countersign) */
    function hotSection(type) {
        var h = type && type.hot_section ? String(type.hot_section) : '';
        if (!h) { return null; }
        var i = h.indexOf(',');
        return { sec: i > -1 ? h.slice(0, i).trim() : h, what: i > -1 ? h.slice(i + 1).trim() : '' };
    }

    /* the revalidation check, for the card (form.elig: frozen at sending, live on a draft) */
    function elig(e, o) {
        if (!e) { return null; }
        var tr = e.training || null, me = o.meId;
        var fails = (e.checks || []).filter(function (c) { return !c.pass; }).length;
        var cands = ((tr && tr.candidates) || []).map(function (c) {
            var mineFlight = !c.instructor_id || +c.instructor_id === +me;
            return { c: c, day: C.fDay(c.flight_date), reg: c.registration, h: C.hm(c.hours), colour: c.colour || null, by: c.instructor_name || '',
                st: c.endorsed_now ? 'on' : (e.can_endorse && mineFlight && c.kind === 'club' && !o.outsider ? 'btn' : 'off') };
        });
        var onH = ((tr && tr.candidates) || []).filter(function (c) { return c.endorsed_now; }).reduce(function (a, c) { return a + (+c.hours || 0); }, 0);
        var ss = e.since_sent || null;
        return {
            pass: !!e.all_pass, fails: fails, rating: e.rating || '', ref: e.ref || '', frozen: !!e.frozen, at: e.at, message: e.message || null,
            wins: (e.windows || []).map(function (w) { return { label: w.label, from: C.fDate(w.from), to: C.fDate(w.to), total: C.hm(w.total), pic: C.hm(w.pic), put: C.hm(w.put) }; }),
            checks: (e.checks || []).map(function (c) {
                var h = c.unit === 'h';
                return { label: c.label, ok: !!c.pass, n: h ? C.hm(c.computed) : String(c.computed), of: h ? C.hm(c.required) : String(c.required) };
            }),
            training: !!tr, trainPass: !!(tr && tr.pass), required: tr ? +tr.required || 1 : 1,
            cands: cands, mineToEndorse: cands.some(function (x) { return x.st === 'btn'; }),
            done: !!(tr && !tr.pass && ((ss && ss.meets_now) || (onH >= (+tr.required || 1)))), doneH: C.hm(onH || (ss && ss.hours) || 0),
            flights: (e.flights || []).map(function (x) {
                return { date: C.fDate(x.date), reg: x.registration, colour: x.colour || null, how: (+x.pic_time > 0 ? 'pilot in command' : 'with an instructor') + ' · ' + plural(+x.landings || 0, 'landing'),
                    h: C.hm((+x.pic_time || 0) + (+x.dual_time || 0)) };
            }),
            autoNote: ss && ss.auto_note ? ss.auto_note : ''
        };
    }
    /* an outside signer's link, in words */
    function ext(b, seesMail) {
        var L = b.link || {}, sent = L.sent_at, runs = L.expires_at;
        var count = +L.send_count || 1;
        return {
            dead: !!L.expired, sentDay: C.fDay(sent), runsDay: C.fDay(runs), runsLong: C.fDayLong(runs),
            line: (seesMail && b.signer.email ? b.signer.email + ' · ' : '') + 'signs from a link, without an account · ' + (L.expired ? 'send a new one' : 'the link works until ' + C.fDayLong(runs))
                + ' · sent ' + (count === 1 ? 'once' : count + ' times') + ' (' + (L.max_sends || 5) + ' at most)'
        };
    }

    // ── http (the v2 convention: an answer, or { success:false, error, message, status, data }) ──
    function body(r) { return r || { success: false, message: 'ToAviate did not answer. Please try again.' }; }
    /* a refusal's detail (state, field, fields). These endpoints refuse with HTTP 200, so InsCore hands the body back as is and
       the detail sits at the top level; only a non-2xx answer carries it under r.data (InsCore.handleError). */
    function why(r, key) {
        if (!r) { return undefined; }
        if (r[key] !== undefined && r[key] !== null) { return r[key]; }
        return r.data && typeof r.data === 'object' ? r.data[key] : undefined;
    }
    function page(id) { return C.get('caa_forms/v2/' + id).then(body); }
    function pages(id) { return C.get('caa_forms/v2/' + id + '/pages').then(body); }
    function save(id, formData) { return C.put('caa_forms/' + id, { form_data: formData }).then(body); }
    function submit(id, b) { return C.post('caa_forms/v2/' + id + '/submit', b).then(body); }
    function sign(id, b) { return C.post('caa_forms/' + id + '/sign', b).then(body); }
    function decline(id, role, reason) { return C.post('caa_forms/v2/' + id + '/decline', { role: role, reason: reason }).then(body); }
    function revert(id, note) { return C.post('caa_forms/v2/' + id + '/revert', { note: note || null }).then(body); }
    function cancel(id, reason) { return C.post('caa_forms/v2/' + id + '/cancel', { reason: reason || null }).then(body); }
    function remind(id, role) { return C.post('caa_forms/v2/' + id + '/remind', { role: role }).then(body); }
    function sendExternal(id, b) { return C.post('caa_forms/' + id + '/send_external', b).then(body); }
    function resendExternal(id, role) { return C.post('caa_forms/' + id + '/resend_external', { role: role }).then(body); }
    function caaSent(id, date) { return C.post('caa_forms/v2/' + id + '/caa_sent', date ? { date: date } : {}).then(body); }
    function caaUndo(id) { return C.del('caa_forms/v2/' + id + '/caa_sent').then(body); }
    function upload(id, file, label) { return CaaFormsService.UploadFile(id, file, label).then(body); }
    function file(id, fileId) { return CaaFormsService.GetFile(id, fileId).then(body); }
    function removeFile(id, fileId) { return CaaFormsService.DeleteFile(id, fileId).then(body); }
    function mySignature() { return LogbookEndorsementsService.GetMySignature().then(body); }
    function endorse(b) { return LogbookEndorsementsService.SignDirect(b).then(body); }
    /* the official PDF as a blob; purpose 'preview' | 'download' goes into the history */
    function pdf(id, purpose, fallbackName) { return blob('/api/v1/caa_forms/' + id + '/pdf?purpose=' + encodeURIComponent(purpose || 'preview'), fallbackName); }
    function blob(url, fallbackName) {
        return $http.get(url, { responseType: 'blob' }).then(function (res) {
            var d = res.data, type = (d && d.type) || '';
            if (type.indexOf('json') > -1) { return readJson(d); }   // a refusal answered as JSON
            return { success: true, blob: d, filename: res.headers('X-Filename') || fallbackName || 'CAA form.pdf' };
        }, function (res) {
            if (res && res.data && res.data.type && res.data.type.indexOf('json') > -1) { return readJson(res.data); }
            return { success: false, message: 'The PDF could not be made. Please try again.', status: res ? res.status : 0 };
        });
    }
    function readJson(b) {
        var d = $q.defer(), r = new FileReader();
        r.onload = function () { var j = null; try { j = JSON.parse(r.result); } catch (e) { j = null; } d.resolve(j && typeof j === 'object' ? angular.extend({ success: false }, j) : { success: false, message: 'The PDF could not be made.' }); };
        r.onerror = function () { d.resolve({ success: false, message: 'The PDF could not be made.' }); };
        r.readAsText(b);
        return d.promise;
    }
    function saveBlob(b, name) {
        var url = URL.createObjectURL(b), a = document.createElement('a');
        a.href = url; a.download = name; document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    }
    /* a data: URI (a document to certify) as an object URL — a PDF frame won't take a data: URI in every browser */
    function blobUrl(dataUri) {
        var m = /^data:([^;,]+)?(;base64)?,(.*)$/.exec(dataUri || '');
        if (!m) { return null; }
        var raw = m[2] ? atob(m[3]) : decodeURIComponent(m[3]), n = raw.length, arr = new Uint8Array(n);
        for (var i = 0; i < n; i++) { arr[i] = raw.charCodeAt(i); }
        return { url: URL.createObjectURL(new Blob([arr], { type: m[1] || 'application/octet-stream' })), type: m[1] || '' };
    }

    // ── the public page ──
    function pubRead(token) { return C.get('pub/v2/caa/' + encodeURIComponent(token)).then(body); }
    function pubSign(token, b) { return C.post('pub/v2/caa/' + encodeURIComponent(token) + '/sign', b).then(body); }
    function pubDecline(token, reason) { return C.post('pub/v2/caa/' + encodeURIComponent(token) + '/decline', { reason: reason }).then(body); }
    function pubCopy(token) { return blob('/api/v1/pub/v2/caa/' + encodeURIComponent(token) + '/copy', 'Signed CAA form.pdf'); }
}


// ═══════════════════════════════════════════════════════════════════════
// <cff-pad ng-model="vm.sg.sig" who="…"> — the signature pad as drawn (white paper, dark ink in BOTH themes: it prints on a
// white CAA form). Model '' or a data:image/png URL (what POST …/sign takes), on libs/js/signature_pad.js (global SignaturePad)
// like <sig-pad>; the drawing is restored when the window resizes (phone keyboards fire resize). Clear sits in the bar above.
// ═══════════════════════════════════════════════════════════════════════
app.directive('cffPad', ['$timeout', function ($timeout) {
    return {
        restrict: 'E',
        require: 'ngModel',
        scope: { who: '@', label: '@' },
        template:
            '<div class="cff-padbar"><span class="ta-label">{{ label || \'Your signature\' }}</span><button type="button" class="ta-link" ng-click="clear()" ng-disabled="empty" no-busy-guard><i class="fas fa-eraser"></i>Clear</button></div>' +
            '<div class="cff-pad" ng-class="{\'cff-pad--on\': !empty}"><span class="cff-pad__hint"><i class="fas fa-signature"></i>Sign here<span class="ta-phone-only"> with your finger</span><span class="ta-desk-only"> with the mouse, a pen or a finger</span></span>' +
            '<span class="cff-pad__line"></span><span class="cff-pad__who">{{ who }}</span><canvas aria-label="Signature pad: draw your signature"></canvas></div>',
        link: function (scope, element, attrs, ngModel) {
            var canvas = element[0].querySelector('canvas'), pad = null, last = '';
            scope.empty = true;
            function resize() {
                var k = Math.max(1, Math.min(window.devicePixelRatio || 1, 2)), w = canvas.offsetWidth, h = canvas.offsetHeight;
                if (!w || !h) { return; }
                canvas.width = w * k; canvas.height = h * k;
                canvas.getContext('2d').scale(k, k);
                if (pad) { pad.clear(); if (last) { pad.fromDataURL(last, { width: w, height: h }); } }
            }
            function set(v) { last = v; scope.empty = !v; ngModel.$setViewValue(v); }
            function init() {
                if (typeof SignaturePad === 'undefined') { console.log('cffPad: SignaturePad library missing'); return; }
                resize();
                pad = new SignaturePad(canvas, { penColor: '#14213d', minWidth: 0.9, maxWidth: 2.4 });
                pad.addEventListener('endStroke', function () { scope.$applyAsync(function () { set(pad.isEmpty() ? '' : pad.toDataURL('image/png')); }); });
            }
            scope.clear = function () { if (pad) { pad.clear(); } set(''); };
            ngModel.$render = function () { if (!ngModel.$viewValue && last) { scope.clear(); } };
            $timeout(init, 60);
            function onResize() { scope.$applyAsync(resize); }
            window.addEventListener('resize', onResize);
            scope.$on('$destroy', function () { window.removeEventListener('resize', onResize); if (pad) { pad.off(); } });
        }
    };
}]);

/* <input type="file" cff-file="vm.picked($files)"> — Angular 1.4 has no ng-change for a file input */
app.directive('cffFile', ['$parse', function ($parse) {
    return { restrict: 'A', link: function (scope, el, attrs) {
        var fn = $parse(attrs.cffFile);
        el.on('change', function () { var files = el[0].files; scope.$apply(function () { fn(scope, { $files: files }); }); el[0].value = ''; });
    } };
}]);


// ═══════════════════════════════════════════════════════════════════════
// The form page — dashboard.v2.caa_form
// ═══════════════════════════════════════════════════════════════════════
app.controller('CffFormV2Controller', CffFormV2Controller);
CffFormV2Controller.$inject = ['$scope', '$rootScope', '$state', '$stateParams', '$timeout', '$interval', '$window', '$document', '$q', 'CffV2Data', 'CfmV2Data', 'ToastService', 'TaDocFull', 'DesignService'];
function CffFormV2Controller($scope, $rootScope, $state, $stateParams, $timeout, $interval, $window, $document, $q, D, CfmV2Data, ToastService, TaDocFull, DesignService) {
    var vm = this, id = parseInt($stateParams.id, 10) || 0, me = D.myId(), urls = [];
    vm.D = D;
    vm.id = id;
    vm.st = 'loading';            // loading | ready | error | forbidden | notfound | cancelled
    vm.dlg = null;                // sign | signed | decline | send | revert | cancel | ext | endorse
    vm.fly = null;                // { steps, step } while something is saved (the runway)
    vm.tech = false; vm.histAll = false; vm.decl = null; vm.flts = false; vm.rs = null; vm.rmFile = null;
    vm.touched = {}; vm.ferr = {};
    vm.att = { label: '', busy: false, err: null };
    vm.who = { mode: 'any', named: '', email: '', name: '', num: '' };
    vm.ed = { f: {}, secMiss: [], missing: [] };
    vm.LABEL_CHIPS = ['Passport', 'Driving licence', 'Licence', 'Medical certificate'];
    vm.DECLINE_CHIPS = ['A detail about me is wrong', 'The hours don’t match the logbook', 'I am not the right person to sign this'];

    var origin = studentRecordsOrigin();
    load();

    // ── loading ──
    function load(quiet) {
        if (!id) { vm.st = 'notfound'; return $q.when(); }
        if (!quiet) { vm.st = 'loading'; }
        return D.page(id).then(function (P) {
            if (!P || P.success === false) {
                if (quiet && vm.P) { ToastService.error('Not up to date', (P && P.message) || 'The form could not be read again. Reload the page.'); return; }
                vm.st = P && P.error === 'FORBIDDEN' ? 'forbidden' : P && P.error === 'NOT_FOUND' ? 'notfound' : 'error';
                vm.err = (P && P.message) || '';
                zone(null);
                return;
            }
            build(P);
        });
    }
    vm.retry = function () { load(); };

    function build(P) {
        vm.P = P; vm.viewer = P.viewer || {}; vm.actions = P.actions || {}; vm.f = P.form || {};
        var f = vm.f, V = vm.viewer;
        zone(V.zone);
        vm.t = D.typeWords(f.type, f.files);
        vm.subjectFirst = (f.subject && (f.subject.first_name || D.first(f.subject.name))) || 'the member';
        vm.initiator = (f.initiator && f.initiator.name) || 'Whoever started it';
        vm.isIns = V.zone === 'instructor';
        /* a skill-test form: in signing order, its examiner first (29 Nov 2026, polish) */
        var SO0 = { examiner: 0, instructor: 0, applicant: 1, hot: 2 };
        vm.signedBy = D.list(((f.type && f.type.roles) || []).slice().sort(function (a, b) { return f.skill_test ? SO0[a] - SO0[b] : 0; }).map(function (r) {
            return r === 'applicant' ? 'the applicant' : r === 'hot' ? 'the Head of Training' : f.skill_test ? 'the test’s ' + String(D.ROLE[r] || r).toLowerCase() : 'an ' + String(D.ROLE[r] || r).toLowerCase(); }));
        if (f.status === 'cancelled') {
            vm.st = 'cancelled';
            var c = f.cancelled || {};
            vm.cancelled = { by: (c.by && c.by.name) || 'Someone', at: D.when(c.at), reason: c.reason || '' };
            return;
        }
        vm.edit = !!vm.actions.can_edit && f.status === 'draft';
        vm.locked = f.status !== 'draft';
        /* 28 Nov 2026 (caatpl): the part the Head of Training completes (SRG2128 section 3) and the skill test the form was
           prepared from (its examiner signs first, then the applicant, then the Head of Training) */
        vm.hs = D.hotSection(f.type);
        vm.linked = f.skill_test || null;
        vm.sigs = (f.signatures || []).map(boxView);
        if (vm.linked) {   // in the order they sign: the examiner, the applicant, the Head of Training
            var SO = { examiner: 0, instructor: 0, applicant: 1, hot: 2 };
            vm.sigs.sort(function (a, b) { return (SO[a.b.role] || 0) - (SO[b.b.role] || 0); });
        }
        vm.signedN = vm.sigs.filter(function (b) { return b.b.status === 'signed'; }).length;
        vm.schema = D.schema(f.type.form_type);
        vm.mx = D.matrix(f.type);
        if (vm.mx && !vm.edit && !(f.form_data && f.form_data.sections)) { vm.mx = null; }
        /* 29 Nov 2026 (polish): the grid is part of the result, so it sits straight after the section that holds the result
           (examiner.html page 6), not after section 3 (the training organisation); null = after every section, as before */
        vm.mxAt = null;
        if (vm.mx) { vm.schema.some(function (g, gi) { if (g.fields.some(function (d) { return d.key === 'result'; })) { vm.mxAt = gi; return true; } return false; }); }
        /* where the item marks came from: their own source, else (a form prepared from a skill test) the result's */
        vm.mxChip = D.srcChip((f.sources || {}).sections || (vm.linked ? (f.sources || {}).result : null), vm.subjectFirst, me);
        vm.el = D.elig(f.elig, { meId: me });
        vm.hours = f.hours ? hoursView(f.hours) : null;
        vm.files = (f.files || []).map(function (x) { return { x: x, sub: (x.original_name || '') + ' · ' + D.size(x.file_size) }; });
        vm.secs = D.readSections({ form_data: f.form_data, sources: f.sources, boxes: f.boxes, form_type: f.type.form_type, locked: vm.locked,
            manage: !!(vm.actions.can_revert || vm.actions.can_cancel), isSubject: !!V.is_subject, initiator: vm.initiator, mine: !!V.is_initiator, subjectFirst: vm.subjectFirst, meId: me });
        hotRow(f, V);
        vm.notes = notes(f, V);
        vm.hist = history(P.history || [], f, V);
        vm.doc = docView(f);
        vm.manage = (vm.actions.can_revert || vm.actions.can_cancel) && f.status !== 'draft' && f.status !== 'completed';
        if (vm.edit) {
            if (!vm.draft || vm.draftFor !== f.id + ':' + f.updated_at) { seedDraft(f); }
            if (vm.who.mode === 'any' && !vm.whoTouched) { vm.who.mode = vm.actions.me_as_signer ? 'me' : 'any'; }
            /* a form prepared from a skill test: the server names the test's examiner, so there is nobody to choose */
            vm.signerRole = vm.linked ? null : ((f.type.roles || []).filter(function (r) { return r === 'instructor' || r === 'examiner'; })[0] || null);
            if (vm.signerRole && !vm.instructors) { loadInstructors(f.club.id); }
            recheck();
        } else {
            vm.draft = null;
        }
        vm.now = where(f, V);
        vm.primary = primary(f, V);
        vm.track = track(f, V);
        vm.st = 'ready';
    }

    /* section 3 of a skill test report (group 'org'), read through: its last line is who completes and signs it, the Head
       of Training (examiner.html: "Kate Ellis, Head of Training · after Hana" / "· signed", from the club's details) */
    function hotRow(f) {
        var g = vm.hs && hasRole('hot') ? (vm.secs || []).filter(function (s) { return s.key === 'org'; })[0] : null;
        if (!g) { return; }
        var box = vm.sigs.filter(function (x) { return x.b.role === 'hot'; })[0], b = box ? box.b : null;
        var before = vm.sigs.filter(function (x) { return x.b.role !== 'hot' && x.b.status === 'pending'; }).map(function (x) { return x.you ? 'you' : x.first; });   // "after you", never the reader's own name (polish fix)
        var sm = !b ? '· signs last' : b.status === 'signed' ? '· signed' : b.status === 'declined' ? '· declined' : before.length ? '· after ' + D.list(before) : '· now';
        g.rows.push({ k: 'hot_box', l: 'Completed and signed by', v: hotName() + ', Head of Training', sm: sm, chip: { rec: true, ic: 'fa-building', l: 'Club details' } });
        /* the card's pill (examiner.html): "Signed" once the Head of Training has signed, "After you" to a signer still to sign */
        var mineFirst = vm.sigs.some(function (x) { return x.you && x.b.role !== 'hot' && x.b.status === 'pending'; });
        g.pill = b && b.status === 'signed' ? { tone: 'good', ic: 'fa-check', t: 'Signed' } : mineFirst ? { tone: 'muted', t: 'After you' } : null;
    }
    /* caatpl fix (review 7): the roles the form is signed in = its own boxes once it is sent (an SRG2128 sent before 28 Nov
       2026 has no Head of Training box and completes without one), the type's on a draft (sending makes the boxes) */
    function hasRole(r) {
        if (vm.f.status === 'draft' || !(vm.sigs || []).length) { return (vm.f.type.roles || []).indexOf(r) > -1; }
        return vm.sigs.some(function (x) { return x.b.role === r; });
    }
    /* the Head of Training by name: who signed the box, else the club's */
    function hotName() {
        var box = (vm.sigs || []).filter(function (x) { return x.b.role === 'hot'; })[0];
        return (box && box.b.status === 'signed' && box.b.signer && box.b.signer.name) || (vm.f.hot && vm.f.hot.name) || 'The Head of Training';
    }
    /* "Kate Ellis, the Head of Training," in a sentence, or "the Head of Training" when the club has none named */
    function hotThe() { var n = hotName(); return n === 'The Head of Training' ? 'the Head of Training' : n + ', the Head of Training,'; }
    /* a skill-test form's examiner: the test's examiner named on its box once it is sent, else whoever prepared it (only the
       test's examiner can) — caatpl fix, review 20 */
    function examinerName() {
        var box = (vm.sigs || []).filter(function (x) { return x.b.role === 'examiner'; })[0], s = box && box.b.signer;
        return (s && s.user_id && (s.account_name || s.name)) || vm.initiator;
    }
    /* who gets the finished PDF by e-mail: the member, whoever started it and everyone who signed with an account (28 Nov);
       a completed form says who really got it (form.kept, kept with its "completed" step since the caatpl fix) */
    function mailedTo() {
        var k = vm.f.status === 'completed' && vm.f.kept;
        if (k && (k.emailed_to || []).length) { return uniq(k.emailed_to.slice()); }
        var a = [vm.f.subject && vm.f.subject.name, vm.initiator];
        (vm.sigs || []).forEach(function (x) { if (!x.b.external && x.b.signer && x.b.signer.user_id) { a.push(x.b.role === 'applicant' ? vm.f.subject.name : x.w.n); } });
        var hn = hotName();
        if (hasRole('hot') && hn !== 'The Head of Training') { a.push(hn); }
        return uniq(a);
    }

    /* the instructor zone (body[data-zone]) for an instructor or the Head of Training, nothing for the member (the mockup) */
    function zone(z) {
        if (!DesignService.isV2()) { return; }
        if (z === 'instructor') { document.body.setAttribute('data-zone', 'instructor'); document.body.setAttribute('data-nav', 'instructor'); }
        else { document.body.removeAttribute('data-zone'); document.body.removeAttribute('data-nav'); }
    }

    // ── Back: the student's record it was opened from, else the list (instructors) or My Account (the member) ──
    function studentRecordsOrigin() {
        var p = $rootScope.previousState && $rootScope.previousState.name;
        return p === 'dashboard.manage_user.student_records' || p === 'dashboard.v2.instructor_students';
    }
    vm.backLabel = function () { return origin ? 'Student records' : vm.shellIns() ? 'CAA forms' : 'My CAA forms'; };
    vm.back = function () {
        if (origin && $rootScope.safeBack) { $rootScope.safeBack(); return; }
        if (vm.shellIns()) { $state.go('dashboard.manage_user.caa_forms', { club_id: vm.f && vm.f.club ? vm.f.club.id : null }); return; }
        $state.go('dashboard.my_account.caa_forms');
    };
    function insAnywhere() { var a = (D.me().access || {}); return !!((a.instructor || []).length || (a.manager || []).length); }
    vm.shellIns = function () { return vm.isIns || ((vm.st === 'forbidden' || vm.st === 'notfound' || vm.st === 'error') && insAnywhere()); };

    // ── the people and their boxes ──
    function avOf(name, colour, instructor) { return instructor ? { code: D.initials(name), colour: colour || null, title: name + ' (instructor)' } : null; }
    function boxView(b) {
        var f = vm.f, V = vm.viewer, s = b.signer || {}, w = {};
        if (b.role === 'applicant') { w = { n: (f.subject && f.subject.name) || s.name || 'The applicant', av: null, ic: 'fa-user' }; }
        else if (b.external) { w = { n: s.name || s.email || 'Someone outside the club', ic: 'fa-envelope', ext: true }; }
        else if (s.user_id) { w = { n: s.name || s.account_name || 'Someone', av: avOf(s.account_name || s.name, s.colour, true) }; }
        else if (b.role === 'hot') { w = { n: (f.hot && f.hot.name) || 'The Head of Training', av: f.hot ? avOf(f.hot.name, null, true) : null, ic: 'fa-user-tie' }; }
        else { w = { n: 'Any instructor at the club', ic: 'fa-users', any: true }; }
        var you = (s.user_id && +s.user_id === me) || (b.role === 'applicant' && V.is_subject);
        var x = { b: b, w: w, you: !!you, first: D.first(w.n), role: D.ROLE[b.role] || b.role, the: D.roleThe(b.role), mine: !!b.can_sign };
        x.roleSub = x.role + (b.role === 'applicant' ? ' · the member the form is about' : b.role === 'hot' && vm.hs ? ' · completes ' + vm.hs.sec : '');
        if (b.status === 'signed') {
            x.pill = { tone: 'good', t: 'Signed ' + D.when(b.signed_at), ic: 'fa-check' };
            x.line = (s.name || w.n) + (s.number ? ' · No. ' + s.number : '') + (b.external ? ' · from the e-mailed link' : '');
            /* caatpl fix (review 8): signed on paper, the scan attached (opened in the document viewer) */
            if (b.paper_file_id) { x.paper = (f.files || []).filter(function (y) { return +y.id === +b.paper_file_id; })[0] || { id: b.paper_file_id, document_label: 'Signed on paper' }; }
        } else if (b.status === 'declined') {
            x.pill = { tone: 'bad', t: 'Declined' + (b.signed_at ? ' ' + D.fDay(b.signed_at) : ''), ic: 'fa-times-circle' };
        } else if (b.external) {
            x.ext = D.ext(b, V.sees_emails);
            x.pill = x.ext.dead ? { tone: 'bad', t: 'The link ran out ' + x.ext.runsDay, ic: 'fa-unlink' } : { tone: 'pend', t: 'E-mailed ' + x.ext.sentDay, ic: 'fa-envelope' };
            x.line = x.ext.line;
        } else {
            x.pill = !b.live ? { tone: 'muted', t: f.status === 'declined' ? 'Not signed' : b.waits_for_examiner ? 'After the examiner' : 'After the others' } : b.can_sign ? { tone: 'warn', t: 'Waiting for you', ic: 'fa-pen-nib' }
                : w.any ? { tone: 'pend', t: 'Nobody named', ic: 'fa-users' } : { tone: 'info', t: 'Waiting', ic: 'fa-hourglass-half' };
            if (b.live && !b.can_sign) {
                x.line = w.any ? 'It shows in every instructor’s “To sign” list; the first to sign it takes it.'
                    : b.role === 'hot' ? 'Asked by e-mail ' + D.fDay(b.asked_at) + ' · a deputy can countersign instead.'
                    : 'Asked by e-mail ' + D.fDay(b.asked_at) + (b.reminded_at ? ' · reminded ' + D.when(b.reminded_at) : '') + (b.role === 'applicant' && V.is_subject && V.read_only ? ' · you can’t sign: your membership has ended' : '') + '.';
            } else if (b.waits_for_examiner) {   // caatpl fix (review 5): a skill-test form's applicant is asked once the examiner has signed
                x.line = 'Asked by e-mail once the examiner has signed.';
            }
            /* caatpl fix (review 11): the applicant's membership has ended, so they can't sign (the server says READ_ONLY) */
            if (b.member_ended && !V.is_subject) { x.line = (x.line ? x.line + ' ' : '') + 'Their membership of ' + ((f.club && f.club.title) || 'the club') + ' has ended, so they can’t sign it until it is renewed.'; }
        }
        if (b.email_failed_at && b.status === 'pending') { x.failed = 'The last e-mail to ' + (w.ext ? 'them' : x.first) + ' could not be sent (' + D.when(b.email_failed_at) + '). Tell them yourself' + (b.can_remind ? ', or remind them again.' : '.'); }
        x.remindedWait = !b.can_remind && b.remind_after && b.live && !w.ext && b.role !== 'hot' && (vm.actions.can_revert || vm.actions.can_cancel) ? 'Reminded ' + D.when(b.reminded_at) + ': you can remind again ' + D.when(b.remind_after) : '';
        x.canResend = !!(b.link && b.link.can_resend);
        return x;
    }
    function hoursView(h) {
        return { course: (vm.f.form_data && vm.f.form_data.course_title) || (vm.f.course && vm.f.course.title) || 'The course',
            flights: D.plural(+h.flights || 0, 'flight'), first: D.fDate(h.first), last: D.fDate(h.last), total: D.hm(h.total), dual: D.hm(h.dual), solo: D.hm(h.solo),
            ldg: +h.ldg || 0, soloLdg: +h.solo_ldg || 0, tags: (h.tags || []).map(function (t) { return { name: t.name, total: D.hm(t.total), dual: D.hm(t.dual), solo: D.hm(t.solo) }; }) };
    }
    /* what happens after this box is signed */
    function afterSign(b) {
        var rest = vm.sigs.filter(function (x) { return x.b !== b && x.b.status === 'pending'; }), others = rest.filter(function (x) { return x.b.role !== 'hot'; });
        var hotLeft = rest.length > others.length, hs = vm.hs;
        if (others.length) {
            return 'Then it waits for ' + D.list(others.map(function (x) { return x.w.any ? 'any instructor at the club' : x.w.n; })) + '.'
                + (hotLeft && hs ? ' After that ' + hotThe() + ' completes ' + hs.sec + '.' : '');
        }
        if (rest.length) { return 'Then ' + (hs ? hotThe() + ' completes ' + hs.sec + ' and countersigns.' : 'it goes to ' + ((vm.f.hot && vm.f.hot.name) || 'the Head of Training') + ', the Head of Training, to countersign.'); }
        return 'Yours is the last signature: the form is then complete, and ' + D.list(youIn(mailedTo())) + ' get the PDF by e-mail.';
    }
    function uniq(a) { return a.filter(function (x, i) { return x && a.indexOf(x) === i; }); }
    /* a list of full names the reader may be in: their own becomes "you", first (29 Nov 2026, polish fix "shared": the member read
       "E-mailed to B28" about their own form) */
    function youIn(a) {
        var u = D.me() || {}, full = ((u.first_name || '') + ' ' + (u.last_name || '')).trim();
        if (vm.viewer && vm.viewer.is_subject && vm.f && vm.f.subject && vm.f.subject.name) { full = vm.f.subject.name; }
        var hit = false, out = (a || []).filter(function (n) { var me = !!full && n === full; if (me) { hit = true; } return !me; });
        return hit ? ['you'].concat(out) : out;
    }
    function myBox() { return vm.sigs.filter(function (x) { return x.b.can_sign; })[0] || null; }

    // ── ONE status, in the words of the two list pages, plus what happens next ──
    function where(f, V) {
        var mine = myBox(), pend = vm.sigs.filter(function (x) { return x.b.status === 'pending' && x.b.role !== 'hot'; }), dec = vm.sigs.filter(function (x) { return x.b.status === 'declined'; })[0];
        var signs = (f.type.roles || []).indexOf('applicant') > -1, manage = !!(vm.actions.can_revert || vm.actions.can_cancel || vm.actions.can_edit);
        if (f.status === 'draft') {
            /* who can see a draft: you, whoever started it (29 Nov 2026, polish: the Head of Training editing someone else's draft
               was told "only you and Hana"), the Head of Training and the member */
            if (vm.edit) { return { tone: 'pend', word: 'Draft', ic: 'fa-pen', head: 'Not sent yet: nobody has been asked to sign', next: 'Check what ToAviate filled in, add what is missing, then send it for signatures. Until then only ' + D.list(['you', V.is_initiator ? '' : vm.initiator, V.is_hot ? '' : 'the Head of Training', vm.subjectFirst]) + ' can see it.' }; }
            return { tone: 'pend', word: 'Being prepared', ic: 'fa-pen', head: vm.initiator + ' is preparing this form' + (V.is_subject ? ' for you' : ''),
                next: V.is_subject ? (signs ? 'There is nothing for you to do yet. You get an e-mail when it needs your signature.' : 'You don’t sign this form. You get the finished PDF by e-mail once it is complete.') : 'Nothing to do until it is sent for signatures.' };
        }
        if (f.status === 'declined') {
            return { tone: 'bad', word: 'Declined', ic: 'fa-times-circle', head: (dec ? dec.w.n : 'A signer') + ' declined to sign' + (dec && dec.b.signed_at ? ' on ' + D.fDay(dec.b.signed_at) : ''),
                quote: dec && dec.b.decline_reason, next: manage ? 'Take it back to a draft, correct it and send it again. Everyone signs again.' : 'It is waiting for ' + vm.initiator + ', who can correct it and send it again.' };
        }
        if (f.status === 'completed') {
            return { tone: 'good', word: 'Completed', ic: 'fa-check', head: 'Every signature is in',
                next: 'Completed ' + D.when(f.completed_at) + '. The PDF is the official ' + (vm.t.code ? 'CAA form' : vm.t.fam === 'copy' ? 'certified copy' : 'certificate') + ' with ' + (vm.sigs.length > 1 ? 'every signature' : 'the signature') + ' on it' + (V.is_subject ? ': download it for your records or your CAA application.' : '.') };
        }
        var hs = vm.hs;
        if (mine) {
            /* 28 Nov 2026 (caatpl): the Head of Training completes section 3 of a skill test report (examiner.html's words) */
            if (mine.b.role === 'hot' && hs) { return { tone: 'warn', word: 'Needs your signature', ic: 'fa-stamp', head: 'Complete ' + hs.sec + ' and countersign', next: 'As Head of Training, for ' + ((f.club && f.club.title) || 'the club') + '. Read it through first. ' + afterSign(mine.b) }; }
            if (mine.b.role === 'hot') { return { tone: 'warn', word: 'Needs your countersignature', ic: 'fa-stamp', head: 'Waiting for you to countersign', next: 'Read it through, then countersign as the Head of Training. ' + afterSign(mine.b) }; }
            return { tone: 'warn', word: 'Needs your signature', ic: 'fa-pen-nib', head: 'Your signature is needed as ' + mine.the, next: 'Read it through, then sign. ' + afterSign(mine.b) };
        }
        if (f.status === 'awaiting_hot') { return { tone: 'info', word: 'With the Head of Training', ic: 'fa-user-tie', head: 'Waiting for ' + ((f.hot && f.hot.name) || 'the Head of Training') + (hs ? ' to complete ' + hs.sec : ' to countersign'), next: 'Everyone else has signed. Then the form is complete and the PDF goes out by e-mail.' }; }
        /* a skill-test form is signed in turn (the examiner, then the applicant): name who is asked now, then who follows */
        var now = pend.filter(function (x) { return x.b.live; }), later = pend.filter(function (x) { return !x.b.live; });
        if (!now.length) { now = pend; later = []; }
        var nameOf = function (x) { return x.w.any ? 'any instructor at the club' : x.w.n + (x.w.ext ? ' (outside the club, by e-mail)' : ''); };
        var hotWords = hasRole('hot') ? (hs ? hotThe() + ' completes ' + hs.sec + '.' : 'the Head of Training countersigns.') : 'the form is complete.';
        /* caatpl fix (review 11): an applicant whose membership has ended can't sign; said instead of waiting for them for ever */
        var ended = !V.is_subject && pend.some(function (x) { return x.b.member_ended; });
        return { tone: 'info', word: 'Waiting for signatures', ic: 'fa-hourglass-half', head: 'Waiting for ' + (D.list(now.map(nameOf)) || 'the signers'),
            next: (V.read_only ? 'Your membership of this club has ended, so you can read and download this form but not sign it. ' : '')
                + (ended ? vm.subjectFirst.charAt(0).toUpperCase() + vm.subjectFirst.slice(1) + '’s membership of ' + ((f.club && f.club.title) || 'the club') + ' has ended, so they can’t sign it until it is renewed. ' : '')
                + (later.length ? 'Then ' + D.list(later.map(nameOf)) + ' sign' + (later.length === 1 ? 's' : '') + '. After that ' + hotWords : 'After that ' + hotWords) };
    }
    function primary(f) {
        var mine = myBox();
        if (vm.edit) { return null; }
        if (mine) { return { act: 'sign', box: mine, ic: mine.b.role === 'hot' ? 'fa-stamp' : 'fa-pen-nib', t: mine.b.role === 'hot' ? (vm.hs ? 'Complete ' + vm.hs.sec + ' and countersign' : 'Countersign') : 'Sign as ' + mine.the }; }
        if (f.status === 'declined' && vm.actions.can_revert) { return { act: 'revert', ic: 'fa-undo', t: 'Take it back to a draft' }; }
        if (f.status === 'completed') { return { act: 'pdf', ic: 'fa-file-pdf', t: 'Open the PDF' }; }
        return null;
    }
    vm.doPrimary = function () {
        var p = vm.primary;
        if (!p) { return; }
        if (p.act === 'sign') { vm.openSign(p.box); } else if (p.act === 'revert') { vm.ask('revert'); } else if (p.act === 'pdf') { vm.readPdf(); }
    };
    /* the people the form travels through, in order */
    function track(f, V) {
        /* 29 Nov 2026 (polish): a skill-test form is prepared by its examiner, who is the track's first signer: one node for
           them, not two (examiner.html page 6: Examiner · Applicant · Head of Training · section 3 · Complete) */
        var out = vm.linked ? [] : [{ av: avOf(vm.initiator, f.initiator && f.initiator.colour, true), n: vm.initiator + (V.is_initiator ? ' (you)' : ''), r: 'Prepared it', s: f.status === 'draft' ? 'now' : 'done',
            l: f.status === 'draft' ? 'Draft since ' + D.fDay(f.created_at) : 'Sent ' + D.fDay(f.locked_at) }];
        var hotR = vm.hs ? D.ROLE.hot + ' · ' + vm.hs.sec : D.ROLE.hot;
        if (f.status === 'draft') {
            /* a skill-test form is signed in turn: the examiner, then the applicant, then the Head of Training */
            var ORDER = { examiner: 0, instructor: 0, applicant: 1, hot: 2 };
            (f.type.roles || []).slice().sort(function (a, b) { return vm.linked ? ORDER[a] - ORDER[b] : 0; }).forEach(function (r) {
                var pick = r !== 'applicant' && r !== 'hot', x = { r: D.ROLE[r], s: 'wait', l: 'After it is sent' };
                if (r === 'applicant') { x.n = (f.subject && f.subject.name) + (V.is_subject ? ' (you)' : ''); x.ic = 'fa-user'; if (vm.linked) { x.l = 'After the examiner'; } }
                else if (r === 'hot') { x.n = ((f.hot && f.hot.name) || 'The Head of Training') + (V.is_hot ? ' (you)' : ''); x.r = hotR; x.av = f.hot ? avOf(f.hot.name, null, true) : null; x.ic = 'fa-user-tie'; }
                else if (pick && vm.linked) { x.n = examinerName() + (V.is_initiator ? ' (you)' : ''); x.av = avOf(examinerName(), f.initiator && f.initiator.colour, true); x.s = 'now'; x.l = (f.type.roles || []).length > 1 ? 'Signs first' : 'The only signature'; }
                else if (pick && vm.edit) {
                    var W = vm.who, nm = namedSigner();
                    x.n = nm.charAt(0).toUpperCase() + nm.slice(1) + (W.mode === 'me' ? ' (you)' : '');
                    if (W.mode === 'me') { x.av = avOf(D.me().first_name + ' ' + D.me().last_name, null, true); }
                    else if (W.mode === 'named' && vm.namedPerson) { x.av = avOf(vm.namedPerson.name, vm.namedPerson.colour, true); }
                    else { x.ic = W.mode === 'ext' ? 'fa-envelope' : 'fa-users'; }
                } else { x.n = 'The ' + D.ROLE[r].toLowerCase(); x.ic = 'fa-user-check'; }
                out.push(x);
            });
        } else {
            vm.sigs.forEach(function (x) {
                var b = x.b;
                out.push({ av: x.w.av, ic: x.w.av ? null : (x.w.ic || 'fa-user'), n: x.w.n + (x.you ? ' (you)' : ''), r: b.role === 'hot' ? hotR : x.role,
                    s: b.status === 'signed' ? 'done' : b.status === 'declined' ? 'bad' : b.live ? 'now' : 'wait',
                    l: b.status === 'signed' ? 'Signed ' + D.when(b.signed_at) : b.status === 'declined' ? 'Declined ' + D.fDay(b.signed_at) : !b.live ? (f.status === 'declined' ? 'Not signed' : b.waits_for_examiner ? 'After the examiner' : 'After the others')
                        : x.w.ext ? 'E-mailed ' + D.fDay(b.link && b.link.sent_at) : b.can_sign ? 'Your turn' : 'Waiting' });
            });
        }
        out.push({ ic: 'fa-flag-checkered', n: 'Complete', r: 'The PDF', s: f.status === 'completed' ? 'done' : 'wait', end: true,
            l: f.status === 'completed' ? D.when(f.completed_at) : 'E-mailed to ' + D.list(uniq(youIn(mailedTo()).map(function (n) { return n === 'you' ? n : D.first(n); }))) });
        out.forEach(function (x) { x.tick = x.s === 'done' ? 'fa-check' : x.s === 'bad' ? 'fa-times' : x.s === 'now' ? 'fa-ellipsis-h' : 'fa-circle'; });
        return out;
    }

    // ── notes above the status ──
    function notes(f, V) {
        var n = [];
        if (f.changed_since_locked && f.locked_at) { n.push({ tone: 'bad', ic: 'fa-exclamation-triangle', b: 'The details changed after the form was locked.', t: 'Treat the signatures on it with caution: they were made on different contents. ' + (vm.actions.can_revert ? 'Take it back to a draft and send it again so that everyone signs what is here now.' : 'Tell ' + vm.initiator + ' before you sign.') }); }
        if (V.read_only) { n.push({ tone: 'warn', ic: 'fa-lock', b: 'Read only.', t: 'Your membership of ' + ((f.club && f.club.title) || 'the club') + ' has ended, so you can read and download this form but not sign it. If it still needs your signature, ask the club to renew your membership.' }); }
        if (vm.edit && f.back) {
            n.push({ tone: 'warn', ic: 'fa-undo', b: 'Taken back to a draft ' + D.when(f.back.at) + '.', t: (f.back.voided ? D.plural(f.back.voided, 'signature was', 'signatures were') + ' cancelled; ' : '') + 'after you send it again, everyone signs again.'
                + (f.back.decline_reason ? ' It was declined because: “' + f.back.decline_reason + '”' : '') + (f.back.note ? ' Note: “' + f.back.note + '”' : '') });
        }
        return n;
    }

    // ── "As it will print" / "The finished PDF" ──
    function docView(f) {
        var done = f.status === 'completed', k = f.kept || null, cs = f.caa_sent || null, t = vm.t;
        /* "The official SRG2128 (issue 5), 2 pages" (caa-form.html; the page count arrives with the type since 28 Nov) */
        var pg = f.type && +f.type.pages > 0 ? ', ' + D.plural(+f.type.pages, 'page') : '';
        var d = { done: done, sub: t.code ? 'The official ' + t.code + (t.issue ? ' (' + t.issue.toLowerCase() + ')' : '') + pg : t.fam === 'copy' ? 'A cover sheet and every document page' : 'The club’s own certificate' };
        if (done && k) {
            /* caatpl fix (review 12): from 28 Nov 2026 the finished PDF goes attached (pdf_attached; never a certified copy) */
            d.mailed = 'E-mailed to ' + D.list(youIn(k.emailed_to || [])); d.mailedAt = D.when(k.emailed_at) + (k.pdf_attached ? ', the PDF attached' : ', with a link to this page');
            /* an outside signer's copy is stamped "external examiner (emailed link)": said as the history says it */
            d.down = k.downloaded ? 'Downloaded by ' + (k.downloaded.by && /link/.test(k.downloaded.by) ? 'the outside signer' : (k.downloaded.by || 'someone')) : 'Not downloaded yet'; d.downAt = k.downloaded ? D.when(k.downloaded.at) : '';
            d.downOn = !!k.downloaded;
            d.caa = cs ? { t: 'Sent to the CAA ' + D.fDay(cs.date), by: 'recorded by ' + ((cs.by && cs.by.name) || 'someone') } : null;
            d.caaShow = !!cs || !!vm.actions.can_record_caa_sent;
        }
        return d;
    }

    // ── history, in sentences ──
    function history(list, f, V) {
        return list.map(function (e) {
            var d = e.details || {}, a = e.action, x = { id: e.id, at: D.when(e.at), ic: 'fa-circle', tone: '', who: '', verb: '', d: '', q: '' };
            x.who = e.actor && e.actor.name ? e.actor.name : (e.label && /link/.test(e.label) ? (d.signer_name || 'The outside signer') : (!e.label || e.label === 'system' ? '' : e.label));
            if (e.actor && me && +e.actor.user_id === me) { x.who = 'You'; }   // the reader's own acts (29 Nov 2026, polish fix "shared")
            x.where = e.where && e.actor ? [e.where.ip, e.where.browser].filter(Boolean).join(' · ') : '';
            /* in the order they sign: a skill-test form's examiner first (caatpl fix, review 17) */
            var SO = { examiner: 0, instructor: 0, applicant: 1, hot: 2 };
            var roles = (d.roles || []).slice().sort(function (p, q) { return vm.linked ? (SO[p] || 0) - (SO[q] || 0) : 0; })
                .map(function (r, i, all) { return r === 'applicant' ? (f.subject && f.subject.name) + ' (applicant)' : r === 'hot' ? 'the Head of Training' + (all.length > 1 ? ', last' : '') : D.roleThe(r); });
            switch (a) {
                case 'created': x.ic = 'fa-plus'; x.verb = 'started the form'; break;
                case 'updated': x.ic = 'fa-pen'; x.verb = 'changed the draft'; break;
                case 'submitted': x.ic = 'fa-paper-plane'; x.verb = 'sent it for signatures'; x.d = 'The form was locked. Asked to sign: ' + D.list(roles) + '.'; break;
                case 'signed':
                    x.ic = 'fa-pen-nib'; x.tone = 'good'; x.verb = (d.role === 'hot' ? 'countersigned as ' : 'signed as ') + D.roleThe(d.role);
                    if (!x.who) { x.who = d.signer_name || 'The outside signer'; }
                    x.d = (d.signer_number ? 'No. ' + d.signer_number + ' · ' : '') + (d.external ? 'from the e-mailed link' : d.on_paper ? 'signed on paper, the scan attached' : d.used_saved_signature ? 'with their saved signature' : 'signature drawn on the screen')
                        + (d.also_signed_as ? ' · they also signed as ' + D.roleThe(d.also_signed_as) : '');
                    break;
                case 'eligibility_overridden': x.ic = 'fa-exclamation-triangle'; x.tone = 'warn'; x.verb = 'signed although the revalidation check was not met'; x.q = d.note || ''; break;
                case 'declined':
                    x.ic = 'fa-times-circle'; x.tone = 'bad'; x.verb = d.declined_by === 'head_of_training' ? 'declined it for ' + D.roleThe(d.role) : 'declined to sign as ' + D.roleThe(d.role);
                    if (!x.who) { x.who = 'The outside signer'; }
                    if (d.reason) { x.q = d.reason; } else { x.d = 'No reason given.'; }
                    break;
                case 'reverted': x.ic = 'fa-undo'; x.tone = 'warn'; x.verb = 'took it back to a draft'; x.d = d.voided_signatures ? D.plural(+d.voided_signatures, 'signature') + ' cancelled.' : ''; x.q = d.note || ''; break;
                /* a skill-test form nobody had signed yet, filled in as the book-in / the profile came (29 Nov 2026, polish fix) */
                case 'filled_from_bookin': x.ic = d.from === 'profile' ? 'fa-id-badge' : 'fa-plane-arrival'; x.who = 'ToAviate';
                    x.verb = d.from === 'profile' ? 'filled in ' + ((f.subject && D.first(f.subject.name)) || 'the applicant') + '’s details from their profile'
                        : d.from === 'both' ? 'filled in the times from the book-in and details from the profile' : 'filled in the times from the book-in'; break;
                case 'completed': x.ic = 'fa-check-double'; x.tone = 'good'; x.who = ''; x.lead = 'Complete:'; x.verb = 'every signature is in'; x.d = 'The PDF was e-mailed to ' + D.list(youIn(f.kept && (f.kept.emailed_to || []).length ? uniq(f.kept.emailed_to.slice()) : uniq([f.subject && f.subject.name, vm.initiator]))) + (f.kept && f.kept.pdf_attached ? ', attached' : '') + '.'; break;
                case 'cancelled': x.ic = 'fa-ban'; x.tone = 'bad'; x.verb = 'cancelled the form'; x.q = d.reason || ''; break;
                case 'external_sent':
                    x.ic = 'fa-envelope'; x.verb = 'e-mailed a signing link to ' + (d.name || 'someone outside the club');
                    x.d = (V.sees_emails && d.email ? d.email + ' · the link lasts 30 days' : 'The link lasts 30 days') + (d.replaced_name ? ' · ' + d.replaced_name + ' is no longer asked to sign, and was told' : '') + (d.email_sent === false ? ' · the e-mail could not be sent' : '') + '.';
                    break;
                case 'external_resent': x.ic = 'fa-redo'; x.verb = 'sent a new signing link'; x.d = 'The earlier link stopped working (sent ' + (+d.send_count || 2) + ' times).' + (d.email_sent === false ? ' The e-mail could not be sent.' : ''); break;
                case 'file_uploaded': x.ic = 'fa-paperclip'; x.verb = 'attached “' + (d.document_label || 'a document') + '”'; break;
                case 'file_removed': x.ic = 'fa-trash-alt'; x.verb = 'removed “' + (d.document_label || 'a document') + '”'; break;
                case 'pdf_generated':
                    x.ic = 'fa-file-pdf';
                    x.verb = d.purpose === 'copy' ? 'downloaded a copy of what they signed' : d.purpose === 'download' || (!d.purpose && d.status === 'completed') ? 'downloaded the PDF' : 'opened a preview of the PDF';
                    if (!x.who) { x.who = 'The outside signer'; }
                    break;
                case 'reminded': x.ic = 'fa-bell'; x.verb = 'reminded ' + (d.to_name || d.name || 'a signer') + ' by e-mail'; break;
                case 'caa_sent': x.ic = 'fa-landmark'; x.tone = 'good'; x.verb = 'recorded that it was sent to the CAA'; x.d = d.date ? 'Sent on ' + D.fDayLong(d.date) + '.' : ''; break;
                case 'caa_sent_undone': x.ic = 'fa-landmark'; x.verb = 'took back “sent to the CAA”'; break;
                case 'email_failed':
                    x.ic = 'fa-exclamation-circle'; x.tone = 'warn'; x.who = ''; x.lead = 'An e-mail could not be sent'; x.verb = '';
                    x.d = (d.to_name ? 'To ' + d.to_name + '. ' : d.external ? 'To the outside signer. ' : '') + 'Tell them yourself, or remind them from Signatures.';
                    break;
                default: x.ic = 'fa-circle'; x.verb = String(a || '').replace(/_/g, ' ');
            }
            if (!x.who && !x.lead) { x.who = 'ToAviate'; }
            return x;
        });
    }

    // ═══════════════ a draft: the fields, who signs it, "before you send it" ═══════════════
    function seedDraft(f) {
        var d = angular.copy(f.form_data || {});
        vm.schema.forEach(function (g) { g.fields.forEach(function (x) {
            var v = d[x.key];
            if (x.type === 'hours' && !D.empty(v)) { d[x.key] = String(v); }
            if (x.type === 'bool') { d[x.key] = !!v && v !== '0'; }
            if (x.type === 'date' && D.empty(v)) { d[x.key] = ''; }
            if (x.type === 'rows') { d[x.key] = angular.isArray(v) ? v.map(function (r) { return angular.extend({ section: '', sub: '', reason: '' }, r || {}); }) : []; }
        }); });
        if (vm.mx && !d.sections) { d.sections = {}; }
        vm.draft = d; vm.draftFor = f.id + ':' + f.updated_at; vm.touched = {}; vm.ferr = {};
    }
    function serialize() {
        var out = angular.copy(vm.draft);
        vm.schema.forEach(function (g) { g.fields.forEach(function (x) {
            var v = out[x.key];
            if (x.type === 'hours') { var h = D.parseHours(v); out[x.key] = h === null ? '' : h; }
            if (x.type === 'bool') { out[x.key] = !!v; }
            if (x.type === 'date') { out[x.key] = v || ''; }
            if (x.type === 'rows') {   // the rows with anything in them, each with exactly its columns
                out[x.key] = (angular.isArray(v) ? v : []).map(function (r) { var o = {}; (x.cols || []).forEach(function (c) { o[c.key] = String((r && r[c.key]) || '').trim(); }); return o; })
                    .filter(function (r) { return Object.keys(r).some(function (k) { return r[k] !== ''; }); });
            }
        }); });
        if (out.sections) { var c = {}; Object.keys(out.sections).forEach(function (k) { if (out.sections[k]) { c[k] = out.sections[k]; } }); out.sections = c; }
        return out;
    }
    vm.changed = function (k) { vm.touched[k] = true; delete vm.ferr[k]; };
    /* the editor leaves out what the page would not show (SRG2129's old "Failed items" once a reasons row is filled in) */
    vm.showField = function (d) { return !D.hidden(d, vm.draft, true); };
    /* a table box's rows (SRG2129's reasons for failure) */
    vm.rowAdd = function (k) { (vm.draft[k] = vm.draft[k] || []).push({ section: '', sub: '', reason: '' }); vm.changed(k); };
    vm.rowDel = function (k, i) { (vm.draft[k] || []).splice(i, 1); vm.changed(k); };
    vm.pick = function (k, v) { vm.draft[k] = vm.draft[k] === v ? '' : v; vm.changed(k); };
    vm.cell = function (cid) {
        if (!vm.edit) { return; }
        var o = ['', 'pass', 'fail', 'na'], sx = vm.draft.sections || (vm.draft.sections = {}), n = o[(o.indexOf(sx[cid] || '') + 1) % 4];
        if (n) { sx[cid] = n; } else { delete sx[cid]; }
    };
    vm.cellOf = function (cid) { var src = vm.edit ? vm.draft && vm.draft.sections : vm.f.form_data && vm.f.form_data.sections; return (src && src[cid]) || ''; };
    vm.cellWords = function (cid) { var v = vm.cellOf(cid); return v === 'pass' ? 'pass' : v === 'fail' ? 'fail' : v === 'na' ? 'not applicable' : 'not marked'; };
    vm.resOf = function (key) { return D.RES[vm.cellOf(key)] || D.RES['']; };
    vm.allPassed = function () { return D.allPassed(vm.mx, vm.cellOf); };

    /* recompute everything a draft shows from what is typed (deep watch on the draft and the "who signs it" choice) */
    function recheck() {
        if (!vm.edit || !vm.draft) { return; }
        var f = vm.f, boxes = f.boxes || {}, data = vm.draft, missing = [], must = [];
        vm.ed.secMiss = vm.schema.map(function (g) {
            var n = 0;
            g.fields.forEach(function (d) {
                var v = data[d.key], b = boxes[d.key] || null, isE = D.empty(v), e = {};
                if (D.hidden(d, data, true)) { vm.ed.f[d.key] = e; return; }   // not shown (vm.showField), so never "to fill in"
                e.miss = isE && d.type !== 'textarea' && d.type !== 'bool' && !!b && (b.state === 'expected' || b.state === 'choose');
                e.must = e.miss && b.state === 'choose';
                e.why = e.miss ? ((b.why || 'Not filled in.') + ' ' + (b.fix || '')).trim() : '';
                e.ok = isE && b && (b.state === 'optional') ? (b.ok || '') : '';
                e.chip = isE ? null : vm.touched[d.key] ? { rec: false, ic: 'fa-keyboard', l: 'Typed by you' } : D.srcChip((f.sources || {})[d.key], vm.subjectFirst, me);
                if (d.type === 'hours' && !isE) {
                    var h = D.parseHours(v);
                    e.calcBad = h === null;
                    e.calc = h === null ? 'Not a time: type 61.5 or 61:30' : '= ' + D.hm(h) + ' · prints as ' + h + (e.chip && e.chip.d ? ' · from ' + e.chip.d : '');
                } else if (e.chip && e.chip.d && !isE) { e.calc = 'From the ' + e.chip.d; }
                else if (e.chip && e.chip.vs && !isE) { e.calc = e.chip.vs.charAt(0).toUpperCase() + e.chip.vs.slice(1); }   // "Brakes off"
                vm.ed.f[d.key] = e;
                if (e.miss) { n++; missing.push(d.label); }
                if (e.must) { must.push(d.key); }
            });
            return n;
        });
        vm.ed.missing = missing;
        vm.ed.must = must;
        // "Before you send it"
        var cks = vm.schema.map(function (g, gi) {
            var m = g.fields.filter(function (d) { return vm.ed.f[d.key] && vm.ed.f[d.key].miss; });
            return { t: g.title, s: m.length ? D.plural(m.length, 'box', 'boxes') + ' empty: ' + m.map(function (d) { return d.label; }).join(', ') : 'Filled in',
                st: m.length ? (m.some(function (d) { return vm.ed.f[d.key].must; }) ? 'bad' : 'part') : 'done', go: 'cff-sec-' + gi };
        });
        if (vm.t.fam === 'copy') { cks.push({ t: 'Documents to certify', s: vm.files.length ? D.plural(vm.files.length, 'document') + ' attached' : 'Attach at least one', st: vm.files.length ? 'done' : 'bad', go: 'cff-sec-files' }); }
        var W = vm.who, whoOk = !vm.signerRole || (W.mode === 'ext' ? /.+@.+\..+/.test(W.email || '') : W.mode === 'named' ? !!W.named : true);
        cks.push({ t: 'Who signs it', s: whoWords(), st: whoOk ? 'done' : 'bad', go: 'cff-sec-who' });
        var k = cks.filter(function (c) { return c.st === 'done'; }).length, n = cks.length;
        vm.ready = { cks: cks, k: k, n: n, all: k === n, blocked: cks.some(function (c) { return c.st === 'bad'; }), off: Math.round(150.8 * (1 - k / n) * 10) / 10, pct: Math.round(k / n * 100) };
        vm.whoShort = whoShort();
        vm.track = track(f, vm.viewer);
    }
    $scope.$watch(function () { return vm.draft; }, recheck, true);
    $scope.$watch(function () { return vm.who; }, recheck, true);

    // who signs it
    function namedSigner() {
        var W = vm.who;
        return W.mode === 'me' ? ((D.me().first_name || '') + ' ' + (D.me().last_name || '')).trim() : W.mode === 'named' ? (vm.namedPerson ? vm.namedPerson.name : 'another instructor')
            : W.mode === 'ext' ? (W.name || W.email || 'someone outside the club') : 'any instructor at the club';
    }
    function whoWords() {
        var ORDER = { examiner: 0, instructor: 0, applicant: 1, hot: 2 };
        var roles = (vm.f.type.roles || []).slice().sort(function (a, b) { return vm.linked ? ORDER[a] - ORDER[b] : 0; });   // a skill-test form: the examiner first
        return D.list(roles.map(function (r) { return r === 'applicant' ? vm.subjectFirst : r === 'hot' ? D.first((vm.f.hot && vm.f.hot.name) || 'The Head of Training') + ' (Head of Training)'
            : vm.linked ? D.first(examinerName()) + ' (the test’s examiner)' : namedSigner() + (vm.who.mode === 'me' ? ' (you)' : ''); }));
    }
    function whoShort() {
        var roles = vm.f.type.roles || [], a = [], W = vm.who;
        /* the test's examiner signs first and is the only one asked when it is sent (29 Nov 2026, polish: it said "asks you
           and Hana", but the applicant is asked once the examiner has signed) */
        if (vm.linked) { return (vm.viewer.is_initiator ? 'you' : D.first(examinerName())) + ' to sign' + (roles.length > 1 ? ' first' : ''); }
        if (roles.indexOf('applicant') > -1) { a.push(vm.subjectFirst); }
        if (vm.signerRole && W.mode !== 'me') { a.push(namedSigner()); }
        if (!a.length) { a.push(W.mode === 'me' && roles.length > 1 ? 'you' : D.first((vm.f.hot && vm.f.hot.name) || 'the Head of Training')); }
        return D.list(a) + ' to sign';
    }
    vm.setWho = function (m) { vm.who.mode = m; vm.whoTouched = true; delete vm.ferr.wEmail; delete vm.ferr.wNamed; };
    vm.whoOpts = function () {
        if (!vm.signerRole) { return []; }
        var R = D.ROLE[vm.signerRole].toLowerCase();
        if (!vm._whoOpts || vm._whoOptsFor !== R + vm.actions.me_as_signer) {
            var o = [];
            if (vm.actions.me_as_signer) { o.push({ v: 'me', ic: 'fa-user-check', t: 'Me (' + ((D.me().first_name || '') + ' ' + (D.me().last_name || '')).trim() + ')', s: 'You sign as the ' + R + ' straight after sending.' }); }
            o.push({ v: 'named', ic: 'fa-chalkboard-teacher', t: 'Another instructor at the club', s: 'They get an e-mail and the form in their “To sign” list.' },
                { v: 'any', ic: 'fa-users', t: 'Any instructor at the club', s: 'It shows in every instructor’s “To sign” list; the first to sign it takes it.' },
                { v: 'ext', ic: 'fa-envelope', t: 'Someone outside the club, by e-mail', s: 'For an examiner without a ToAviate account: a signing link that works once, for 30 days.' });
            vm._whoOpts = o; vm._whoOptsFor = R + vm.actions.me_as_signer;
        }
        return vm._whoOpts;
    };
    function loadInstructors(clubId) {
        vm.instructors = [];
        CfmV2Data.instructors(clubId).then(function (rows) {
            vm.instructors = (rows || []).filter(function (i) { return i.user_id !== me && i.user_id !== (vm.f.subject && vm.f.subject.user_id); }).map(function (i) {
                return { v: String(i.user_id), t: i.name, s: 'Instructor', q: i.email || '', av: { code: D.initials(i.name), colour: i.colour || null }, person: i };
            });
        });
    }
    vm.namedChanged = function (v) {
        var row = (vm.instructors || []).filter(function (i) { return i.v === String(v); })[0];
        vm.namedPerson = row ? { user_id: +row.v, name: row.t, colour: row.av.colour } : null;
        delete vm.ferr.wNamed;
        recheck();
    };
    vm.whoField = function (k) { delete vm.ferr.wEmail; };

    vm.jump = function (elId) {
        var m = /^cff-sec-(\d+)$/.exec(elId || '');
        vm.flash = m ? +m[1] : elId;
        $timeout(function () { var el = document.getElementById(elId); if (el) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } $timeout(function () { vm.flash = null; }, 1200); }, 30);
    };
    function toErr() {
        $timeout(function () { var el = document.querySelector('.cff-page .ta-field--error, .cff-page .ta-card--bad'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 60);
    }
    function validDraft(forSend) {
        var bad = false, f = vm.f;
        vm.ferr = {};
        vm.schema.forEach(function (g) { g.fields.forEach(function (d) {
            var v = vm.draft[d.key];
            if (d.type === 'hours' && !D.empty(v) && D.parseHours(v) === null) { vm.ferr[d.key] = 'Not a time: type 61.5 or 61:30'; bad = true; }
            if (forSend && vm.ed.f[d.key] && vm.ed.f[d.key].must) { vm.ferr[d.key] = 'Choose one: it ticks the box on the printed form'; bad = true; }
        }); });
        if (forSend && vm.t.fam === 'copy' && !vm.files.length) { vm.ferr.files = 'Attach at least one document: there is nothing to certify yet.'; bad = true; }
        if (forSend && vm.signerRole && vm.who.mode === 'ext' && !/.+@.+\..+/.test(vm.who.email || '')) { vm.ferr.wEmail = 'Type their e-mail address: the signing link goes there'; bad = true; }
        if (forSend && vm.signerRole && vm.who.mode === 'named' && !vm.who.named) { vm.ferr.wNamed = 'Choose the instructor who signs it'; bad = true; }
        return !bad;
    }
    vm.saveDraft = function () {
        if (vm.busy) { return; }
        if (!validDraft(false)) { toErr(); return; }
        vm.busy = true;
        D.save(id, serialize()).then(function (r) {
            vm.busy = false;
            if (!r || r.success === false) { ToastService.error('Not saved', (r && r.message) || 'Check the boxes and try again.'); return; }
            ToastService.success('Draft saved', 'Nobody has been asked to sign');
            vm.draftFor = null;
            load(true);
        });
    };
    vm.askSend = function () {
        if (!validDraft(true)) { toErr(); ToastService.warning('One thing first', 'See the box marked in red'); return; }
        vm.dlg = 'send';
    };
    vm.sendFx = function () {
        if (vm._sendFx && vm._sendFxFor === vm.dlg + vm.who.mode + vm.ed.missing.join()) { return vm._sendFx; }
        var t = vm.f.type, roles = t.roles || [], W = vm.who, R = vm.signerRole, hasA = roles.indexOf('applicant') > -1, hot = (vm.f.hot && vm.f.hot.name) || 'The Head of Training';
        var fx = [{ ic: 'fa-lock', b: 'The form is locked.', t: 'To change anything afterwards you take it back to a draft, and everyone signs again.' },
            hasA ? { ic: 'fa-envelope', b: vm.f.subject.name, t: vm.linked ? 'is e-mailed to sign as the applicant, in My Account, once the examiner has signed.' : 'is e-mailed to sign as the applicant, in My Account.' } : { ic: 'fa-user', b: vm.f.subject.name, t: 'does not sign this form. They can read it, and get the PDF when it is complete.' }];
        /* a skill-test form: the server names the test's examiner, who signs first */
        /* "first" only when someone signs after them: SRG2129's examiner is its only signer (caatpl fix, review 10) */
        if (vm.linked) {
            var first = roles.length > 1;
            /* in signing order (29 Nov 2026, polish): the examiner's line goes before the applicant's */
            fx.splice(1, 0, vm.viewer.is_initiator ? { ic: 'fa-pen-nib', b: 'You', t: (first ? 'sign first' : 'sign it') + ', as the test’s examiner: here, or on the skill test page.' + (first ? '' : ' Only the examiner signs it.') }
                : { ic: 'fa-envelope', b: examinerName(), t: (first ? 'signs first' : 'signs it') + ', as the test’s examiner.' });
        }
        if (R) {
            fx.push(W.mode === 'me' ? { ic: 'fa-pen-nib', b: 'You', t: 'sign as ' + D.roleThe(R) + ' straight away: no e-mail.' }
                : W.mode === 'named' ? { ic: 'fa-envelope', b: vm.namedPerson ? vm.namedPerson.name : 'The instructor you chose', t: 'is e-mailed to sign as ' + D.roleThe(R) + '.' }
                : W.mode === 'ext' ? { ic: 'fa-envelope', b: W.name || W.email, t: 'gets a signing link at ' + W.email + ' (it works once, for 30 days).' }
                : { ic: 'fa-users', tone: 'warn', t: 'Nobody is e-mailed for ' + D.roleThe(R) + '’s box: it shows in every instructor’s “To sign” list.' });
        }
        if (roles.indexOf('hot') > -1) { fx.push({ ic: 'fa-stamp', b: hot, glue: true, t: ', the Head of Training, ' + (roles.length > 1 ? 'is e-mailed once the others have signed' + (vm.hs ? ', to complete ' + vm.hs.sec + '.' : '.') : 'is e-mailed to sign it now.') }); }
        if (vm.ed.missing.length) { fx.push({ ic: 'fa-exclamation-triangle', tone: 'warn', b: D.plural(vm.ed.missing.length, 'box is', 'boxes are') + ' empty and will print blank:', t: vm.ed.missing.join(', ') + '.' }); }
        vm._sendFx = fx; vm._sendFxFor = vm.dlg + W.mode + vm.ed.missing.join();
        return fx;
    };
    vm.sendTo = function () { var r = vm.f.type.roles || []; return r.length === 1 && r[0] === 'hot' ? 'hot' : 'sig'; };
    vm.send = function () {
        vm.dlg = null;
        var b = {}, W = vm.who, R = vm.signerRole;
        if (R && W.mode === 'me') { b[R + '_user_id'] = me; }
        if (R && W.mode === 'named' && W.named) { b[R + '_user_id'] = +W.named; }
        if (R && W.mode === 'ext') { b.external = { role: R, email: String(W.email || '').trim(), name: String(W.name || '').trim() || null, number: String(W.num || '').trim() || null }; }
        fly(['Saving the draft', 'Locking the form', 'Asking for signatures'], function () {
            return D.save(id, serialize()).then(function (r) {
                if (!r || r.success === false) { return { success: false, message: (r && r.message) || 'The draft could not be saved.', stage: 'save' }; }
                return D.submit(id, b);
            });
        }).then(function (r) {
            if (!r || r.success === false) { return sendRefused(r || {}); }
            vm.draftFor = null; vm.whoTouched = false;
            load(true).then(function () {
                var mine = myBox();
                ToastService.success('Sent', 'The form is locked' + (mine ? ' and waiting for your signature' : ''));
                if (r.external && r.external.email_sent === false) { ToastService.warning('The signing link was not e-mailed', 'Send the link again from Signatures.'); }
                $window.scrollTo(0, 0);
            });
        });
    };
    function sendRefused(r) {
        ToastService.handledInline();
        var field = D.why(r, 'field'), fields = D.why(r, 'fields');
        if (r.error === 'REQUIRED_CHOICE') { (angular.isArray(fields) && fields.length ? fields : [field]).filter(Boolean).forEach(function (k) { vm.ferr[k] = 'Choose one: it ticks the box on the printed form'; }); toErr(); ToastService.warning('One thing first', r.message); return; }
        if (r.error === 'NO_DOCUMENTS') { vm.ferr.files = r.message; toErr(); ToastService.warning('One thing first', r.message); return; }
        if (r.error === 'VALIDATION_ERROR' && (field === 'email' || field === 'external')) { vm.setWho('ext'); vm.ferr.wEmail = r.message; toErr(); return; }
        ToastService.error('Not sent', r.message || 'The form was not sent. Please try again.');
        load(true);
    }

    // files (a certified copy)
    vm.attach = function () {
        if (vm.att.busy) { return; }
        if (!String(vm.att.label || '').trim()) { vm.ferr.fileLabel = 'Say what the document is first: it prints inside the certification'; return; }
        var el = document.getElementById('cff-file-in'); if (el) { el.click(); }
    };
    vm.picked = function (files) {
        if (!files || !files.length) { return; }
        vm.att.busy = true;
        D.upload(id, files[0], String(vm.att.label).trim()).then(function (r) {
            vm.att.busy = false;
            if (!r || r.success === false) { ToastService.error('Not attached', (r && r.message) || 'PNG, JPG or PDF, up to 20 MB.'); return; }
            ToastService.success('Attached', 'It goes into the certified copy');
            vm.att.label = ''; delete vm.ferr.files;
            load(true);
        });
    };
    vm.labelPick = function (s) { vm.att.label = s; delete vm.ferr.fileLabel; };
    vm.removeFile = function (x) {
        vm.busy = true;
        D.removeFile(id, x.id).then(function (r) {
            vm.busy = false; vm.rmFile = null;
            if (!r || r.success === false) { ToastService.error('Not removed', (r && r.message) || 'Please try again.'); return; }
            ToastService.success('Removed', '“' + x.document_label + '”');
            load(true);
        });
    };
    vm.viewFile = function (x) {
        if (x._busy) { return; }
        x._busy = true;
        D.file(id, x.id).then(function (r) {
            x._busy = false;
            if (!r || r.success === false || !r.data_uri) { ToastService.error('Could not open it', (r && r.message) || 'The document could not be loaded.'); return; }
            var o = D.blobUrl(r.data_uri);
            if (!o) { return; }
            urls.push(o.url);
            TaDocFull.open({ count: 1, actions: false, at: function () { return { url: o.url, kind: /pdf/.test(o.type) ? 'pdf' : 'image', title: x.document_label + ', ' + (vm.f.subject && vm.f.subject.name), sub: x.original_name || '' }; } });
        });
    };

    // ═══════════════ the PDF ═══════════════
    function pdfName() { return (vm.t.code ? vm.t.code + ' ' : '') + vm.t.title + ', ' + (vm.f.subject && vm.f.subject.name) + (vm.f.status === 'completed' ? '' : ' (preview)'); }
    function isPhone() { return $window.matchMedia && $window.matchMedia('(max-width: 768px)').matches; }
    /* a phone with no page images (no PDF rasteriser on the server): the button says it opens a new tab (caa-be.md) */
    vm.tabOnly = function () { return !!(vm.f && vm.f.pdf && !vm.f.pdf.pages_available && isPhone()); };
    vm.readPdf = function () {
        if (vm.pdfBusy) { return; }
        if (isPhone()) {
            if (vm.f.pdf && vm.f.pdf.pages_available) { return phonePages(); }
            return newTab();
        }
        vm.pdfBusy = true;
        D.pdf(id, 'preview', pdfName() + '.pdf').then(function (r) {
            vm.pdfBusy = false;
            if (!r || r.success === false) { ToastService.error('No PDF', (r && r.message) || 'The PDF could not be made. Please try again.'); return; }
            var url = URL.createObjectURL(r.blob); urls.push(url);
            TaDocFull.open({ count: 1, at: function () { return { url: url, kind: 'pdf', title: pdfName(), sub: vm.f.status === 'completed' ? 'Every signature is on it' : '“DRAFT” is printed across every page until the last signature is in', name: pdfName() }; } });
            if (vm.f.status === 'completed') { load(true); }
        });
    };
    function phonePages() {
        vm.pdfBusy = true;
        D.pages(id).then(function (r) {
            vm.pdfBusy = false;
            if (!r || r.success === false) {
                if (r && r.error === 'NOT_AVAILABLE') { vm.f.pdf.pages_available = false; return newTab(); }
                ToastService.error('No PDF', (r && r.message) || 'The PDF could not be made. Please try again.'); return;
            }
            var pg = r.pages || [];
            TaDocFull.open({ count: pg.length, actions: false, at: function (i) { return { url: pg[i] && pg[i].image, kind: 'image', title: pdfName(), sub: 'Page ' + (i + 1) + ' of ' + pg.length }; } });
        });
    }
    /* phones without page images: the browser's own reader in a new tab (opened now, filled when the PDF arrives) */
    function newTab() {
        var w = null;
        try { w = $window.open('', '_blank'); } catch (e) { w = null; }
        vm.pdfBusy = true;
        D.pdf(id, 'preview', pdfName() + '.pdf').then(function (r) {
            vm.pdfBusy = false;
            if (!r || r.success === false) { if (w) { w.close(); } ToastService.error('No PDF', (r && r.message) || 'The PDF could not be made. Please try again.'); return; }
            var url = URL.createObjectURL(r.blob); urls.push(url);
            if (w) { w.location.href = url; } else { D.saveBlob(r.blob, r.filename); }
        });
    }
    vm.savePdf = function () {
        if (vm.pdfBusy) { return; }
        vm.pdfBusy = true;
        D.pdf(id, vm.f.status === 'completed' ? 'download' : 'preview', pdfName() + '.pdf').then(function (r) {
            vm.pdfBusy = false;
            if (!r || r.success === false) { ToastService.error('No PDF', (r && r.message) || 'The PDF could not be made. Please try again.'); return; }
            D.saveBlob(r.blob, r.filename || pdfName() + '.pdf');
            if (vm.f.status === 'completed') { load(true); }
        });
    };
    vm.recordCaa = function () {
        D.caaSent(id).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not recorded', (r && r.message) || 'Please try again.'); return; }
            ToastService.success('Recorded', 'Sent to the CAA today');
            load(true);
        });
    };
    vm.undoCaa = function () {
        D.caaUndo(id).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.error('Not changed', (r && r.message) || 'Please try again.'); return; }
            load(true);
        });
    };

    // ═══════════════ signing ═══════════════
    vm.openSign = function (x) {
        var cert = x.b.role !== 'applicant', u = D.me(), saved = '';
        try { saved = localStorage.getItem('toaviate_instructor_number') || ''; } catch (e) { saved = ''; }
        /* 29 Nov 2026 (polish): the examiner of a skill-test form gets the examiner number kept with their examiner details
           (viewer.examiner_number), never the instructor number this browser remembers: it goes in the "Examiner number" box */
        var exBox = x.b.role === 'examiner' && !!vm.linked;
        if (exBox) { saved = (vm.viewer && vm.viewer.examiner_number) || ''; }
        vm.sg = { x: x, role: x.b.role, cert: cert, name: ((u.first_name || '') + ' ' + (u.last_name || '')).trim() || x.w.n, num: x.b.signer.number || saved, decl: false, note: '',
            saved: false, stamp: null, stampLoad: cert, sig: '', err: {}, refused: null, after: afterSign(x.b),
            needNote: x.b.role === 'instructor' && !!vm.el && !vm.el.pass, auto: vm.el ? vm.el.autoNote : '' };
        /* 28 Nov 2026 (caatpl): each box accepts its own declaration (the Head of Training's on SRG2128 is about the training),
           and the words follow the part of the form the box signs (examiner.html) */
        var G0 = vm.sg, hs = vm.hs;
        G0.declText = x.b.declaration || vm.f.type.declaration || '';
        G0.title = x.b.role === 'hot' ? (hs ? 'Complete ' + hs.sec + ' and countersign' : 'Countersign as the Head of Training') : 'Sign as ' + x.the;
        G0.numLabel = x.b.role === 'hot' && hs ? 'Licence number' : x.b.role === 'examiner' && vm.linked ? 'Examiner number' : 'Licence or certificate number';
        G0.numHint = exBox ? (G0.num ? 'From your examiner details. A new number you type is remembered.' : 'Remembered for your next form.') : '';
        vm.dlg = 'sign';
        if (cert) {
            D.mySignature().then(function (r) {
                if (!vm.sg || vm.sg.x !== x) { return; }
                vm.sg.stampLoad = false;
                if (r && r.exists && r.signature && r.signature.signature_image) {
                    vm.sg.stamp = r.signature; vm.sg.saved = true;
                    if (r.signature.instructor_number && !vm.sg.num && !exBox) { vm.sg.num = r.signature.instructor_number; }
                }
            });
        }
    };
    vm.signWho = function () { var G = vm.sg; return G ? (G.name || G.x.w.n) + ' · ' + G.x.role + ' · ' + D.fDayLong(new Date()) : ''; };
    vm.whatRows = function () {
        if (vm._what && vm._whatFor === vm.f.updated_at) { return vm._what; }
        var d = vm.f.form_data || {}, t = vm.t, r = [{ k: 'Form', v: t.title, sm: t.code ? '· ' + t.code : '' }, { k: 'For', v: vm.f.subject.name, sm: d.date_of_birth ? '· born ' + D.fDate(d.date_of_birth) : '' }];
        var res = { pass: 'Pass', partial_pass: 'Partial pass', fail: 'Fail' };
        if (t.fam === 'skill') { r.push({ k: 'The test', v: [D.fDate(d.test_date), d.aircraft_registration].filter(Boolean).join(' · '), sm: d.location ? '· ' + d.location : '' }, { k: 'Result', v: res[d.result] || 'Not marked', strong: true }); }
        if (t.fam === 'reval') { r.push({ k: 'Rating', v: d.class_rating || '', sm: d.new_expiry_date ? '· new expiry ' + D.fDate(d.new_expiry_date) : '' }, { k: 'Hours', v: D.hm(d.total_hours_validity) + ' in the validity period', sm: '· ' + D.hm(d.total_hours_12m) + ' in the last 12 months' }); }
        if (t.fam === 'cert') { r.push({ k: 'Course', v: d.course_title || '', sm: d.course_end ? '· to ' + D.fDate(d.course_end) : '' }, { k: 'Hours', v: D.hm(d.total_flight_hours), sm: '· ' + D.hm(d.dual_hours) + ' with an instructor, ' + D.hm(d.solo_hours) + ' solo' }); }
        if (t.fam === 'copy') { r.push({ k: 'Documents', v: (vm.f.files || []).map(function (x) { return x.document_label; }).join(', ') || 'None', sm: d.purpose ? '· for ' + d.purpose : '' }); }
        vm._what = r; vm._whatFor = vm.f.updated_at;
        return r;
    };
    vm.useAuto = function () { vm.sg.note = vm.sg.auto; delete vm.sg.err.note; };
    function validSign(G) {
        var e = {};
        if (G.cert && !G.decl) { e.decl = 'Tick the declaration to confirm it applies to you'; }
        if (G.cert && !String(G.name || '').trim()) { e.name = 'Type your full name as it should appear on the form'; }
        if (G.needNote && !String(G.note || '').trim()) { e.note = 'Say why you are signing although the check was not met'; }
        if (!(G.cert && G.saved && G.stamp) && !G.sig) { e.sig = 'Draw your signature in the box'; }
        return e;
    }
    vm.signGo = function () {
        var G = vm.sg, x = G.x;
        G.err = validSign(G); G.refused = null;
        if (Object.keys(G.err).length) { $timeout(function () { var el = document.querySelector('.cff-signdlg .ta-field--error'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 40); return; }
        var b = { role: x.b.role, name: String(G.name || '').trim() || undefined };
        if (G.cert) { b.declaration_accepted = true; b.number = String(G.num || '').trim() || null; }
        if (G.needNote) { b.eligibility_override_note = String(G.note).trim(); }
        if (G.cert && G.saved && G.stamp) { b.use_saved_signature = true; } else { b.signature_image = G.sig; }
        if (G.cert && b.number) { try { localStorage.setItem('toaviate_instructor_number', b.number); } catch (e) { /* private window */ } }
        var last = x.b.role === 'hot' || !vm.sigs.some(function (y) { return y !== x && y.b.status === 'pending'; });
        vm.dlg = null;
        fly(['Saving your signature', 'Putting it on the form', last ? 'Completing the form' : 'Telling who signs next'], function () { return D.sign(id, b); }).then(function (r) {
            if (!r || r.success === false) {
                ToastService.handledInline();
                G.refused = (r && r.message) || 'Your signature was not saved. Please try again.';
                vm.dlg = 'sign';
                return;
            }
            load(true).then(function () {
                vm.anim = x.b.role;
                vm.signedInfo = signedWords(r);
                vm.dlg = 'signed';
                $timeout(function () { vm.anim = null; }, 1400);
            });
        });
    };
    function signedWords(r) {
        var f = vm.f, done = f.status === 'completed', pend = vm.sigs.filter(function (y) { return y.b.status === 'pending' && y.b.role !== 'hot'; });
        return { done: done, title: done ? 'Signed: the form is complete' : 'Signed', /* the member it is about reads "your …", never "… for you" (29 Nov 2026, polish fix "shared") */
            p: vm.viewer.is_subject ? 'Your signature is on your ' + String(vm.t.title || 'form').replace(/^[A-Z](?=[a-z])/, function (c) { return c.toLowerCase(); }) + '.' : 'Your signature is on ' + vm.t.title + ' for ' + f.subject.name + '.',
            next: done ? 'Every signature is in. ' + D.list(youIn(mailedTo())).replace(/^you\b/, 'You') + ' get the finished PDF by e-mail; it is also on this page.'
                : f.status === 'awaiting_hot' ? ((f.hot && f.hot.name) || 'The Head of Training') + ', the Head of Training, has been e-mailed to ' + (vm.hs ? 'complete ' + vm.hs.sec : 'countersign') + '. You don’t need to do anything else.'
                /* a skill-test form after its examiner signs (examiner.html page 6's words, 29 Nov 2026 polish) */
                : vm.linked && pend.length === 1 && pend[0].b.role === 'applicant' ? pend[0].w.n + ' is e-mailed to sign the applicant’s declaration in My Account.'
                    + (hasRole('hot') && vm.hs ? ' Then ' + (hotName() === 'The Head of Training' ? 'the Head of Training' : hotName()) + ' completes ' + vm.hs.sec + '.' : '') + ' You don’t need to do anything else.'
                : 'It now waits for ' + (D.list(pend.map(function (y) { return y.w.any ? 'any instructor at the club' : y.w.n; })) || 'the other signers') + '. You don’t need to do anything else.',
            twice: r && r.signed_twice };
    }
    vm.pdfFromDlg = function () { vm.dlg = null; vm.readPdf(); };

    // decline
    vm.openDecline = function (x) {
        vm.dc = { x: x, reason: '', err: null, forThem: !!x.b.decline_for_them };
        vm.dlg = 'decline';
    };
    vm.dcPick = function (s) {
        vm.dc.reason = vm.dc.reason ? vm.dc.reason : s + ': '; vm.dc.err = null;
        $timeout(function () { var el = document.getElementById('cff-dc-reason'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 30);
    };
    vm.declineGo = function () {
        var G = vm.dc;
        if (String(G.reason || '').trim().length < 5) { G.err = 'Say what is wrong, so it can be put right'; return; }
        G.busy = true;
        D.decline(id, G.x.b.role, String(G.reason).trim()).then(function (r) {
            G.busy = false;
            if (!r || r.success === false) {
                ToastService.handledInline();
                if (r && r.error === 'REASON_REQUIRED') { G.err = r.message; return; }
                vm.dlg = null; ToastService.error('Not declined', (r && r.message) || 'Please try again.'); load(true); return;
            }
            vm.dlg = null;
            ToastService.warning('Declined', (r.told && r.told.length ? D.list(r.told) : vm.initiator) + ' is told why');
            load(true).then(function () { $window.scrollTo(0, 0); });
        });
    };

    // take back / cancel
    vm.ask = function (k) { vm.rv = { kind: k, note: '', fx: null }; vm.rv.fx = rvFx(k); vm.dlg = k; };
    function rvFx(k) {
        var rv = k === 'revert', signed = vm.sigs.filter(function (x) { return x.b.status === 'signed'; }), ext = vm.sigs.filter(function (x) { return x.b.external && x.b.status === 'pending'; })[0], fx = [];
        fx.push(rv ? { ic: 'fa-unlock', t: 'The form can be changed again.' } : { ic: 'fa-eye-slash', tone: 'bad', t: 'It disappears from everyone’s lists, yours included.' });
        if (signed.length) { fx.push({ ic: 'fa-eraser', tone: 'warn', b: D.plural(signed.length, 'signature is', 'signatures are') + ' cancelled:', t: D.list(signed.map(function (x) { return x.w.n + ' (signed ' + D.fDay(x.b.signed_at) + ')'; })) + (rv ? '. They sign again after you send it.' : '.') }); }
        else if (vm.f.status !== 'draft') { fx.push({ ic: 'fa-check', t: 'Nobody has signed yet, so no signature is lost.' }); }
        if (ext) { fx.push({ ic: 'fa-unlink', tone: 'warn', t: 'The link e-mailed to ' + (ext.b.signer.name || 'the outside signer') + ' stops working.' }); }
        if (signed.length || ext || (!rv && vm.f.status !== 'draft')) { fx.push({ ic: 'fa-envelope', t: rv ? 'They are told by e-mail, with what you write below.' : 'Everyone who was asked is told by e-mail, with what you write below.' }); }
        if (!rv) { fx.push({ ic: 'fa-history', t: 'The history is kept. To do it again you start a new form.' }); }
        return fx;
    }
    vm.revertGo = function () {
        vm.rv.busy = true;
        D.revert(id, String(vm.rv.note || '').trim()).then(function (r) {
            vm.rv.busy = false;
            if (!r || r.success === false) { ToastService.handledInline(); vm.dlg = null; ToastService.error('Not taken back', (r && r.message) || 'Please try again.'); load(true); return; }
            vm.dlg = null; vm.draft = null; vm.whoTouched = false; vm.who = { mode: 'any', named: '', email: '', name: '', num: '' }; vm.namedPerson = null;
            ToastService.warning('Back to a draft', 'Correct it, then send it again' + (r.told && r.told.length ? '. ' + D.list(r.told) + ' told by e-mail' : ''));
            load(true).then(function () { $window.scrollTo(0, 0); });
        });
    };
    vm.cancelGo = function () {
        vm.rv.busy = true;
        D.cancel(id, String(vm.rv.note || '').trim()).then(function (r) {
            vm.rv.busy = false;
            if (!r || r.success === false) { ToastService.handledInline(); vm.dlg = null; ToastService.error('Not cancelled', (r && r.message) || 'Please try again.'); return; }
            vm.dlg = null;
            ToastService.success('Form cancelled', r.told && r.told.length ? D.list(r.told) + ' told by e-mail' : 'It is off everyone’s lists');
            load(true).then(function () { $window.scrollTo(0, 0); });
        });
    };

    // send outside / again, remind
    vm.openExt = function (x) { vm.ex = { x: x, email: '', name: '', num: '', err: null }; vm.dlg = 'ext'; };
    vm.extGo = function () {
        var G = vm.ex;
        if (!/.+@.+\..+/.test(String(G.email || '').trim())) { G.err = 'Type their e-mail address: the signing link goes there'; return; }
        G.busy = true;
        D.sendExternal(id, { role: G.x.b.role, email: String(G.email).trim(), name: String(G.name || '').trim() || null, number: String(G.num || '').trim() || null }).then(function (r) {
            G.busy = false;
            if (!r || r.success === false) {
                ToastService.handledInline();
                if (r && r.error === 'VALIDATION_ERROR' && D.why(r, 'field') === 'email') { G.err = r.message; return; }
                G.err = (r && r.message) || 'The link was not sent. Please try again.'; return;
            }
            vm.dlg = null;
            ToastService.success('Signing link e-mailed', 'They have 30 days' + (r.replaced && r.replaced.name ? '. ' + r.replaced.name + ' is no longer asked to sign, and was told' : ''));
            load(true);
        });
    };
    vm.resendGo = function (x) {
        vm.rs = null;
        D.resendExternal(id, x.b.role).then(function (r) {
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.warning('Not sent again', (r && r.message) || 'Please try again in a few minutes.'); return; }
            ToastService.success('New link e-mailed', 'The earlier one no longer works');
            load(true);
        });
    };
    vm.remindGo = function (x) {
        if (x._busy) { return; }
        x._busy = true;
        D.remind(id, x.b.role).then(function (r) {
            x._busy = false;
            if (!r || r.success === false) {
                ToastService.handledInline();
                if (r && r.error === 'ALREADY_REMINDED') { ToastService.warning('Already reminded today', r.message); }
                else { ToastService.error('No reminder sent', (r && r.message) || 'Please try again later.'); }
                load(true); return;
            }
            ToastService.success('Reminder e-mailed', 'To ' + ((r.reminded && r.reminded.name) || x.w.n));
            load(true);
        });
    };

    // endorse a training flight (the revalidation check)
    vm.openEndorse = function (c) {
        vm.en = { c: c, stamp: null, stampLoad: true, sig: '', num: '', err: null };
        try { vm.en.num = localStorage.getItem('toaviate_instructor_number') || ''; } catch (e) { vm.en.num = ''; }
        vm.dlg = 'endorse';
        D.mySignature().then(function (r) {
            if (!vm.en || vm.en.c !== c) { return; }
            vm.en.stampLoad = false;
            if (r && r.exists && r.signature && r.signature.signature_image) { vm.en.stamp = r.signature; }
        });
    };
    vm.endorseGo = function () {
        var G = vm.en;
        if (G.stampLoad || G.busy) { return; }
        if (!G.stamp && !G.sig) { G.err = 'Draw your signature in the box: it goes on the stamp.'; return; }
        var b = { entity_type: 'club', entity_id: G.c.c.ref_id, pilot_user_id: vm.f.subject.user_id, endorsement_text: D.FCL };
        if (G.stamp) { b.use_saved_signature = true; } else { b.signature_image = G.sig; }
        if (!G.stamp || !G.stamp.instructor_number) { b.instructor_number = String(G.num || '').trim(); try { localStorage.setItem('toaviate_instructor_number', b.instructor_number); } catch (e) { /* private */ } }
        G.busy = true;
        D.endorse(b).then(function (r) {
            G.busy = false;
            if (!r || r.success === false) {
                ToastService.handledInline();
                G.err = r && r.error === 'NOT_YOUR_FLIGHT' ? 'You weren’t this flight’s instructor, so the stamp has to come from whoever flew it.'
                    : r && r.error === 'LINE_RETIRED' ? 'This flight was merged or released, so it can’t be stamped.' : (r && typeof r.message === 'string' && r.message) || 'The flight wasn’t stamped. Please try again.';
                return;
            }
            vm.dlg = null;
            load(true).then(function () { ToastService.success('Endorsed', vm.el && vm.el.done ? 'The hour of training is now in the logbook' : 'One more short flight makes up the hour'); });
        });
    };

    // ── the runway while something is saved: the steps tick on a timer, the last one waits for the answer ──
    function fly(steps, work) {
        var d = $q.defer(), answer = null, ticked = false;
        vm.fly = { steps: steps, step: 0 };
        var t = $interval(function () {
            if (vm.fly.step < steps.length - 1) { vm.fly.step++; } else { ticked = true; finish(); }
        }, 480);
        function finish() {
            if (!ticked || !answer) { return; }
            $interval.cancel(t);
            $timeout(function () { vm.fly = null; d.resolve(answer.r); }, 260);
        }
        $q.when(work()).then(function (r) { answer = { r: r }; finish(); }, function () { answer = { r: { success: false, message: 'ToAviate did not answer. Please try again.' } }; finish(); });
        return d.promise;
    }

    // ── dialogs: Esc / the scrim close them (never while the runway flies) ──
    vm.close = function () { if (vm.fly) { return; } vm.dlg = null; };
    vm.scrim = function (e) { if (e && e.target === e.currentTarget) { vm.close(); } };
    function onKey(e) {
        if (e.keyCode !== 27 || TaDocFull.isOpen()) { return; }
        $scope.$applyAsync(function () {
            if (vm.fly) { return; }
            if (vm.dlg) { vm.dlg = null; return; }
            if (vm.rs) { vm.rs = null; return; }
            if (vm.rmFile) { vm.rmFile = null; }
        });
    }
    $document.on('keydown', onKey);
    $scope.$on('$destroy', function () {
        $document.off('keydown', onKey);
        urls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* gone */ } });
    });
}


// ═══════════════════════════════════════════════════════════════════════
// The public signing page — caa_form_confirm_v2 (an e-mailed link; no login, no app menu)
// ═══════════════════════════════════════════════════════════════════════
app.controller('CffPublicV2Controller', CffPublicV2Controller);
CffPublicV2Controller.$inject = ['$scope', '$stateParams', '$timeout', '$interval', '$window', '$q', 'CffV2Data', 'ToastService'];
function CffPublicV2Controller($scope, $stateParams, $timeout, $interval, $window, $q, D, ToastService) {
    var vm = this, token = String($stateParams.token || '');
    vm.D = D;
    vm.st = 'loading';      // loading | open | done | declinedByMe | signed | declined | expired | withdrawn | invalid | busy | error
    vm.pg = { name: '', num: '', decl: false, note: '', sig: '', err: {}, declining: false, reason: '', derr: null };
    vm.edit = false; vm.flts = false; vm.flash = null;
    // the shared read-only pieces (_matrix.html, _elig.html) read these
    vm.cellOf = function (cid) { var s = vm.f && vm.f.form_data && vm.f.form_data.sections; return (s && s[cid]) || ''; };
    vm.cellWords = function (cid) { var v = vm.cellOf(cid); return v === 'pass' ? 'pass' : v === 'fail' ? 'fail' : v === 'na' ? 'not applicable' : 'not marked'; };
    vm.resOf = function (key) { return D.RES[vm.cellOf(key)] || D.RES['']; };
    vm.allPassed = function () { return D.allPassed(vm.mx, vm.cellOf); };
    load();

    function load() {
        vm.st = 'loading';
        D.pubRead(token).then(function (r) {
            if (!r || r.success === false) {
                vm.st = r && r.error === 'TOO_MANY_REQUESTS' ? 'busy' : r && (r.error === 'NOT_FOUND' || D.why(r, 'state') === 'invalid') ? 'invalid' : 'error';
                return;
            }
            if (r.state !== 'open') { vm.st = r.state; vm.copy = r.can_copy ? { until: D.when(r.copy_until) } : null; return; }
            build(r);
        });
    }
    vm.retry = load;

    function build(r) {
        var f = r.form, me = r.me || {};
        vm.f = f; vm.me = me;
        vm.t = D.typeWords(f.type, []);
        vm.club = (f.club && f.club.title) || 'the club';
        vm.first = D.first(me.name) || '';
        vm.subjectFirst = D.first(f.subject_name) || 'the member';
        vm.roleThe = D.roleThe(me.role);
        vm.secs = D.readSections({ form_data: f.form_data, sources: f.sources, boxes: f.boxes, form_type: f.type.form_type, locked: true, outsider: true,
            initiator: f.initiator_name, subjectFirst: D.first(f.subject_name), meId: 0 });
        vm.mx = D.matrix(f.type);
        if (vm.mx && !(f.form_data && f.form_data.sections)) { vm.mx = null; }
        vm.mxChip = D.srcChip((f.sources || {}).sections, D.first(f.subject_name), 0);
        vm.el = D.elig(f.elig, { outsider: true, meId: 0 });
        vm.others = (f.others || []).map(function (o) {
            var n = o.name || (o.role === 'applicant' ? f.subject_name : o.role === 'hot' ? 'The Head of Training' : 'Any instructor at the club');
            return { n: n, role: D.ROLE[o.role] || o.role, ins: o.role !== 'applicant' && !!o.name, ic: o.role === 'applicant' ? 'fa-user' : o.name ? null : o.role === 'hot' ? 'fa-user-tie' : 'fa-users',
                pill: o.status === 'signed' ? { tone: 'good', t: 'Signed', ic: 'fa-check' } : o.status === 'declined' ? { tone: 'bad', t: 'Declined', ic: 'fa-times-circle' } : { tone: 'info', t: 'Not yet', ic: 'fa-hourglass-half' } };
        });
        vm.after = me.after === 'others' ? 'Then it waits for ' + D.list(me.after_names || []) + '.'
            : me.after === 'hot' ? 'Then it goes to ' + ((me.after_names || [])[0] || 'the Head of Training') + ', the Head of Training, to countersign.'
            : 'Yours is the last signature: the form is then complete, and ' + D.list(me.after_names || []) + ' get the PDF by e-mail.';
        vm.runs = D.fDayLong(me.link_expires_at);
        vm.pg.name = me.name || ''; vm.pg.num = me.number || '';
        vm.cert = me.role !== 'applicant' && !!me.declaration;
        vm.st = 'open';
    }
    vm.whatTheySign = function () { return (vm.pg.name || vm.me.name || 'Your name') + ' · ' + (D.ROLE[vm.me.role] || '') + ' · ' + D.fDayLong(new Date()); };

    vm.sign = function () {
        var G = vm.pg, e = {};
        if (vm.cert && !G.decl) { e.decl = 'Tick the declaration to confirm it applies to you'; }
        if (vm.me.role !== 'applicant' && !String(G.name || '').trim()) { e.name = 'Type your full name as it should appear on the form'; }
        if (vm.me.needs_note && !String(G.note || '').trim()) { e.note = 'Say why you are signing although the check was not met'; }
        if (!G.sig) { e.sig = 'Draw your signature in the box'; }
        G.err = e;
        if (Object.keys(e).length) { $timeout(function () { var el = document.querySelector('.cff-pub .ta-field--error'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 40); return; }
        var b = { signature_image: G.sig, declaration_accepted: vm.cert ? true : undefined, name: String(G.name || '').trim(), number: String(G.num || '').trim() || null };
        if (vm.me.needs_note) { b.eligibility_override_note = String(G.note).trim(); }
        var last = vm.me.after === 'complete';
        $window.scrollTo(0, 0);
        fly(['Saving your signature', 'Putting it on the form', last ? 'Completing the form' : 'Telling who signs next'], function () { return D.pubSign(token, b); }).then(function (r) {
            if (!r || r.success === false) {
                ToastService.handledInline();
                if (r && r.error === 'VALIDATION_ERROR' && D.why(r, 'field')) {
                    var k = { signature: 'sig', declaration: 'decl', name: 'name', note: 'note' }[D.why(r, 'field')] || 'sig'; G.err[k] = r.message;
                    $timeout(function () { var el = document.querySelector('.cff-pub .ta-field--error'); if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }, 40);
                    return;
                }
                if (r && (r.error === 'LINK_CLOSED' || r.error === 'NOT_FOUND')) { closed(r); return; }
                if (r && r.error === 'TOO_MANY_REQUESTS') { vm.st = 'busy'; return; }
                ToastService.error('Not signed', (r && r.message) || 'Your signature was not saved. Please try again.');
                return;
            }
            vm.done = { status: r.form_status, copy: !!r.copy_until, until: D.when(r.copy_until),
                p: r.form_status === 'completed' ? 'Yours was the last signature, so the form is complete. ' + D.list(vm.me.after_names || []) + ' have been e-mailed the finished PDF.'
                    : r.form_status === 'awaiting_hot' ? 'It now goes to ' + ((vm.me.after_names || [])[0] || 'the Head of Training') + ', the Head of Training, to countersign.'
                    : 'It now waits for ' + D.list(vm.me.after_names || []) + '. ' + vm.f.initiator_name + ' has been told.' };
            vm.st = 'done';
        });
    };
    vm.startDecline = function () { vm.pg.declining = true; $timeout(function () { var el = document.getElementById('cff-pg-reason'); if (el) { el.focus(); } }, 40); };
    vm.declineGo = function () {
        var G = vm.pg;
        if (String(G.reason || '').trim().length < 5) { G.derr = 'Say what is wrong, so it can be put right'; return; }
        G.busy = true;
        D.pubDecline(token, String(G.reason).trim()).then(function (r) {
            G.busy = false;
            if (!r || r.success === false) {
                ToastService.handledInline();
                if (r && r.error === 'REASON_REQUIRED') { G.derr = r.message; return; }
                if (r && (r.error === 'LINK_CLOSED' || r.error === 'NOT_FOUND')) { closed(r); return; }
                if (r && r.error === 'TOO_MANY_REQUESTS') { vm.st = 'busy'; return; }
                ToastService.error('Not declined', (r && r.message) || 'Please try again.'); return;
            }
            vm.declinedBy = r.initiator_name || vm.f.initiator_name;
            vm.st = 'declinedByMe';
            $window.scrollTo(0, 0);
        });
    };
    vm.getCopy = function () {
        if (vm.copyBusy) { return; }
        vm.copyBusy = true;
        D.pubCopy(token).then(function (r) {
            vm.copyBusy = false;
            if (!r || r.success === false) { ToastService.handledInline(); ToastService.warning('No copy', (r && r.message) || 'A copy can be downloaded for a day after signing.'); return; }
            D.saveBlob(r.blob, r.filename || 'Signed CAA form.pdf');
        });
    };
    /* the link closed while the page was open (signed in another tab, ran out, declined, withdrawn): say which, as a fresh
       read would. The engine's own words ('cancelled', a form status) are all "withdrawn" to the signer. A link signed
       elsewhere is read again for the copy (can_copy / copy_until come only with the read). */
    function closed(r) {
        var s = D.why(r, 'state');
        vm.st = ['signed', 'declined', 'expired', 'withdrawn', 'invalid'].indexOf(s) > -1 ? s : (r && r.error === 'NOT_FOUND' ? 'invalid' : 'withdrawn');
        vm.copy = null;
        $window.scrollTo(0, 0);
        if (vm.st === 'signed') {
            D.pubRead(token).then(function (x) {
                if (x && x.success !== false && x.state === 'signed') { vm.copy = x.can_copy ? { until: D.when(x.copy_until) } : null; }
            });
        }
    }

    function fly(steps, work) {
        var d = $q.defer(), answer = null, ticked = false;
        vm.fly = { steps: steps, step: 0 };
        var t = $interval(function () { if (vm.fly.step < steps.length - 1) { vm.fly.step++; } else { ticked = true; finish(); } }, 480);
        function finish() { if (!ticked || !answer) { return; } $interval.cancel(t); $timeout(function () { vm.fly = null; d.resolve(answer.r); }, 260); }
        $q.when(work()).then(function (r) { answer = { r: r }; finish(); }, function () { answer = { r: { success: false } }; finish(); });
        return d.promise;
    }
}
