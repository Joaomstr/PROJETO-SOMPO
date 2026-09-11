import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, Copy, KeyRound, Wrench } from "lucide-react";
import { useCatalogo, useMotor } from "@/app/estado";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, Vazio } from "@/componentes/comuns";
import { provisionarDispositivo } from "@/lib/admin.functions";

export const Route = createFileRoute("/provisionamento")({
  head: () => ({
    meta: [
      { title: "Provisionamento de dispositivos · Agro Risco" },
      {
        name: "description",
        content:
          "Cadastre um rastreador ESP32 físico, gere seu token de ingestão e obtenha o exemplo de requisição pronto para o firmware.",
      },
      { property: "og:title", content: "Provisionamento de dispositivos · Agro Risco" },
      {
        property: "og:description",
        content: "Emissão de token por dispositivo para o teste físico em campo.",
      },
    ],
  }),
  component: Provisionamento,
  // Vindo do cadastro da frota: /provisionamento?equipamento=<id> ja abre com
  // o equipamento certo selecionado.
  validateSearch: (s: Record<string, unknown>) => ({
    ...(typeof s["equipamento"] === "string" ? { equipamento: s["equipamento"] } : {}),
  }),
});

function Provisionamento() {
  const catalogo = useCatalogo();
  const motor = useMotor();
  const busca = Route.useSearch();
  const [deviceId, setDeviceId] = useState("");
  const [equipamentoId, setEquipamentoId] = useState(busca.equipamento ?? "");
  const [apelido, setApelido] = useState("");
  const [firmware, setFirmware] = useState("REV J");
  const [intervalo, setIntervalo] = useState(10);
  // A SAM-001.3 com firmware REV10 tem os dois: GPS NMEA em J4 e leitura J1939
  // pelo SN65HVD230 em J7. Os padrões seguem esse hardware. Desmarque para uma
  // placa com a REV J, que não lia nenhum dos dois — o que a plataforma usa isto
  // para distinguir é "a máquina não tem CAN" de "a CAN parou de responder".
  const [temGps, setTemGps] = useState(true);
  const [temCan, setTemCan] = useState(true);
  // Padrões do DFRobot SEN0257, que é o sensor instalado em J5 na SAM-001.3:
  // saída 0,5–4,5 V para 0–16 bar. Vêm marcados porque o sensor deixou de ser
  // indefinido — enquanto era, o certo era o contrário, e a pressão ficava fora
  // do score em vez de virar um número inventado.
  const [calibrarPressao, setCalibrarPressao] = useState(true);
  const [pVMin, setPVMin] = useState(0.5);
  const [pVMax, setPVMax] = useState(4.5);
  const [pBarMin, setPBarMin] = useState(0);
  const [pBarMax, setPBarMax] = useState(16);
  const [token, setToken] = useState<string | null>(null);
  const [deviceIdCriado, setDeviceIdCriado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Sem seleção explícita, assume o primeiro da frota — que só existe depois do
  // catálogo carregar, por isso o estado inicial é vazio e não o índice zero.
  const equipamento =
    catalogo.EQUIPAMENTOS.find((e) => e.id === equipamentoId) ?? catalogo.EQUIPAMENTOS[0];
  const fazendaId = equipamento?.fazendaId ?? "";

  const provisionar = async () => {
    setErro(null);
    if (!deviceId.trim()) return setErro("Informe o identificador do dispositivo (deviceId).");
    if (!equipamento) return setErro("Cadastre ao menos um equipamento em /fazendas antes.");
    setEnviando(true);
    try {
      const r = await provisionarDispositivo({
        data: {
          deviceId: deviceId.trim(),
          equipamentoId: equipamento.id,
          fazendaId,
          apelido,
          firmware,
          intervaloReporteS: intervalo,
          temGps,
          temCan,
          // Sem calibração marcada, os campos vão nulos de propósito: é o que faz a
          // pressão ficar fora do score em vez de virar um número inventado.
          pressaoVMin: calibrarPressao ? pVMin : null,
          pressaoVMax: calibrarPressao ? pVMax : null,
          pressaoBarMin: calibrarPressao ? pBarMin : null,
          pressaoBarMax: calibrarPressao ? pBarMax : null,
        },
      });
      setToken(r.token);
      setDeviceIdCriado(deviceId.trim());
      await motor?.carregarTudo();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao provisionar dispositivo.");
    } finally {
      setEnviando(false);
    }
  };

  const origem = typeof window !== "undefined" ? window.location.origin : "";
  // URL com o token embutido. Continua válida — o endpoint aceita `token=` — e é o
  // que o exemplo de curl usa. Não é mais o que se grava na placa: ver o bloco
  // abaixo, que separa endereço de credencial.
  const backendUrl =
    token && deviceIdCriado
      ? `${origem}/api/public/telemetria?id=${deviceIdCriado}&token=${token}`
      : "";
  // O que se cola em config.local.h, arquivo que o git ignora. O token vai numa
  // constante própria porque o firmware o manda em `Authorization: Bearer`: a URL
  // inteira entraria no log de acesso do servidor, o cabeçalho não.
  const blocoConfigLocal =
    token && deviceIdCriado
      ? [
          `#define SAM_DEVICE_ID    "${deviceIdCriado}"`,
          `#define SAM_BACKEND_URL  "${origem}/api/public/telemetria"`,
          `#define SAM_DEVICE_TOKEN "${token}"`,
        ].join("\n")
      : "";
  const exemploCurl = backendUrl
    ? `curl -X POST "${backendUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"device":"${deviceIdCriado}","profile":"physical","uptime_ms":1000,` +
      `"sensors":{"ds18b20_ok":true,"dht22_ok":true,"mpu6050_ok":true},` +
      `"temperature":{"ds18b20_c":92.5,"dht22_c":31},"humidity_percent":55,` +
      `"imu":{"ax_g":0.02,"ay_g":0.01,"az_g":0.99,"tilt_deg":4,"vibration_g":0.05},` +
      `"pressure":{"adc":2048,"gpio34_v":1.65,"sensor_input_v_est":3.3},"alert":false}'`
    : "";

  return (
    <Shell>
      <Cabecalho
        titulo="Provisionamento de dispositivos"
        descricao="Cada rastreador físico recebe um token único, exibido apenas uma vez. Guarde-o com segurança: ele é o que autentica o pacote de telemetria no endpoint público."
        acoes={
          <Link to="/dispositivos" className="selo selo-neutro">
            Ver dispositivos provisionados
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Painel titulo="Novo dispositivo">
          <div className="space-y-3">
            <label className="block text-xs text-muted-foreground">
              Device ID (identificador do rastreador)
              <input
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder="ex.: TRATOR-0001"
                className="numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              Equipamento vinculado
              {catalogo.EQUIPAMENTOS.length === 0 ? (
                <Vazio
                  titulo="Nenhum equipamento cadastrado"
                  descricao="O rastreador precisa estar vinculado a um equipamento real para que a telemetria saiba a que máquina e fazenda pertence."
                  acao={
                    <Link to="/fazendas" className="selo selo-neutro">
                      Cadastrar frota
                    </Link>
                  }
                />
              ) : (
                <select
                  value={equipamento?.id ?? ""}
                  onChange={(e) => setEquipamentoId(e.target.value)}
                  className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
                >
                  {catalogo.EQUIPAMENTOS.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nome} · {catalogo.FAZENDAS.find((f) => f.id === e.fazendaId)?.nome ?? "—"}
                    </option>
                  ))}
                </select>
              )}
            </label>
            <label className="block text-xs text-muted-foreground">
              Apelido (opcional)
              <input
                value={apelido}
                onChange={(e) => setApelido(e.target.value)}
                placeholder="ex.: Trator do José — talhão 4"
                className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-muted-foreground">
                Firmware
                <input
                  value={firmware}
                  onChange={(e) => setFirmware(e.target.value)}
                  className="numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
                />
              </label>
              <label className="block text-xs text-muted-foreground">
                Intervalo de reporte (s)
                <input
                  type="number"
                  value={intervalo}
                  onChange={(e) => setIntervalo(Number(e.target.value) || 30)}
                  className="numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
                />
              </label>
            </div>
            <fieldset className="rounded-md border border-linha p-3">
              <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Capacidades do hardware
              </legend>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={temGps}
                    onChange={(e) => setTemGps(e.target.checked)}
                  />
                  Tem GPS
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={temCan}
                    onChange={(e) => setTemCan(e.target.checked)}
                  />
                  Lê a ECU pela CAN
                </label>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                A SAM-001 REV J não tem nenhum dos dois: J4 é expansão futura e a CAN dela transmite
                quadro próprio em vez de ler J1939. Sem GPS, a posição usa a sede da fazenda e o
                pacote sai marcado como degradado.
              </p>
            </fieldset>

            <fieldset className="rounded-md border border-linha p-3">
              <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Calibração do sensor de pressão
              </legend>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={calibrarPressao}
                  onChange={(e) => setCalibrarPressao(e.target.checked)}
                />
                Sensor de pressão escolhido e calibrado
              </label>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Padrão do <strong>DFRobot SEN0257</strong>, o sensor de J5: 0,5–4,5 V para 0–16 bar.
                É a curva do datasheet, não uma aferição — desmarque se quiser a pressão fora do
                score até conferir contra um manômetro conhecido.
              </p>
              {calibrarPressao ? (
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <label className="block text-[11px] text-muted-foreground">
                    V mín.
                    <input
                      type="number"
                      step="0.05"
                      value={pVMin}
                      onChange={(e) => setPVMin(Number(e.target.value))}
                      className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                    />
                  </label>
                  <label className="block text-[11px] text-muted-foreground">
                    V máx.
                    <input
                      type="number"
                      step="0.05"
                      value={pVMax}
                      onChange={(e) => setPVMax(Number(e.target.value))}
                      className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                    />
                  </label>
                  <label className="block text-[11px] text-muted-foreground">
                    bar mín.
                    <input
                      type="number"
                      step="0.1"
                      value={pBarMin}
                      onChange={(e) => setPBarMin(Number(e.target.value))}
                      className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                    />
                  </label>
                  <label className="block text-[11px] text-muted-foreground">
                    bar máx.
                    <input
                      type="number"
                      step="0.1"
                      value={pBarMax}
                      onChange={(e) => setPBarMax(Number(e.target.value))}
                      className="numero mt-1 h-8 w-full rounded-md border border-input bg-superficie px-2 text-xs"
                    />
                  </label>
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-muted-foreground">
                  Enquanto não for calibrado, o firmware continua enviando a tensão medida e o
                  servidor a guarda — mas a pressão <strong>não entra no score</strong>. É o
                  comportamento correto: converter tensão em bar sem conhecer o sensor produziria um
                  número plausível e errado.
                </p>
              )}
            </fieldset>

            {erro && (
              <p
                role="alert"
                className="rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico"
              >
                {erro}
              </p>
            )}
            <Botao
              variante="primario"
              className="w-full"
              onClick={() => void provisionar()}
              disabled={enviando}
            >
              <Wrench className="size-4" aria-hidden />{" "}
              {enviando ? "Provisionando…" : "Provisionar e gerar token"}
            </Botao>
          </div>
        </Painel>

        <div className="space-y-4">
          {token ? (
            <Painel titulo="Token gerado — copie agora">
              <div className="flex items-start gap-2 rounded-md border border-risco-alto/40 bg-risco-alto-fraco p-3 text-xs text-risco-alto">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                Este token só é exibido uma vez. Se perdê-lo, reprovisione o dispositivo para gerar
                um novo.
              </div>
              <div className="mt-3 flex items-center gap-2">
                <code className="numero flex-1 truncate rounded border border-linha bg-background px-2 py-1.5 text-xs">
                  {token}
                </code>
                <Botao tamanho="sm" onClick={() => void navigator.clipboard.writeText(token)}>
                  <Copy className="size-3.5" aria-hidden />
                </Botao>
              </div>

              <p className="mt-4 text-xs font-semibold text-muted-foreground">
                1. Cole isto em <code className="numero">config.local.h</code>, na pasta{" "}
                <code className="numero">firmware/sam-001-rev-j/</code>:
              </p>
              <div className="mt-1 flex items-start gap-2">
                <pre className="numero max-h-24 flex-1 overflow-auto rounded border border-linha bg-background p-2 text-[10.5px] leading-relaxed">
                  {blocoConfigLocal}
                </pre>
                <Botao
                  tamanho="sm"
                  titulo="Copiar o bloco do config.local.h"
                  onClick={() => void navigator.clipboard.writeText(blocoConfigLocal)}
                >
                  <Copy className="size-3.5" aria-hidden />
                </Botao>
              </div>
              <p className="mt-1.5 text-[11px] text-muted-foreground">
                <code className="numero">config.local.h</code> fica fora do git — o token não pode
                morar no <code className="numero">config.h</code>, que é versionado. O firmware
                manda o token em <code className="numero">Authorization: Bearer</code> e não na URL,
                porque o endereço inteiro entra no log de acesso do servidor.
              </p>

              <p className="mt-3 text-xs font-semibold text-muted-foreground">
                2. Teste de bancada, sem a placa:
              </p>
              <div className="mt-1 flex items-start gap-2">
                <pre className="numero max-h-40 flex-1 overflow-auto rounded border border-linha bg-background p-2 text-[10.5px] leading-relaxed">
                  {exemploCurl}
                </pre>
                <Botao
                  tamanho="sm"
                  titulo="Copiar comando"
                  onClick={() => void navigator.clipboard.writeText(exemploCurl)}
                >
                  <Copy className="size-3.5" aria-hidden />
                </Botao>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Contrato completo em /documentacao. O primeiro pacote aparece em /dispositivos já
                com o score calculado no servidor, com clima e geofence reais.
              </p>
            </Painel>
          ) : (
            <Painel titulo="Como funciona">
              <ol className="space-y-2 text-xs text-muted-foreground">
                <li>
                  1. Preencha o formulário e gere o token — ele fica com hash salvo no banco, nunca
                  em texto puro.
                </li>
                <li>
                  2. Grave o <code className="numero">deviceId</code> e o token no firmware do ESP32
                  (ou em qualquer cliente HTTP para o teste de bancada).
                </li>
                <li>
                  3. O firmware envia um <code className="numero">POST</code> para o endpoint de
                  ingestão a cada ciclo de deep sleep.
                </li>
                <li>
                  4. O servidor valida o token, roda o modelo de risco com dados reais e grava
                  telemetria, score e — se preciso — um alerta.
                </li>
              </ol>
            </Painel>
          )}

          <Painel titulo="Segurança do token">
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <p>
                Apenas o hash SHA-256 do token é persistido. Revogar acesso é possível em
                /dispositivos (botão "Desativar"), sem precisar apagar o histórico de telemetria já
                recebido.
              </p>
            </div>
          </Painel>
        </div>
      </div>
    </Shell>
  );
}
