'use strict';
(() => {
const el=id=>document.getElementById(id);
let teams=[],players=[],blocks=[],generation=0;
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

let radarCanvas=null;
async function loadRadar(player,seq){
  const root=el('chartsContainer');
  if(radarCanvas && window.DCGCharts) window.DCGCharts.destroy(radarCanvas);
  radarCanvas=null;
  root.textContent=player?'Grafieken laden…':'Selecteer een speelster.';
  if(!player)return;
  try{
    const api=window.DCGCharts;
    if(!api || !window.Chart)throw new Error('Grafiekmodule niet geladen.');
    const model=await api.load(player.id);
    if(seq!==generation)return;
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
      evals.slice().reverse().forEach((e,i)=>select.append(new Option(date(e.evaluation_date)+(i===0?' (laatste)':''),e.id)));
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
  }catch(err){if(seq===generation){root.textContent='Grafieken konden niet worden geladen. Vernieuw de pagina.';console.error(err);}}
}

async function refresh(){const seq=++generation,p=players.find(p=>p.id===el('playerSelect').value&&p.team_id===el('teamSelect').value),b=el('blockSelect').value;clearMessage();el('manageGoalsLink').href=url();el('addGoalButton').disabled=!p?.active;el('addHomeworkButton').disabled=!p?.active;el('manageHomeworkLink').href=hwUrl();reset(p?'Laden…':'Selecteer een speelster.');void loadRadar(p,seq);if(!p)return;try{const [goals,homework,evaluations]=await Promise.all([all('development_goals','id,title,description,category,status,target_date',q=>q.eq('player_id',p.id)),all('homework','id,title,completed',q=>q.eq('player_id',p.id)),all('evaluations','id,evaluation_date,development_blocks(name)',q=>{q=q.eq('player_id',p.id);return b?q.eq('block_id',b):q;})]);if(seq!==generation)return;el('evaluationCount').textContent=evaluations.length;el('openGoalsCount').textContent=goals.filter(g=>g.status!=='completed').length;el('completedGoalsCount').textContent=goals.filter(g=>g.status==='completed').length;el('homeworkCount').textContent=homework.filter(h=>!h.completed).length;const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;goals.sort((a,b)=>(a.status==='completed')-(b.status==='completed')||(a.target_date||'9999').localeCompare(b.target_date||'9999'));renderList('goalsContainer',goals,'Geen ontwikkeldoelen.',g=>{const c=node('article','goal-row','');c.append(node('h6','fw-bold',g.title),node('p','text-muted mb-1',[g.category,labels[g.status]].filter(Boolean).join(' · ')));if(g.description)c.append(node('p','mb-1',g.description));const overdue=g.status!=='completed'&&g.target_date&&g.target_date<today;c.append(node('p',overdue?'text-warning mb-1':'text-muted mb-1',date(g.target_date)+(overdue?' · Streefdatum verstreken':'')),link(url({goal:g.id}),'Ontwikkeldoel bekijken'));return c;});renderList('homeworkContainer',homework,'Geen huiswerk.',h=>{const c=node('article','goal-row',h.title+' · '+(h.completed?'Afgerond':'Open'));c.append(document.createElement('br'),link(hwUrl({homework:h.id}),'Huiswerk bekijken'));return c;});evaluations.sort((a,b)=>b.evaluation_date.localeCompare(a.evaluation_date));renderList('evaluationsContainer',evaluations,'Geen evaluaties.',e=>{const c=node('article','goal-row','');c.append(node('p','mb-1',date(e.evaluation_date)+' · '+(e.development_blocks?.name||'Zonder ontwikkelblok')),link('evaluatiedetail.html?id='+encodeURIComponent(e.id),'Evaluatie bekijken'));return c;});}catch(e){if(seq!==generation)return;reset('Gegevens konden niet worden geladen.');showMessage('Laden mislukt. Vernieuw de pagina.','danger');}}
document.addEventListener('DOMContentLoaded',async()=>{try{if(!await requireAuth())return;[teams,players,blocks]=await Promise.all([all('teams','id,name,season'),all('players','id,team_id,first_name,last_name,active'),all('development_blocks','id,team_id,name')]);options('teamSelect','Selecteer een team',teams.map(t=>[t.id,t.name+' · '+t.season]));el('teamSelect').disabled=false;el('teamSelect').addEventListener('change',teamChanged);el('playerSelect').addEventListener('change',refresh);el('blockSelect').addEventListener('change',refresh);const manage=link('huiswerk.html','Alle huiswerkopdrachten beheren');manage.id='manageHomeworkLink';el('homeworkContainer').before(manage);el('addHomeworkButton').addEventListener('click',()=>location.assign(hwUrl({new:'1'})));el('addGoalButton').addEventListener('click',()=>location.assign(url({new:'1'})));const params=new URLSearchParams(location.search),requested=players.find(p=>p.id===params.get('player'));if(requested)el('teamSelect').value=requested.team_id;else if(teams.some(t=>t.id===params.get('team')))el('teamSelect').value=params.get('team');else if(teams.length===1)el('teamSelect').value=teams[0].id;teamChanged();if(requested){el('playerSelect').value=requested.id;refresh();}}catch(e){showMessage('Selecties konden niet worden geladen.','danger');}});
})();
