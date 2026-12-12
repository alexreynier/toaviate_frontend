/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   The brief into the book-out, as one flow (prefix bfl-) · 28 Nov 2026 build · OWNER: package brief.
   Contract: mockups/v2-build/b28/CONTRACT.md §2.2, §5.7, §11. Design: mockups/instructor-dashboard/brief-to-book-out.html
   (brief-flow-world.js, brief-flow-ui.js, brief-flow-notes.js, css/instructor-brief-flow.css), approved 27 Nov 2026.
   Backend: mockups/v2-build/b28/brief-be.md (E4–E8) + solo's POST / DELETE solo_requirements/authorise.

   "Might Laura go solo today?" — the question, its answer and the explicit authorisation, the SAME on the brief (the one box
   "Before this lesson and a first solo") and on the v2 book-out (its own solo step, reached without a brief). The RECORDED
   answer (POST solo_requirements/authorise) is the server's truth; a Yes is recorded only with the tick.

   BriefFlowData
     authorise(body) / takeBack(id)        POST / DELETE solo_requirements/authorise (solo's endpoints)
     openSheets(uid)                       GET plane_log_sheets/incomplete/{uid} (the booked-out page's "Book in when you land")
     hand(key, v) / take(key)              this tab's hand-offs (sessionStorage): 'briefed:<booking>' (the book-out says
                                           "Briefed" once it has opened), 'back:<booking>' (the brief's "Back from the book-out"
                                           note), 'home' (the dashboard row that flashes once)
     jump(v, root)                         the one box's jump: the row to the middle of the screen, focused, marked once
                                           (.ta-flash--brand, put on and taken off here, never through the state)
     soloPill(m)                           [tone, word, icon] of a potential solo ("Not answered" · "Dual only" · "To authorise" ·
                                           "Authorised")
     solo(o)                               the model both pages draw (below)
   <bfl-solo m where part list-always>     the segment, the line under it and the shared list (<prs-view>) with the authorisation
                                           as its last row; <prs-unset> + the authorisation alone when the course sets nothing
   <bfl-sum m on-dual>                     the ONE line of the lesson card: what is missing, each missing thing a link to its row
   <bfl-from booking ...>                  the book-out's "From the brief" strip
   <bfl-after ...>                         the booked-out page's "After the flight" card (the booking's instructor only)
   Templates: views/v2/brief_flow/. Styles: css/v2/brief-flow.css (tokens only; everything else is ta-, bo-, prs-, brf-).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

app.factory('BriefFlowData', BriefFlowData);
BriefFlowData.$inject = ['$http', '$q', '$window', '$timeout', '$state', '$rootScope', 'InsCore', 'PrsData', 'PrsWords', 'PrsSheets', 'SoloRequirementsService', 'MemberService', 'ToastService', 'TaClock'];
function BriefFlowData($http, $q, $window, $timeout, $state, $rootScope, InsCore, PrsData, PrsWords, PrsSheets, SoloRequirementsService, MemberService, ToastService, TaClock) {
    var A = '/api/v1/';
    var REDUCE = $window.matchMedia ? $window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: '' }; }
    function bad(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: res && res.status === 0 ? 'NETWORK_ERROR' : 'REQUEST_FAILED', message: '', status: res && res.status }; }
    function me() { var g = $rootScope.globals; return g && g.currentUser ? g.currentUser : {}; }
    function nm(p) { return p ? ((p.first_name || '') + ' ' + (p.last_name || '')).replace(/\s+/g, ' ').trim() : ''; }
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    /* "2026-11-28 21:05:00" in UTC → { day: 'YYYY-MM-DD', time: 'HH:mm' } on the CLUB's clock (TaClock.clubOf, 12 Dec 2026: it
       was the device's own zone, which is the club's only on a device set to UK time) */
    function fromUtc(s) {
        if (!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(String(s || ''))) { return null; }
        var c = TaClock.clubOf(s);
        return c ? { day: c.slice(0, 10), time: c.slice(11, 16) } : null;
    }
    /* now on the club's clock: "Might Laura go solo today?" names the booking's day against the club's today */
    function nowParts() { var c = TaClock.clubNowString(); return { day: c.slice(0, 10), time: c.slice(11, 16) }; }
    function store() { try { return $window.sessionStorage; } catch (e) { return null; } }

    var X = {
        authorise: function (body) { return $http.post(A + 'solo_requirements/authorise', body).then(ok, bad); },
        takeBack: function (id) { return $http['delete'](A + 'solo_requirements/authorise/' + (+id || 0)).then(ok, bad); },
        openSheets: function (uid) { return $http.get(A + 'plane_log_sheets/incomplete/' + (+uid || 0)).then(ok, bad); },
        hand: function (key, v) { var s = store(); if (s) { try { s.setItem('bfl_' + key, angular.toJson(v)); } catch (e) {} } },
        take: function (key) { var s = store(), v = null; if (!s) { return null; } try { v = angular.fromJson(s.getItem('bfl_' + key)); s.removeItem('bfl_' + key); } catch (e) { v = null; } return v; },
        peek: function (key) { var s = store(); if (!s) { return null; } try { return angular.fromJson(s.getItem('bfl_' + key)); } catch (e) { return null; } },
        jump: jump, flashOnce: flashOnce, soloPill: soloPill, fromUtc: fromUtc, name: nm,
        /* the words of solo's drawing for the pages that don't inject it (brief-review nit 10): what is not met (PrsWords.isMet),
           and "a, b and c" (PrsWords.list) */
        unmet: function (m) { return PrsWords.sorted(((m && m.rows) || []).filter(function (r) { return !PrsWords.isMet(r); })).map(function (r) { return r.name; }); },
        list: function (a) { return PrsWords.list(a); },
        solo: function (o) { return new SoloModel(o); }
    };

    /* ═════ the jump: scroll the row to the middle (clear of the header and the phone's bottom bar), focus it, mark it once ═════ */
    function jump(v, root) {
        var box = root ? document.querySelector(root) : null, el = null;
        if (v === 'q') { el = document.getElementById('bfl-q'); }
        else { el = (box || document).querySelector('[data-req="' + v + '"]') || document.getElementById('bfl-q'); }
        if (!el) { return false; }
        try { el.scrollIntoView({ behavior: REDUCE && REDUCE.matches ? 'auto' : 'smooth', block: 'center' }); } catch (e) { el.scrollIntoView(); }
        if (!el.hasAttribute('tabindex')) { el.setAttribute('tabindex', '-1'); }
        try { el.focus({ preventScroll: true }); } catch (e2) {}
        flashOnce(el, true);
        return true;
    }
    /* one glow on an element (.ta-flash, + --brand), put on and taken off here: a redraw never replays it */
    function flashOnce(el, brand) {
        if (!el) { return; }
        $timeout.cancel(el._bflFlash);
        el.classList.remove('ta-flash', 'ta-flash--brand');
        void el.offsetWidth;
        el.classList.add('ta-flash');
        if (brand) { el.classList.add('ta-flash--brand'); }
        el._bflFlash = $timeout(function () { el.classList.remove('ta-flash', 'ta-flash--brand'); }, 2100, false);
    }
    function soloPill(m) {
        if (!m || !m.on) { return null; }
        if (!m.q) { return ['warn', 'Not answered', 'fa-question-circle']; }
        if (m.q === 'no') { return ['muted', 'Dual only', 'fa-user-friends']; }
        return m.recYes() ? ['good', 'Authorised', 'fa-user-check'] : ['warn', 'To authorise', 'fa-user-lock'];
    }

    /* ═════ the model: one booking's potential solo, as the brief and the book-out draw it ═════
       o = { where: 'brief' | 'bookout', club, booking: {id, start}, student: {id, first, name}, instructor: {id, name},
             course: {id, short}, lessonId, can: {answer, authorise, enter_exam}, on (asks "Might X go solo today?"),
             intent() (the book-out's "I may send X solo" / "Authorise solo flight", when not asked), rec (A | null),
             changed(), beforeLeave() } */
    function SoloModel(o) {
        var m = this;
        m.o = o;
        m.where = o.where;
        m.st = 'idle';
        m.rows = [];
        m.status = null;
        m.busy = false;
        m.flash = null;
        m.on = !!o.on;
        m.rec = o.rec || null;
        m.q = m.rec ? m.rec.answer : null;
        m.qids = [];
        m.ev = {};
        m.sync();
    }
    SoloModel.prototype.setCourse = function (course) {
        var m = this, was = m.o.course && +m.o.course.id;
        m.o.course = course || null;
        if (was !== (course && +course.id)) {
            if (m.rec && course && +m.rec.course_id && +m.rec.course_id !== +course.id) { m.rec = null; }
            return m.load();
        }
        return $q.when();
    };
    SoloModel.prototype.recYes = function () { return !!(this.rec && this.rec.answer === 'yes'); };
    SoloModel.prototype.readOnly = function () { return !(this.o.can && this.o.can.answer); };
    SoloModel.prototype.adminOnly = function () { return this.readOnly() && !!(this.o.can && this.o.can.enter_exam); };
    SoloModel.prototype.going = function () { return this.on ? this.q === 'yes' : !!(this.o.intent && this.o.intent()); };
    /* what stops Go flying / Book out: null, 'answer' (nothing chosen) or 'auth' (Yes, not authorised yet) */
    SoloModel.prototype.blocked = function () {
        if (this.on && !this.q) { return 'answer'; }
        if (this.going() && !this.recYes()) { return 'auth'; }
        return null;
    };
    /* what the v2 book-out sends as solo_answer (the page's view; the server checks it against the record) */
    SoloModel.prototype.answerKey = function () {
        if (this.on) { return this.q || null; }
        return this.going() ? (this.recYes() ? 'yes' : null) : null;
    };
    SoloModel.prototype.withAuth = function () { return this.going() || (this.readOnly() && this.q !== 'no' && this.on); };
    SoloModel.prototype.first = function () { return (this.o.student && this.o.student.first) || 'the student'; };
    SoloModel.prototype.isToday = function () { return String((this.o.booking && this.o.booking.start) || '').slice(0, 10) === nowParts().day; };
    /* 'today' · 'on Sat 7 Nov' (the question and the tick name the booking's day when it is not today) */
    SoloModel.prototype.dayWord = function () { var s = String((this.o.booking && this.o.booking.start) || '').slice(0, 10); return !s || this.isToday() ? 'today' : 'on ' + InsCore.fDay(s); };
    /* the day the authorisation was GIVEN ("at 09:16 today"), not the booking's day: a solo authorised today for tomorrow's lesson
       read "authorised … at 09:16 on Mon 30 Nov" (brief polish, 29 Nov) */
    SoloModel.prototype.doneDayWord = function () { var d = this.auth && this.auth.done, s = d && d.on ? String(d.on).slice(0, 10) : ''; return !s || s === nowParts().day ? 'today' : 'on ' + InsCore.fDay(s); };
    /* the viewer is the student (their own book-out): the question is put to them as "you" (fix 28 Nov, brief-review finding 2;
       the server's own words: "Your instructor answers “Might you go solo today?” first") */
    SoloModel.prototype.mine = function () { return !!(this.o.student && +this.o.student.id > 0 && +this.o.student.id === +me().id); };
    SoloModel.prototype.question = function () { return 'Might ' + (this.mine() ? 'you' : this.first()) + ' go solo ' + this.dayWord() + '?'; };
    SoloModel.prototype.you = function () { return !!(this.o.instructor && +this.o.instructor.id === +me().id); };
    SoloModel.prototype.insName = function () { return (this.o.instructor && this.o.instructor.name) || 'the lesson’s instructor'; };

    /* everything the drawing reads, rebuilt once per change (never a fresh object per digest) */
    SoloModel.prototype.sync = function () {
        var m = this, o = m.o, now = nowParts(), rec = m.rec, done = null;
        if (rec && rec.answer === 'yes') {
            var at = fromUtc(rec.authorised_at || rec.answered_at) || now, by = nm(rec.by) || m.insName();
            done = { at: at.time, on: at.day + ' ' + at.time, met: rec.met != null ? +rec.met : 0, by: by, name: by, when: InsCore.fDayLong(at.day) + ' at ' + at.time };
        }
        var day = m.isToday() ? null : InsCore.fDay(String(o.booking.start || '').slice(0, 10));
        m.auth = {
            by: m.insName(), you: m.you(), where: 'here', today: m.isToday(), day: day, done: done,
            can: !!(o.can && o.can.authorise) && m.going(), noTick: !(o.can && o.can.authorise),
            cant: m.adminOnly() ? 'An admin who is not an instructor can’t authorise a solo.' : 'Only ' + m.insName() + ', the lesson’s instructor who books the flight out, authorises ' + (m.mine() ? 'your' : m.first() + '’s') + ' solo.',
            signer: m.insName(), when: InsCore.fDayLong(now.day) + ' at ' + now.time
        };
        m.qids = m.rows.filter(function (r) { return r.kind === 'questionnaire' && r.questionnaire_id; }).map(function (r) { return +r.questionnaire_id; });
        m.count = PrsWords.count(m.rows);
        m.pill = soloPill(m);
        m.line = m.sumLine();
        if (o.changed) { o.changed(m); }
    };
    /* the course's requirements on the booking's day (the ONE read: solo's PrsData.status) */
    SoloModel.prototype.load = function () {
        var m = this, o = m.o, cid = o.course && +o.course.id;
        if (!o.club || !o.student || !o.student.id || !cid) { m.st = 'ready'; m.rows = []; m.status = null; m.sync(); return $q.when(); }
        m.st = m.st === 'ready' ? 'ready' : 'loading';
        var seq = m._seq = (m._seq || 0) + 1;
        return PrsData.status(o.club, o.student.id, cid, { date: String(o.booking.start || '').slice(0, 10), lesson_id: o.lessonId || null, booking_id: o.booking.id }).then(function (d) {
            if (seq !== m._seq) { return; }
            if (!d || d.success === false) { m.st = 'error'; m.rows = []; m.status = null; m.sync(); return; }
            m.status = d;
            if (d.course && d.course.short && m.o.course && +d.course.id === +m.o.course.id) { m.o.course.short = d.course.short; }
            m.rows = PrsWords.fromStatus(d).map(function (r) { if (r.kind === 'questionnaire' && m.ev[+r.questionnaire_id]) { r.ev = m.ev[+r.questionnaire_id]; } return r; });
            /* the server's live answer for this booking as saved; a Yes just recorded for a course chosen on the brief (not saved
               yet) stays on the page until Go flying saves the course (brief-be decision 2) */
            if (d.authorisation) { m.rec = d.authorisation; }
            else if (m.rec && cid && +m.rec.course_id && +m.rec.course_id !== cid) { m.rec = null; }
            if (m.rec && !m.q) { m.q = m.rec.answer; }
            m.st = 'ready';
            m.sync();
            // back from the review: the requirement it met glows once (map A2·9)
            var rv = X.take('rev:' + o.booking.id);
            if (rv) { var hitRow = m.rows.filter(function (r) { return String(r.id) === String(rv) && PrsWords.isMet(r); })[0]; if (hitRow) { m.mark(hitRow.id); } }
        });
    };
    /* "Also this lesson’s questionnaire, …": the knowledge check drawn once (qreview's item for the same questionnaire) */
    SoloModel.prototype.setEvidence = function (map) { var m = this; m.ev = map || {}; m.rows.forEach(function (r) { if (r.kind === 'questionnaire') { r.ev = m.ev[+r.questionnaire_id] || null; } }); m.rows = m.rows.slice(); m.sync(); };
    SoloModel.prototype.mark = function (id) {
        var m = this; m.flash = id;
        $timeout(function () { if (m.flash === id) { m.flash = null; } }, 2200);
    };

    /* ═════ the answer ═════ */
    SoloModel.prototype.answer = function (v, said) {
        var m = this, o = m.o;
        if (m.readOnly() || m.busy || (v !== 'yes' && v !== 'no')) { return; }
        if (v === 'yes') { m.q = 'yes'; m.sync(); return; }
        if (m.q === 'no' && m.rec && m.rec.answer === 'no') { return; }
        m.busy = true;
        X.authorise({ booking_id: o.booking.id, course_id: (o.course && +o.course.id) || null, lesson_id: o.lessonId || null, answer: 'no', source: m.where }).then(function (d) {
            m.busy = false;
            if (d && d.success) {
                m.rec = d.authorisation || { answer: 'no', source: m.where };
                m.q = 'no';
                m.sync();
                if (said) { ToastService.success('Dual only today', said, { confetti: false }); }
                else { ToastService.success('Dual only today', 'Nothing more is asked about a solo', { confetti: false }); }
                return;
            }
            m.refused(d);
        });
    };
    /* the explicit authorisation (the tick) and taking it back */
    SoloModel.prototype.authorise = function () {
        var m = this, o = m.o;
        if (m.busy || !(o.can && o.can.authorise)) { return; }
        m.busy = true;
        X.authorise({ booking_id: o.booking.id, course_id: (o.course && +o.course.id) || null, lesson_id: o.lessonId || null, answer: 'yes', source: m.where }).then(function (d) {
            m.busy = false;
            if (d && d.success && d.authorisation) {
                m.rec = d.authorisation; m.q = 'yes';
                m.sync(); m.mark('auth');
                var at = fromUtc(m.rec.authorised_at || m.rec.answered_at) || nowParts();
                ToastService.success('Potential solo authorised', 'By you at ' + at.time, { confetti: false });
                return;
            }
            m.refused(d);
        });
    };
    SoloModel.prototype.takeBack = function () {
        var m = this;
        if (m.busy || !m.rec || !m.rec.id) { return; }
        m.busy = true;
        X.takeBack(m.rec.id).then(function (d) {
            m.busy = false;
            if (d && d.success) {
                m.rec = null;
                if (m.on) { m.q = 'yes'; }
                m.sync();
                ToastService.success('Authorisation taken back', 'No solo goes until you authorise it again', { confetti: false });
                return;
            }
            m.refused(d);
        });
    };
    /* every refusal in our own words (the write guard stays quiet: these codes are handled) */
    SoloModel.prototype.refused = function (d) {
        var m = this, c = d && (d.error || (d.message && d.message.error)), msg = d && typeof d.message === 'string' ? d.message : '';
        if (d && d.authorisation !== undefined) { m.rec = d.authorisation; if (m.rec) { m.q = m.rec.answer; } }
        if (c === 'SOLO_UNMET') {
            var un = (d.unmet || []).map(function (u) { return u.name; });
            ToastService.warning('Not authorised', m.first() + ' can’t go solo ' + m.dayWord() + ': ' + (un.length ? PrsWords.list(un) + ' ' + (un.length === 1 ? 'is' : 'are') + ' not met.' : 'a requirement is not met.'));
            m.load().then(function () { if (d.unmet && d.unmet[0]) { m.mark(d.unmet[0].id); X.jump(d.unmet[0].id); } });
        } else if (c === 'FORBIDDEN') { ToastService.error('Not saved', msg || 'Only the lesson’s instructor authorises a solo.'); }
        else if (c === 'SOLO_ALREADY_SENT') { ToastService.warning('Not changed', msg || 'The solo has already been sent on this flight.'); }
        else if (c === 'ALREADY_BOOKED_IN') { ToastService.warning('Not changed', msg || 'This flight is already booked in.'); }
        else if (c === 'NOT_A_LESSON') { ToastService.warning('Not changed', msg || 'This booking is not a lesson, so there is no solo to authorise.'); }
        else if (c === 'NOT_FOUND') { ToastService.error('Not saved', msg || 'This booking no longer exists.'); }
        else { ToastService.error('Not saved', msg || 'Couldn’t save the answer. Try again.'); }
        m.sync();
        /* a refused tick must not stay ticked (ng-checked only writes when its value changes) */
        $timeout(function () { Array.prototype.forEach.call(document.querySelectorAll('[data-req="auth"] .prs-sign input'), function (i) { i.checked = m.recYes(); }); }, 0, false);
    };

    /* ═════ each row's own buttons (who may do what: the page's can, as the mockup draws it) ═════ */
    /* the student on their own book-out reads the list without the staff pages' buttons ("Exam results" = the Instructor
       Dashboard's record, "Open the review" = the questionnaire review: neither opens for them; same as "Change it on the brief",
       brief-review finding 2) */
    SoloModel.prototype.acts = function (r) {
        var all = this.allActs(r);
        return this.mine() ? all.filter(function (a) { return a.note || (a.act !== 'results' && a.act !== 'review'); }) : all;
    };
    SoloModel.prototype.allActs = function (r) {
        var m = this, can = m.o.can || {}, met = PrsWords.isMet(r), out = [];
        if (r.kind === 'medical') { return [{ label: 'View medical', icon: 'fa-heartbeat', act: 'medical', primary: !met }]; }
        if (r.kind === 'exam') {
            if (!met) { out.push(can.enter_exam ? { label: 'Enter the result', icon: 'fa-pen', act: 'exam', primary: true } : { note: true, icon: 'fa-lock', label: 'An admin enters exam results.' }); }
            out.push({ label: 'Exam results', icon: 'fa-graduation-cap', act: 'results' });
            return out;
        }
        if (r.kind === 'signoff' && !met) { return [can.answer ? { label: 'Sign off now', icon: 'fa-signature', act: 'sign', primary: true } : { note: true, icon: 'fa-lock', label: 'An instructor signs this off.' }]; }
        if (r.kind === 'licence' && r.st === 'unchecked') { return [can.enter_exam ? { label: 'Check the licence', icon: 'fa-id-card', act: 'licence', primary: true } : { note: true, icon: 'fa-lock', label: 'An admin checks licences.' }]; }
        if ((r.kind === 'age' || r.kind === 'hours') && !met) { return [{ note: true, icon: 'fa-magic', label: r.kind === 'age' ? 'Ticks itself from the date of birth, on the day.' : 'Ticks itself from the logbook as they fly.' }]; }
        if (r.kind === 'questionnaire' && r.f && r.f.attempt_id) {
            if (!can.answer) { return [{ label: 'Open the review', icon: 'fa-eye', act: 'review' }]; }
            return [r.st === 'review' ? { label: 'Review now', icon: 'fa-clipboard-check', act: 'review', primary: true } : { label: 'Open the review', icon: 'fa-eye', act: 'review' }];
        }
        return out;
    };
    SoloModel.prototype.act = function (r, a) {
        var m = this, o = m.o, first = m.first();
        if (r && r.id === 'auth') { if (a === 'auth') { m.authorise(); } else { m.takeBack(); } return; }
        if (a === 'medical') { PrsSheets.medical({ club: o.club, user: o.student.id, course_id: o.course && o.course.id, first: first, name: o.student.name }); return; }
        if (a === 'exam') {
            var c = m.count;
            PrsSheets.examResult({ club: o.club, user: o.student.id, course_id: o.course && o.course.id, exam_id: r.exam_id, exam: String(r.name || '').replace(/ exam$/i, ''),
                pass: r.pass_mark, first: first, before: c.met + ' of ' + c.of + ' met', after: Math.min(c.of, c.met + 1) + ' of ' + c.of + ' met' }).then(function (res) {
                if (res && res.saved) { m.load().then(function () { m.mark(r.id); }); if (o.changed) { o.changed(m, 'exam'); } }
            });
            return;
        }
        if (a === 'sign') {
            m.busy = true;
            SoloRequirementsService.SignOff({ club_id: o.club, user_id: o.student.id, requirement_id: r.id }).then(function (d) {
                m.busy = false;
                if (d && d.success !== false) { ToastService.success('Signed off', 'On ' + first + '’s record, under your name', { confetti: false }); m.load().then(function () { m.mark(r.id); }); }
                else { ToastService.error('Not signed off', (d && typeof d.message === 'string' && d.message) || 'Try again.'); }
            });
            return;
        }
        if (o.beforeLeave) { o.beforeLeave(); }
        if (a === 'results') { $state.go('dashboard.manage_user.student_records', { club_id: o.club, student_id: o.student.id, course_id: o.course && o.course.id, tab: 'exams' }); return; }
        if (a === 'review') {
            var att = r.f && r.f.attempt_id;
            if (!att) { return; }
            X.hand('rev:' + o.booking.id, r.id);
            if ($state.get('dashboard.v2.instructor_questionnaire_review')) { $state.go('dashboard.v2.instructor_questionnaire_review', { attempt_id: att, from: m.where, booking_id: o.booking.id }); }
            else { $state.go('dashboard.manage_club.questionnaire_review', { attempt_id: att }); }
            return;
        }
        if (a === 'licence') {
            MemberService.SearchClubMembers(o.club, '', 1, false, o.student.id).then(function (d) {
                var row = d && d.items && d.items[0];
                if (row && +row.id > 0) { $state.go('dashboard.v2.mc_member', { member_id: +row.id, tab: 'docs', document_type: 'licence' }); }
                else { ToastService.warning('Not found', 'Open ' + first + ' in Manage Club › Members to check the licence.'); }
            });
        }
    };

    /* ═════ the ONE line in the lesson card (owner, 27 Nov): never a list; each missing thing a link to its row ═════
       parts: [{b}] bold · [{t}] text · [{go, t}] a link that jumps (v = a requirement id, 'auth' or 'q') */
    SoloModel.prototype.sumLine = function () {
        var m = this, first = m.first(), you = m.you(), yours = you ? 'your' : m.insName() + '’s';
        if (!m.on || m.st !== 'ready') { return null; }
        var authd = function (extra) {
            var at = (m.auth.done && m.auth.done.at) || '';
            return [{ b: 'Potential solo authorised' }, { t: ' by ' + (you ? 'you' : (m.auth.done && m.auth.done.by) || m.insName()) + ' at ' + at + extra + '. ' }, { go: 'auth', t: 'See it' }];
        };
        if (m.q === 'no' && !m.recYes()) { return { tone: '', icon: 'fa-user-friends', parts: [{ b: 'Dual only today:' }, { t: ' nothing more is asked about a solo. ' }, { go: 'q', t: 'Change the answer' }] }; }
        var course = (m.o.course && m.o.course.short) || 'the course';
        if (!m.rows.length) {
            if (m.recYes()) { return { tone: '', icon: 'fa-user-check', parts: authd('') }; }
            return { tone: '', icon: 'fa-user-check', parts: [{ b: 'No pre-solo requirements set for ' + course + '.' }, { t: ' A potential solo needs only ' + yours + ' explicit authorisation: ' },
                m.q === 'yes' ? { go: 'auth', t: you ? 'authorise it' : 'see it' } : { go: 'q', t: 'might ' + first + ' go solo ' + m.dayWord() + '?' }] };
        }
        var c = m.count, un = PrsWords.sorted(m.rows.filter(function (r) { return !PrsWords.isMet(r); }));
        if (un.length) {
            var bad = un.some(function (r) { return r.kind === 'medical' || r.st === 'young'; });
            var parts = [{ b: first + ' can’t go solo ' + (bad ? 'today' : 'yet') + ':' }, { t: ' ' + c.met + ' of ' + c.of + ' met. Still missing: ' }];
            un.forEach(function (r, i) {
                if (i > 0) { parts.push({ t: i === un.length - 1 ? ' and ' : ', ' }); }
                parts.push({ go: r.id, t: PrsWords.short(r) });
            });
            parts.push({ t: '.' });
            return { tone: bad ? 'bad' : 'warn', icon: bad ? 'fa-ban' : 'fa-exclamation-circle', parts: parts, dual: !m.readOnly() };
        }
        if (m.recYes()) { return { tone: 'good', icon: 'fa-user-check', parts: authd(+c.of === 1 ? ', with the 1 requirement met' : ', with all ' + c.of + ' met') }; }
        var allOf = +c.of === 1 ? 'The 1 requirement met' : 'All ' + c.of + ' requirements met';   /* not "All 1 requirements met" (brief polish, 29 Nov) */
        if (m.q === 'yes') { return { tone: 'good', icon: 'fa-check-circle', parts: [{ b: allOf + '.' }, { t: ' A potential solo still needs ' + yours + ' explicit authorisation: ' }, { go: 'auth', t: you ? 'authorise it' : 'see it' }, { t: '.' }] }; }
        return { tone: 'good', icon: 'fa-check-circle', parts: [{ b: allOf }, { t: ' for a potential first solo. ' }, { go: 'q', t: 'Might ' + first + ' go solo ' + m.dayWord() + '?' }] };
    };
    /* "Laura can’t go solo yet" + the early sentence, for "Brief a dual lesson instead" */
    SoloModel.prototype.early = function () { return PrsWords.early(this.rows, { first: this.first() }); };

    return X;   /* last: every SoloModel.prototype line above must run before the factory hands X out */
}


/* <bfl-solo m where list-always> — the segment, the line under it, and the shared list with the authorisation last */
app.directive('bflSolo', bflSoloDirective);
bflSoloDirective.$inject = [];
function bflSoloDirective() {
    return {
        restrict: 'E',
        scope: { m: '=', where: '@', part: '@', listAlways: '=?', labelledBy: '@' },
        templateUrl: 'views/v2/brief_flow/_solo.html',
        link: function (scope) {
            scope.acts = function (row) { return scope.m ? scope.m.acts(row) : []; };
            scope.onAct = function (row, act) { if (scope.m) { scope.m.act(row, act); } };
            scope.pick = function (v) { if (scope.m) { scope.m.answer(v); } };
            scope.showList = function () {
                var m = scope.m; if (!m || m.st !== 'ready') { return false; }
                if (scope.listAlways) { return true; }
                return !m.on || m.q === 'yes' || (m.readOnly() && m.q !== 'no');
            };
            /* while the requirements are read, the list's place holds the built skeleton (it popped in late, with nothing
               saying it was coming: 28 Nov 2026, brief usability, a slow network) */
            scope.listLoading = function () {
                var m = scope.m; if (!m || m.st !== 'loading') { return false; }
                return !!scope.listAlways || !m.on || m.q === 'yes' || (m.readOnly() && m.q !== 'no');
            };
        }
    };
}

/* <bfl-sum m on-dual> — the ONE line in the lesson card */
app.directive('bflSum', bflSumDirective);
bflSumDirective.$inject = ['BriefFlowData'];
function bflSumDirective(BriefFlowData) {
    return {
        restrict: 'E',
        scope: { m: '=', onDual: '&?' },
        templateUrl: 'views/v2/brief_flow/_sum.html',
        link: function (scope) {
            scope.go = function (v, ev) { if (ev) { ev.preventDefault(); } BriefFlowData.jump(nearest(v, ev), '#brf-s-before'); };
        }
    };
    /* phones: a tap on a link's hit area (.bfl-sum__hit's padding, brief-flow.css), not on its words, goes to the link whose WORDS
       are nearest the finger: the line can hold several links on adjacent lines and their hit areas overlap (29 Nov 2026, brief
       fixes round 2). A tap on the words, a mouse click on a computer (no padding there) and Enter from the keyboard (its target is
       the link itself) are never moved. */
    function nearest(v, ev) {
        var t = ev && ev.target, x = ev && ev.clientX, y = ev && ev.clientY, box, best = null, bd = Infinity;
        if (!t || !t.classList || !t.classList.contains('bfl-sum__hit') || typeof x !== 'number' || typeof y !== 'number' || !t.closest) { return v; }
        box = t.closest('.bfl-sum');
        if (!box) { return v; }
        Array.prototype.forEach.call(box.querySelectorAll('a.bfl-sum__go[data-go]'), function (a) {
            var w = a.querySelector('.bfl-sum__t') || a;
            Array.prototype.forEach.call(w.getClientRects(), function (r) {
                var dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), d = dx * dx + dy * dy;
                if (r.width > 0 && d < bd) { bd = d; best = a.getAttribute('data-go'); }
            });
        });
        return best || v;
    }
}

/* <bfl-from b on-back> — the book-out's "From the brief" strip. b = { lesson, course, crew, pill, before, by, at, mark } */
app.directive('bflFrom', bflFromDirective);
bflFromDirective.$inject = [];
function bflFromDirective() {
    return {
        restrict: 'E',
        scope: { b: '=', onBack: '&' },
        templateUrl: 'views/v2/brief_flow/_from.html'
    };
}

/* <bfl-after a on-home on-book-in> — the booked-out page's "After the flight" (the booking's instructor only) */
app.directive('bflAfter', bflAfterDirective);
bflAfterDirective.$inject = [];
function bflAfterDirective() {
    return {
        restrict: 'E',
        scope: { a: '=', onHome: '&', onBookIn: '&' },
        templateUrl: 'views/v2/brief_flow/_after.html'
    };
}
