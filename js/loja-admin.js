// Painel: Lojinha (resumo do mês, pedidos, cartelas e kits, configurações).
import { db, esc, prepararIlustracao, guardarCapaNoCache, carregarCapas, MESES_CAP } from "./firebase.js?v=20261219c";
import { brl, CONFIG_PADRAO, imgLoja, fotoProduto, precoMin, foneWa, SITUACOES, VENDIDO } from "./loja-comum.js?v=20261219c";
import {
  doc, setDoc, updateDoc, deleteDoc, collection, onSnapshot, writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const $ = (s) => document.querySelector(s);
const A = { produtos: [], pedidos: [], config: { ...CONFIG_PADRAO }, edit: null, imgNova: null, filtro: "abertos", mes: "" };
const ABERTOS = ["Novo", "Combinado", "Pago", "Em produção"];

// As 19 cartelas da primeira leva, com as imagens da pasta loja/. Entram escondidas e sem preço:
// a Taís confere, põe os valores e marca "Disponível".
const INICIAIS = [
  ["passaro-morto", "O peso do pássaro morto", "Aline Bei", "clube"],
  ["vacas", "As vacas não me olham mais na cara", "Dora Freind", "clube"],
  ["pequenas-alegrias", "As pequenas alegrias", "Virginie Grimaldi", "clube"],
  ["assim-na-terra", "Assim na terra como embaixo da terra", "Ana Paula Maia", "clube"],
  ["livreiro-de-gaza", "O livreiro de Gaza", "Rachid Benzine", "clube"],
  ["piores-noticias", "Eu receberia as piores notícias dos seus lindos lábios", "Marçal Aquino", "clube"],
  ["eu-que-nunca-conheci", "Eu que nunca conheci os homens", "Jacqueline Harpman", "clube"],
  ["os-imortais", "Os imortais", "Paulliny Tort", "clube"],
  ["insustentavel-leveza", "A insustentável leveza do ser", "Milan Kundera", "outras"],
  ["deserto-dos-tartaros", "O deserto dos tártaros", "Dino Buzzati", "outras"],
  ["retrato-de-casamento", "O retrato de casamento", "Maggie O’Farrell", "outras"],
  ["reacender-estrelas", "Tempo de reacender estrelas", "Virginie Grimaldi", "outras"],
  ["rouxinol", "O rouxinol", "Kristin Hannah", "outras"],
  ["mar-de-tinta-leitora", "Mar de tinta e ouro: A leitora", "Traci Chee", "outras"],
  ["mar-de-tinta-oradora", "Mar de tinta e ouro: A oradora", "Traci Chee", "outras"],
  ["assistente-do-vilao", "Assistente do vilão", "Hannah Nicole Maehrer", "outras"],
  ["binding-13", "Binding 13", "Chloe Walsh", "outras"],
  ["verity", "Verity", "Colleen Hoover", "outras"],
  ["amanhecer-na-colheita", "Amanhecer na colheita", "Suzanne Collins", "outras"]
];
const OPCOES_EXEMPLO = "A6 · 10×15 cm | 0\nA5 · 15×21 cm | 0";
const SIT_PROD = { disponivel: "Disponível", esgotado: "Esgotado", oculto: "Escondido" };

export function iniciarLojaAdmin() {
  $("#lojaAdmin").innerHTML = `
  <div class="caixa loja-resumo">
    <div class="loja-resumo-topo"><h3>Resumo do mês</h3><select id="lMes" aria-label="Mês do resumo"></select></div>
    <div class="loja-numeros" id="lNumeros"></div>
    <h4>Mais pedidas</h4><div id="lTop"></div>
    <p class="small">"Vendido" soma os pedidos do mês marcados como Pago, Em produção ou Entregue. Pedidos especiais entram depois que a Taís lança o valor.</p>
  </div>

  <div class="caixa">
    <div class="loja-resumo-topo"><h3>Pedidos</h3>
      <select id="lFiltro" aria-label="Mostrar pedidos"><option value="abertos">Em aberto</option><option value="todos">Todos</option>${SITUACOES.map(s => `<option>${s}</option>`).join("")}</select></div>
    <div class="tabela-wrap"><table><thead><tr><th>Pedido</th><th>Pessoa</th><th>Itens</th><th>Total</th><th>Situação</th><th></th></tr></thead><tbody id="tPedidos"></tbody></table></div>
  </div>

  <div class="painel-grid loja-prod-grid">
    <div class="caixa">
      <h3 id="lpTitulo">Nova cartela ou kit</h3>
      <form id="formLoja" autocomplete="off">
        <div class="checks" role="radiogroup" aria-label="Tipo"><label><input type="radio" name="lpTipo" value="cartela" checked> Cartela</label><label><input type="radio" name="lpTipo" value="kit"> Kit</label></div>
        <div class="field"><label for="lpNome">Título</label><input id="lpNome" maxlength="120" required placeholder="O peso do pássaro morto"></div>
        <div class="linha">
          <div class="field so-cartela"><label for="lpAutor">Autora ou autor</label><input id="lpAutor" maxlength="80"></div>
          <div class="field so-cartela"><label for="lpGrupo">Grupo</label><select id="lpGrupo"><option value="clube">Do acervo do clube</option><option value="outras">Outras leituras</option></select></div>
        </div>
        <div class="field"><label for="lpDesc">Descrição (opcional)</label><textarea id="lpDesc" rows="2" maxlength="600" placeholder="Uma cartela com cerca de 20 adesivos: personagens, cenários, objetos e frases do livro."></textarea></div>
        <div class="field"><label for="lpOpcoes">Opções e preços</label><textarea id="lpOpcoes" rows="3" required placeholder="${OPCOES_EXEMPLO}"></textarea>
          <span class="small">Uma por linha: nome da opção | valor em reais. Ex.: <code>A5 · 15×21 cm | 18</code>. Uma linha só, se houver um preço único.</span></div>
        <div class="field so-kit" hidden><span class="lbl">Cartelas do kit</span><div class="loja-kit-esc" id="lpKit"></div></div>
        <div class="field"><span class="lbl">Imagem</span>
          <div class="loja-img-prev" id="lpPrev"></div>
          <input type="file" id="lpImg" accept="image/*" aria-label="Enviar imagem">
          <span class="small">JPG ou PNG. O site reduz a imagem sozinho.</span></div>
        <div class="linha">
          <div class="field"><label for="lpSit">Situação</label><select id="lpSit">${Object.entries(SIT_PROD).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></div>
          <div class="checks" style="align-self:end"><label><input type="checkbox" id="lpDest"> Destaque (aparece primeiro)</label></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn solid" type="submit">Salvar</button>
          <button class="btn" type="button" id="lpCancelar" hidden>Cancelar edição</button>
        </div>
        <p class="erro" id="lpErro" role="alert"></p><p class="ok" id="lpOk" role="status"></p>
      </form>
    </div>
    <div>
      <div class="loja-resumo-topo"><h3>Na vitrine</h3><a class="btn mini" href="loja.html" target="_blank" rel="noopener">Ver a lojinha ↗</a></div>
      <div id="lpImportar"></div>
      <ul class="loja-adm-lista" id="lpLista"></ul>
    </div>
  </div>

  <div class="caixa">
    <h3>Configurações da lojinha</h3>
    <form id="formCfg" autocomplete="off">
      <div class="linha">
        <div class="field"><label for="cfWa">WhatsApp da Taís (com DDD)</label><input id="cfWa" inputmode="tel" maxlength="30" placeholder="(48) 99999-9999">
          <span class="small">É para este número que o botão "Abrir WhatsApp com o pedido" manda a mensagem.</span></div>
        <div class="checks" style="align-self:end"><label><input type="checkbox" id="cfAberta"> Lojinha aberta para pedidos</label></div>
      </div>
      <div class="field"><label for="cfAviso">Aviso no topo da lojinha (opcional)</label><input id="cfAviso" maxlength="200" placeholder="Produção em até 10 dias. Entregas nos encontros do clube."></div>
      <div class="field"><label for="cfMsg">Mensagem padrão para responder</label><textarea id="cfMsg" rows="4" maxlength="800"></textarea>
        <span class="small">Usada nos botões WhatsApp e E-mail de cada pedido. Marcadores: <code>{nome}</code>, <code>{pedido}</code>, <code>{itens}</code>, <code>{total}</code>.</span></div>
      <div class="field"><label for="cfEnt">Formas de entrega</label><textarea id="cfEnt" rows="3"></textarea><span class="small">Uma por linha.</span></div>
      <button class="btn solid" type="submit">Salvar configurações</button>
      <p class="ok" id="cfOk" role="status"></p><p class="erro" id="cfErro" role="alert"></p>
    </form>
  </div>`;

  document.querySelectorAll('[name="lpTipo"]').forEach(r => r.addEventListener("change", ajustarTipo));
  $("#lpImg").addEventListener("change", escolherImagem);
  $("#formLoja").addEventListener("submit", salvarProduto);
  $("#lpCancelar").addEventListener("click", limpar);
  $("#lpLista").addEventListener("click", cliqueLista);
  $("#lpImportar").addEventListener("click", (e) => { if (e.target.closest("#lpImpBtn")) importar(); });
  $("#formCfg").addEventListener("submit", salvarConfig);
  $("#lFiltro").addEventListener("change", (e) => { A.filtro = e.target.value; renderPedidos(); });
  $("#lMes").addEventListener("change", (e) => { A.mes = e.target.value; renderResumo(); });
  $("#tPedidos").addEventListener("change", mudarSituacao);
  $("#tPedidos").addEventListener("click", cliquePedido);
  limpar();

  onSnapshot(collection(db, "loja"), s => {
    A.produtos = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => (a.ordem ?? 999) - (b.ordem ?? 999));
    renderLista(); renderKitEscolha();
  }, err => console.error(err));
  onSnapshot(collection(db, "pedidos"), s => {
    A.pedidos = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => quando(b) - quando(a));
    renderPedidos(); renderResumo();
  }, err => console.error(err));
  onSnapshot(doc(db, "config", "loja"), s => {
    A.config = { ...CONFIG_PADRAO, ...(s.exists() ? s.data() : {}) };
    $("#cfWa").value = A.config.whatsapp || ""; $("#cfAberta").checked = A.config.aberta !== false;
    $("#cfAviso").value = A.config.aviso || ""; $("#cfEnt").value = (A.config.entregas || []).join("\n");
    $("#cfMsg").value = A.config.mensagem || MSG_PADRAO; renderPedidos();
  }, err => console.error(err));
}

/* ---------- resumo do mês ---------- */
const quando = (p) => (p.criadoEm?.seconds ? p.criadoEm.seconds * 1000 : Date.now());
const chaveMes = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const nomeMes = (k) => { const [a, m] = k.split("-").map(Number); return `${MESES_CAP[m - 1]} de ${a}`; };
function renderResumo() {
  const agora = chaveMes(Date.now());
  const meses = [...new Set([agora, ...A.pedidos.map(p => chaveMes(quando(p)))])].sort().reverse();
  if (!A.mes || !meses.includes(A.mes)) A.mes = agora;
  $("#lMes").innerHTML = meses.map(k => `<option value="${k}"${k === A.mes ? " selected" : ""}>${nomeMes(k)}</option>`).join("");
  const doMes = A.pedidos.filter(p => chaveMes(quando(p)) === A.mes && p.situacao !== "Cancelado");
  const vendidos = doMes.filter(p => VENDIDO.includes(p.situacao));
  const abertos = doMes.filter(p => ["Novo", "Combinado"].includes(p.situacao));
  const soma = (l) => l.reduce((s, p) => s + (Number(p.total) || 0), 0);
  const unidades = vendidos.reduce((s, p) => s + (p.itens || []).reduce((t, i) => t + (Number(i.q) || 0), 0), 0);
  $("#lNumeros").innerHTML = [
    ["Vendido no mês", brl(soma(vendidos)), `${vendidos.length} pedido${vendidos.length === 1 ? "" : "s"} · ${unidades} ite${unidades === 1 ? "m" : "ns"}`],
    ["Em aberto", brl(soma(abertos)), `${abertos.length} pedido${abertos.length === 1 ? "" : "s"} novos ou combinados`],
    ["Pedidos no mês", String(doMes.length), `${doMes.filter(p => p.tipo === "especial").length} especiais`]
  ].map(([t, v, s]) => `<div class="loja-num"><span class="small">${t}</span><b>${v}</b><span class="small">${s}</span></div>`).join("");
  const conta = new Map();
  doMes.forEach(p => (p.itens || []).forEach(i => conta.set(i.titulo, (conta.get(i.titulo) || 0) + (Number(i.q) || 0))));
  const top = [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const max = top[0]?.[1] || 1;
  $("#lTop").innerHTML = top.length ? top.map(([t, q]) => `<div class="loja-barra"><span>${esc(t)}</span><span class="loja-barra-f"><i style="width:${Math.round(q / max * 100)}%"></i></span><b>${q}</b></div>`).join("")
    : `<p class="small">Nenhum pedido neste mês ainda.</p>`;
}

/* ---------- pedidos ---------- */
export const MSG_PADRAO = "Olá, {nome}! Aqui é a Taís, do Refúgio das Páginas. Recebi seu pedido {pedido} na Lojinha:\n{itens}\nTotal: {total}\nVamos combinar o pagamento e a entrega?";
// Texto pronto para responder, com o número do pedido. A Taís muda o modelo em Configurações.
function mensagemPara(p) {
  const itens = p.tipo === "especial" ? `Pedido especial: ${p.livro || ""}`
    : (p.itens || []).map(i => `• ${i.q}× ${i.titulo} (${i.opcao})`).join("\n");
  const total = p.tipo === "especial" && !Number(p.total) ? "a combinar" : brl(p.total);
  return (A.config.mensagem || MSG_PADRAO).replace(/\{nome\}/g, String(p.nome || "").split(" ")[0])
    .replace(/\{pedido\}/g, p.codigo || "").replace(/\{itens\}/g, itens).replace(/\{total\}/g, total);
}
function renderPedidos() {
  const novos = A.pedidos.filter(p => p.situacao === "Novo").length;
  const selo = document.getElementById("lojaNovos");
  if (selo) { selo.textContent = novos + (novos === 1 ? " novo" : " novos"); selo.hidden = !novos; }
  const l = A.pedidos.filter(p => A.filtro === "todos" ? true : A.filtro === "abertos" ? ABERTOS.includes(p.situacao) : p.situacao === A.filtro);
  $("#tPedidos").innerHTML = l.length ? l.map(p => {
    const d = new Date(quando(p));
    const itens = p.tipo === "especial"
      ? `<b>Pedido especial</b><br>${esc(p.livro)}${p.ideia ? `<div class="small">${esc(p.ideia)}</div>` : ""}`
      : (p.itens || []).map(i => `${i.q}× ${esc(i.titulo)} <span class="small">(${esc(i.opcao)})</span>`).join("<br>");
    const wa = foneWa(p.fone), txt = mensagemPara(p);
    const email = p.email || (String(p.obs || "").match(/E-mail: (\S+@\S+)/) || [])[1] || "";
    return `<tr class="${p.situacao === "Novo" ? "loja-novo" : ""}">
      <td><b>${esc(p.codigo || p.id.slice(0, 6))}</b><div class="small">${d.toLocaleDateString("pt-BR")} ${d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</div></td>
      <td>${esc(p.nome)}<div class="small">${esc(p.fone)}</div>${email ? `<div class="small">${esc(email)}</div>` : ""}${p.entrega ? `<div class="small">${esc(p.entrega)}</div>` : ""}${p.obs ? `<div class="small">Obs.: ${esc(p.obs)}</div>` : ""}</td>
      <td>${itens}</td>
      <td>${p.tipo === "especial" ? `<input class="loja-valor" type="number" min="0" step="0.5" value="${Number(p.total) || ""}" data-valor="${esc(p.id)}" aria-label="Valor combinado" placeholder="R$">` : `<b>${brl(p.total)}</b>`}</td>
      <td><select data-sit="${esc(p.id)}" aria-label="Situação do pedido">${SITUACOES.map(s => `<option${s === p.situacao ? " selected" : ""}>${s}</option>`).join("")}</select></td>
      <td class="loja-resp">${wa ? `<a class="btn mini loja-wa" href="https://wa.me/${wa}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">WhatsApp</a>` : ""}
        ${email ? `<a class="btn mini" href="mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(`Seu pedido ${p.codigo || ""} na Lojinha do Refúgio`)}&body=${encodeURIComponent(txt)}">E-mail</a>` : ""}
        <button class="btn mini perigo" type="button" data-apagaped="${esc(p.id)}">Apagar</button></td></tr>`;
  }).join("") : `<tr><td colspan="6" class="vazio">Nenhum pedido ${A.filtro === "abertos" ? "em aberto" : "aqui"}.</td></tr>`;
}
async function mudarSituacao(e) {
  const id = e.target.dataset.sit || e.target.dataset.valor; if (!id) return;
  const dados = e.target.dataset.sit ? { situacao: e.target.value } : { total: Math.max(0, Number(e.target.value) || 0) };
  try { await updateDoc(doc(db, "pedidos", id), dados); } catch (err) { console.error(err); alert("Não foi possível salvar. Tente de novo."); }
}
async function cliquePedido(e) {
  const b = e.target.closest("[data-apagaped]"); if (!b) return;
  if (!confirm("Apagar este pedido? Isso não tem volta.")) return;
  try { await deleteDoc(doc(db, "pedidos", b.dataset.apagaped)); } catch (err) { console.error(err); }
}

/* ---------- cartelas e kits ---------- */
const tipoAtual = () => document.querySelector('[name="lpTipo"]:checked').value;
function ajustarTipo() {
  const kit = tipoAtual() === "kit";
  document.querySelectorAll("#formLoja .so-cartela").forEach(x => x.hidden = kit);
  document.querySelector("#formLoja .so-kit").hidden = !kit;
}
function renderKitEscolha(sel) {
  const marcados = sel || [...document.querySelectorAll("#lpKit input:checked")].map(i => i.value);
  const cartelas = A.produtos.filter(p => p.tipo !== "kit");
  $("#lpKit").innerHTML = cartelas.length ? cartelas.map(p => `<label><input type="checkbox" value="${esc(p.id)}"${marcados.includes(p.id) ? " checked" : ""}> ${esc(p.titulo)}</label>`).join("")
    : `<span class="small">Cadastre as cartelas primeiro.</span>`;
}
function lerOpcoes(txt) {
  return txt.split("\n").map(l => l.trim()).filter(Boolean).map(l => {
    const [n, v] = l.split("|"); return { nome: (n || "").trim().slice(0, 60), valor: Math.max(0, Number(String(v || "").replace(",", ".").replace(/[^\d.]/g, "")) || 0) };
  }).filter(o => o.nome).slice(0, 8);
}
function limpar() {
  A.edit = null; A.imgNova = null;
  $("#formLoja").reset(); ajustarTipo(); renderKitEscolha([]);
  $("#lpTitulo").textContent = "Nova cartela ou kit"; $("#lpCancelar").hidden = true;
  $("#lpPrev").innerHTML = ""; $("#lpErro").textContent = "";
}
function editar(p) {
  limpar();
  A.edit = p.id;
  document.querySelector(`[name="lpTipo"][value="${p.tipo === "kit" ? "kit" : "cartela"}"]`).checked = true; ajustarTipo();
  $("#lpNome").value = p.titulo || ""; $("#lpAutor").value = p.autor || ""; $("#lpGrupo").value = p.grupo === "clube" ? "clube" : "outras";
  $("#lpDesc").value = p.descricao || ""; $("#lpOpcoes").value = (p.opcoes || []).map(o => `${o.nome} | ${String(o.valor).replace(".", ",")}`).join("\n");
  $("#lpSit").value = SIT_PROD[p.situacao] ? p.situacao : "oculto"; $("#lpDest").checked = !!p.destaque;
  renderKitEscolha(p.kitItens || []);
  $("#lpPrev").innerHTML = fotoProduto(p, A.produtos); carregarCapas($("#lpPrev"));
  $("#lpTitulo").textContent = "Editar: " + p.titulo; $("#lpCancelar").hidden = false;
  $("#formLoja").scrollIntoView({ behavior: "smooth", block: "start" });
}
async function escolherImagem(e) {
  const f = e.target.files[0]; if (!f) return;
  $("#lpErro").textContent = "";
  try { A.imgNova = await prepararIlustracao(f); $("#lpPrev").innerHTML = `<img src="${A.imgNova}" alt="Prévia da imagem">`; }
  catch (err) { A.imgNova = null; $("#lpErro").textContent = err.message; }
}
function idNovo(titulo) {
  const base = titulo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "item";
  let id = base, n = 2; while (A.produtos.some(p => p.id === id)) id = `${base}-${n++}`;
  return id;
}
async function salvarProduto(ev) {
  ev.preventDefault();
  $("#lpErro").textContent = ""; $("#lpOk").textContent = "";
  const opcoes = lerOpcoes($("#lpOpcoes").value);
  if (!opcoes.length) { $("#lpErro").textContent = "Escreva pelo menos uma opção com o valor, como: Cartela A5 | 18"; return; }
  const kit = tipoAtual() === "kit";
  const kitItens = kit ? [...document.querySelectorAll("#lpKit input:checked")].map(i => i.value) : [];
  if (kit && kitItens.length < 2) { $("#lpErro").textContent = "Marque pelo menos duas cartelas para o kit."; return; }
  const sit = $("#lpSit").value;
  if (sit !== "oculto" && opcoes.some(o => !o.valor)) { $("#lpErro").textContent = "Há opção sem valor. Preencha os preços antes de deixar disponível."; return; }
  const btn = ev.target.querySelector("button[type=submit]"); btn.disabled = true;
  const id = A.edit || idNovo($("#lpNome").value.trim());
  const antigo = A.produtos.find(p => p.id === id) || {};
  const dados = {
    tipo: kit ? "kit" : "cartela", titulo: $("#lpNome").value.trim().slice(0, 120), autor: kit ? "" : $("#lpAutor").value.trim().slice(0, 80),
    grupo: kit ? "kit" : $("#lpGrupo").value, descricao: $("#lpDesc").value.trim().slice(0, 600), opcoes, kitItens,
    situacao: sit, destaque: $("#lpDest").checked, atualizadoEm: Date.now()
  };
  if (!A.edit) { dados.ordem = A.produtos.length; dados.criadoEm = Date.now(); }
  try {
    if (A.imgNova) {
      await setDoc(doc(db, "capas", "loja_" + id), { img: A.imgNova });
      dados.imgDb = true; dados.imgV = (antigo.imgV || 0) + 1;
      guardarCapaNoCache("loja_" + id, dados.imgV, A.imgNova);
    }
    await setDoc(doc(db, "loja", id), dados, { merge: true });
    limpar(); $("#lpOk").textContent = "Salvo.";
  } catch (err) { console.error(err); $("#lpErro").textContent = "Não foi possível salvar. Tente de novo."; }
  finally { btn.disabled = false; }
}
function renderLista() {
  $("#lpImportar").innerHTML = A.produtos.length ? "" : `<div class="caixa"><p>Nenhuma cartela cadastrada ainda.</p>
    <button class="btn solid" type="button" id="lpImpBtn">Importar as ${INICIAIS.length} cartelas iniciais</button>
    <p class="small">Elas entram escondidas e sem preço. Depois é só editar cada uma, pôr os valores e marcar "Disponível".</p></div>`;
  $("#lpLista").innerHTML = A.produtos.map((p, k) => `<li class="loja-adm-item">${fotoProduto(p, A.produtos)}
    <div><b>${esc(p.titulo)}</b><div class="small">${p.tipo === "kit" ? `Kit com ${(p.kitItens || []).length} cartelas` : esc(p.autor || "")}</div>
      <div class="small">${precoMin(p) ? `${(p.opcoes || []).length > 1 ? "a partir de " : ""}${brl(precoMin(p))}` : "<b>sem preço</b>"}</div>
      <span class="chip ${p.situacao === "disponivel" ? "verde" : p.situacao === "esgotado" ? "rosa" : ""}">${SIT_PROD[p.situacao] || "Escondido"}</span>${p.destaque ? ` <span class="chip">destaque</span>` : ""}</div>
    <div class="loja-adm-acoes"><button class="btn mini" type="button" data-ed="${esc(p.id)}">Editar</button>
      <button class="btn mini" type="button" data-sobe="${k}" aria-label="Subir"${k === 0 ? " disabled" : ""}>↑</button>
      <button class="btn mini" type="button" data-desce="${k}" aria-label="Descer"${k === A.produtos.length - 1 ? " disabled" : ""}>↓</button>
      <button class="btn mini perigo" type="button" data-apaga="${esc(p.id)}">Apagar</button></div></li>`).join("");
  carregarCapas($("#lpLista"));
}
async function cliqueLista(e) {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.ed) { const p = A.produtos.find(x => x.id === b.dataset.ed); if (p) editar(p); return; }
  if (b.dataset.sobe || b.dataset.desce) {
    const k = Number(b.dataset.sobe ?? b.dataset.desce), j = b.dataset.sobe ? k - 1 : k + 1;
    const l = [...A.produtos]; [l[k], l[j]] = [l[j], l[k]];
    const lote = writeBatch(db); l.forEach((p, i) => { if (p.ordem !== i) lote.update(doc(db, "loja", p.id), { ordem: i }); });
    try { await lote.commit(); } catch (err) { console.error(err); }
    return;
  }
  if (b.dataset.apaga) {
    const p = A.produtos.find(x => x.id === b.dataset.apaga); if (!p) return;
    if (!confirm(`Apagar "${p.titulo}" da lojinha? Os pedidos antigos continuam guardados.`)) return;
    try {
      await deleteDoc(doc(db, "loja", p.id));
      if (p.imgDb) await deleteDoc(doc(db, "capas", "loja_" + p.id));
      if (A.edit === p.id) limpar();
    } catch (err) { console.error(err); }
  }
}
async function importar() {
  const b = $("#lpImpBtn"); if (b) b.disabled = true;
  try {
    const lote = writeBatch(db);
    INICIAIS.forEach(([id, titulo, autor, grupo], i) => lote.set(doc(db, "loja", id), {
      tipo: "cartela", titulo, autor, grupo, descricao: "Uma cartela com cerca de 20 adesivos: personagens, cenários, objetos e frases do livro.",
      opcoes: lerOpcoes(OPCOES_EXEMPLO), kitItens: [], situacao: "oculto", destaque: false, img: `loja/${id}.jpg`, ordem: i,
      criadoEm: Date.now(), atualizadoEm: Date.now()
    }));
    await lote.commit();
  } catch (err) { console.error(err); if (b) b.disabled = false; }
}

/* ---------- configurações ---------- */
async function salvarConfig(ev) {
  ev.preventDefault();
  $("#cfOk").textContent = ""; $("#cfErro").textContent = "";
  const wa = foneWa($("#cfWa").value);
  if ($("#cfWa").value.trim() && wa.length < 12) { $("#cfErro").textContent = "Confira o número: coloque o DDD, como (48) 99999-9999."; return; }
  const entregas = $("#cfEnt").value.split("\n").map(s => s.trim()).filter(Boolean).slice(0, 8);
  try {
    await setDoc(doc(db, "config", "loja"), {
      whatsapp: $("#cfWa").value.trim(), aberta: $("#cfAberta").checked, aviso: $("#cfAviso").value.trim().slice(0, 200),
      entregas: entregas.length ? entregas : CONFIG_PADRAO.entregas,
      mensagem: $("#cfMsg").value.trim().slice(0, 800) || MSG_PADRAO
    });
    $("#cfOk").textContent = "Configurações salvas.";
  } catch (err) { console.error(err); $("#cfErro").textContent = "Não foi possível salvar. Tente de novo."; }
}
