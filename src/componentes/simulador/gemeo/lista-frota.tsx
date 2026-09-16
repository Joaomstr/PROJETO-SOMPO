import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Crosshair, EyeOff, MapPin, TriangleAlert } from "lucide-react";
import { tempoRelativo } from "@/componentes/comuns";
import { aoTrocarGrade, LADO } from "@/dominio/campo3d/terreno";
import { distanciaAteNaoVaiM, ROTULO_MOTIVO } from "@/dominio/campo3d/solo";
import type { EquipamentoSemPosicao, MaquinaRemota } from "@/simulador/gemeo/frota";

/** A partir de quantos metros de uma zona não-vai a lista avisa. */
const ALCANCE_AVISO_M = 60;

/**
 * "A 38 m de uma APP" — o aviso que a navegabilidade (`solo.ts`) produz para
 * cada máquina posicionada. Sem mapa de solo (a cena ainda não montou o campo)
 * não há aviso: a lista não inventa distância.
 */
function AvisoNavegabilidade({ maquina }: { maquina: MaquinaRemota }) {
  const d = distanciaAteNaoVaiM(maquina.x, maquina.z, ALCANCE_AVISO_M);
  if (!d || d.motivo === "nenhum" || d.distanciaM > ALCANCE_AVISO_M) return null;
  const dentro = d.distanciaM < 1;
  return (
    <p
      className={`mt-1 flex items-start gap-1 text-[10px] ${
        dentro ? "text-risco-critico" : "text-risco-alto"
      }`}
    >
      <TriangleAlert className="mt-px size-3 shrink-0" aria-hidden />
      {dentro
        ? `Dentro de zona não-vai: ${ROTULO_MOTIVO[d.motivo]}.`
        : `A ${d.distanciaM.toFixed(0)} m de zona não-vai (${ROTULO_MOTIVO[d.motivo]}).`}
    </p>
  );
}

/**
 * A frota em texto, ao lado da cena.
 *
 * Existe por causa da regra de honestidade de dado: a cena mostra só o que tem
 * posição medida, e alguém precisa dizer, com todas as letras, o que ficou de
 * fora e por quê. Um equipamento que sumiu do campo 3D não é um equipamento que
 * deixou de existir — é um equipamento cuja posição o sistema não conhece.
 */

/** Mesmas cores das balizas da cena — a lista e o campo têm que combinar. */
function Selo({ maquina }: { maquina: MaquinaRemota }) {
  if (!maquina.online) {
    return <span className="selo selo-degradado">sem contato</span>;
  }
  return maquina.simulado ? (
    <span className="selo selo-simulado">simulado</span>
  ) : (
    <span className="selo selo-baixo">real</span>
  );
}

export function ListaFrota({
  comPosicao,
  semPosicao,
  seguindo,
  aoSeguir,
}: {
  comPosicao: MaquinaRemota[];
  semPosicao: EquipamentoSemPosicao[];
  seguindo: string | null;
  aoSeguir: (equipamentoId: string | null) => void;
}) {
  // O mapa de solo nasce junto com o campo 3D, depois desta lista. Quando a
  // grade troca (e o campo é reconstruído), a lista redesenha para os avisos
  // de navegabilidade aparecerem sem esperar o próximo pacote.
  const [, setVersaoSolo] = useState(0);
  useEffect(() => aoTrocarGrade(() => setVersaoSolo((v) => v + 1)), []);

  return (
    <div className="space-y-3">
      <section className="space-y-1.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          No campo · {comPosicao.length}
        </h3>
        {comPosicao.length === 0 ? (
          <p className="rounded-md border border-linha bg-superficie-alta px-3 py-2 text-xs text-muted-foreground">
            Nenhum equipamento desta unidade tem posição medida. Nada é desenhado no campo — o gêmeo
            não inventa coordenada.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {comPosicao.map((m) => (
              <li
                key={m.equipamentoId}
                className={`rounded-md border px-2.5 py-2 ${
                  seguindo === m.equipamentoId
                    ? "border-primary bg-primary/10"
                    : "border-linha bg-superficie-alta"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to="/equipamentos/$id"
                      params={{ id: m.equipamentoId }}
                      className="block truncate text-sm font-medium text-foreground underline-offset-4 hover:text-primary hover:underline"
                      title="Abrir a ficha do equipamento"
                    >
                      {m.nome}
                    </Link>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {m.tipo} · {m.deviceId}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <Selo maquina={m} />
                    <button
                      type="button"
                      onClick={() =>
                        aoSeguir(seguindo === m.equipamentoId ? null : m.equipamentoId)
                      }
                      className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
                      title="Travar a câmera nesta máquina"
                    >
                      <Crosshair className="size-3" aria-hidden />
                      {seguindo === m.equipamentoId ? "soltar" : "seguir"}
                    </button>
                  </div>
                </div>

                <dl className="mt-1.5 grid grid-cols-3 gap-1.5 text-[11px]">
                  <div>
                    <dt className="text-muted-foreground">Velocidade</dt>
                    <dd className="numero text-foreground">{m.velocidadeKmh.toFixed(1)} km/h</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Campo (x, z)</dt>
                    <dd className="numero text-foreground">
                      {m.x.toFixed(0)}, {m.z.toFixed(0)} m
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Medido</dt>
                    <dd className="text-foreground">{tempoRelativo(m.medidoEm)}</dd>
                  </div>
                </dl>

                <p className="mt-1 flex items-center gap-1 truncate text-[10px] text-muted-foreground">
                  <MapPin className="size-3 shrink-0" aria-hidden />
                  <span className="numero">
                    {m.lat.toFixed(5)}, {m.lon.toFixed(5)}
                  </span>
                </p>

                {m.foraDoCampo && (
                  <p className="mt-1 flex items-start gap-1 text-[10px] text-risco-alto">
                    <TriangleAlert className="mt-px size-3 shrink-0" aria-hidden />
                    Coordenada fora dos {Math.round(LADO)} m do campo modelado: desenhada na borda,
                    não no ponto real.
                  </p>
                )}
                {!m.foraDoCampo && <AvisoNavegabilidade maquina={m} />}
              </li>
            ))}
          </ul>
        )}
      </section>

      {semPosicao.length > 0 && (
        <section className="space-y-1.5">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            <EyeOff className="size-3.5" aria-hidden />
            Sem posição · {semPosicao.length}
          </h3>
          <ul className="space-y-1.5">
            {semPosicao.map((e) => (
              <li
                key={e.equipamentoId}
                className="rounded-md border border-dashed border-linha px-2.5 py-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to="/equipamentos/$id"
                      params={{ id: e.equipamentoId }}
                      className="block truncate text-sm font-medium text-muted-foreground underline-offset-4 hover:text-primary hover:underline"
                      title="Abrir a ficha do equipamento"
                    >
                      {e.nome}
                    </Link>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {e.tipo}
                      {e.deviceId ? ` · ${e.deviceId}` : " · sem rastreador ligado"}
                    </p>
                  </div>
                  <span className="selo selo-neutro shrink-0">sem posição</span>
                </div>
                <p className="mt-1 text-[10px] text-muted-foreground">{e.detalhe}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
