import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlertTriangle, Check, Circle, Database, Loader2, RefreshCw } from "lucide-react";
import { useCatalogo, useEstado, useMotor } from "@/app/estado";
import { diagnosticoBanco } from "@/dominio/catalogo.functions";
import { Painel, Botao } from "./comuns";

type Diagnostico = Awaited<ReturnType<typeof diagnosticoBanco>>;

/**
 * O que aparece no lugar de um dashboard vazio.
 *
 * Um portal recém-instalado não tem frota, nem telemetria, nem alertas — e um
 * painel de zeros não diz se está quebrado ou só vazio. Esta tela responde
 * exatamente isso: qual passo já está feito, qual falta, e o link para fazê-lo.
 */
export function EstadoInicial() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  const [diag, setDiag] = useState<Diagnostico | null>(null);
  const [verificando, setVerificando] = useState(false);

  const real = estado.sessao?.real ?? false;

  useEffect(() => {
    if (!real) return;
    let vivo = true;
    setVerificando(true);
    diagnosticoBanco()
      .then((d) => {
        if (vivo) setDiag(d);
      })
      .catch(() => {
        /* sem service role ou sem schema: os passos abaixo já explicam */
      })
      .finally(() => {
        if (vivo) setVerificando(false);
      });
    return () => {
      vivo = false;
    };
  }, [real]);

  const faltando = diag?.tabelas.filter((t) => !t.ok) ?? [];
  const schemaOk = diag ? diag.completo : null;

  const passos = [
    {
      feito: schemaOk === true,
      titulo: "Aplicar o schema no Supabase",
      // Três estados, não dois: verificado e completo, verificado e faltando, e
      // não verificado. Tratar o terceiro como o primeiro afirmava que o banco
      // estava pronto justamente quando ninguém tinha olhado.
      descricao:
        schemaOk === true
          ? "Todas as tabelas esperadas existem no projeto conectado."
          : schemaOk === false
            ? `Faltam ${faltando.length} tabela(s): ${faltando.map((t) => t.tabela).join(", ")}. Cole supabase/consolidado/schema-completo.sql no SQL Editor do projeto.`
            : verificando
              ? "Verificando o schema do projeto conectado…"
              : "Não verificado: entre com o superadmin real para que a plataforma confira tabela a tabela. Se o banco estiver zerado, cole supabase/consolidado/schema-completo.sql no SQL Editor.",
      link: null,
    },
    {
      feito: catalogo.CLIENTES.length > 0 && catalogo.FAZENDAS.length > 0,
      titulo: "Cadastrar cliente e fazenda",
      descricao: `${catalogo.CLIENTES.length} cliente(s) e ${catalogo.FAZENDAS.length} fazenda(s) cadastrados. A fazenda define a sede (lat/lon) e recebe as geofences de água.`,
      link: { para: "/fazendas", rotulo: "Abrir Fazendas" },
    },
    {
      feito: catalogo.EQUIPAMENTOS.length > 0,
      titulo: "Cadastrar equipamentos",
      descricao: `${catalogo.EQUIPAMENTOS.length} equipamento(s) na frota. Cada trator segurado que receberá um rastreador.`,
      link: { para: "/fazendas", rotulo: "Abrir Fazendas" },
    },
    {
      feito: catalogo.GEOFENCES.length > 0,
      titulo: "Mapear corpos d'água (geofences)",
      descricao:
        catalogo.GEOFENCES.length > 0
          ? `${catalogo.GEOFENCES.length} área(s) mapeada(s).`
          : "Sem geofence, a distância de água não entra no score e toda avaliação sai degradada. Em /fazendas há busca automática via Overpass.",
      link: { para: "/fazendas", rotulo: "Buscar corpos d'água" },
    },
    {
      feito: catalogo.DISPOSITIVOS.length > 0,
      titulo: "Provisionar o rastreador",
      descricao: `${catalogo.DISPOSITIVOS.length} dispositivo(s) provisionado(s). Gera o token que o firmware usa para enviar telemetria.`,
      link: { para: "/provisionamento", rotulo: "Provisionar" },
    },
    {
      feito: estado.estados.length > 0,
      titulo: "Receber o primeiro pacote",
      descricao:
        "Ligue a placa em campo, ou dirija o trator no simulador 3D com o envio ativado — o painel liga sozinho quando o pacote chega.",
      link: { para: "/campo-3d", rotulo: "Abrir simulador" },
    },
  ];

  return (
    <div className="space-y-4">
      {estado.erroCarga && (
        <div className="flex items-start gap-2 rounded-lg border border-risco-critico/40 bg-risco-critico-fraco p-3">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-risco-critico" aria-hidden />
          <div>
            <p className="text-sm font-medium text-risco-critico">Falha ao carregar o banco</p>
            <p className="mt-0.5 text-xs text-risco-critico/90">{estado.erroCarga}</p>
          </div>
        </div>
      )}

      {!real && (
        <div className="rounded-lg border border-risco-moderado/40 bg-risco-moderado-fraco p-3 text-xs text-risco-moderado">
          <strong>Sessão de acesso local.</strong> A interface está aberta, mas nenhum dado do banco
          é carregado e nenhuma ação de administração funciona. Entre com o superadmin real na tela
          de login para operar o portal.
        </div>
      )}

      <Painel
        titulo={
          <span className="flex items-center gap-1.5">
            <Database className="size-4 text-primary" aria-hidden /> Colocar o portal em operação
          </span>
        }
        acoes={
          <Botao
            tamanho="sm"
            onClick={() => void motor?.carregarTudo()}
            disabled={estado.carregando}
          >
            {estado.carregando ? (
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden />
            )}
            Atualizar
          </Botao>
        }
      >
        <p className="mb-3 text-xs text-muted-foreground">
          O portal opera apenas com dados reais — não há frota de demonstração. Estes são os passos
          que faltam para a primeira máquina aparecer no painel.
        </p>
        <ol className="space-y-2">
          {passos.map((p, i) => (
            <li
              key={i}
              className="flex items-start gap-2.5 rounded-md border border-linha bg-superficie p-2.5"
            >
              {p.feito ? (
                <Check className="mt-0.5 size-4 shrink-0 text-risco-baixo" aria-hidden />
              ) : (
                <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <div className="min-w-0 flex-1">
                <p
                  className={`text-sm font-medium ${p.feito ? "text-muted-foreground line-through" : ""}`}
                >
                  {i + 1}. {p.titulo}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {p.descricao}
                </p>
              </div>
              {!p.feito && p.link && (
                <Link to={p.link.para} className="selo selo-neutro shrink-0">
                  {p.link.rotulo}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </Painel>

      <Painel titulo="Chaves e integrações">
        <p className="text-xs text-muted-foreground">
          As APIs abertas (clima, mapa, rotas, corpos d&apos;água) funcionam sem chave. Para os
          resumos e respostas com IA generativa, cole a chave da OpenAI ou da Anthropic em{" "}
          <Link to="/configuracoes" className="text-primary underline-offset-4 hover:underline">
            /configuracoes
          </Link>{" "}
          e clique em Testar. Sem chave, o sistema continua funcionando com a lógica determinística
          — nunca quebra, apenas deixa de gerar texto livre.
        </p>
      </Painel>
    </div>
  );
}
