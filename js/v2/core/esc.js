/* ═════════════ ta-esc="<what the × does>": Esc closes a v2 dialog the way its × does (22 Nov 2026) ═════════════
   The owner (22 Nov 2026, "fix please"): Esc must close the dialogs that only a × closed. Until now each v2 page wired its own
   Esc (Safety, Club documents, Accounting …); this is the ONE shared way, for those with none and for new dialogs:

     <div class="ta-dlg-scrim" ng-if="vm.one" ta-esc="vm.oneClose()" …>     the same expression as the dialog's ×

   While the element is on the page, Esc runs that expression, so a dialog that asks first before discarding typed words, or
   refuses to close while it is saving, does exactly the same on Esc. Only the TOPMOST such dialog answers (the last one opened).
   Esc still goes first to whatever is open inside the page and takes its own Esc: an open picker list (<mc-pick>, <ta-combo>:
   they stop the key), an open date picker, the full-screen document viewer (TaDocFull).
   ta-esc-over-pick: for a dialog whose picker list opens by itself (the staff "Change club", <mc-staff-club>): Esc closes the
   dialog even while that list is open, as long as nothing has been typed in it (typed words: the first Esc clears them, as in
   every picker). ES5, no dependencies; one pair of document listeners for the whole app. */
app.directive('taEsc', taEscDirective);
taEscDirective.$inject = [];
function taEscDirective() {
    var stack = [], bound = false;
    function isEsc(ev) { return ev.key === 'Escape' || ev.key === 'Esc' || ev.keyCode === 27; }
    function top() {
        for (var i = stack.length - 1; i >= 0; i--) { if (document.body.contains(stack[i].el)) { return stack[i]; } }
        return null;
    }
    // something open inside the page that answers Esc itself
    function owned() { return !!document.querySelector('.ta-combo--open, .tadp-pop.tadp-pop--open, .ta-docfull'); }
    function onKey(ev) {
        if (!isEsc(ev) || ev.defaultPrevented || owned()) { return; }
        var t = top();
        if (!t) { return; }
        ev.preventDefault();
        t.run();
    }
    // ta-esc-over-pick: before the picker sees the key (capture), an EMPTY picker field inside the topmost dialog lets Esc close it
    function onKeyCapture(ev) {
        if (!isEsc(ev) || ev.defaultPrevented) { return; }
        var t = top(), inp = ev.target;
        if (!t || !t.overPick || !inp || !t.el.contains(inp) || !inp.closest || !inp.closest('.ta-combo') || String(inp.value || '') !== '') { return; }
        if (document.querySelector('.tadp-pop.tadp-pop--open, .ta-docfull')) { return; }
        ev.preventDefault(); ev.stopPropagation();
        t.run();
    }
    return {
        restrict: 'A',
        link: function (scope, element, attrs) {
            if (!bound) { document.addEventListener('keydown', onKey); document.addEventListener('keydown', onKeyCapture, true); bound = true; }
            var me = { el: element[0], overPick: attrs.hasOwnProperty('taEscOverPick'),
                run: function () { scope.$evalAsync(function () { scope.$eval(attrs.taEsc); }); } };
            stack.push(me);
            scope.$on('$destroy', function () { var i = stack.indexOf(me); if (i > -1) { stack.splice(i, 1); } });
        }
    };
}
