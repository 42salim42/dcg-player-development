// DCG Player Development - eigen profielnaam wijzigen
(() => {
    'use strict';
    const el = id => document.getElementById(id);
    let accountId = null, savedName = '', ready = false, busy = false;

    function message(text, type = 'info') {
        const out = el('profileNameMessage');
        out.textContent = text;
        out.className = 'mt-3 alert alert-' + type;
        out.hidden = false;
    }

    function normalizedName() { return el('profileName').value.trim(); }
    function validName(name) { return name.length >= 1 && name.length <= 100 && !/[\u0000-\u001f\u007f]/.test(name); }

    function controls() {
        const disabled = !ready || !accountId || busy;
        el('profileNameFields').disabled = disabled;
        el('saveProfileName').disabled = disabled || !validName(normalizedName()) || normalizedName() === savedName;
        el('saveProfileName').textContent = busy ? 'Bezig met opslaan…' : 'Naam opslaan';
    }

    function invalidate() {
        ready = false;
        accountId = null;
        savedName = '';
        el('profileName').value = '';
        controls();
        message('Je sessie is beëindigd of gewijzigd. Log opnieuw in.', 'warning');
    }

    async function verifiedUser() {
        const { data, error } = await supabaseClient.auth.getUser();
        if (error || !data?.user?.id) return null;
        return data.user;
    }

    async function saveName(event) {
        event.preventDefault();
        if (!ready || !accountId || busy) return;
        const name = normalizedName();
        if (!validName(name)) {
            message('Vul een geldige naam in van maximaal 100 tekens.', 'warning');
            return;
        }
        if (name === savedName) return;
        const expectedId = accountId;
        busy = true;
        controls();
        message('Je naam wordt opgeslagen…');
        try {
            const user = await verifiedUser();
            if (!user || user.id !== expectedId || accountId !== expectedId) {
                invalidate();
                return;
            }
            // Wijzig uitsluitend full_name, op het eigen profiel. RLS controleert de identiteit server-side.
            const { data, error } = await supabaseClient.from('profiles')
                .update({ full_name: name }).eq('id', expectedId)
                .select('id,full_name').maybeSingle();
            if (accountId !== expectedId) return;
            if (error || !data || data.id !== expectedId || data.full_name !== name) {
                message('Opslaan kon niet worden bevestigd. Vernieuw de pagina om de actuele naam te controleren.', 'danger');
                return;
            }
            savedName = data.full_name;
            el('profileName').value = savedName;
            message('Je naam is opgeslagen.', 'success');
        } catch {
            if (accountId === expectedId) message('Opslaan kon niet worden bevestigd. Vernieuw de pagina om de actuele naam te controleren.', 'danger');
        } finally {
            busy = false;
            controls();
        }
    }

    document.addEventListener('DOMContentLoaded', async () => {
        controls();
        el('profileNameForm').addEventListener('submit', saveName);
        el('profileName').addEventListener('input', controls);
        try {
            const user = await verifiedUser();
            if (!user) { invalidate(); return; }
            accountId = user.id;
            const expectedId = accountId;
            supabaseClient.auth.onAuthStateChange((event, session) => {
                if (event === 'SIGNED_OUT' || (session?.user?.id && session.user.id !== accountId)) invalidate();
            });
            const { data, error } = await supabaseClient.from('profiles')
                .select('id,full_name').eq('id', expectedId).maybeSingle();
            if (accountId !== expectedId) return;
            if (error || !data || data.id !== expectedId || typeof data.full_name !== 'string') {
                message('Je profiel kon niet worden geladen. Neem zo nodig contact op met de beheerder.', 'warning');
                return;
            }
            savedName = data.full_name;
            el('profileName').value = savedName;
            ready = true;
            el('profileNameMessage').hidden = true;
        } catch {
            if (accountId) message('Je profiel kon niet worden geladen. Vernieuw de pagina.', 'danger');
        } finally {
            controls();
        }
    });
})();
