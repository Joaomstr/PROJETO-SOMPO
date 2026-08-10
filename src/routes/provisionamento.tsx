import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { AlertTriangle, Copy, KeyRound, Wrench } from "lucide-react";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao } from "@/componentes/comuns";
import { catalogo } from "@/dominio/motor";
import { provisionarDispositivo } from "@/lib/admin.functions";

export const Route = createFileRoute("/provisionamento")({
  head: () => ({
    meta: [
      { title: "Provisionamento de dispositivos · Agro Risco" },
      { name: "description", content: "Cadastre um rastreador ESP32 físico, gere seu token de ingestão e obtenha o exemplo de requisição pronto para o firmware." },
      { property: "og:title", content: "Provisionamento de dispositivos · Agro Risco" },
      { property: "og:description", content: "Emissão de token por dispositivo para o teste físico em campo." },
    ],
  }),
  component: Provisionamento,
});

function Provisionamento() {
  const [deviceId, setDeviceId] = useState("");
  const [equipamentoId, setEquipamentoId] = useState(catalogo.EQUIPAMENTOS[0]?.id ?? "");
  const [apelido, setApelido] = useState("");
  const [firmware, setFirmware] = useState("1.0.0");
  const [intervalo, setIntervalo] = useState(30);
  const [token, setToken] = useState<string | null>(null);
  const [deviceIdCriado, setDeviceIdCriado] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const equipamento = catalogo.EQUIPAMENTOS.find((e) => e.id === equipamentoId);
  const fazendaId = equipamento?.fazendaId ?? "";

  const provisionar = async () => {
    setErro(null);
    if (!deviceId.trim()) return setErro("Informe o identificador do dispositivo (deviceId).");
    setEnviando(true);
    try {
      const r = await provisionarDispositivo({
        data: { deviceId: deviceId.trim(), equipamentoId, fazendaId, apelido, firmware, intervaloReporteS: intervalo },
      });
      setToken(r.token);
      setDeviceIdCriado(deviceId.trim());
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao provisionar dispositivo.");
    } finally {
      setEnviando(false);
    }
  };

  const origem = typeof window !== "undefined" ? window.location.origin : "";
  const exemploUrl = token && deviceIdCriado
    ? `${origem}/api/public/telemetria?id=${deviceIdCriado}&token=${token}&lat=-21.1767&lon=-47.8208&timestamp=${Math.floor(Date.now() / 1000)}&speed=4.5&bearing=90&sat=9&hdop=1.1&impacto=1.2&vbat=12.6&fix=1`
    : "";

  return (
    <Shell>
      <Cabecalho
        titulo="Provisionamento de dispositivos"
        descricao="Cada rastreador físico recebe um token único, exibido apenas uma vez. Guarde-o com segurança: ele é o que autentica o pacote de telemetria no endpoint público."
        acoes={<Link to="/dispositivos" className="selo selo-neutro">Ver dispositivos provisionados</Link>}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Painel titulo="Novo dispositivo">
          <div className="space-y-3">
            <label className="block text-xs text-muted-foreground">
              Device ID (identificador do rastreador)
              <input
                value={deviceId} onChange={(e) => setDeviceId(e.target.value)} placeholder="ex.: TRATOR-0001"
                className="numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              Equipamento vinculado
              <select
                value={equipamentoId} onChange={(e) => setEquipamentoId(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              >
                {catalogo.EQUIPAMENTOS.map((e) => (
                  <option key={e.id} value={e.id}>{e.nome} · {catalogo.FAZENDAS.find((f) => f.id === e.fazendaId)?.nome}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs text-muted-foreground">
              Apelido (opcional)
              <input
                value={apelido} onChange={(e) => setApelido(e.target.value)} placeholder="ex.: Trator do José — talhão 4"
                className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-muted-foreground">
                Firmware
                <input value={firmware} onChange={(e) => setFirmware(e.target.value)} className="numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm" />
              </label>
              <label className="block text-xs text-muted-foreground">
                Intervalo de reporte (s)
                <input type="number" value={intervalo} onChange={(e) => setIntervalo(Number(e.target.value) || 30)} className="numero mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm" />
              </label>
            </div>
            {erro && <p role="alert" className="rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico">{erro}</p>}
            <Botao variante="primario" className="w-full" onClick={() => void provisionar()} disabled={enviando}>
              <Wrench className="size-4" aria-hidden /> {enviando ? "Provisionando…" : "Provisionar e gerar token"}
            </Botao>
          </div>
        </Painel>

        <div className="space-y-4">
          {token ? (
            <Painel titulo="Token gerado — copie agora">
              <div className="flex items-start gap-2 rounded-md border border-risco-alto/40 bg-risco-alto-fraco p-3 text-xs text-risco-alto">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                Este token só é exibido uma vez. Se perdê-lo, reprovisione o dispositivo para gerar um novo.
              </div>
              <div className="mt-3 flex items-center gap-2">
                <code className="numero flex-1 truncate rounded border border-linha bg-background px-2 py-1.5 text-xs">{token}</code>
                <Botao tamanho="sm" onClick={() => void navigator.clipboard.writeText(token)}><Copy className="size-3.5" aria-hidden /></Botao>
              </div>

              <p className="mt-4 text-xs font-semibold text-muted-foreground">Requisição de teste (cole no firmware ou em um cliente HTTP):</p>
              <div className="mt-1 flex items-start gap-2">
                <pre className="numero max-h-40 flex-1 overflow-auto rounded border border-linha bg-background p-2 text-[10.5px] leading-relaxed">
                  {`POST ${exemploUrl}`}
                </pre>
                <Botao tamanho="sm" onClick={() => void navigator.clipboard.writeText(exemploUrl)}><Copy className="size-3.5" aria-hidden /></Botao>
              </div>
              <p className="mt-2 text-[11px] text-muted-foreground">
                Contrato completo de campos em /documentacao. O primeiro pacote real já aparece em /dispositivos e roda o
                score no servidor com dados reais de clima e geofence.
              </p>
            </Painel>
          ) : (
            <Painel titulo="Como funciona">
              <ol className="space-y-2 text-xs text-muted-foreground">
                <li>1. Preencha o formulário e gere o token — ele fica com hash salvo no banco, nunca em texto puro.</li>
                <li>2. Grave o <code className="numero">deviceId</code> e o token no firmware do ESP32 (ou em qualquer cliente HTTP para o teste de bancada).</li>
                <li>3. O firmware envia um <code className="numero">POST</code> para o endpoint de ingestão a cada ciclo de deep sleep.</li>
                <li>4. O servidor valida o token, roda o modelo de risco com dados reais e grava telemetria, score e — se preciso — um alerta.</li>
              </ol>
            </Painel>
          )}

          <Painel titulo="Segurança do token">
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <KeyRound className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <p>Apenas o hash SHA-256 do token é persistido. Revogar acesso é possível em /dispositivos (botão "Desativar"), sem precisar apagar o histórico de telemetria já recebido.</p>
            </div>
          </Painel>
        </div>
      </div>
    </Shell>
  );
}
