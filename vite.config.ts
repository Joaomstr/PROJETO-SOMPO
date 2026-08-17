// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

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

export default defineConfig({
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    define: definesDoSupabase(),
    // O @react-three/fiber mantém o próprio reconciler e, sem isto, acaba
    // resolvendo uma segunda cópia do React — o que derruba o Canvas com
    // "Invalid hook call" assim que ele monta. Deduplicar resolve na raiz;
    // pré-empacotar evita que o import dinâmico da cena crie outro grafo.
    resolve: { dedupe: ["react", "react-dom", "three", "@react-three/fiber"] },
    optimizeDeps: { include: ["three", "@react-three/fiber", "react", "react-dom"] },
  },
});
