"use strict";
const el = id => document.getElementById(id);
function node(tag, cls, value) {
    const n=document.createElement(tag); n.className=cls||'';
    if(value!=null)n.textContent=value;
    return n;
}
const dateLabel = d => d ? d.split('-').reverse().join('-') : '–';
const playerName = p => [p?.first_name,p?.last_name].filter(Boolean).join(' ') || 'Onbekende speelster';
let rows=[], teams=[], players=[], viewerId=null;
const authorNames=new Map();

async function loadOptions(table,fields){
    const all=[];
    for(let start=0;;start+=500){
        const {data,error}=await supabaseClient.from(table).select(fields).order('id').range(start,start+499);
        if(error)throw error;
        all.push(...data);
        if(data.length<500)return all;
    }
}

// Lees alleen namen van auteurs van evaluaties die de database al zichtbaar maakt.
// Bestaande RLS op profiles blijft volledig van kracht.
async function loadAuthorNames(){
    const ids=[...new Set(rows.map(r=>r.trainer_id).filter(Boolean))];
    for(let start=0;start<ids.length;start+=100){
        try{
            const {data,error}=await supabaseClient.from('profiles').select('id,full_name').in('id',ids.slice(start,start+100));
            if(error)throw error;
            for(const profile of data||[]){
                if(typeof profile.full_name==='string' && profile.full_name.trim())authorNames.set(profile.id,profile.full_name.trim());
            }
        }catch(error){console.warn('Naam van trainer niet beschikbaar',error?.code);}
    }
}
function authorLabel(r){
    const name=authorNames.get(r.trainer_id);
    if(r.trainer_id===viewerId)return name?name+' (jij)':'Jij';
    return name||'Andere trainer (naam niet beschikbaar)';
}
function options(id,label,values){
    const s=el(id),old=s.value;
    s.replaceChildren(new Option(label,''));
    for(const [key,name] of values)s.add(new Option(name,key));
    if([...s.options].some(o=>o.value===old))s.value=old;
}
function refreshOptions(){
    const team=el('teamFilter').value;
    const subset=rows.filter(r=>!team||r.players?.team_id===team);
    options('playerFilter','Alle speelsters',new Map(players.filter(p=>!team||p.team_id===team).map(p=>[p.id,playerName(p)])));
    options('blockFilter','Alle ontwikkelblokken',new Map(subset.map(r=>[r.block_id||'none',r.development_blocks?.name||'Zonder ontwikkelblok'])));
}
function render(){
    const t=el('teamFilter').value,p=el('playerFilter').value,b=el('blockFilter').value,
          f=el('dateFrom').value,u=el('dateTo').value;
    const filtered=rows.filter(r=>(!t||r.players?.team_id===t)&&(!p||r.player_id===p)&&(!b||(r.block_id||'none')===b)&&(!f||r.evaluation_date>=f)&&(!u||r.evaluation_date<=u));
    const q=new URLSearchParams();
    if(t)q.set('team',t);
    if(p)q.set('player',p);
    el('newEvaluationLink').href='evaluatie.html'+(q.size?'?'+q:'');
    el('resultCount').textContent=filtered.length+' evaluatie(s)';
    const list=el('evaluationList');
    list.replaceChildren();
    if(!filtered.length)list.append(node('p','panel muted','Geen evaluaties gevonden.'));
    for(const r of filtered){
        const card=node('article','panel');
        const author=node('p','mb-2','Beoordeeld door: '+authorLabel(r));
        card.append(
            node('h3','h5',playerName(r.players)),
            node('p','muted mb-2',[r.players?.teams?.name||'–',r.development_blocks?.name||'Zonder ontwikkelblok',dateLabel(r.evaluation_date)].join(' · ')),
            author,
            node('p','',(r.evaluation_scores?.[0]?.count??0)+' beoordeelde criteria')
        );
        const a=node('a','btn btn-dcg','Evaluatie bekijken');
        a.href='evaluatiedetail.html?id='+encodeURIComponent(r.id);
        card.append(a); list.append(card);
    }
}
document.addEventListener('DOMContentLoaded',async()=>{
    try{
        const user=await requireAuth();
        if(!user)return;
        viewerId=user.id;
        [teams,players]=await Promise.all([
            loadOptions('teams','id,name,season'),
            loadOptions('players','id,team_id,first_name,last_name')
        ]);
        // Geen filter op trainer_id: RLS bepaalt welke teamevaluaties zichtbaar zijn.
        for(let start=0;;start+=500){
            const {data,error}=await supabaseClient.from('evaluations')
                .select('id,player_id,trainer_id,block_id,evaluation_date,players(first_name,last_name,team_id,teams(name)),development_blocks(name),evaluation_scores(count)')
                .order('evaluation_date',{ascending:false}).order('created_at',{ascending:false}).order('id').range(start,start+499);
            if(error)throw error;
            rows.push(...data);
            if(data.length<500)break;
        }
        await loadAuthorNames();
        teams.sort((a,b)=>a.name.localeCompare(b.name,'nl')||String(a.season||'').localeCompare(String(b.season||''),'nl'));
        options('teamFilter','Alle teams',new Map(teams.map(t=>[t.id,[t.name,t.season].filter(Boolean).join(' · ')])));
        const params=new URLSearchParams(location.search),requestedPlayer=params.get('player'),requestedTeam=params.get('team');
        const chosenPlayer=players.find(p=>p.id===requestedPlayer);
        const chosenTeam=requestedTeam||chosenPlayer?.team_id;
        if(chosenTeam&&teams.some(t=>t.id===chosenTeam))el('teamFilter').value=chosenTeam;
        refreshOptions();
        if(requestedPlayer&&[...el('playerFilter').options].some(o=>o.value===requestedPlayer))el('playerFilter').value=requestedPlayer;
        el('teamFilter').addEventListener('change',()=>{refreshOptions();render();});
        for(const id of ['playerFilter','blockFilter','dateFrom','dateTo'])el(id).addEventListener('change',render);
        el('resetFilters').addEventListener('click',()=>{
            for(const id of ['teamFilter','playerFilter','blockFilter','dateFrom','dateTo'])el(id).value='';
            refreshOptions();render();
        });
        if((requestedTeam&&el('teamFilter').value!==requestedTeam)||(requestedPlayer&&el('playerFilter').value!==requestedPlayer)){
            el('evaluationList').textContent='Het gekozen team of de speelster is niet beschikbaar. Klik op Filters wissen.';
            el('resultCount').textContent='';
            return;
        }
        render();
    }catch(e){
        el('evaluationList').textContent='Evaluaties konden niet worden geladen.';
        console.error(e?.code||'load error');
    }
});
