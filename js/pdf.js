(() => {
'use strict';
function ready(){return typeof window.jspdf?.jsPDF==='function' && typeof new window.jspdf.jsPDF().autoTable==='function' && typeof window.Chart==='function' && !!window.DCGCharts;}
function create(model){
 if(!ready())throw new Error('PDF-bibliotheken ontbreken');
 const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4'});let y=43;
 doc.setProperties({title:'DCG - Ontwikkelrapport',author:'DCG Player Development'});
 function room(h){if(y+h>275){doc.addPage();y=43;}}
 function table(title,head,body){room(22);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(190,24,93);const lines=doc.splitTextToSize(title,180);doc.text(lines,15,y);y+=lines.length*5+2;doc.autoTable({startY:y,margin:{top:43,bottom:22,left:15,right:15},head:[head],body,theme:'grid',headStyles:{fillColor:[190,24,93]},styles:{fontSize:9,overflow:'linebreak'},rowPageBreak:'avoid',didParseCell:({cell,column,section})=>{if(section==='body'&&head[column.index]==='Verschil'){const n=Number(cell.raw);if(n>0)cell.styles.textColor=[21,128,61];if(n<0)cell.styles.textColor=[185,28,28];}}});y=doc.lastAutoTable.finalY+10;}
 function graph(s){room(112);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(190,24,93);const lines=doc.splitTextToSize(s.title,180);doc.text(lines,15,y);y+=lines.length*5+2;const canvas=document.createElement('canvas');canvas.width=1100;canvas.height=600;const radar=s.kind==='radar';const ticks={color:'#374151',stepSize:1};const grid={color:'#d1d5db'};const chart=new Chart(canvas,{type:s.kind,data:JSON.parse(JSON.stringify(s.data)),options:{responsive:false,animation:false,plugins:{legend:{labels:{color:'#111827',font:{size:13}}}},scales:radar?{r:{min:0,max:5,ticks:{...ticks,callback:v=>v===0?'':v},grid,angleLines:grid,pointLabels:{color:'#111827',font:{size:13},callback:l=>l.length>24?l.split(/\s+/).reduce((a,w)=>{if(!a.length||a.at(-1).length+w.length>23)a.push(w);else a[a.length-1]+=' '+w;return a;},[]):l}}}:{y:{min:1,max:5,ticks,grid},x:{ticks,grid}}}});try{doc.addImage(canvas.toDataURL('image/png'),'PNG',15,y,180,98);y+=108;}finally{chart.destroy();}}
 table('Rapportgegevens',['Onderdeel','Gegevens'],model.rows);for(const s of model.sections){if(s.kind)graph(s);else table(s.title,s.head,s.body);}
 const count=doc.getNumberOfPages();for(let i=1;i<=count;i++){doc.setPage(i);doc.setFillColor(17,17,23);doc.rect(0,0,210,29,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('DCG | PLAYER DEVELOPMENT',15,15);doc.setFontSize(10);doc.text('Individueel ontwikkelrapport',15,23);doc.setFillColor(236,72,153);doc.rect(0,29,210,2,'F');doc.setFontSize(9);doc.setTextColor(100);doc.text('DCG Player Development | Vertrouwelijk',15,288);doc.text(`${i} / ${count}`,195,288,{align:'right'});}
 return doc;
}
window.DCGPdf=Object.freeze({ready,create});
})();
