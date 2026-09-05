# Texturas do solo — origem e licença

Micro-texturas PBR (cor + normal) usadas pelo material do chão do gêmeo
digital e do simulador (`src/simulador/material-solo.ts`). Todas vêm do
[ambientCG](https://ambientcg.com) sob **CC0 1.0** (domínio público): uso
livre, inclusive comercial, sem exigência de atribuição — que fica aqui por
cortesia e rastreabilidade.

| Classe | Conjunto ambientCG | Uso na cena |
| ------ | ------------------ | ----------- |
| `terra` | Ground037 | talhão, solo exposto |
| `capim` | Grass004 | pasto, várzea, faixa de APP |
| `brita` | Gravel022 | carreador, sede, pátio de construção |
| `mata` | Ground003 | chão de mata e Reserva Legal |

Reduzidas de 1024 px para 512 px (JPEG, qualidade 82/88) para caberem no
repositório e no primeiro carregamento — o detalhe fino vem da repetição a
cada ~3 m, não da resolução do arquivo. Os mapas de rugosidade não foram
incluídos: a rugosidade é constante por classe e modulada pela chuva no shader.
