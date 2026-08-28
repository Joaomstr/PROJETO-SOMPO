-- ============ Grades de terreno real (MDE) por fazenda ============
-- O simulador 3D (/campo-3d) nasceu com um relevo procedural: o MESMO campo
-- de 800 m, com o mesmo lago e a mesma encosta, para qualquer fazenda. Esta
-- tabela é o que transforma aquilo em gêmeo digital: o operador sobe um MDE
-- (GeoTIFF de elevação) da unidade e a grade real fica guardada, associada à
-- fazenda, para não se perder a cada sessão.
--
-- POR QUE A GRADE REAMOSTRADA E NÃO O ARQUIVO ORIGINAL
-- O simulador só consome a grade de 256×256 — é ela que vira heightfield de
-- física e malha de render. O GeoTIFF original de uma folha TOPODATA tem
-- dezenas de MB, e este projeto não tem bucket de Storage configurado (isso é
-- infraestrutura que só o dono da conta cria). Guardar o arquivo em coluna
-- seria empurrar dezenas de MB por uma linha de tabela para depois jogar 99%
-- fora na reamostragem.
--
-- A grade vai quantizada em decímetros (int16) e codificada em base64:
--   256×256 float32 = 256 KB  →  base64 350 KB
--   256×256 int16   = 128 KB  →  base64 171 KB
-- O passo de 0,1 m é uma ordem de grandeza melhor que o erro vertical de
-- qualquer MDE aberto (SRTM/Copernicus ficam na casa dos metros), então a
-- quantização não joga fora precisão que o dado algum dia teve.
--
-- Idempotente: seguro rodar novamente.

CREATE TABLE IF NOT EXISTS public.grades_terreno (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fazenda_id text NOT NULL,
  rotulo text NOT NULL DEFAULT '',
  fonte text NOT NULL DEFAULT 'mde',
  -- Metros de lado do campo quadrado (do recorte do MDE, ou da área cadastrada).
  lado_m double precision NOT NULL,
  -- Amostras por lado. Hoje 256; guardado para a grade sobreviver a mudanças de RES.
  res integer NOT NULL DEFAULT 256,
  -- Metros por unidade inteira em `alturas_b64`.
  passo_quantizacao_m double precision NOT NULL DEFAULT 0.1,
  -- Cota média do recorte (m). A grade é centrada nela; isto guarda a referência real.
  cota_media_m double precision NOT NULL DEFAULT 0,
  amplitude_m double precision NOT NULL DEFAULT 0,
  -- int16 little-endian, linha-maior (índice = iz*res + ix), em base64.
  alturas_b64 text NOT NULL,
  -- Procedência, para a tela poder dizer de onde veio o relevo.
  arquivo_nome text NOT NULL DEFAULT '',
  arquivo_bytes bigint NOT NULL DEFAULT 0,
  crs text NOT NULL DEFAULT '',
  -- true = o arquivo não trazia georreferência e o lado saiu da área cadastrada.
  lado_estimado boolean NOT NULL DEFAULT false,
  ativo boolean NOT NULL DEFAULT true,
  criado_por uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_grades_terreno_fazenda
  ON public.grades_terreno (fazenda_id, created_at DESC) WHERE ativo;

GRANT SELECT ON public.grades_terreno TO authenticated;
GRANT ALL ON public.grades_terreno TO service_role;
ALTER TABLE public.grades_terreno ENABLE ROW LEVEL SECURITY;
-- Leitura para qualquer autenticado; escrita só por serverFn com papel admin
-- verificado (service_role), como no resto do projeto.
DROP POLICY IF EXISTS "grades_terreno_leitura_autenticados" ON public.grades_terreno;
CREATE POLICY "grades_terreno_leitura_autenticados" ON public.grades_terreno
  FOR SELECT TO authenticated USING (true);

DROP TRIGGER IF EXISTS t_grades_terreno_upd ON public.grades_terreno;
CREATE TRIGGER t_grades_terreno_upd BEFORE UPDATE ON public.grades_terreno
  FOR EACH ROW EXECUTE FUNCTION public.tocar_updated_at();

COMMENT ON TABLE public.grades_terreno IS
  'Relevo real (MDE) por fazenda, reamostrado para a grade que o simulador 3D usa. Sem esta linha, /campo-3d cai no relevo procedural — nunca quebra por falta de dado real.';
