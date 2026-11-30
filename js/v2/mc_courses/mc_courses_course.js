/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 › Courses › ONE COURSE (package `courses`, 20 Nov 2026) — courses.html vCourse + course-lessons.js tLessons +
   course-content.js tBefore / slot + course-rules.js tReq / tPrices + course-students.js tStudents, and their dialogs.
   Six tabs: Overview · Lessons · Before and after · Requirements · Students · Teaching and prices (?tab).
   McCrsSlots — a "Before" / "After" card (questionnaires and reading) and its dialogs, shared with the lesson page.
   Contract: courses-be.md. Views: views/v2/mc_courses/course.html + _c_*.html, _slot.html, _slot_dialogs.html.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ McCrsSlots — what a student reads and answers before and after a course or a lesson ═════════════
   McCrsSlots.mount(vm, $scope, { club, courseId(), reload() }) gives the page:
     vm.slot(attachType, attachId, timing, what, name, refs) → a slot object for _slot.html
     vm.sl = { meta: {q: {id: row}, m: {id: row}}, it, ask, dlg, x, busy } and every action of _slot.html / _slot_dialogs.html
   Reading rows come from the course / lesson read (refs: kind q | m); their counts from GET questionnaires (v2) and
   GET course_materials/target/… (v1, the engagement figures) — what a read can't give is left out, never made up. */
app.factory('McCrsSlots', McCrsSlots);
McCrsSlots.$inject = ['$http', '$q', '$state', '$timeout', '$window', 'McCrsData', 'McCrsKit', 'McFmt', 'McPickLists', 'ToastService', 'TaDocFull', 'CourseMaterialService', 'TaVideos'];
function McCrsSlots($http, $q, $state, $timeout, $window, McCrsData, McCrsKit, McFmt, McPickLists, ToastService, TaDocFull, CourseMaterialService, TaVideos) {
    var K = McCrsKit;
    return { mount: mount };

    function mount(vm, $scope, o) {
        var sl = vm.sl = { meta: { q: {}, m: {} }, it: null, ask: null, dlg: null, x: {}, busy: false, qs: [], posters: {}, vinfo: null };
        var watchT = null, gone = false;
        /* videos (owner, 23 Nov 2026): every upload is converted to one standard by the server's worker. What the server
           says about each is sl.meta.m[id].video { state preparing | ready | failed, words, reason_words, can_retry, poster }. */
        TaVideos.info().then(function (i) { sl.vinfo = i; });
        vm.slVideo = function (r) { var m = r && sl.meta.m[r.id]; return (m && m.video) || null; };
        vm.slPoster = function (r) { return (r && sl.posters[r.id]) || null; };
        /* while a video is being prepared its status is asked again every 5 seconds; when one is ready (or could not
           be prepared) the page says so and reloads the card */
        function watch() {
            if (watchT || gone) { return; }
            var ids = Object.keys(sl.meta.m).filter(function (id) { var m = sl.meta.m[id]; return m && m.video && m.video.state === 'preparing'; });
            if (!ids.length) { return; }
            watchT = $timeout(function () {
                watchT = null;
                $q.all(ids.map(function (id) { return TaVideos.status(id); })).then(function (all) {
                    if (gone) { return; }
                    var changed = false;
                    all.forEach(function (st, i) {
                        var m = sl.meta.m[ids[i]];
                        if (!m || !st || st.success === false || !st.video) { return; }
                        if (st.video.state !== 'preparing' && m.video && m.video.state === 'preparing') {
                            changed = true;
                            if (st.video.state === 'ready') { ToastService.success('“' + m.title + '” is ready', +st.is_published ? 'Students can watch it now.' : 'It is a draft: publish it when students should see it.'); }
                            else { ToastService.warning('“' + m.title + '” couldn’t be prepared', st.video.reason_words || ''); }
                        }
                        m.video = st.video; m.processing_status = st.processing_status;
                        if (st.duration_seconds != null) { m.duration_seconds = st.duration_seconds; }
                    });
                    if (changed) { o.reload(); } else { watch(); }
                });
            }, 5000);
        }
        function videosSeen() {
            angular.forEach(sl.meta.m, function (m) {
                if (m.video && m.video.state === 'ready' && m.video.poster && !sl.posters[m.id]) {
                    TaVideos.poster(m.id).then(function (p) { if (p) { sl.posters[m.id] = p; } });
                }
            });
            watch();
        }
        $scope.$on('$destroy', function () { gone = true; if (watchT) { $timeout.cancel(watchT); } if (sl.up) { sl.up.cancel(); } });
        vm.slot = function (type, id, timing, what, name, refs) {
            return { key: type.charAt(0) + id + '-' + timing, attach_type: type, attach_id: +id, timing: timing, what: what, name: name, refs: refs || [],
                bef: timing === 'pre' };
        };
        /* the counts: every questionnaire of the club (v2), the reading of one place (v1) */
        vm.slMeta = function (type, id) {
            McCrsData.questionnaires(o.club).then(function (d) {
                if (d && d.success !== false) { sl.qs = d.questionnaires || []; sl.qs.forEach(function (q) { sl.meta.q[q.id] = q; }); }
            });
            if (type && id) {
                $http.get('/api/v1/course_materials/target/' + type + '/' + (+id)).then(function (res) {
                    ((res.data && res.data.items) || []).forEach(function (m) { sl.meta.m[+m.id] = m; });
                    videosSeen();
                }, angular.noop);
            }
        };
        vm.slMats = function (s) { return s.refs.filter(function (r) { return r.kind === 'm'; }); };
        vm.slQs = function (s) { return s.refs.filter(function (r) { return r.kind === 'q'; }); };
        vm.slId = function (s, r) { return s.key + ':' + r.kind + r.id; };
        vm.slState = function (r) { return K.itState(r); };
        vm.slMeta1 = function (r) {
            if (r.kind === 'q') {
                var q = sl.meta.q[r.id]; if (!q) { return ''; }
                var n = +q.questions || 0;
                return K.plural(n, 'question') + (q.time_limit ? ' · about ' + q.time_limit + ' min' : '') + ' · ' + (!n ? 'not written yet' : q.instant ? 'scored on submitting' : 'an instructor reviews it');
            }
            var m = sl.meta.m[r.id], vid = r.type === 'video', d = m && +m.duration_seconds;
            if (r.type === 'link') { return 'On ' + (m && m.site_name ? 'the ' + m.site_name + ' website' : 'another website') + ' · only that the link was pressed'; }   // 28 Nov 2026 (qreview)
            return (vid ? 'Video' + (d ? ' · ' + Math.floor(d / 60) + ':' + McFmt.p2(d % 60) : '') : 'PDF') + (m && m.file_size ? ' · ' + K.sizeOf(m.file_size) : '');
        };
        /* who has done it: [words, bold part] */
        vm.slEng = function (r) {
            if (r.kind === 'q') {
                var q = sl.meta.q[r.id], a = q && q.answers;
                if (!a) { return ['', '']; }
                return a.submitted ? [a.submitted + ' done', a.awaiting_review ? a.awaiting_review + ' to review' : ''] : ['Nobody has done it yet', ''];
            }
            var m = sl.meta.m[r.id], e = m && m.engagement;
            if (!e) { return ['', '']; }
            return e.opened_by ? [e.opened_by + ' opened · ' + e.completed_by + ' finished', ''] : ['Nobody has opened it yet', ''];
        };
        vm.slTries = function (r) { var q = sl.meta.q[r.id]; return q && q.answers ? +q.answers.submitted || 0 : 0; };
        vm.slToggle = function (s, r) { var k = vm.slId(s, r); sl.it = sl.it === k ? null : k; sl.ask = null; };
        vm.slAsk = function (s, r) { sl.ask = vm.slId(s, r); };
        vm.slKeep = function () { sl.ask = null; };

        /* publish / make it a draft */
        vm.slPub = function (r) {
            if (r.kind === 'q') {
                return McCrsData.qPut(o.club, r.id, { is_published: r.published ? 0 : 1 }).then(function (d) {
                    if (d && d.error === 'NO_QUESTIONS') { ToastService.handledInline(); ToastService.warning('Add a question before publishing it', ''); return; }
                    if (!d || d.success === false) { K.failed(d); return; }
                    ToastService.success(r.published ? r.title + ': hidden from students' : r.title + ': students can see it now', '');
                    o.reload();
                });
            }
            var m = sl.meta.m[r.id] || {};
            return McCrsData.matPut(r.id, { title: m.title || r.title, description: m.description || '', is_published: r.published ? 0 : 1 }).then(function (d) {
                if (!d || d.success === false) { K.failed(d); return; }
                ToastService.success(r.published ? r.title + ': hidden from students' : r.title + ': students can see it now', '');
                o.reload();
            });
        };
        /* take a questionnaire off here (the link) / delete a reading */
        vm.slDel = function (s, r) {
            if (sl.busy) { return; }
            sl.busy = true;
            var p = r.kind === 'q' ? McCrsData.linkDel(o.club, r.link_id) : McCrsData.matDel(r.id);
            p.then(function (d) {
                sl.busy = false;
                if (!d || d.success === false) { K.failed(d); return; }
                sl.ask = null; sl.it = null;
                ToastService.success(r.kind === 'q' ? 'Taken off. The questionnaire is still in the club’s list.' : 'Deleted', '');
                o.reload();
            });
        };
        /* reading in one slot, in a new order (drag or arrows) */
        vm.slMove = function (s, from, to) {
            var ms = vm.slMats(s);
            if (to < 0 || to >= ms.length || from === to) { return; }
            var ids = ms.map(function (r) { return r.id; });
            ids.splice(to, 0, ids.splice(from, 1)[0]);
            var qs = vm.slQs(s), byId = {};
            ms.forEach(function (r) { byId[r.id] = r; });
            s.refs = qs.concat(ids.map(function (i) { return byId[i]; }));
            McCrsData.matOrder(o.club, ids).then(function (d) {
                if (!d || d.success === false) { K.failed(d, 'The order was not saved'); o.reload(); }
            });
        };
        vm.slOpenQuiz = function (r) { $state.go('dashboard.v2.mc_questionnaire', { questionnaire_id: r.id }); };
        /* "Try again" on a video that could not be prepared and whose upload is still kept */
        vm.slRetry = function (r) {
            if (sl.busy) { return; }
            sl.busy = true;
            return TaVideos.retry(r.id).then(function (d) {
                sl.busy = false;
                if (!d || d.success === false) {
                    ToastService.handledInline();
                    if (d && d.video && sl.meta.m[r.id]) { sl.meta.m[r.id].video = d.video; }
                    ToastService.warning('It can’t be tried again', (d && d.message) || 'Upload the video again.');
                    return;
                }
                ToastService.success('Trying again', 'It reads “Being prepared” until it is ready.');
                o.reload();
            });
        };

        /* View a reading: a PDF in the document viewer; a video in the hosted player (<ta-video>), in a dialog */
        vm.slIcon = function (r) { return r.type === 'link' ? 'fa-external-link-alt' : K.refIcon(r); };   // 28 Nov 2026 (qreview): a link to another website
        vm.slView = function (r, s) {
            if (r.type === 'link') { var lm = sl.meta.m[r.id], u = lm && lm.url; if (u && /^https?:\/\//i.test(u)) { var w = $window.open(u, '_blank', 'noopener,noreferrer'); if (w) { try { w.opener = null; } catch (e) {} } } return; }
            if (r.type === 'video') { sl.ask = null; sl.dlg = { k: 'video', s: s || null, r: r }; sl.x = {}; return; }
            var view = { url: null, kind: 'pdf', title: r.title, sub: 'PDF' };
            var h = TaDocFull.open({ count: 1, at: function () { return view; } });
            McCrsData.matFile(r.id).then(function (d) {
                if (!d || d.success === false) { h.close(); K.failed(d, 'The file could not be opened'); return; }
                view.url = K.b64Url(d.file, d.mime_type || 'application/pdf') || d.data_uri;
            });
        };

        /* ── dialogs ── */
        vm.slClose = function () { if (!sl.busy) { sl.dlg = null; } };
        /* stop an upload that is on its way (the parts already sent are removed on the server) */
        vm.slStopUpload = function () { if (sl.up) { sl.up.cancel(); } };
        vm.slUpPct = function () { var u = sl.x.up; return u && u.total ? Math.min(100, Math.floor(u.sent * 100 / u.total)) : 0; };
        vm.slDlg = function (k, s, r) {
            sl.ask = null;
            sl.dlg = { k: k, s: s || null, r: r || null };
            if (k === 'addq') {
                sl.x = { mode: 'new', title: '', desc: '', instant: 1, key: 0, pick: null, err: false };
                if (!sl.qs.length) { vm.slMeta(); }
            } else if (k === 'mat') {
                var m = r ? (sl.meta.m[r.id] || {}) : {};
                sl.x = r ? { edit: true, id: r.id, title: m.title || r.title, desc: m.description || '', name: m.original_name || r.title, err: false }
                    : { edit: false, file: null, title: '', desc: '', pub: 1, err: false, again: null };
            } else if (k === 'again') {
                var m2 = sl.meta.m[r.id] || {};
                sl.dlg.k = 'mat';
                sl.x = { edit: false, file: null, title: m2.title || r.title, desc: m2.description || '', pub: r.published ? 1 : 0, err: false, again: r.id };
            } else if (k === 'kind') {
                sl.x = {};   // 28 Nov 2026 (qreview): Add starts with the kind, because the kind decides what an instructor can be told
            } else if (k === 'link') {
                sl.x = { title: '', url: '', site: '', desc: '', pub: 1, err: null };
            } else if (k === 'share') {
                sl.x = { ids: [], msg: '', due: 'none', email: 1, err: '' };
            } else if (k === 'subs') {
                sl.x = { loading: true, rows: [], err: '' };
                McCrsData.attempts(r.id).then(function (d) {
                    sl.x.loading = false;
                    if (!d || d.success === false) { sl.x.err = K.err(d, 'The answers could not be read.'); return; }
                    sl.x.rows = (d.items || []).map(function (a) { a._ps = vm.slPs(a); return a; });   // 28 Nov 2026 (qreview): the pre-solo chip, once
                });
            } else if (k === 'acc') {
                sl.x = { loading: true, rows: [], err: '' };
                McCrsData.matAccess(r.id).then(function (d) {
                    sl.x.loading = false;
                    if (!d || d.success === false) { sl.x.err = K.err(d, 'Who opened it could not be read.'); return; }
                    sl.x.rows = d.items || [];
                });
            }
        };
        vm.slLabel = function (s) { return (s.bef ? 'Before ' : 'After ') + (s.what === 'course' ? 'the course · ' + s.name : s.name); };
        /* the card's line under its title (a hirer's check says check, not lesson) */
        vm.slSub = function (s) {
            var w = s.what === 'check' ? 'check' : 'lesson';
            if (s.what === 'course') { return s.bef ? 'To read and answer before starting. Their instructor sees whether it is done.' : 'For when the last lesson is signed off'; }
            return s.bef ? 'Students see these as “Before this ' + w + '”. The instructor’s brief shows whether they are done.'.replace('Students', w === 'check' ? 'Hirers' : 'Students') : (w === 'check' ? 'Hirers' : 'Students') + ' see these as “After this ' + w + '”';
        };
        /* "One you already have": the club's questionnaires not already in this place */
        vm.slHave = function () {
            var s = sl.dlg && sl.dlg.s; if (!s) { return []; }
            var here = {}; vm.slQs(s).forEach(function (r) { here[r.id] = 1; });
            return sl.qs.filter(function (q) { return !here[q.id]; });
        };
        vm.slQMeta = function (q) {
            var n = +q.questions || 0;
            return K.plural(n, 'question') + ' · ' + (q.published ? 'published' : 'a draft') + ' · used in ' + K.plural((q.used_in || []).length, 'place');
        };
        vm.slAddQ = function () {
            var s = sl.dlg.s, x = sl.x;
            if (sl.busy) { return; }
            if (x.mode === 'new') {
                if (!String(x.title || '').trim()) { x.err = true; return; }
                sl.busy = true;
                McCrsData.qCreate(o.club, { title: x.title.trim(), description: x.desc || '', attach_type: s.attach_type, attach_id: s.attach_id, timing: s.timing,
                    instant_mc_score: x.instant ? 1 : 0, show_correct_answers: x.key ? 1 : 0 }).then(function (d) {
                    sl.busy = false;
                    if (!d || d.success === false) { if (d && d.field === 'title') { x.err = true; ToastService.handledInline(); return; } K.failed(d, 'Not created'); return; }
                    sl.dlg = null;
                    ToastService.success('Created as a draft and added ' + K.lower1(vm.slLabel(s)), '');
                    $state.go('dashboard.v2.mc_questionnaire', { questionnaire_id: d.questionnaire_id });
                });
                return;
            }
            if (!x.pick) { return; }
            sl.busy = true;
            McCrsData.qAttach(o.club, x.pick, { attach_type: s.attach_type, attach_id: s.attach_id, timing: s.timing }).then(function (d) {
                sl.busy = false;
                if (!d || d.success === false) { K.failed(d, 'Not added'); return; }
                sl.dlg = null;
                ToastService.success('Added ' + K.lower1(vm.slLabel(s)), '');
                o.reload();
            });
        };
        /* Add reading or a video (a PDF or a video file) / its title and description */
        var ACCEPT = /\.(pdf|mp4|mov|m4v|webm)$/i;   // videos: mp4, mov, m4v, webm only (owner's P10, 23 Nov 2026)
        vm.slFile = function (files) {
            var f = files && files[0];
            if (!f) { return; }
            $scope.$applyAsync(function () {
                if (!ACCEPT.test(f.name)) { sl.x.ferr = 'Upload a PDF, or a video as mp4, mov, m4v or webm.'; return; }
                var vid = !/\.pdf$/i.test(f.name), max = vid ? 500 : 50;
                if (f.size > max * 1048576) { sl.x.ferr = (vid ? 'A video' : 'A PDF') + ' can be up to ' + max + ' MB.'; return; }
                sl.x.ferr = '';
                sl.x.file = f; sl.x.vid = vid;
                if (!sl.x.title) { sl.x.title = f.name.replace(ACCEPT, ''); }
            });
        };
        vm.slPickFile = function () { var el = $window.document.getElementById('crs-mat-file'); if (el) { el.value = ''; el.click(); } };
        vm.slKind = function (k) { var s = sl.dlg && sl.dlg.s; if (k === 'q') { vm.slDlg('addq', s); } else if (k === 'link') { vm.slDlg('link', s); } else { vm.slDlg('mat', s); sl.x.kind = k; } };
        /* a link to another website (POST course_materials/link): http / https only, the site's name optional */
        vm.slSaveLink = function () {
            var x = sl.x, s = sl.dlg.s, u = String(x.url || '').trim();
            if (sl.busy) { return; }
            if (!String(x.title || '').trim()) { x.err = 'title'; return; }
            if (!/^https?:\/\/[^\s\/]+\.[^\s]+$/i.test(u)) { x.err = 'url'; return; }
            sl.busy = true; x.err = null;
            $http.post('/api/v1/course_materials/link', { attach_type: s.attach_type, attach_id: s.attach_id, timing: s.timing, title: x.title.trim(), url: u,
                site_name: String(x.site || '').trim() || null, description: x.desc || '', is_published: x.pub ? 1 : 0 }).then(function (res) {
                sl.busy = false;
                var d = res && res.data;
                if (!d || d.success === false) { x.err = d && d.field === 'url' ? 'url' : '_'; x.msg = K.err(d, 'The link was not added.'); ToastService.handledInline(); return; }
                sl.dlg = null; ToastService.success('Link added' + (x.pub ? ' and published' : ' as a draft'), ''); o.reload();
            }, function (res) { sl.busy = false; var d = res && res.data; x.err = '_'; x.msg = K.err(d, 'The link was not added.'); ToastService.handledInline(); });
        };
        vm.slSaveMat = function () {
            var x = sl.x, s = sl.dlg.s;
            if (sl.busy) { return; }
            if (!String(x.title || '').trim()) { x.err = true; return; }
            sl.busy = true;
            if (x.edit) {
                var m = sl.meta.m[x.id] || {};
                McCrsData.matPut(x.id, { title: x.title.trim(), description: x.desc || '', is_published: m.is_published != null ? +m.is_published : 1 }).then(function (d) {
                    sl.busy = false;
                    if (!d || d.success === false) { K.failed(d); return; }
                    sl.dlg = null; ToastService.success('Saved', ''); o.reload();
                });
                return;
            }
            if (!x.file) { sl.busy = false; return; }
            var fields = { attach_type: s.attach_type, attach_id: s.attach_id, title: x.title.trim(), description: x.desc || '', timing: s.timing,
                kind: s.timing + '_' + s.attach_type, is_published: x.pub ? 1 : 0 };
            var after = function (d) {
                sl.up = null;
                if (d && d.cancelled) { sl.busy = false; x.up = null; return; }
                if (!d || d.success === false) {
                    sl.busy = false; x.up = null;
                    // a video the server will not take (not a video, too long, the wrong kind): said in the dialog, in its words
                    if (d && (d.error === 'VIDEO_REFUSED' || d.error === 'VIDEO_TYPE' || d.error === 'VIDEO_TOO_BIG')) { ToastService.handledInline(); x.ferr = d.message; x.file = null; return; }
                    K.failed(d, 'Not uploaded'); return;
                }
                var done = function () {
                    sl.busy = false; sl.dlg = null;
                    ToastService.success(x.vid ? 'Uploaded. It reads “Being prepared” until it is ready' : 'Uploaded' + (x.pub ? ' and published' : ' as a draft'),
                        x.vid ? (sl.vinfo && sl.vinfo.convert_available === false ? 'This server cannot prepare videos yet, so it will wait.' : 'That usually takes a few minutes. Students see it once it is ready.') : '');
                    o.reload();
                };
                if (x.again) { McCrsData.matDel(x.again).then(done); } else { done(); }
            };
            if (x.vid) {
                // a video goes up in parts, with its progress shown (js/v2/core/video.js)
                x.up = { sent: 0, total: x.file.size, step: 0 };
                sl.up = TaVideos.upload(x.file, fields, function (sent, total, phase) { x.up.sent = sent; x.up.total = total; x.up.step = phase === 'checking' ? 1 : 0; });
                sl.up.promise.then(after);
                return;
            }
            McCrsData.matUpload(x.file, fields).then(after);
        };
        /* Share with students: who, a message, a date, an e-mail (course_assignments) */
        vm.slFind = McPickLists.memberSearch(o.club);
        vm.slShare = function () {
            var x = sl.x, r = sl.dlg.r, s = sl.dlg.s;
            if (!x.ids.length || sl.busy) { return; }
            sl.busy = true;
            var body = { item_type: r.kind === 'q' ? 'questionnaire' : 'material', item_id: r.id, student_ids: x.ids.map(Number), message: x.msg || '',
                attach_type: s.attach_type, attach_id: s.attach_id, timing: s.timing, course_id: o.courseId(), send_email: x.email ? 1 : 0 };
            if (x.due === 'week') { body.due_date = McFmt.addDays(McFmt.today(), 7); }
            McCrsData.share(body).then(function (d) {
                sl.busy = false;
                if (!d || d.success === false) { x.err = K.err(d, 'Not shared.'); ToastService.handledInline(); return; }
                sl.dlg = null;
                ToastService.success('Shared with ' + K.plural(x.ids.length, 'student') + (x.email ? '. They are e-mailed.' : ''), '');
            });
        };
        vm.slWeek = function () { return McFmt.day(McFmt.addDays(McFmt.today(), 7)); };
        // 28 Nov 2026 (qreview): a row opens its review, wearing Manage Club's colours (from=courses)
        vm.slReview = function (a) { $state.go('dashboard.v2.instructor_questionnaire_review', { attempt_id: a.id, from: 'courses' }); };
        vm.slQueue = function () { $state.go('dashboard.manage_user.student_questionnaires'); };
        vm.slStatus = function (a) {
            /* the instructor's pass decision is its own field (review_outcome): "reviewed" is not "passed" (owner, 10 Nov 2026) */
            if (a.review_outcome === 'passed') { return ['good', 'Passed', 'fa-check-double']; }
            if (a.review_outcome === 'not_passed') { return ['bad', 'Not passed', 'fa-times']; }
            if (a.status === 'submitted' && !+a.score_released) { return ['warn', 'To review', 'fa-inbox']; }
            if (a.status === 'reviewed' || +a.score_released) { return ['good', 'Reviewed', 'fa-check']; }
            return ['', 'Not finished', 'fa-hourglass-half'];
        };
        // 28 Nov 2026 (qreview): THE marked score (written answers count once marked); '—' while anything is still to mark
        vm.slScore = function (a) {
            if (a.score && a.score.max > 0) { return a.status === 'reviewed' || !+a.to_mark ? a.score.pct + '%' : '—'; }
            return a.max_score > 0 && a.auto_score != null ? Math.round(100 * a.auto_score / a.max_score) + '%' : '—';
        };
        vm.slSecs = function (sec) { sec = Math.max(0, Math.round(+sec || 0)); var m = Math.floor(sec / 60), r = sec % 60; return m ? m + ' min' + (r ? ' ' + r + ' s' : '') : r + ' s'; };
        // a pre-solo attempt not yet reviewed: how many of the student's first-solo requirements are met (the office sees who is close)
        vm.slPs = function (a) { var p = a.presolo; return p && a.status !== 'reviewed' && +p.of ? [+p.met === +p.of ? 'good' : 'info', 'Before solo · ' + p.met + ' of ' + p.of + ' met'] : null; };
        vm.slMinutes = function (sec) { return Math.max(1, Math.round((+sec || 0) / 60)) + ' min'; };
        vm.slWhen = function (s) { return s ? McFmt.day(String(s).slice(0, 10)) : ''; };
        vm.slHm = function (sec) { return K.hm(Math.round((+sec || 0) / 60)); };
        vm.slDone = function (rows) { return (rows || []).filter(function (a) { return +a.completed; }).length; };
    }
}

/* ═════════════ ONE COURSE ═════════════ */
app.controller('McCrsCourseController', McCrsCourseController);
McCrsCourseController.$inject = ['$scope', '$state', '$stateParams', '$document', '$window', '$q', '$timeout', 'McCrsData', 'McCrsKit', 'McCrsSlots', 'McCrsPs', 'McClub', 'McRoles', 'McFmt', 'McFleet', 'McPickLists', 'ToastService'];
function McCrsCourseController($scope, $state, $stateParams, $document, $window, $q, $timeout, McCrsData, McCrsKit, McCrsSlots, McCrsPs, McClub, McRoles, McFmt, McFleet, McPickLists, ToastService) {
    var vm = this, K = McCrsKit, TABS = ['overview', 'lessons', 'before', 'req', 'students', 'prices'], M = K.memo();
    vm.K = K;
    // Ops staff read a course too (28 Nov 2026, CONTRACT §8: the Requirements tab, read only, for the Skill test card)
    vm.club = McClub.id('admin') || McClub.id('accounting') || McClub.id('ops');
    vm.cid = +$stateParams.course_id || 0;
    vm.tab = TABS.indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'overview';
    if ($state.current.data && $state.current.data.crsAddLesson) { vm.tab = 'lessons'; }
    vm.loading = true; vm.err = null; vm.d = null; vm.c = null; vm.can = {};
    vm.dlg = null; vm.x = {}; vm.busy = false; vm.ask = null;
    vm.lf = 'all'; vm.lq = ''; vm.reorder = false; vm.ph = null; vm.phv = '';
    vm.sf = 'on'; vm.sq = ''; vm.stu = null;
    vm.reqs = null; vm.st = null; vm.types = [];
    McCrsSlots.mount(vm, $scope, { club: vm.club, courseId: function () { return vm.cid; }, reload: function () { load(true); } });
    /* "Before the first solo" (28 Nov 2026, package solo): the card on the Requirements tab (js/v2/mc_courses/mc_courses_presolo.js);
       it reads through this page's loadReqs, so the tab reads the requirements once */
    McCrsPs.mount(vm, $scope, { scope: 'course', club: function () { return vm.club; }, cid: function () { return vm.cid; }, short: function () { return vm.c ? vm.c.short : ''; },
        clubTitle: function () { return McClub.title(vm.club); }, reload: function () { return loadReqs(); }, changed: function () { load(true); } });
    load();

    function load(quiet) {
        if (!quiet) { vm.loading = true; }
        vm.err = null;
        return McCrsData.course(vm.club, vm.cid).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = d || {}; return; }
            vm.d = d; vm.c = d.course; vm.can = d.can || {}; vm.m = !!vm.can.manage;
            vm.lessons = d.lessons || [];
            vm.phases = K.phasesOf(vm.lessons);
            vm.phaseOpts = vm.phaseList();
            vm.slots = [vm.slot('course', vm.cid, 'pre', 'course', vm.c.short, d.pre), vm.slot('course', vm.cid, 'post', 'course', vm.c.short, d.post)];
            buildLists();
            if (!vm.m && ['overview', 'students', 'req'].indexOf(vm.tab) < 0) { vm.setTab('students'); }
            tabLoad();
            if (!quiet) { firstOpen(); }
        });
    }
    vm.load = function () { load(); };
    function tabLoad() {
        if (vm.tab === 'req') { loadReqs(); }
        if (vm.tab === 'students') { loadStudents(); }
        if (vm.tab === 'before' && vm.m) { vm.slMeta('course', vm.cid); }
    }
    /* ?open=acc:31 (a reading's "who opened it") · subs:412 (a questionnaire's answers) · ?add_lesson (the old Add lesson page) */
    function firstOpen() {
        if ($state.current.data && $state.current.data.crsAddLesson && vm.m) { vm.openDlg('les'); }
        var o = String($stateParams.open || '').split(':');
        if (o[0] === 'acc' || o[0] === 'subs') {
            var ref = null;
            vm.slots.forEach(function (s) { s.refs.forEach(function (r) { if (String(r.id) === o[1] && r.kind === (o[0] === 'acc' ? 'm' : 'q')) { ref = { s: s, r: r }; } }); });
            if (ref) { vm.slDlg(o[0], ref.s, ref.r); }
            $state.go('.', { open: null }, { notify: false, location: 'replace' });
        }
        /* ?tab=req&open=presolo ("Set them in Courses" from the review, the brief): the card, scrolled into view once it is drawn */
        if (o[0] === 'presolo') {
            vm.ps.load().then(function () {
                $timeout(function () { var el = $window.document.querySelector('[data-card="ps-solo"]'); if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, 120, false);
            });
            $state.go('.', { open: null }, { notify: false, location: 'replace' });
        }
    }
    vm.setTab = function (t) {
        vm.tab = t; vm.reorder = false; vm.ask = null; vm.sl.it = null; vm.sl.ask = null;
        $state.go('.', { tab: t === 'overview' ? null : t }, { notify: false, location: 'replace' });
        tabLoad();
    };
    vm.tabs = function () {
        var c = vm.c || {};
        var all = [['overview', 'fa-th-large', 'Overview'], ['lessons', 'fa-list-ol', 'Lessons', vm.lessons ? vm.lessons.length : ''], ['before', 'fa-layer-group', 'Before and after', vm.nAttached()],
            ['req', 'fa-user-shield', 'Requirements'], ['students', 'fa-users', 'Students', c.enrolled != null ? c.enrolled : ''], ['prices', 'fa-chalkboard-teacher', 'Teaching and prices']];
        return M('tabs', vm.m ? all : all.filter(function (t) { return t[0] === 'overview' || t[0] === 'req' || t[0] === 'students'; }));
    };
    vm.nAttached = function () {
        if (!vm.d) { return ''; }
        var n = (vm.d.pre || []).length + (vm.d.post || []).length;
        (vm.lessons || []).forEach(function (l) { n += (l.before || []).length + (l.after || []).length; });
        return n;
    };
    vm.back = function () { $state.go('dashboard.v2.mc_courses'); };
    vm.asStudent = function () { $state.go('dashboard.v2.syllabus_view_course', { course_id: vm.cid }); };
    vm.heroSt = function () {
        var s = (vm.c && vm.c.status) || {};
        return { tone: s.tone === 'muted' ? 'warn' : s.tone, words: vm.c && !vm.c.offered ? 'No longer offered' : s.k === 'ready' ? 'Ready for students' : s.label };
    };
    vm.openLesson = function (l) { if (!vm.m || vm.reorder) { return; } $state.go('dashboard.v2.mc_lesson', { course_id: vm.cid, lesson_id: l.id }); };
    vm.openAround = function (l) { $state.go('dashboard.v2.mc_lesson', { course_id: vm.cid, lesson_id: l.id, tab: 'around' }); };

    /* ── Overview ── */
    vm.issueNow = function () { return (vm.c && vm.c.issues || []).filter(function (x) { return x.tone !== 'info'; }).length; };
    vm.issueIcon = function (x) { return x.tone === 'bad' ? 'fa-exclamation-circle' : x.tone === 'warn' ? 'fa-exclamation-triangle' : 'fa-info-circle'; };
    vm.phaseLine = function (P) {
        var mins = 0, ex = 0, solo = null;
        P.ls.forEach(function (x) { mins += K.mins(x[0]); ex += (x[0].before || []).length + (x[0].after || []).length; if (!solo && vm.d.first_solo && x[0].id === vm.d.first_solo.id) { solo = x[0]; } });
        return K.plural(P.ls.length, 'lesson') + (mins ? ' · ' + K.hm(mins) + ' planned' : '') + (ex ? ' · ' + ex + ' to read or answer' : '') + (solo ? ' · first solo at ' + (solo.code || solo.title) : '');
    };
    vm.segCls = function (l) { return 'crs-seg--' + l.kind + (K.gaps(l).length ? ' crs-seg--gap' : '') + ((l.before || []).length + (l.after || []).length ? ' crs-seg--x' : ''); };
    vm.segTitle = function (l) { var g = K.gaps(l); return l.name + (g.length ? ' · ' + g.join(', ').toLowerCase() : ''); };
    vm.chipCls = function (r) { var s = K.itState(r); return s[0] === 'good' ? '' : 'crs-chip--' + s[0]; };
    vm.used = function () { return vm.c && (vm.c.enrolled || vm.c.finished || vm.c.left || vm.c.bookings_ahead || vm.c.records_people); };
    vm.goReorder = function () { try { $window.sessionStorage.setItem('crs_reorder', '1'); } catch (e) { /* private window */ } $state.go('dashboard.v2.mc_courses'); };
    vm.checkoutWord = function () { return vm.c && vm.c.checkout_type ? 'Checks the student out on the ' + vm.c.checkout_type + ', to hire it on their own' : ''; };

    /* ── Lessons ── */
    var LF = { all: function () { return true; }, solo: function (l) { return l.kind === 'solo'; }, ground: function (l) { return l.kind === 'ground'; },
        gap: function (l) { return K.gaps(l).length > 0; }, extra: function (l) { return (l.before || []).length + (l.after || []).length > 0; } };
    vm.lchips = function () {
        var cnt = function (k) { return (vm.lessons || []).filter(LF[k]).length; };
        return M('lchips', [['all', 'All'], ['solo', 'Solo'], ['ground', 'Ground school'], ['extra', 'With something before or after'], ['gap', 'Something missing']]
            .map(function (x) { return [x[0], x[1], cnt(x[0])]; }).filter(function (x) { return x[0] === 'all' || x[2]; }));
    };
    vm.setLf = function (k) { vm.lf = k; if (k === 'all') { vm.lq = ''; } };
    vm.lshown = function (l) {
        if (vm.reorder) { return true; }
        var q = String(vm.lq || '').trim().toLowerCase();
        return (LF[vm.lf] || LF.all)(l) && (!q || ((l.code || '') + ' ' + l.title).toLowerCase().indexOf(q) > -1);
    };
    vm.lnone = function () { return !(vm.lessons || []).some(vm.lshown); };
    /* before the first solo on the Lessons tab (28 Nov 2026, package solo): the strip's names, a solo row's pill */
    vm.psNames = function () { var p = vm.d && vm.d.presolo; return p && p.names && p.names.length ? p.names.join(' · ') : ''; };
    var PS_FIRST = ['First solo: the requirements start here', 'fa-flag'], psTags = {};
    vm.psTag = function (l) {
        var p = vm.d && vm.d.presolo;
        if (!p || l.kind !== 'solo') { return null; }
        if (vm.d.first_solo && l.id === vm.d.first_solo.id) { return PS_FIRST; }
        var n = p.extra ? +p.extra[l.id] || 0 : 0;
        if (!n) { return null; }
        var t = K.plural(n, 'more requirement') + ' before it';
        if (!psTags[l.id] || psTags[l.id][0] !== t) { psTags[l.id] = [t, 'fa-user-check']; }
        return psTags[l.id];
    };
    vm.toPresolo = function () { vm.setTab('req'); };
    /* a phase heading goes over the first lesson of each run of the same phase (lessons with no phase: "No phase") */
    vm.phHead = function (l, i) { var L = vm.reorder ? vm.rl : vm.lessons; return !!(vm.phases.length > 1 || (L[0] && L[0].phase)) && (i === 0 || L[i - 1].phase !== l.phase); };
    /* the same, with a filter or a search on: over the first SHOWN lesson of each run */
    vm.phHeadF = function (l, i) {
        var L = vm.lessons;
        if (!vm.lshown(l) || !(vm.phases.length > 1 || (L[0] && L[0].phase))) { return false; }
        for (var j = i - 1; j >= 0; j--) { if (vm.lshown(L[j])) { return L[j].phase !== l.phase; } }
        return true;
    };
    vm.phCount = function (name) { var L = vm.reorder ? vm.rl : vm.lessons; var g = L.filter(function (x) { return x.phase === name; }), m = 0; g.forEach(function (x) { m += K.mins(x); }); return K.plural(g.length, 'lesson') + (m ? ' · ' + K.hm(m) + ' planned' : ''); };
    vm.objWord = function (l) { return l.objectives ? K.plural(l.objectives, 'objective') : l.kind === 'ground' ? 'Remarks only' : 'None'; };
    vm.briefIs = function (l) {
        var b = l.brief || {}, w = (+b.points || 0) + (+b.tem || 0), f = +b.files || 0;
        if (b.mode === 'document' || (!b.mode && f && !w)) { return f ? 'file' : 'none'; }
        return w ? 'written' : 'none';
    };
    vm.totalMins = function () { var m = 0; (vm.lessons || []).forEach(function (l) { m += K.mins(l); }); return m; };
    vm.nObj = function () { var n = 0; (vm.lessons || []).forEach(function (l) { n += +l.objectives || 0; }); return n; };
    /* Reorder: a working copy; Done saves the order (lessons/organise) and any phase a lesson was dragged into */
    vm.toggleLReorder = function () {
        if (!vm.reorder) { vm.rl = vm.lessons.slice(); vm.rlPhase = {}; vm.rlMoved = false; vm.reorder = true; vm.lf = 'all'; vm.lq = ''; vm.ph = null; return; }
        if (!vm.rlMoved) { vm.reorder = false; return; }
        vm.busy = true;
        var order = vm.rl.map(function (l, i) { return { id: l.id, organise: i + 1 }; });
        var puts = Object.keys(vm.rlPhase).map(function (id) { return McCrsData.lessonPut(vm.club, id, { phase: vm.rlPhase[id] }); });
        $q.all([McCrsData.lessonOrder(order)].concat(puts)).then(function (rs) {
            vm.busy = false;
            var bad = rs.filter(function (d) { return !d || d.success === false; })[0];
            if (bad) { K.failed(bad, 'The order was not saved'); } else { ToastService.success('Order saved', 'Students’ “up next” follows it.'); }
            vm.reorder = false;
            load(true);
        });
    };
    vm.lMove = function (from, to) {
        var L = vm.rl;
        if (to < 0 || to >= L.length || from === to) { return; }
        var was = L[to], x = L.splice(from, 1)[0];
        L.splice(to, 0, x);
        if (was && was.phase !== x.phase) { x = angular.extend({}, x, { phase: was.phase }); L[to] = x; vm.rlPhase[x.id] = was.phase || ''; }   /* a lesson dragged into another phase joins it */
        vm.rlMoved = true;
    };
    vm.phEdit = function (name) { vm.ph = name == null ? null : name; vm.phv = name || ''; };
    vm.phSave = function () {
        var to = String(vm.phv || '').trim();
        if (!to || vm.busy) { return; }
        vm.busy = true;
        McCrsData.renamePhase(vm.club, vm.cid, vm.ph || '', to).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'The phase was not renamed'); return; }
            vm.ph = null;
            ToastService.success('Phase renamed on every lesson in it', '');
            load(true);
        });
    };

    /* ── Before and after: the course's two slots + what is attached to its lessons ── */
    vm.withIt = function () { return (vm.lessons || []).filter(function (l) { return (l.before || []).length + (l.after || []).length; }); };
    vm.nWithIt = function () { var n = 0; vm.withIt().forEach(function (l) { n += l.before.length + l.after.length; }); return n; };

    /* ── Requirements ── */
    function loadReqs() {
        if (!vm.policy) {
            McCrsData.pilotChecks(vm.club).then(function (d) {
                if (d && d.success !== false) { vm.policy = d.policy || 'allow'; var p = K.POLICY.filter(function (x) { return x[0] === vm.policy; })[0]; vm.policyWord = p ? p[1].toLowerCase() : ''; }
            });
        }
        return McCrsData.requirements(vm.club, vm.cid).then(function (d) {
            vm.ps.use(d);
            if (!d || d.success === false) { vm.reqErr = K.err(d, 'The requirements could not be read.'); return d; }
            vm.reqs = d; vm.reqErr = null;
            vm.examOpts = vm.examList(); vm.qOpts = vm.qList();
            /* 25 Nov drawing (both dialogs): "Of what" = the kinds of flying, then this course's flight tags */
            vm.hrsList = McCrsPs.ofList((d.choices && d.choices.tags) || []);
            vm.testList = McCrsPs.testRows((d.choices && d.choices.tests) || [], null);
            return d;
        });
    }
    vm.loadReqs = loadReqs;
    vm.policyWord = '';
    vm.policyIc = function () { var p = K.POLICY.filter(function (x) { return x[0] === vm.policy; })[0]; return p ? p[2] : 'fa-plane-departure'; };
    vm.toChecks = function () { $state.go('dashboard.v2.mc_courses', { tab: 'pilot_checks' }); };
    vm.soloNamed = function () { return (vm.lessons || []).some(function (l) { return /solo/i.test(l.title); }); };
    vm.lessonN = function (id) { for (var i = 0; i < (vm.lessons || []).length; i++) { if (vm.lessons[i].id === id) { return i + 1; } } return ''; };
    vm.reqDetail = function (x) {
        var L = x.links || {};
        if (x.detail) { return x.detail; }   // the server's sentence (28 Nov 2026), the same as the solo card's
        if (x.kind === 'medical') { return 'Accepts ' + ((L.classes || []).map(function (c) { return c.title; }).join(', ') || 'any medical'); }
        if (x.kind === 'age') { return 'At least ' + L.min_age + ' years old on the day'; }
        if (x.kind === 'licence') { return 'Holds ' + L.licence + (L.rating ? ' with a valid ' + L.rating + ' rating' : '') + ', checked by the club'; }
        if (x.kind === 'exam') { return (L.exam ? L.exam.title : 'An exam') + (L.min_score ? ', ' + L.min_score + '% or more' : ', passed'); }
        if (x.kind === 'questionnaire') { return (L.questionnaire ? L.questionnaire.title : 'No questionnaire chosen') + (L.review ? ', marked passed by an instructor' : ', submitted') + (L.min_score ? ', ' + L.min_score + '% or more' : ''); }
        if (x.kind === 'hours') { var h = K.HRS.filter(function (z) { return z[0] === L.hours_of; })[0]; return 'At least ' + L.min_hours + ' h ' + (h ? h[1] : '') + (L.hours_since === 'licence' ? ', since their licence was issued' : ''); }
        if (x.kind === 'lessons') { return 'Every lesson of ' + (vm.c ? vm.c.short : 'the course') + ' signed off'; }
        return x.description || 'An instructor signs it off for each student';
    };
    vm.reqAuto = function (x) {
        var h = K.HRS.filter(function (z) { return z[0] === x.hours_of; })[0];
        if (x.kind === 'hours' && (String(x.hours_of).indexOf('tag:') === 0 || x.hours_since === 'course')) {
            return parseFloat(x.min_hours) > 0 ? String(Math.round(parseFloat(x.min_hours) * 10) / 10) + ' h ' + McCrsPs.ofWords(x.hours_of, vm.reqs && vm.reqs.choices.tags) + McCrsPs.sinceWords(x.hours_since, 1) : '';
        }
        var ex = (vm.reqs && vm.reqs.choices.exams || []).filter(function (e) { return String(e.id) === String(x.exam_id); })[0];
        var q = (vm.reqs && vm.reqs.choices.questionnaires || []).filter(function (e) { return String(e.id) === String(x.questionnaire_id); })[0];
        return x.kind === 'medical' ? 'Medical certificate' : x.kind === 'age' ? (parseInt(x.min_age, 10) || 16) + ' or older' : x.kind === 'licence' ? (x.rating ? 'Valid ' + x.licence + ' with a valid ' + x.rating + ' rating' : 'Holds a ' + x.licence)
            : x.kind === 'exam' ? (ex ? ex.title + ' exam' : '') : x.kind === 'questionnaire' ? (q ? q.title : '') : x.kind === 'hours' ? (x.min_hours || 0) + ' hours ' + (h ? h[1] : '') + (x.hours_since === 'licence' ? ' since the licence' : '')
            : x.kind === 'lessons' ? 'Every lesson signed off' : x.kind === 'skill_test' ? vm.testTitle(x.test) : '';
    };
    vm.testTitle = function (k) { var t = ((vm.reqs && vm.reqs.choices.tests) || []).filter(function (z) { return z.key === k; })[0]; return t ? t.title : ''; };
    vm.reqOn = function (x) {
        McCrsData.reqPut(vm.club, x.id, { course_id: vm.cid, active: x.active ? 1 : 0 }).then(function (d) {
            if (!d || d.success === false) { x.active = !x.active; K.failed(d); return; }
            ToastService.success(x.name + (x.active ? ' is asked for again' : ' is no longer asked for'), '');
            loadReqs(); load(true);
        });
    };
    vm.reqDel = function (x) {
        if (vm.ask !== 'req:' + x.id) { vm.ask = 'req:' + x.id; return; }
        McCrsData.reqDel(vm.club, x.id, vm.cid).then(function (d) {
            vm.ask = null;
            if (!d || d.success === false) { K.failed(d, 'Not deleted'); return; }
            ToastService.success('Requirement deleted', '');
            loadReqs(); load(true);
        });
    };
    vm.reqSeed = function () {
        McCrsData.usual(vm.club, vm.cid).then(function (d) {
            if (!d || d.success === false) { K.failed(d, 'Nothing was added'); return; }
            ToastService.success(d.added && d.added.length ? 'Added: ' + d.added.map(function (a) { return a.name; }).join(', ') : (d.message || 'The usual ones are already there.'), '');
            loadReqs(); load(true);
        });
    };
    vm.minStep = function (n) {
        var cur = vm.c.minimum_hours || 0, v = cur + n;
        v = v <= 0 ? null : v;
        McCrsData.updateCourse(vm.club, vm.cid, { minimum_hours: v }).then(function (d) {
            if (!d || d.success === false) { K.failed(d); return; }
            vm.c.minimum_hours = v;
        });
    };

    /* ── the editable lists of this course (exams, flight tags, instruction prices, one-off fees) ── */
    function res(d) { return d && d.success !== false ? { ok: true } : { ok: false, field: d && d.field, message: K.err(d) }; }
    function after(p) { return p.then(function (d) { var r = res(d); if (r.ok) { load(true); } else { ToastService.handledInline(); } return r; }); }
    function buildLists() {
        var d = vm.d;
        vm.examRows = (d.exams || []).map(function (e) { return { id: e.id, t: e.title, d: e.description, pass: e.pass_mark, price: e.price }; });
        vm.tagRows = (d.tags || []).map(function (t) { return { id: t.id, t: t.title, k: t.counts_as || '' }; });
        vm.L = {
            exams: { key: 'exams-' + vm.cid, noun: 'exam', add: 'Add an exam', blank: { t: '', d: '', pass: '75', price: null }, readonly: !vm.m,
                cols: [{ k: 't', label: 'Exam', w: '1.5fr', req: 1, ph: 'Air Law' }, { k: 'pass', label: 'Pass mark', w: '110px', type: 'pct', ph: '75' }, { k: 'price', label: 'Price', w: '130px', type: 'money', none: 'Course price', ph: 'Course price' }],
                gone: function () { return 'Results already entered for it stay on students’ records.'; }, empty: 'No written exams on this course.',
                save: function (x, row) {
                    var body = { club_id: vm.club, course_id: vm.cid, title: x.t, description: x.d || '', price: x.price, pass_mark_percent: x.pass == null ? 75 : Math.round(x.pass) };
                    if (row) { body.id = row.id; return after(McCrsData.examPut(body)); }
                    return after(McCrsData.examAdd(body));
                },
                del: function (row) { return after(McCrsData.examDel(row.id)); } },
            tags: { key: 'tags-' + vm.cid, noun: 'flight tag', add: 'Add a flight tag', blank: { t: '', k: '' }, readonly: !vm.m,
                cols: [{ k: 't', label: 'Tag', w: '1.3fr', req: 1, ph: 'Navigation' }].concat(d.tag_kinds ? [{ k: 'k', label: 'On the course certificate it counts as', w: '1.2fr', type: 'pick', noun: 'total', icon: 'fa-tags', list: K.pickList(K.TAGK) }] : []),
                /* 28 Nov 2026 (package solo, b16): deleting a tag a requirement counts hours by asks first, naming them */
                gone: function (row) {
                    var uses = tagUses(row);
                    return 'Time already tagged with it stays on the flights but stops showing as a total.' + (uses.length ? ' ' + (uses.length === 1 ? 'The requirement “' + uses[0] + '” counts hours by it' : 'The requirements ' + uses.map(function (u) { return '“' + u + '”'; }).join(', ') + ' count hours by it') + ': once it is deleted, ' + (uses.length === 1 ? 'that requirement' : 'they') + ' can never be met.' : '');
                }, empty: 'No flight tags: every hour on this course is one total.',
                save: function (x, row) {
                    var body = { title: x.t }; if (d.tag_kinds) { body.counts_as = x.k || ''; }
                    return after(row ? McCrsData.tagPut(vm.club, row.id, body) : McCrsData.tagAdd(vm.club, vm.cid, body));
                },
                del: function (row) { return after(McCrsData.tagDel(vm.club, row.id, tagUses(row).length > 0)).then(function (r) { if (r.ok) { loadReqs(); } return r; }); } }
            /* instruction types and prices, one-off fees: <ipr-course-prices> (js/v2/mc_prices), the Prices page's own rows */
        };
    }

    /* the requirements (any moment) that count hours by a flight tag */
    function tagUses(row) {
        var out = [], g = (vm.reqs && vm.reqs.groups) || {};
        ['start', 'solo', 'finish'].forEach(function (w) { (g[w] || []).forEach(function (x) { if (x.links && x.links.hours_tag && +x.links.hours_tag.id === +row.id) { out.push(x.name); } }); });
        ((vm.reqs && vm.reqs.lessons) || []).forEach(function (L) { (L.rows || []).forEach(function (x) { if (x.links && x.links.hours_tag && +x.links.hours_tag.id === +row.id) { out.push(x.name); } }); });
        return out;
    }

    /* ── Students ── */
    function loadStudents() {
        return McCrsData.students(vm.club, vm.cid).then(function (d) {
            if (!d || d.success === false) { vm.stErr = K.err(d, 'The students could not be read.'); return; }
            vm.stErr = null;
            vm.st = d;
            vm.roster = (d.on || []).concat(d.finished || [], d.left || []);
            vm.teachers = McPickLists.people((d.teachers || []).map(function (t) {
                return { v: String(t.user_id), name: t.name, sub: t.teaches_course ? 'Teaches ' + (vm.c ? vm.c.short : 'it') : 'Instructor', instructor: { code: t.initials, colour: t.colour || undefined } };
            }));
            vm.stuIns = {};
            vm.roster.forEach(function (r) { vm.stuIns[r.enrolment_id] = r.instructor ? String(r.instructor.user_id) : ''; r._ex = r.exams ? examLine(r) : null; });
            vm.stiles = vm.stuTiles();
        });
    }
    /* the opened row's "Written exams" line (courses.html examLine): "Written exams: 1 of 2 passed", the last two passes, a result that is
       not a pass yet, or "None on file yet" (29 Nov 2026, Fable 5.2: the line never said a result). r.exams = the server's, admins only */
    function examLine(r) {
        var of = ((vm.d && vm.d.exams) || []).length, res = (r.exams || []).slice().sort(function (a, b) { return String(a.on || '') < String(b.on || '') ? -1 : 1; });
        var got = res.filter(function (x) { return x.pass; }), no = res.filter(function (x) { return !x.pass; });
        var said = function (x) { return x.title + (x.pct != null ? ' ' + x.pct + '%' : x.pass ? ' passed' : '') + (x.on ? ', ' + McFmt.date(x.on) : '') + (x.away ? ', sat elsewhere' : ''); };
        var bits = (got.length > 2 ? [K.plural(got.length - 2, 'earlier one')] : []).concat(got.slice(-2).map(said), no.map(function (x) { return said(x) + ': not a pass'; }));
        return { t: 'Written exams: ' + got.length + ' of ' + of + ' passed', s: bits.length ? bits.join(' · ') : 'None on file yet', all: of > 0 && got.length >= of };
    }
    vm.hasCharged = function (r) { return (r.fees || []).some(function (f) { return f.status === 'charged'; }); };
    vm.loadStudents = loadStudents;
    var SF = { on: function (r) { return r.status === 'on'; }, noins: function (r) { return r.status === 'on' && !r.instructor; }, done: function (r) { return r.status === 'finished'; }, left: function (r) { return r.status === 'left'; } };
    vm.scnt = function (k) { return (vm.roster || []).filter(SF[k]).length; };
    vm.schips = function () { return M('schips', ['on', 'noins', 'done', 'left'].filter(function (k) { return k === 'on' || vm.scnt(k); }).map(function (k) { return [k, k === 'noins' ? 'No instructor yet' : k === 'done' ? 'Finished' : K.STU[k][1]]; })); };
    vm.sshown = function () {
        var q = String(vm.sq || '').trim().toLowerCase();
        return (vm.roster || []).filter(function (r) { return (SF[vm.sf] || SF.on)(r) && (!q || String(r.name).toLowerCase().indexOf(q) > -1); });
    };
    vm.stuToggle = function (r) { vm.stu = vm.stu === r.enrolment_id ? null : r.enrolment_id; vm.ask = null; };
    vm.stuSub = function (r) {
        // 28 Nov 2026 (package skilltests, CONTRACT §2.3): a course finished by the skill test's Pass says so
        if (r.status === 'finished' && +r.finished_skill_test_id) { return 'Completed ' + McFmt.date(r.finished_at) + ' · skill test passed'; }
        if (r.status === 'finished') { return 'Finished ' + McFmt.date(r.finished_at); }
        if (r.status === 'left') { return 'Left ' + McFmt.date(r.left_at) + (r.left_reason ? ' · ' + r.left_reason : ''); }
        var next = (vm.lessons || [])[r.signed];
        return next ? 'Up next: ' + next.name : vm.lessons && vm.lessons.length ? 'Every lesson signed off' : 'Enrolled ' + McFmt.date(r.since);
    };
    vm.pct = function (r) { return r.of ? Math.round(100 * r.signed / r.of) : 0; };
    vm.sinceLine = function (r) {
        var v = K.VIA[r.via || 'manager'] || 'by';
        return 'Enrolled ' + McFmt.date(r.since) + ' ' + v + (r.via === 'booking' || r.via === 'self' ? '' : ' ' + (r.enrolled_by ? r.enrolled_by.name : ''));
    };
    vm.stuTiles = function () {
        var on = vm.scnt('on'), no = vm.scnt('noins'), done = vm.scnt('done'), left = vm.scnt('left');
        var pre = (vm.st && (vm.st.on || [])[0] && vm.st.on[0].pre) ? vm.st.on[0].pre.of : 0, preDone = (vm.st ? vm.st.on || [] : []).filter(function (r) { return r.pre && r.pre.of && r.pre.done >= r.pre.of; }).length;
        return [{ k: 'Enrolled', icon: 'fa-user-graduate', v: on, s: 'On the course now', tone: 'progress' },
            { k: 'With an instructor', icon: 'fa-chalkboard-teacher', v: (on - no) + ' of ' + on, s: no ? K.plural(no, 'student') + ' with nobody yet' : 'Everyone has one', tone: no ? 'attn' : '' }]
            .concat(pre ? [{ k: 'Before the course', icon: 'fa-sign-in-alt', v: preDone + ' of ' + on, s: 'Have done everything that comes before it' }] : [])
            .concat([{ k: 'Finished', icon: 'fa-flag-checkered', v: done, s: left ? K.plural(left, 'student') + ' left without finishing' : 'Nobody has left without finishing' }]);
    };
    vm.setIns = function (r, v) {
        McCrsData.enrolmentPut(vm.club, r.enrolment_id, { instructor_id: +v || 0 }).then(function (d) {
            if (!d || d.success === false) { K.failed(d); vm.stuIns[r.enrolment_id] = r.instructor ? String(r.instructor.user_id) : ''; return; }
            var t = (vm.st.teachers || []).filter(function (x) { return String(x.user_id) === String(v); })[0];
            r.instructor = t ? { user_id: t.user_id, name: t.name, initials: t.initials, colour: t.colour } : null;
            vm.stiles = vm.stuTiles();
            ToastService.success(t ? t.name + ' is ' + r.name + '’s instructor on ' + vm.c.short : r.name + ' has no instructor yet', '');
        });
    };
    vm.finish = function (r, confirmIt) {
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.finish(vm.club, r.enrolment_id, confirmIt ? { confirm: true } : {}).then(function (d) {
            vm.busy = false;
            if (d && d.error === 'CONFIRM_REQUIRED') { vm.ask = 'fin:' + r.enrolment_id; vm.finOpen = d.open || []; vm.finMsg = d.message; ToastService.handledInline(); return; }
            if (!d || d.success === false) { K.failed(d); return; }
            vm.ask = null; vm.stu = null;
            ToastService.success(r.name + ' has finished ' + vm.c.short + ', dated today', '');
            loadStudents(); load(true);
        });
    };
    vm.leave = function (r) {
        if (vm.ask !== 'stu:' + r.enrolment_id) { vm.ask = 'stu:' + r.enrolment_id; return; }
        McCrsData.leave(vm.club, r.enrolment_id, {}).then(function (d) {
            if (!d || d.success === false) { K.failed(d); return; }
            vm.ask = null; vm.stu = null;
            ToastService.success(r.name + ' is off the course. Their records stay.', '');
            loadStudents(); load(true);
        });
    };
    vm.backOn = function (r) {
        McCrsData.back(vm.club, r.enrolment_id).then(function (d) {
            if (!d || d.success === false) { K.failed(d); return; }
            vm.stu = null;
            ToastService.success(r.name + ' is back on the course', '');
            loadStudents(); load(true);
        });
    };
    vm.records = function (r) { $state.go('dashboard.manage_user.student_records', { club_id: vm.club, student_id: r.user_id, course_id: vm.cid }); };
    vm.canInvoice = function () { return McRoles.can('accounting', vm.club) || McRoles.can('ops', vm.club); };
    vm.invoice = function (f) { if (f.invoice) { $state.go('dashboard.v2.mc_invoices', { open: f.invoice.id }); } };
    vm.feeWords = function (f) {
        // enrolled by a booking: the fee is invoiced after their first flight on the course (owner's answer to Q3, 21 Nov 2026)
        if (f.status === 'pending') { return 'Invoiced after their first flight on the course (enrolled by a booking ' + McFmt.date(f.on) + ')'; }
        return 'Invoice ' + (f.invoice ? f.invoice.number : '') + ', raised ' + McFmt.date(f.on) + (f.status === 'refunded' ? ' · refunded ' + McFmt.date(f.refunded_at) + (f.refunded_by ? ' by ' + (f.refunded_by.name || f.refunded_by) : '') : f.status === 'left_off' ? ' · left off' : '');
    };
    vm.refund = function (r, f) {
        if (vm.ask !== 'fee:' + f.id) {
            vm.ask = 'fee:' + f.id;
            // return to source (owner, 21 Nov 2026): where it goes — the card, the account credit, both, or a credit against the
            // invoice — is the server's sentence, said before "Refund it" (never worked out here)
            vm.feePlan = null; vm.feePlanFor = f.id;
            McCrsData.refundPlan(vm.club, f.id).then(function (d) { if (vm.feePlanFor === f.id) { vm.feePlan = d && d.success !== false && d.words ? d : null; } });
            return;
        }
        if (vm.busy) { return; }
        vm.busy = true;
        McCrsData.refund(vm.club, f.id, {}).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, d && d.error === 'ALREADY_REFUNDED' ? 'Already refunded' : 'Not refunded'); loadStudents(); return; }
            vm.ask = null;
            ToastService.success(K.money(f.amount) + ' refunded to ' + r.name, d.message || '');
            loadStudents();
        });
    };
    /* the club's booking rule (Q64, 21 Nov 2026): "Members book lessons only on courses they are enrolled on" lives in Settings
       (the Students read carries it as booking_rule {ready, enrolled_only}); this opens that one setting */
    vm.toBookingRule = function () { $state.go('dashboard.v2.mc_settings', { '#': 'enrolled-courses-only' }); };
    /* the course's own switches on the Students tab */
    vm.setJoin = function () {
        var v = !!vm.st.open_join;
        McCrsData.updateCourse(vm.club, vm.cid, { open_join: v ? 1 : 0 }).then(function (d) {
            if (!d || d.success === false) { vm.st.open_join = !v; K.failed(d); return; }
            ToastService.success(v ? 'Members can start ' + vm.c.short + ' themselves' : 'Members can’t start ' + vm.c.short + ' alone', '');
        });
    };
    vm.setRead = function (v) {
        if (vm.st.syllabus_readers === v) { return; }
        var was = vm.st.syllabus_readers;
        vm.st.syllabus_readers = v;
        McCrsData.updateCourse(vm.club, vm.cid, { syllabus_readers: v }).then(function (d) {
            if (!d || d.success === false) { vm.st.syllabus_readers = was; K.failed(d); return; }
            ToastService.success(v === 'everyone' ? 'Every member can read ' + vm.c.short + ' now' : 'Only the students enrolled on ' + vm.c.short + ' can read it now', '');
        });
    };
    vm.feeTotal = function () { var t = 0; ((vm.st && vm.st.fees_on_course) || []).forEach(function (f) { t += +f.amount || 0; }); return t; };
    vm.feeList = function () { return ((vm.st && vm.st.fees_on_course) || []).map(function (f) { return f.title + ' ' + K.money(f.amount); }).join(', '); };
    /* Enrol: from the loose list (no fee: straight away; a fee: the dialog, so the charge is seen first) */
    vm.enrolLoose = function (rows) {
        var ids = rows.map(function (r) { return String(r.user_id); });
        if ((vm.st.fees_on_course || []).length) { vm.openDlg('enrol', { ids: ids, pre: rows }); return; }
        doEnrol({ user_ids: ids.map(Number) }, ids.length);
    };
    function doEnrol(body, n) {
        vm.busy = true;
        return McCrsData.enrol(vm.club, vm.cid, body).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { if (vm.dlg && vm.dlg.k === 'enrol') { vm.x.err = K.err(d, 'Nobody was enrolled.'); ToastService.handledInline(); } else { K.failed(d, 'Nobody was enrolled'); } return false; }
            var flagged = (d.results || []).filter(function (x) { return x.open && x.open.length; }).length;
            ToastService.success(K.plural(d.enrolled != null ? d.enrolled : n, 'student') + ' enrolled on ' + vm.c.short + '.', flagged ? K.plural(flagged, 'student') + ' don’t meet what Before starting asks yet: flagged for their instructor.' : '');
            vm.sf = 'on';
            loadStudents(); load(true);
            return true;
        });
    }
    vm.memberSearch = McPickLists.memberSearch(vm.club);
    vm.enrolSearch = function (q) {
        return vm.memberSearch(q).then(function (r) {
            var on = {}; (vm.roster || []).forEach(function (x) { if (x.status === 'on') { on[String(x.user_id)] = 1; } });
            (r.items || []).forEach(function (it) { if (on[it.v]) { it.off = 'Already on ' + vm.c.short; } });
            return r;
        });
    };
    vm.starts = function () {
        var t = McFmt.today(), d = McFmt.pd(t), mon = McFmt.addDays(t, ((8 - d.getDay()) % 7) || 7), first = McFmt.ymd(new Date(d.getFullYear(), d.getMonth() + 1, 1));
        return M('starts', [['today', 'Today'], [mon, McFmt.day(mon)], [first, McFmt.date(first).replace(/ \d{4}$/, '')]]);
    };

    /* ── dialogs ── */
    vm.openDlg = function (k, arg) {
        vm.ask = null;
        vm.dlg = { k: k, arg: arg || null };
        var c = vm.c;
        if (k === 'les') {
            var last = vm.lessons.length ? vm.lessons[vm.lessons.length - 1].phase : '';
            vm.x = { code: '', title: '', kind: 'dual', phase: last || '', err: false };
        } else if (k === 'about') {
            vm.x = { title: c.title, short: c.short_title || '', desc: c.description || '', gives: c.checkout_type || '', err: false };
            if (!vm.types.length) {
                McFleet.list(vm.club).then(function (rows) {
                    var seen = {}; vm.types = [];
                    (rows || []).forEach(function (p) { if (p.type && !seen[p.type]) { seen[p.type] = 1; vm.types.push(p.type); } });
                    vm.typeList = vm.types.map(function (t) { return { v: t, t: 'Checks the student out on the ' + t, ic: 'fa-plane', q: t }; });
                });
            }
        } else if (k === 'stop' || k === 'delc') {
            vm.x = { sure: false, imp: null, rows: deltaRows(k, null) };
            McCrsData.impact(vm.club, vm.cid).then(function (d) { if (d && d.success !== false && vm.dlg && vm.dlg.k === k) { vm.x.imp = d; vm.x.rows = deltaRows(k, d); } });
        } else if (k === 'req') {
            var ex = arg.row;
            vm.x = ex ? { id: ex.id, moment: ex.moment, kind: ex.kind, name: ex.name, description: ex.description, active: ex.active,
                classes: (ex.links.classes || []).map(function (c2) { return c2.id; }), exam_id: ex.links.exam ? String(ex.links.exam.id) : '', questionnaire_id: ex.links.questionnaire ? String(ex.links.questionnaire.id) : '',
                review: ex.links.review ? 1 : 0, min_score: ex.links.min_score != null ? String(ex.links.min_score) : '', min_age: ex.links.min_age != null ? String(ex.links.min_age) : '16',
                licence: ex.links.licence || 'PPL(A)', rating: ex.links.rating || '', min_hours: ex.links.min_hours != null ? String(ex.links.min_hours) : '',
                hours_of: ex.links.hours_of === 'tag' && ex.links.hours_tag ? 'tag:' + ex.links.hours_tag.id : (ex.links.hours_of || 'total'), hours_since: ex.links.hours_since || 'any', test: ex.links.test || 'ppl', err: null }
                : { moment: arg.moment, kind: 'signoff', name: '', description: '', classes: (vm.reqs.choices.classes || []).filter(function (m) { return !/declaration/i.test(m.title); }).map(function (m) { return m.id; }),
                    exam_id: '', questionnaire_id: '', review: 1, min_score: '', min_age: '16', licence: 'PPL(A)', rating: '', min_hours: '', hours_of: 'total', hours_since: 'any', test: 'ppl', err: null };
            /* who examines each test at the club (examiners' read), for the "Which test" rows */
            if (!vm.exCounts && vm.reqs) {
                vm.exCounts = {};
                $q.when(McCrsData.examinerCounts ? McCrsData.examinerCounts(vm.club) : null).then(function (d) {
                    if (d && d.success !== false && d.counts) { vm.exCounts = d.counts; vm.testList = McCrsPs.testRows((vm.reqs.choices && vm.reqs.choices.tests) || [], d.counts); }
                });
            }
        } else if (k === 'enrol') {
            vm.x = { ids: arg && arg.ids ? arg.ids.slice() : [], from: 'today', ins: '', fee: 1, email: 1, err: '' };
            if (!vm.reqs) { loadReqs(); }
        }
    };
    vm.closeDlg = function () { if (vm.busy) { return; } vm.dlg = null; if (vm.sl.dlg) { vm.slClose(); } };
    /* add a lesson (lessonDlg 'les') */
    vm.phaseList = function () {
        return vm.phases.filter(function (p) { return p.name; }).map(function (p) { return { v: p.name, t: p.name, s: K.plural(p.ls.length, 'lesson') }; });
    };
    vm.addLesson = function () {
        var x = vm.x;
        if (vm.busy) { return; }
        if (!String(x.title || '').trim()) { x.err = true; return; }
        vm.busy = true;
        McCrsData.lessonAdd(vm.club, { course_id: vm.cid, title: x.title.trim(), code: String(x.code || '').trim(), kind: x.kind, phase: x.phase || '' }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { if (d && d.field) { x.err = d.field === 'title'; x.msg = K.err(d); ToastService.handledInline(); return; } K.failed(d, 'The lesson was not added'); return; }
            vm.dlg = null;
            ToastService.success((x.code ? x.code + ' · ' : '') + x.title.trim() + ' added as lesson ' + (vm.lessons.length + 1), '');
            $state.go('dashboard.v2.mc_lesson', { course_id: vm.cid, lesson_id: d.lesson_id, tab: 'items' });
        });
    };
    /* Course details (rulesDlg 'about') */
    vm.saveAbout = function () {
        var x = vm.x;
        if (vm.busy) { return; }
        if (!String(x.title || '').trim()) { x.err = true; return; }
        vm.busy = true;
        McCrsData.updateCourse(vm.club, vm.cid, { title: x.title.trim(), short_title: String(x.short || '').trim(), description: x.desc || '', checkout_type: x.gives || '' }).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { if (d && d.field) { x.err = d.field === 'title'; x.ferr = d.field; x.msg = K.err(d); ToastService.handledInline(); return; } K.failed(d); return; }
            vm.dlg = null;
            ToastService.success('Course details saved', '');
            load(true);
        });
    };
    vm.stopIt = function () {
        vm.busy = true;
        McCrsData.stop(vm.club, vm.cid).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { K.failed(d, 'Still offered'); return; }
            vm.dlg = null;
            ToastService.success(vm.c.short + ' is no longer offered.', vm.c.enrolled ? K.plural(vm.c.enrolled, 'student') + ' already on it carry on.' : '');
            load(true);
        });
    };
    vm.offerIt = function () {
        McCrsData.offer(vm.club, vm.cid).then(function (d) {
            if (!d || d.success === false) { K.failed(d); return; }
            ToastService.success(vm.c.short + ' is offered again, at the end of your courses', '');
            load(true);
        });
    };
    vm.delIt = function () {
        if (!vm.x.sure || vm.busy) { return; }
        vm.busy = true;
        McCrsData.delCourse(vm.club, vm.cid).then(function (d) {
            vm.busy = false;
            if (d && d.error === 'IN_USE') { vm.x.inUse = K.err(d); vm.x.imp = d.impact || vm.x.imp; ToastService.handledInline(); return; }
            if (!d || d.success === false) { K.failed(d, 'Not deleted'); return; }
            vm.dlg = null;
            ToastService.success(vm.c.short + ' deleted.', '');
            $state.go('dashboard.v2.mc_courses');
        });
    };
    /* "What this changes" (mc-delta rows are worked out once: the piece binds them by reference) */
    function deltaRows(k, imp) {
        var c = vm.c, on = imp ? imp.enrolled : c.enrolled, ahead = imp ? imp.bookings_ahead : c.bookings_ahead, rec = imp ? imp.with_records : c.records_people, n = vm.lessons.length;
        if (k === 'stop') {
            return [['Anyone new', '', 'Can’t be put on it: it leaves the course lists'],
                ['Students already on it', '', on ? K.plural(on, 'student') + ' keep it. Their bookings, new lessons and records carry on' : 'Nobody is on it'],
                ['Bookings ahead', '', ahead ? K.plural(ahead, 'booking') + ' stay as they are' : 'None'],
                ['Its lessons, reading, questionnaires, exams and checks', '', 'Kept exactly as they are'],
                ['On the Courses page', '', 'It moves under “No longer offered”, where it can be offered again']];
        }
        return [['Its lessons', '', n ? K.plural(n, 'lesson') + ', their objectives and briefs go with it' : 'None to delete'],
            ['Students with records on it', '', rec ? K.plural(rec, 'student') + ' keep their records, to read only' : 'None'],
            ['Future bookings on it', '', ahead ? K.plural(ahead, 'booking') + ' keep the course, but no new record can be filed on it' : 'None'],
            ['Questionnaires, reading, exams, prices', '', 'Not deleted. They stay in the club, no longer listed anywhere'],
            ['Its requirements', '', 'They go with it']];
    }
    /* a requirement (rulesDlg 'req') */
    vm.reqKinds = function () {
        var allowed = (vm.reqs && vm.reqs.choices && vm.reqs.choices.kinds) || null;
        return M('reqKinds:' + (vm.x && vm.x.moment), K.CHK_ORDER.filter(function (k) { return (k !== 'lessons' || vm.x.moment === 'finish') && (k !== 'skill_test' || !allowed || allowed.indexOf('skill_test') > -1); }));
    };
    vm.reqKind = function (k) { if (vm.x.id) { return; } vm.x.kind = k; vm.x.err = null; };
    vm.reqClass = function (id) { var a = vm.x.classes, i = a.indexOf(id); if (i > -1) { a.splice(i, 1); } else { a.push(id); } };
    vm.licList = K.pickList(K.LICS.map(function (l) { return [l, l]; }));
    vm.ratList = K.pickList(K.RATS.map(function (r) { return [r[0], r[1]]; }));
    vm.hrsList = McCrsPs.ofList([]);
    vm.sinceList = McCrsPs.SINCE_LIST;   // 25 Nov drawing: "Since they started this course" in both dialogs
    vm.examList = function () { return ((vm.reqs && vm.reqs.choices.exams) || []).map(function (e) { return { v: String(e.id), t: e.title, s: e.pass_mark ? 'Pass mark ' + e.pass_mark + '%' : '' }; }); };
    vm.qList = function () { return ((vm.reqs && vm.reqs.choices.questionnaires) || []).map(function (q) { return { v: String(q.id), t: q.title, s: q.published === false ? 'A draft' : '' }; }); };
    vm.saveReq = function () {
        var x = vm.x;
        if (vm.busy) { return; }
        if (x.kind === 'age' && !(parseInt(x.min_age, 10) > 0)) { x.err = 'min_age'; return; }
        if (x.kind === 'hours' && !(parseFloat(x.min_hours) > 0)) { x.err = 'min_hours'; return; }
        if (x.kind === 'exam' && !x.exam_id) { x.err = 'exam_id'; return; }
        if (x.kind === 'questionnaire' && !x.questionnaire_id) { x.err = 'questionnaire_id'; return; }
        var nm = String(x.name || '').trim() || vm.reqAuto(x);
        if (!nm) { x.err = 'name'; return; }
        var body = { course_id: vm.cid, moment: x.moment, kind: x.kind, name: nm, description: x.kind === 'signoff' ? (x.description || '') : '' };
        if (x.kind === 'medical') { body.classes = x.classes; }
        if (x.kind === 'age') { body.min_age = parseInt(x.min_age, 10); }
        if (x.kind === 'licence') { body.licence = x.licence; body.rating = x.rating || ''; }
        if (x.kind === 'exam') { body.exam_id = +x.exam_id; body.min_score = x.min_score; }
        if (x.kind === 'questionnaire') { body.questionnaire_id = +x.questionnaire_id; body.review = x.review ? 1 : 0; body.min_score = x.min_score; }
        if (x.kind === 'hours') {
            body.min_hours = parseFloat(x.min_hours); body.hours_since = x.hours_since;
            if (String(x.hours_of).indexOf('tag:') === 0) { body.hours_of = 'tag'; body.hours_tag_id = +String(x.hours_of).slice(4); } else { body.hours_of = x.hours_of; }
        }
        if (x.kind === 'skill_test') { if (!x.test) { x.err = 'test'; return; } body.test = x.test; }
        vm.busy = true;
        (x.id ? McCrsData.reqPut(vm.club, x.id, body) : McCrsData.reqAdd(vm.club, vm.cid, body)).then(function (d) {
            vm.busy = false;
            if (!d || d.success === false) { x.err = (d && d.field) || '_'; x.msg = K.err(d); ToastService.handledInline(); return; }
            vm.dlg = null;
            ToastService.success(x.id ? 'Requirement saved' : nm + ' added ' + K.WHEN[x.moment][0].toLowerCase() + ', for ' + vm.c.short + ' only', '');
            loadReqs(); load(true);
        });
    };
    /* Enrol students */
    vm.enrolSave = function () {
        var x = vm.x;
        if (!x.ids.length || vm.busy) { return; }
        var body = { user_ids: x.ids.map(Number), since: x.from, fee: x.fee ? 1 : 0, email: x.email ? 1 : 0 };
        if (x.ins) { body.instructor_id = +x.ins; }
        doEnrol(body, x.ids.length).then(function (ok) { if (ok) { vm.dlg = null; } });
    };
    vm.startNotes = function () { return ((vm.reqs && vm.reqs.groups && vm.reqs.groups.start) || []).filter(function (z) { return z.active; }).map(function (z) { return z.name; }).join(' · '); };
    vm.insName = function (v) { var t = ((vm.st && vm.st.teachers) || []).filter(function (x) { return String(x.user_id) === String(v); })[0]; return t ? String(t.name).split(' ')[0] : ''; };

    function onKey(e) {
        if ((e.key === 'Escape' || e.keyCode === 27) && (vm.dlg || vm.sl.dlg) && !$window.document.querySelector('.ta-combo--open') && !$window.document.querySelector('.ta-docfull')) { $scope.$evalAsync(vm.closeDlg); }
    }
    $document[0].addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { $document[0].removeEventListener('keydown', onKey); });
}
