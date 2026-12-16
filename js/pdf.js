(() => {
'use strict';
function ready(){return typeof window.jspdf?.jsPDF==='function' && typeof new window.jspdf.jsPDF().autoTable==='function' && typeof window.Chart==='function' && !!window.DCGCharts;}
function create(model){
 if(!ready()) throw new Error('PDF-bibliotheken zijn niet geladen.');
 const doc=new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
 doc.setProperties({title:'DCG - Proefrapport',author:'DCG Player Development'});
 doc.setFillColor(17,17,23);doc.rect(0,0,210,29,'F');doc.setTextColor(255);doc.setFont('helvetica','bold');doc.setFontSize(18);doc.text('DCG | PLAYER DEVELOPMENT',15,15);doc.setFontSize(10);doc.text('Individueel ontwikkelrapport - PROEF',15,23);doc.setFillColor(236,72,153);doc.rect(0,29,210,2,'F');
 doc.setTextColor(30);doc.setFontSize(12);doc.text('Rapportselectie',15,43);
 doc.autoTable({startY:48,margin:{left:15,right:15},head:[['Onderdeel','Selectie']],body:model.rows,theme:'grid',headStyles:{fillColor:[190,24,93]},styles:{fontSize:10,overflow:'linebreak'}});
 doc.autoTable({startY:doc.lastAutoTable.finalY+8,margin:{left:15,right:15},head:[['Geselecteerde rapportonderdelen (nog niet opgenomen)']],body:model.sections.map(s=>[s]),headStyles:{fillColor:[190,24,93]},styles:{fontSize:10}});
 const count=doc.getNumberOfPages();for(let i=1;i<=count;i++){doc.setPage(i);doc.setFontSize(9);doc.setTextColor(100);doc.text('DCG Player Development | Vertrouwelijk | PROEF',15,288);doc.text(`${i} / ${count}`,195,288,{align:'right'});}
 return doc;
}
window.DCGPdf=Object.freeze({ready,create});
})();
