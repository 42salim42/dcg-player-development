(() => {
'use strict';
function ready(){
 try{return typeof window.jspdf?.jsPDF==='function'&&typeof new window.jspdf.jsPDF().autoTable==='function'&&typeof window.Chart==='function'&&!!window.DCGCharts;}
 catch{return false;}
}
async function loadLogo(){try{const img=new Image();img.src='assets/logo.png';await img.decode();const c=document.createElement('canvas');const ratio=Math.min(1,240/Math.max(img.naturalWidth,img.naturalHeight));c.width=Math.max(1,Math.round(img.naturalWidth*ratio));c.height=Math.max(1,Math.round(img.naturalHeight*ratio));c.getContext('2d').drawImage(img,0,0,c.width,c.height);return {data:c.toDataURL('image/png'),ratio:c.width/c.height};}catch{return null;}}
function create(model,logo=null){
 if(!ready())throw new Error('PDF-bibliotheken ontbreken');
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4',compress:true});let y=43;
 doc.setProperties({title:'DCG - Ontwikkelrapport',author:'DCG Player Development'});
 function room(h){if(y+h>275){doc.addPage();y=43;}}
 function heading(title,bodyHeight){
  doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(190,24,93);
  const lines=doc.splitTextToSize(title,180);
  room(lines.length*5+2+bodyHeight);
  doc.text(lines,15,y);y+=lines.length*5+2;
 }
 function table(title,head,body){
  heading(title,20);
  doc.autoTable({startY:y,margin:{top:43,bottom:22,left:15,right:15},head:[head],body,theme:'grid',headStyles:{fillColor:[190,24,93]},styles:{fontSize:9,overflow:'linebreak'},rowPageBreak:'avoid',didParseCell:({cell,column,section})=>{if(section==='body'&&head[column.index]==='Verschil'){const n=Number(cell.raw);if(n>0)cell.styles.textColor=[21,128,61];if(n<0)cell.styles.textColor=[185,28,28];}}});
  y=doc.lastAutoTable.finalY+10;
 }
 function graph(s){
  const height=s.kind==='radar'?98:65;heading(s.title,height+10);
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=s.kind==='radar'?545:361;
  const radar=s.kind==='radar',ticks={color:'#374151',stepSize:1},grid={color:'#d1d5db'};
  // Laat voldoende ruimte voor langere labels met meerdere beoordelaars.
  const legendFont=s.data.datasets.length>5?11:13;
  const chart=new window.Chart(canvas,{type:s.kind,data:JSON.parse(JSON.stringify(s.data)),options:{responsive:false,devicePixelRatio:1,animation:false,plugins:{legend:{labels:{color:'#111827',font:{size:legendFont}}}},scales:radar?{r:{min:0,max:5,ticks:{...ticks,callback:v=>v===0?'':v},grid,angleLines:grid,pointLabels:{color:'#111827',font:{size:13},callback:l=>l.length>24?l.split(/\s+/).reduce((a,w)=>{if(!a.length||a.at(-1).length+w.length>23)a.push(w);else a[a.length-1]+=' '+w;return a;},[]):l}}}:{y:{min:1,max:5,ticks,grid},x:{ticks,grid}}}});
  try{const ctx=canvas.getContext('2d');ctx.save();ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.restore();doc.addImage(canvas.toDataURL('image/jpeg',0.88),'JPEG',15,y,180,height,undefined,'FAST');y+=height+10;}finally{chart.destroy();}
 }
 table('Rapportgegevens',['Onderdeel','Gegevens'],model.rows);for(const s of model.sections){if(s.kind)graph(s);else table(s.title,s.head,s.body);}
 const count=doc.getNumberOfPages();for(let i=1;i<=count;i++){doc.setPage(i);doc.setFillColor(17,17,23);doc.rect(0,0,210,29,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('DCG | PLAYER DEVELOPMENT',15,15);if(logo){const w=Math.min(18,18*logo.ratio),h=w/logo.ratio;doc.addImage(logo.data,'PNG',195-w,5+(18-h)/2,w,h,'dcg-logo','FAST');}doc.setFontSize(10);doc.text('Individueel ontwikkelrapport',15,23);doc.setFillColor(236,72,153);doc.rect(0,29,210,2,'F');doc.setFontSize(9);doc.setTextColor(100);doc.text('DCG Player Development | Vertrouwelijk',15,288);doc.text(`${i} / ${count}`,195,288,{align:'right'});}
 return doc;
}
window.DCGPdf=Object.freeze({ready,create,loadLogo});
})();
