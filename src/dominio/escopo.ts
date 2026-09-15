/**
 * IAM simples da plataforma: quem enxerga o quê.
 *
 * Uma regra só, aplicada em dois lugares — aqui, para a interface, e no banco
 * (RLS, migração 20260915150000), para a API:
 *
 *   superadmin, admin, analista → tudo;
 *   usuário de cliente (`clienteId`) → todas as fazendas do cliente,
 *     inclusive as cadastradas depois de o usuário existir;
 *   técnico → só a lista explícita `fazendasPermitidas`;
 *   nenhum dos três → nada.
 *
 * Lista vazia NÃO é "tudo". Era essa a brecha: o usuário do cliente nascia
 * antes da primeira fazenda, com lista vazia, e a tela lia vazio como acesso
 * total. O acesso local (credencial de /acesso-local, sem Supabase) continua
 * sendo o superadministrador da interface.
 */
import type { Fazenda, Perfil, Usuario } from "./tipos";

type Origem = "supabase" | "local" | undefined;
type Principal = Pick<Usuario, "papel" | "clienteId" | "fazendasPermitidas">;

export function ehAdministrador(u: Pick<Usuario, "papel">, origem?: Origem): boolean {
  return origem === "local" || u.papel === "superadmin" || u.papel === "admin";
}

/** Enxerga a carteira inteira: administração e analista da seguradora. */
export function veTudo(u: Pick<Usuario, "papel">, origem?: Origem): boolean {
  return ehAdministrador(u, origem) || u.papel === "analista";
}

/** Ids das fazendas que o usuário pode ver, na ordem do catálogo. */
export function fazendasNoEscopo(u: Principal, fazendas: Fazenda[], origem?: Origem): string[] {
  if (veTudo(u, origem)) return fazendas.map((f) => f.id);
  const explicitas = new Set(u.fazendasPermitidas);
  return fazendas
    .filter((f) => explicitas.has(f.id) || (!!u.clienteId && f.clienteId === u.clienteId))
    .map((f) => f.id);
}

/**
 * Lentes de visualização que o usuário pode assumir sem novo login. A lente
 * nunca sobe acima do papel: um usuário de cliente não vira "Administrador"
 * no menu — o servidor e o banco já barravam, mas a tela não precisava
 * oferecer a porta.
 */
export function lentesDe(u: Pick<Usuario, "papel">, origem?: Origem): Perfil[] {
  if (ehAdministrador(u, origem)) return ["admin", "gestor", "analista", "tecnico", "condutor"];
  switch (u.papel) {
    case "analista":
      return ["analista", "gestor"];
    case "tecnico":
      return ["tecnico"];
    case "condutor":
      return ["condutor"];
    default:
      return ["gestor"];
  }
}
