// MaintenanceSettingsController — edit / deactivate the organisation (admin only).
app.controller('MaintenanceSettingsController', MaintenanceSettingsController);

MaintenanceSettingsController.$inject = ['$rootScope', '$scope', '$state', '$timeout', 'ToastService', 'MaintenanceOrganisationService', 'ManualFlightService'];
function MaintenanceSettingsController($rootScope, $scope, $state, $timeout, ToastService, MaintenanceOrganisationService, ManualFlightService) {
    var vm = this;

    function parentCtx() {
        var p = $scope.$parent;
        while (p && !p.vm) p = p.$parent;
        return p && p.vm ? p.vm : {};
    }
    var ctx = parentCtx();
    vm.org_id   = ctx.org_id;
    vm.is_admin = !!ctx.is_admin;

    vm.loading = true;
    vm.saving  = false;
    vm.org     = null;

    vm.save        = save;
    vm.deactivate  = deactivate;
    vm.clearFieldError = function(e) { ToastService.clearFieldError(e); };

    // The airfield the organisation works from (21 Nov 2026): clubs looking for a maintenance
    // organisation on ToAviate see the nearest ones first. Its own endpoint, saved as soon as it is chosen.
    vm.airfield        = null;     // { id, code, title, town }
    vm.airfieldReady   = false;    // the backend has the field (else it is not shown)
    vm.airfieldSearch  = '';
    vm.airfieldResults = [];
    vm.airfieldOpen    = false;
    vm.airfieldBusy    = false;
    vm.searchAirfields = searchAirfields;
    vm.pickAirfield    = pickAirfield;
    vm.clearAirfield   = clearAirfield;
    vm.closeAirfields  = function() { $timeout(function() { vm.airfieldOpen = false; }, 250); };
    var airfieldQuery  = '';

    load();

    function load() {
        if (!vm.org_id) { vm.loading = false; return; }
        vm.loading = true;
        MaintenanceOrganisationService.GetById(vm.org_id).then(function(res) {
            vm.loading = false;
            if (res && res.success !== false) {
                vm.org = res.organisation || res.data || res;
            } else {
                ToastService.error('Failed to load', res && res.message);
            }
        });
        MaintenanceOrganisationService.GetAirfield(vm.org_id).then(function(res) {
            vm.airfieldReady = !!(res && res.success !== false && res.ready);
            vm.airfield = vm.airfieldReady ? (res.airfield || null) : null;
        });
    }

    function searchAirfields() {
        var q = (vm.airfieldSearch || '').trim();
        airfieldQuery = q;
        if (q.length < 3) { vm.airfieldResults = []; return; }
        vm.airfieldSearching = true;
        // spaces → underscores (a one-letter wildcard), like the other airfield searches
        ManualFlightService.SearchAirfields(q.replace(/\s/g, '_')).then(function(data) {
            if (q !== airfieldQuery) { return; }   // a later search is on its way
            vm.airfieldSearching = false;
            vm.airfieldResults = (data && angular.isArray(data.airfields)) ? data.airfields.slice(0, 8) : [];
        });
    }

    function pickAirfield(af) {
        if (!vm.is_admin || !af || vm.airfieldBusy) return;
        vm.airfieldBusy = true;
        MaintenanceOrganisationService.SetAirfield(vm.org_id, { airfield_id: af.id }).then(function(res) {
            vm.airfieldBusy = false;
            if (res && res.success !== false) {
                vm.airfield = res.airfield || { id: af.id, code: af.code, title: af.title };
                if (vm.org) { vm.org.airfield_id = res.airfield_id; }
                vm.airfieldSearch = ''; vm.airfieldResults = []; vm.airfieldOpen = false;
                ToastService.success('Airfield saved', vm.airfield.title + ' (' + vm.airfield.code + ')', { confetti: false });
            } else {
                ToastService.error('Airfield not saved', res && res.message);
            }
        });
    }

    function clearAirfield() {
        if (!vm.is_admin || vm.airfieldBusy) return;
        vm.airfieldBusy = true;
        MaintenanceOrganisationService.SetAirfield(vm.org_id, { airfield_id: null }).then(function(res) {
            vm.airfieldBusy = false;
            if (res && res.success !== false) {
                vm.airfield = null;
                if (vm.org) { vm.org.airfield_id = null; }
                ToastService.success('Airfield removed', 'Clubs will see you by the airfields of the clubs you work for.', { confetti: false });
            } else {
                ToastService.error('Airfield not removed', res && res.message);
            }
        });
    }

    function save() {
        if (!vm.is_admin) return;
        var checks = [
            { ok: !!vm.org.title, field: 'mxs_title', label: 'Trading name' },
            { ok: !!vm.org.email, field: 'mxs_email', label: 'Email' }
        ];
        if (!ToastService.validateForm(checks)) return;

        vm.saving = true;
        // the airfield has its own endpoint (above): never written back from a stale copy here
        var body = angular.copy(vm.org);
        delete body.airfield_id;
        MaintenanceOrganisationService.Update(vm.org_id, body).then(function(res) {
            vm.saving = false;
            if (res && res.success !== false) {
                ToastService.success('Settings saved', null, { confetti: false });
                load();
            } else {
                ToastService.error('Could not save', res && res.message);
            }
        });
    }

    function deactivate() {
        if (!vm.is_admin) return;
        if (!confirm('Deactivate this maintenance organisation? This will remove its access to clubs\' fleets.')) return;
        MaintenanceOrganisationService.Deactivate(vm.org_id).then(function(res) {
            if (res && res.success !== false) {
                ToastService.success('Organisation deactivated');
                $state.go('dashboard');
            } else {
                ToastService.error('Could not deactivate', res && res.message);
            }
        });
    }
}
