// DCG Player Development - herstelmail aanvragen en een nieuw wachtwoord instellen
(() => {
    'use strict';
    const recoveryURL = 'https://42salim42.github.io/dcg-player-development/wachtwoord-herstellen.html';
    const isRestorePage = location.pathname.endsWith('/wachtwoord-herstellen.html');
    const el = id => document.getElementById(id);
    let tokenHash = null, safeURL = true, client = null, verifiedId = null, busy = false;

    // Een token uit een URL-fragment gaat niet mee in HTTP-verzoeken.
    // Verwijder het direct uit de adresbalk en bewaar het uitsluitend tijdelijk in geheugen.
    if (isRestorePage) {
        try {
            const fragment = new URLSearchParams(location.hash.slice(1));
            const candidate = fragment.get('token_hash');
            if (candidate && candidate.length <= 512 && /^[A-Za-z0-9_-]+$/.test(candidate)
                && fragment.getAll('token_hash').length === 1) tokenHash = candidate;
            if (location.hash || location.search) history.replaceState(null, '', location.pathname);
        } catch {
            tokenHash = null;
            safeURL = false;
        }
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
                storageKey:'dcg-recovery-session'
            }
        });
    }

    function requestControls(disabled) {
        el('recoveryRequestFields').disabled=disabled;
        el('sendRecovery').disabled=disabled;
    }

    function initRequest() {
        requestControls(false);
        el('recoveryRequestMessage').hidden=true;
        el('recoveryRequestForm').addEventListener('submit',async event=>{
            event.preventDefault();
            if(busy) return;
            const email=el('recoveryEmail').value.trim();
            if(!email||!el('recoveryEmail').checkValidity()) return;
            busy=true;
            requestControls(true);
            el('sendRecovery').textContent='Bezig met aanvragen…';
            try {
                await client.auth.resetPasswordForEmail(email,{redirectTo:recoveryURL});
                // Geen onderscheid tussen bestaande en onbekende accounts in de melding.
            } catch {
                // Evenmin accountinformatie lekken bij een onzekere uitkomst.
            } finally {
                msg('recoveryRequestMessage','Als het e-mailadres geregistreerd is en de mail kan worden bezorgd, ontvang je een herstelmail. Controleer ook je spammap. Ontvang je niets, probeer later opnieuw of neem contact op met de beheerder.','info');
                el('recoveryEmail').value='';
                el('sendRecovery').textContent='Herstelmail versturen';
                busy=false;
                requestControls(false);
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
        if(!safeURL||!tokenHash) {
            msg('restoreMessage','Geen geldige herstelkoppeling. Vraag een nieuwe herstelmail aan.','warning');
            return;
        }
        msg('restoreMessage','Klik hieronder om de eenmalige herstelkoppeling te controleren.');
        el('verifyRecovery').hidden=false;
        el('verifyRecovery').disabled=false;
        el('verifyRecovery').addEventListener('click',async ()=>{
            if(busy||!tokenHash) return;
            busy=true;
            el('verifyRecovery').disabled=true;
            let token=tokenHash;
            tokenHash=null;
            msg('restoreMessage','Koppeling wordt gecontroleerd…');
            try {
                const {data,error}=await client.auth.verifyOtp({token_hash:token,type:'recovery'});
                if(error||!data?.session||!data?.user?.id||!data.user.email
                    ||data.session.user?.id!==data.user.id) throw new Error('Herstel niet bevestigd.');
                // Alleen de gebruiker uit deze expliciete herstelverificatie wordt geaccepteerd.
                const {data:checked,error:userError}=await client.auth.getUser();
                if(userError||checked?.user?.id!==data.user.id||!checked.user.email) throw new Error('Sessie niet bevestigd.');
                verifiedId=data.user.id;
                el('restoreEmail').textContent=checked.user.email;
                el('restorePanel').hidden=false;
                msg('restoreMessage','De herstelkoppeling is geldig. Stel je nieuwe wachtwoord in.','success');
            } catch {
                await endSession(false);
                msg('restoreMessage','Deze herstelkoppeling is ongeldig, verlopen of al gebruikt. Vraag een nieuwe mail aan.','danger');
            } finally {
                token='';
                el('verifyRecovery').hidden=true;
                busy=false;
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
                    msg('restoreMessage','De herstelsessie is niet meer geldig. Vraag een nieuwe herstelmail aan.','warning');
                    return;
                }
                sent=true;
                // Geen huidig wachtwoord: de server valideert de speciale herstelsessie.
                const {data,error}=await client.auth.updateUser({password});
                if(error) {
                    clearFields();
                    if(error.code==='weak_password'||error.code==='same_password') {
                        msg('restoreMessage',error.code==='same_password'?'Kies een ander wachtwoord dan je vorige wachtwoord.':'Het wachtwoord voldoet niet aan de beveiligingseisen. Kies een sterker wachtwoord.','warning');
                        return;
                    }
                    if(error.code==='over_request_rate_limit') {
                        msg('restoreMessage','Te veel pogingen. Wacht even voordat je opnieuw probeert.','warning');
                        return;
                    }
                    await endSession(false);
                    msg('restoreMessage','De wijziging kon niet worden bevestigd. Probeer in te loggen met je nieuwe wachtwoord. Vraag zo nodig een nieuwe herstelmail aan.','warning');
                    return;
                }
                if(data?.user?.id!==verifiedId) throw new Error('Onverwacht resultaat.');
                const allSignedOut=await endSession(true);
                if(allSignedOut) {
                    msg('restoreMessage','Je wachtwoord is gewijzigd. Je kunt nu opnieuw inloggen met je nieuwe wachtwoord.','success');
                } else {
                    msg('restoreMessage','Je wachtwoord is gewijzigd, maar het beëindigen van alle sessies kon niet worden bevestigd. Log opnieuw in met je nieuwe wachtwoord.','warning');
                }
                el('requestAgain').hidden=true;
            } catch {
                await endSession(false);
                msg('restoreMessage',sent?'De wijziging kon niet worden bevestigd. Controleer welk wachtwoord werkt door opnieuw in te loggen.':'De sessiecontrole is mislukt. Vraag een nieuwe herstelmail aan.','warning');
            } finally {
                password=repeated='';
                busy=false;
                restoreControls();
            }
        });
    }

    document.addEventListener('DOMContentLoaded',()=>{
        const restore=Boolean(el('restoreForm'));
        try {
            client=isolatedClient();
            if(restore) initRestore();
            else if(el('recoveryRequestForm')) initRequest();
        } catch {
            tokenHash=null;
            msg(restore?'restoreMessage':'recoveryRequestMessage','Verbinding met Supabase is niet gelukt. Vernieuw de pagina of neem contact op met de beheerder.','danger');
        }
    });
})();
