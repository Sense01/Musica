// Gera as imagens de arranque do iPhone (apple-touch-startup-image) em startup/:
// fundo #0a0a0b com o ícone ao centro, igual ao primeiro fotograma do ecrã de arranque (#splash).
// Usa o WebKit do Playwright. Correr com: npm run startup-images
// (se faltar o browser: npx playwright-core install webkit)
const fs=require('fs'),path=require('path');
const {webkit}=require('playwright-core');
const {execFileSync}=require('child_process');
const ROOT=path.join(__dirname,'..'),OUT=path.join(ROOT,'startup');
// tamanhos dos iPhones em pontos (largura x altura, retrato) e densidade
const SIZES=require('./startup-sizes.json');
const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
const sp=html.slice(html.indexOf('<div id="splash"'));
const svg=sp.slice(sp.indexOf('<svg viewBox="0 0 512 512">'),sp.indexOf('</svg>')+6);
const page=`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
html,body{margin:0;height:100%;background:#0a0a0b;overflow:hidden}
.i{position:absolute;left:50%;top:50%;width:168px;height:168px;margin:-84px 0 0 -84px;border-radius:27%;overflow:hidden;box-shadow:0 0 0 1px rgba(255,255,255,.09),0 18px 60px rgba(250,35,59,.5)}
.i svg{display:block;width:100%;height:100%}</style></head><body><div class="i">${svg}</div></body></html>`;
(async()=>{fs.mkdirSync(OUT,{recursive:true});const b=await webkit.launch();
  for(const {w,h,dpr} of SIZES){const ctx=await b.newContext({viewport:{width:w,height:h},deviceScaleFactor:dpr});const pg=await ctx.newPage();
    await pg.setContent(page);const f=path.join(OUT,`startup-${w*dpr}x${h*dpr}.png`);await pg.screenshot({path:f});await ctx.close();
    // PNG de 256 cores com o ffmpeg (um terço do tamanho, sem diferença visível): o service worker guarda-as todas
    try{const t=f+'.tmp.png';execFileSync('ffmpeg',['-loglevel','error','-y','-i',f,'-vf','split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=sierra2_4a','-pred','mixed',t]);fs.renameSync(t,f)}catch(e){console.warn('sem ffmpeg: PNG sem compressão')}
    console.log(path.relative(ROOT,f),Math.round(fs.statSync(f).size/1024)+' KB')}
  await b.close()})().catch(e=>{console.error(e);process.exit(1)});
