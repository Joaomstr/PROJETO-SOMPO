import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Boxes,
  Building2,
  ChevronDown,
  Cpu,
  FileText,
  Gauge,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Map,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  ScrollText,
  Settings,
  ShieldCheck,
  Tractor,
  Users,
  Wrench,
  GitCompare,
} from "lucide-react";
import { useCatalogo, useEstado, useMotor } from "@/app/estado";
import { supabase } from "@/integrations/supabase/client";
import { SeloIA, SeloSintetico } from "./selos";
import { Botao } from "./comuns";
import type { Perfil } from "@/dominio/tipos";

interface ItemNav {
  para: string;
  rotulo: string;
  icone: typeof Gauge;
  perfis: Perfil[];
  grupo: string;
  /**
   * Só aparece com sessão autenticada (Supabase real ou acesso local) — nunca
   * ao "visualizar como" outro perfil. As telas de servidor continuam exigindo
   * JWT real: com acesso local elas abrem, mas avisam que a ação precisa do
   * Supabase ligado, em vez de sumirem sem explicação.
   */
  somenteReal?: boolean;
}

const NAV: ItemNav[] = [
  {
    para: "/painel",
    rotulo: "Dashboard",
    icone: LayoutDashboard,
    perfis: ["gestor", "analista", "admin", "tecnico"],
    grupo: "Operação",
  },
  {
    para: "/alertas",
    rotulo: "Centro de alertas",
    icone: AlertTriangle,
    perfis: ["gestor", "analista", "admin"],
    grupo: "Operação",
  },
  {
    para: "/mapa",
    rotulo: "Mapa operacional",
    icone: Map,
    perfis: ["gestor", "analista", "admin", "tecnico"],
    grupo: "Operação",
  },
  {
    para: "/equipamentos",
    rotulo: "Equipamentos",
    icone: Tractor,
    perfis: ["gestor", "analista", "admin", "tecnico"],
    grupo: "Operação",
  },
  {
    para: "/ia",
    rotulo: "Painel da IA",
    icone: Bot,
    perfis: ["gestor", "analista", "admin"],
    grupo: "Inteligência",
  },
  {
    para: "/ia/inbox",
    rotulo: "Inbox de ações",
    icone: ListChecks,
    perfis: ["gestor", "analista", "admin"],
    grupo: "Inteligência",
  },
  {
    para: "/comparar",
    rotulo: "Comparação",
    icone: GitCompare,
    perfis: ["gestor", "analista", "admin"],
    grupo: "Inteligência",
  },
  {
    para: "/campo-3d",
    rotulo: "Campo 3D",
    icone: Boxes,
    perfis: ["gestor", "analista", "admin", "tecnico"],
    grupo: "Inteligência",
  },
  {
    para: "/gemeo",
    rotulo: "Gêmeo digital",
    icone: Radar,
    perfis: ["gestor", "analista", "admin", "tecnico"],
    grupo: "Inteligência",
  },
  {
    para: "/portfolio",
    rotulo: "Portfólio Sompo",
    icone: Building2,
    perfis: ["analista", "admin"],
    grupo: "Sompo",
  },
  {
    para: "/auditoria",
    rotulo: "Auditoria",
    icone: ScrollText,
    perfis: ["analista", "admin", "gestor"],
    grupo: "Sompo",
  },
  {
    para: "/relatorios",
    rotulo: "Relatórios",
    icone: FileText,
    perfis: ["gestor", "analista", "admin"],
    grupo: "Sompo",
  },
  {
    para: "/dispositivos",
    rotulo: "Dispositivos",
    icone: Cpu,
    perfis: ["tecnico", "admin"],
    grupo: "Campo",
  },
  {
    para: "/provisionamento",
    rotulo: "Provisionamento",
    icone: Wrench,
    perfis: ["tecnico", "admin"],
    grupo: "Campo",
    somenteReal: true,
  },
  {
    para: "/simulacao",
    rotulo: "Central de simulação",
    icone: Radar,
    perfis: ["tecnico", "admin", "gestor", "analista"],
    grupo: "Campo",
  },
  {
    para: "/saude",
    rotulo: "Saúde do sistema",
    icone: Activity,
    perfis: ["tecnico", "admin", "analista"],
    grupo: "Campo",
  },
  {
    para: "/configuracoes",
    rotulo: "Configurações",
    icone: Settings,
    perfis: ["admin"],
    grupo: "Administração",
    somenteReal: true,
  },
  {
    para: "/usuarios",
    rotulo: "Usuários e perfis",
    icone: Users,
    perfis: ["admin"],
    grupo: "Administração",
    somenteReal: true,
  },
  {
    para: "/fazendas",
    rotulo: "Fazendas e unidades",
    icone: Building2,
    perfis: ["admin", "gestor"],
    grupo: "Administração",
  },
  {
    para: "/acesso-local",
    rotulo: "Acesso local",
    icone: KeyRound,
    perfis: ["admin"],
    grupo: "Administração",
    somenteReal: true,
  },
  {
    para: "/documentacao",
    rotulo: "Documentação",
    icone: BarChart3,
    perfis: ["admin", "analista", "gestor", "tecnico", "condutor"],
    grupo: "Administração",
  },
];

const GRUPOS = ["Operação", "Inteligência", "Sompo", "Campo", "Administração"];
/** Preferência de barra comprimida, lembrada entre sessões. */
const CHAVE_NAV = "sompo.nav.comprimida.v1";
const PERFIS_VISUALIZACAO: Array<{ id: Perfil; rotulo: string }> = [
  { id: "admin", rotulo: "Administrador" },
  { id: "gestor", rotulo: "Gestor de frota" },
  { id: "analista", rotulo: "Analista Sompo" },
  { id: "tecnico", rotulo: "Técnico de campo" },
  { id: "condutor", rotulo: "Condutor" },
];

export function Shell({ children, rail }: { children: ReactNode; rail?: ReactNode }) {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  const navigate = useNavigate();
  const rota = useRouterState({ select: (s) => s.location.pathname });
  const [aberto, setAberto] = useState(false);
  const [trocaAberta, setTrocaAberta] = useState(false);
  /**
   * Barra lateral comprimida a só os ícones.
   *
   * Nasce aberta e é lida do armazenamento DEPOIS da montagem, nunca durante:
   * esta tela é renderizada no servidor, onde `localStorage` não existe, e ler
   * ali quebraria a hidratação — o servidor produziria uma largura e o
   * navegador outra.
   */
  const [comprimida, setComprimida] = useState(false);

  useEffect(() => {
    setComprimida(localStorage.getItem(CHAVE_NAV) === "1");
  }, []);

  function alternarCompressao() {
    setComprimida((v) => {
      const proximo = !v;
      localStorage.setItem(CHAVE_NAV, proximo ? "1" : "0");
      return proximo;
    });
  }

  const perfil = estado.sessao?.perfil ?? "gestor";
  const real = estado.sessao?.real ?? false;
  const local = estado.sessao?.origem === "local";
  /** Sessão própria (Supabase ou acesso local), em oposição à lente "visualizar como". */
  const autenticado = real || local;
  const itens = NAV.filter((i) => i.perfis.includes(perfil) && (!i.somenteReal || autenticado));
  const fazenda = catalogo.FAZENDAS.find((f) => f.id === estado.sessao?.fazendaId);
  const cliente = catalogo.CLIENTES.find((c) => c.id === fazenda?.clienteId);
  const criticos = estado.estados.filter((e) => e.avaliacao.faixa === "critico").length;
  const naoLidos = estado.alertas.filter((a) => a.estado === "novo").length;
  const comSimulado = estado.estados.some((e) => e.telemetria.simulado);

  return (
    <div className="min-h-screen bg-background">
      <aside
        data-nav={comprimida ? "comprimida" : "aberta"}
        className={`fixed inset-y-0 left-0 z-40 border-r border-linha bg-painel transition-[transform,width] duration-200 lg:translate-x-0 ${comprimida ? "w-[4.25rem]" : "w-60"} ${aberto ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div
          className={`flex h-14 items-center gap-2 border-b border-linha ${comprimida ? "justify-center px-2" : "px-4"}`}
        >
          <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden />
          {!comprimida && (
            <>
              <div className="min-w-0 leading-tight">
                <p className="truncate text-sm font-semibold">Agro Risco</p>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
                  Challenge Sompo
                </p>
              </div>
              <button
                type="button"
                onClick={alternarCompressao}
                className="ml-auto hidden rounded-md p-1 text-muted-foreground hover:bg-superficie-alta hover:text-foreground lg:block"
                aria-label="Comprimir barra lateral"
                title="Comprimir barra lateral"
              >
                <PanelLeftClose className="size-4" aria-hidden />
              </button>
            </>
          )}
        </div>
        <nav
          className="flex h-[calc(100vh-3.5rem)] flex-col gap-4 overflow-y-auto p-3 pb-8"
          aria-label="Navegação principal"
        >
          {GRUPOS.map((g) => {
            const doGrupo = itens.filter((i) => i.grupo === g);
            if (!doGrupo.length) return null;
            return (
              <div key={g}>
                {comprimida ? (
                  <div className="mx-auto mb-1 h-px w-6 bg-linha" aria-hidden />
                ) : (
                  <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/70">
                    {g}
                  </p>
                )}
                <div className="space-y-0.5">
                  {doGrupo.map((i) => (
                    <Link
                      key={i.para}
                      to={i.para}
                      className="nav-item"
                      onClick={() => setAberto(false)}
                      title={comprimida ? i.rotulo : undefined}
                    >
                      <span className="relative shrink-0">
                        <i.icone className="size-4" aria-hidden />
                        {/* Comprimida não cabe o número: vira ponto, que ainda
                            avisa que existe alerta por ler. */}
                        {comprimida && i.para === "/alertas" && naoLidos > 0 && (
                          <span className="absolute -right-1 -top-1 size-2 rounded-full bg-critico" />
                        )}
                      </span>
                      {!comprimida && (
                        <>
                          <span className="flex-1 truncate">{i.rotulo}</span>
                          {i.para === "/alertas" && naoLidos > 0 && (
                            <span className="selo selo-critico numero">{naoLidos}</span>
                          )}
                        </>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="mt-auto space-y-2 border-t border-linha pt-3">
            <Link
              to="/condutor"
              className="nav-item"
              title={comprimida ? "Experiência do condutor" : undefined}
            >
              <Tractor className="size-4 shrink-0" aria-hidden />
              {!comprimida && "Experiência do condutor"}
            </Link>
            <Botao
              variante="fantasma"
              tamanho="sm"
              className={comprimida ? "w-full justify-center px-0" : "w-full justify-start"}
              {...(comprimida ? { titulo: "Sair" } : {})}
              onClick={() => {
                if (real) void supabase.auth.signOut();
                motor?.sair();
                void navigate({ to: "/" });
              }}
            >
              <LogOut className="size-4 shrink-0" aria-hidden />
              {!comprimida && "Sair"}
            </Botao>
            {comprimida && (
              <button
                type="button"
                onClick={alternarCompressao}
                className="hidden w-full justify-center rounded-md p-1.5 text-muted-foreground hover:bg-superficie-alta hover:text-foreground lg:flex"
                aria-label="Expandir barra lateral"
                title="Expandir barra lateral"
              >
                <PanelLeftOpen className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </nav>
      </aside>

      <div
        className={`transition-[padding] duration-200 ${comprimida ? "lg:pl-[4.25rem]" : "lg:pl-60"}`}
      >
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-linha bg-painel/95 px-4 backdrop-blur">
          <button
            className="lg:hidden"
            onClick={() => setAberto((v) => !v)}
            aria-label="Abrir navegação"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {cliente?.nome ?? "Todos os clientes"}{" "}
              <span className="text-muted-foreground">/</span> {fazenda?.nome ?? "—"}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {fazenda
                ? `${fazenda.municipio}/${fazenda.uf} · ${fazenda.areaHa} ha`
                : "Selecione uma unidade"}{" "}
              ·{" "}
              {estado.carregando
                ? "sincronizando com o banco…"
                : `${estado.estados.length} máquina(s) reportando`}
            </p>
          </div>
          <div className="hidden items-center gap-2 md:flex">
            {criticos > 0 && (
              <Link to="/alertas" className="selo selo-critico">
                {criticos} crítico(s) agora
              </Link>
            )}
            <span className={`selo ${comSimulado ? "selo-simulado" : "selo-baixo"}`}>
              {comSimulado ? "frota com telemetria simulada" : "dados reais"}
            </span>
            <SeloSintetico />
            <Link to="/selecionar-unidade" className="selo selo-neutro">
              Trocar unidade
            </Link>
          </div>
          <div className="flex items-center gap-2 border-l border-linha pl-3">
            {autenticado && (
              <div className="relative">
                <button
                  onClick={() => setTrocaAberta((v) => !v)}
                  className="selo selo-neutro"
                  aria-haspopup="listbox"
                  aria-expanded={trocaAberta}
                  title="Trocar a lente de visualização sem sair da sessão real de superadmin"
                >
                  Visualizar como <ChevronDown className="size-3" aria-hidden />
                </button>
                {trocaAberta && (
                  <div className="absolute right-0 top-full z-40 mt-1 w-48 rounded-md border border-linha bg-popover p-1 shadow-flutuante">
                    {PERFIS_VISUALIZACAO.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          motor?.definirPerfilVisualizacao(p.id);
                          setTrocaAberta(false);
                          void navigate({ to: p.id === "condutor" ? "/condutor" : "/painel" });
                        }}
                        className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs hover:bg-superficie-alta ${perfil === p.id ? "text-primary" : "text-foreground"}`}
                      >
                        {p.rotulo}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="hidden text-right sm:block">
              <p className="text-xs font-medium leading-tight">
                {estado.sessao?.usuario.nome ?? "Visitante"}
              </p>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {perfil}
                {real && " · superadmin real"}
                {local && " · acesso local"}
              </p>
            </div>
          </div>
        </header>

        <div
          className={rail ? "grid grid-cols-1 gap-4 p-4 xl:grid-cols-[minmax(0,1fr)_340px]" : "p-4"}
        >
          <main className="min-w-0" id="conteudo">
            {children}
          </main>
          {rail && (
            <aside className="min-w-0 space-y-4" aria-label="Insights da IA">
              <div className="flex items-center gap-2">
                <SeloIA texto="Rail de inteligência" />
              </div>
              {rail}
            </aside>
          )}
        </div>
        <footer className="border-t border-linha px-4 py-3 text-[11px] text-muted-foreground">
          Protótipo acadêmico · Challenge Sompo Seguros · scores produzidos por modelo treinado
          exclusivamente com dados sintéticos · telemetria do modo simulado não provém de hardware
          físico. Rota atual: <span className="numero">{rota}</span>
        </footer>
      </div>
    </div>
  );
}

export function Cabecalho({
  titulo,
  descricao,
  acoes,
}: {
  titulo: string;
  descricao?: string;
  acoes?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-0.5 max-w-3xl text-xs text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}
