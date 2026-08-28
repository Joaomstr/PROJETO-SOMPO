/**
 * Sonda de desenvolvimento da fonte de elevação.
 *
 * Existe para responder UMA pergunta sem depender de upload na tela: o fetch
 * do servidor alcança a fonte de tiles? Devolve o resultado do pipeline real
 * (`montarGradeDeElevacao`) ou o erro COMPLETO, com a causa que o undici
 * esconde dentro de `TypeError: fetch failed`.
 */
import { createFileRoute } from "@tanstack/react-router";
import { montarGradeDeElevacao } from "@/dominio/campo3d/elevacao.functions";

export const Route = createFileRoute("/api/dev/sonda-elevacao")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const lat = Number(url.searchParams.get("lat") ?? -23.4824);
        const lon = Number(url.searchParams.get("lon") ?? -48.479);
        const ladoM = Number(url.searchParams.get("lado") ?? 1864);
        const inicio = Date.now();
        try {
          const { grade, erro } = await montarGradeDeElevacao({ lat, lon, ladoM });
          return Response.json({
            ok: !!grade,
            ms: Date.now() - inicio,
            erro,
            resumo: grade
              ? {
                  tiles: grade.tiles,
                  zoom: grade.zoom,
                  cotaMinM: grade.cotaMinM,
                  cotaMaxM: grade.cotaMaxM,
                  desnivelM: grade.desnivelM,
                }
              : null,
          });
        } catch (e) {
          const err = e as Error & { cause?: { code?: string; message?: string } };
          return Response.json({
            ok: false,
            ms: Date.now() - inicio,
            erro: err.message,
            causa: err.cause ? { code: err.cause.code, message: err.cause.message } : null,
            pilha: (err.stack ?? "").split("\n").slice(0, 4),
          });
        }
      },
    },
  },
});
