'use strict';
const el=id=>document.getElementById(id);
const fields={strengths:'strengths',improvement_points:'improvementPoints',future_goal:'futureGoal',future_perspective:'futurePerspective',personal_message:'personalMessage'};
const id=new URLSearchParams(location.search).get('id');
const scores=new Map();
let original,criteria=[],dirty=false,saving=false,ready=false,blocked=false;
const roleLabels={owner:'Teameigenaar',head_coach:'Hoofdtrainer',assistant_coach:'Assistent-trainer'};
function node(tag,cls,text){const n=document.createElement(tag);n.className=cls||'';if(text!=null)n.textContent=text;return n;}
function option(select,value,label){const o=node('option','',label);o.value=value;select.append(o);}
function canManageEvaluation(role,userId,row){
    if(!userId||!row?.trainer_id||!row?.players?.team_id)return false;
    return role==='owner'||role==='head_coach'||(role==='assistant_coach'&&row.trainer_id===userId);
}
async function getTeamRole(teamId){
    if(!teamId)return null;
    const {data,error}=await supabaseClient.rpc('get_my_team_role',{p_team_id:teamId});
    if(error)throw error;
    return Object.prototype.hasOwnProperty.call(roleLabels,data)?data:null;
}
async function readEvaluation(){
    const {data,error}=await supabaseClient.from('evaluations')
        .select('id,trainer_id,version,block_id,evaluation_date,strengths,improvement_points,future_goal,future_perspective,personal_message,players(id,team_id,first_name,last_name,active,teams(name)),evaluation_scores(criterion_id,score,comment)')
        .eq('id',id).maybeSingle();
    if(error)throw error;
    if(!data)throw new Error('not found');
    return data;
}
async function getAuthorLabel(row,userId){
    const own=row.trainer_id===userId;
    if(row.trainer_id){
        try{
            const {data,error}=await supabaseClient.from('profiles').select('id,full_name').eq('id',row.trainer_id).maybeSingle();
            if(error)throw error;
            if(typeof data?.full_name==='string'&&data.full_name.trim())return data.full_name.trim()+(own?' (jij)':'');
        }catch(e){console.warn('Naam beoordelaar niet beschikbaar',e?.code);}
    }
    return own?'Jij':'Andere trainer (naam niet beschikbaar)';
}
function count(){
    const n=[...scores.values()].filter(s=>s.score!=null).length;
    el('scoreCount').textContent=n+'/'+criteria.length;
    el('scoreProgress').style.width=(criteria.length?n/criteria.length*100:0)+'%';
    syncSaveButton();
}
function syncSaveButton(){el('saveEvaluationButton').disabled=!ready||blocked||saving;}
function render(){
    const out=el('criteriaContainer');out.replaceChildren();
    const groups=new Map();
    for(const c of criteria){
        const category=c.category||'Overig';
        if(!groups.has(category))groups.set(category,[]);
        groups.get(category).push(c);
    }
    for(const [category,items] of groups){
        out.append(node('h4','h6 accent mt-4',category));
        for(const c of items){
            const row=node('div','criterion border-top py-3');
            row.append(node('div','fw-bold',c.name+(!c.active?' (inactief)':'')));
            if(c.description)row.append(node('p','small muted',c.description));
            const state=scores.get(c.id),buttons=node('div','d-flex gap-2 my-2');
            buttons.setAttribute('role','group');buttons.setAttribute('aria-label',c.name);
            const comment=node('textarea','form-control');
            comment.rows=2;comment.placeholder='Opmerking (optioneel)';
            comment.setAttribute('aria-label','Opmerking bij '+c.name);
            comment.value=state.comment||'';comment.disabled=state.score==null;
            const refresh=()=>{
                for(const b of buttons.children)b.setAttribute('aria-pressed',String(Number(b.textContent)===state.score));
                comment.disabled=state.score==null;count();
            };
            for(let n=1;n<=5;n++){
                const b=node('button','btn score-button',String(n));
                b.type='button';b.setAttribute('aria-label',c.name+': '+n+' van 5');
                b.addEventListener('click',()=>{state.score=state.score===n?null:n;dirty=true;refresh();});
                buttons.append(b);
            }
            comment.addEventListener('input',()=>{state.comment=comment.value;dirty=true;});
            row.append(buttons,comment);out.append(row);refresh();
        }
    }
    count();
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
document.addEventListener('DOMContentLoaded',async()=>{
    try{
        const user=await requireAuth();if(!user)return;
        if(!id||! /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))throw new Error('invalid id');
        el('backLink').href='evaluatiedetail.html?id='+encodeURIComponent(id);
        original=await readEvaluation();
        if(!Number.isInteger(original.version)||original.version<1)throw new Error('invalid version');
        const player=original.players;if(!player)throw new Error('no player');
        const role=await getTeamRole(player.team_id);
        if(!canManageEvaluation(role,user.id,original)){
            el('evaluationForm').hidden=true;
            showMessage('Je mag deze evaluatie niet wijzigen. Ga terug naar de detailpagina om de evaluatie te bekijken.','warning');
            return;
        }
        el('evaluationTeamRole').textContent='Jouw rol: '+roleLabels[role];
        el('evaluationAuthor').textContent='Oorspronkelijke beoordelaar: '+await getAuthorLabel(original,user.id);
        const [cr,bl]=await Promise.all([
            supabaseClient.from('criteria').select('id,name,category,description,active,sort_order').eq('team_id',player.team_id).order('sort_order').order('name'),
            supabaseClient.from('development_blocks').select('id,name,active').eq('team_id',player.team_id).order('start_date')
        ]);
        if(cr.error)throw cr.error;if(bl.error)throw bl.error;
        const existing=new Map((original.evaluation_scores||[]).map(s=>[s.criterion_id,s]));
        criteria=cr.data.filter(c=>existing.has(c.id)||(c.active&&player.active));
        if([...existing.keys()].some(k=>!criteria.some(c=>c.id===k)))throw new Error('missing criterion');
        for(const c of criteria)scores.set(c.id,{score:existing.get(c.id)?.score??null,comment:existing.get(c.id)?.comment??''});
        for(const [key,value,label] of [['teamSelect',player.team_id,player.teams?.name||'Team'],['playerSelect',player.id,[player.first_name,player.last_name].filter(Boolean).join(' ')]]) {
            el(key).replaceChildren();option(el(key),value,label);el(key).disabled=true;
        }
        el('blockSelect').replaceChildren();option(el('blockSelect'),'','Zonder ontwikkelblok');
        for(const b of bl.data.filter(b=>b.active||b.id===original.block_id))option(el('blockSelect'),b.id,b.name+(b.active?'':' (inactief)'));
        if(original.block_id&&!bl.data.some(b=>b.id===original.block_id))throw new Error('missing block');
        el('blockSelect').value=original.block_id||'';el('blockSelect').disabled=false;
        el('evaluationDate').value=original.evaluation_date;
        for(const [key,field] of Object.entries(fields))el(field).value=original[key]||'';
        render();ready=true;el('evaluationFields').disabled=false;syncSaveButton();
        el('evaluationForm').addEventListener('input',()=>{dirty=true;});
        el('evaluationForm').addEventListener('submit',save);
    }catch(e){
        el('evaluationForm').hidden=true;
        showMessage('Evaluatie kon niet worden geladen of je hebt geen toegang.','danger');
        console.error(e?.code||e?.message);
    }
});
async function verifyUpdateAccess(){
    const user=await requireAuth();if(!user)return false;
    const {data:current,error}=await supabaseClient.from('evaluations').select('id,trainer_id,version,players(team_id)').eq('id',id).maybeSingle();
    if(error)throw error;
    if(!current)return false;
    const role=await getTeamRole(current.players?.team_id);
    if(!canManageEvaluation(role,user.id,current))return false;
    if(current.version!==original.version||current.trainer_id!==original.trainer_id||current.players?.team_id!==original.players?.team_id){
        const err=new Error('Evaluatie gewijzigd');err.code='P4090';throw err;
    }
    el('evaluationTeamRole').textContent='Jouw rol: '+roleLabels[role];
    return true;
}
async function save(e){
    e.preventDefault();
    if(!ready||blocked||saving||!el('evaluationForm').reportValidity())return;
    const payload=[...scores].filter(([,s])=>s.score!=null).map(([criterion_id,s])=>({criterion_id,score:s.score,comment:s.comment.trim()||null}));
    if(!payload.length){showMessage('Beoordeel minimaal één criterium.','warning');return;}
    const args={p_evaluation_id:id,p_block_id:el('blockSelect').value||null,p_evaluation_date:el('evaluationDate').value,p_scores:payload,p_expected_version:original.version};
    for(const [key,field] of Object.entries(fields))args['p_'+key]=el(field).value;
    // Geen trainer_id in de payload: oorspronkelijke auteur blijft ongewijzigd.
    saving=true;el('evaluationFields').disabled=true;syncSaveButton();clearMessage();
    try{
        if(!await verifyUpdateAccess()){
            blocked=true;showMessage('Je hebt geen rechten meer om deze evaluatie te wijzigen. Je invoer blijft zichtbaar. Vernieuw de pagina om de rechten opnieuw te controleren.','warning');return;
        }
        const {error}=await supabaseClient.rpc('update_evaluation',args);
        if(error)throw error;
        dirty=false;blocked=true;location.replace('evaluatiedetail.html?id='+encodeURIComponent(id));
    }catch(e){
        if(e.code==='P4090'){
            blocked=true;showMessage('Deze evaluatie is ondertussen gewijzigd. Je invoer blijft zichtbaar. Open de detailpagina in een nieuw tabblad om de actuele gegevens te bekijken.','warning');
        }else if(e.code==='42501'){
            blocked=true;showMessage('Je hebt geen rechten om deze evaluatie te wijzigen. Je invoer blijft zichtbaar.','warning');
        }else{
            showMessage('Wijzigingen konden niet worden bevestigd. Je invoer blijft behouden. Controleer de detailpagina voordat je opnieuw opslaat.','danger');
            console.error(e?.code||'save error');
        }
    }finally{saving=false;el('evaluationFields').disabled=blocked;syncSaveButton();}
}
