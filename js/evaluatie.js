'use strict';
const ev = id => document.getElementById(id);
let evaluationTeams = [], evaluationCriteria = [], evaluationDraft = new Map(), evaluationLoadVersion = 0;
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
let selectedEvaluationTeam='', selectedEvaluationPlayer='';
async function loadEvaluationTeam(teamId){
    const version=++evaluationLoadVersion; selectedEvaluationTeam=teamId; selectedEvaluationPlayer=''; evaluationDraft.clear(); evaluationCriteria=[]; resetEvaluationFeedback();
    const player=ev('playerSelect'),block=ev('blockSelect'); evaluationOptions(player,'Selecteer een speelster',[],()=> ''); evaluationOptions(block,'Zonder ontwikkelblok',[],()=> ''); player.disabled=true; block.disabled=true; ev('criteriaContainer').textContent=teamId?'Gegevens laden…':'Selecteer een team.'; evaluationProgress();
    if(!evaluationTeams.some(t=>t.id===teamId))return;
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
    }catch(error){if(version!==evaluationLoadVersion)return; console.error(error); ev('criteriaContainer').textContent='Gegevens konden niet worden geladen.'; showMessage('Laden mislukt. Vernieuw de pagina.','danger');}
}
document.addEventListener('DOMContentLoaded',async()=>{
    ev('evaluationForm').addEventListener('submit',event=>event.preventDefault());
    ev('evaluationDate').value=evaluationToday();
    try{
        const user=await requireAuth(); if(!user)return;
        const {data,error}=await supabaseClient.from('teams').select('id,name,season').eq('trainer_id',user.id).order('name'); if(error)throw error;
        evaluationTeams=data; const team=ev('teamSelect'); evaluationOptions(team,'Selecteer een team',data,t=>`${t.name} - ${t.season}`); ev('evaluationFields').disabled=false; team.disabled=!data.length;
        team.addEventListener('change',()=>{if(hasEvaluationDraft()&&!window.confirm('Team wijzigen? De huidige invoer wordt gewist.')){team.value=selectedEvaluationTeam;return;}clearMessage();loadEvaluationTeam(team.value);});
        ev('playerSelect').addEventListener('change',()=>{const player=ev('playerSelect');if(hasEvaluationDraft()&&!window.confirm('Speelster wijzigen? De huidige invoer wordt gewist.')){player.value=selectedEvaluationPlayer;return;}selectedEvaluationPlayer=player.value;evaluationDraft.clear();resetEvaluationFeedback();renderEvaluationCriteria();});
        const requested=new URLSearchParams(location.search).get('team'); const initial=data.find(t=>t.id===requested)||(data.length===1?data[0]:null);
        if(initial){team.value=initial.id;await loadEvaluationTeam(initial.id);}else if(!data.length)showMessage('Maak eerst een team aan.','info');
    }catch(error){console.error(error);showMessage('Teams konden niet worden geladen.','danger');}
});
