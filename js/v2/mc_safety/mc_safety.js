/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Safety: the staff side of the SMS (Admin + post holders) · package `safety` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/safety.html (+ safety-world.js, safety-ui.js, safety-reports.js, safety-register.js,
   safety-assurance.js, safety-notes.js). Contract: mockups/v2-build/manage-club/safety-be.md (+ safety-fix.md): every read and
   write is a v2 route under /api/v1/manage_club/v2/safety/{club}/…; the member side is /api/v1/sms/v2/…
   Report: mockups/v2-build/manage-club/safety-fe.md.

   Files (each registered in index.html beside this one; Grunt globs js/v2/*):
     mc_safety.js            states + maps, SfyData (the API), SfyModel (the mockup's words), SfyPage (the shell every page
                             shares: the club, the worklist read, the six areas, "Needs you", the generic form, the busy
                             runway, dialogs, Esc), the directives sfy-matrix / sfy-sq / sfy-who, and the Worklist page
     mc_safety_reports.js    Reports + ONE report's life page
     mc_safety_register.js   Risk register, Actions, Changes, Audits & findings
     mc_safety_assurance.js  Meetings, Instructors & students, Emergency plan, To acknowledge, Bulletins, Safety documents,
                             People & posts, the Auditor's view, and the member side's additions (SfyMemberController)
   Views views/v2/mc_safety/ · styles css/v2/mc-safety.css (prefix sfy-).

   The fifteen classic screens (dashboard.manage_club.sms*) map onto the six areas: Worklist · Reports · Risks & actions
   (risks, actions, changes) · Checks (audits, meetings, oversight, erp) · Members (acks, bulletins, docs) · Posts, + the
   auditor's view. One URL per thing (the worklist, an e-mail and a reference open the exact record): report/:ref, risk/:id,
   action/:id, finding/:id, change/:id — the URLs the backend puts in its e-mails. Every state: mcArea 'admin',
   mcOpen ['sms_post'] (the Admin area + the five post holders; the server is the judge: `me` on the home read).
   No native <select>, no alert / confirm / prompt: pickers are <mc-pick> / <mc-ac-pick>, dates <ta-date-picker>.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    var SFY_DATA = { mcArea: 'admin', mcOpen: ['sms_post'] };
    function sfyState(url, view, ctrl, page, extra) {
        var d = angular.extend({}, SFY_DATA, { sfyPage: page }, extra || {});
        return { url: url, templateUrl: 'views/v2/mc_safety/' + view + '.html', controller: ctrl, controllerAs: 'vm', data: d };
    }
    $stateProvider
        .state('dashboard.v2.mc_safety', sfyState('/manage_club/sms', 'home', 'McSafetyHomeController', 'home'))
        .state('dashboard.v2.mc_safety_reports', sfyState('/manage_club/sms/reports?kind&status', 'reports', 'McSafetyReportsController', 'reports'))
        .state('dashboard.v2.mc_safety_report', sfyState('/manage_club/sms/report/:ref', 'report', 'McSafetyReportController', 'report'))
        .state('dashboard.v2.mc_safety_risks', sfyState('/manage_club/sms/risks', 'risks', 'McSafetyRisksController', 'risks'))
        .state('dashboard.v2.mc_safety_risk', sfyState('/manage_club/sms/risk/:id', 'risks', 'McSafetyRisksController', 'risks', { sfyItem: true }))
        .state('dashboard.v2.mc_safety_actions', sfyState('/manage_club/sms/actions?scope', 'actions', 'McSafetyActionsController', 'actions'))
        .state('dashboard.v2.mc_safety_action', sfyState('/manage_club/sms/action/:id', 'actions', 'McSafetyActionsController', 'actions', { sfyItem: true }))
        .state('dashboard.v2.mc_safety_changes', sfyState('/manage_club/sms/change', 'changes', 'McSafetyChangesController', 'changes'))
        .state('dashboard.v2.mc_safety_change', sfyState('/manage_club/sms/change/:id', 'changes', 'McSafetyChangesController', 'changes', { sfyItem: true }))
        .state('dashboard.v2.mc_safety_audits', sfyState('/manage_club/sms/audits', 'audits', 'McSafetyAuditsController', 'audits'))
        .state('dashboard.v2.mc_safety_finding', sfyState('/manage_club/sms/finding/:id', 'audits', 'McSafetyAuditsController', 'audits', { sfyItem: true }))
        .state('dashboard.v2.mc_safety_meetings', sfyState('/manage_club/sms/meetings?open', 'meetings', 'McSafetyMeetingsController', 'meetings'))
        .state('dashboard.v2.mc_safety_oversight', sfyState('/manage_club/sms/oversight?ov&open', 'oversight', 'McSafetyOversightController', 'oversight'))
        .state('dashboard.v2.mc_safety_erp', sfyState('/manage_club/sms/erp', 'erp', 'McSafetyErpController', 'erp'))
        .state('dashboard.v2.mc_safety_acks', sfyState('/manage_club/sms/acknowledgements?open', 'acks', 'McSafetyAcksController', 'acks'))
        .state('dashboard.v2.mc_safety_bulletins', sfyState('/manage_club/sms/bulletins?open', 'bulletins', 'McSafetyBulletinsController', 'bulletins'))
        .state('dashboard.v2.mc_safety_docs', sfyState('/manage_club/sms/documents?open', 'docs', 'McSafetyDocsController', 'docs'))
        .state('dashboard.v2.mc_safety_posts', sfyState('/manage_club/sms/posts?post', 'posts', 'McSafetyPostsController', 'posts'))
        .state('dashboard.v2.mc_safety_auditor', sfyState('/manage_club/sms/audit_view', 'auditor', 'McSafetyAuditorController', 'auditor'));
    DesignRoutesProvider
        .map('dashboard.manage_club.sms', 'dashboard.v2.mc_safety')
        .map('dashboard.manage_club.sms_hazards', 'dashboard.v2.mc_safety_reports')
        .map('dashboard.manage_club.sms_occurrences', 'dashboard.v2.mc_safety_reports')
        .map('dashboard.manage_club.sms_risks', 'dashboard.v2.mc_safety_risks')
        .map('dashboard.manage_club.sms_actions', 'dashboard.v2.mc_safety_actions')
        .map('dashboard.manage_club.sms_audits', 'dashboard.v2.mc_safety_audits')
        .map('dashboard.manage_club.sms_documents', 'dashboard.v2.mc_safety_docs')
        .map('dashboard.manage_club.sms_meetings', 'dashboard.v2.mc_safety_meetings')
        .map('dashboard.manage_club.sms_change', 'dashboard.v2.mc_safety_changes')
        .map('dashboard.manage_club.sms_instructors', 'dashboard.v2.mc_safety_oversight')
        .map('dashboard.manage_club.sms_students', 'dashboard.v2.mc_safety_oversight')
        .map('dashboard.manage_club.sms_erp', 'dashboard.v2.mc_safety_erp')
        .map('dashboard.manage_club.sms_bulletins', 'dashboard.v2.mc_safety_bulletins')
        .map('dashboard.manage_club.sms_settings', 'dashboard.v2.mc_safety_posts')
        .map('dashboard.manage_club.sms_audit_view', 'dashboard.v2.mc_safety_auditor');
    // v2-only pages (one URL per record, To acknowledge): with the switch off they open the classic page nearest to them
    DesignRoutesProvider
        .classic('dashboard.v2.mc_safety_report', 'dashboard.manage_club.sms_hazards')
        .classic('dashboard.v2.mc_safety_risk', 'dashboard.manage_club.sms_risks')
        .classic('dashboard.v2.mc_safety_action', 'dashboard.manage_club.sms_actions')
        .classic('dashboard.v2.mc_safety_change', 'dashboard.manage_club.sms_change')
        .classic('dashboard.v2.mc_safety_finding', 'dashboard.manage_club.sms_audits')
        .classic('dashboard.v2.mc_safety_acks', 'dashboard.manage_club.sms_bulletins');
}]);

/* ═════════════ SfyData — the package's API (safety-be.md). Every call resolves (never rejects): the body, or
   { success: false, error, message } when the request failed. A write drops the cached worklist read. ═════════════ */
app.factory('SfyData', SfyData);
SfyData.$inject = ['$http', '$q', '$rootScope'];
function SfyData($http, $q, $rootScope) {
    var TTL = 20000, homes = {};
    function base(c) { return '/api/v1/manage_club/v2/safety/' + (+c || 0); }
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
    /* a key like "sms_bulletin:111" stays readable in the path (the router splits on "/") */
    function seg(k) { return encodeURIComponent(String(k == null ? '' : k)).replace(/%3A/gi, ':'); }
    function get(c, path, p) { return $http.get(base(c) + path + qs(p)).then(ok, bad); }
    function wrote(c) { return function (d) { delete homes[String(+c || 0)]; return d; }; }
    function post(c, path, body) { return $http.post(base(c) + path, body || {}).then(ok, bad).then(wrote(c)); }
    function put(c, path, body) { return $http.put(base(c) + path, body || {}).then(ok, bad).then(wrote(c)); }
    function del(c, path) { return $http['delete'](base(c) + path).then(ok, bad).then(wrote(c)); }
    var S = {
        /* the worklist read (home): cached a few seconds so moving between the areas doesn't flash the page bar */
        home: function (c, force) {
            var k = String(+c || 0), e = homes[k];
            if (!force && e && (Date.now() - e.at) < TTL) { return e.p; }
            e = homes[k] = { at: Date.now(), p: get(c, '/home') };
            e.p.then(function (d) { if (!d || d.success === false) { delete homes[k]; } else { e.d = d; } });
            return e.p;
        },
        peekHome: function (c) { var e = homes[String(+c || 0)]; return (e && e.d) || null; },
        dropHome: function (c) { delete homes[String(+c || 0)]; },
        people: function (c, q, limit, ids) { return get(c, '/people', { q: q, limit: limit || 25, ids: ids }); },
        reports: function (c, p) { return get(c, '/reports', p); },
        report: function (c, key) { return get(c, '/report/' + seg(key)); },
        record: function (c, body) { return post(c, '/reports', body); },
        act: function (c, key, a, body) { return post(c, '/report/' + seg(key) + '/' + a, body); },
        risks: function (c) { return get(c, '/risks'); },
        risk: function (c, id) { return get(c, '/risk/' + (+id || 0)); },
        addRisk: function (c, body) { return post(c, '/risks', body); },
        riskAct: function (c, id, a, body) { return post(c, '/risk/' + (+id || 0) + '/' + a, body); },
        actions: function (c, p) { return get(c, '/actions', p); },
        action: function (c, id) { return get(c, '/action/' + (+id || 0)); },
        addAction: function (c, body) { return post(c, '/actions', body); },
        actionAct: function (c, id, a, body) { return post(c, '/action/' + (+id || 0) + '/' + a, body); },
        changes: function (c) { return get(c, '/changes'); },
        change: function (c, id) { return get(c, '/change/' + (+id || 0)); },
        addChange: function (c, body) { return post(c, '/changes', body); },
        changeAct: function (c, id, a, body) { return post(c, '/change/' + (+id || 0) + '/' + a, body); },
        audits: function (c) { return get(c, '/audits'); },
        addAudit: function (c, body) { return post(c, '/audits', body); },
        auditStep: function (c, id, body) { return post(c, '/audit/' + (+id || 0) + '/step', body); },
        addFinding: function (c, body) { return post(c, '/findings', body); },
        finding: function (c, id) { return get(c, '/finding/' + (+id || 0)); },
        findingAct: function (c, id, a, body) { return post(c, '/finding/' + (+id || 0) + '/' + a, body); },
        meetings: function (c) { return get(c, '/meetings'); },
        addMeeting: function (c, body) { return post(c, '/meetings', body); },
        meetingAct: function (c, id, a, body) { return post(c, '/meeting/' + (+id || 0) + '/' + a, body); },
        oversight: function (c) { return get(c, '/oversight'); },
        addPaper: function (c, body) { return post(c, '/papers', body); },
        savePaper: function (c, id, body) { return put(c, '/paper/' + (+id || 0), body); },
        delPaper: function (c, id) { return del(c, '/paper/' + (+id || 0)); },
        addCheck: function (c, body) { return post(c, '/checks', body); },
        addStudent: function (c, body) { return post(c, '/students', body); },
        studentStatus: function (c, id, body) { return post(c, '/student/' + (+id || 0) + '/status', body); },
        erp: function (c) { return get(c, '/erp'); },
        addContact: function (c, body) { return post(c, '/contacts', body); },
        saveContact: function (c, id, body) { return put(c, '/contact/' + (+id || 0), body); },
        delContact: function (c, id) { return del(c, '/contact/' + (+id || 0)); },
        orderContacts: function (c, ids) { return put(c, '/contacts/order', { ids: ids }); },
        addDrill: function (c, body) { return post(c, '/drills', body); },
        drillDone: function (c, id, body) { return post(c, '/drill/' + (+id || 0) + '/done', body); },
        acks: function (c) { return get(c, '/acks'); },
        ackPeople: function (c, key, p) { return get(c, '/ack/' + seg(key), p); },
        ackRemind: function (c, key) { return post(c, '/ack/' + seg(key) + '/remind', {}); },
        ackDate: function (c, key, body) { return put(c, '/ack/' + seg(key) + '/date', body); },
        bulletins: function (c) { return get(c, '/bulletins'); },
        addBulletin: function (c, body) { return post(c, '/bulletins', body); },
        bulletinAct: function (c, id, a, body) { return post(c, '/bulletin/' + (+id || 0) + '/' + a, body); },
        docs: function (c) { return get(c, '/docs'); },
        addDoc: function (c, body) { return post(c, '/docs', body); },
        docAct: function (c, id, a, body) { return post(c, '/doc/' + (+id || 0) + '/' + a, body); },
        docFile: function (c, id, vid) { return get(c, '/doc/' + (+id || 0) + '/file', { version_id: vid }); },
        addFile: function (c, body) { return post(c, '/files', body); },
        file: function (c, id) { return get(c, '/file/' + (+id || 0)); },
        posts: function (c) { return get(c, '/posts'); },
        held: function (c, key, uid) { return get(c, '/post/' + seg(key) + '/held', { user_id: uid }); },
        handOver: function (c, key, body) { return put(c, '/post/' + seg(key), body); },
        saveOrg: function (c, body) { return put(c, '/posts/org', body); },
        saveTell: function (c, body) { return put(c, '/posts/tell', body); },
        auditor: function (c) { return get(c, '/auditor'); },
        pack: function (c) { return get(c, '/auditor/pack'); },
        /* a file to the app's temp store (upload_documents.php, as the classic forms do) → { temp_path, extension, name } */
        upload: function (file) {
            if (!file) { return $q.when({ success: false, message: 'No file.' }); }
            var fd = new FormData();
            fd.append('file', file);
            return $http.post($rootScope.uploadDocumentsUrl || '/upload_documents.php', fd, { transformRequest: angular.identity, headers: { 'Content-Type': undefined } })
                .then(function (res) {
                    var d = res.data;
                    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
                    if (!d || d.success === false || !d.saved_url) { return { success: false, message: (d && d.message) || 'That file could not be uploaded.' }; }
                    var name = file.name || 'document';
                    return { success: true, temp_path: d.saved_url, extension: String(d.extension || name.split('.').pop() || '').toLowerCase(), name: name };
                }, function () { return { success: false, message: 'The upload did not reach the server. Try again.' }; });
        },
        /* the member side (My Account → Safety): sms/v2/… — any live member */
        member: {
            myWork: function (clubId) { return $http.get('/api/v1/sms/v2/my_work' + qs({ club_id: clubId })).then(ok, bad); },
            done: function (id, body) { return $http.post('/api/v1/sms/v2/my_actions/' + (+id || 0) + '/done', body || {}).then(ok, bad); },
            lookup: function (ref, clubId) { return $http.get('/api/v1/sms/v2/lookup' + qs({ ref: ref, club_id: clubId })).then(ok, bad); },
            contacts: function (clubId) { return $http.get('/api/v1/sms/v2/emergency_contacts' + qs({ club_id: clubId })).then(ok, bad); },
            opened: function (body) { return $http.post('/api/v1/sms/v2/opened', body || {}).then(ok, bad); }
        }
    };
    return S;
}

/* ═════════════ SfyModel — the mockup's words and helpers (safety-world.js SW, safety-ui.js SU) on the API's shapes ═════════════ */
app.factory('SfyModel', SfyModel);
SfyModel.$inject = ['McFmt'];
function SfyModel(McFmt) {
    /* the six areas; a page = [title, icon, the line under it, its state] */
    var PAGES = {
        home: ['Worklist', 'fa-inbox', 'What is waiting, and for whom', 'dashboard.v2.mc_safety'],
        reports: ['Reports', 'fa-exclamation-triangle', 'Hazards and occurrences members sent', 'dashboard.v2.mc_safety_reports'],
        risks: ['Risk register', 'fa-th', 'What could go wrong, scored', 'dashboard.v2.mc_safety_risks'],
        actions: ['Actions', 'fa-tasks', 'Who is doing what, by when', 'dashboard.v2.mc_safety_actions'],
        changes: ['Changes', 'fa-random', 'Assessed before they start', 'dashboard.v2.mc_safety_changes'],
        audits: ['Audits & findings', 'fa-clipboard-check', 'Is the club doing what its manuals say', 'dashboard.v2.mc_safety_audits'],
        meetings: ['Meetings', 'fa-users', 'The safety review board', 'dashboard.v2.mc_safety_meetings'],
        oversight: ['Instructors & students', 'fa-chalkboard-teacher', 'Papers that run out, checks, concerns', 'dashboard.v2.mc_safety_oversight'],
        erp: ['Emergency plan', 'fa-first-aid', 'Who to ring, and the practice runs', 'dashboard.v2.mc_safety_erp'],
        acks: ['To acknowledge', 'fa-signature', 'Who has confirmed what', 'dashboard.v2.mc_safety_acks'],
        bulletins: ['Bulletins', 'fa-bullhorn', 'What the club tells its members', 'dashboard.v2.mc_safety_bulletins'],
        docs: ['Safety documents', 'fa-book', 'Manuals, with every version kept', 'dashboard.v2.mc_safety_docs'],
        posts: ['People & posts', 'fa-user-shield', 'Who holds which post, and what it can do', 'dashboard.v2.mc_safety_posts'],
        auditor: ['Auditor’s view', 'fa-search', 'Read only, with the evidence', 'dashboard.v2.mc_safety_auditor']
    };
    var AREAS = [
        { k: 'home', t: 'Worklist', ic: 'fa-inbox', pages: ['home'] },
        { k: 'reports', t: 'Reports', ic: 'fa-exclamation-triangle', pages: ['reports'] },
        { k: 'risk', t: 'Risks & actions', ic: 'fa-th', pages: ['risks', 'actions', 'changes'] },
        { k: 'checks', t: 'Checks', ic: 'fa-clipboard-check', pages: ['audits', 'meetings', 'oversight', 'erp'] },
        { k: 'tell', t: 'Members', ic: 'fa-bullhorn', pages: ['acks', 'bulletins', 'docs'] },
        { k: 'posts', t: 'Posts', ic: 'fa-user-shield', pages: ['posts'] }
    ];
    /* the worklist's page key (home.work[].page, home.pages) → our page */
    var WORK_PAGE = { report: 'reports', actions: 'actions', risks: 'risks', audits: 'audits', changes: 'changes', acks: 'acks', oversight: 'oversight', erp: 'erp', meetings: 'meetings', posts: 'posts' };
    /* the five posts (sms_settings.*_id) and what each can do */
    var POSTS = [
        { k: 'am', t: 'Accountable manager', ic: 'fa-user-tie', does: 'Answers for safety at the club. Approves changes before they start and accepts the risks that stay high.', can: ['Everything on the Safety pages', 'Approves a change (management of change)', 'Chairs the safety review board'], none: 'Nobody can approve a change.' },
        { k: 'sm', t: 'Safety manager', ic: 'fa-shield-alt', does: 'Runs the system day to day: picks up reports, keeps the risk register, chases actions, tells members.', can: ['Everything on the Safety pages', 'Signs off an audit finding', 'New reports come to them first'], none: 'New reports have nobody to go to.' },
        { k: 'cm', t: 'Compliance manager', ic: 'fa-clipboard-check', does: 'Checks the club does what its manuals say: plans audits and follows findings to the end.', can: ['Everything on the Safety pages', 'Signs off an audit finding'], none: 'Not needed by every club.' },
        { k: 'hot', t: 'Head of training', ic: 'fa-graduation-cap', does: 'Answers for the training: courses, instructors’ standards, students’ progress.', can: ['Everything on the Safety pages', 'Instructor and student oversight comes to them first'], none: 'Not needed by every club.' },
        { k: 'cfi', t: 'Chief flying instructor', ic: 'fa-chalkboard-teacher', does: 'Leads the instructors on the flying side, day to day.', can: ['Everything on the Safety pages'], none: 'Not needed by every club.' }
    ];
    var LIKE = ['', 'Extremely improbable', 'Improbable', 'Remote', 'Occasional', 'Frequent'];
    var LIKE_S = ['', 'Almost never', 'Very unlikely', 'Unlikely, but possible', 'Sometimes', 'Often'];
    var SEV = ['', 'Negligible', 'Minor', 'Major', 'Hazardous', 'Catastrophic'];
    var SEV_S = ['', 'A nuisance', 'Minor damage or a fright', 'Injury or serious damage', 'Serious injury, aircraft badly damaged', 'Loss of life or of the aircraft'];
    var SEV_KEY = ['', 'negligible', 'minor', 'major', 'hazardous', 'catastrophic'];
    var BANDS = { low: ['Low', 'Accept it, keep an eye on it'], medium: ['Medium', 'Accept it with controls, review it'], high: ['High', 'Reduce it; the accountable manager must agree to carry on'], extreme: ['Extreme', 'Stop the activity until it is reduced'] };
    var LIMITS = { low: [1, 4], medium: [5, 9], high: [10, 14], extreme: [15, 25] };
    var STAGES = ['', 'Received', 'Picked up', 'Risk assessed', 'Actions', 'Checking it worked', 'Closed'];
    /* the member's four words: the ONE pill on a report */
    var REP_ST = { received: ['pend', 'fa-inbox'], under_review: ['info', 'fa-search'], action_taken: ['good', 'fa-tools'], closed: ['muted', 'fa-check-circle'] };
    var CATS = ['Flight Operations', 'Aerodrome', 'Aircraft', 'Maintenance', 'Human Factors', 'Fatigue', 'Weather', 'Security', 'IFR Operations', 'Aerobatics', 'UPRT', 'Student Performance', 'Instructor Performance'];
    var OCC_TYPE = { accident: 'Accident', serious_incident: 'Serious incident', incident: 'Incident', reportable: 'Reportable occurrence' };
    var PR = { low: 'Low', medium: 'Medium', high: 'High', critical: 'Critical' };
    var FIND_T = { level_1: ['Level 1', 'A serious failure to comply: fix it before carrying on', 'L1'], level_2: ['Level 2', 'A failure to comply that needs a plan and a date', 'L2'], observation: ['Observation', 'Not a failure, worth fixing', 'Obs'], recommendation: ['Recommendation', 'An idea from the auditor', 'Rec'] };
    var AUD_ST = { planned: ['pend', 'Planned', 'fa-calendar'], in_progress: ['info', 'Under way', 'fa-search'], findings: ['warn', 'Findings to write up', 'fa-pen'], corrective_actions: ['warn', 'Findings being fixed', 'fa-tools'], verification: ['info', 'Waiting for sign-off', 'fa-signature'], closed: ['muted', 'Closed', 'fa-check-circle'] };
    var AUD_NEXT = { planned: ['in_progress', 'Start the audit', 'fa-play'], in_progress: ['findings', 'The visit is done: write up the findings', 'fa-pen'], findings: ['corrective_actions', 'Findings written: start fixing', 'fa-tools'], corrective_actions: ['verification', 'Everything is fixed: ask for sign-off', 'fa-signature'], verification: ['closed', 'Close the audit', 'fa-check-double'] };
    var MOC_T = ['New Aircraft', 'New Aerodrome', 'New Instructor', 'New Course', 'New Simulator', 'New Software', 'New Procedure'];
    var MOC_STEPS = ['Proposed', 'Risk assessed', 'Approved', 'Brought in', 'Reviewed', 'Closed'];
    var MTG_ST = { scheduled: ['pend', 'Planned', 'fa-calendar'], held: ['warn', 'Minutes to write', 'fa-pen'], minuted: ['good', 'Minuted', 'fa-file-alt'], closed: ['muted', 'Closed', 'fa-check-circle'] };
    var ACK_KIND = { bulletin: ['fa-bullhorn', 'Bulletin'], sdoc: ['fa-book', 'Safety document'], cdoc: ['fa-folder-open', 'Club document'] };
    var BUL_T = { safety_bulletin: 'Safety bulletin', lesson_learned: 'Lesson learned', notice: 'Notice', regulatory_update: 'Rule change' };
    var BUL_IC = { safety_bulletin: 'fa-exclamation-circle', lesson_learned: 'fa-lightbulb', notice: 'fa-info-circle', regulatory_update: 'fa-landmark' };
    var DOC_T = ['Operations Manual', 'Training Manual', 'SMS Manual', 'Compliance Manual', 'ERP', 'Course Manual'];
    var DOC_W = { 'SMS Manual': 'Safety manual', 'ERP': 'Emergency response plan' };
    var DOC_ST = { draft: ['pend', 'Draft', 'fa-pen'], active: ['good', 'In force', 'fa-check-circle'], archived: ['muted', 'Withdrawn', 'fa-archive'] };
    var STU_T = { safety_concern: 'Safety concern', incident: 'Incident', supervision: 'Extra supervision', intervention: 'Extra training', note: 'Note' };
    var STU_ST = { open: ['warn', 'Open', 'fa-exclamation-circle'], monitoring: ['info', 'Being watched', 'fa-eye'], closed: ['muted', 'Closed', 'fa-check-circle'] };
    var CHK_R = { pass: ['good', 'Passed', 'fa-check-circle'], partial: ['warn', 'Passed with points to work on', 'fa-exclamation-circle'], fail: ['bad', 'Not passed', 'fa-times-circle'], pending: ['pend', 'Result to come', 'fa-hourglass-half'] };
    var CHK_T = [['Instructor Check', 'Instructor check'], ['Line Check', 'Line check'], ['Refresher', 'Refresher'], ['Standardisation', 'Standardisation']];
    var PAPER_T = [['Licence', 'Licence'], ['FI Certificate', 'Instructor certificate'], ['CRI', 'Class rating instructor'], ['IRI', 'Instrument rating instructor'], ['Medical', 'Medical'], ['Rating', 'Rating']];
    var DRILL_ST = { planned: ['pend', 'Planned', 'fa-calendar'], completed: ['good', 'Done', 'fa-check-circle'], review: ['info', 'Being written up', 'fa-pen'] };
    /* an icon for a worked-out status of the API ({tone, label, key}) */
    var KEY_IC = { late: 'fa-clock', soon: 'fa-hourglass-half', sign: 'fa-signature', done: 'fa-check-circle', ok: 'fa-check-circle', open: 'fa-circle' };
    var TONE_IC = { bad: 'fa-clock', warn: 'fa-hourglass-half', good: 'fa-check-circle', muted: 'fa-check-circle', info: 'fa-circle', pend: 'fa-circle' };

    var m = {
        PAGES: PAGES, AREAS: AREAS, WORK_PAGE: WORK_PAGE, POSTS: POSTS, LIKE: LIKE, LIKE_S: LIKE_S, SEV: SEV, SEV_S: SEV_S, SEV_KEY: SEV_KEY, BANDS: BANDS,
        STAGES: STAGES, REP_ST: REP_ST, CATS: CATS, OCC_TYPE: OCC_TYPE, PR: PR, FIND_T: FIND_T, AUD_ST: AUD_ST, AUD_NEXT: AUD_NEXT, MOC_T: MOC_T, MOC_STEPS: MOC_STEPS,
        MTG_ST: MTG_ST, ACK_KIND: ACK_KIND, BUL_T: BUL_T, BUL_IC: BUL_IC, DOC_T: DOC_T, DOC_W: DOC_W, DOC_ST: DOC_ST, STU_T: STU_T, STU_ST: STU_ST, CHK_R: CHK_R, CHK_T: CHK_T,
        PAPER_T: PAPER_T, DRILL_ST: DRILL_ST,
        page: page, areaOf: areaOf, post: post, setLimits: setLimits, band: band, score: score, sq: sq, pill: pill, tri: tri, repPill: repPill, sevN: sevN, docType: docType,
        fDT: fDT, initials: initials, person: person, err: err
    };
    return m;

    function page(k) { return PAGES[k === 'report' ? 'reports' : k] || PAGES.home; }
    function areaOf(k) { k = k === 'report' ? 'reports' : k; return AREAS.filter(function (a) { return a.pages.indexOf(k) > -1; })[0] || null; }
    function post(k) { return POSTS.filter(function (p) { return p.k === k; })[0] || null; }
    /* the club's bands from the home read (fixed 1–4 / 5–9 / 10–14 / 15+ today) */
    function setLimits(b) { if (b && b.low) { LIMITS = b; } }
    function band(n) {
        n = +n || 0;
        if (!n) { return null; }
        return n <= LIMITS.low[1] ? 'low' : n <= LIMITS.medium[1] ? 'medium' : n <= LIMITS.high[1] ? 'high' : 'extreme';
    }
    /* a likelihood + severity the page has only picked (the server scores on save): the same shape as the API's */
    function score(l, s) { if (!l || !s) { return null; } var n = l * s, b = band(n); return { l: l, s: s, score: n, band: b, word: BANDS[b][0] }; }
    /* a risk score (the API's {l, s, score, band, word} or null) → the small square */
    function sq(x) {
        if (!x || !x.score) { return { cls: 'sfy-sq--none', n: '–', word: 'Not assessed', title: '' }; }
        var b = x.band || band(x.score);
        return { cls: 'sfy-sq--' + b, n: x.score, word: x.word || (BANDS[b] ? BANDS[b][0] : ''), title: 'Likelihood ' + x.l + ' (' + LIKE[x.l] + ') × severity ' + x.s + ' (' + SEV[x.s] + ')' };
    }
    /* a worked-out status of the API ({tone, label, key}) → a pill */
    function pill(st) {
        if (!st) { return { cls: 'ta-pill--muted', ic: 'fa-circle', label: '' }; }
        return { cls: 'ta-pill--' + (st.tone || 'muted'), ic: st.ic || KEY_IC[st.key] || TONE_IC[st.tone] || 'fa-circle', label: st.label || '' };
    }
    /* a [tone, label, icon] triple of the words above → a pill */
    function tri(t) { return t ? { cls: 'ta-pill--' + t[0], ic: t[2], label: t[1] } : pill(null); }
    function repPill(r) { var x = REP_ST[r && r.status_key] || REP_ST.received; return { cls: 'ta-pill--' + x[0], ic: x[1], label: (r && r.status_label) || 'Received' }; }
    function sevN(s) { var i = SEV_KEY.indexOf(String(s || '').toLowerCase()); return i > 0 ? i : 0; }
    function docType(t) { return DOC_W[t] || t || ''; }
    /* "Fri 6 Nov, 10:42" */
    function fDT(s) { if (!s) { return ''; } var t = McFmt.time(s); return McFmt.day(s) + (t && String(s).length > 10 ? ', ' + t : ''); }
    function initials(t) { return String(t || '').split(/\s+/).filter(Boolean).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase(); }
    /* the API's person {id, name} (or a plain name) → an item for <mc-pick> */
    function person(p) {
        if (!p) { return null; }
        return { v: String(p.id), t: p.name, s: p.sub || '', av: p.instructor ? { code: initials(p.name) } : 'member' };
    }
    /* the words for a refusal */
    function err(d, fallback) { return (d && d.message) || fallback || 'Please try again.'; }
}

/* ═════════════ SfyPage — the shell every Safety page shares (safety-ui.js SU.bar, SU.openForm, SU.fly, the map, Esc) ═════════════
   SfyPage.init(vm, $scope, page): vm.club, vm.home (the worklist read), vm.me (who is looking, from the server), vm.can,
   vm.tabs / vm.subs / vm.needs / vm.who, vm.go(page, params), vm.openWork(w), the generic form (vm.openForm(spec)), the busy
   runway (vm.fly), the dialogs (vm.dlg), people for the pickers (vm.people, vm.findPeople), the date words. */
app.factory('SfyPage', SfyPage);
SfyPage.$inject = ['$rootScope', '$state', '$document', '$timeout', '$interval', '$q', '$window', 'ToastService', 'McClub', 'McFmt', 'SfyData', 'SfyModel', 'TaDocFull'];
function SfyPage($rootScope, $state, $document, $timeout, $interval, $q, $window, ToastService, McClub, McFmt, SfyData, SfyModel, TaDocFull) {
    var M = SfyModel;
    return { init: init, clubId: clubId };

    function me() { return ($rootScope.globals && $rootScope.globals.currentUser) || {}; }
    function staff() { return !!($rootScope.isToAviateStaff && $rootScope.isToAviateStaff()); }
    /* which club: the one chosen in the header when the person works Safety there; else a club where they hold the Admin
       area; else their post club */
    function clubId() {
        var u = me(), a = u.access || {}, cur = u.current_club_admin && +u.current_club_admin.id;
        var posts = (a.sms_post || []).map(Number);
        if (cur && (staff() || McClub.holds(cur, 'admin') || posts.indexOf(cur) > -1)) { return cur; }
        var c = McClub.id('admin');
        if (c && McClub.holds(c, 'admin')) { return c; }
        return posts.length ? posts[0] : (c || 0);
    }

    function init(vm, $scope, page) {
        vm.M = M;
        vm.F = McFmt;
        vm.page = page;
        vm.pg = M.page(page);
        vm.club = clubId();
        vm.st = { loading: true, error: null, locked: null };
        vm.home = SfyData.peekHome(vm.club);
        vm.me = vm.home ? vm.home.me : null;
        vm.can = { manage: false, sign: false, approve: false, posts: false };
        vm.dlg = null;
        vm.form = null;
        vm.confirm = null;
        vm.busy = null;
        vm.wideDlg = {};
        vm.dlgView = null;
        vm.people = [];
        vm.peopleMore = '';

        /* ── who is looking (the server's flags on the home read) ── */
        function applyHome(d) {
            vm.home = d;
            vm.me = d.me || {};
            vm.can = { manage: !!vm.me.manage, sign: !!vm.me.sign, approve: !!vm.me.approve, posts: !!vm.me.choose_posts };
            M.setLimits(d.bands);
            vm.clubTitle = (d.club && d.club.title) || McClub.title(vm.club) || '';
            McClub.setTitle(vm.club, vm.clubTitle);
            vm.admin = !!(vm.me.staff || vm.me.admin_area || vm.me.manager || vm.me.super_admin);
            vm.back = vm.admin ? null : { state: 'dashboard.v2.safety', label: 'My Account' };
            buildNav();
        }
        vm.homeReady = $q.defer();
        vm.reloadHome = function (force) {
            return SfyData.home(vm.club, force).then(function (d) {
                if (d && d.success !== false) { applyHome(d); vm.st.locked = null; vm.st.homeError = null; vm.homeReady.resolve(d); }
                else {
                    vm.st.locked = d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') ? (d.message || 'This part of Safety isn’t open to you.') : null;
                    if (!vm.st.locked) { vm.st.homeError = M.err(d); }
                    vm.homeReady.resolve(d);
                }
                return d;
            });
        };
        /* "Try again" under "This page didn't load" (_states.html): the worklist read too when that is what failed (the home
           page's own vm.retry asks for it already) */
        vm.tryAgain = function () {
            if (vm.st.homeError && page !== 'home') { vm.reloadHome(true); }
            if (vm.retry) { vm.retry(); }
        };
        if (vm.home) { applyHome(vm.home); }
        if (!vm.club) { vm.st.locked = 'You hold no safety post at a club, and are not one of a club’s admins.'; vm.st.loading = false; }
        else { vm.reloadHome(false); }

        /* ── the six areas, the area's pages, "Needs you" (safety-ui.js SU.tabs / SU.sub / SU.bar) ── */
        vm.area = M.areaOf(page);
        function count(p) { var n = (vm.home && vm.home.pages) || {}; return p === 'reports' ? (n.report || 0) : p === 'home' ? ((vm.home && vm.home.counts && vm.home.counts.all) || 0) : (n[p] || 0); }
        function buildNav() {
            vm.tabs = M.AREAS.map(function (a) {
                var c = a.k === 'home' ? count('home') : a.pages.reduce(function (s, p) { return s + count(p); }, 0);
                return { k: a.k, t: a.t, ic: a.ic, n: c, on: vm.area === a, page: a.pages[0] };
            });
            vm.subs = vm.area && vm.area.pages.length > 1 ? vm.area.pages.map(function (p) { var x = M.page(p); return { page: p, t: x[0], ic: x[1], n: count(p), on: p === (page === 'report' ? 'reports' : page) }; }) : [];
            vm.map = M.AREAS.map(function (a) { return { k: a.k, t: a.t, ic: a.ic, pages: a.pages.map(function (p) { var x = M.page(p); return { page: p, t: x[0], ic: x[1], s: x[2], n: count(p), on: p === (page === 'report' ? 'reports' : page) }; }) }; });
            var work = (vm.home && vm.home.work) || [], my = vm.me ? vm.me.user_id : 0, key = page === 'report' ? 'reports' : page;
            /* no strip until a worklist read has been applied (vm.home only ever holds a successful one): while it loads or after
               it failed, an empty list would draw the "nothing is waiting" line, a false all-clear (the mockup: needs: false) */
            vm.needs = !vm.home || page === 'posts' || page === 'auditor' || page === 'report' ? undefined : work.filter(function (w) {
                if (page === 'home') { return w.g === 'new' || (w.who && +w.who.id === +my); }
                return M.WORK_PAGE[w.page] === key;
            }).map(function (w) { return { tone: w.tone === 'bad' ? 'bad' : w.tone === 'warn' ? 'warn' : '', icon: w.icon, t: w.t, s: w.s, go: w.go, w: w }; });
        }
        buildNav();
        vm.openWork = function (x) { var w = x && x.w ? x.w : x; if (!w) { return; } if (w.state && $state.get(w.state)) { $state.go(w.state, w.params || {}); } else { vm.go(M.WORK_PAGE[w.page] || 'home'); } };
        vm.go = function (p, params) { vm.dlg = null; vm.form = null; var x = M.PAGES[p]; if (x) { $state.go(x[3], params || {}); } };
        vm.openMap = function () { vm.dlg = 'map'; };

        /* "Who can do what here" (safety-ui.js WHO + WHO_POSTS; an older Admin-area grant reads as the admins' row in <mc-who>;
           ToAviate staff can do everything a super admin can, approving a change included: Q24, 21 Nov 2026) */
        vm.who = [
            ['superadmin', 'everything here, and <b>choose who holds each post</b>'],
            ['manager', 'everything here, and choose who holds each post, even with no safety post of their own'],
            ['post', 'work everything here without being a club admin. <b>The safety or compliance manager signs off a finding; the accountable manager approves a change.</b> They can’t change who holds a post.'],
            ['staff', 'everything a super admin can, approving a change included, when a club asks them to'],
            ['instructor', 'only what is theirs, under My Account → Safety: an action they were given, a report they are looking into, their own papers', 'part'],
            ['member', 'send a report, read bulletins and confirm what they are asked to, under My Account → Safety', 'part']
        ];

        /* ── words ── */
        vm.day = McFmt.day; vm.date = McFmt.date; vm.dayLong = McFmt.dayLong; vm.dt = M.fDT; vm.plural = McFmt.plural; vm.inDays = McFmt.inDays;
        vm.sq = M.sq; vm.pill = M.pill; vm.tri = M.tri;
        vm.isMe = function (p) { return !!(p && vm.me && +p.id === +vm.me.user_id); };
        vm.nm = function (p) { return p ? (angular.isObject(p) ? (p.name || '') : String(p)) : ''; };
        /* the posts somebody holds ("Safety manager · Head of training"), from the worklist read */
        vm.postsOf = function (p) {
            var ps = (vm.home && vm.home.posts) || {};
            return p ? M.POSTS.filter(function (x) { return ps[x.k] && +ps[x.k].id === +p.id; }).map(function (x) { return x.t; }).join(' · ') : '';
        };

        /* ── people for every picker (GET people: current members, no e-mails) ── */
        var asked = null;
        vm.loadPeople = function () {
            if (!asked) {
                asked = SfyData.people(vm.club, '', 25).then(function (d) {
                    if (d && d.success !== false) {
                        vm.people = (d.people || []).map(M.person);
                        vm.peopleMore = d.more ? 'Showing ' + vm.people.length + ' of ' + (d.members || 'the') + ' members: type a name to find the rest' : '';
                    } else { asked = null; }
                    return vm.people;
                });
            }
            return asked;
        };
        var seen = {};
        vm.findPeople = function (q) {
            return SfyData.people(vm.club, q, 25).then(function (d) {
                var items = ((d && d.people) || []).map(M.person);
                items.forEach(function (x) { seen[x.v] = x; });
                return { items: items, more: !!(d && d.more) };
            });
        };
        vm.nameOf = function (id) { var x = vm.people.filter(function (p) { return p.v === String(id); })[0] || seen[String(id)]; return x ? x.t : ''; };

        /* a page's own read: loading → the answer (or locked / error) */
        vm.loadInto = function (p, apply) {
            vm.st.loading = true;
            return p.then(function (d) {
                vm.st.loading = false;
                if (!d || d.success === false) { if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { vm.st.locked = M.err(d); } else { vm.st.error = M.err(d); } return d; }
                vm.st.error = null;
                apply(d);
                return d;
            });
        };

        /* ── a refusal: said in a toast (a dialog says it in place, see formGo) ── */
        vm.refused = function (d, title) { ToastService.error(title || 'Not saved', M.err(d)); };
        /* a write: the fresh record comes back; the worklist read is asked again so the counts follow */
        vm.wrote = function (d) { if (d && d.success !== false) { vm.reloadHome(true); } return d; };

        /* ── the generic form (safety-ui.js SU.openForm / formDlg) ──
           spec = { eyebrow, icon, title, sub, go, goIc, edge, wide, note: {tone, icon, html}, fields: [{ k, label, type: 'text' | 'area' |
           'when' | 'yes' | 'pick' | 'person' | 'people' | 'choose' | 'ac', req, opt, ph, hint, max, opts: [[v, label, icon]], list, none, noun,
           icon, msg, api (the server's field name), opts.date }], vals, fx (mc-effects items), delta (mc-delta rows), save: function (vals)
           → promise of the API's answer, ok: function (answer) } */
        vm.openForm = function (spec) {
            spec.vals = spec.vals || {};
            spec.err = {};
            spec.error = '';
            spec.busy = false;
            (spec.fields || []).forEach(function (f) {
                if ((f.type === 'person' || f.type === 'people') && !f.list) { vm.loadPeople(); }
                if (f.type === 'people' && !angular.isArray(spec.vals[f.k])) { spec.vals[f.k] = []; }
                if (f.type === 'yes') { spec.vals[f.k] = !!spec.vals[f.k]; }
            });
            vm.form = spec;
            vm.dlg = 'form';
        };
        vm.fieldList = function (f) { return f.list || vm.people; };
        vm.fieldMore = function (f) { return f.list ? (f.more || '') : vm.peopleMore; };
        vm.fset = function (f, v) { vm.form.vals[f.k] = v; vm.form.err[f.k] = ''; };
        vm.fclear = function (f) { if (vm.form && vm.form.err) { vm.form.err[f.k] = ''; } };
        vm.formGo = function () {
            var F = vm.form;
            if (!F || F.busy) { return; }
            var bad = false;
            F.err = {}; F.error = '';
            F.fields.forEach(function (f) {
                var v = F.vals[f.k];
                if (f.req && (v === undefined || v === null || String(v).trim() === '' || (angular.isArray(v) && !v.length))) { F.err[f.k] = f.msg || 'This is needed'; bad = true; }
            });
            if (bad) { return; }
            F.busy = true;
            $q.when(F.save(F.vals)).then(function (d) {
                F.busy = false;
                if (d && d.success === false) {
                    var hit = d.field ? F.fields.filter(function (f) { return f.k === d.field || f.api === d.field; })[0] : null;
                    if (hit) { F.err[hit.k] = M.err(d); } else { F.error = M.err(d); }
                    if (ToastService.handledInline) { ToastService.handledInline(); }
                    return;
                }
                if (vm.form === F) { vm.form = null; vm.dlg = null; }
                vm.wrote(d);
                if (F.ok) { F.ok(d); }
            });
        };

        /* ── while something is sent: the runway in a dialog (SU.fly). fn() → promise of the API's answer ── */
        vm.fly = function (title, sub, steps, fn) {
            var tick = null;
            vm.busy = { title: title, sub: sub || '', steps: steps, step: 0 };
            vm.dlg = 'busy';
            tick = $interval(function () { if (vm.busy && vm.busy.step < steps.length - 1) { vm.busy.step++; } }, 650);
            return $q.when(fn()).then(function (d) {
                $interval.cancel(tick);
                if (d && d.success === false) { vm.busy = null; vm.dlg = null; return d; }
                if (vm.busy) { vm.busy.step = steps.length; }
                return $timeout(function () { vm.busy = null; if (vm.dlg === 'busy') { vm.dlg = null; } vm.wrote(d); return d; }, 450);
            });
        };

        /* ── dialogs and Esc ── */
        vm.closeDlg = function () { if (vm.dlg === 'busy' || (vm.form && vm.form.busy)) { return; } vm.dlg = null; vm.form = null; };
        vm.ask = function (k) { vm.confirm = vm.confirm === k ? null : k; };
        function onKey(e) {
            if (e.key !== 'Escape' && e.keyCode !== 27) { return; }
            /* a picker or the lightbox that took this Esc (it closes itself) wins. The date picker keeps its .tadp-pop in the
               page, hidden, once attached: only an OPEN one counts, or Esc never closed a dialog with a date field. Its pop
               closes on Esc before the event gets here (preventDefault), hence the defaultPrevented check. */
            if (e.defaultPrevented) { return; }
            if (document.querySelector('.ta-combo--open, .tadp-pop:not([hidden]), .tadp-popover:not([hidden]), .ta-docfull')) { return; }
            $scope.$evalAsync(function () { if (vm.dlg) { vm.closeDlg(); } else if (vm.confirm) { vm.confirm = null; } });
        }
        $document[0].addEventListener('keydown', onKey);
        $scope.$on('$destroy', function () { $document[0].removeEventListener('keydown', onKey); });

        /* ── a file the API hands back as base64 → the shared full-screen viewer ── */
        vm.showFile = function (d, title) {
            if (!d || d.success === false || !d.data) { vm.refused(d, 'Couldn’t open the file'); return; }
            var url = null, type = d.type || d.mime_type || 'application/pdf';
            try {
                var bin = atob(d.data), u8 = new Uint8Array(bin.length);
                for (var i = 0; i < bin.length; i++) { u8[i] = bin.charCodeAt(i); }
                url = URL.createObjectURL(new Blob([u8], { type: type }));
            } catch (e) { url = null; }
            if (!url) { vm.refused(null, 'Couldn’t open the file'); return; }
            var name = d.file_name || title || 'document', ext = String(name.split('.').pop() || '').toLowerCase(), kind = /pdf/i.test(type) || ext === 'pdf' ? 'pdf' : 'image';
            TaDocFull.open({ index: 0, count: 1, at: function () { return { url: url, kind: kind, title: title || name, sub: '', name: name, ext: ext }; },
                onClose: function () { $timeout(function () { URL.revokeObjectURL(url); }, 1000, false); } });
        };
        vm.print = function () { try { $window.print(); } catch (e) {} };

        /* ── Record a report: somebody told you at the desk (the worklist and Reports; safety-reports.js newRep) ── */
        vm.newReport = function () {
            vm.openForm({ wide: true, icon: 'fa-plus', eyebrow: 'Record a report', title: 'Somebody told you at the desk', sub: 'Members normally send their own, from My Account → Safety', go: 'Record it',
                vals: { kind: 'hazard', category: 'Flight Operations' },
                fields: [{ k: 'kind', label: 'What kind', type: 'pick', opts: [['hazard', 'A hazard: something that could cause harm', 'fa-exclamation-triangle'], ['occurrence', 'An occurrence: something that happened', 'fa-bolt']] },
                    { k: 'title', label: 'In a few words', type: 'text', req: true, ph: 'For example: fuel cap left off G-BSDP', msg: 'Give it a title', max: 255 },
                    { k: 'description', label: 'What they told you', type: 'area', opt: true },
                    { k: 'plane_id', label: 'Aircraft', type: 'ac', opt: true, none: 'No aircraft', hint: 'Only if it is about one aircraft.' },
                    { k: 'category', label: 'Area', type: 'choose', list: M.CATS.map(function (c) { return { v: c, t: c }; }), noun: 'area', icon: 'fa-tag' },
                    { k: 'reporter_user_id', label: 'Who told you', type: 'person', noun: 'member', none: 'Nobody: the report is anonymous', hint: 'Leave it empty and the report is anonymous: no name is kept.' }],
                fx: [[null, 'quiet', 'It gets the next reference and joins the list as “Received”.'], [null, 'quiet', 'With nobody chosen, it is anonymous: your own name is kept as the person who recorded it, not theirs.']],
                save: function (v) {
                    return SfyData.record(vm.club, { kind: v.kind, title: String(v.title || '').trim(), description: String(v.description || '').trim(), category: v.category || 'Flight Operations',
                        plane_id: +v.plane_id || null, reporter_user_id: +v.reporter_user_id || null });
                },
                ok: function (d) { var r = d.report || {}; ToastService.success((r.ref || 'The report') + ' recorded.'); $state.go('dashboard.v2.mc_safety_report', { ref: r.ref || r.key }); } });
        };
        return vm;
    }
}

/* ═════════════ the directives ═════════════ */
/* <sfy-matrix pick="{l, s}" was="{l, s}" counts="{'3:4': 1}" on="'3:4'" mini="true" on-pick="vm.f(l, s)"> — the risk matrix
   (safety-ui.js SU.matrix): likelihood up the side (5 at the top), severity along the bottom (5 on the right); built by hand so
   every cell is a DIRECT child of the grid (a button when it can be tapped) */
app.directive('sfyMatrix', sfyMatrixDirective);
sfyMatrixDirective.$inject = ['SfyModel'];
function sfyMatrixDirective(SfyModel) {
    return {
        restrict: 'E',
        scope: { pick: '=?', was: '=?', counts: '=?', on: '=?', mini: '@', onPick: '&?' },
        link: function (scope, element) {
            var M = SfyModel;
            function el(tag, cls, html) { var e = document.createElement(tag); if (cls) { e.className = cls; } if (html != null) { e.innerHTML = html; } return e; }
            function txt(e, t) { e.appendChild(document.createTextNode(String(t))); return e; }
            function build() {
                var mini = scope.mini === 'true', act = !!scope.onPick, P = scope.pick, W = scope.was, N = scope.counts, root, grid;
                root = el('div', 'sfy-mx' + (mini ? ' sfy-mx--mini' : '') + (act ? ' sfy-mx--act' : ''));
                if (mini) { root.setAttribute('aria-hidden', 'true'); } else { root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Risk matrix: likelihood up the side, severity along the bottom'); }
                if (!mini) { root.appendChild(txt(el('span', 'sfy-mx__ax sfy-mx__ax--l'), 'How likely')); }
                grid = el('div', 'sfy-mx__grid');
                for (var l = 5; l >= 1; l--) {
                    if (!mini) { var lb = el('span', 'sfy-mx__l'); lb.title = M.LIKE_S[l]; lb.appendChild(txt(el('b'), l)); lb.appendChild(txt(el('span'), M.LIKE[l])); grid.appendChild(lb); }
                    for (var s = 1; s <= 5; s++) {
                        var b = M.band(l * s), key = l + ':' + s, pk = !!(P && +P.l === l && +P.s === s), was = !!(W && +W.l === l && +W.s === s), n = N ? (N[key] || 0) : 0;
                        var cls = 'sfy-mx__c sfy-mx__c--' + b + (pk ? ' sfy-mx__c--pick' : '') + (was && !pk ? ' sfy-mx__c--was' : '') + (scope.on === key ? ' sfy-mx__c--on' : '') + (N && !n ? ' sfy-mx__c--none' : '');
                        var lab = 'Likelihood ' + l + ', ' + M.LIKE[l] + '; severity ' + s + ', ' + M.SEV[s] + ': ' + (l * s) + ', ' + M.BANDS[b][0].toLowerCase() + (N ? '. ' + n + (n === 1 ? ' risk' : ' risks') : '');
                        var button = act && !(N && !n), c = el(button ? 'button' : 'span', cls);
                        if (mini) { if (pk) { c.appendChild(el('i')); } else if (was) { c.appendChild(el('em')); } }
                        else if (N) { if (n) { c.appendChild(txt(el('b', 'sfy-mx__n'), n)); } else { c.appendChild(txt(el('span'), l * s)); } }
                        else { c.appendChild(txt(el('span'), l * s)); if (pk) { c.appendChild(el('i', 'fas fa-check')); } }
                        if (button) {
                            c.type = 'button';
                            c.setAttribute('no-busy-guard', '');
                            c.setAttribute('aria-label', lab);
                            c.setAttribute('aria-pressed', (pk || scope.on === key) ? 'true' : 'false');
                            c.setAttribute('data-cell', key);
                            (function (ll, ss) { c.addEventListener('click', function () { scope.$apply(function () { scope.onPick({ l: ll, s: ss }); }); }); })(l, s);
                        } else if (!mini) { c.title = lab; }
                        grid.appendChild(c);
                    }
                }
                if (!mini) {
                    grid.appendChild(el('span'));
                    for (var s2 = 1; s2 <= 5; s2++) { var sb = el('span', 'sfy-mx__s'); sb.title = M.SEV_S[s2]; sb.appendChild(txt(el('b'), s2)); sb.appendChild(txt(el('span'), M.SEV[s2])); grid.appendChild(sb); }
                }
                root.appendChild(grid);
                if (!mini) { root.appendChild(txt(el('span', 'sfy-mx__ax sfy-mx__ax--s'), 'How bad it would be')); }
                element.empty();
                element[0].appendChild(root);
            }
            scope.$watch(function () { return [scope.pick, scope.was, scope.counts, scope.on, scope.mini]; }, build, true);
        }
    };
}

/* <sfy-sq x="risk.now" lg="true"> — a risk's score: a small coloured square with its number and the band word (never a pill) */
app.directive('sfySq', sfySqDirective);
sfySqDirective.$inject = ['SfyModel'];
function sfySqDirective(SfyModel) {
    return {
        restrict: 'E',
        scope: { x: '=', lg: '@' },
        template: '<span class="sfy-sq {{ q.cls }}" ng-class="{\'sfy-sq--lg\': lg === \'true\'}" title="{{ q.title }}"><b>{{ q.n }}</b><span>{{ q.word }}</span></span>',
        link: function (scope) { scope.$watch('x', function (x) { scope.q = SfyModel.sq(x); }, true); }
    };
}

/* <sfy-who p="{id, name}" big="true" none="Nobody yet"> — a person: the grey member circle + the name (SW.who) */
app.directive('sfyWho', sfyWhoDirective);
sfyWhoDirective.$inject = [];
function sfyWhoDirective() {
    return {
        restrict: 'E',
        scope: { p: '=', big: '@', none: '@' },
        template: '<span class="sfy-who" ng-if="p && (p.name || p.t)"><span class="ta-av ta-av--member" ng-class="{\'ta-av--sm\': big !== \'true\'}"><i class="fas fa-user"></i></span><span>{{ p.name || p.t }}</span></span>' +
            '<span class="sfy-who sfy-who--none" ng-if="!(p && (p.name || p.t))"><span class="ta-av ta-av--member ta-av--sm"><i class="fas fa-question"></i></span><span>{{ none || \'Nobody yet\' }}</span></span>'
    };
}

/* <input type="file" sfy-file-pick="vm.form.file"> — the chosen file lands on that object as .raw (and .name) */
app.directive('sfyFilePick', sfyFilePickDirective);
sfyFilePickDirective.$inject = ['$parse'];
function sfyFilePickDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            element.on('change', function () {
                var f = element[0].files && element[0].files[0], target = $parse(attrs.sfyFilePick)(scope);
                if (!f || !target) { return; }
                scope.$apply(function () { target.raw = f; target.name = f.name; target.err = ''; });
            });
        }
    };
}

/* ═════════════ the Worklist (safety-reports.js SR.vHome) ═════════════ */
app.controller('McSafetyHomeController', McSafetyHomeController);
McSafetyHomeController.$inject = ['$scope', 'SfyPage', 'SfyData', 'SfyModel'];
function McSafetyHomeController($scope, SfyPage, SfyData, SfyModel) {
    var vm = this, M = SfyModel;
    SfyPage.init(vm, $scope, 'home');
    vm.okText = 'Nothing is waiting for you';
    vm.scope = 'mine';
    vm.GROUPS = [['new', 'Nobody has it yet', 'fa-inbox'], ['late', 'Overdue', 'fa-clock'], ['sign', 'Waiting for a sign-off', 'fa-signature'], ['soon', 'In the next 14 days', 'fa-hourglass-half']];
    vm.figs = false;
    vm.start = null;

    function shape(d) {
        var work = d.work || [], my = d.me ? +d.me.user_id : 0;
        vm.mine = work.filter(function (w) { return w.g === 'new' || (w.who && +w.who.id === my); });
        vm.all = work;
        vm.list = function () { return vm.scope === 'mine' ? vm.mine : vm.all; };
        vm.inGroup = function (g) { return vm.list().filter(function (w) { return w.g === g; }); };
        var np = work.filter(function (w) { return w.g === 'new' && w.page === 'report' && w.icon !== 'fa-landmark'; }).length;
        var t = d.tiles || {}, tr = d.trend || {}, bn = (tr.bands && tr.bands.now) || {}, openRisks = (bn.low || 0) + (bn.medium || 0) + (bn.high || 0) + (bn.extreme || 0);
        var cf = t.confirmed || { done: 0, of: 0 };
        vm.stand = [
            { act: 1, pg: 'reports', tone: np ? 'attn' : '', icon: 'fa-exclamation-triangle', k: 'Open reports', v: t.reports_open || 0, s: np ? np + ' not picked up yet' : 'Each one has somebody' },
            { act: 1, pg: 'risks', tone: t.risks_high ? 'attn' : '', icon: 'fa-th', k: 'Risks still high', v: t.risks_high || 0, s: 'of ' + vm.plural(openRisks, 'open risk') + ', after what you already do' },
            { act: 1, pg: 'actions', tone: t.actions_late ? 'bad' : '', icon: 'fa-tasks', k: 'Actions overdue', v: t.actions_late || 0, s: t.actions_late ? 'Past the date they were due' : 'None past its date' },
            { act: 1, pg: 'acks', icon: 'fa-signature', k: 'Confirmed by members', v: cf.of ? Math.round(cf.done / cf.of * 100) + '%' : '100%', s: cf.of ? cf.done + ' of ' + cf.of + ' confirmations they were asked for' : 'Nothing is outstanding' }
        ];
        /* are we getting safer: reports a month (stacked), the bands before and now, days to close, actions on time */
        var months = tr.months || [], top = 0;
        months.forEach(function (x) { top = Math.max(top, (+x.hazards || 0) + (+x.occurrences || 0)); });
        var max = Math.max(10, Math.ceil(top / 5) * 5), last = months.length - 1, topAt = -1;
        months.forEach(function (x, i) { if (topAt < 0 && (+x.hazards || 0) + (+x.occurrences || 0) === top) { topAt = i; } });
        vm.chart = { max: max, mid: max / 2, any: top > 0, bars: months.map(function (x, i) {
            var h = +x.hazards || 0, o = +x.occurrences || 0, yr = String(x.m || '').slice(0, 4);
            return { m: x.label, yr: yr, h: h, o: o, t: h + o, last: i === last, lab: (i === last || i === topAt) && (h + o) > 0,
                hH: 'height:' + (h / max * 100) + '%', hO: 'height:' + (o / max * 100) + '%' };
        }) };
        vm.bandRows = ['before', 'now'].map(function (k) {
            var b = (tr.bands && tr.bands[k]) || {};
            return { k: k === 'before' ? 'Before' : 'Now', segs: ['low', 'medium', 'high', 'extreme'].filter(function (x) { return b[x]; }).map(function (x) { return { b: x, n: b[x], w: M.BANDS[x][0], st: 'flex-grow:' + b[x] }; }) };
        });
        var dtc = tr.days_to_close || {}, ot = tr.on_time || {};
        vm.saferTiles = [
            { k: 'Days to close a report', v: dtc.median == null ? '–' : dtc.median, s: dtc.n ? (+dtc.n === 1 ? 'The one report closed this year took ' + vm.plural(+dtc.median || 0, 'day') + '.' : 'Half of the ' + vm.plural(dtc.n, 'report') + ' closed this year took less.') + (dtc.before != null ? ' The year before: ' + Math.round(dtc.before) + ' on average.' : '') : 'No report has been closed in the last twelve months.' },
            { k: 'Actions done on time', v: ot.pct == null ? '–' : ot.pct + '%', s: ot.done ? ot.on_time + ' of ' + ot.done + ' finished by their date.' : 'No action with a date has been done yet.' }
        ];
        vm.postsMini = M.POSTS.map(function (p) { return { k: p.k, t: p.t, who: (d.posts || {})[p.k] || null }; });
        vm.auditOn = d.audit_on || null;
        vm.lateOrNew = work.filter(function (w) { return w.g === 'late' || w.g === 'new'; }).length;
        /* starting from nothing: no safety manager and no report yet → "Start here" (four steps; the extra reads only then) */
        var fresh = !(d.posts && d.posts.sm) && !t.reports_open && !months.some(function (x) { return (+x.hazards || 0) + (+x.occurrences || 0) > 0; });
        if (fresh && !vm.start) {
            vm.start = [{ done: !!(d.posts && d.posts.sm), t: 'Choose your safety manager', s: 'New reports go to them first. Until then they arrive here and nobody is told.', page: 'posts', go: 'Choose' },
                { done: false, t: 'Say what kind of organisation you are', s: 'A training organisation the CAA has approved or declared, or neither.', page: 'posts', go: 'Set it' },
                { done: false, t: 'Add who to ring in an emergency', s: 'The list anyone at the club can open when something has gone wrong.', page: 'erp', go: 'Add them' },
                { done: false, t: 'Tell members how to report', s: 'A first bulletin: what to report, that it can be anonymous, what happens next.', page: 'bulletins', go: 'Write it' }];
            SfyData.posts(vm.club).then(function (p) { if (p && p.org && p.org.type && p.org.type !== 'none') { vm.start[1].done = true; } });
            SfyData.erp(vm.club).then(function (e) { if (e && (e.contacts || []).length) { vm.start[2].done = true; } });
            SfyData.bulletins(vm.club).then(function (b) { if (b && (b.bulletins || []).length) { vm.start[3].done = true; } });
        }
        if (!fresh) { vm.start = null; }
    }
    vm.tile = function (t) { vm.go(t.pg); };
    vm.setScope = function (s) { vm.scope = s; };
    vm.homeReady.promise.then(function () { vm.st.loading = false; });
    $scope.$watch(function () { return vm.home; }, function (d) { if (d && d.success !== false) { shape(d); } });
    vm.retry = function () { vm.st.homeError = null; vm.st.loading = true; vm.reloadHome(true).then(function () { vm.st.loading = false; }); };
}
