// Testes automáticos do programa da Avante.
// Uso: node testes/testes.js caminho/do/index.html [caminho/da/versao/antiga.html]
// Precisa do Playwright com o Chromium. Sai com código 1 se algum teste falhar.
const {chromium}=require('playwright');
const fs=require('fs'),path=require('path'),http=require('http'),os=require('os');

const ARQ=path.resolve(process.argv[2]||'index.html');
const ANTIGO=process.argv[3]?path.resolve(process.argv[3]):null;
const URL_ARQ='file://'+ARQ;
const OUT=path.join(path.dirname(ARQ),'..','testes','saida');fs.mkdirSync(OUT,{recursive:true});
let ok=0,falhas=[];
function check(nome,cond,extra){if(cond){ok++;console.log('  ok  ',nome)}else{falhas.push(nome);console.log('  FALHOU',nome,extra!==undefined?JSON.stringify(extra):'')}}

async function nova(b,opt={}){const p=await b.newPage({viewport:{width:1366,height:900},...opt});p.erros=[];
  p.on('pageerror',e=>p.erros.push(String(e)));p.on('console',m=>{if(m.type()==='error')p.erros.push(m.text())});return p}
const api=(p,fn,arg)=>p.evaluate(fn,arg);

(async()=>{
  const b=await chromium.launch();
  // ---------------- carregamento ----------------
  console.log('Carregamento');
  let p=await nova(b);await p.goto(URL_ARQ);await p.waitForTimeout(500);
  check('abre sem erros no console',p.erros.length===0,p.erros);
  check('versão no rodapé',(await p.textContent('#verFoot')).startsWith('Versão '));
  check('biblioteca do Excel não carrega na abertura',await api(p,()=>typeof window.XLSX==='undefined'));
  check('janela e gaveta começam inertes',await api(p,()=>document.querySelector('#drawer').inert&&document.querySelector('#modal').inert));

  // ---------------- cálculo ----------------
  console.log('Cálculo');
  const imp=await api(p,()=>{const a=window.__api;return a.impostos(100000,80000,'pf',0,a.T())});
  check('impostos de um carro (conta feita à mão: R$ 3.229,50)',Math.abs(imp.total-3229.5)<1e-6,imp);
  const impPJ=await api(p,()=>{const a=window.__api;return a.impostos(100000,80000,'pj',0,a.T())});
  check('crédito de ICMS de compra de empresa (R$ 800)',Math.abs(impPJ.cred-800)<1e-6&&Math.abs(impPJ.icms-200)<1e-6,impPJ);
  const conv=await api(p,()=>{const a=window.__api,o=a.ctx(),r=a.precificar(60000,1500,'pf',o,'pix');const x=r.res(r.sugerido);return {m:o.m,marg:x.margem,min:r.res(r.minimo).liq}});
  check('preço sugerido dá exatamente o lucro pedido',Math.abs(conv.marg-conv.m)<1e-6,conv);
  check('preço mínimo dá lucro zero',Math.abs(conv.min)<0.01,conv);
  const imposs=await api(p,()=>{const a=window.__api,S=a.S;const bk=JSON.stringify(S.cfg);S.cfg.com={tipo:'pct',v:30};S.cfg.cartao=20;
    const r=a.precificar(50000,1000,'pf',{...a.ctx(),m:0.6},'cartao');const r2=a.precificar(50000,1000,'pf',{...a.ctx(),m:0.1},'cartao');S.cfg=JSON.parse(bk);return {s:r.sugerido,min:r.minimo,s2:r2.sugerido}});
  check('lucro impossível devolve "sem preço" em vez de R$ 1,56 mi',imposs.s===null&&imposs.min>0&&imposs.s2>0,imposs);

  // mês atual: loja proporcional
  const mesAt=await api(p,()=>{const a=window.__api,k=new Date().toISOString().slice(0,7),r=a.mes(k);
    const dM=new Date(+k.slice(0,4),+k.slice(5),0).getDate(),dH=new Date().getDate();
    return {parc:r.parc,loja:r.loja,lojaMes:r.lojaMes,esperado:r.lojaMes*dH/dM,liqOk:Math.abs(r.liq-(r.bruto-r.impostos-r.taxas-r.loja))<1e-6,pe:r.pe,peEsp:r.contrib>0?Math.ceil(r.lojaMes/r.contrib-1e-9):null}});
  check('mês atual: loja proporcional aos dias',mesAt.parc&&Math.abs(mesAt.loja-mesAt.esperado)<1e-6,mesAt);
  check('mês atual: lucro = bruto − impostos − taxas − loja',mesAt.liqOk,mesAt);
  check('ponto de equilíbrio usa a loja do mês inteiro',mesAt.pe===mesAt.peEsp,mesAt);
  const mesAnt=await api(p,()=>{const a=window.__api,d=new Date();d.setDate(1);d.setMonth(d.getMonth()-1);const k=d.toISOString().slice(0,7),r=a.mes(k);return {parc:r.parc,igual:Math.abs(r.loja-r.lojaMes)<1e-9}});
  check('mês fechado: loja do mês inteiro',!mesAnt.parc&&mesAnt.igual,mesAnt);

  // ---------------- começar do zero ----------------
  console.log('Começar do zero');
  await p.click('#bannerBox [data-a="zero"]');await p.click('#cfOk');await p.waitForTimeout(200);
  check('começar do zero apaga o retorno de demonstração',await api(p,()=>window.__api.S.cfg.retornoMedio===0));
  await api(p,()=>{localStorage.clear();window.__api.reset()});
  await api(p,()=>{window.__api.S.cfg.retornoMedio=50000});
  await p.click('#bannerBox [data-a="zero"]');await p.click('#cfOk');await p.waitForTimeout(200);
  check('retorno digitado pela Carimar é mantido',await api(p,()=>window.__api.S.cfg.retornoMedio===50000));
  await api(p,()=>{localStorage.clear();window.__api.reset()});

  // ---------------- simulador ----------------
  console.log('Simulador');
  await api(p,()=>window.__api.go('simular'));
  await p.fill('#sCompra','52000');await p.fill('#sEsp','64000');await p.waitForTimeout(100);
  const metaAntes=await api(p,()=>window.__api.S.cfg.margem);
  await p.$eval('#sMarg',e=>{e.value='15';e.dispatchEvent(new Event('input'))});await p.waitForTimeout(100);
  const sim=await api(p,()=>({cfg:window.__api.S.cfg.margem,calc:window.__api.S.calc.margem,nota:document.querySelector('#sMargN').textContent}));
  check('controle do simulador não muda a meta da loja',sim.cfg===metaAntes&&sim.calc===15,sim);
  check('simulador avisa que o lucro é só da simulação',/Só nesta simulação/.test(sim.nota),sim.nota);
  await p.click('#sTab tr[data-m="4.0"]');await p.waitForTimeout(100);
  check('linha da tabela de negociação também não muda a meta',await api(p,(m)=>window.__api.S.cfg.margem===m&&window.__api.S.calc.margem===4,metaAntes));
  await p.click('#sMargReset');await p.waitForTimeout(100);
  check('botão Voltar para a meta da loja',await api(p,()=>window.__api.S.calc.margem===undefined));
  await p.screenshot({path:path.join(OUT,'pc_simular.png')});
  // impossível na tela
  await api(p,()=>{const S=window.__api.S;S.cfg.com={tipo:'pct',v:30};S.cfg.cartao=20;S.calc.pag='cartao';S.calc.margem=60;window.__api.refresh()});
  const telaImp=await api(p,()=>({preco:document.querySelector('#sPrice').textContent,veredito:document.querySelector('#sVerdict').textContent,nan:/NaN|Infinity/.test(document.body.innerText)}));
  check('tela mostra "Impossível" no preço',/Impossível/.test(telaImp.preco)&&/não é possível/.test(telaImp.veredito),telaImp);
  await api(p,()=>{window.__api.S.cfg.margem=60;window.__api.go('carros')});
  const telaCar=await api(p,()=>({imp:/impossível/.test(document.querySelector('#cTable').textContent),nan:/NaN|Infinity/.test(document.body.innerText)}));
  check('tabela de carros mostra "impossível" sem NaN',telaCar.imp&&!telaCar.nan&&!telaImp.nan,telaCar);
  await api(p,()=>{const id=window.__api.S.carros.find(c=>!c.venda).id;window.__api.openCar(id)});await p.waitForTimeout(250);
  check('ficha do carro abre sem erro com lucro impossível',p.erros.length===0&&/impossível/.test(await p.textContent('#drawer')),p.erros);
  await p.keyboard.press('Escape');
  await api(p,()=>{localStorage.clear();window.__api.reset()});

  // ---------------- teclado / janelas ----------------
  console.log('Teclado e janelas');
  await api(p,()=>window.__api.go('carros'));await p.waitForTimeout(100);
  await p.focus('#cTable tr.click');await p.keyboard.press('Enter');await p.waitForTimeout(300);
  check('Enter numa linha abre a ficha do carro',await api(p,()=>document.querySelector('#drawer').classList.contains('on')));
  check('foco vai para dentro da ficha',await api(p,()=>document.querySelector('#drawer').contains(document.activeElement)));
  let dentro=true;for(let i=0;i<25;i++){await p.keyboard.press('Tab');if(!(await api(p,()=>document.querySelector('#drawer').contains(document.activeElement)||document.activeElement===document.body))){dentro=false;break}}
  check('Tab fica dentro da ficha aberta',dentro);
  await p.keyboard.press('Escape');await p.waitForTimeout(300);
  check('foco volta para a linha do carro ao fechar',await api(p,()=>!!document.activeElement.closest('#cTable tr.click')));
  let fora=true;for(let i=0;i<40;i++){await p.keyboard.press('Tab');if(await api(p,()=>!!document.activeElement.closest('#drawer,#modal'))){fora=false;break}}
  check('Tab não entra na ficha fechada',fora);
  await p.click('#cNew');await p.waitForTimeout(200);
  check('janela tem título ligado (aria-labelledby)',await api(p,()=>{const m=document.querySelector('#modal');return m.getAttribute('aria-labelledby')==='mdTitle'&&!!document.getElementById('mdTitle')}));
  check('botões de opção dizem qual está marcado',await api(p,()=>document.querySelector('#nO button.on').getAttribute('aria-pressed')==='true'));
  await p.keyboard.press('Escape');

  // ---------------- datas ----------------
  console.log('Datas');
  const idv=await api(p,()=>window.__api.S.carros.find(c=>!c.venda&&c.dc).id);
  await api(p,id=>{window.__api.go('carros');document.querySelector(`[data-sell="${id}"]`).click()},idv);await p.waitForTimeout(200);
  const dc=await api(p,id=>window.__api.S.carros.find(c=>c.id===id).dc,idv);
  const antes=new Date(new Date(dc+'T12:00').getTime()-5*864e5).toISOString().slice(0,10);
  await p.fill('#vD',antes);await p.dispatchEvent('#vD','change');await p.click('#vOk');await p.waitForTimeout(150);
  check('venda antes da compra é recusada',await api(p,id=>!window.__api.S.carros.find(c=>c.id===id).venda&&!document.querySelector('#vErr').hidden,idv));
  await p.keyboard.press('Escape');

  // ---------------- segurança da cópia ----------------
  console.log('Cópia de segurança');
  const xss=await api(p,()=>{const a=window.__api;const j=JSON.parse(JSON.stringify(a.S));j.carros[0].id='x" onmouseover="window.__pwn=1" data-z="';j.carros[0].venda=0;j.carros[0].dv='';
    j.carros[1].gastos=[{id:'"><img src=x onerror="window.__pwn=2">',d:'a',v:1}];a.setS(j);a.go('carros');document.querySelectorAll('#cTable tr.click').forEach(t=>t.dispatchEvent(new MouseEvent('mouseover',{bubbles:true})));a.openCar(a.S.carros[1].id);return {pwn:window.__pwn||0,id:a.S.carros[0].id}});
  await p.waitForTimeout(200);
  check('cópia adulterada não executa código',!(await api(p,()=>window.__pwn))&&/^[\w-]+$/.test(xss.id),xss);
  await p.keyboard.press('Escape');await api(p,()=>{localStorage.clear();window.__api.reset()});
  // restaurar e desfazer
  const antesN=await api(p,()=>window.__api.S.carros.length);
  const bk=path.join(os.tmpdir(),'avante_copia_teste.json');
  fs.writeFileSync(bk,JSON.stringify({v:2,carros:[{id:'a1',nome:'Carro da cópia',compra:10000,gastos:[],dc:'2026-01-10',dv:'',venda:0}],custos:[{desde:'0000-00',fixos:[],outras:[]}],cfg:{}}));
  await api(p,()=>window.__api.go('custos'));
  await p.setInputFiles('#fRestore',bk);await p.waitForTimeout(200);await p.click('#cfOk');await p.waitForTimeout(200);
  check('restaurar cópia',await api(p,()=>window.__api.S.carros.length===1&&window.__api.S.carros[0].nome==='Carro da cópia'));
  check('aparece o botão Desfazer restauração',!(await p.$eval('#dUndo',e=>e.hidden)));
  await p.click('#dUndo');await p.waitForTimeout(150);await p.click('#cfOk');await p.waitForTimeout(200);
  check('desfazer restauração volta os dados de antes',await api(p,n=>window.__api.S.carros.length===n,antesN));

  // ---------------- Excel ----------------
  console.log('Planilha');
  await api(p,()=>{localStorage.clear();window.__api.reset();window.__api.go('custos')});
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#dExcel')]);
  const xl=path.join(os.tmpdir(),'avante_teste.xlsx');await dl.saveAs(xl);
  check('versão da biblioteca do Excel é a 0.20.3',await api(p,()=>window.XLSX&&XLSX.version==='0.20.3'));
  check('planilha baixada tem conteúdo',fs.statSync(xl).size>5000);
  const nCar=await api(p,()=>window.__api.S.carros.length);
  await p.click('#dImport');await p.setInputFiles('#fImport',xl);await p.waitForTimeout(600);
  const txt=await p.textContent('#modal');
  check('a planilha baixada volta pela importação',new RegExp('Encontrei '+nCar+' carros').test(txt),txt.slice(0,200));
  await p.keyboard.press('Escape');
  check('sem erros depois da importação',p.erros.length===0,p.erros);

  // ---------------- tela e contraste ----------------
  console.log('Tela');
  const contr=await api(p,()=>{const L=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(x=>x<=.03928?x/12.92:((x+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
    const cr=(a,b)=>{const[x,y]=[L(a),L(b)].sort((m,n)=>m-n);return (y+.05)/(x+.05)};
    return {taxas:cr('#111214','#d28e05'),lucro:cr('#111214','#ec760c'),imp:cr('#111214','#338ced'),loja:cr('#111214','#9887ef'),carroEsc:cr('#ffffff','#4a4f58'),carroClaro:cr('#111214','#8b919b'),cinzaClaro:cr('#6b7079','#ffffff')}});
  check('contraste do texto nas barras ≥ 4,5',Object.values(contr).every(v=>v>=4.5),contr);
  await api(p,()=>window.__api.go('painel'));await p.waitForTimeout(200);
  await p.screenshot({path:path.join(OUT,'pc_resultado.png'),fullPage:true});
  await p.emulateMedia({media:'print'});await p.evaluate(()=>dispatchEvent(new Event('beforeprint')));
  await p.screenshot({path:path.join(OUT,'impressao.png'),fullPage:true});
  check('impressão esconde o menu e os botões',await api(p,()=>getComputedStyle(document.querySelector('.top')).display==='none'&&getComputedStyle(document.querySelector('#btnPrint')).display==='none'));
  check('impressão tem cabeçalho com a data',/impresso em/.test(await p.textContent('#printHead')));
  await p.pdf({path:path.join(OUT,'resultado.pdf'),format:'A4',printBackground:true});
  await p.emulateMedia({media:'screen'});
  const m=await nova(b,{viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await m.goto(URL_ARQ);await m.waitForTimeout(400);
  for(const pg of ['painel','carros','simular']){await m.evaluate(g=>window.__api.go(g),pg);
    if(pg==='simular'){await m.fill('#sCompra','52000');await m.fill('#sEsp','64000')}
    await m.waitForTimeout(200);await m.screenshot({path:path.join(OUT,`celular_${pg}.png`),fullPage:true})}
  const mob=await m.evaluate(()=>{window.__api.go('carros');const W=document.documentElement.clientWidth,tw=document.querySelector('#cTable');return {rolagem:tw.scrollWidth>tw.clientWidth+1,backup:getComputedStyle(document.querySelector('#btnBackup')).display!=='none',largura:document.documentElement.scrollWidth<=W}});
  check('celular: tabela de carros sem rolagem lateral',!mob.rolagem,mob);
  check('celular: botão Salvar cópia aparece no topo',mob.backup,mob);
  check('celular: nada passa da largura da tela',mob.largura,mob);
  check('celular: sem erros',m.erros.length===0,m.erros);

  // ---------------- atualização pelo servidor ----------------
  console.log('Atualização');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'avsite-'));fs.copyFileSync(ARQ,path.join(dir,'index.html'));
  let ver={versao:'0000.00.00'};
  const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u==='/versao.json'){r.writeHead(200,{'content-type':'application/json','cache-control':'no-cache'});return r.end(JSON.stringify(ver))}
    const f=path.join(dir,u==='/'?'index.html':u);if(!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'});r.end(fs.readFileSync(f))}).listen(0);
  const porta=srv.address().port,U=`http://127.0.0.1:${porta}/`;
  const w=await nova(b);await w.goto(U);await w.waitForTimeout(500);
  check('sem aviso quando a versão é a mesma ou mais antiga',!(await w.$('#updBar')));
  const vAtual=await api(w,()=>window.__api.APP_VERSION);
  ver={versao:vAtual+'-2',nota:'Teste de atualização.'};
  await api(w,()=>window.__api.checarVersao());await w.waitForTimeout(200);
  check('aviso aparece quando sai versão nova',!!(await w.$('#updBar')));
  await api(w,()=>{window.__api.S.carros[0].nome='Nome que deve sobreviver';window.__api.refresh();localStorage.setItem('avante_precificacao_v2',JSON.stringify(window.__api.S))});
  await Promise.all([w.waitForNavigation(),w.click('#updGo')]);await w.waitForTimeout(400);
  check('Atualizar agora recarrega e mantém os dados',await api(w,()=>window.__api.S.carros[0].nome==='Nome que deve sobreviver'));
  // novidades depois de atualizar
  await api(w,()=>{localStorage.setItem('avante_versao','2000.01.01');window.__api.S.inicio='demo';localStorage.setItem('avante_precificacao_v2',JSON.stringify(window.__api.S))});
  await w.addInitScript(()=>{window.__novidades=1});await w.reload();await w.waitForTimeout(900);
  check('mostra "O programa foi atualizado" uma vez',/O programa foi atualizado/.test(await w.textContent('#modal')));
  await w.reload();await w.waitForTimeout(900);
  check('não mostra de novo na próxima abertura',!(await api(w,()=>document.querySelector('#modal').classList.contains('on'))));
  srv.close();

  // ---------------- dados da versão antiga ----------------
  if(ANTIGO){console.log('Dados da versão antiga');
    const ctx=await b.newContext();const o=await ctx.newPage();await o.goto('file://'+ANTIGO);await o.waitForTimeout(500);
    await o.evaluate(()=>{const a=window.__api;a.S.carros.push({id:'velho1',nome:'Carro cadastrado na versão antiga',placa:'ABC1D23',orig:'pf',dc:'2026-11-20',compra:40000,gastos:[],anuncio:0,dv:'',venda:0});a.setS(a.S)});
    const n=await ctx.newPage();n.erros=[];n.on('pageerror',e=>n.erros.push(String(e)));await n.goto(URL_ARQ);await n.waitForTimeout(500);
    check('versão nova lê os dados salvos pela versão antiga',await n.evaluate(()=>window.__api.S.carros.some(c=>c.id==='velho1')));
    check('sem erros ao abrir com dados antigos',n.erros.length===0,n.erros);await ctx.close()}

  check('nenhum erro de página no total',p.erros.length===0&&w.erros.length===0,[...p.erros,...w.erros]);
  await b.close();
  console.log(`\n${ok} ok, ${falhas.length} falhas`);if(falhas.length){console.log('Falhas:',falhas);process.exit(1)}
})().catch(e=>{console.error(e);process.exit(1)});
