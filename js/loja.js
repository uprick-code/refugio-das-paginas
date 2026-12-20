// Lojinha (pública, sem login): vitrine de cartelas e kits, sacola que soma os valores e pedido
// guardado para a Taís (coleção "pedidos") + mensagem pronta para o WhatsApp dela. Sem pagamento no site.
import { db, esc, carregarCapas } from "./firebase.js?v=20261219c";
import { brl, CONFIG_PADRAO, imgLoja, fotoProduto, precoMin, foneWa } from "./loja-comum.js?v=20261219c";
import {
  doc, getDoc, getDocs, addDoc, collection, query, where, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const $ = (s) => document.querySelector(s);
const L = { produtos: [], config: { ...CONFIG_PADRAO }, filtro: "todas", sacola: [] };
try { L.sacola = JSON.parse(localStorage.getItem("refugio-sacola") || "[]"); } catch (e) {}
const salvarSacola = () => { try { localStorage.setItem("refugio-sacola", JSON.stringify(L.sacola)); } catch (e) {} };

const codigo = (letra) => letra + "-" + Date.now().toString(36).slice(-4).toUpperCase() + Math.random().toString(36).slice(2, 4).toUpperCase();

async function carregar() {
  try {
    const [c, s] = await Promise.all([
      getDoc(doc(db, "config", "loja")).catch(() => null),
      getDocs(query(collection(db, "loja"), where("situacao", "in", ["disponivel", "esgotado"])))
    ]);
    if (c && c.exists()) L.config = { ...CONFIG_PADRAO, ...c.data() };
    L.produtos = s.docs.map(d => ({ id: d.id, ...d.data() })).filter(p => (p.opcoes || []).length)
      .sort((a, b) => (b.destaque ? 1 : 0) - (a.destaque ? 1 : 0) || (a.ordem ?? 999) - (b.ordem ?? 999));
  } catch (err) {
    console.error(err);
    $("#lojaCarregando").textContent = "Não foi possível carregar as cartelas agora. Tente de novo em instantes.";
    return;
  }
  $("#lojaCarregando").hidden = true;
  if (L.config.aviso) { $("#lojaInfo").textContent = L.config.aviso; $("#lojaInfo").hidden = false; }
  if (L.config.aberta === false) {
    $("#lojaInfo").textContent = "A lojinha está pausada por enquanto. Você pode olhar as cartelas e voltar em breve para fazer seu pedido.";
    $("#lojaInfo").hidden = false;
  }
  $("#filtroKit").hidden = !L.produtos.some(p => p.tipo === "kit");
  $("#leque").innerHTML = L.produtos.filter(p => p.tipo !== "kit").slice(0, 3).map(p => imgLoja(p)).join("");
  // Limpa da sacola o que saiu da vitrine ou mudou de preço.
  L.sacola = L.sacola.filter(i => { const p = achar(i.id); return p && p.situacao === "disponivel" && p.opcoes.some(o => o.nome === i.opcao); });
  salvarSacola();
  grade(); contar(); carregarCapas();
  abrirPeloEndereco();
}
const achar = (id) => L.produtos.find(p => p.id === id);
const valorDe = (i) => { const p = achar(i.id); return Number(p?.opcoes.find(o => o.nome === i.opcao)?.valor) || 0; };
const total = () => L.sacola.reduce((s, i) => s + valorDe(i) * i.q, 0);
const contar = () => { $("#nSacola").textContent = L.sacola.reduce((s, i) => s + i.q, 0); };
const tag = (p) => p.tipo === "kit" ? `<span class="loja-tag kit">Kit</span>`
  : p.grupo === "clube" ? `<span class="loja-tag">Acervo do clube</span>` : `<span class="loja-tag fora">Outras leituras</span>`;

function grade() {
  const q = $("#busca").value.trim().toLowerCase();
  const lista = L.produtos.filter(p => (L.filtro === "todas" || (L.filtro === "kit" ? p.tipo === "kit" : p.tipo !== "kit" && p.grupo === L.filtro))
    && (!q || `${p.titulo} ${p.autor || ""}`.toLowerCase().includes(q)));
  $("#grade").innerHTML = lista.map(p => `<button class="loja-prod" type="button" data-p="${esc(p.id)}">
    <span class="loja-foto">${fotoProduto(p, L.produtos)}${p.situacao === "esgotado" ? `<span class="loja-esgotado">Esgotado</span>` : ""}</span>
    <span class="loja-tx">${tag(p)}<b class="loja-nome">${esc(p.titulo)}</b>${p.autor ? `<span class="small">${esc(p.autor)}</span>` : ""}
      <span class="loja-preco">${p.opcoes.length > 1 ? "a partir de " : ""}${brl(precoMin(p))}</span></span></button>`).join("")
    || `<p class="small">Nenhuma cartela encontrada.</p>`;
  carregarCapas();
}

function abrirProduto(id) {
  const p = achar(id); if (!p) return;
  let opcao = p.opcoes[p.opcoes.length > 1 ? 1 : 0].nome, q = 1;
  const inclui = p.tipo === "kit" ? (p.kitItens || []).map(achar).filter(Boolean) : [];
  const desenhar = () => {
    const v = Number(p.opcoes.find(o => o.nome === opcao)?.valor) || 0;
    const pode = p.situacao === "disponivel" && L.config.aberta !== false;
    $("#prodBox").innerHTML = `<button class="loja-x" type="button" aria-label="Fechar" data-fechar>×</button>
    <div class="loja-det"><div class="loja-det-img">${fotoProduto(p, L.produtos)}</div>
    <div class="loja-det-tx">${tag(p)}
      <h2 id="prodTitulo">${esc(p.titulo)}</h2>${p.autor ? `<span class="small">${esc(p.autor)}</span>` : ""}
      ${p.descricao ? `<p>${esc(p.descricao)}</p>` : ""}
      ${inclui.length ? `<div><span class="small">Este kit traz:</span><ul class="loja-kit">${inclui.map(c => `<li>${imgLoja(c)}<span>${esc(c.titulo)}</span></li>`).join("")}</ul></div>` : ""}
      <div><span class="small">${p.opcoes.length > 1 ? "Escolha a opção" : "Opção"}</span>
        <div class="loja-opcoes">${p.opcoes.map(o => `<button type="button" data-op="${esc(o.nome)}" aria-pressed="${o.nome === opcao}">${esc(o.nome)} · ${brl(o.valor)}</button>`).join("")}</div></div>
      ${pode ? `<div class="loja-add"><span class="loja-qtd"><button type="button" data-q="-1" aria-label="Menos um">−</button><span>${q}</span><button type="button" data-q="1" aria-label="Mais um">+</button></span>
        <button class="btn solid" type="button" data-add>Colocar na sacola · ${brl(v * q)}</button></div>`
        : `<p class="loja-info">${p.situacao === "esgotado" ? "Esgotado no momento. Que tal pedir pelo formulário de pedido especial?" : "A lojinha está pausada; volte em breve."}</p>`}
    </div></div>`;
    carregarCapas($("#prodBox"));
  };
  desenhar();
  $("#prodBox").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.op) { opcao = b.dataset.op; desenhar(); }
    else if (b.dataset.q) { q = Math.max(1, Math.min(50, q + Number(b.dataset.q))); desenhar(); }
    else if (b.hasAttribute("data-add")) {
      const i = L.sacola.find(x => x.id === id && x.opcao === opcao);
      i ? i.q = Math.min(50, i.q + q) : L.sacola.push({ id, opcao, q });
      salvarSacola(); contar(); $("#dProd").close(); abrirSacola();
    } else if (b.hasAttribute("data-fechar")) $("#dProd").close();
  };
  if (!$("#dProd").open) $("#dProd").showModal();
  history.replaceState(null, "", "#" + id);
}

function abrirSacola() {
  const linhas = L.sacola.map((i, k) => { const p = achar(i.id); return `<div class="loja-item">${fotoProduto(p, L.produtos)}
    <div><b>${esc(p.titulo)}</b><div class="small">${esc(i.opcao)} · ${brl(valorDe(i))}</div>
    <span class="loja-qtd"><button type="button" data-k="${k}" data-d="-1" aria-label="Menos um">−</button><span>${i.q}</span><button type="button" data-k="${k}" data-d="1" aria-label="Mais um">+</button></span></div>
    <b>${brl(valorDe(i) * i.q)}</b></div>`; }).join("");
  const aberta = L.config.aberta !== false;
  $("#sacBox").innerHTML = `<button class="loja-x" type="button" aria-label="Fechar" data-fechar>×</button><h2>Sua sacola</h2>
  ${L.sacola.length ? `${linhas}<div class="loja-total"><span>Total dos adesivos</span><b>${brl(total())}</b></div>
    <p class="small">Sem pagamento pelo site: a Taís combina o pagamento e a entrega com você pelo WhatsApp.</p>
    ${aberta ? `<form id="fPed" class="loja-form" autocomplete="on">
      <div class="field"><label for="pNome">Seu nome</label><input id="pNome" required maxlength="80" autocomplete="name"></div>
      <div class="field"><label for="pFone">Seu WhatsApp</label><input id="pFone" required maxlength="30" inputmode="tel" autocomplete="tel" placeholder="(48) 99999-9999"></div>
      <div class="field"><label for="pEmail">Seu e-mail</label><input id="pEmail" type="email" required maxlength="120" autocomplete="email" placeholder="voce@exemplo.com"></div>
      <div class="field"><label for="pEnt">Entrega</label><select id="pEnt">${(L.config.entregas || []).map(t => `<option>${esc(t)}</option>`).join("")}</select></div>
      <div class="field"><label for="pObs">Observação (opcional)</label><textarea id="pObs" rows="2" maxlength="600" placeholder="Ex.: é para presente"></textarea></div>
      <input id="pSite" class="loja-mel" tabindex="-1" autocomplete="off" aria-hidden="true">
      <button class="btn solid" type="submit">Enviar pedido · ${brl(total())}</button>
      <p class="erro" id="pErro" role="alert"></p>
    </form>` : `<p class="loja-info">A lojinha está pausada; volte em breve para enviar o pedido.</p>`}`
    : `<p class="small">A sacola está vazia. Escolha uma cartela na vitrine.</p>`}`;
  carregarCapas($("#sacBox"));
  $("#sacBox").onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.k) {
      const i = L.sacola[Number(b.dataset.k)]; i.q = Math.min(50, i.q + Number(b.dataset.d));
      if (i.q < 1) L.sacola.splice(Number(b.dataset.k), 1);
      salvarSacola(); contar(); abrirSacola();
    } else if (b.hasAttribute("data-fechar")) $("#dSacola").close();
  };
  const f = $("#fPed"); if (f) f.onsubmit = enviarPedido;
  if (!$("#dSacola").open) $("#dSacola").showModal();
}

// Guarda o pedido. Se as regras do Firebase ainda forem as antigas (sem o campo e-mail), guarda o e-mail na observação.
async function guardarPedido(ped) {
  try { await addDoc(collection(db, "pedidos"), ped); }
  catch (err) {
    if (!ped.email) throw err;
    const { email, ...resto } = ped;
    resto.obs = [resto.obs, "E-mail: " + email].filter(Boolean).join(" · ").slice(0, 600);
    await addDoc(collection(db, "pedidos"), resto);
  }
}
function podeEnviar() {
  try { const t = Number(localStorage.getItem("refugio-ultimo-pedido") || 0); if (Date.now() - t < 60000) return false; } catch (e) {}
  return true;
}
function marcarEnvio() { try { localStorage.setItem("refugio-ultimo-pedido", String(Date.now())); } catch (e) {} }

async function enviarPedido(ev) {
  ev.preventDefault();
  if ($("#pSite").value) return;
  const erro = $("#pErro"); erro.textContent = "";
  if (!podeEnviar()) { erro.textContent = "Você acabou de enviar um pedido. Espere um minutinho para mandar outro."; return; }
  const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
  const itens = L.sacola.map(i => ({ id: i.id, titulo: achar(i.id).titulo, opcao: i.opcao, q: i.q, valor: valorDe(i) }));
  const ped = {
    tipo: "pedido", codigo: codigo("R"), nome: $("#pNome").value.trim().slice(0, 80), fone: $("#pFone").value.trim().slice(0, 30), email: $("#pEmail").value.trim().slice(0, 120),
    entrega: $("#pEnt").value.slice(0, 120), obs: $("#pObs").value.trim().slice(0, 600), itens, total: total(), livro: "", ideia: "",
    situacao: "Novo", criadoEm: serverTimestamp()
  };
  try {
    await guardarPedido(ped);
  } catch (err) {
    console.error(err); btn.disabled = false;
    erro.textContent = "Não foi possível enviar o pedido. Confira sua conexão e tente de novo."; return;
  }
  marcarEnvio();
  const msg = `Olá, Taís! Fiz o pedido ${ped.codigo} na Lojinha do Refúgio:\n`
    + itens.map(i => `• ${i.q}× ${i.titulo} (${i.opcao}) — ${brl(i.valor * i.q)}`).join("\n")
    + `\nTotal dos adesivos: ${brl(ped.total)}\nEntrega: ${ped.entrega}` + (ped.obs ? `\nObs.: ${ped.obs}` : "") + `\n${ped.nome}`;
  L.sacola = []; salvarSacola(); contar(); $("#dSacola").close();
  telaFinal(ped.codigo, msg);
}

async function enviarEspecial(ev) {
  ev.preventDefault();
  if ($("#eSite").value) return;
  const erro = $("#eErro"); erro.textContent = "";
  if (L.config.aberta === false) { erro.textContent = "A lojinha está pausada; volte em breve."; return; }
  if (!podeEnviar()) { erro.textContent = "Você acabou de enviar um pedido. Espere um minutinho para mandar outro."; return; }
  const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
  const ped = {
    tipo: "especial", codigo: codigo("E"), nome: $("#eNome").value.trim().slice(0, 80), fone: $("#eFone").value.trim().slice(0, 30), email: $("#eEmail").value.trim().slice(0, 120),
    entrega: "", obs: "", itens: [], total: 0, livro: $("#eLivro").value.trim().slice(0, 200), ideia: $("#eIdeia").value.trim().slice(0, 1000),
    situacao: "Novo", criadoEm: serverTimestamp()
  };
  try { await guardarPedido(ped); }
  catch (err) { console.error(err); btn.disabled = false; erro.textContent = "Não foi possível enviar. Tente de novo."; return; }
  marcarEnvio(); btn.disabled = false; ev.target.reset();
  telaFinal(ped.codigo, `Olá, Taís! Fiz o pedido especial ${ped.codigo} na Lojinha do Refúgio:\nLivro: ${ped.livro}\nIdeia: ${ped.ideia || "—"}\n${ped.nome}`);
}

function telaFinal(cod, msg) {
  const wa = foneWa(L.config.whatsapp);
  $("#fimBox").innerHTML = `<button class="loja-x" type="button" aria-label="Fechar" data-fechar>×</button>
  <p class="loja-mao">obrigada!</p><h2>Pedido ${esc(cod)} enviado</h2>
  <p>Seu pedido já chegou para a Taís. Para agilizar, mande também esta mensagem pelo WhatsApp:</p>
  <div class="loja-msg">${esc(msg)}</div>
  <div class="loja-add">${wa ? `<a class="btn loja-wa" href="https://wa.me/${wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Abrir WhatsApp com o pedido</a>` : ""}
  <button class="btn" type="button" id="btnCopiar">Copiar mensagem</button></div>
  ${wa ? "" : `<p class="small">A Taís vai entrar em contato pelo número que você informou.</p>`}`;
  $("#fimBox").onclick = async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.id === "btnCopiar") { try { await navigator.clipboard.writeText(msg); b.textContent = "Mensagem copiada"; } catch (err) { b.textContent = "Não foi possível copiar"; } }
    else if (b.hasAttribute("data-fechar")) $("#dFim").close();
  };
  $("#dFim").showModal();
}

function abrirPeloEndereco() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (id && achar(id)) abrirProduto(id);
}

document.querySelector(".loja-filtros").addEventListener("click", (e) => {
  const b = e.target.closest("[data-f]"); if (!b) return;
  L.filtro = b.dataset.f;
  document.querySelectorAll("[data-f]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  grade();
});
$("#busca").addEventListener("input", grade);
$("#grade").addEventListener("click", (e) => { const b = e.target.closest("[data-p]"); if (b) abrirProduto(b.dataset.p); });
$("#btnSacola").addEventListener("click", abrirSacola);
$("#formEsp").addEventListener("submit", enviarEspecial);
$("#btnTopo").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
$("#dProd").addEventListener("close", () => { if (location.hash) history.replaceState(null, "", location.pathname + location.search); });
document.querySelectorAll(".loja-dlg").forEach(d => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));
document.querySelectorAll(".ano-atual").forEach(s => { s.textContent = new Date().getFullYear(); });
carregar();
