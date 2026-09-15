import { MessageCircle } from "lucide-react";
import { linkWhatsApp, mensagemDeAlerta, telefoneWhatsApp } from "@/dominio/whatsapp";
import type { Alerta, Cliente, Equipamento, Fazenda } from "@/dominio/tipos";

/**
 * "Avisar o gestor": abre o WhatsApp do cliente dono da fazenda com o alerta
 * já escrito. Nada sai daqui sozinho — o operador vê a mensagem e aperta
 * enviar no próprio WhatsApp. Sem telefone cadastrado, o botão fica
 * desabilitado e diz o porquê.
 */
export function BotaoWhatsAppAlerta({
  alerta,
  cliente,
  equipamento,
  fazenda,
  compacto = true,
}: {
  alerta: Alerta;
  cliente?: Cliente | undefined;
  equipamento?: Equipamento | undefined;
  fazenda?: Fazenda | undefined;
  /** Só o ícone (lista) ou ícone com texto (detalhe). */
  compacto?: boolean;
}) {
  const fone = telefoneWhatsApp(cliente?.telefone);
  const quem = cliente?.nome ?? "o gestor";
  const abrir = () => {
    if (!fone) return;
    const texto = mensagemDeAlerta({
      alerta,
      cliente,
      equipamento,
      fazenda,
      origem: window.location.origin,
    });
    window.open(linkWhatsApp(fone, texto), "_blank", "noopener,noreferrer");
  };
  return (
    <button
      type="button"
      onClick={abrir}
      disabled={!fone}
      title={
        fone
          ? `Avisar ${quem} pelo WhatsApp, com a mensagem pronta`
          : cliente
            ? `${quem} não tem telefone cadastrado`
            : "Alerta sem fazenda ou cliente vinculado"
      }
      aria-label={`Avisar ${quem} pelo WhatsApp`}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[#25d366]/50 bg-[#25d366]/12 text-[#128c4a] transition-colors hover:bg-[#25d366]/25 disabled:cursor-not-allowed disabled:opacity-40 ${
        compacto ? "size-8" : "h-7 px-2.5 text-xs font-medium"
      }`}
    >
      <MessageCircle className={compacto ? "size-4" : "size-3.5"} aria-hidden />
      {!compacto && "Avisar no WhatsApp"}
    </button>
  );
}
