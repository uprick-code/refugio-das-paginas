// Peças da lojinha usadas na vitrine (loja.js) e no painel (loja-admin.js).
import { capaHTML } from "./firebase.js?v=20261219a";

export const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const CONFIG_PADRAO = {
  aberta: true, whatsapp: "", aviso: "",
  entregas: ["Retirar num encontro do clube (sem custo)", "Combinar a retirada com a Taís", "Enviar pelos Correios (frete a combinar)"]
};
// Imagem: enviada pelo painel (coleção "capas", id loja_<produto>) ou arquivo da pasta loja/.
export const imgLoja = (p, cls = "") => capaHTML({ id: "loja_" + p.id, titulo: p.titulo, capaDb: p.imgDb, capaV: p.imgV, capa: p.img }, cls);
export const precoMin = (p) => (p.opcoes || []).length ? Math.min(...p.opcoes.map(o => Number(o.valor) || 0)) : 0;
// Número do WhatsApp só com dígitos, com o 55 do Brasil quando faltar.
export function foneWa(s) {
  let d = String(s || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return d;
}
export const SITUACOES = ["Novo", "Combinado", "Pago", "Em produção", "Entregue", "Cancelado"];
export const VENDIDO = ["Pago", "Em produção", "Entregue"];
// Kit sem imagem própria: mostra as capas das cartelas que ele traz, uma sobre a outra.
export function fotoProduto(p, todos) {
  if (p.tipo === "kit" && !p.img && !p.imgDb) {
    const itens = (p.kitItens || []).map(id => todos.find(x => x.id === id)).filter(Boolean).slice(0, 3);
    if (itens.length) return `<span class="loja-colagem n${itens.length}">${itens.map(c => imgLoja(c)).join("")}</span>`;
  }
  return imgLoja(p);
}
