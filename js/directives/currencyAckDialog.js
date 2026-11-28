/* <currency-ack-dialog ask="vm.x" busy="vm.y" on-go="vm.go()" on-cancel="vm.cancel()"> — "Booked outside currency" (E18,
   owner 22 Nov 2026). ONE dialog for the v2 booking panel (Bookings2Controller, vm.is_v2) and v2 Find a slot.
   `ask` = the server's CURRENCY_ACK_REQUIRED answer to POST bookings/ ({self, title, day, pilot{name}, items[], level,
   ack_text}); null = nothing shown. The pilot (ask.self) must tick "I know that … I will sort it out before I fly" before
   "Book it" does anything; staff booking for someone press "Book it anyway" (their override, no tick). on-go: the host
   sends the same booking again with currency_ack: 1 (one-shot); on-cancel: the host clears `ask`. Nothing is booked
   until then. Styles: css/currency-ack.css (.cak-*). Template: views/directives/currency_ack_dialog.html. */
app.directive('currencyAckDialog', currencyAckDialog);
function currencyAckDialog() {
    return {
        restrict: 'E',
        scope: { ask: '=', busy: '=?', onGo: '&', onCancel: '&' },
        templateUrl: 'views/directives/currency_ack_dialog.html',
        link: function (scope) {
            scope.st = { ticked: false };
            scope.$watch('ask', function () { scope.st.ticked = false; });   // a new question is never pre-ticked
            scope.go = function () {
                if (!scope.ask || scope.busy || (scope.ask.self && !scope.st.ticked)) { return; }
                scope.onGo();
            };
            scope.cancel = function () { if (scope.busy) { return; } scope.onCancel(); };
        }
    };
}
