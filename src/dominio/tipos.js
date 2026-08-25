/**
 * Tipos de domínio do sistema de gestão de risco agrícola (Challenge Sompo).
 * Toda a nomenclatura é em português do Brasil, alinhada aos anexos do projeto.
 *
 * O arquivo não tem código: é só declaração de forma, escrita em JSDoc para
 * sobreviver à migração do front para JavaScript. O que ele descreve continua
 * valendo como contrato — o editor completa a partir daqui, e o Campo 3D, que
 * segue em TypeScript, importa estes nomes com `import type`.
 *
 * O `export {}` no fim não é decoração: sem ele o arquivo é um script, não um
 * módulo, e nenhum destes nomes pode ser importado.
 */

/** @typedef {"condutor" | "gestor" | "analista" | "tecnico" | "admin"} Perfil */

/** @typedef {"real" | "simulado" | "mock" | "degradado"} OrigemDado */

/** @typedef {"real" | "simulado" | "hibrido"} ModoOperacao */

/** @typedef {"baixo" | "moderado" | "alto" | "critico"} FaixaRisco */

/** @typedef {"info" | "atencao" | "alto" | "critico"} Severidade */

/**
 * @typedef {object} Cliente
 * @property {string} id
 * @property {string} nome
 * @property {string} apolice
 * @property {string} segmento
 */

/**
 * @typedef {object} Fazenda
 * @property {string} id
 * @property {string} clienteId
 * @property {string} nome
 * @property {string} municipio
 * @property {string} uf
 * @property {number} lat
 * @property {number} lon
 * @property {number} areaHa
 */

/**
 * Corpo d'água / área crítica usada como geofence do MVP.
 *
 * @typedef {object} Geofence
 * @property {string} id
 * @property {string} fazendaId
 * @property {string} nome
 * @property {"corpo_agua" | "area_alagavel" | "declive" | "restricao"} tipo
 * @property {Array<[number, number]>} pontos Polígono simples em [lat, lon].
 */

/**
 * Rastreador provisionado (linha de `dispositivos_campo`, nomes de domínio).
 *
 * @typedef {object} Dispositivo
 * @property {string} id
 * @property {string} deviceId Identificador que o firmware envia no campo `id`/`device` do pacote.
 * @property {string} apelido
 * @property {string} firmware
 * @property {string} modeloHardware
 * @property {string} provisionadoEm
 * @property {number} intervaloReporteS
 * @property {string} equipamentoId
 * @property {string} fazendaId
 * @property {boolean} ativo
 * @property {string | null} ultimoContato
 * @property {boolean} temGps
 * @property {boolean} temCan
 * @property {string | null} tokenPrefixo
 */

/**
 * @typedef {object} Equipamento
 * @property {string} id
 * @property {string} nome
 * @property {"trator" | "colheitadeira" | "pulverizador" | "carreta"} tipo
 * @property {string} modelo
 * @property {number} ano
 * @property {string} fazendaId
 * @property {string} condutor
 * @property {number} valorSeguradoBRL
 */

/**
 * Pacote de telemetria equivalente ao enviado pelo ESP32 via protocolo OsmAnd.
 *
 * @typedef {object} Telemetria
 * @property {string} id
 * @property {string} deviceId
 * @property {string} timestamp
 * @property {number} lat
 * @property {number} lon
 * @property {number} velocidadeKmh
 * @property {number} rumo
 * @property {number} altitudeM
 * @property {number} satelites
 * @property {number} hdop
 * @property {boolean} fixValido
 * @property {boolean} posicaoFallback
 * @property {number} ciclosFallback
 * @property {number} picoImpactoG
 * @property {[number, number, number]} imuAccelG
 * @property {[number, number, number]} imuGyroDps
 * @property {number} rssiWifi
 * @property {number} tensaoAlimentacaoV
 * @property {string} firmware
 * @property {OrigemDado} origem
 * @property {boolean} simulado true quando gerado pelo simulador — nunca omitir.
 */

/**
 * @typedef {object} FonteAmbiental
 * @property {string} fonte
 * @property {string} coletadoEm
 * @property {number} idadeSegundos
 * @property {"hit" | "miss" | "expirado" | "indisponivel"} cache
 * @property {string} celula
 */

/**
 * @typedef {object} Features
 * @property {number} distanciaAguaM
 * @property {number} precipitacao1hMm
 * @property {number} precipitacao24hMm
 * @property {number} umidadeSoloPct
 * @property {number} declividadePct
 * @property {number} ventoKmh
 * @property {number} picoImpactoG
 * @property {number} velocidadeKmh
 * @property {number} horasOperacaoContinua
 */

/** @typedef {keyof Features} NomeFeature */

/**
 * Bloco embarcado do rastreador SAM-001: o que o hardware mede do próprio
 * equipamento (motor, óleo, chassi, cabine) e o que ele lê do barramento CAN
 * da ECU do trator.
 *
 * Só existe quando o dispositivo físico reporta esses sensores — o simulador de
 * frota não os produz. Ausência nunca é preenchida com zero: quem monta este
 * objeto usa valores neutros documentados (ver `MECANICAS_NEUTRAS` em risco.js),
 * para que um sensor faltando jamais vire agravante nem atenuante inventado.
 *
 * @typedef {object} FeaturesMecanicas
 * @property {number} temperaturaMotorC DS18B20 (J1) acoplado ao bloco do motor / sistema de arrefecimento.
 * @property {number} pressaoOleoBar Sensor 0–10 bar (J5) no circuito hidráulico/óleo — risco na queda e no pico.
 * @property {number} inclinacaoGraus Inclinação do chassi (MPU6050, J2) em graus: eixo de risco de tombamento.
 * @property {number} vibracaoG Magnitude horizontal do acelerômetro (MPU6050, J2), convertida para g.
 * @property {number} rpmMotor Rotação do motor lida do barramento CAN (SN65HVD230).
 * @property {number} cargaMotorPct Carga do motor em % lida do barramento CAN.
 * @property {number} temperaturaAmbienteC DHT22 (J3) na cabine/compartimento.
 * @property {number} umidadeArPct
 */

/** @typedef {keyof FeaturesMecanicas} NomeFeatureMecanica */

/**
 * Leituras do barramento CAN que NÃO entram no score.
 *
 * Um código de falha da ECU é uma afirmação do fabricante, não uma
 * probabilidade estimada por nós — vira alerta direto, com severidade própria,
 * em vez de virar mais um peso diluído na soma. Combustível e horímetro são
 * contexto operacional, não risco.
 *
 * @typedef {object} LeiturasCAN
 * @property {number} [nivelCombustivelPct]
 * @property {number} [horasMotor] Horímetro total do motor (acumulado da vida da máquina).
 * @property {string} [codigoFalha] Código de falha (DTC) reportado pela ECU, se houver.
 */

/**
 * @typedef {object} Driver
 * @property {NomeFeature | NomeFeatureMecanica} feature
 * @property {string} rotulo
 * @property {number} valor
 * @property {string} unidade
 * @property {number} contribuicao pontos de score (positivo = agrava)
 * @property {"agrava" | "protege"} direcao
 * @property {string} explicacao
 */

/**
 * @typedef {object} Avaliacao
 * @property {string} id
 * @property {string} equipamentoId
 * @property {string} timestamp
 * @property {number} score
 * @property {FaixaRisco} faixa
 * @property {number} confianca
 * @property {Driver[]} drivers
 * @property {Features} features
 * @property {FeaturesMecanicas} [featuresMecanicas] Presente apenas quando o pacote veio de um rastreador com sensores mecânicos (SAM-001).
 * @property {number} [scoreAmbiental] Decomposição do score final nos dois eixos de risco, quando há bloco mecânico.
 * @property {number} [scoreMecanico]
 * @property {number} [scoreDispositivo] Score calculado a bordo pelo firmware, guardado para conferência — nunca substitui o do servidor.
 * @property {FonteAmbiental[]} fontes
 * @property {string} versaoModelo
 * @property {boolean} dadosSinteticos
 * @property {OrigemDado} origem
 * @property {boolean} degradado
 * @property {string} [motivoDegradacao]
 * @property {Recomendacao} recomendacao
 */

/**
 * @typedef {object} Recomendacao
 * @property {string} acao
 * @property {string} detalheOperacional
 * @property {string} narrativaCondutor
 * @property {string} narrativaExecutiva
 * @property {"imediato" | "1h" | "turno" | "planejado"} prazo
 */

/**
 * @typedef {object} Alerta
 * @property {string} id
 * @property {string} equipamentoId
 * @property {string} fazendaId
 * @property {string} criadoEm
 * @property {string} atualizadoEm
 * @property {Severidade} severidade
 * @property {string} titulo
 * @property {string} contexto
 * @property {string} recomendacao
 * @property {string} avaliacaoId
 * @property {string} [grupoId]
 * @property {"novo" | "reconhecido" | "em_tratativa" | "resolvido" | "descartado"} estado
 * @property {"procedente" | "falso_positivo" | "ruido"} [classificacao]
 * @property {OrigemDado} origem
 * @property {boolean} degradado
 * @property {Array<{ em: string, texto: string, ator: string }>} linhaTempo
 */

/**
 * @typedef {object} AcaoIA
 * @property {string} id
 * @property {string} criadoEm
 * @property {string} [equipamentoId]
 * @property {"priorizacao" | "deterioracao" | "agrupamento" | "recomendacao" | "falso_positivo" | "resumo"} tipo
 * @property {string} titulo
 * @property {string} justificativa
 * @property {string[]} insumos
 * @property {number} confianca
 * @property {string} versaoLogica
 * @property {string} acaoSugerida
 * @property {"pendente" | "aceita" | "rejeitada" | "ignorada"} estado
 * @property {boolean} degradado
 */

/**
 * @typedef {object} RegistroAuditoria
 * @property {string} id
 * @property {string} em
 * @property {string} ator
 * @property {Perfil | "sistema" | "ia"} perfil
 * @property {"inferencia" | "alerta" | "acao_ia" | "acao_usuario" | "config" | "simulacao" | "ingestao"} tipo
 * @property {string} entidade
 * @property {string} entidadeId
 * @property {string} resumo
 * @property {Record<string, unknown>} [insumos]
 * @property {Record<string, unknown>} [saidas]
 * @property {string} [versaoModelo]
 * @property {OrigemDado} origem
 * @property {boolean} dadosSinteticos
 * @property {string} chave Chave de idempotência: mesmo evento não gera duas trilhas.
 */

/**
 * @typedef {object} EstadoEquipamento
 * @property {string} equipamentoId
 * @property {string} deviceId deviceId do rastreador que originou a última telemetria.
 * @property {boolean} online
 * @property {string} ultimoContato
 * @property {Telemetria} telemetria
 * @property {Avaliacao} avaliacao
 * @property {Array<{ em: string, score: number }>} historicoScore
 * @property {"piorando" | "estavel" | "melhorando"} tendencia
 */

/**
 * @typedef {object} Politicas
 * @property {number} limiarModerado
 * @property {number} limiarAlto
 * @property {number} limiarCritico
 * @property {number} distanciaAguaCriticaM
 * @property {number} precipitacaoAlertaMm
 * @property {number} impactoAlertaG
 * @property {number} minutosOffline
 * @property {boolean} agruparAlertas
 * @property {boolean} silenciarDegradado
 */

/**
 * @typedef {object} Usuario
 * @property {string} id
 * @property {string} nome
 * @property {string} email
 * @property {Perfil} perfil
 * @property {string} [clienteId]
 * @property {string[]} fazendasPermitidas
 * @property {boolean} ativo
 */

export {};
