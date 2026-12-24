// PSDs de teste (quatro jeitos de montar a arte). Uso: node gerar-testes.js <pasta de saída>. Precisa de playwright e ag-psd.
const {chromium}=require('playwright'),fs=require('fs');
(async()=>{const b=await chromium.launch(),p=await b.newPage();await p.addScriptTag({path:require.resolve('ag-psd/dist/bundle.js')});
const r=await p.evaluate(async()=>{
 const A=window.agPsd,out={},FNT='DejaVu Sans';
 const cv=(w,h,f)=>{const c=document.createElement('canvas');c.width=Math.ceil(w);c.height=Math.ceil(h);f(c.getContext('2d'));return c;};
 const L=(name,x,y,w,h,f,ex={})=>({name,left:Math.round(x),top:Math.round(y),canvas:cv(w,h,f),...ex});
 const hex=c=>({r:parseInt(c.slice(1,3),16),g:parseInt(c.slice(3,5),16),b:parseInt(c.slice(5,7),16)});
 function T(text,x,y,s,color,bold,just='left',runs){ // y = linha de base
  const m=cv(1,1,()=>0).getContext('2d'),font=(bold?'bold ':'')+s+'px "'+FNT+'"';m.font=font;const ls=text.split('\n'),w=Math.max(...ls.map(l=>m.measureText(l).width)),x0=just==='center'?x-w/2:just==='right'?x-w:x;
  const c=cv(w+8,s*1.2*ls.length+s*.3,g=>{g.font=font;g.fillStyle=color;g.textAlign=just;ls.forEach((l,i)=>g.fillText(l,just==='center'?w/2+4:just==='right'?w+4:4,s+i*s*1.2));});
  // recorte justo, como o Photoshop
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let a=1e9,bb=1e9,e=0,f=0;for(let j=0;j<c.height;j++)for(let i=0;i<c.width;i++)if(d[(j*c.width+i)*4+3]){a=Math.min(a,i);e=Math.max(e,i);bb=Math.min(bb,j);f=Math.max(f,j);}
  const t=cv(e-a+1,f-bb+1,g=>g.drawImage(c,-a,-bb));
  return {name:text.replace(/\n/g,' '),left:Math.round(x0-4+a),top:Math.round(y-s+bb),canvas:t,text:{text:text.replace(/\n/g,'\r'),transform:[1,0,0,1,x,y],antiAlias:'smooth',style:{font:{name:bold?'DejaVuSans-Bold':'DejaVuSans'},fontSize:s,fillColor:hex(color)},paragraphStyle:{justification:just}}};}
 const rr=(g,x,y,w,h,r)=>{g.beginPath();g.roundRect(x,y,w,h,r);g.fill();};
 const NM=['Picanha Friboi\nMaturata','Cerveja Heineken\nLong Neck 330ml','Carvão Saiqui 3kg','Linguiça Seara\nSuína','Pão de Alho\nMezzani','Coca-Cola 2 Litros','Alcatra Maturata','Coração de Frango','Fraldinha Angus','Costela Bovina','Refrigerante\nGuaraná','Farofa Pronta'],PR=['69,99','5,99','21,99','14,75','9,99','8,49','69,98','45,99','59,90','27,99','6,79','4,99'];
 const foto=(w,h,i)=>g=>{g.fillStyle=`hsl(${i*47},65%,45%)`;rr(g,w*.25,h*.05,w*.5,h*.9,w*.1);g.fillStyle='#fff';g.fillRect(w*.25,h*.4,w*.5,h*.25);};
 const fundo=(W,H)=>[L('fundo',0,0,W,H,g=>{const q=g.createLinearGradient(0,0,0,H);q.addColorStop(0,'#7a1010');q.addColorStop(1,'#2a0505');g.fillStyle=q;g.fillRect(0,0,W,H);g.fillStyle='#ffffff18';for(let i=0;i<40;i++){g.beginPath();g.arc((i*277)%W,(i*431)%H,60,0,7);g.fill();}}),
   L('topo',W*.1,H*.03,W*.8,H*.1,g=>{g.fillStyle='#ffd500';rr(g,0,0,W*.8,H*.1,40);}),T('CANTINHO DO CHURRASCO',W/2,H*.09,W*.05,'#7a1010',true,'center')];
 const rod=(W,H)=>[T('Ofertas válidas de 14/12 a 20/12 ou enquanto durarem os estoques',W/2,H*.975,W*.02,'#ffffff',false,'center')];
 const sombra={dropShadow:[{enabled:true,present:true,showInDialog:true,blendMode:'multiply',color:{r:0,g:0,b:0},opacity:.5,useGlobalLight:false,angle:90,distance:{units:'Pixels',value:8},choke:{units:'Pixels',value:0},size:{units:'Pixels',value:14},antialiased:false,layerConceals:true}]};
 function prod(i,x,y,w,h,split){const n=NM[i%12],[a,c]=PR[i%12].split(',');const pt=h*.62;return [
   L('cartao',x,y,w,h,g=>{g.fillStyle='#fff';rr(g,0,0,w,h,24);},{effects:sombra}),
   L('foto '+(i+1),x+w*.2,y+h*.04,w*.6,h*.5,foto(w*.6,h*.5,i)),
   T(n,x+w/2,y+h*(n.includes('\n')?.61:.65),h*.055,'#222222',true,'center'),
   L('etiqueta',x+w*.1,y+h*.74,w*.8,h*.2,g=>{g.fillStyle='#ffd500';rr(g,0,0,w*.8,h*.2,18);}),
   ...(split?[T('R$',x+w*.17,y+h*.82,h*.055,'#c00000',true),T(a,x+w*.62,y+h*.9,h*.16,'#c00000',true,'right'),T(','+c,x+w*.625,y+h*.835,h*.075,'#c00000',true)]:[T('R$ '+PR[i%12],x+w/2,y+h*.875,h*.1,'#c00000',true,'center')])];}
 const save=(n,W,H,children)=>{const comp=cv(W,H,g=>{const d=(ls,ox=0,oy=0)=>ls.forEach(l=>l.children?d(l.children):g.drawImage(l.canvas,l.left,l.top));d(children);});
   const u8=new Uint8Array(A.writePsd({width:W,height:H,canvas:comp,children,imageResources:{resolutionInfo:{horizontalResolution:72,horizontalResolutionUnit:'PPI',widthUnit:'Inches',verticalResolution:72,verticalResolutionUnit:'PPI',heightUnit:'Inches'}}},{generateThumbnail:false,invalidateTextLayers:false}));let s='';for(let i=0;i<u8.length;i+=32768)s+=String.fromCharCode(...u8.subarray(i,i+32768));out[n]=btoa(s);};
 const grid=(W,H,c,r,cb)=>{const o=[],m=W*.04,x0=W*.05,y0=H*.16,w=(W*.9-m*(c-1))/c,h=(H*.77-m*(r-1))/r;for(let j=0;j<r;j++)for(let i=0;i<c;i++)o.push(cb(j*c+i,x0+i*(w+m),y0+j*(h+m),w,h));return o;};
 save('1-pastas',1080,1920,[...fundo(1080,1920),{name:'PRODUTOS',opened:true,children:grid(1080,1920,2,3,(i,...a)=>({name:'Produto '+(i+1),opened:false,children:prod(i,...a,true)}))},...rod(1080,1920)]);
 save('2-solto',2480,3508,[...fundo(2480,3508),...grid(2480,3508,3,4,(i,...a)=>prod(i,...a,false)).flat(),...rod(2480,3508)]);
 save('3-um-exemplo',1080,1350,[...fundo(1080,1350),{name:'Modelo de produto',children:prod(0,60,230,300,320,true)},...rod(1080,1350)]);
 save('4-vazio',1080,1350,[...fundo(1080,1350),L('painel',50,210,980,1050,g=>{g.fillStyle='#fff8e8';rr(g,0,0,980,1050,30);}),...rod(1080,1350)]);
 return out;});
for(const k in r)fs.writeFileSync(process.argv[2]+'/'+k+'.psd',Buffer.from(r[k],'base64'));await b.close();})().catch(e=>{console.error(e);process.exit(1)});
