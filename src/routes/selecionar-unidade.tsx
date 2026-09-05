import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Building2, MapPin } from "lucide-react";
import { useCatalogo, useEscopo, useEstado, useMotor } from "@/app/estado";

export const Route = createFileRoute("/selecionar-unidade")({
  head: () => ({
    meta: [
      { title: "Selecionar unidade · Agro Risco" },
      {
        name: "description",
        content:
          "Escolha o cliente segurado e a fazenda que deseja monitorar sem perder o contexto operacional.",
      },
      { property: "og:title", content: "Selecionar unidade · Agro Risco" },
      {
        property: "og:description",
        content: "Troca de tenant, cliente e fazenda na plataforma de risco agrícola.",
      },
    ],
  }),
  component: Selecionar,
});

function Selecionar() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  const navigate = useNavigate();
  // `?? todas` não cobria o caso real: o superadmin chega com lista VAZIA, não
  // indefinida, e toda unidade aparecia travada com "sem permissão".
  const { permitidas } = useEscopo();

  return (
    <div className="mx-auto max-w-5xl p-6" id="conteudo">
      <h1 className="text-xl font-semibold">Selecione o cliente e a unidade</h1>
      <p className="mt-1 text-xs text-muted-foreground">
        A segregação por cliente e fazenda define quais equipamentos, alertas e trilhas de auditoria
        ficam visíveis para o seu perfil.
      </p>

      <div className="mt-6 space-y-6">
        {catalogo.CLIENTES.map((c) => {
          const fazendas = catalogo.FAZENDAS.filter((f) => f.clienteId === c.id);
          return (
            <section key={c.id} className="painel">
              <header className="painel-cabecalho">
                <div className="flex items-center gap-2">
                  <Building2 className="size-4 text-primary" aria-hidden />
                  <h2 className="text-sm font-semibold">{c.nome}</h2>
                  <span className="selo selo-neutro numero">{c.apolice}</span>
                </div>
                <span className="text-xs text-muted-foreground">{c.segmento}</span>
              </header>
              <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                {fazendas.map((f) => {
                  const liberada = permitidas.includes(f.id);
                  const equipamentos = catalogo.EQUIPAMENTOS.filter(
                    (e) => e.fazendaId === f.id,
                  ).length;
                  return (
                    <button
                      key={f.id}
                      disabled={!liberada}
                      onClick={() => {
                        motor?.trocarFazenda(f.id);
                        void navigate({ to: "/painel" });
                      }}
                      className="rounded-lg border border-linha bg-superficie p-3 text-left transition-colors enabled:hover:bg-superficie-alta disabled:opacity-40"
                    >
                      <p className="text-sm font-medium">{f.nome}</p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="size-3" aria-hidden /> {f.municipio}/{f.uf} · {f.areaHa}{" "}
                        ha
                      </p>
                      <p className="numero mt-2 text-xs text-muted-foreground">
                        {equipamentos} equipamentos monitorados
                      </p>
                      {!liberada && (
                        <p className="mt-1 text-[11px] text-risco-alto">
                          Sem permissão para este perfil
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <p className="mt-6 text-xs text-muted-foreground">
        <Link to="/painel" className="text-primary underline-offset-4 hover:underline">
          Voltar ao painel
        </Link>
      </p>
    </div>
  );
}
