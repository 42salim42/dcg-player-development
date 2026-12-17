'use strict';
(() => {
const el=id=>document.getElementById(id);
let teams=[],players=[],blocks=[],generation=0,chartGeneration=0,chartPlayer=undefined,viewerId=null;
const roles=new Map();
const roleLabels={owner:'Teameigenaar',head_coach:'Hoofdtrainer',assistant_coach:'Assistent-trainer'};
const canCreate=teamId=>roles.has(teamId);
async function loadRoles(){
    for(const t of teams){
        try{
            const {data,error}=await supabaseClient.rpc('get_my_team_role',{p_team_id:t.id});
            if(error)throw error;
            if(Object.prototype.hasOwnProperty.call(roleLabels,data))roles.set(t.id,data);
        }catch(e){console.warn('Teamrol niet beschikbaar',e?.code);}
    }
}
async function loadAuthorNames(evaluations){
    const map=new Map(),ids=[...new Set(evaluations.map(e=>e.trainer_id).filter(Boolean))];
    for(let start=0;start<ids.length;start+=100){
        try{
            const {data,error}=await supabaseClient.from('profiles').select('id,full_name').in('id',ids.slice(start,start+100));
            if(error)throw error;
            for(const p of data||[])if(typeof p.full_name==='string'&&p.full_name.trim())map.set(p.id,p.full_name.trim());
        }catch(e){console.warn('Naam beoordelaar niet beschikbaar',e?.code);}
    }
    return map;
}
function authorLabel(e,names){
    const name=names.get(e.trainer_id);
    return e.trainer_id===viewerId?(name?name+' (jij)':'Jij'):(name||'Andere trainer (naam niet beschikbaar)');
}
async function openNew(kind){
    const teamId=el('teamSelect').value,playerId=el('playerSelect').value;
    const player=players.find(p=>p.id===playerId&&p.team_id===teamId&&p.active);
    if(!player||!canCreate(teamId))return;
    const button=el(kind==='goal'?'addGoalButton':'addHomeworkButton');button.disabled=true;
    try{
        if(!await requireAuth())return;
        const {data:p,error:playerError}=await supabaseClient.from('players').select('id,team_id,active').eq('id',playerId).maybeSingle();
        if(playerError)throw playerError;
        const {data:role,error}=await supabaseClient.rpc('get_my_team_role',{p_team_id:teamId});
        if(error)throw error;
        if(!Object.prototype.hasOwnProperty.call(roleLabels,role)){roles.delete(teamId);throw new Error('Geen toegang');}
        roles.set(teamId,role);
        if(!p||!p.active||p.team_id!==teamId)throw new Error('Speelster niet beschikbaar');
        if(el('teamSelect').value!==teamId||el('playerSelect').value!==playerId)return;
        location.assign(kind==='goal'?url({new:'1'}):hwUrl({new:'1'}));
    }catch(e){showMessage('Toevoegen is niet beschikbaar. Vernieuw de pagina om de teamrechten opnieuw te controleren.','warning');}
    finally{const selected=players.find(p=>p.id===el('playerSelect').value&&p.team_id===el('teamSelect').value);updateActions(selected);}
}
function updateActions(p){
    const teamId=el('teamSelect').value;
    el('developmentRole').textContent=teamId?(roles.has(teamId)?'Jouw rol: '+roleLabels[roles.get(teamId)]:'Teamrechten niet bevestigd. Toevoegen is niet beschikbaar.'):'';
    el('addGoalButton').disabled=!p?.active||!canCreate(teamId);
    el('addHomeworkButton').disabled=!p?.active||!canCreate(teamId);
}
const labels={open:'Open',in_progress:'In uitvoering',completed:'Afgerond'};
const date=d=>d?d.split('-').reverse().join('-'):'Geen streefdatum';
function node(tag,cls,text){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;}
function options(id,placeholder,items){el(id).replaceChildren(new Option(placeholder,''),...items.map(([id,name])=>new Option(name,id)));}
async function all(table,columns,filter){const rows=[];for(let i=0;;i+=500){let q=supabaseClient.from(table).select(columns);if(filter)q=filter(q);const {data,error}=await q.order('id').range(i,i+499);if(error)throw error;rows.push(...data);if(data.length<500)return rows;}}
function url(extra={}){const p=new URLSearchParams({from:'development',...extra});if(el('teamSelect').value)p.set('team',el('teamSelect').value);if(el('playerSelect').value)p.set('player',el('playerSelect').value);return 'ontwikkeldoelen.html?'+p;}
function hwUrl(extra={}){return url(extra).replace('ontwikkeldoelen.html','huiswerk.html');}
function teamChanged(){const t=el('teamSelect').value;options('playerSelect','Selecteer een speelster',players.filter(p=>p.team_id===t).map(p=>[p.id,[p.first_name,p.last_name].filter(Boolean).join(' ')+(p.active?'':' (inactief)')]));options('blockSelect','Alle ontwikkelblokken',blocks.filter(b=>b.team_id===t).map(b=>[b.id,b.name]));el('playerSelect').disabled=!t;el('blockSelect').disabled=!t;refresh();}
function reset(text){for(const id of ['evaluationCount','openGoalsCount','completedGoalsCount','homeworkCount'])el(id).textContent='-';for(const id of ['goalsContainer','homeworkContainer','evaluationsContainer'])el(id).textContent=text;}
function renderList(id,rows,empty,render){const c=el(id);c.replaceChildren();if(!rows.length)c.append(node('p','text-muted mb-0',empty));else rows.forEach(r=>c.append(render(r)));}
function link(href,text){const a=node('a','btn btn-sm btn-outline-light mt-2',text);a.href=href;return a;}

let radarCanvas=null, historyCanvas=null;
async function loadRadar(player,seq){
  const root=el('chartsContainer');
  if(radarCanvas && window.DCGCharts) window.DCGCharts.destroy(radarCanvas);
  radarCanvas=null;
  if(historyCanvas && window.DCGCharts) window.DCGCharts.destroy(historyCanvas);
  historyCanvas=null;
  root.textContent=player?'Grafieken laden…':'Selecteer een speelster.';
  if(!player)return;
  try{
    const api=window.DCGCharts;
    if(!api || !window.Chart)throw new Error('Grafiekmodule niet geladen.');
    const model=await api.load(player.id);
    if(seq!==chartGeneration)return;
    if(!model.evaluations.length || !model.scores.length){root.textContent='Nog geen evaluaties met scores.';return;}
    root.replaceChildren();
    root.append(node('h6','fw-bold','Ontwikkelprofiel'),node('p','text-muted small','Vergelijk evaluaties per ontwikkelblok. De grafiekselectie staat los van het filter voor evaluatiegeschiedenis. Ontbrekende scores worden niet ingevuld.'));
    const category=document.createElement('select');category.className='form-select mb-3';category.setAttribute('aria-label','Categorie grafiek');
    category.append(new Option('Alle criteria',''));
    const categories=[...new Set(model.criteria.filter(c=>c.active||model.scores.some(s=>s.criterion_id===c.id)).map(c=>c.category).filter(Boolean))];
    categories.forEach(c=>category.append(new Option(c,c)));
    root.append(category);
    const controls=node('div','d-flex flex-column gap-2 mb-3','');root.append(controls);
    const choices=[];
    const latest=api.latestPerBlock(model);
    const groups=[...model.blocks.map(b=>({id:b.id,name:b.name})),{id:null,name:'Zonder ontwikkelblok'}];
    for(const group of groups){
      const evals=model.evaluations.filter(e=>(e.block_id??null)===group.id);if(!evals.length)continue;
      const row=node('div','border rounded p-2','');const label=node('label','d-flex align-items-center gap-2 mb-2','');
      const check=document.createElement('input');check.type='checkbox';check.className='form-check-input mt-0';check.checked=true;label.append(check,document.createTextNode(group.name));
      const select=document.createElement('select');select.className='form-select form-select-sm';select.setAttribute('aria-label','Evaluatie '+group.name);
      evals.slice().reverse().forEach((e,i)=>{
        const sameDate=evals.filter(x=>x.evaluation_date===e.evaluation_date);
        const duplicate=sameDate.length>1?' · meting '+(sameDate.findIndex(x=>x.id===e.id)+1):'';
        select.append(new Option(date(e.evaluation_date)+(e.trainer_name?' · '+e.trainer_name:'')+duplicate+(i===0?' (laatste)':''),e.id));
      });
      select.value=latest.find(e=>(e.block_id??null)===group.id)?.id||evals[evals.length-1].id;
      row.append(label,select);controls.append(row);choices.push({check,select});
    }
    const status=node('p','text-muted small','');status.setAttribute('role','status');root.append(status);
    const wrap=node('div','mx-auto w-100','');wrap.style.maxWidth='850px';const canvas=document.createElement('canvas');canvas.setAttribute('role','img');canvas.setAttribute('aria-label','Radargrafiek individuele evaluatiescores');wrap.append(canvas);root.append(wrap);radarCanvas=canvas;
    function draw(){
      const ids=choices.filter(c=>c.check.checked).map(c=>c.select.value);
      const data=api.radarData(model,ids,category.value||null);
      api.destroy(canvas);
      const hasScores=data.datasets.some(d=>d.data.some(v=>v!==null));
      wrap.hidden=!ids.length||!data.labels.length||!hasScores;
      status.textContent=wrap.hidden?'Geen scores voor deze selectie.':'Scores 1–5 · '+ids.length+' geselecteerde evaluatie(s).';
      if(!wrap.hidden)try{api.render(canvas,'radar',data);}catch(err){wrap.hidden=true;status.textContent='Grafiek kon niet worden weergegeven.';console.error(err);}
    }
    category.addEventListener('change',draw);choices.forEach(c=>{c.check.addEventListener('change',draw);c.select.addEventListener('change',draw);});draw();
    const history=node('section','border-top mt-4 pt-3','');root.append(history);
    history.append(node('h6','fw-bold','Historische ontwikkeling per criterium'),node('p','text-muted small','Alle evaluaties van deze speelster, onafhankelijk van de radarselectie. Niet beoordeelde criteria blijven leeg.'));
    const eligible=model.criteria.filter(c=>c.active||model.scores.some(s=>s.criterion_id===c.id));
    const picker=document.createElement('select');picker.className='form-select mb-3';picker.setAttribute('aria-label','Criterium historie');
    eligible.forEach(c=>picker.append(new Option(c.name+(c.active?'':' (inactief)'),c.id)));history.append(picker);
    const hint=node('p','text-muted small','');history.append(hint);
    const lineWrap=node('div','mx-auto w-100','');lineWrap.style.maxWidth='850px';const line=document.createElement('canvas');line.setAttribute('role','img');line.setAttribute('aria-label','Historische scores per criterium');lineWrap.append(line);history.append(lineWrap);historyCanvas=line;
    const tableSection=node('section','border-top mt-4 pt-3','');root.append(tableSection);
    tableSection.append(node('h6','fw-bold','Ontwikkelingstabel per criterium'),node('p','text-muted small','Eerste en laatste beschikbare score over alle evaluaties. Verschil alleen bij minstens twee scores.'));
    const tableWrap=node('div','table-responsive','');const table=node('table','table table-dark table-striped align-middle','');tableWrap.append(table);tableSection.append(tableWrap);
    const head=document.createElement('thead'), hr=document.createElement('tr');for(const name of ['Criterium','Eerste score','Laatste score','Verschil','Metingen']){const th=node('th','',name);th.scope='col';hr.append(th);}head.append(hr);table.append(head);const tbody=document.createElement('tbody');table.append(tbody);
    for(const c of eligible){const values=api.historyData(model,c.id).datasets[0].data.filter(v=>v!==null);const first=values[0],last=values[values.length-1],delta=values.length>=2?last-first:null;const tr=document.createElement('tr');const th=node('th','',c.name+(c.active?'':' (inactief)'));th.scope='row';tr.append(th,node('td','',first??'—'),node('td','',last??'—'),node('td',delta>0?'text-success':delta<0?'text-danger':'',delta===null?'—':delta>0?'+'+delta:String(delta)),node('td','',values.length));tbody.append(tr);}
    function drawHistory(){const data=api.historyData(model,picker.value);const values=data.datasets[0].data.filter(v=>v!==null);api.destroy(line);lineWrap.hidden=!values.length;hint.textContent=values.length?'Eerste score: '+values[0]+' · Laatste score: '+values[values.length-1]+' · Verschil: '+(values.length<2?'—':(values[values.length-1]-values[0]>0?'+':'')+(values[values.length-1]-values[0])):'Nog geen scores voor dit criterium.';if(values.length)try{api.render(line,'line',data);}catch(err){lineWrap.hidden=true;hint.textContent='Lijngrafiek kon niet worden weergegeven.';console.error(err);}}
    picker.addEventListener('change',drawHistory);drawHistory();

  }catch(err){if(seq===chartGeneration){root.textContent='Grafieken konden niet worden geladen. Vernieuw de pagina.';console.error(err);}}
}

async function refresh(){const seq=++generation,p=players.find(p=>p.id===el('playerSelect').value&&p.team_id===el('teamSelect').value),b=el('blockSelect').value;clearMessage();el('manageGoalsLink').href=url();updateActions(p);el('manageHomeworkLink').href=hwUrl();reset(p?'Laden…':'Selecteer een speelster.');if(chartPlayer!==(p?.id??null)){chartPlayer=p?.id??null;void loadRadar(p,++chartGeneration);}if(!p)return;try{const [goals,homework,evaluations]=await Promise.all([all('development_goals','id,title,description,category,status,target_date',q=>q.eq('player_id',p.id)),all('homework','id,title,completed',q=>q.eq('player_id',p.id)),all('evaluations','id,trainer_id,evaluation_date,created_at,development_blocks(name)',q=>{q=q.eq('player_id',p.id);return b?q.eq('block_id',b):q;})]);if(seq!==generation)return;const authorNames=await loadAuthorNames(evaluations);if(seq!==generation)return;el('evaluationCount').textContent=evaluations.length;el('openGoalsCount').textContent=goals.filter(g=>g.status!=='completed').length;el('completedGoalsCount').textContent=goals.filter(g=>g.status==='completed').length;el('homeworkCount').textContent=homework.filter(h=>!h.completed).length;const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;goals.sort((a,b)=>(a.status==='completed')-(b.status==='completed')||(a.target_date||'9999').localeCompare(b.target_date||'9999'));renderList('goalsContainer',goals,'Geen ontwikkeldoelen.',g=>{const c=node('article','goal-row','');c.append(node('h6','fw-bold',g.title),node('p','text-muted mb-1',[g.category,labels[g.status]].filter(Boolean).join(' · ')));if(g.description)c.append(node('p','mb-1',g.description));const overdue=g.status!=='completed'&&g.target_date&&g.target_date<today;c.append(node('p',overdue?'text-warning mb-1':'text-muted mb-1',date(g.target_date)+(overdue?' · Streefdatum verstreken':'')),link(url({goal:g.id}),'Ontwikkeldoel bekijken'));return c;});renderList('homeworkContainer',homework,'Geen huiswerk.',h=>{const c=node('article','goal-row',h.title+' · '+(h.completed?'Afgerond':'Open'));c.append(document.createElement('br'),link(hwUrl({homework:h.id}),'Huiswerk bekijken'));return c;});evaluations.sort((a,b)=>b.evaluation_date.localeCompare(a.evaluation_date)||(b.created_at||'').localeCompare(a.created_at||'')||b.id.localeCompare(a.id));renderList('evaluationsContainer',evaluations,'Geen evaluaties.',e=>{const c=node('article','goal-row','');c.append(node('p','mb-1',date(e.evaluation_date)+' · '+(e.development_blocks?.name||'Zonder ontwikkelblok')),node('p','text-muted mb-1','Beoordeeld door: '+authorLabel(e,authorNames)),link('evaluatiedetail.html?id='+encodeURIComponent(e.id),'Evaluatie bekijken'));return c;});}catch(e){if(seq!==generation)return;reset('Gegevens konden niet worden geladen.');showMessage('Laden mislukt. Vernieuw de pagina.','danger');}}
document.addEventListener('DOMContentLoaded',async()=>{try{const user=await requireAuth();if(!user)return;viewerId=user.id;[teams,players,blocks]=await Promise.all([all('teams','id,name,season'),all('players','id,team_id,first_name,last_name,active'),all('development_blocks','id,team_id,name')]);await loadRoles();options('teamSelect','Selecteer een team',teams.map(t=>[t.id,[t.name,t.season,roleLabels[roles.get(t.id)]||'Alleen bekijken'].filter(Boolean).join(' · ')]));el('teamSelect').disabled=false;el('teamSelect').addEventListener('change',teamChanged);el('playerSelect').addEventListener('change',refresh);el('blockSelect').addEventListener('change',refresh);el('addHomeworkButton').addEventListener('click',()=>openNew('homework'));el('addGoalButton').addEventListener('click',()=>openNew('goal'));const params=new URLSearchParams(location.search),requestedTeam=params.get('team'),requestedPlayer=params.get('player'),requested=players.find(p=>p.id===requestedPlayer);
if((requestedTeam&&!teams.some(t=>t.id===requestedTeam))||(requestedPlayer&&(!requested||!teams.some(t=>t.id===requested.team_id)||(requestedTeam&&requested.team_id!==requestedTeam)))){
    teamChanged();showMessage('Het gekozen team of de speelster is niet beschikbaar. Selecteer een toegankelijk team.','warning');return;
}
if(requested)el('teamSelect').value=requested.team_id;else if(requestedTeam)el('teamSelect').value=requestedTeam;else if(teams.length===1)el('teamSelect').value=teams[0].id;
teamChanged();if(requested){el('playerSelect').value=requested.id;refresh();}}catch(e){showMessage('Selecties konden niet worden geladen.','danger');}});
})();
