import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { KeyRound, ShieldCheck, TriangleAlert, RotateCcw, Copy, Check } from "lucide-react";
import { Shell, Cabecalho } from "@/componentes/layout";
import { Painel, Botao, dataHora } from "@/componentes/comuns";
import {
  credencialAtual,
  salvarCredencial,
  restaurarCredencial,
  gerarHash,
  conferirSenha,
  type CredencialLocal,
} from "@/dominio/acesso-local";

export const Route = createFileRoute("/acesso-local")({
  head: () => ({
    meta: [
      { title: "Acesso local · Agro Risco" },
      {
        name: "description",
        content:
          "Credencial de acesso à interface que não depende do Supabase: troca de e-mail e senha, e geração de hash para as variáveis de ambiente.",
      },
      { property: "og:title", content: "Acesso local · Agro Risco" },
      {
        property: "og:description",
        content: "Gestão da credencial local da plataforma Agro Risco.",
      },
    ],
  }),
  component: AcessoLocal,
});

function AcessoLocal() {
  const [atual, setAtual] = useState<CredencialLocal | null>(null);
  const [email, setEmail] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [senhaConfirma, setSenhaConfirma] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [hashGerado, setHashGerado] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const recarregar = () => {
    const c = credencialAtual();
    setAtual(c);
    setEmail(c.email);
  };

  // localStorage só existe no navegador — nunca durante o SSR.
  useEffect(recarregar, []);

  const trocar = async () => {
    setErro(null);
    setOk(null);
    if (!atual) return;

    if (!(await conferirSenha(senhaAtual, atual.hash))) {
      setErro("A senha atual não confere.");
      return;
    }
    if (senhaNova.length < 8) {
      setErro("A senha nova precisa ter pelo menos 8 caracteres.");
      return;
    }
    if (senhaNova !== senhaConfirma) {
      setErro("A confirmação não bate com a senha nova.");
      return;
    }
    if (!email.trim().includes("@")) {
      setErro("Informe um e-mail válido.");
      return;
    }

    setSalvando(true);
    try {
      const nova = await salvarCredencial(email, senhaNova);
      setAtual(nova);
      setSenhaAtual("");
      setSenhaNova("");
      setSenhaConfirma("");
      setOk("Credencial atualizada neste navegador. Ela já vale no próximo login.");
      // Para levar a mesma credencial a outros dispositivos, o usuário precisa
      // do hash — geramos aqui para ele colar na variável de ambiente.
      setHashGerado(nova.hash);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao salvar a credencial.");
    } finally {
      setSalvando(false);
    }
  };

  const restaurar = () => {
    restaurarCredencial();
    recarregar();
    setHashGerado(null);
    setOk(
      "Credencial local removida deste navegador. Voltou a valer a variável de ambiente — ou, sem ela, o acesso local fica desativado.",
    );
  };

  const gerarSomenteHash = async () => {
    setErro(null);
    if (senhaNova.length < 8) {
      setErro(
        'Digite a senha desejada no campo "Senha nova" (mínimo 8 caracteres) para gerar o hash.',
      );
      return;
    }
    setHashGerado(await gerarHash(senhaNova));
    setOk("Hash gerado. Cole em VITE_ACESSO_LOCAL_HASH na Vercel — a senha em si nunca sai daqui.");
  };

  const rotuloOrigem =
    atual?.origem === "localStorage"
      ? "salva neste navegador"
      : atual?.origem === "variavel-de-ambiente"
        ? "definida por variável de ambiente"
        : "desativado — nenhuma credencial definida";

  return (
    <Shell>
      <Cabecalho
        titulo="Acesso local"
        descricao="Credencial de entrada que não depende do Supabase. Serve para trabalhar e apresentar a plataforma enquanto o banco não está ligado."
        acoes={
          <Link to="/configuracoes" className="selo selo-neutro">
            Ir para Configurações
          </Link>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" aria-hidden /> Credencial em uso
            </span>
          }
        >
          {!atual ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : (
            <>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    E-mail
                  </dt>
                  <dd className="numero truncate">{atual.email || "—"}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                    Origem
                  </dt>
                  <dd>
                    <span
                      className={`selo ${atual.origem === "desativado" ? "selo-neutro" : "selo-baixo"}`}
                    >
                      {rotuloOrigem}
                    </span>
                  </dd>
                </div>
                {atual.alteradaEm && (
                  <div className="col-span-2">
                    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                      Alterada em
                    </dt>
                    <dd className="numero">{dataHora(atual.alteradaEm)}</dd>
                  </div>
                )}
              </dl>

              {atual.origem === "desativado" && (
                <div className="mt-3 flex items-start gap-2 rounded-md border border-linha bg-superficie-alta p-3 text-xs text-muted-foreground">
                  <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  <p>
                    O acesso local está desativado: não há credencial de fábrica, e ninguém entra
                    por aqui até você definir uma abaixo (vale neste navegador) ou pelas variáveis
                    de ambiente na Vercel. A porta normal é o login real do Supabase.
                  </p>
                </div>
              )}

              {atual.origem === "localStorage" && (
                <Botao tamanho="sm" variante="fantasma" className="mt-3" onClick={restaurar}>
                  <RotateCcw className="size-3.5" aria-hidden /> Descartar a credencial deste
                  navegador
                </Botao>
              )}
            </>
          )}
        </Painel>

        <Painel titulo="Trocar usuário e senha">
          <div className="space-y-3">
            <label className="block text-xs text-muted-foreground">
              Usuário de acesso
              {/* `text` e não `email`: o padrão de fábrica é `admin`, sem @. */}
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="text"
                autoComplete="username"
                className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <label className="block text-xs text-muted-foreground">
              Senha atual
              <input
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
                type="password"
                autoComplete="current-password"
                className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
              />
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs text-muted-foreground">
                Senha nova
                <input
                  value={senhaNova}
                  onChange={(e) => setSenhaNova(e.target.value)}
                  type="password"
                  autoComplete="new-password"
                  className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
                />
              </label>
              <label className="block text-xs text-muted-foreground">
                Confirmar senha nova
                <input
                  value={senhaConfirma}
                  onChange={(e) => setSenhaConfirma(e.target.value)}
                  type="password"
                  autoComplete="new-password"
                  className="mt-1 h-9 w-full rounded-md border border-input bg-superficie px-2 text-sm"
                />
              </label>
            </div>

            {erro && (
              <p
                role="alert"
                className="rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico"
              >
                {erro}
              </p>
            )}
            {ok && (
              <p className="rounded-md border border-risco-baixo/40 bg-risco-baixo-fraco px-3 py-2 text-xs text-risco-baixo">
                {ok}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Botao variante="primario" onClick={() => void trocar()} disabled={salvando}>
                {salvando ? "Salvando…" : "Salvar credencial"}
              </Botao>
              <Botao variante="secundario" onClick={() => void gerarSomenteHash()}>
                Só gerar o hash
              </Botao>
            </div>
            <p className="text-[11px] text-muted-foreground">
              A senha nunca é gravada em texto puro: guardamos apenas o hash PBKDF2-SHA256 com 150
              000 iterações e salt próprio.
            </p>
          </div>
        </Painel>
      </div>

      {hashGerado && (
        <div className="mt-4">
          <Painel titulo="Levar esta credencial para todos os dispositivos">
            <p className="text-xs text-muted-foreground">
              A troca acima vale só neste navegador. Para valer em qualquer dispositivo — e para
              tirar a senha de fábrica do código público — cadastre estas duas variáveis de ambiente
              no projeto da Vercel e faça um novo deploy:
            </p>
            <div className="mt-2 space-y-2">
              <code className="numero block truncate rounded border border-linha bg-background px-2 py-1.5 text-xs">
                VITE_ACESSO_LOCAL_EMAIL = {email}
              </code>
              <div className="flex items-center gap-2">
                <code className="numero flex-1 truncate rounded border border-linha bg-background px-2 py-1.5 text-xs">
                  VITE_ACESSO_LOCAL_HASH = {hashGerado}
                </code>
                <Botao
                  tamanho="sm"
                  titulo="Copiar hash"
                  onClick={() => {
                    void navigator.clipboard.writeText(hashGerado);
                    setCopiado(true);
                    setTimeout(() => setCopiado(false), 2000);
                  }}
                >
                  {copiado ? (
                    <Check className="size-3.5" aria-hidden />
                  ) : (
                    <Copy className="size-3.5" aria-hidden />
                  )}
                </Botao>
              </div>
            </div>
          </Painel>
        </div>
      )}

      <div className="mt-4">
        <Painel
          titulo={
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden /> O que este acesso libera —
              e o que não libera
            </span>
          }
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-risco-baixo">
                Libera
              </p>
              <ul className="space-y-1 text-xs text-muted-foreground">
                <li>• Dashboard, mapa operacional e ficha dos equipamentos</li>
                <li>• Centro de alertas e inbox de ações da IA (lógica determinística)</li>
                <li>• Central de simulação, comparação, relatórios e portfólio</li>
                <li>• Trilha de auditoria e o seletor "Visualizar como"</li>
              </ul>
            </div>
            <div>
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-risco-alto">
                Não libera
              </p>
              <ul className="space-y-1 text-xs text-muted-foreground">
                <li>• Salvar configurações e chaves de API no banco</li>
                <li>• Convidar usuários e conceder papéis reais</li>
                <li>• Provisionar rastreadores e emitir tokens</li>
                <li>• Ler telemetria física, alertas reais e geofences do Supabase</li>
              </ul>
            </div>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Isso é deliberado. Essas ações são verificadas no servidor, contra o papel gravado no
            banco — se o acesso local pudesse liberá-las, qualquer pessoa com o endereço público do
            site teria escrita no banco. Para ter superadmin de verdade, é preciso concluir a
            ligação com o Supabase: aplicar as migrações e cadastrar as variáveis de ambiente do
            servidor na Vercel.
          </p>
        </Painel>
      </div>
    </Shell>
  );
}
