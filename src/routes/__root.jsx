import { QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect } from "react";

import appCss from "../styles.css?url";
import { ProvedorEstado } from "@/app/estado";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="numero text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          O endereço acessado não existe nesta plataforma ou foi movido. Verifique o link ou volte
          ao painel operacional.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Ir para o início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página não carregou
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Ocorreu uma falha no carregamento. Nenhum dado operacional foi perdido: o motor de risco
          continua processando os ciclos em segundo plano.
        </p>
        <p className="mt-2 break-words text-xs text-muted-foreground">{error.message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar novamente
          </button>
          <a
            href="/painel"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Voltar ao painel
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Agro Risco · Plataforma de risco para equipamentos agrícolas" },
      {
        name: "description",
        content:
          "Plataforma AI-first de monitoramento e prevenção de risco em equipamentos agrícolas segurados: telemetria, score explicável, alertas e auditoria.",
      },
      { name: "author", content: "Challenge Sompo Seguros" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&display=swap",
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "alternate icon", href: "/favicon.ico", type: "image/x-icon" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

/**
 * Decide o tema antes da primeira pintura.
 *
 * Precisa ser síncrono e no <head>: se a escolha só chegasse depois da
 * hidratação, quem prefere escuro veria a tela branca piscar antes de escurecer
 * — e é justamente essa pessoa que pediu para não ver branco.
 *
 * Ordem: o que a pessoa escolheu aqui antes; na falta disso, o que o sistema
 * dela pede. `try` porque `localStorage` lança em navegação privada em alguns
 * navegadores, e o tema não é motivo para derrubar a página.
 */
const DECIDIR_TEMA = `(function(){try{var t=localStorage.getItem("sompo.tema.v1");if(t!=="claro"&&t!=="escuro"){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"escuro":"claro";}document.documentElement.dataset.tema=t;}catch(e){document.documentElement.dataset.tema="claro";}})();`;

function RootShell({ children }) {
  return (
    // `suppressHydrationWarning` porque o script acima grava `data-tema` na raiz
    // antes de o React hidratar: o atributo existe no navegador e não no HTML
    // que veio do servidor, e essa divergência é intencional.
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: DECIDIR_TEMA }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <ProvedorEstado>
        <a
          href="#conteudo"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-primary focus:px-3 focus:py-1.5 focus:text-primary-foreground"
        >
          Pular para o conteúdo
        </a>
        <Outlet />
        <Toaster position="top-right" />
      </ProvedorEstado>
    </QueryClientProvider>
  );
}
