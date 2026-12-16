"use strict";
const el = id => document.getElementById(id);
function node(tag, cls, value) { const n=document.createElement(tag); n.className=cls||''; if(value!=null)n.textContent=value; return n; }
const dateLabel = d => d ? d.split('-').reverse().join('-') : '–';
const playerName = p => [p?.first_name,p?.last_name].filter(Boolean).join(' ') || 'Onbekende speelster';
document.addEventListener('DOMContentLoaded',async()=>{const out=el('evaluationDetail');try{if(!await requireAuth())return;const id=new URLSearchParams(location.search).get('id');if(!id||! /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)){out.textContent='Ongeldige evaluatie.';return;}const {data:r,error}=await supabaseClient.from('evaluations').select('id,player_id,version,evaluation_date,strengths,improvement_points,future_goal,future_perspective,personal_message,players(first_name,last_name,team_id,teams(name)),development_blocks(name),evaluation_scores(score,comment,criterion_id,criteria(name,category,sort_order))').eq('id',id).maybeSingle();if(error)throw error;if(!r){out.textContent='Evaluatie niet gevonden of geen toegang.';return;}out.replaceChildren();const info=node('section','panel');info.append(node('h3','h4',playerName(r.players)),node('p','muted',`${r.players?.teams?.name||'–'} · ${r.development_blocks?.name||'Zonder ontwikkelblok'} · ${dateLabel(r.evaluation_date)}`));const edit=node("a","btn btn-dcg","Evaluatie wijzigen");edit.href="evaluatiewijzigen.html?id="+encodeURIComponent(id);const actions=node('div','d-flex flex-wrap gap-2');const del=node('button','btn btn-outline-danger','Evaluatie verwijderen');del.type='button';const goal=node('a','btn btn-outline-light','Ontwikkeldoel toevoegen');goal.href='ontwikkeldoelen.html?from=evaluation&new=1&player='+encodeURIComponent(r.player_id)+'&evaluation='+encodeURIComponent(r.id);const hw=node('a','btn btn-outline-light','Huiswerk toevoegen');hw.href='huiswerk.html?from=evaluation&new=1&player='+encodeURIComponent(r.player_id)+'&evaluation='+encodeURIComponent(r.id);actions.append(edit,del,goal,hw);info.append(actions);out.append(info);initializeDeleteEvaluation(r,del);const scores=(r.evaluation_scores||[]).sort((a,b)=>(a.criteria?.sort_order??0)-(b.criteria?.sort_order??0));const panel=node('section','panel');panel.append(node('h3','h5',`Beoordelingen (${scores.length})`),node('p','muted','Alleen daadwerkelijk beoordeelde criteria worden getoond.'));const groups=new Map();for(const s of scores){const category=s.criteria?.category||'Overig';if(!groups.has(category))groups.set(category,[]);groups.get(category).push(s);}for(const [category,items] of groups){panel.append(node('h4','h6 accent mt-4',category));for(const s of items){const row=node('div','border-top py-3');row.append(node('div','fw-bold',`${s.criteria?.name||'Criterium'} — ${s.score}/5`),node('div','muted',['','Onvoldoende','Verbetering nodig','Voldoende','Goed','Uitstekend'][s.score]||''));if(s.comment)row.append(node('p','mb-0 mt-2 text-break',s.comment));panel.append(row);}}out.append(panel);const feedback=node('section','panel');feedback.append(node('h3','h5','Persoonlijke feedback'));for(const [key,label] of Object.entries({strengths:'Sterke punten',improvement_points:'Verbeterpunten',future_goal:'Toekomstig doel',future_perspective:'Toekomstperspectief',personal_message:'Persoonlijke boodschap'})){const value=node('p','text-break',r[key]||'Niet ingevuld');value.style.whiteSpace='pre-wrap';feedback.append(node('h4','h6 accent mt-3',label),value);}out.append(feedback);}catch(e){out.textContent='Evaluatie kon niet worden geladen.';console.error(e.code||'load error');}});

function initializeDeleteEvaluation(r, trigger) {
 const modalEl=el('deleteEvaluationModal'), input=el('deleteEvaluationConfirm'), button=el('deleteEvaluationButton'), message=el('deleteEvaluationMessage');
 const modal=bootstrap.Modal.getOrCreateInstance(modalEl);
 let busy=false, blocked=false;
 function sync(){button.disabled=busy||blocked||input.value.trim()!=='VERWIJDEREN';}
 trigger.addEventListener('click',()=>{input.value='';message.textContent='';blocked=false;el('deleteEvaluationSummary').textContent=playerName(r.players)+' — '+dateLabel(r.evaluation_date);sync();modal.show();});
 input.addEventListener('input',sync);
 modalEl.addEventListener('shown.bs.modal',()=>input.focus());
 modalEl.addEventListener('hide.bs.modal',event=>{if(busy)event.preventDefault();});
 button.addEventListener('click',async()=>{
  if(busy||blocked||input.value.trim()!=='VERWIJDEREN')return;
  busy=true;sync();message.textContent='Bezig met verwijderen…';
  try {
   const {data,error}=await supabaseClient.rpc('delete_evaluation',{p_evaluation_id:r.id,p_expected_version:r.version});
   if(error)throw error;
   if(data!==r.id)throw new Error('Onverwacht resultaat');
   blocked=true;location.replace('evaluaties.html');
  } catch(e){
   if(e.code==='P4090'){blocked=true;message.textContent='Deze evaluatie is ondertussen gewijzigd. Sluit dit venster en vernieuw de pagina voordat je opnieuw probeert.';trigger.disabled=true;}
   else if(e.code==='23503'){message.textContent='Verwijderen is niet mogelijk: er zijn gekoppelde ontwikkeldoelen of huiswerkopdrachten.';}
   else {blocked=true;trigger.disabled=true;message.textContent='Verwijderen kon niet worden bevestigd. Sluit dit venster en vernieuw de pagina om de actuele status te controleren.';}
  } finally {busy=false;sync();}
 });
}
