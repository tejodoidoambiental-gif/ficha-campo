'use strict';
{
// ---------------------------------------------------------------------------
// Ficha de Campo – Equipe Ambiental – Ramal Cariri
// App de campo: funciona sem sinal, guarda as fichas no celular e envia
// para a planilha Google quando a conexão voltar.
// ---------------------------------------------------------------------------
const VERSAO = '1.0.0';
const CFG = window.CONFIG || {};
const API = /^https:\/\/|^http:\/\/localhost|^http:\/\/127\.0\.0\.1/.test(CFG.API_URL || '') ? CFG.API_URL : '';

const INFRA = [
  "Captação / tomada d'água", 'Elevatória água bruta (EEAB)', 'Estação de tratamento (ETA)',
  'Elevatória água tratada (EEAT)', 'Booster / elev. intermediária', 'Tubulação adutora (tronco)',
  'Ramal / derivação', 'Ponto de entrega', 'Reservatório', 'Chaminé / TAU / hidropneumático',
  'Ventosa', 'Descarga', 'Registro / válvula de manobra', 'VRP / quebra-pressão', 'Macromedidor',
  'Bloco de ancoragem', 'Travessia de ferrovia', "Travessia de curso d'água", 'Energia / subestação',
  'Automação / telemetria', 'Faixa / estrada de serviço', 'Drenagem / bueiros',
  'Recomposição de pavimento', 'Canteiro / pátio de tubos', 'Jazida / bota-fora', 'Outro',
];
const SERV = [
  'Supressão / limpeza da faixa', 'Locação topográfica', 'Escavação de vala', 'Escoramento',
  'Berço / preparo de fundo', 'Distribuição de tubos', 'Assentamento de tubos',
  'Solda / junta / acoplamento', 'Reaterro e compactação', 'Forma, armação e concreto',
  'Caixas (ventosa/descarga/registro)', 'Travessia (MND / cravação)', 'Recomposição de pavimento', 'Outro',
];
const CLIMA = ['Bom', 'Nublado', 'Chuva'];
const ATIV = ['Normal', 'Parcial', 'Paralisada'];
const RESP = ['Sim', 'Não', 'N.A.'];
// [aspecto, resposta que indica não conformidade]
const ASP = [
  ['Supressão dentro da ADA', 'Não'],
  ['Supressão irregular', 'Sim'],
  ["Intervenção em APP / curso d'água", 'Sim'],
  ['Erosão / assoreamento controlado', 'Não'],
  ['Umectação contra poeira', 'Não'],
  ['Controle de gases (máquinas/equip.)', 'Não'],
  ['Resíduos segregados e destinados', 'Não'],
  ['Vazamento de óleo / combustível', 'Sim'],
  ['Kit de emergência ambiental na frente', 'Não'],
  ['Vala vistoriada para fauna', 'Não'],
  ['Presença ou avistamento de fauna', 'Sim'],
  ['Achado arqueológico', 'Sim'],
];
// Colunas da exportação (iguais às da planilha Google)
const COLS = [
  ['folha', 'Folha nº'], ['data', 'Data'], ['hora', 'Hora'], ['dia', 'Dia'], ['semana', 'Semana da obra'],
  ['responsavel', 'Responsável pela vistoria'], ['cidade', 'Cidade'], ['distrito', 'Distrito'], ['sitio', 'Sítio'],
  ['secao', 'Seção'], ['trecho', 'Trecho'], ['estacaIni', 'Estaca inicial'], ['estacaFim', 'Estaca final'],
  ['engenheiro', 'Engenheiro'], ['mestre', 'Mestre de obras'], ['encarregados', 'Encarregado(s)'],
  ['efetivo', 'Efetivo (nº)'], ['climaManha', 'Clima manhã'], ['climaTarde', 'Clima tarde'],
  ['atividade', 'Atividade da frente de serviço'], ['infra', 'Infraestrutura trabalhada'],
  ['servicos', 'Serviços executados'],
];
const MAX_FOTOS = 10;
const LEMBRAR = ['responsavel', 'engenheiro', 'mestre', 'encarregados', 'cidade', 'distrito', 'sitio', 'secao', 'trecho'];
const K = { senha: 'fc_senha', rasc: 'fc_rascunho', pref: 'fc_pref', lista: 'fc_lista', hist: 'fc_hist' };

// ---------- utilidades ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const hojeISO = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const agoraHM = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dataBR = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
const lsGet = (k, def) => { try { const v = localStorage.getItem(k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const lsDel = k => { try { localStorage.removeItem(k); } catch (e) { /* sem armazenamento */ } };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
const diaSemana = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); if (!m) return ''; return ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'][new Date(+m[1], m[2] - 1, +m[3]).getDay()]; };
const diasEntre = (a, b) => { const p = s => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return Date.UTC(+m[1], m[2] - 1, +m[3]); }; return Math.round((p(b) - p(a)) / 864e5); };
const ncDe = aspectos => ASP.reduce((n, [, ruim], i) => n + ((aspectos || [])[i] === ruim ? 1 : 0), 0);

// ---------- avisos e diálogo ----------
let tAviso;
function aviso(msg, ms = 3200) {
  const a = $('#aviso'); a.textContent = msg; a.classList.remove('oculto');
  clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.add('oculto'), ms);
}
function dialogo(titulo, msg, sim = 'OK', nao = 'Cancelar') {
  return new Promise(res => {
    const d = $('#dlg'); $('#dlgT').textContent = titulo; $('#dlgM').textContent = msg;
    $('#dlgSim').textContent = sim; const bn = $('#dlgNao');
    bn.textContent = nao || ''; bn.classList.toggle('oculto', !nao);
    d.classList.remove('oculto'); $('#dlgSim').focus();
    const fim = v => { d.classList.add('oculto'); $('#dlgSim').onclick = bn.onclick = null; res(v); };
    $('#dlgSim').onclick = () => fim(true); bn.onclick = () => fim(false);
  });
}

// ---------- IndexedDB: fila de envio e fotos do rascunho ----------
let dbp = null;
function idb() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('sem IndexedDB'));
    const r = indexedDB.open('fichaCampo', 1);
    r.onupgradeneeded = () => { const db = r.result; db.createObjectStore('fila', { keyPath: 'id' }); db.createObjectStore('kv'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx(store, modo, fn) {
  const db = await idb();
  return new Promise((res, rej) => {
    const t = db.transaction(store, modo); const s = t.objectStore(store); let out;
    const r = fn(s); if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  });
}
const fila = {
  todos: () => tx('fila', 'readonly', s => s.getAll()).then(v => (v || []).sort((a, b) => a.criado < b.criado ? -1 : 1)),
  por: item => tx('fila', 'readwrite', s => s.put(item)),
  del: id => tx('fila', 'readwrite', s => s.delete(id)),
};
const kv = {
  get: k => tx('kv', 'readonly', s => s.get(k)),
  set: (k, v) => tx('kv', 'readwrite', s => s.put(v, k)),
  del: k => tx('kv', 'readwrite', s => s.delete(k)),
};

// ---------- servidor ----------
async function api(corpo, ms = 120000) {
  if (!API) throw new Error('config');
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(corpo), redirect: 'follow', signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}
const senha = () => lsGet(K.senha, '');

// ---------- login ----------
function mostrarLogin(msg) {
  $('#telaApp').classList.add('oculto'); $('#telaLogin').classList.remove('oculto');
  $('#erroLogin').textContent = msg || ''; setTimeout(() => $('#senha').focus(), 50);
}
function mostrarApp() {
  $('#telaLogin').classList.add('oculto'); $('#telaApp').classList.remove('oculto');
  estado(); sincronizar();
}
$('#formLogin').addEventListener('submit', async e => {
  e.preventDefault();
  const s = $('#senha').value.trim(); const err = $('#erroLogin'); const bt = $('#btEntrar');
  if (!s) { err.textContent = 'Digite a senha da equipe.'; return; }
  if (!API) { err.textContent = 'O app ainda não foi configurado: falta o endereço do servidor no arquivo config.js.'; return; }
  if (!navigator.onLine) { err.textContent = 'Sem internet. Para entrar pela primeira vez o celular precisa estar conectado.'; return; }
  bt.disabled = true; bt.textContent = 'Verificando…'; err.textContent = '';
  try {
    const r = await api({ acao: 'login', senha: s }, 30000);
    if (r && r.ok) { lsSet(K.senha, s); $('#senha').value = ''; mostrarApp(); }
    else err.textContent = r && r.erro === 'senha' ? 'Senha incorreta.' : 'O servidor não respondeu como esperado. Tente de novo.';
  } catch (x) {
    err.textContent = 'Não foi possível falar com o servidor. Confira a internet e tente de novo.';
  } finally { bt.disabled = false; bt.textContent = 'Entrar'; }
});
$('#btSair').addEventListener('click', async () => {
  const pend = (await fila.todos().catch(() => [])).length;
  const msg = pend ? `Há ${pend} ficha(s) ainda não enviada(s). Elas continuam guardadas neste celular e serão enviadas quando você entrar de novo.` : 'Você precisará digitar a senha da equipe para entrar de novo.';
  if (await dialogo('Sair deste celular?', msg, 'Sair', 'Cancelar')) { lsDel(K.senha); mostrarLogin(); }
});

// ---------- formulário ----------
const form = $('#formFicha');
let sel = novoSel();
let fotos = []; // {id, url}
function novoSel() { return { climaManha: '', climaTarde: '', atividade: '', infra: [], servicos: [], asp: Array(ASP.length).fill('') }; }

function montarSeg(el, opcoes, campo) {
  el.innerHTML = opcoes.map(o => `<button type="button" data-o="${esc(o)}" aria-pressed="false">${esc(o)}</button>`).join('');
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    sel[campo] = sel[campo] === b.dataset.o ? '' : b.dataset.o; pintarSeg(); salvarRascunho();
  });
}
function pintarSeg() {
  $$('.seg[data-campo]').forEach(el => $$('button', el).forEach(b => b.setAttribute('aria-pressed', String(sel[el.dataset.campo] === b.dataset.o))));
}
function montarChips(el, lista, campo) {
  el.innerHTML = lista.map(o => `<button type="button" class="chip" data-o="${esc(o)}" aria-pressed="false">${esc(o)}</button>`).join('');
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = sel[campo]; const i = a.indexOf(b.dataset.o);
    if (i >= 0) a.splice(i, 1); else a.push(b.dataset.o);
    pintarChips(); salvarRascunho();
  });
}
function pintarChips() {
  $$('[data-multi]').forEach(el => $$('button', el).forEach(b => b.setAttribute('aria-pressed', String(sel[el.dataset.multi].includes(b.dataset.o)))));
  $('#outroInfra').classList.toggle('oculto', !sel.infra.includes('Outro'));
  $('#outroServ').classList.toggle('oculto', !sel.servicos.includes('Outro'));
}
function montarAspectos() {
  $('#aspectos').innerHTML = ASP.map(([n], i) => `<div class="asp" data-i="${i}"><div class="n">${esc(n)}</div><div class="seg">${RESP.map(r => `<button type="button" data-r="${esc(r)}" aria-pressed="false">${esc(r)}</button>`).join('')}</div></div>`).join('');
  $('#aspectos').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const i = +b.closest('.asp').dataset.i; sel.asp[i] = b.dataset.r; pintarAspectos(); salvarRascunho();
  });
}
function pintarAspectos(marcarFalta = false) {
  $$('#aspectos .asp').forEach(row => {
    const i = +row.dataset.i; const v = sel.asp[i];
    $$('button', row).forEach(b => b.setAttribute('aria-pressed', String(b.dataset.r === v)));
    row.classList.toggle('nc', !!v && v === ASP[i][1]);
    row.classList.toggle('falta', marcarFalta && !v);
  });
}
function pintarFotos() {
  $('#fotos').innerHTML = fotos.map(f => `<figure><img src="${f.url}" alt="Foto da vistoria"><button type="button" data-id="${esc(f.id)}" aria-label="Remover foto">×</button></figure>`).join('');
}
$('#fotos').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  fotos = fotos.filter(f => f.id !== b.dataset.id); pintarFotos(); kv.set('rascFotos', fotos).catch(() => {});
});
function carregarImg(url) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
async function reduzir(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await carregarImg(url);
    const max = 1600; const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.72);
  } finally { URL.revokeObjectURL(url); }
}
$('#inFotos').addEventListener('change', async e => {
  const arqs = [...e.target.files]; e.target.value = '';
  if (!arqs.length) return;
  const vagas = MAX_FOTOS - fotos.length;
  if (vagas <= 0) { aviso(`Limite de ${MAX_FOTOS} fotos por ficha.`); return; }
  if (arqs.length > vagas) aviso(`Só cabem mais ${vagas} foto(s) nesta ficha.`);
  for (const a of arqs.slice(0, vagas)) {
    try { fotos.push({ id: uid(), url: await reduzir(a) }); pintarFotos(); }
    catch (x) { aviso('Não foi possível ler uma das fotos.'); }
  }
  kv.set('rascFotos', fotos).catch(() => aviso('Memória cheia: as fotos podem não ficar no rascunho.'));
});

function valoresCampos() { const o = {}; $$('input[name],textarea[name]', form).forEach(i => { o[i.name] = i.value.trim(); }); return o; }
let tRasc;
function salvarRascunho() { clearTimeout(tRasc); tRasc = setTimeout(() => lsSet(K.rasc, { campos: valoresCampos(), sel }), 300); }
form.addEventListener('input', salvarRascunho);

function preencher(campos) { $$('input[name],textarea[name]', form).forEach(i => { i.value = campos[i.name] != null ? campos[i.name] : ''; }); }
function formNovo() {
  const pref = lsGet(K.pref, {}); const c = {};
  LEMBRAR.forEach(k => { if (pref[k]) c[k] = pref[k]; });
  c.data = hojeISO(); c.hora = agoraHM();
  preencher(c); sel = novoSel(); fotos = [];
  pintarSeg(); pintarChips(); pintarAspectos(); pintarFotos();
}
async function restaurar() {
  const r = lsGet(K.rasc, null);
  if (r && r.campos) {
    preencher(r.campos);
    const base = novoSel(); sel = Object.assign(base, r.sel || {});
    if (!Array.isArray(sel.asp) || sel.asp.length !== ASP.length) sel.asp = base.asp;
    pintarSeg(); pintarChips(); pintarAspectos();
  } else formNovo();
  try { fotos = (await kv.get('rascFotos')) || []; } catch (e) { fotos = []; }
  pintarFotos();
}

$('#btLimpar').addEventListener('click', async () => {
  if (await dialogo('Limpar a ficha?', 'Tudo o que foi preenchido nesta ficha será apagado. Nomes e local ficam lembrados.', 'Limpar', 'Cancelar')) {
    lsDel(K.rasc); await kv.del('rascFotos').catch(() => {}); formNovo(); window.scrollTo(0, 0);
  }
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const c = valoresCampos();
  const faltam = [];
  [['data', 'Data'], ['hora', 'Hora'], ['responsavel', 'Responsável pela vistoria'], ['cidade', 'Cidade']].forEach(([k, n]) => { if (!c[k]) faltam.push(n); });
  const aspFalta = sel.asp.filter(v => !v).length;
  if (aspFalta) faltam.push(`${aspFalta} aspecto(s) ambiental(is) sem resposta`);
  pintarAspectos(true);
  if (faltam.length) {
    await dialogo('Falta preencher', faltam.join(' · '), 'Voltar à ficha', null);
    const primeiro = ['data', 'hora', 'responsavel', 'cidade'].find(k => !c[k]);
    const alvo = primeiro ? form.elements[primeiro] : $('#aspectos .asp.falta');
    if (alvo) { alvo.scrollIntoView({ block: 'center' }); if (alvo.focus) alvo.focus({ preventScroll: true }); }
    return;
  }
  const trocaOutro = (lista, txt) => lista.map(v => v === 'Outro' ? (txt ? 'Outro: ' + txt : 'Outro') : v);
  const ficha = {
    id: uid(), criadoEm: new Date().toISOString(), versao: VERSAO,
    folha: c.folha, data: c.data, hora: c.hora, responsavel: c.responsavel, cidade: c.cidade, distrito: c.distrito,
    sitio: c.sitio, secao: c.secao, trecho: c.trecho, estacaIni: c.estacaIni, estacaFim: c.estacaFim,
    engenheiro: c.engenheiro, mestre: c.mestre, encarregados: c.encarregados, efetivo: c.efetivo,
    climaManha: sel.climaManha, climaTarde: sel.climaTarde, atividade: sel.atividade,
    infra: trocaOutro(INFRA.filter(v => sel.infra.includes(v)), c.infraOutro),
    servicos: trocaOutro(SERV.filter(v => sel.servicos.includes(v)), c.servOutro),
    aspectos: sel.asp.slice(), obs: c.obs,
  };
  const item = { id: ficha.id, criado: ficha.criadoEm, ficha, fotos: fotos.map((f, i) => ({ nome: `foto-${i + 1}.jpg`, tipo: 'image/jpeg', dados: f.url.split(',')[1] })), erro: '' };
  const bt = $('#btSalvar'); bt.disabled = true;
  try { await fila.por(item); }
  catch (x) { bt.disabled = false; await dialogo('Não foi possível salvar', 'A memória do celular pode estar cheia. Tente remover algumas fotos e salvar de novo.', 'OK', null); return; }
  bt.disabled = false;
  const pref = {}; LEMBRAR.forEach(k => { pref[k] = c[k]; }); lsSet(K.pref, pref);
  lsDel(K.rasc); await kv.del('rascFotos').catch(() => {});
  formNovo(); window.scrollTo(0, 0);
  aviso(navigator.onLine ? 'Ficha salva. Enviando para a planilha…' : 'Ficha salva no celular. Será enviada quando houver sinal.', 4200);
  estado(); sincronizar();
});

// ---------- envio (sincronização) ----------
let enviando = false;
async function estado(txt) {
  const n = (await fila.todos().catch(() => [])).length;
  const on = navigator.onLine; const el = $('#estado');
  el.classList.toggle('off', !on);
  $('#txtEstado').textContent = txt || ((on ? 'Conectado' : 'Sem sinal · as fichas ficam guardadas no celular') + (n ? ` · ${n} aguardando envio` : ''));
  $('#btSync').classList.toggle('oculto', !n || enviando);
  const bd = $('#bdPend'); bd.textContent = n; bd.classList.toggle('oculto', !n);
  return n;
}
async function sincronizar(manual = false) {
  if (enviando) return;
  let itens; try { itens = await fila.todos(); } catch (e) { return; }
  if (!itens.length) { if (manual) aviso('Nenhuma ficha aguardando envio.'); return estado(); }
  if (!navigator.onLine) { if (manual) aviso('Sem sinal agora. As fichas serão enviadas quando a conexão voltar.'); return estado(); }
  if (!senha()) return;
  enviando = true; let ok = 0; let parar = false;
  for (let i = 0; i < itens.length && !parar; i++) {
    const it = itens[i];
    estado(`Enviando ficha ${i + 1} de ${itens.length}…`);
    try {
      const r = await api({ acao: 'salvar', senha: senha(), ficha: it.ficha, fotos: it.fotos });
      if (r && r.ok) {
        await fila.del(it.id); ok++;
        const h = lsGet(K.hist, []); h.unshift(Object.assign({}, it.ficha, { fotos: (r.fotos || []).join('\n'), nFotos: it.fotos.length, enviada: true }));
        lsSet(K.hist, h.slice(0, 60));
      } else if (r && r.erro === 'senha') {
        enviando = false; lsDel(K.senha); mostrarLogin('A senha da equipe mudou. Entre com a nova senha; as fichas pendentes continuam guardadas.'); return;
      } else { it.erro = (r && r.mensagem) || 'O servidor recusou a ficha.'; await fila.por(it); }
    } catch (x) {
      it.erro = 'Falha de conexão no envio. Nova tentativa automática.'; await fila.por(it).catch(() => {}); parar = true;
    }
  }
  enviando = false;
  await estado();
  if (ok) aviso(`${ok} ficha(s) enviada(s) para a planilha.`);
  if (visivel('vFichas')) renderFichas();
}
$('#btSync').addEventListener('click', () => sincronizar(true));
window.addEventListener('online', () => { estado(); sincronizar(); });
window.addEventListener('offline', () => estado());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && senha()) sincronizar(); });
setInterval(() => { if (senha()) sincronizar(); }, 60000);

// ---------- lista do servidor ----------
let ultimaLista = lsGet(K.lista, null);
async function buscarLista() {
  if (!navigator.onLine || !API || !senha()) return ultimaLista;
  try {
    const r = await api({ acao: 'listar', senha: senha() }, 45000);
    if (r && r.ok) { ultimaLista = { em: new Date().toISOString(), fichas: r.fichas || [], planilha: r.planilha || '', inicio: r.inicio || '' }; lsSet(K.lista, ultimaLista); }
    else if (r && r.erro === 'senha') { lsDel(K.senha); mostrarLogin('A senha da equipe mudou. Entre com a nova senha.'); }
  } catch (x) { /* mantém a última lista */ }
  return ultimaLista;
}

function detalhe(f, pendente) {
  const linhas = [
    ['Hora', f.hora], ['Folha nº', f.folha], ['Local', [f.cidade, f.distrito, f.sitio].filter(Boolean).join(' · ')],
    ['Seção / Trecho', [f.secao, f.trecho].filter(Boolean).join(' / ')], ['Estacas', [f.estacaIni, f.estacaFim].filter(Boolean).join(' a ')],
    ['Engenheiro', f.engenheiro], ['Mestre de obras', f.mestre], ['Encarregado(s)', f.encarregados], ['Efetivo', f.efetivo],
    ['Clima', [f.climaManha && 'manhã ' + f.climaManha, f.climaTarde && 'tarde ' + f.climaTarde].filter(Boolean).join(' · ')],
    ['Atividade', f.atividade], ['Infraestrutura', (Array.isArray(f.infra) ? f.infra.join('; ') : f.infra)],
    ['Serviços', (Array.isArray(f.servicos) ? f.servicos.join('; ') : f.servicos)],
  ].filter(([, v]) => v !== undefined && v !== null && String(v) !== '');
  const ncs = ASP.map(([n, ruim], i) => (f.aspectos || [])[i] === ruim ? `${n}: ${ruim}` : null).filter(Boolean);
  linhas.push(['Não conformidades', ncs.length ? ncs.join('; ') : 'Nenhuma']);
  if (f.obs) linhas.push(['Observações', f.obs]);
  let html = '<dl>' + linhas.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
  const links = String(f.fotos || '').split(/\s+/).filter(u => /^https:\/\//.test(u));
  if (links.length) html += `<dt>Fotos</dt><dd>${links.map((u, i) => `<a href="${esc(u)}" target="_blank" rel="noopener">Foto ${i + 1}</a>`).join(' · ')}</dd>`;
  else if (pendente && f.nFotos) html += `<dt>Fotos</dt><dd>${f.nFotos} foto(s) aguardando envio</dd>`;
  return html + '</dl>';
}
function cartao(f, tag, pendente, erro) {
  const nc = ncDe(f.aspectos);
  const t = tag || (nc ? `<span class="tag nc">${nc} não conform.</span>` : '<span class="tag ok">Conforme</span>');
  return `<details class="ficha"><summary><span class="d">${esc(dataBR(f.data))} · ${esc(diaSemana(f.data))}${f.secao || f.trecho ? ' · ' + esc([f.secao, f.trecho].filter(Boolean).join(' / ')) : ''}</span>${t}<span class="l">${esc(f.responsavel || '')}${f.cidade ? ' · ' + esc(f.cidade) : ''}${erro ? ' · ' + esc(erro) : ''}</span></summary><div class="det">${detalhe(f, pendente)}</div></details>`;
}
async function renderFichas(buscar = false) {
  const pend = await fila.todos().catch(() => []);
  $('#listaPend').innerHTML = pend.length ? `<p class="dica">Aguardando envio (${pend.length})</p>` + pend.map(it => cartao(Object.assign({ nFotos: it.fotos.length }, it.ficha), '<span class="tag pend">Aguardando envio</span>', true, it.erro)).join('') : '';
  const lista = buscar ? await buscarLista() : ultimaLista;
  const vistos = new Set(); let todas = [];
  ((lista && lista.fichas) || []).forEach(f => { vistos.add(f.id); todas.push(f); });
  lsGet(K.hist, []).forEach(f => { if (!vistos.has(f.id)) todas.push(f); });
  todas.sort((a, b) => (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')));
  const el = $('#listaFichas');
  if (!todas.length) { el.innerHTML = pend.length ? '' : `<div class="vazio">Nenhuma ficha enviada ainda.${navigator.onLine ? '' : '<br>Sem sinal: a lista da equipe aparece quando houver conexão.'}</div>`; return; }
  const mostrar = todas.slice(0, 150);
  el.innerHTML = `<p class="dica">Fichas enviadas (${todas.length})${lista && lista.em ? ' · atualizado ' + esc(new Date(lista.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })) : ''}</p>` + mostrar.map(f => cartao(f)).join('') + (todas.length > mostrar.length ? `<p class="dica">Mostrando as ${mostrar.length} mais recentes. Todas estão na planilha.</p>` : '');
}

// ---------- resumo ----------
function semanaRotulo(f, inicio) {
  if (f.semana !== undefined && f.semana !== '' && f.semana !== null) return { k: 'S' + String(f.semana).padStart(4, '0'), r: 'Semana ' + f.semana };
  if (inicio && f.data) { const s = Math.floor(diasEntre(inicio, f.data) / 7) + 1; return { k: 'S' + String(s).padStart(4, '0'), r: 'Semana ' + s }; }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f.data || ''); if (!m) return { k: 'Z', r: 'Sem data' };
  const d = new Date(+m[1], m[2] - 1, +m[3]); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return { k: 'D' + hojeISO(d), r: 'Semana de ' + dataBR(hojeISO(d)) };
}
async function dadosResumo(buscar) {
  const lista = buscar ? await buscarLista() : ultimaLista;
  const pend = await fila.todos().catch(() => []);
  const vistos = new Set(); const todas = [];
  ((lista && lista.fichas) || []).forEach(f => { vistos.add(f.id); todas.push(f); });
  lsGet(K.hist, []).forEach(f => { if (!vistos.has(f.id)) { vistos.add(f.id); todas.push(f); } });
  pend.forEach(it => { if (!vistos.has(it.id)) todas.push(it.ficha); });
  const de = $('#fDe').value; const ate = $('#fAte').value;
  const filtradas = todas.filter(f => (!de || f.data >= de) && (!ate || f.data <= ate));
  return { todas: filtradas, lista, nPend: pend.length };
}
async function renderResumo(buscar = false) {
  const { todas, lista, nPend } = await dadosResumo(buscar);
  const n = todas.length; const ncTot = todas.reduce((s, f) => s + ncDe(f.aspectos), 0);
  const comNc = todas.filter(f => ncDe(f.aspectos) > 0).length;
  $('#kpis').innerHTML = `<div class="kpi"><b>${n}</b><span>fichas</span></div><div class="kpi r"><b>${ncTot}</b><span>não conformidades</span></div><div class="kpi"><b>${n ? Math.round(comNc / n * 100) : 0}%</b><span>fichas com não conformidade</span></div>`;
  const linhas = ASP.map(([nome, ruim], i) => {
    const c = { Sim: 0, 'Não': 0, 'N.A.': 0 }; todas.forEach(f => { const v = (f.aspectos || [])[i]; if (c[v] !== undefined) c[v]++; });
    return { nome, ruim, c, nc: c[ruim] };
  });
  $('#tbAsp').innerHTML = '<thead><tr><th>Aspecto</th><th class="n">Sim</th><th class="n">Não</th><th class="n">N.A.</th><th class="n">Não conf.</th></tr></thead><tbody>' +
    linhas.map(l => `<tr><td>${esc(l.nome)}<div class="barra"><i style="width:${n ? Math.round(l.nc / n * 100) : 0}%"></i></div></td><td class="n">${l.c.Sim}</td><td class="n">${l.c['Não']}</td><td class="n">${l.c['N.A.']}</td><td class="n ${l.nc ? 'ncv' : ''}">${l.nc}</td></tr>`).join('') + '</tbody>';
  const inicio = lista && lista.inicio; const g = {};
  todas.forEach(f => { const s = semanaRotulo(f, inicio); const o = g[s.k] || (g[s.k] = { r: s.r, n: 0, nc: 0, min: f.data, max: f.data }); o.n++; o.nc += ncDe(f.aspectos); if (f.data < o.min) o.min = f.data; if (f.data > o.max) o.max = f.data; });
  const sem = Object.keys(g).sort().reverse();
  $('#tbSem').innerHTML = sem.length ? '<thead><tr><th>Semana</th><th>Período</th><th class="n">Fichas</th><th class="n">Não conf.</th></tr></thead><tbody>' +
    sem.map(k => { const o = g[k]; return `<tr><td>${esc(o.r)}</td><td>${esc(dataBR(o.min))}${o.max !== o.min ? ' a ' + esc(dataBR(o.max)) : ''}</td><td class="n">${o.n}</td><td class="n ${o.nc ? 'ncv' : ''}">${o.nc}</td></tr>`; }).join('') + '</tbody>'
    : '<tbody><tr><td class="vazio">Nenhuma ficha no período.</td></tr></tbody>';
  const info = [];
  if (nPend) info.push(`Inclui ${nPend} ficha(s) deste celular ainda não enviada(s).`);
  if (lista && lista.em) info.push('Dados da equipe atualizados em ' + new Date(lista.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) + '.');
  if (!navigator.onLine) info.push('Sem sinal: mostrando os últimos dados baixados.');
  $('#infoPlan').innerHTML = esc(info.join(' ')) + (lista && /^https:\/\//.test(lista.planilha || '') ? ` <a href="${esc(lista.planilha)}" target="_blank" rel="noopener">Abrir a planilha Google</a>` : '');
}
$('#btAtualizar').addEventListener('click', () => renderResumo(true));
$('#fDe').addEventListener('change', () => renderResumo(false));
$('#fAte').addEventListener('change', () => renderResumo(false));

function carregarXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
    s.onload = () => window.XLSX ? res(window.XLSX) : rej(new Error('xlsx')); s.onerror = () => rej(new Error('xlsx')); document.head.appendChild(s);
  });
}
$('#btExcel').addEventListener('click', async () => {
  const bt = $('#btExcel'); bt.disabled = true; bt.textContent = 'Preparando…';
  try {
    const X = await carregarXLSX();
    const { todas } = await dadosResumo(navigator.onLine);
    if (!todas.length) { aviso('Nenhuma ficha para exportar no período.'); return; }
    const cab = COLS.map(c => c[1]).concat(ASP.map(a => a[0]), ['Não conformidades', 'Ocorrências / observações', 'Fotos']);
    const linhas = todas.slice().sort((a, b) => (a.data + (a.hora || '')).localeCompare(b.data + (b.hora || ''))).map(f => {
      const base = COLS.map(([k]) => {
        let v = f[k]; if (Array.isArray(v)) v = v.join('; ');
        if (k === 'dia' && !v) v = diaSemana(f.data);
        if (k === 'data' && v) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v); if (m) return new Date(+m[1], m[2] - 1, +m[3]); }
        if ((k === 'efetivo' || k === 'semana') && v !== '' && v != null && !isNaN(+v)) return +v;
        return v == null ? '' : String(v);
      });
      return base.concat(ASP.map((a, i) => (f.aspectos || [])[i] || ''), [ncDe(f.aspectos), f.obs || '', String(f.fotos || '').split(/\s+/).filter(Boolean).join(' ')]);
    });
    const ws = X.utils.aoa_to_sheet([cab].concat(linhas), { cellDates: true, dateNF: 'dd/mm/yyyy' });
    ws['!cols'] = cab.map((h, i) => ({ wch: i === cab.length - 2 ? 50 : Math.min(Math.max(h.length + 2, 10), 34) }));
    ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: linhas.length, c: cab.length - 1 } }) };
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Vistorias');
    const de = $('#fDe').value, ate = $('#fAte').value;
    X.writeFile(wb, `Fichas de Campo - Ramal Cariri${de || ate ? ' ' + (de || 'inicio') + ' a ' + (ate || 'hoje') : ''}.xlsx`);
  } catch (x) {
    aviso(navigator.onLine ? 'Não foi possível gerar o Excel. Tente de novo.' : 'Na primeira exportação o celular precisa de internet.');
  } finally { bt.disabled = false; bt.textContent = 'Baixar Excel das fichas'; }
});

// ---------- navegação ----------
const visivel = id => !$('#' + id).classList.contains('oculto');
$$('nav.abas button').forEach(b => b.addEventListener('click', () => {
  const v = b.dataset.v;
  $$('main > section').forEach(s => s.classList.toggle('oculto', s.id !== v));
  $$('nav.abas button').forEach(x => x.toggleAttribute('aria-current', x === b));
  $$('nav.abas button[aria-current]').forEach(x => x.setAttribute('aria-current', 'page'));
  window.scrollTo(0, 0);
  if (v === 'vFichas') { renderFichas(false); renderFichas(true); }
  if (v === 'vResumo') { renderResumo(false); renderResumo(true); }
}));

// ---------- início ----------
montarSeg($('[data-campo=climaManha]'), CLIMA, 'climaManha');
montarSeg($('[data-campo=climaTarde]'), CLIMA, 'climaTarde');
montarSeg($('[data-campo=atividade]'), ATIV, 'atividade');
montarChips($('[data-multi=infra]'), INFRA, 'infra');
montarChips($('[data-multi=servicos]'), SERV, 'servicos');
montarAspectos();
restaurar();
if (senha()) mostrarApp(); else mostrarLogin(API ? '' : 'O app ainda não foi configurado: falta o endereço do servidor no arquivo config.js.');

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sem modo offline neste navegador */ });
}
}
