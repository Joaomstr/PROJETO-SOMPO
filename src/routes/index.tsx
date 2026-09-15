import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowRight, Loader2, FlaskConical } from "lucide-react";
import { useEstado, useMotor } from "@/app/estado";
import { meuPerfil } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { autenticarLocalmente } from "@/dominio/acesso-local";
import { Botao } from "@/componentes/comuns";
import type { PapelReal, Perfil, Usuario } from "@/dominio/tipos";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Entrar · Agro Risco · Sompo Seguros" },
      {
        name: "description",
        content:
          "Acesso administrativo único da plataforma de gestão de risco de equipamentos agrícolas segurados.",
      },
      { property: "og:title", content: "Entrar · Agro Risco · Sompo Seguros" },
      {
        property: "og:description",
        content:
          "Plataforma AI-first de risco para equipamentos agrícolas: telemetria, score explicável, alertas e auditoria.",
      },
    ],
  }),
  component: Login,
});

const ROLE_PARA_PERFIL: Record<string, Perfil> = {
  superadmin: "admin",
  admin: "admin",
  gestor: "gestor",
  analista: "analista",
  tecnico: "tecnico",
  condutor: "condutor",
};

function Login() {
  const motor = useMotor();
  const estado = useEstado();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  /**
   * Entrada pelo acesso local (src/dominio/acesso-local.ts): destrava a
   * interface sem Supabase. Não recebe `real: true` — as serverFn de admin
   * continuam exigindo JWT do servidor, e a sessão fica marcada como local
   * no cabeçalho para ninguém confundir os dois níveis de acesso.
   */
  const entrarLocalmente = async () => {
    if (!(await autenticarLocalmente(email, senha))) return false;
    const usuario: Usuario = {
      id: "acesso-local",
      nome: "Superadministrador (acesso local)",
      email: email.trim().toLowerCase(),
      perfil: "admin",
      papel: "superadmin",
      fazendasPermitidas: [],
      ativo: true,
    };
    motor?.entrar(usuario, { origem: "local" });
    void navigate({ to: "/painel" });
    return true;
  };

  /** Tenta a sessão real no Supabase; devolve true se ela abriu. */
  const entrarCom = async (emailArg: string, senhaArg: string): Promise<boolean> => {
    try {
      let data: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["data"] | null = null;
      try {
        const r = await supabase.auth.signInWithPassword({ email: emailArg, password: senhaArg });
        if (!r.error && r.data.session) data = r.data;
      } catch {
        // Supabase inacessível — quem chamou decide o próximo passo.
      }
      if (!data?.session) return false;

      // PORTAL SEM PORTA: se o perfil não vier (servidor fora, papel não
      // semeado), a sessão real fica DE PÉ mesmo assim e o acesso é de
      // administrador — derrubar a sessão aqui era o que devolvia o operador
      // ao limbo do acesso local, sem catálogo nenhum.
      const meu = await meuPerfil().catch(() => null);
      // Com perfil na mão, quem não tem papel nenhum é gestor — nunca admin.
      const papelPrincipal = (
        meu?.papeis.includes("superadmin")
          ? "superadmin"
          : meu?.papeis.includes("admin")
            ? "admin"
            : meu
              ? (meu.papeis[0] ?? "gestor")
              : "admin"
      ) as PapelReal;
      const perfilView = ROLE_PARA_PERFIL[papelPrincipal] ?? "gestor";
      // O escopo real sai do PAPEL, do cliente e da lista explícita
      // (src/dominio/escopo.ts) — lista vazia não é mais "tudo".
      const fazendasPermitidas = meu?.perfil?.fazendas_permitidas ?? [];
      const clienteId = (meu?.perfil as { cliente_id?: string | null } | null)?.cliente_id;

      const usuario: Usuario = {
        id: data.session.user.id,
        nome: meu?.perfil?.nome ?? data.session.user.email ?? "Usuário",
        email: data.session.user.email ?? emailArg,
        perfil: perfilView,
        papel: papelPrincipal,
        ...(clienteId ? { clienteId } : {}),
        fazendasPermitidas,
        ativo: meu?.perfil?.ativo ?? true,
      };
      motor?.entrar(usuario, { real: true, origem: "supabase", authUserId: data.session.user.id });
      void navigate({ to: "/painel" });
      return true;
    } catch {
      return false;
    }
  };

  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      if (await entrarCom(email, senha)) return;
      if (await entrarLocalmente()) return;
      setErro("E-mail ou senha inválidos.");
    } finally {
      setCarregando(false);
    }
  };

  /**
   * A porta voltou. O "portal sem porta" (entrada automática com o superadmin
   * semeado) colocava a senha real dentro do JavaScript que qualquer visitante
   * baixa — e o site é público. Agora quem entra digita a credencial, e ela
   * só existe no Supabase. Sessão real já aberta (o operador voltou à raiz
   * por engano) segue direto para o painel.
   */
  useEffect(() => {
    if (estado.sessao?.real) void navigate({ to: "/painel" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <section className="hidden flex-col justify-between border-r border-linha bg-painel p-10 lg:flex">
        <div className="flex items-center gap-3">
          <img src="/marca/sompo-logo.svg" alt="Sompo" className="h-9 w-auto" />
          <span className="h-6 w-px bg-linha" aria-hidden />
          <span className="text-sm font-semibold">Agro Risco · Farm Guardian AI</span>
        </div>
        <div className="max-w-lg">
          <h1 className="text-3xl font-semibold leading-tight">
            Inteligência de risco para a frota agrícola segurada.
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            O Agro Risco liga o rastreador instalado no equipamento a um score de risco calculado em
            tempo real — telemetria de campo, clima e a geografia legal do imóvel — e transforma
            isso em alerta acionável antes que o sinistro aconteça.
          </p>
          <ul className="mt-6 space-y-2.5 text-sm text-muted-foreground">
            <li className="flex gap-2">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              <span>
                <strong className="text-foreground">Gêmeo digital 3D</strong> da fazenda, gerado do
                CAR, com relevo real e cada máquina no ponto que a telemetria mediu.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              <span>
                <strong className="text-foreground">Score explicável</strong>: cada sensor mostra a
                sua contribuição, com histórico e trilha de auditoria completa.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              <span>
                <strong className="text-foreground">Alertas em tempo real</strong> com recomendação,
                deduplicação e triagem registrada.
              </span>
            </li>
            <li className="flex gap-2">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary" aria-hidden />
              <span>
                <strong className="text-foreground">Hardware próprio de baixo custo</strong>{" "}
                (SAM-001) e integrações abertas: clima, elevação pública e o CAR do imóvel.
              </span>
            </li>
          </ul>
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <FlaskConical className="size-4 text-simulado" aria-hidden />
          Modelo calibrado com dados sintéticos nesta fase — não constitui estimativa atuarial.
        </p>
      </section>

      <section className="flex items-center justify-center p-6" id="conteudo">
        <div className="w-full max-w-md">
          <img src="/marca/sompo-logo.svg" alt="Sompo" className="mb-5 h-8 w-auto lg:hidden" />
          <h2 className="text-xl font-semibold">Acesso administrativo</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Login único, real, autenticado via Supabase Auth. Não há cadastro público — credenciais
            são emitidas pelo superadmin.
          </p>

          <form className="mt-5 space-y-3" onSubmit={(e) => void entrar(e)}>
            <label className="block text-xs font-medium text-muted-foreground">
              Usuário ou e-mail
              {/*
                É `text`, não `email`: o acesso local aceita um nome simples
                (`admin`), e com `type="email"` o próprio navegador barrava o
                envio antes de o formulário chegar a conferir a credencial. O
                caminho do Supabase segue exigindo e-mail — quem erra o formato
                recebe a recusa dele, que é onde a validação de verdade mora.
              */}
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="text"
                required
                autoFocus
                className="mt-1 h-10 w-full rounded-md border border-input bg-superficie px-3 text-sm text-foreground"
                autoComplete="username"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Senha
              <input
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                type="password"
                required
                className="mt-1 h-10 w-full rounded-md border border-input bg-superficie px-3 text-sm text-foreground"
                autoComplete="current-password"
              />
            </label>
            {erro && (
              <p
                role="alert"
                className="rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico"
              >
                {erro}
              </p>
            )}
            <Botao type="submit" variante="primario" className="w-full" disabled={carregando}>
              {carregando ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <>
                  Entrar <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </Botao>
          </form>

          <div className="mt-6 text-xs">
            <Link
              to="/recuperar-acesso"
              className="text-primary underline-offset-4 hover:underline"
            >
              Esqueci minha senha
            </Link>
          </div>
          {estado.sessao && (
            <p className="mt-4 text-xs text-muted-foreground">
              Sessão ativa de {estado.sessao.usuario.nome}.{" "}
              <Link to="/painel" className="text-primary underline-offset-4 hover:underline">
                Continuar
              </Link>
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
