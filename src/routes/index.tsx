import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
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

  const entrar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      let data: Awaited<ReturnType<typeof supabase.auth.signInWithPassword>>["data"] | null = null;
      try {
        const r = await supabase.auth.signInWithPassword({ email, password: senha });
        if (!r.error && r.data.session) data = r.data;
      } catch {
        // Supabase inacessível (sem variáveis de ambiente, sem rede): não é
        // motivo para barrar o acesso local, então segue para o fallback.
      }

      if (!data?.session) {
        // Supabase recusou ou está indisponível — tenta a credencial local.
        if (await entrarLocalmente()) return;
        setErro("E-mail ou senha inválidos.");
        return;
      }

      const meu = await meuPerfil().catch(() => null);
      if (!meu) {
        // Autenticou no Supabase, mas o servidor não respondeu (faltam as
        // variáveis de ambiente na Vercel). Cai para o acesso local se a
        // credencial bater, em vez de deixar o usuário travado na porta.
        if (await entrarLocalmente()) return;
        setErro(
          "Autenticado no Supabase, mas o servidor não respondeu — faltam as variáveis de ambiente na Vercel. " +
            "Use a credencial de acesso local para entrar enquanto isso.",
        );
        await supabase.auth.signOut();
        return;
      }
      if (!meu.papeis.length) {
        setErro(
          "Este usuário não tem nenhum papel atribuído na plataforma. Peça a um superadmin para liberar acesso em /usuarios.",
        );
        await supabase.auth.signOut();
        return;
      }
      const papelPrincipal = meu.papeis.includes("superadmin")
        ? "superadmin"
        : meu.papeis.includes("admin")
          ? "admin"
          : meu.papeis[0]!;
      const perfilView = ROLE_PARA_PERFIL[papelPrincipal] ?? "gestor";
      // Lista vazia = acesso a todas as fazendas; restrição só quando declarada em /usuarios.
      const fazendasPermitidas = meu.perfil?.fazendas_permitidas ?? [];

      const usuario: Usuario = {
        id: data.session.user.id,
        nome: meu.perfil?.nome ?? data.session.user.email ?? "Usuário",
        email: data.session.user.email ?? email,
        perfil: perfilView,
        fazendasPermitidas,
        ativo: meu.perfil?.ativo ?? true,
      };
      motor?.entrar(usuario, { real: true, origem: "supabase", authUserId: data.session.user.id });
      void navigate({ to: perfilView === "condutor" ? "/condutor" : "/painel" });
    } catch (ex) {
      setErro(ex instanceof Error ? ex.message : "Falha inesperada ao entrar.");
    } finally {
      setCarregando(false);
    }
  };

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
