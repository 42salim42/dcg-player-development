'use strict';
(() => {
const $=id=>document.getElementById(id), cats=['Techniek','Tactiek','Gedrag','Fysiek','Mentaal','Overig'];
const params=new URLSearchParams(location.search);
let teams=[],players=[],evaluations=[],rows=[],editing=null,deleting=null,busy=false,editor,deleter;

const roleLabels={owner:'Teameigenaar',head_coach:'Hoofdtrainer',assistant_coach:'Assistent-trainer'};
const teamRoles=new Map();
const canWrite=teamId=>teamRoles.has(teamId);
const canDelete=teamId=>['owner','head_coach'].includes(teamRoles.get(teamId));
const teamForPlayer=playerId=>players.find(p=>p.id===playerId)?.team_id;
const writableTeams=()=>teams.filter(t=>canWrite(t.id));
const canAdd=()=>players.some(p=>p.active&&canWrite(p.team_id)&&(!$('teamFilter').value||$('teamFilter').value===p.team_id));
const teamLabel=t=>[t.name,t.season,roleLabels[teamRoles.get(t.id)]||'Alleen bekijken'].filter(Boolean).join(' · ');
function denied(){const e=new Error('Geen toegang voor deze actie');e.code='42501';return e;}
async function getRole(teamId){
    if(!teamId)return null;
    const {data,error}=await supabaseClient.rpc('get_my_team_role',{p_team_id:teamId});
    if(error){teamRoles.delete(teamId);throw error;}
    if(Object.prototype.hasOwnProperty.call(roleLabels,data)){teamRoles.set(teamId,data);return data;}
    teamRoles.delete(teamId);return null;
}
async function loadRoles(){
    for(const t of teams){try{await getRole(t.id);}catch(e){console.warn('Teamrol niet beschikbaar',e?.code);}}
}
async function checkAccess(playerId,teamId,destructive=false,isNew=false,evaluationId=null){
    if(!await requireAuth())throw denied();
    if(!playerId||!teamId)throw denied();
    const {data:p,error}=await supabaseClient.from('players').select('id,team_id,active').eq('id',playerId).maybeSingle();
    if(error)throw error;
    if(!p||p.team_id!==teamId||(isNew&&!p.active))throw denied();
    await getRole(teamId);
    if(!(destructive?canDelete(teamId):canWrite(teamId)))throw denied();
    if(isNew&&evaluationId){
        const {data:ev,error:evError}=await supabaseClient.from('evaluations').select('id,player_id').eq('id',evaluationId).maybeSingle();
        if(evError)throw evError;
        if(!ev||ev.player_id!==playerId)throw denied();
    }
}
async function checkExisting(row,table,destructive=false){
    const {data:current,error}=await supabaseClient.from(table).select('id,player_id,version').eq('id',row.id).maybeSingle();
    if(error)throw error;
    if(!current||current.player_id!==row.player_id)throw denied();
    if(current.version!==row.version){const e=new Error('Versie gewijzigd');e.code='P4090';throw e;}
    await checkAccess(current.player_id,teamForPlayer(current.player_id),destructive);
}

let pending=null;
const name=p=>[p?.first_name,p?.last_name].filter(Boolean).join(' ');
const date=d=>d?d.split('-').reverse().join('-'):'–';
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const late=r=>!r.completed&&r.target_date&&r.target_date<today();
function options(id,label,items,value=''){const s=$(id);s.replaceChildren(new Option(label,''));for(const [v,t] of items)s.add(new Option(t,v));s.value=value;}
function node(tag,cls,text){const n=document.createElement(tag);n.className=cls;if(text!=null)n.textContent=text;return n;}
function button(text,cls,fn){const b=node('button','btn '+cls,text);b.type='button';b.disabled=busy;b.addEventListener('click',fn);return b;}
async function all(table,fields){let result=[];for(let i=0;;i+=500){const {data,error}=await supabaseClient.from(table).select(fields).order('id').range(i,i+499);if(error)throw error;result.push(...data);if(data.length<500)return result;}}
async function rpc(fn,args){const {data,error}=await supabaseClient.rpc(fn,args);if(error)throw error;return data;}
function errorText(e){return e.code==='42501'?'Je hebt geen toegang (meer) tot deze actie. Vernieuw de pagina.':e.code==='P4090'?'Deze opdracht is ondertussen gewijzigd. Sluit het venster en vernieuw de pagina.':e.code==='23514'?'Controleer de invoer en de toegestane waarden.':'De actie is mislukt. Controleer je gegevens of vernieuw de pagina.';}
function message(t,type='success'){showMessage(t,type);}
function filterPlayers(){options('playerFilter','Alle speelsters',players.filter(p=>!$('teamFilter').value||p.team_id===$('teamFilter').value).map(p=>[p.id,name(p)]),$('playerFilter').value);}
function render(){$('add').disabled=busy||!canAdd();const t=$('teamFilter').value,p=$('playerFilter').value,c=$('categoryFilter').value,s=$('statusFilter').value,q=$('search').value.trim().toLowerCase();const filtered=rows.filter(r=>{const pl=players.find(x=>x.id===r.player_id);return (!t||pl?.team_id===t)&&(!p||r.player_id===p)&&(!c||r.category===c)&&(!s||(s==='done'?r.completed:s==='late'?late(r):!r.completed))&&(!q||`${r.title} ${name(pl)}`.toLowerCase().includes(q));});$('total').textContent=filtered.length;$('open').textContent=filtered.filter(r=>!r.completed).length;$('done').textContent=filtered.filter(r=>r.completed).length;const list=$('list');list.replaceChildren();if(!filtered.length)list.append(node('p','panel muted','Geen huiswerkopdrachten gevonden.'));for(const r of filtered){const pl=players.find(x=>x.id===r.player_id),team=teams.find(x=>x.id===pl?.team_id);const card=node('article','panel');card.id='homework-'+r.id;card.append(node('h2','h5',r.title),node('p','muted',`${name(pl)} · ${team?.name||'–'} · ${r.category||'Geen categorie'}`),node('p',r.completed?'text-success':'text-warning',r.completed?'Afgerond':late(r)?'Openstaand · Streefdatum verlopen':'Openstaand'),node('p','muted',`Duur: ${r.duration_minutes??'–'} min · Streefdatum: ${date(r.target_date)}`));for(const [label,value] of [['Materialen',r.equipment],['Uitvoering',r.instructions],['Coachingtip',r.coaching_tip]])if(value)card.append(node('strong','',label),node('p','detail',value));if(r.evaluation_id){const a=node('a','pink d-block mb-3','Gekoppelde evaluatie bekijken');a.href='evaluatiedetail.html?id='+encodeURIComponent(r.evaluation_id);card.append(a);}const actions=node('div','d-flex flex-wrap gap-2');if(canWrite(pl?.team_id)){actions.append(button('Wijzigen','btn-outline-light',()=>openEditor(r)),button(r.completed?'Heropenen':'Afvinken','btn-outline-success',()=>toggle(r)));if(canDelete(pl.team_id))actions.append(button('Verwijderen','btn-outline-danger',()=>openDelete(r)));card.append(actions);}list.append(card);}}
async function reload(){rows=await all('homework','id,player_id,evaluation_id,title,category,equipment,instructions,duration_minutes,coaching_tip,target_date,completed,version,created_at');rows.sort((a,b)=>Number(a.completed)-Number(b.completed)||(a.target_date||'9999').localeCompare(b.target_date||'9999')||(b.created_at||'').localeCompare(a.created_at||''));render();}
function editorPlayers(value=''){options('player','Selecteer een speelster',players.filter(p=>p.team_id===$('team').value&&(p.active||p.id===editing?.player_id)).map(p=>[p.id,name(p)]),value);editorEvaluations();}
function editorEvaluations(value=''){options('evaluation','Geen evaluatie',evaluations.filter(e=>e.player_id===$('player').value).map(e=>[e.id,date(e.evaluation_date)+' · '+e.id.slice(0,8)]),value);syncEditorSave();}
function syncEditorSave(){$('save').disabled=busy||!canWrite($('team').value)||!$('player').value||teamForPlayer($('player').value)!==$('team').value;}
function openEditor(r=null){if(busy||(r?!canWrite(teamForPlayer(r.player_id)):!canAdd()))return;editing=r;pending=null;$('form').reset();$('formError').textContent='';$('editorTitle').textContent=r?'Huiswerk wijzigen':'Nieuw huiswerk';const pl=players.find(p=>p.id===r?.player_id);options('team','Selecteer een team',writableTeams().map(t=>[t.id,teamLabel(t)]),pl?.team_id||(canWrite($('teamFilter').value)?$('teamFilter').value:(writableTeams().length===1?writableTeams()[0].id:'')));editorPlayers(r?.player_id||$('playerFilter').value);editorEvaluations(r?.evaluation_id||(!r&&params.get('new')==='1'?params.get('evaluation')||'':''));for(const [id,key] of [['title','title'],['category','category'],['equipment','equipment'],['instructions','instructions'],['duration','duration_minutes'],['tip','coaching_tip'],['target','target_date']])$(id).value=r?.[key]??'';$('completed').checked=!!r?.completed;for(const id of ['team','player','evaluation'])$(id).disabled=!!r;syncEditorSave();editor.show();}
function args(r){return {p_title:r.title,p_category:r.category||null,p_equipment:r.equipment||null,p_instructions:r.instructions,p_duration_minutes:r.duration_minutes,p_coaching_tip:r.coaching_tip||null,p_target_date:r.target_date||null,p_completed:r.completed};}
function lock(v){busy=v;syncEditorSave();$('deleteButton').disabled=v||!deleting||!canDelete(teamForPlayer(deleting.player_id))||$('confirm').value!=='VERWIJDEREN';$('add').disabled=v||!canAdd();render();}
async function save(e){e.preventDefault();if(busy)return;const r={title:$('title').value.trim(),category:$('category').value,equipment:$('equipment').value.trim(),instructions:$('instructions').value.trim(),duration_minutes:$('duration').value===''?null:Number($('duration').value),coaching_tip:$('tip').value.trim(),target_date:$('target').value,completed:$('completed').checked};if(!r.title||!r.instructions||(!editing&&!$('player').value)||!canWrite($('team').value)||teamForPlayer($('player').value)!==$('team').value){$('formError').textContent='Vul alle verplichte velden in.';return;}const formFields=[...$('form').querySelectorAll('input,select,textarea,button')],disabled=formFields.map(f=>f.disabled);
const payload={...args(r),p_player_id:$('player').value,p_evaluation_id:$('evaluation').value||null};
lock(true);formFields.forEach(f=>f.disabled=true);
let saved=false;
try{
    if(editing){await checkExisting(editing,'homework');await rpc('update_homework',{...args(r),p_homework_id:editing.id,p_expected_version:editing.version});saved=true;}
    else{
        await checkAccess(payload.p_player_id,teamForPlayer(payload.p_player_id),false,true,payload.p_evaluation_id);
        const signature=JSON.stringify(payload);
        if(!pending||pending.signature!==signature)pending={id:crypto.randomUUID(),signature};
        try{await rpc('save_homework',{...payload,p_homework_id:pending.id});saved=true;}
        catch(e){const {data,error}=await supabaseClient.from('homework').select('id').eq('id',pending.id).maybeSingle();if(error||data?.id!==pending.id)throw e;saved=true;}
    }
}catch(e){$('formError').textContent=errorText(e);}
finally{formFields.forEach((f,i)=>f.disabled=disabled[i]);lock(false);}
if(saved){pending=null;editor.hide();message('Huiswerk opgeslagen.');try{await reload();}catch{message('Opgeslagen, maar overzicht laden mislukt. Vernieuw de pagina.','warning');}}}
async function toggle(r){if(busy||!canWrite(teamForPlayer(r.player_id)))return;lock(true);try{await checkExisting(r,'homework');await rpc('update_homework',{...args({...r,completed:!r.completed}),p_homework_id:r.id,p_expected_version:r.version});message('Status aangepast.');await reload();}catch(e){message(errorText(e),'danger');}finally{lock(false);}}
function openDelete(r){if(busy||!canDelete(teamForPlayer(r.player_id)))return;deleting=r;$('deleteName').textContent=r.title;$('confirm').value='';$('deleteError').textContent='';$('deleteButton').disabled=true;deleter.show();}
async function remove(){if(busy||!deleting||!canDelete(teamForPlayer(deleting.player_id))||$('confirm').value!=='VERWIJDEREN')return;lock(true);try{await checkExisting(deleting,'homework',true);await rpc('delete_homework',{p_homework_id:deleting.id,p_expected_version:deleting.version});lock(false);deleter.hide();message('Huiswerk verwijderd.');await reload();}catch(e){$('deleteError').textContent=errorText(e);}finally{lock(false);}}
document.addEventListener('DOMContentLoaded',async()=>{try{if(!await requireAuth())return;editor=new bootstrap.Modal($('editor'));deleter=new bootstrap.Modal($('deleteModal'));for(const id of ['editor','deleteModal'])$(id).addEventListener('hide.bs.modal',e=>{if(busy)e.preventDefault();});[teams,players,evaluations]=await Promise.all([all('teams','id,name,season'),all('players','id,team_id,first_name,last_name,active'),all('evaluations','id,player_id,evaluation_date')]);await loadRoles();options('teamFilter','Alle teams',teams.map(t=>[t.id,teamLabel(t)]),teams.length===1?teams[0].id:'');filterPlayers();options('categoryFilter','Alle categorieën',cats.map(c=>[c,c]));options('category','Geen categorie',cats.map(c=>[c,c]));$('teamFilter').addEventListener('change',()=>{filterPlayers();render();});for(const id of ['playerFilter','categoryFilter','statusFilter','search'])$(id).addEventListener(id==='search'?'input':'change',render);$('reset').addEventListener('click',()=>{for(const id of ['teamFilter','playerFilter','categoryFilter','statusFilter','search'])$(id).value='';filterPlayers();render();});$('team').addEventListener('change',()=>editorPlayers());$('player').addEventListener('change',()=>editorEvaluations());$('add').addEventListener('click',()=>openEditor());$('form').addEventListener('submit',save);$('confirm').addEventListener('input',()=>{$('deleteButton').disabled=busy||!deleting||!canDelete(teamForPlayer(deleting.player_id))||$('confirm').value!=='VERWIJDEREN';});$('deleteButton').addEventListener('click',remove);await reload();
const target=rows.find(r=>r.id===params.get('homework'));
const evaluation=evaluations.find(e=>e.id===params.get('evaluation'));
const player=players.find(p=>p.id===(target?.player_id||evaluation?.player_id||params.get('player')));
if(player){$('teamFilter').value=player.team_id;filterPlayers();$('playerFilter').value=player.id;}else if(teams.some(t=>t.id===params.get('team'))){$('teamFilter').value=params.get('team');filterPlayers();}
const back=document.querySelector('main > a');
if(params.get('from')==='player'&&player){back.href='speler.html?id='+encodeURIComponent(player.id);back.textContent='← Terug naar speelsterprofiel';}
else if(params.get('from')==='evaluation'&&evaluation){back.href='evaluatiedetail.html?id='+encodeURIComponent(evaluation.id);back.textContent='← Terug naar evaluatie';}
else if(params.get('from')==='development'){back.href='ontwikkeling.html?'+new URLSearchParams({team:$('teamFilter').value,player:$('playerFilter').value});back.textContent='← Terug naar ontwikkeling';}
lock(false);
if(target){const card=$('homework-'+target.id);card?.scrollIntoView({block:'center'});card?.classList.add('border','border-warning');}
if(params.get('new')==='1'&&player?.active&&canWrite(player.team_id)){openEditor();params.delete('new');}
}catch(e){$('list').textContent='Huiswerk kon niet worden geladen.';console.error(e.code||'load error');}});
})();
