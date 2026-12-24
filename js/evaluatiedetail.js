"use strict";
const el = id => document.getElementById(id);
function node(tag, cls, value) {
    const n=document.createElement(tag); n.className=cls||'';
    if(value!=null)n.textContent=value;
    return n;
}
const dateLabel = d => d ? d.split('-').reverse().join('-') : '–';
const playerName = p => [p?.first_name,p?.last_name].filter(Boolean).join(' ') || 'Onbekende speelster';
const roleLabels = {owner:'Teameigenaar',head_coach:'Hoofdtrainer',assistant_coach:'Assistent-trainer'};
const validId = id => typeof id==='string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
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
// Gebruik uitsluitend scores van de reeds geautoriseerde, geopende evaluatie.
function appendEvaluationRadar(out,r,scores){
    const section=node('section','panel');
    section.append(node('h3','h5','Radargrafiek van deze evaluatie'));
    const status=node('p','muted small mb-3');
    status.setAttribute('role','status');
    section.append(status);
    const wrap=node('div','mx-auto w-100 mb-3');
    wrap.style.maxWidth='760px';
    const canvas=node('canvas','');
    canvas.id='evaluationRadar';
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label','Radargrafiek van de beoordeelde criteria in deze evaluatie. De exacte cijfers staan in de beoordelingen hieronder.');
    wrap.append(canvas);
    section.append(wrap);
    if(validId(r.players?.team_id)&&validId(r.player_id)){
        const link=node('a','btn btn-dcg','Bekijk volledige spelersontwikkeling');
        link.href='ontwikkeling.html?'+new URLSearchParams({team:r.players.team_id,player:r.player_id}).toString();
        section.append(link);
    }
    out.append(section);
    try{
        const api=window.DCGCharts;
        const valid=scores.filter(s=>validId(s.criterion_id)&&Number.isInteger(s.score)&&s.score>=1&&s.score<=5);
        if(!valid.length){
            wrap.hidden=true;
            status.textContent='Geen beoordeelde criteria beschikbaar voor de radargrafiek.';
            return;
        }
        if(!api||typeof window.Chart!=='function')throw new Error('Grafiekmodule niet geladen.');
        // Alleen beoordeelde criteria krijgen een as; ontbrekende scores worden niet als 0 getoond.
        const model={
            criteria:valid.map((s,i)=>({
                id:s.criterion_id,name:s.criteria?.name||'Criterium',
                category:s.criteria?.category||'Overig',sort_order:i,active:true
            })),
            blocks:r.development_blocks?.name&&r.block_id?[{id:r.block_id,name:r.development_blocks.name}]:[],
            evaluations:[{id:r.id,block_id:r.block_id??null,evaluation_date:r.evaluation_date}],
            scores:valid.map(s=>({evaluation_id:r.id,criterion_id:s.criterion_id,score:s.score}))
        };
        const data=api.radarData(model,[r.id]);
        status.textContent='Scores 1–5 · '+valid.length+' beoordeelde criteria. Niet-beoordeelde criteria zijn weggelaten.'+
            (valid.length<3?' Bij minder dan drie scores zie je alleen scorepunten of een lijn.':'');
        api.render(canvas,'radar',data);
    }catch(error){
        wrap.hidden=true;
        status.textContent='De radargrafiek kon niet worden weergegeven. De opgeslagen scores en feedback staan hieronder.';
        console.warn('Radargrafiek niet beschikbaar',error?.code||error?.message);
    }
}

document.addEventListener('DOMContentLoaded',async()=>{
    const out=el('evaluationDetail');
    try{
        const user=await requireAuth();
        if(!user)return;
        const id=new URLSearchParams(location.search).get('id');
        if(!validId(id)){out.textContent='Ongeldige evaluatie.';return;}
        const {data:r,error}=await supabaseClient.from('evaluations')
            .select('id,player_id,trainer_id,version,block_id,evaluation_date,strengths,improvement_points,future_goal,future_perspective,personal_message,players(first_name,last_name,team_id,teams(name)),development_blocks(name),evaluation_scores(score,comment,criterion_id,criteria(name,category,sort_order))')
            .eq('id',id).maybeSingle();
        if(error)throw error;
        if(!r){out.textContent='Evaluatie niet gevonden of geen toegang.';return;}
        let role=null,roleError=false;
        try{role=await getTeamRole(r.players?.team_id);}catch(e){roleError=true;console.warn('Teamrol niet beschikbaar',e?.code);}
        const author=await getAuthorLabel(r,user.id);
        const mayManage=canManageEvaluation(role,user.id,r)&&Number.isInteger(r.version)&&r.version>=1;
        out.replaceChildren();
        const info=node('section','panel');
        info.append(node('h3','h4',playerName(r.players)),
            node('p','muted mb-2',[r.players?.teams?.name||'–',r.development_blocks?.name||'Zonder ontwikkelblok',dateLabel(r.evaluation_date)].join(' · ')),
            node('p','mb-2','Beoordeeld door: '+author));
        if(role)info.append(node('p','small muted mb-3','Jouw rol: '+roleLabels[role]));
        if(!mayManage){
            const explanation=roleError?'Je teamrechten konden niet worden gecontroleerd. Vernieuw de pagina om acties te gebruiken.':role==='assistant_coach'&&r.trainer_id!==user.id?'Je kunt deze evaluatie bekijken. Alleen de oorspronkelijke assistent-trainer, een hoofdtrainer of de teameigenaar kan deze wijzigen of verwijderen.':'Wijzigen en verwijderen zijn niet beschikbaar.';
            info.append(node('p','small muted mb-3',explanation));
        }
        const actions=node('div','d-flex flex-wrap gap-2');
        if(mayManage){
            const edit=node('a','btn btn-dcg','Evaluatie wijzigen');
            edit.href='evaluatiewijzigen.html?id='+encodeURIComponent(id);
            const del=node('button','btn btn-outline-danger','Evaluatie verwijderen');
            del.type='button';
            actions.append(edit,del);
            initializeDeleteEvaluation(r,del);
        }
        // Bestaande koppelingen naar ontwikkeldoelen en huiswerk blijven beschikbaar voor teamtrainers.
        if(role){
            const goal=node('a','btn btn-outline-light','Ontwikkeldoel toevoegen');
            goal.href='ontwikkeldoelen.html?from=evaluation&new=1&player='+encodeURIComponent(r.player_id)+'&evaluation='+encodeURIComponent(r.id);
            const hw=node('a','btn btn-outline-light','Huiswerk toevoegen');
            hw.href='huiswerk.html?from=evaluation&new=1&player='+encodeURIComponent(r.player_id)+'&evaluation='+encodeURIComponent(r.id);
            actions.append(goal,hw);
            const next=node('a','btn btn-outline-light','Nieuwe evaluatie');
            next.href='evaluatie.html?team='+encodeURIComponent(r.players.team_id);
            actions.append(next);
        }
        if(actions.children.length)info.append(actions);
        out.append(info);
        const scores=[...(r.evaluation_scores||[])].sort((a,b)=>(a.criteria?.sort_order??0)-(b.criteria?.sort_order??0));
        appendEvaluationRadar(out,r,scores);
        const panel=node('section','panel');
        panel.append(node('h3','h5','Beoordelingen ('+scores.length+')'),node('p','muted','Alleen daadwerkelijk beoordeelde criteria worden getoond.'));
        const groups=new Map();
        for(const s of scores){
            const category=s.criteria?.category||'Overig';
            if(!groups.has(category))groups.set(category,[]);
            groups.get(category).push(s);
        }
        for(const [category,items] of groups){
            panel.append(node('h4','h6 accent mt-4',category));
            for(const s of items){
                const row=node('div','border-top py-3');
                row.append(node('div','fw-bold',(s.criteria?.name||'Criterium')+' — '+s.score+'/5'),node('div','muted',['','Onvoldoende','Verbetering nodig','Voldoende','Goed','Uitstekend'][s.score]||''));
                if(s.comment)row.append(node('p','mb-0 mt-2 text-break',s.comment));
                panel.append(row);
            }
        }
        out.append(panel);
        const feedback=node('section','panel');
        feedback.append(node('h3','h5','Persoonlijke feedback'));
        for(const [key,label] of Object.entries({strengths:'Sterke punten',improvement_points:'Verbeterpunten',future_goal:'Toekomstig doel',future_perspective:'Toekomstperspectief',personal_message:'Persoonlijke boodschap'})){
            const value=node('p','text-break',r[key]||'Niet ingevuld');
            value.style.whiteSpace='pre-wrap';
            feedback.append(node('h4','h6 accent mt-3',label),value);
        }
        out.append(feedback);
        if(new URLSearchParams(location.search).get('saved')==='1')showMessage('Evaluatie succesvol opgeslagen.','success');
    }catch(e){out.textContent='Evaluatie kon niet worden geladen.';console.error(e?.code||'load error');}
});

async function verifyDeleteAccess(r){
    const user=await requireAuth();
    if(!user)return false;
    const {data:current,error}=await supabaseClient.from('evaluations')
        .select('id,trainer_id,version,players(team_id)').eq('id',r.id).maybeSingle();
    if(error)throw error;
    if(!current)return false;
    const role=await getTeamRole(current.players?.team_id);
    if(!canManageEvaluation(role,user.id,current))return false;
    if(current.version!==r.version||current.trainer_id!==r.trainer_id||current.players?.team_id!==r.players?.team_id){
        const err=new Error('Evaluatie gewijzigd');err.code='P4090';throw err;
    }
    return true;
}
function initializeDeleteEvaluation(r,trigger){
    const modalEl=el('deleteEvaluationModal'),input=el('deleteEvaluationConfirm'),button=el('deleteEvaluationButton'),message=el('deleteEvaluationMessage');
    const modal=bootstrap.Modal.getOrCreateInstance(modalEl);
    let busy=false,blocked=false;
    function sync(){button.disabled=busy||blocked||input.value.trim()!=='VERWIJDEREN';}
    function block(text){blocked=true;trigger.disabled=true;message.textContent=text;}
    trigger.addEventListener('click',()=>{
        if(busy||blocked)return;
        input.value='';message.textContent='';
        el('deleteEvaluationSummary').textContent=playerName(r.players)+' — '+dateLabel(r.evaluation_date);
        sync();modal.show();
    });
    input.addEventListener('input',sync);
    modalEl.addEventListener('shown.bs.modal',()=>input.focus());
    modalEl.addEventListener('hide.bs.modal',event=>{if(busy)event.preventDefault();});
    button.addEventListener('click',async()=>{
        if(busy||blocked||input.value.trim()!=='VERWIJDEREN')return;
        busy=true;sync();message.textContent='Bezig met verwijderen…';
        try{
            // Hercontrole bij een rolwijziging of ingetrokken teamtoegang.
            if(!await verifyDeleteAccess(r)){
                block('Je hebt geen rechten meer om deze evaluatie te verwijderen. Vernieuw de pagina.');return;
            }
            const {data,error}=await supabaseClient.rpc('delete_evaluation',{p_evaluation_id:r.id,p_expected_version:r.version});
            if(error)throw error;
            if(data!==r.id)throw new Error('Onverwacht resultaat');
            blocked=true;location.replace('evaluaties.html');
        }catch(e){
            if(e.code==='P4090')block('Deze evaluatie is ondertussen gewijzigd. Sluit dit venster en vernieuw de pagina voordat je opnieuw probeert.');
            else if(e.code==='42501')block('Je hebt geen rechten om deze evaluatie te verwijderen. Vernieuw de pagina.');
            else if(e.code==='23503'){message.textContent='Verwijderen is niet mogelijk: er zijn gekoppelde ontwikkeldoelen of huiswerkopdrachten.';}
            else block('Verwijderen kon niet worden bevestigd. Sluit dit venster en vernieuw de pagina om de actuele status te controleren.');
        }finally{busy=false;sync();}
    });
}
