// DCG Player Development - eigen account / wachtwoord wijzigen
(() => {
    'use strict';
    const el = id => document.getElementById(id);
    const passwordIds = ['currentPassword', 'newPassword', 'repeatPassword'];
    let accountId = null, busy = false, blocked = true;

    function clearPasswords() {
        for (const id of passwordIds) {
            el(id).value = '';
            el(id).type = 'password';
        }
        el('showPasswords').checked = false;
    }

    function status(text, type) {
        const node = el('accountStatus');
        node.textContent = text;
        node.className = 'alert alert-' + type;
        node.hidden = false;
    }

    function message(text, type = 'danger') {
        const node = el('passwordMessage');
        node.textContent = text;
        node.className = 'mt-3 alert alert-' + type;
        node.hidden = false;
    }

    function toggleControls() {
        const disabled = busy || blocked || !accountId;
        el('passwordFields').disabled = disabled;
        el('savePassword').disabled = disabled;
        el('savePassword').textContent = busy ? 'Bezig met wijzigen…' : 'Wachtwoord wijzigen';
    }

    function blockPasswordChange(text) {
        blocked = true;
        clearPasswords();
        message(text, 'warning');
        el('passwordAfter').hidden = false;
        toggleControls();
    }

    function validationError(current, next, repeated) {
        if (!current) return 'Vul je huidige wachtwoord in.';
        if ([...next].length < 12) return 'Kies een nieuw wachtwoord met minimaal 12 tekens.';
        if (new TextEncoder().encode(next).length > 72) return 'Je nieuwe wachtwoord is te lang (maximaal 72 bytes).';
        if (current === next) return 'Kies een ander wachtwoord dan je huidige wachtwoord.';
        if (next !== repeated) return 'De twee nieuwe wachtwoorden komen niet overeen.';
        return '';
    }

    async function getVerifiedUser() {
        // Verifieer de sessie bij Supabase, in plaats van alleen lokale opslag te lezen.
        const { data, error } = await supabaseClient.auth.getUser();
        if (error || !data?.user?.id || !data.user.email) return null;
        return data.user;
    }

    function errorMessage(error) {
        switch (error?.code) {
        case 'current_password_mismatch':
        case 'invalid_credentials':
            return 'Het huidige wachtwoord is onjuist.';
        case 'current_password_required':
            return 'Supabase heeft het huidige wachtwoord niet ontvangen. Vernieuw de pagina en probeer opnieuw.';
        case 'same_password':
            return 'Kies een ander wachtwoord dan je huidige wachtwoord.';
        case 'weak_password':
            return 'Het nieuwe wachtwoord voldoet niet aan de beveiligingseisen. Kies een sterker wachtwoord.';
        case 'reauthentication_needed':
        case 'reauthentication_not_valid':
            return 'Je moet opnieuw inloggen voordat je je wachtwoord kunt wijzigen. Ga naar het dashboard en log uit en opnieuw in.';
        case 'over_request_rate_limit':
            return 'Te veel pogingen. Wacht even voordat je opnieuw probeert.';
        default:
            return '';
        }
    }

    async function savePassword(event) {
        event.preventDefault();
        if (busy || blocked || !accountId) return;

        let current = el('currentPassword').value;
        let next = el('newPassword').value;
        let repeated = el('repeatPassword').value;
        const validation = validationError(current, next, repeated);
        if (validation) {
            message(validation, 'warning');
            return;
        }

        busy = true;
        toggleControls();
        message('Je account en wachtwoord worden gecontroleerd…', 'info');
        let requestSent = false;
        try {
            const verified = await getVerifiedUser();
            if (!verified || verified.id !== accountId) {
                blockPasswordChange('Je sessie is verlopen of je account is gewijzigd. Log opnieuw in.');
                return;
            }

            // De Auth-server moet "Require current password" ingeschakeld hebben.
            // Alleen het wachtwoord van de aangemelde gebruiker wordt gewijzigd.
            requestSent = true;
            const { data, error } = await supabaseClient.auth.updateUser({
                password: next,
                current_password: current
            });
            if (error) {
                const known = errorMessage(error);
                clearPasswords();
                if (known) {
                    message(known, 'warning');
                } else if (['session_expired','session_not_found','bad_jwt','refresh_token_not_found','user_not_found','no_authorization'].includes(error.code)) {
                    blockPasswordChange('Je sessie is verlopen. Log opnieuw in voordat je verdergaat.');
                } else {
                    blockPasswordChange('De wijziging kon niet worden bevestigd. Controleer door opnieuw in te loggen welk wachtwoord werkt. Probeer niet automatisch opnieuw.');
                }
                return;
            }

            if (data?.user?.id !== accountId) {
                blockPasswordChange('De wijziging kon niet worden bevestigd. Log opnieuw in om je account te controleren.');
                return;
            }

            blocked = true;
            clearPasswords();
            message('Je wachtwoord is gewijzigd. Ga terug naar het dashboard, log uit en log in met je nieuwe wachtwoord.', 'success');
            el('passwordAfter').hidden = false;
        } catch {
            if (requestSent) {
                blockPasswordChange('De wijziging kon niet worden bevestigd. Controleer door opnieuw in te loggen welk wachtwoord werkt.');
            } else {
                clearPasswords();
                message('Je account kon niet worden gecontroleerd. Probeer later opnieuw.');
            }
        } finally {
            // Bewaar geen wachtwoord in opslag of logbestanden.
            current = next = repeated = '';
            busy = false;
            toggleControls();
        }
    }

    document.addEventListener('DOMContentLoaded', async () => {
        toggleControls();
        el('passwordForm').addEventListener('submit', savePassword);
        el('showPasswords').addEventListener('change', () => {
            const type = el('showPasswords').checked ? 'text' : 'password';
            for (const id of passwordIds) el(id).type = type;
        });
        try {
            if (!await requireAuth()) {
                status('Log in om je eigen wachtwoord te wijzigen.', 'warning');
                return;
            }
            const user = await getVerifiedUser();
            if (!user) {
                status('Je account kon niet worden geverifieerd. Log opnieuw in.', 'warning');
                return;
            }

            accountId = user.id;
            el('accountEmail').textContent = user.email;
            el('accountDetails').hidden = false;
            el('passwordPanel').hidden = false;
            el('accountStatus').hidden = true;
            blocked = false;
            toggleControls();

            // Bij uitloggen of een accountwissel worden de velden geblokkeerd.
            supabaseClient.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_OUT' || (session?.user?.id && session.user.id !== accountId)) {
                    blocked = true;
                    accountId = null;
                    clearPasswords();
                    el('accountEmail').textContent = '';
                    el('accountDetails').hidden = true;
                    el('passwordPanel').hidden = true;
                    status('Je sessie is beëindigd of je account is gewijzigd. Open deze pagina opnieuw.', 'warning');
                    toggleControls();
                }
            });
        } catch {
            status('De accountinstellingen konden niet worden geladen. Vernieuw de pagina.', 'danger');
        }
    });
})();
