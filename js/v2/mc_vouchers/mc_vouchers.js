/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Vouchers (Ops) + Voucher setup, and the SHARED voucher pieces · package `vouchers_office` (wave 1), 20 Nov 2026.
   Design: mockups/manage-club/vouchers.html, voucher-setup.html, voucher-world.js, voucher-certificates.html (renderers).
   Contract: mockups/v2-build/manage-club/vouchers_office-be.md (+ -fix.md) — every read and write is a v2 route under
   /api/v1/manage_club/v2/vouchers/{club}/… (and the public desk form /api/v1/pub/v2/vouchers/desk/{token}/…).
   Report: mockups/v2-build/manage-club/vouchers_office-fe.md.

   This file: the states and maps, the data factory (VchData), the shared helpers (VchModel, VchStatus), the kiosk store +
   the KIOSK_LOCKED interceptor, printing (VchPrint) and the SHARED pieces the customer package (vouchers_customer) reuses:
     <vch-pic flight-id="…" photo="dataUri" cls="vch-thumb">        a voucher flight's picture (its photo, else a drawn sky)
     <vch-qr text="https://…" cls="vtk__qrimg" label="…">           a real QR square (libs/js/qrcode-generator.js)
     <vch-ticket v="voucher" look="look" club="club" flight="flight?" url="qr text?">   the printed voucher (vtk-, cqw)
     <vch-cert c="cert" look="certLook" club="club" club-time="true">   the flight certificate (vcf-, four looks, A4 landscape)
     <vch-agree m="state" flight="{min_age, max_weight_kg}" voucher="{expiry}" wordings="{t1,t2,t3}" for-who="Emma" err="errors" notice="48">
                     the weight line + the three agreements, each readable in a dialog with "I agree" (state: ok, t1, t2, t3)
     <vch-sign m="state" err="errors">                               the signature: <sig-pad> (finger / mouse) or a typed full name
                     (state: sig = data:image/png…, sigType, sigName). VchModel.signed(state) → is it signed?
   The pages: js/v2/mc_vouchers/mc_vouchers_work.js (Ops) and mc_voucher_setup.js (Setup). Views views/v2/mc_vouchers/,
   styles css/v2/mc-vouchers.css (vch- vtk- vcf- tav-). No native <select>, alert, confirm or prompt anywhere.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', '$httpProvider', function ($stateProvider, DesignRoutesProvider, $httpProvider) {
    var V = 'views/v2/mc_vouchers/';
    function st(name, url, tpl, ctrl, data, extra) {
        $stateProvider.state(name, angular.extend({ url: url, templateUrl: V + tpl, controller: ctrl, controllerAs: 'vm', data: data }, extra || {}));
    }
    // ── Ops › Vouchers (the working side) — read by Ops and Accounting; Sales is Accounting's tab
    st('dashboard.v2.mc_vouchers', '/manage_club/vouchers?tab&filter&src&q', 'list.html', 'McVouchersController', { mcArea: 'ops', mcOpen: ['accounting'] }, { reloadOnSearch: false });
    st('dashboard.v2.mc_voucher_sell', '/manage_club/vouchers/add', 'sell.html', 'McVoucherSellController', { mcArea: 'ops' });
    st('dashboard.v2.mc_voucher_other', '/manage_club/vouchers/other_seller', 'other.html', 'McVoucherOtherController', { mcArea: 'ops' });
    st('dashboard.v2.mc_voucher', '/manage_club/vouchers/edit/:id?dlg', 'one.html', 'McVoucherController', { mcArea: 'ops', mcOpen: ['accounting'] }, { reloadOnSearch: false });
    // ── Admin › Voucher setup (Ops staff, admins, super admins): six tabs; each v1 page lands on its own tab
    st('dashboard.v2.mc_voucher_setup', '/manage_club/experiences?tab', 'setup.html', 'McVoucherSetupController', { mcArea: 'admin', mcOpen: ['ops'] }, { reloadOnSearch: false });
    st('dashboard.v2.mc_voucher_codes', '/manage_club/experience_discounts', 'setup.html', 'McVoucherSetupController', { mcArea: 'admin', mcOpen: ['ops'], vchTab: 'codes' });
    st('dashboard.v2.mc_voucher_code_add', '/manage_club/experience_discounts/add', 'setup.html', 'McVoucherSetupController', { mcArea: 'admin', mcOpen: ['ops'], vchTab: 'codes', vchDlg: 'add' });
    st('dashboard.v2.mc_voucher_code', '/manage_club/experience_discounts/edit/:id', 'setup.html', 'McVoucherSetupController', { mcArea: 'admin', mcOpen: ['ops'], vchTab: 'codes', vchDlg: 'edit' });
    st('dashboard.v2.mc_voucher_widget', '/manage_club/voucher_widget', 'setup.html', 'McVoucherSetupController', { mcArea: 'admin', mcOpen: ['ops'], vchTab: 'widget' });
    st('dashboard.v2.mc_voucher_flight_add', '/manage_club/experiences/add', 'flight.html', 'McVoucherFlightController', { mcArea: 'admin', mcOpen: ['ops'] });
    st('dashboard.v2.mc_voucher_flight', '/manage_club/experiences/edit/:id', 'flight.html', 'McVoucherFlightController', { mcArea: 'admin', mcOpen: ['ops'] });
    // ── The handed-over screen ("Hand over this screen"): a page of its OWN, outside the app shell — no header, no menu,
    // no Manage Club guard (the session is locked: every authenticated call answers KIOSK_LOCKED until the step-up unlock).
    // Always light (alwaysLight, NightModeService): the customer holding the iPad never gets the staff member's Night.
    $stateProvider.state('mc_voucher_kiosk', { url: '/manage_club/vouchers/kiosk/:id', templateUrl: V + 'kiosk.html', controller: 'McVoucherKioskController',
        controllerAs: 'vm', data: { v2Design: true, alwaysLight: true } });

    DesignRoutesProvider
        .map('dashboard.manage_club.vouchers', 'dashboard.v2.mc_vouchers')
        .map('dashboard.manage_club.vouchers.add', 'dashboard.v2.mc_voucher_sell')
        .map('dashboard.manage_club.vouchers.edit', 'dashboard.v2.mc_voucher')
        .map('dashboard.manage_club.experiences', 'dashboard.v2.mc_voucher_setup')
        .map('dashboard.manage_club.experiences.add', 'dashboard.v2.mc_voucher_flight_add')
        .map('dashboard.manage_club.experiences.edit', 'dashboard.v2.mc_voucher_flight')
        .map('dashboard.manage_club.experience_discounts', 'dashboard.v2.mc_voucher_codes')
        .map('dashboard.manage_club.experience_discounts.add', 'dashboard.v2.mc_voucher_code_add')
        .map('dashboard.manage_club.experience_discounts.edit', 'dashboard.v2.mc_voucher_code')
        .map('dashboard.manage_club.voucher_widget', 'dashboard.v2.mc_voucher_widget')
        .classic('dashboard.v2.mc_voucher_other', 'dashboard.manage_club.vouchers.add');

    // a KIOSK_LOCKED answer anywhere (a refresh, a background read) brings the screen back to its hand-over page
    $httpProvider.interceptors.push('VchKioskInterceptor');
}]);

/* ═════════════ VchData — the package's API (vouchers_office-be.md §3–5) ═════════════
   Every call resolves (never rejects): the body, or { success: false, error, message } when the request failed. */
app.factory('VchData', VchData);
VchData.$inject = ['$http', '$q'];
function VchData($http, $q) {
    var cache = {};      // the setup read per club: { at, data } (the six tabs and the flight page share it)
    function base(club) { return '/api/v1/manage_club/v2/vouchers/' + (+club || 0); }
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
    function get(club, path, p) { return $http.get(base(club) + path + qs(p)).then(ok, bad); }
    function post(club, path, body) { return $http.post(base(club) + path, body || {}).then(ok, bad); }
    function put(club, path, body) { return $http.put(base(club) + path, body || {}).then(ok, bad); }
    function del(club, path) { return $http['delete'](base(club) + path).then(ok, bad); }
    function upload(club, path, file) {
        var fd = new FormData();
        if (file) { fd.append('file', file); }
        return $http.post(base(club) + path, fd, { transformRequest: angular.identity, headers: { 'Content-Type': undefined } }).then(ok, bad);
    }
    function vo(id, action) { return '/voucher/' + (+id || 0) + (action ? '/' + action : ''); }
    function setup(club, fresh) {
        var c = cache[String(club)];
        if (!fresh && c && (Date.now() - c.at) < 60000) { return c.p; }
        var p = get(club, '/setup').then(function (d) { if (!d || d.success === false) { delete cache[String(club)]; } return d; });
        cache[String(club)] = { at: Date.now(), p: p };
        return p;
    }
    return {
        // the working side
        list: function (club, p) { return get(club, '/list', p); },
        one: function (club, id) { return get(club, vo(id)); },
        slots: function (club, id, p) { return get(club, vo(id, 'slots'), p); },
        book: function (club, id, body) { return post(club, vo(id, 'book'), body); },
        confirm: function (club, id) { return post(club, vo(id, 'confirm')); },
        flown: function (club, id) { return post(club, vo(id, 'flown')); },
        notFlown: function (club, id, body) { return post(club, vo(id, 'not_flown'), body); },
        resend: function (club, id, body) { return post(club, vo(id, 'resend'), body); },
        extend: function (club, id, days) { return post(club, vo(id, 'extend'), { days: days }); },
        who: function (club, id, body) { return post(club, vo(id, 'who'), body); },
        called: function (club, id) { return post(club, vo(id, 'called')); },
        refund: function (club, id, body) { return post(club, vo(id, 'refund'), body); },
        paid: function (club, id) { return post(club, vo(id, 'paid')); },
        cancelSale: function (club, id) { return post(club, vo(id, 'cancel_sale')); },
        sell: function (club, body) { return post(club, '/sell', body); },
        codeCheck: function (club, p) { return get(club, '/code_check', p); },
        other: function (club, body) { return post(club, '/other', body); },
        sales: function (club, p) { return get(club, '/sales', p); },
        salesExport: function (club, p) { return get(club, '/sales_export', p); },
        // at the desk
        desk: function (club, id) { return post(club, vo(id, 'desk')); },
        deskStatus: function (club, id) { return get(club, vo(id, 'desk')); },
        kiosk: function (club, id) { return post(club, vo(id, 'kiosk')); },
        kioskUnlock: function (club, token) { return post(club, '/kiosk_unlock', { step_up_token: token }); },
        paper: function (club, id, file) { return upload(club, vo(id, 'paper'), file); },
        addForm: function (club, id, file) { return upload(club, vo(id, 'form'), file); },
        form: function (club, id, fileId) { return get(club, vo(id, 'form'), { file_id: fileId }); },
        deskFinish: function (token, body) {
            return $http.post('/api/v1/pub/v2/vouchers/desk/' + encodeURIComponent(token) + '/finish', body || {}).then(ok, bad);
        },
        /* the buyer at the desk is a current member of the club (members/search, staff of the club): their user id, else 0.
           Card payments at the desk go through Take payment (McPay), which takes a member's invoices only. */
        buyerMember: function (club, email) {
            var em = String(email || '').trim().toLowerCase();
            if (!em) { return $q.when(0); }
            return $http.get('/api/v1/members/search/' + (+club || 0) + '?q=' + encodeURIComponent(em) + '&limit=5').then(function (res) {
                var m = (((res && res.data) || {}).members || []).filter(function (x) { return String(x.email || '').toLowerCase() === em; })[0];
                return m ? (+m.user_id || 0) : 0;
            }, function () { return 0; });
        },
        // setup
        setup: setup,
        dropSetup: function (club) { delete cache[String(club)]; },
        codeMake: function (club) { return get(club, '/code_make'); },
        photo: function (club, imageId) { return get(club, '/photo/' + (+imageId || 0)); },
        flightAdd: function (club, body) { return post(club, '/flight', body); },
        flightEdit: function (club, id, body) { return put(club, '/flight/' + (+id || 0), body); },
        flightSale: function (club, id, body) { return post(club, '/flight/' + (+id || 0) + '/sale', body); },
        flightDel: function (club, id) { return del(club, '/flight/' + (+id || 0)); },
        codeAdd: function (club, body) { return post(club, '/code', body); },
        codeEdit: function (club, id, body) { return put(club, '/code/' + (+id || 0), body); },
        codeDel: function (club, id) { return del(club, '/code/' + (+id || 0)); },
        widgetPut: function (club, body) { return put(club, '/widget', body); },
        widgetToken: function (club) { return post(club, '/widget_token'); },
        widgetMail: function (club, email) { return post(club, '/widget_mail', { email: email }); },
        /* the signed preview page (30 minutes; no money is taken in it) — Setup draws the real widget from it (Q5, 21 Nov) */
        widgetPreview: function (club) { return get(club, '/widget_preview'); },
        lookPut: function (club, body) { return put(club, '/look', body); },
        certPut: function (club, body) { return put(club, '/cert', body); },
        rulesPut: function (club, body) { return put(club, '/rules', body); },
        wordingPut: function (club, key, body) { return put(club, '/wording/' + key, body); },
        sellerAdd: function (club, body) { return post(club, '/seller', body); },
        sellerEdit: function (club, id, body) { return put(club, '/seller/' + (+id || 0), body); },
        sellerDel: function (club, id) { return del(club, '/seller/' + (+id || 0)); }
    };
}

/* ═════════════ VchStatus — ONE status per voucher, in the server's words (Models\VoucherStatus::of) ═════════════
   Never re-derive a status: the row's `status {k, tone, label, ic, grp, why}` is the word on every page (list, one voucher,
   My Account rows carry it as v2_status). This only draws it: the pill class, the hero dot, the chips, the row's button. */
app.factory('VchStatus', VchStatus);
VchStatus.$inject = [];
function VchStatus() {
    // the list's chips (mockup order) — `over` = expired, refunded or cancelled
    var CHIPS = [['all', 'All'], ['needs', 'Needs you'], ['open', 'Not booked yet'], ['booked', 'Booked'], ['done', 'Flown'], ['over', 'Expired or refunded']];
    var SOURCES = [['', 'Any source'], ['web', 'Your website'], ['desk', 'At the desk'], ['other', 'Other sellers']];
    // the row's one button (what "Needs you" asks) — drawn for whoever works the vouchers
    var ACT = { asked: 'Confirm', didit: 'Did it fly?', rebook: 'Rebook', call: 'Ring back', bounced: 'Fix it', ending: 'Book it', open: 'Book a date', unpaid: 'Take payment' };
    return {
        CHIPS: CHIPS, SOURCES: SOURCES,
        pill: function (st) { return 'ta-pill ta-pill--' + ((st && st.tone) || 'muted'); },
        hero: function (st) { var t = st && st.tone; return t === 'good' ? 'ok' : t === 'muted' ? 'muted' : t === 'bad' ? 'bad' : 'warn'; },
        act: function (st) { return (st && ACT[st.k]) || ''; },
        done: function (st) { return !!st && st.grp === 'done'; },
        over: function (st) { return !!st && (st.k === 'refunded' || st.k === 'flown' || st.k === 'cancelled'); }
    };
}

/* ═════════════ VchModel — the mockup's helpers (voucher-world.js) on the API's shapes ═════════════ */
app.factory('VchModel', VchModel);
VchModel.$inject = ['McFmt'];
function VchModel(McFmt) {
    /* a voucher flight's picture: a drawn sky (the five palettes of the mockup), chosen by the flight's id */
    var PIC = { day: ['#7dd3fc', '#38bdf8', '#fef3c7', '72% 30%'], dawn: ['#fdba74', '#f472b6', '#fde68a', '28% 62%'], coast: ['#67e8f9', '#0ea5e9', '#fef9c3', '80% 24%'],
        night: ['#312e81', '#0f172a', '#fbbf24', '70% 70%'], aero: ['#a5b4fc', '#6366f1', '#e0e7ff', '24% 26%'] };
    var PICS = ['day', 'dawn', 'coast', 'night', 'aero'];
    var SRC = { web: { t: 'Your website', ic: 'fa-globe', s: 'Bought through the widget' }, desk: { t: 'At the desk', ic: 'fa-cash-register', s: 'Sold by the office' } };
    /* the three things the person flying agrees to (VW.AGREE): key, icon, the sentence ticked, the one-line summary */
    var AGREE = [
        ['t1', 'fa-gift', 'I agree to the voucher’s terms', function (v) { return 'For one person' + (v && v.expiry ? ', until ' + McFmt.date(v.expiry) : '') + '. If the weather stops the flight, it is rebooked free.'; }],
        ['t2', 'fa-plane', 'I agree to the flight’s terms', function (v, f, other, notice) { return 'Arrive 15 minutes early with photo ID. Move the flight free until ' + (notice || 48) + ' hours before.' + (f && f.min_age ? ' Minimum age ' + f.min_age + '.' : '') + (f && f.max_weight_kg ? ' Maximum weight ' + f.max_weight_kg + ' kg.' : ''); }],
        ['t3', 'fa-file-signature', 'I give informed consent', function (v, f, other) { return 'Flying in a light aircraft is not like an airliner. I understand what it involves, and ' + (other ? 'they are' : 'I am') + ' fit to fly.'; }]
    ];
    /* SAMPLE tracks and signatures — for the certificate PREVIEWS in Setup only (voucher-world.js TRACKS: two real recordings
       reduced to an outline; SIG: a drawn line). A real certificate draws its own flight's track (vouchers_customer) or a compass. */
    var TRACKS = { local: { d: 'M281.1 228.0 C280.9 228.4 278.4 231.0 279.6 230.4 C280.7 229.7 287.1 228.7 288.0 224.1 C289.0 219.5 287.4 208.7 285.1 202.8 C282.9 197.0 281.0 195.7 274.6 189.2 C268.2 182.6 254.9 169.0 246.9 163.5 C238.9 158.0 242.7 160.8 226.9 156.2 C211.0 151.6 165.9 140.2 151.7 135.7 C137.5 131.2 145.5 133.7 141.6 129.3 C137.7 124.9 131.9 114.2 128.2 109.3 C124.5 104.3 122.2 106.6 119.5 99.6 C116.8 92.7 112.2 76.2 112.0 67.6 C111.7 59.0 113.9 53.8 118.0 48.1 C122.1 42.4 132.7 37.2 136.7 33.5 C140.7 29.9 134.7 26.2 142.1 26.1 C149.6 26.0 172.7 27.4 181.5 32.9 C190.3 38.5 191.6 52.0 194.9 59.4 C198.1 66.7 198.7 72.2 201.1 77.2 C203.5 82.1 204.1 81.9 209.3 89.0 C214.5 96.1 223.4 110.0 232.2 119.5 C241.1 129.1 257.6 141.0 262.5 146.4 C267.4 151.9 263.3 147.6 261.6 152.3 C259.9 156.9 253.7 169.3 252.1 174.5 C250.6 179.6 251.0 178.5 252.3 183.1 C253.6 187.8 257.7 196.4 259.7 202.6 C261.7 208.8 262.5 215.4 264.2 220.4 C265.9 225.4 268.4 230.2 269.9 232.5 C271.5 234.8 271.5 234.5 273.5 234.0 C275.4 233.5 280.2 230.2 281.5 229.2 C282.8 228.2 281.3 228.1 281.2 227.8', a: [281.1, 228.0], b: [281.2, 227.8], m: [181.5, 32.9], ang: 63 },
        away: { d: 'M283.7 231.9 C283.5 232.2 281.8 234.2 282.4 234.0 C283.0 233.8 286.7 233.6 287.5 230.8 C288.4 228.0 291.8 225.9 287.4 217.1 C282.9 208.4 276.2 186.2 261.0 178.3 C245.8 170.4 208.9 176.4 196.0 169.8 C183.2 163.3 189.6 150.5 184.0 138.8 C178.4 127.2 168.5 112.0 162.5 99.9 C156.6 87.9 151.2 72.3 148.3 66.6 C145.5 60.9 145.9 65.2 145.3 65.5 C144.6 65.7 143.4 67.3 144.5 68.1 C145.6 68.9 150.2 70.4 151.7 70.3 C153.2 70.2 153.4 68.6 153.4 67.6 C153.5 66.5 153.4 66.6 151.9 63.9 C150.3 61.1 148.3 55.5 143.9 51.1 C139.6 46.7 129.3 41.5 126.0 37.3 C122.7 33.2 126.3 28.2 124.2 26.4 C122.1 24.7 115.3 26.4 113.3 26.9 C111.3 27.4 111.6 27.9 112.2 29.4 C112.8 30.9 114.8 34.5 117.2 35.6 C119.5 36.7 125.1 35.8 126.3 36.0 C127.6 36.2 124.9 36.6 124.6 36.8', a: [283.7, 231.9], b: [124.6, 36.8], m: [151.7, 70.3], ang: -57 } };
    var SIG = 'M6 40 C 18 8, 30 8, 30 34 S 44 52, 54 26 S 66 12, 74 34 S 92 50, 104 24 S 122 10, 128 34 S 150 46, 214 18';
    var CERTS = [['modern', 'Modern', 'Clean and bright, with the track beside the name.'], ['classic', 'Classic', 'Cream paper, a fine border, serif lettering.'],
        ['night', 'Night', 'Dark, with the track glowing like a chart at night.'], ['sky', 'Sky', 'A band of sky across the top: bright and friendly.']];
    var SWATCH = ['#1e3a5f', '#0f766e', '#b45309', '#be123c', '#6d28d9', '#111827'];
    var FONTS = { site: 'inherit', system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', serif: 'Georgia, "Times New Roman", serif' };

    var m = {
        PIC: PIC, AGREE: AGREE, TRACKS: TRACKS, SIG: SIG, CERTS: CERTS, SWATCH: SWATCH, FONTS: FONTS,
        esc: esc, first: first, code: code, mins: mins, picKey: picKey, picStyle: picStyle, src: src, when: when,
        line: line, agreement: agreement, signed: signed, ageOf: ageOf, worth: worth, applyCode: applyCode, dates: dates,
        certSample: certSample, certLines: certLines, round5: round5, toUtc: toUtc, themeVars: themeVars, splitName: splitName,
        validEmail: validEmail, wordText: wordText, wordParse: wordParse, voucherUrl: voucherUrl
    };
    return m;

    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function first(n) { return String(n || '').trim().split(/\s+/)[0] || ''; }
    function code(v) { if (!v) { return ''; } if (v.code_display) { return v.code_display; } var c = String(v.code || v); return c.length > 4 ? c.slice(0, 4) + ' ' + c.slice(4) : c; }
    function mins(x) { x = +x || 0; return x < 60 ? x + ' minutes' : (x % 60 ? Math.floor(x / 60) + ' h ' + (x % 60) + ' min' : (x / 60 === 1 ? '1 hour' : x / 60 + ' hours')); }
    function picKey(id) { return PICS[(+id || 0) % PICS.length]; }
    function picStyle(key) { var p = PIC[key] || PIC.day; return '--p1:' + p[0] + ';--p2:' + p[1] + ';--p3:' + p[2] + ';--sun:' + p[3]; }
    function splitName(s) { var x = String(s || '').trim().replace(/\s+/g, ' '), i = x.indexOf(' '); return i < 0 ? { first_name: x, last_name: '' } : { first_name: x.slice(0, i), last_name: x.slice(i + 1) }; }
    function validEmail(s) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim()); }
    /* where a voucher came from: { t, ic, s, other } */
    function src(v) {
        if (v && v.source === 'other') { return { t: (v.seller && v.seller.name) || 'Another seller', ic: 'fa-store', s: 'Another seller', other: true }; }
        return SRC[(v && v.source) || 'web'] || SRC.web;
    }
    /* the list's "When" column (the mockup's when()) */
    function when(v) {
        var s = v.status || {}, b = v.booking;
        if (v.flown && s.k === 'flown') { return 'Flew ' + McFmt.date(v.flown.date); }
        if (v.refunded) { return 'Refunded ' + McFmt.date(v.refunded.at); }
        if (b) { return (s.k === 'asked' ? 'Asked for ' : s.k === 'didit' ? 'Was ' : 'Flies ') + McFmt.day(b.date); }
        return 'Sold ' + McFmt.date(v.sold_on);
    }
    /* the five moments from the sale to the flight (the mockup's line) */
    function line(v) {
        var s = v.status || {}, b = v.booking, so = src(v), w = esc(first(v.who.name)), done = s.grp === 'done';
        var booked = !!(b && !b.asked), flown = !!(v.flown && s.k === 'flown');
        var print = v.delivery === 'print' || (so.other && !v.who.email);
        var sentSub = v.bounced ? 'The email bounced' : so.other ? (v.seller_ref ? 'Their voucher ' + esc(v.seller_ref) : 'Their own voucher')
            : print ? 'Handed over on paper' : v.delivery === 'later' && !v.sent_at ? 'Goes by email on ' + McFmt.date(v.send_on) : 'By email, ' + McFmt.date(v.sent_at || v.sold_on);
        var sent = !v.bounced && !(v.delivery === 'later' && !v.sent_at);
        return [
            { cls: 'vch-line--done', t: 'Sold', s: McFmt.date(v.sold_on) + ' · ' + (so.other ? esc(so.t) : so.t.toLowerCase()) },
            { cls: sent ? 'vch-line--done' : (v.bounced ? 'vch-line--now' : ''), t: so.other ? 'Added' : print ? 'Printed' : 'Sent', s: sentSub },
            { cls: v.claimed ? 'vch-line--done' : (!v.bounced && !done ? 'vch-line--now' : ''), t: 'Claimed', s: v.claimed ? w + ' has a ToAviate login' : 'Not yet' },
            { cls: booked || flown ? 'vch-line--done' : (v.claimed && !done ? 'vch-line--now' : ''), t: 'Booked',
              s: (booked || flown) && b ? McFmt.day(b.date) + ' at ' + b.time : b && b.asked ? 'Asked for ' + McFmt.day(b.date) : v.not_flown ? 'Did not go: ' + esc(String(v.not_flown.why || '').toLowerCase()) : flown ? McFmt.date(v.flown.date) : 'No date yet' },
            { cls: flown ? 'vch-line--done' : (booked && !done ? 'vch-line--now' : ''), t: 'Flown', s: flown ? McFmt.date(v.flown.date) : 'Not yet' }
        ];
    }
    /* "Terms and consent" on a voucher: { t, s } (html-safe) */
    function agreement(v) {
        var a = v.agreement, s = v.status || {}, w = esc(first(v.who.name));
        if (a) {
            if (a.way === 'paper') { return { t: 'Signed on paper', s: 'recorded ' + McFmt.date(a.at) + (a.recorded_by ? ' by ' + esc(a.recorded_by) : '') + ' · ' + (a.file_id ? 'the form is attached' : 'no scan yet') }; }
            if (a.way === 'desk_ipad' || a.way === 'desk_scan') {
                return { t: 'Agreed at the desk', s: (a.way === 'desk_ipad' ? 'on the club’s screen' : 'from the desk code') + (a.signed ? ', signed' : '') + (a.guardian ? ' by ' + esc(a.guardian) + ' (' + esc(a.guardian_rel === 'guardian' ? 'legal guardian' : 'parent') + ')' : '') + ' · ' + McFmt.date(a.at) };
            }
            if (a.guardian) { return { t: 'Agreed by ' + esc(a.guardian), s: esc(a.guardian_rel === 'guardian' ? 'legal guardian' : 'parent') + (a.age != null ? ' · ' + w + ' is ' + a.age : '') + ' · ' + McFmt.date(a.at) }; }
            return { t: 'Agreed online', s: (a.signed ? 'signed · ' : '') + McFmt.date(a.at) };
        }
        if (s.grp === 'done' && s.k !== 'flown') { return { t: '—', s: '' }; }
        // e2e 22 Nov 2026: a flown voucher with nothing on file read "Not yet · asked when Sarah chooses a date"
        if (s.k === 'flown') { return { t: 'Not on file', s: 'flown before any agreement was recorded' }; }
        var pw = v.parent_wait;
        if (pw && pw.by) { return { t: 'Waiting for ' + esc(pw.by), s: esc(pw.rel || 'parent') + (pw.on ? ' · emailed ' + McFmt.date(pw.on) : '') }; }
        return { t: 'Not yet', s: 'asked when ' + w + ' chooses a date, or done at the desk' };
    }
    /* a signature from <vch-sign>: drawn, or a full name typed */
    function signed(M) { return !!M && (M.sigType ? String(M.sigName || '').trim().indexOf(' ') > 0 : !!M.sig); }
    /* DD/MM/YYYY (any separators) → age today, or null */
    function ageOf(dob) {
        var x = String(dob || '').replace(/\D/g, '');
        if (x.length !== 8) { return null; }
        var d = +x.slice(0, 2), mo = +x.slice(2, 4), y = +x.slice(4), t = new Date();
        if (!d || d > 31 || !mo || mo > 12 || y < 1900 || y > t.getFullYear()) { return null; }
        var a = t.getFullYear() - y;
        if (t.getMonth() + 1 < mo || (t.getMonth() + 1 === mo && t.getDate() < d)) { a--; }
        return a < 0 ? null : a;
    }
    /* a code's worth in words (the server's `worth` when it has one) */
    function worth(c) { if (!c) { return ''; } if (c.worth) { return c.worth; } var n = +c.n || 0; return c.kind === 'pct' ? n + '% off' : c.kind === 'off' ? McFmt.money(n) + ' off' : 'For ' + McFmt.money(n); }
    function applyCode(c, price) { var n = +c.n || 0; return !c ? price : c.kind === 'pct' ? Math.round(price * (100 - n)) / 100 : c.kind === 'off' ? Math.max(0, price - n) : n; }
    function dates(c) { return !c.from && !c.until ? 'No dates' : (c.from ? McFmt.date(c.from) : 'Now') + ' to ' + (c.until ? McFmt.date(c.until) : 'no end'); }
    function themeVars(th) { return '--tav-accent:' + (th.accent || '#1e3a5f') + ';--tav-r:' + (th.radius == null ? 14 : th.radius) + 'px;--tav-font:' + (FONTS[th.font] || FONTS.system); }
    /* the QR on a printed voucher: the booking page with the code in it (decided 16 Nov: toaviate.com/voucher/CODE) */
    function voucherUrl(c) { return 'https://toaviate.com/voucher/' + String(c || '').replace(/\s+/g, ''); }

    /* ── the certificate ── */
    function round5(t) {
        var p = String(t || '').split(':'); if (p.length < 2) { return t || ''; }
        var mm = Math.round(((+p[0]) * 60 + (+p[1])) / 5) * 5; mm = ((mm % 1440) + 1440) % 1440;
        return McFmt.p2(Math.floor(mm / 60)) + ':' + McFmt.p2(mm % 60);
    }
    /* "HH:MM" on a UK date (club time) → "HH:MM" UTC (GMT / BST from the browser's Europe/London rules) */
    function toUtc(date, hhmm) {
        var d = McFmt.pd(date), p = String(hhmm || '').split(':');
        if (!d || p.length < 2) { return hhmm || ''; }
        var guess = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), +p[0], +p[1]);
        var off = 0;
        try {
            var f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess));
            var h = 0, mi = 0; f.forEach(function (x) { if (x.type === 'hour') { h = +x.value; } if (x.type === 'minute') { mi = +x.value; } });
            off = ((h * 60 + mi) - ((+p[0]) * 60 + (+p[1])) + 1440) % 1440; if (off > 720) { off -= 1440; }
        } catch (e) { off = 0; }
        var u = new Date(guess - off * 60000);
        return McFmt.p2(u.getUTCHours()) + ':' + McFmt.p2(u.getUTCMinutes());
    }
    /* what the certificate prints, from the API's cert (one voucher's `cert`) or a sample: names, the sentence, the logbook strip */
    function certLines(c, look, clubTime) {
        if (!c) { return null; }
        look = look || {};
        var from = c.from_name || c.from || '', to = c.to_name || c.to || '';
        var when = '';
        var d = McFmt.pd(c.date);
        if (d) { when = d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
        var off = c.off, on = c.on;
        // off_utc / on_utc (12 Dec 2026, the two clocks) are the sheet's own times read through its clock: a tracker flight is UTC
        // already, a hand book-in club time carried over. Converting off / on "as club time" put a tracker flight an hour early in
        // summer; only an older backend (no off_utc) is still converted, as before
        if (c.off_utc && c.on_utc) { off = String(c.off_utc).slice(0, 5); on = String(c.on_utc).slice(0, 5); }
        else if (off && on && clubTime) { off = toUtc(c.date, off); on = toUtc(c.date, on); }
        if (off && on) { off = round5(off); on = round5(on); }
        var time = c.time;
        if (off && on) { var a = off.split(':'), b = on.split(':'), mm = ((+b[0]) * 60 + (+b[1])) - ((+a[0]) * 60 + (+a[1])); if (mm < 0) { mm += 1440; } time = Math.floor(mm / 60) + ':' + McFmt.p2(mm % 60); }
        var model = c.model || '', reg = c.reg || '';
        var did = (c.course ? 'flew the first lesson of the <b>' + esc(c.course) + '</b> course in ' + esc(model) + ' <b>' + esc(reg) + '</b>, from <b>' + esc(from) + '</b>'
            : 'took the controls of ' + esc(model) + (reg ? ' <b>' + esc(reg) + '</b>' : '') + (from ? ' and flew from <b>' + esc(from) + '</b>' : ' and flew'))
            + (c.away && to ? ' to <b>' + esc(to) + '</b>' : '') + (c.inst ? ' with flight instructor <b>' + esc(c.inst) + '</b>' : '') + (when ? ', on ' + when : '') + '.';
        var log = look.log !== false && off && on ? [['Date', McFmt.date(c.date)], ['Aircraft', model], ['Registration', reg], ['From', from], ['To', to],
            ['Brakes off', off], ['Brakes on', on], ['Time', time], ['Captain', c.inst || ''], ['Ldg', c.ldg == null ? '' : String(c.ldg)]] : null;
        var sig = c.sig || null;
        return { first: first(c.who), when: when, did: did, log: log, asRec: c.times_how === 'kept', sigImg: sig && String(sig).indexOf('data:image') === 0 ? sig : null,
            sigPath: sig && String(sig).indexOf('data:image') !== 0 ? sig : null, from: from, to: to };
    }
    /* the Setup previews' samples (VW.certSample): sample data, labelled as a sample on the page */
    /* inst = the instructor's name on the sample; sig = true when that instructor has saved a signature (a drawn sample line) */
    function certSample(kind, inst, sig) {
        var away = kind === 'away';
        return { who: 'Emma Clarke', title: kind === 'course' ? 'PPL(A): lesson 1' : '30-minute trial lesson', course: kind === 'course' ? 'PPL(A)' : null, date: McFmt.today(),
            reg: 'G-BMTJ', model: 'Cessna 152', inst: inst || 'Kate Ellis', sig: sig ? SIG : null, from_name: 'Denham', to_name: away ? 'Turweston' : 'Denham',
            off: '14:05', on: away ? '14:55' : kind === 'course' ? '15:05' : '14:35', ldg: 1, track: kind !== 'notrack', away: away, sample: true };
    }
    /* the club's own wording ↔ the dialog's text: a line in capitals is a heading, the lines after it its paragraph */
    function wordText(p) { return (p || []).map(function (x) { return String(x[0] || '').toUpperCase() + '\n' + (x[1] || ''); }).join('\n\n'); }
    function wordParse(text) {
        var out = [], cur = null;
        String(text || '').split(/\r?\n/).forEach(function (raw) {
            var l = raw.trim();
            if (!l) { return; }
            var caps = /[A-Z]/.test(l) && l === l.toUpperCase() && l.length <= 80;
            if (caps) { cur = [l.charAt(0) + l.slice(1).toLowerCase(), '']; out.push(cur); return; }
            if (!cur) { cur = ['', '']; out.push(cur); }
            cur[1] = cur[1] ? cur[1] + ' ' + l : l;
        });
        return out.filter(function (x) { return x[0] || x[1]; });
    }
}

/* ═════════════ VchPrint — print ONE thing on the page (the voucher, the certificate, the paper form) ═════════════
   A copy of the element goes into one <div class="vch-print-root"> on <body>; while body.vch-printing is on, the print
   shows only that (css/v2/mc-vouchers.css "printing": the certificate on an A4 landscape page). Taken away after printing. */
app.factory('VchPrint', VchPrint);
VchPrint.$inject = ['$timeout'];
function VchPrint($timeout) {
    return {
        print: function (el, kind) {
            if (!el) { return false; }
            var body = document.body, done = false, root = document.querySelector('body > .vch-print-root');
            if (!root) { root = document.createElement('div'); body.appendChild(root); }
            root.className = 'vch-print-root vch-print-root--' + (kind || 'ticket');
            root.innerHTML = '';
            var copy = el.cloneNode(true);
            copy.classList.add('vch-print-me');
            root.appendChild(copy);
            body.classList.add('vch-printing');
            function clean() {
                if (done) { return; }
                done = true;
                body.classList.remove('vch-printing');
                root.innerHTML = '';
                window.removeEventListener('afterprint', clean);
            }
            window.addEventListener('afterprint', clean);
            $timeout(function () { try { window.print(); } catch (e) {} $timeout(clean, 2000); }, 40);
            return true;
        }
    };
}

/* ═════════════ VchKiosk — the handed-over screen's record (sessionStorage, this tab only) ═════════════
   { club_id, voucher_id, token, device, at, staff, voucher {code, name, email, expiry, booking}, flight {title, min_age,
   max_weight_kg}, club {title, logo, mono}, wordings, notice } — written by "Hand it over" before the screen locks, read by
   the kiosk page (which calls nothing authenticated), cleared by the unlock. */
app.factory('VchKiosk', VchKiosk);
VchKiosk.$inject = [];
function VchKiosk() {
    var KEY = 'toaviate_vch_kiosk', mem = null;
    return {
        save: function (rec) { mem = rec; try { sessionStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) {} },
        get: function () { if (mem) { return mem; } try { var s = sessionStorage.getItem(KEY); mem = s ? JSON.parse(s) : null; } catch (e) { mem = null; } return mem; },
        clear: function () { mem = null; try { sessionStorage.removeItem(KEY); } catch (e) {} }
    };
}

/* KIOSK_LOCKED (HTTP 200) from any authenticated call: this session handed its screen over — show the hand-over page */
app.factory('VchKioskInterceptor', VchKioskInterceptor);
VchKioskInterceptor.$inject = ['$injector'];
function VchKioskInterceptor($injector) {
    var timer = null, lock = null;
    /* after the page has settled (the Manage Club guard may still be moving to the page asked for), make sure the screen is
       on its hand-over page; every KIOSK_LOCKED read pushes the check back a little, so one page's parallel reads fold */
    function check() {
        timer = null;
        try {
            var $state = $injector.get('$state');
            if ($state.transition) { timer = setTimeout(check, 250); return; }
            if ($state.current && $state.current.name !== 'mc_voucher_kiosk' && lock) {
                var K = $injector.get('VchKiosk'), rec = K.get();
                if (!rec || String(rec.voucher_id) !== String(lock.voucher_id)) { K.save(angular.extend({}, rec || {}, { voucher_id: lock.voucher_id, club_id: lock.club_id })); }
                var to = lock.voucher_id;
                $injector.get('$rootScope').$applyAsync(function () { $state.go('mc_voucher_kiosk', { id: to }, { location: 'replace' }); });
            }
        } catch (e) {}
    }
    return {
        response: function (res) {
            var d = res && res.data;
            if (d && d.success === false && d.error === 'KIOSK_LOCKED') {
                // the hand-over page calls nothing authenticated, so this can't loop
                lock = { voucher_id: d.voucher_id, club_id: d.club_id };
                if (timer) { clearTimeout(timer); }
                timer = setTimeout(check, 300);
            }
            return res;
        }
    };
}

/* ═════════════ the shared pieces ═════════════ */

/* <vch-pic flight-id photo cls> — a voucher flight's picture: its first photo when there is one, else a drawn sky */
app.directive('vchPic', vchPicDirective);
vchPicDirective.$inject = ['VchModel'];
function vchPicDirective(VchModel) {
    return {
        restrict: 'E',
        scope: { flightId: '=', photo: '=?', cls: '@' },
        template: '<span class="vch-pic {{ cls }}" ng-class="{\'vch-pic--photo\': !!photo}" ng-attr-style="{{ style() }}" aria-hidden="true"><img ng-if="photo" ng-src="{{ photo }}" alt=""><i class="fas fa-plane"></i></span>',
        link: function (scope) { scope.style = function () { return VchModel.picStyle(VchModel.picKey(scope.flightId)); }; }
    };
}

/* <vch-qr text cls label> — a real QR square drawn as SVG (qrcode-generator, error level M), white quiet zone */
app.directive('vchQr', vchQrDirective);
vchQrDirective.$inject = [];
function vchQrDirective() {
    return {
        restrict: 'E',
        scope: { text: '@', cls: '@', label: '@' },
        link: function (scope, element) {
            function draw() {
                var t = scope.text || '', svg = '';
                if (t && window.qrcode) {
                    try {
                        var q = window.qrcode(0, 'M'); q.addData(t); q.make();
                        var n = q.getModuleCount(), path = '';
                        for (var r = 0; r < n; r++) { for (var c = 0; c < n; c++) { if (q.isDark(r, c)) { path += 'M' + c + ' ' + r + 'h1v1h-1z'; } } }
                        svg = '<svg class="' + (scope.cls || '') + '" viewBox="-2 -2 ' + (n + 4) + ' ' + (n + 4) + '" role="img" aria-label="' + String(scope.label || 'QR code').replace(/"/g, '&quot;') + '" shape-rendering="crispEdges">'
                            + '<rect x="-2" y="-2" width="' + (n + 4) + '" height="' + (n + 4) + '" fill="#fff"/><path d="' + path + '" fill="#0f172a"/></svg>';
                    } catch (e) { svg = ''; }
                }
                element[0].innerHTML = svg;
            }
            scope.$watch('text', draw);
        }
    };
}

/* <vch-ticket v look club flight url> — THE PRINTED VOUCHER (one design: the page the office prints, the buyer's copy, the
   email). v = a voucher row (or a sample {code, who{name}, buyer{name}, gift, message, expiry}); flight adds `short` when the
   caller has it (the sale's flight list); look = Setup → The voucher {accent, style band|frame, msg, terms}. */
app.directive('vchTicket', vchTicketDirective);
vchTicketDirective.$inject = ['VchModel', 'McFmt'];
function vchTicketDirective(VchModel, McFmt) {
    return {
        restrict: 'E',
        scope: { v: '=', look: '=?', club: '=?', flight: '=?' },
        templateUrl: 'views/v2/mc_vouchers/_ticket.html',
        link: function (scope) {
            scope.M = VchModel;
            scope.t = {};
            function build() {
                var v = scope.v || {}, f = angular.extend({}, v.flight || {}, scope.flight || {}), L = scope.look || {}, c = scope.club || {};
                var who = (v.who && v.who.name) || '', buyer = (v.buyer && v.buyer.name) || '';
                var len = [];
                if (f.air_minutes) { len.push(VchModel.mins(f.air_minutes) + ' in the aircraft'); }
                if (f.slot_minutes) { len.push('allow ' + VchModel.mins(f.slot_minutes) + ' at the airfield'); }
                var lim = (f.min_age ? 'Minimum age ' + f.min_age : '') + (f.min_age && f.max_weight_kg ? ', maximum weight ' + f.max_weight_kg + ' kg.' : f.max_weight_kg ? 'Maximum weight ' + f.max_weight_kg + ' kg.' : f.min_age ? '.' : '');
                scope.t = {
                    style: L.style === 'frame' ? 'frame' : 'band', accent: L.accent || '#1e3a5f', title: f.title || 'A voucher flight',
                    sub: [f.short || ''].concat(len.length ? [len.join('; ') + '.'] : []).join(' ').trim(), who: who, from: v.gift ? VchModel.first(buyer) : '',
                    expiry: v.expiry ? McFmt.date(v.expiry) : '', msg: L.msg !== false && v.message ? v.message : '', code: VchModel.code(v),
                    url: v.code && v.code.indexOf('•') < 0 ? VchModel.voucherUrl(v.code) : '', first: VchModel.first(who) || 'there',
                    club: c.title || '', clubSub: c.website || '', logo: c.logo || '', mono: c.mono || String(c.title || '').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 3).toUpperCase(),
                    contact: c.email || '', terms: L.terms || ('One person, one flight. Flights depend on the weather: if yours can’t go, we rebook it free.' + (lim ? ' ' + lim : ''))
                };
            }
            scope.$watch(function () { return [scope.v, scope.look, scope.club, scope.flight]; }, build, true);
        }
    };
}

/* <vch-cert c look club club-time> — THE FLIGHT CERTIFICATE (A4 landscape, four looks by CSS: modern · classic · night · sky).
   c = one voucher's `cert` (or VchModel.certSample); club-time="true" = c.off / c.on are club time (as booked in) → shown in
   UTC, to the nearest 5 minutes ("Times are UTC" said once, in the foot). A flight marked flown by hand has no times: the
   logbook strip is left out. The track: a sample outline in Setup's previews; a real certificate gets its own flight's shape
   from the customer package (c.track_d) — until then a compass. */
app.directive('vchCert', vchCertDirective);
vchCertDirective.$inject = ['VchModel'];
function vchCertDirective(VchModel) {
    return {
        restrict: 'E',
        scope: { c: '=', look: '=?', club: '=?', clubTime: '@' },
        templateUrl: 'views/v2/mc_vouchers/_cert.html',
        link: function (scope) {
            scope.x = null;
            function build() {
                var c = scope.c, L = angular.extend({ style: 'modern', accent: '#c4161c', track: true, log: true, sign: true, name: false, line: '' }, scope.look || {}), club = scope.club || {};
                if (!c) { scope.x = null; return; }
                var lines = VchModel.certLines(c, L, scope.clubTime === 'true');
                var tr = null;
                if (L.track !== false && c.track) {
                    tr = c.track_d ? { d: c.track_d, a: c.track_a, b: c.track_b, m: c.track_m, ang: c.track_ang || 0 } : (c.sample ? VchModel.TRACKS[c.away ? 'away' : 'local'] : null);
                }
                function lab(pt, txt) { var low = pt[1] > 130; return { x: Math.max(40, Math.min(360, pt[0])), y: pt[1] + (low ? 27 : -17), t: txt }; }
                scope.x = angular.extend(lines, {
                    style: L.style, accent: L.accent, line: L.line || '', name: !!L.name, sign: L.sign !== false && !!c.inst,
                    club: club.title || '', logo: club.logo || '', mono: club.mono || '', who: c.who || '', inst: c.inst || '',
                    track: tr, la: tr && tr.a ? lab(tr.a, lines.from) : null, lb: tr && tr.b && c.away ? lab(tr.b, lines.to) : null,
                    label: 'Flight certificate for ' + (c.who || '') + ': ' + (c.model || '') + ' ' + (c.reg || '') + (lines.when ? ', ' + lines.when : '')
                });
            }
            scope.$watch(function () { return [scope.c, scope.look, scope.club]; }, build, true);
        }
    };
}

/* <vch-agree m flight voucher wordings for-who err notice> — the weight line and the three agreements (each with "Read it":
   the club's wording in a dialog, "I agree" ticks it). The state lives on `m`: ok (the weight), t1, t2, t3. err = { ok, agree }. */
app.directive('vchAgree', vchAgreeDirective);
vchAgreeDirective.$inject = ['VchModel'];
function vchAgreeDirective(VchModel) {
    return {
        restrict: 'E',
        scope: { m: '=', flight: '=?', voucher: '=?', wordings: '=?', forWho: '@', err: '=?', notice: '=?' },
        templateUrl: 'views/v2/mc_vouchers/_agree.html',
        link: function (scope) {
            scope.read = null;
            scope.list = [];
            function rows() {
                var other = !!scope.forWho;
                scope.list = VchModel.AGREE.map(function (a) { return { k: a[0], ic: a[1], t: (other ? 'For ' + scope.forWho + ': ' : '') + a[2], s: a[3](scope.voucher, scope.flight || {}, other, scope.notice) }; });
            }
            scope.$watch(function () { return [scope.voucher && scope.voucher.expiry, scope.flight, scope.forWho, scope.notice]; }, rows, true);
            scope.kg = function () { return (scope.flight && scope.flight.max_weight_kg) || null; };
            scope.tick = function (k) { if (scope.err) { if (k === 'ok') { delete scope.err.ok; } else { delete scope.err.agree; } } };
            scope.open = function (k) { var w = (scope.wordings || {})[k]; scope.read = { k: k, t: (w && w.title) || '', p: (w && w.p) || [] }; };
            scope.agree = function () { if (scope.read) { scope.m[scope.read.k] = true; scope.tick(scope.read.k); } scope.read = null; };
            scope.close = function () { scope.read = null; };
        }
    };
}

/* <input type="file" vch-file="vm.pick(file)"> — a file chosen (the input is emptied, so the same file can be chosen again);
   vch-drop="vm.pick(file)" on a drop zone takes a dropped file the same way */
app.directive('vchFile', vchFileDirective);
vchFileDirective.$inject = ['$parse'];
function vchFileDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.vchFile);
            element.on('change', function () {
                var f = element[0].files && element[0].files[0];
                if (f) { scope.$apply(function () { fn(scope, { file: f }); }); }
                element[0].value = '';
            });
        }
    };
}
app.directive('vchDrop', vchDropDirective);
vchDropDirective.$inject = ['$parse'];
function vchDropDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.vchDrop), el = element[0];
            function over(e) { e.preventDefault(); el.classList.add('vch-drop--over'); }
            function out() { el.classList.remove('vch-drop--over'); }
            el.addEventListener('dragover', over);
            el.addEventListener('dragleave', out);
            el.addEventListener('drop', function (e) {
                e.preventDefault(); out();
                var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
                if (f) { scope.$apply(function () { fn(scope, { file: f }); }); }
            });
        }
    };
}

/* <vch-sign m err> — sign with a finger or the mouse (<sig-pad>: a PNG data URL on m.sig), or type the full name instead
   (m.sigType, m.sigName). err.sig shows "Please sign to carry on". */
app.directive('vchSign', vchSignDirective);
vchSignDirective.$inject = [];
function vchSignDirective() {
    return {
        restrict: 'E',
        scope: { m: '=', err: '=?' },
        templateUrl: 'views/v2/mc_vouchers/_sign.html',
        link: function (scope) {
            scope.mode = function (typed) { scope.m.sigType = !!typed; if (scope.err) { delete scope.err.sig; } };
            scope.$watch('m.sig', function (v) { if (v && scope.err) { delete scope.err.sig; } });
            scope.typed = function () { if (scope.err) { delete scope.err.sig; } };
        }
    };
}
