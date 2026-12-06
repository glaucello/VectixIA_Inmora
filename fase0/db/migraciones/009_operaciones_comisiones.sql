-- VectixIA Inmora · 009 · Ofertas, reservas, operaciones, honorarios y comisiones (Fase 4)
-- O-11: la comisión se devenga al COBRAR los honorarios, en proporción a lo cobrado (parámetro
-- comisiones.devengamiento = al_cobrar | al_cerrar). La regla aplicada queda congelada en cada comisión:
-- un cambio de regla nunca recalcula operaciones pasadas.
-- Moneda: cada importe en su moneda original; el tipo de cambio aplicado se guarda con valor, tipo y fecha.

CREATE TABLE inmobiliarias_colegas (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre      VARCHAR(160)    NOT NULL,
  cuit        VARCHAR(13)     NULL,
  matricula   VARCHAR(40)     NULL,
  contacto    VARCHAR(120)    NULL,
  telefono    VARCHAR(40)     NULL,
  email       VARCHAR(254)    NULL,
  activa      TINYINT(1)      NOT NULL DEFAULT 1,
  creado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE ofertas (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id       BIGINT UNSIGNED NOT NULL,
  operacion          ENUM('venta','alquiler','alquiler_temporario') NOT NULL,
  oportunidad_id     BIGINT UNSIGNED NULL,
  ofertante_id       BIGINT UNSIGNED NOT NULL COMMENT 'personas.id',
  monto              DECIMAL(14,2)   NOT NULL,
  moneda             CHAR(3)         NOT NULL,
  condiciones        VARCHAR(1000)   NULL COMMENT 'Forma de pago, sujeto a crédito o a venta, plazos',
  vigencia_hasta     DATETIME(3)     NULL,
  estado             ENUM('presentada','aceptada','rechazada','contraofertada','vencida','retirada') NOT NULL DEFAULT 'presentada',
  respuesta          VARCHAR(1000)   NULL COMMENT 'Respuesta del propietario',
  respondida_en      DATETIME(3)     NULL,
  contraoferta_de_id BIGINT UNSIGNED NULL,
  registrado_por     BIGINT UNSIGNED NULL,
  creado_en          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_ofertas_propiedad (propiedad_id, estado),
  CONSTRAINT ck_ofertas_monto CHECK (monto > 0),
  CONSTRAINT ck_ofertas_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_ofertas_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_ofertas_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_ofertas_ofertante FOREIGN KEY (ofertante_id) REFERENCES personas (id),
  CONSTRAINT fk_ofertas_contraoferta FOREIGN KEY (contraoferta_de_id) REFERENCES ofertas (id),
  CONSTRAINT fk_ofertas_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE reservas (
  id                       BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  oferta_id                BIGINT UNSIGNED NOT NULL,
  propiedad_id             BIGINT UNSIGNED NOT NULL,
  estado                   ENUM('vigente','convertida','caida','devuelta') NOT NULL DEFAULT 'vigente',
  condiciones_suspensivas  VARCHAR(1000)   NULL,
  fecha_limite_aceptacion  DATETIME(3)     NULL,
  fecha_estimada_firma     DATE            NULL COMMENT 'Boleto o contrato',
  fecha_estimada_escritura DATE            NULL,
  motivo_caida_id          SMALLINT UNSIGNED NULL,
  registrado_por           BIGINT UNSIGNED NULL,
  creado_en                DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en           DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  vigente_clave            BIGINT UNSIGNED GENERATED ALWAYS AS (IF(estado = 'vigente', propiedad_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reservas_oferta (oferta_id),
  UNIQUE KEY uq_reservas_vigente (vigente_clave) COMMENT 'Una sola reserva vigente por propiedad',
  CONSTRAINT fk_reservas_oferta FOREIGN KEY (oferta_id) REFERENCES ofertas (id),
  CONSTRAINT fk_reservas_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_reservas_motivo FOREIGN KEY (motivo_caida_id) REFERENCES motivos (id),
  CONSTRAINT fk_reservas_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE reserva_movimientos (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reserva_id      BIGINT UNSIGNED NOT NULL,
  tipo            ENUM('reserva','refuerzo','devolucion','imputacion_precio') NOT NULL,
  monto           DECIMAL(14,2)   NOT NULL,
  moneda          CHAR(3)         NOT NULL,
  fecha           DATE            NOT NULL,
  medio           ENUM('efectivo','transferencia','cheque','otro') NOT NULL,
  referencia      VARCHAR(120)    NULL,
  documento_id    BIGINT UNSIGNED NULL COMMENT 'Comprobante de reserva con la marca',
  registrado_por  BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_reserva_mov (reserva_id, fecha),
  CONSTRAINT ck_reserva_mov_monto CHECK (monto > 0),
  CONSTRAINT ck_reserva_mov_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_reserva_mov_reserva FOREIGN KEY (reserva_id) REFERENCES reservas (id),
  CONSTRAINT fk_reserva_mov_documento FOREIGN KEY (documento_id) REFERENCES documentos_generados (id),
  CONSTRAINT fk_reserva_mov_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cierre de operación.
CREATE TABLE operaciones (
  id                   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id         BIGINT UNSIGNED NOT NULL,
  tipo                 ENUM('venta','alquiler','alquiler_temporario') NOT NULL,
  reserva_id           BIGINT UNSIGNED NULL,
  oportunidad_id       BIGINT UNSIGNED NULL,
  contraparte_id       BIGINT UNSIGNED NOT NULL COMMENT 'Comprador o inquilino (personas.id)',
  precio_final         DECIMAL(14,2)   NOT NULL,
  moneda               CHAR(3)         NOT NULL,
  tipo_cambio_tasa     DECIMAL(18,6)   NULL COMMENT 'Si se convirtió: pesos por dólar aplicados',
  tipo_cambio_tipo     ENUM('mep','oficial_bna','arca','manual','pactado') NULL,
  tipo_cambio_fecha    DATE            NULL,
  fecha_firma          DATE            NULL,
  fecha_escritura      DATE            NULL,
  colega_id            BIGINT UNSIGNED NULL COMMENT 'Operación compartida con otra inmobiliaria',
  estado               ENUM('en_proceso','cerrada','anulada') NOT NULL DEFAULT 'en_proceso',
  motivo_anulacion_id  SMALLINT UNSIGNED NULL,
  aprobada_por         BIGINT UNSIGNED NULL COMMENT 'Gerencia aprueba el cierre',
  aprobada_en          DATETIME(3)     NULL,
  registrado_por       BIGINT UNSIGNED NULL,
  creado_en            DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_operaciones_reserva (reserva_id),
  KEY ix_operaciones_estado (estado, fecha_firma),
  KEY ix_operaciones_propiedad (propiedad_id),
  CONSTRAINT ck_operaciones_cierre_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT ck_operaciones_cierre_precio CHECK (precio_final > 0),
  CONSTRAINT ck_operaciones_cambio CHECK (tipo_cambio_tasa IS NULL OR (tipo_cambio_tasa > 0 AND tipo_cambio_tipo IS NOT NULL AND tipo_cambio_fecha IS NOT NULL)),
  CONSTRAINT ck_operaciones_cerrada CHECK (estado <> 'cerrada' OR (aprobada_por IS NOT NULL AND aprobada_en IS NOT NULL)),
  CONSTRAINT fk_cierres_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_cierres_reserva FOREIGN KEY (reserva_id) REFERENCES reservas (id),
  CONSTRAINT fk_cierres_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_cierres_contraparte FOREIGN KEY (contraparte_id) REFERENCES personas (id),
  CONSTRAINT fk_cierres_colega FOREIGN KEY (colega_id) REFERENCES inmobiliarias_colegas (id),
  CONSTRAINT fk_cierres_motivo FOREIGN KEY (motivo_anulacion_id) REFERENCES motivos (id),
  CONSTRAINT fk_cierres_aprobada_por FOREIGN KEY (aprobada_por) REFERENCES usuarios (id),
  CONSTRAINT fk_cierres_registrado_por FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Quiénes participan y con qué rol: usuario interno, colega externo o referidor.
CREATE TABLE operacion_participantes (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  operacion_id   BIGINT UNSIGNED NOT NULL,
  rol            ENUM('captador','cerrador','colega','referidor','otro') NOT NULL,
  usuario_id     BIGINT UNSIGNED NULL,
  colega_id      BIGINT UNSIGNED NULL,
  persona_id     BIGINT UNSIGNED NULL COMMENT 'Referidor externo',
  PRIMARY KEY (id),
  KEY ix_participantes_operacion (operacion_id),
  KEY ix_participantes_usuario (usuario_id),
  CONSTRAINT ck_participantes_uno CHECK ((usuario_id IS NOT NULL) + (colega_id IS NOT NULL) + (persona_id IS NOT NULL) = 1),
  CONSTRAINT fk_participantes_operacion FOREIGN KEY (operacion_id) REFERENCES operaciones (id),
  CONSTRAINT fk_participantes_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_participantes_colega FOREIGN KEY (colega_id) REFERENCES inmobiliarias_colegas (id),
  CONSTRAINT fk_participantes_persona FOREIGN KEY (persona_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Honorarios de la inmobiliaria por punta. La factura se vincula en la migración 010.
CREATE TABLE honorarios (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  operacion_id    BIGINT UNSIGNED NOT NULL,
  punta           ENUM('compradora','vendedora','locataria','locadora') NOT NULL,
  pagador_id      BIGINT UNSIGNED NOT NULL COMMENT 'personas.id',
  base_calculo    DECIMAL(14,2)   NOT NULL,
  porcentaje      DECIMAL(5,2)    NULL,
  monto           DECIMAL(14,2)   NOT NULL COMMENT 'Sin IVA',
  moneda          CHAR(3)         NOT NULL,
  monto_cobrado   DECIMAL(14,2)   NOT NULL DEFAULT 0,
  estado          ENUM('pendiente','facturado','cobrado_parcial','cobrado','anulado') NOT NULL DEFAULT 'pendiente',
  factura_id      BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_honorarios_punta (operacion_id, punta),
  CONSTRAINT ck_honorarios_montos CHECK (monto >= 0 AND monto_cobrado >= 0 AND monto_cobrado <= monto),
  CONSTRAINT ck_honorarios_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_honorarios_operacion FOREIGN KEY (operacion_id) REFERENCES operaciones (id),
  CONSTRAINT fk_honorarios_pagador FOREIGN KEY (pagador_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE esquemas_comision (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre       VARCHAR(80)     NOT NULL,
  descripcion  VARCHAR(300)    NULL,
  por_defecto  TINYINT(1)      NOT NULL DEFAULT 0,
  activo       TINYINT(1)      NOT NULL DEFAULT 1,
  defecto_clave TINYINT GENERATED ALWAYS AS (IF(por_defecto = 1 AND activo = 1, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_esquemas_nombre (nombre),
  UNIQUE KEY uq_esquemas_defecto (defecto_clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Parámetros validados por la aplicación (Zod). Ejemplo en el README de la Fase 0.
CREATE TABLE reglas_comision_versiones (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  esquema_id     BIGINT UNSIGNED NOT NULL,
  version        INT UNSIGNED    NOT NULL,
  vigente_desde  DATE            NOT NULL,
  vigente_hasta  DATE            NULL,
  parametros     JSON            NOT NULL COMMENT 'Porcentajes por rol, por operación, exclusividad, colega y escalas por objetivo',
  creado_por     BIGINT UNSIGNED NULL,
  aprobado_por   BIGINT UNSIGNED NULL,
  creado_en      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_reglas_version (esquema_id, version),
  CONSTRAINT ck_reglas_vigencia CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde),
  CONSTRAINT fk_reglas_esquema FOREIGN KEY (esquema_id) REFERENCES esquemas_comision (id),
  CONSTRAINT fk_reglas_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id),
  CONSTRAINT fk_reglas_aprobado_por FOREIGN KEY (aprobado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Esquema de ejemplo, rotulado como tal (no son valores de mercado).
INSERT INTO esquemas_comision (id, nombre, descripcion, por_defecto) VALUES
 (1, 'Esquema de ejemplo', 'Porcentajes de EJEMPLO para la demo. Reemplazar por los de cada inmobiliaria.', 1);
INSERT INTO reglas_comision_versiones (esquema_id, version, vigente_desde, parametros) VALUES
 (1, 1, '2026-01-01', JSON_OBJECT(
    'ejemplo', TRUE,
    'base', 'honorarios_sin_iva',
    'roles', JSON_OBJECT('captador', 20, 'cerrador', 20),
    'colega_pct_honorarios', 50,
    'mismo_agente_capta_y_cierra', 'suma_ambos'));

CREATE TABLE objetivos (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id      BIGINT UNSIGNED NOT NULL,
  periodo         CHAR(7)         NOT NULL COMMENT 'AAAA-MM',
  monto_objetivo  DECIMAL(14,2)   NOT NULL COMMENT 'En honorarios cobrados',
  moneda          CHAR(3)         NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_objetivos (usuario_id, periodo),
  CONSTRAINT ck_objetivos_periodo CHECK (REGEXP_LIKE(periodo, '^[0-9]{4}-(0[1-9]|1[0-2])$')),
  CONSTRAINT fk_objetivos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Liquidación por agente y período. Separación de funciones: quien prepara no aprueba.
CREATE TABLE liquidaciones (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id      BIGINT UNSIGNED NOT NULL COMMENT 'Agente liquidado',
  periodo         CHAR(7)         NOT NULL,
  moneda          CHAR(3)         NOT NULL,
  total           DECIMAL(14,2)   NOT NULL DEFAULT 0,
  estado          ENUM('borrador','preparada','aprobada','pagada','anulada') NOT NULL DEFAULT 'borrador',
  preparada_por   BIGINT UNSIGNED NULL,
  preparada_en    DATETIME(3)     NULL,
  aprobada_por    BIGINT UNSIGNED NULL,
  aprobada_en     DATETIME(3)     NULL,
  pagada_por      BIGINT UNSIGNED NULL,
  pagada_en       DATETIME(3)     NULL,
  medio_pago      ENUM('transferencia','efectivo','otro') NULL,
  referencia_pago VARCHAR(120)    NULL,
  documento_id    BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_liquidaciones_usuario (usuario_id, periodo),
  CONSTRAINT ck_liquidaciones_periodo CHECK (REGEXP_LIKE(periodo, '^[0-9]{4}-(0[1-9]|1[0-2])$')),
  CONSTRAINT ck_liquidaciones_separacion CHECK (aprobada_por IS NULL OR preparada_por IS NULL OR aprobada_por <> preparada_por),
  CONSTRAINT ck_liquidaciones_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_liquidaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_liquidaciones_preparada FOREIGN KEY (preparada_por) REFERENCES usuarios (id),
  CONSTRAINT fk_liquidaciones_aprobada FOREIGN KEY (aprobada_por) REFERENCES usuarios (id),
  CONSTRAINT fk_liquidaciones_pagada FOREIGN KEY (pagada_por) REFERENCES usuarios (id),
  CONSTRAINT fk_liquidaciones_documento FOREIGN KEY (documento_id) REFERENCES documentos_generados (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE comisiones (
  id                   BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  operacion_id         BIGINT UNSIGNED NOT NULL,
  honorario_id         BIGINT UNSIGNED NULL,
  participante_id      BIGINT UNSIGNED NOT NULL,
  regla_version_id     BIGINT UNSIGNED NOT NULL,
  parametros_aplicados JSON            NOT NULL COMMENT 'Copia congelada de lo que se usó para calcular',
  base                 DECIMAL(14,2)   NOT NULL,
  porcentaje           DECIMAL(5,2)    NOT NULL,
  monto                DECIMAL(14,2)   NOT NULL COMMENT 'Total proyectado',
  monto_devengado      DECIMAL(14,2)   NOT NULL DEFAULT 0 COMMENT 'Proporcional a lo cobrado',
  moneda               CHAR(3)         NOT NULL,
  estado               ENUM('proyectada','devengada','aprobada','pagada','anulada') NOT NULL DEFAULT 'proyectada',
  liquidacion_id       BIGINT UNSIGNED NULL,
  creado_en            DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_comisiones_operacion (operacion_id),
  KEY ix_comisiones_participante (participante_id, estado),
  KEY ix_comisiones_liquidacion (liquidacion_id),
  CONSTRAINT ck_comisiones_montos CHECK (monto >= 0 AND monto_devengado >= 0 AND monto_devengado <= monto),
  CONSTRAINT ck_comisiones_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_comisiones_operacion FOREIGN KEY (operacion_id) REFERENCES operaciones (id),
  CONSTRAINT fk_comisiones_honorario FOREIGN KEY (honorario_id) REFERENCES honorarios (id),
  CONSTRAINT fk_comisiones_participante FOREIGN KEY (participante_id) REFERENCES operacion_participantes (id),
  CONSTRAINT fk_comisiones_regla FOREIGN KEY (regla_version_id) REFERENCES reglas_comision_versiones (id),
  CONSTRAINT fk_comisiones_liquidacion FOREIGN KEY (liquidacion_id) REFERENCES liquidaciones (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE adelantos (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id      BIGINT UNSIGNED NOT NULL,
  monto           DECIMAL(14,2)   NOT NULL,
  moneda          CHAR(3)         NOT NULL,
  fecha           DATE            NOT NULL,
  motivo          VARCHAR(300)    NULL,
  liquidacion_id  BIGINT UNSIGNED NULL COMMENT 'Liquidación en la que se descontó',
  registrado_por  BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_adelantos_usuario (usuario_id, fecha),
  CONSTRAINT ck_adelantos_monto CHECK (monto > 0),
  CONSTRAINT fk_adelantos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_adelantos_liquidacion FOREIGN KEY (liquidacion_id) REFERENCES liquidaciones (id),
  CONSTRAINT fk_adelantos_registrado FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE liquidacion_items (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  liquidacion_id  BIGINT UNSIGNED NOT NULL,
  tipo            ENUM('comision','adelanto','ajuste') NOT NULL,
  comision_id     BIGINT UNSIGNED NULL,
  adelanto_id     BIGINT UNSIGNED NULL,
  descripcion     VARCHAR(300)    NOT NULL,
  monto           DECIMAL(14,2)   NOT NULL COMMENT 'Negativo para adelantos y ajustes en contra',
  PRIMARY KEY (id),
  KEY ix_liq_items (liquidacion_id),
  CONSTRAINT fk_liq_items_liquidacion FOREIGN KEY (liquidacion_id) REFERENCES liquidaciones (id),
  CONSTRAINT fk_liq_items_comision FOREIGN KEY (comision_id) REFERENCES comisiones (id),
  CONSTRAINT fk_liq_items_adelanto FOREIGN KEY (adelanto_id) REFERENCES adelantos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
