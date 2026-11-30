/* ═════════════ ta-dlg-trap: the keyboard goes INTO a v2 dialog, stays there, and comes back (moved here 29 Nov 2026) ═════════════
   On a dialog's .ta-dlg (beside ta-esc on its scrim):

     <div class="ta-dlg-scrim" ng-if="vm.one" ta-esc="vm.oneClose()"><div class="ta-dlg" role="dialog" ta-dlg-trap> … </div></div>

   When the dialog opens the keyboard goes INTO it (Tab stays inside it, never on the page behind the scrim), and when it closes
   the focus goes back to where it was (the button that opened it). Esc is ta-esc's. The dialog itself takes the focus, not a
   button: Enter pressed twice in a price field must not confirm a new price nobody read. An open <ta-date-picker> popover (it lives
   on <body>) keeps Tab inside itself. On a touch screen the focus is not given back to a text field (that would raise the keyboard).

   Born on the rental items page as `mc-rental-dlg` (23 Nov 2026, js/v2/mc_rental), it became the dialog trap of every dialog of the
   28 Nov build (14 views in seven packages; the solo and skilltests usability steps extended it). It lives here since 29 Nov 2026
   (Fable fix) under a neutral name; `mc-rental-dlg` stays as an alias (the same code, one set of document listeners). New dialogs
   use `ta-dlg-trap`. ES5, no dependencies. */
var taDlgTrapLast = null, taDlgTrapBound = false;
function taDlgTrapInDlg(t) { return !!(t && t.closest && t.closest('.ta-dlg-scrim')); }
function taDlgTrapFocus(el) { try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
function taDlgTrapCoarse() { try { return window.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
function taDlgTrapOnFocus(ev) { var t = ev.target; if (t && t !== document.body && !taDlgTrapInDlg(t)) { taDlgTrapLast = t; } }
/* a press too: some browsers do not focus a button that is clicked */
function taDlgTrapOnDown(ev) { var t = ev.target && ev.target.closest ? ev.target.closest('button, a[href], input, [tabindex]') : null; if (t && !taDlgTrapInDlg(t)) { taDlgTrapLast = t; } }

function taDlgTrapLink(scope, element) {
    /* where the keyboard is now (the button that opened it) wins: a page's FIRST dialog is compiled only when it opens, so
       taDlgTrapLast has heard nothing yet (28 Nov 2026, solo usability: the focus fell to the page's body after the first dialog) */
    var a0 = document.activeElement, node = element[0], back = a0 && a0 !== document.body && !taDlgTrapInDlg(a0) ? a0 : taDlgTrapLast, scrim = node.parentNode;
    node.setAttribute('tabindex', '-1');
    var t = setTimeout(function () { if (!node.contains(document.activeElement)) { taDlgTrapFocus(node); } }, 0);
    function list() {
        return Array.prototype.filter.call(node.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; });
    }
    function onKey(ev) {
        if (ev.key !== 'Tab' || !document.body.contains(node)) { return; }
        /* an open date picker (<ta-date-picker>'s popover lives on <body>) keeps Tab inside itself: its own trap (28 Nov 2026,
           skilltests usability: Tab in the calendar of a dialog's date field stuck on the chosen day) */
        if (document.activeElement && document.activeElement.closest && document.activeElement.closest('.tadp-pop--open')) { return; }
        var f = list(), a = document.activeElement, inside = node.contains(a);
        if (!f.length) { ev.preventDefault(); taDlgTrapFocus(node); return; }
        if (ev.shiftKey && (!inside || a === f[0] || a === node)) { ev.preventDefault(); taDlgTrapFocus(f[f.length - 1]); }
        else if (!ev.shiftKey && (!inside || a === f[f.length - 1])) { ev.preventDefault(); taDlgTrapFocus(f[0]); }
    }
    document.addEventListener('keydown', onKey, true);
    scope.$on('$destroy', function () {
        clearTimeout(t);
        document.removeEventListener('keydown', onKey, true);
        /* back where it was (not into a text field on a touch screen: that would raise the keyboard) */
        var text = back && /^(INPUT|TEXTAREA)$/.test(back.tagName) && back.type !== 'checkbox';
        function giveBack() {
            var a = document.activeElement;
            if (a && a !== document.body && document.body.contains(a) && !taDlgTrapInDlg(a)) { return true; }      /* the page put it somewhere itself */
            if (Array.prototype.some.call(document.querySelectorAll('.ta-dlg-scrim'), function (x) { return x !== scrim; })) { return true; }   /* another dialog opened */
            if (!back || !document.body.contains(back) || back.disabled || back.offsetParent === null || (text && taDlgTrapCoarse())) { return false; }
            taDlgTrapFocus(back); return true;
        }
        setTimeout(function () { if (!giveBack()) { setTimeout(giveBack, 120); } }, 0);
    });
}

/* one factory for both names: each call returns a fresh definition object (Angular stamps its name on it); the two document
   listeners are added once, from the moment the first dialog of the app is compiled, so the first dialog knows where the
   keyboard was too */
app.directive('taDlgTrap', taDlgTrapDirective);
app.directive('mcRentalDlg', taDlgTrapDirective);   /* the old name (rental items' dialogs, 23 Nov 2026): an alias */
taDlgTrapDirective.$inject = [];
function taDlgTrapDirective() {
    if (!taDlgTrapBound) {
        document.addEventListener('focusin', taDlgTrapOnFocus, true);
        document.addEventListener('pointerdown', taDlgTrapOnDown, true);
        taDlgTrapBound = true;
    }
    return { restrict: 'A', link: taDlgTrapLink };
}
