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

      {/* O caminho de volta: sem isto, sair de uma unidade exigia sair da sessão. */}
      <button
        onClick={() => {
          motor?.trocarFazenda("");
          void navigate({ to: "/painel" });
        }}
        className={`mt-6 flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors hover:bg-superficie-alta ${
          !estado.sessao?.fazendaId ? "border-primary bg-primary/5" : "border-linha bg-superficie"
        }`}
      >
        <span>
          <span className="block text-sm font-medium">Todos os clientes · sem unidade</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            Visão consolidada da carteira: todas as fazendas e máquinas que o seu perfil enxerga.
          </span>
        </span>
        {!estado.sessao?.fazendaId && (
          <span className="selo selo-neutro shrink-0">selecionado</span>
        )}
      </button>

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
                      className={`rounded-lg border p-3 text-left transition-colors enabled:hover:bg-superficie-alta disabled:opacity-40 ${
                        f.id === estado.sessao?.fazendaId
                          ? "border-primary bg-primary/5"
                          : "border-linha bg-superficie"
                      }`}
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
