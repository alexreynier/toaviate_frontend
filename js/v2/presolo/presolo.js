/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   The shared first-solo readiness drawing (prefix prs-) · 28 Nov 2026 build · OWNER: package solo.
   Contract: mockups/v2-build/b28/CONTRACT.md §2.2, §5.1, §11. Design: mockups/manage-club/review-presolo.js (RPS: ONE drawing of
   "Before <student>'s first solo", read by the questionnaire review, the brief and the book-out, so they say the same thing in
   the same words). Styles: css/v2/presolo.css (prs-), on ta-base. Templates: views/v2/presolo/.

   PrsData.status(club, user, course, {date, lesson_id, booking_id})  GET solo_requirements/status/{club}/{user}/{course}: the ONE
       read (every row with kind, state, facts; course, first_solo, lesson, flown_solo, authorisation). Resolves, never rejects.
   PrsWords      ONE status word per state (WORD / AUTH), the sentences (line / short / miss / head / early / left / authLine),
                 the order (sorted: missing first), count, fromStatus(api) → rows, the tick sentence TICK(first, day) and the rule.
   <prs-view status student course mode="card|flat|bare|auth" acts="fn(row)" on-act="fn(row, act)" auth="obj" tick-words flash dual from sub potential>
                 (bare = flat with no panel of its own, inside a page's card; auth = the authorisation row alone, for a course that sets
                 nothing; potential = "…'s potential solo is authorised"; an act { note: true, label, icon } is a quiet line, and a row's
                 `ev` a small line under its sentence — 28 Nov 2026, package brief)
                 the drawing: the headline, the meter, one row per requirement (data-req="<id>") and, with `auth`, the
                 authorisation as the LAST row (data-req="auth"); transcluded content = the links under it.
       acts(row) → [{ label, icon, act, primary, danger }] (the page's own buttons for a row); on-act(row, act) when pressed.
       auth = { by, you, where: 'later' | 'here', today, day, done: { at, on, met, by, name, when } | null, can, cant, signer, when }
              (done.at 'HH:mm' or a date-time; done.on, when given, the date-time the headline names)
              (where 'here' + can = the explicit tick: on-act({ id: 'auth' }, 'auth' | 'unauth')).
   <prs-mini status auth>          the same, small ("What happens now" on the review)
   <prs-unset course course-id student by you here can-set mode="card|line" set-state>  a course with nothing set: one quiet line
   <prs-early status student>      one line for the top of the brief
   PrsSheets.medical(o) / PrsSheets.examResult(o)   the two small sheets a row opens (read-only medical; enter an exam result:
                 admins only — the caller decides who sees the button, CONTRACT owner C10).
   Gendered words of the mockup ("before he fly alone", "his medical records") are "they" / "their" here (solo-map item 58).
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

/* ═════════════ PrsData — the readiness read ═════════════ */
app.factory('PrsData', PrsData);
PrsData.$inject = ['$http'];
function PrsData($http) {
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d)) { return d; }
        return { success: false, error: res && res.status === 403 ? 'FORBIDDEN' : 'REQUEST_FAILED', message: 'The pre-solo requirements could not be read.', status: res && res.status };
    }
    function qs(p) {
        var out = [];
        angular.forEach(p || {}, function (v, k) { if (v !== undefined && v !== null && v !== '') { out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v)); } });
        return out.length ? '?' + out.join('&') : '';
    }
    return {
        status: function (club, user, course, o) {
            o = o || {};
            return $http.get('/api/v1/solo_requirements/status/' + (+club || 0) + '/' + (+user || 0) + '/' + (+course || 0)
                + qs({ date: o.date, lesson_id: o.lesson_id, booking_id: o.booking_id })).then(ok, bad);
        }
    };
}

/* ═════════════ PrsWords — every word of the drawing, in one place ═════════════ */
app.factory('PrsWords', PrsWords);
PrsWords.$inject = ['McFmt', '$rootScope'];
function PrsWords(McFmt, $rootScope) {
    /* ONE status word per state, the same in every place: [tone, word, icon] */
    var WORD = {
        met: ['good', 'Met', 'fa-check'], expired: ['bad', 'Expired', 'fa-calendar-times'], missing: ['bad', 'Missing', 'fa-times'],
        noresult: ['warn', 'Not entered', 'fa-pen'], notpassed: ['bad', 'Not passed', 'fa-times'], review: ['warn', 'To review', 'fa-inbox'],
        notstarted: ['warn', 'Not started', 'fa-hourglass-start'], sign: ['warn', 'To sign off', 'fa-signature'],
        young: ['bad', 'Too young', 'fa-birthday-cake'], nodob: ['warn', 'Not recorded', 'fa-question-circle'], unchecked: ['warn', 'Not checked', 'fa-id-card'],
        short: ['warn', 'Not enough', 'fa-hourglass-half'],
        /* the skill test kind (course-skilltest.js RES): Pass is "Met"; a fail is "Not passed" */
        partial: ['warn', 'Partial pass', 'fa-adjust'], arranged: ['info', 'Arranged', 'fa-calendar-check'], nottaken: ['warn', 'Not taken', 'fa-hourglass-start']
    };
    /* the last row: the instructor who authorises the solo */
    var AUTH = { wait: ['muted', 'Not yet', 'fa-lock'], ready: ['warn', 'To authorise', 'fa-user-check'], done: ['good', 'Authorised', 'fa-user-check'] };
    var IC = { medical: 'fa-heartbeat', exam: 'fa-graduation-cap', questionnaire: 'fa-clipboard-list', signoff: 'fa-signature', age: 'fa-birthday-cake',
        licence: 'fa-id-card', hours: 'fa-hourglass-half', skill_test: 'fa-clipboard-check', lessons: 'fa-list-ol' };
    /* what is missing first: a medical, then what failed, then what waits for someone, then what is met */
    var RANK = { missing: 0, expired: 0, young: 0, notpassed: 1, short: 1, partial: 1, noresult: 2, nodob: 2, unchecked: 2, review: 3, notstarted: 3, sign: 3, arranged: 3, nottaken: 3, met: 9 };
    /* the server's states (solo_requirements.model.php) → the word's key, per kind where they differ */
    var ST = {
        satisfied: 'met', no_medical: 'missing', medical_expired: 'expired', medical_limitation: 'missing', medical_class_not_accepted: 'missing',
        no_licence: 'missing', no_rating: 'missing', licence_unchecked: 'unchecked', below_min_score: 'notpassed', not_passed: 'notpassed',
        pending_review: 'review', in_progress: 'notstarted', not_signed_off: 'sign', too_young: 'young', no_dob: 'nodob', not_enough_hours: 'short',
        skill_test_partial: 'partial', skill_test_failed: 'notpassed', skill_test_arranged: 'arranged', skill_test_not_taken: 'nottaken'
    };
    var RULE = 'The instructor who authorises the solo is responsible for all of this being complete before the flight.';
    /* the course pages' rule (course-presolo.js RULE + its second sentence) */
    var RULE_COURSE = 'The instructor who authorises the solo is responsible for all of it.';
    var w = {
        WORD: WORD, AUTH: AUTH, IC: IC, RANK: RANK, RULE: RULE, RULE_COURSE: RULE_COURSE,
        TICK: tick, TICK_COURSE: tick('the student'),
        fromStatus: fromStatus, stateOf: stateOf, line: line, short: short, miss: miss, count: count, sorted: sorted, isMet: isMet,
        head: head, early: early, left: left, authSt: authSt, authLine: authLine, words: words, chip: chip, when: when, list: list, orList: orList, hrs: hrs,
        skilltest: { partial: WORD.partial, failed: WORD.notpassed, arranged: WORD.arranged, not_taken: WORD.nottaken }
    };
    return w;

    /* the tick (CONTRACT §11, brief's sentence): today, or another day ("…to fly solo on Sat 7 Nov, if on the day…") */
    function tick(first, day) {
        return 'I authorise ' + first + ' to fly solo ' + (day ? 'on ' + day : 'today') + ', if on the day I judge it right: the weather, the conditions, how they are flying and feeling.';
    }
    function list(a) { a = a || []; return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
    function orList(a) { a = a || []; return a.length < 2 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1]; }
    function plural(n, one, many) { return McFmt.plural(n, one, many); }
    function hrs(n) { return String(Math.round((+n || 0) * 10) / 10); }
    /* mid-sentence: "Pre-solo questionnaire" → "pre-solo questionnaire"; a name that starts with an acronym or a code keeps its
       capitals ("EFATO briefing", "RT circuit calls", "PPL(A) …": they read "eFATO", "rT" before; 28 Nov 2026, brief usability) */
    function lc(name) { name = String(name || ''); return /^Air Law/.test(name) || !/^[A-Z][a-z]/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1); }
    /* a sign-off the club named "… signed off" is not "… signed off sign-off" */
    function signName(name) { var s = String(name || ''), t = s.replace(/\s*[-:,(]?\s*(signed[- ]off|sign[- ]off)\)?\s*$/i, ''); return lc(t || s); }
    function me() { var g = $rootScope.globals; return g && g.currentUser ? +g.currentUser.id : 0; }
    /* a day in words, as the review says it: today at 09:15 · yesterday at 19:42 · on Mon 2 Nov at 10:20 */
    function when(dt, noTime) {
        if (!dt) { return ''; }
        var d = String(dt).slice(0, 10), t = String(dt).length > 10 ? McFmt.time(dt) : '', n = McFmt.daysFrom(d);
        return (n === 0 ? 'today' : n === -1 ? 'yesterday' : 'on ' + McFmt.day(d)) + (t && t !== '00:00' && !noTime ? ' at ' + t : '');
    }

    function stateOf(r) {
        var s = r.state;
        if (r.kind === 'exam' && s === 'not_attempted') { return 'noresult'; }
        /* a fresh attempt set after a Not passed, not started yet: "Not passed …: a fresh attempt is set", as drawn (the server's
           facts carry the attempt before it and its outcome; 29 Nov 2026, polish fix qreview: it read "Not started") */
        if (r.kind === 'questionnaire' && s === 'not_attempted' && r.f && r.f.retake && r.f.outcome === 'not_passed') { return 'notpassed'; }
        if (r.kind === 'questionnaire' && s === 'not_attempted') { return 'notstarted'; }
        if (r.kind === 'questionnaire' && s === 'below_min_score') { return 'notpassed'; }
        if (r.kind === 'lessons' && s !== 'satisfied') { return 'sign'; }
        return ST[s] || (r.satisfied ? 'met' : 'missing');
    }
    /* the API's rows → the drawing's: { id, kind, name, st, f (facts), raw } (every row of the read) */
    function fromStatus(api) {
        return ((api && api.requirements) || []).map(function (r) {
            var kind = r.kind || (r.auto_type || 'signoff');
            return { id: r.id, kind: kind, name: r.name, st: stateOf({ kind: kind, state: r.state, satisfied: r.satisfied, f: r.facts }), f: r.facts || {}, state: r.state,
                lesson_id: r.lesson_id || null, origin: r.origin, exam_id: r.exam_id, questionnaire_id: r.questionnaire_id, pass_mark: r.pass_mark, raw: r };
        });
    }
    function isMet(r) { return r.st === 'met'; }
    function count(rows) { rows = rows || []; var m = rows.filter(isMet).length; return { met: m, of: rows.length, left: rows.length - m, all: m === rows.length }; }
    function sorted(rows) {
        return (rows || []).map(function (r, i) { return { r: r, i: i }; })
            .sort(function (a, b) { return (RANK[a.r.st] == null ? 5 : RANK[a.r.st]) - (RANK[b.r.st] == null ? 5 : RANK[b.r.st]) || a.i - b.i; })
            .map(function (x) { return x.r; });
    }

    /* one sentence per requirement, from the facts the app keeps */
    function line(r) {
        var f = r.f || {};
        if (r.kind === 'medical') {
            /* met from what the student entered: said when the club has not checked it (facts.checked false; 29 Nov 2026, Fable 5.2 S4) */
            if (r.st === 'met') { return (f.cls || 'A medical') + (f.until ? ', valid until ' + McFmt.date(f.until) : '') + (f.checked === false ? ', not checked by the club yet' : '') + '.'; }
            if (r.st === 'expired') { return (f.cls || 'The medical') + ', ran out on ' + McFmt.day(f.ran) + ', before this flight.'; }
            if (r.state === 'medical_class_not_accepted') { return 'A ' + (f.held || 'different') + ' medical is on file: this course accepts ' + orList(f.classes_ok) + '.'; }
            if (r.state === 'medical_limitation') { return 'The medical is valid only with a safety pilot.'; }
            return 'No medical on file.';
        }
        if (r.kind === 'exam') {
            if (r.st === 'met') { return f.pct != null ? 'Passed: ' + f.pct + '% ' + when(f.on, 1) + (f.pass != null ? ' (pass mark ' + f.pass + '%).' : '.') : 'Passed ' + when(f.on, 1) + '.'; }
            if (r.st === 'notpassed') { return f.pct != null ? f.pct + '% ' + when(f.on, 1) + (f.pass != null ? ': below the ' + f.pass + '% pass mark.' : ': not a pass.') : 'Not passed ' + when(f.on, 1) + '.'; }
            return 'No result entered yet.';
        }
        if (r.kind === 'questionnaire') {
            if (r.st === 'met') { return 'Passed' + (f.got != null && f.max != null ? ': ' + f.got + ' of ' + f.max : '') + ', ' + (f.by_id && +f.by_id === me() ? 'by you ' + when(f.on) : 'marked by ' + (f.by || 'an instructor') + ' ' + when(f.on)) + '.'; }
            /* marked reviewed with no pass or fail (facts.reviewed: the classic "Mark reviewed"): off every review list, so it never
               "waits" (29 Nov 2026, polish fix courses round 2) */
            if (r.st === 'review' && f.reviewed) { return 'Reviewed ' + when(f.on) + ' with no pass or fail: it still needs an instructor’s Passed.'; }
            if (r.st === 'review') { return 'Sent in ' + when(f.at) + '; ' + (f.left ? plural(f.left, 'written answer') + ' ' + (f.left === 1 ? 'waits' : 'wait') + ' for review.' : 'it waits for an instructor’s decision.'); }
            if (r.st === 'notpassed') { return 'Not passed ' + when(f.on, 1) + (f.retake ? ': a fresh attempt is set.' : '.'); }
            /* opened but not sent in (solo-review nit 11): the drawn word stays "Not started", the sentence says what is true */
            return r.state === 'in_progress' ? 'Opened, not sent in yet.' : 'Not started yet.';
        }
        if (r.kind === 'age') {
            if (r.st === 'met') { return f.years + ' on the day of the flight (at least ' + f.min + ').'; }
            if (r.st === 'young') { return f.years + ' on the day of the flight' + (f.turns ? ': turns ' + f.min + ' on ' + McFmt.day(f.turns) : ': at least ' + f.min + ' is needed') + '.'; }
            return 'No date of birth on file.';
        }
        if (r.kind === 'licence') {
            var L = (f.lic || 'A licence') + (f.rating ? ' with a valid ' + f.rating + ' rating' : '');
            if (r.st === 'met') { return L + ', checked by the club' + (f.on ? ' ' + when(f.on, 1) : '') + '.'; }
            if (r.st === 'unchecked') { return L + ' on file, not checked by the club yet.'; }
            if (r.state === 'no_rating') { return (f.held || f.lic) + ' on file, with no valid ' + f.rating + ' rating.'; }
            return 'No ' + (f.lic || 'licence') + ' on file.';
        }
        if (r.kind === 'hours') {
            return r.st === 'met' ? hrs(f.got) + ' h ' + f.of + ' (at least ' + hrs(f.need) + ' h).' : hrs(f.got) + ' h of ' + hrs(f.need) + ' h ' + f.of + ' so far: ' + hrs((+f.need || 0) - (+f.got || 0)) + ' h to go.';
        }
        if (r.kind === 'skill_test') {
            if (r.st === 'met') { return 'Passed' + (f.title ? ': the ' + f.title + '.' : '.'); }
            return ((r.raw && r.raw.detail) || (f.title ? 'The ' + f.title + ' has not been taken' : 'Not taken yet')) + '.';
        }
        if (r.kind === 'lessons') { return r.st === 'met' ? 'Every lesson signed off.' : (f.signed || 0) + ' of ' + (f.of || 0) + ' lessons signed off.'; }
        return r.st === 'met' ? 'Signed off by ' + (f.by || 'an instructor') + ' ' + when(f.on, 1) + '.' : (f.desc ? f.desc + '. ' : '') + 'Not signed off yet.';
    }
    /* what is left, in a few words (the headline and the authorisation row) */
    function short(r) {
        var f = r.f || {};
        if (r.kind === 'medical') { return 'a valid medical'; }
        if (r.kind === 'exam') { return r.st === 'notpassed' ? 'a pass in the ' + r.name : 'the ' + r.name + ' result'; }
        if (r.kind === 'questionnaire') { return r.st === 'review' && f.reviewed ? 'a pass in the ' + lc(r.name) : r.st === 'review' ? 'the ' + lc(r.name) + ', to review' : r.st === 'notpassed' ? 'a pass in the ' + lc(r.name) : 'the ' + lc(r.name) + (r.state === 'in_progress' ? ', not sent in' : ', not started'); }
        if (r.kind === 'age') { return r.st === 'nodob' ? 'a date of birth' : 'the minimum age'; }
        if (r.kind === 'licence') { return r.st === 'unchecked' ? 'the club’s check of the ' + f.lic : 'a ' + f.lic; }
        if (r.kind === 'hours') { return hrs((+f.need || 0) - (+f.got || 0)) + ' more hours ' + f.of; }
        if (r.kind === 'skill_test') { return r.st === 'partial' ? 'the sections still to pass in the ' + (f.title || 'skill test') : 'a pass in the ' + (f.title || 'skill test'); }
        return 'the ' + signName(r.name) + ' sign-off';
    }
    /* one line for the top of the brief: "Laura can't go solo today: the Air Law result is missing." */
    function miss(r) {
        var f = r.f || {};
        if (r.kind === 'medical') { return r.st === 'expired' ? 'the medical ran out on ' + McFmt.day(f.ran) : r.state === 'medical_limitation' ? 'the medical is valid only with a safety pilot' : 'there is no medical on file'; }
        if (r.kind === 'exam') { return r.st === 'notpassed' ? String(r.name).replace(/ exam$/, '') + ' is not passed' : 'the ' + String(r.name).replace(/ exam$/, '') + ' result is missing'; }
        if (r.kind === 'questionnaire') { return 'the ' + lc(r.name) + (r.st === 'review' && f.reviewed ? ' has no pass recorded' : r.st === 'review' ? ' waits for review' : r.st === 'notpassed' ? ' is not passed' : r.state === 'in_progress' ? ' is not sent in' : ' is not started'); }
        if (r.kind === 'age') { return r.st === 'nodob' ? 'there is no date of birth on file' : 'the minimum age is ' + f.min + ' (' + f.years + ' on the day)'; }
        if (r.kind === 'licence') { return r.st === 'unchecked' ? 'the ' + f.lic + ' is not checked by the club' : 'there is no ' + f.lic + ' on file'; }
        if (r.kind === 'hours') { return hrs((+f.need || 0) - (+f.got || 0)) + ' more hours ' + f.of + ' are needed'; }
        if (r.kind === 'skill_test') { return 'the ' + (f.title || 'skill test') + ' is not passed'; }
        return 'the ' + signName(r.name) + ' is not signed off';
    }

    /* ", with all 4 met" — and with one requirement ", with the 1 requirement met" (it read "with all 1 met"; 28 Nov 2026, brief usability) */
    function allMet(n) { return +n === 1 ? ', with the 1 requirement met' : ', with all ' + n + ' met'; }
    /* the authorisation row's state and sentence. a = see the header */
    function authSt(rows, a) { return a && a.done ? 'done' : count(rows).all ? 'ready' : 'wait'; }
    function authLine(rows, a) {
        var c = count(rows), st = authSt(rows, a), who = a.you ? 'You authorise' : (a.by || 'The instructor') + ' authorises', un = sorted(rows.filter(function (r) { return !isMet(r); }));
        if (st === 'done') { var d = a.done; return 'Authorised by ' + (a.you ? 'you' + (d.name ? ', ' + d.name + ',' : '') : (d.by || a.by)) + ' ' + (d.at && String(d.at).length > 5 ? when(d.at) : d.at ? 'at ' + d.at : '') + (c.of ? allMet(d.met) + '.' : '.'); }
        if (a.where === 'here') {
            if (!c.of) { return 'Nothing is asked of the course: the solo is yours to authorise, explicitly.'; }
            return st === 'ready' ? 'Everything above is met. Nothing is authorised until you tick it.' : (c.of === 1 ? 'Opens once the 1 above is met. Still missing: ' : 'Opens once all ' + c.of + ' above are met. Still missing: ') + list(un.map(short)) + '.';
        }
        return st === 'ready' ? 'Everything above is met. ' + who + ' the solo explicitly before the flight' + (a.today ? ' today' : '') + ': on the brief, or at the book-out.'
            : who + ' the solo explicitly before the flight, once the ' + plural(c.of, 'requirement') + ' above ' + (c.of === 1 ? 'is' : 'are') + ' met.';
    }
    /* the headline: [tone, words] */
    function head(rows, o) {
        var first = o.first, c = count(rows), un = sorted(rows.filter(function (r) { return !isMet(r); })), a = o.auth, dual = o.dual ? ' The lesson can still be flown dual.' : '';
        /* o.potential (the brief and the book-out, where the tick is made: "everything is a potential solo", 27 Nov 2026) */
        var what = o.potential ? 'potential solo' : 'first solo';
        if (a && a.done) {
            if (!un.length) { return ['good', first + '’s ' + what + ' is authorised by ' + (a.you ? 'you' : a.by) + (c.of ? allMet(a.done.met) + '.' : '.')]; }
            return ['warn', first + '’s ' + what + ' was authorised by ' + (a.you ? 'you' : a.by) + ' ' + when(a.done.on || a.done.at) + allMet(a.done.met) + ' then. Now ' + plural(un.length, 'thing') + ' ' + (un.length === 1 ? 'is' : 'are') + ' not met: ' + list(un.map(short)) + '.'];
        }
        /* a.noTick: the viewer can't tick it here (an admin, another instructor: brief polish, 29 Nov 2026), so not "Authorise it below" */
        if (!un.length) { return ['good', 'Everything is in place for ' + first + '’s first solo.' + (!a ? '' : a.where === 'here' && !a.noTick ? ' Authorise it below.' : ' ' + (a.you ? 'You authorise' : a.by + ' authorises') + ' it before the flight.')]; }
        var med = un.filter(function (r) { return r.kind === 'medical'; })[0];
        if (med) { return ['bad', first + ' can’t go solo today: ' + (med.st === 'expired' ? 'the medical ran out on ' + McFmt.day(med.f.ran) : med.state === 'medical_limitation' ? 'the medical is valid only with a safety pilot' : 'there is no medical on file') + (un.length > 1 ? ', and ' + plural(un.length - 1, 'other thing') + ' ' + (un.length === 2 ? 'is' : 'are') + ' not met' : '') + '.' + dual]; }
        return ['warn', first + ' can’t go solo yet: ' + (un.length === 1 ? '1 thing left, ' + short(un[0]) : plural(un.length, 'thing') + ' left: ' + list(un.map(short))) + '.' + dual];
    }
    function early(rows, o) {
        var un = sorted(rows.filter(function (r) { return !isMet(r); }));
        if (!un.length) { return ['good', o.first + ' meets every requirement for a first solo today.']; }
        return [un.some(function (r) { return r.kind === 'medical' || r.st === 'young'; }) ? 'bad' : 'warn', o.first + ' can’t go solo today: ' + list(un.map(miss)) + '.'];
    }
    function left(rows, o) {
        var un = sorted(rows.filter(function (r) { return !isMet(r); })), a = o.auth;
        if (a && a.done) { return authLine(rows, a); }
        if (un.length) { return 'Still missing: ' + list(un.map(short)) + '. ' + o.first + ' can’t go solo until ' + (un.length === 1 ? 'it is' : 'they are') + ' met.'; }
        return 'Nothing is missing.' + (!a ? '' : ' ' + (a.you ? 'You authorise' : a.by + ' authorises') + ' the solo before the flight' + (a.today ? ' today' : '') + '.');
    }
    /* "2 of 3 met"; the list chip: ["good"|"info", "Before solo · 2 of 3 met"] */
    function words(rows) { var c = count(rows); return c.met + ' of ' + c.of + ' met'; }
    function chip(rows) { var c = count(rows); return [c.all ? 'good' : 'info', 'Before solo · ' + c.met + ' of ' + c.of + ' met']; }
}

/* ═════════════ the drawing's working, shared by the directives ═════════════ */
function prsFirst(student, api) {
    if (angular.isString(student)) { return student; }
    if (student && student.first) { return student.first; }
    if (student && student.first_name) { return student.first_name; }
    if (student && student.name) { return String(student.name).split(' ')[0]; }
    return 'the student';
}

/* <prs-view> — the drawing */
app.directive('prsView', prsViewDirective);
prsViewDirective.$inject = ['PrsWords', 'WriteGuard', '$timeout'];
function prsViewDirective(PrsWords, WriteGuard, $timeout) {
    return {
        restrict: 'E',
        transclude: true,
        scope: { status: '=', student: '=?', course: '@', mode: '@', acts: '&?', onAct: '&?', auth: '=?', tickWords: '@', flash: '=?', dual: '=?', from: '@', sub: '@', rowsIn: '=?rows', potential: '=?' },
        templateUrl: 'views/v2/presolo/view.html',
        link: function (scope, element) {
            var W = scope.W = PrsWords;
            scope.v = { rows: [], c: { met: 0, of: 0, all: true }, hd: ['good', ''], pct: 0, first: '', course: '', ast: null };
            function build() {
                var api = scope.status || {}, rows = scope.rowsIn || W.fromStatus(api), v = scope.v;
                v.first = prsFirst(scope.student, api);
                v.course = scope.course || (api.course && api.course.short) || 'the course';
                v.rows = W.sorted(rows).map(function (r) {
                    var w = W.WORD[r.st] || W.WORD.missing, all = scope.acts ? (scope.acts({ row: r }) || []) : [];
                    /* an act with `note` is a quiet line ("An admin enters exam results."), drawn before the buttons (28 Nov 2026, brief) */
                    return { r: r, id: r.id, w: w, ic: W.IC[r.kind] || 'fa-check', line: W.line(r), acts: all.filter(function (a) { return !a.note; }), notes: all.filter(function (a) { return a.note; }) };
                });
                v.c = W.count(rows);
                v.pct = Math.round(100 * v.c.met / Math.max(1, v.c.of));
                v.hd = W.head(rows, { first: v.first, auth: scope.auth, dual: scope.dual, potential: scope.potential });
                if (scope.auth) {
                    var st = W.authSt(rows, scope.auth);
                    v.ast = { st: st, w: W.AUTH[st], line: W.authLine(rows, scope.auth), name: scope.auth.you ? 'Your authorisation' : (scope.auth.by || 'The instructor') + '’s authorisation',
                        tick: scope.tickWords || W.TICK(v.first, scope.auth.day), sub: (scope.auth.signer || '') + (scope.auth.signer ? ' · ' : '') + ((st === 'done' && scope.auth.done && scope.auth.done.when) || scope.auth.when || '') };
                } else { v.ast = null; }
            }
            scope.$watchGroup(['status', 'auth', 'student', 'course', 'tickWords', 'dual', 'rowsIn', 'potential'], build);
            scope.$watch('auth', build, true);
            scope.hdIc = function () { var t = scope.v.hd[0]; return t === 'good' ? 'fa-check-circle' : t === 'bad' ? 'fa-ban' : 'fa-exclamation-circle'; };
            scope.press = function (x, a) { if (scope.onAct) { scope.onAct({ row: x.r, act: a.act }); } };
            /* the explicit tick shows what is DRAWN (auth.done), never just the click: ng-checked only writes when its value
               changes, so a refused write (SOLO_UNMET, FORBIDDEN, the network) left the box ticked beside "To authorise"
               (solo-review finding 2, fixed 28 Nov). The box keeps the click while the page's write is in flight, then
               follows the drawing: on every redraw, and once the write has settled (or at once when the press wrote nothing). */
            function syncTick() {
                var i = element[0].querySelector('.prs-sign input[type="checkbox"]');
                if (i && scope.v.ast) { i.checked = scope.v.ast.st === 'done'; }
            }
            scope.$watch('v.ast.st', function () { $timeout(syncTick, 0, false); });
            scope.tickIt = function (ev) {
                var on = ev && ev.target ? !!ev.target.checked : true, mark = WriteGuard.markFor(ev);
                if (scope.onAct) { scope.onAct({ row: { id: 'auth' }, act: on ? 'auth' : 'unauth' }); }
                setTimeout(function () {
                    var ids = WriteGuard.startedSince(mark);
                    if (!ids.length) { $timeout(syncTick, 0, false); return; }
                    WriteGuard.whenSettled(ids, function () { $timeout(syncTick, 0, false); });
                }, 0);
            };
            scope.takeBack = function () { if (scope.onAct) { scope.onAct({ row: { id: 'auth' }, act: 'unauth' }); } };
        }
    };
}

/* <prs-mini> — the same, small */
app.directive('prsMini', prsMiniDirective);
prsMiniDirective.$inject = ['PrsWords'];
function prsMiniDirective(PrsWords) {
    return {
        restrict: 'E',
        scope: { status: '=', student: '=?', auth: '=?', flash: '=?', rowsIn: '=?rows' },
        templateUrl: 'views/v2/presolo/mini.html',
        link: function (scope) {
            var W = PrsWords;
            scope.v = { rows: [], c: { met: 0, of: 0 }, left: '', first: '', a: null };
            function build() {
                var rows = scope.rowsIn || W.fromStatus(scope.status || {}), v = scope.v;
                v.first = prsFirst(scope.student, scope.status);
                v.rows = W.sorted(rows).map(function (r) { return { r: r, id: r.id, w: W.WORD[r.st] || W.WORD.missing, ic: W.IC[r.kind] || 'fa-check' }; });
                v.c = W.count(rows);
                v.left = W.left(rows, { first: v.first, auth: scope.auth });
                v.a = scope.auth ? { name: scope.auth.you ? 'Your sign-off' : (scope.auth.by || 'The instructor') + '’s sign-off', w: W.AUTH[W.authSt(rows, scope.auth)] } : null;
            }
            scope.$watchGroup(['status', 'student', 'rowsIn'], build);
            scope.$watch('auth', build, true);
        }
    };
}

/* <prs-unset> — a course with nothing set: one quiet line, and the way to set them for admins */
app.directive('prsUnset', prsUnsetDirective);
prsUnsetDirective.$inject = ['$state'];
function prsUnsetDirective($state) {
    return {
        restrict: 'E',
        scope: { course: '@', courseId: '=?', student: '=?', by: '@', you: '=?', here: '=?', canSet: '=?', mode: '@', setState: '&?' },
        templateUrl: 'views/v2/presolo/unset.html',
        link: function (scope) {
            scope.first = function () { return prsFirst(scope.student); };
            scope.set = function () {
                if (scope.setState) { var r = scope.setState(); if (r !== undefined) { return; } }
                if (scope.courseId) { $state.go('dashboard.v2.mc_course', { course_id: scope.courseId, tab: 'req', open: 'presolo' }); }
            };
        }
    };
}

/* <prs-early> — one line for the top of the brief, where the lesson is chosen */
app.directive('prsEarly', prsEarlyDirective);
prsEarlyDirective.$inject = ['PrsWords'];
function prsEarlyDirective(PrsWords) {
    return {
        restrict: 'E',
        scope: { status: '=', student: '=?', rowsIn: '=?rows' },
        template: '<div class="ta-note prs-early" ng-if="e" ng-class="\'ta-note--\' + e[0]" role="note"><i class="fas" ng-class="e[0] === \'good\' ? \'fa-check-circle\' : e[0] === \'bad\' ? \'fa-ban\' : \'fa-exclamation-circle\'" aria-hidden="true"></i><div>{{ e[1] }}</div></div>',
        link: function (scope) {
            function build() {
                var rows = scope.rowsIn || PrsWords.fromStatus(scope.status || {});
                scope.e = rows.length ? PrsWords.early(rows, { first: prsFirst(scope.student, scope.status) }) : null;
            }
            scope.$watchGroup(['status', 'student', 'rowsIn'], build);
        }
    };
}

/* ═════════════ PrsSheets — the two small sheets a row opens ═════════════
   PrsSheets.medical({ club, user, course_id, first, name }) → the read-only medical (GET training_records/v2/medical_file, as the
       Student records page reads it); "Open the certificate" goes to the student's Pre-solo tab, where the password is asked again
       and the opening is logged. Resolves when it closes.
   PrsSheets.examResult({ club, user, course_id, exam_id, exam, pass, first, before, after }) → Enter the result (POST exam_records,
       the same write as Student records › Exams & forms). Resolves { saved: true, record } | { saved: false }. */
app.factory('PrsSheets', PrsSheets);
PrsSheets.$inject = ['$rootScope', '$compile', '$templateRequest', '$http', '$q', '$state', '$document', 'McFmt', 'ToastService'];
function PrsSheets($rootScope, $compile, $templateRequest, $http, $q, $state, $document, McFmt, ToastService) {
    function open(kind, setup) {
        var d = $q.defer(), s = $rootScope.$new(true), el = null;
        s.k = kind;
        s.done = function (res) {
            if (s.busy) { return; }
            if (el) { el.remove(); el = null; }
            s.$destroy();
            d.resolve(res || { saved: false });
        };
        setup(s);
        $templateRequest('views/v2/presolo/sheets.html').then(function (html) {
            el = angular.element('<div class="prs-sheet"></div>');   // a plain holder: the template starts with a comment
            el.html(html);
            $document[0].body.appendChild(el[0]);
            $compile(el)(s);
        });
        return d.promise;
    }
    function medWords(c) { return c ? c.title || c.t || '' : ''; }
    return {
        medical: function (o) {
            o = o || {};
            return open('medical', function (s) {
                s.o = o; s.first = o.first || 'The student'; s.loading = true; s.m = null; s.err = null;
                /* the same read as Student records (C39): { medicals: [{ current, classes [{title, expiry_date}], examination_date, expiry_date,
                   authority, limitations }] } */
                $http.get('/api/v1/training_records/v2/medical_file/' + (+o.club || 0) + '/' + (+o.user || 0)).then(function (res) {
                    var d = res && res.data, meds = (d && d.medicals) || [], cur = meds.filter(function (m) { return m && m.current; })[0] || meds[0] || null;
                    s.loading = false;
                    if (!d || d.success === false) { s.err = (d && d.message) || 'The medical could not be read.'; return; }
                    if (!cur) { s.err = 'No medical on file.'; return; }
                    var comps = cur.classes || [], dated = comps.filter(function (c) { return c.expiry_date; }).sort(function (a, b) { return a.expiry_date < b.expiry_date ? -1 : 1; })[0] || null;
                    var exp = cur.expiry_date || (dated && dated.expiry_date) || null, n = exp ? McFmt.daysFrom(exp) : null, a = cur.authority;
                    s.m = { cls: comps.map(medWords).filter(Boolean).join(', ') || 'A medical', auth: a ? (typeof a === 'object' ? (a.abbreviation || a.title || '') : String(a)) : '',
                        examined: cur.examination_date ? McFmt.date(cur.examination_date) : '—', until: exp ? McFmt.date(exp) : '—', expired: n != null && n < 0, ran: exp,
                        lim: String(cur.limitations || '').trim() || 'None' };
                }, function (res) { s.loading = false; s.err = res && res.status === 403 ? 'You can’t open this medical.' : 'The medical could not be read.'; });
                s.cert = function () {
                    s.done({ saved: false });
                    $state.go('dashboard.v2.instructor_students', { club_id: o.club, student_id: o.user, course_id: o.course_id || null, tab: 'presolo' });
                };
            });
        },
        examResult: function (o) {
            o = o || {};
            return open('exam', function (s) {
                var T = McFmt.today();
                s.o = o; s.first = o.first || 'The student'; s.x = { pct: '', day: T, other: null }; s.busy = false; s.err = null;
                s.days = [[T, 'Today'], [McFmt.addDays(T, -1), 'Yesterday']];
                s.dayOpts = { maxDate: T };
                s.num = function () { var p = String(s.x.pct == null ? '' : s.x.pct).trim(); return p === '' ? null : +p; };
                s.okPct = function () { var n = s.num(); return n !== null && !isNaN(n) && n >= 0 && n <= 100; };
                s.isPass = function () { return s.okPct() && (o.pass == null || s.num() >= +o.pass); };
                s.pickDay = function (v) { s.x.day = v; s.x.other = null; };
                s.otherDay = function () { if (s.x.other) { s.x.day = String(s.x.other).slice(0, 10); } };
                var esc = function (t) { return String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
                /* <mc-delta> rows are HTML: every name escaped, as every other caller does (solo-review nit 12) */
                s.delta = function () {
                    if (!s.okPct()) { return []; }
                    var p = s.isPass(), n = s.num();
                    return s._d && s._d.n === n ? s._d.rows : (s._d = { n: n, rows: [[esc((o.exam || 'The') + ' exam'), 'Not entered', (p ? 'Passed, ' : 'Not passed, ') + n + '%'], [esc('Before ' + s.first + '’s first solo'), esc(o.before || ''), esc(p ? (o.after || o.before || '') : (o.before || ''))]] }).rows;
                };
                s.fx = [['fa-user-graduate', 'ok', 'Recorded on ' + esc(s.first) + '’s record, Exams &amp; forms, under your name: where admins enter exam results.'],
                    ['fa-eye', 'quiet', esc(s.first) + ' sees it in My Account › Training › Exams.'], ['fa-envelope', 'quiet', 'No e-mail is sent.']];
                s.save = function () {
                    if (!s.okPct() || s.busy) { return; }
                    s.busy = true; s.err = null;
                    $http.post('/api/v1/exam_records', { user_id: +o.user, course_id: +o.course_id, exam_id: +o.exam_id, date: s.x.day, result: s.num(), pass_fail: s.isPass() ? 1 : 0, sitting: '', set_no: '', examiner: '', notes: '' }).then(function (res) {
                        s.busy = false;
                        var d = res && res.data;
                        if (!d || d.success === false) { s.err = (d && d.message) || 'The result was not saved. Try again.'; ToastService.handledInline(); return; }
                        ToastService.success('Result saved', s.first + '’s ' + (o.exam || '') + ' exam: ' + s.num() + '%' + (s.isPass() ? ', a pass.' : ', below the pass mark.'));
                        s.done({ saved: true, record: d });
                    }, function (res) { s.busy = false; s.err = (res && res.data && res.data.message) || 'The result was not saved. Try again.'; ToastService.handledInline(); });
                };
            });
        }
    };
}
