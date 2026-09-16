import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Mail, ShieldCheck, UserPlus } from "lucide-react";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Vazio, dataHora } from "@/componentes/comuns";
import { useCatalogo } from "@/app/estado";
import {
  listarUsuarios,
  definirPapel,
  convidarUsuario,
  definirClienteDoUsuario,
} from "@/lib/admin.functions";

export const Route = createFileRoute("/usuarios")({
  head: () => ({
    meta: [
      { title: "Usuários e perfis · Painel de superadmin" },
      {
        name: "description",
        content:
          "Gestão de papéis reais (superadmin/admin/gestor/analista/técnico/condutor) e convite de novos usuários por e-mail.",
      },
      { property: "og:title", content: "Usuários e perfis · Painel de superadmin" },
      { property: "og:description", content: "Controle de acesso da plataforma Agro Risco." },
    ],
  }),
  component: Usuarios,
});

const PAPEIS = ["superadmin", "admin", "gestor", "analista", "tecnico", "condutor"] as const;
type Papel = (typeof PAPEIS)[number];
type Usuario = Awaited<ReturnType<typeof listarUsuarios>>[number];

function Usuarios() {
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const catalogo = useCatalogo();
  const [vinculando, setVinculando] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [alterando, setAlterando] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [convidando, setConvidando] = useState(false);
  const [mensagemConvite, setMensagemConvite] = useState<string | null>(null);

  const carregar = async () => {
    setCarregando(true);
    try {
      setUsuarios(await listarUsuarios());
      setErro(null);
    } catch (e) {
      setErro(
        e instanceof Error
          ? e.message
          : "Falha ao listar usuários — é preciso estar autenticado como superadmin.",
      );
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    void carregar();
  }, []);

  /** Vínculo com cliente: quem entra pelo cliente enxerga todas as unidades dele. */
  const definirCliente = async (userId: string, clienteId: string) => {
    setVinculando(userId);
    try {
      await definirClienteDoUsuario({ data: { userId, clienteId: clienteId || null } });
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao vincular o usuário ao cliente.");
    } finally {
      setVinculando(null);
    }
  };

  const alternarPapel = async (userId: string, role: Papel, tem: boolean) => {
    setAlterando(`${userId}:${role}`);
    try {
      await definirPapel({ data: { userId, role, conceder: !tem } });
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao alterar papel.");
    } finally {
      setAlterando(null);
    }
  };

  const enviarConvite = async () => {
    if (!email.trim()) return;
    setConvidando(true);
    setMensagemConvite(null);
    try {
      await convidarUsuario({ data: { email: email.trim(), nome: nome.trim() || email.trim() } });
      setMensagemConvite(
        `Convite enviado para ${email}. Assim que o cadastro for concluído, atribua um papel abaixo.`,
      );
      setNome("");
      setEmail("");
    } catch (e) {
      setMensagemConvite(null);
      setErro(
        e instanceof Error
          ? e.message
          : "Falha ao enviar convite — confirme que o SMTP está configurado no projeto Supabase.",
      );
    } finally {
      setConvidando(false);
    }
  };

  return (
    <Shell>
      <Cabecalho
        titulo="Usuários e perfis"
        descricao="Não existe cadastro público. Novos acessos reais nascem de um convite por e-mail emitido aqui. O papel controla o que a conta pode fazer; o cliente vinculado controla o que ela enxerga: usuário de cliente vê todas as unidades e a frota daquele cliente, e nada dos outros."
      />

      {erro && (
        <p className="mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">
          {erro}
        </p>
      )}

      <div className="mb-4">
        <Painel titulo="Convidar novo usuário">
          <div className="flex flex-wrap items-end gap-2">
            <label className="block text-xs text-muted-foreground">
              Nome
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="mt-1 h-9 w-48 rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              E-mail
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-9 w-64 rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <Botao variante="primario" onClick={() => void enviarConvite()} disabled={convidando}>
              <UserPlus className="size-4" aria-hidden />{" "}
              {convidando ? "Enviando…" : "Enviar convite"}
            </Botao>
          </div>
          {mensagemConvite && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-risco-baixo">
              <Mail className="size-3.5" aria-hidden /> {mensagemConvite}
            </p>
          )}
        </Painel>
      </div>

      <Painel titulo={`Usuários (${usuarios.length})`} semCorpo>
        {carregando ? (
          <p className="p-4 text-sm text-muted-foreground">Carregando…</p>
        ) : usuarios.length === 0 ? (
          <Vazio
            titulo="Nenhum usuário"
            descricao="Ainda não há usuários com perfil na plataforma."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Nome</th>
                  <th>E-mail</th>
                  <th>Desde</th>
                  <th>Ativo</th>
                  <th>Cliente</th>
                  <th>Papéis</th>
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.user_id}>
                    <td className="font-medium">{u.nome}</td>
                    <td className="text-muted-foreground">{u.email}</td>
                    <td className="numero text-xs text-muted-foreground">
                      {dataHora(u.created_at)}
                    </td>
                    <td>
                      <span className={`selo ${u.ativo ? "selo-baixo" : "selo-neutro"}`}>
                        {u.ativo ? "ativo" : "inativo"}
                      </span>
                    </td>
                    <td>
                      <select
                        value={(u as { cliente_id?: string | null }).cliente_id ?? ""}
                        onChange={(e) => void definirCliente(u.user_id, e.target.value)}
                        disabled={vinculando === u.user_id}
                        aria-label={`Cliente de ${u.nome}`}
                        title="Usuário de cliente enxerga todas as unidades desse cliente; sem cliente, só o que os papéis e a lista de unidades permitirem"
                        className="h-8 max-w-56 rounded-md border border-input bg-superficie px-2 text-xs"
                      >
                        <option value="">— sem cliente (interno) —</option>
                        {catalogo.CLIENTES.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.nome}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {PAPEIS.map((p) => {
                          const tem = u.papeis.includes(p);
                          return (
                            <button
                              key={p}
                              onClick={() => void alternarPapel(u.user_id, p, tem)}
                              disabled={alterando === `${u.user_id}:${p}`}
                              className={`selo ${tem ? (p === "superadmin" ? "selo-ia" : "selo-baixo") : "selo-neutro"}`}
                              title={tem ? `Remover papel ${p}` : `Conceder papel ${p}`}
                            >
                              {p === "superadmin" && <ShieldCheck className="size-3" aria-hidden />}{" "}
                              {p}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Painel>
    </Shell>
  );
}
