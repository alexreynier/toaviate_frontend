/*
 * Lesson and course VIDEOS in v2: the hosted player and the upload in parts (owner, 23 Nov 2026, P10).
 *
 * "all uploaded videos should be converted to our own standards that will run on all browsers? then we play whatever we
 *  need to depending on the browser?" The server turns every upload into ONE format every browser plays (H.264 + AAC in
 * an MP4, index at the front), in up to two SIZES: "main" (at most 1080p) and "small" (at most 480p, for phones and slow
 * connections). So nothing here chooses by browser: it chooses by SIZE, and the viewer can change it.
 *
 * <ta-video material-id="vm.id" on-state="vm.videoState(state)"></ta-video>
 *     The one player. Asks POST course_materials/{id}/play for a ticket (the item's own access rule) and plays
 *     /api/v1/pub/v2/video/{ticket}/{main|small} in a plain <video>: the browser fetches byte ranges, so it starts at
 *     once and seeking works, and the file never sits whole in the page's memory. No download button, no
 *     picture-in-picture, no casting, no right-click menu, nothing kept in the browser's cache (the server says no-store).
 *     States, in the app's one word set (the server's CourseVideos::WORDS): loading · preparing ("Being prepared": asked
 *     again every 5 s, starts by itself) · failed ("Couldn’t be prepared") · error (with "Try again") · ready.
 *     on-state tells the page each change. While the video tables are missing on a server (before its migration) it
 *     falls back to fetching the whole file through the login, as before.
 *
 * TaVideos (factory)
 *     info()                     GET course_materials/video_info  { available, convert_available, max_bytes, types, part_bytes }
 *     upload(file, fields, tick) the upload in parts: start → parts (each retried up to three times) → finish.
 *                                tick(sentBytes, totalBytes, phase 'sending' | 'checking'). → { promise, cancel() };
 *                                the promise always resolves: the item's answer, or { success: false, message [, cancelled] }.
 *     status(id) · retry(id) · poster(id) (kept per page visit) · play(id, again) · src(ticket, name)
 *     WORDS, sizeFor(sizes), remember(name)
 *
 * SEAM for the watching record (not built: its mockup is not approved): the <video> element is made in ONE place
 * (mount()); a play ticket is one opening. "Opened / played to the end / how many times" listens there.
 */
app.factory('TaVideos', TaVideos);
TaVideos.$inject = ['$http', '$q', '$timeout', '$window', 'EnvConfig', 'ToastService'];
function TaVideos($http, $q, $timeout, $window, EnvConfig, ToastService) {
    var BASE = '/api/v1/course_materials';
    var infoP = null, infoAt = 0, posters = {};
    var PREF = 'toaviate_video_size';
    var s = {
        WORDS: { preparing: 'Being prepared', ready: 'Ready', failed: 'Couldn’t be prepared' },
        info: info, upload: upload, status: status, retry: retry, poster: poster, play: play, src: src,
        sizeFor: sizeFor, remember: remember
    };
    return s;

    function data(r) { return r && r.data; }
    function failed(r) {
        var d = r && r.data;
        return (d && typeof d === 'object' && d.success === false) ? d : { success: false, message: (d && d.message) || '' };
    }
    function get(path) { return $http.get(BASE + path).then(data, failed); }
    function post(path, body, timeout) { return $http.post(BASE + path, body || {}, timeout ? { timeout: timeout } : undefined).then(data, failed); }

    function info() {
        var now = new Date().getTime();
        if (!infoP || now - infoAt > 60000) {
            infoAt = now;
            infoP = get('/video_info').then(function (d) {
                if (!d || d.success === false) { infoP = null; return { available: false, convert_available: true, max_bytes: 524288000, types: ['mp4', 'mov', 'm4v', 'webm'], part_bytes: 0 }; }
                return d;
            });
        }
        return infoP;
    }
    function status(id) { return get('/' + (+id) + '/status'); }
    function retry(id) { return post('/' + (+id) + '/retry'); }
    /* a ticket is asked for with a POST, so the write guard would call a refusal (not ready yet, not allowed) "Not saved":
       the player says it in its own words instead */
    function play(id, again) {
        return post('/' + (+id) + '/play', again ? { again: again } : {}).then(function (d) {
            if (!d || d.success === false) { ToastService.handledInline(); }
            return d;
        });
    }
    function poster(id) {
        id = +id;
        if (!posters[id]) {
            posters[id] = get('/' + id + '/poster').then(function (d) {
                if (!d || d.success === false || !d.poster) { delete posters[id]; return null; }
                return d.poster;
            });
        }
        return posters[id];
    }
    function src(ticket, name) { return EnvConfig.getApiBaseUrl() + '/api/v1/pub/v2/video/' + ticket + '/' + (name === 'small' ? 'small' : 'main'); }

    /* which size to start with: what this viewer chose last time; else the small one on a phone or a slow / metered
       connection; else the main one */
    function sizeFor(sizes) {
        var names = (sizes || []).map(function (x) { return x.name; });
        if (names.indexOf('small') < 0) { return 'main'; }
        var pref = null;
        try { pref = $window.localStorage.getItem(PREF); } catch (e) {}
        if (pref === 'main' || pref === 'small') { return pref; }
        var c = $window.navigator && ($window.navigator.connection || $window.navigator.mozConnection || $window.navigator.webkitConnection);
        if (c && (c.saveData || /(^|-)(2g|3g)$/.test(String(c.effectiveType || '')))) { return 'small'; }
        return ($window.matchMedia && $window.matchMedia('(max-width: 768px)').matches) ? 'small' : 'main';
    }
    function remember(name) { try { $window.localStorage.setItem(PREF, name === 'small' ? 'small' : 'main'); } catch (e) {} }

    function upload(file, fields, tick) {
        var st = { cancelled: false, token: null, done: false };
        var d = $q.defer();
        var say = tick || angular.noop;
        function end(r) { if (!st.done) { st.done = true; d.resolve(r); } }
        function lost() { ToastService.handledInline(); end({ success: false, message: 'The upload was interrupted. Check the connection and try again.' }); }

        info().then(function (inf) {
            if (st.cancelled) { return; }
            if (!inf.available) {              // before this server's migration: one request, as before
                var one = new FormData();
                one.append('file', file);
                angular.forEach(fields || {}, function (v, k) { one.append(k, v); });
                say(0, file.size, 'sending');
                return $http.post(BASE, one, { headers: { 'Content-Type': undefined }, transformRequest: angular.identity, timeout: 600000 }).then(data, failed).then(end);
            }
            post('/video_upload', angular.extend({}, fields, { file_name: file.name, file_size: file.size })).then(function (start) {
                if (st.cancelled) { if (start && start.upload) { $http['delete'](BASE + '/video_upload/' + start.upload); } return; }
                if (!start || start.success === false || !start.upload) { ToastService.handledInline(); return end(start && start.success === false ? start : { success: false, message: '' }); }
                st.token = start.upload;
                var part = Math.max(65536, +start.part_bytes || 1048576), index = 0, sent = 0, tries = 0;
                say(0, file.size, 'sending');
                (function next() {
                    if (st.cancelled) { return; }
                    if (sent >= file.size) {
                        say(file.size, file.size, 'checking');
                        return post('/video_upload/' + st.token + '/finish', {}, 600000).then(function (r) { if (!r || r.success === false) { ToastService.handledInline(); } end(r); });
                    }
                    var fd = new FormData();
                    fd.append('index', index);
                    fd.append('part', file.slice(sent, sent + part), 'part');
                    $http.post(BASE + '/video_upload/' + st.token, fd, { headers: { 'Content-Type': undefined }, transformRequest: angular.identity, timeout: 180000 }).then(function (res) {
                        var r = res.data;
                        if (st.cancelled) { return; }
                        if (r && r.success) { tries = 0; index = +r.next; sent = +r.received; say(sent, file.size, 'sending'); return next(); }
                        ToastService.handledInline();
                        if (r && r.error === 'UPLOAD_OUT_OF_ORDER' && r.next != null && ++tries <= 3) { index = +r.next; sent = +r.received; return next(); }
                        end(r && r.success === false ? r : { success: false, message: '' });
                    }, function () {
                        ToastService.handledInline();
                        if (st.cancelled) { return; }
                        if (++tries <= 3) { $timeout(next, 1500 * tries); } else { $http['delete'](BASE + '/video_upload/' + st.token); lost(); }
                    });
                })();
            });
        });
        return {
            promise: d.promise,
            cancel: function () {
                if (st.done) { return; }
                st.cancelled = true;
                if (st.token) { $http['delete'](BASE + '/video_upload/' + st.token); }
                end({ success: false, cancelled: true });
            }
        };
    }
}

app.directive('taVideo', taVideoDirective);
taVideoDirective.$inject = ['$timeout', '$window', 'TaVideos', 'CourseMaterialService'];
function taVideoDirective($timeout, $window, TaVideos, CourseMaterialService) {
    return {
        restrict: 'E',
        scope: { materialId: '=', onState: '&' },
        template:
            '<div class="ta-video" ng-class="{\'ta-video--upright\': tv.upright}">' +
            '<div class="ta-video__stage">' +
            '<div class="ta-video__msg" ng-if="tv.state === \'loading\'" role="status"><span class="ta-spin"></span><span>Opening the video…</span></div>' +
            '<div class="ta-video__msg" ng-if="tv.state === \'preparing\'" role="status"><span class="ta-spin"></span><b>{{ tv.WORDS.preparing }}</b><span>This video is being prepared. It starts here by itself once it is ready: you can leave this page and come back.</span></div>' +
            '<div class="ta-video__msg" ng-if="tv.state === \'failed\'"><i class="fas fa-exclamation-triangle"></i><b>{{ tv.WORDS.failed }}</b><span>{{ tv.why || \'This video can’t be played yet: the club needs to upload it again.\' }}</span></div>' +
            '<div class="ta-video__msg" ng-if="tv.state === \'error\'"><i class="fas fa-exclamation-circle"></i><b>{{ tv.error }}</b><button type="button" class="ta-btn ta-btn--sm" ng-click="tv.reload()" no-busy-guard><i class="fas fa-redo"></i>Try again</button></div>' +
            '<div class="ta-video__screen"></div>' +
            '</div>' +
            '<div class="ta-video__bar" ng-if="tv.state === \'ready\' && tv.sizes.length > 1">' +
            '<span class="ta-video__q"><i class="fas" ng-class="tv.size === \'small\' ? \'fa-mobile-alt\' : \'fa-tv\'"></i>{{ tv.size === \'small\' ? \'Smaller picture, uses less data\' : \'Full picture\' }}</span>' +
            '<button type="button" class="ta-btn ta-btn--sm" ng-click="tv.swap()" no-busy-guard>{{ tv.size === \'small\' ? \'Play the full picture\' : \'Use less data\' }}</button>' +
            '</div></div>',
        link: function (scope, element) {
            var tv = scope.tv = { state: 'loading', WORDS: TaVideos.WORDS, sizes: [], size: 'main', upright: false, error: '', why: '' };
            var video = null, ticket = null, renewed = false, pollT = null, revoke = null, gone = false, resume = null;
            var stage = element[0].querySelector('.ta-video__stage'), screen = element[0].querySelector('.ta-video__screen');

            function set(state) {
                tv.state = state;
                scope.onState({ state: state });
            }
            function shape(w, h) {
                if (+w > 0 && +h > 0) { stage.style.setProperty('--tv-ar', (+w) + ' / ' + (+h)); tv.upright = +h > +w; }
            }
            function drop() {
                if (video) {
                    try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) {}
                    if (video.parentNode) { video.parentNode.removeChild(video); }
                    video = null;
                }
                if (revoke) { revoke(); revoke = null; }
            }
            /* THE one place the <video> element is made (the seam for the watching record) */
            function mount(url, posterUri) {
                drop();
                video = $window.document.createElement('video');
                video.controls = true;
                video.preload = 'metadata';
                video.setAttribute('playsinline', '');
                video.setAttribute('controlslist', 'nodownload noremoteplayback');
                video.setAttribute('disablepictureinpicture', '');
                video.setAttribute('disableremoteplayback', '');
                video.setAttribute('x-webkit-airplay', 'deny');
                video.disablePictureInPicture = true;
                if (posterUri) { video.poster = posterUri; }
                video.addEventListener('contextmenu', function (e) { e.preventDefault(); });
                video.addEventListener('loadedmetadata', function () {
                    if (video && video.videoWidth) { scope.$applyAsync(function () { shape(video.videoWidth, video.videoHeight); }); }
                    if (video && resume) {
                        var r = resume; resume = null;
                        try { video.currentTime = r.at; } catch (e) {}
                        if (r.playing) { var p = video.play(); if (p && p['catch']) { p['catch'](angular.noop); } }
                    }
                });
                video.addEventListener('error', function () { scope.$applyAsync(broke); });
                video.src = url;
                screen.appendChild(video);
            }
            /* the player could not go on: once, ask for a fresh ticket (it may have run out) and carry on from the same
               second; a second time, say so */
            function broke() {
                if (gone || !video) { return; }
                if (ticket && !renewed) {
                    renewed = true;
                    resume = { at: video.currentTime || 0, playing: false };
                    return open(true);
                }
                drop();
                tv.error = 'This video can’t be played right now.';
                set('error');
            }
            function start(p) {
                ticket = p.ticket;
                tv.sizes = p.sizes || [];
                tv.size = TaVideos.sizeFor(tv.sizes);
                var first = tv.sizes.filter(function (x) { return x.name === tv.size; })[0] || tv.sizes[0];
                if (first) { shape(first.width, first.height); }
                tv.poster = p.poster || null;
                mount(TaVideos.src(ticket, tv.size), tv.poster);
                set('ready');
            }
            function old() {      // a server whose video tables are not there yet: the whole file through the login
                CourseMaterialService.GetVideoObjectUrl(scope.materialId).then(function (res) {
                    if (gone) { if (res && res.revoke) { res.revoke(); } return; }
                    if (!res || !res.success) { tv.error = 'This video can’t be played right now.'; return set('error'); }
                    tv.sizes = [];
                    mount(res.url, null);
                    revoke = res.revoke;
                    set('ready');
                });
            }
            function wait() {
                if (pollT) { $timeout.cancel(pollT); }
                pollT = $timeout(function () {
                    pollT = null;
                    TaVideos.status(scope.materialId).then(function (st) {
                        if (gone) { return; }
                        var v = st && st.video;
                        if (v && v.state === 'ready') { return open(false); }
                        if (v && v.state === 'failed') { tv.why = v.reason_words || ''; return set('failed'); }
                        wait();
                    });
                }, 5000);
            }
            function open(again) {
                if (!scope.materialId) { return; }
                if (!again) { set('loading'); }
                TaVideos.play(scope.materialId, again ? ticket : null).then(function (p) {
                    if (gone) { return; }
                    if (p && p.success && p.ticket) { return start(p); }
                    if (p && p.error === 'NOT_AVAILABLE') { return old(); }
                    drop();
                    var status = p && p.processing_status;
                    if (status === 'queued' || status === 'processing') { set('preparing'); return wait(); }
                    if (status === 'failed') {
                        return TaVideos.status(scope.materialId).then(function (st) { tv.why = (st && st.video && st.video.reason_words) || ''; set('failed'); });
                    }
                    tv.error = (p && +p.code === 403) ? 'You can’t watch this video.' : 'This video can’t be played right now.';
                    set('error');
                });
            }
            tv.reload = function () { renewed = false; resume = null; open(false); };
            tv.swap = function () {
                if (!video || !ticket) { return; }
                var to = tv.size === 'small' ? 'main' : 'small';
                resume = { at: video.currentTime || 0, playing: !video.paused && !video.ended };
                tv.size = to;
                TaVideos.remember(to);
                mount(TaVideos.src(ticket, to), tv.poster);
            };

            var off = scope.$watch('materialId', function (id, was) { if (id && (id !== was || tv.state === 'loading')) { renewed = false; resume = null; open(false); } });
            scope.$on('$destroy', function () {
                gone = true; off();
                if (pollT) { $timeout.cancel(pollT); }
                drop();
            });
        }
    };
}
