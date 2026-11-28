/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Voucher setup (Admin; Ops staff too) · package `vouchers_office`, 20 Nov 2026. Design: mockups/manage-club/
   voucher-setup.html. Data, states and the shared pieces: js/v2/mc_vouchers/mc_vouchers.js.
     McVoucherSetupController    the six tabs (Voucher flights · Discount codes · Website widget · The voucher · The certificate ·
                                 Rules) with their previews, the code dialog, the wording dialog and the seller dialog
     McVoucherFlightController   one voucher flight (add / edit): five steps, the website card beside them, photos, delete
   Switches save as they are flipped; a text saves when you leave it; a price or a billing code saves with a button.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */

var VCH_SETUP_WHO = [
    ['manager', '<b>Set vouchers up:</b> the flights you sell and their prices, discount codes, the widget on your website, how the voucher looks, and the rules.'],
    ['ops', 'The same pages. Ops staff sell vouchers every day, so they set them up too.'],
    ['superadmin', 'The same, and the only ones who switch the widget on for the first time and connect card payments.'],
    ['accounts', 'See voucher sales and the billing codes in Accounting. They don’t change what is sold.', 'no']
];
var VCH_SETUP_TABS = [['flights', 'fa-plane', 'Voucher flights'], ['codes', 'fa-tag', 'Discount codes'], ['widget', 'fa-code', 'Website widget'],
    ['voucher', 'fa-gift', 'The voucher'], ['cert', 'fa-award', 'The certificate'], ['rules', 'fa-sliders-h', 'Rules']];

/* the club setup works on: one where they hold Admin, else Ops */
function vchSetupClub(McClub) { var c = McClub.id('admin'); return McClub.holds(c, 'admin') ? c : McClub.id('ops'); }
function vchSetupErr(d) {
    if (d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER')) { return { icon: 'fa-lock', title: 'Not one of your pages', text: d.message || 'Voucher setup is for Ops staff, admins and super admins.', retry: false }; }
    return { icon: 'fa-wifi', title: 'Couldn’t load the voucher setup', text: (d && d.message) || 'Check the connection and try again.', retry: true };
}

/* Setup's widget answers (vm.W) → the widget's own setting names (GET voucher_widget/{token} settings), for its live preview */
function vchWidgetDraft(W) {
    return { primary_colour: W.accent || '', border_radius: +W.radius || 0, font: W.font || 'site', dark_mode: W.dark ? 1 : 0, layout: W.layout === 'list' ? 'list' : 'cards',
        show_images: W.photos === false ? 0 : 1, show_descriptions: W.words === false ? 0 : 1, heading: W.heading || '', sub_line: W.sub || '', button_text: W.button || '',
        success_message: W.thanks || '', widget_mode: { voucher: 'voucher_only', date: 'booking_first', both: 'both' }[W.mode] || 'voucher_only', slot_hold_minutes: +W.hold || 5 };
}

/* <vch-widget-frame url set reload>: the widget's signed preview page (…/preview?…&embed=1) in an iframe. It sizes itself to the
   widget (the page posts its height), hands it the unsaved look (`set`) on load and on every change, and asks it to load its
   flights again when `reload` changes. Only messages from its own frame are read. */
app.directive('vchWidgetFrame', VchWidgetFrameDirective);
VchWidgetFrameDirective.$inject = [];
function VchWidgetFrameDirective() {
    return {
        restrict: 'E',
        scope: { url: '@', set: '=', reload: '=' },     // `url`, not `src`: Angular 1.4 reads a src attribute on any element as a resource URL
        template: '<div class="vch-frame" ng-class="{\'vch-frame--ready\': ready}"><iframe class="vch-frame__iframe" title="Your voucher widget, as it is on your website. A preview: no money is taken and nothing is sold." ng-attr-style="height: {{ h }}px"></iframe>'
            + '<div class="vch-frame__wait" ng-if="!ready"><span class="ta-spin"></span>Opening your widget…</div></div>',
        link: function (scope, el) {
            var frame = el[0].querySelector('iframe'), origin = '*';
            scope.h = 520; scope.ready = false;
            function post(msg) { try { if (frame.contentWindow) { frame.contentWindow.postMessage(JSON.parse(angular.toJson(msg)), origin); } } catch (e) { /* not there yet */ } }
            function look() { if (scope.set) { post({ type: 'toaviate-widget-preview', set: scope.set }); } }
            function onMsg(e) {
                if (e.source !== frame.contentWindow) { return; }
                var d = e.data;
                if (!d || typeof d !== 'object') { return; }
                if (d.type === 'toaviate-widget-height' && +d.h > 0) { scope.$applyAsync(function () { scope.h = Math.min(Math.max(Math.ceil(+d.h), 200), 2400); scope.ready = true; }); }
                if (d.type === 'toaviate-widget-ready') { look(); }
            }
            window.addEventListener('message', onMsg);
            frame.addEventListener('load', look);
            scope.$watch('url', function (u) {
                if (!u) { return; }
                try { origin = new URL(u, window.location.href).origin; } catch (e) { origin = '*'; }
                scope.ready = false;
                frame.src = u;
            });
            scope.$watch('set', function (v) { if (v) { look(); } }, true);
            scope.$watch('reload', function (v, old) { if (v !== old) { post({ type: 'toaviate-widget-preview', reload: true }); } });
            scope.$on('$destroy', function () { window.removeEventListener('message', onMsg); frame.removeEventListener('load', look); });
        }
    };
}

app.controller('McVoucherSetupController', McVoucherSetupController);
McVoucherSetupController.$inject = ['$scope', '$state', '$stateParams', '$timeout', '$q', 'McClub', 'McFmt', 'McPick', 'VchData', 'VchModel', 'ToastService'];
function McVoucherSetupController($scope, $state, $stateParams, $timeout, $q, McClub, McFmt, McPick, VchData, VchModel, ToastService) {
    var vm = this, data = $state.current.data || {}, timers = {};
    vm.M = VchModel; vm.F = McFmt;
    vm.who = VCH_SETUP_WHO;
    vm.TABS = VCH_SETUP_TABS;
    vm.club = vchSetupClub(McClub);
    vm.tab = data.vchTab || (VCH_SETUP_TABS.map(function (t) { return t[0]; }).indexOf($stateParams.tab) > -1 ? $stateParams.tab : 'flights');
    vm.loading = true; vm.err = null; vm.d = null; vm.dlg = null; vm.photos = {};
    vm.pv = 'desk'; vm.lv = 'paper'; vm.tv = 'local';
    vm.saving = {}; vm.saved = {};
    vm.SWATCH = VchModel.SWATCH;
    vm.CERTS = VchModel.CERTS;
    vm.HOW = [['voucher', 'A voucher', 'They buy now and choose a date later.', 'fa-gift'], ['date', 'A date first', 'They pick a time, then pay: the flight is in your diary.', 'fa-calendar-check'], ['both', 'Either', 'They are asked: a gift, or my own flight?', 'fa-random']];
    vm.CONF = [['both', 'The instructor or the office', 'Whoever answers first.', 'fa-users'], ['club', 'The office', 'Instructors are told once it is confirmed.', 'fa-building'], ['instructor', 'The instructor', 'The office only steps in when no instructor is on it.', 'fa-chalkboard-teacher']];
    vm.WORTH = [['pct', '% off', 'fa-percent'], ['off', '£ off', 'fa-minus'], ['set', 'A set price', 'fa-equals']];
    vm.tabInfo = function () {
        var n = vm.d && vm.d.flights ? vm.d.flights.length : 0;
        return {
            flights: ['Voucher flights', n ? 'The flights people can buy as a voucher, and what each costs' : 'What people can buy as a voucher'],
            codes: ['Discount codes', 'Codes a customer types to pay less: for which flights, when, and how many times'],
            widget: ['Website widget', 'A few lines to paste into your own website, so people can buy a voucher there'],
            voucher: ['The voucher', 'What the person holds: the page they print and the email they get'],
            cert: ['The certificate', 'A keepsake of the flight, with its details for a logbook'],
            rules: ['Rules', 'How vouchers are booked, who answers, other sellers and billing codes']
        }[vm.tab];
    };
    vm.tabIcon = function () { return VCH_SETUP_TABS.filter(function (t) { return t[0] === vm.tab; })[0][1]; };

    function load(fresh) {
        return VchData.setup(vm.club, fresh).then(function (d) {
            vm.loading = false;
            if (!d || d.success === false) { vm.err = vchSetupErr(d); return; }
            vm.err = null;
            vm.d = d;
            vm.W = angular.copy(d.widget || {}); vm.W.mail = vm.W.mail || {};
            vm.L = angular.extend(angular.copy(d.look || {}), { remind: d.remind !== false, thanks: d.thanks !== false });
            vm.K = angular.copy(d.cert || {}); vm.K.courses = vm.K.courses || [];
            vm.R = angular.copy(d.rules || {});
            vm.needs = (d.flights || []).length ? (d.needs || []).map(function (n) { return { tone: n.tone, icon: n.icon, t: n.t, s: n.s, go: n.go, flight_id: n.flight_id }; }) : undefined;
            vm.courseList = (d.courses || []).concat((vm.K.courses || []).filter(function (c) { return (d.courses || []).indexOf(c) < 0; })).map(function (c) { return { v: c, t: c }; });
            vm.flightPick = (d.flights || []).map(function (f) { return { v: String(f.id), t: f.title, s: McFmt.money(f.price) }; });
            vm.onWeb = (d.flights || []).filter(function (f) { return f.on.web; });
            sigWords(); previews();
            (d.flights || []).forEach(function (f) { if (f.images && f.images.length) { photo(f.images[0].id); } });
            if (data.vchDlg === 'add' && !vm._opened) { vm._opened = true; vm.codeAdd(); }
            if (data.vchDlg === 'edit' && !vm._opened) { vm._opened = true; var c = (d.codes || []).filter(function (x) { return String(x.id) === String($stateParams.id); })[0]; if (c) { vm.codeEdit(c); } else { ToastService.warning('That code is not here', 'It may have been deleted.'); } }
        });
    }
    function photo(id) {
        if (!id || vm.photos[id] !== undefined) { return; }
        vm.photos[id] = null;
        VchData.photo(vm.club, id).then(function (p) { vm.photos[id] = p && p.data_uri ? p.data_uri : null; });
    }
    vm.photoOf = function (f) { return f && f.images && f.images.length ? vm.photos[f.images[0].id] || null : null; };
    vm.retry = function () { vm.loading = true; load(true); };
    vm.go = function (t) {
        if (t === vm.tab) { return; }
        if ($state.current.name === 'dashboard.v2.mc_voucher_setup') { vm.tab = t; vm.dlg = null; $state.go('.', { tab: t === 'flights' ? null : t }, { notify: false, location: 'replace' }); return; }
        $state.go('dashboard.v2.mc_voucher_setup', { tab: t === 'flights' ? null : t });
    };
    vm.needGo = function (n) { if (n.flight_id) { $state.go('dashboard.v2.mc_voucher_flight', { id: n.flight_id }); } };
    function flash(part, ok) { vm.saving[part] = false; vm.saved[part] = ok ? Date.now() : 0; }
    function refresh() { VchData.dropSetup(vm.club); }

    /* ══ Voucher flights ══ */
    vm.addFlight = function () { $state.go('dashboard.v2.mc_voucher_flight_add'); };
    vm.editFlight = function (f) { $state.go('dashboard.v2.mc_voucher_flight', { id: f.id }); };
    vm.sale = function (f, k) {
        if (f._busy) { return; }
        var body = {}; body[k] = !f.on[k]; f._busy = true;
        VchData.flightSale(vm.club, f.id, body).then(function (d) {
            f._busy = false;
            if (d && d.success && d.flight) {
                f.on = d.flight.on; f.off_note = d.flight.off_note; refresh();
                vm.onWeb = vm.d.flights.filter(function (x) { return x.on.web; });
                ToastService.success(f.title + (f.on[k] ? ' is on sale ' : ' is off sale ') + (k === 'web' ? 'on your website' : 'at the desk'));
                return;
            }
            ToastService.error('Not changed', (d && d.message) || 'Try again.');
        });
    };

    /* ══ Discount codes ══ */
    function blankCode() { return { id: 0, code: '', kind: 'pct', n: '', all: true, flights: [], dated: false, from: McFmt.today(), until: McFmt.addDays(McFmt.today(), 30), limited: false, limit: 20, once: false, note: '', on: true, used: 0, err: {} }; }
    vm.codeAdd = function () { vm.C = blankCode(); vm.dlg = 'code'; vm.confirmDel = false; };
    vm.codeEdit = function (c) {
        vm.C = { id: c.id, code: c.code, kind: c.kind, n: String(c.n), all: c.scope === 'all', flights: c.scope === 'all' ? [] : c.scope.map(String), dated: !!(c.from || c.until), from: c.from || null,
            until: c.until || McFmt.addDays(McFmt.today(), 30), limited: c.limit != null, limit: c.limit || Math.max(20, c.used || 0), once: !!c.once, note: c.note || '', on: c.on !== false, used: c.used || 0, err: {} };
        vm.dlg = 'code'; vm.confirmDel = false;
    };
    vm.codeTyped = function () { vm.C.code = String(vm.C.code || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); delete vm.C.err.code; };
    vm.codeMake = function () { VchData.codeMake(vm.club).then(function (d) { if (d && d.code) { vm.C.code = d.code; delete vm.C.err.code; } }); };
    vm.codeEg = function () {
        var C = vm.C, n = parseFloat(C.n), f = (vm.d.flights || [])[0];
        if (!(n > 0) || !f) { return ''; }
        return f.title + ': ' + McFmt.money(f.price) + ' becomes ' + McFmt.money(VchModel.applyCode({ kind: C.kind, n: n }, +f.price));
    };
    vm.codeWorth = function () { var n = parseFloat(vm.C.n); return n > 0 ? VchModel.worth({ kind: vm.C.kind, n: n }) : 'What it is worth, for what, and when'; };
    vm.limitStep = function (by) { var C = vm.C; C.limit = Math.min(500, Math.max(Math.max(1, C.used || 0), (C.limit || 0) + by * 5)); };
    vm.codeSave = function () {
        var C = vm.C, n = parseFloat(C.n), err = {};
        if (!C.code) { err.code = 'Type a code, or press “Make one”'; }
        if (!(n > 0) || (C.kind === 'pct' && n > 100)) { err.n = C.kind === 'pct' ? 'Between 1 and 100' : 'An amount above £0.00'; }
        if (!C.all && !C.flights.length) { err.flights = 'Choose at least one flight'; }
        C.err = err;
        if (Object.keys(err).length || vm.busy) { return; }
        vm.busy = true;
        var body = { code: C.code, kind: C.kind, n: n, all: !!C.all, flights: C.all ? [] : C.flights.map(Number), from: C.dated ? (C.from || null) : null, until: C.dated ? (C.until || null) : null,
            limit: C.limited ? C.limit : null, once: !!C.once, note: C.note || '', on: !!C.on };
        (C.id ? VchData.codeEdit(vm.club, C.id, body) : VchData.codeAdd(vm.club, body)).then(function (d) {
            vm.busy = false;
            if (d && d.success) { vm.dlg = null; ToastService.success(C.code + (C.id ? ' saved' : ' is ready to use')); afterCodes(); return; }
            ToastService.handledInline();
            if (d && d.error === 'CODE_TAKEN') { C.err.code = d.message || 'You already have a code with this name'; return; }
            if (d && d.error === 'VALIDATION_ERROR' && d.field) { C.err[d.field] = d.message || true; return; }
            C.err.any = (d && d.message) || 'It could not be saved.';
        });
    };
    vm.codeDel = function () {
        var C = vm.C; if (vm.busy) { return; } vm.busy = true;
        VchData.codeDel(vm.club, C.id).then(function (d) {
            vm.busy = false;
            if (d && d.success) { vm.dlg = null; ToastService.success(C.code + ' deleted'); afterCodes(); return; }
            ToastService.handledInline(); C.err.any = (d && d.message) || 'It could not be deleted.';
        });
    };
    function afterCodes() {
        refresh();
        if ($state.current.name !== 'dashboard.v2.mc_voucher_setup' && $state.current.name !== 'dashboard.v2.mc_voucher_codes') { $state.go('dashboard.v2.mc_voucher_setup', { tab: 'codes' }, { location: 'replace' }); return; }
        load(true);
    }
    vm.closeDlg = function () {
        if (vm.busy) { return; }
        var wasCode = vm.dlg === 'code';
        vm.dlg = null; vm.confirmDel = false;
        if (wasCode && (data.vchDlg === 'add' || data.vchDlg === 'edit')) { $state.go('dashboard.v2.mc_voucher_setup', { tab: 'codes' }, { location: 'replace' }); }
    };

    /* ══ the widget, the voucher, the certificate, the rules: each change saves at once ══ */
    vm.save = function (part, body) {
        vm.saving[part] = true; vm.errs = vm.errs || {};
        var call = { widget: VchData.widgetPut, look: VchData.lookPut, cert: VchData.certPut, rules: VchData.rulesPut }[part];
        return call(vm.club, body).then(function (d) {
            if (d && d.success) {
                flash(part, true); refresh();
                if (part === 'widget' && d.widget) { angular.extend(vm.W, d.widget); vm.d.widget = angular.copy(d.widget); }
                if (part === 'look') { if (d.look) { angular.extend(vm.L, d.look); vm.d.look = d.look; } if (d.remind != null) { vm.L.remind = vm.d.remind = d.remind; } if (d.thanks != null) { vm.L.thanks = vm.d.thanks = d.thanks; } }
                if (part === 'cert' && d.cert) { vm.d.cert = angular.copy(d.cert); }
                if (part === 'rules' && d.rules) { angular.extend(vm.R, d.rules); vm.d.rules = angular.copy(d.rules); }
                angular.forEach(body, function (v, k) { delete vm.errs[part + '.' + k]; });
                return d;
            }
            flash(part, false);
            ToastService.handledInline();
            var k = (d && d.field) || Object.keys(body)[0];
            vm.errs[part + '.' + k] = (d && d.message) || 'Not saved. Try again.';
            // put the field back to what the server has
            if (part === 'widget') { angular.extend(vm.W, angular.copy(vm.d.widget)); }
            if (part === 'look') { angular.extend(vm.L, angular.copy(vm.d.look), { remind: vm.d.remind, thanks: vm.d.thanks }); }
            if (part === 'cert') { vm.K = angular.copy(vm.d.cert); }
            if (part === 'rules') { vm.R = angular.copy(vm.d.rules); }
            if (!d || d.error !== 'VALIDATION_ERROR') { ToastService.error('Not saved', (d && d.message) || 'Try again.'); }
            return d;
        });
    };
    vm.fieldErr = function (part, k) { return vm.errs && vm.errs[part + '.' + k]; };
    vm.later = function (part, body, ms) {
        if (timers[part]) { $timeout.cancel(timers[part]); }
        timers[part] = $timeout(function () { vm.save(part, body); }, ms || 600);
    };
    vm.blurSave = function (part, key, value, origin) { if (String(value == null ? '' : value) !== String(origin == null ? '' : origin)) { var b = {}; b[key] = value; vm.save(part, b); } };

    /* widget */
    vm.wSet = function (k, v) { vm.W[k] = v; var b = {}; b[k] = v; vm.save('widget', b); };
    vm.wSwitch = function (k, apiKey) { var b = {}; b[apiKey || k] = !!vm.W[k]; vm.save('widget', b); };
    vm.wMail = function (k) { var b = {}; b[k === 'buy' ? 'mail_buy' : 'mail_refund'] = !!vm.W.mail[k]; vm.save('widget', b); };
    vm.wHold = function (by) { vm.W.hold = Math.max(3, Math.min(15, (+vm.W.hold || 5) + by)); vm.later('widget', { hold: vm.W.hold }); };
    vm.wHex = function () { if (/^#[0-9a-fA-F]{6}$/.test(vm.W.accent || '')) { vm.later('widget', { accent: vm.W.accent }, 500); } };
    vm.copyEmbed = function () {
        var t = vm.W.embed_code || '';
        function ok() { ToastService.success('Copied', 'Paste it into your website’s page.'); }
        try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(function () { $scope.$applyAsync(ok); }, function () { $scope.$applyAsync(fallback); }); return; } } catch (e) {}
        fallback();
        function fallback() { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); ok(); } catch (e) { ToastService.error('Not copied', 'Select the lines and copy them by hand.'); } ta.remove(); }
    };
    vm.webPerson = function () { vm.wp = { email: '', err: null }; vm.dlg = 'webperson'; };
    vm.webPersonGo = function () {
        if (!VchModel.validEmail(vm.wp.email)) { vm.wp.err = 'An email address'; return; } if (vm.busy) { return; } vm.busy = true;
        VchData.widgetMail(vm.club, String(vm.wp.email).trim()).then(function (d) {
            vm.busy = false;
            if (d && d.success) { vm.dlg = null; ToastService.success('Sent', 'The two lines and where to paste them went to ' + (d.sent_to || vm.wp.email) + '.'); return; }
            ToastService.handledInline(); vm.wp.err = (d && d.message) || 'It could not be sent.';
        });
    };
    vm.newToken = function () { vm.dlg = 'token'; };
    vm.newTokenGo = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.widgetToken(vm.club).then(function (d) {
            vm.busy = false;
            if (d && d.success && d.widget) { vm.dlg = null; angular.extend(vm.W, d.widget); vm.d.widget = angular.copy(d.widget); refresh(); ToastService.success(vm.d.widget.first_time ? 'Your embed code is ready' : 'A new embed code', 'Paste it into your website. The old one has stopped.'); return; }
            ToastService.handledInline(); vm.tokenErr = (d && d.message) || 'It could not be made.';
        });
    };
    vm.canToken = function () { return vm.d && (!vm.W.first_time || (vm.d.can && vm.d.can.first_widget)); };
    vm.siteHost = function () { return String(vm.W.domains || 'your-website.example').split(',')[0].trim() || 'your-website.example'; };
    vm.themeVars = function () { return VchModel.themeVars(vm.W); };

    /* "What your customers see" = the REAL widget (vouchers_customer, owner 21 Nov 2026, Q5): once the club has an embed code,
       the signed preview page (no money is taken, nothing is sold) is drawn in the site frame by <vch-widget-frame>, so a
       flight can be opened there and every step tried. The unsaved look goes to it as it is changed (vm.pvSet); it reloads
       its flights when one goes on / off sale or selling is switched (vm.pvKey, from what the server has saved). The signed
       link lasts 30 minutes: a fresh one every 25. Without an embed code, the drawn cards as before. */
    var pvTimer = null;
    function loadPreview() {
        if (pvTimer) { $timeout.cancel(pvTimer); pvTimer = null; }
        if (!vm.W || !vm.W.token || vm.tab !== 'widget') { return; }
        VchData.widgetPreview(vm.club).then(function (d) {
            var u = d && d.success && d.preview_url ? String(d.preview_url) : '';
            vm.pvOpen = u || null;
            vm.pvSrc = u ? u + (u.indexOf('?') > -1 ? '&' : '?') + 'embed=1' : null;
            if (u) { pvTimer = $timeout(loadPreview, 25 * 60 * 1000); }
        });
    }
    $scope.$watch(function () { return vm.tab === 'widget' && vm.W && vm.W.token ? vm.W.token : null; }, function (t) { vm.pvSrc = null; vm.pvOpen = null; if (t) { loadPreview(); } });
    $scope.$watch(function () { return vm.W ? vchWidgetDraft(vm.W) : null; }, function (v) { vm.pvSet = v; }, true);
    $scope.$watch(function () { return (vm.onWeb || []).map(function (f) { return f.id; }).join(',') + '|' + (vm.d && vm.d.widget ? vm.d.widget.on_sale : ''); }, function (k) { vm.pvKey = k; });
    $scope.$on('$destroy', function () { if (pvTimer) { $timeout.cancel(pvTimer); } });

    /* the voucher's look */
    vm.lSet = function (k, v) { vm.L[k] = v; var b = {}; b[k] = v; vm.save('look', b); };
    vm.lSwitch = function (k) { var b = {}; b[k] = !!vm.L[k]; vm.save('look', b); };
    vm.sample = { code: '7Q4K2M9D', who: { name: 'Emma Clarke' }, buyer: { name: 'James Clarke' }, gift: true, message: 'Happy 30th! Time to fly. x', expiry: McFmt.addMonths(McFmt.today(), 12) };
    /* the previews' inputs are kept as objects that change only when the settings do (a fresh object every digest would
       loop the two-way bindings of <vch-ticket> / <vch-cert>) */
    function previews() {
        var f = (vm.d && vm.d.flights || [])[0];
        vm.sFlight = f ? { title: f.title, short: f.short, air_minutes: f.air_minutes, slot_minutes: f.slot_minutes, min_age: f.min_age, max_weight_kg: f.max_weight_kg }
            : { title: '30-minute trial lesson', short: 'Take the controls of a two-seat aircraft with an instructor beside you.', air_minutes: 30, slot_minutes: 60, min_age: 14, max_weight_kg: 105 };
    }
    $scope.$watch(function () { return vm.L && [vm.L.accent, vm.L.style, vm.L.msg, vm.L.terms]; }, function () { if (vm.L) { vm.sLook = { accent: vm.L.accent, style: vm.L.style, msg: vm.L.msg !== false, terms: vm.L.terms }; } }, true);
    $scope.$watch(function () { return vm.K; }, function () { if (!vm.K) { return; } vm.looks = {}; VchModel.CERTS.forEach(function (o) { var x = angular.copy(vm.K); x.style = o[0]; vm.looks[o[0]] = x; }); }, true);
    vm.certSw = ['#c4161c'].concat(VchModel.SWATCH.filter(function (x) { return x !== '#c4161c'; }));

    /* the certificate */
    vm.kSet = function (k, v) { vm.K[k] = v; var b = {}; b[k] = v; vm.save('cert', b); };
    vm.kSwitch = function (k) { var b = {}; b[k] = !!vm.K[k]; vm.save('cert', b); };
    vm.kCourses = function (v) { vm.K.courses = v || []; vm.save('cert', { courses: vm.K.courses }); };
    var samples = {};
    /* the samples name the club's own instructors: one who has saved a signature signs the voucher flight and the first lesson;
       the flight to another airfield is signed by one who has not (their name in the handwriting letter), as in the mockup */
    vm.certSample = function (kind) {
        if (!samples[kind]) {
            var ins = (vm.d && vm.d.instructors) || [], yes = ins.filter(function (i) { return i.has_signature; })[0], no = ins.filter(function (i) { return !i.has_signature; })[0];
            var who = kind === 'away' ? (no || yes) : (yes || no);
            samples[kind] = VchModel.certSample(kind, who ? who.name : null, !!(who && who.has_signature));
        }
        return samples[kind];
    };
    function sigWords() {
        var ins = (vm.d && vm.d.instructors) || [], yes = ins.filter(function (i) { return i.has_signature; }).map(function (i) { return i.name; }), no = ins.filter(function (i) { return !i.has_signature; }).map(function (i) { return i.name; });
        var join = function (a) { return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; };
        vm.sigNote = !ins.length ? '' : (yes.length ? '<b>' + VchModel.esc(join(yes)) + (yes.length === 1 ? ' has' : ' have') + ' saved a signature.</b> ' : '<b>Nobody has saved a signature yet.</b> ')
            + (no.length ? VchModel.esc(no.length > 3 ? no.length + ' instructors have' : join(no) + (no.length === 1 ? ' has' : ' have')) + ' not, so their name is written in the handwriting letter. ' : '')
            + 'Each instructor saves theirs once, in the Instructor Dashboard.';
    }

    /* rules */
    vm.rStep = function (k, by, min, max) { vm.R[k] = Math.max(min, Math.min(max, (+vm.R[k] || 0) + by)); var b = {}; b[k] = vm.R[k]; vm.later('rules', b); };
    vm.rSet = function (k, v) { vm.R[k] = v; var b = {}; b[k] = v; vm.save('rules', b); };
    vm.saveCodes = function () { vm.save('rules', { acc_sale: vm.R.acc_sale || '', acc_disc: vm.R.acc_disc || '', acc_other: vm.R.acc_other || '' }).then(function (d) { if (d && d.success) { ToastService.success('Billing codes saved', 'They apply to sales from now on.'); } }); };
    vm.AGREE = [['t1', 'fa-gift', 'The voucher’s terms', 'How long it lasts, refunds, bad weather. The buyer agrees before paying; the person flying agrees when they claim it.'],
        ['t2', 'fa-plane', 'The flight’s terms', 'Arriving, what to wear, the age and weight limits, cancelling. The person flying agrees when they claim it.'],
        ['t3', 'fa-file-signature', 'Informed consent', 'They understand what flying in a light aircraft involves, and are fit to fly. The person flying agrees when they claim it.']];
    vm.wordState = function (k) { var w = vm.d && vm.d.wordings && vm.d.wordings[k]; if (!w) { return 'ToAviate’s wording'; } return w.source === 'own' ? 'Your own' + (w.changed_at ? ' · changed ' + McFmt.date(w.changed_at) : '') : 'ToAviate’s wording'; };
    vm.word = function (k) {
        var w = vm.d.wordings[k] || {};
        vm.WD = { k: k, title: w.title, source: w.source === 'own' ? 'own' : 'tav', p: w.p || [], def: w.default_p || w.p || [], text: VchModel.wordText(w.source === 'own' ? w.p : (w.default_p || w.p)), err: null };
        vm.dlg = 'word';
    };
    vm.wordSrc = function (s) { vm.WD.source = s; if (s === 'own' && !vm.WD.text) { vm.WD.text = VchModel.wordText(vm.WD.def); } };
    vm.wordSave = function () {
        var W = vm.WD, body = { source: W.source === 'own' ? 'own' : 'toaviate' };
        if (W.source === 'own') { body.p = VchModel.wordParse(W.text); if (!body.p.length) { W.err = 'Write the wording, or keep ToAviate’s.'; return; } }
        if (vm.busy) { return; } vm.busy = true;
        VchData.wordingPut(vm.club, W.k, body).then(function (d) {
            vm.busy = false;
            if (d && d.success) { if (d.wordings) { vm.d.wordings = d.wordings; } refresh(); vm.dlg = null; ToastService.success('Saved', 'Asked of everyone who agrees from now on.'); return; }
            ToastService.handledInline(); W.err = (d && d.message) || 'It could not be saved.';
        });
    };
    vm.seller = function (s) { vm.SL = s ? { id: s.id, name: s.name, pct: String(s.pays_pct), acc: s.accounting_code || '', n: s.vouchers || 0, err: {} } : { id: 0, name: '', pct: '70', acc: '', n: 0, err: {} }; vm.dlg = 'seller'; vm.confirmDel = false; };
    vm.sellerSave = function () {
        var S = vm.SL, pct = parseFloat(S.pct), err = {};
        if (!String(S.name).trim()) { err.name = 'Its name'; } if (!(pct > 0 && pct <= 100)) { err.pays_pct = 'A share above 0 and up to 100%'; }
        S.err = err; if (Object.keys(err).length || vm.busy) { return; } vm.busy = true;
        var body = { name: String(S.name).trim(), pays_pct: pct, accounting_code: S.acc || '' };
        (S.id ? VchData.sellerEdit(vm.club, S.id, body) : VchData.sellerAdd(vm.club, body)).then(function (d) {
            vm.busy = false;
            if (d && d.success) { vm.d.sellers = d.sellers || vm.d.sellers; refresh(); vm.dlg = null; ToastService.success(body.name + (S.id ? ' saved' : ' added')); return; }
            ToastService.handledInline();
            if (d && d.error === 'VALIDATION_ERROR' && d.field) { S.err[d.field] = d.message || true; return; }
            S.err.any = (d && d.message) || 'It could not be saved.';
        });
    };
    vm.sellerDel = function () {
        var S = vm.SL; if (vm.busy) { return; } vm.busy = true;
        VchData.sellerDel(vm.club, S.id).then(function (d) {
            vm.busy = false;
            if (d && d.success) { vm.d.sellers = d.sellers || []; refresh(); vm.dlg = null; ToastService.success(S.name + ' removed', 'Vouchers already added keep it.'); return; }
            ToastService.handledInline(); S.err.any = (d && d.message) || 'It could not be removed.';
        });
    };

    function onKey(e) { if (e.key === 'Escape' && vm.dlg && !document.querySelector('.ta-combo--open, .tadp-pop--open')) { $scope.$apply(vm.closeDlg); } }
    document.addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () { document.removeEventListener('keydown', onKey); angular.forEach(timers, function (t) { $timeout.cancel(t); }); });

    if (!vm.club) { vm.loading = false; vm.err = { icon: 'fa-lock', title: 'No club', text: 'Choose a club in the header first.', retry: false }; return; }
    load(false);
}

/* ═════════════════════════ ONE VOUCHER FLIGHT (add / edit) ═════════════════════════ */
app.controller('McVoucherFlightController', McVoucherFlightController);
McVoucherFlightController.$inject = ['$scope', '$state', '$stateParams', '$q', '$timeout', 'McClub', 'McFmt', 'McFleet', 'McAcWords', 'McPick', 'VchData', 'VchModel', 'ExperiencesService', 'ToastService'];
function McVoucherFlightController($scope, $state, $stateParams, $q, $timeout, McClub, McFmt, McFleet, McAcWords, McPick, VchData, VchModel, ExperiencesService, ToastService) {
    var vm = this;
    vm.M = VchModel; vm.F = McFmt;
    vm.club = vchSetupClub(McClub);
    vm.id = +$stateParams.id || 0;
    vm.isNew = !vm.id;
    vm.loading = true; vm.err = null; vm.e = {}; vm.photos = {};
    vm.VALID = [[6, '6 months'], [12, '12 months'], [18, '18 months'], [24, '2 years']];

    $q.all([VchData.setup(vm.club), McFleet.list(vm.club)]).then(function (r) {
        var d = r[0], fleet = r[1] || [];
        vm.loading = false;
        if (!d || d.success === false) { vm.err = vchSetupErr(d); return; }
        vm.d = d;
        vm.acList = fleet.filter(function (a) { return !a.hidden; }).map(function (a) { return { id: String(a.id), reg: a.reg, type: a.type, model: a.model, c: a.c }; });
        var f = vm.isNew ? null : (d.flights || []).filter(function (x) { return x.id === vm.id; })[0];
        if (!vm.isNew && !f) { vm.err = { icon: 'fa-search', title: 'Not found', text: 'This voucher flight is not at this club, or it was deleted.', retry: false }; return; }
        vm.orig = f;
        vm.ff = f ? { title: f.title, short: f.short || '', long: f.long || '', price: f.price != null ? (+f.price).toFixed(2) : '', air: f.air_minutes || 30, slot: f.slot_minutes || 60,
            valid: f.valid_months || 12, acc: f.accounting_ref || '', min: f.min_age || 14, kg: f.max_weight_kg || 105, web: !!f.on.web, desk: !!f.on.desk, off_note: f.off_note || '' }
            : { title: '', short: '', long: '', price: '', air: 30, slot: 60, valid: 12, acc: '', min: 14, kg: 105, web: true, desk: true, off_note: '' };
        vm.ac = acValues(f ? (f.plane_ids || []).map(String) : []);
        // Q44 (owner, 21 Nov 2026): a billing code PER voucher flight — chosen from the club's chart of accounts (Accounting),
        // or typed (free); empty = the club's voucher code (d.billing: Setup → Rules, else Accounting → Codes; none chosen for a club)
        vm.bill = d.billing || { code: '', from: '', chart: [] };
        vm.billOpts = (vm.bill.chart || []).map(function (a) { return { v: a.code, t: a.code + ' · ' + a.name, q: a.name, grp: a.type === 'sales' ? 'Sales accounts' : 'Other accounts' }; });
        if (vm.ff.acc && !vm.billOpts.some(function (o) { return o.v === vm.ff.acc; })) { vm.billOpts.unshift({ v: vm.ff.acc, t: vm.ff.acc, s: 'This flight’s code' }); }
        vm.images = f ? (f.images || []).slice() : [];
        vm.images.forEach(function (i) { photo(i.id); });
        vm.instructors = f ? (f.instructors || []) : [];
    });
    function photo(id) { if (vm.photos[id] !== undefined) { return; } vm.photos[id] = null; VchData.photo(vm.club, id).then(function (p) { vm.photos[id] = p && p.data_uri ? p.data_uri : null; }); }
    /* the flight's aircraft → what the picker shows: a type whose aircraft are all on is one "Every …" chip (decided 17 Nov) */
    function acValues(ids) {
        var out = [], types = [];
        vm.acList.forEach(function (a) { if (types.indexOf(a.type) < 0) { types.push(a.type); } });
        types.forEach(function (t) {
            var of = vm.acList.filter(function (a) { return a.type === t; }), on = of.filter(function (a) { return ids.indexOf(a.id) > -1; });
            if (of.length > 1 && on.length === of.length) { out.push('type:' + t); } else { on.forEach(function (a) { out.push(a.id); }); }
        });
        return out;
    }
    vm.planeIds = function () { var v = (vm.ac || []).map(String); return (vm.acList || []).filter(function (a) { return v.indexOf(a.id) > -1 || v.indexOf('type:' + a.type) > -1; }).map(function (a) { return +a.id; }); };
    vm.acChanged = function () { delete vm.e.plane_ids; vm.ac = acValues(vm.planeIds().map(String)); };
    vm.step = function (k, by, min, max) { vm.ff[k] = Math.max(min, Math.min(max, (+vm.ff[k] || 0) + by)); if (k === 'air' && vm.ff.slot < vm.ff.air) { vm.ff.slot = vm.ff.air; } delete vm.e[k === 'air' ? 'air_minutes' : k === 'slot' ? 'slot_minutes' : k]; };
    vm.typed = function (k) { delete vm.e[k]; };
    vm.price = function () { return parseFloat(String(vm.ff.price || '').replace(/[£,\s]/g, '')) || 0; };
    vm.changedPrice = function () { return !vm.isNew && vm.orig && Math.abs(vm.price() - (+vm.orig.price || 0)) > 0.004; };
    $scope.$watch(function () { return vm.ff && vm.ff.price; }, function () {
        var o = vm.orig;
        vm.delta = o ? [['Price', McFmt.money(o.price), McFmt.money(vm.price())], ['From', '', 'The next one sold'], ['The ' + o.open + ' already sold', '', 'Nothing: they paid, and keep their date']] : null;
    });
    vm.preview = function () {
        var f = vm.ff;
        if (!vm._pv) { vm._pv = [{}]; }
        angular.extend(vm._pv[0], { id: vm.id || 0, title: f.title || 'Name', short: f.short || '', price: vm.price(), air_minutes: f.air, valid_months: f.valid, images: vm.images });
        return vm._pv;
    };
    vm.photoOf = function (f) { return f && f.images && f.images.length ? vm.photos[f.images[0].id] || null : null; };
    vm.W = function () { return (vm.d && vm.d.widget) || {}; };
    vm.themeVars = function () { return VchModel.themeVars(vm.W()); };
    vm.instructorsLine = function () { var n = vm.instructors; return !n.length ? 'Nobody yet: an instructor needs to instruct on one of these aircraft.' : (n.length < 2 ? n[0] : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1]) + '.'; };
    vm.openInstructors = function () { $state.go('dashboard.manage_instructor_bookings'); };
    vm.back = function () { $state.go('dashboard.v2.mc_voucher_setup'); };

    vm.save = function () {
        var f = vm.ff, err = {}, ids = vm.planeIds();
        if (!String(f.title || '').trim()) { err.title = 'Give it a name, as a customer would say it'; }
        if (!(vm.price() > 0)) { err.price = 'A price above £0.00'; }
        if (!ids.length) { err.plane_ids = 'Choose at least one aircraft'; }
        vm.e = err;
        if (Object.keys(err).length) { ToastService.warning('A couple of things to fill in first'); focusErr(); return; }
        if (vm.busy) { return; } vm.busy = true;
        var body = { title: String(f.title).trim(), short: f.short || '', long: f.long || '', air_minutes: f.air, slot_minutes: f.slot, plane_ids: ids, price: vm.price().toFixed(2),
            accounting_ref: f.acc || '', valid_months: f.valid, min_age: f.min, max_weight_kg: f.kg, on_web: !!f.web, on_desk: !!f.desk, off_note: (!f.web && !f.desk) ? (f.off_note || '') : '' };
        (vm.isNew ? VchData.flightAdd(vm.club, body) : VchData.flightEdit(vm.club, vm.id, body)).then(function (d) {
            vm.busy = false;
            if (d && d.success) { VchData.dropSetup(vm.club); ToastService.success(vm.isNew ? body.title + ' is ready to sell' : body.title + ' saved'); $state.go('dashboard.v2.mc_voucher_setup'); return; }
            ToastService.handledInline();
            if (d && d.error === 'VALIDATION_ERROR' && d.field) { vm.e[d.field] = d.message || true; focusErr(); return; }
            vm.saveErr = (d && d.message) || 'It could not be saved.';
        });
    };
    function focusErr() {
        $timeout(function () {
            if (vm.e.plane_ids) { McPick.open('vch-acq'); }
            var el = document.querySelector('.vch .ta-field--error input, .vch .ta-field--error textarea');
            if (el && !vm.e.plane_ids) { el.focus(); if (el.scrollIntoView) { el.scrollIntoView({ block: 'center' }); } }
        }, 30);
    }
    vm.del = function () {
        if (vm.busy) { return; } vm.busy = true;
        VchData.flightDel(vm.club, vm.id).then(function (d) {
            vm.busy = false;
            if (d && d.success) { VchData.dropSetup(vm.club); ToastService.success(d.deleted ? vm.orig.title + ' deleted' : vm.orig.title + ' is off sale', d.deleted ? '' : 'Vouchers already sold still book and fly.'); $state.go('dashboard.v2.mc_voucher_setup'); return; }
            ToastService.handledInline(); vm.delErr = (d && d.message) || 'It could not be changed.'; vm.confirmDel = false;
        });
    };

    /* photos (today's endpoints: upload_experience_image.php + voucher_widget_tokens/experience_images) */
    function reloadImages() {
        return VchData.setup(vm.club, true).then(function (d) {
            var f = d && (d.flights || []).filter(function (x) { return x.id === vm.id; })[0];
            if (f) { vm.images = (f.images || []).slice(); vm.images.forEach(function (i) { photo(i.id); }); }
        });
    }
    vm.addPhoto = function (file) {
        if (!file || vm.isNew) { return; }
        if (vm.images.length >= 10) { ToastService.warning('Ten photos at most', 'Take one off first.'); return; }
        if (!/^image\/(jpe?g|png|gif)$/.test(file.type)) { ToastService.error('Not a photo', 'JPG, PNG or GIF.'); return; }
        if (file.size > 10 * 1024 * 1024) { ToastService.error('Too big', 'Up to 10 MB a photo.'); return; }
        vm.uploading = true;
        ExperiencesService.UploadImage(file, vm.club, vm.id).then(function (d) {
            vm.uploading = false;
            if (d && d.success) { ToastService.success('Photo added'); reloadImages(); return; }
            ToastService.error('Not added', (d && d.message) || 'The photo could not be uploaded.');
        }, function () { vm.uploading = false; ToastService.error('Not added', 'The photo could not be uploaded.'); });
    };
    vm.removePhoto = function (img) {
        if (img._sure !== true) { vm.images.forEach(function (i) { i._sure = false; }); img._sure = true; return; }
        ExperiencesService.DeleteImage(vm.club, img.id).then(function (d) {
            if (d && d.success) { ToastService.success('Photo taken off'); reloadImages(); return; }
            ToastService.error('Not taken off', (d && d.message) || 'Try again.');
        });
    };
    vm.movePhoto = function (i, by) {
        var j = i + by; if (j < 0 || j >= vm.images.length) { return; }
        var a = vm.images[i]; vm.images[i] = vm.images[j]; vm.images[j] = a;
        ExperiencesService.ReorderImages(vm.club, vm.id, vm.images.map(function (x) { return x.id; })).then(function (d) {
            if (!d || !d.success) { ToastService.error('Order not saved', 'Try again.'); reloadImages(); return; }
            VchData.dropSetup(vm.club);
        });
    };
}
