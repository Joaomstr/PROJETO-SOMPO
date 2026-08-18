import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { Motor, catalogo, type EstadoApp } from "@/dominio/motor";
import { obterClima } from "@/dominio/ambiente.functions";
import { lerPoliticas } from "@/lib/admin.functions";
import { obterConfigMapa } from "@/dominio/mapa.functions";
import { supabase } from "@/integrations/supabase/client";

const Ctx = createContext<Motor | null>(null);

let instancia: Motor | null = null;
function obterMotor() {
  if (!instancia) instancia = new Motor();
  return instancia;
}

const ESTADO_SSR: EstadoApp = {
  pronto: false,
  modo: "simulado",
  rodando: false,
  tick: 0,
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
  estados: [],
  alertas: [],
  acoesIA: [],
  auditoria: [],
  telemetriaRecente: [],
  resumoIA: null,
  checkins: [],
  integracoes: [],
  cenariosAtivos: [],
  configMapa: {
    tileUrl: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    atribuicao: "© OpenStreetMap contributors",
    osrmUrl: "https://router.project-osrm.org",
  },
};

export function ProvedorEstado({ children }: { children: ReactNode }) {
  const motorRef = useRef<Motor | null>(null);
  if (typeof window !== "undefined" && !motorRef.current) motorRef.current = obterMotor();
  const motor = motorRef.current;
  const navigate = useNavigate();
  // Precisa ser reativo aqui (não só `motor.estado` lido uma vez) para que o efeito
  // de políticas/config de mapa abaixo dispare quando a sessão real muda.
  const sessaoReal = useSyncExternalStore(
    motor ? motor.subscribe : () => () => {},
    motor ? () => motor.getSnapshot().sessao?.real ?? false : () => false,
    () => false,
  );

  useEffect(() => {
    if (!motor) return;
    motor.restaurar();
    motor.iniciarRelogio(6000);
    return () => motor.pararRelogio();
  }, [motor]);

  // Sessão real: nunca confiar só no que ficou salvo em localStorage. Ao carregar,
  // confirma contra o Supabase; se não houver sessão real ativa, encerra a local.
  // Também escuta o fim da sessão (logout em outra aba, token expirado etc.).
  // Só toca em sessões `real` (Supabase). A sessão de acesso local não depende
  // do Supabase e precisa sobreviver justamente quando ele está indisponível —
  // por isso todo este bloco é tolerante a falha do cliente Supabase.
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

  // Notificação em tempo real de alertas reais (alertas_campo) para quem estiver logado.
  // Fase 1 do plano de notificação: sem fila/push externo, usa o Realtime do Supabase
  // (já é dependência via @supabase/supabase-js) — filtra por fazendas_permitidas da
  // sessão atual, então "quem recebe" segue os papéis já existentes, não algo hardcoded.
  useEffect(() => {
    if (!motor || !sessaoReal) return;
    const canal = supabase
      .channel("alertas-campo-realtime")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "alertas_campo" },
        (payload) => {
          const linha = payload.new as {
            titulo: string;
            severidade: string;
            fazenda_id: string;
            contexto: string;
          };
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

  // Enriquecimento ambiental real por célula geográfica (uma consulta por fazenda / 15 min).
  useEffect(() => {
    if (!motor) return;
    let vivo = true;
    const carregar = async () => {
      for (const f of catalogo.FAZENDAS) {
        try {
          const c = await obterClima({ data: { lat: f.lat, lon: f.lon } });
          if (!vivo) return;
          motor.definirAmbiente(f.id, {
            fazendaId: f.id,
            precipitacao1hMm: c.precipitacao1hMm,
            precipitacao24hMm: c.precipitacao24hMm,
            umidadeSoloPct: c.umidadeSoloPct,
            ventoKmh: c.ventoKmh,
            temperaturaC: c.temperaturaC,
            fonte: {
              fonte: c.fonte,
              coletadoEm: c.coletadoEm,
              idadeSegundos: c.idadeSegundos,
              cache: c.cache,
              celula: c.celula,
            },
            degradado: c.degradado,
          });
        } catch {
          // Fallback já é sintético e marcado como degradado — nunca "favorável" silencioso.
        }
      }
    };
    void carregar();
    const t = setInterval(carregar, 15 * 60 * 1000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [motor]);

  // Políticas de risco e configuração de mapa persistidas no servidor — só carregam
  // com sessão real ativa (as serverFn exigem autenticação); sem sessão, mantém padrão local.
  useEffect(() => {
    if (!motor || !sessaoReal) return;
    let vivo = true;
    const carregar = async () => {
      try {
        const pol = await lerPoliticas();
        if (vivo && pol && Object.keys(pol).length) motor.definirPoliticas(pol as never);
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

export function useEstado(): EstadoApp {
  const motor = useContext(Ctx);
  return useSyncExternalStore(
    motor ? motor.subscribe : () => () => {},
    motor ? motor.getSnapshot : () => ESTADO_SSR,
    () => ESTADO_SSR,
  );
}

export function useCatalogo() {
  return catalogo;
}

/** Escopo do usuário atual: fazendas permitidas + fazenda selecionada. */
export function useEscopo() {
  const e = useEstado();
  return useMemo(() => {
    const permitidas = e.sessao?.usuario.fazendasPermitidas ?? [];
    const fazendaId = e.sessao?.fazendaId ?? permitidas[0] ?? "faz-1";
    const equipamentos = catalogo.EQUIPAMENTOS.filter((x) => permitidas.includes(x.fazendaId));
    return { permitidas, fazendaId, equipamentos, sessao: e.sessao };
  }, [e.sessao]);
}
