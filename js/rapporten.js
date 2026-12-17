(() => {
'use strict';
const $=id=>document.getElementById(id);
const options=()=>[...document.querySelectorAll('.report-option')];
let teams=[],players=[],blocks=[],evaluations=[],revision=0,previewRevision=0,model=null,pdfDoc=null,previewUrl=null,viewerId=null,previewing=false,downloading=false;
const roles=new Map();
const roleLabels={owner:'Teameigenaar',head_coach:'Hoofdtrainer',assistant_coach:'Assistent-trainer'};
const canReport=teamId=>roles.has(teamId);
function selectedPlayer(){return players.find(p=>p.id===$('playerSelect').value&&p.team_id===$('teamSelect').value);}
async function getRole(teamId){
 const {data,error}=await supabaseClient.rpc('get_my_team_role',{p_team_id:teamId});
 if(error){roles.delete(teamId);throw error;}
 if(Object.prototype.hasOwnProperty.call(roleLabels,data)){roles.set(teamId,data);return data;}
 roles.delete(teamId);return null;
}
async function loadRoles(){
 for(const t of teams){try{await getRole(t.id);}catch(e){console.warn('Teamrol niet beschikbaar',e?.code);}}
}
function updateRole(){
 const id=$('teamSelect').value;
 $('reportRole').textContent=id?(canReport(id)?'Jouw rol: '+roleLabels[roles.get(id)]:'Teamrechten niet bevestigd. Rapporteren is niet beschikbaar.'):'';
}
async function verifyAccess(teamId,playerId){
 const user=await requireAuth();
 if(!user||user.id!==viewerId)throw new Error('Sessie gewijzigd');
 const {data:p,error}=await supabaseClient.from('players').select('id,team_id').eq('id',playerId).maybeSingle();
 if(error)throw error;
 if(!p||p.team_id!==teamId)throw new Error('Speelster niet beschikbaar');
 if(!await getRole(teamId))throw new Error('Geen rapporttoegang');
 updateRole();
}
async function loadAuthorNames(rows){
 const names=new Map(),ids=[...new Set(rows.map(e=>e.trainer_id).filter(Boolean))];
 for(let i=0;i<ids.length;i+=100){
  try{
   const {data,error}=await supabaseClient.from('profiles').select('id,full_name').in('id',ids.slice(i,i+100));
   if(error)throw error;
   for(const p of data||[])if(typeof p.full_name==='string'&&p.full_name.trim())names.set(p.id,p.full_name.trim());
  }catch(e){console.warn('Naam beoordelaar niet beschikbaar',e?.code);}
 }
 return names;
}
function author(e){return e.trainer_name||(e.trainer_id===viewerId?'Jij':'Naam niet beschikbaar');}
function evalLabel(e,group,blockRows){
 const same=group.filter(x=>x.evaluation_date===e.evaluation_date&&(x.block_id??null)===(e.block_id??null));
 return [dateNL(e.evaluation_date),blockRows.find(b=>b.id===e.block_id)?.name||'Zonder ontwikkelblok',author(e),same.length>1?'Meting '+(same.findIndex(x=>x.id===e.id)+1):null].filter(Boolean).join(' · ');
}
const params=new URLSearchParams(location.search);
async function all(query){const rows=[];for(let i=0;;i+=500){const {data,error}=await query().range(i,i+499);if(error)throw error;rows.push(...data);if(data.length<500)return rows;}}
function fill(id,rows,label,placeholder,preferred=''){const el=$(id);el.replaceChildren(new Option(placeholder,''));for(const row of rows)el.add(new Option(label(row),row.id));if(rows.some(r=>r.id===preferred))el.value=preferred;el.disabled=!rows.length;}
function dateNL(v){return v?String(v).slice(0,10).split('-').reverse().join('-'):'-';}
function name(p){return [p.first_name,p.last_name].filter(Boolean).join(' ');}
function invalidate(){previewRevision++;model=null;pdfDoc=null;previewing=false;downloading=false;if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}$('downloadPdfButton').disabled=true;$('reportPreview').textContent='Selecteer de instellingen en bekijk het rapport.';}
function syncControls(){
 const type=$('reportType').value,has=!!selectedPlayer()&&canReport($('teamSelect').value);
 $('blockSelect').disabled=!has||type!=='block'||!blocks.length;
 $('evaluationSelect').disabled=!has||type!=='single'||!evaluations.length;
 const valid=has&&(type==='all'||(type==='block'&&blocks.some(b=>b.id===$('blockSelect').value))||(type==='single'&&evaluations.some(e=>e.id===$('evaluationSelect').value)));
 $('previewButton').disabled=previewing||downloading||!valid||!options().some(o=>o.checked)||!window.DCGPdf?.ready();
 $('downloadPdfButton').disabled=previewing||downloading||!valid||!pdfDoc;
 updateRole();
}
function update(){invalidate();syncControls();}
async function playerChanged(preferredBlock='',preferredEval=''){blocks=[];evaluations=[];fill('blockSelect',[],b=>b.name,'Selecteer ontwikkelblok');fill('evaluationSelect',[],e=>e.evaluation_date,'Selecteer evaluatie');update();const rev=++revision;const p=selectedPlayer();if(!p||!canReport(p.team_id))return;try{const [b,e]=await Promise.all([all(()=>supabaseClient.from('development_blocks').select('id,name,start_date').eq('team_id',p.team_id).order('start_date').order('id')),all(()=>supabaseClient.from('evaluations').select('id,trainer_id,block_id,evaluation_date,created_at').eq('player_id',p.id).order('evaluation_date').order('created_at').order('id'))]);if(rev!==revision)return;
 const names=await loadAuthorNames(e);if(rev!==revision)return;
 blocks=b;evaluations=e.map(x=>({...x,trainer_name:names.get(x.trainer_id)||null}));
 fill('blockSelect',b,x=>x.name,'Selecteer ontwikkelblok',preferredBlock);
 fill('evaluationSelect',[...evaluations].reverse(),x=>evalLabel(x,evaluations,b),'Selecteer evaluatie',preferredEval);
 update();}catch(e){if(rev===revision)showMessage('Rapportgegevens konden niet worden geladen.','danger');}}
async function teamChanged(preferred=''){players=[];blocks=[];evaluations=[];fill('playerSelect',[],name,'Selecteer speelster');fill('blockSelect',[],b=>b.name,'Selecteer ontwikkelblok');fill('evaluationSelect',[],e=>e.evaluation_date,'Selecteer evaluatie');update();const rev=++revision;const id=$('teamSelect').value;if(!teams.some(t=>t.id===id)||!canReport(id))return;try{const p=await all(()=>supabaseClient.from('players').select('id,team_id,first_name,last_name,active').eq('team_id',id).order('first_name').order('id'));if(rev!==revision)return;players=p;fill('playerSelect',p,x=>name(x)+(x.active?'':' (inactief)'),'Selecteer speelster',preferred);await playerChanged(params.get('block')||'',params.get('evaluation')||'');}catch(e){if(rev===revision)showMessage('Speelsters konden niet worden geladen.','danger');}}
async function preview(){
 const p=selectedPlayer(),t=teams.find(x=>x.id===$('teamSelect').value);if(!p||!t||!canReport(t.id)||$('previewButton').disabled)return;
 invalidate();const rev=previewRevision;previewing=true;syncControls();
 const type=$('reportType').value,block=$('blockSelect').value,evaluation=$('evaluationSelect').value,checked=new Set(options().filter(o=>o.checked).map(o=>o.id));
 $('reportPreview').textContent='Rapport wordt opgebouwd...';
 try{
 await verifyAccess(t.id,p.id);if(rev!==previewRevision)return;
 // RLS geeft alle toegankelijke evaluaties van deze speelster terug.
 const [m,details,person]=await Promise.all([DCGCharts.load(p.id),all(()=>supabaseClient.from('evaluations').select('id,strengths,improvement_points,future_goal,future_perspective,personal_message').eq('player_id',p.id).order('id')),supabaseClient.from('players').select('id,position,shirt_number,preferred_foot').eq('id',p.id).single()]);
 if(person.error)throw person.error;if(rev!==previewRevision)return;
 if(m.player.team_id!==t.id)throw new Error('Team gewijzigd');
 m.evaluations=m.evaluations.filter(e=>type==='all'||(type==='block'?e.block_id===block:e.id===evaluation));
 const ids=m.evaluations.map(e=>e.id);m.scores=m.scores.filter(s=>ids.includes(s.evaluation_id));
 if((type==='single'||type==='block')&&!(type==='single'?ids.includes(evaluation):m.blocks.some(b=>b.id===block)))throw new Error('Selectie niet meer beschikbaar');
 const rows=[['Team',t.name],['Seizoen',t.season||'-'],['Rapporttype',$('reportType').selectedOptions[0].text],['Evaluaties',String(ids.length)]];
 if(checked.has('includePlayerInfo'))rows.push(['Speelster',name(p)],['Positie',person.data.position||'-'],['Rugnummer',String(person.data.shirt_number??'-')],['Voorkeursvoet',person.data.preferred_foot||'-']);
 if(type==='block')rows.push(['Ontwikkelblok',blocks.find(b=>b.id===block).name]);
 if(ids.length){
  rows.push(['Periode',dateNL(m.evaluations[0].evaluation_date)+' t/m '+dateNL(m.evaluations.at(-1).evaluation_date)]);
  rows.push(['Beoordelaars',[...new Set(m.evaluations.map(author))].join(', ')]);
 }
 const sections=[];const add=(title,head,body)=>sections.push({title,head,body:body.length?body:[['Geen gegevens beschikbaar',...head.slice(1).map(()=>'-')]]});
 const chart=(title,kind,data)=>{data.labels=data.labels.map(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)?dateNL(x):x);for(const d of data.datasets)d.label=d.label.replace(/\d{4}-\d{2}-\d{2}/g,dateNL);if(data.labels.length&&data.datasets.some(d=>d.data.some(v=>v!==null)))sections.push({title,kind,data});else add(title,['Melding'],[]);};
 const latest=DCGCharts.latestPerBlock(m).map(e=>e.id);
 const current=ids.slice(-1);
 function profile(cat=null){
 const data=DCGCharts.radarData(m,current,cat);
 if(type==='single'||!data.datasets.length)return data;
 const cs=m.criteria.filter(c=>(!cat||c.category===cat)&&(c.active||m.scores.some(s=>s.criterion_id===c.id)));
 const d=data.datasets[0];d.data=cs.map(c=>DCGCharts.historyData(m,c.id).datasets[0].data.filter(v=>v!==null).at(-1)??null);d.label='Laatste gemeten score per criterium (kan uit verschillende evaluaties komen)';d.fill=d.data.length>=3&&d.data.every(v=>v!==null);return data;
 }
 if(checked.has('includeCharts'))chart('Algemeen ontwikkelprofiel','radar',profile());
 if(checked.has('includeCategoryCharts'))for(const cat of [...new Set(m.criteria.map(c=>c.category).filter(Boolean))])chart('Ontwikkelprofiel - '+cat,'radar',profile(cat));
 if(checked.has('includeComparison'))chart('Vergelijking ontwikkelblokken (laatste evaluatie per blok)','radar',DCGCharts.radarData(m,latest));
 const criteria=m.criteria.filter(c=>c.active||m.scores.some(s=>s.criterion_id===c.id));
 if(checked.has('includeScores'))add('Ontwikkeling per criterium',['Criterium','Eerste','Laatste','Verschil','Metingen'],criteria.map(c=>{const v=DCGCharts.historyData(m,c.id).datasets[0].data.filter(x=>x!==null);const d=v.at(-1)-v[0];return [c.name,String(v[0]??'-'),String(v.at(-1)??'-'),v.length>1?(d>0?'+':'')+d:'-',String(v.length)];}));
 if(checked.has('includeHistory'))for(const c of criteria)chart('Historie - '+c.name,'line',DCGCharts.historyData(m,c.id));
 for(const [key,title,fields] of [['includeStrengths','Sterke punten',['strengths']],['includeImprovements','Verbeterpunten',['improvement_points']],['includePerspective','Toekomstperspectief',['future_goal','future_perspective']],['includePersonalMessage','Persoonlijke boodschap',['personal_message']]])if(checked.has(key))add(title,['Datum','Beoordelaar','Feedback'],m.evaluations.flatMap(e=>{const d=details.find(x=>x.id===e.id);return fields.filter(f=>d?.[f]).map(f=>[dateNL(e.evaluation_date),author(e),d[f]]);}));
 const scoped=r=>type==='all'||(r.evaluation_id&&ids.includes(r.evaluation_id));
 if(checked.has('includeGoals')){const goals=await all(()=>supabaseClient.from('development_goals').select('id,evaluation_id,title,description,status,target_date,category').eq('player_id',p.id).order('id'));add('Ontwikkeldoelen',['Doel','Categorie','Status','Streefdatum','Toelichting'],goals.filter(scoped).map(g=>[g.title,g.category||'-',({open:'Open',in_progress:'In uitvoering',completed:'Behaald'})[g.status]||g.status,dateNL(g.target_date),g.description||'-']));}
 if(checked.has('includeHomework')){const hw=await all(()=>supabaseClient.from('homework').select('id,evaluation_id,title,category,equipment,instructions,duration_minutes,coaching_tip,target_date,completed').eq('player_id',p.id).order('id'));add('Huiswerk',['Opdracht','Details','Uitvoering'],hw.filter(scoped).map(h=>[h.title,[h.category,h.duration_minutes? h.duration_minutes+' min':null,h.completed?'Afgerond':'Open',h.target_date?'Streefdatum: '+dateNL(h.target_date):null].filter(Boolean).join(' | '),[h.instructions,h.equipment?'Materiaal: '+h.equipment:null,h.coaching_tip?'Tip: '+h.coaching_tip:null].filter(Boolean).join('\n')]));}
 if(rev!==previewRevision)return;
 await verifyAccess(t.id,p.id);if(rev!==previewRevision)return;
 model={rows,sections};const logo=await DCGPdf.loadLogo();if(rev!==previewRevision)return;const doc=DCGPdf.create(model,logo);pdfDoc=doc;const root=$('reportPreview');root.replaceChildren();if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=URL.createObjectURL(doc.output('blob'));const frame=document.createElement('iframe');frame.title='PDF rapportvoorbeeld';frame.style.cssText='width:100%;height:650px;border:0';frame.src=previewUrl;root.append(frame); 
 }catch(e){if(rev===previewRevision){invalidate();$('reportPreview').textContent='Rapport kon niet worden opgebouwd of je hebt geen toegang meer.';showMessage('Rapport kon niet worden opgebouwd. Controleer je teamrechten en selectie.','danger');syncControls();}}
 finally{if(rev===previewRevision){previewing=false;syncControls();}}
}
async function download(){
 if(!pdfDoc||downloading||previewing||$('downloadPdfButton').disabled)return;
 const p=selectedPlayer(),t=teams.find(x=>x.id===$('teamSelect').value);
 if(!p||!t||!canReport(t.id))return;
 const rev=previewRevision,doc=pdfDoc;downloading=true;syncControls();
 try{
  await verifyAccess(t.id,p.id);
  if(rev!==previewRevision||doc!==pdfDoc)return;
  doc.save('DCG-ontwikkelrapport.pdf');
 }catch(e){
  if(rev===previewRevision){invalidate();showMessage('PDF niet gedownload. Controleer de teamrechten en genereer het rapport opnieuw.','warning');syncControls();}
 }finally{if(rev===previewRevision){downloading=false;syncControls();}}
}
window.addEventListener('pagehide',()=>{if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=null;}});
document.addEventListener('DOMContentLoaded',async()=>{try{const user=await requireAuth();if(!user)return;viewerId=user.id; if(!window.DCGPdf?.ready())showMessage('Een of meer PDF-bibliotheken ontbreken. Vernieuw de pagina.','danger');teams=await all(()=>supabaseClient.from('teams').select('id,name,season').order('name').order('id'));await loadRoles();
 let requestedTeam=params.get('team')||'',requestedPlayer=params.get('player')||'';
 let invalidContext=false;
 if(requestedPlayer){
  const {data:p,error}=await supabaseClient.from('players').select('id,team_id').eq('id',requestedPlayer).maybeSingle();
  if(error||!p||(requestedTeam&&p.team_id!==requestedTeam))invalidContext=true;
  else requestedTeam=p.team_id;
 }
 if(requestedTeam&&!teams.some(t=>t.id===requestedTeam))invalidContext=true;
 fill('teamSelect',teams,t=>[t.name,t.season,roleLabels[roles.get(t.id)]||'Rechten niet bevestigd'].filter(Boolean).join(' · '),'Selecteer team',invalidContext?'':requestedTeam||(teams.length===1?teams[0].id:''));
 updateRole();$('reportType').disabled=false;for(const o of options()){o.disabled=false;o.addEventListener('change',update);}for(const id of ['selectAll','clearAll']){$(id).disabled=false;$(id).addEventListener('click',()=>{options().forEach(o=>o.checked=id==='selectAll');update();});} $('teamSelect').addEventListener('change',()=>teamChanged());$('playerSelect').addEventListener('change',()=>playerChanged());for(const id of ['reportType','blockSelect','evaluationSelect'])$(id).addEventListener('change',update);$('previewButton').addEventListener('click',preview);$('downloadPdfButton').addEventListener('click',download);
 if(invalidContext){update();showMessage('Het gekozen team of de speelster is niet beschikbaar. Kies een toegankelijk team.','warning');return;}
 if(params.get('evaluation'))$('reportType').value='single';else if(params.get('block'))$('reportType').value='block';
 await teamChanged(requestedPlayer);}catch(e){showMessage('Rapportpagina kon niet worden geladen.','danger');}});
})();
