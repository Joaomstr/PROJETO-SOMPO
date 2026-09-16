/**
 * Link "clique e fale" do WhatsApp com mensagem pronta.
 *
 * Só monta a URL `wa.me`: nada é enviado daqui — quem manda é o operador, no
 * WhatsApp dele, depois de ler e (se quiser) editar o texto. O telefone
 * cadastrado vem em qualquer formato ("(15) 99999-9999", "+55 15 9…");
 * o WhatsApp exige só dígitos com DDI, então o Brasil é assumido quando o
 * número vem sem DDI.
 */
import { contextoParaTela } from "./alertas-texto";
import type { Alerta, Cliente, Equipamento, Fazenda } from "./tipos";

/** Dígitos com DDI, ou `null` quando o que foi cadastrado não parece telefone. */
export function telefoneWhatsApp(telefone: string | null | undefined): string | null {
  const digitos = (telefone ?? "").replace(/\D/g, "");
  if (digitos.length >= 12 && digitos.length <= 13 && digitos.startsWith("55")) return digitos;
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return null;
}

export function linkWhatsApp(telefone: string, mensagem: string): string {
  return `https://wa.me/${telefone}?text=${encodeURIComponent(mensagem)}`;
}

const SEVERIDADE_NO_TEXTO: Record<Alerta["severidade"], string> = {
  critico: "um alerta crítico",
  alto: "um alerta de risco alto",
  atencao: "um alerta de atenção",
  info: "um aviso informativo",
};

/** Primeira letra minúscula, para a frase entrar no meio do parágrafo. */
function minuscula(s: string): string {
  return s ? s.charAt(0).toLowerCase() + s.slice(1) : s;
}

/** Sem o ponto final, para a frase receber a pontuação do parágrafo. */
function semPonto(s: string): string {
  return s.trim().replace(/[.!]+$/, "");
}

/**
 * O texto que chega ao gestor, escrito como uma pessoa escreveria: um
 * parágrafo corrido dizendo o que aconteceu, com qual máquina, onde, quando,
 * o que fazer e onde acompanhar. Curto de propósito — é lido no celular, no
 * campo. O título do alerta vem como "MÁQUINA em risco X · Motivo"; aqui
 * entra só o motivo, porque a máquina e o risco já estão na frase.
 */
export function mensagemDeAlerta(dados: {
  alerta: Alerta;
  cliente?: Pick<Cliente, "nome"> | undefined;
  equipamento?: Pick<Equipamento, "nome"> | undefined;
  fazenda?: Pick<Fazenda, "nome"> | undefined;
  /** Origem do portal (window.location.origin) — omitido no servidor. */
  origem?: string;
}): string {
  const { alerta, cliente, equipamento, fazenda, origem } = dados;
  const data = new Date(alerta.criadoEm);
  const dia = data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  const hora = data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const motivo = alerta.titulo.includes(" · ")
    ? alerta.titulo.split(" · ").slice(1).join(" · ")
    : alerta.titulo;
  const maquina = equipamento?.nome ?? alerta.equipamentoId;
  const onde = fazenda ? `, na ${fazenda.nome},` : "";

  const partes = [
    `Olá${cliente ? `, ${cliente.nome}` : ""}! Aqui é o Agro Risco da Sompo.`,
    `Às ${hora} de ${dia} a máquina ${maquina}${onde} entrou em ${SEVERIDADE_NO_TEXTO[alerta.severidade]} por ${minuscula(semPonto(motivo))}.`,
    alerta.contexto
      ? `A situação medida foi ${minuscula(semPonto(contextoParaTela(alerta.contexto)))}.`
      : "",
    alerta.recomendacao ? `A recomendação é ${minuscula(semPonto(alerta.recomendacao))}.` : "",
    origem ? `Você pode acompanhar o alerta no portal: ${origem}/alertas/${alerta.id}` : "",
  ];
  return partes.filter(Boolean).join(" ");
}
