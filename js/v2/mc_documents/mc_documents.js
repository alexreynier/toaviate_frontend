/* ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
   Manage Club v2 — Club documents (Ops) · package `trackers_tv_docs` (wave 1), built 20 Nov 2026.
   Design: mockups/manage-club/club-documents.html (owner's decisions of 17 Nov drawn): a SHELF — sections the club names, in the
   order members see, a cover per document, ONE status each, who can see it (saved at once), versions on replace, "check it again
   on", opens with names, "Members confirm they have read it" (Safety's "To acknowledge"), the three sets of terms first, a Removed
   tab (put back hidden; delete for good = super admins), several files at once (the whole page is a drop target), "See it as".
   Contract: mockups/v2-build/manage-club/trackers_tv_docs-be.md §3 — /api/v1/manage_club/v2/documents/{club}/… (gate 'ops'; the
   terms 'admin'; delete for good 'super_admin'). Files are staged with upload_documents.php first (as the classic page does).

     • dashboard.v2.mc_documents   /manage_club/documents?tab&document_id&terms   (v1 dashboard.manage_club.documents, .add, .edit)
         ?document_id=14 opens that document (the classic edit page's path param, and "Needs you"); ?tab=removed; ?terms=membership
         opens "Add / replace" for that set of terms (a "Needs you" row from the home page)
   Also here (the member's side): <cdo-member-notice> on the v2 My Account home (GET club_documents/v2/mine: "The membership terms
   changed on …", documents to acknowledge). The member's own page (js/v2/documents) reads the server's sections / marks itself.
   Views views/v2/mc_documents/ · styles css/v2/mc-documents.css (prefix cdo-). No native <select>, alert, confirm or prompt.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════════ */
app.config(['$stateProvider', 'DesignRoutesProvider', function ($stateProvider, DesignRoutesProvider) {
    $stateProvider.state('dashboard.v2.mc_documents', {
        url: '/manage_club/documents?tab&document_id&terms',
        templateUrl: 'views/v2/mc_documents/documents.html',
        controller: 'McDocumentsController',
        controllerAs: 'vm',
        reloadOnSearch: false,
        data: { mcArea: 'ops' }
    });
    DesignRoutesProvider.map('dashboard.manage_club.documents', 'dashboard.v2.mc_documents');
    DesignRoutesProvider.map('dashboard.manage_club.documents.add', 'dashboard.v2.mc_documents');
    DesignRoutesProvider.map('dashboard.manage_club.documents.edit', 'dashboard.v2.mc_documents');
}]);

/* ═════════════ McDocData — the calls (each resolves: the body, or { success: false, error, message }) ═════════════ */
app.factory('McDocData', McDocData);
McDocData.$inject = ['$http', '$q', '$rootScope'];
function McDocData($http, $q, $rootScope) {
    function base(club) { return '/api/v1/manage_club/v2/documents/' + (+club || 0); }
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
    function get(c, p, q) { return $http.get(base(c) + p + qs(q)).then(ok, bad); }
    function post(c, p, b) { return $http.post(base(c) + p, b || {}).then(ok, bad); }
    function put(c, p, b) { return $http.put(base(c) + p, b || {}).then(ok, bad); }
    function del(c, p) { return $http['delete'](base(c) + p).then(ok, bad); }
    /* a file the office opens: streamed (any version, removed ones too) */
    function blob(url) {
        return $http.get(url, { responseType: 'arraybuffer' }).then(function (res) {
            var t = (res.headers && res.headers('Content-Type')) || '';
            if (!res.data || !res.data.byteLength || t.indexOf('application/json') > -1) { return null; }
            return { data: res.data, type: t, name: (res.headers && res.headers('X-Filename')) || '' };
        }, function () { return null; });
    }
    return {
        shelf: function (c) { return get(c, '/shelf'); },
        covers: function (c) { return get(c, '/covers'); },
        removed: function (c) { return get(c, '/removed'); },
        seeAs: function (c, as) { return get(c, '/see_as', { as: as }); },
        people: function (c, id, q) { return get(c, '/doc/' + (+id || 0) + '/people', q); },
        file: function (c, id, version) { return blob(base(c) + '/file/' + (+id || 0) + qs({ version: version })); },
        termsFile: function (c, kind, versionId) { return blob(base(c) + '/terms_file/' + encodeURIComponent(kind) + qs({ version_id: versionId })); },
        add: function (c, body) { return post(c, '/docs', body); },
        edit: function (c, id, body) { return put(c, '/doc/' + (+id || 0), body); },
        replace: function (c, id, body) { return post(c, '/doc/' + (+id || 0) + '/replace', body); },
        stillRight: function (c, id) { return post(c, '/doc/' + (+id || 0) + '/still_right'); },
        ack: function (c, id, body) { return put(c, '/doc/' + (+id || 0) + '/ack', body); },
        remind: function (c, id) { return post(c, '/doc/' + (+id || 0) + '/remind'); },
        remove: function (c, id) { return del(c, '/doc/' + (+id || 0)); },
        putBack: function (c, id, archived) { return post(c, (archived ? '/archived/' : '/doc/') + (+id || 0) + '/put_back'); },
        forever: function (c, id, archived) { return del(c, (archived ? '/archived/' : '/doc/') + (+id || 0) + '/forever'); },
        order: function (c, sectionId, ids) { return put(c, '/order', { section_id: sectionId || 0, ids: ids }); },
        sectionAdd: function (c, body) { return post(c, '/sections', body); },
        sectionSave: function (c, id, body) { return put(c, '/sections/' + (+id || 0), body); },
        sectionRemove: function (c, id) { return del(c, '/sections/' + (+id || 0)); },
        sectionsOrder: function (c, ids) { return put(c, '/sections_order', { ids: ids }); },
        terms: function (c, kind, body) { return post(c, '/terms/' + encodeURIComponent(kind), body); },
        mine: function () { return $http.get('/api/v1/club_documents/v2/mine').then(ok, bad); },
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
        }
    };
}

/* ═════════════ CdoModel — the mockup's words and helpers (club-documents.html) ═════════════ */
app.factory('CdoModel', CdoModel);
CdoModel.$inject = ['McFmt', '$q', '$window'];
function CdoModel(McFmt, $q, $window) {
    /* file types: [css key, word, icon, opens in the page] — the types the upload accepts */
    var FT = { pdf: ['pdf', 'PDF', 'fa-file-pdf', 1], doc: ['doc', 'Word', 'fa-file-word'], docx: ['doc', 'Word', 'fa-file-word'], xls: ['xls', 'Excel', 'fa-file-excel'], xlsx: ['xls', 'Excel', 'fa-file-excel'],
        ppt: ['doc', 'PowerPoint', 'fa-file-powerpoint'], pptx: ['doc', 'PowerPoint', 'fa-file-powerpoint'],
        jpg: ['img', 'Picture', 'fa-file-image', 1], jpeg: ['img', 'Picture', 'fa-file-image', 1], png: ['img', 'Picture', 'fa-file-image', 1], gif: ['img', 'Picture', 'fa-file-image', 1], webp: ['img', 'Picture', 'fa-file-image', 1], bmp: ['img', 'Picture', 'fa-file-image', 1], heic: ['img', 'Picture', 'fa-file-image'], heif: ['img', 'Picture', 'fa-file-image'],
        mp4: ['vid', 'Video', 'fa-file-video'], avi: ['vid', 'Video', 'fa-file-video'], zip: ['zip', 'Zip', 'fa-file-archive'] };
    var WORD = { pdf: 'PDF', doc: 'DOCX', xls: 'XLSX', img: 'JPG', vid: 'MP4', zip: 'ZIP' };
    /* who can see a document */
    var AUD = {
        all: { t: 'Everyone', long: 'Everyone in the club', s: 'Members, instructors and passengers', ic: 'fa-users' },
        fly: { t: 'Members who fly', long: 'Members who fly', s: 'Everyone but passenger-only members', ic: 'fa-user-check' },
        staff: { t: 'Instructors and staff', long: 'Instructors and staff', s: 'Instructors, the club’s staff and admins', ic: 'fa-chalkboard-teacher' },
        hidden: { t: 'Hidden', long: 'Hidden for now', s: 'Only the people who manage this page', ic: 'fa-eye-slash' }
    };
    var AUDS = ['all', 'fly', 'staff', 'hidden'];
    var READS = { member: ['all', 'fly'], pax: ['all'], staff: ['all', 'fly', 'staff'] };
    var AS = { member: ['A member', 'A flying member of the club', 'fa-user'], pax: ['A passenger', 'Invited for one flight', 'fa-user-friends'], staff: ['An instructor', 'Instructors and staff', 'fa-chalkboard-teacher'] };
    var TERMS = [['membership', 'Membership terms', 'What a membership includes and how it renews', 'fa-id-card'], ['privacy', 'Privacy terms', 'How the club uses and keeps personal data', 'fa-user-shield'],
        ['passenger', 'Passenger terms', 'For anyone a member takes flying', 'fa-user-friends']];
    var m = { FT: FT, AUD: AUD, AUDS: AUDS, READS: READS, AS: AS, TERMS: TERMS, ft: ft, extOf: extOf, kindOf: kindOf, titleOf: titleOf, size: size, typeLine: typeLine,
        okExt: okExt, coverHtml: coverHtml, makeCover: makeCover, fileShown: fileShown, opens: opens };
    return m;

    function ft(ext) { return FT[String(ext || '').toLowerCase()] || null; }
    function okExt(ext) { return !!FT[String(ext || '').toLowerCase()]; }
    function extOf(name) { var x = /\.([A-Za-z0-9]+)$/.exec(name || ''); return x ? x[1].toLowerCase() : ''; }
    function kindOf(ext) { var f = ft(ext); return !f ? 'manual' : f[0] === 'xls' ? 'sheet' : f[0] === 'img' ? 'photo' : f[0] === 'vid' ? 'video' : 'manual'; }
    function opens(ext) { var f = ft(ext); return !!(f && f[3]); }
    /* "crosswind_limits-C152_C172.xlsx" → "Crosswind limits C152 C172" */
    function titleOf(name) { var t = String(name || '').replace(/\.[A-Za-z0-9]+$/, '').replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : ''; }
    function size(b) {
        b = +b || 0;
        if (!b) { return 'Size not known'; }
        return b < 1024 ? b + ' bytes' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + ' MB';
    }
    function typeLine(x) { var f = ft(x.ext); return (f ? f[1] : String(x.ext || 'File').toUpperCase()) + (x.bytes ? ' · ' + size(x.bytes) : ''); }
    /* the stored name is random ("17386686382p51y….pdf") for every document added before this page: show the title instead */
    function fileShown(x) {
        var n = String(x.file_name || '');
        return !n || /^\d{9,}[A-Za-z0-9]{6,}\.\w+$/.test(n) || /^mcdt/.test(n) ? (x.title || 'Document') + (x.ext ? '.' + x.ext : '') : n;
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
    function rep(h, n) { return new Array(n + 1).join(h); }
    /* a document's cover: a sheet drawn at 168 × 224 and scaled to n px wide; `pic` = the picture the browser made, when there is one */
    function coverHtml(d, n, club, pic, extra) {
        var f = ft(d.ext) || ['oth', String(d.ext || 'file').toUpperCase()], k = d.kind || 'manual', lg = n >= 100, body;
        var word = WORD[f[0]] || String(d.ext || '').toUpperCase();
        if (k === 'photo') { body = '<span class="cdo-cover__photo"></span>'; }
        else if (k === 'video') { body = '<span class="cdo-cover__video"></span>'; }
        else {
            var inner = k === 'form' ? '<span class="cdo-cover__boxes">' + rep('<i></i>', 5) + '</span>' : k === 'card' ? '<span class="cdo-cover__ticks">' + rep('<i></i>', 7) + '</span>'
                : k === 'sheet' ? '<span class="cdo-cover__table">' + rep('<i></i>', 32) + '</span>' : '<span class="cdo-cover__lines"></span><span class="cdo-cover__lines cdo-cover__lines--short"></span>';
            body = '<span class="cdo-cover__band"></span><span class="cdo-cover__club">' + esc(club) + '</span><span class="cdo-cover__t">' + esc(d.title) + '</span><span class="cdo-cover__rule"></span>' + inner;
        }
        var img = pic && /^data:image\/(png|jpe?g|webp);base64,/.test(pic) ? '<img class="cdo-cover__img" src="' + pic + '" alt="">' : '';
        return '<span class="cdo-cover cdo-cover--' + f[0] + ' cdo-cover--' + k + (lg ? ' cdo-cover--lg' : '') + (img ? ' cdo-cover--pic' : '') + (extra ? ' ' + extra : '') + '" style="--n:' + n + '" aria-hidden="true">'
            + img + '<span class="cdo-cover__pg">' + body + '<b class="cdo-cover__ext">' + word + '</b></span><b class="cdo-cover__tag">' + word + '</b></span>';
    }
    /* a cover made by the browser (the mockup's first way): a PDF's first page (pdf.js, already loaded) or the picture itself, drawn at
       168 × 224 and sent as a small JPEG data URL (≤ 90,000 characters: larger ones the server ignores, and the drawn cover stays) */
    function makeCover(file) {
        var ext = extOf(file && file.name), f = ft(ext);
        if (!f || (f[0] !== 'pdf' && f[0] !== 'img') || ext === 'heic' || ext === 'heif') { return $q.when(null); }
        var W = 168, H = 224;
        function toUrl(draw) {
            try {
                var c = $window.document.createElement('canvas'); c.width = W; c.height = H;
                var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
                draw(g);
                var q = 0.82, url = c.toDataURL('image/jpeg', q);
                while (url.length > 90000 && q > 0.3) { q -= 0.15; url = c.toDataURL('image/jpeg', q); }
                return url.length > 90000 ? null : url;
            } catch (e) { return null; }
        }
        var d = $q.defer();
        if (f[0] === 'img') {
            var r = new $window.FileReader();
            r.onload = function () {
                var im = new $window.Image();
                im.onload = function () {
                    d.resolve(toUrl(function (g) { var s = Math.max(W / im.width, H / im.height), w = im.width * s, h = im.height * s; g.drawImage(im, (W - w) / 2, 0, w, h); }));
                };
                im.onerror = function () { d.resolve(null); };
                im.src = r.result;
            };
            r.onerror = function () { d.resolve(null); };
            r.readAsDataURL(file);
            return d.promise;
        }
        if (!$window.pdfjsLib || file.size > 40 * 1048576) { return $q.when(null); }
        var rd = new $window.FileReader();
        rd.onload = function () {
            try {
                $window.pdfjsLib.getDocument({ data: new Uint8Array(rd.result) }).promise.then(function (pdf) { return pdf.getPage(1); }).then(function (page) {
                    var v = page.getViewport({ scale: 1 }), s = Math.max(W / v.width, H / v.height) * 2, vp = page.getViewport({ scale: s });
                    var c = $window.document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
                    return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () {
                        d.resolve(toUrl(function (g) { var k = W / c.width; g.drawImage(c, 0, 0, W, c.height * k); }));
                    });
                })['catch'](function () { d.resolve(null); });
            } catch (e) { d.resolve(null); }
        };
        rd.onerror = function () { d.resolve(null); };
        rd.readAsArrayBuffer(file);
        return d.promise;
    }
}

/* <cdo-cover doc="x" n="42" club="vm.club" pic="vm.covers[x.id]" extra="cdo-cover--dim"> — the cover, drawn once per change */
app.directive('cdoCover', cdoCoverDirective);
cdoCoverDirective.$inject = ['CdoModel'];
function cdoCoverDirective(CdoModel) {
    return {
        restrict: 'E',
        scope: { doc: '=', n: '@', club: '@', pic: '=?', extra: '@' },
        link: function (scope, element) {
            element.css('display', 'contents');
            function draw() {
                var d = scope.doc || {};
                element.html(CdoModel.coverHtml({ title: d.title, ext: d.ext, kind: d.kind || d.file_kind }, parseInt(scope.n, 10) || 42, scope.club || '', scope.pic, scope.extra));
            }
            scope.$watchGroup(['doc.title', 'doc.ext', 'doc.kind', 'pic', 'club', 'extra', 'n'], draw);
        }
    };
}

/* cdo-sortable on-move="vm.moveTo(id, to)": drag a row by its handle (mouse or finger), the rows in between slide; Esc puts it back
   (the fleet page's drag, js/v2/mc_fleet fltSortable, with this page's class names) */
app.directive('cdoSortable', cdoSortableDirective);
cdoSortableDirective.$inject = ['$document'];
function cdoSortableDirective($document) {
    return {
        restrict: 'A',
        scope: { onMove: '&' },
        link: function (scope, element) {
            var drag = null, root = element[0], doc = $document[0];
            function rowsOf() { return Array.prototype.slice.call(root.querySelectorAll('.cdo-sortrow')); }
            function down(ev) {
                var grip = ev.target.closest ? ev.target.closest('.cdo-grip') : null;
                if (!grip || !root.contains(grip) || (ev.button != null && ev.button > 0)) { return; }
                var row = grip.closest('.cdo-sortrow'), rows = rowsOf(), from = rows.indexOf(row);
                if (from < 0) { return; }
                ev.preventDefault();
                drag = { row: row, rows: rows, from: from, to: from, y0: ev.clientY, id: grip.getAttribute('data-id'), h: row.getBoundingClientRect().height,
                    mids: rows.map(function (r) { var b = r.getBoundingClientRect(); return b.top + b.height / 2; }) };
                row.classList.add('cdo-drag'); doc.body.classList.add('cdo-dragging');
                try { grip.setPointerCapture(ev.pointerId); } catch (e) { /* not every browser */ }
            }
            function move(ev) {
                if (!drag) { return; }
                var d = drag, dy = ev.clientY - d.y0, y = d.mids[d.from] + dy, to = d.from;
                d.rows.forEach(function (r, i) { if (i < d.from && y < d.mids[i]) { to = Math.min(to, i); } if (i > d.from && y > d.mids[i]) { to = Math.max(to, i); } });
                d.to = to; d.row.style.transform = 'translateY(' + dy + 'px)';
                d.rows.forEach(function (r, i) { if (r === d.row) { return; } var s = (to < d.from && i >= to && i < d.from) ? d.h : (to > d.from && i <= to && i > d.from) ? -d.h : 0; r.style.transform = s ? 'translateY(' + s + 'px)' : ''; });
            }
            function end(cancel) {
                if (!drag) { return; }
                var d = drag; drag = null; doc.body.classList.remove('cdo-dragging');
                d.rows.forEach(function (r) { r.style.transform = ''; r.classList.remove('cdo-drag'); });
                if (cancel || d.to === d.from) { return; }
                scope.$apply(function () { scope.onMove({ id: d.id, to: d.to }); });
            }
            function up() { end(false); }
            function cancel() { end(true); }
            function key(ev) { if (ev.key === 'Escape' && drag) { ev.stopPropagation(); end(true); } }
            root.addEventListener('pointerdown', down);
            doc.addEventListener('pointermove', move);
            doc.addEventListener('pointerup', up);
            doc.addEventListener('pointercancel', cancel);
            doc.addEventListener('keydown', key, true);
            scope.$on('$destroy', function () {
                root.removeEventListener('pointerdown', down);
                doc.removeEventListener('pointermove', move);
                doc.removeEventListener('pointerup', up);
                doc.removeEventListener('pointercancel', cancel);
                doc.removeEventListener('keydown', key, true);
                doc.body.classList.remove('cdo-dragging');
            });
        }
    };
}

/* <input type="file" cdo-files="vm.picked($files)"> — the chosen files, handed over as an array */
app.directive('cdoFiles', cdoFilesDirective);
cdoFilesDirective.$inject = ['$parse'];
function cdoFilesDirective($parse) {
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            var fn = $parse(attrs.cdoFiles);
            element.on('change', function () {
                var list = Array.prototype.slice.call(element[0].files || []);
                scope.$apply(function () { fn(scope, { $files: list }); });
                element[0].value = '';
            });
        }
    };
}

/* ═════════════ the page ═════════════ */
app.controller('McDocumentsController', McDocumentsController);
McDocumentsController.$inject = ['$scope', '$q', '$window', '$timeout', '$interval', '$location', '$stateParams', 'McDocData', 'CdoModel', 'McClub', 'McRoles', 'McFmt', 'TaDocFull', 'ToastService'];
function McDocumentsController($scope, $q, $window, $timeout, $interval, $location, $stateParams, McDocData, CdoModel, McClub, McRoles, McFmt, TaDocFull, ToastService) {
    var vm = this, M = CdoModel, doc = $window.document;
    vm.M = M; vm.AUD = M.AUD; vm.AUDS = M.AUDS; vm.AS = M.AS; vm.TERMS = M.TERMS;
    vm.clubId = McClub.id('ops');
    vm.tab = $stateParams.tab === 'removed' ? 'removed' : 'docs';
    vm.load = 'loading';
    vm.f = 'all'; vm.q = ''; vm.row = null; vm.arr = false; vm.fx = {};
    vm.covers = {};
    vm.dlg = null; vm.confirm = null;
    vm.size = M.size;
    vm.who = [
        ['ops', 'add, replace, arrange, hide and remove documents'],
        ['manager', 'the same, and change the three sets of terms'],
        ['superadmin', 'everything, and delete a removed document for good'],
        ['instructor', 'open every document that is not hidden', 'part'],
        ['member', 'open what is marked for them, under My Account → Club documents', 'part']
    ];
    vm.CHIPS = [['all', 'All'], ['due', 'Review due'], ['hidden', 'Hidden'], ['staff', 'Staff only']];
    vm.STARTS = ['Operations and safety', 'Flying from your airfield', 'Forms', 'For instructors'];

    function syncUrl() { $location.search({ tab: vm.tab !== 'docs' ? vm.tab : null, document_id: vm.row || null }).replace(); }
    vm.go = function (t) { vm.tab = t; vm.confirm = null; vm.dlg = null; vm.row = null; vm.arr = false; vm.fx = {}; syncUrl(); if (t === 'removed') { loadRemoved(); } };

    /* ── load ── */
    vm.reload = function (keep) {
        if (!keep) { vm.load = 'loading'; }
        return McDocData.shelf(vm.clubId).then(function (d) {
            if (!d || d.success === false) {
                vm.load = 'failed';
                vm.failWhy = d && (d.error === 'FORBIDDEN' || d.error === 'NOT_A_MEMBER') ? (d.message || 'This page is for Ops staff, admins and super admins.') : null;
                return d;
            }
            take(d);
            vm.load = 'done';
            if (!keep) { McDocData.covers(vm.clubId).then(function (c) { if (c && c.covers) { vm.covers = c.covers; } }); }
            return d;
        });
    };
    function take(d) {
        vm.data = d;
        vm.club = String(McClub.title(vm.clubId) || vm.club || '').trim();
        vm.can = d.can || {};
        vm.today = d.today || McFmt.today();
        vm.secs = d.sections || [];
        vm.icons = d.icons && d.icons.length ? d.icons : ['fa-folder', 'fa-shield-alt', 'fa-map-marked-alt', 'fa-file-signature', 'fa-chalkboard-teacher', 'fa-plane', 'fa-tools', 'fa-graduation-cap', 'fa-cloud-sun', 'fa-first-aid'];
        vm.people = d.people || { all: 0, fly: 0, staff: 0 };
        vm.docs = (d.docs || []).map(decorate);
        vm.byId = {};
        vm.docs.forEach(function (x) { vm.byId[x.id] = x; });
        vm.secOpts = vm.secs.map(function (s) { return { v: String(s.id), t: s.name, ic: s.icon }; });
        vm.secOptsOther = vm.secOpts.concat([{ v: '0', t: 'Other documents', ic: 'fa-folder-open' }]);
        vm.termsRows = M.TERMS.map(function (t) {
            var f = d.terms ? d.terms[t[0]] : null;
            return { kind: t[0], title: t[1], sub: t[2], icon: t[3], f: f, doc: { title: t[1], ext: f ? M.extOf(f.file_name || f.file) || 'pdf' : 'pdf', kind: 'manual' } };
        });
        vm.termsAdded = vm.termsRows.filter(function (r) { return !!r.f; }).length;
        vm.counts = { all: vm.docs.length, due: vm.docs.filter(function (x) { return x.review_due; }).length, hidden: vm.docs.filter(function (x) { return x.audience === 'hidden'; }).length,
            staff: vm.docs.filter(function (x) { return x.audience === 'staff'; }).length };
        vm.needs = needsOf(d.needs || []);
        vm.rail = {
            see: ['member', 'pax', 'staff'].map(function (as) { return { as: as, n: vm.docs.filter(function (x) { return M.READS[as].indexOf(x.audience) > -1; }).length }; }),
            tiles: [{ k: 'Documents', v: String(vm.docs.length) }, { k: 'Sections', v: String(vm.secs.length) }, { k: 'Hidden', v: String(vm.counts.hidden) }, { k: 'People', v: String(vm.people.all || 0) }]
        };
        regroup();
    }
    /* one document, ready to draw (worked out once per read) */
    function decorate(x) {
        var f = M.ft(x.ext), aud = M.AUD[x.audience] || M.AUD.all, n = x.audience === 'hidden' ? 0 : (+x.people || 0);
        x._ft = f; x._aud = aud; x._n = n;
        x._open = !!(f && f[3]);
        x._typeLine = M.typeLine(x);
        x._file = M.fileShown(x);
        x._at = x.last_at ? McFmt.date(x.last_at) : 'No date';
        x._st = x.status ? { tone: x.status.tone || 'info', label: x.status.label, ic: x.status.ic } : null;
        x._sec = String(x.section_id || 0);
        x._secName = (vm.secs.filter(function (s) { return +s.id === +x.section_id; })[0] || { name: vm.secs.length ? 'Other documents' : 'All documents' }).name;
        x._vers = (x.versions || []).map(function (v, i) {
            return { v: v, label: v.current || i === 0 ? 'Now' : 'v' + v.version, line: (v.at ? McFmt.date(v.at) : 'Date not recorded') + (v.by ? ' · ' + (v.by.name || v.by) : ''), note: v.note, size: M.size(v.bytes) };
        });
        // E41: "Opened by" is out of the people who can see it, the office left out (opens_of); x.office = how many that is
        x._seenOf = x.opens_of !== null && x.opens_of !== undefined ? +x.opens_of : n;
        x._office = Math.max(0, n - x._seenOf);
        x._seenPct = x._seenOf && x.opens !== null && x.opens !== undefined ? Math.max(2, Math.round(+x.opens / x._seenOf * 100)) : 2;
        x._ackPct = n && x.ack ? Math.max(2, Math.round(+x.ack.done / n * 100)) : 2;
        x._q = (x.title + ' ' + (x.description || '') + ' ' + (x.file_name || '')).toLowerCase();
        return x;
    }
    function matcher() {
        var q = String(vm.q || '').trim().toLowerCase(), f = vm.f;
        return function (x) {
            if (f === 'hidden' && x.audience !== 'hidden') { return false; }
            if (f === 'due' && !x.review_due) { return false; }
            if (f === 'staff' && x.audience !== 'staff') { return false; }
            return !q || x._q.indexOf(q) > -1;
        };
    }
    function regroup() {
        var m = matcher(), filtered = vm.f !== 'all' || !!String(vm.q || '').trim();
        vm.filtered = filtered;
        var cards = [];
        vm.secs.forEach(function (s, k) {
            var all = vm.docs.filter(function (x) { return +x.section_id === +s.id; }), list = all.filter(m);
            if (filtered && !list.length) { return; }
            cards.push(card(s, all, list, k, filtered));
        });
        var other = vm.docs.filter(function (x) { return !x.section_id || !vm.secs.some(function (s) { return +s.id === +x.section_id; }); }), ol = other.filter(m);
        if (other.length && (!filtered || ol.length)) { cards.push(card(null, other, ol, vm.secs.length, filtered)); }
        vm.cards = cards;
        vm.nothing = filtered && !vm.docs.filter(m).length;
    }
    function card(s, all, list, k, filtered) {
        var same = list.length && list.every(function (x) { return x.audience === list[0].audience; }) && list[0].audience !== 'all' ? ' · ' + M.AUD[list[0].audience].t.toLowerCase() + ' only' : '';
        return { s: s, id: s ? s.id : 0, k: k, list: list, total: all.length, name: s ? s.name : vm.secs.length ? 'Other documents' : 'All documents', icon: s ? s.icon : 'fa-folder',
            sub: (filtered && all.length !== list.length ? list.length + ' of ' + all.length : McFmt.plural(list.length, 'document')) + same,
            first: s ? vm.secs.indexOf(s) === 0 : true, last: s ? vm.secs.indexOf(s) === vm.secs.length - 1 : true };
    }
    vm.setF = function (f) { vm.f = vm.f === f ? 'all' : f; vm.row = null; regroup(); };
    vm.search = function () { vm.row = null; regroup(); };
    vm.reset = function () { vm.f = 'all'; vm.q = ''; regroup(); };

    /* "Needs you" (the server's rows): a document to check again · hidden for days · confirmations late · terms missing */
    function needsOf(rows) {
        return rows.filter(function (n) { return n.id !== 'terms-missing' || vm.can.terms; }).map(function (n) {
            return { tone: n.tone === 'now' ? 'bad' : (n.tone || ''), icon: n.icon, t: n.text, s: n.sub, go: n.go || 'Open', raw: n };
        });
    }
    vm.needGo = function (x) {
        var n = x.raw || {};
        if (/^doc-ack-/.test(n.id) && n.document_id) { vm.openWho(vm.byId[n.document_id], 'not'); return; }
        if (n.document_id) { show(n.document_id); return; }
        if (n.terms) { vm.openTerms(angular.isArray(n.terms) ? n.terms[0] : n.terms); }
    };
    function show(id) {
        if (!vm.byId[id]) { return; }
        vm.tab = 'docs'; vm.f = 'all'; vm.q = ''; vm.arr = false; regroup();
        vm.row = +id; vm.fx = { flash: +id }; syncUrl();
        $timeout(function () { var el = doc.getElementById('cdo-d-' + id); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 80);
        $timeout(function () { vm.fx = {}; }, 1400);
    }
    vm.toggle = function (x) { vm.row = vm.row === x.id ? null : x.id; vm.confirm = null; syncUrl(); };

    /* ── open a file: PDFs and pictures in the app's lightbox, the rest download ── */
    function deliver(r, title, ext, forceDownload) {
        if (!r) { ToastService.error('Couldn’t open it', 'The file could not be fetched. Try again in a moment.'); return; }
        var kind = (ext === 'pdf') ? 'pdf' : ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].indexOf(ext) > -1 ? 'image' : null;
        var type = kind === 'pdf' ? 'application/pdf' : kind === 'image' ? (r.type && r.type.indexOf('image/') === 0 ? r.type : 'image/' + (ext === 'jpg' ? 'jpeg' : ext)) : (r.type || 'application/octet-stream');
        var url = URL.createObjectURL(new Blob([r.data], { type: type })), name = String(title || 'document').replace(/[\\\/:*?"<>|]+/g, ' ').trim() + (ext ? '.' + ext : '');
        if (kind && !forceDownload) {
            TaDocFull.open({ index: 0, count: 1, at: function () { return { url: url, kind: kind, title: title, sub: '', name: name, ext: ext }; }, onClose: function () { $timeout(function () { URL.revokeObjectURL(url); }, 1000, false); } });
            return;
        }
        var a = doc.createElement('a'); a.href = url; a.download = name; doc.body.appendChild(a); a.click(); doc.body.removeChild(a);
        $timeout(function () { URL.revokeObjectURL(url); }, 60000, false);
    }
    vm.openFile = function (x, version) {
        if (x._busy) { return; }
        x._busy = true;
        McDocData.file(vm.clubId, x.id, version).then(function (r) { x._busy = false; deliver(r, x.title, x.ext, !x._open); });
    };
    vm.openTermsFile = function (row, versionId) {
        McDocData.termsFile(vm.clubId, row.kind, versionId).then(function (r) { deliver(r, row.title, M.extOf(row.f && (row.f.file_name || row.f.file)) || 'pdf'); });
    };
    vm.copyLink = function (x) {
        var url = $window.location.origin + (x.link || '/dashboard/v2/my_account/all_documents?document_id=' + x.id);
        var done = function () { ToastService.success('Link copied.', 'Anyone who can see “' + x.title + '” opens it straight from the link.'); };
        if ($window.navigator.clipboard && $window.navigator.clipboard.writeText) {
            $window.navigator.clipboard.writeText(url).then(function () { $scope.$applyAsync(done); }, function () { $scope.$applyAsync(function () { ToastService.warning('Copy it from here', url); }); });
        } else { ToastService.warning('Copy it from here', url); }
    };

    /* ── one document: who can see it (saves at once), still right, remove ── */
    function afterWrite(r, x, toast, sub) {
        if (!r || r.success === false) { return false; }
        var id = x ? x.id : null;
        return vm.reload(true).then(function () { if (toast) { ToastService.success(toast, sub || ''); } if (id) { vm.fx = { flash: id }; $timeout(function () { vm.fx = {}; }, 1400); } return true; });
    }
    vm.setAud = function (x, a) {
        if (x.audience === a || x._audBusy) { return; }
        // E40 (owner, 22 Nov 2026): hiding a document members confirm asks first, then stops asking them too
        if (a === 'hidden' && x.ack) { vm.hd = { x: x, done: +x.ack.done || 0 }; vm.dlg = 'hide'; return; }
        saveAud(x, a);
    };
    function saveAud(x, a) {
        x._audBusy = true;
        return McDocData.edit(vm.clubId, x.id, { audience: a }).then(function (r) {
            x._audBusy = false;
            if (!r || r.success === false) { ToastService.error('Not saved', (r && r.message) || 'Who can see it was not changed.'); return r; }
            afterWrite(r, x, r.ack_off ? 'Hidden. Nobody is asked to confirm it now.' : 'Saved.', r.ack_off ? vm.hdKept(+(x.ack && x.ack.done) || 0)
                : a === 'hidden' ? 'Hidden: only the people who manage this page see it.' : M.AUD[a].long + ' can see it: ' + McFmt.plural(+vm.people[a] || 0, 'person', 'people') + '.');
            return r;
        });
    }
    vm.hdKept = function (n) { return n === 0 ? 'Nobody had confirmed it yet.' : n === 1 ? 'The 1 person who confirmed it stays on record.' : 'The ' + n + ' who have confirmed it stay on record.'; };
    vm.hideGo = function () {
        var H = vm.hd; if (!H || H.busy) { return; }
        H.busy = true;
        saveAud(H.x, 'hidden').then(function (r) { H.busy = false; if (r && r.success !== false) { vm.dlg = null; } });
    };
    vm.stillRight = function (x) {
        McDocData.stillRight(vm.clubId, x.id).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not saved', (r && r.message) || ''); return; }
            var nx = r.doc && r.doc.review_on;
            afterWrite(r, x, 'Marked as still right.', nx ? 'You’ll be asked again on ' + McFmt.date(nx) + '.' : '');
        });
    };
    vm.askRemove = function (x) { vm.confirm = 'rm:' + x.id; };
    vm.removeGo = function (x) {
        McDocData.remove(vm.clubId, x.id).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not removed', (r && r.message) || ''); return; }
            vm.confirm = null; vm.fx = { out: x.id };
            $timeout(function () {
                vm.row = null; syncUrl();
                vm.reload(true).then(function () {
                    // the row has left the shelf: drop the one-render class, or a put-back (same id) comes back invisible
                    if (vm.fx && vm.fx.out === x.id) { vm.fx = {}; }
                    ToastService.success('Removed.', 'It waits under “Removed” if you need it back.');
                });
            }, 260);
        });
    };

    /* ── confirming: "Members confirm they have read it" (Safety's "To acknowledge") ── */
    vm.ackSwitch = function (x) {
        if (!x.ack) { vm.ak = { x: x, due: '14', busy: false }; vm.dlg = 'ack'; return; }
        var had = +x.ack.done || 0;
        McDocData.ack(vm.clubId, x.id, { on: false }).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not changed', (r && r.message) || ''); return; }
            afterWrite(r, x, 'Nobody is asked to confirm it any more.', had ? 'The ' + had + ' confirmations already given are kept.' : '');
        });
    };
    vm.ackDue = function () { var n = vm.ak.due === 'none' ? null : McFmt.addDays(vm.today, parseInt(vm.ak.due, 10)); return n; };
    vm.ackGo = function () {
        var K = vm.ak, x = K.x, due = vm.ackDue();
        K.busy = true;
        McDocData.ack(vm.clubId, x.id, { on: true, due: due }).then(function (r) {
            K.busy = false;
            if (!r || r.success === false) {
                if (r && r.error === 'VALIDATION_ERROR') { ToastService.handledInline(); K.err = r.field === 'audience' ? 'A hidden document can’t be confirmed: choose who can see it first.' : (r.message || 'That date can’t be used.'); return; }
                ToastService.error('Not asked', (r && r.message) || '');
                return;
            }
            vm.dlg = null;
            afterWrite(r, x, McFmt.plural(+r.asked || x._n, 'person', 'people') + ' asked to confirm “' + x.title + '”.', 'It is in their “To acknowledge” list.');
        });
    };
    vm.remind = function (x) {
        if (x._reminding) { return; }
        x._reminding = true;
        McDocData.remind(vm.clubId, x.id).then(function (r) {
            x._reminding = false;
            if (!r || r.success === false) {
                ToastService.handledInline();
                if (r && r.error === 'TOO_SOON') { ToastService.warning('Reminded a moment ago', 'You can remind them again ' + (r.next_at ? 'after ' + McFmt.time(r.next_at) : 'in an hour') + '.'); return; }
                if (r && r.error === 'NOT_ASKED') { ToastService.warning('Nobody is asked to confirm it', 'Turn on “Members confirm they have read it” first.'); return; }
                ToastService.error('No reminder sent', (r && r.message) || '');
                return;
            }
            ToastService.success('Reminder sent to ' + McFmt.plural(+r.reminded || 0, 'person', 'people') + '.', 'An e-mail, and it is first in their “To acknowledge” list.');
        });
    };

    /* ── who has opened it / confirmed it (names, 50 a page, a search on the server) ── */
    vm.openWho = function (x, tab) {
        if (!x) { return; }
        vm.wh = { x: x, show: x.ack ? (tab === 'open' ? 'done' : tab || 'done') : (tab === 'done' ? 'open' : tab || 'open'), q: '', rows: [], page: 1, more: false, tabs: {}, busy: true };
        vm.wh.tabList = whoTabs(vm.wh);
        vm.dlg = 'who';
        loadWho(false);
    };
    var whoSeq = 0, whoTimer = null;
    function loadWho(more) {
        var W = vm.wh, my = ++whoSeq;
        W.busy = true;
        McDocData.people(vm.clubId, W.x.id, { show: W.show, q: W.q, page: more ? W.page + 1 : 1 }).then(function (r) {
            if (my !== whoSeq || vm.wh !== W) { return; }
            W.busy = false;
            if (!r || r.success === false) { W.err = (r && r.message) || 'The names could not be loaded.'; return; }
            W.err = '';
            W.tabs = r.tabs || {}; W.n = r.n; W.office = +r.office || 0; W.counted = r.counted !== false; W.tabList = whoTabs(W);
            var rows = (r.rows || []).map(function (p) {
                return { name: p.name, s: p.confirmed_at ? 'Opened ' + (p.opened_at ? McFmt.date(p.opened_at) : '') + ' · confirmed ' + McFmt.date(p.confirmed_at)
                    : p.opened_at ? 'Opened ' + McFmt.date(p.opened_at) + (W.x.ack ? ' · has not confirmed' : '') : 'Has not opened it' };
            });
            W.rows = more ? W.rows.concat(rows) : rows;
            W.page = r.page || 1; W.more = !!r.more; W.total = r.total;
        });
    }
    vm.whoTab = function (t) { vm.wh.show = t; vm.wh.rows = []; loadWho(false); };
    vm.whoSearch = function () { if (whoTimer) { $timeout.cancel(whoTimer); } whoTimer = $timeout(function () { loadWho(false); }, 250); };
    vm.whoMore = function () { loadWho(true); };
    function whoTabs(W) {
        var t = W.tabs || {};
        return W.x.ack ? [['done', 'Confirmed', t.done], ['open', 'Opened, not confirmed', t.open], ['not', 'Not opened', t.not]] : [['open', 'Opened', t.open], ['not', 'Not opened', t.not]];
    }

    /* ═════ Add documents (several at once; the whole page is a drop target) ═════ */
    vm.openAdd = function (secId) {
        vm.ad = { files: [], sec: secId !== undefined && secId !== null ? String(secId) : (vm.secs.length ? String(vm.secs[0].id) : '0'), aud: 'all', busy: false, err: null, step: 0 };
        vm.dlg = 'add'; vm.confirm = null;
        addEffects();
    };
    vm.addFiles = function (list) {
        if (!list || !list.length) { return; }
        if (vm.dlg !== 'add') { vm.openAdd(); }
        list.forEach(function (file) {
            var ext = M.extOf(file.name), ok = M.okExt(ext);
            var row = { file: file, name: file.name, bytes: file.size || 0, ext: ext, ok: ok, title: M.titleOf(file.name), kind: M.kindOf(ext), cover: null, fresh: true };
            vm.ad.files.push(row);
            if (ok) { M.makeCover(file).then(function (c) { row.cover = c; }); }
            $timeout(function () { row.fresh = false; }, 1600);
        });
        vm.ad.err = null;
        addEffects();
    };
    vm.adRm = function (i) { vm.ad.files.splice(i, 1); vm.ad.err = null; addEffects(); };
    vm.adAud = function (a) { vm.ad.aud = a; addEffects(); };
    vm.adGood = function () { return vm.ad ? vm.ad.files.filter(function (f) { return f.ok; }) : []; };
    function addEffects() {
        var A = vm.ad, n = A.files.filter(function (f) { return f.ok; }).length, one = n === 1;
        A.effects = A.aud === 'hidden' ? [['fa-eye-slash', 'quiet', '<b>Nobody else sees ' + (one ? 'it' : 'them') + ' yet.</b> Choose who ' + (one ? 'it is' : 'they are') + ' for when you are ready.']]
            : [['fa-check-circle', 'ok', '<b>' + McFmt.plural(+vm.people[A.aud] || 0, 'person', 'people') + '</b> can open ' + (one ? 'it' : 'them') + ' straight away, marked “New”.'], ['fa-envelope', 'quiet', 'Nobody is e-mailed.']];
    }
    vm.adGo = function () {
        var A = vm.ad, good = vm.adGood();
        if (!good.length || A.busy) { return; }
        if (good.some(function (f) { return !String(f.title || '').trim(); })) { A.err = '<b>Every document needs a title.</b> It is what members read in their list.'; return; }
        A.busy = true; A.err = null; A.step = 0;
        A.steps = ['Sending ' + McFmt.plural(good.length, 'file'), 'Making the covers', 'Putting them on the shelf'];
        $q.all(good.map(function (f) { return McDocData.upload(f.file); })).then(function (ups) {
            var bad = ups.filter(function (u) { return !u || !u.success; });
            if (bad.length) { A.busy = false; A.err = '<b>' + McFmt.plural(bad.length, 'file') + ' could not be sent.</b> ' + (bad[0].message || '') + ' Nothing was added.'; return; }
            A.step = 1;
            var files = good.map(function (f, i) { var u = ups[i], b = { temp_path: u.temp_path, extension: u.extension || f.ext, name: f.name, title: String(f.title).trim() }; if (f.cover) { b.cover = f.cover; } return b; });
            $timeout(function () { A.step = 2; }, 450);
            McDocData.add(vm.clubId, { files: files, section_id: +A.sec || null, audience: A.aud }).then(function (r) {
                if (!r || r.success === false) {
                    A.busy = false;
                    ToastService.handledInline();
                    var m = /^files\.(\d+)/.exec(r && r.field || ''), which = m ? good[+m[1]] : null;
                    A.err = '<b>' + (which ? esc(which.name) + ': ' : '') + esc((r && r.message) || 'The documents were not added.') + '</b> Nothing was added.';
                    return;
                }
                var sec = vm.secs.filter(function (s) { return +s.id === +A.sec; })[0], n = +r.added || good.length;
                A.busy = false; vm.dlg = null; vm.f = 'all'; vm.q = ''; vm.arr = false; vm.row = null;
                var fresh = {}; (r.docs || []).forEach(function (x, i) { fresh[x.id] = i; });
                vm.reload(true).then(function () {
                    McDocData.covers(vm.clubId).then(function (c) { if (c && c.covers) { vm.covers = c.covers; } });
                    vm.fx = { 'in': fresh };
                    $timeout(function () { vm.fx = {}; }, 1600);
                    ToastService.success(McFmt.plural(n, 'document') + ' added' + (sec ? ' to ' + sec.name : '') + '.', A.aud === 'hidden' ? 'Hidden until you choose who sees them.' : M.AUD[A.aud].long + ' can open ' + (n === 1 ? 'it' : 'them') + ' now.');
                    $timeout(function () { var el = doc.getElementById('cdo-s-' + (sec ? sec.id : 0)); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 120);
                });
            });
        });
    };
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

    /* the whole page as a drop target: a file dragged over it opens "Add documents" with it (not on Removed, not in a dialog
       that replaces a file, not for someone who can't add) */
    var dragDepth = 0;
    function hasFiles(ev) { var t = ev.dataTransfer && ev.dataTransfer.types; return !!t && Array.prototype.indexOf.call(t, 'Files') > -1; }
    function dropOk() { return vm.load === 'done' && vm.tab === 'docs' && vm.can.manage && vm.dlg !== 'replace' && vm.dlg !== 'see' && !(vm.dlg === 'add' && vm.ad && vm.ad.busy); }
    function onEnter(ev) { if (!hasFiles(ev) || !dropOk()) { return; } dragDepth++; doc.body.classList.add('cdo-over'); }
    function onOver(ev) { if (!hasFiles(ev) || !dropOk()) { return; } ev.preventDefault(); if (ev.dataTransfer) { ev.dataTransfer.dropEffect = 'copy'; } }
    function onLeave(ev) { if (!hasFiles(ev)) { return; } dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) { doc.body.classList.remove('cdo-over'); } }
    function onDrop(ev) {
        if (!hasFiles(ev)) { return; }
        dragDepth = 0; doc.body.classList.remove('cdo-over');
        if (!dropOk()) { return; }
        ev.preventDefault();
        var list = Array.prototype.slice.call((ev.dataTransfer && ev.dataTransfer.files) || []);
        $scope.$applyAsync(function () { vm.addFiles(list); });
    }
    doc.addEventListener('dragenter', onEnter);
    doc.addEventListener('dragover', onOver);
    doc.addEventListener('dragleave', onLeave);
    doc.addEventListener('drop', onDrop);

    /* ═════ Replace the file (a document, or one of the three terms) ═════ */
    vm.openReplace = function (x) { vm.rp = { x: x, terms: null, picked: null, note: '', email: false, busy: false, bad: null }; vm.dlg = 'replace'; vm.confirm = null; rpRefresh(); };
    vm.openTerms = function (kind) {
        var row = vm.termsRows.filter(function (r) { return r.kind === kind; })[0];
        if (!row) { return; }
        if (!vm.can.terms) { ToastService.warning('Admins change the terms', 'Ops staff can read them; admins and super admins replace them.'); return; }
        vm.rp = { x: null, terms: row, picked: null, note: '', email: false, busy: false, bad: null }; vm.dlg = 'replace'; vm.confirm = null; rpRefresh();
    };
    vm.rpPicked = function (list) {
        var f = list && list[0], R = vm.rp;
        if (!f) { return; }
        var ext = M.extOf(f.name);
        R.picked = { file: f, name: f.name, bytes: f.size || 0, ext: ext, cover: null };
        R.bad = M.okExt(ext) ? null : '<b>.' + esc(ext || '?') + ' files are not accepted.</b> Choose a PDF, a Word or Excel file, a picture, a video or a zip.';
        if (!R.bad) { M.makeCover(f).then(function (c) { if (R.picked && R.picked.file === f) { R.picked.cover = c; } }); }
        rpRefresh();
    };
    vm.rpClear = function () { vm.rp.picked = null; vm.rp.bad = null; rpRefresh(); };
    vm.rpEmail = function () { vm.rp.email = !vm.rp.email; rpRefresh(); };
    function rpRefresh() {
        var R = vm.rp, x = R.x, tm = R.terms, cur = tm ? tm.f : null;
        R.name = tm ? tm.title : x.title;
        R.oldName = tm ? (cur ? M.fileShown({ file_name: cur.file_name || cur.file, title: tm.title, ext: M.extOf(cur.file_name || cur.file) }) : null) : x._file;
        R.oldBytes = tm ? (cur ? cur.bytes : 0) : x.bytes;
        R.oldAt = tm ? (cur ? cur.at : null) : x.last_at;
        R.n = tm ? (+vm.people.all || 0) : x._n;
        R.oldDoc = tm ? tm.doc : x;
        var yearOn = McFmt.addMonths(vm.today, 12);
        R.rows = !R.picked ? [] : [['File', R.oldName ? esc(R.oldName) : '', esc(R.picked.name)], ['Size', R.oldName ? M.size(R.oldBytes) : '', M.size(R.picked.bytes)],
            [tm ? 'Dated' : 'Version', R.oldAt ? (tm ? McFmt.date(R.oldAt) : 'v' + (x.version || 1) + ', ' + McFmt.date(R.oldAt)) : '', tm ? 'Today, ' + McFmt.date(vm.today) : 'v' + ((x.version || 1) + 1) + ', today']]
            .concat(!tm && x.review_on && x.review_on !== yearOn ? [['Check it again on', McFmt.date(x.review_on), McFmt.date(yearOn)]] : []);
        R.effects = tm ? [['fa-user-plus', 'ok', '<b>People who join from now on</b> read and agree to this one.'],
                ['fa-bell', R.oldName ? 'ok' : 'quiet', R.oldName ? '<b>Every member sees a notice on their My Account page</b> until they have opened the new terms. Nobody has to agree again.' : 'Members who joined before are not asked to agree.'],
                ['fa-history', 'quiet', R.oldName ? 'The file it replaces is kept under Removed.' : 'It is the first on every member’s list.']]
            : [['fa-sync-alt', 'ok', x.audience === 'hidden' ? 'It stays hidden.' : '<b>Members see “New version”</b> beside it until they have opened it.'],
                ['fa-history', 'quiet', 'The file it replaces is kept as <b>v' + (x.version || 1) + '</b>, for you only.']]
                .concat(x.ack && x.audience !== 'hidden' ? [['fa-signature', 'ok', '<b>Everyone is asked to confirm again</b>, for the new version. The ' + (+x.ack.done || 0) + ' confirmations of this one are kept with it.']] : [['fa-link', 'quiet', 'Links to the document keep working.']]);
    }
    vm.rpGo = function () {
        var R = vm.rp;
        if (!R.picked || R.bad || R.busy) { return; }
        R.busy = true; R.step = 0;
        R.steps = ['Sending the file', 'Making the cover', R.oldName ? 'Swapping it in' : 'Adding it'];
        McDocData.upload(R.picked.file).then(function (u) {
            if (!u || !u.success) { R.busy = false; R.bad = '<b>The file could not be sent.</b> ' + esc((u && u.message) || '') ; return; }
            R.step = 1;
            var file = { temp_path: u.temp_path, extension: u.extension || R.picked.ext, name: R.picked.name };
            if (R.picked.cover && !R.terms) { file.cover = R.picked.cover; }
            $timeout(function () { R.step = 2; }, 400);
            var call = R.terms ? McDocData.terms(vm.clubId, R.terms.kind, { file: file })
                : McDocData.replace(vm.clubId, R.x.id, (function () { var b = { file: file, email: !!R.email }; if (String(R.note || '').trim()) { b.note = String(R.note).trim(); } return b; })());
            call.then(function (r) {
                if (!r || r.success === false) {
                    R.busy = false;
                    ToastService.handledInline();
                    R.bad = '<b>' + esc((r && r.message) || 'The file was not replaced.') + '</b> Nothing has changed.';
                    return;
                }
                R.busy = false; vm.dlg = null;
                if (R.terms) {
                    vm.reload(true).then(function () { vm.fx = { flash: 'terms:' + R.terms.kind }; $timeout(function () { vm.fx = {}; }, 1400); });
                    ToastService.success(R.terms.title + (r.replaced ? ' replaced.' : ' added.'), r.replaced ? 'Every member sees a notice on their My Account page.' : 'People joining from now on agree to this one.');
                    return;
                }
                McDocData.covers(vm.clubId).then(function (c) { if (c && c.covers) { vm.covers = c.covers; } });
                afterWrite(r, R.x, 'Replaced.', R.x.audience === 'hidden' ? 'It is still hidden.' : R.email ? McFmt.plural(+r.emailed || R.n, 'person', 'people') + ' are e-mailed, and see “New version” beside it.' : 'Members see “New version” beside it.');
            });
        });
    };

    /* ═════ Edit details ═════ */
    vm.openEdit = function (x) {
        vm.ed = { x: x, title: x.title, desc: x.description || '', sec: String(x.section_id || 0), review: x.review_on ? 'keep' : 'none', err: false, busy: false };
        vm.dlg = 'edit'; vm.confirm = null; edRefresh();
    };
    function edReview() { var E = vm.ed; return E.review === 'none' ? null : E.review === 'keep' ? E.x.review_on : McFmt.addMonths(vm.today, E.review === '6' ? 6 : 12); }
    function secName(id) { return (vm.secs.filter(function (s) { return +s.id === +id; })[0] || { name: 'Other documents' }).name; }
    function edRefresh() {
        var E = vm.ed, x = E.x, ch = [], rv = edReview();
        if (String(E.title || '').trim() && String(E.title).trim() !== x.title) { ch.push(['Title', esc(x.title), esc(String(E.title).trim())]); }
        if (String(E.desc || '').trim() !== (x.description || '')) { ch.push(['Description', esc(x.description || 'None'), esc(String(E.desc || '').trim() || 'None')]); }
        if (+E.sec !== +(x.section_id || 0)) { ch.push(['Section', esc(secName(x.section_id)), esc(secName(E.sec))]); }
        if ((rv || null) !== (x.review_on || null)) { ch.push(['Check it again on', x.review_on ? McFmt.date(x.review_on) : 'No date', rv ? McFmt.date(rv) : 'No date']); }
        E.rows = ch; E.rv = rv;
        E.rvHint = rv ? 'On ' + McFmt.dayLong(rv) + ' it appears under “Needs you”, so an old manual is never left up by accident.' : 'It is never brought back to you.';
    }
    vm.edChanged = function () { vm.ed.err = false; edRefresh(); };
    vm.edRv = function (v) { vm.ed.review = v; edRefresh(); };
    vm.edGo = function () {
        var E = vm.ed, x = E.x;
        if (!String(E.title || '').trim()) { E.err = true; return; }
        if (!E.rows.length || E.busy) { return; }
        var b = { title: String(E.title).trim(), description: String(E.desc || '').trim(), review_on: E.rv || null };
        if (+E.sec !== +(x.section_id || 0)) { b.section_id = +E.sec || 0; }
        E.busy = true;
        McDocData.edit(vm.clubId, x.id, b).then(function (r) {
            E.busy = false;
            if (!r || r.success === false) { ToastService.handledInline(); E.errMsg = (r && r.message) || 'Not saved.'; if (r && r.field === 'title') { E.err = true; } return; }
            vm.dlg = null;
            afterWrite(r, x, 'Saved.');
        });
    };

    /* ═════ Sections: new, rename, remove; quick starters ═════ */
    vm.openSec = function (s) { vm.sc = { s: s || null, name: s ? s.name : '', icon: s ? s.icon : 'fa-folder', err: null, sure: false, busy: false, n: s ? vm.docs.filter(function (x) { return +x.section_id === +s.id; }).length : 0 }; vm.dlg = 'sec'; };
    vm.scGo = function () {
        var C = vm.sc, n = String(C.name || '').trim();
        if (!n) { C.err = 'Give the section a name'; return; }
        if (vm.secs.some(function (s) { return (!C.s || +s.id !== +C.s.id) && s.name.toLowerCase() === n.toLowerCase(); })) { C.err = 'There is already a section called “' + n + '”'; return; }
        C.busy = true;
        (C.s ? McDocData.sectionSave(vm.clubId, C.s.id, { name: n, icon: C.icon }) : McDocData.sectionAdd(vm.clubId, { name: n, icon: C.icon })).then(function (r) {
            C.busy = false;
            if (!r || r.success === false) { ToastService.handledInline(); C.err = (r && r.message) || 'Not saved.'; return; }
            vm.dlg = null;
            vm.reload(true).then(function () { ToastService.success(C.s ? 'Saved.' : '“' + n + '” added.', C.s ? '' : 'It is empty until you add documents to it.'); });
        });
    };
    vm.scRemove = function () {
        var C = vm.sc;
        C.busy = true;
        McDocData.sectionRemove(vm.clubId, C.s.id).then(function (r) {
            C.busy = false;
            if (!r || r.success === false) { ToastService.error('Not removed', (r && r.message) || ''); return; }
            vm.dlg = null;
            var n = +r.moved || 0;
            vm.reload(true).then(function () { ToastService.success('Section removed.', n ? 'Its ' + McFmt.plural(n, 'document') + ' are under “Other documents”.' : ''); });
        });
    };
    vm.secQuick = function (name) {
        var ic = /safety/i.test(name) ? 'fa-shield-alt' : /Flying/.test(name) ? 'fa-map-marked-alt' : /Forms/.test(name) ? 'fa-file-signature' : 'fa-chalkboard-teacher';
        if (vm.secs.some(function (s) { return s.name === name; })) { return; }
        McDocData.sectionAdd(vm.clubId, { name: name, icon: ic }).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not added', (r && r.message) || ''); return; }
            vm.reload(true).then(function () { ToastService.success('“' + name + '” added.', 'It is empty until you add documents to it.'); });
        });
    };

    /* ═════ Arrange: drag (or the arrows) within a section, another section from the list beside each row; sections move with their
       own arrows. It saves as you go. ═════ */
    vm.toggleArr = function () {
        vm.arr = !vm.arr; vm.row = null; vm.f = 'all'; vm.q = ''; vm.confirm = null; regroup(); syncUrl();
        if (!vm.arr) { ToastService.success('The order is saved.', 'Members see it the same way.'); }
    };
    function saveOrder(secId, list, x) {
        var ids = list.map(function (y) { return +y.id; });
        McDocData.order(vm.clubId, secId, ids).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not moved', (r && r.message) || 'The order was not saved.'); vm.reload(true); return; }
            vm.reload(true).then(function () { if (x) { vm.fx = { flash: x.id }; $timeout(function () { vm.fx = {}; }, 1200); } });
        });
    }
    vm.moveTo = function (c, id, to) {
        var list = c.list.slice(), x = vm.byId[id], i = list.indexOf(x);
        if (!x || i < 0 || to < 0 || to >= list.length || to === i) { return; }
        list.splice(to, 0, list.splice(i, 1)[0]);
        c.list = list;
        saveOrder(c.id, list, x);
    };
    vm.nudge = function (c, x, dir) { vm.moveTo(c, x.id, c.list.indexOf(x) + dir); };
    vm.moveSec = function (x, v) {
        var to = +v || 0;
        if (+(x.section_id || 0) === to) { return; }
        var dest = vm.docs.filter(function (y) { return +(y.section_id || 0) === to && y !== x; }).concat([x]);
        McDocData.order(vm.clubId, to, dest.map(function (y) { return +y.id; })).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not moved', (r && r.message) || ''); vm.reload(true); return; }
            vm.reload(true).then(function () { ToastService.success('Moved to ' + secName(to) + '.'); vm.fx = { flash: x.id }; $timeout(function () { vm.fx = {}; }, 1200); });
        });
    };
    vm.secNudge = function (s, dir) {
        var list = vm.secs.slice(), i = list.indexOf(s), j = i + dir;
        if (i < 0 || j < 0 || j >= list.length) { return; }
        list.splice(j, 0, list.splice(i, 1)[0]);
        McDocData.sectionsOrder(vm.clubId, list.map(function (y) { return +y.id; })).then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not moved', (r && r.message) || ''); return; }
            vm.reload(true);
        });
    };

    /* ═════ See it as … (the member's page for a kind of person: GET see_as) ═════ */
    vm.openSee = function (as) { vm.see = { as: as || 'member', busy: true }; vm.dlg = 'see'; loadSee(); };
    vm.seeAs = function (as) { vm.see.as = as; loadSee(); };
    function loadSee() {
        var S = vm.see, as = S.as;
        S.busy = true;
        McDocData.seeAs(vm.clubId, as).then(function (r) {
            if (vm.see !== S || S.as !== as) { return; }
            S.busy = false;
            if (!r || r.success === false) { S.err = (r && r.message) || 'Their page could not be drawn.'; return; }
            S.err = '';
            var docs = r.documents || [], secs = r.sections || [];
            var row = function (d) { var e = M.extOf(d.file_name || d.document), f = M.ft(e) || ['oth', 'File', 'fa-file']; return { t: d.title, s: d.description, f: f, at: d.updated_at && !/^0000/.test(d.updated_at) ? McFmt.date(d.updated_at) : '', mark: d.mark, ack: !!d.to_acknowledge }; };
            var groups = [];
            secs.forEach(function (s) { var l = docs.filter(function (d) { return +d.section_id === +s.id; }); if (l.length) { groups.push({ name: s.name, icon: s.icon, rows: l.map(row) }); } });
            var rest = docs.filter(function (d) { return !secs.some(function (s) { return +s.id === +d.section_id; }); });
            if (rest.length) { groups.push({ name: secs.length ? 'Other documents' : '', icon: 'fa-folder', rows: rest.map(row) }); }
            S.terms = M.TERMS.filter(function (t) { return r.terms && r.terms[t[0]]; }).map(function (t) { return { t: t[1], s: t[2], f: M.FT.pdf, at: r.terms[t[0]].at ? McFmt.date(r.terms[t[0]].at) : '', mark: r.terms[t[0]].told ? 'New version' : null }; });
            S.groups = groups;
            S.total = docs.length + S.terms.length;
            S.can = docs.length;
            S.notShown = (r.not_shown || []).map(function (d) { var a = M.AUD[d.audience] || M.AUD.hidden; return { t: d.title, ic: a.ic, a: a.t.toLowerCase() }; });
        });
    }

    /* ═════ Removed ═════ */
    function loadRemoved() {
        vm.rm = vm.rm || { busy: true };
        vm.rm.busy = true;
        McDocData.removed(vm.clubId).then(function (r) {
            vm.rm.busy = false;
            if (!r || r.success === false) { vm.rm.err = (r && r.message) || 'The removed documents could not be loaded.'; return; }
            vm.rm.err = '';
            vm.rm.list = (r.removed || []).map(function (g) {
                return angular.extend(g, { kind_: g.kind, kind: g.file_kind || M.kindOf(g.ext), _typeLine: M.typeLine(g),
                    _line: g.removed ? 'Removed ' + McFmt.date(g.removed.at) + (g.removed.by ? ' · ' + (g.removed.by.name || g.removed.by) : '') : 'Removed before this page: who and when were not kept' });
            });
            vm.rm.terms = (r.terms_earlier || []).map(function (t) { var row = vm.termsRows && vm.termsRows.filter(function (x) { return x.kind === t.kind; })[0]; return angular.extend(t, { _row: row || { kind: t.kind, title: t.title } }); });
            vm.rm.canDelete = !!(r.can && r.can.delete_forever);
        });
    }
    vm.putBack = function (g) {
        McDocData.putBack(vm.clubId, g.id, g.kind_ === 'archived').then(function (r) {
            if (!r || r.success === false) { ToastService.error('Not put back', (r && r.message) || ''); return; }
            g._out = true;
            $timeout(function () {
                if (vm.fx && vm.fx.out) { vm.fx = {}; }
                loadRemoved(); vm.reload(true);
                ToastService.success('Put back' + (g.was ? ' in ' + g.was : '') + ', hidden.', 'Choose who sees it when you have checked it.');
            }, 260);
        });
    };
    vm.askForever = function (g) { vm.confirm = 'del:' + g.kind_ + ':' + g.id; };
    vm.foreverGo = function (g) {
        McDocData.forever(vm.clubId, g.id, g.kind_ === 'archived').then(function (r) {
            if (!r || r.success === false) {
                ToastService.handledInline();
                ToastService.error('Not deleted', r && r.error === 'FORBIDDEN' ? 'Only a club super admin can delete a document for good.' : r && r.error === 'NOT_REMOVED' ? 'Remove it from the shelf first.' : ((r && r.message) || ''));
                return;
            }
            vm.confirm = null; g._out = true;
            $timeout(function () { loadRemoved(); ToastService.success('Deleted for good.'); }, 260);
        });
    };
    vm.openRemovedFile = function (g) {
        if (g.kind_ === 'archived') { ToastService.warning('Put it back to open it', 'A document deleted on the classic page opens once it is back on the shelf (hidden).'); return; }
        McDocData.file(vm.clubId, g.id).then(function (r) { deliver(r, g.title, g.ext); });
    };

    /* ── dialogs and keys ── */
    vm.busy = function () { return (vm.dlg === 'add' && vm.ad && vm.ad.busy) || (vm.dlg === 'replace' && vm.rp && vm.rp.busy); };
    vm.closeDlg = function () { if (vm.busy()) { return; } vm.dlg = null; };
    function onKey(ev) {
        if (ev.key !== 'Escape' || ev.defaultPrevented || doc.querySelector('.ta-docfull')) { return; }
        $scope.$applyAsync(function () { if (vm.dlg) { vm.closeDlg(); } else if (vm.confirm) { vm.confirm = null; } else if (vm.arr) { vm.toggleArr(); } });
    }
    doc.addEventListener('keydown', onKey);
    $scope.$on('$destroy', function () {
        doc.removeEventListener('keydown', onKey);
        doc.removeEventListener('dragenter', onEnter); doc.removeEventListener('dragover', onOver); doc.removeEventListener('dragleave', onLeave); doc.removeEventListener('drop', onDrop);
        doc.body.classList.remove('cdo-over');
    });

    McRoles.load(vm.clubId);
    // the club's name for the covers and the rail (a role holder who is a plain member has no current_club_admin row)
    McClub.load().then(function () { var t = McClub.title(vm.clubId); if (t) { vm.club = String(t).trim(); } });
    vm.reload().then(function () {
        if (vm.load !== 'done') { return; }
        if (vm.tab === 'removed') { loadRemoved(); }
        if ($stateParams.document_id && vm.byId[$stateParams.document_id]) { show(+$stateParams.document_id); }
        if ($stateParams.terms) { $location.search('terms', null).replace(); vm.openTerms($stateParams.terms); }
    });
}

/* ═════════════ the member's side: the terms notice and documents to confirm, on the v2 My Account home ═════════════
   <cdo-member-notice></cdo-member-notice> — GET club_documents/v2/mine. Nothing shows until there is something to say (an
   unmigrated server answers nothing new). "Read them" / "Open it" go to My Account → Club documents. */
app.directive('cdoMemberNotice', cdoMemberNoticeDirective);
cdoMemberNoticeDirective.$inject = ['McDocData', 'McFmt', '$state'];
function cdoMemberNoticeDirective(McDocData, McFmt, $state) {
    return {
        restrict: 'E',
        scope: {},
        template:
            '<div class="hm-banner hm-banner--info" role="status" ng-repeat="n in told track by $index" data-e2e="cdo-terms-notice">' +
              '<span class="ta-ic ta-ic--group"><i class="fas fa-bell"></i></span>' +
              '<div class="hm-banner__txt"><b>The {{ n.word }} {{ n.many ? \'at \' + n.club : \'\' }} changed on {{ n.day }}.</b><span>You don’t need to agree again, but please read them.</span>' +
                '<div class="hm-banner__acts"><button type="button" class="ta-btn ta-btn--sm" ng-click="go()" no-busy-guard><i class="fas fa-eye"></i>Read them</button></div></div>' +
            '</div>' +
            '<div class="hm-banner" role="status" ng-if="acks.length" data-e2e="cdo-ack-notice">' +
              '<span class="ta-ic ta-ic--warn"><i class="fas fa-signature"></i></span>' +
              '<div class="hm-banner__txt"><b>{{ acks.length === 1 ? \'A document\' : acks.length + \' documents\' }} to acknowledge</b><span>{{ ackLine }}. The same list is under Safety → To acknowledge.</span>' +
                '<div class="hm-banner__acts"><button type="button" class="ta-btn ta-btn--sm" ng-click="go(acks[0].document_id)" no-busy-guard><i class="fas fa-check"></i>Open it</button></div></div>' +
            '</div>',
        link: function (scope) {
            scope.told = []; scope.acks = [];
            McDocData.mine().then(function (r) {
                if (!r || r.success === false || !angular.isArray(r.clubs)) { return; }
                var many = r.clubs.length > 1;
                r.clubs.forEach(function (c) {
                    (c.terms_told || []).forEach(function (t) {
                        scope.told.push({ word: String(t.title || (t.kind + ' terms')).toLowerCase(), club: String(c.title || '').trim(), many: many, day: McFmt.day(t.at) });
                    });
                    (c.to_acknowledge || []).forEach(function (a) { scope.acks.push(a); });
                });
                scope.ackLine = scope.acks.slice(0, 3).map(function (a) { return a.title + (a.due ? ' (by ' + McFmt.date(a.due) + ')' : ''); }).join(', ') + (scope.acks.length > 3 ? ' and ' + (scope.acks.length - 3) + ' more' : '');
            });
            scope.go = function (id) { $state.go('dashboard.v2.all_documents', id ? { document_id: id } : {}); };
        }
    };
}
