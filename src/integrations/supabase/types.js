/**
 * Formas do banco que o portal lê.
 *
 * Este arquivo era a saída inteira do `supabase gen types typescript`: 796
 * linhas descrevendo as 14 tabelas em Row/Insert/Update, mais os utilitários
 * genéricos `Tables<>`, `TablesInsert<>` e afins. Com o front em JavaScript
 * essa saída não tem onde morar — `Tables<"eventos_telemetria">` é um tipo
 * genérico indexado, e JSDoc não reproduz isso sem virar ruído maior que o
 * ganho.
 *
 * O que ficou é o que o código de fato consumia. Das 14 tabelas, exatamente
 * duas eram lidas por tipo, as duas que o `motor.js` traduz para objetos de
 * domínio; estão descritas aqui como `@typedef` e é isso que o editor completa.
 * Para as demais, a fonte da verdade continua sendo o
 * `supabase/consolidado/schema-completo.sql`.
 *
 * Regenerar o arquivo do Supabase traria TypeScript de volta. Se precisar
 * conferir uma tabela que não está aqui, gere num arquivo descartável em vez de
 * sobrescrever este.
 */

/** @typedef {string | number | boolean | null | { [key: string]: Json | undefined } | Json[]} Json */

/**
 * Linha de `eventos_telemetria`: um pacote recebido do rastreador, já com o
 * score calculado pelo servidor. Quase tudo é anulável de propósito — sensor
 * ausente entra como `null` e nunca como zero, para que faltar leitura não
 * vire agravante nem atenuante inventado.
 *
 * @typedef {object} LinhaTelemetria
 * @property {string} id
 * @property {string} device_id
 * @property {string} equipamento_id
 * @property {string} recebido_em
 * @property {string | null} medido_em
 * @property {Json} bruto Pacote como chegou, antes da tradução.
 * @property {string | null} perfil
 * @property {string | null} firmware
 * @property {number | null} lat
 * @property {number | null} lon
 * @property {number | null} altitude_m
 * @property {boolean} fix_valido
 * @property {boolean} posicao_fallback
 * @property {number | null} satelites
 * @property {number | null} hdop
 * @property {number | null} rumo
 * @property {number | null} velocidade_kmh
 * @property {number | null} accel_x_g
 * @property {number | null} accel_y_g
 * @property {number | null} accel_z_g
 * @property {number | null} pico_impacto_g
 * @property {number | null} inclinacao_graus
 * @property {number | null} vibracao_g
 * @property {number | null} temperatura_motor_c
 * @property {number | null} temperatura_ambiente_c
 * @property {number | null} umidade_ar_pct
 * @property {number | null} pressao_bar
 * @property {number | null} pressao_adc
 * @property {number | null} pressao_entrada_v
 * @property {number | null} pressao_gpio_v
 * @property {string | null} pressao_unidade
 * @property {number | null} rpm_motor
 * @property {number | null} carga_motor_pct
 * @property {number | null} horas_motor
 * @property {number | null} nivel_combustivel_pct
 * @property {string | null} codigo_falha_can
 * @property {boolean | null} ds18b20_ok
 * @property {boolean | null} dht22_ok
 * @property {boolean | null} mpu6050_ok
 * @property {number | null} bateria_v
 * @property {number | null} rssi_wifi
 * @property {number | null} uptime_ms
 * @property {boolean | null} alerta_dispositivo
 * @property {string | null} classificacao_dispositivo
 * @property {number | null} score
 * @property {number | null} score_ambiental
 * @property {number | null} score_mecanico
 * @property {number | null} score_dispositivo Score calculado a bordo, guardado para conferência.
 * @property {string | null} faixa
 */

/**
 * Linha de `alertas_campo`: um alerta aberto a partir de uma avaliação.
 *
 * @typedef {object} LinhaAlerta
 * @property {string} id
 * @property {string} device_id
 * @property {string} equipamento_id
 * @property {string} fazenda_id
 * @property {string} criado_em
 * @property {string} atualizado_em
 * @property {string} severidade
 * @property {string} eixo
 * @property {string} titulo
 * @property {string} contexto
 * @property {string} recomendacao
 * @property {string} estado
 * @property {string | null} classificacao
 * @property {string} origem
 * @property {boolean} degradado
 * @property {string | null} codigo_falha_can
 */

/**
 * Valores de enum declarados no banco. É o único trecho do arquivo gerado que
 * existia em tempo de execução, e sobrevive porque é a lista canônica de
 * papéis — quem valida perfil confere contra ela, não contra uma cópia.
 */
export const Constants = {
  public: {
    Enums: {
      app_role: ["superadmin", "admin", "gestor", "analista", "tecnico", "condutor"],
    },
  },
};
