'use strict';
const ev = id => document.getElementById(id);
let evaluationTeams = [], evaluationCriteria = [], evaluationDraft = new Map(), evaluationLoadVersion = 0;
const evaluationRoles = {owner:'Teameigenaar',head_coach:'Hoofdtrainer',assistant_coach:'Assistent-trainer'};
const evaluationTeamRoles = new Map();
const canCreateEvaluation = role => Object.prototype.hasOwnProperty.call(evaluationRoles,role);
async function getEvaluationRole(teamId){
    const {data,error}=await supabaseClient.rpc('get_my_team_role',{p_team_id:teamId});
    if(error)throw error;
    return canCreateEvaluation(data)?data:null;
}
async function loadEvaluationTeams(){
    const all=[];
    for(let start=0;;start+=500){
        const {data,error}=await supabaseClient.from('teams').select('id,name,season').order('id').range(start,start+499);
        if(error)throw error;
        all.push(...data);
        if(data.length<500)break;
    }
    const available=[];
    let failed=false;
    for(const team of all){
        try {
            const role=await getEvaluationRole(team.id);
            if(role){evaluationTeamRoles.set(team.id,role);available.push(team);}
        }catch(error){failed=true;console.warn('Teamrol niet beschikbaar',error?.code);}
    }
    if(failed)showMessage('Niet alle teamrechten konden worden gecontroleerd. Vernieuw indien een team ontbreekt.','warning');
    return available.sort((a,b)=>a.name.localeCompare(b.name,'nl')||String(a.season||'').localeCompare(String(b.season||''),'nl'));
}
const evaluationLabels = ['', 'Onvoldoende', 'Verbetering nodig', 'Voldoende', 'Goed', 'Uitstekend'];
const evaluationCategories = ['Techniek','Tactiek','Gedrag','Fysiek','Mentaal','Overig'];
function evaluationNode(tag, cls, text) {
    const node = document.createElement(tag); if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text; return node;
}
function evaluationOptions(select, placeholder, items, label) {
    select.replaceChildren(new Option(placeholder, ''));
    for (const item of items) select.add(new Option(label(item), item.id));
}
function evaluationToday() {
    const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function evaluationProgress() {
    updateEvaluationSaveButton();
    const count = [...evaluationDraft.values()].filter(x => x.score !== null).length;
    ev('scoreCount').textContent = `${count}/${evaluationCriteria.length}`;
    ev('scoreProgress').style.width = `${evaluationCriteria.length ? count/evaluationCriteria.length*100 : 0}%`;
    document.querySelectorAll('[data-evaluation-category]').forEach(node => {
        const list = evaluationCriteria.filter(c => (c.category || 'Overig') === node.dataset.evaluationCategory);
        node.textContent = `${list.filter(c => evaluationDraft.get(c.id)?.score != null).length}/${list.length}`;
    });
}
function renderEvaluationCriteria() {
    const container = ev('criteriaContainer'); container.replaceChildren();
    if (!evaluationCriteria.length) container.textContent = 'Geen actieve criteria beschikbaar voor dit team.';
    const groups = new Map();
    for (const c of evaluationCriteria) { const key = c.category || 'Overig'; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(c); }
    const categories = [...groups.keys()].sort((a,b) => (evaluationCategories.indexOf(a)+1 || 99)-(evaluationCategories.indexOf(b)+1 || 99));
    for (const category of categories) {
        const group = evaluationNode('section','border rounded-3 p-3 mb-3');
        const header = evaluationNode('div','d-flex justify-content-between gap-2');
        header.append(evaluationNode('h4','h5 accent',category));
        const counter = evaluationNode('span','small muted'); counter.dataset.evaluationCategory = category; header.append(counter); group.append(header);
        for (const c of groups.get(category)) {
            const state = {score:null,comment:''}; evaluationDraft.set(c.id,state);
            const row = evaluationNode('div','criterion border-top pt-3 mt-3'); row.append(evaluationNode('div','fw-semibold mb-2',c.name));
            if(c.description) row.append(evaluationNode('p','small muted mb-2',c.description));
            const buttons = evaluationNode('div','d-flex gap-2'); buttons.setAttribute('role','group'); buttons.setAttribute('aria-label',c.name);
            const status = evaluationNode('div','small muted mt-2','Niet beoordeeld');
            for(let n=1;n<=5;n++) {
                const button = evaluationNode('button','btn score-button',String(n)); button.type='button'; button.setAttribute('aria-pressed','false'); button.setAttribute('aria-label',`${c.name}: ${n} ${evaluationLabels[n]}`);
                button.addEventListener('click',()=>{ state.score=state.score===n?null:n; for(const b of buttons.children)b.setAttribute('aria-pressed',String(Number(b.textContent)===state.score)); status.textContent=state.score===null?'Niet beoordeeld':evaluationLabels[state.score]; evaluationProgress(); }); buttons.append(button);
            }
            const label=evaluationNode('label','form-label small mt-2','Opmerking (optioneel)'); label.htmlFor=`comment-${c.id}`;
            const input=evaluationNode('input','form-control'); input.id=label.htmlFor; input.type='text'; input.addEventListener('input',()=>{state.comment=input.value;}); row.append(buttons,status,label,input); group.append(row);
        }
        container.append(group);
    }
    evaluationProgress();
}
function resetEvaluationFeedback(){for(const id of ['strengths','improvementPoints','futureGoal','futurePerspective','personalMessage'])ev(id).value='';}
function hasEvaluationDraft(){return [...evaluationDraft.values()].some(x=>x.score!==null||x.comment.trim())||['strengths','improvementPoints','futureGoal','futurePerspective','personalMessage'].some(id=>ev(id).value.trim());}
let evaluationSaving=false, evaluationRequest=null;
let selectedEvaluationTeam='', selectedEvaluationPlayer='';
async function loadEvaluationTeam(teamId){
    const version=++evaluationLoadVersion; selectedEvaluationTeam=teamId; selectedEvaluationPlayer=''; evaluationDraft.clear(); evaluationCriteria=[]; resetEvaluationFeedback();
    const player=ev('playerSelect'),block=ev('blockSelect'); evaluationOptions(player,'Selecteer een speelster',[],()=> ''); evaluationOptions(block,'Zonder ontwikkelblok',[],()=> ''); player.disabled=true; block.disabled=true; ev('criteriaContainer').textContent=teamId?'Gegevens laden…':'Selecteer een team.'; evaluationProgress();
    ev('evaluationTeamRole').textContent='';
    if(!evaluationTeams.some(t=>t.id===teamId)||!canCreateEvaluation(evaluationTeamRoles.get(teamId)))return;
    ev('evaluationTeamRole').textContent='Jouw rol: '+evaluationRoles[evaluationTeamRoles.get(teamId)];
    try{
        const results=await Promise.all([
            supabaseClient.from('players').select('id,first_name,last_name').eq('team_id',teamId).eq('active',true).order('first_name').order('last_name'),
            supabaseClient.from('development_blocks').select('id,name,start_date,end_date').eq('team_id',teamId).eq('active',true).order('start_date').order('name'),
            supabaseClient.from('criteria').select('id,name,category,description,sort_order').eq('team_id',teamId).eq('active',true).order('sort_order').order('name')
        ]);
        if(version!==evaluationLoadVersion)return;
        for(const result of results)if(result.error)throw result.error;
        evaluationOptions(player,'Selecteer een speelster',results[0].data,p=>[p.first_name,p.last_name].filter(Boolean).join(' '));
        evaluationOptions(block,'Zonder ontwikkelblok',results[1].data,b=>`${b.name} (${b.start_date} – ${b.end_date})`);
        player.disabled=!results[0].data.length; block.disabled=false; evaluationCriteria=results[2].data; renderEvaluationCriteria();
        const warnings=[]; if(!results[0].data.length)warnings.push('Geen actieve speelsters. Voeg eerst een speelster toe via Speelstersbeheer.'); if(!results[1].data.length)warnings.push('Geen actieve ontwikkelblokken. Evalueren zonder blok blijft mogelijk.'); if(!evaluationCriteria.length)warnings.push('Geen actieve criteria.'); if(warnings.length)showMessage(warnings.join(' '),'info');
    }catch(error){if(version!==evaluationLoadVersion)return; console.error(error); ev('criteriaContainer').textContent='Gegevens konden niet worden geladen.'; showMessage('Laden mislukt. Vernieuw de pagina.','danger');} finally {if(version===evaluationLoadVersion)updateEvaluationSaveButton();}
}
document.addEventListener('DOMContentLoaded',async()=>{
    ev('evaluationForm').addEventListener('submit',saveEvaluation);
    ev('evaluationDate').addEventListener('input',updateEvaluationSaveButton);
    ev('evaluationDate').value=evaluationToday();
    try{
        const user=await requireAuth(); if(!user)return;
        const data=await loadEvaluationTeams();
        evaluationTeams=data; const team=ev('teamSelect'); evaluationOptions(team,'Selecteer een team',data,t=>[t.name,t.season,evaluationRoles[evaluationTeamRoles.get(t.id)]].filter(Boolean).join(' · ')); ev('evaluationFields').disabled=false; team.disabled=!data.length;
        team.addEventListener('change',()=>{if(hasEvaluationDraft()&&!window.confirm('Team wijzigen? De huidige invoer wordt gewist.')){team.value=selectedEvaluationTeam;return;}clearMessage();loadEvaluationTeam(team.value);});
        ev('playerSelect').addEventListener('change',()=>{const player=ev('playerSelect');if(hasEvaluationDraft()&&!window.confirm('Speelster wijzigen? De huidige invoer wordt gewist.')){player.value=selectedEvaluationPlayer;return;}selectedEvaluationPlayer=player.value;evaluationDraft.clear();resetEvaluationFeedback();renderEvaluationCriteria();});
        const params = new URLSearchParams(location.search);
        const requested = params.get('team'), requestedPlayer = params.get('player');
        const initial = requested ? data.find(t=>t.id===requested) : (data.length===1?data[0]:null);
        if(initial){
            team.value=initial.id; await loadEvaluationTeam(initial.id);
            if(requestedPlayer){
                const player=ev('playerSelect');
                if(!player.disabled && [...player.options].some(o=>o.value===requestedPlayer)){
                    player.value=requestedPlayer; selectedEvaluationPlayer=requestedPlayer; updateEvaluationSaveButton();
                }else showMessage('De gekozen speelster is niet actief of niet beschikbaar.','warning');
            }
        }else if(requested)showMessage('Het gekozen team is niet beschikbaar.','warning');
        else if(!data.length)showMessage('Geen teams beschikbaar om een evaluatie voor te maken.','info');
    }catch(error){console.error(error);showMessage('Teams konden niet worden geladen.','danger');}
});

function updateEvaluationSaveButton(){
    ev('saveEvaluationButton').disabled = evaluationSaving || !canCreateEvaluation(evaluationTeamRoles.get(ev('teamSelect').value)) || ev('teamSelect').value!==selectedEvaluationTeam || !ev('playerSelect').value || ev('playerSelect').disabled || !ev('evaluationDate').value || ![...evaluationDraft.values()].some(x=>x.score!==null);
}
async function saveEvaluation(event){
    event.preventDefault();
    if(evaluationSaving || ev('saveEvaluationButton').disabled || !ev('evaluationForm').reportValidity())return;
    if([...evaluationDraft.values()].some(x=>x.score===null && x.comment.trim())){
        showMessage('Geef criteria met een opmerking ook een score, of wis die opmerking.','warning');return;
    }
    const teamId=ev('teamSelect').value;
    const payload={p_player_id:ev('playerSelect').value,p_block_id:ev('blockSelect').value||null,p_evaluation_date:ev('evaluationDate').value,p_strengths:ev('strengths').value,p_improvement_points:ev('improvementPoints').value,p_future_goal:ev('futureGoal').value,p_future_perspective:ev('futurePerspective').value,p_personal_message:ev('personalMessage').value,p_scores:[...evaluationDraft].filter(([,x])=>x.score!==null).map(([criterion_id,x])=>({criterion_id,score:x.score,comment:x.comment}))};
    const fingerprint=JSON.stringify({teamId,...payload});
    if(evaluationRequest && evaluationRequest.fingerprint!==fingerprint){showMessage('Een eerdere opslagpoging is nog niet bevestigd. Herstel de oorspronkelijke invoer en probeer opnieuw, of controleer eerst het dashboard.','warning');return;}
    evaluationRequest ||= {id:crypto.randomUUID(),fingerprint};
    const id=evaluationRequest.id;
    evaluationSaving=true; ev('evaluationFields').disabled=true; updateEvaluationSaveButton();clearMessage();
    ev('saveEvaluationButton').textContent='Bezig met opslaan…';
    try{
        // De rol kan sinds het openen van de pagina gewijzigd zijn.
        const role=await getEvaluationRole(teamId);
        if(!role){
            evaluationTeamRoles.delete(teamId);
            ev('evaluationTeamRole').textContent='Geen schrijfrechten meer voor dit team.';
            showMessage('Je hebt geen toegang meer om voor dit team een evaluatie op te slaan. Vernieuw de pagina.','warning');
            return;
        }
        evaluationTeamRoles.set(teamId,role);
        ev('evaluationTeamRole').textContent='Jouw rol: '+evaluationRoles[role];
        const {data,error}=await supabaseClient.rpc('save_evaluation',{p_evaluation_id:id,...payload});
        if(error || data!==id){
            // A retry after a lost response may find the original committed evaluation.
            const check=await supabaseClient.from('evaluations').select('id').eq('id',id).maybeSingle();
            if(check.error || check.data?.id!==id){
                if(!check.error && error?.code && /^[0-9A-Z]{5}$/.test(error.code) && !error.code.startsWith('08'))evaluationRequest=null;
                throw error||new Error('Opslag niet bevestigd');
            }
        }
        evaluationRequest=null; evaluationDraft.clear(); resetEvaluationFeedback();renderEvaluationCriteria();
        showMessage('Evaluatie succesvol opgeslagen.','success');
        // Pas naar de detailpagina nadat de opslag met het juiste ID bevestigd is.
        location.replace('evaluatiedetail.html?id='+encodeURIComponent(id)+'&saved=1');
    }catch(error){console.error('Evaluatie opslaan mislukt',error?.code);showMessage('Opslaan niet bevestigd. Je invoer blijft behouden. Probeer opnieuw met dezelfde invoer. Controleer bij twijfel het dashboard.','danger');}
    finally{evaluationSaving=false;ev('evaluationFields').disabled=false;ev('saveEvaluationButton').textContent='Evaluatie opslaan';updateEvaluationSaveButton();}
}
