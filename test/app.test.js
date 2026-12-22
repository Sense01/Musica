// Testes da app num browser simulado (jsdom). Correr com: npm test
const {test,after}=require('node:test');
const wins=[];after(async()=>{await new Promise(r=>setTimeout(r,300));wins.forEach(w=>{try{w.close()}catch{}})});
const assert=require('node:assert/strict');
const fs=require('fs'),path=require('path');
const {JSDOM}=require('jsdom');
const {indexedDB}=require('fake-indexeddb');

const ROOT=path.join(__dirname,'..');
const HTML=fs.readFileSync(path.join(ROOT,'index.html'),'utf8').replace(/const GD_ID='[^']*'/,"const GD_ID='123-teste.apps.googleusercontent.com'");
const wait=ms=>new Promise(r=>setTimeout(r,ms));

// Abre a app. `deezer` responde às pesquisas JSONP do Deezer; `fetch` trata dos outros pedidos.
function boot({store={},deezer=()=>[],fetch,setup}={}){
  const w=new JSDOM(HTML,{runScripts:'dangerously',url:'https://sense01.github.io/Musica/',pretendToBeVisual:true,beforeParse(w){
    w.indexedDB=indexedDB;
    w.TextEncoder=TextEncoder;w.TextDecoder=TextDecoder;w.Blob=require('buffer').Blob;  // o jsdom não os traz
    for(const [k,v] of Object.entries(store))w.localStorage.setItem(k,JSON.stringify(v));
    w.HTMLMediaElement.prototype.play=()=>Promise.resolve();
    w.HTMLMediaElement.prototype.pause=()=>{};w.HTMLMediaElement.prototype.load=()=>{};
    w.matchMedia=()=>({matches:false});
    w.setTimeout=(st=>(f,ms,...a)=>st(f,ms>=12000?ms:Math.min(ms||0,20),...a))(w.setTimeout);  // acelera as esperas
    const ap=w.HTMLHeadElement.prototype.appendChild;
    w.HTMLHeadElement.prototype.appendChild=function(el){
      if(el.tagName==='SCRIPT'&&el.src){const u=new URL(el.src),cb=u.searchParams.get('callback');
        if(u.host==='api.deezer.com')setTimeout(()=>w[cb]&&w[cb]({data:deezer(u.searchParams.get('q'),u.pathname)}),1);
        else setTimeout(()=>el.onerror&&el.onerror(),1);
        return el}
      return ap.call(this,el)};
    let nb=0;w.__revoked=[];w.URL.createObjectURL=()=>'blob:t'+(++nb);w.URL.revokeObjectURL=u=>{w.__revoked.push(u)};  // o jsdom não os traz
    w.fetch=fetch||(()=>Promise.reject(new TypeError('Load failed')));
    if(setup)setup(w);
  }}).window;
  wins.push(w);return w}
// resposta do Drive com o ficheiro inteiro
const song=(body='mp3')=>Promise.resolve({ok:true,status:200,headers:{get:n=>n==='content-length'?String(body.length):'audio/mpeg'},json:async()=>({}),blob:async()=>new (require('buffer').Blob)([body],{type:'audio/mpeg'})});
const dz=(artist,title,img)=>({title,artist:{name:artist},album:{title:'Álbum',cover_big:img,cover_medium:img}});

test('o service worker não está vazio e usa a versão da app',()=>{
  const sw=fs.readFileSync(path.join(ROOT,'sw.js'),'utf8');
  assert.match(sw,/addEventListener\('fetch'/);
  const v=HTML.match(/Versão (\d+)/)[1];
  assert.match(sw,new RegExp(`drums-v${v}'`));
  assert.match(fs.readFileSync(path.join(ROOT,'README.md'),'utf8'),new RegExp(`Versão atual: \\*\\*${v}\\*\\*`));  // o README mostra a mesma versão
  assert.match(sw,/cache:'no-cache'/);  // vai sempre ver se há versão nova
});

test('nomes de ficheiro: o número inicial não é o artista',()=>{
  const w=boot();
  const p=n=>{const x=w.parseName('id000000000000001',n,'');return [x.artist,x.title]};
  assert.deepEqual(p('173 - &ME & Black Coffee - The Rapture'),['&ME & Black Coffee','The Rapture']);
  assert.deepEqual(p('01. Adele - Lovesong'),['Adele','Lovesong']);
  assert.deepEqual(p('Raye & Rudimental - Regardless (Official Audio)'),['Raye & Rudimental','Regardless (Official Audio)']);
  assert.deepEqual(p('Só o título'),['Google Drive','Só o título']);

});

test('capas: aceita o artista e o título certos, rejeita o resto',()=>{
  const w=boot();
  const x=n=>w.parseName('id000000000000001',n,'');
  const r=(a,t)=>[{a,t,l:'Álbum',img:'https://cdn/x.jpg'}];
  const ok=(n,a,t)=>!!w.pickArt(r(a,t),x(n),false);
  assert.ok(ok('Felipe & Rodrigo - Pós (Ao Vivo) #NoSentimento','Felipe e Rodrigo','Pós (Ao Vivo)'));
  assert.ok(ok('Kew - Deve ser la (Gilcastro)','Kew','Deve Ser IA'));  // pequena diferença no título
  assert.ok(ok('173 - &ME & Black Coffee - The Rapture','&ME, Black Coffee & Keinemusik','The Rapture'));
  assert.ok(!ok('Adele - Lovesong','The Cure','Lovesong'));  // artista errado
  assert.ok(!ok('Adele - Lovesong','Adele','Hello'));         // título errado

});

test('segurança: um endereço de capa com aspas nunca chega ao HTML',()=>{
  const w=boot();
  const bad="https://cdn/a.jpg' onerror='alert(1)";
  const safeUrl=w.eval('safeUrl');
  assert.equal(safeUrl(bad),'');
  assert.equal(safeUrl('https://cdn-images.dzcdn.net/images/cover/x/500x500-000000-80-0-0.jpg').length>0,true);
  assert.equal(w.pickArt([{a:'Adele',t:'Lovesong',img:bad}],w.parseName('i',"Adele - Lovesong",''),false),null);

});

test('pesquisa ignora acentos',()=>{
  const w=boot({store:{drive3:[{id:'id000000000000001',fn:'João Gustavo e Murilo - Pós',d:''}]}});
  w.eval("go('search')");
  const q=w.document.querySelector('#q');q.value='joao pos';q.dispatchEvent(new w.Event('input'));
  assert.equal(w.document.querySelectorAll('#res .row').length,1);

});

test('um ficheiro com erro: tenta outra vez, depois passa à seguinte e regista a causa',async()=>{
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''}))},
    fetch:u=>/id000000000000001/.test(u)?Promise.resolve({ok:false,status:404,json:async()=>({error:{message:'File not found'}})}):song()});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();
  await wait(400);
  assert.equal(w.eval('cur.title'),'S2');                                // depois da 2.ª tentativa passou à seguinte
  const log=w.localStorage.getItem('plog');
  assert.match(log,/S1 · o download falhou \(HTTP 404\) · Drive: HTTP 404 · File not found/);
  assert.equal(JSON.parse(log).length,1);
  assert.match(w.document.querySelector('#au').src,/^blob:/);            // a seguinte toca
});

test('capas automáticas: se o iTunes falha (como no iPhone), o Deezer resolve',async()=>{
  const files=['173 - Justin Bieber - Yummy (Lyric Video).mp3','Felipe & Rodrigo - Pós (Ao Vivo).mp3'].map((name,i)=>({id:'fileid00000000000'+i,name,mimeType:'audio/mpeg',createdTime:'2024-0'+(i+1)}));
  const w=boot({
    store:{cfg:{key:'KEY',folder:'FOLDER'}},
    deezer:q=>/Yummy/.test(q)?[dz('Justin Bieber','Yummy','https://dz/yummy.jpg')]:/Pós/.test(q)?[dz('Felipe e Rodrigo','Pós (Ao Vivo)','https://dz/pos.jpg')]:[],
    fetch:(u,o)=>/drive\/v3\/files\?/.test(u)?Promise.resolve({ok:true,json:async()=>({files})}):Promise.reject(new TypeError('Load failed')),
  });
  await wait(1500);
  const covers=JSON.parse(w.localStorage.getItem('covers')||'{}');
  assert.equal(covers['id:fileid000000000000'],'https://dz/yummy.jpg');
  assert.equal(covers['id:fileid000000000001'],'https://dz/pos.jpg');

});

test('a fila toca seguida: 6 músicas, cada uma acaba e a seguinte começa',async()=>{
  const w=boot({store:{drive3:[1,2,3,4,5,6].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''}))},fetch:()=>song()});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();await wait(20);
  const au=w.document.querySelector('#au'),seen=[w.eval('cur.title')];
  for(let k=0;k<5;k++){au.dispatchEvent(new w.Event('ended'));await wait(20);seen.push(w.eval('cur.title'))}
  assert.deepEqual(seen,['S1','S2','S3','S4','S5','S6']);
  assert.equal(w.eval('wantPlay'),true);
});

const LIB=['Raye & Rudimental - Regardless (Official Audio)','Raye - Escapism','Felipe & Rodrigo - Pós (Ao Vivo) #NoSentimento',
  'Grupo Menos É Mais, Simone Mendes - P do Pecado (Ao Vivo)','Simone Mendes - Erro Gostoso','Agir - Manto de Água (feat. Ana Moura)',
  'Ana Moura - Desfado','João Gustavo e Murilo, @matogrossoemathias - Postinho De Gasolina'].map((fn,i)=>({id:'id0000000000000'+String(i).padStart(2,'0'),fn,d:''}));

test('páginas de artista: juntam colaborações e participações, sem partir duplas',()=>{
  const w=boot({store:{drive3:LIB}});
  const n=k=>{const e=w.eval('artIdx').get(k);return e?e.songs.length:0};
  assert.equal(n('raye'),2);                 // «Raye & Rudimental» separa-se porque há músicas só da Raye
  assert.equal(n('rudimental'),1);
  assert.equal(n('simone mendes'),2);        // a solo + em colaboração com vírgula
  assert.equal(n('ana moura'),2);            // a solo + «(feat. Ana Moura)» no título
  assert.equal(n('felipe rodrigo'),1);       // dupla: fica junta
  assert.equal(n('felipe'),0);
  assert.equal(n('joao gustavo e murilo'),1);
  assert.ok(![...w.eval('artIdx').keys()].some(k=>k.includes('matogrosso')));  // «@…» não é artista
  w.eval("go('artist','Ana Moura')");
  assert.equal(w.document.querySelectorAll('#c .row').length,2);
});

test('pesquisa: mostra artistas e filtra os resultados por cantor',()=>{
  const w=boot({store:{drive3:LIB}});
  w.eval("go('search')");
  const q=w.document.querySelector('#q');q.value='moura';q.dispatchEvent(new w.Event('input'));
  const res=w.document.querySelector('#res');
  assert.match(res.textContent,/Ana Moura/);
  assert.equal(res.querySelectorAll('[data-v="artist"]').length,1);
  q.value='r';q.dispatchEvent(new w.Event('input'));
  const all=res.querySelectorAll('.row[data-i]').length;
  res.querySelector('[data-sa="raye"]').click();
  const only=[...res.querySelectorAll('.row[data-i] .meta span')].map(e=>e.textContent);
  assert.ok(only.length===2&&only.length<all);
  assert.ok(only.every(t=>/Raye/.test(t)));
});

test('leitor: tocar no nome do artista abre a página dele',()=>{
  const w=boot({store:{drive3:LIB}});
  w.eval("go('artist','Simone Mendes')");
  const row=[...w.document.querySelectorAll('#c .row')].find(r=>/P do Pecado/.test(r.textContent));row.click();
  w.document.querySelector('#sheet').classList.add('open');
  const links=[...w.document.querySelectorAll('#sA [data-art]')].map(e=>e.dataset.art);
  assert.deepEqual(links,['Grupo Menos É Mais','Simone Mendes']);
  assert.equal(w.document.querySelector('#sA').textContent,'Grupo Menos É Mais, Simone Mendes');  // o texto não muda
  w.document.querySelector('#sA [data-art="Grupo Menos É Mais"]').click();
  assert.equal(w.eval('view'),'artist');
  assert.equal(w.document.querySelector('#h').textContent,'Grupo Menos É Mais');
  assert.ok(!w.document.querySelector('#sheet').classList.contains('open'));  // o leitor fecha
  // participação no título aparece como «com …»
  w.eval("play(songs.findIndex(s=>/Manto/.test(s.title)),songs)");
  assert.match(w.document.querySelector('#sA').textContent,/Agir · com Ana Moura/);
});

test('fotos dos artistas: vêm do Deezer; sem foto, usa a capa de uma música',async()=>{
  const w=boot({store:{drive3:LIB,covers:{'id:id000000000000006':'https://dz/desfado.jpg'}},
    deezer:(q,p)=>!/artist/.test(p)?[]:q==='Simone Mendes'?[{name:'Simone Mendes',picture_big:'https://dz/simone.jpg'}]
      :q==='Ana Moura'?[{name:'Ana Moura',picture_big:'https://cdn/images/artist//500x500.jpg'}]  // o Deezer não tem foto
      :q==='Raye'?[{name:'RAYE',picture_big:'https://dz/raye.jpg'}]:q==='Rudimental'?[{name:'Rudimental',picture_big:"https://dz/r.jpg' onerror='x"}]:[]});  // a Raye tem foto; o endereço da Rudimental é inseguro
  w.eval("go('artists')");
  await wait(600);
  const ap=JSON.parse(w.localStorage.getItem('apics')||'{}');
  assert.equal(ap['simone mendes'],'https://dz/simone.jpg');
  assert.equal(ap['ana moura'],'');
  assert.equal(ap['raye'],'https://dz/raye.jpg');
  assert.equal(ap['rudimental'],'');
  const bgOf=k=>w.document.querySelector('[data-ak="'+k+'"]').getAttribute('style');
  assert.ok(w.document.querySelector('[data-ak="simone mendes"]').classList.contains('hasart'));
  w.eval("render()");
  assert.match(bgOf('simone mendes'),/dz\/simone\.jpg/);
  assert.match(bgOf('ana moura'),/dz\/desfado\.jpg/);  // capa de uma música dela
  assert.ok(!/onerror/.test(w.document.querySelector('#c').innerHTML));
});

test('fotos dos artistas: enquanto a foto não chega não mostra a capa de uma música (não troca duas vezes)',async()=>{
  let answer=null;
  const w=boot({store:{drive3:LIB,covers:{'id:id000000000000006':'https://dz/desfado.jpg'}},
    deezer:(q,p)=>{if(!/artist/.test(p))return[];if(q==='Ana Moura'){answer=true;return[{name:'Ana Moura',picture_big:'https://dz/ana.jpg'}]}return[]}});
  w.eval("go('artists')");
  const bgOf=k=>w.document.querySelector('[data-ak="'+k+'"]').getAttribute('style');
  assert.ok(!/desfado/.test(bgOf('ana moura')));  // ainda à espera: só o fundo de cor
  assert.ok(!w.document.querySelector('[data-ak="ana moura"]').classList.contains('hasart'));
  await wait(600);assert.ok(answer);
  const av=w.document.querySelector('[data-ak="ana moura"]');
  assert.ok(av.classList.contains('hasart')&&av.classList.contains('apin'));  // a foto entra com fade
  assert.ok(!/desfado/.test(bgOf('ana moura')));  // nunca passou pela capa da música
  w.eval("render()");assert.match(bgOf('ana moura'),/dz\/ana\.jpg/);
});

test('ecrã bloqueado: botões de música anterior e seguinte, sem ±10 s',async()=>{
  const hs={};
  const w=boot({store:{drive3:LIB},setup:w=>{
    w.MediaMetadata=function(o){Object.assign(this,o)};
    Object.defineProperty(w.navigator,'mediaSession',{value:{setActionHandler:(n,f)=>{hs[n]=f},setPositionState(){}},configurable:true})}});
  w.eval("play(0,songs)");await wait(50);
  assert.equal(typeof hs.nexttrack,'function');assert.equal(typeof hs.previoustrack,'function');
  assert.equal(hs.seekbackward,null);assert.equal(hs.seekforward,null);
  assert.equal(typeof hs.seekto,'function');
  const qi=w.eval('qi');hs.nexttrack();assert.equal(w.eval('qi'),qi+1);
  hs.previoustrack();assert.equal(w.eval('qi'),qi);
});

test('letras: só aceita a letra da mesma música, artista e duração',async()=>{
  const urls=[];
  const R=(id,artistName,trackName,duration,synced)=>({id,artistName,trackName,duration,syncedLyrics:synced?'[00:01.00]'+trackName+' '+id:null,plainLyrics:trackName+' '+id});
  const w=boot({store:{drive3:LIB},fetch:async u=>{urls.push(u);
    if(/\/api\/get/.test(u))return{ok:false,status:404,json:async()=>({})};
    if(/\/api\/search/.test(u))return{ok:true,status:200,json:async()=>[
      R(1,'Outro Artista','Regardless',200,true),     // artista errado
      R(2,'RAYE','Regardless Remix Party',200,true),  // título errado
      R(3,'RAYE','Regardless',260,true),              // outra versão: duração diferente
      R(4,'Raye & Rudimental','Regardless',201,true)]}; // a certa
    return Promise.reject(new TypeError('x'))}});
  w.eval("cur=songs.find(s=>/Regardless/.test(s.title));cur.du=200;go('lyrics')");
  await wait(300);
  assert.ok(urls.some(u=>/track_name=Regardless&/.test(u)));  // sem «(Official Audio)»
  assert.match(w.document.querySelector('#ly').textContent,/Regardless 4/);
  assert.ok(w.document.querySelector('#ly .ln[data-t="1"]'));  // com tempos
  // «letra errada»: passa à seguinte que condiz, sem tempos porque a duração é outra
  w.document.querySelector('#lyBad').click();await wait(300);
  assert.match(w.document.querySelector('#ly').textContent,/Regardless 3/);
  assert.ok(!w.document.querySelector('#ly .ln[data-t="1"]'));
  assert.match(w.document.querySelector('#ly').textContent,/outra duração/);
  assert.deepEqual(JSON.parse(w.localStorage.getItem('lyBad')),[4]);
  w.document.querySelector('#lyBad').click();await wait(300);
  assert.match(w.document.querySelector('#ly').textContent,/Não encontrei/);  // as erradas nunca aparecem
});

test('letras: acertar tempos linha a linha (as seguintes acompanham) e escrever um tempo exato',async()=>{
  const ly=Array.from({length:6},(_,i)=>`[00:${String(i*5).padStart(2,'0')}.00]L${i}`).join('\n');
  const w=boot({store:{drive3:LIB},fetch:async u=>/lrclib/.test(u)?{ok:true,status:200,json:async()=>[{id:5,artistName:'Ana Moura',trackName:'Desfado',duration:200,syncedLyrics:ly}]}:Promise.reject(new TypeError('x'))});
  w.Element.prototype.scrollIntoView=()=>{};Object.defineProperty(w.HTMLMediaElement.prototype,'duration',{get:()=>200,configurable:true});
  let ct=12;Object.defineProperty(w.HTMLMediaElement.prototype,'currentTime',{get:()=>ct,set:v=>{ct=v},configurable:true});
  w.eval("cur=songs.find(s=>s.title==='Desfado');cur.du=200;go('lyrics')");await wait(300);
  const $=q=>w.document.querySelector(q),on=()=>$('#ly .ln.on').textContent.replace(/^[\d:,–]+/,''),ts=()=>JSON.parse(w.eval('JSON.stringify(lyLines.map(l=>l.t))'));
  assert.equal(on(),'L2');
  $('#lyEdB').click();assert.ok($('#ly .lyh'));
  // a L1 começa afinal aos 8 s: a letra toda anda +3 s (introdução a mais)
  ct=8;$('#ly .ln[data-k="1"]').click();
  assert.deepEqual(ts(),[3,8,13,18,23,28]);
  // a L3 começa aos 20 s: a letra é mais rápida que a música (×1,2); entre a L1 e a L3 e depois esticam
  ct=20;$('#ly .ln[data-k="3"]').click();
  assert.deepEqual(ts(),[3,8,14,20,26,32]);
  assert.equal(ct,20);  // em modo de acerto, tocar não salta
  // tempo exato escrito à mão
  $('#ly [data-lt="5"]').click();const inp=$('#ly .lti');inp.value='0:31,5';inp.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Enter'}));
  assert.deepEqual(ts(),[3,8,14,20,25.8,31.5]);assert.equal($('#ly [data-lt="5"]').textContent,'0:31,5');
  $('#lyOk').click();ct=21;w.eval('lyIdx=-1;lyTick()');assert.equal(on(),'L3');
  // fica guardado: ao voltar a abrir, usa os tempos acertados
  w.eval("lyCache={};go('lib');go('lyrics')");await wait(100);
  assert.deepEqual(ts(),[3,8,14,20,25.8,31.5]);assert.match($('#ly').textContent,/acertados por ti/);
  $('#lyEdB').click();$('#lyRe').click();await wait(300);
  assert.deepEqual(ts(),[0,5,10,15,20,25]);  // repor original
});

test('letras: um salto na posição dada pelo iPhone não faz a letra saltar linhas, e fica registado',async()=>{
  const ly=Array.from({length:10},(_,i)=>`[00:${String(i*2).padStart(2,'0')}.00]L${i}`).join('\n');
  const w=boot({store:{drive3:LIB},fetch:async u=>/lrclib/.test(u)?{ok:true,status:200,json:async()=>[{id:5,artistName:'Ana Moura',trackName:'Desfado',duration:200,syncedLyrics:ly}]}:Promise.reject(new TypeError('x'))});
  w.Element.prototype.scrollIntoView=()=>{};const P=w.HTMLMediaElement.prototype;
  Object.defineProperty(P,'duration',{get:()=>200,configurable:true});Object.defineProperty(P,'paused',{get:()=>false,configurable:true});
  let ct=4.2,now=1000;Object.defineProperty(P,'currentTime',{get:()=>ct,set:v=>{ct=v},configurable:true});
  w.performance.now=()=>now;
  w.eval("cur=songs.find(s=>s.title==='Desfado');cur.du=200;go('lyrics')");await wait(300);
  const au=w.document.querySelector('#au'),on=()=>w.document.querySelector('#ly .ln.on').dataset.k;
  au.dispatchEvent(new w.Event('playing'));w.eval('lyIdx=-1;lyTick()');assert.equal(on(),'2');
  now+=1000;ct=11.2;  // passou 1 s, mas o iPhone diz que a música saltou 6 s
  w.eval('lyTick()');assert.equal(on(),'2');  // a letra segue o relógio: continua na mesma linha
  au.dispatchEvent(new w.Event('timeupdate'));
  assert.match(w.eval('plogs[0]'),/afastou-se \+6\.0 s/);
  // um salto pedido pelo utilizador volta a acertar o relógio
  w.document.querySelector('#ly .ln[data-k="7"]').click();au.dispatchEvent(new w.Event('seeked'));
  w.eval('lyTick()');assert.equal(on(),'7');
  // no modo de acerto, tocar numa linha usa o mesmo relógio
  now+=500;ct=99;w.document.querySelector('#lyEdB').click();w.document.querySelector('#ly .ln[data-k="8"]').click();
  assert.equal(w.eval('lyLines[8].t'),14.5);
});

test('letras: a frase atual enche-se ao ritmo da voz e as anteriores ficam marcadas',async()=>{
  const ly='[00:10.00]Frase curta\n[00:12.00]Uma frase bem mais comprida que demora a cantar\n[00:30.00]Fim';
  const w=boot({store:{drive3:LIB},fetch:async u=>/lrclib/.test(u)?{ok:true,status:200,json:async()=>[{id:5,artistName:'Ana Moura',trackName:'Desfado',duration:200,syncedLyrics:ly}]}:Promise.reject(new TypeError('x'))});
  w.Element.prototype.scrollIntoView=()=>{};Object.defineProperty(w.HTMLMediaElement.prototype,'duration',{get:()=>200,configurable:true});
  let ct=13.95;Object.defineProperty(w.HTMLMediaElement.prototype,'currentTime',{get:()=>ct,set:v=>{ct=v},configurable:true});
  w.eval("cur=songs.find(s=>s.title==='Desfado');cur.du=200;go('lyrics')");await wait(300);
  const on=w.document.querySelector('#ly .ln.on');
  assert.equal(on.dataset.k,'1');assert.ok(w.document.querySelector('#ly .ln[data-k="0"]').classList.contains('past'));
  // 2 s depois do início de uma frase de 47 letras (~4,2 s a cantar): perto de metade
  const lp=+on.style.getPropertyValue('--lp');assert.ok(lp>.4&&lp<.55,String(lp));
  ct=25;w.eval('lyTick()');assert.equal(+on.style.getPropertyValue('--lp'),1);  // a pausa antes da frase seguinte não atrasa o enchimento
});

test('letras: uma letra sem tempos pode ganhar tempos a tocar em cada linha',async()=>{
  const w=boot({store:{drive3:LIB},fetch:async u=>/lrclib/.test(u)?{ok:true,status:200,json:async()=>[{id:6,artistName:'Ana Moura',trackName:'Desfado',duration:200,plainLyrics:'A\nB\nC'}]}:Promise.reject(new TypeError('x'))});
  w.Element.prototype.scrollIntoView=()=>{};Object.defineProperty(w.HTMLMediaElement.prototype,'duration',{get:()=>200,configurable:true});
  let ct=4;Object.defineProperty(w.HTMLMediaElement.prototype,'currentTime',{get:()=>ct,set:v=>{ct=v},configurable:true});
  w.eval("cur=songs.find(s=>s.title==='Desfado');cur.du=200;go('lyrics')");await wait(300);
  w.document.querySelector('#lyEdB').click();
  w.document.querySelector('#ly .ln[data-k="0"]').click();ct=9.04;w.document.querySelector('#ly .ln[data-k="1"]').click();
  assert.deepEqual(JSON.parse(w.eval('JSON.stringify(lyLines.map(l=>l.t))')),[4,9,null]);
  assert.equal(w.document.querySelector('#ly .ln.on').dataset.k,'1');
});

test('letras: rejeita versões aceleradas/lentas e não arrisca tempos sem saber a duração',async()=>{
  const ly='[00:01.00]a\n[00:02.00]b';
  const res=[{id:1,artistName:'Ana Moura',trackName:'Desfado (Sped Up)',duration:150,syncedLyrics:ly},{id:2,artistName:'Ana Moura',trackName:'Desfado',duration:200,syncedLyrics:ly}];
  const w=boot({store:{drive3:LIB},fetch:async u=>/search/.test(u)?{ok:true,status:200,json:async()=>res}:{ok:false,status:404,json:async()=>({})}});
  w.Element.prototype.scrollIntoView=()=>{};
  w.eval("cur=songs.find(s=>s.title==='Desfado');cur.du=0");
  assert.equal(w.eval('lyScore(cur,'+JSON.stringify(res[0])+',150)'),-1);  // «Sped Up» nunca, mesmo com a duração igual
  const o=await w.eval("lrclib(songs.find(s=>s.title==='Desfado'))");  // a duração ainda não chegou
  assert.equal(o.id,2);assert.ok(o.noDur);
  assert.doesNotMatch(o.t,/\[00:/);  // sem tempos
  assert.match(o.note,/ainda não sei a duração/);
});

test('letras: sem artista conhecido, só com a mesma duração',async()=>{
  const lib=[{id:'id000000000000099',fn:'Só o título',d:''}];
  const w=boot({store:{drive3:lib},fetch:async u=>/search/.test(u)?{ok:true,status:200,json:async()=>[{id:9,artistName:'Qualquer',trackName:'Só o título',duration:300,plainLyrics:'outra'}]}:{ok:false,status:404,json:async()=>({})}});
  w.eval("cur=songs[0];cur.du=180;go('lyrics')");await wait(300);
  assert.match(w.document.querySelector('#ly').textContent,/Não encontrei/);
});

test('definições: o botão copia o prompt de downloads exatamente',async()=>{
  const w=boot();let copied=null;
  Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async t=>{copied=t}},configurable:true});
  w.eval("go('set')");
  w.document.querySelector('#cp').click();await wait(50);
  const expected=fs.readFileSync(path.join(__dirname,'prompt-yt-dlp.txt'),'utf8').replace(/\n$/,'');
  assert.equal(copied,expected);
  assert.match(w.document.querySelector('#toast').textContent,/copiado/);
});

// ---- Modo carro
const geo=w=>Object.defineProperty(w.navigator,'geolocation',{configurable:true,value:{watchPosition(ok,err){w.__geo={ok,err};return 7},clearWatch(){w.__geo=null}}});
const pos=(w,kmh,t)=>w.__geo.ok({coords:{speed:kmh/3.6,latitude:38.7,longitude:-9.1},timestamp:t});
const touch=(w,el,type,x,y)=>{const e=new w.Event(type,{bubbles:true});Object.defineProperty(e,type==='touchend'?'changedTouches':'touches',{value:[{clientX:x,clientY:y}]});el.dispatchEvent(e)};

test('modo carro manual: abre com 🚗, botões grandes funcionam, deslizar muda de música',()=>{
  const w=boot({store:{drive3:LIB}});
  w.eval("play(0,songs)");const first=w.eval('cur.title');
  w.document.querySelector('#carBtn').click();
  const car=w.document.querySelector('#car');
  assert.ok(car.classList.contains('on'));
  assert.equal(w.document.querySelector('#carT').textContent,first);
  car.querySelector('[data-a="next"]').click();
  assert.notEqual(w.eval('cur.title'),first);
  const second=w.eval('cur.title');
  touch(w,car,'touchstart',300,400);touch(w,car,'touchend',100,410);  // desliza para a esquerda: seguinte
  assert.notEqual(w.eval('cur.title'),second);
  assert.equal(w.document.querySelector('#carT').textContent,w.eval('cur.title'));
  w.document.querySelector('#carX').click();
  assert.ok(!car.classList.contains('on'));
});

test('modo carro: atalhos «Favoritas aleatório» e «Biblioteca aleatório»',()=>{
  const w=boot({store:{drive3:LIB,favs:['id000000000000006']}});
  w.eval('carMode(true)');
  w.document.querySelector('#carF').click();
  assert.equal(w.eval('cur.title'),'Desfado');   // única favorita
  assert.equal(w.eval('shuffle'),true);
  w.document.querySelector('#carL').click();
  assert.equal(w.eval('queue.length'),LIB.length);
});

test('modo carro automático: liga acima de 20 km/h, respeita o passageiro e desliga parado 3 min',()=>{
  const w=boot({store:{drive3:LIB,cfg:{key:'',folder:'',carAuto:true}},setup:geo});
  const on=()=>w.document.querySelector('#car').classList.contains('on');
  assert.ok(w.__geo,'começou a ver a localização');
  pos(w,15,0);pos(w,40,1000);assert.ok(!on());         // abaixo de 20 km/h e só uma leitura rápida
  pos(w,45,2000);assert.ok(on());                       // duas leituras seguidas acima de 20 km/h
  assert.match(w.document.querySelector('#carMode').textContent,/automático/);
  w.document.querySelector('#carX').click();            // passageiro sai à mão
  pos(w,50,3000);pos(w,50,4000);assert.ok(!on());       // não volta a abrir nesta viagem
  pos(w,0,5000);pos(w,0,5000+180000);                  // parado 3 minutos: viagem acabou
  pos(w,50,200000);pos(w,50,201000);assert.ok(on());    // nova viagem: volta a abrir
  pos(w,0,210000);pos(w,0,300000);assert.ok(on());      // parado só 1,5 min (semáforo): continua
  pos(w,0,390000);assert.ok(!on());                     // 3 min parado: desliga
});

test('modo carro automático: sem acesso à localização desliga a opção',()=>{
  const w=boot({store:{drive3:LIB,cfg:{key:'',folder:'',carAuto:true}},setup:geo});
  w.__geo.err({code:1});
  assert.equal(JSON.parse(w.localStorage.getItem('cfg')).carAuto,false);
  assert.equal(w.__geo,null);
});

test('modo carro automático: desligado por defeito (não pede a localização)',()=>{
  const w=boot({store:{drive3:LIB},setup:geo});
  assert.equal(w.__geo,undefined);
});

test('modo carro: botão Waze abre o Waze sem destino e não pausa a música',()=>{
  const w=boot({store:{drive3:LIB}});
  w.eval('carMode(true)');
  const a=w.document.querySelector('#carWaze');
  assert.equal(a.getAttribute('href'),'https://waze.com/ul');
  assert.equal(a.getAttribute('target'),'_blank');
  w.eval('wantPlay=false');
  a.addEventListener('click',e=>e.preventDefault());  // não sair da página no teste
  a.click();
  assert.equal(w.eval('wantPlay'),false);             // tocar no Waze não mexe na música
});

// ---- Excel de uma playlist (para o Prompt de Download)
// Lê um .xlsx «stored» (sem compressão) e devolve {nome: texto}
async function unzip(blob){const u=new Uint8Array(await blob.arrayBuffer()),dv=new DataView(u.buffer),out={};let p=0;
  while(dv.getUint32(p,true)===0x04034b50){const sz=dv.getUint32(p+18,true),nl=dv.getUint16(p+26,true),el=dv.getUint16(p+28,true);
    const name=new TextDecoder().decode(u.slice(p+30,p+30+nl));out[name]=new TextDecoder().decode(u.slice(p+30+nl+el,p+30+nl+el+sz));p+=30+nl+el+sz}
  return out}
const cells=xml=>[...xml.matchAll(/<row r="(\d+)">(.*?)<\/row>/g)].map(m=>[...m[2].matchAll(/<c r="([A-F])\d+"[^>]*><is><t[^>]*>(.*?)<\/t>/g)].reduce((o,c)=>(o[c[1]]=c[2],o),{}));
// hiperligações da folha: {célula: destino}
const links=z=>{const rel=Object.fromEntries([...z['xl/worksheets/_rels/sheet1.xml.rels'].matchAll(/Id="(\w+)"[^>]*Target="([^"]*)" TargetMode="External"/g)].map(m=>[m[1],m[2]]));
  return Object.fromEntries([...z['xl/worksheets/sheet1.xml'].matchAll(/<hyperlink ref="(\w+)" r:id="(\w+)"\/>/g)].map(m=>[m[1],rel[m[2]]]))};
const YTS='https://www.youtube.com/results?search_query=';
function bootXl(opts){const blobs=[];const w=boot({...opts,setup(w){w.URL.createObjectURL=b=>{blobs.push(b);return 'blob:x'};w.URL.revokeObjectURL=()=>{};w.HTMLAnchorElement.prototype.click=function(){blobs.name=this.download}}});return{w,blobs}}

test('excel: regras do prompt (colunas, caracteres estragados, datas ficam texto, zip válido)',async()=>{
  const w=boot();
  assert.equal(w.eval('crc32(new TextEncoder().encode("123456789"))'),0xCBF43926);
  assert.equal(w.eval('cleanCell("Don\\u0092t Stop\\u0085 \\u009fes")'),"Don't Stop... Yes");
  assert.equal(w.eval('xlName("AC/DC: Hits?")'),'AC-DC- Hits-');
  const k=u=>w.eval('plSource('+JSON.stringify(u)+')').k;
  assert.equal(k('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=1'),'sp');
  assert.equal(k('https://open.spotify.com/collection/tracks'),'spl');
  assert.equal(k('https://music.apple.com/pt/playlist/favoritas/pl.u-abc'),'am');
  assert.equal(k('https://music.youtube.com/playlist?list=PLabc123'),'yt');
  assert.equal(k('https://www.youtube.com/playlist?list=LL'),'ytl');
  assert.equal(k('https://www.deezer.com/pt/playlist/908622995'),'dz');
});

test('excel: playlist do Deezer gera o .xlsx com as 6 colunas e o link de pesquisa clicável',async()=>{
  const {w,blobs}=bootXl({deezer:(q,p)=>/tracks/.test(p)?[dz('Aragão','Viver'),dz('Artista X','2026-02-04 00:00:00'),{title:'Fado\u0092s & "+1"',artist:{name:'Mariza'}}]:[]});
  w.eval("go('xl')");w.document.querySelector('#xu').value='https://www.deezer.com/pt/playlist/123';w.document.querySelector('#xn').value='Fado';
  w.document.querySelector('#xg').click();await wait(200);
  assert.equal(blobs.name,'Fado.xlsx');assert.match(w.document.querySelector('#xm').textContent,/3 músicas/);
  const z=await unzip(blobs[0]);fs.writeFileSync('/tmp/drums-test.xlsx',Buffer.from(await blobs[0].arrayBuffer()));
  const rows=cells(z['xl/worksheets/sheet1.xml']);
  assert.deepEqual(rows[0],{A:'Título',B:'Artista',C:'Link YouTube (pesquisa)',D:'BPM',E:'Compasso',F:'Notas de ritmo'});
  assert.deepEqual(rows[1],{A:'Viver',B:'Aragão',C:YTS+'Arag%C3%A3o+Viver'});   // BPM, Compasso e Notas vazios
  assert.equal(rows[2].A,'2026-02-04 00:00:00');   // texto, não data
  assert.equal(rows[3].A,"Fado's &amp; \"+1\"");
  assert.equal(rows[3].C,YTS+"Mariza+Fado's+%26+%22%2B1%22");
  assert.deepEqual(links(z),{C2:rows[1].C,C3:rows[2].C,C4:rows[3].C});
  // cabeçalho sem negrito; só os links têm o estilo de letra azul
  const sheet=z['xl/worksheets/sheet1.xml'];assert.doesNotMatch(z['xl/styles.xml'],/<b\/>/);assert.match(z['xl/styles.xml'],/<color rgb="FF0000FF"\/>/);
  assert.deepEqual([...sheet.matchAll(/<c r="(\w+)"[^>]* s="1"/g)].map(m=>m[1]),['C2','C3','C4']);
  assert.equal((sheet.match(/<col /g)||[]).length,6);
  // o botão seguinte copia o prompt com o nome do ficheiro preenchido
  let copied='';Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async t=>{copied=t}},configurable:true});
  w.document.querySelector('#xp').click();await wait(20);
  assert.match(copied,/Lista de músicas: Fado\.xlsx/);assert.match(copied,/Musicas\/Fado/);
});

test('excel: Spotify (músicas de que gostei) com sessão iniciada',async()=>{
  const seen=[];
  const {w,blobs}=bootXl({store:{cfg:{spId:'CID'},sptok:{t:'TOK',exp:Date.now()+3e6}},fetch:(u,o)=>{seen.push([u,o&&o.headers&&o.headers.Authorization]);
    const page=/offset=50/.test(u)?{items:[{track:{name:'Song B',artists:[{name:'B1'}]}}],next:null}
      :{items:[{track:{name:'Song A',artists:[{name:'A1'},{name:'A2'}]}},{track:null}],next:'https://api.spotify.com/v1/me/tracks?offset=50&limit=50'};
    return Promise.resolve({ok:true,status:200,json:async()=>page})}});
  w.eval("go('xl')");w.document.querySelector('#xs').click();await wait(200);
  assert.equal(seen[0][0],'https://api.spotify.com/v1/me/tracks?limit=50');assert.equal(seen[0][1],'Bearer TOK');
  assert.equal(blobs.name,'Favoritas Spotify.xlsx');
  const rows=cells((await unzip(blobs[0]))['xl/worksheets/sheet1.xml']);
  assert.deepEqual(rows.slice(1),[{A:'Song A',B:'A1, A2',C:YTS+'A1%2C+A2+Song+A'},{A:'Song B',B:'B1',C:YTS+'B1+Song+B'}]);
});

test('excel: YouTube preenche o link e separa «Artista - Título»',async()=>{
  const {w,blobs}=bootXl({store:{cfg:{key:'KEY'}},fetch:u=>Promise.resolve({ok:true,status:200,json:async()=>/playlists\?/.test(u)?{items:[{snippet:{title:'Gostos 2026'}}]}
    :{items:[{snippet:{title:'Anitta - Envolver (Official Music Video)',videoOwnerChannelTitle:'AnittaVEVO',resourceId:{videoId:'abc'}}},
             {snippet:{title:'Deleted video',resourceId:{videoId:'x'}}},
             {snippet:{title:'Pós (Ao Vivo)',videoOwnerChannelTitle:'Felipe & Rodrigo - Topic',resourceId:{videoId:'def'}}}]}})});
  w.eval("go('xl')");w.document.querySelector('#xu').value='https://music.youtube.com/playlist?list=PLx';w.document.querySelector('#xg').click();await wait(200);
  assert.equal(blobs.name,'Gostos 2026.xlsx');
  const z=await unzip(blobs[0]),rows=cells(z['xl/worksheets/sheet1.xml']);
  assert.deepEqual(links(z),{C2:'https://www.youtube.com/watch?v=abc',C3:'https://www.youtube.com/watch?v=def'});
  assert.deepEqual(rows.slice(1),[{A:'Envolver',B:'Anitta',C:'https://www.youtube.com/watch?v=abc'},{A:'Pós (Ao Vivo)',B:'Felipe &amp; Rodrigo',C:'https://www.youtube.com/watch?v=def'}]);
});

test('excel: lista colada usa o link direto de vídeo, se a linha o tiver, e senão o de pesquisa',async()=>{
  const run=async txt=>{const {w,blobs}=bootXl();w.eval("go('xl')");w.document.querySelector('#xt').value=txt;w.document.querySelector('#xg').click();await wait(100);
    const z=await unzip(blobs[0]),rows=cells(z['xl/worksheets/sheet1.xml']).slice(1);assert.deepEqual(Object.values(links(z)),rows.map(r=>r.C));return rows};
  assert.deepEqual(await run('Ana Moura - Desfado - https://youtu.be/abc?t=3\nMariza - Chuva\nSó Título\ud800'),
    [{A:'Desfado',B:'Ana Moura',C:'https://youtu.be/abc?t=3'},{A:'Chuva',B:'Mariza',C:YTS+'Mariza+Chuva'},{A:'Só Título',C:YTS+'S%C3%B3+T%C3%ADtulo'}]);
  // colado de um destes Excel
  assert.deepEqual(await run('Título\tArtista\tLink YouTube (pesquisa)\tBPM\nViver\tAragão\thttps://www.youtube.com/watch?v=x-1&list=PL\t90\nHalo\tBeyoncé\t'+YTS+'x\t'),
    [{A:'Viver',B:'Aragão',C:'https://www.youtube.com/watch?v=x-1&amp;list=PL'},{A:'Halo',B:'Beyoncé',C:YTS+'Beyonc%C3%A9+Halo'}]);
});

// com o openpyxl instalado, confirma que um leitor a sério abre o ficheiro e vê a hiperligação
const PY=require('child_process').spawnSync('python3',['-c','import openpyxl']).status===0;
test('excel: o openpyxl abre o ficheiro e o C2 tem hiperligação',{skip:!PY&&'openpyxl não instalado'},async()=>{
  const {w,blobs}=bootXl();w.eval("go('xl')");w.document.querySelector('#xt').value='Aragão - Viver\nX - 2026-02-04';w.document.querySelector('#xg').click();await wait(100);
  const f=path.join(fs.mkdtempSync(path.join(require('os').tmpdir(),'drums-')),'t.xlsx');fs.writeFileSync(f,Buffer.from(await blobs[0].arrayBuffer()));
  const r=require('child_process').spawnSync('python3',['-c',`import sys,json,openpyxl
s=openpyxl.load_workbook(sys.argv[1]).active
c=s['C2']
print(json.dumps([[x.value for x in s[1]],s['A1'].font.b,c.value,c.hyperlink.target,c.font.color.rgb,s['A3'].value,s['A3'].data_type,[s[k+'2'].value for k in 'DEF']]))`,f],{encoding:'utf8'});
  fs.rmSync(path.dirname(f),{recursive:true});assert.equal(r.status,0,r.stderr);
  const u=YTS+'Arag%C3%A3o+Viver';
  assert.deepEqual(JSON.parse(r.stdout),[['Título','Artista','Link YouTube (pesquisa)','BPM','Compasso','Notas de ritmo'],false,u,u,'FF0000FF','2026-02-04','s',[null,null,null]]);
});

// ---- Excel para o Google Drive: a conta e a pasta são de cada pessoa
const DIR='PASTA0123456789abc',GDCFG={gdFolder:{id:DIR,name:'Listas'},gdMail:'eu@example.com'},GDTOK={t:'TOK',exp:Date.now()+3e6};
const SCOPE='https://www.googleapis.com/auth/drive.file';
// Drive simulado: guarda os ficheiros criados; `fail(u)` pode devolver um código de erro
function fakeDrive(fail=()=>0){const files=[],seen=[];
  const res=(status,j)=>({ok:status<400,status,json:async()=>j});
  return{files,seen,fetch:async(u,o={})=>{seen.push([u,o]);const c=fail(u);if(c)return res(c,{error:{message:'erro '+c}});
    if(/\/upload\//.test(u)){const t=Buffer.from(await o.body.arrayBuffer()),b=o.headers['Content-Type'].split('boundary=')[1],i=t.indexOf('PK\x03\x04');
      const meta=JSON.parse(t.subarray(0,i).toString().split('\r\n\r\n')[1].split('\r\n--')[0]);
      files.push({...meta,data:t.subarray(i,t.length-('\r\n--'+b+'--').length)});return res(200,{id:'n',webViewLink:'https://docs.google.com/spreadsheets/d/x/edit'})}
    if(/\/about\?/.test(u))return res(200,{user:{emailAddress:'eu@example.com'}});
    if(/\/files\?fields=id$/.test(u)&&o.method==='POST'){files.dir=JSON.parse(o.body);return res(200,{id:'NOVA'})}
    if(/\/files\/[^?]+\?/.test(u))return res(200,{id:u.match(/files\/([^?]+)/)[1],name:files.dir?files.dir.name:'Listas',capabilities:{canAddChildren:true}});
    return res(200,{files:files.map(f=>({name:f.name}))})}}}
const gera=(w,txt='Aragão - Viver',n='Fado')=>{w.eval("go('xl')");w.document.querySelector('#xt').value=txt;w.document.querySelector('#xn').value=n;w.document.querySelector('#xg').click()};
const ls=(w,k)=>JSON.parse(w.localStorage.getItem(k));

test('drive: com pasta escolhida, cria o Excel nela sem descarregar e não substitui um com o mesmo nome',async()=>{
  const d=fakeDrive(),{w,blobs}=bootXl({store:{cfg:GDCFG,gdtok:GDTOK},fetch:d.fetch});
  gera(w);w.document.querySelector('#xg').click();await wait(150);  // dois toques seguidos: um só envio
  assert.equal(d.files.length,1);assert.equal(blobs.length,0);
  assert.deepEqual([d.files[0].name,d.files[0].parents],['Fado.xlsx',[DIR]]);
  assert.ok(d.seen.every(([u,o])=>o.headers.Authorization==='Bearer TOK'));
  assert.equal(cells((await unzip(new (require('buffer').Blob)([d.files[0].data])))['xl/worksheets/sheet1.xml'])[1].A,'Viver');
  assert.match(w.document.querySelector('#xm').textContent,/1 música em «Fado\.xlsx»\. Guardado na pasta «Listas»/);
  assert.equal(w.document.querySelector('#xr a').href,'https://docs.google.com/spreadsheets/d/x/edit');
  w.document.querySelector('#xg').click();await wait(150);
  assert.deepEqual(d.files.map(f=>f.name),['Fado.xlsx','Fado (2).xlsx']);
});

test('drive: se o envio falhar, descarrega o ficheiro e diz porquê',async()=>{
  for(const [c,why] of [[404,/Escolhe-a outra vez/],[403,/erro 403/]]){
    const d=fakeDrive(()=>c),{w,blobs}=bootXl({store:{cfg:GDCFG,gdtok:GDTOK},fetch:d.fetch});gera(w);await wait(100);
    assert.equal(blobs.name,'Fado.xlsx');assert.match(w.document.querySelector('#xm').textContent,why)}
  const {w,blobs}=bootXl({store:{cfg:GDCFG,gdtok:GDTOK}});gera(w);await wait(100);
  assert.equal(blobs.name,'Fado.xlsx');assert.match(w.document.querySelector('#xm').textContent,/não respondeu/);
});

const hash=(w,o)=>w.history.replaceState(null,'','/Musica/#'+new URLSearchParams(o));
test('drive: sem sessão (ou expirada), guarda o Excel, passa pelo Google e envia no regresso',async()=>{
  for(const [gdtok,fail] of [[{t:'V',exp:1},()=>0],[GDTOK,()=>401]]){
    const a=bootXl({store:{cfg:GDCFG,gdtok},fetch:fakeDrive(fail).fetch});gera(a.w);await wait(100);
    const p=ls(a.w,'gdPend');assert.equal(p.act,'xl');assert.equal(p.r.rows[0].title,'Viver');assert.equal(a.blobs.length,0);
    const back=async h=>{const d=fakeDrive();const w=boot({store:{cfg:GDCFG,gdPend:p},fetch:d.fetch,setup(w){hash(w,h);w.HTMLAnchorElement.prototype.click=function(){d.down=this.download}}});await wait(150);return{w,d}};
    const ok=await back({state:p.state,access_token:'NOVO',expires_in:'3599',scope:SCOPE});
    assert.equal(ok.d.files[0].name,'Fado.xlsx');assert.equal(ls(ok.w,'gdtok').t,'NOVO');assert.equal(ok.w.location.hash,'');assert.equal(ls(ok.w,'gdPend'),null);
    const no=await back({state:p.state,error:'access_denied'});
    assert.equal(no.d.files.length,0);assert.equal(no.d.down,'Fado.xlsx');assert.match(no.w.document.querySelector('#xm').textContent,/não foi concluída/);
    const mau=await back({state:'outro',access_token:'X',scope:SCOPE});assert.equal(mau.d.seen.length,0);assert.equal(ls(mau.w,'gdtok'),null);  // resposta que a app não pediu
  }
});

test('drive: escolher a pasta na janela do Google, criar uma nova e deixar de enviar',async()=>{
  const d=fakeDrive();let cb,app;const {w}=bootXl({store:{gdtok:GDTOK},fetch:d.fetch});const $=s=>w.document.querySelector(s);
  const chain=o=>new Proxy(o,{get:(t,k)=>k in t?t[k]:(v=>{if(k==='setCallback')cb=v;if(k==='setAppId')app=v;return chain(t)})});
  w.gapi={load:(n,o)=>o.callback()};w.google={picker:{Action:{CANCEL:'cancel',PICKED:'picked'},ViewId:{FOLDERS:'f'},DocsView:function(){return chain({})},PickerBuilder:function(){return chain({build:()=>({setVisible(){}})})}}};
  w.eval("go('set')");assert.match($('#gdm').textContent,/Nenhuma pasta/);assert.equal($('#gdx'),null);
  $('#gdp').click();await wait(50);assert.equal(app,'123');cb({action:'picked',docs:[{id:DIR}]});await wait(50);
  assert.deepEqual(ls(w,'cfg').gdFolder,{id:DIR,name:'Listas'});assert.match($('#gdm').textContent,/«Listas» \(eu@example\.com\)/);
  w.prompt=()=>'Drums <1>';$('#gdn').click();await wait(50);
  assert.equal(ls(w,'cfg').gdFolder.id,'NOVA');assert.match($('#gdm').textContent,/Drums <1>/);
  $('#gdx').click();assert.equal(ls(w,'cfg').gdFolder,null);assert.equal(ls(w,'gdtok'),null);
  assert.ok(!('gdtok' in w.eval('backupData()').data));  // a sessão nunca vai na cópia de segurança
});

// área de transferência simulada: `read` devolve o texto ou rejeita
const clip=(w,read)=>Object.defineProperty(w.navigator,'clipboard',{value:{readText:read,writeText:async()=>{}},configurable:true});
const hoje=()=>{const d=new Date(),p=n=>String(n).padStart(2,'0');return 'Shazam '+p(d.getDate())+'-'+p(d.getMonth()+1)};

test('shazam: 5 linhas com 2 repetidas dão um Excel com 3 músicas',async()=>{
  const {w,blobs}=bootXl();clip(w,async()=>'Beyoncé - Halo\nRaye - Escapism (Remix)\nBEYONCE - halo\nRaye - Escapism\nRaye - escapism\n');
  w.eval("go('xl')");w.document.querySelector('#xz').click();await wait(100);
  assert.equal(blobs.name,hoje()+'.xlsx');
  const rows=cells((await unzip(blobs[0]))['xl/worksheets/sheet1.xml']);
  assert.deepEqual(rows.slice(1),[{A:'Halo',B:'Beyoncé',C:YTS+'Beyonc%C3%A9+Halo'},{A:'Escapism (Remix)',B:'Raye',C:YTS+'Raye+Escapism+(Remix)'},{A:'Escapism',B:'Raye',C:YTS+'Raye+Escapism'}]);  // o remix não é repetida
  const m=w.document.querySelector('#xm').textContent;assert.match(m,/^3 músicas/);assert.match(m,/2 repetidas/);
  assert.equal(w.document.querySelector('#xp').textContent,'Copiar prompt para este ficheiro');
});

test('shazam: leitura recusada, vazia ou sem músicas mostra a mensagem e foca a caixa; colar à mão também tira as repetidas',async()=>{
  for(const read of [()=>Promise.reject(new Error('NotAllowedError')),async()=>'',async()=>'https://example.com/']){
    const {w,blobs}=bootXl();clip(w,read);
    w.eval("go('xl')");w.document.querySelector('#xz').click();await wait(60);
    assert.equal(w.document.querySelector('#xm').textContent,'Corre primeiro o atalho Copiar Shazam');
    assert.equal(w.document.activeElement.id,'xt');assert.equal(blobs.length,0);
    w.document.querySelector('#xt').value='A - B\na - b';w.document.querySelector('#xg').click();await wait(60);
    assert.equal(blobs.name,hoje()+'.xlsx');assert.match(w.document.querySelector('#xm').textContent,/^1 música em .*1 repetida tirada/);
  }
});

test('shazam: os dois links de instalação apontam para atalhos assinados que estão no repositório',()=>{
  const w=boot();w.eval("go('xl')");
  const links=[...w.document.querySelectorAll('a[href$=".shortcut"]')];
  assert.deepEqual(links.map(a=>a.textContent),['Instalar atalho: Shazam para a Drums','Instalar atalho: Copiar Shazam']);
  for(const a of links)assert.equal(fs.readFileSync(path.join(ROOT,a.getAttribute('href'))).subarray(0,4).toString(),'AEA1');  // cabeçalho de um atalho assinado
});

test('sem rede: não salta músicas, regista uma vez e retoma a mesma quando a rede volta',async()=>{
  let net=false;
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''}))},
    fetch:()=>net?song():Promise.reject(new TypeError('Load failed'))});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();
  await wait(200);
  assert.equal(w.eval('cur.title'),'S1');                               // não passou à seguinte
  assert.equal(JSON.parse(w.localStorage.getItem('plog')).length,1);    // uma linha só
  assert.match(w.localStorage.getItem('plog'),/o download falhou · sem ligação ao Drive/);
  assert.match(w.document.querySelector('#tA').textContent,/rede voltar/);
  const before=w.eval('att');net=true;w.dispatchEvent(new w.Event('online'));await wait(80);
  assert.equal(w.eval('cur.title'),'S1');assert.ok(w.eval('att')>before);  // voltou a carregar a mesma música
  assert.equal(w.eval('waitNet'),null);assert.match(w.document.querySelector('#au').src,/^blob:/);
});

test('sem rede mas com a seguinte já guardada: passa a essa',async()=>{
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''}))}});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();
  w.eval("pre={id:queue[qi+1].id,u:'blob:seguinte',ctl:{abort(){}}}");
  w.document.querySelector('#au').dispatchEvent(new w.Event('error'));await wait(80);
  assert.equal(w.eval('cur.title'),'S2');assert.equal(w.eval('au.src'),'blob:seguinte');
});

// Leitor simulado: o tempo, a duração e o estado ficam nas mãos do teste; mudar a fonte volta ao 0:00, como num browser
function fakeAudio(w){const au=w.document.querySelector('#au');let t=0,src='';
  Object.defineProperty(au,'currentTime',{configurable:true,get:()=>t,set:v=>{t=v}});
  Object.defineProperty(au,'src',{configurable:true,get:()=>src,set:v=>{src=v;t=0}});
  Object.defineProperty(au,'duration',{configurable:true,value:300});
  Object.defineProperty(au,'readyState',{configurable:true,value:4});
  return au}

test('parou a meio sem erro: aos 150 s fica à espera, recarrega e volta aos 150 s',async()=>{
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''}))},
    fetch:()=>song(),
    setup(w){const st=w.setTimeout;w.setTimeout=(f,ms,...a)=>st(f,ms===15000?30:ms,...a)}});  // os 15 s passam depressa
  const au=fakeAudio(w);
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();await wait(20);
  assert.match(au.src,/^blob:/);
  au.currentTime=150;au.dispatchEvent(new w.Event('timeupdate'));
  const before=w.eval('att');
  au.dispatchEvent(new w.Event('waiting'));await wait(150);              // o tempo não anda
  assert.ok(w.eval('att')>before);                                       // voltou a carregar
  assert.equal(w.eval('cur.title'),'S1');                                // a mesma música
  assert.match(w.localStorage.getItem('plog'),/parou a meio/);
  assert.equal(au.currentTime,0);
  au.dispatchEvent(new w.Event('loadedmetadata'));
  assert.equal(au.currentTime,150);                                      // retoma no mesmo segundo
});

test('ao abrir sem rede: ▶ espera pela rede; com a rede de volta, ▶ toca a mesma música no mesmo segundo',async()=>{
  let net=false;
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),last:{id:'id000000000000002',t:150,q:[],qi:0}},
    fetch:()=>net?song():Promise.reject(new TypeError('Load failed'))});
  const au=fakeAudio(w);
  assert.equal(w.eval('cur.title'),'S2');
  w.document.querySelector('[data-a="play"]').click();await wait(150);
  assert.match(w.localStorage.getItem('plog'),/S2 · o download falhou · sem ligação ao Drive \(Load failed\) · o aparelho diz que (tem|está sem) rede · à espera da rede/);
  assert.ok(w.eval('waitNet'));
  let plays=0;w.HTMLMediaElement.prototype.play=()=>{plays++;return Promise.resolve()};
  net=true;const before=w.eval('att');
  w.document.querySelector('[data-a="play"]').click();await wait(20);
  assert.ok(w.eval('att')>before);                                       // voltou a carregar
  assert.equal(w.eval('waitNet'),null);                                  // deixou de esperar
  assert.equal(w.eval('cur.title'),'S2');assert.match(au.src,/^blob:/);
  assert.ok(plays>0);assert.equal(w.eval('wantPlay'),true);              // e toca
  au.dispatchEvent(new w.Event('loadedmetadata'));
  assert.equal(au.currentTime,150);                                      // no mesmo segundo
});

test('pausa durante a espera pela rede pára a espera',async()=>{
  const w=boot({store:{drive3:[1,2].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''}))}});
  const au=w.document.querySelector('#au');
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();
  au.dispatchEvent(new w.Event('error'));await wait(80);
  assert.ok(w.eval('waitNet'));
  Object.defineProperty(au,'paused',{configurable:true,value:false});
  w.eval('toggle()');
  assert.equal(w.eval('waitNet'),null);assert.equal(w.eval('wantPlay'),false);
});

test('Google sem CORS mas com rede: regista o bloqueio, não diz "sem ligação" e não salta',async()=>{
  let ok=false;
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''}))},
    fetch:(u,o)=>ok?Promise.resolve({ok:true,status:206,json:async()=>({})}):o&&o.mode==='no-cors'?Promise.resolve({type:'opaque',ok:false,status:0}):Promise.reject(new TypeError('Load failed'))});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();
  w.eval("pre={id:queue[qi+1].id,u:'blob:seguinte',ctl:{abort(){}}}");
  const au=w.document.querySelector('#au');const att0=w.eval('att');
  for(let i=0;i<3;i++){au.dispatchEvent(new w.Event('error'));await wait(80)}
  assert.ok(w.eval('att')>att0);                                         // o leitor tentou logo outra vez (não precisa de CORS)
  const log=w.localStorage.getItem('plog');
  assert.match(log,/o Google bloqueou ou limitou os downloads/);assert.doesNotMatch(log,/sem ligação/);
  assert.equal(JSON.parse(log).length,1);
  assert.equal(w.eval('cur.title'),'S1');assert.ok(w.eval('waitNet'));   // fica na mesma, à espera
  assert.match(w.document.querySelector('#tA').textContent,/Google limitou/);
});

test('depois de um bloqueio do Google: 30 min sem pré-carga nem leitura de etiquetas; etiquetas pedem só o início do ficheiro',async()=>{
  const seen=[];
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),cfg:{key:'KEY',tags:false}},
    fetch:(u,o)=>{seen.push(o||{});return o&&o.headers?Promise.reject(new TypeError('Load failed')):new Promise(()=>{})}});  // a música fica a descarregar
  w.eval("readTag({id:'id000000000000009'}).catch(()=>{})");await wait(20);
  assert.equal(seen[0].headers.Range,'bytes=0-524287');
  w.eval("driveCool=Date.now()+60000");
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();await wait(20);
  seen.length=0;w.eval('dlJob=null;prefetchNext()');
  assert.equal(w.eval('pre'),null);assert.equal(seen.length,0);
});

test('ao abrir a app: a música restaurada não descarrega nada nem toca até carregares em ▶',async()=>{
  const seen=[];
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),last:{id:'id000000000000002',t:42,q:[],qi:0},cfg:{key:'KEY',tags:false}},
    fetch:u=>{seen.push(u);return song()}});
  let plays=0;w.HTMLMediaElement.prototype.play=()=>{plays++;return Promise.resolve()};
  await wait(100);
  assert.equal(w.eval('cur.title'),'S2');
  assert.equal(seen.filter(u=>/alt=media/.test(u)).length,0);
  assert.equal(w.eval('wantPlay'),false);assert.equal(plays,0);
  assert.equal(JSON.parse(w.localStorage.getItem('last')).t,42);         // a posição guardada não se perde
});

test('bloqueio do Google com chave: volta a tentar pela API, nunca pelo download público (dá 403 no leitor)',async()=>{
  const seen=[];
  const w=boot({store:{drive3:[1,2].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),cfg:{key:'KEY',tags:false}},
    fetch:(u,o)=>{seen.push(u);return o&&o.mode==='no-cors'?Promise.resolve({type:'opaque'}):Promise.reject(new TypeError('Load failed'))}});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();await wait(150);
  assert.match(w.localStorage.getItem('plog'),/o Google bloqueou/);
  w.document.querySelectorAll('.row')[1].click();await wait(20);
  assert.ok(seen.some(u=>/files\/id000000000000001\?alt=media/.test(u))&&seen.some(u=>/files\/id000000000000002\?alt=media/.test(u)));
  assert.ok(seen.filter(u=>/drive|google/.test(u)).every(u=>/^https:\/\/www\.googleapis\.com\/drive\/v3\/files\//.test(u)),seen.join('\n'));
});

test('cada música: um só pedido para a memória, toca daí, a anterior é apagada e nada fica no aparelho',async()=>{
  const seen=[],cache={put:0,deleted:[]};
  const w=boot({store:{drive3:[1,2].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),cfg:{key:'KEY',tags:false},acIds:['x']},
    fetch:(u,o)=>{if(/alt=media/.test(u))seen.push([u,o]);return song()},
    setup(w){w.caches={open:async()=>({put:async()=>{cache.put++}}),delete:async n=>{cache.deleted.push(n);return true}}}});
  assert.deepEqual(cache.deleted,['drums-audio']);assert.equal(w.localStorage.getItem('acIds'),null);  // a cópia da v42 é apagada
  const au=w.document.querySelector('#au');
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();await wait(20);
  assert.equal(seen.length,1);assert.equal(seen[0][1].headers,undefined);  // um pedido, ficheiro inteiro
  const b1=au.src;assert.match(b1,/^blob:/);assert.equal(w.eval('curBlob'),b1);
  w.eval('nav(1)');await wait(20);
  assert.equal(w.eval('cur.title'),'S2');assert.equal(seen.length,2);
  assert.ok(w.__revoked.includes(b1));                                   // a anterior saiu da memória
  assert.equal(cache.put,0);
});

test('progresso do download à volta do botão de play; o anel fecha sempre o círculo; pausa a meio não cancela o download',async()=>{
  let release;const gate=new Promise(r=>release=r);
  const body={getReader(){let k=0;return{read:async()=>{k++;if(k===1)return{done:false,value:new Uint8Array(4)};if(k===2){await gate;return{done:false,value:new Uint8Array(6)}}return{done:true}}}}};
  const w=boot({store:{drive3:[1,2].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),cfg:{key:'KEY',tags:false}},
    fetch:()=>Promise.resolve({ok:true,status:200,headers:{get:n=>n==='content-length'?'10':'audio/mpeg'},body})});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();await wait(20);
  const b=w.document.querySelector('#mini [data-a="play"]');
  assert.ok(b.classList.contains('dl'));assert.equal(b.style.getPropertyValue('--dl'),'40');
  await wait(80);assert.match(b.querySelector('.ring .wv').getAttribute('d')||'',/^M[\d.]+ [\d.]+L/);  // onda desenhada à volta do botão
  assert.equal(b.querySelector('.pp').getAttribute('href'),'#i-pause');  // vai tocar quando acabar
  b.click();assert.equal(w.eval('wantPlay'),false);assert.ok(w.eval('dlJob'));  // pausa: o download continua
  assert.equal(b.querySelector('.pp').getAttribute('href'),'#i-play');
  release();await wait(20);
  assert.ok(b.classList.contains('dl'));                                 // download acabado: o anel ainda fecha o círculo
  await wait(1200);
  assert.ok(!b.classList.contains('dl'));assert.equal(w.eval('ringEnd'),false);
  const d=b.querySelector('.ring .wv').getAttribute('d').split('L'),[x0,y0]=d[0].slice(1).split(' ').map(Number),[x1,y1]=d[d.length-1].split(' ').map(Number);
  assert.ok(Math.hypot(x1-x0,y1-y0)<.5);                                 // a onda terminou no ponto de partida: círculo completoassert.match(w.document.querySelector('#au').src,/^blob:/);
  assert.equal(w.eval('wantPlay'),false);
});

test('nos últimos 30 s descarrega a seguinte para a memória e passa a ela sem novo pedido',async()=>{
  const seen=[];
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),cfg:{key:'KEY',tags:false}},fetch:u=>{if(/alt=media/.test(u))seen.push(u);return song()}});
  const au=fakeAudio(w);
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();await wait(20);
  au.currentTime=100;au.dispatchEvent(new w.Event('timeupdate'));assert.equal(w.eval('pre'),null);  // ainda cedo
  au.currentTime=280;au.dispatchEvent(new w.Event('timeupdate'));await wait(20);
  assert.equal(seen.length,2);assert.match(seen[1],/id000000000000002/);
  const nx=w.eval('pre.u');
  au.dispatchEvent(new w.Event('ended'));await wait(20);
  assert.equal(w.eval('cur.title'),'S2');assert.equal(au.src,nx);assert.equal(seen.length,2);
});

test('por defeito, tocar uma música faz um único download ao Drive (sem etiquetas nem pré-carga)',async()=>{
  const media=[];
  const w=boot({store:{drive3:[1,2,3].map(i=>({id:'id00000000000000'+i,fn:'A - S'+i,d:''})),cfg:{key:'KEY',folder:'F'},last:null},
    fetch:u=>{if(/alt=media/.test(u))media.push(u);return /alt=media/.test(u)?song():Promise.reject(new TypeError('Load failed'))}});
  w.eval("go('lib')");w.document.querySelectorAll('.row')[0].click();
  const au=w.document.querySelector('#au');
  await wait(20);
  for(const e of ['playing','progress','canplaythrough','pause'])au.dispatchEvent(new w.Event(e));
  await wait(300);
  assert.equal(media.length,1);assert.match(media[0],/files\/id000000000000001\?alt=media/);
});

test('quem tinha a leitura de etiquetas ligada fica com ela desligada na v44',()=>{
  const w=boot({store:{cfg:{key:'KEY',folder:'F',tags:true}}});
  assert.equal(w.eval('cfg.tags'),false);
});

test('resumo de novidades: a versão do resumo é a da app e tem texto',()=>{
  const w=boot();
  assert.equal(w.eval('APPV'),+HTML.match(/Versão (\d+)/)[1]);
  assert.ok(w.eval('NEWS.length')>0);
});

const swipe=(w,el,dx)=>{const ev=(t,x)=>el.dispatchEvent(new w.MouseEvent(t,{clientX:x,bubbles:true}));ev('pointerdown',300);ev('pointermove',300+dx);ev('pointerup',300+dx)};

test('resumo de novidades: vindo da v37 mostra só as desta versão; deslizar para a esquerda fecha e não volta',async()=>{
  const w=boot({store:{cfg:{key:'KEY'},seenVer:37}});await wait(150);
  const n=w.document.querySelectorAll('#news');assert.equal(n.length,1);
  assert.match(n[0].textContent,new RegExp('Novidades da versão '+w.eval('APPV')));
  assert.doesNotMatch(n[0].textContent,/versão 3[0-9]/);
  assert.match(n[0].textContent,/Desliza para a esquerda para fechar/);
  swipe(w,n[0],-30);assert.ok(w.document.querySelector('#news'));        // pouco: volta ao sítio
  swipe(w,n[0],60);assert.ok(w.document.querySelector('#news'));         // para a direita não fecha
  assert.equal(w.localStorage.getItem('seenVer'),'37');
  swipe(w,n[0],-150);await wait(400);
  assert.equal(w.document.querySelector('#news'),null);
  assert.equal(+w.localStorage.getItem('seenVer'),w.eval('APPV'));
  const w2=boot({store:{cfg:{key:'KEY'},seenVer:w.eval('APPV')}});await wait(60);
  assert.equal(w2.document.querySelector('#news'),null);                 // já visto: não volta a aparecer
});

test('cópia de segurança: guarda favoritos e tempos de letra, deixa as caches de fora e repõe',async()=>{
  const w=boot({store:{cfg:{key:'KEY'},favs:['a'],lyEdit:{x:[{t:1,s:'l'}]},covers:{c:'u'},sptok:'segredo'}});await wait(60);
  const b=JSON.parse(JSON.stringify(w.eval('backupData()')));
  assert.equal(b.app,'Drums');assert.equal(b.data.favs,'["a"]');assert.ok(b.data.lyEdit);assert.ok(b.data.cfg);
  assert.equal(b.data.covers,undefined);assert.equal(b.data.sptok,undefined);
  w.localStorage.clear();
  assert.equal(w.eval('restoreData')({app:'Outra',data:{favs:'[]'}}),false);
  assert.equal(w.eval('restoreData')(b),true);
  assert.equal(w.localStorage.getItem('favs'),'["a"]');assert.equal(w.localStorage.getItem('covers'),null);
});

test('manifesto tem id próprio, para o iPhone não confundir a Drums com outras apps web',()=>{
  const m=JSON.parse(fs.readFileSync(path.join(__dirname,'..','manifest.webmanifest'),'utf8'));
  assert.equal(m.id,'/Musica/');
});

test('resumo de novidades: numa instalação nova não aparece',async()=>{
  const w=boot();await wait(60);
  assert.equal(w.document.querySelector('#news'),null);
  assert.equal(+w.localStorage.getItem('seenVer'),w.eval('APPV'));
});

// ---- Ecrã de arranque
test('arranque: primeira abertura (ou APPV nova) mostra a versão completa; a seguir, com a mesma APPV, a curta',async()=>{
  const w=boot();
  const sp=w.document.querySelector('#splash');
  assert.ok(sp.classList.contains('full'));assert.equal(+w.localStorage.getItem('spVer'),w.eval('APPV'));
  const w2=boot({store:{spVer:w.eval('APPV')}});
  assert.ok(w2.document.querySelector('#splash').classList.contains('short'));
  const w3=boot({store:{spVer:w.eval('APPV')-1}});                       // depois de uma atualização: completa outra vez
  assert.ok(w3.document.querySelector('#splash').classList.contains('full'));
  assert.equal(w.document.querySelector('.sp-tag').textContent,'toca alto');
  assert.doesNotMatch(HTML.match(/@keyframes spslam\{[^\n]*/)[0],/blur/);  // letras sem filter:blur
});

test('arranque: sai quando a app está pronta',async()=>{
  const w=boot({store:{spVer:1}});await wait(120);
  assert.equal(w.document.querySelector('#splash'),null);
});

test('arranque: sai sempre, mesmo que a app nunca fique pronta (máximo de 5 s)',async()=>{
  const w=boot({setup(w){const st=w.setTimeout;w.__max=[];w.setTimeout=(f,ms,...a)=>{if(ms===5000){w.__max.push(f);return 0}return st(f,ms,...a)};
    Object.defineProperty(w,'splashReady',{configurable:true,get:()=>()=>{},set:()=>{}})}});  // a app nunca avisa que está pronta
  await wait(120);
  assert.ok(w.document.querySelector('#splash'));                        // passou o mínimo, mas a app não está pronta
  assert.equal(w.__max.length,1);
  w.__max[0]();await wait(60);                                           // 5 s: sai na mesma
  assert.equal(w.document.querySelector('#splash'),null);
});

test('arranque: tocar no ecrã salta a animação; o ícone voa para a capa do mini-leitor se estiver visível',async()=>{
  const w=boot({setup(w){Object.defineProperty(w,'splashReady',{configurable:true,get:()=>()=>{},set:()=>{}})}});
  const sp=w.document.querySelector('#splash'),ico=sp.querySelector('.sp-ico');
  const rect=(l,t,s)=>()=>({left:l,top:t,width:s,height:s,right:l+s,bottom:t+s,x:l,y:t});
  ico.getBoundingClientRect=rect(428,300,168);w.document.querySelector('#mArt').getBoundingClientRect=rect(20,680,42);
  sp.click();
  assert.ok(sp.classList.contains('out'));assert.ok(sp.classList.contains('fly'));
  assert.equal(ico.style.transform,'translate(-471px,317px) scale(0.25)');  // a partir das posições reais
  await wait(60);assert.equal(w.document.querySelector('#splash'),null);
});

test('arranque: sem sítio visível para o ícone, só dissolve',async()=>{
  const w=boot({setup(w){Object.defineProperty(w,'splashReady',{configurable:true,get:()=>()=>{},set:()=>{}})}});
  const sp=w.document.querySelector('#splash');sp.click();
  assert.ok(sp.classList.contains('out'));assert.ok(!sp.classList.contains('fly'));
});

// ---- v62: ouvir sem internet, aleatório inteligente e playlists sugeridas
const lib=n=>Array.from({length:n},(_,i)=>({id:'id'+String(i+1).padStart(15,'0'),fn:'Artista '+(i%6+1)+' - Música '+(i+1),d:''}));
const sid=i=>'id'+String(i).padStart(15,'0');
const J=x=>JSON.parse(JSON.stringify(x));  // valores da janela do jsdom → valores do node

test('downloads: fila com no máximo 2 ao mesmo tempo, falha volta a tentar, e depois toca sem rede a partir do aparelho',async()=>{
  let live=0,max=0,net=true;const tries={};
  const w=boot({store:{drive3:lib(5),cfg:{key:'KEY',tags:false}},fetch:async u=>{
    if(!/alt=media/.test(u))throw new TypeError('Load failed');if(!net)throw new TypeError('Load failed');
    const id=u.match(/files\/([^?]+)/)[1];tries[id]=(tries[id]||0)+1;live++;max=Math.max(max,live);await wait(5);live--;
    if(id===sid(2)&&tries[id]===1)return {ok:false,status:500,headers:{get:()=>null}};  // a 2.ª falha à primeira
    return song('mp3-'+id)}});
  await wait(30);w.eval('dqBack=1');
  w.eval("dqAdd(songs,'A descarregar a biblioteca')");
  assert.ok(w.document.querySelector('#dlbar'));                          // aparece a barra
  assert.equal(JSON.parse(w.localStorage.getItem('dlq')).ids.length,5);   // fila guardada (retoma se a app fechar)
  for(let i=0;i<100&&w.eval('dqOn()');i++)await wait(20);
  assert.equal(w.eval('dqOn()'),false);
  assert.ok(max<=2,'no máximo 2 downloads ao mesmo tempo (foram '+max+')');
  assert.equal(tries[sid(2)],2);                                         // tentou outra vez
  assert.equal(Object.keys(w.eval('offl')).length,5);
  assert.equal(JSON.parse(w.localStorage.getItem('dlq')).ids.length,0);
  w.eval("go('lib')");assert.equal(w.document.querySelectorAll('.row .off').length,5);  // marca nas linhas
  // sem rede: toca do aparelho, sem pedir nada ao Drive
  net=false;const before=Object.values(tries).reduce((a,b)=>a+b,0);
  w.document.querySelectorAll('.row')[0].click();await wait(40);
  assert.match(w.document.querySelector('#au').src,/^blob:/);
  assert.equal(Object.values(tries).reduce((a,b)=>a+b,0),before);
  assert.ok(!w.document.querySelector('#mini [data-a="play"]').classList.contains('dl'));  // sem anel de download
});

test('downloads: a fila que ficou a meio continua quando a app volta a abrir; depois de 4 falhas desiste e regista',async()=>{
  const got=[];
  const w=boot({store:{drive3:lib(3),cfg:{key:'KEY',tags:false},dlq:{ids:[sid(1),sid(3)],total:3,done:1,fail:[],label:'A descarregar «Treino»'}},
    fetch:async u=>{if(!/alt=media/.test(u))throw new TypeError('x');const id=u.match(/files\/([^?]+)/)[1];got.push(id);
      return id===sid(3)?{ok:false,status:500,headers:{get:()=>null}}:song()},setup(w){w.addEventListener('DOMContentLoaded',()=>w.eval('dqBack=1'))}});
  for(let i=0;i<150&&w.eval('dqOn()');i++)await wait(20);
  assert.ok(got.includes(sid(1)));assert.equal(got.filter(i=>i===sid(3)).length,4);
  assert.deepEqual(J(Object.keys(w.eval('offl'))),[sid(1)]);assert.deepEqual(J(w.eval('dq.fail')),[sid(3)]);
  assert.match(w.eval('plogs.join()'),/Download para o aparelho falhou/);
});

test('downloads: barra linear com a onda do anel (onda, folga e pista), pausa e cancelar',async()=>{
  let release;const gate=new Promise(r=>release=r);
  const w=boot({store:{drive3:lib(3),cfg:{key:'KEY',tags:false}},fetch:async u=>{if(!/alt=media/.test(u))throw new TypeError('x');await gate;return song()}});
  w.eval("dqAdd(songs,'A descarregar a biblioteca')");await wait(60);
  const bar=w.document.querySelector('#dlbar');
  assert.equal(bar.querySelector('#dlbT').textContent,'A descarregar a biblioteca');
  assert.match(bar.querySelector('#dlbS').textContent,/^1 de 3/);
  assert.match(bar.querySelector('.lbar .wv').getAttribute('d')||'',/^M[\d.]+ [\d.]+L/);  // segmento ondulado (ainda sem progresso)
  assert.match(bar.querySelector('.lbar .tr').getAttribute('d')||'',/^M/);
  // a onda é a do anel: mesma fase, amplitude 1,1 × 1,4 e comprimento de onda de 8 ciclos por volta
  const p=w.eval('barPaths(.5,0,300,false)');const ys=p.wv.match(/ [\d.]+(?=L|$)/g).map(Number);
  assert.ok(Math.max(...ys)-6<=1.55&&Math.max(...ys)-6>1.4);
  assert.match(p.tr,/^M/);assert.ok(+p.tr.slice(1).split(' ')[0]>150);   // a pista começa depois da onda, com folga
  bar.querySelector('#dlbP').click();assert.equal(w.eval('dqPaused'),true);assert.equal(bar.querySelector('#dlbT').textContent,'Downloads em pausa');
  bar.querySelector('#dlbP').click();assert.equal(w.eval('dqPaused'),false);
  w.confirm=()=>true;bar.querySelector('#dlbX').click();release();await wait(40);
  assert.equal(w.eval('dqOn()'),false);assert.equal(Object.keys(w.eval('offl')).length,0);
});

test('exportar .zip: um só ficheiro com a playlist, válido e com os nomes das músicas',async()=>{
  const w=boot({store:{drive3:lib(3),cfg:{key:'KEY',tags:false}},fetch:async u=>/alt=media/.test(u)?song('AUDIO'+u.slice(-3)):Promise.reject(new TypeError('x'))});
  await wait(20);w.eval("dqAdd(songs.slice(0,2),'x')");for(let i=0;i<60&&w.eval('dqOn()');i++)await wait(20);
  const Blob=require('buffer').Blob;
  const z=await w.eval("zipBlobs")([{name:'Treino/01 - A - Um.mp3',blob:new Blob(['abc'])},{name:'Treino/02 - B - Dois.mp3',blob:new Blob(['defg'])}]);
  const f=await unzip(z);assert.deepEqual(f,{'Treino/01 - A - Um.mp3':'abc','Treino/02 - B - Dois.mp3':'defg'});
  const u=new Uint8Array(await z.arrayBuffer()),dv=new DataView(u.buffer);
  assert.equal(dv.getUint32(14,true),0x352441c2);                         // CRC-32 de «abc»
  assert.equal(dv.getUint32(u.length-22,true),0x06054b50);
  // a partir das músicas guardadas: o menu oferece «Guardar em Ficheiros»
  w.eval("zipExport(songs,'Treino')");                                    // falta 1: pergunta o que fazer
  assert.match(w.document.querySelector('#mnh').textContent,/1 música ainda não está no aparelho/);
  [...w.document.querySelectorAll('#mni .mi')].find(b=>/Exportar já as 2/.test(b.textContent)).click();
  for(let i=0;i<50&&!/pronto/.test(w.document.querySelector('#mnh').textContent);i++)await wait(10);
  assert.match(w.document.querySelector('#mnh').textContent,/«Treino\.zip» pronto · 2 músicas/);
});

test('aleatório inteligente: segue a vibe (género, BPM, energia), nunca o mesmo artista seguido, e explora um pouco',async()=>{
  const songsN=40,store={drive3:Array.from({length:songsN},(_,i)=>({id:sid(i+1),fn:'Art'+(i%10)+' - M'+(i+1),d:''})),cfg:{key:'KEY',tags:false},feat:{}};
  for(let i=0;i<songsN;i++){const rock=i%10<5;store.feat[sid(i+1)]=rock?{v:1,g:['Rock'],bpm:140,en:.85,th:['festa']}:{v:1,g:['Clássica'],bpm:70,en:.2,th:['reflexao']}}
  const w=boot({store});w.eval('rnd=seeded(7)');
  const rock=t=>+t.replace(/\D+/,'')%10<5;  // Art0..Art4 são rock
  let same=0,cross=0,consec=0;
  for(let k=0;k<5;k++){const o=w.eval('smartMix(songs[0],songs.slice(1))');assert.equal(o.length,songsN);assert.equal(new Set(o.map(x=>x.id)).size,songsN);
    for(let i=1;i<o.length;i++){if(i<o.length*.75&&o[i].artist===o[i-1].artist)consec++;  // no fim pode só sobrar o mesmo artista
      rock(o[i].artist)===rock(o[i-1].artist)?same++:cross++}}
  assert.equal(consec,0);
  assert.ok(same/(same+cross)>.72,'transições dentro do mesmo estilo: '+same+'/'+(same+cross));
  assert.ok(cross>=4,'algumas transições exploram outro estilo');           // (ao acaso seriam ~50%)
  // o botão Aleatório usa-o; desligado nas definições volta ao aleatório puro
  w.eval("shuffle=true;play(0,songs.slice())");assert.equal(w.eval('queue.length'),songsN);
  assert.equal(w.eval("sim(songs[0],songs[0])>.9"),true);
  assert.ok(w.eval("sim(songs.find(x=>x.artist==='Art0'),songs.find(x=>x.artist==='Art1'))")>w.eval("sim(songs.find(x=>x.artist==='Art0'),songs.find(x=>x.artist==='Art7'))"));
});

test('temas das letras: melancolia, festa, romance e motivação (português, inglês e espanhol)',()=>{
  const w=boot(),th=t=>J(w.eval('themes')(t));
  assert.deepEqual(th('Hoje a saudade bateu, chorei sozinho no quarto vazio, as lágrimas não param, a tristeza fica, choro e choro, a dor não passa, sozinho outra vez esta noite fria'),['melancolia']);
  assert.ok(th('Hoje é festa, vamos dançar a noite toda, mais um copo, mais uma dose, a balada não para, dança comigo, sexta-feira, festa até de manhã').includes('festa'));
  assert.ok(th('I love you baby, my heart is yours, kiss me darling, together forever, love love love, you are my heart and my lover tonight and always').includes('romance'));
  assert.ok(th('Nunca desistas, levanta e luta, vais vencer, acredita no teu sonho, tens a força, a vitória é tua, conseguimos, guerreiro, de pé outra vez sem medo').includes('motivacao'));
  assert.deepEqual(th('la la la'),[]);                                   // letra curta demais
});

test('análise de uma música: género e BPM do Deezer, artistas parecidos e tema da letra',async()=>{
  const w=boot({store:{drive3:[{id:sid(1),fn:'Ana Moura - Desfado',d:''}],cfg:{key:'KEY',tags:false}},
    deezer:(q,path)=>/search/.test(path)?[{id:9,title:'Desfado',duration:200,artist:{id:5,name:'Ana Moura'},album:{id:7}}]:[{name:'Mariza'},{name:'Carminho'}],
    fetch:async u=>{if(/lrclib/.test(u))return {ok:true,status:200,json:async()=>[{id:1,trackName:'Desfado',artistName:'Ana Moura',duration:200,plainLyrics:'saudade saudade chorar sozinha lágrimas tristeza dor frio vazio adeus perdida no escuro cinzento triste '.repeat(2)}]};throw new TypeError('x')},
    setup(w){const ap=w.HTMLHeadElement.prototype.appendChild;w.HTMLHeadElement.prototype.appendChild=function(el){  // faixa e álbum (não são listas)
      if(el.tagName==='SCRIPT'&&/api\.deezer\.com\/(track|album)/.test(el.src)){const u=new URL(el.src),cb=u.searchParams.get('callback');
        setTimeout(()=>w[cb]&&w[cb](/track/.test(u.pathname)?{id:9,bpm:96.4,gain:-9.8,duration:200}:{genres:{data:[{name:'Fado'},{name:'World'}]}}),1);return el}
      return ap.call(this,el)}}});
  await w.eval('enrich(songs[0])');
  const f=J(w.eval('feat')[sid(1)]);
  assert.deepEqual(f.g,['Fado','World']);assert.equal(f.bpm,96);assert.equal(f.gain,-9.8);assert.ok(f.en>.2&&f.en<.6);
  assert.deepEqual(f.th,['melancolia']);
  assert.deepEqual(J(w.eval('arel')['ana moura']),['mariza','carminho']);
});

test('playlists sugeridas: 3 a 5 no início, com título e subtítulo, cruzando tema, género e artistas',async()=>{
  const n=48,store={drive3:Array.from({length:n},(_,i)=>({id:sid(i+1),fn:['Ana','Bruno','Carla','Duarte','Eva','Filipe'][i%6]+' - M'+(i+1),d:''})),cfg:{key:'KEY',tags:false},feat:{},plays:{},favs:[sid(1),sid(7)],aff:{'ana|bruno':5}};
  const TH=['melancolia','festa','romance','reflexao'];
  for(let i=0;i<n;i++){store.feat[sid(i+1)]={v:1,aid:1,g:[i%2?'Pop':'Sertanejo'],bpm:i%3?128:76,en:i%3?.8:.3,th:[TH[i%4]]};if(i%5===0)store.plays[sid(i+1)]=[3,Date.now()]}
  const w=boot({store});await wait(30);
  const S=w.eval('suggestions()');
  assert.ok(S.length>=3&&S.length<=5,'sugestões: '+S.length);
  for(const p of S){assert.ok(p.title&&p.sub);assert.ok(p.ids.length>=8);assert.equal(new Set(p.ids).size,p.ids.length)}
  assert.ok(S.some(p=>/^Na Vibe de /.test(p.title)));
  const fest=S.find(p=>p.id==='th:festa');if(fest)assert.ok(fest.ids.every(id=>w.eval('feat')[id].th.includes('festa')));
  w.eval("go('home')");const cards=w.document.querySelectorAll('.sgc');assert.equal(cards.length,S.length);
  assert.match(w.document.querySelector('#c h2').textContent,/Playlists sugeridas para ti/);
  cards[0].click();assert.equal(w.eval('view'),'sug');assert.equal(w.document.querySelector('#h').textContent,S[0].title);
  assert.equal(w.document.querySelectorAll('.row').length,S[0].ids.length);
  w.document.querySelector('#psv').click();assert.equal(w.eval('pls.length'),1);assert.equal(w.eval('pls[0].name'),S[0].title);  // guardar como playlist
  // ouvir mais de 30 s conta para o histórico e liga os artistas ouvidos juntos
  w.eval("countPlay(songs.find(x=>x.artist==='Carla'));countPlay(songs.find(x=>x.artist==='Duarte'))");
  assert.equal(w.eval('aff')['carla|duarte'],1);
});

test('cópia de segurança: músicas guardadas e análise ficam de fora (são do aparelho), histórico de audição entra',()=>{
  const w=boot({store:{cfg:{key:'K'},offl:{a:1},dlq:{ids:[]},feat:{a:{}},arel:{},plays:{a:[1,1]},aff:{'a|b':1}}});
  const d=w.eval('backupData()').data;
  for(const k of ['offl','dlq','feat','arel'])assert.ok(!(k in d),k);
  assert.ok('plays' in d&&'aff' in d);
});
