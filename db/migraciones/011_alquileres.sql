-- VectixIA Inmora · 011 · Administración de alquileres (modelo desde el día 1, módulo en la Fase 6)
-- Desde el DNU 70/2023 el ajuste es de libre pacto: el contrato guarda índice, frecuencia y moneda.
-- El alquiler cobrado por cuenta del propietario NO se factura como ingreso de la inmobiliaria:
-- se emite recibo y se liquida al propietario descontando honorarios de administración (validar con contador).

CREATE TABLE indices (
  id           SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo       VARCHAR(20)       NOT NULL,
  nombre       VARCHAR(80)       NOT NULL,
  fuente       VARCHAR(120)      NULL,
  periodicidad ENUM('diaria','mensual') NOT NULL,
  carga        ENUM('automatica','manual') NOT NULL DEFAULT 'manual',
  activo       TINYINT(1)        NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_indices_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO indices (codigo, nombre, fuente, periodicidad, carga) VALUES
 ('icl',         'Índice para Contratos de Locación', 'BCRA', 'diaria', 'automatica'),
 ('ipc',         'Índice de Precios al Consumidor', 'INDEC', 'mensual', 'automatica'),
 ('cvs',         'Coeficiente de Variación Salarial', 'INDEC', 'mensual', 'manual'),
 ('casa_propia', 'Coeficiente Casa Propia', 'Ministerio de Desarrollo Territorial y Hábitat', 'mensual', 'manual');

CREATE TABLE indices_valores (
  indice_id    SMALLINT UNSIGNED NOT NULL,
  fecha        DATE              NOT NULL COMMENT 'Día (diarios) o primer día del mes (mensuales)',
  valor        DECIMAL(18,6)     NOT NULL,
  cargado_por  BIGINT UNSIGNED   NULL COMMENT 'NULL = carga automática',
  creado_en    DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (indice_id, fecha),
  CONSTRAINT ck_indices_valores CHECK (valor > 0),
  CONSTRAINT fk_indices_valores_indice FOREIGN KEY (indice_id) REFERENCES indices (id),
  CONSTRAINT fk_indices_valores_usuario FOREIGN KEY (cargado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE contratos_alquiler (
  id                     BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  propiedad_id           BIGINT UNSIGNED   NOT NULL,
  operacion_id           BIGINT UNSIGNED   NULL COMMENT 'Cierre que originó el contrato, si pasó por el CRM',
  tipo                   ENUM('vivienda','comercial','temporario','otro') NOT NULL DEFAULT 'vivienda',
  fecha_inicio           DATE              NOT NULL,
  fecha_fin              DATE              NOT NULL,
  monto_inicial          DECIMAL(14,2)     NOT NULL,
  moneda                 CHAR(3)           NOT NULL DEFAULT 'ARS',
  indice_id              SMALLINT UNSIGNED NULL COMMENT 'NULL = sin ajuste o porcentaje fijo',
  ajuste_porcentaje_fijo DECIMAL(6,2)      NULL,
  ajuste_cada_meses      TINYINT UNSIGNED  NULL,
  dia_vencimiento        TINYINT UNSIGNED  NOT NULL DEFAULT 10,
  punitorio_diario_pct   DECIMAL(6,3)      NULL,
  deposito_monto         DECIMAL(14,2)     NULL,
  deposito_moneda        CHAR(3)           NULL,
  administra_inmobiliaria TINYINT(1)       NOT NULL DEFAULT 1 COMMENT '0 = solo se intermedió la locación',
  honorarios_admin_pct   DECIMAL(5,2)      NULL COMMENT 'Se descuenta en la liquidación al propietario',
  estado                 ENUM('borrador','vigente','rescindido','finalizado','renovado') NOT NULL DEFAULT 'borrador',
  renovado_de_id         BIGINT UNSIGNED   NULL,
  documento_id           BIGINT UNSIGNED   NULL,
  creado_por             BIGINT UNSIGNED   NULL,
  creado_en              DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en         DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  vigente_clave          BIGINT UNSIGNED GENERATED ALWAYS AS (IF(estado = 'vigente', propiedad_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_contratos_vigente (vigente_clave) COMMENT 'Un contrato vigente por propiedad',
  KEY ix_contratos_fin (estado, fecha_fin),
  CONSTRAINT ck_contratos_fechas CHECK (fecha_fin > fecha_inicio),
  CONSTRAINT ck_contratos_monto CHECK (monto_inicial > 0),
  CONSTRAINT ck_contratos_moneda CHECK (moneda IN ('ARS','USD') AND (deposito_moneda IS NULL OR deposito_moneda IN ('ARS','USD'))),
  CONSTRAINT ck_contratos_dia CHECK (dia_vencimiento BETWEEN 1 AND 28),
  CONSTRAINT ck_contratos_ajuste CHECK (
    (indice_id IS NULL AND ajuste_porcentaje_fijo IS NULL AND ajuste_cada_meses IS NULL) OR
    (ajuste_cada_meses BETWEEN 1 AND 36 AND NOT (indice_id IS NOT NULL AND ajuste_porcentaje_fijo IS NOT NULL))),
  CONSTRAINT fk_contratos_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_contratos_operacion FOREIGN KEY (operacion_id) REFERENCES operaciones (id),
  CONSTRAINT fk_contratos_indice FOREIGN KEY (indice_id) REFERENCES indices (id),
  CONSTRAINT fk_contratos_renovado FOREIGN KEY (renovado_de_id) REFERENCES contratos_alquiler (id),
  CONSTRAINT fk_contratos_documento FOREIGN KEY (documento_id) REFERENCES documentos_generados (id),
  CONSTRAINT fk_contratos_usuario FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE contrato_partes (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  contrato_id       BIGINT UNSIGNED NOT NULL,
  persona_id        BIGINT UNSIGNED NOT NULL,
  rol               ENUM('locador','locatario','garante','administrador') NOT NULL,
  porcentaje        DECIMAL(5,2)    NULL COMMENT 'Participación del locador en la liquidación',
  PRIMARY KEY (id),
  UNIQUE KEY uq_contrato_partes (contrato_id, persona_id, rol),
  CONSTRAINT ck_contrato_partes_pct CHECK (porcentaje IS NULL OR (porcentaje > 0 AND porcentaje <= 100)),
  CONSTRAINT fk_contrato_partes_contrato FOREIGN KEY (contrato_id) REFERENCES contratos_alquiler (id),
  CONSTRAINT fk_contrato_partes_persona FOREIGN KEY (persona_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE garantias (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  contrato_id    BIGINT UNSIGNED NOT NULL,
  tipo           ENUM('propietaria','seguro_caucion','recibo_sueldo','aval_bancario','otra') NOT NULL,
  garante_id     BIGINT UNSIGNED NULL COMMENT 'personas.id',
  detalle        VARCHAR(500)    NULL COMMENT 'Inmueble, aseguradora y póliza, etc.',
  vence_en       DATE            NULL,
  PRIMARY KEY (id),
  KEY ix_garantias_contrato (contrato_id),
  CONSTRAINT fk_garantias_contrato FOREIGN KEY (contrato_id) REFERENCES contratos_alquiler (id),
  CONSTRAINT fk_garantias_garante FOREIGN KEY (garante_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Historial de ajustes aplicados (cálculo congelado: valores del índice y fechas usadas).
CREATE TABLE contrato_ajustes (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  contrato_id       BIGINT UNSIGNED NOT NULL,
  vigente_desde     DATE            NOT NULL,
  monto_anterior    DECIMAL(14,2)   NOT NULL,
  monto_nuevo       DECIMAL(14,2)   NOT NULL,
  indice_inicial    DECIMAL(18,6)   NULL,
  indice_final      DECIMAL(18,6)   NULL,
  coeficiente       DECIMAL(12,6)   NOT NULL,
  manual            TINYINT(1)      NOT NULL DEFAULT 0,
  notificado_en     DATETIME(3)     NULL COMMENT 'Aviso al inquilino y al propietario',
  aplicado_por      BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_contrato_ajustes (contrato_id, vigente_desde),
  CONSTRAINT ck_contrato_ajustes CHECK (monto_nuevo > 0 AND coeficiente > 0),
  CONSTRAINT fk_contrato_ajustes_contrato FOREIGN KEY (contrato_id) REFERENCES contratos_alquiler (id),
  CONSTRAINT fk_contrato_ajustes_usuario FOREIGN KEY (aplicado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE cuotas_alquiler (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  contrato_id       BIGINT UNSIGNED NOT NULL,
  periodo           CHAR(7)         NOT NULL COMMENT 'AAAA-MM',
  vencimiento       DATE            NOT NULL,
  moneda            CHAR(3)         NOT NULL,
  total             DECIMAL(14,2)   NOT NULL DEFAULT 0,
  cobrado           DECIMAL(14,2)   NOT NULL DEFAULT 0,
  estado            ENUM('pendiente','parcial','cobrada','vencida','anulada') NOT NULL DEFAULT 'pendiente',
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_cuotas_periodo (contrato_id, periodo),
  KEY ix_cuotas_vencimiento (estado, vencimiento),
  CONSTRAINT ck_cuotas_periodo CHECK (REGEXP_LIKE(periodo, '^[0-9]{4}-(0[1-9]|1[0-2])$')),
  CONSTRAINT ck_cuotas_montos CHECK (total >= 0 AND cobrado >= 0),
  CONSTRAINT ck_cuotas_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_cuotas_contrato FOREIGN KEY (contrato_id) REFERENCES contratos_alquiler (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Conceptos de la cuota: alquiler, expensas, impuestos a cargo del inquilino, punitorios, etc.
CREATE TABLE cuota_items (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cuota_id          BIGINT UNSIGNED NOT NULL,
  concepto          ENUM('alquiler','expensas','abl','agua','luz','gas','punitorio','honorarios','otro') NOT NULL,
  descripcion       VARCHAR(200)    NULL,
  monto             DECIMAL(14,2)   NOT NULL,
  a_favor_de        ENUM('propietario','inmobiliaria','tercero') NOT NULL DEFAULT 'propietario',
  PRIMARY KEY (id),
  KEY ix_cuota_items (cuota_id),
  CONSTRAINT fk_cuota_items_cuota FOREIGN KEY (cuota_id) REFERENCES cuotas_alquiler (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE links_pago
  ADD CONSTRAINT fk_links_pago_cuota FOREIGN KEY (cuota_alquiler_id) REFERENCES cuotas_alquiler (id);

-- Cobranza al inquilino: genera recibo (documentos_generados) en lugar de factura.
CREATE TABLE cobranzas_alquiler (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cuota_id          BIGINT UNSIGNED NOT NULL,
  fecha             DATE            NOT NULL,
  monto             DECIMAL(14,2)   NOT NULL,
  moneda            CHAR(3)         NOT NULL,
  medio             ENUM('efectivo','transferencia','mercadopago','cheque','otro') NOT NULL,
  referencia        VARCHAR(120)    NULL,
  link_pago_id      BIGINT UNSIGNED NULL,
  mp_pago_id        VARCHAR(40)     NULL,
  recibo_id         BIGINT UNSIGNED NULL COMMENT 'documentos_generados (recibo con la marca)',
  estado            ENUM('confirmada','anulada') NOT NULL DEFAULT 'confirmada',
  registrado_por    BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_cobranzas_mp (mp_pago_id),
  KEY ix_cobranzas_cuota (cuota_id),
  CONSTRAINT ck_cobranzas_monto CHECK (monto > 0),
  CONSTRAINT ck_cobranzas_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_cobranzas_cuota FOREIGN KEY (cuota_id) REFERENCES cuotas_alquiler (id),
  CONSTRAINT fk_cobranzas_link FOREIGN KEY (link_pago_id) REFERENCES links_pago (id),
  CONSTRAINT fk_cobranzas_recibo FOREIGN KEY (recibo_id) REFERENCES documentos_generados (id),
  CONSTRAINT fk_cobranzas_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Gastos de la propiedad pagados por la inmobiliaria o a descontar al propietario.
CREATE TABLE gastos_propiedad (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id      BIGINT UNSIGNED NOT NULL,
  contrato_id       BIGINT UNSIGNED NULL,
  fecha             DATE            NOT NULL,
  concepto          VARCHAR(200)    NOT NULL,
  proveedor         VARCHAR(120)    NULL,
  monto             DECIMAL(14,2)   NOT NULL,
  moneda            CHAR(3)         NOT NULL,
  a_cargo_de        ENUM('propietario','inquilino','inmobiliaria') NOT NULL,
  comprobante_url   VARCHAR(500)    NULL,
  liquidado         TINYINT(1)      NOT NULL DEFAULT 0,
  registrado_por    BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_gastos_propiedad (propiedad_id, fecha),
  CONSTRAINT ck_gastos_monto CHECK (monto > 0),
  CONSTRAINT ck_gastos_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_gastos_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_gastos_contrato FOREIGN KEY (contrato_id) REFERENCES contratos_alquiler (id),
  CONSTRAINT fk_gastos_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Liquidación al propietario: lo cobrado menos honorarios de administración y gastos a su cargo.
CREATE TABLE liquidaciones_propietario (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propietario_id    BIGINT UNSIGNED NOT NULL COMMENT 'personas.id',
  contrato_id       BIGINT UNSIGNED NOT NULL,
  periodo           CHAR(7)         NOT NULL,
  moneda            CHAR(3)         NOT NULL,
  total_cobrado     DECIMAL(14,2)   NOT NULL DEFAULT 0,
  total_descuentos  DECIMAL(14,2)   NOT NULL DEFAULT 0,
  neto              DECIMAL(14,2)   NOT NULL DEFAULT 0,
  estado            ENUM('borrador','aprobada','pagada','anulada') NOT NULL DEFAULT 'borrador',
  factura_honorarios_id BIGINT UNSIGNED NULL COMMENT 'Factura de los honorarios de administración',
  documento_id      BIGINT UNSIGNED NULL,
  pagada_en         DATETIME(3)     NULL,
  referencia_pago   VARCHAR(120)    NULL,
  preparada_por     BIGINT UNSIGNED NULL,
  aprobada_por      BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_liq_prop (contrato_id, propietario_id, periodo),
  CONSTRAINT ck_liq_prop_periodo CHECK (REGEXP_LIKE(periodo, '^[0-9]{4}-(0[1-9]|1[0-2])$')),
  CONSTRAINT ck_liq_prop_neto CHECK (neto = total_cobrado - total_descuentos),
  CONSTRAINT ck_liq_prop_separacion CHECK (aprobada_por IS NULL OR preparada_por IS NULL OR aprobada_por <> preparada_por),
  CONSTRAINT ck_liq_prop_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_liq_prop_persona FOREIGN KEY (propietario_id) REFERENCES personas (id),
  CONSTRAINT fk_liq_prop_contrato FOREIGN KEY (contrato_id) REFERENCES contratos_alquiler (id),
  CONSTRAINT fk_liq_prop_factura FOREIGN KEY (factura_honorarios_id) REFERENCES facturas (id),
  CONSTRAINT fk_liq_prop_documento FOREIGN KEY (documento_id) REFERENCES documentos_generados (id),
  CONSTRAINT fk_liq_prop_preparada FOREIGN KEY (preparada_por) REFERENCES usuarios (id),
  CONSTRAINT fk_liq_prop_aprobada FOREIGN KEY (aprobada_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE liquidacion_propietario_items (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  liquidacion_id    BIGINT UNSIGNED NOT NULL,
  tipo              ENUM('cobranza','honorarios_admin','gasto','ajuste') NOT NULL,
  cobranza_id       BIGINT UNSIGNED NULL,
  gasto_id          BIGINT UNSIGNED NULL,
  descripcion       VARCHAR(300)    NOT NULL,
  monto             DECIMAL(14,2)   NOT NULL COMMENT 'Positivo a favor del propietario, negativo descuento',
  PRIMARY KEY (id),
  KEY ix_liq_prop_items (liquidacion_id),
  CONSTRAINT fk_liq_prop_items_liq FOREIGN KEY (liquidacion_id) REFERENCES liquidaciones_propietario (id),
  CONSTRAINT fk_liq_prop_items_cobranza FOREIGN KEY (cobranza_id) REFERENCES cobranzas_alquiler (id),
  CONSTRAINT fk_liq_prop_items_gasto FOREIGN KEY (gasto_id) REFERENCES gastos_propiedad (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
