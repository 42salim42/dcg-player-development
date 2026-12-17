// DCG Player Development - bulkimport speelsters
(() => {
    'use strict';
    const el = id => document.getElementById(id);
    const fields = ['first_name','last_name','birth_date','position','shirt_number','preferred_foot','player_role'];
    const headers = ['Voornaam','Achternaam','Geboortedatum','Positie','Rugnummer','Voorkeursvoet','Spelersrol'];
    const choices = {
        position: ['Keeper','Verdediging','Middenveld','Aanval'],
        preferred_foot: ['Links','Rechts','Beide'],
        player_role: ['Basisspeelster','Wisselspeelster','Aanvoerder','Vice-aanvoerder']
    };
    const normalize = value => String(value ?? '').trim().replace(/\s+/gu,' ');
    const key = value => normalize(value).toLowerCase();
    const headerKey = value => key(value).replace(/\s*\*$/,'');
    const aliases = new Map(fields.flatMap((f,i)=>[[f,f],[headerKey(headers[i]),f]]));
    const maxRows = 100;
    let generation = 0, busy = false, checking = false, blocked = false, model = null;

    // CSV met UTF-8 BOM, aanhalingstekens, komma of puntkomma.
    // Onjuist afgesloten velden of afwijkende kolommen worden niet stilzwijgend overgeslagen.
    function parseWithDelimiter(input, delimiter) {
        const records = [];
        let row = [], value = '', state = 'start', line = 1, startLine = 1;
        const endField = () => { row.push(value); value=''; state='start'; };
        const endRow = () => { endField(); if(row.some(c=>c.trim()!=='')) records.push({line:startLine,cells:row}); row=[]; };
        for(let i=0;i<input.length;i++) {
            let ch = input[i];
            if(ch==='\r') { if(input[i+1]==='\n') i++; ch='\n'; }
            if(state==='quoted') {
                if(ch==='"') {
                    if(input[i+1]==='"') { value+='"'; i++; }
                    else state='closed';
                } else { value+=ch; if(ch==='\n') line++; }
            } else if(ch===delimiter) endField();
            else if(ch==='\n') { endRow(); line++; startLine=line; }
            else if(state==='closed') throw new Error('Ongeldige CSV-aanhalingstekens op rij '+line+'.');
            else if(ch==='"') {
                if(state!=='start') throw new Error('Ongeldige CSV-aanhalingstekens op rij '+line+'.');
                state='quoted';
            } else { value+=ch; state='plain'; }
        }
        if(state==='quoted') throw new Error('Niet-afgesloten aanhalingstekens op rij '+startLine+'.');
        if(row.length||value||state!=='start') endRow();
        return records;
    }
    function parseCSV(raw) {
        const input = raw.replace(/^\uFEFF/,'');
        if(input.includes('\u0000')) throw new Error('Dit is geen geldig UTF-8 CSV-bestand.');
        const candidates = [];
        for(const sep of [';',',','\t']) {
            try {
                const records = parseWithDelimiter(input,sep);
                if(!records.length) continue;
                const keys = records[0].cells.map(c=>aliases.get(headerKey(c)));
                if(keys.includes('first_name') && keys.every(Boolean) && new Set(keys).size===keys.length)
                    candidates.push({records,keys});
            } catch { /* probeer een ander scheidingsteken */ }
        }
        if(!candidates.length) throw new Error('Ongeldige CSV of kolomkoppen. Gebruik het sjabloon, met Voornaam en alleen de toegestane kolommen.');
        candidates.sort((a,b)=>b.keys.length-a.keys.length);
        const {records,keys}=candidates[0];
        if(records.length===1) throw new Error('Het bestand bevat geen speelsters.');
        if(records.length-1>maxRows) throw new Error('Maximaal 100 speelsters per bestand.');
        return records.slice(1).map(record=>{
            const rawFields=Object.fromEntries(fields.map(f=>[f,'']));
            keys.forEach((f,i)=>rawFields[f]=normalize(record.cells[i]));
            return {line:record.line,raw:rawFields,shapeError:record.cells.length!==keys.length};
        });
    }
    function today() {
        const d=new Date();
        return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
    }
    function dateValue(value) {
        if(!value) return null;
        let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value);
        let y,m,d;
        if(match) [,y,m,d]=match;
        else {
            match=/^(\d{1,2})([-/])(\d{1,2})\2(\d{4})$/.exec(value);
            if(!match) return undefined;
            [,d,,m,y]=match;
        }
        const iso=y+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');
        const date=new Date(iso+'T00:00:00Z');
        if(y==='0000'||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==iso||iso>today()) return undefined;
        return iso;
    }
    function possibleDuplicate(a,b) {
        return key(a.first_name)===key(b.first_name) && key(a.last_name)===key(b.last_name) &&
            (!a.birth_date||!b.birth_date||a.birth_date===b.birth_date);
    }
    function validate(parsed, existing) {
        const rows=parsed.map(record=>{
            const raw=record.raw, errors=[];
            const values=Object.fromEntries(fields.map(f=>[f,raw[f]||null]));
            if(record.shapeError) errors.push('Aantal velden wijkt af van de kolomkoppen.');
            if(!raw.first_name||[...raw.first_name].length>100) errors.push('Voornaam verplicht (maximaal 100 tekens).');
            if([...raw.last_name].length>100) errors.push('Achternaam maximaal 100 tekens.');
            values.birth_date=dateValue(raw.birth_date);
            if(values.birth_date===undefined) errors.push('Ongeldige geboortedatum (geen toekomstige datum).');
            if(raw.shirt_number) {
                if(!/^\d{1,2}$/.test(raw.shirt_number)||Number(raw.shirt_number)<1||Number(raw.shirt_number)>99)
                    errors.push('Rugnummer moet 1–99 zijn.');
                else values.shirt_number=Number(raw.shirt_number);
            }
            for(const [f,allowed] of Object.entries(choices)) {
                if(!raw[f]) continue;
                const canonical=allowed.find(v=>key(v)===key(raw[f]));
                if(!canonical) errors.push('Ongeldige '+headers[fields.indexOf(f)].toLowerCase()+'.');
                else values[f]=canonical;
            }
            return {...record,values,errors};
        });
        for(let i=0;i<rows.length;i++) {
            const row=rows[i];
            if(!row.values.first_name) continue;
            if(existing.some(p=>possibleDuplicate(row.values,p))) row.errors.push('Mogelijk al aanwezig in dit team (ook inactief).');
            for(let j=0;j<i;j++) {
                if(rows[j].values.first_name&&possibleDuplicate(row.values,rows[j].values)) {
                    row.errors.push('Mogelijk dubbel met rij '+rows[j].line+'.');
                    rows[j].errors.push('Mogelijk dubbel met rij '+row.line+'.');
                }
            }
        }
        return rows;
    }
    function message(text,kind='info') {
        const out=el('importMessage');
        out.className='mt-3'+(text?' alert alert-'+kind:'');
        out.textContent=text;
    }
    function sync() {
        const button=el('importPlayersButton');
        if(!button) return;
        const allowed=canAddPlayerForFilter();
        button.hidden=!allowed;
        button.disabled=!allowed||busy;
    }
    function validModel() {
        return model && model.team===el('importTeam').value && model.rows.length &&
            model.rows.every(row=>!row.errors.length);
    }
    function updateControls() {
        const allow=Boolean(validModel())&&!busy&&!checking&&!blocked;
        el('importTeam').disabled=busy||!manageablePlayerTeams().length;
        el('importFile').disabled=busy||!el('importTeam').value||!canManagePlayerTeam(el('importTeam').value);
        el('importConfirm').disabled=!allow;
        if(!allow) el('importConfirm').checked=false;
        el('importSubmit').disabled=!allow||!el('importConfirm').checked;
        el('importSubmit').textContent=busy?'Bezig met importeren…':allow?'Importeer '+model.rows.length+' speelster(s)':'Importeren';
        sync();
    }
    function resetPreview() {
        generation++;
        model=null; checking=false; blocked=false;
        el('importConfirm').checked=false;
        el('importRows').replaceChildren();
        el('importPreview').hidden=true;
        message('');
        updateControls();
    }
    async function verifyRole(team) {
        const role=await fetchPlayerTeamRole(team);
        playerTeamRoles.set(team,role);
        refreshPlayerAddAction();
        return role==='owner'||role==='head_coach';
    }
    async function existingPlayers(team) {
        const all=[];
        for(let offset=0;;offset+=500) {
            const {data,error}=await supabaseClient.from('players')
                .select('id,first_name,last_name,birth_date,active')
                .eq('team_id',team).order('id').range(offset,offset+499);
            if(error) throw error;
            all.push(...data);
            if(data.length<500) return all;
        }
    }
    function renderPreview() {
        const tbody=el('importRows');
        tbody.replaceChildren();
        for(const row of model.rows) {
            const tr=document.createElement('tr');
            const cell=(value,cls='')=>{
                const td=document.createElement('td');
                td.className=cls;
                td.textContent=value==null||value===''?'–':String(value);
                tr.append(td);
            };
            cell(row.line);
            for(const f of fields) cell(row.values[f]??row.raw[f]);
            cell(row.errors.length?row.errors.join(' '):'Geldig',row.errors.length?'text-danger text-break':'text-success');
            if(row.errors.length) tr.className='table-danger';
            tbody.append(tr);
        }
        el('importPreview').hidden=false;
        const errors=model.rows.filter(row=>row.errors.length).length;
        message(model.rows.length+' speelster(s) in het bestand. '+(errors
            ? errors+' rij(en) met fouten. Verbeter het bestand en laad het opnieuw; er wordt niets geïmporteerd.'
            : 'Alle rijen zijn geldig. Controleer het team en bevestig de import.'),errors?'danger':'success');
        updateControls();
    }
    async function preview() {
        if(busy) return;
        resetPreview();
        const token=generation, team=el('importTeam').value, file=el('importFile').files[0];
        if(!team||!file) return;
        checking=true; updateControls(); message('Bestand en bestaande speelsters controleren…');
        try {
            if(!/\.csv$/i.test(file.name)) throw new Error('Kies een CSV UTF-8-bestand, geen Excel-werkmap.');
            if(file.size>1024*1024) throw new Error('Het CSV-bestand mag maximaal 1 MB zijn.');
            let raw;
            try { raw=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()); }
            catch { throw new Error('Sla het bestand opnieuw op als CSV UTF-8.'); }
            const parsed=parseCSV(raw);
            const allowed=await verifyRole(team);
            if(token!==generation) return;
            if(!allowed) throw new Error('Je hebt geen beheerrechten meer voor dit team.');
            const existing=await existingPlayers(team);
            if(token!==generation) return;
            model={team,parsed,rows:validate(parsed,existing)};
            checking=false;
            renderPreview();
        } catch(e) {
            if(token!==generation) return;
            checking=false;
            message(e instanceof Error?e.message:'Het bestand kon niet worden gecontroleerd. Probeer opnieuw.','danger');
        } finally { if(token===generation) updateControls(); }
    }
    async function submit() {
        if(busy||checking||blocked||!validModel()||!el('importConfirm').checked) return;
        const current=model;
        busy=true; updateControls(); message('Rechten en dubbele speelsters opnieuw controleren…');
        let requestSent=false;
        try {
            if(!await verifyRole(current.team)) {
                blocked=true;
                message('Je hebt geen beheerrechten meer voor dit team.','danger');
                return;
            }
            current.rows=validate(current.parsed,await existingPlayers(current.team));
            if(current.rows.some(r=>r.errors.length)) {
                renderPreview(); return;
            }
            message('Speelsters worden opgeslagen…');
            requestSent=true;
            const {data,error}=await supabaseClient.rpc('import_team_players',{
                p_team_id:current.team,
                p_players:current.rows.map(r=>r.values)
            });
            if(error) throw error;
            if(data!==current.rows.length) throw new Error('Onverwacht importresultaat.');
            blocked=true;
            busy=false;
            el('importConfirm').checked=false;
            model=null;
            el('importFile').value='';
            bootstrap.Modal.getOrCreateInstance(el('importPlayersModal')).hide();
            el('teamFilter').value=current.team;
            for(const id of ['searchPlayer','positionFilter','statusFilter']) el(id).value='';
            await loadPlayers();
            showMessage(data+' speelster(s) succesvol geïmporteerd.','success');
        } catch(e) {
            if(e?.code==='23505') {
                message('Een dubbele speelster is gevonden. Niets geïmporteerd. Selecteer het CSV-bestand opnieuw.','danger');
            } else if(e?.code==='42501') {
                message('Import niet toegestaan. Controleer je trainerrol.','danger');
            } else if(e?.code==='23514'||e?.code==='22023') {
                message('De database heeft het bestand afgekeurd. Controleer de invoer.','danger');
            } else {
                message(requestSent?'De import kon niet worden bevestigd. Sluit dit venster en controleer de speelsterslijst voordat je opnieuw importeert.':'De controle is mislukt. Selecteer het bestand opnieuw.','danger');
            }
            blocked=true;
        } finally { busy=false; updateControls(); }
    }
    document.addEventListener('DOMContentLoaded',()=>{
        const modal=el('importPlayersModal');
        if(!modal) return;
        modal.addEventListener('show.bs.modal',event=>{
            if(!canAddPlayerForFilter()||busy) {event.preventDefault();return;}
            const teams=manageablePlayerTeams(), selected=el('teamFilter').value;
            el('importTeam').replaceChildren(new Option('Selecteer een team',''),...teams.map(t=>new Option(t.name+' - '+(t.season||'–'),t.id)));
            el('importTeam').value=teams.some(t=>t.id===selected)?selected:teams.length===1?teams[0].id:'';
            el('importFile').value='';
            resetPreview();
        });
        modal.addEventListener('hide.bs.modal',event=>{if(busy)event.preventDefault();});
        modal.addEventListener('hidden.bs.modal',()=>{el('importFile').value='';resetPreview();});
        el('importTeam').addEventListener('change',()=>{el('importFile').value='';resetPreview();});
        el('importFile').addEventListener('change',preview);
        el('importConfirm').addEventListener('change',updateControls);
        el('importSubmit').addEventListener('click',submit);
        sync();
    });
    window.DCGPlayerImport=Object.freeze({sync});
})();
