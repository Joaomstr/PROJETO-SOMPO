import { lentesDe } from "@/dominio/escopo";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  Boxes,
  Building2,
  ChevronDown,
  Cpu,
  FileText,
  Gauge,
  KeyRound,
  LogOut,
  Map,
  Radar,
  ScrollText,
  Settings,
  Tractor,
  Users,
  Wrench,
} from "lucide-react";
import { useCatalogo, useEstado, useMotor } from "@/app/estado";
import { temSessaoSalva } from "@/dominio/motor";
import { explicarTempoReal, rotuloTempoReal, type StatusTempoReal } from "@/dominio/tempo-real";
import { supabase } from "@/integrations/supabase/client";
import { Botao } from "./comuns";
import { BotaoChatIA, PainelChatIA } from "./chat-ia";
import type { Perfil } from "@/dominio/tipos";

/**
 * Cor do selo de tempo real. Verde só quando o canal está entregando; quando a
 * tela está sobrevivendo de consulta ao banco, a cor é a de "degradado", porque
 * é isso que ela está — funcionando, mas não ao vivo.
 */
const CLASSE_TEMPO_REAL: Record<StatusTempoReal, string> = {
  desligado: "selo-neutro",
  conectando: "selo-neutro",
  conectado: "selo-baixo",
  caido: "selo-degradado",
  mudo: "selo-degradado",
};

/**
 * A casca do ERP — barra de aplicativo, barra de menus e barra de status.
 *
 * A navegação deixou de ser lateral de propósito: o produto é um ERP de área
 * de trabalho, e a referência visual é a linha do Windows 11 — clara, chapada,
 * cantos suaves, sem adorno. Menu horizontal por módulo (Cadastros, Operação,
 * Gêmeo digital, Análise, Sistema), como todo ERP que o operador de seguradora
 * já conhece. Cada item continua filtrado por perfil, e itens `somenteReal`
 * só aparecem com sessão autenticada de verdade.
 */

interface ItemMenu {
  para: string;
  rotulo: string;
  icone: typeof Gauge;
  perfis: Perfil[];
  /** Só aparece com sessão autenticada (Supabase real ou acesso local). */
  somenteReal?: boolean;
}

interface Modulo {
  rotulo: string;
  itens: ItemMenu[];
}

const TODOS: Perfil[] = ["gestor", "analista", "admin", "tecnico"];

const MODULOS: Modulo[] = [
  {
    rotulo: "Cadastros",
    itens: [
      {
        para: "/fazendas",
        rotulo: "Fazendas e unidades",
        icone: Building2,
        perfis: ["admin", "gestor"],
      },
      { para: "/equipamentos", rotulo: "Equipamentos", icone: Tractor, perfis: TODOS },
      {
        para: "/usuarios",
        rotulo: "Usuários e perfis",
        icone: Users,
        perfis: ["admin"],
        somenteReal: true,
      },
    ],
  },
  {
    rotulo: "Operação",
    itens: [
      {
        para: "/alertas",
        rotulo: "Central de alertas",
        icone: AlertTriangle,
        perfis: ["gestor", "analista", "admin"],
      },
      { para: "/mapa", rotulo: "Mapa operacional", icone: Map, perfis: TODOS },
      { para: "/dispositivos", rotulo: "Dispositivos", icone: Cpu, perfis: ["tecnico", "admin"] },
      {
        para: "/provisionamento",
        rotulo: "Provisionamento",
        icone: Wrench,
        perfis: ["tecnico", "admin"],
        somenteReal: true,
      },
    ],
  },
  {
    rotulo: "Gêmeo digital",
    itens: [
      { para: "/gemeo", rotulo: "Frota ao vivo (gêmeo)", icone: Radar, perfis: TODOS },
      { para: "/campo-3d", rotulo: "Simulador 3D", icone: Boxes, perfis: TODOS },
    ],
  },
  {
    rotulo: "Análise",
    itens: [
      {
        para: "/relatorios",
        rotulo: "Relatórios",
        icone: FileText,
        perfis: ["gestor", "analista", "admin"],
      },
      {
        para: "/auditoria",
        rotulo: "Auditoria",
        icone: ScrollText,
        perfis: ["analista", "admin", "gestor"],
      },
    ],
  },
  {
    rotulo: "Sistema",
    itens: [
      {
        para: "/configuracoes",
        rotulo: "Configurações",
        icone: Settings,
        perfis: ["admin"],
        somenteReal: true,
      },
      {
        para: "/acesso-local",
        rotulo: "Acesso local",
        icone: KeyRound,
        perfis: ["admin"],
        somenteReal: true,
      },
      { para: "/documentacao", rotulo: "Documentação da API", icone: FileText, perfis: TODOS },
    ],
  },
];

const PERFIS_VISUALIZACAO: Array<{ id: Perfil; rotulo: string }> = [
  { id: "admin", rotulo: "Administrador" },
  { id: "gestor", rotulo: "Gestor de frota" },
  { id: "analista", rotulo: "Analista Sompo" },
  { id: "tecnico", rotulo: "Técnico de campo" },
];

export function Shell({ children }: { children: ReactNode }) {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  const navigate = useNavigate();
  const rota = useRouterState({ select: (s) => s.location.pathname });
  const [menuAberto, setMenuAberto] = useState<string | null>(null);
  const [trocaAberta, setTrocaAberta] = useState(false);
  const barraRef = useRef<HTMLElement>(null);

  // Menu aberto fecha ao navegar e ao clicar fora — comportamento de menu de
  // aplicativo, não de dropdown de site.
  useEffect(() => setMenuAberto(null), [rota]);
  useEffect(() => {
    function aoClicar(e: MouseEvent) {
      if (!barraRef.current?.contains(e.target as Node)) setMenuAberto(null);
    }
    document.addEventListener("mousedown", aoClicar);
    return () => document.removeEventListener("mousedown", aoClicar);
  }, []);

  /**
   * Sem sessão, sem portal: quem chega a uma tela do app sem estar logado vai
   * para a entrada. Dois cuidados para não expulsar quem ESTÁ logado: a
   * sessão salva é lida direto do storage (`temSessaoSalva`), porque o motor só
   * a restaura no efeito do provedor, que roda depois dos efeitos dos filhos; e
   * a checagem espera um tick, para o motor já ter emitido. Ao sair, o motor
   * persiste `sessao: null` e a checagem passa a mandar para a entrada.
   *
   * É navegação COMPLETA (`location.replace`), não a do roteador: numa carga
   * direta de tela pesada (gêmeo, simulador) o chunk 3D ainda está chegando e
   * a fronteira Suspense ainda hidratando quando esta checagem roda — trocar de
   * rota nesse instante fazia o React acusar hidratação divergente (#418). A
   * página inteira ir embora não tem esse problema, e visitante sem sessão é o
   * único caso em que isso acontece.
   */
  useEffect(() => {
    const t = setTimeout(() => {
      if (!motor?.estado.sessao && !temSessaoSalva()) window.location.replace("/");
    }, 0);
    return () => clearTimeout(t);
  }, [motor, estado.sessao]);

  const perfil = estado.sessao?.perfil ?? "gestor";
  // Só as lentes que o PAPEL permite: usuário de cliente não vira "Administrador" no menu.
  const lentes = estado.sessao
    ? PERFIS_VISUALIZACAO.filter((p) =>
        lentesDe(estado.sessao!.usuario, estado.sessao!.origem).includes(p.id),
      )
    : [];
  const real = estado.sessao?.real ?? false;
  const local = estado.sessao?.origem === "local";
  const autenticado = real || local;
  const fazenda = catalogo.FAZENDAS.find((f) => f.id === estado.sessao?.fazendaId);
  const cliente = catalogo.CLIENTES.find((c) => c.id === fazenda?.clienteId);
  const criticos = estado.estados.filter((e) => e.avaliacao.faixa === "critico").length;
  const naoLidos = estado.alertas.filter((a) => a.estado === "novo").length;
  const comSimulado = estado.estados.some((e) => e.telemetria.simulado);

  const visiveis = (m: Modulo) =>
    m.itens.filter((i) => i.perfis.includes(perfil) && (!i.somenteReal || autenticado));

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* ---- barra de aplicativo ---- */}
      <header className="flex h-12 items-center gap-3 border-b border-t-[3px] border-linha border-t-primary bg-painel px-4">
        <Link to="/painel" className="flex items-center gap-2.5" title="Ir para a visão geral">
          <img src="/marca/sompo-logo.svg" alt="Sompo" className="h-5 w-auto" />
          <span className="hidden h-4 w-px bg-linha sm:block" aria-hidden />
          <span className="text-sm font-semibold tracking-tight">Agro Risco</span>
        </Link>

        <div className="mx-2 hidden h-5 w-px bg-linha md:block" aria-hidden />

        <Link
          to="/selecionar-unidade"
          className="hidden min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-superficie-alta md:flex"
          title="Trocar a unidade em operação"
        >
          <div className="min-w-0 leading-tight">
            <p className="truncate text-xs font-medium">
              {cliente?.nome ?? "Todos os clientes"}{" "}
              <span className="text-muted-foreground">·</span> {fazenda?.nome ?? "sem unidade"}
            </p>
            <p className="truncate text-[10px] text-muted-foreground">
              {fazenda
                ? `${fazenda.municipio}/${fazenda.uf} · ${fazenda.areaHa} ha`
                : "Clique para selecionar"}
            </p>
          </div>
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        </Link>

        <div className="ml-auto flex items-center gap-2">
          {real && <BotaoChatIA />}
          {criticos > 0 && (
            <Link to="/alertas" className="selo selo-critico" title="Máquinas em faixa crítica">
              {criticos} crítico(s)
            </Link>
          )}
          {comSimulado && (
            <span className="selo selo-simulado" title="Há telemetria simulada na frota">
              simulado
            </span>
          )}
          {real && estado.tempoReal.status !== "desligado" && (
            <span
              className={`selo ${CLASSE_TEMPO_REAL[estado.tempoReal.status]}`}
              title={explicarTempoReal(estado.tempoReal)}
              aria-live="polite"
            >
              {rotuloTempoReal(estado.tempoReal.status)}
            </span>
          )}
          {autenticado && lentes.length > 1 && (
            <div className="relative">
              <button
                onClick={() => setTrocaAberta((v) => !v)}
                className="selo selo-neutro"
                aria-haspopup="listbox"
                aria-expanded={trocaAberta}
                title="Trocar a lente de visualização sem sair da sessão"
              >
                {PERFIS_VISUALIZACAO.find((p) => p.id === perfil)?.rotulo ?? perfil}{" "}
                <ChevronDown className="size-3" aria-hidden />
              </button>
              {trocaAberta && (
                <div className="menu-lista right-0">
                  {lentes.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        motor?.definirPerfilVisualizacao(p.id);
                        setTrocaAberta(false);
                        void navigate({ to: "/painel" });
                      }}
                      className={`menu-opcao ${perfil === p.id ? "text-primary" : ""}`}
                    >
                      {p.rotulo}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <div className="hidden text-right leading-tight sm:block">
            <p className="text-xs font-medium">{estado.sessao?.usuario.nome ?? "Visitante"}</p>
            <p className="text-[10px] text-muted-foreground">
              {real ? "sessão real" : local ? "acesso local" : "sem sessão"}
            </p>
          </div>
          <Botao
            variante="fantasma"
            tamanho="sm"
            titulo="Sair"
            onClick={() => {
              if (real) void supabase.auth.signOut();
              motor?.sair();
              void navigate({ to: "/" });
            }}
          >
            <LogOut className="size-4" aria-hidden />
          </Botao>
        </div>
      </header>

      {/* ---- barra de menus ---- */}
      <nav
        ref={barraRef}
        // Sem overflow aqui: um contêiner com overflow recorta o dropdown
        // absoluto — o menu "abria" no DOM e ficava invisível na tela.
        className="flex flex-wrap items-center gap-0.5 border-b border-linha bg-painel px-2"
        aria-label="Navegação principal"
      >
        <Link to="/painel" className="menu-raiz" data-ativo={rota === "/painel" || undefined}>
          Início
        </Link>
        {MODULOS.map((m) => {
          const itens = visiveis(m);
          if (!itens.length) return null;
          const ativo = itens.some((i) => rota.startsWith(i.para));
          const aberto = menuAberto === m.rotulo;
          return (
            <div key={m.rotulo} className="relative">
              <button
                className="menu-raiz"
                data-ativo={ativo || undefined}
                aria-haspopup="menu"
                aria-expanded={aberto}
                onClick={() => setMenuAberto(aberto ? null : m.rotulo)}
                onMouseEnter={() => menuAberto && setMenuAberto(m.rotulo)}
              >
                {m.rotulo}
                {m.rotulo === "Operação" && naoLidos > 0 && (
                  <span className="selo selo-critico numero ml-1">{naoLidos}</span>
                )}
                <ChevronDown className="size-3 opacity-60" aria-hidden />
              </button>
              {aberto && (
                <div className="menu-lista left-0" role="menu">
                  {itens.map((i) => (
                    <Link key={i.para} to={i.para} className="menu-opcao" role="menuitem">
                      <i.icone className="size-4 text-muted-foreground" aria-hidden />
                      <span className="flex-1">{i.rotulo}</span>
                      {i.para === "/alertas" && naoLidos > 0 && (
                        <span className="selo selo-critico numero">{naoLidos}</span>
                      )}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* ---- conteúdo ---- */}
      <main className="min-w-0 flex-1 p-4" id="conteudo">
        {children}
      </main>

      {/* ---- chat com a IA: acompanha o operador por todas as telas ---- */}
      <PainelChatIA />

      {/* ---- barra de status ---- */}
      <footer className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-linha bg-painel px-4 py-1.5 text-[11px] text-muted-foreground">
        <span>Sompo Seguros · Agro Risco · prevenção de perdas em frota segurada</span>
        <span className="numero">{estado.estados.length} máquina(s)</span>
        {estado.carregando && <span>sincronizando…</span>}
        {comSimulado && <span className="selo selo-simulado">telemetria simulada em uso</span>}
        <span className="numero ml-auto">{rota}</span>
      </footer>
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
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-linha pb-3">
      <div>
        <h1 className="text-lg font-semibold tracking-tight">{titulo}</h1>
        {descricao && <p className="mt-0.5 max-w-3xl text-xs text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  );
}
