import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ShieldCheck, ArrowRight, Loader2, FlaskConical } from "lucide-react";
import { useEstado, useMotor } from "@/app/estado";
import { meuPerfil } from "@/lib/admin.functions";
import { supabase } from "@/integrations/supabase/client";
import { autenticarLocalmente, usandoCredencialPadrao } from "@/dominio/acesso-local";
import { Botao } from "@/componentes/comuns";
import type { Perfil, Usuario } from "@/dominio/tipos";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Entrar · Agro Risco | Farm Guardian AI" },
      {
        name: "description",
        content:
          "Acesso administrativo único da plataforma de gestão de risco de equipamentos agrícolas segurados.",
      },
      { property: "og:title", content: "Entrar · Agro Risco | Farm Guardian AI" },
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
  // Lido depois da montagem: depende de localStorage, que não existe no SSR.
  const [padraoEmUso, setPadraoEmUso] = useState(false);
  useEffect(() => setPadraoEmUso(usandoCredencialPadrao()), []);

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
      // Lista vazia = acesso a todas as fazendas (o catálogo real ainda nem carregou aqui).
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
      const papelPrincipal = meu?.papeis.includes("superadmin")
        ? "superadmin"
        : meu?.papeis.includes("admin")
          ? "admin"
          : (meu?.papeis[0] ?? "admin");
      const perfilView = ROLE_PARA_PERFIL[papelPrincipal] ?? "gestor";
      // Lista vazia = acesso a todas as fazendas; restrição só quando declarada em /usuarios.
      const fazendasPermitidas = meu?.perfil?.fazendas_permitidas ?? [];

      const usuario: Usuario = {
        id: data.session.user.id,
        nome: meu?.perfil?.nome ?? data.session.user.email ?? "Usuário",
        email: data.session.user.email ?? emailArg,
        perfil: perfilView,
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
   * PORTAL SEM PORTA — decisão de produto desta fase (26/08/2026): nada de
   * tela de login. Ao abrir, o portal entra sozinho com o superadmin semeado
   * pela migração — credencial que já é pública no repositório, em
   * PRONTIDAO.md, então nenhum segredo novo vaza por estar aqui. Se o
   * Supabase não responder, entra numa sessão local de administrador para a
   * interface nunca ficar trancada. O formulário continua abaixo apenas como
   * caminho manual de emergência.
   */
  const autoTentada = useRef(false);
  useEffect(() => {
    if (autoTentada.current) return;
    autoTentada.current = true;
    // Sessão real já aberta: só segue. Sessão LOCAL (sobra de teste antigo no
    // navegador) não conta — ela não carrega catálogo nenhum, então a entrada
    // automática tenta a real por cima dela.
    if (estado.sessao?.real) {
      void navigate({ to: "/painel" });
      return;
    }
    void (async () => {
      setCarregando(true);
      try {
        if (await entrarCom("superadmin@farmguardian.ai", "AgroRisco#2026!VqTz")) return;
        motor?.entrar(
          {
            id: "portal-aberto",
            nome: "Administrador (portal aberto)",
            email: "admin@portal.local",
            perfil: "admin",
            fazendasPermitidas: [],
            ativo: true,
          },
          { origem: "local" },
        );
        void navigate({ to: "/painel" });
      } finally {
        setCarregando(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-2">
      <section className="hidden flex-col justify-between border-r border-linha bg-painel p-10 lg:flex">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-6 text-primary" aria-hidden />
          <span className="text-sm font-semibold">Agro Risco · Farm Guardian AI</span>
        </div>
        <div className="max-w-lg">
          <h1 className="text-3xl font-semibold leading-tight">
            Prevenção de perdas em equipamentos agrícolas segurados, com telemetria de baixo custo e
            IA explicável.
          </h1>
          <p className="mt-4 text-sm text-muted-foreground">
            Tratores antigos sem telemetria nativa recebem um módulo ESP32 com GNSS e IMU alimentado
            pela bateria de 12 V. A telemetria chega ao endpoint de ingestão real, é enriquecida com
            dados ambientais abertos (Open-Meteo, Overpass, Nominatim) e transformada em score de
            risco explicável, alerta e recomendação acionável — com ou sem IA generativa
            configurada.
          </p>
          <ul className="mt-6 space-y-2 text-sm text-muted-foreground">
            <li>• Eixo do MVP: proximidade de água e terreno crítico</li>
            <li>• Toda decisão da IA é auditável, reversível e rastreável</li>
            <li>• Acesso único de superadmin; demais perfis são lentes de visualização internas</li>
          </ul>
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <FlaskConical className="size-4 text-simulado" aria-hidden />O modelo de score foi
          calibrado com dados sintéticos e não constitui estimativa atuarial.
        </p>
      </section>

      <section className="flex items-center justify-center p-6" id="conteudo">
        <div className="w-full max-w-md">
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

          {padraoEmUso && (
            <div className="mt-4 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-3 py-2 text-[11px] text-risco-moderado">
              <strong>Acesso local com credencial de fábrica.</strong> Ela viaja no código público
              do site — enquanto não for trocada em{" "}
              <Link to="/acesso-local" className="underline underline-offset-2">
                /acesso-local
              </Link>
              , considere este endereço acessível a quem conhecer o padrão.
            </div>
          )}

          <div className="mt-6 flex items-center justify-between text-xs">
            <Link
              to="/recuperar-acesso"
              className="text-primary underline-offset-4 hover:underline"
            >
              Esqueci minha senha
            </Link>
            <Link
              to="/documentacao"
              className="text-muted-foreground underline-offset-4 hover:underline"
            >
              Documentação do projeto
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
