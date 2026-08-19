import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { MailCheck, TriangleAlert } from "lucide-react";
import { Botao } from "@/componentes/comuns";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/recuperar-acesso")({
  head: () => ({
    meta: [
      { title: "Recuperar acesso · Agro Risco" },
      {
        name: "description",
        content:
          "Redefinição de senha real via Supabase Auth para o login administrativo da plataforma.",
      },
      { property: "og:title", content: "Recuperar acesso · Agro Risco" },
      {
        property: "og:description",
        content: "Solicite a redefinição da credencial de acesso à plataforma de risco agrícola.",
      },
    ],
  }),
  component: Recuperar,
});

function Recuperar() {
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [email, setEmail] = useState("");

  const enviar = async () => {
    setCarregando(true);
    setErro(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email,
        typeof window !== "undefined" ? { redirectTo: `${window.location.origin}/` } : {},
      );
      if (error) throw error;
      setEnviado(true);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Falha ao solicitar redefinição.");
    } finally {
      setCarregando(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6" id="conteudo">
      <div className="w-full max-w-md painel p-6">
        <h1 className="text-lg font-semibold">Recuperar acesso</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Envio real via Supabase Auth. Requer que o servidor de e-mail (SMTP) do projeto esteja
          configurado — sem isso, o Supabase não consegue entregar a mensagem mesmo que a
          solicitação seja aceita.
        </p>
        {enviado ? (
          <div className="mt-5 flex items-start gap-3 rounded-md border border-primary/40 bg-primary/10 p-3">
            <MailCheck className="mt-0.5 size-4 text-primary" aria-hidden />
            <div>
              <p className="text-sm">Se o endereço existir, um link de redefinição foi enviado.</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Verifique a caixa de entrada (e o spam) de {email}.
              </p>
            </div>
          </div>
        ) : (
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void enviar();
            }}
          >
            <label className="block text-xs font-medium text-muted-foreground">
              E-mail
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 h-10 w-full rounded-md border border-input bg-superficie px-3 text-sm"
              />
            </label>
            {erro && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-md border border-risco-critico/40 bg-risco-critico-fraco px-3 py-2 text-xs text-risco-critico"
              >
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {erro}
              </p>
            )}
            <Botao type="submit" variante="primario" className="w-full" disabled={carregando}>
              {carregando ? "Enviando…" : "Enviar instruções"}
            </Botao>
          </form>
        )}
        <p className="mt-5 text-xs">
          <Link to="/" className="text-primary underline-offset-4 hover:underline">
            Voltar ao login
          </Link>
        </p>
      </div>
    </div>
  );
}
