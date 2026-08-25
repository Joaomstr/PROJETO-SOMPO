import { defineConfig, type PluginOption } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";

/**
 * Alinha o Supabase do navegador com o do servidor.
 *
 * O problema que isto resolve: o navegador só enxerga variáveis com prefixo
 * VITE_, e a integração nativa da Vercel cria as variáveis sem esse prefixo
 * (SUPABASE_URL, SUPABASE_ANON_KEY). Sem a ponte abaixo, o cliente cairia no
 * que estiver no `.env` versionado — que pode apontar para OUTRO projeto
 * Supabase. O resultado seria silencioso e traiçoeiro: o navegador autentica
 * num projeto e o servidor valida o token em outro, e todo login "válido" é
 * recusado sem explicação.
 *
 * Então, no build, promovemos as variáveis do servidor para os nomes VITE_*.
 * Só a URL e a chave pública (anon/publishable) atravessam — a service role
 * nunca, porque tudo que vira VITE_* fica legível no bundle público.
 *
 * Quando nenhuma variável de servidor existe (desenvolvimento local), nada é
 * definido e o Vite segue usando o `.env` normalmente.
 */
const NOMES_URL = ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_NEXT_PUBLIC_SUPABASE_URL"];
const NOMES_CHAVE = [
  "SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "SUPABASE_NEXT_PUBLIC_SUPABASE_ANON_KEY",
];

const primeiro = (nomes: string[]) => nomes.map((n) => process.env[n]).find((v) => v && v.trim());

function definesDoSupabase(): Record<string, string> {
  const define: Record<string, string> = {};
  const url = primeiro(NOMES_URL);
  const chave = primeiro(NOMES_CHAVE);
  if (url) define["import.meta.env.VITE_SUPABASE_URL"] = JSON.stringify(url.trim());
  if (chave) define["import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY"] = JSON.stringify(chave.trim());
  if (url || chave) {
    console.log(
      `[supabase] cliente apontado para o projeto do servidor via ${url ? "URL" : ""}${url && chave ? " + " : ""}${chave ? "chave pública" : ""}.`,
    );
  }
  return define;
}

export default defineConfig(async ({ command }) => {
  const plugins: PluginOption[] = [
    tailwindcss(),
    tsConfigPaths({ projects: ["./tsconfig.json"] }),
    // Redireciona a entrada de servidor do TanStack Start para src/server.js
    // (nosso invólucro de erro de SSR) — o nitro compila a partir dela.
    //
    // O gerador de rotas aceita `.jsx` e `.tsx` lado a lado, então as telas em
    // JavaScript e a do Campo 3D em TypeScript convivem sem configuração.
    //
    // O `routeTree.gen.ts` continua sendo TypeScript, e isso NÃO é escolha: o
    // plugin do Start anexa ao final do arquivo um `declare module` que registra
    // o tipo do router, e o anexa incondicionalmente — a opção `disableTypes`
    // do gerador não o alcança. Ligá-la produz um `.js` com TypeScript dentro,
    // que o build recusa. É arquivo gerado, não código de tela; deixá-lo em TS
    // custa menos que reescrever a saída do plugin a cada build.
    tanstackStart({ server: { entry: "server" } }),
  ];

  if (command === "build") {
    // O nitro escolhe o alvo sozinho: na Vercel (env VERCEL) gera o Build
    // Output API; localmente gera node-server para `vite preview`/self-host.
    const { nitro } = await import("nitro/vite");
    plugins.push(nitro());
  }

  plugins.push(viteReact());

  return {
    define: definesDoSupabase(),
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      // O @react-three/fiber mantém o próprio reconciler e, sem isto, acaba
      // resolvendo uma segunda cópia do React — o que derruba o Canvas com
      // "Invalid hook call" assim que ele monta. Deduplicar resolve na raiz.
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
        "three",
        "@react-three/fiber",
      ],
    },
    optimizeDeps: {
      include: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "three",
        "@react-three/fiber",
      ],
    },
    server: { host: "::", port: 8080 },
    plugins,
  };
});
