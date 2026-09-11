# Roteiro da gravação — placa física no gêmeo digital

Cenário: o GPS vai dentro de um carro, o carro faz o papel do trator, e o vídeo
mostra a máquina andando sobre a fazenda no gêmeo digital, em tempo real.

Nada disto exige código novo. O que exige é acertar três números antes de gravar,
e um deles não é óbvio.

---

## 1. O campo tem um tamanho, e ele vem da área da fazenda

O gêmeo desenha um quadrado centrado na sede cadastrada. O lado desse quadrado
**não é fixo**: sai da área da fazenda, em `ladoDaArea`:

```
lado = raiz(areaHa × 10.000), limitado entre 200 m e 12.000 m
```

O inverso, que é o que você vai usar: `areaHa = lado² ÷ 10.000`.

| Área cadastrada | Lado do campo | Alcance a partir da sede |
| --- | --- | --- |
| 64 ha (o campo histórico) | 800 m | ±400 m |
| 400 ha | 2 km | ±1 km |
| **1.600 ha** | **4 km** | **±2 km** |
| 3.600 ha | 6 km | ±3 km |
| 14.400 ha | 12 km (teto) | ±6 km |

Máquina que passa da borda **não some**: ela é encostada no limite e ganha o selo
`foraDoCampo`. No vídeo isso aparece como um carro grudado na beirada, parado.

**Comece por 1.600 ha.** Quatro quilômetros de lado dão 2 km em cada direção a
partir do centro, o que cobre uma volta de carro com folga. Não precisa ser a área
verdadeira de nada: é o recorte do mundo que o gêmeo desenha.

Dá para ir até 12 km, mas há um preço. A textura do chão baixa da Esri um teto de
256 tiles, então quanto maior o campo, menor o zoom e mais borrada a imagem ao
nível da rua. Dimensione pelo trajeto que você vai fazer, não pelo máximo.

## 2. A sede tem que ser onde o carro vai rodar

Latitude e longitude da fazenda são o centro do quadrado e a âncora da conversão
de coordenada em metros de campo. Cadastre a sede no meio do trajeto que o carro
vai fazer, não no meio de uma fazenda de verdade.

Em `/fazendas`, ao criar: preencha `lat`, `lon` e `areaHa` na mão. **Não suba o
ZIP do CAR** — ele existe para imóvel rural registrado e traria o recorte errado
para um quarteirão de cidade.

## 3. O chão vai ser a imagem real do lugar

A textura do terreno vem do Esri World Imagery, sem chave e sem cadastro, baixada
direto pelo navegador. Em z17 o pixel vale cerca de 1,1 m: rua, telhado, árvore e
estacionamento aparecem. O relevo vem do modelo de elevação real do mesmo recorte.

Ou seja, a "planta da fazenda" que você quer subir já é automática: apontando a
sede para o lugar do trajeto, o gêmeo desenha aquele lugar.

## 4. Deixe a placa aparecer como CAMPO, não como bancada

No `config.local.h`:

```cpp
#define SAM_PROFILE "physical"
```

O padrão é `"bancada"`, e pacote de bancada entra marcado como simulado — no
gêmeo a máquina sai **roxa**, igual às emuladas. Com `physical` ela sai **verde**,
como telemetria de campo.

É exatamente o contraste que o vídeo quer mostrar: a frota roxa é simulação, a
verde é a placa que está no carro. Trocar de volta para `"bancada"` depois da
gravação é uma linha.

---

## Sequência da gravação

1. **Fazenda** em `/fazendas`: nome, `lat`/`lon` no centro do trajeto, `areaHa`
   igual a 1600. Sem ZIP do CAR.
2. **Equipamento** na mesma tela, vinculado a essa fazenda. É a máquina que vai
   se mexer na cena.
3. **Dispositivo** em `/provisionamento`, vinculado ao equipamento. GPS e CAN já
   vêm marcados. Copie o bloco do `config.local.h` — o token aparece uma vez só.
4. **Firmware**: cole o bloco, troque `SAM_PROFILE` para `"physical"`, preencha a
   rede, e grave pela Arduino IDE (Verificar antes de Carregar).
5. **Rede**: a placa precisa de internet para alcançar a plataforma. Ponto de
   acesso do celular resolve; roteador isolado sem saída, não.
6. **Antena no para-brisa** e motor ligado. O primeiro fix a frio leva de 30 s a
   alguns minutos; o Serial mostra `SEM_DADO_NA_UART`, `AGUARDANDO_PRIMEIRO_FIX`
   ou a posição.
7. **Abra `/gemeo`** na fazenda cadastrada e comece a dirigir. A posição chega por
   Realtime, sem recarregar a página. A REV10 manda um pacote por segundo.

## O que olhar se a máquina não aparecer

A tela separa "com posição" de "sem posição" e diz o motivo de cada uma:

| Motivo na tela | O que aconteceu |
| --- | --- |
| `sem_telemetria` | nenhum pacote chegou: veja token, rede e URL |
| `posicao_fallback` | pacote chegou sem fix: o GPS ainda não fixou |
| `pacote_sem_coordenada` | fix declarado sem par lat/lon válido |
| `sem_sede` | a fazenda está sem `lat`/`lon` cadastrados |

No Serial da placa, os três contadores da UART separam causas que na bancada
parecem iguais: `bytes_received` em zero é fio trocado ou módulo sem alimentação;
bytes subindo com `checksum_errors` subindo junto é baud errado, e aí o ajuste é
`SAM_GPS_BAUD`.
