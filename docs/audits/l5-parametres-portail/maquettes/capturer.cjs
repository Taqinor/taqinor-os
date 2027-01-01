// node capturer.cjs <Nom> [...] : rend la maquette, ecrit captures/<Nom>.png et liste ce qui deborde, les textes < 12 px, les boutons dores.
const {chromium}=require('playwright'),fs=require('fs'),path=require('path');
(async()=>{const b=await chromium.launch();
await Promise.all(process.argv.slice(2).map(async n=>{
 let s=fs.readFileSync(path.join(__dirname,n+'.dc.html'),'utf8');
 const [,w,h]=s.match(/"width":(\d+),"height":(\d+)/).map(Number);
 s=s.replace(/<script src="\.\/support\.js"><\/script>/,'').replace(/<x-dc>\s*<helmet>([\s\S]*?)<\/helmet>/,'$1').replace('</x-dc>','').replace(/<script type="text\/x-dc"[\s\S]*?<\/script>/,'');
 const p=await b.newPage({viewport:{width:w,height:h},deviceScaleFactor:1});
 await p.setContent(s,{waitUntil:'load',timeout:30000});await p.evaluate(()=>document.fonts.ready);
 const r=await p.evaluate(({w,h})=>{const t=e=>(e.innerText||e.getAttribute('aria-label')||e.tagName).trim().slice(0,40).replace(/\s+/g,' ');
  const dehors=[],coupe=[],petits=[],cibles=[];let dores=0;
  for(const e of document.body.querySelectorAll('*')){if(e.closest('svg'))continue;const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width)continue;
   if(r.right>w+1||r.bottom>h+1||r.left<-1||r.top<-1)dehors.push(t(e));
   if(e!==document.body&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)&&c.display!=='inline'&&e.clientWidth)coupe.push(t(e)+` ${e.scrollWidth}/${e.clientWidth} ${e.scrollHeight}/${e.clientHeight}`);
   if([...e.childNodes].some(x=>x.nodeType==3&&x.textContent.trim())&&parseFloat(c.fontSize)<12)petits.push(t(e));
   if(/^(BUTTON|A)$/.test(e.tagName)){if(c.backgroundColor==='rgb(226, 181, 74)')dores++;if(r.height<(w<500?44:36)&&c.display!=='inline')cibles.push(t(e)+' '+Math.round(r.height));}}
  return{dehors,coupe:coupe.slice(0,12),petits,dores,cibles,police:document.fonts.check('700 20px Archivo')}},{w,h});
 await p.screenshot({path:path.join(__dirname,'captures',n+'.png')});console.log(n,JSON.stringify(r))}));
await b.close()})()
