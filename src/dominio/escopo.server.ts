/**
 * O escopo do usuário resolvido NO SERVIDOR, com os papéis e o perfil reais
 * do banco — a mesma regra de `escopo.ts` (interface) e da RLS (banco):
 *
 *   superadmin, admin, analista → tudo;
 *   usuário de cliente (`cliente_id`) → todas as fazendas do cliente;
 *   técnico → só a lista explícita `fazendas_permitidas`;
 *   nenhum dos três → nada.
 *
 * É daqui que o chat com a IA tira o que pode contar: o contexto é montado
 * com estas fazendas e só com elas, então a resposta não tem de onde tirar
 * uma unidade de outro cliente. O acesso local (portal sem porta) opera como
 * administração, como em `exigirAdmin`.
 */
import type { supabaseAdmin as Admin } from "@/integrations/supabase/client.server";

type Cliente = typeof Admin;

export interface EscopoServidor {
  userId: string;
  nome: string;
  email: string;
  papeis: string[];
  /** Lente cadastrada no perfil (gestor, analista, tecnico…). */
  perfil: string;
  administra: boolean;
  veTudo: boolean;
  clienteId: string | null;
  /** Ids das fazendas ativas que este usuário enxerga. */
  fazendaIds: string[];
  /** Nomes dos clientes cujas fazendas estão no escopo (para o contexto). */
  clienteIds: string[];
}

export async function escopoDoUsuario(admin: Cliente, userId: string): Promise<EscopoServidor> {
  const { data: fazendas } = await admin
    .from("fazendas")
    .select("id, cliente_id, ativo")
    .eq("ativo", true);
  const todas = fazendas ?? [];

  if (userId === "portal-aberto") {
    return {
      userId,
      nome: "Acesso local",
      email: "",
      papeis: ["superadmin"],
      perfil: "admin",
      administra: true,
      veTudo: true,
      clienteId: null,
      fazendaIds: todas.map((f) => f.id),
      clienteIds: [...new Set(todas.map((f) => f.cliente_id))],
    };
  }

  const [{ data: papeis }, { data: perfil }] = await Promise.all([
    admin.from("papeis_usuario").select("role").eq("user_id", userId),
    admin.from("perfis_usuario").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  const roles = (papeis ?? []).map((r) => String(r.role));
  const administra = roles.includes("superadmin") || roles.includes("admin");
  const veTudo = administra || roles.includes("analista");
  const p = (perfil ?? {}) as Record<string, unknown>;
  const permitidas = Array.isArray(p["fazendas_permitidas"])
    ? (p["fazendas_permitidas"] as string[])
    : [];
  const clienteId = typeof p["cliente_id"] === "string" ? p["cliente_id"] : null;

  const noEscopo = veTudo
    ? todas
    : todas.filter((f) => permitidas.includes(f.id) || (!!clienteId && f.cliente_id === clienteId));

  return {
    userId,
    nome: typeof p["nome"] === "string" ? p["nome"] : "",
    email: typeof p["email"] === "string" ? p["email"] : "",
    papeis: roles,
    perfil: typeof p["perfil"] === "string" ? p["perfil"] : (roles[0] ?? "gestor"),
    administra,
    veTudo,
    clienteId,
    fazendaIds: noEscopo.map((f) => f.id),
    clienteIds: [...new Set(noEscopo.map((f) => f.cliente_id))],
  };
}
