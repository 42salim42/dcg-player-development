// DCG Player Development - uitnodiging bevestigen en eerste wachtwoord instellen
(() => {
    'use strict';
    const isRestorePage = location.pathname.endsWith('/account-activeren.html');
    const el = id => document.getElementById(id);
    let safeURL = true, client = null, verifiedId = null, busy = false;

    // Oude herstelkoppelingen worden niet gebruikt. Geen tokens of e-mailadressen in de URL.
    if (isRestorePage) {
        try {
            if (location.hash || location.search) history.replaceState(null, '', location.pathname);
        } catch { safeURL = false; }
    }

    function msg(id,text,type='info') {
        const node=el(id);
        node.textContent=text;
        node.className='alert alert-'+type;
        node.hidden=false;
    }

    function isolatedClient() {
        // Gebruik de bestaande projectconfiguratie, maar geen normale inlogsessie.
        if (typeof SUPABASE_URL !== 'string' || typeof SUPABASE_KEY !== 'string'
            || typeof window.supabase?.createClient !== 'function') throw new Error('Configuratie ontbreekt.');
        return window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{
            auth:{
                persistSession:false,
                autoRefreshToken:false,
                detectSessionInUrl:false,
                flowType:'implicit',
                storageKey:'dcg-invite-session'
            }
        });
    }

    function clearFields() {
        for(const id of ['restorePassword','restoreRepeat']) {
            el(id).value='';
            el(id).type='password';
        }
        el('restoreShow').checked=false;
    }

    function restoreControls() {
        const disabled=busy||!verifiedId;
        el('restoreFields').disabled=disabled;
        el('restoreSubmit').disabled=disabled;
        el('restoreSubmit').textContent=busy?'Bezig met opslaan…':'Wachtwoord opslaan';
    }

    async function endSession(global=false) {
        verifiedId=null;
        clearFields();
        el('restoreEmail').textContent='';
        el('restorePanel').hidden=true;
        restoreControls();
        try {
            const {error}=await client.auth.signOut({scope:global?'global':'local'});
            if(!error) return true;
        } catch { /* probeer lokale sessie te beëindigen */ }
        if(global) {
            try { await client.auth.signOut({scope:'local'}); } catch { /* sessie blijft alleen in geheugen */ }
        }
        return false;
    }

    function initRestore() {
        restoreControls();
        if(!safeURL) {
            msg('restoreMessage','Open deze activatiepagina opnieuw via de inlogpagina.','warning');
            return;
        }
        msg('restoreMessage','Vul het e-mailadres van je account en de code uit de uitnodigingsmail in.');
        const form=el('verifyRecoveryForm');
        const fields=el('verifyRecoveryFields');
        const button=el('verifyRecovery');
        fields.disabled=false;
        button.disabled=false;
        form.addEventListener('submit',async event=>{
            event.preventDefault();
            if(busy||verifiedId||form.hidden) return;
            const email=el('verifyEmail').value.trim();
            let token=el('verifyCode').value.trim();
            if(!email||!el('verifyEmail').checkValidity()||!/^\d{6,10}$/.test(token)) {
                msg('restoreMessage','Vul een geldig e-mailadres en de volledige uitnodigingscode in.','warning');
                return;
            }
            busy=true;
            fields.disabled=true;
            button.disabled=true;
            el('verifyCode').value='';
            msg('restoreMessage','Uitnodigingscode wordt gecontroleerd…');
            try {
                const {data,error}=await client.auth.verifyOtp({email,token,type:'invite'});
                if(error||!data?.session||!data?.user?.id||!data.user.email
                    ||data.session.user?.id!==data.user.id) throw new Error('Uitnodiging niet bevestigd.');
                const {data:checked,error:userError}=await client.auth.getUser();
                if(userError||checked?.user?.id!==data.user.id||!checked.user.email
                    ||checked.user.email.toLowerCase()!==email.toLowerCase()) throw new Error('Sessie niet bevestigd.');
                verifiedId=data.user.id;
                el('restoreEmail').textContent=checked.user.email;
                el('verifyEmail').value='';
                form.hidden=true;
                el('restorePanel').hidden=false;
                msg('restoreMessage','De uitnodigingscode is geldig. Kies je eigen wachtwoord.','success');
            } catch {
                await endSession(false);
                msg('restoreMessage','Deze uitnodigingscode is ongeldig, verlopen of al gebruikt. Controleer je gegevens of neem contact op met de beheerder.','danger');
            } finally {
                token='';
                busy=false;
                fields.disabled=Boolean(verifiedId);
                button.disabled=Boolean(verifiedId);
                restoreControls();
            }
        });

        el('restoreShow').addEventListener('change',()=>{
            const type=el('restoreShow').checked?'text':'password';
            el('restorePassword').type=type;
            el('restoreRepeat').type=type;
        });

        el('restoreForm').addEventListener('submit',async event=>{
            event.preventDefault();
            if(busy||!verifiedId) return;
            let password=el('restorePassword').value;
            let repeated=el('restoreRepeat').value;
            if([...password].length<12) {
                msg('restoreMessage','Kies een nieuw wachtwoord met minimaal 12 tekens.','warning');
                return;
            }
            if(new TextEncoder().encode(password).length>72) {
                msg('restoreMessage','Je nieuwe wachtwoord is te lang (maximaal 72 bytes).','warning');
                return;
            }
            if(password!==repeated) {
                msg('restoreMessage','De twee wachtwoorden komen niet overeen.','warning');
                return;
            }

            busy=true;
            restoreControls();
            msg('restoreMessage','Wachtwoord wordt opgeslagen…');
            let sent=false;
            try {
                const {data:userData,error:userError}=await client.auth.getUser();
                if(userError||userData?.user?.id!==verifiedId) {
                    await endSession(false);
                    msg('restoreMessage','De activatiesessie is niet meer geldig. Gebruik Wachtwoord vergeten als je e-mailadres al is bevestigd, of neem contact op met de beheerder.','warning');
                    return;
                }
                sent=true;
                // Geen huidig wachtwoord: de server bepaalt of een eerste wachtwoord mag worden ingesteld.
                const {data,error}=await client.auth.updateUser({password});
                if(error) {
                    clearFields();
                    if(error.code==='weak_password'||error.code==='same_password') {
                        msg('restoreMessage',error.code==='same_password'?'Kies een ander wachtwoord dan je vorige wachtwoord.':'Het wachtwoord voldoet niet aan de beveiligingseisen. Kies een sterker wachtwoord.','warning');
                        return;
                    }
                    if(['current_password_required','invalid_credentials','reauthentication_needed','reauthentication_not_valid'].includes(error.code)) {
                        await endSession(false);
                        msg('restoreMessage','Je account is bevestigd, maar Supabase vraagt een extra wachtwoordcontrole. Gebruik Wachtwoord vergeten om je wachtwoord in te stellen.','warning');
                        return;
                    }
                    if(error.code==='over_request_rate_limit') {
                        msg('restoreMessage','Te veel pogingen. Wacht even voordat je opnieuw probeert.','warning');
                        return;
                    }
                    await endSession(false);
                    msg('restoreMessage','Het instellen van je wachtwoord kon niet worden bevestigd. Probeer in te loggen met je gekozen wachtwoord. Gebruik zo nodig Wachtwoord vergeten.','warning');
                    return;
                }
                if(data?.user?.id!==verifiedId) throw new Error('Onverwacht resultaat.');
                const allSignedOut=await endSession(true);
                if(allSignedOut) {
                    msg('restoreMessage','Je wachtwoord is ingesteld. Je kunt nu inloggen. De teambeheerder bepaalt tot welke teams je toegang krijgt.','success');
                } else {
                    msg('restoreMessage','Je wachtwoord is ingesteld, maar het beëindigen van alle sessies kon niet worden bevestigd. Log opnieuw in met je nieuwe wachtwoord.','warning');
                }
                el('requestAgain').hidden=true;
            } catch {
                await endSession(false);
                msg('restoreMessage',sent?'De wijziging kon niet worden bevestigd. Controleer welk wachtwoord werkt door opnieuw in te loggen.':'De sessiecontrole is mislukt. Gebruik Wachtwoord vergeten of neem contact op met de beheerder.','warning');
            } finally {
                password=repeated='';
                busy=false;
                restoreControls();
            }
        });
    }

    document.addEventListener('DOMContentLoaded',()=>{
        try {
            client=isolatedClient();
            if(isRestorePage && el('restoreForm')) initRestore();
        } catch {
            msg('restoreMessage','Verbinding met Supabase is niet gelukt. Vernieuw de pagina of neem contact op met de beheerder.','danger');
        }
    });
})();
