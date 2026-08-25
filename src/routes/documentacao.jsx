import { createFileRoute, Link } from "@tanstack/react-router";
import { BookOpen, Cpu, Radio, ShieldCheck, Sparkles } from "lucide-react";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel } from "@/componentes/comuns";

export const Route = createFileRoute("/documentacao")({
  head: () => ({
    meta: [
      { title: "Documentação · Agro Risco" },
      {
        name: "description",
        content:
          "Visão geral do produto, arquitetura real de integrações e guia passo a passo de teste físico do rastreador até o alerta na tela.",
      },
      { property: "og:title", content: "Documentação · Agro Risco" },
      {
        property: "og:description",
        content: "Guia de arquitetura e teste físico da plataforma Agro Risco.",
      },
    ],
  }),
  component: Documentacao,
});

function Documentacao() {
  return (
    <Shell>
      <Cabecalho
        titulo="Documentação"
        descricao="Visão geral do produto, das integrações reais e o passo a passo para levar um rastreador físico do zero até um alerta aparecendo na tela."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden /> O que é a plataforma
            </span>
          }
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            Agro Risco monitora equipamentos agrícolas segurados (tratores, colheitadeiras,
            pulverizadores) com um módulo ESP32 de baixo custo (GNSS + IMU), calcula um score de
            risco explicável — eixo principal: proximidade de água e terreno crítico — e gera
            alertas e recomendações acionáveis, com trilha de auditoria completa. Um simulador de
            frota permanece disponível para demonstração e testes de carga; dados reais e simulados
            são sempre marcados como tal, nunca misturados silenciosamente.
          </p>
        </Painel>

        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden /> Acesso e papéis
            </span>
          }
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            Há dois níveis de entrada. O <strong>login real</strong> (Supabase Auth) é o único que o
            servidor reconhece: só ele libera gravar configurações, convidar usuários e provisionar
            rastreadores. O{" "}
            <Link to="/acesso-local" className="text-primary underline-offset-4 hover:underline">
              acesso local
            </Link>{" "}
            não depende do Supabase e destrava a interface para trabalho e apresentação, sem nenhum
            privilégio de servidor — essa verificação mora no banco, de propósito. Em qualquer um
            dos dois, o menu <strong>Visualizar como</strong> no cabeçalho troca a lente entre
            gestor, analista, técnico e condutor sem exigir nova autenticação. Convites para logins
            reais ficam em{" "}
            <Link to="/usuarios" className="text-primary underline-offset-4 hover:underline">
              /usuarios
            </Link>
            .
          </p>
        </Painel>

        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <Radio className="size-4 text-primary" aria-hidden /> Integrações reais configuráveis
            </span>
          }
        >
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            <li>
              • <strong className="text-foreground">Open-Meteo</strong> — clima, precipitação, vento
              e umidade do solo por célula geográfica.
            </li>
            <li>
              • <strong className="text-foreground">Nominatim</strong> — geocodificação reversa
              (endereço legível a partir de lat/lon).
            </li>
            <li>
              • <strong className="text-foreground">Overpass API</strong> — polígonos reais de
              corpos d'água, usados como geofence na ingestão física.
            </li>
            <li>
              • <strong className="text-foreground">OSRM</strong> — rota alternativa até a sede,
              calculada sob demanda na ficha do equipamento.
            </li>
            <li>
              • <strong className="text-foreground">Tiles OpenStreetMap</strong> — camada de mapa
              real (raster) no mapa operacional.
            </li>
            <li>
              • <strong className="text-foreground">OpenAI / Anthropic</strong> — narrativas e
              respostas geradas por IA real, com fallback determinístico automático.
            </li>
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            Tudo configurável, testável e com status visível em{" "}
            <Link to="/configuracoes" className="text-primary underline-offset-4 hover:underline">
              /configuracoes
            </Link>
            .
          </p>
        </Painel>

        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <Cpu className="size-4 text-primary" aria-hidden /> Contrato do endpoint de ingestão
            </span>
          }
        >
          <p className="text-xs text-muted-foreground">
            <code className="numero">POST /api/public/telemetria</code> — autenticado por token de
            dispositivo (query <code className="numero">token=</code> ou header{" "}
            <code className="numero">Authorization: Bearer</code>).
          </p>
          <div className="mt-2 rounded-md border border-primary/40 bg-primary/10 p-2.5 text-[11px] text-muted-foreground">
            <strong className="text-foreground">SAM-001 REV J:</strong> o endpoint reconhece o JSON
            nativo do firmware automaticamente — não é preciso alterar o{" "}
            <code className="numero">sketch.ino</code>. Basta colar em{" "}
            <code className="numero">BACKEND_URL</code> a URL com o token que{" "}
            <Link to="/provisionamento" className="text-primary underline-offset-4 hover:underline">
              /provisionamento
            </Link>{" "}
            gera. A tabela abaixo é o contrato plano, para firmwares próprios e testes com curl.
          </div>
          <div className="mt-2 overflow-x-auto">
            <table className="tabela">
              <thead>
                <tr>
                  <th>Campo</th>
                  <th>Origem</th>
                  <th>Obrigatório</th>
                  <th>Formato</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="numero">id</td>
                  <td>—</td>
                  <td>sim</td>
                  <td>deviceId provisionado</td>
                </tr>
                <tr>
                  <td className="numero">token</td>
                  <td>—</td>
                  <td>sim</td>
                  <td>
                    token de /provisionamento (ou header{" "}
                    <code className="numero">Authorization: Bearer</code>)
                  </td>
                </tr>
                <tr>
                  <td className="numero">lat, lon</td>
                  <td>NEO-6M</td>
                  <td>não*</td>
                  <td>graus decimais — sem fix, cai para a sede da fazenda</td>
                </tr>
                <tr>
                  <td className="numero">vel / speed</td>
                  <td>NEO-6M</td>
                  <td>não</td>
                  <td>km/h · nós (convenção OsmAnd)</td>
                </tr>
                <tr>
                  <td className="numero">timestamp</td>
                  <td>NEO-6M</td>
                  <td>não</td>
                  <td>epoch em segundos</td>
                </tr>
                <tr>
                  <td className="numero">bearing, altitude, sat, hdop</td>
                  <td>NEO-6M</td>
                  <td>não</td>
                  <td>numéricos</td>
                </tr>
                <tr>
                  <td className="numero">fix, fallback</td>
                  <td>NEO-6M</td>
                  <td>não</td>
                  <td>"1" ou "0"</td>
                </tr>
                <tr>
                  <td className="numero">tmotor</td>
                  <td>DS18B20</td>
                  <td>não</td>
                  <td>temperatura do motor em °C</td>
                </tr>
                <tr>
                  <td className="numero">pressao</td>
                  <td>Sensor 0–10 bar</td>
                  <td>não</td>
                  <td>pressão hidráulica em bar</td>
                </tr>
                <tr>
                  <td className="numero">incl</td>
                  <td>MPU6050</td>
                  <td>não</td>
                  <td>inclinação do chassi em graus</td>
                </tr>
                <tr>
                  <td className="numero">vib / vibg</td>
                  <td>MPU6050</td>
                  <td>não</td>
                  <td>vibração em m/s² · em g</td>
                </tr>
                <tr>
                  <td className="numero">impacto</td>
                  <td>MPU6050</td>
                  <td>não</td>
                  <td>pico de aceleração em g</td>
                </tr>
                <tr>
                  <td className="numero">tamb, umid</td>
                  <td>DHT22</td>
                  <td>não</td>
                  <td>°C e %</td>
                </tr>
                <tr>
                  <td className="numero">rpm, carga</td>
                  <td>CAN</td>
                  <td>não</td>
                  <td>rpm e % de carga do motor</td>
                </tr>
                <tr>
                  <td className="numero">comb, hmotor, horas</td>
                  <td>CAN</td>
                  <td>não</td>
                  <td>% de combustível, horímetro e horas contínuas</td>
                </tr>
                <tr>
                  <td className="numero">dtc</td>
                  <td>CAN</td>
                  <td>não</td>
                  <td>código de falha da ECU — gera alerta próprio</td>
                </tr>
                <tr>
                  <td className="numero">vbat, rssi, fw</td>
                  <td>ESP32</td>
                  <td>não</td>
                  <td>tensão de alimentação, sinal Wi-Fi, versão</td>
                </tr>
                <tr>
                  <td className="numero">score_disp, classe</td>
                  <td>ESP32</td>
                  <td>não</td>
                  <td>score calculado a bordo — só conferência</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            * Sem <code className="numero">lat/lon</code> o pacote é aceito, posicionado na sede da
            fazenda do dispositivo e marcado como <code className="numero">posicao_fallback</code>{" "}
            com a avaliação degradada — nunca uma coordenada inventada em silêncio.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">
            Resposta:{" "}
            <code className="numero">{`{ ok, score, faixa, scoreAmbiental, scoreMecanico, driverDominante, recomendacao, narrativaCondutor, alertaAberto, degradado }`}</code>
            . O score sai calculado no servidor com clima real (Open-Meteo), distância de água real
            (geofences de /fazendas) e os sensores embarcados — sensor ausente usa valor neutro
            documentado, nunca zero.
          </p>
        </Painel>
      </div>

      <div className="mt-4">
        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <BookOpen className="size-4 text-primary" aria-hidden /> Guia de teste físico — do
              ESP32 ao alerta na tela
            </span>
          }
        >
          <ol className="space-y-2.5 text-sm">
            <li>
              <strong>1. Configure as integrações.</strong> Em /configuracoes, cadastre
              (opcionalmente) a chave de IA e confirme com "Testar agora" que Open-Meteo, Overpass,
              Nominatim, OSRM e os tiles OSM respondem.
            </li>
            <li>
              <strong>2. Cadastre a geofence real da fazenda.</strong> Em /fazendas, use "Buscar
              corpos d'água reais (Overpass)" e salve os polígonos relevantes — sem isso, a ingestão
              real não penaliza proximidade de água.
            </li>
            <li>
              <strong>3. Provisione o dispositivo.</strong> Em /provisionamento, gere o deviceId e o
              token do rastreador; copie a URL de exemplo.
            </li>
            <li>
              <strong>4. Grave o firmware.</strong> Configure o ESP32 para enviar um{" "}
              <code className="numero">POST</code> a cada ciclo de deep sleep para a URL do
              endpoint, com o deviceId e token gerados.
            </li>
            <li>
              <strong>5. Ligue o rastreador no trator.</strong> Alimentação pela bateria de 12 V;
              aguarde o primeiro fix GNSS.
            </li>
            <li>
              <strong>6. Confirme a chegada do pacote.</strong> Em /dispositivos, a seção
              "Telemetria física recebida" mostra o primeiro evento em tempo quase real, já com
              score.
            </li>
            <li>
              <strong>7. Verifique o alerta.</strong> Se o score cruzar o limiar configurado em
              /configuracoes → Políticas de risco, o alerta aparece em /alertas com origem "real".
            </li>
          </ol>
        </Painel>
      </div>

      <p className="mt-4 text-[11px] text-muted-foreground">
        Protótipo com integrações reais ativas. O modelo de score foi calibrado com dados sintéticos
        e não constitui estimativa atuarial nem laudo técnico.
      </p>
    </Shell>
  );
}
