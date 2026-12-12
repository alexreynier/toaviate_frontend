/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Vouchers: the CUSTOMER's side, the voucher book-in, the certificate made · package `vouchers_customer`
   (wave 2), built 20 Nov 2026.
   Design: mockups/manage-club/voucher-customer.html (claiming it, the parent confirms, after the flight), voucher-book-in.html
   (the Times card's voucher block), voucher-certificates.html (the four looks: drawn by the office's <vch-cert>).
   Contract: mockups/v2-build/manage-club/vouchers_customer-be.md (+ -fix.md). Report: …/vouchers_customer-fe.md.

   PUBLIC pages (no login, no app menu; also in app.js publicStates / publicPages, /api/v1/pub/v2/ in unauthEndpoints):
     voucher_claim        /voucher                typed the address: "Got a flight voucher?" → type the code
     voucher_claim_code   /voucher/:code          the printed voucher's QR square (toaviate.com/voucher/CODE): opens the voucher itself
     voucher_desk         /voucher_desk/:token    the office's one-time desk code (15 minutes): opens the form itself
     voucher_parent       /voucher_parent/:token  an under-18's parent or guardian confirms from their own e-mail
   Every one is a v2-only page (there never was a classic one), so it opens whatever the switch says.
   MY ACCOUNT (signed in): dashboard.v2.voucher_certificate  /my_account/my_vouchers/certificate/:id  — "After the flight"
     (classic fallback: My vouchers). My vouchers (js/v2/documents, hot) gets the "See your certificate" button.
   THE BOOK-IN (js/v2/bookin, hot): <vbi-voucher bk="vm"> in the Times card — round to the voucher within 10 minutes.

   Shared pieces from the office package (js/v2/mc_vouchers/mc_vouchers.js): <vch-pic>, <vch-cert>, <vch-agree>, <vch-sign>,
   VchModel (ageOf, signed, first, mins, validEmail), VchPrint (print one element). Views views/v2/voucher_public/, styles
   css/v2/vouchers-public.css (vcu- the public pages, vbi- the book-in block). No native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    var V = 'views/v2/voucher_public/';
    function pub(name, url, tpl, ctrl, mode) {
        $stateProvider.state(name, { url: url, templateUrl: V + tpl, controller: ctrl, controllerAs: 'vm', data: { v2Design: true, vcuPublic: true, vcuMode: mode } });
    }
    pub('voucher_claim', '/voucher', 'claim.html', 'VcuClaimController', 'code');
    pub('voucher_claim_code', '/voucher/:code', 'claim.html', 'VcuClaimController', 'code');
    pub('voucher_desk', '/voucher_desk/:token', 'claim.html', 'VcuClaimController', 'desk');
    pub('voucher_parent', '/voucher_parent/:token', 'parent.html', 'VcuParentController', 'parent');
    // "After the flight" (voucher-customer.html, page 5): a My Account page, v2 only
    $stateProvider.state('dashboard.v2.voucher_certificate', {
        url: '/my_account/my_vouchers/certificate/:id', templateUrl: V + 'after.html', controller: 'VcuAfterController', controllerAs: 'vm'
    });
    DesignRoutesProvider.classic('dashboard.v2.voucher_certificate', 'dashboard.my_account.my_vouchers');
}]);

// body.vcu-public while a public page shows: no app header, so no body padding (css/v2/vouchers-public.css)
app.run(['$rootScope', function ($rootScope) {
    $rootScope.$on('$stateChangeSuccess', function (event, toState) {
        document.body.classList.toggle('vcu-public', !!(toState.data && toState.data.vcuPublic));
    });
}]);

// ngAnimate off inside the pages (as the sign-in page does): a step that ng-if removes would otherwise linger for the length
// of its entrance animation, under the next one
app.directive('vcuPage', ['$animate', function ($animate) {
    return { restrict: 'C', link: function (scope, element) { $animate.enabled(element, false); } };
}]);

/* ═════════════ VcuData — the package's API (vouchers_customer-be.md §2–5) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('VcuData', VcuData);
VcuData.$inject = ['$http'];
function VcuData($http) {
    var P = '/api/v1/pub/v2/vouchers/';
    function ok(res) { var d = res && res.data; return angular.isObject(d) ? d : { success: false, error: 'REQUEST_FAILED', message: 'The answer could not be read.' }; }
    function bad(res) {
        var d = res && res.data;
        if (angular.isObject(d) && d.success === false) { return d; }
        return { success: false, error: 'NETWORK_ERROR', message: 'ToAviate could not be reached. Check the connection and try again.', status: res && res.status };
    }
    function get(url) { return $http.get(url).then(ok, bad); }
    function post(url, body) { return $http.post(url, body || {}).then(ok, bad); }
    function code(c) { return P + 'code/' + encodeURIComponent(String(c || '').replace(/\s+/g, '').toUpperCase()); }
    function tok(t) { return encodeURIComponent(String(t || '')); }
    return {
        // claiming it (public; the code is the credential)
        view: function (c) { return get(code(c)); },
        slots: function (c, from, days) { return get(code(c) + '/slots?days=' + (days || 14) + (from ? '&from=' + encodeURIComponent(from) : '')); },
        claim: function (c, body) { return post(code(c) + '/claim', body); },
        later: function (c, email) { return post(code(c) + '/later', { email: email }); },
        call: function (c, body) { return post(code(c) + '/call', body); },
        parentAgain: function (c, email) { return post(code(c) + '/parent_again', email ? { guardian_email: email } : {}); },
        pdf: function (c) { return get(code(c) + '/pdf'); },
        certificate: function (c) { return get(code(c) + '/certificate'); },
        // the parent confirms (public; a one-time link)
        parent: function (t) { return get(P + 'parent/' + tok(t)); },
        parentConfirm: function (t, body) { return post(P + 'parent/' + tok(t) + '/confirm', body); },
        parentDecline: function (t, reason) { return post(P + 'parent/' + tok(t) + '/decline', reason ? { reason: reason } : {}); },
        // the desk code (public; the office's one-time code — vouchers_office-be.md §4)
        deskOpen: function (t) { return post(P + 'desk/' + tok(t) + '/open'); },
        deskFinish: function (t, body) { return post(P + 'desk/' + tok(t) + '/finish', body); },
        // My Account (signed in): the certificates
        mine: function () { return get('/api/v1/vouchers/v2/certificates'); },
        cert: function (id) { return get('/api/v1/vouchers/v2/certificate/' + (+id || 0)); },
        certPdf: function (id) { return get('/api/v1/vouchers/v2/certificate/' + (+id || 0) + '/pdf'); }
    };
}

/* ═════════════ VcuFile — a PDF answer {filename, mime, data (base64)} as a file: save, share, show; a calendar file ═════════════ */
app.factory('VcuFile', VcuFile);
VcuFile.$inject = ['$timeout'];
function VcuFile($timeout) {
    function blob(d) {
        var bin = atob(String((d && d.data) || '')), n = bin.length, u8 = new Uint8Array(n);
        for (var i = 0; i < n; i++) { u8[i] = bin.charCodeAt(i); }
        return new Blob([u8], { type: (d && d.mime) || 'application/pdf' });
    }
    function save(b, name) {
        var url = URL.createObjectURL(b), a = document.createElement('a');
        a.href = url; a.download = name || 'download'; a.rel = 'noopener';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        $timeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    function p2(n) { return (n < 10 ? '0' : '') + n; }
    // club wall clock "Y-m-d H:i:s" → "YYYYMMDDTHHMMSS" (with TZID Europe/London: the club's own clock)
    function ics(s) { var m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? m[1] + m[2] + m[3] + 'T' + m[4] + m[5] + '00' : ''; }
    function esc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
    return {
        blob: blob,
        url: function (d) { return URL.createObjectURL(blob(d)); },
        download: function (d) { save(blob(d), (d && d.filename) || 'document.pdf'); },
        canShare: function () { return !!(window.navigator && navigator.share); },
        /* the PDF through the phone's share sheet (Web Share API with files); a browser that can't share files gets the PDF */
        share: function (d, title) {
            var b = blob(d), name = (d && d.filename) || 'certificate.pdf', file = null;
            try { file = new File([b], name, { type: b.type }); } catch (e) { file = null; }
            if (file && navigator.canShare && navigator.canShare({ files: [file] })) { return navigator.share({ files: [file], title: title || name }).catch(function () {}); }
            save(b, name);
            return null;
        },
        /* "Add to my calendar": an .ics built in the page from the answer's calendar {title, start, end, location, arrive} */
        calendar: function (c) {
            if (!c || !c.start) { return false; }
            var now = new Date(), stamp = now.getUTCFullYear() + p2(now.getUTCMonth() + 1) + p2(now.getUTCDate()) + 'T' + p2(now.getUTCHours()) + p2(now.getUTCMinutes()) + '00Z';
            var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ToAviate//Voucher flight//EN', 'BEGIN:VEVENT',
                'UID:vcu-' + ics(c.start) + '-' + Math.random().toString(36).slice(2, 10) + '@toaviate.com', 'DTSTAMP:' + stamp,
                'DTSTART;TZID=Europe/London:' + ics(c.start), 'DTEND;TZID=Europe/London:' + ics(c.end || c.start),
                'SUMMARY:' + esc(c.title || 'Voucher flight'), 'LOCATION:' + esc(c.location || ''),
                'DESCRIPTION:' + esc(c.arrive ? 'Arrive ' + c.arrive + ' minutes early, with photo ID.' : 'Arrive 15 minutes early, with photo ID.')];
            if (c.arrive) { lines.push('BEGIN:VALARM', 'TRIGGER:-PT' + (+c.arrive + 60) + 'M', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(c.title || 'Voucher flight'), 'END:VALARM'); }
            lines.push('END:VEVENT', 'END:VCALENDAR');
            save(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar' }), 'Voucher flight.ics');
            return true;
        }
    };
}

/* ═════════════ VcuWords — one wording for the customer pages (dates, the club's contact, the certificate's lines) ═════════════ */
app.factory('VcuWords', VcuWords);
VcuWords.$inject = ['McFmt', 'VchModel'];
function VcuWords(McFmt, VchModel) {
    var w = {
        /* "Sat 22 Nov at 10:00" */
        slot: function (s) { if (!s) { return ''; } var t = McFmt.time(s); return McFmt.day(s) + (t ? ' at ' + t : ''); },
        /* how to reach the club: its phone, else its e-mail (be §0: '' = none set) */
        contact: function (club) {
            if (!club) { return null; }
            var key = [club.title, club.phone, club.email].join('|');
            if (club.$$vcuKey === key) { return club.$$vcuCt; }   // the same object while nothing changed (ng-if / watches compare by reference)
            var ct = club.phone ? { how: 'call', t: club.title || 'the club', v: club.phone } : club.email ? { how: 'email', t: club.title || 'the club', v: club.email } : null;
            club.$$vcuKey = key; club.$$vcuCt = ct;
            return ct;
        },
        /* the logbook lines under the certificate (be §4 facts): the same things as its strip, readable on a phone */
        logRows: function (c) {
            var f = (c && c.facts) || {};
            if (!f || !f.off || f.by_hand) { return null; }
            return [['Date', McFmt.date(f.date), ''], ['Aircraft', f.model || '', f.reg || ''], ['From', f.from_name || f.from || '', f.from_name && f.from ? f.from : ''],
                ['To', f.to_name || f.to || '', f.to_name && f.to ? f.to : ''], ['Brakes off', f.off, 'UTC'], ['Brakes on', f.on, 'UTC'],
                ['Time', f.time || '', 'hours : minutes'], ['Captain', f.inst || '', 'your instructor'], ['Landings', f.ldg == null ? '' : String(f.ldg), '']];
        },
        /* the certificate's shape → what <vch-cert> draws (facts + the signature; the look and the club ride beside it) */
        certC: function (cert) { return cert ? angular.extend({}, cert.facts || {}, { sig: cert.sig || null }) : null; },
        first: function (n) { return VchModel.first(n); }
    };
    return w;
}

/* ═════════════ The claim page: /voucher, /voucher/:code, and the desk code /voucher_desk/:token ═════════════
   Steps (voucher-customer.html vClaim): code → yours → when → you → done; call → called; waiting (a parent is asked);
   cert (a flown voucher's certificate); desk: the form straight away (you) → done, or deskold (the code is dead).
   Every refusal is said in the page (ToastService.handledInline()). */
app.controller('VcuClaimController', VcuClaimController);
VcuClaimController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$interval', 'VcuData', 'VcuFile', 'VcuWords', 'VchModel', 'VchPrint', 'McFmt', 'ToastService'];
function VcuClaimController($scope, $state, $stateParams, $timeout, $interval, VcuData, VcuFile, VcuWords, VchModel, VchPrint, McFmt, ToastService) {
    var vm = this, alive = true, waitTimer = null, DESK_KEY = 'toaviate_vcu_desk';
    var mode = ($state.current.data && $state.current.data.vcuMode) || 'code';
    vm.M = VchModel; vm.F = McFmt; vm.W = VcuWords;
    vm.desk = mode === 'desk';
    vm.step = 'loading';
    vm.v = null;          // the voucher read: { state, voucher, flight, club, booking, parent_wait, agreed, call_asked, rules, wordings }
    vm.club = null;       // whose voucher it is (known once a code is found, or from a refusal)
    vm.bad = null;        // the code screen's reason: { tone, msg, cert }
    vm.e = {};
    vm.wait = 0;          // TOO_MANY_TRIES: seconds before another try
    vm.BEST = ['Weekday mornings', 'Weekday afternoons', 'Evenings', 'Weekends'];
    vm.ORDER = ['code', 'yours', 'when', 'you', 'done'];
    vm.K = { code: '', slot: null, name: '', email: '', phone: '', dob: '', kin: '', kinp: '', gname: '', grel: 'parent', gemail: '', gphone: '',
        ok: false, t1: false, t2: false, t3: false, sig: '', sigType: false, sigName: '', best: 'Weekday afternoons', later: null, lemail: '', cphone: '' };
    $scope.$on('$destroy', function () { alive = false; if (waitTimer) { $interval.cancel(waitTimer); } });

    function top() { $timeout(function () { window.scrollTo(0, 0); }); }
    function go(step) { vm.step = step; vm.e = {}; vm.sendErr = null; top(); }
    vm.go = function (step) { go(step); if (step === 'when' && !vm.sl) { vm.loadSlots(null); } };
    vm.dot = function (i) { var at = { call: 2, called: 4, waiting: 4 }[vm.step]; if (at == null) { at = vm.ORDER.indexOf(vm.step); } return at >= i; };
    vm.contact = function () { return VcuWords.contact(vm.club); };
    vm.flight = function () { return (vm.v && vm.v.flight) || {}; };
    vm.first = function () { return VchModel.first(vm.K.name || (vm.v && vm.v.voucher && vm.v.voucher.name)) || 'there'; };
    vm.from = function () { var v = vm.v && vm.v.voucher; return v && v.gift && v.from ? VchModel.first(v.from) : ''; };
    vm.notice = function () { return (vm.v && vm.v.rules && vm.v.rules.notice_hours) || 48; };
    vm.slotWords = function (s) { return VcuWords.slot(s && s.start ? s.start : s); };

    /* ─────────── the code: typed, or carried in from the QR ─────────── */
    vm.codeTyped = function () {
        var raw = String(vm.K.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        vm.K.code = raw.length > 4 ? raw.slice(0, 4) + ' ' + raw.slice(4) : raw;
        vm.bad = null; delete vm.e.code;
    };
    vm.find = function () {
        var raw = String(vm.K.code || '').replace(/\s+/g, '');
        if (vm.wait > 0) { return; }
        if (raw.length < 8) { vm.e = { code: 'Type all eight letters and numbers' }; return; }
        lookup(raw);
    };
    function lookup(raw, after) {
        vm.finding = true;
        return VcuData.view(raw).then(function (d) {
            if (!alive) { return; }
            vm.finding = false;
            if (d && d.success) {
                vm.code = raw; vm.v = d; vm.club = d.club || vm.club; vm.bad = null; vm.sl = null;
                if (!vm.K.name && d.voucher) { vm.K.name = d.voucher.name || ''; }
                if (d.state === 'waiting_parent' && d.parent_wait) { vm.pw = pwOf(d.parent_wait); }
                if (after) { after(d); return; }
                go(d.state === 'waiting_parent' ? 'waiting' : 'yours');
                return;
            }
            ToastService.handledInline();
            refusal(d, raw);
        });
    }
    function refusal(d, raw) {
        var c = d && d.error;
        if (d && d.club) { vm.club = angular.extend({}, vm.club || {}, d.club); }
        if (c === 'NOT_AVAILABLE' || c === 'NETWORK_ERROR' || c === 'REQUEST_FAILED') { vm.down = (d && d.message) || 'Vouchers can’t be claimed online at the moment.'; go('down'); return; }
        if (c === 'TOO_MANY_TRIES') { startWait(+d.wait_seconds || 30); vm.bad = { tone: 'warn', msg: d.message || 'Too many codes that don’t work were tried from here.' }; }
        else if (c === 'VALIDATION_ERROR') { vm.e = { code: (d && d.message) || 'Type all eight letters and numbers' }; vm.bad = null; }
        else if (c === 'USED') { vm.bad = { tone: 'bad', msg: d.message, cert: !!d.certificate, raw: raw }; }
        else { vm.bad = { tone: 'bad', msg: (d && d.message) || 'We can’t find that code. Check the eight letters and numbers on your voucher.' }; }
        if (raw && !vm.K.code) { vm.K.code = raw.length > 4 ? raw.slice(0, 4) + ' ' + raw.slice(4) : raw; }
        go('code');
    }
    function startWait(s) {
        vm.wait = Math.max(1, Math.round(s));
        if (waitTimer) { $interval.cancel(waitTimer); }
        waitTimer = $interval(function () { vm.wait -= 1; if (vm.wait <= 0) { vm.wait = 0; $interval.cancel(waitTimer); waitTimer = null; } }, 1000);
    }
    vm.waitWords = function () { var s = vm.wait; return s >= 90 ? Math.ceil(s / 60) + ' minutes' : s + ' second' + (s === 1 ? '' : 's'); };
    /* the server's sentence with its first clause in bold ("This voucher has already been flown: it was used on …") */
    vm.badHtml = function () {
        var b = vm.bad; if (!b || !b.msg) { return ''; }
        var m = VchModel.esc(b.msg), i = m.search(/[:.] /);
        return i > 0 ? '<b>' + m.slice(0, i) + '.</b> ' + m.charAt(i + 2).toUpperCase() + m.slice(i + 3) : '<b>' + m + '</b>';
    };

    /* ─────────── the voucher ─────────── */
    vm.booked = function () { return !!(vm.v && vm.v.booking); };
    vm.asked = function () { return !!(vm.v && vm.v.booking && vm.v.booking.asked); };
    vm.leftToDo = function () { return vm.booked() && !vm.v.agreed && !vm.v.booking.past; };
    vm.details = function () { vm.K.slot = null; vm.own = true; go('you'); };
    vm.choose = function () { vm.own = false; vm.moving = vm.booked(); vm.go('when'); };

    /* "Not yet: email me a link for later" */
    vm.laterAsk = function () { vm.K.later = 'ask'; $timeout(function () { var el = document.getElementById('vcu-le'); if (el) { el.focus(); } }, 40); };
    vm.laterGo = function () {
        if (vm.laterBusy) { return; }
        if (!VchModel.validEmail(vm.K.lemail)) { vm.e = { later: 'An email address' }; return; }
        vm.laterBusy = true;
        VcuData.later(vm.code, String(vm.K.lemail).trim()).then(function (d) {
            vm.laterBusy = false;
            if (d && d.success) { vm.K.later = 'sent'; vm.laterSent = { to: d.sent_to || vm.K.lemail, until: d.until || (vm.v.voucher && vm.v.voucher.expiry) }; vm.e = {}; return; }
            ToastService.handledInline();
            vm.e = { later: (d && d.message) || 'It could not be sent. Try again in a moment.' };
        });
    };

    /* ─────────── when would you like to fly? ─────────── */
    vm.loadSlots = function (from, back) {
        if (!back && vm.sl && vm.sl.from && from) { vm.prevFrom = (vm.prevFrom || []).concat([vm.sl.from]); }
        if (back) { vm.prevFrom = (vm.prevFrom || []).slice(0, -1); }
        if (!from) { vm.prevFrom = []; }
        vm.sl = { busy: true, from: from, days: [], none: false, err: null };
        VcuData.slots(vm.code, from, 14).then(function (d) {
            if (!alive) { return; }
            vm.sl.busy = false;
            if (d && d.success) { vm.sl.days = d.days || []; vm.sl.from = d.from; vm.sl.next = d.next_from; vm.sl.until = d.until; vm.sl.none = !vm.sl.days.length; vm.sl.soon = d.soon || ''; return; }   // soon: N39, 24 Nov
            ToastService.handledInline();
            if (d && d.error === 'NO_SLOTS') { vm.sl.none = true; vm.sl.msg = d.message; return; }
            // longer than every booking time of the club (owner, 22 Nov 2026): the server's sentence carries the club's number
            if (d && d.error === 'NO_SLOT_LONG_ENOUGH') { vm.sl.long = d.message || 'This flight is longer than any of the club’s booking times. Please ring the club to choose a date.'; return; }
            if (d && d.error === 'TOO_LATE_TO_MOVE') { vm.sl.late = d.message || 'It is too close to the flight to move it online. Call the club.'; return; }
            if (d && (d.error === 'USED' || d.error === 'EXPIRED' || d.error === 'REFUNDED' || d.error === 'NOT_PAID' || d.error === 'NOT_FOUND' || d.error === 'TOO_MANY_TRIES')) { refusal(d, vm.code); return; }
            vm.sl.err = (d && d.message) || 'The times could not be loaded.';
        });
    };
    vm.later = function () { if (vm.sl && vm.sl.next) { vm.loadSlots(vm.sl.next); } };
    vm.earlier = function () { var p = vm.prevFrom || []; if (p.length) { vm.loadSlots(p[p.length - 1], true); } };
    vm.pick = function (t) { vm.K.slot = t; };
    vm.picked = function (t) { return !!(vm.K.slot && t && vm.K.slot.start === t.start); };
    vm.whenGo = function () {
        if (!vm.K.slot) { return; }
        // moving a flight that already has its details and agreements: ask for the new time straight away
        if (vm.moving && vm.v.agreed) { send({ start: vm.K.slot.start }); return; }
        vm.own = false;
        go('you');
    };

    /* ─────────── ask the club to call me ─────────── */
    vm.callGo = function () {
        if (vm.callBusy) { return; }
        if (String(vm.K.cphone || '').replace(/\D/g, '').length < 9) { vm.e = { phone: 'A number the club can reach you on' }; return; }
        vm.callBusy = true;
        VcuData.call(vm.code, { phone: vm.K.cphone, best: vm.K.best }).then(function (d) {
            vm.callBusy = false;
            if (d && d.success) { vm.called = { phone: d.phone || vm.K.cphone, best: d.best || vm.K.best, expiry: d.expiry || (vm.v.voucher && vm.v.voucher.expiry) }; if (vm.v) { vm.v.call_asked = true; } go('called'); return; }
            ToastService.handledInline();
            if (d && d.field === 'phone') { vm.e = { phone: d.message }; return; }
            vm.sendErr = (d && d.message) || 'It could not be sent. Try again in a moment.';
        });
    };

    /* ─────────── a few details for the flight ─────────── */
    vm.age = function () { return VchModel.ageOf(vm.K.dob); };
    vm.young = function () { var a = vm.age(), min = vm.flight().min_age; return a != null && min != null && a < min; };
    vm.u18 = function () { var a = vm.age(); return a != null && a < 18 && !vm.young(); };
    vm.gfirst = function () { return VchModel.first(vm.K.gname) || ''; };
    vm.rel = function (r) { vm.K.grel = r; };
    vm.typed = function (k) { delete vm.e[k]; vm.sendErr = null; };
    vm.forWho = function () { return vm.u18() ? vm.first() : ''; };
    vm.goLabel = function () { return vm.u18() && !vm.desk ? 'Send it to ' + (vm.gfirst() || 'them') + ' to confirm' : vm.own || vm.desk ? 'Finish' : 'Ask for this date'; };
    vm.youSub = function () {
        if (vm.desk) { var b = vm.v && vm.v.voucher && vm.v.voucher.booking; return vm.flight().title + (b ? ' · ' + VcuWords.slot(b.start) : ''); }
        if (vm.K.slot) { return vm.flight().title + ' · ' + VcuWords.slot(vm.K.slot.start); }
        return vm.flight().title + (vm.booked() ? ' · ' + VcuWords.slot(vm.v.booking.start) : '');
    };
    vm.youGo = function () {
        var K = vm.K, e = {}, tel = function (x) { return String(x || '').replace(/\D/g, '').length >= 9; };
        if (!String(K.name).trim()) { e.name = 'A name'; }
        if (!VchModel.validEmail(K.email)) { e.email = 'An email address'; }
        if (!tel(K.phone)) { e.phone = 'A number the club can reach you on'; }
        if (vm.age() == null) { e.dob = 'A date of birth, as day, month, year'; }
        if (vm.young()) { return; }
        if (vm.u18() && vm.desk) {
            if (!String(K.gname).trim()) { e.gname = 'Their name'; } if (!tel(K.gphone)) { e.gphone = 'A mobile number'; }
            agreeErrors(e);
        } else if (vm.u18()) {
            if (!String(K.gname).trim()) { e.gname = 'The parent or guardian’s name'; }
            if (!VchModel.validEmail(K.gemail)) { e.gemail = 'Their email, for the link'; }
            else if (String(K.gemail).trim().toLowerCase() === String(K.email).trim().toLowerCase()) { e.gemail = 'This is the same as ' + vm.first() + '’s email. It has to be the parent or guardian’s own.'; }
            if (!tel(K.gphone)) { e.gphone = 'Their number'; }
        } else {
            if (!String(K.kin).trim()) { e.kin = 'A name'; } if (!tel(K.kinp)) { e.kinp = 'Their number'; }
            agreeErrors(e);
        }
        vm.e = e;
        if (Object.keys(e).length) { focusFirst(); return; }
        var body = { name: String(K.name).trim(), email: String(K.email).trim(), phone: K.phone, dob: K.dob };
        if (K.slot) { body.start = K.slot.start; }
        if (vm.u18() && !vm.desk) { angular.extend(body, { guardian_name: String(K.gname).trim(), guardian_rel: K.grel, guardian_email: String(K.gemail).trim(), guardian_phone: K.gphone }); }
        else {
            if (vm.u18()) { angular.extend(body, { guardian_name: String(K.gname).trim(), guardian_rel: K.grel, guardian_phone: K.gphone }); }
            else { angular.extend(body, { kin_name: String(K.kin).trim(), kin_phone: K.kinp }); }
            angular.extend(body, { weight_ok: true, t1: true, t2: true, t3: true });
            if (K.sigType) { body.signature_typed = String(K.sigName).trim(); } else { body.signature = K.sig; }
        }
        send(body);
    };
    function agreeErrors(e) { var K = vm.K; if (!K.ok) { e.ok = 1; } if (!(K.t1 && K.t2 && K.t3)) { e.agree = 1; } if (!VchModel.signed(K)) { e.sig = 1; } }
    function focusFirst() {
        $timeout(function () {
            var el = document.querySelector('.vcu-page .ta-field--error input, .vcu-page .vch-check--bad, .vcu-page .vch-agrees--bad, .vcu-page .vch-sigbox--bad');
            if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); }
            if (el && el.focus) { el.focus(); }
        }, 30);
    }
    var FIELD = { kin_name: 'kin', kin_phone: 'kinp', guardian_name: 'gname', guardian_phone: 'gphone', guardian_email: 'gemail', guardian_rel: 'gname', weight_ok: 'ok', signature: 'sig', start: 'start' };
    function send(body, replace) {
        if (vm.busy) { return; }
        vm.busy = true; vm.sendErr = null;
        if (replace) { body.replace = true; }
        var p = vm.desk ? VcuData.deskFinish($stateParams.token, angular.extend({ device: vm.device }, body)) : VcuData.claim(vm.code, body);
        p.then(function (d) {
            if (!alive) { return; }
            vm.busy = false;
            if (d && d.success) { done(d, body); return; }
            ToastService.handledInline();
            var c = d && d.error;
            if (c === 'VALIDATION_ERROR' && (d.fields || d.field)) {
                var e2 = {}; angular.forEach(d.fields || {}, function (msg, k) { e2[FIELD[k] || k] = msg; });
                if (d.field && !Object.keys(e2).length) { e2[FIELD[d.field] || d.field] = d.message; }
                if (e2.start) { vm.whenNote = d.message || 'Choose a time'; go('when'); vm.loadSlots(null); return; }
                if (vm.step !== 'you') { go('you'); }
                vm.e = e2; focusFirst(); return;
            }
            if (c === 'TOO_YOUNG') { vm.e = { dob: d.message }; vm.tooYoung = d; return; }
            if (c === 'SLOT_TAKEN' || c === 'TOO_SOON') { vm.K.slot = null; vm.whenNote = d.message || 'That time has just gone. Choose another.'; go('when'); vm.loadSlots(vm.sl && vm.sl.from); return; }
            if (c === 'WAITING_PARENT') { vm.waitingParent = { msg: d.message, body: body }; return; }
            if (c === 'TOO_LATE_TO_MOVE') { vm.sendErr = d.message; return; }
            if (vm.desk && (c === 'DESK_CODE_EXPIRED' || c === 'DESK_CODE_REPLACED' || c === 'DESK_WRONG_DEVICE' || c === 'NOT_FOUND')) { deskDead(c, d.message); return; }
            if (vm.desk && c === 'DESK_DONE') { vm.done = { kind: 'desk', booking: vm.v.voucher.booking }; go('done'); forgetDesk(); return; }
            if (!vm.desk && (c === 'USED' || c === 'EXPIRED' || c === 'REFUNDED' || c === 'NOT_PAID' || c === 'NOT_FOUND' || c === 'TOO_MANY_TRIES')) { refusal(d, vm.code); return; }
            vm.sendErr = (d && d.message) || 'It could not be sent. Nothing has been booked: please try again.';
        });
    }
    vm.startAgain = function () { var w = vm.waitingParent; vm.waitingParent = null; if (w) { send(w.body, true); } };
    function done(d, body) {
        if (vm.desk) { vm.done = { kind: 'desk', booking: vm.v.voucher.booking, signed: true, calendar: deskCalendar() }; forgetDesk(); go('done'); return; }
        if (d.mode === 'parent') {
            vm.pw = { first: d.guardian_first_name || VchModel.first(vm.K.gname), to: d.sent_to || vm.K.gemail, held: d.held_until, start: d.start, end: d.end };
            if (vm.v) { vm.v.state = 'waiting_parent'; }
            go('waiting'); return;
        }
        vm.done = { kind: d.mode || 'asked', booking: d.booking, calendar: d.calendar, email: (d.account && d.account.email) || body.email || '', signed: !!body.t1 };
        if (vm.v) { vm.v.booking = angular.extend({}, vm.v.booking || {}, d.booking || {}); if (d.agreed) { vm.v.agreed = true; } vm.v.state = d.booking && d.booking.asked ? 'asked' : 'booked'; }
        go('done');
    }
    vm.calendar = function () {
        var c = vm.done && vm.done.calendar;
        if (!VcuFile.calendar(c)) { ToastService.warning('No date yet', 'There is no flight time to add yet.'); }
    };
    vm.backToVoucher = function () { lookup(vm.code); };

    /* ─────────── over to the parent ─────────── */
    function pwOf(p) { return { first: p.guardian_first_name || 'them', to: p.guardian_email || '', held: p.held_until, start: p.start, end: p.end, count: p.sent_count }; }
    vm.pwHeld = function () { var h = vm.pw && vm.pw.held; return h ? McFmt.day(h) + ' at ' + McFmt.time(h) : ''; };
    vm.pwAgain = function (withEmail) {
        if (vm.pwBusy) { return; }
        var em = withEmail ? String(vm.K.newg || '').trim() : '';
        if (withEmail && !VchModel.validEmail(em)) { vm.e = { newg: 'Their email, for the link' }; return; }
        vm.pwBusy = true;
        VcuData.parentAgain(vm.code, em).then(function (d) {
            vm.pwBusy = false;
            if (d && d.success) {
                vm.pw.to = d.sent_to || em || vm.pw.to; if (d.held_until) { vm.pw.held = d.held_until; }
                vm.pwChange = false; vm.K.newg = ''; vm.e = {};
                ToastService.success('Sent again', 'A new link is on its way to ' + vm.pw.to + '. The old one no longer works.');
                return;
            }
            ToastService.handledInline();
            if (d && d.error === 'NOT_WAITING') { lookup(vm.code); return; }
            if (d && d.field === 'guardian_email') { vm.e = { newg: d.message }; return; }
            vm.e = { pw: (d && d.message) || 'It could not be sent. Try again in a minute.' };
        });
    };

    /* ─────────── a flown voucher: its certificate (public, trimmed) ─────────── */
    vm.seeCert = function () {
        var raw = (vm.bad && vm.bad.raw) || vm.code || String(vm.K.code || '').replace(/\s+/g, '');
        vm.certBusy = true;
        VcuData.certificate(raw).then(function (d) {
            vm.certBusy = false;
            if (d && d.success) { vm.cert = d.certificate || d; vm.certC = VcuWords.certC(vm.cert); vm.certLog = VcuWords.logRows(vm.cert); vm.club = vm.cert.club || vm.club; go('cert'); return; }
            ToastService.handledInline();
            vm.bad = angular.extend({}, vm.bad || {}, { cert: false, certMsg: (d && d.message) || 'The certificate isn’t ready yet. It is made when the flight is booked in.' });
        });
    };
    vm.certPrint = function () { $timeout(function () { VchPrint.print(document.querySelector('.vcu-certview .vcf'), 'cert'); }); };

    /* ─────────── the desk code: the form opens itself (one device, 15 minutes) ─────────── */
    function readDesk() { try { var s = sessionStorage.getItem(DESK_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; } }
    function forgetDesk() { try { sessionStorage.removeItem(DESK_KEY); } catch (e) {} }
    function useDesk(form, device) {
        vm.device = device;
        vm.v = { state: 'booked', voucher: form.voucher || {}, flight: form.flight || {}, club: form.club || {}, wordings: form.wordings || {}, rules: { notice_hours: 48 } };
        vm.club = form.club || {};
        var v = vm.v.voucher;
        vm.K.name = ((v.first_name || '') + ' ' + (v.last_name || '')).trim();
        vm.K.email = v.email || '';
        vm.own = true;
        go('you');
    }
    function deskDead(code, msg) {
        forgetDesk();
        vm.dead = { code: code, msg: msg };
        go('deskold');
    }
    function deskCalendar() {
        var b = vm.v && vm.v.voucher && vm.v.voucher.booking;
        if (!b || !b.start) { return null; }
        return { title: (vm.flight().title || 'Voucher flight') + ' · ' + (vm.club.title || ''), start: b.start, end: b.end, location: vm.club.title || '', arrive: 15 };
    }
    vm.deskWhen = function () { var b = vm.v && vm.v.voucher && vm.v.voucher.booking; if (!b) { return ''; } var today = McFmt.today() === String(b.start).slice(0, 10);   /* the club's day (TaClock via McFmt) */ return (today ? 'today' : McFmt.day(b.start)) + ' at ' + McFmt.time(b.start); };

    /* ─────────── start ─────────── */
    if (vm.desk) {
        var tok = String($stateParams.token || ''), rec = readDesk();
        if (rec && rec.token === tok && rec.device && rec.form) { useDesk(rec.form, rec.device); }
        else {
            VcuData.deskOpen(tok).then(function (d) {
                if (!alive) { return; }
                if (d && d.success && d.device) {
                    try { sessionStorage.setItem(DESK_KEY, JSON.stringify({ token: tok, device: d.device, form: d })); } catch (e) {}
                    useDesk(d, d.device); return;
                }
                ToastService.handledInline();
                if (d && (d.error === 'NETWORK_ERROR' || d.error === 'REQUEST_FAILED')) { vm.down = d.message; go('down'); return; }
                deskDead((d && d.error) || 'NOT_FOUND', d && d.message);
            });
        }
    } else if ($stateParams.code) {
        var c0 = String($stateParams.code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
        vm.K.code = c0.length > 4 ? c0.slice(0, 4) + ' ' + c0.slice(4) : c0;
        if (c0.length < 8) { vm.e = { code: 'Type all eight letters and numbers' }; vm.step = 'code'; }
        else { lookup(c0); }
    } else {
        vm.step = 'code';
    }
}

/* ═════════════ The parent confirms: /voucher_parent/:token ═════════════
   voucher-customer.html vGuard: the page (who, when, the flight, where, you, the emergency number; the weight + the three
   agreements "For Lily: …"; the signature) → I confirm (the date is asked of the club now) | I don't agree (asked once more). */
app.controller('VcuParentController', VcuParentController);
VcuParentController.$inject = ['$scope', '$stateParams', '$timeout', 'VcuData', 'VcuWords', 'VchModel', 'McFmt', 'ToastService'];
function VcuParentController($scope, $stateParams, $timeout, VcuData, VcuWords, VchModel, McFmt, ToastService) {
    var vm = this, alive = true, token = String($stateParams.token || '');
    vm.M = VchModel; vm.F = McFmt; vm.W = VcuWords;
    vm.step = 'loading';
    vm.p = null;
    vm.G = { ok: false, t1: false, t2: false, t3: false, sig: '', sigType: false, sigName: '' };
    vm.e = {};
    vm.reason = '';
    $scope.$on('$destroy', function () { alive = false; });
    function top() { $timeout(function () { window.scrollTo(0, 0); }); }
    function go(s) { vm.step = s; vm.e = {}; vm.sendErr = null; top(); }
    vm.go = go;
    vm.who = function () { return (vm.p && vm.p.who && (vm.p.who.first_name || VchModel.first(vm.p.who.name))) || 'They'; };
    vm.g = function () { return (vm.p && vm.p.guardian && (vm.p.guardian.first_name || VchModel.first(vm.p.guardian.name))) || ''; };
    vm.relWord = function () { return vm.p && vm.p.guardian && vm.p.guardian.rel === 'guardian' ? 'legal guardian' : 'parent'; };
    vm.when = function () { return vm.p && vm.p.when ? VcuWords.slot(vm.p.when.start) : ''; };
    vm.contact = function () { return VcuWords.contact(vm.p && vm.p.club); };
    vm.club = function () { return (vm.p && vm.p.club) || {}; };
    vm.held = function () { var h = vm.p && vm.p.held_until; return h ? McFmt.day(h) + ' at ' + McFmt.time(h) : ''; };

    load();
    function load() {
        vm.step = 'loading';
        VcuData.parent(token).then(function (d) {
            if (!alive) { return; }
            if (d && d.success) {
                vm.p = d;
                vm.step = { open: 'page', confirmed: 'confirmed', declined: 'declined', expired: 'expired', replaced: 'replaced' }[d.state] || 'page';
                return;
            }
            ToastService.handledInline();
            var c = d && d.error;
            if (c === 'TOO_MANY_TRIES') { vm.waitS = +d.wait_seconds || 30; vm.step = 'busy'; return; }
            if (c === 'NOT_FOUND' || c === 'VALIDATION_ERROR') { vm.step = 'invalid'; return; }
            vm.down = (d && d.message) || 'This page could not be opened.'; vm.step = 'down';
        });
    }
    vm.reload = load;
    vm.confirm = function () {
        var G = vm.G, e = {};
        if (!G.ok) { e.ok = 1; } if (!(G.t1 && G.t2 && G.t3)) { e.agree = 1; } if (!VchModel.signed(G)) { e.sig = 1; }
        vm.e = e;
        if (Object.keys(e).length) { focusFirst(); return; }
        if (vm.busy) { return; }
        vm.busy = true; vm.sendErr = null;
        var body = { weight_ok: true, t1: true, t2: true, t3: true };
        if (G.sigType) { body.signature_typed = String(G.sigName).trim(); } else { body.signature = G.sig; }
        VcuData.parentConfirm(token, body).then(function (d) {
            if (!alive) { return; }
            vm.busy = false;
            if (d && d.success) { vm.done = d; go('done'); return; }
            ToastService.handledInline();
            var c = d && d.error;
            if (c === 'VALIDATION_ERROR' && d.fields) { var m = { weight_ok: 'ok', signature: 'sig' }, e2 = {}; angular.forEach(d.fields, function (msg, k) { e2[m[k] || k] = msg; }); vm.e = e2; focusFirst(); return; }
            var to = { ALREADY_CONFIRMED: 'confirmed', ALREADY_DECLINED: 'declined', LINK_EXPIRED: 'expired', LINK_REPLACED: 'replaced', NOT_FOUND: 'invalid', SLOT_TAKEN: 'taken' }[c];
            if (to) { vm.endMsg = d.message; go(to); return; }
            if (c === 'REFUNDED' || c === 'EXPIRED' || c === 'USED' || c === 'NOT_PAID') { vm.endMsg = d.message; go('refused'); return; }
            vm.sendErr = (d && d.message) || 'Something went wrong saving that. Nothing has been booked: please try again.';
        });
    };
    vm.decline = function () {
        if (vm.busy) { return; }
        vm.busy = true;
        VcuData.parentDecline(token, String(vm.reason || '').trim()).then(function (d) {
            if (!alive) { return; }
            vm.busy = false;
            if (d && d.success) { vm.declined = d; go('declinedNow'); return; }
            ToastService.handledInline();
            var to = { ALREADY_CONFIRMED: 'confirmed', ALREADY_DECLINED: 'declined', LINK_EXPIRED: 'expired', LINK_REPLACED: 'replaced', NOT_FOUND: 'invalid' }[d && d.error];
            if (to) { vm.endMsg = d.message; go(to); return; }
            vm.sendErr = (d && d.message) || 'It could not be sent. Try again in a moment.';
        });
    };
    function focusFirst() {
        $timeout(function () {
            var el = document.querySelector('.vcu-page .vch-check--bad, .vcu-page .vch-agrees--bad, .vcu-page .vch-sigbox--bad, .vcu-page .ta-field--error input');
            if (el && el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); }
            if (el && el.focus) { el.focus(); }
        }, 30);
    }
}

/* ═════════════ After the flight (My Account): one certificate, its logbook lines, the replay, learning to fly ═════════════ */
app.controller('VcuAfterController', VcuAfterController);
VcuAfterController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$window', 'VcuData', 'VcuFile', 'VcuWords', 'VchPrint', 'TaDocFull', 'McFmt', 'ToastService'];
function VcuAfterController($scope, $state, $stateParams, $timeout, $window, VcuData, VcuFile, VcuWords, VchPrint, TaDocFull, McFmt, ToastService) {
    var vm = this, alive = true, pdf = null, pdfUrl = null, full = null;
    vm.F = McFmt; vm.W = VcuWords;
    vm.loading = true;
    vm.err = null;
    vm.canShare = VcuFile.canShare();
    $scope.$on('$destroy', function () { alive = false; if (full) { try { full.close(); } catch (e) {} } if (pdfUrl) { URL.revokeObjectURL(pdfUrl); } });

    load();
    function load() {
        vm.loading = true; vm.err = null;
        VcuData.cert($stateParams.id).then(function (d) {
            if (!alive) { return; }
            vm.loading = false;
            if (d && d.success && d.certificate) {
                var c = d.certificate;
                vm.cert = c; vm.c = VcuWords.certC(c); vm.log = VcuWords.logRows(c);
                vm.first = VcuWords.first(c.facts && c.facts.who);
                return;
            }
            vm.err = d && d.error === 'NOT_FOUND' ? { icon: 'fa-award', t: 'No certificate here', s: 'It isn’t one of yours, or it was taken back. Your certificates are with your vouchers.' }
                : { icon: 'fa-exclamation-triangle', t: 'The certificate could not be loaded', s: (d && d.message) || 'Try again in a moment.', retry: true };
        });
    }
    vm.reload = load;
    vm.when = function () { return vm.cert && vm.cert.facts ? McFmt.dayLong(vm.cert.facts.date) : ''; };
    function getPdf() {
        if (pdf) { return { then: function (fn) { return fn(pdf); } }; }
        vm.pdfBusy = true;
        return VcuData.certPdf($stateParams.id).then(function (d) {
            vm.pdfBusy = false;
            if (d && d.success && d.data) { pdf = d; return d; }
            ToastService.error('The PDF could not be made', (d && d.message) || 'Try again in a moment.');
            return null;
        });
    }
    vm.download = function () { getPdf().then(function (d) { if (d) { VcuFile.download(d); } }); };
    vm.share = function () { getPdf().then(function (d) { if (d) { VcuFile.share(d, 'My flight certificate'); } }); };
    vm.print = function () { $timeout(function () { VchPrint.print(document.querySelector('.vcu-afcert .vcf'), 'cert'); }); };
    /* the certificate full screen, to zoom: the A4 PDF in the shared lightbox (TaDocFull) */
    vm.full = function () {
        getPdf().then(function (d) {
            if (!d) { return; }
            if (!pdfUrl) { pdfUrl = VcuFile.url(d); }
            full = TaDocFull.open({ index: 0, count: 1, actions: true, onClose: function () { full = null; },
                at: function () { return { url: pdfUrl, kind: 'pdf', title: 'Certificate of flight', sub: vm.when(), name: d.filename || 'certificate.pdf', ext: 'pdf' }; } });
        });
    };
    vm.replay = function () { var r = vm.cert && vm.cert.replay; if (r && r.plane_log_sheet_id) { $state.go('dashboard.flight_replay', { flight_id: r.plane_log_sheet_id }); } };
    vm.learn = function () { $state.go('dashboard.v2.syllabus'); };
    vm.site = function () { var w = vm.cert && vm.cert.club && vm.cert.club.website; return w ? (/^https?:\/\//i.test(w) ? w : 'https://' + w) : ''; };
    vm.give = function () { var u = vm.site(); if (u) { $window.open(u, '_blank', 'noopener'); } };
}

/* ═════════════ <vbi-voucher bk="vm"> — the book-in's voucher block (voucher-book-in.html, the Times card) ═════════════
   On a voucher flight (context `voucher`; the quote's `voucher` once priced): its length brakes off to brakes on, how far
   the flight was from it, "Round it to the voucher's N minutes" (already chosen, offered within 10 minutes either way) or
   "Keep", and what rounding changes (brakes on, brakes to brakes; never the airborne time). The choice rides on the quote
   and the commit as voucher_round (bookin.js quote_inputs). Nothing is drawn on any other flight. */
app.directive('vbiVoucher', vbiVoucherDirective);
vbiVoucherDirective.$inject = [];
function vbiVoucherDirective() {
    return {
        restrict: 'E',
        scope: { bk: '=' },
        templateUrl: 'views/v2/voucher_public/_vbi.html',
        link: function (scope) {
            function p2(n) { return (n < 10 ? '0' : '') + n; }
            function hm(m) { m = Math.round(+m || 0); return Math.floor(m / 60) + ':' + p2(m % 60); }
            function t5(s) { return s ? String(s).slice(0, 5) : ''; }
            scope.x = null;
            scope.hm = hm;
            function build() {
                var bk = scope.bk, q = bk && bk.quote, cv = bk && bk.ctx && bk.ctx.voucher, qv = q && q.voucher;
                if (!cv && !qv) { scope.x = null; return; }
                var v = angular.extend({}, cv || {}, qv || {});
                var round = !(bk.bk && bk.bk.voucherRound === false);
                var first = String(v.who || '').trim().split(/\s+/)[0] || 'their';
                // "priced" = the quote has a FLOWN time (brakes on entered): the quote carries `voucher` from the first load,
                // so until then the block says what will happen (review 20 Nov: it went silent before brakes on)
                var x = { v: v, first: first, round: round, priced: !!(qv && (+qv.flown_minutes > 0 || qv.brakes_on_flown)), len: +v.minutes || 0 };
                if (qv && x.len) {
                    x.flown = +qv.flown_minutes || 0; x.diff = +qv.diff || 0; x.over = x.diff > 0; x.by = Math.abs(x.diff) + ' minute' + (Math.abs(x.diff) === 1 ? '' : 's');
                    x.can = !!qv.can_round; x.exact = !!qv.exact; x.far = !!qv.far || qv.why_not === 'far'; x.landing = qv.why_not === 'landing_after';
                    x.takeoff = qv.why_not === 'takeoff_after';   // Q40 (21 Nov 2026): rounding down never goes before the take-off
                    x.off = t5(qv.brakes_off); x.onFlown = t5(qv.brakes_on_flown); x.onRec = t5(qv.brakes_on_recorded); x.rounded = !!qv.rounded;
                    x.onRound = x.off ? (function () { var a = x.off.split(':'), m = (+a[0]) * 60 + (+a[1]) + x.len; return p2(Math.floor(m / 60) % 24) + ':' + p2(m % 60); })() : '';
                    x.air = qv.airborne_minutes != null ? hm(qv.airborne_minutes) : '';
                    var tk = bk.bk && bk.bk.t ? t5(bk.bk.t.to) : '', ld = bk.bk && bk.bk.t ? t5(bk.bk.t.ld) : '';
                    var claimed = !!(bk.bk_claimed && bk.bk_claimed());
                    if (claimed && bk.bk_eff) { var e = bk.bk_eff() || {}; tk = t5(e.to) || tk; ld = t5(e.ld) || ld; }
                    x.ld = ld;
                    x.src = claimed ? 'from the tracker' : (tk && ld ? 'as entered' : 'no take-off or landing entered, so the brakes times');
                    // Q40 (owner, 21 Nov 2026, "airborne time never changes"): rounded down, brakes on may come before the landing
                    // (no landing entered = the landing stays at brakes on as flown); said under the choice, never refused
                    x.ldAt = ld || x.onFlown;
                    x.beforeLd = !!(x.can && x.over && x.onRound && x.ldAt && x.onRound < x.ldAt);
                    x.delta = [['Brakes on', x.onFlown, x.onRound], ['Brakes to brakes', hm(x.flown), hm(x.len)],
                        ['Airborne', '', (x.air || '—') + ', unchanged <span class="vbi-quiet">(' + (tk && ld ? tk + ' to ' + ld + ', ' : '') + x.src + ')</span>'],
                        ['Kept beside it', '', 'The brakes times before rounding, ' + x.off + ' to ' + x.onFlown + ', and that you rounded them']];
                }
                // keep the same object while nothing changed (mc-delta's rows binding watches by reference)
                var key = angular.toJson([x.v.id, x.v.minutes, x.round, x.priced, x.flown, x.diff, x.can, x.exact, x.far, x.landing, x.takeoff, x.beforeLd, x.off, x.onFlown, x.onRec, x.air, x.ld, x.src]);
                if (scope.x && scope.key === key) { return; }
                scope.key = key; scope.x = x;
            }
            scope.$watch(function () { var bk = scope.bk || {}; return [bk.quote && bk.quote.voucher, bk.ctx && bk.ctx.voucher, bk.bk && bk.bk.voucherRound, bk.bk && bk.bk.t]; }, build, true);
            scope.set = function (on) {
                var bk = scope.bk; if (!bk || !bk.bk) { return; }
                if ((bk.bk.voucherRound !== false) === !!on) { return; }
                bk.bk.voucherRound = !!on;
                if (bk.bk_requote) { bk.bk_requote(); }
            };
        }
    };
}

/* ═════════════ The office's flown voucher: the certificate as MADE (vouchers_customer) ═════════════
   <vcu-made-cert club-id="vm.club" v="vm.v" can-send="vm.can.work" made="vm.madeCert"> — on Ops › Vouchers › one voucher. Once a
   certificate is made (book-in, Change a flight, "Yes, it flew"), the office sees THAT one (UTC, the track, the A4 PDF):
   GET manage_club/v2/voucher_docs/{club}/certificate/{voucher_id}; Print it, Download (the PDF), Email it again (Ops:
   POST …/send {email}). Sets `made` true so the page's live drawing steps aside. Nothing is drawn while none is made.
   <vcu-voucher-pdf club-id="vm.club" voucher-id="vm.id"> — "Download" on the voucher card: the printed voucher as a PDF. */
app.directive('vcuMadeCert', vcuMadeCertDirective);
vcuMadeCertDirective.$inject = ['$http', '$timeout', 'VcuFile', 'VcuWords', 'VchPrint', 'VchModel', 'TaDocFull', 'ToastService'];
function vcuMadeCertDirective($http, $timeout, VcuFile, VcuWords, VchPrint, VchModel, TaDocFull, ToastService) {
    return {
        restrict: 'E',
        scope: { clubId: '=', v: '=', canSend: '=', made: '=?' },
        templateUrl: 'views/v2/voucher_public/_made_cert.html',
        link: function (scope, element) {
            var pdf = null, url = null, full = null, asked = null;
            scope.cert = null; scope.send = null;
            function base() { return '/api/v1/manage_club/v2/voucher_docs/' + (+scope.clubId || 0) + '/certificate/' + (+(scope.v && scope.v.id) || 0); }
            function data(res) { return (res && res.data) || {}; }
            scope.$watch(function () { var v = scope.v; return v ? v.id + '|' + ((v.status && v.status.k) || '') : ''; }, function (key) {
                if (!key || key === asked) { return; }
                asked = key; scope.cert = null; scope.made = false; pdf = null;
                if (!(scope.v.status && scope.v.status.k === 'flown')) { return; }
                $http.get(base()).then(function (res) {
                    var d = data(res);
                    if (d.success && d.certificate) { scope.cert = d.certificate; scope.c = VcuWords.certC(d.certificate); scope.to = d.person_email || d.email_to || ''; scope.made = true; }
                }, function () {});
            });
            scope.$on('$destroy', function () { if (full) { try { full.close(); } catch (e) {} } if (url) { URL.revokeObjectURL(url); } });
            function getPdf() {
                if (pdf) { return { then: function (fn) { return fn(pdf); } }; }
                scope.busy = true;
                return $http.get(base() + '/pdf').then(function (res) {
                    scope.busy = false; var d = data(res);
                    if (d.success && d.data) { pdf = d; return d; }
                    ToastService.error('The PDF could not be made', d.message || 'Try again in a moment.'); return null;
                }, function () { scope.busy = false; ToastService.error('The PDF could not be made', 'Try again in a moment.'); return null; });
            }
            scope.download = function () { getPdf().then(function (d) { if (d) { VcuFile.download(d); } }); };
            scope.print = function () { $timeout(function () { VchPrint.print(element[0].querySelector('.vcf'), 'cert'); }); };
            scope.full = function () {
                getPdf().then(function (d) {
                    if (!d) { return; }
                    if (!url) { url = VcuFile.url(d); }
                    full = TaDocFull.open({ index: 0, count: 1, actions: true, onClose: function () { full = null; },
                        at: function () { return { url: url, kind: 'pdf', title: 'Certificate of flight', sub: (scope.cert.facts && scope.cert.facts.who) || '', name: d.filename || 'certificate.pdf', ext: 'pdf' }; } });
                });
            };
            scope.ask = function () { scope.send = { email: scope.to, err: '', busy: false }; };
            scope.cancel = function () { scope.send = null; };
            scope.go = function () {
                var s = scope.send; if (!s || s.busy) { return; }
                if (s.email && !VchModel.validEmail(s.email)) { s.err = 'An email address'; return; }
                s.busy = true; s.err = '';
                $http.post(base() + '/send', s.email ? { email: String(s.email).trim() } : {}).then(function (res) {
                    var d = data(res); s.busy = false;
                    if (d.success) { scope.send = null; ToastService.success('Sent', 'The certificate is on its way to ' + (d.sent_to || s.email) + ', with the PDF.'); return; }
                    ToastService.handledInline(); s.err = d.message || 'It could not be sent. Try again in a moment.';
                }, function (res) { s.busy = false; var d = data(res); ToastService.handledInline(); s.err = d.message || 'It could not be sent. Try again in a moment.'; });
            };
        }
    };
}
app.directive('vcuVoucherPdf', vcuVoucherPdfDirective);
vcuVoucherPdfDirective.$inject = ['$http', 'VcuFile', 'ToastService'];
function vcuVoucherPdfDirective($http, VcuFile, ToastService) {
    return {
        restrict: 'E',
        scope: { clubId: '=', voucherId: '=' },
        template: '<button type="button" class="ta-btn" ng-click="go()" ng-disabled="busy" data-e2e="vcu-voucher-pdf" no-busy-guard><i class="fas" ng-class="busy ? \'fa-spinner fa-spin\' : \'fa-download\'"></i>Download</button>',
        link: function (scope) {
            scope.go = function () {
                if (scope.busy) { return; }
                scope.busy = true;
                $http.get('/api/v1/manage_club/v2/voucher_docs/' + (+scope.clubId || 0) + '/voucher/' + (+scope.voucherId || 0) + '/pdf').then(function (res) {
                    scope.busy = false; var d = (res && res.data) || {};
                    if (d.success && d.data) { VcuFile.download(d); return; }
                    ToastService.error('The PDF could not be made', d.message || 'Try again in a moment.');
                }, function () { scope.busy = false; ToastService.error('The PDF could not be made', 'Try again in a moment.'); });
            };
        }
    };
}
