/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Courses, lessons, questionnaires, pilot checks, solo hirers, grades (Admin) · package `courses`, built 20 Nov 2026.
   Design: mockups/manage-club/courses.html + course-world / ui / lessons / content / rules / students / hirers .js (the spec).
   Contract: mockups/v2-build/manage-club/courses-be.md (+ courses-fix.md): every v2 read and write is under
   /api/v1/manage_club/v2/courses/{club}/…; the lesson contents (objectives, brief points, threats, brief files, lesson order),
   exams, instruction prices, questions, reading and sharing stay on today's endpoints (listed in courses-be.md). Report:
   mockups/v2-build/manage-club/courses-fe.md.

   Files (all registered in index.html beside the package's line; the Gruntfile globs every js/v2 screen folder):
     mc_courses.js          states + maps, McCrsData (the API), McCrsKit (the mockup's words and helpers), <crs-elist> (THE
                            editable list), crs-sort (drag a row by its handle), the hub (Courses · Pilot checks · Solo hirers ·
                            Grades), the course list, Add a course (the library), the two old addresses that only redirect
     mc_courses_course.js   one course (Overview · Lessons · Before and after · Requirements · Students · Teaching and prices),
                            McCrsSlots (a "Before" / "After" card: questionnaires and reading, shared with the lesson page)
     mc_courses_lesson.js   one lesson (Details · Objectives · The brief · Before and after · a check's Records), a questionnaire
     mc_courses_rules.js    Pilot checks, Grades, Solo hirers
   Views views/v2/mc_courses/, styles css/v2/mc-courses.css (prefix crs-), on the shared club pieces (js/v2/mc_core).

   States (FACTS (b)): v1 address → v2 page, same param names
     dashboard.v2.mc_courses             /manage_club/courses?tab&view            ← manage_club.courses
                                         tab = courses | pilot_checks | solo_hirers | grades (| library → Add a course);
                                         view = the Solo hirers tab (hirers | checks | levels)
     dashboard.v2.mc_course_add          /manage_club/add_course                  ← manage_club.add_course
     dashboard.v2.mc_course              /manage_club/edit_course/:course_id?tab&open   ← manage_club.edit_course
     dashboard.v2.mc_lesson_add          /manage_club/edit_course/:course_id/add_lesson ← manage_club.add_lesson (the course,
                                         Lessons, with "Add a lesson" open)
     dashboard.v2.mc_lesson              /manage_club/edit_course/:course_id/edit_lesson/:lesson_id?tab&open ← manage_club.edit_lesson
     dashboard.v2.mc_course_content      /manage_club/course_content/:attach_type/:attach_id?title ← manage_club.course_content
                                         (opens the course's / the lesson's "Before and after")
     dashboard.v2.mc_questionnaire       /manage_club/questionnaire/:questionnaire_id/build?open ← manage_club.questionnaire_builder
     dashboard.v2.mc_questionnaire_attempts /manage_club/questionnaire/:questionnaire_id/attempts ← manage_club.questionnaire_attempts
                                         (the questionnaire with "Answers" open)
     dashboard.v2.mc_material_access     /manage_club/material/:material_id/access ← manage_club.material_access (the slot it
                                         sits in, with "Who opened it" open)
   questionnaire_review (instructors mark an attempt) stays classic: the mockup does not draw it.
   Who (courses-be.md "Who"): every read carries can = { manage, levels, refund_fee, library, staff }. manage = the Admin area;
   levels = a hirer's level (admins, super admins); refund_fee = admins, super admins, accounting staff. Accounting staff
   open the list and one course (read) to refund a fee: those two states also carry mcOpen: ['accounting'].
   No native <select>, alert, confirm or prompt: pickers are <mc-pick>, dates <ta-date-picker>, every delete asks in place.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider
        .state('dashboard.v2.mc_courses', {
            url: '/manage_club/courses?tab&view',
            templateUrl: 'views/v2/mc_courses/hub.html',
            controller: 'McCrsHubController',
            controllerAs: 'hub',
            reloadOnSearch: false,
            // 28 Nov 2026 build (CONTRACT §7.3-12, owner C7): Ops staff open Courses too, read only (they use the Skill test card)
            data: { mcArea: 'admin', mcOpen: ['accounting', 'ops'] }
        })
        .state('dashboard.v2.mc_course_add', {
            url: '/manage_club/add_course',
            templateUrl: 'views/v2/mc_courses/add.html',
            controller: 'McCrsAddController',
            controllerAs: 'vm',
            data: { mcArea: 'admin' }
        })
        .state('dashboard.v2.mc_course', {
            url: '/manage_club/edit_course/:course_id?tab&open',
            templateUrl: 'views/v2/mc_courses/course.html',
            controller: 'McCrsCourseController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            // 28 Nov 2026 build (CONTRACT §7.3-12, owner C7): Ops staff open a course too, read only (the Skill test card);
            // ?tab=req&open=presolo | st | starr:<user_id> | strec:<test_id> land on the requirement / test asked for
            data: { mcArea: 'admin', mcOpen: ['accounting', 'ops'] }
        })
        .state('dashboard.v2.mc_lesson_add', {
            url: '/manage_club/edit_course/:course_id/add_lesson',
            templateUrl: 'views/v2/mc_courses/course.html',
            controller: 'McCrsCourseController',
            controllerAs: 'vm',
            data: { mcArea: 'admin', crsAddLesson: true }
        })
        .state('dashboard.v2.mc_lesson', {
            url: '/manage_club/edit_course/:course_id/edit_lesson/:lesson_id?tab&open',
            templateUrl: 'views/v2/mc_courses/lesson.html',
            controller: 'McCrsLessonController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'admin' }
        })
        .state('dashboard.v2.mc_course_content', {
            url: '/manage_club/course_content/:attach_type/:attach_id?title',
            templateUrl: 'views/v2/mc_courses/route.html',
            controller: 'McCrsRouteController',
            controllerAs: 'vm',
            data: { mcArea: 'admin', crsRoute: 'content' }
        })
        .state('dashboard.v2.mc_questionnaire', {
            url: '/manage_club/questionnaire/:questionnaire_id/build?open',
            templateUrl: 'views/v2/mc_courses/quiz.html',
            controller: 'McCrsQuizController',
            controllerAs: 'vm',
            reloadOnSearch: false,
            data: { mcArea: 'admin' }
        })
        .state('dashboard.v2.mc_questionnaire_attempts', {
            url: '/manage_club/questionnaire/:questionnaire_id/attempts',
            templateUrl: 'views/v2/mc_courses/quiz.html',
            controller: 'McCrsQuizController',
            controllerAs: 'vm',
            data: { mcArea: 'admin', crsOpen: 'subs' }
        })
        .state('dashboard.v2.mc_material_access', {
            url: '/manage_club/material/:material_id/access',
            templateUrl: 'views/v2/mc_courses/route.html',
            controller: 'McCrsRouteController',
            controllerAs: 'vm',
            data: { mcArea: 'admin', crsRoute: 'material' }
        });
    DesignRoutesProvider.map('dashboard.manage_club.courses', 'dashboard.v2.mc_courses');
    DesignRoutesProvider.map('dashboard.manage_club.add_course', 'dashboard.v2.mc_course_add');
    DesignRoutesProvider.map('dashboard.manage_club.edit_course', 'dashboard.v2.mc_course');
    DesignRoutesProvider.map('dashboard.manage_club.add_lesson', 'dashboard.v2.mc_lesson_add');
    DesignRoutesProvider.map('dashboard.manage_club.edit_lesson', 'dashboard.v2.mc_lesson');
    DesignRoutesProvider.map('dashboard.manage_club.course_content', 'dashboard.v2.mc_course_content');
    DesignRoutesProvider.map('dashboard.manage_club.questionnaire_builder', 'dashboard.v2.mc_questionnaire');
    DesignRoutesProvider.map('dashboard.manage_club.questionnaire_attempts', 'dashboard.v2.mc_questionnaire_attempts');
    DesignRoutesProvider.map('dashboard.manage_club.material_access', 'dashboard.v2.mc_material_access');
}]);

/* ═════════════ McCrsData — the package's API (courses-be.md) + the v1 endpoints the pages keep using ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('McCrsData', McCrsData);
McCrsData.$inject = ['$http'];
function McCrsData($http) {
    var V1 = '/api/v1/';
    function base(club) { return '/api/v1/manage_club/v2/courses/' + (+club || 0); }
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        if (angular.isObject(d) && (d.message || d.error)) { return { success: false, error: d.error || 'REQUEST_FAILED', message: d.message || String(d.error), status: res.status }; }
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
    function del(club, path, p) { return $http['delete'](base(club) + path + qs(p)).then(ok, bad); }
    function v1get(path) { return $http.get(V1 + path).then(ok, bad); }
    function v1post(path, body) { return $http.post(V1 + path, body || {}).then(ok, bad); }
    function v1put(path, body) { return $http.put(V1 + path, body || {}).then(ok, bad); }
    function v1del(path) { return $http['delete'](V1 + path).then(ok, bad); }
    function v1form(path, fd, timeout) { return $http.post(V1 + path, fd, { headers: { 'Content-Type': undefined }, transformRequest: angular.identity, timeout: timeout || 120000 }).then(ok, bad); }
    function id(x) { return +x || 0; }
    return {
        /* reads */
        courses: function (c) { return get(c, '/courses'); },
        course: function (c, cid) { return get(c, '/courses/' + id(cid)); },
        impact: function (c, cid) { return get(c, '/courses/' + id(cid) + '/impact'); },
        requirements: function (c, cid) { return get(c, '/courses/' + id(cid) + '/requirements'); },
        students: function (c, cid) { return get(c, '/courses/' + id(cid) + '/students'); },
        lesson: function (c, lid) { return get(c, '/lessons/' + id(lid)); },
        lessonImpact: function (c, lid) { return get(c, '/lessons/' + id(lid) + '/impact'); },
        lessonRecords: function (c, lid, offset) { return get(c, '/lessons/' + id(lid) + '/records', { offset: offset || null }); },
        library: function (c) { return get(c, '/library'); },
        questionnaires: function (c) { return get(c, '/questionnaires'); },
        questionnaire: function (c, qid) { return get(c, '/questionnaires/' + id(qid)); },
        pilotChecks: function (c) { return get(c, '/pilot_checks'); },
        grades: function (c) { return get(c, '/grades'); },
        hirers: function (c) { return get(c, '/hirers'); },
        hirer: function (c, uid) { return get(c, '/hirers/' + id(uid)); },
        /* courses */
        createCourse: function (c, body) { return post(c, '/courses', body); },
        updateCourse: function (c, cid, body) { return put(c, '/courses/' + id(cid), body); },
        stop: function (c, cid) { return post(c, '/courses/' + id(cid) + '/stop'); },
        offer: function (c, cid) { return post(c, '/courses/' + id(cid) + '/offer'); },
        delCourse: function (c, cid) { return del(c, '/courses/' + id(cid)); },
        courseOrder: function (c, ids) { return post(c, '/course_order', { course_ids: ids }); },
        renamePhase: function (c, cid, from, to) { return post(c, '/courses/' + id(cid) + '/phase', { from: from, to: to }); },
        tagAdd: function (c, cid, body) { return post(c, '/courses/' + id(cid) + '/tags', body); },
        tagPut: function (c, tid, body) { return put(c, '/tags/' + id(tid), body); },
        tagDel: function (c, tid, confirm) { return del(c, '/tags/' + id(tid), { confirm: confirm ? 1 : null }); },
        reqAdd: function (c, cid, body) { return post(c, '/courses/' + id(cid) + '/requirements', body); },
        reqPut: function (c, rid, body) { return put(c, '/requirements/' + id(rid), body); },
        reqDel: function (c, rid, cid) { return del(c, '/requirements/' + id(rid), { course_id: id(cid) || null }); },
        usual: function (c, cid) { return post(c, '/courses/' + id(cid) + '/usual_requirements'); },
        /* 28 Nov 2026 (package solo, solo-be.md): before the first solo — reorder (Done), what a change does (writes nothing), put back */
        reqOrder: function (c, cid, body) { return post(c, '/courses/' + id(cid) + '/requirements_order', body); },
        reqPreview: function (c, cid, body) { return post(c, '/courses/' + id(cid) + '/requirements_preview', body); },
        reqPutBack: function (c, rid, body) { return post(c, '/requirements/' + id(rid) + '/put_back', body); },
        /* the examiners package's read (CONTRACT §5.3 E1): its counts per test, for the "Which test" rows */
        examinerCounts: function (c) { return $http.get('/api/v1/manage_club/v2/examiners/' + id(c)).then(ok, bad); },
        enrol: function (c, cid, body) { return post(c, '/courses/' + id(cid) + '/enrol', body); },
        enrolmentPut: function (c, eid, body) { return put(c, '/enrolments/' + id(eid), body); },
        finish: function (c, eid, body) { return post(c, '/enrolments/' + id(eid) + '/finish', body); },
        leave: function (c, eid, body) { return post(c, '/enrolments/' + id(eid) + '/leave', body); },
        back: function (c, eid) { return post(c, '/enrolments/' + id(eid) + '/back'); },
        refund: function (c, fid, body) { return post(c, '/enrolment_fees/' + id(fid) + '/refund', body); },
        /* where a fee refund goes (back to its source, 21 Nov 2026): the card, account credit, both, or a credit on the invoice */
        refundPlan: function (c, fid) { return get(c, '/enrolment_fees/' + id(fid) + '/refund_plan'); },
        libCopy: function (c, lid, force) { return post(c, '/library/' + id(lid) + '/copy', force ? { force: 1 } : {}); },
        /* lessons */
        lessonAdd: function (c, body) { return post(c, '/lessons', body); },
        lessonPut: function (c, lid, body) { return put(c, '/lessons/' + id(lid), body); },
        lessonDel: function (c, lid) { return del(c, '/lessons/' + id(lid)); },
        /* questionnaires */
        qCreate: function (c, body) { return post(c, '/questionnaires', body); },
        qPut: function (c, qid, body) { return put(c, '/questionnaires/' + id(qid), body); },
        qAttach: function (c, qid, body) { return post(c, '/questionnaires/' + id(qid) + '/attach', body); },
        linkDel: function (c, lk) { return del(c, '/links/' + id(lk)); },
        qDel: function (c, qid) { return del(c, '/questionnaires/' + id(qid)); },
        qOrder: function (c, qid, ids) { return post(c, '/questionnaires/' + id(qid) + '/order', { question_ids: ids }); },
        qCopy: function (c, questionId) { return post(c, '/questions/' + id(questionId) + '/copy'); },
        matOrder: function (c, ids) { return post(c, '/material_order', { material_ids: ids }); },
        /* pilot checks, grades */
        policy: function (c, p) { return put(c, '/pilot_checks', { policy: p }); },
        gradesSet: function (c, set) { return put(c, '/grades', { set: set }); },
        gradeAdd: function (c, body) { return post(c, '/grades', body); },
        gradePut: function (c, gid, body) { return put(c, '/grades/' + id(gid), body); },
        gradeDel: function (c, gid) { return del(c, '/grades/' + id(gid)); },
        gradeOrder: function (c, ids) { return post(c, '/grade_order', { grade_ids: ids }); },
        /* solo hirers */
        hirersSetup: function (c) { return post(c, '/hirers_setup'); },
        hirerSettings: function (c, body) { return put(c, '/hirer_settings', body); },
        levelAdd: function (c, body) { return post(c, '/levels', body); },
        levelPut: function (c, lv, body) { return put(c, '/levels/' + id(lv), body); },
        levelDel: function (c, lv) { return del(c, '/levels/' + id(lv)); },
        levelOrder: function (c, ids) { return post(c, '/level_order', { level_ids: ids }); },
        hirerLevel: function (c, uid, body) { return post(c, '/hirers/' + id(uid) + '/level', body); },
        held: function (c, uid, type) { return post(c, '/hirers/' + id(uid) + '/held', { type: type }); },
        unheld: function (c, uid, type) { return post(c, '/hirers/' + id(uid) + '/unheld', { type: type }); },
        /* today's endpoints (courses-be.md "v1 endpoints the v2 screens keep using") */
        lessonOrder: function (order) { return v1post('lessons/organise', { order: order }); },
        itemAdd: function (body) { return v1post('lesson_items', body); },
        itemPut: function (body) { return v1put('lesson_items/' + id(body.id), body); },
        itemDel: function (iid) { return v1del('lesson_items/' + id(iid)); },
        itemOrder: function (order) { return v1post('lesson_items/organise', { order: order }); },
        bulletAdd: function (body) { return v1post('lesson_bullets', body); },
        bulletPut: function (body) { return v1put('lesson_bullets/' + id(body.id), body); },
        bulletDel: function (bid) { return v1del('lesson_bullets/' + id(bid)); },
        bulletOrder: function (order) { return v1post('lesson_bullets/organise', { order: order }); },
        temAdd: function (body) { return v1post('lesson_tem', body); },
        temPut: function (body) { return v1put('lesson_tem/' + id(body.id), body); },
        temDel: function (tid) { return v1del('lesson_tem/' + id(tid)); },
        temOrder: function (order) { return v1post('lesson_tem/organise', { order: order }); },
        fileUpload: function (fd) { return v1form('lesson_content_files', fd); },
        fileDel: function (fid) { return v1del('lesson_content_files/' + id(fid)); },
        fileOrder: function (order) { return v1post('lesson_content_files/organise', { order: order }); },
        fileGet: function (fid) { return v1get('lesson_content_files/file/' + id(fid)); },
        examAdd: function (body) { return v1post('exams', body); },
        examPut: function (body) { return v1put('exams/' + id(body.id), body); },
        examDel: function (eid) { return v1del('exams/' + id(eid)); },
        /* instruction prices and one-off fees: since 23 Nov 2026 the course's card is <ipr-course-prices> (js/v2/mc_prices), which
           reads and writes them through manage_club/v2/prices (McPrcData) */
        questionAdd: function (qid, body) { return v1post('questionnaires/' + id(qid) + '/questions', body); },
        questionPut: function (questionId, body) { return v1put('questionnaires/question/' + id(questionId), body); },
        questionDel: function (questionId) { return v1del('questionnaires/question/' + id(questionId)); },
        questionOptions: function (questionId, options) { return v1post('questionnaires/question/' + id(questionId) + '/options', { options: options }); },
        attempts: function (qid) { return v1get('questionnaires/' + id(qid) + '/attempts'); },
        matUpload: function (file, fields) {
            var fd = new FormData();
            fd.append('file', file);
            angular.forEach(fields || {}, function (v, k) { fd.append(k, v); });
            return v1form('course_materials', fd, 600000);
        },
        matGet: function (mid) { return v1get('course_materials/' + id(mid)); },
        matPut: function (mid, body) { return v1put('course_materials/' + id(mid), body); },
        matDel: function (mid) { return v1del('course_materials/' + id(mid)); },
        matAccess: function (mid) { return v1get('course_materials/' + id(mid) + '/access'); },
        matFile: function (mid) { return v1get('course_materials/file/' + id(mid)); },
        share: function (body) { return v1post('course_assignments', body); }
    };
}

/* ═════════════ McCrsKit — the mockup's words and helpers (course-world / ui / rules / students / hirers), on the API's shapes ═════════════ */
app.factory('McCrsKit', McCrsKit);
McCrsKit.$inject = ['McFmt', '$state', 'ToastService'];
function McCrsKit(McFmt, $state, ToastService) {
    /* a lesson's three ways of being flown (lessons.solo + lessons.flown) */
    var KINDS = { dual: ['Dual', 'fa-user-friends', 'With an instructor'], solo: ['Solo', 'fa-user', 'The student flies alone'], ground: ['Ground school', 'fa-chalkboard', 'In the classroom, no flight'] };
    var CATS = ['Technique', 'Understands the principles', 'Recognises'];
    /* how an instruction price is charged (club_instructor_charges.charge_type) */
    var BY = [['brakes', 'an hour, brakes off to on'], ['brakes_rounded', 'an hour, brakes off to on, in 5-minute steps'], ['plane', 'an hour of aircraft time'], ['session', 'a session']];
    var TAGK = [['night', 'Night hours'], ['instrument', 'Instrument hours'], ['nav', 'Navigation hours'], ['', 'Its own total only']];
    /* a requirement belongs to ONE course, at one of three moments */
    var WHEN = {
        start: ['Before starting', 'fa-door-open', 'What a student needs to be enrolled', 'Looked at when a student is enrolled. Anything missing is flagged, not stopped: the instructor deals with it'],
        solo: ['Before the first solo', 'fa-user', 'What must be in place before the student flies alone', 'Looked at when the student is booked out solo'],
        finish: ['Before finishing', 'fa-flag-checkered', 'What a student needs to be marked as finished', 'Looked at when a student is marked as finished. Anything missing is flagged, not stopped: the instructor deals with it']
    };
    /* what a requirement is linked to: [label, icon, how it is ticked, ticks itself?] */
    var CHK = {
        signoff: ['Instructor sign-off', 'fa-signature', 'You name it; an instructor ticks it for each student', 0],
        age: ['Minimum age', 'fa-birthday-cake', 'Ticks itself from the date of birth, on the day', 1],
        medical: ['Medical', 'fa-heartbeat', 'Ticks itself from the pilot’s medical: in date, and of a class you accept', 1],
        licence: ['Licence or rating', 'fa-id-card', 'Ticks itself from the licences the club has checked', 1],
        exam: ['Written exam', 'fa-file-signature', 'Ticks itself when a pass is entered on the student', 1],
        questionnaire: ['Questionnaire', 'fa-clipboard-list', 'Ticks itself from the student’s latest attempt', 1],
        hours: ['Flying hours', 'fa-hourglass-half', 'Ticks itself from the student’s logbook', 1],
        lessons: ['Lessons signed off', 'fa-list-ol', 'Ticks itself when every lesson of the course is signed off', 1],
        /* 28 Nov 2026 (package solo, CONTRACT §0.5): a skill test, met by the examiner's Pass (course-skilltest.js) */
        skill_test: ['Skill test', 'fa-clipboard-check', 'Met only by a Pass, or by passing the sections still to pass after a partial pass. The examiner or an admin records the result: it never ticks itself', 0]
    };
    var CHK_ORDER = ['signoff', 'age', 'medical', 'licence', 'exam', 'questionnaire', 'hours', 'lessons', 'skill_test'];
    /* the API's hours_of keys */
    var HRS = [['total', 'total time'], ['pic', 'as pilot in command (P1)'], ['course', 'on this course'], ['dual', 'dual'], ['solo', 'solo'], ['night', 'at night'], ['instrument', 'by sole reference to instruments']];
    var LICS = ['PPL(A)', 'LAPL(A)', 'PPL(A) or LAPL(A)', 'CPL(A)', 'Night rating', 'IR(R)', 'FI certificate'];
    var RATS = [['', 'No rating needed'], ['SEP (land)', 'A valid SEP (land) rating'], ['MEP (land)', 'A valid MEP (land) rating'], ['Night', 'A night rating'], ['IR(R)', 'A valid IR(R)']];
    /* 28 Nov 2026 (package solo; course-presolo.js POLICY_NEW): the club's choice is about a LICENSED pilot's own checks; a student's
       solo is the same whatever it says (owner, 24 Nov). "An admin can go ahead for them." without "with a reason": the book-out
       asks none (CONTRACT §11) */
    var POLICY = [['allow', 'Don’t check', 'fa-door-open', 'A licensed pilot’s book-out goes through whatever is out of date. The checks are there for the office to look at.'],
        ['warn', 'Warn', 'fa-exclamation-triangle', 'The book-out goes through, and shows what is out of date.'],
        ['force', 'Stop the book-out', 'fa-hand-paper', 'A pilot with something out of date can’t be booked out. An admin can go ahead for them.']];
    var G_ICONS = ['fa-minus', 'fa-chalkboard-teacher', 'fa-star-half-alt', 'fa-star', 'fa-lightbulb', 'fa-redo', 'fa-thumbs-up', 'fa-check'];
    var G_COLS = ['#94a3b8', '#900C3F', '#FF5733', '#4CBB17', '#6366f1', '#d97706', '#0284c7', '#16a34a'];
    var LV_COLS = ['#16a34a', '#84cc16', '#eab308', '#f97316', '#dc2626', '#0ea5e9', '#6366f1', '#64748b'];
    /* a solo hirer's standing (the API's standing.k) */
    var HST = { ok: ['good', 'Current', 'fa-check'], soon: ['warn', 'Check due soon', 'fa-clock'], over: ['bad', 'Check overdue', 'fa-exclamation-circle'],
        rusty: ['warn', 'Check flight needed', 'fa-history'], none: ['bad', 'No check on file', 'fa-exclamation-circle'] };
    /* an enrolment's status */
    var STU = { on: ['info', 'On the course', 'fa-user-graduate'], finished: ['good', 'Finished', 'fa-flag-checkered'], left: ['', 'Left', 'fa-sign-out-alt'] };
    var VIA = { booking: 'with their first booking', manager: 'by', instructor: 'by their instructor,', self: 'by themselves' };
    /* "Who can do what here" (courses.html WHO_C) */
    var WHO = [
        ['manager', '<b>Everything here</b>: courses and their order, lessons, what is graded, the brief, writing and deleting questionnaires and reading, pilot checks, grades and prices.'],
        ['superadmin', 'The same as admins, for their own club.'],
        ['accounts', '<b>Refund an enrolment fee</b> from the student’s row, as an admin or super admin can, once the instructor and management have agreed it. Nothing else here.', 'part'],
        ['instructor', 'Can’t open these pages. From the Instructor Dashboard they <b>enrol their own student</b> on a course, assign a questionnaire or reading, mark and check the answers, and see in the brief what the student has done.', 'part'],
        ['staff', '<b>The course library</b> that clubs copy from, and any club’s courses when helping.'],
        ['member', 'Read the syllabus of the courses they are enrolled on, in Training. Nothing here.', 'no']
    ];
    var PILL_SOLO = ['solo', 'Solo', 'fa-user'], PILL_GROUND = ['', 'Ground school', 'fa-chalkboard'];
    var k = {
        KINDS: KINDS, CATS: CATS, BY: BY, TAGK: TAGK, WHEN: WHEN, CHK: CHK, CHK_ORDER: CHK_ORDER, HRS: HRS, LICS: LICS, RATS: RATS, POLICY: POLICY,
        G_ICONS: G_ICONS, G_COLS: G_COLS, LV_COLS: LV_COLS, HST: HST, STU: STU, VIA: VIA, WHO: WHO,
        hm: hm, dur: dur, mins: mins, kindPill: kindPill, gaps: gaps, briefCount: briefCount, itState: itState, refIcon: refIcon, plural: McFmt.plural,
        date: McFmt.date, day: McFmt.day, money: McFmt.money, lower1: lower1, cap1: cap1, phasesOf: phasesOf, err: err, failed: failed,
        whoRows: whoRows, hubTabs: hubTabs, memo: memo, sizeOf: sizeOf, kindLabel: kindLabel, byWord: byWord, tagWord: tagWord, pickList: pickList, b64Url: b64Url
    };
    return k;

    /* a list a template repeats or watches must keep its identity while its content is the same (ng-repeat's watch sees a new
       array of new rows as a change on every digest): var M = K.memo(); vm.tabs = function () { return M('tabs', [...]); } */
    function memo() {
        var last = {};
        return function (key, v) { if (last.hasOwnProperty(key) && angular.equals(last[key], v)) { return last[key]; } last[key] = v; return v; };
    }
    /* minutes as h:mm */
    function hm(m) { m = Math.round(+m || 0); return Math.floor(m / 60) + ':' + McFmt.p2(m % 60); }
    function mins(l) { var p = (l && l.planned) || {}; return (+p.dual || 0) + (+p.solo || 0); }
    /* planned time is optional: '' when none is set (owner, 15 Nov: students learn at different rates) */
    function dur(l) {
        var p = (l && l.planned) || {}, d = +p.dual ? hm(p.dual) : '', s = +p.solo ? hm(p.solo) : '';
        return l && l.kind === 'solo' ? [d ? 'Dual ' + d : '', s ? 'Solo ' + s : ''].filter(Boolean).join(' · ') : d;
    }
    /* the same array every time (a watched expression must not hand back a new one each digest) */
    function kindPill(l) { return l && l.kind === 'solo' ? PILL_SOLO : l && l.kind === 'ground' ? PILL_GROUND : null; }
    function gaps(l) { return (l && l.gaps) || []; }
    /* the brief is one or the other (owner, 15 Nov): written here, or an uploaded document; with no mode stored yet it is the
       one that has something (only files → the document), as the lesson read's mode_shown says */
    function briefCount(l) {
        var b = (l && l.brief) || {}, w = (+b.points || 0) + (+b.tem || 0), f = +b.files || 0;
        var mode = b.mode_shown || b.mode || (f && !w ? 'document' : 'written');
        return mode === 'document' ? f : w;
    }
    /* one thing attached before / after: [tone, words, icon] (mockup itState) */
    function itState(r) {
        if (!r) { return ['', '', '']; }
        if (r.kind === 'q') { return r.published ? ['good', 'Published', 'fa-eye'] : ['warn', 'Draft', 'fa-eye-slash']; }
        return r.state === 'failed' ? ['bad', 'Couldn’t be prepared', 'fa-exclamation-circle'] : r.state === 'processing' ? ['info', 'Being prepared', 'fa-spinner']
            : r.published ? ['good', 'Published', 'fa-eye'] : ['warn', 'Draft', 'fa-eye-slash'];
    }
    function refIcon(r) { return r.kind === 'q' ? 'fa-clipboard-list' : r.type === 'video' ? 'fa-film' : 'fa-file-pdf'; }
    function lower1(s) { s = String(s || ''); return s.charAt(0).toLowerCase() + s.slice(1); }
    function cap1(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); }
    /* lessons grouped by phase, in lesson order: [{ name, lessons: [[lesson, index]] }] (a new block where the name changes) */
    function phasesOf(lessons) {
        var out = [], last = null;
        (lessons || []).forEach(function (l, i) {
            if (!out.length || l.phase !== last) { out.push({ name: l.phase || '', ls: [] }); last = l.phase; }
            out[out.length - 1].ls.push([l, i]);
        });
        return out;
    }
    /* the refusal's words, for a page that says it itself (the write guard's own toast stays quiet) */
    function err(d, fallback) { return (d && (d.message || (typeof d.error === 'string' && d.error.length > 20 ? d.error : ''))) || fallback || 'That did not work. Try again.'; }
    /* a write that failed: say it in a toast and keep the guard's generic one quiet */
    function failed(d, title) { ToastService.handledInline(); ToastService.error(title || 'Not saved', err(d)); }
    function whoRows(over) {
        return WHO.map(function (r) { return over && over[r[0]] ? over[r[0]] : r; }).filter(function (r) { return r; });
    }
    function hubTabs() { return [['courses', 'fa-graduation-cap', 'Courses'], ['prices', 'fa-pound-sign', 'Prices'], ['pilot_checks', 'fa-user-shield', 'Pilot checks'], ['solo_hirers', 'fa-key', 'Solo hirers'], ['grades', 'fa-star-half-alt', 'Grades']]; }
    function sizeOf(b) {
        b = +b || 0;
        if (!b) { return ''; }
        if (b < 1024) { return b + ' B'; }
        if (b < 1048576) { return Math.round(b / 1024) + ' KB'; }
        return (b / 1048576).toFixed(1) + ' MB';
    }
    function kindLabel(k) { return (KINDS[k] || KINDS.dual)[0]; }
    function byWord(v) { var x = BY.filter(function (b) { return b[0] === v; })[0]; return x ? x[1] : (v || ''); }
    function tagWord(v) { var x = TAGK.filter(function (b) { return b[0] === (v || ''); })[0]; return x ? x[1] : ''; }
    /* [[v, t, s?]] → the picker's rows (values as text: the picker compares text) */
    function pickList(arr) { return (arr || []).map(function (x) { return angular.isArray(x) ? { v: String(x[0]), t: x[1], s: x[2] || '' } : x; }); }
    /* a base64 file from the API → an object URL (an <iframe> won't show a data: PDF everywhere) */
    function b64Url(b64, mime) {
        try {
            var bin = atob(String(b64 || '')), n = bin.length, u = new Uint8Array(n);
            for (var i = 0; i < n; i++) { u[i] = bin.charCodeAt(i); }
            return URL.createObjectURL(new Blob([u], { type: mime || 'application/octet-stream' }));
        } catch (e) { return null; }
    }
}

/* ═════════════ crs-sort — drag a row by its handle (mouse or finger), as on the Aircraft and Instructors pages ═════════════
   <div crs-sort="vm.moved(from, to)"> … <div class="crs-sortrow"> … <button class="crs-grip"> …
   from / to = positions among the element's .crs-sortrow rows. The row follows the pointer, the rows in between slide to make
   room; letting go drops it there; Esc puts it back. */
app.directive('crsSort', crsSortDirective);
crsSortDirective.$inject = ['$document', '$parse'];
function crsSortDirective($document, $parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var doc = $document[0], drag = null, fn = $parse(attrs.crsSort);
            function rowsOf() {
                return Array.prototype.slice.call(element[0].querySelectorAll('.crs-sortrow')).filter(function (r) {
                    var p = r.parentNode; while (p && p !== element[0]) { if (p.hasAttribute && p.hasAttribute('crs-sort')) { return false; } p = p.parentNode; } return true;
                });
            }
            function down(ev) {
                var grip = ev.target && ev.target.closest ? ev.target.closest('.crs-grip') : null;
                if (!grip || grip.classList.contains('crs-grip--none') || !element[0].contains(grip) || (ev.button != null && ev.button > 0)) { return; }
                var row = grip.closest('.crs-sortrow'), rows = rowsOf(), from = rows.indexOf(row);
                if (from < 0) { return; }
                ev.preventDefault();
                drag = { row: row, rows: rows, from: from, to: from, y0: ev.clientY, h: row.getBoundingClientRect().height,
                    mids: rows.map(function (r) { var b = r.getBoundingClientRect(); return b.top + b.height / 2; }) };
                row.classList.add('crs-drag');
                doc.body.classList.add('crs-dragging');
                try { grip.setPointerCapture(ev.pointerId); } catch (e) { /* not every browser */ }
            }
            function move(ev) {
                if (!drag) { return; }
                var d = drag, dy = ev.clientY - d.y0, y = d.mids[d.from] + dy, to = d.from;
                d.rows.forEach(function (r, i) { if (i < d.from && y < d.mids[i]) { to = Math.min(to, i); } if (i > d.from && y > d.mids[i]) { to = Math.max(to, i); } });
                d.to = to;
                d.row.style.transform = 'translateY(' + dy + 'px)';
                d.rows.forEach(function (r, i) {
                    if (r === d.row) { return; }
                    var s = (to < d.from && i >= to && i < d.from) ? d.h : (to > d.from && i <= to && i > d.from) ? -d.h : 0;
                    r.style.transform = s ? 'translateY(' + s + 'px)' : '';
                });
            }
            function end(cancel) {
                if (!drag) { return; }
                var d = drag;
                drag = null;
                doc.body.classList.remove('crs-dragging');
                d.rows.forEach(function (r) { r.style.transform = ''; r.classList.remove('crs-drag'); });
                if (cancel || d.to === d.from) { return; }
                scope.$apply(function () { fn(scope, { from: d.from, to: d.to }); });
            }
            function up() { end(false); }
            function cancel() { end(true); }
            function key(ev) { if ((ev.key === 'Escape' || ev.keyCode === 27) && drag) { ev.stopPropagation(); end(true); } }
            element[0].addEventListener('pointerdown', down);
            doc.addEventListener('pointermove', move);
            doc.addEventListener('pointerup', up);
            doc.addEventListener('pointercancel', cancel);
            doc.addEventListener('keydown', key, true);
            scope.$on('$destroy', function () {
                element[0].removeEventListener('pointerdown', down);
                doc.removeEventListener('pointermove', move);
                doc.removeEventListener('pointerup', up);
                doc.removeEventListener('pointercancel', cancel);
                doc.removeEventListener('keydown', key, true);
                doc.body.classList.remove('crs-dragging');
            });
        }
    };
}

/* ═════════════ crs-tabs-in-view — a tab row that scrolls sideways (phones) keeps the chosen tab in view ═════════════
   <div class="ta-tabs" crs-tabs-in-view="vm.tab">: centres the .ta-tab--on in the row on arrival, whenever the watched value (or
   the row's words: counts, tabs shown for the role) changes, and on resize — as the mockup does on every render (course-ui.js,
   "keeps the chosen one in view, as the app does on a phone"). js/v2/training's trnTabsInView runs on link / resize only, so a
   tab chosen later (Needs you "Open", "Students →", "Sort it out") was left off screen. Nothing happens while the row fits. */
app.directive('crsTabsInView', crsTabsInViewDirective);
crsTabsInViewDirective.$inject = ['$timeout', '$window'];
function crsTabsInViewDirective($timeout, $window) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var row = element[0], t = null;
            function centre() {
                t = null;
                var on = row.querySelector('.ta-tab--on');
                if (!on || row.scrollWidth <= row.clientWidth + 1) { return; }
                var er = on.getBoundingClientRect(), pr = row.getBoundingClientRect();
                var to = Math.max(0, row.scrollLeft + (er.left - pr.left) - (row.clientWidth - er.width) / 2);
                if (Math.abs(row.scrollLeft - to) > 1) { row.scrollLeft = to; }
            }
            function later() { if (t) { $timeout.cancel(t); } t = $timeout(centre, 60, false); }
            scope.$watch(function () { return String(scope.$eval(attrs.crsTabsInView)) + '|' + row.textContent.length; }, later);
            angular.element($window).on('resize', later);
            scope.$on('$destroy', function () { angular.element($window).off('resize', later); if (t) { $timeout.cancel(t); } });
        }
    };
}

/* ═════════════ crs-file / crs-drop — a file input's choice, a file dropped on a "drop it here" box ═════════════
   <input type="file" crs-file="vm.pick(files)"> · <button class="ta-drop" crs-drop="vm.pick(files)"> (dragging over it adds ta-drop--over) */
app.directive('crsFile', crsFileDirective);
crsFileDirective.$inject = ['$parse'];
function crsFileDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.crsFile);
            function change() { var files = element[0].files; scope.$apply(function () { fn(scope, { files: files }); }); }
            element.on('change', change);
            scope.$on('$destroy', function () { element.off('change', change); });
        }
    };
}
app.directive('crsDrop', crsDropDirective);
crsDropDirective.$inject = ['$parse'];
function crsDropDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.crsDrop), el = element[0];
            function over(e) { e.preventDefault(); el.classList.add('ta-drop--over'); }
            function out() { el.classList.remove('ta-drop--over'); }
            function drop(e) {
                e.preventDefault(); out();
                var files = e.dataTransfer && e.dataTransfer.files;
                if (files && files.length) { scope.$apply(function () { fn(scope, { files: files }); }); }
            }
            el.addEventListener('dragover', over); el.addEventListener('dragleave', out); el.addEventListener('drop', drop);
            scope.$on('$destroy', function () { el.removeEventListener('dragover', over); el.removeEventListener('dragleave', out); el.removeEventListener('drop', drop); });
        }
    };
}

/* ═════════════ <crs-elist> — THE editable list (course-ui.js elist): objectives, brief points, threats, exams, flight tags,
   prices, fees, levels. Click a row to change it, add at the foot, drag the handle (or the arrows), delete asks in place.
   Each change saves at once through the page's own functions:
     <crs-elist rows="vm.rows" opts="vm.someList">
     opts = { key, noun, add, empty (html), cols, blank (object | function), fixed, sortable, readonly, cls(row),
              gone(row) → what deleting it means, keep(row) → why it can't be deleted ('' when it can),
              save(draft, row|null, index) → promise of { ok, field?, message? }, del(row, index) → promise of { ok },
              move(from, to) → promise of { ok } (the directive moves the row first and puts it back when it fails) }
     col  = { k, label, w, type: text | pick | money | pct | check | swatch | level, list (pick: <mc-pick> rows), noun, icon, none,
              free (pick: a new word allowed), on (check: its words), ph, req, read(row) → text, editOnly, wide, lock, swatches }
   ═════════════ */
app.directive('crsElist', crsElistDirective);
crsElistDirective.$inject = ['McFmt', '$q'];
function crsElistDirective(McFmt, $q) {
    return {
        restrict: 'E',
        scope: { rows: '=', o: '=opts' },
        templateUrl: 'views/v2/mc_courses/_elist.html',
        link: function (scope) {
            var st = scope.st = { ed: null, ask: null, busy: false };
            scope.shown = function () { return ((scope.o && scope.o.cols) || []).filter(function (c) { return !c.editOnly; }); };
            scope.fields = function () { return ((scope.o && scope.o.cols) || []).filter(function (c) { return !c.lock; }); };
            scope.grid = function () { return scope.shown().map(function (c) { return c.w || '1fr'; }).join(' '); };
            scope.n = function () { return (scope.rows || []).length; };
            scope.canMove = function () { return !!(scope.o && scope.o.sortable && !scope.o.fixed && !scope.o.readonly && scope.n() > 1 && !st.ed); };
            scope.kept = function (r) { return scope.o && scope.o.keep ? scope.o.keep(r) : ''; };
            scope.gone = function (r) { return scope.o && scope.o.gone ? scope.o.gone(r) : ''; };
            scope.rowCls = function (r) { return scope.o && scope.o.cls ? scope.o.cls(r) : ''; };
            scope.pickWord = function (c, v) {
                var x = (c.list || []).filter(function (y) { return String(y.v) === String(v == null ? '' : v); })[0];
                return x ? x.t : (v == null ? '' : String(v));
            };
            /* a cell's words (text cells); '' = the quiet "none" */
            scope.cell = function (c, r) {
                if (c.read) { return c.read(r); }
                var v = r[c.k];
                if (c.type === 'money') { return v === null || v === '' || v === undefined ? '' : McFmt.money(v); }
                if (c.type === 'pct') { return +v ? v + '%' : ''; }
                if (c.type === 'pick') { return scope.pickWord(c, v); }
                return v == null ? '' : String(v);
            };
            function blank() { var b = scope.o.blank; return angular.copy(angular.isFunction(b) ? b() : (b || {})); }
            function draftOf(r) {
                var d = angular.copy(r);
                (scope.o.cols || []).forEach(function (c) {
                    if (c.type === 'pick' && d[c.k] != null) { d[c.k] = String(d[c.k]); }
                    if ((c.type === 'money' || c.type === 'pct') && d[c.k] != null) {
                        var n = parseFloat(d[c.k]);   /* money opens as pounds and pence ("42.50", not "42.5") */
                        d[c.k] = c.type === 'money' && d[c.k] !== '' && !isNaN(n) ? n.toFixed(2) : String(d[c.k]);
                    }
                    if (c.type === 'check') { d[c.k] = d[c.k] ? 1 : 0; }
                });
                return d;
            }
            scope.edit = function (i) {
                if (scope.o.readonly || st.busy) { return; }
                st.ask = null;
                st.ed = { i: i, d: draftOf(scope.rows[i]), err: null, msg: '' };
            };
            scope.add = function () { if (scope.o.readonly || st.busy) { return; } st.ask = null; st.ed = { i: -1, d: draftOf(blank()), err: null, msg: '' }; };
            scope.cancel = function () { st.ed = null; };
            scope.sw = function (c, col) { st.ed.d[c.k] = col; };
            scope.save = function () {
                var ed = st.ed, cols = scope.o.cols || [];
                if (!ed || st.busy) { return; }
                var miss = cols.filter(function (c) { return c.req && !String(ed.d[c.k] == null ? '' : ed.d[c.k]).trim(); })[0];
                if (miss) { ed.err = miss.k; ed.msg = ''; return; }
                var d = angular.copy(ed.d);
                cols.forEach(function (c) {
                    if (c.type === 'money' || c.type === 'pct') { var x = parseFloat(String(d[c.k] == null ? '' : d[c.k]).replace(',', '.')); d[c.k] = isNaN(x) ? null : x; }
                });
                st.busy = true;
                $q.when(scope.o.save(d, ed.i < 0 ? null : scope.rows[ed.i], ed.i)).then(function (r) {
                    st.busy = false;
                    if (r && r.ok) { st.ed = null; return; }
                    ed.err = (r && r.field) || '_';
                    ed.msg = (r && r.message) || 'Not saved. Try again.';
                }, function () { st.busy = false; ed.err = '_'; ed.msg = 'Not saved. Try again.'; });
            };
            scope.del = function (i) {
                if (st.ask !== i) { st.ask = i; st.ed = null; return; }
                st.busy = true;
                $q.when(scope.o.del(scope.rows[i], i)).then(function () { st.busy = false; st.ask = null; }, function () { st.busy = false; });
            };
            scope.keepIt = function () { st.ask = null; };
            /* the arrows (in the row being changed) and the handle: the row moves at once, back again if the save fails */
            scope.move = function (from, to) {
                var L = scope.rows;
                if (!L || to < 0 || to >= L.length || from === to || !scope.o.move) { return; }
                var x = L.splice(from, 1)[0];
                L.splice(to, 0, x);
                if (st.ed && st.ed.i === from) { st.ed.i = to; }
                $q.when(scope.o.move(from, to)).then(function (r) {
                    if (r && r.ok === false) { var y = L.splice(to, 1)[0]; L.splice(from, 0, y); if (st.ed && st.ed.i === to) { st.ed.i = from; } }
                });
            };
            scope.$watch('rows', function () { if (st.ed && st.ed.i >= scope.n()) { st.ed = null; } st.ask = null; });
        }
    };
}

/* ═════════════ the hub: Courses · Pilot checks · Solo hirers · Grades (one URL, ?tab) ═════════════
   Each tab is its own page (its own controller as vm, its own page bar with these tabs); the hub only knows which one shows. */
app.controller('McCrsHubController', McCrsHubController);
McCrsHubController.$inject = ['$state', '$stateParams', 'McClub', 'McRoles', 'McCrsKit'];
function McCrsHubController($state, $stateParams, McClub, McRoles, McCrsKit) {
    var hub = this, TABS = ['courses', 'pilot_checks', 'solo_hirers', 'grades'];
    if ($stateParams.tab === 'library') { $state.go('dashboard.v2.mc_course_add', {}, { location: 'replace' }); return; }
    /* "Prices" (23 Nov 2026) is the hub's second tab and a page of its own: Instruction prices (js/v2/mc_prices), which Ops
       staff and instructors read too, so it has its own state and guard */
    if ($stateParams.tab === 'prices') { $state.go('dashboard.v2.mc_prices', {}, { location: 'replace' }); return; }
    hub.club = McClub.id('admin') || McClub.id('accounting');
    hub.tabs = McCrsKit.hubTabs();
    hub.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'courses';
    hub.view = $stateParams.view || '';
    /* Accounting staff (to refund a fee) open the course list only: the other three are the Admin area's */
    hub.admin = function () { return McRoles.can('admin', hub.club); };
    hub.shown = function () { return hub.tabs.filter(function (t) { return t[0] === 'courses' || t[0] === 'prices' || hub.admin(); }); };
    McRoles.load(hub.club).then(function () { if (!hub.admin() && hub.tab !== 'courses') { hub.go('courses'); } });
    hub.go = function (t, view) {
        if (t === 'prices') { $state.go('dashboard.v2.mc_prices'); return; }
        if (TABS.indexOf(t) < 0) { return; }
        hub.tab = t;
        hub.view = view || '';
        $state.go('.', { tab: t === 'courses' ? null : t, view: hub.view || null }, { notify: false, location: 'replace' });
    };
    hub.setView = function (v) { hub.view = v; $state.go('.', { view: v && v !== 'hirers' ? v : null }, { notify: false, location: 'replace' }); };
}

/* ═════════════ COURSES — the list (courses.html vList) ═════════════ */
app.controller('McCrsListController', McCrsListController);
McCrsListController.$inject = ['$scope', '$state', '$window', 'McCrsData', 'McCrsKit', 'McClub', 'McRoles', 'McFmt', 'ToastService'];
function McCrsListController($scope, $state, $window, McCrsData, McCrsKit, McClub, McRoles, McFmt, ToastService) {
    var vm = this, K = McCrsKit, hub = $scope.hub;
    vm.K = K;
    vm.club = hub ? hub.club : McClub.id('admin');
    vm.who = K.whoRows();
    vm.loading = true; vm.err = null; vm.d = null; vm.reorder = false; vm.moved = false; vm.busy = false;
    vm.title = McClub.title(vm.club);
    vm.load = load;
    load();

    function load() {
        vm.loading = true; vm.err = null;
        McCrsData.courses(vm.club).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = d || {}; return; }
            vm.d = d;
            vm.can = d.can || {};
            if (d.club && d.club.title) { vm.title = d.club.title; }
            vm.list = (d.courses || []).slice();
            vm.needs = (d.needs || []).map(function (x) { return { tone: x.tone, icon: x.icon, t: x.text, s: x.sub || '', go: 'Open', state: x.page_state, params: x.params }; });
            vm.needs.sort(function (a, b) { return (a.tone === 'bad' ? 0 : 1) - (b.tone === 'bad' ? 0 : 1); });
            /* "Change the order" on a course arrives here in Reorder */
            try { if ($window.sessionStorage.getItem('crs_reorder')) { $window.sessionStorage.removeItem('crs_reorder'); if (vm.can.manage && vm.list.length > 1) { vm.reorder = true; } } } catch (e) { /* private window */ }
        });
    }
    vm.nOn = function () { return (vm.list || []).filter(function (c) { return c.offered; }).length; };
    vm.sub = function () {
        if (!vm.d) { return ''; }
        return vm.list.length ? K.plural(vm.nOn(), 'course') + ' at ' + vm.title + ', in the order members and instructors see them' : 'What ' + vm.title + ' teaches';
    };
    /* the "No longer offered" heading goes over the first course that is not offered */
    vm.firstOff = function (c, i) { return !c.offered && !vm.list.slice(0, i).some(function (z) { return !z.offered; }); };
    vm.open = function (c) { if (vm.reorder) { return; } $state.go('dashboard.v2.mc_course', { course_id: c.id }); };
    vm.lessonsWord = function (c) { return c.lessons ? K.plural(c.lessons, 'lesson') : 'No lessons'; };
    vm.lessonsSub = function (c) { return !c.offered ? 'Since ' + McFmt.date(c.off_since) : c.lessons ? K.plural(c.objectives, 'objective') : 'Not started'; };
    vm.onSub = function (c) { return c.loose ? c.loose + ' with a record, not enrolled' : c.bookings_ahead ? K.plural(c.bookings_ahead, 'booking') + ' ahead' : 'No bookings ahead'; };
    vm.sub2 = function (c) { return c.title !== c.short ? c.title : (c.first_line || ''); };
    /* Reorder → drag or arrows → Done saves the order (course_order: every listed course once) */
    vm.toggleReorder = function () {
        if (vm.reorder && vm.moved) { save(); return; }
        vm.reorder = !vm.reorder; vm.moved = false;
    };
    vm.moveTo = function (from, to) {
        var L = vm.list;
        if (to < 0 || to >= L.length || from === to) { return; }
        L.splice(to, 0, L.splice(from, 1)[0]);
        vm.moved = true;
    };
    function save() {
        vm.busy = true;
        McCrsData.courseOrder(vm.club, vm.list.map(function (c) { return c.id; })).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'The order was not saved'); load(); return; }
            ToastService.success('Order saved', 'Every course list follows it.');
            vm.reorder = false; vm.moved = false;
            load();
        });
    }
    vm.add = function () { $state.go('dashboard.v2.mc_course_add'); };
}

/* ═════════════ ADD A COURSE — the ToAviate library, or a blank course (courses.html vAdd + libDlg) ═════════════ */
app.controller('McCrsAddController', McCrsAddController);
McCrsAddController.$inject = ['$scope', '$state', '$document', 'McCrsData', 'McCrsKit', 'McCrsPs', 'McClub', 'ToastService'];
function McCrsAddController($scope, $state, $document, McCrsData, McCrsKit, McCrsPs, McClub, ToastService) {
    var vm = this, K = McCrsKit;
    vm.K = K;
    vm.club = McClub.id('admin');
    vm.title = McClub.title(vm.club);
    vm.nb = { title: '', short: '', err: false };
    vm.loading = true; vm.lib = []; vm.dlg = null; vm.busy = false;
    McCrsData.library(vm.club).then(function (d) {
        vm.loading = false;
        if (!d || d.success === false) { vm.libErr = K.err(d, 'The course library could not be read.'); return; }
        vm.lib = d.library || [];
        vm.staff = !!(d.can && d.can.staff) || McClub.staff();
    });
    /* "Before the first solo, it brings" (28 Nov 2026, package solo): a template's rows, in the mockup's words */
    vm.psIc = function (k) { return (McCrsPs.KIND[k] || McCrsPs.KIND.signoff)[1]; };
    vm.psBrings = function (x) {
        if (x.kind === 'medical' && x.classes && x.classes.length) { var c = x.classes; return c.length < 2 ? c[0] : c.slice(0, -1).join(', ') + ' or ' + c[c.length - 1]; }
        if (x.kind === 'exam' && x.exam) { return 'with the ' + x.exam.title + ' exam itself' + (x.exam.pass_mark != null ? ' (pass mark ' + x.exam.pass_mark + '%)' : '') + ', so it can be met'; }
        return x.detail || '';
    };
    var M = K.memo();
    vm.counts = function (L) {
        return M('counts', [[L.lessons, 'lessons, in their phases, with the solo lessons marked'], [L.objectives, 'objectives to grade'], [L.tem, 'threats and errors, and every brief point'],
            [L.files, 'files in the briefs'], [L.exams, 'written exams'], [L.questionnaires, 'questionnaires · ' + (L.questions || 0) + ' questions'], [L.materials, 'reading and videos'],
            [L.requirements, 'requirements of its own'], [L.tags, 'flight tags']].filter(function (r) { return +r[0]; }));
    };
    vm.see = function (L) { vm.dlg = { L: L }; };
    vm.closeDlg = function () { if (!vm.busy) { vm.dlg = null; } };
    vm.copy = function () {
        var L = vm.dlg && vm.dlg.L;
        if (!L || vm.busy) { return; }
        vm.busy = true;
        McCrsData.libCopy(vm.club, L.id, !!L.copied).then(function (d) {
            vm.busy = false;
            if (d && d.error === 'ALREADY_COPIED') { L.copied = L.copied || { on: '' }; vm.dlg.again = true; ToastService.handledInline(); return; }
            if (!d || d.success === false) { K.failed(d, d && d.error === 'COPY_BUSY' ? 'A copy is already running' : 'Not copied'); return; }
            vm.dlg = null;
            ToastService.success(d.message || 'Copied', '');
            $state.go('dashboard.v2.mc_course', { course_id: d.course_id });
        });
    };
    vm.create = function () {
        if (vm.busy) { return; }
        if (!String(vm.nb.title || '').trim()) { vm.nb.err = true; return; }
        vm.busy = true;
        McCrsData.createCourse(vm.club, { title: vm.nb.title.trim(), short_title: String(vm.nb.short || '').trim() }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { if (d && d.field === 'title') { vm.nb.err = true; ToastService.handledInline(); return; } K.failed(d, 'The course was not created'); return; }
            ToastService.success(d.message || 'Created. Add its lessons.', '');
            $state.go('dashboard.v2.mc_course', { course_id: d.course_id, tab: 'lessons' });
        });
    };
    function onKey(e) { if ((e.key === 'Escape' || e.keyCode === 27) && vm.dlg) { $scope.$evalAsync(vm.closeDlg); } }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $document[0].removeEventListener('keydown', onKey); });
}

/* ═════════════ the two old addresses that only lead somewhere: a course's / lesson's content manager, a reading's access report ═════════════ */
app.controller('McCrsRouteController', McCrsRouteController);
McCrsRouteController.$inject = ['$state', '$stateParams', 'McCrsData', 'McCrsKit', 'McClub'];
function McCrsRouteController($state, $stateParams, McCrsData, McCrsKit, McClub) {
    var vm = this, club = McClub.id('admin'), kind = $state.current.data.crsRoute;
    vm.err = null;
    function toCourse(cid, open) { $state.go('dashboard.v2.mc_course', { course_id: cid, tab: 'before', open: open || null }, { location: 'replace' }); }
    function toLesson(lid, open) {
        McCrsData.lesson(club, lid).then(function (d) {
            if (!d || d.success === false || !d.lesson) { vm.err = McCrsKit.err(d, 'That lesson was not found.'); return; }
            $state.go('dashboard.v2.mc_lesson', { course_id: d.lesson.course_id, lesson_id: d.lesson.id, tab: 'around', open: open || null }, { location: 'replace' });
        });
    }
    if (kind === 'content') {
        if ($stateParams.attach_type === 'lesson') { toLesson($stateParams.attach_id); } else { toCourse($stateParams.attach_id); }
        return;
    }
    McCrsData.matGet($stateParams.material_id).then(function (d) {
        var m = d && (d.item || d.material || d);
        if (!d || d.success === false || !m || !m.attach_type) { vm.err = McCrsKit.err(d, 'That reading was not found.'); return; }
        if (m.attach_type === 'lesson') { toLesson(m.attach_id, 'acc:' + $stateParams.material_id); } else { toCourse(m.attach_id, 'acc:' + $stateParams.material_id); }
    });
    vm.back = function () { $state.go('dashboard.v2.mc_courses'); };
}
