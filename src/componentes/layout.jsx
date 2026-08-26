import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Boxes,
  Building2,
  ChevronDown,
  Cpu,
  Plus,
  FileText,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Map,
  Moon,
  Radar,
  ScrollText,
  Settings,
  Sun,
  ShieldCheck,
  Tractor,
  Users,
  Wrench,
  GitCompare,
} from "lucide-react";
import { useCatalogo, useEstado, useMotor } from "@/app/estado";
import { supabase } from "@/integrations/supabase/client";
import { SeloSintetico } from "./selos";

const NAV = [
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

/**
 * As seções que sobem para a faixa verde. O resto desce para as caixas da
 * coluna esquerda — é a divisão da referência, onde o menu do topo carrega as
 * seções e a coluna carrega as listas.
 */
const NA_BARRA = [
  "/painel",
  "/alertas",
  "/mapa",
  "/equipamentos",
  "/ia",
  "/campo-3d",
  "/documentacao",
];

/**
 * Atalhos da faixa branca, logo abaixo da marca. O primeiro é de criação e sai
 * em laranja, como o "adicionar" da referência; os demais são navegação curta.
 * Só aparece o que o perfil já podia acessar pelo menu.
 */
const ACOES = [
  { para: "/fazendas", rotulo: "Cadastrar cliente", icone: Plus, destaque: true },
  { para: "/provisionamento", rotulo: "Provisionar rastreador", icone: Cpu },
  { para: "/dispositivos", rotulo: "Dispositivos", icone: Radar },
  { para: "/relatorios", rotulo: "Relatórios", icone: ScrollText },
  { para: "/auditoria", rotulo: "Auditoria", icone: FileText },
  { para: "/configuracoes", rotulo: "Configurações", icone: Settings },
];
const PERFIS_VISUALIZACAO = [
  { id: "admin", rotulo: "Administrador" },
  { id: "gestor", rotulo: "Gestor de frota" },
  { id: "analista", rotulo: "Analista Sompo" },
  { id: "tecnico", rotulo: "Técnico de campo" },
  { id: "condutor", rotulo: "Condutor" },
];

/**
 * Alterna claro/escuro gravando na raiz do documento.
 *
 * Não passa por estado do React de propósito. Quem pinta é o CSS, lendo
 * `data-tema`; quem decide na carga é o script do `__root`. Manter uma cópia
 * disso em `useState` só criaria uma segunda fonte de verdade para divergir da
 * primeira — e obrigaria a tela a renderizar diferente no servidor.
 */
function alternarTema() {
  const raiz = document.documentElement;
  const proximo = raiz.dataset.tema === "escuro" ? "claro" : "escuro";
  raiz.dataset.tema = proximo;
  try {
    localStorage.setItem("sompo.tema.v1", proximo);
  } catch {
    // Navegação privada recusa gravar. O tema vale para esta aba e pronto —
    // não é motivo para interromper nada.
  }
}

/**
 * Moldura de todas as telas: barra lateral, cabeçalho e área de conteúdo.
 *
 * @param {object} props
 * @param {import("react").ReactNode} props.children
 * @param {import("react").ReactNode} [props.rail] Coluna auxiliar à direita, quando a tela tem uma.
 */
export function Shell({ children, rail }) {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  const navigate = useNavigate();
  const rota = useRouterState({ select: (s) => s.location.pathname });
  const [trocaAberta, setTrocaAberta] = useState(false);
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

  const ativo = (caminho) => rota === caminho || rota.startsWith(caminho + "/");
  const naBarra = itens.filter((i) => NA_BARRA.includes(i.para));
  const naColuna = itens.filter((i) => !NA_BARRA.includes(i.para));
  const permitido = new Set(itens.map((i) => i.para));
  const acoes = ACOES.filter((a) => permitido.has(a.para));

  function sair() {
    if (real) void supabase.auth.signOut();
    motor?.sair();
    void navigate({ to: "/" });
  }

  return (
    <div className="min-h-screen bg-background">
      {/* 1 — Faixa de navegação: as seções principais, sempre visíveis. */}
      <div className="barra-topo">
        <nav className="barra-menu" aria-label="Navegação principal">
          {naBarra.map((i) => (
            <Link
              key={i.para}
              to={i.para}
              className="barra-item"
              data-status={ativo(i.para) ? "active" : undefined}
            >
              <i.icone className="size-3.5 shrink-0" aria-hidden />
              {i.rotulo}
            </Link>
          ))}
        </nav>
        <div className="barra-direita">
          {criticos > 0 && (
            <Link to="/alertas" className="barra-item">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
              {criticos} crítico(s)
            </Link>
          )}
          <button
            type="button"
            className="barra-item"
            onClick={alternarTema}
            title="Alternar entre tema claro e escuro"
          >
            {/* Só uma das metades fica visível; o CSS esconde a outra. */}
            <Moon className="size-3.5 shrink-0 so-claro" aria-hidden />
            <Sun className="size-3.5 shrink-0 so-escuro" aria-hidden />
            <span className="so-claro">Escuro</span>
            <span className="so-escuro">Claro</span>
          </button>
          <Link to="/selecionar-unidade" className="barra-item">
            Trocar unidade
          </Link>
          {autenticado ? (
            <button type="button" className="barra-item" onClick={sair}>
              <LogOut className="size-3.5 shrink-0" aria-hidden />
              Sair
            </button>
          ) : (
            <Link to="/" className="barra-item">
              Entrar
            </Link>
          )}
        </div>
      </div>

      {/* 2 — Faixa da marca, com as ações de criação em destaque. */}
      <div className="faixa-marca">
        <div className="flex items-center gap-2">
          <ShieldCheck className="size-7 shrink-0 text-primary" aria-hidden />
          <div className="leading-tight">
            <p className="marca-nome">Agro Risco</p>
            <p className="marca-tagline">
              Challenge Sompo · prevenção de perdas em equipamentos segurados
            </p>
          </div>
        </div>
        <div className="acoes-portal">
          {acoes.map((a) => (
            <Link
              key={a.para}
              to={a.para}
              className="acao-portal"
              data-destaque={a.destaque ? "sim" : undefined}
            >
              <a.icone className="size-3.5 shrink-0" aria-hidden />
              {a.rotulo}
            </Link>
          ))}
        </div>
      </div>

      {/* 3 — Corpo: coluna de caixas à esquerda, conteúdo à direita. */}
      <div className="corpo-portal" data-rail={rail ? "sim" : undefined}>
        <aside className="min-w-0" aria-label="Navegação secundária">
          {GRUPOS.map((g) => {
            const doGrupo = naColuna.filter((i) => i.grupo === g);
            if (!doGrupo.length) return null;
            return (
              <div className="caixa" key={g}>
                <div className="caixa-titulo">{g}</div>
                <div className="caixa-corpo caixa-lista">
                  {doGrupo.map((i) => (
                    <Link
                      key={i.para}
                      to={i.para}
                      data-status={ativo(i.para) ? "active" : undefined}
                    >
                      <i.icone className="size-3.5 shrink-0" aria-hidden />
                      <span className="truncate">{i.rotulo}</span>
                      {i.para === "/alertas" && naoLidos > 0 && (
                        <span className="selo selo-critico numero ml-auto">{naoLidos}</span>
                      )}
                    </Link>
                  ))}
                  {/* O condutor não está no NAV (não é seção), mas pertence a Campo. */}
                  {g === "Campo" && (
                    <Link to="/condutor" data-status={ativo("/condutor") ? "active" : undefined}>
                      <Tractor className="size-3.5 shrink-0" aria-hidden />
                      Experiência do condutor
                    </Link>
                  )}
                </div>
              </div>
            );
          })}

          <div className="caixa">
            <div className="caixa-titulo">Situação</div>
            <div className="caixa-corpo flex flex-wrap gap-1.5">
              <span className={`selo ${comSimulado ? "selo-simulado" : "selo-baixo"}`}>
                {comSimulado ? "telemetria simulada" : "dados reais"}
              </span>
              <SeloSintetico />
              {criticos > 0 && (
                <Link to="/alertas" className="selo selo-critico">
                  {criticos} crítico(s)
                </Link>
              )}
            </div>
          </div>

          <div className="caixa">
            <div className="caixa-titulo">Sessão</div>
            <div className="caixa-corpo">
              <p className="text-xs font-bold leading-tight">
                {estado.sessao?.usuario.nome ?? "Visitante"}
              </p>
              <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {perfil}
                {real && " · superadmin real"}
                {local && " · acesso local"}
              </p>
              <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
                {cliente?.nome ?? "Todos os clientes"} / {fazenda?.nome ?? "—"}
                <br />
                {fazenda
                  ? `${fazenda.municipio}/${fazenda.uf} · ${fazenda.areaHa} ha`
                  : "Selecione uma unidade"}
                <br />
                {estado.carregando
                  ? "sincronizando com o banco…"
                  : `${estado.estados.length} máquina(s) reportando`}
              </p>
              {autenticado && (
                <div className="relative mt-2">
                  <button
                    type="button"
                    onClick={() => setTrocaAberta((v) => !v)}
                    className="aba-verde"
                    aria-haspopup="listbox"
                    aria-expanded={trocaAberta}
                    title="Trocar a lente de visualização sem sair da sessão real de superadmin"
                  >
                    Visualizar como <ChevronDown className="size-3" aria-hidden />
                  </button>
                  {trocaAberta && (
                    <div className="absolute left-0 top-full z-40 mt-1 w-44 rounded-sm border border-linha bg-popover p-1 shadow-flutuante">
                      {PERFIS_VISUALIZACAO.map((v) => (
                        <button
                          key={v.id}
                          onClick={() => {
                            motor?.definirPerfilVisualizacao(v.id);
                            setTrocaAberta(false);
                            void navigate({ to: v.id === "condutor" ? "/condutor" : "/painel" });
                          }}
                          className={`flex w-full items-center rounded-sm px-2 py-1 text-left text-xs hover:bg-superficie-alta ${perfil === v.id ? "font-bold text-primary" : "text-foreground"}`}
                        >
                          {v.rotulo}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </aside>

        {/*
         * `data-rota` existe para o CSS poder tratar uma tela sem que ela
         * precise saber disso. Hoje só o Campo 3D usa: os painéis do simulador
         * têm largura calculada para fonte proporcional, e a pixelada — bem
         * mais larga no mesmo corpo — fazia o HUD invadir o velocímetro.
         * Corrigir ali dentro exigiria editar arquivos do 3D, que estão
         * fechados; escopar por fora resolve sem encostar neles.
         */}
        <main className="min-w-0" id="conteudo" data-rota={rota}>
          {children}
        </main>

        {rail && (
          <aside className="min-w-0" aria-label="Insights da IA">
            <div className="caixa">
              <div className="caixa-titulo">Rail de inteligência</div>
              <div className="caixa-corpo space-y-3">{rail}</div>
            </div>
          </aside>
        )}
      </div>

      <footer className="border-t border-linha px-3 py-3 text-[11px] text-muted-foreground">
        Protótipo acadêmico · Challenge Sompo Seguros · scores produzidos por modelo treinado
        exclusivamente com dados sintéticos · telemetria do modo simulado não provém de hardware
        físico. Rota atual: <span className="numero">{rota}</span>
      </footer>
    </div>
  );
}

/**
 * @param {object} props
 * @param {string} props.titulo
 * @param {string} [props.descricao]
 * @param {import("react").ReactNode} [props.acoes]
 */
export function Cabecalho({ titulo, descricao, acoes }) {
  return (
    <>
      {/*
       * O par título-à-esquerda / botões-à-direita separado por um filete é o
       * cabeçalho de listagem da referência. A descrição desce para fora dessa
       * linha, como a faixa de filtros que fica logo abaixo do filete.
       */}
      <div className="cabecalho-portal">
        <h1 className="titulo-portal">{titulo}</h1>
        {acoes && <div className="flex flex-wrap items-center gap-1.5">{acoes}</div>}
      </div>
      {descricao && (
        <p className="-mt-1 mb-3 max-w-4xl text-xs text-muted-foreground">{descricao}</p>
      )}
    </>
  );
}
