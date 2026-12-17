// DCG Player Development - centrale grafiekmodule
(() => {
  'use strict';
  const colors = ['#ec4899','#60a5fa','#4ade80','#fbbf24','#a78bfa'];
  const instances = new WeakMap();
  async function load(playerId) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(playerId)) throw new Error('Ongeldige speelster.');
    const client = supabaseClient;
    async function all(query) {
      const rows = [];
      for(let offset=0;;offset+=500) {
        const {data,error}=await query().range(offset,offset+499);
        if(error) throw error;
        rows.push(...data);
        if(data.length<500) return rows;
      }
    }
    const {data:player,error}=await client.from('players').select('id,team_id').eq('id',playerId).maybeSingle();
    if(error) throw error;
    if(!player) throw new Error('Speelster niet gevonden of geen toegang.');
    // RLS bepaalt welke teamevaluaties zichtbaar zijn; geen filter op de beoordelaar.
    const [criteria,blocks,evaluations]=await Promise.all([
      all(()=>client.from('criteria').select('id,name,category,sort_order,active').eq('team_id',player.team_id).order('sort_order').order('name').order('id')),
      all(()=>client.from('development_blocks').select('id,name,start_date,end_date,active').eq('team_id',player.team_id).order('start_date').order('id')),
      all(()=>client.from('evaluations').select('id,trainer_id,block_id,evaluation_date,created_at').eq('player_id',playerId).order('evaluation_date').order('created_at').order('id'))
    ]);
    const scores=[];
    for(let i=0;i<evaluations.length;i+=50) {
      const ids=evaluations.slice(i,i+50).map(e=>e.id);
      scores.push(...await all(()=>client.from('evaluation_scores').select('id,evaluation_id,criterion_id,score').in('evaluation_id',ids).order('id')));
    }
    // Namen alleen opvragen voor beoordelaars van de reeds zichtbare evaluaties.
    const names=new Map();
    const trainerIds=[...new Set(evaluations.map(e=>e.trainer_id).filter(Boolean))];
    for(let i=0;i<trainerIds.length;i+=100){
      try{
        const {data,error}=await client.from('profiles').select('id,full_name').in('id',trainerIds.slice(i,i+100));
        if(error)throw error;
        for(const p of data||[])if(typeof p.full_name==='string'&&p.full_name.trim())names.set(p.id,p.full_name.trim());
      }catch(err){console.warn('Naam beoordelaar niet beschikbaar',err?.code);}
    }
    // Naam is optioneel; het ontbreken ervan mag nooit de grafiek blokkeren.
    const withNames=evaluations.map(e=>({...e,trainer_name:names.get(e.trainer_id)||null}));
    return {player,criteria,blocks,evaluations:withNames,scores};
  }
  function scoreMap(model) {
    return new Map(model.scores.filter(s=>Number.isInteger(s.score)&&s.score>=1&&s.score<=5).map(s=>[`${s.evaluation_id}:${s.criterion_id}`,s.score]));
  }
  function latestPerBlock(model) {
    const result=new Map();
    for(const e of model.evaluations) result.set(e.block_id??null,e);
    return [...result.values()];
  }
  // Behoud datum in het label; onderscheid metingen op dezelfde datum.
  function evaluationLabel(model,e) {
    const group=model.evaluations.filter(x=>x.evaluation_date===e.evaluation_date&&(x.block_id??null)===(e.block_id??null));
    const sequence=group.length>1?' · meting '+(group.findIndex(x=>x.id===e.id)+1):'';
    return e.evaluation_date+(e.trainer_name?' · '+e.trainer_name:'')+sequence;
  }
  function radarData(model, evaluationIds, category=null) {
    const map=scoreMap(model);
    const selected=model.evaluations.filter(e=>evaluationIds.includes(e.id));
    const criteria=model.criteria.filter(c=>(!category||c.category===category)&&(c.active||model.scores.some(s=>s.criterion_id===c.id)));
    return {labels:criteria.map(c=>c.name),datasets:selected.map((e,i)=>({label:`${model.blocks.find(b=>b.id===e.block_id)?.name??'Zonder ontwikkelblok'} · ${evaluationLabel(model,e)}`,data:criteria.map(c=>map.get(`${e.id}:${c.id}`)??null),borderColor:colors[i%colors.length],backgroundColor:colors[i%colors.length]+'22',pointRadius:3,spanGaps:false,fill:criteria.length>=3&&criteria.every(c=>map.has(`${e.id}:${c.id}`))}))};
  }
  function historyData(model,criterionId) {
    const map=scoreMap(model);
    return {labels:model.evaluations.map(e=>e.evaluation_date),datasets:[{label:model.criteria.find(c=>c.id===criterionId)?.name??'Criterium',data:model.evaluations.map(e=>map.get(`${e.id}:${criterionId}`)??null),borderColor:colors[0],pointRadius:4,spanGaps:false,tension:0}]};
  }
  function destroy(canvas) {instances.get(canvas)?.destroy();instances.delete(canvas);}
  function render(canvas,type,data) {
    if(!['radar','line'].includes(type)) throw new Error('Onbekend grafiektype.');
    if(typeof window.Chart!=='function') throw new Error('Chart.js is niet geladen.');
    destroy(canvas);
    const ticks={stepSize:1,color:'#a1a1b0'};
    const grid={color:'#ffffff22'};
    const chart=new window.Chart(canvas,{type,data,options:{responsive:true,maintainAspectRatio:true,plugins:{legend:{labels:{color:'#eeeeee'}}},scales:type==='radar'?{r:{min:0,max:5,ticks:{...ticks,callback:v=>v===0?'':v,backdropColor:'transparent'},grid,angleLines:grid,pointLabels:{color:'#eeeeee'}}}:{y:{min:1,max:5,ticks,grid},x:{ticks:{color:'#a1a1b0'},grid}}}});
    instances.set(canvas,chart);return chart;
  }
  window.DCGCharts=Object.freeze({load,latestPerBlock,radarData,historyData,render,destroy});
})();
