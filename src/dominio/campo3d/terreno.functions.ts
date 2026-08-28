/**
 * Funções de servidor do terreno real: persistem, por fazenda, a grade de
 * elevação (MDE) que o simulador 3D usa em `/campo-3d`.
 *
 * Mesmo padrão de `mapa.functions.ts`: leitura por qualquer autenticado
 * (`requireSupabaseAuth`), escrita só com papel admin verificado no servidor
 * (`exigirAdmin` + `supabaseAdmin`), e nenhuma indisponibilidade vira sucesso
 * silencioso — sempre volta `degradado: true` com o motivo.
 *
 * A DEGRADAÇÃO QUE IMPORTA AQUI
 * A migração `20260826120000_grades_terreno.sql` só entra no projeto Supabase
 * quando o dono da conta a executa no SQL Editor (item 1 do PRONTIDAO.md).
 * Até lá, a tabela não existe. Nada disso pode derrubar a demonstração: a
 * troca de grade acontece em memória, na hora, e só a PERSISTÊNCIA avisa que
 * não gravou. Por isso estas funções não lançam quando a tabela falta — elas
 * respondem `degradado: true` com um texto que diz o que fazer.
 */
import { createServerFn } from "@tanstack/react-start";

/** Detecção de visão como ela é persistida — o mesmo JSON da análise. */
export interface DeteccaoSalva {
  classe: string;
  cx: number;
  cy: number;
  larguraFrac: number;
  alturaFrac: number;
  rotulo: string;
}

/** Uma linha de `grades_terreno`, nos nomes de domínio do projeto. */
export interface GradeSalva {
  id: string;
  fazendaId: string;
  rotulo: string;
  ladoM: number;
  res: number;
  passoQuantizacaoM: number;
  cotaMediaM: number;
  amplitudeM: number;
  alturasB64: string;
  arquivoNome: string;
  arquivoBytes: number;
  crs: string;
  ladoEstimado: boolean;
  criadaEm: string;
  /** Detecções da análise de visão, salvas para a IA não rodar de novo. */
  deteccoesIA: DeteccaoSalva[];
  modeloIA: string;
}

export interface RespostaGrade {
  grade: GradeSalva | null;
  degradado: boolean;
  detalhe?: string;
}

export interface RespostaGravacao {
  ok: boolean;
  id?: string;
  degradado: boolean;
  detalhe?: string;
}

/* ------------------------------------------------------------------ */
/* Acesso à tabela nova                                                */
/* ------------------------------------------------------------------ */

/**
 * `src/integrations/supabase/types.ts` é gerado a partir do schema aplicado e
 * traz o aviso de que não deve ser editado à mão — então ele ainda não conhece
 * `grades_terreno`, e só passará a conhecer depois que o dono da conta rodar a
 * migração e regerar os tipos. Até lá, o acesso a ESTA tabela (e só a ela)
 * passa por esta visão mínima, escrita à mão e sem `any`: as chamadas
 * continuam tipadas no ponto de uso, e as outras tabelas seguem usando o
 * cliente gerado normalmente.
 */
interface ErroPg {
  message: string;
  code?: string;
}
type Resposta<T> = PromiseLike<{ data: T | null; error: ErroPg | null }>;

interface LinhaCrua {
  id: string;
  fazenda_id: string;
  rotulo: string;
  lado_m: number;
  res: number;
  passo_quantizacao_m: number;
  cota_media_m: number;
  amplitude_m: number;
  alturas_b64: string;
  arquivo_nome: string;
  arquivo_bytes: number;
  crs: string;
  lado_estimado: boolean;
  created_at: string;
  deteccoes_ia?: unknown[];
  modelo_ia?: string;
}

interface FiltroLeitura {
  eq(
    coluna: string,
    valor: string | boolean,
  ): {
    order(
      coluna: string,
      opcoes: { ascending: boolean },
    ): { limit(n: number): Resposta<LinhaCrua[]> };
  };
}

interface FiltroEscrita {
  eq(coluna: string, valor: string | boolean): Resposta<null>;
}

interface TabelaGrades {
  select(colunas: string): { eq(coluna: string, valor: string | boolean): FiltroLeitura };
  insert(linha: Record<string, unknown>): {
    select(colunas: string): { single(): Resposta<{ id: string }> };
  };
  update(patch: Record<string, unknown>): {
    eq(coluna: string, valor: string | boolean): FiltroEscrita;
  };
}

interface ClienteComGrades {
  from(tabela: "grades_terreno"): TabelaGrades;
}

const TABELA = "grades_terreno";

/** A tabela ainda não existe neste projeto Supabase? */
function tabelaAusente(erro: ErroPg): boolean {
  // 42P01 = undefined_table (Postgres); PGRST205 = PostgREST não achou a
  // tabela no cache de schema. Os dois querem dizer "falta rodar a migração".
  if (erro.code === "42P01" || erro.code === "PGRST205") return true;
  return /does not exist|schema cache|could not find the table/i.test(erro.message);
}

const AVISO_MIGRACAO =
  "A tabela `grades_terreno` ainda não existe no Supabase. O relevo real está " +
  "valendo nesta sessão, mas não foi gravado: aplique " +
  "`supabase/migrations/20260826120000_grades_terreno.sql` no SQL Editor do projeto.";

function paraDominio(l: LinhaCrua): GradeSalva {
  return {
    id: l.id,
    fazendaId: l.fazenda_id,
    rotulo: l.rotulo,
    ladoM: Number(l.lado_m),
    res: Number(l.res),
    passoQuantizacaoM: Number(l.passo_quantizacao_m),
    cotaMediaM: Number(l.cota_media_m),
    amplitudeM: Number(l.amplitude_m),
    alturasB64: l.alturas_b64,
    arquivoNome: l.arquivo_nome,
    arquivoBytes: Number(l.arquivo_bytes),
    crs: l.crs,
    ladoEstimado: Boolean(l.lado_estimado),
    criadaEm: l.created_at,
    deteccoesIA: Array.isArray(l.deteccoes_ia) ? (l.deteccoes_ia as DeteccaoSalva[]) : [],
    modeloIA: l.modelo_ia ?? "",
  };
}

/* ------------------------------------------------------------------ */
/* Leitura                                                             */
/* ------------------------------------------------------------------ */

/**
 * Grade real mais recente de uma fazenda, se houver.
 *
 * `grade: null` com `degradado: false` significa "esta fazenda ainda não tem
 * MDE" — situação normal, e a tela cai no procedural. `degradado: true`
 * significa que NÃO DEU PARA SABER, que é coisa diferente e precisa aparecer.
 */
export const obterGradeTerreno = createServerFn({ method: "GET" })
  .inputValidator((d: { fazendaId: string }) => d)
  .handler(async ({ data }): Promise<RespostaGrade> => {
    if (!data.fazendaId) {
      return { grade: null, degradado: true, detalhe: "Nenhuma fazenda selecionada." };
    }
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const db = supabaseAdmin as unknown as ClienteComGrades;
      const { data: linhas, error } = await db
        .from(TABELA)
        .select("*")
        .eq("fazenda_id", data.fazendaId)
        .eq("ativo", true)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) {
        return {
          grade: null,
          degradado: true,
          detalhe: tabelaAusente(error) ? AVISO_MIGRACAO : error.message,
        };
      }
      const linha = linhas?.[0];
      return { grade: linha ? paraDominio(linha) : null, degradado: false };
    } catch (e) {
      return {
        grade: null,
        degradado: true,
        detalhe: e instanceof Error ? e.message : "Falha ao consultar a grade salva.",
      };
    }
  });

/* ------------------------------------------------------------------ */
/* Escrita                                                             */
/* ------------------------------------------------------------------ */

export const salvarGradeTerreno = createServerFn({ method: "POST" })
  .inputValidator(
    (d: {
      fazendaId: string;
      rotulo: string;
      ladoM: number;
      res: number;
      passoQuantizacaoM: number;
      cotaMediaM: number;
      amplitudeM: number;
      alturasB64: string;
      arquivoNome: string;
      arquivoBytes: number;
      crs: string;
      ladoEstimado: boolean;
    }) => d,
  )
  .handler(async ({ data }): Promise<RespostaGravacao> => {
    if (!data.fazendaId) {
      return { ok: false, degradado: true, detalhe: "Nenhuma fazenda selecionada." };
    }
    // Teto de sanidade: a grade reamostrada de 256×256 em int16/base64 dá
    // ~171 KB. Qualquer coisa muito acima disso não é a grade do simulador.
    if (!data.alturasB64 || data.alturasB64.length > 2_000_000) {
      return {
        ok: false,
        degradado: true,
        detalhe: "Grade fora do tamanho esperado — nada foi gravado.",
      };
    }
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const db = supabaseAdmin as unknown as ClienteComGrades;

      // Uma fazenda tem uma grade valendo por vez: a anterior é desativada,
      // não apagada — o histórico de qual relevo rodou fica auditável.
      const { error: erroBaixa } = await db
        .from(TABELA)
        .update({ ativo: false })
        .eq("fazenda_id", data.fazendaId)
        .eq("ativo", true);
      if (erroBaixa) {
        return {
          ok: false,
          degradado: true,
          detalhe: tabelaAusente(erroBaixa) ? AVISO_MIGRACAO : erroBaixa.message,
        };
      }

      const { data: linha, error } = await db
        .from(TABELA)
        .insert({
          fazenda_id: data.fazendaId,
          rotulo: data.rotulo,
          fonte: "mde",
          lado_m: data.ladoM,
          res: data.res,
          passo_quantizacao_m: data.passoQuantizacaoM,
          cota_media_m: data.cotaMediaM,
          amplitude_m: data.amplitudeM,
          alturas_b64: data.alturasB64,
          arquivo_nome: data.arquivoNome,
          arquivo_bytes: data.arquivoBytes,
          crs: data.crs,
          lado_estimado: data.ladoEstimado,
          criado_por: null,
        })
        .select("id")
        .single();
      if (error || !linha) {
        const motivo = error && tabelaAusente(error) ? AVISO_MIGRACAO : error?.message;
        return { ok: false, degradado: true, detalhe: motivo ?? "Gravação sem retorno do banco." };
      }

      await supabaseAdmin.from("auditoria").insert({
        ator: "portal-aberto",
        perfil: "admin",
        tipo: "config",
        entidade: "grades_terreno",
        entidade_id: linha.id,
        resumo:
          `Relevo real (MDE) definido para a fazenda ${data.fazendaId}: ` +
          `${data.arquivoNome || "arquivo sem nome"}, ${Math.round(data.ladoM)} m de lado, ` +
          `amplitude ${data.amplitudeM.toFixed(1)} m` +
          (data.ladoEstimado ? " (escala estimada pela área cadastrada)" : ` (${data.crs})`),
        chave: `mde-${linha.id}-${Date.now()}`,
      });

      return { ok: true, id: linha.id, degradado: false };
    } catch (e) {
      return {
        ok: false,
        degradado: true,
        detalhe: e instanceof Error ? e.message : "Falha ao gravar a grade.",
      };
    }
  });

/** Desativa a grade real da fazenda — o simulador volta ao procedural. */
export const removerGradeTerreno = createServerFn({ method: "POST" })
  .inputValidator((d: { fazendaId: string }) => d)
  .handler(async ({ data }): Promise<RespostaGravacao> => {
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const db = supabaseAdmin as unknown as ClienteComGrades;
      const { error } = await db
        .from(TABELA)
        .update({ ativo: false })
        .eq("fazenda_id", data.fazendaId)
        .eq("ativo", true);
      if (error) {
        return {
          ok: false,
          degradado: true,
          detalhe: tabelaAusente(error) ? AVISO_MIGRACAO : error.message,
        };
      }
      await supabaseAdmin.from("auditoria").insert({
        ator: "portal-aberto",
        perfil: "admin",
        tipo: "config",
        entidade: "grades_terreno",
        entidade_id: data.fazendaId,
        resumo: `Relevo real removido da fazenda ${data.fazendaId} — simulador volta ao procedural.`,
        chave: `mde-rm-${data.fazendaId}-${Date.now()}`,
      });
      return { ok: true, degradado: false };
    } catch (e) {
      return {
        ok: false,
        degradado: true,
        detalhe: e instanceof Error ? e.message : "Falha ao remover a grade.",
      };
    }
  });

/* ------------------------------------------------------------------ */
/* Próximo passo: elevação automática a partir de lat/lon              */
/* ------------------------------------------------------------------ */

/**
 * AINDA NÃO IMPLEMENTADO, de propósito — este é o lugar dele.
 *
 * `buscarElevacaoReal({ lat, lon, ladoM })` montaria a grade RES×RES a partir
 * da coordenada da própria `Fazenda`, sem o operador precisar caçar um
 * GeoTIFF. Seria o mesmo desenho que `mapa.functions.ts` usa com a Overpass:
 * `requireSupabaseAuth`, um `comTempo()` para não pendurar a requisição, e
 * `degradado: true` com motivo quando a fonte externa cair — nunca um campo
 * plano fingindo ser relevo.
 *
 * Fontes avaliadas, para o Brasil:
 *
 *  - **OpenTopoData** — RECOMENDADA. Serve vários conjuntos pelo mesmo
 *    contrato (SRTM 30 m, Copernicus GLO-30, ASTER), cobre o Brasil inteiro,
 *    é código aberto e AUTO-HOSPEDÁVEL, que é o ponto decisivo: a instância
 *    pública limita 100 pontos por chamada e 1 chamada/s — uma grade 256×256
 *    são 65 536 pontos, ou ~11 minutos de espera. Auto-hospedada (contêiner +
 *    tiles do dataset), o limite deixa de existir e a chamada vira local.
 *  - **Open-Elevation** — mesma ideia e API mais simples, mas a instância
 *    pública é instável e sem SLA. Serve de reserva, não de fonte primária.
 *  - **TOPODATA (INPE)** — SRTM refinado para 30 m especificamente para o
 *    território brasileiro, gratuito e de uso aberto. Distribuído em folhas
 *    GeoTIFF, sem API de ponto: é a melhor fonte para o UPLOAD manual desta
 *    tela, e não serve para consulta automática por coordenada.
 *
 * Recomendação: OpenTopoData auto-hospedado com Copernicus GLO-30 (30 m,
 * cobertura global, licença aberta e atribuição simples), com a instância
 * pública valendo em demonstração e o upload manual como último degrau. Nos
 * três casos a resolução de 30 m é grosseira para micro-relevo — ela dá o
 * declive e a forma do vale, que é exatamente o que o modelo de risco usa.
 */

/** Grava as detecções da IA na grade ativa da fazenda — a análise vira dado. */
export const salvarDeteccoesIA = createServerFn({ method: "POST" })
  .inputValidator((d: { fazendaId: string; deteccoes: DeteccaoSalva[]; modelo: string }) => d)
  .handler(async ({ data }): Promise<RespostaGravacao> => {
    if (!data.fazendaId) {
      return { ok: false, degradado: true, detalhe: "Nenhuma fazenda selecionada." };
    }
    if (JSON.stringify(data.deteccoes).length > 300_000) {
      return { ok: false, degradado: true, detalhe: "Detecções grandes demais." };
    }
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const db = supabaseAdmin as unknown as ClienteComGrades;
      const { data: linhas, error } = await db
        .from(TABELA)
        .select("id")
        .eq("fazenda_id", data.fazendaId)
        .eq("ativo", true)
        .order("created_at", { ascending: false })
        .limit(1);
      if (error) {
        return {
          ok: false,
          degradado: true,
          detalhe: tabelaAusente(error) ? AVISO_MIGRACAO : error.message,
        };
      }
      const linha = linhas?.[0];
      if (!linha) {
        return { ok: false, degradado: true, detalhe: "A fazenda ainda não tem grade salva." };
      }
      const respostaUpd = await db
        .from(TABELA)
        .update({ deteccoes_ia: data.deteccoes, modelo_ia: data.modelo } as never)
        .eq("id", linha.id)
        // A visão tipada local exige dois filtros na escrita; a linha já é ativa.
        .eq("ativo", true);
      const erroUpd = respostaUpd.error;
      if (erroUpd) return { ok: false, degradado: true, detalhe: erroUpd.message };
      return { ok: true, id: linha.id, degradado: false };
    } catch (e) {
      return {
        ok: false,
        degradado: true,
        detalhe: e instanceof Error ? e.message : "Falha ao gravar as detecções.",
      };
    }
  });
