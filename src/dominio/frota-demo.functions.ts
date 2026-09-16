/**
 * Frota de demonstração pela própria plataforma.
 *
 * É a mesma lógica de `supabase/seeds/frota-demo.sql`, para quem não está com o
 * SQL Editor à mão: um administrador clica em /fazendas e o servidor grava,
 * com a chave de serviço que já usa para tudo o mais. Para cada unidade ativa
 * SEM equipamento: 2 a 4 tratores (pela área), um rastreador por trator e 6
 * pacotes de telemetria nos últimos ~30 minutos, posicionados num círculo de
 * 35% do raio equivalente à área em volta da sede — dentro do perímetro mesmo
 * de unidade irregular, sem GPS nem polígono do CAR.
 *
 * O QUE NÃO FAZ
 *   - Não toca em unidade que já tem frota (Angatuba, Anália Franco...).
 *   - Não cria alerta: alerta nasce da ingestão real e passa pelo webhook.
 *   - Não guarda token de rastreador: o hash é de um valor aleatório perdido.
 *
 * Tudo o que cria tem `device_id` começando com "DEMO-": é por esse prefixo que
 * "gerar" primeiro limpa o que criou antes (idempotente, renova a hora) e que
 * "remover" apaga tudo. Determinístico: o mesmo trator cai no mesmo lugar.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { exigirAdmin, hashToken } from "@/lib/admin.functions";

export const PREFIXO_DEMO = "DEMO-";

const MODELOS = [
  "John Deere 6110J",
  "Massey Ferguson 7719",
  "Valtra BH 194",
  "New Holland T7.245",
  "Case IH Puma 215",
  "John Deere 7230J",
  "Massey Ferguson 4292",
  "Valtra A134",
  "New Holland TL5.100",
  "Case IH Farmall 110",
  "John Deere 6135J",
  "Massey Ferguson 6713",
];
const VALORES_BRL = [
  520000, 780000, 690000, 1150000, 1290000, 940000, 410000, 380000, 360000, 430000, 610000, 470000,
];
const CONDUTORES = [
  "Carlos Eduardo Lima",
  "Josué Pereira",
  "Antônio Marcos Silva",
  "Ronaldo Souza",
  "Edimar Rocha",
  "Valdir Nascimento",
  "Cleiton Barbosa",
  "Marcos Vinícius Reis",
  "Adilson Ferreira",
  "Sebastião Alves",
  "Rogério Campos",
  "Ivanildo Santos",
];
const PALAVRAS_IGNORADAS = new Set([
  "fazenda",
  "sitio",
  "sítio",
  "unidade",
  "estancia",
  "estância",
  "agropecuaria",
  "agropecuária",
  "de",
  "da",
  "do",
  "das",
  "dos",
  "e",
]);

const METROS_POR_GRAU_LAT = 111320;

type Estado = "normal" | "atencao" | "alto" | "parado";

/** Iniciais do nome da unidade, sem "fazenda" e conectivos; "SR" para Fazenda Santa Rita. */
function siglaDe(nome: string): string {
  let sigla = "";
  for (const palavra of nome
    .replace(/[^\p{L} ]/gu, "")
    .split(/\s+/)
    .filter(Boolean)) {
    if (PALAVRAS_IGNORADAS.has(palavra.toLowerCase())) continue;
    if (sigla.length < 3) sigla += palavra[0]!.toUpperCase();
  }
  if (sigla.length < 2) sigla = (nome.replace(/[^A-Za-z]/g, "") + "FAZ").slice(0, 3).toUpperCase();
  return sigla;
}

function quantosPara(areaHa: number): number {
  if (areaHa < 100) return 2;
  if (areaHa < 800) return 3;
  return 4;
}

/** 35% do raio de um círculo com a área (60 a 1500 m); área zero vira um pátio de 120 m. */
function raioUtilM(areaHa: number): number {
  if (areaHa <= 0) return 120;
  return Math.min(1500, Math.max(60, 0.35 * Math.sqrt((areaHa * 10000) / Math.PI)));
}

function estadoDe(k: number): Estado {
  if (k % 11 === 0) return "alto";
  if (k % 5 === 0) return "atencao";
  if (k % 7 === 0) return "parado";
  return "normal";
}

type Admin = Awaited<typeof import("@/integrations/supabase/client.server")>["supabaseAdmin"];

/** Apaga tudo o que este módulo (ou o seed SQL) criou. Devolve o que saiu. */
async function limpar(admin: Admin) {
  const { data: disps, error } = await admin
    .from("dispositivos_campo")
    .select("device_id, equipamento_id")
    .like("device_id", `${PREFIXO_DEMO}%`);
  if (error) throw new Error(error.message);
  const equipamentos = (disps ?? [])
    .map((d) => d.equipamento_id)
    .filter((id) => /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id));

  const e1 = (await admin.from("eventos_telemetria").delete().like("device_id", `${PREFIXO_DEMO}%`))
    .error;
  if (e1) throw new Error(e1.message);
  if (equipamentos.length) {
    const e2 = (await admin.from("equipamentos").delete().in("id", equipamentos)).error;
    if (e2) throw new Error(e2.message);
  }
  const e3 = (await admin.from("dispositivos_campo").delete().like("device_id", `${PREFIXO_DEMO}%`))
    .error;
  if (e3) throw new Error(e3.message);
  return { rastreadores: disps?.length ?? 0, equipamentos: equipamentos.length };
}

export interface ResultadoFrotaDemo {
  unidades: number;
  tratores: number;
  pacotes: number;
  removidos: { rastreadores: number; equipamentos: number };
}

export const gerarFrotaDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<ResultadoFrotaDemo> => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const removidos = await limpar(supabaseAdmin);

    const { data: fazendas, error: eF } = await supabaseAdmin
      .from("fazendas")
      .select("id, nome, lat, lon, area_ha, created_at")
      .eq("ativo", true)
      .order("created_at")
      .order("nome");
    if (eF) throw new Error(eF.message);
    const { data: comEquip, error: eE } = await supabaseAdmin
      .from("equipamentos")
      .select("fazenda_id")
      .eq("ativo", true);
    if (eE) throw new Error(eE.message);
    const comFrota = new Set((comEquip ?? []).map((e) => e.fazenda_id));

    const agora = Date.now();
    let k = 0;
    let unidades = 0;
    const equipamentos: Array<Record<string, unknown>> = [];
    const dispositivos: Array<Record<string, unknown>> = [];
    const eventos: Array<Record<string, unknown>> = [];

    for (const f of fazendas ?? []) {
      const lat = Number(f.lat);
      const lon = Number(f.lon);
      if (comFrota.has(f.id) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (lat === 0 && lon === 0) continue;
      unidades++;

      const areaHa = Number(f.area_ha ?? 0) || 0;
      const quantos = quantosPara(areaHa);
      const raio = raioUtilM(areaHa);
      const sigla = siglaDe(f.nome ?? "");
      const cosLat = Math.cos((lat * Math.PI) / 180);

      for (let n = 1; n <= quantos; n++) {
        k++;
        const nn = String(n).padStart(2, "0");
        const nome = `${sigla}-${nn}`;
        const estado = estadoDe(k);
        const condutor = CONDUTORES[(k * 5) % CONDUTORES.length]!;
        const equipamentoId = crypto.randomUUID();
        const device = `${PREFIXO_DEMO}${sigla}-${f.id.replace(/-/g, "").slice(0, 4)}-${nn}`;

        equipamentos.push({
          id: equipamentoId,
          fazenda_id: f.id,
          nome,
          tipo: "trator",
          modelo: MODELOS[k % MODELOS.length]!,
          ano: 2016 + ((k * 7) % 9),
          condutor,
          condutores: [{ nome: condutor, telefone: "" }],
          valor_segurado_brl: VALORES_BRL[k % VALORES_BRL.length]!,
          ativo: true,
        });

        // Ângulo repartido entre os tratores da unidade; distância entre 35% e
        // 80% do raio útil, com sobra para os 20 m andados entre os pacotes.
        const ang = ((n - 1) * 2 * Math.PI) / quantos + 0.6 + ((k * 13) % 100) / 100;
        const dist = raio * (0.35 + 0.45 * (((k * 37) % 100) / 100));
        const rumo = (k * 53) % 360;
        const rumoRad = (rumo * Math.PI) / 180;
        const bateria = 12.6 + ((k * 3) % 6) / 10;

        let ultimoRecebido = new Date(agora).toISOString();
        for (let j = 0; j <= 5; j++) {
          const medido = agora - (5 - j) * 6 * 60_000 - ((k * 17) % 90) * 1000;
          const anda = estado === "parado" ? 0 : j * 4;
          const x = dist * Math.cos(ang) + anda * Math.sin(rumoRad);
          const z = dist * Math.sin(ang) + anda * Math.cos(rumoRad);
          const score =
            estado === "alto"
              ? 62 + j * 2.5
              : estado === "atencao"
                ? 36 + j * 1.5
                : estado === "parado"
                  ? 8
                  : 12 + ((k * 7 + j * 3) % 11);
          ultimoRecebido = new Date(medido + 3000).toISOString();
          eventos.push({
            device_id: device,
            equipamento_id: equipamentoId,
            recebido_em: ultimoRecebido,
            medido_em: new Date(medido).toISOString(),
            lat: lat + z / METROS_POR_GRAU_LAT,
            lon: lon + x / (METROS_POR_GRAU_LAT * cosLat),
            velocidade_kmh: estado === "parado" ? 0 : 3.5 + ((k + j) % 6),
            rumo,
            altitude_m: 560 + ((k * 19) % 300),
            satelites: 9 + (j % 3),
            hdop: 0.9 + (j % 4) / 10,
            fix_valido: true,
            posicao_fallback: false,
            pico_impacto_g: estado === "alto" ? 1.8 : 0.3 + ((k + j) % 5) / 10,
            bateria_v: bateria,
            rssi_wifi: -58 - ((k + j) % 20),
            firmware: "demo-2026.09",
            temperatura_motor_c:
              estado === "alto"
                ? 104 + j * 1.2
                : estado === "atencao"
                  ? 95 + j * 0.8
                  : estado === "parado"
                    ? 72
                    : 79 + ((k * 3 + j) % 9),
            temperatura_ambiente_c: 24 + ((k + j) % 9),
            umidade_ar_pct: 48 + ((k * 3 + j) % 30),
            pressao_bar:
              estado === "alto" ? 3.1 : estado === "parado" ? 2.2 : 4.2 + ((k + j) % 7) / 10,
            vibracao_g:
              estado === "alto"
                ? 1.4
                : estado === "atencao"
                  ? 0.9
                  : estado === "parado"
                    ? 0.05
                    : 0.2 + ((k + j) % 4) / 10,
            inclinacao_graus: estado === "alto" ? 6 + j * 0.5 : 1 + ((k * 5 + j) % 5),
            rpm_motor:
              estado === "parado"
                ? 850
                : estado === "alto"
                  ? 2150
                  : 1550 + ((k * 31 + j * 7) % 300),
            carga_motor_pct:
              estado === "parado" ? 8 : estado === "alto" ? 88 : 45 + ((k * 11 + j) % 25),
            nivel_combustivel_pct: 35 + ((k * 9 + j) % 60),
            horas_motor: 1200 + ((k * 137) % 4000),
            score,
            faixa: score >= 60 ? "alto" : score >= 35 ? "moderado" : "baixo",
            score_ambiental: Math.min(score, 18 + ((k + j) % 7)),
            score_mecanico: score,
            perfil: "physical",
            bruto: { origem: "frota demo (plataforma)" },
          });
        }

        dispositivos.push({
          device_id: device,
          equipamento_id: equipamentoId,
          fazenda_id: f.id,
          apelido: nome,
          firmware: "demo-2026.09",
          modelo_hardware: "SAM-001 REV J (demo)",
          intervalo_reporte_s: 30,
          token_hash: await hashToken(crypto.randomUUID()),
          token_prefixo: null,
          ativo: true,
          ultimo_contato: ultimoRecebido,
          ultima_bateria_v: bateria,
          provisionado_em: new Date(agora - 3 * 86_400_000).toISOString(),
        });
      }
    }

    // `as never`: convenção do projeto para linhas com coluna jsonb — o tipo
    // gerado não aceita objeto aninhado sem index signature.
    if (equipamentos.length) {
      const { error } = await supabaseAdmin.from("equipamentos").insert(equipamentos as never);
      if (error) throw new Error(`equipamentos: ${error.message}`);
    }
    if (dispositivos.length) {
      const { error } = await supabaseAdmin
        .from("dispositivos_campo")
        .insert(dispositivos as never);
      if (error) throw new Error(`dispositivos: ${error.message}`);
    }
    for (let i = 0; i < eventos.length; i += 200) {
      const { error } = await supabaseAdmin
        .from("eventos_telemetria")
        .insert(eventos.slice(i, i + 200) as never);
      if (error) throw new Error(`telemetria: ${error.message}`);
    }

    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "config",
      entidade: "equipamentos",
      entidade_id: PREFIXO_DEMO,
      resumo: `Frota demo gerada: ${unidades} unidade(s), ${equipamentos.length} trator(es), ${eventos.length} pacote(s)`,
      chave: `frota-demo-${Date.now()}`,
    });

    return { unidades, tratores: equipamentos.length, pacotes: eventos.length, removidos };
  });

export const removerFrotaDemo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await exigirAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const removidos = await limpar(supabaseAdmin);
    await supabaseAdmin.from("auditoria").insert({
      ator: context.userId,
      perfil: "admin",
      tipo: "config",
      entidade: "equipamentos",
      entidade_id: PREFIXO_DEMO,
      resumo: `Frota demo removida: ${removidos.equipamentos} trator(es), ${removidos.rastreadores} rastreador(es)`,
      chave: `frota-demo-remocao-${Date.now()}`,
    });
    return removidos;
  });
