# Relevo pronto para o gêmeo 3D

Grades de altura já medidas e já no formato do banco, para não depender de
converter arquivo antes de testar.

## `analia-franco-lidar.sql`

Quadrado de 800 m centrado em **-23.56111, -46.55536** (Anália Franco, São
Paulo), a partir do **LiDAR da Prefeitura** (GeoSampa, MDS 2017).

| | |
| --- | --- |
| Folhas | 3324-143, -144, -153, -311, -312, -321 |
| Pontos no recorte | 11.656.589 (44,5 por célula · 18,3 pts/m²) |
| Grade | 512 × 512 → célula de 1,56 m |
| Cota | 746,1 m a 887,4 m (141,3 m de amplitude) |
| Precisão do levantamento | ~10 cm |
| Licença | dado aberto da Prefeitura de São Paulo |

**Como rodar:** cole no SQL Editor do Supabase e execute. É idempotente, e
procura a unidade pelo nome — se não achar "Anália Franco", ele avisa e não
grava nada.

### MDS, não MDT — e o que isso significa

MDT é o chão nu. **MDS é a superfície**: telhado, marquise, copa de árvore,
viaduto. Cada célula guarda o maior `z` dos pontos que caíram nela.

Na prática o prédio existe no relevo com a forma e a altura reais, e vira
parede vertical de verdade para a física — não uma rampa inventada. É a
diferença entre "o gêmeo tem prédio" e "o gêmeo tem o prédio que está lá".

### A armadilha: não ligue os dois ao mesmo tempo

Há dois caminhos de prédio no projeto, e eles **se somam se os dois estiverem
ativos** — a cena fica com duas cópias de cada edifício, uma dentro da outra:

| Caminho | O que dá | Como ligar |
| --- | --- | --- |
| **LiDAR (este seed)** | Forma e altura medidas a laser; telhado com a geometria real; parede com colisão | Rodar este SQL |
| **OSM (`urbano.ts`)** | Prédio como objeto separado, rua com pavimento e atrito, árvore | Unidade com cenário `urbano` |

Enquanto não houver um controle próprio para isso, a regra é escolher um:

- **Só o LiDAR** — deixe a unidade com cenário **rural**. O relevo traz os
  prédios; não há rua com atrito nem árvore como objeto.
- **Só o OSM** — não rode este seed (ou desative a grade). Prédio fica sendo
  caixa extrudada, mas há rua com pavimento, atrito e árvore.

Os dois juntos não é "melhor dos dois mundos": é prédio dobrado.

## `frota-demo.sql`

Tratores e telemetria de demonstração para as unidades que ainda não têm
frota. Para cada unidade ativa sem equipamento: 2 a 4 tratores (pela área), um
rastreador por trator e 6 pacotes nos últimos 30 minutos, com posição dentro de
um círculo de 35% do raio equivalente à área, em volta da sede. Unidade com
frota real (Angatuba, Anália Franco) não é tocada. Não cria alerta.

**Como rodar:** cole no SQL Editor do Supabase e execute. Idempotente: apaga o
que criou antes (tudo o que tem `device_id` começando com `DEMO-`) e recria com a
hora de agora. Rode de novo pouco antes de apresentar, porque o portal marca
"sem contato" depois de 15 minutos sem pacote.

**Como remover:** o bloco LIMPEZA comentado no fim do arquivo.
