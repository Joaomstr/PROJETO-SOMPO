-- ============ Idempotência da ingestão: (device_id, boot_id, sequence) ============
-- O firmware só tira um pacote da fila depois de um 2xx. Numa reconexão ele
-- reenvia o que ficou na RAM, então o MESMO pacote chega mais de uma vez — e sem
-- chave de deduplicação cada retry vira uma linha nova, inflando histórico e
-- distorcendo qualquer média.
--
-- `sequence` sozinho não serve: ele recomeça em 1 a cada reinicialização da
-- placa. `boot_id` muda a cada boot, e é o que separa a sequência 42 de hoje da
-- sequência 42 de depois do reset.
--
-- Idempotente: seguro rodar novamente.

ALTER TABLE public.eventos_telemetria
  ADD COLUMN IF NOT EXISTS boot_id  text,
  ADD COLUMN IF NOT EXISTS sequencia bigint;

COMMENT ON COLUMN public.eventos_telemetria.boot_id IS
  'Identificador hexadecimal do boot do firmware. Muda a cada reinicialização — é o que torna `sequencia` única.';
COMMENT ON COLUMN public.eventos_telemetria.sequencia IS
  'Contador do firmware dentro de um boot. Reinicia em 1 a cada boot, por isso nunca é chave sozinho.';

-- A GARANTIA É O ÍNDICE, NÃO A CONSULTA PRÉVIA. Duas requisições idênticas
-- simultâneas passam as duas por qualquer SELECT de checagem; só a restrição do
-- banco decide quem grava. O endpoint trata a violação 23505 como duplicata e
-- responde 200, nunca 409 — um 409 faria o firmware reenviar para sempre.
--
-- Parcial: pacotes antigos e os de formatos sem boot_id ficam de fora em vez de
-- colidirem todos no mesmo NULL.
CREATE UNIQUE INDEX IF NOT EXISTS uq_telemetria_device_boot_seq
  ON public.eventos_telemetria (device_id, boot_id, sequencia)
  WHERE boot_id IS NOT NULL AND sequencia IS NOT NULL;

-- Consulta do caminho rápido: antes de gastar clima, geofence e score, o
-- endpoint pergunta se aquele par já entrou.
CREATE INDEX IF NOT EXISTS idx_telemetria_boot_seq
  ON public.eventos_telemetria (device_id, boot_id, sequencia DESC)
  WHERE boot_id IS NOT NULL;
