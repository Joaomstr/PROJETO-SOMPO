import { ehAdministrador, veTudo } from "@/dominio/escopo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FileArchive,
  UserPlus,
  Wrench,
  Building2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Tractor,
  X,
} from "lucide-react";
import { useCatalogo, useEscopo, useEstado, useMotor } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Vazio } from "@/componentes/comuns";
import { obterRegiao } from "@/dominio/ambiente.functions";
import {
  excluirCliente,
  excluirEquipamento,
  excluirFazenda,
  salvarCliente,
  salvarEquipamento,
  salvarFazenda,
  baixarCarZip,
  listarTecnicos,
  definirTecnicoNaFazenda,
  criarTecnico,
} from "@/dominio/catalogo.functions";
import { gerarFrotaDemo, removerFrotaDemo } from "@/dominio/frota-demo.functions";
import type { CenarioUnidade, Cliente, Condutor, Equipamento, Fazenda } from "@/dominio/tipos";
import type { ImovelCar } from "@/dominio/campo3d/car";

export const Route = createFileRoute("/fazendas")({
  head: () => ({
    meta: [
      { title: "Clientes, fazendas e frota · Agro Risco" },
      {
        name: "description",
        content:
          "Cadastro da operação real: clientes segurados, unidades monitoradas, frota e rastreadores.",
      },
      { property: "og:title", content: "Clientes, fazendas e frota · Agro Risco" },
      {
        property: "og:description",
        content: "Gestão do catálogo real da plataforma Agro Risco.",
      },
    ],
  }),
  component: Fazendas,
});

/**
 * Gera e grava o terreno 3D real de uma unidade a partir do imóvel lido do
 * CAR: elevação pública no centro do imóvel, com o lado que o polígono pede,
 * quantizada e salva como a grade ativa da fazenda.
 *
 * É o MESMO caminho do cadastro e do botão "Regerar terreno 3D" do cartão da
 * unidade. Um caminho só de propósito: quando o teto de lado ou a fonte de
 * elevação melhoram, o cadastro novo e a unidade antiga melhoram juntos.
 */
async function gerarTerrenoReal(dados: {
  lat: number;
  lon: number;
  ladoM: number;
  origem: string;
  fazendaId: string;
  arquivoNome: string;
  crs: string;
  ladoEstimado: boolean;
  aoEtapa: (etapa: string | null) => void;
}): Promise<{ ladoM: number; desnivelM: number }> {
  const { lat, lon, ladoM, origem, fazendaId, arquivoNome, crs, ladoEstimado, aoEtapa } = dados;
  aoEtapa("Gerando o terreno 3D real da unidade…");
  const { buscarElevacaoReal } = await import("@/dominio/campo3d/elevacao.functions");
  const elevacao = await buscarElevacaoReal({ data: { lat, lon, ladoM, origem, fazendaId } });
  if (elevacao.degradado) throw new Error(elevacao.detalhe ?? "fonte de elevação indisponível");
  aoEtapa("Gravando o terreno para a unidade…");
  const { salvarGradeTerreno } = await import("@/dominio/campo3d/terreno.functions");
  const { PASSO_QUANTIZACAO_M } = await import("@/dominio/campo3d/mde");
  const grava = await salvarGradeTerreno({
    data: {
      fazendaId,
      rotulo: elevacao.rotulo,
      ladoM: elevacao.ladoM,
      res: elevacao.res,
      passoQuantizacaoM: PASSO_QUANTIZACAO_M,
      cotaMediaM: elevacao.cotaMediaM,
      amplitudeM: elevacao.desnivelM,
      alturasB64: elevacao.alturasB64,
      arquivoNome,
      arquivoBytes: 0,
      crs,
      ladoEstimado,
    },
  });
  if (grava.degradado) throw new Error(grava.detalhe ?? "o banco não gravou a grade");
  return { ladoM: elevacao.ladoM, desnivelM: elevacao.desnivelM };
}

/**
 * Grava as áreas do CAR (perímetro, APP, Reserva Legal) como geofences da
 * unidade — é o que liga os alertas de posição: fora do perímetro e dentro de
 * área protegida. Só o anel externo de cada polígono; furo interno é detalhe
 * que não muda a pergunta "a máquina está dentro ou fora?".
 */
async function salvarAreasDoImovel(fazendaId: string, imovel: ImovelCar) {
  const { salvarAreasDoCar } = await import("@/dominio/mapa.functions");
  const externos = (poligonos: ImovelCar["contorno"]) =>
    poligonos.map((p) => p[0] ?? []).filter((anel) => anel.length >= 3);
  return salvarAreasDoCar({
    data: {
      fazendaId,
      perimetro: externos(imovel.contorno),
      app: externos(imovel.app),
      reservaLegal: externos(imovel.reservaLegal),
    },
  });
}

/** O caminho do CAR: centro e lado vêm do polígono do imóvel. */
function gerarTerrenoDoCar(dados: {
  imovel: ImovelCar;
  fazendaId: string;
  arquivoNome: string;
  aoEtapa: (etapa: string | null) => void;
}) {
  const { imovel } = dados;
  return gerarTerrenoReal({
    lat: imovel.centro.lat,
    lon: imovel.centro.lon,
    ladoM: imovel.ladoM,
    origem: imovel.codigo ? `CAR ${imovel.codigo.slice(0, 18)}…` : "CAR",
    fazendaId: dados.fazendaId,
    arquivoNome: dados.arquivoNome,
    crs: "SIRGAS 2000 (EPSG:4674)",
    ladoEstimado: false,
    aoEtapa: dados.aoEtapa,
  });
}

/**
 * O caminho SEM CAR: um bairro, um pátio, um teste na cidade. O centro é a
 * sede cadastrada e o lado sai da área. Relevo e foto de satélite cobrem
 * qualquer ponto do país — só não existem divisa, APP nem reserva legal.
 */
async function gerarTerrenoPorCoordenadas(dados: {
  fazenda: Pick<Fazenda, "id" | "lat" | "lon" | "areaHa">;
  aoEtapa: (etapa: string | null) => void;
}) {
  const { ladoDaArea } = await import("@/dominio/campo3d/terreno");
  return gerarTerrenoReal({
    lat: dados.fazenda.lat,
    lon: dados.fazenda.lon,
    ladoM: ladoDaArea(dados.fazenda.areaHa),
    origem: "coordenadas da sede",
    fazendaId: dados.fazenda.id,
    arquivoNome: "",
    crs: "WGS 84 (EPSG:4326)",
    ladoEstimado: true,
    aoEtapa: dados.aoEtapa,
  });
}

/* ------------------------------------------------------------------ */
/* Formulários                                                         */
/* ------------------------------------------------------------------ */

const campo = "h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs";

/** Valor segurado por extenso na lista da frota. */
const REAIS_FROTA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const rotulo = "block text-[11px] text-muted-foreground";

/** Sem acento e sem caixa: "São Paulo", "sao paulo" e "SAO PAULO" são a mesma busca. */
function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Nome por extenso no filtro de estado — a sigla sozinha não diz nada a quem não é do lugar. */
const NOME_UF: Record<string, string> = {
  AC: "Acre",
  AL: "Alagoas",
  AP: "Amapá",
  AM: "Amazonas",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MT: "Mato Grosso",
  MS: "Mato Grosso do Sul",
  MG: "Minas Gerais",
  PA: "Pará",
  PB: "Paraíba",
  PR: "Paraná",
  PE: "Pernambuco",
  PI: "Piauí",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul",
  RO: "Rondônia",
  RR: "Roraima",
  SC: "Santa Catarina",
  SP: "São Paulo",
  SE: "Sergipe",
  TO: "Tocantins",
};
/** Consulta Pública do SICAR: onde o produtor pesquisa o imóvel e baixa o shapefile (ZIP) do CAR. */
const SICAR_CONSULTA_URL = "https://consultapublica.car.gov.br/publico/imoveis/index";
function FormCliente({ inicial, aoFechar }: { inicial?: Cliente; aoFechar: () => void }) {
  const motor = useMotor();
  const [tipo, setTipo] = useState<"pf" | "pj">(inicial?.tipo ?? "pj");
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [sobrenome, setSobrenome] = useState(inicial?.sobrenome ?? "");
  const [telefone, setTelefone] = useState(inicial?.telefone ?? "");
  const [email, setEmail] = useState(inicial?.email ?? "");
  const [cpf, setCpf] = useState(inicial?.cpf ?? "");
  const [cnpj, setCnpj] = useState(inicial?.cnpj ?? "");
  const [apolice, setApolice] = useState(inicial?.apolice ?? "");
  const [segmento, setSegmento] = useState(inicial?.segmento ?? "");
  const [criarUsuario, setCriarUsuario] = useState(false);
  const [credencial, setCredencial] = useState<{ email: string; senha: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      const r = await salvarCliente({
        data: {
          ...(inicial ? { id: inicial.id } : {}),
          nome,
          apolice,
          segmento,
          tipo,
          sobrenome,
          telefone,
          email,
          cpf,
          cnpj,
          criarUsuario: criarUsuario && !inicial?.usuarioAcesso,
        },
      });
      await motor?.carregarTudo();
      // A senha aparece UMA vez — igual ao token de dispositivo. Enquanto o
      // operador não a copiar, o formulário fica aberto de propósito.
      if (r.usuario) {
        setCredencial(r.usuario);
        return;
      }
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar cliente.");
    } finally {
      setSalvando(false);
    }
  };

  if (credencial) {
    return (
      <div className="space-y-2 rounded-md border border-linha bg-superficie p-3">
        <p className="text-xs font-semibold">Usuário de acesso do cliente criado</p>
        <p className="text-[11px] text-muted-foreground">
          Anote agora — a senha não é guardada e não aparece de novo. O usuário enxerga somente as
          fazendas deste cliente.
        </p>
        <p className="numero rounded-md border border-linha bg-painel px-2 py-1.5 text-xs">
          {credencial.email} · senha: {credencial.senha}
        </p>
        <Botao tamanho="sm" variante="primario" onClick={aoFechar}>
          Anotei, fechar
        </Botao>
      </div>
    );
  }

  return (
    <div className="space-y-2 rounded-md border border-linha bg-superficie p-3">
      <div
        className="flex gap-1 rounded-md border border-linha bg-painel p-0.5 text-xs"
        role="radiogroup"
      >
        {(
          [
            ["pj", "Pessoa jurídica"],
            ["pf", "Pessoa física"],
          ] as const
        ).map(([id, rot]) => (
          <button
            key={id}
            role="radio"
            aria-checked={tipo === id}
            onClick={() => setTipo(id)}
            className={`flex-1 rounded px-2 py-1 ${tipo === id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-superficie-alta"}`}
          >
            {rot}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <label className={`${rotulo} ${tipo === "pj" ? "col-span-2 md:col-span-1" : ""}`}>
          {tipo === "pf" ? "Nome" : "Razão social"}
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={campo}
            autoFocus
          />
        </label>
        {tipo === "pf" && (
          <label className={rotulo}>
            Sobrenome
            <input
              value={sobrenome}
              onChange={(e) => setSobrenome(e.target.value)}
              className={campo}
            />
          </label>
        )}
        {tipo === "pf" ? (
          <label className={rotulo}>
            CPF
            <input
              value={cpf}
              onChange={(e) => setCpf(e.target.value)}
              className={`numero ${campo}`}
              placeholder="000.000.000-00"
            />
          </label>
        ) : (
          <label className={rotulo}>
            CNPJ
            <input
              value={cnpj}
              onChange={(e) => setCnpj(e.target.value)}
              className={`numero ${campo}`}
              placeholder="00.000.000/0000-00"
            />
          </label>
        )}
        <label className={rotulo}>
          Telefone
          <input
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            className={`numero ${campo}`}
            placeholder="(11) 90000-0000"
          />
        </label>
        <label className={rotulo}>
          E-mail
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={campo}
            placeholder="contato@cliente.com.br"
          />
        </label>
        <label className={rotulo}>
          Apólice
          <input
            value={apolice}
            onChange={(e) => setApolice(e.target.value)}
            className={`numero ${campo}`}
            placeholder="SOM-2026-000000"
          />
        </label>
        <label className={rotulo}>
          Segmento
          <input
            value={segmento}
            onChange={(e) => setSegmento(e.target.value)}
            className={campo}
            placeholder="Cana-de-açúcar"
          />
        </label>
      </div>

      {!inicial?.usuarioAcesso && (
        <label className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <input
            type="checkbox"
            checked={criarUsuario}
            onChange={(e) => setCriarUsuario(e.target.checked)}
          />
          Criar usuário de acesso para o cliente (senha gerada, mostrada uma única vez; ele enxerga
          só as fazendas dele)
        </label>
      )}
      {inicial?.usuarioAcesso && (
        <p className="text-[11px] text-muted-foreground">
          Este cliente já tem usuário de acesso vinculado.
        </p>
      )}

      {erro && <p className="text-[11px] text-risco-critico">{erro}</p>}
      <div className="flex gap-2">
        <Botao
          tamanho="sm"
          variante="primario"
          onClick={() => void salvar()}
          disabled={salvando || !nome.trim() || (criarUsuario && !email.trim())}
        >
          {salvando ? "Salvando…" : "Salvar cliente"}
        </Botao>
        <Botao tamanho="sm" variante="fantasma" onClick={aoFechar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}

function FormFazenda({
  clienteId,
  inicial,
  aoFechar,
}: {
  clienteId: string;
  inicial?: Fazenda;
  aoFechar: () => void;
}) {
  const motor = useMotor();
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [municipio, setMunicipio] = useState(inicial?.municipio ?? "");
  const [uf, setUf] = useState(inicial?.uf ?? "");
  const [lat, setLat] = useState(String(inicial?.lat ?? ""));
  const [lon, setLon] = useState(String(inicial?.lon ?? ""));
  const [areaHa, setAreaHa] = useState(String(inicial?.areaHa ?? ""));
  const [cenario, setCenario] = useState<CenarioUnidade>(inicial?.cenario ?? "rural");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  /**
   * A fazenda pode NASCER do ZIP do CAR: o operador sobe o arquivo da
   * consulta pública e o contorno preenche município, UF, sede e área — e,
   * ao salvar, o terreno 3D real (relevo do recorte) já é gerado e gravado
   * para a unidade. Nenhum campo fica na mão do operador além do nome.
   */
  const carRef = useRef<HTMLInputElement>(null);
  const [imovelCar, setImovelCar] = useState<ImovelCar | null>(null);
  const [carArquivo, setCarArquivo] = useState("");
  const [carB64, setCarB64] = useState("");
  const [carInfo, setCarInfo] = useState<string | null>(null);
  const [etapa, setEtapa] = useState<string | null>(null);

  const aoEscolherCar = async (evento: React.ChangeEvent<HTMLInputElement>) => {
    const arquivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!arquivo) return;
    setErro(null);
    setEtapa("Lendo o ZIP do CAR…");
    try {
      const { lerCar, siglaUf } = await import("@/dominio/campo3d/car");
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      const { imovel } = await lerCar(bytes);
      setImovelCar(imovel);
      setCarArquivo(arquivo.name);
      // O ZIP fica arquivado com a fazenda — é o documento de origem do gêmeo.
      let b64 = "";
      for (let i = 0; i < bytes.length; i += 0x8000) {
        b64 += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      setCarB64(btoa(b64));
      if (imovel.municipio) setMunicipio(imovel.municipio);
      const sigla = siglaUf(imovel.uf);
      if (sigla) setUf(sigla);
      setLat(imovel.centro.lat.toFixed(6));
      setLon(imovel.centro.lon.toFixed(6));
      setAreaHa(imovel.areaHa.toFixed(2));
      // ZIP do CAR é documento de imóvel RURAL. Quem chegou por aqui não está
      // cadastrando quarteirão, e deixar "urbano" marcado mandaria a Overpass
      // procurar prédio no meio da lavoura.
      setCenario("rural");
      if (!nome.trim() && imovel.municipio) setNome(`Fazenda ${imovel.municipio}`);
      setCarInfo(
        `Imóvel ${imovel.codigo ?? "(sem código)"} · ${imovel.areaHa.toFixed(2)} ha medidos · ` +
          `campo de ${Math.round(imovel.ladoM)} m — o 3D será gerado ao salvar.`,
      );
    } catch (e) {
      setImovelCar(null);
      setErro(e instanceof Error ? e.message : "Não foi possível ler o ZIP do CAR.");
    } finally {
      setEtapa(null);
    }
  };

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      const r = await salvarFazenda({
        data: {
          ...(inicial ? { id: inicial.id } : {}),
          clienteId,
          nome,
          municipio,
          uf,
          lat: Number(lat),
          lon: Number(lon),
          areaHa: Number(areaHa) || 0,
          cenario,
          ...(carB64 ? { carZipB64: carB64, carArquivoNome: carArquivo } : {}),
        },
      });

      // Veio do CAR: o terreno 3D real da unidade nasce junto com ela.
      // Falha aqui NÃO desfaz o cadastro — o relevo pode ser gerado depois
      // pelo mesmo ZIP na tela do simulador.
      if (imovelCar && r.id) {
        try {
          await gerarTerrenoDoCar({
            imovel: imovelCar,
            fazendaId: r.id,
            arquivoNome: carArquivo,
            aoEtapa: setEtapa,
          });
          setEtapa("Gravando as áreas do CAR para os alertas de posição…");
          await salvarAreasDoImovel(r.id, imovelCar);
        } catch (e) {
          setErro(
            "A unidade foi salva, mas o terreno 3D não: " +
              (e instanceof Error ? e.message : "falha desconhecida") +
              " — dá para gerar depois subindo o mesmo ZIP no Simulador 3D.",
          );
          setEtapa(null);
          setSalvando(false);
          await motor?.carregarTudo();
          return;
        }
      }

      await motor?.carregarTudo();
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar fazenda.");
    } finally {
      setEtapa(null);
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-2 rounded-md border border-linha bg-superficie p-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={carRef}
          type="file"
          accept=".zip,application/zip"
          onChange={(e) => void aoEscolherCar(e)}
          className="hidden"
          aria-label="ZIP do CAR da unidade"
        />
        <Botao
          tamanho="sm"
          variante="primario"
          disabled={etapa != null || salvando}
          onClick={() => carRef.current?.click()}
          titulo="ZIP baixado de consultapublica.car.gov.br — preenche o cadastro e gera o 3D"
        >
          <FileArchive className="size-3.5" aria-hidden />
          {imovelCar ? "Trocar o ZIP do CAR" : "Preencher pelo ZIP do CAR"}
        </Botao>
        {/* Onde o ZIP é obtido: a consulta pública do SICAR. Abre em outra aba
            para o cadastro meio preenchido não se perder. */}
        <a
          href={SICAR_CONSULTA_URL}
          target="_blank"
          rel="noopener noreferrer"
          title="Abre a Consulta Pública do CAR em outra aba: pesquise o imóvel e baixe o shapefile (ZIP) para subir aqui"
          className="inline-flex h-7 items-center gap-1.5 rounded-md border border-linha bg-superficie-alta px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-accent"
        >
          <ExternalLink className="size-3.5" aria-hidden />
          Baixar o ZIP no SICAR
        </a>
        <span className="text-[11px] text-muted-foreground">
          {etapa ?? "O CAR preenche município, sede e área — só o nome fica com você."}
        </span>
      </div>
      {carInfo && (
        <p className="numero rounded-md border border-linha bg-painel px-2 py-1 text-[11px] text-muted-foreground">
          {carInfo}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <label className={`${rotulo} col-span-2 md:col-span-1`}>
          Nome da unidade
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={campo}
            autoFocus
          />
        </label>
        <label className={rotulo}>
          Município
          <input
            value={municipio}
            onChange={(e) => setMunicipio(e.target.value)}
            className={campo}
          />
        </label>
        <label className={rotulo}>
          UF
          <input
            value={uf}
            onChange={(e) => setUf(e.target.value.toUpperCase().slice(0, 2))}
            className={campo}
            maxLength={2}
          />
        </label>
        <label className={rotulo}>
          Latitude da sede
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            className={`numero ${campo}`}
            placeholder="-21.1767"
          />
        </label>
        <label className={rotulo}>
          Longitude da sede
          <input
            value={lon}
            onChange={(e) => setLon(e.target.value)}
            className={`numero ${campo}`}
            placeholder="-47.8208"
          />
        </label>
        <label className={rotulo}>
          Área (ha)
          <input
            value={areaHa}
            onChange={(e) => setAreaHa(e.target.value)}
            className={`numero ${campo}`}
          />
        </label>
        <label className={rotulo}>
          Cenário do gêmeo 3D
          <select
            value={cenario}
            onChange={(e) => setCenario(e.target.value as CenarioUnidade)}
            className={campo}
          >
            <option value="rural">Rural — lavoura, pasto, mata</option>
            <option value="urbano">Urbano — rua, pátio, quarteirão</option>
          </select>
        </label>
      </div>
      <p className="text-[10px] text-muted-foreground">
        A coordenada da sede posiciona o pacote quando o rastreador não tem GPS, e é o centro da
        busca por corpos d&apos;água.
      </p>
      {cenario === "urbano" && (
        <p className="text-[10px] text-muted-foreground">
          Em <strong>urbano</strong>, o gêmeo 3D busca as edificações, as vias e as árvores reais
          desta coordenada no OpenStreetMap e monta o quarteirão — com a altura de cada prédio e o
          pavimento de cada rua. Só unidades marcadas assim fazem essa consulta: ela usa um serviço
          público compartilhado, e numa fazenda a resposta seria sempre vazia.
        </p>
      )}
      {erro && <p className="text-[11px] text-risco-critico">{erro}</p>}
      <div className="flex gap-2">
        <Botao
          tamanho="sm"
          variante="primario"
          onClick={() => void salvar()}
          disabled={salvando || etapa != null || !nome.trim() || !lat || !lon}
        >
          {etapa ?? (salvando ? "Salvando…" : imovelCar ? "Salvar e gerar o 3D" : "Salvar unidade")}
        </Botao>
        <Botao tamanho="sm" variante="fantasma" onClick={aoFechar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}

function FormEquipamento({
  fazendaId,
  inicial,
  aoFechar,
}: {
  fazendaId: string;
  inicial?: Equipamento;
  aoFechar: () => void;
}) {
  const motor = useMotor();
  const [nome, setNome] = useState(inicial?.nome ?? "");
  const [tipo, setTipo] = useState<Equipamento["tipo"]>(inicial?.tipo ?? "trator");
  const [modelo, setModelo] = useState(inicial?.modelo ?? "");
  const [ano, setAno] = useState(String(inicial?.ano || ""));
  const [condutores, setCondutores] = useState<Condutor[]>(
    inicial?.condutores?.length
      ? inicial.condutores
      : inicial?.condutor
        ? [{ nome: inicial.condutor, telefone: "" }]
        : [{ nome: "", telefone: "" }],
  );
  const [valor, setValor] = useState(String(inicial?.valorSeguradoBRL || ""));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async () => {
    setSalvando(true);
    setErro(null);
    try {
      await salvarEquipamento({
        data: {
          ...(inicial ? { id: inicial.id } : {}),
          fazendaId,
          nome,
          tipo,
          modelo,
          ano: Number(ano) || null,
          condutores: condutores.filter((c) => c.nome.trim()),
          valorSeguradoBRL: Number(valor) || 0,
        },
      });
      await motor?.carregarTudo();
      aoFechar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar equipamento.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-2 rounded-md border border-linha bg-superficie p-3">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        <label className={rotulo}>
          Identificação
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className={campo}
            placeholder="Trator 0001"
            autoFocus
          />
        </label>
        <label className={rotulo}>
          Tipo
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as Equipamento["tipo"])}
            className={campo}
          >
            <option value="trator">Trator</option>
            <option value="colheitadeira">Colheitadeira</option>
            <option value="pulverizador">Pulverizador</option>
            <option value="carreta">Carreta</option>
          </select>
        </label>
        <label className={rotulo}>
          Modelo
          <input
            value={modelo}
            onChange={(e) => setModelo(e.target.value)}
            className={campo}
            placeholder="Massey Ferguson 275"
          />
        </label>
        <label className={rotulo}>
          Ano
          <input
            value={ano}
            onChange={(e) => setAno(e.target.value)}
            className={`numero ${campo}`}
            placeholder="2004"
          />
        </label>
        <div className={`${rotulo} col-span-2 md:col-span-3`}>
          Condutores (nome e telefone)
          {condutores.map((c, i) => (
            <div key={i} className="mt-1 flex gap-2">
              <input
                value={c.nome}
                onChange={(e) =>
                  setCondutores((l) =>
                    l.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)),
                  )
                }
                className={campo}
                placeholder="Nome do condutor"
              />
              <input
                value={c.telefone}
                onChange={(e) =>
                  setCondutores((l) =>
                    l.map((x, j) => (j === i ? { ...x, telefone: e.target.value } : x)),
                  )
                }
                className={`numero ${campo}`}
                placeholder="(11) 90000-0000"
              />
              <button
                type="button"
                onClick={() => setCondutores((l) => l.filter((_, j) => j !== i))}
                className="shrink-0 text-muted-foreground hover:text-risco-critico"
                aria-label="Remover condutor"
                title="Remover condutor"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setCondutores((l) => [...l, { nome: "", telefone: "" }])}
            className="mt-1 text-[11px] text-primary underline underline-offset-2"
          >
            + adicionar condutor
          </button>
        </div>
        <label className={rotulo}>
          Valor segurado (R$)
          <input
            value={valor}
            onChange={(e) => setValor(e.target.value)}
            className={`numero ${campo}`}
            placeholder="180000"
          />
        </label>
      </div>
      {erro && <p className="text-[11px] text-risco-critico">{erro}</p>}
      <div className="flex gap-2">
        <Botao
          tamanho="sm"
          variante="primario"
          onClick={() => void salvar()}
          disabled={salvando || !nome.trim()}
        >
          {salvando ? "Salvando…" : "Salvar equipamento"}
        </Botao>
        <Botao tamanho="sm" variante="fantasma" onClick={aoFechar}>
          Cancelar
        </Botao>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Cartão da fazenda: frota                                            */
/* ------------------------------------------------------------------ */

function CartaoFazenda({ fazenda, podeEditar }: { fazenda: Fazenda; podeEditar: boolean }) {
  const catalogo = useCatalogo();
  const motor = useMotor();
  const [regiao, setRegiao] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [novoEquip, setNovoEquip] = useState(false);
  const [editEquip, setEditEquip] = useState<Equipamento | null>(null);
  /** Linha da frota expandida — uma por vez, para a lista não virar paredão. */
  const [equipAberto, setEquipAberto] = useState<string | null>(null);
  /**
   * O cartão nasce RECOLHIDO: só o nome, o município e a área. Com dezenas de
   * unidades por cliente, a lista aberta virava um paredão em que ninguém
   * achava nada. Abrir é um clique no nome; dentro, a frota é outro clique.
   */
  const [aberta, setAberta] = useState(false);

  const frota = catalogo.EQUIPAMENTOS.filter((e) => e.fazendaId === fazenda.id);
  // A frota também nasce recolhida, do tamanho que for: o cartão aberto mostra
  // o lugar e as ações; a lista de máquinas é o passo seguinte, a pedido.
  const [frotaAberta, setFrotaAberta] = useState(false);
  const mostrarFrota = frotaAberta;

  // O endereço por extenso (Nominatim) só é pedido quando o cartão abre: com o
  // cartão fechado ele não aparece, e cada pedido é uma ida a um serviço público.
  useEffect(() => {
    if (!aberta || regiao !== null) return;
    void obterRegiao({ data: { lat: fazenda.lat, lon: fazenda.lon } })
      .then((r) => setRegiao(r.regiao))
      .catch(() => setRegiao(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberta, fazenda.id, fazenda.lat, fazenda.lon]);

  const baixarZip = async () => {
    const r = await baixarCarZip({ data: { fazendaId: fazenda.id } });
    if (!r.b64) return;
    const bytes = Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = r.nome;
    a.click();
    URL.revokeObjectURL(url);
  };

  const [gerandoTerreno, setGerandoTerreno] = useState<string | null>(null);
  const [terrenoInfo, setTerrenoInfo] = useState<string | null>(null);

  /**
   * Regera a grade 3D pelo ZIP arquivado, sem subir arquivo de novo. Existe
   * porque a grade salva é uma fotografia do momento do cadastro: quando o
   * terreno melhora (o teto de lado subiu de 4 km para 12 km, por exemplo), a
   * unidade antiga continua com a grade antiga até alguém pedir a nova.
   */
  const regerarTerreno = async () => {
    setGerandoTerreno("Baixando o ZIP arquivado…");
    setErro(null);
    setTerrenoInfo(null);
    try {
      const r = await baixarCarZip({ data: { fazendaId: fazenda.id } });
      if (!r.b64) throw new Error("Esta unidade não tem ZIP do CAR arquivado.");
      const { lerCar } = await import("@/dominio/campo3d/car");
      const bytes = Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0));
      const { imovel } = await lerCar(bytes);
      const g = await gerarTerrenoDoCar({
        imovel,
        fazendaId: fazenda.id,
        arquivoNome: r.nome,
        aoEtapa: setGerandoTerreno,
      });
      setGerandoTerreno("Gravando as áreas do CAR para os alertas de posição…");
      const areas = await salvarAreasDoImovel(fazenda.id, imovel);
      setTerrenoInfo(
        `Terreno 3D regerado: ${Math.round(g.ladoM)} m de lado · desnível ${g.desnivelM.toFixed(1)} m. ` +
          `Áreas do CAR gravadas: ${areas.perimetros} perímetro(s), ${areas.apps} APP(s), ${areas.reservas} Reserva(s) Legal(is). ` +
          "O gêmeo digital, o simulador e os alertas de posição já usam tudo isso.",
      );
      await motor?.carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao regerar o terreno 3D.");
    } finally {
      setGerandoTerreno(null);
    }
  };

  /** Só as áreas do CAR, sem refazer o relevo: liga os alertas de posição numa unidade já cadastrada. */
  const mapearAreasDoCar = async () => {
    setGerandoTerreno("Lendo o ZIP do CAR…");
    setErro(null);
    setTerrenoInfo(null);
    try {
      const r = await baixarCarZip({ data: { fazendaId: fazenda.id } });
      if (!r.b64) throw new Error("Esta unidade não tem ZIP do CAR arquivado.");
      const { lerCar } = await import("@/dominio/campo3d/car");
      const bytes = Uint8Array.from(atob(r.b64), (c) => c.charCodeAt(0));
      const { imovel } = await lerCar(bytes);
      setGerandoTerreno("Gravando as áreas do CAR…");
      const areas = await salvarAreasDoImovel(fazenda.id, imovel);
      setTerrenoInfo(
        `Áreas do CAR gravadas: ${areas.perimetros} perímetro(s), ${areas.apps} APP(s), ${areas.reservas} Reserva(s) Legal(is). ` +
          "A partir do próximo pacote, máquina fora do perímetro ou dentro de área protegida gera alerta.",
      );
      await motor?.carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao mapear as áreas do CAR.");
    } finally {
      setGerandoTerreno(null);
    }
  };

  const gerarPelasCoordenadas = async () => {
    setGerandoTerreno("Buscando o relevo pelas coordenadas…");
    setErro(null);
    setTerrenoInfo(null);
    try {
      const g = await gerarTerrenoPorCoordenadas({ fazenda, aoEtapa: setGerandoTerreno });
      setTerrenoInfo(
        `Terreno 3D gerado pelas coordenadas: ${Math.round(g.ladoM)} m de lado · desnível ${g.desnivelM.toFixed(1)} m. ` +
          "Sem CAR não há divisa, APP nem reserva legal: o gêmeo mostra o relevo e a foto de satélite do entorno.",
      );
      await motor?.carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao gerar o terreno 3D.");
    } finally {
      setGerandoTerreno(null);
    }
  };

  const excluirUnidade = async () => {
    if (!confirm(`Excluir a unidade "${fazenda.nome}" e toda a frota vinculada?`)) return;
    try {
      await excluirFazenda({ data: { id: fazenda.id } });
      await motor?.carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao excluir unidade.");
    }
  };

  const excluirMaquina = async (id: string, nome: string) => {
    if (!confirm(`Excluir o equipamento "${nome}"?`)) return;
    try {
      await excluirEquipamento({ data: { id } });
      await motor?.carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao excluir equipamento.");
    }
  };

  if (editando) {
    return (
      <FormFazenda
        clienteId={fazenda.clienteId}
        inicial={fazenda}
        aoFechar={() => setEditando(false)}
      />
    );
  }

  return (
    <Painel
      titulo={
        <button
          type="button"
          onClick={() => setAberta((v) => !v)}
          className="flex items-center gap-2 text-left hover:text-primary"
          aria-expanded={aberta}
          title={aberta ? "Recolher a unidade" : "Abrir a unidade"}
        >
          {aberta ? (
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : (
            <ChevronRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
          <Building2 className="size-4 text-muted-foreground" aria-hidden /> {fazenda.nome}
          <span className="selo selo-neutro">
            {fazenda.municipio}/{fazenda.uf}
          </span>
        </button>
      }
      acoes={
        <div className="flex items-center gap-2">
          <span className="numero text-xs text-muted-foreground">{fazenda.areaHa} ha</span>
          {podeEditar && (
            <>
              <button
                onClick={() => setEditando(true)}
                className="text-muted-foreground hover:text-primary"
                title="Editar unidade"
              >
                <Pencil className="size-3.5" aria-hidden />
              </button>
              <button
                onClick={() => void excluirUnidade()}
                className="text-muted-foreground hover:text-risco-critico"
                title="Excluir unidade"
              >
                <Trash2 className="size-3.5" aria-hidden />
              </button>
            </>
          )}
        </div>
      }
      semCorpo={!aberta}
    >
      {aberta && (
        <>
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
            <MapPin className="mt-0.5 size-3 shrink-0" aria-hidden />
            {regiao ?? `${fazenda.lat.toFixed(4)}, ${fazenda.lon.toFixed(4)}`}
            {fazenda.carArquivoNome && (
              <button
                onClick={() => void baixarZip()}
                className="ml-2 inline-flex items-center gap-1 text-primary underline underline-offset-2"
                title="Baixar o ZIP do CAR arquivado com esta unidade"
              >
                <Download className="size-3" aria-hidden /> ZIP do CAR
              </button>
            )}
            {fazenda.carArquivoNome && podeEditar && (
              <button
                onClick={() => void regerarTerreno()}
                disabled={gerandoTerreno !== null}
                className="ml-2 inline-flex items-center gap-1 text-primary underline underline-offset-2 disabled:opacity-60"
                title="Gerar de novo a grade 3D a partir do ZIP do CAR arquivado — para a unidade aproveitar melhorias do terreno feitas depois do cadastro"
              >
                <RefreshCw
                  className={`size-3 ${gerandoTerreno ? "animate-spin" : ""}`}
                  aria-hidden
                />{" "}
                {gerandoTerreno ?? "Regerar terreno 3D"}
              </button>
            )}
            {fazenda.carArquivoNome && podeEditar && (
              <button
                onClick={() => void mapearAreasDoCar()}
                disabled={gerandoTerreno !== null}
                className="ml-2 inline-flex items-center gap-1 text-primary underline underline-offset-2 disabled:opacity-60"
                title="Grava o perímetro, as APPs e as Reservas Legais do CAR como áreas da unidade — é o que liga os alertas de máquina fora do perímetro (possível furto) e dentro de área protegida"
              >
                <MapPin className="size-3" aria-hidden /> Mapear áreas do CAR
              </button>
            )}
            {!fazenda.carArquivoNome && podeEditar && (
              <button
                onClick={() => void gerarPelasCoordenadas()}
                disabled={gerandoTerreno !== null}
                className="ml-2 inline-flex items-center gap-1 text-primary underline underline-offset-2 disabled:opacity-60"
                title="Sem ZIP do CAR: gera o relevo real e a foto de satélite a partir da latitude, longitude e área cadastradas — serve para um bairro, um pátio ou um teste na cidade"
              >
                <RefreshCw
                  className={`size-3 ${gerandoTerreno ? "animate-spin" : ""}`}
                  aria-hidden
                />{" "}
                {gerandoTerreno ?? "Gerar terreno 3D pelas coordenadas"}
              </button>
            )}
          </p>
          {terrenoInfo && <p className="mt-1 text-[11px] text-muted-foreground">{terrenoInfo}</p>}

          {podeEditar && <TecnicosDaFazenda fazendaId={fazenda.id} clienteId={fazenda.clienteId} />}

          {/* Frota da unidade */}
          <div className="mt-3 border-t border-linha pt-3">
            <div className="mb-1.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setFrotaAberta(!mostrarFrota)}
                className="flex items-center gap-1.5 rounded text-[11px] font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
                aria-expanded={mostrarFrota}
                title={mostrarFrota ? "Recolher a frota" : "Expandir a frota"}
              >
                {mostrarFrota ? (
                  <ChevronDown className="size-3 shrink-0" aria-hidden />
                ) : (
                  <ChevronRight className="size-3 shrink-0" aria-hidden />
                )}
                <Tractor className="size-3" aria-hidden /> Frota ({frota.length})
              </button>
              {podeEditar && !novoEquip && (
                <Botao
                  tamanho="sm"
                  onClick={() => {
                    setFrotaAberta(true);
                    setNovoEquip(true);
                  }}
                >
                  <Plus className="size-3" aria-hidden /> Equipamento
                </Botao>
              )}
            </div>
            {!mostrarFrota && frota.length > 0 && (
              <p className="text-[11px] text-muted-foreground">
                {frota.length}{" "}
                {frota.length === 1 ? "equipamento recolhido" : "equipamentos recolhidos"} · clique
                em Frota para expandir.
              </p>
            )}
            {novoEquip && (
              <div className="mb-2">
                <FormEquipamento fazendaId={fazenda.id} aoFechar={() => setNovoEquip(false)} />
              </div>
            )}
            {editEquip && (
              <div className="mb-2">
                <FormEquipamento
                  fazendaId={fazenda.id}
                  inicial={editEquip}
                  aoFechar={() => setEditEquip(null)}
                />
              </div>
            )}
            {frota.length === 0 && !novoEquip ? (
              <p className="text-xs text-muted-foreground">
                Nenhum equipamento cadastrado nesta unidade.
              </p>
            ) : !mostrarFrota ? null : (
              <ul className="space-y-1">
                {frota.map((e) => {
                  const disp = catalogo.DISPOSITIVOS.find((d) => d.equipamentoId === e.id);
                  const aberto = equipAberto === e.id;
                  return (
                    <li key={e.id} className="rounded border border-linha bg-superficie text-xs">
                      <div className="flex items-center justify-between gap-2 px-2 py-1">
                        <button
                          onClick={() => setEquipAberto(aberto ? null : e.id)}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                          aria-expanded={aberto}
                          title={aberto ? "Recolher" : "Abrir os detalhes"}
                        >
                          {aberto ? (
                            <ChevronDown
                              className="size-3 shrink-0 text-muted-foreground"
                              aria-hidden
                            />
                          ) : (
                            <ChevronRight
                              className="size-3 shrink-0 text-muted-foreground"
                              aria-hidden
                            />
                          )}
                          <span className="min-w-0 truncate">
                            {e.nome}
                            <span className="text-muted-foreground">
                              {" "}
                              · {e.modelo || e.tipo}
                              {e.ano ? ` · ${e.ano}` : ""}
                            </span>
                            {disp ? (
                              <span className="ml-1.5 selo selo-baixo numero">{disp.deviceId}</span>
                            ) : (
                              <span className="ml-1.5 selo selo-moderado">sem rastreador</span>
                            )}
                          </span>
                        </button>
                        {podeEditar && (
                          <span className="flex shrink-0 gap-1.5">
                            <button
                              onClick={() => setEditEquip(e)}
                              className="text-muted-foreground hover:text-primary"
                              title="Editar"
                            >
                              <Pencil className="size-3" aria-hidden />
                            </button>
                            <button
                              onClick={() => void excluirMaquina(e.id, e.nome)}
                              className="text-muted-foreground hover:text-risco-critico"
                              title="Excluir"
                            >
                              <Trash2 className="size-3" aria-hidden />
                            </button>
                          </span>
                        )}
                      </div>

                      {aberto && (
                        <div className="space-y-1.5 border-t border-linha px-2 py-2">
                          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                            <p>
                              <span className="text-muted-foreground">Tipo</span>
                              <br />
                              {e.tipo}
                            </p>
                            <p>
                              <span className="text-muted-foreground">Modelo</span>
                              <br />
                              {e.modelo || "—"}
                            </p>
                            <p>
                              <span className="text-muted-foreground">Ano</span>
                              <br />
                              <span className="numero">{e.ano || "—"}</span>
                            </p>
                            <p>
                              <span className="text-muted-foreground">Valor segurado</span>
                              <br />
                              <span className="numero">
                                {e.valorSeguradoBRL ? REAIS_FROTA.format(e.valorSeguradoBRL) : "—"}
                              </span>
                            </p>
                          </div>

                          <p>
                            <span className="text-muted-foreground">Condutores</span>
                            <br />
                            {e.condutores.length
                              ? e.condutores
                                  .map((c) => c.nome + (c.telefone ? ` (${c.telefone})` : ""))
                                  .join(" · ")
                              : e.condutor || "nenhum cadastrado"}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 border-t border-linha pt-1.5">
                            <span className="text-muted-foreground">Rastreador:</span>
                            {disp ? (
                              <>
                                <span className="selo selo-baixo numero">{disp.deviceId}</span>
                                <Link
                                  to="/dispositivos"
                                  className="text-primary underline underline-offset-2"
                                >
                                  ver em Dispositivos
                                </Link>
                              </>
                            ) : (
                              <Link
                                to="/provisionamento"
                                search={{ equipamento: e.id }}
                                className="inline-flex items-center gap-1 text-primary underline underline-offset-2"
                                title="Abrir o provisionamento já com este equipamento selecionado"
                              >
                                <Wrench className="size-3" aria-hidden /> Cadastrar rastreador
                                (provisionamento)
                              </Link>
                            )}
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {erro && (
            <p className="mt-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-2 py-1.5 text-[11px] text-risco-critico">
              {erro}
            </p>
          )}
        </>
      )}
    </Painel>
  );
}

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

function Fazendas() {
  const estado = useEstado();
  const catalogo = useCatalogo();
  const motor = useMotor();
  // O escopo do IAM (src/dominio/escopo.ts): quem não vê a carteira inteira só
  // vê o próprio cliente e as unidades dele. A política do banco é a garantia
  // final; a tela não pode mostrar o que a política um dia deixar passar.
  const { permitidas } = useEscopo();
  const carteiraInteira = estado.sessao
    ? veTudo(estado.sessao.usuario, estado.sessao.origem)
    : true;
  const meuClienteId = estado.sessao?.usuario.clienteId;
  const [novoCliente, setNovoCliente] = useState(false);
  const [editCliente, setEditCliente] = useState<Cliente | null>(null);
  const [novaFazendaDe, setNovaFazendaDe] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  /** Busca por nome (cliente, unidade, município) e filtro por estado. */
  const [busca, setBusca] = useState("");
  const [uf, setUf] = useState("");
  /** Painel da frota de demonstração — só administrador, ver frota-demo.functions.ts. */
  const [frotaDemo, setFrotaDemo] = useState(false);
  const [frotaDemoOcupado, setFrotaDemoOcupado] = useState<"gerar" | "remover" | null>(null);
  const [frotaDemoMsg, setFrotaDemoMsg] = useState<string | null>(null);

  const ufs = useMemo(
    () =>
      [...new Set(catalogo.FAZENDAS.map((f) => f.uf.trim().toUpperCase()).filter(Boolean))].sort(),
    [catalogo.FAZENDAS],
  );

  /**
   * O que a busca mostra. Cliente cujo nome bate aparece com todas as unidades
   * (do estado filtrado); cliente que não bate aparece só se alguma unidade
   * dele bater pelo nome ou pelo município. Sem termo e sem estado, tudo.
   */
  const visiveis = useMemo(() => {
    const termo = normalizar(busca);
    const noEscopo = new Set(permitidas);
    const clientes = carteiraInteira
      ? catalogo.CLIENTES
      : catalogo.CLIENTES.filter(
          (c) =>
            c.id === meuClienteId ||
            catalogo.FAZENDAS.some((f) => f.clienteId === c.id && noEscopo.has(f.id)),
        );
    return clientes.flatMap((c) => {
      const todas = catalogo.FAZENDAS.filter(
        (f) => f.clienteId === c.id && (carteiraInteira || noEscopo.has(f.id)),
      );
      const doEstado = uf ? todas.filter((f) => f.uf.trim().toUpperCase() === uf) : todas;
      if (uf && doEstado.length === 0) return [];
      if (!termo) return [{ cliente: c, fazendas: doEstado }];
      const clienteBate = normalizar(`${c.nome} ${c.sobrenome} ${c.apolice}`).includes(termo);
      const fazendas = clienteBate
        ? doEstado
        : doEstado.filter((f) => normalizar(`${f.nome} ${f.municipio} ${f.uf}`).includes(termo));
      return clienteBate || fazendas.length > 0 ? [{ cliente: c, fazendas }] : [];
    });
  }, [catalogo.CLIENTES, catalogo.FAZENDAS, busca, uf, permitidas, carteiraInteira, meuClienteId]);
  const totalUnidades = visiveis.reduce((n, v) => n + v.fazendas.length, 0);
  const filtrando = busca.trim() !== "" || uf !== "";

  // Pelo PAPEL, não pela lente: a lente é só como a tela se apresenta.
  const podeEditar =
    (estado.sessao?.real ?? false) &&
    !!estado.sessao &&
    ehAdministrador(estado.sessao.usuario, estado.sessao.origem);

  const gerarDemo = async () => {
    setFrotaDemoOcupado("gerar");
    setFrotaDemoMsg(null);
    try {
      const r = await gerarFrotaDemo();
      setFrotaDemoMsg(
        `${r.unidades} unidade(s) sem frota receberam ${r.tratores} trator(es) e ${r.pacotes} pacote(s) de telemetria.` +
          (r.removidos.rastreadores
            ? ` A frota demo anterior (${r.removidos.rastreadores} rastreador(es)) foi renovada.`
            : ""),
      );
      await motor?.carregarTudo();
    } catch (e) {
      setFrotaDemoMsg(e instanceof Error ? e.message : "Falha ao gerar a frota demo.");
    } finally {
      setFrotaDemoOcupado(null);
    }
  };

  const removerDemo = async () => {
    if (!confirm("Remover todos os tratores e a telemetria da frota de demonstração?")) return;
    setFrotaDemoOcupado("remover");
    setFrotaDemoMsg(null);
    try {
      const r = await removerFrotaDemo();
      setFrotaDemoMsg(`${r.equipamentos} trator(es) e ${r.rastreadores} rastreador(es) removidos.`);
      await motor?.carregarTudo();
    } catch (e) {
      setFrotaDemoMsg(e instanceof Error ? e.message : "Falha ao remover a frota demo.");
    } finally {
      setFrotaDemoOcupado(null);
    }
  };

  const removerCliente = async (c: Cliente) => {
    if (!confirm(`Excluir o cliente "${c.nome}", suas unidades e a frota vinculada?`)) return;
    try {
      await excluirCliente({ data: { id: c.id } });
      await motor?.carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao excluir cliente.");
    }
  };

  return (
    <Shell>
      <Cabecalho
        titulo="Clientes, fazendas e frota"
        descricao="O catálogo real da operação. Tudo cadastrado aqui alimenta o painel, o mapa, o provisionamento e a ingestão de telemetria."
        acoes={
          podeEditar ? (
            <span className="flex flex-wrap items-center gap-2">
              <Botao
                tamanho="sm"
                onClick={() => setFrotaDemo((v) => !v)}
                titulo="Tratores e telemetria de demonstração nas unidades sem frota"
              >
                <Tractor className="size-3.5" aria-hidden /> Frota demo
              </Botao>
              {!novoCliente && (
                <Botao tamanho="sm" variante="primario" onClick={() => setNovoCliente(true)}>
                  <Plus className="size-3.5" aria-hidden /> Novo cliente
                </Botao>
              )}
            </span>
          ) : undefined
        }
      />

      {!podeEditar && (
        <p className="mb-3 rounded-md border border-risco-moderado/40 bg-risco-moderado-fraco px-3 py-2 text-xs text-risco-moderado">
          {estado.sessao?.real
            ? "Cadastro em modo leitura: você enxerga as unidades e a frota do seu cliente. Criar ou alterar clientes, unidades e equipamentos é tarefa do administrador."
            : "Cadastro em modo leitura: é necessário entrar com o superadmin real (Supabase) para criar ou alterar clientes, unidades e equipamentos."}
        </p>
      )}

      {erro && (
        <p className="mb-3 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">
          {erro}
        </p>
      )}

      {frotaDemo && podeEditar && (
        <Painel titulo="Frota de demonstração" className="mb-4">
          <p className="text-xs text-muted-foreground">
            Para cada unidade ativa <strong>sem equipamento</strong>: 2 a 4 tratores pela área, um
            rastreador por trator e 6 pacotes de telemetria nos últimos 30 minutos, posicionados
            dentro da unidade em volta da sede. Unidade que já tem frota não é tocada, e nenhum
            alerta é criado. Tudo nasce com identificador <code className="numero">DEMO-</code>:
            gerar de novo renova posição e hora; remover apaga só isso. O portal marca "sem contato"
            depois de 15 minutos sem pacote — gere de novo pouco antes de apresentar.
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Botao
              tamanho="sm"
              variante="primario"
              onClick={() => void gerarDemo()}
              disabled={frotaDemoOcupado !== null}
            >
              <RefreshCw
                className={`size-3.5 ${frotaDemoOcupado === "gerar" ? "animate-spin" : ""}`}
                aria-hidden
              />{" "}
              {frotaDemoOcupado === "gerar" ? "Gerando…" : "Gerar ou atualizar frota demo"}
            </Botao>
            <Botao
              tamanho="sm"
              variante="perigo"
              onClick={() => void removerDemo()}
              disabled={frotaDemoOcupado !== null}
            >
              <Trash2 className="size-3.5" aria-hidden />{" "}
              {frotaDemoOcupado === "remover" ? "Removendo…" : "Remover frota demo"}
            </Botao>
            <Botao tamanho="sm" variante="fantasma" onClick={() => setFrotaDemo(false)}>
              fechar
            </Botao>
          </div>
          {frotaDemoMsg && <p className="mt-2 text-xs">{frotaDemoMsg}</p>}
        </Painel>
      )}

      {novoCliente && (
        <div className="mb-4">
          <FormCliente aoFechar={() => setNovoCliente(false)} />
        </div>
      )}

      {catalogo.CLIENTES.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <label className="relative block w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar cliente, unidade ou município"
              aria-label="Buscar cliente, unidade ou município"
              className={`${campo} pl-7`}
            />
          </label>
          <select
            value={uf}
            onChange={(e) => setUf(e.target.value)}
            aria-label="Filtrar por estado"
            className={`${campo} w-auto min-w-36`}
          >
            <option value="">Todos os estados</option>
            {ufs.map((sigla) => (
              <option key={sigla} value={sigla}>
                {NOME_UF[sigla] ? `${NOME_UF[sigla]} (${sigla})` : sigla}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted-foreground">
            {visiveis.length} {visiveis.length === 1 ? "cliente" : "clientes"} · {totalUnidades}{" "}
            {totalUnidades === 1 ? "unidade" : "unidades"}
          </span>
          {filtrando && (
            <button
              type="button"
              onClick={() => {
                setBusca("");
                setUf("");
              }}
              className="inline-flex items-center gap-1 text-xs text-primary underline underline-offset-2"
            >
              <X className="size-3" aria-hidden /> limpar
            </button>
          )}
        </div>
      )}

      {catalogo.CLIENTES.length === 0 && !novoCliente ? (
        <Vazio
          titulo="Nenhum cliente cadastrado"
          descricao="Comece cadastrando o cliente segurado; depois a unidade (com a coordenada da sede) e por fim a frota. Esse é o caminho para o portal sair do zero."
          acao={
            podeEditar ? (
              <Botao tamanho="sm" variante="primario" onClick={() => setNovoCliente(true)}>
                <Plus className="size-3.5" aria-hidden /> Cadastrar primeiro cliente
              </Botao>
            ) : undefined
          }
        />
      ) : visiveis.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Nenhum cliente ou unidade bate com a busca{uf ? ` em ${NOME_UF[uf] ?? uf}` : ""}.
        </p>
      ) : (
        visiveis.map(({ cliente: c, fazendas }) => {
          return (
            <div key={c.id} className="mb-6">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  {c.nome}
                  {c.segmento && <span className="selo selo-neutro">{c.segmento}</span>}
                  {c.apolice && <span className="selo selo-neutro numero">{c.apolice}</span>}
                </h2>
                {podeEditar && (
                  <span className="flex items-center gap-2">
                    <button
                      onClick={() => setEditCliente(editCliente?.id === c.id ? null : c)}
                      className="text-muted-foreground hover:text-primary"
                      title="Editar cliente"
                    >
                      {editCliente?.id === c.id ? (
                        <X className="size-3.5" aria-hidden />
                      ) : (
                        <Pencil className="size-3.5" aria-hidden />
                      )}
                    </button>
                    <button
                      onClick={() => void removerCliente(c)}
                      className="text-muted-foreground hover:text-risco-critico"
                      title="Excluir cliente"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                    <Botao
                      tamanho="sm"
                      onClick={() => setNovaFazendaDe(novaFazendaDe === c.id ? null : c.id)}
                    >
                      <Plus className="size-3" aria-hidden /> Unidade
                    </Botao>
                  </span>
                )}
              </div>

              {editCliente?.id === c.id && (
                <div className="mb-2">
                  <FormCliente inicial={c} aoFechar={() => setEditCliente(null)} />
                </div>
              )}
              {novaFazendaDe === c.id && (
                <div className="mb-2">
                  <FormFazenda clienteId={c.id} aoFechar={() => setNovaFazendaDe(null)} />
                </div>
              )}

              {fazendas.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Nenhuma unidade cadastrada para este cliente.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                  {fazendas.map((f) => (
                    <CartaoFazenda key={f.id} fazenda={f} podeEditar={podeEditar} />
                  ))}
                </div>
              )}
            </div>
          );
        })
      )}
    </Shell>
  );
}

/* ------------------------------------------------------------------ */
/* Técnicos de campo atrelados à unidade                               */
/* ------------------------------------------------------------------ */

/**
 * O vínculo usa o mesmo mecanismo que já restringe visão no portal inteiro:
 * `fazendas_permitidas` do perfil. Atrelar = acrescentar a fazenda à lista do
 * técnico; nada novo para o resto do sistema aprender.
 */
function TecnicosDaFazenda({ fazendaId, clienteId }: { fazendaId: string; clienteId: string }) {
  const [tecnicos, setTecnicos] = useState<
    Array<{ userId: string; nome: string; email: string; fazendas: string[] }>
  >([]);
  const [aberto, setAberto] = useState(false);
  const [novoNome, setNovoNome] = useState("");
  const [novoEmail, setNovoEmail] = useState("");
  const [credencial, setCredencial] = useState<{ email: string; senha: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = async () => {
    try {
      setTecnicos(await listarTecnicos());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao listar técnicos.");
    }
  };
  useEffect(() => {
    if (aberto) void recarregar();
  }, [aberto]);

  const atrelados = tecnicos.filter((t) => t.fazendas.includes(fazendaId));

  const alternar = async (userId: string, atrelar: boolean) => {
    setOcupado(true);
    setErro(null);
    try {
      await definirTecnicoNaFazenda({ data: { userId, fazendaId, atrelar } });
      await recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao vincular técnico.");
    } finally {
      setOcupado(false);
    }
  };

  const criar = async () => {
    setOcupado(true);
    setErro(null);
    try {
      const r = await criarTecnico({ data: { nome: novoNome, email: novoEmail, clienteId } });
      setCredencial({ email: r.email, senha: r.senha });
      setNovoNome("");
      setNovoEmail("");
      await recarregar();
      await definirTecnicoNaFazenda({ data: { userId: r.userId, fazendaId, atrelar: true } });
      await recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao criar técnico.");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <div className="mt-3 border-t border-linha pt-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          <UserPlus className="size-3" aria-hidden /> Técnicos de campo
          {atrelados.length > 0 && <span className="selo selo-neutro">{atrelados.length}</span>}
        </p>
        <button
          onClick={() => setAberto((v) => !v)}
          className="text-[11px] text-primary underline underline-offset-2"
        >
          {aberto ? "fechar" : "gerenciar"}
        </button>
      </div>

      {aberto && (
        <div className="mt-2 space-y-2">
          {tecnicos.length === 0 && (
            <p className="text-[11px] text-muted-foreground">
              Nenhum técnico de campo cadastrado ainda — crie o primeiro abaixo.
            </p>
          )}
          {tecnicos.map((t) => {
            const vinculado = t.fazendas.includes(fazendaId);
            return (
              <label key={t.userId} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={vinculado}
                  disabled={ocupado}
                  onChange={() => void alternar(t.userId, !vinculado)}
                />
                <span className="flex-1 truncate">
                  {t.nome} <span className="text-muted-foreground">· {t.email}</span>
                </span>
              </label>
            );
          })}

          <div className="flex flex-wrap items-end gap-2 border-t border-linha pt-2">
            <label className={rotulo}>
              Novo técnico — nome
              <input
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                className={campo}
              />
            </label>
            <label className={rotulo}>
              E-mail
              <input
                value={novoEmail}
                onChange={(e) => setNovoEmail(e.target.value)}
                className={campo}
              />
            </label>
            <Botao
              tamanho="sm"
              onClick={() => void criar()}
              disabled={ocupado || !novoNome.trim() || !novoEmail.trim()}
            >
              Criar e atrelar
            </Botao>
          </div>

          {credencial && (
            <p className="numero rounded-md border border-linha bg-painel px-2 py-1.5 text-[11px]">
              Acesso do técnico — {credencial.email} · senha: {credencial.senha} (anote: não aparece
              de novo)
            </p>
          )}
          {erro && <p className="text-[11px] text-risco-critico">{erro}</p>}
        </div>
      )}
    </div>
  );
}
