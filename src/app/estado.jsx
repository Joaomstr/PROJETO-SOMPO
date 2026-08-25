import { createContext, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Motor } from "@/dominio/motor";
import { lerPoliticas } from "@/lib/admin.functions";
import { obterConfigMapa } from "@/dominio/mapa.functions";
import { supabase } from "@/integrations/supabase/client";

const Ctx = createContext(null);

let instancia = null;
function obterMotor() {
  if (!instancia) instancia = new Motor();
  return instancia;
}

/**
 * Catálogo carregado do banco. Começa vazio de propósito — o portal não tem
 * dados de demonstração — e é isso que exige a anotação: sem ela o compilador
 * lê `[]` como `never[]`, e toda leitura de `.deviceId` ou `.lat` numa tela em
 * TypeScript vira erro de propriedade inexistente.
 *
 * @typedef {object} Catalogo
 * @property {import("@/dominio/tipos").Cliente[]} clientes
 * @property {import("@/dominio/tipos").Fazenda[]} fazendas
 * @property {import("@/dominio/tipos").Equipamento[]} equipamentos
 * @property {import("@/dominio/tipos").Dispositivo[]} dispositivos
 * @property {import("@/dominio/tipos").Geofence[]} geofences
 */

/** @type {Catalogo} */
const CATALOGO_SSR = {
  clientes: [],
  fazendas: [],
  equipamentos: [],
  dispositivos: [],
  geofences: [],
};

const ESTADO_SSR = {
  pronto: false,
  carregando: false,
  erroCarga: null,
  sessao: null,
  politicas: {
    limiarModerado: 35,
    limiarAlto: 60,
    limiarCritico: 80,
    distanciaAguaCriticaM: 60,
    precipitacaoAlertaMm: 12,
    impactoAlertaG: 3.5,
    minutosOffline: 15,
    agruparAlertas: true,
    silenciarDegradado: false,
  },
  ambientes: {},
  catalogo: CATALOGO_SSR,
  estados: [],
  alertas: [],
  acoesIA: [],
  auditoria: [],
  telemetriaRecente: [],
  resumoIA: null,
  checkins: [],
  integracoes: [],
  configMapa: {
    tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    atribuicao: "© OpenStreetMap contributors",
    osrmUrl: "https://router.project-osrm.org",
  },
};

/**
 * @param {object} props
 * @param {import("react").ReactNode} props.children
 */
export function ProvedorEstado({ children }) {
  const motorRef = useRef(null);
  if (typeof window !== "undefined" && !motorRef.current) motorRef.current = obterMotor();
  const motor = motorRef.current;
  const navigate = useNavigate();
  // Reativo: os efeitos de sessão real abaixo disparam quando o login acontece.
  const sessaoReal = useSyncExternalStore(
    motor ? motor.subscribe : () => () => {},
    motor ? () => motor.getSnapshot().sessao?.real ?? false : () => false,
    () => false,
  );

  useEffect(() => {
    if (!motor) return;
    motor.restaurar();
  }, [motor]);

  // Sessão real: nunca confiar só no que ficou salvo em localStorage. Ao carregar,
  // confirma contra o Supabase; se não houver sessão real ativa, encerra a local.
  // Só toca em sessões `real` (Supabase) — a de acesso local sobrevive sem ele.
  useEffect(() => {
    if (!motor) return;
    let vivo = true;
    try {
      void supabase.auth.getSession().then(({ data }) => {
        if (!vivo) return;
        if (!data.session && motor.estado.sessao?.real) motor.sair();
      });
      const { data: assinatura } = supabase.auth.onAuthStateChange((evento) => {
        if (evento === "SIGNED_OUT" && motor.estado.sessao?.real) motor.sair();
      });
      return () => {
        vivo = false;
        assinatura.subscription.unsubscribe();
      };
    } catch {
      // Supabase sem variáveis de ambiente: o app segue no acesso local.
      return () => {
        vivo = false;
      };
    }
  }, [motor]);

  // Notificação em tempo real de alertas para quem estiver logado, filtrada
  // pelas fazendas permitidas da sessão — o dado em si entra pelo canal do motor.
  useEffect(() => {
    if (!motor || !sessaoReal) return;
    const canal = supabase
      .channel("alertas-campo-toast")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alertas_campo" },
        (payload) => {
          const linha = payload.new;

          const permitidas = motor.estado.sessao?.usuario.fazendasPermitidas ?? [];
          if (permitidas.length && !permitidas.includes(linha.fazenda_id)) return;
          const disparar =
            linha.severidade === "critico"
              ? toast.error
              : linha.severidade === "alto"
                ? toast.warning
                : toast;
          disparar(linha.titulo, {
            description: linha.contexto,
            action: { label: "Ver alertas", onClick: () => void navigate({ to: "/alertas" }) },
          });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(canal);
    };
  }, [motor, sessaoReal, navigate]);

  // Políticas de risco e configuração de mapa persistidas no servidor — só carregam
  // com sessão real ativa (as serverFn exigem autenticação); sem sessão, mantém padrão local.
  useEffect(() => {
    if (!motor || !sessaoReal) return;
    let vivo = true;
    const carregar = async () => {
      try {
        const pol = await lerPoliticas();
        if (vivo && pol && Object.keys(pol).length) motor.definirPoliticas(pol);
      } catch {
        /* mantém políticas padrão locais */
      }
      try {
        const cfg = await obterConfigMapa();
        if (vivo) motor.definirConfigMapa(cfg);
      } catch {
        /* mantém tiles/OSRM padrão */
      }
    };
    void carregar();
    return () => {
      vivo = false;
    };
  }, [motor, sessaoReal]);

  return <Ctx.Provider value={motor}>{children}</Ctx.Provider>;
}

export function useMotor() {
  return useContext(Ctx);
}

export function useEstado() {
  const motor = useContext(Ctx);
  return useSyncExternalStore(
    motor ? motor.subscribe : () => () => {},
    motor ? motor.getSnapshot : () => ESTADO_SSR,
    () => ESTADO_SSR,
  );
}

/**
 * Catálogo real reativo, no formato de dicionário que as telas consomem.
 * Substitui o antigo catálogo estático de seed — os arrays começam vazios e
 * são preenchidos pela carga do banco.
 */
export function useCatalogo() {
  const e = useEstado();
  return useMemo(
    () => ({
      CLIENTES: e.catalogo.clientes,
      FAZENDAS: e.catalogo.fazendas,
      EQUIPAMENTOS: e.catalogo.equipamentos,
      DISPOSITIVOS: e.catalogo.dispositivos,
      GEOFENCES: e.catalogo.geofences,
    }),
    [e.catalogo],
  );
}

/** Escopo do usuário atual: fazendas permitidas + fazenda selecionada. */
export function useEscopo() {
  const e = useEstado();
  return useMemo(() => {
    const todas = e.catalogo.fazendas.map((f) => f.id);
    const restritas = e.sessao?.usuario.fazendasPermitidas ?? [];
    // Lista vazia = acesso a todas (admin/analista) — restrição só quando declarada.
    const permitidas = restritas.length ? restritas : todas;
    const fazendaId = e.sessao?.fazendaId || permitidas[0] || "";
    const equipamentos = e.catalogo.equipamentos.filter((x) => permitidas.includes(x.fazendaId));
    return { permitidas, fazendaId, equipamentos, sessao: e.sessao };
  }, [e.catalogo, e.sessao]);
}
