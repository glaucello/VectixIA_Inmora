-- VectixIA Inmora · 010 · Facturación electrónica ARCA y cobros (Fase 4)
-- O-10: Factura, Nota de Débito y Nota de Crédito A/B/C desde el inicio; M y FCE MiPyME catalogadas
-- pero deshabilitadas hasta una fase posterior. Letra automática según emisor y receptor; IVA por ítem;
-- Régimen de Transparencia Fiscal (Ley 27.743) en comprobantes B a consumidor final; percepciones de IIBB;
-- facturas en USD con la cotización de ARCA.
-- Se facturan los HONORARIOS. El alquiler cobrado por cuenta del propietario va con recibo y liquidación
-- (migración 011), pendiente de validar con un contador.
-- Códigos ARCA: verificar contra FEParamGetTiposCbte / FEParamGetCondicionIvaReceptor / FEParamGetTiposIva
-- en homologación antes de la Fase 4. Estas tablas se sincronizan desde ARCA; las semillas son el punto de partida.

CREATE TABLE condiciones_iva (
  id           SMALLINT UNSIGNED NOT NULL COMMENT 'Código ARCA',
  nombre       VARCHAR(80)       NOT NULL,
  letras_receptor VARCHAR(10)    NOT NULL COMMENT 'Letras que puede recibir si el emisor es Responsable Inscripto',
  activa       TINYINT(1)        NOT NULL DEFAULT 1,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO condiciones_iva (id, nombre, letras_receptor) VALUES
 (1,  'IVA Responsable Inscripto', 'A,M'),
 (4,  'IVA Sujeto Exento', 'B'),
 (5,  'Consumidor Final', 'B'),
 (6,  'Responsable Monotributo', 'A,B'),
 (7,  'Sujeto No Categorizado', 'B'),
 (8,  'Proveedor del Exterior', 'B'),
 (9,  'Cliente del Exterior', 'B'),
 (10, 'IVA Liberado – Ley 19.640', 'B'),
 (13, 'Monotributista Social', 'A,B'),
 (15, 'IVA No Alcanzado', 'B'),
 (16, 'Monotributo Trabajador Independiente Promovido', 'A,B');

ALTER TABLE personas
  ADD CONSTRAINT fk_personas_condicion_iva FOREIGN KEY (condicion_iva_id) REFERENCES condiciones_iva (id);

CREATE TABLE tipos_comprobante (
  id           SMALLINT UNSIGNED NOT NULL COMMENT 'Código ARCA',
  clase        ENUM('factura','nota_debito','nota_credito','recibo') NOT NULL,
  letra        ENUM('A','B','C','M') NOT NULL,
  es_fce       TINYINT(1)        NOT NULL DEFAULT 0 COMMENT 'Factura de Crédito Electrónica MiPyME',
  nombre       VARCHAR(80)       NOT NULL,
  habilitado   TINYINT(1)        NOT NULL DEFAULT 1 COMMENT 'M y FCE quedan deshabilitados hasta su fase',
  PRIMARY KEY (id),
  UNIQUE KEY uq_tipos_comprobante (clase, letra, es_fce)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO tipos_comprobante (id, clase, letra, es_fce, nombre, habilitado) VALUES
 (1,   'factura',      'A', 0, 'Factura A', 1),
 (2,   'nota_debito',  'A', 0, 'Nota de Débito A', 1),
 (3,   'nota_credito', 'A', 0, 'Nota de Crédito A', 1),
 (4,   'recibo',       'A', 0, 'Recibo A', 0),
 (6,   'factura',      'B', 0, 'Factura B', 1),
 (7,   'nota_debito',  'B', 0, 'Nota de Débito B', 1),
 (8,   'nota_credito', 'B', 0, 'Nota de Crédito B', 1),
 (9,   'recibo',       'B', 0, 'Recibo B', 0),
 (11,  'factura',      'C', 0, 'Factura C', 1),
 (12,  'nota_debito',  'C', 0, 'Nota de Débito C', 1),
 (13,  'nota_credito', 'C', 0, 'Nota de Crédito C', 1),
 (15,  'recibo',       'C', 0, 'Recibo C', 0),
 (51,  'factura',      'M', 0, 'Factura M', 0),
 (52,  'nota_debito',  'M', 0, 'Nota de Débito M', 0),
 (53,  'nota_credito', 'M', 0, 'Nota de Crédito M', 0),
 (201, 'factura',      'A', 1, 'Factura de Crédito Electrónica MiPyME A', 0),
 (202, 'nota_debito',  'A', 1, 'Nota de Débito Electrónica MiPyME A', 0),
 (203, 'nota_credito', 'A', 1, 'Nota de Crédito Electrónica MiPyME A', 0),
 (206, 'factura',      'B', 1, 'Factura de Crédito Electrónica MiPyME B', 0),
 (207, 'nota_debito',  'B', 1, 'Nota de Débito Electrónica MiPyME B', 0),
 (208, 'nota_credito', 'B', 1, 'Nota de Crédito Electrónica MiPyME B', 0),
 (211, 'factura',      'C', 1, 'Factura de Crédito Electrónica MiPyME C', 0),
 (212, 'nota_debito',  'C', 1, 'Nota de Débito Electrónica MiPyME C', 0),
 (213, 'nota_credito', 'C', 1, 'Nota de Crédito Electrónica MiPyME C', 0);

CREATE TABLE alicuotas_iva (
  id          SMALLINT UNSIGNED NOT NULL COMMENT 'Código ARCA',
  porcentaje  DECIMAL(5,2)      NOT NULL,
  nombre      VARCHAR(20)       NOT NULL,
  activa      TINYINT(1)        NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_alicuotas_porcentaje (porcentaje)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO alicuotas_iva (id, porcentaje, nombre) VALUES
 (3, 0.00, '0%'), (9, 2.50, '2,5%'), (8, 5.00, '5%'), (4, 10.50, '10,5%'), (5, 21.00, '21%'), (6, 27.00, '27%');

CREATE TABLE tipos_tributo (
  id          SMALLINT UNSIGNED NOT NULL COMMENT 'Código ARCA',
  nombre      VARCHAR(80)       NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO tipos_tributo (id, nombre) VALUES
 (1, 'Impuestos nacionales'), (2, 'Impuestos provinciales'), (3, 'Impuestos municipales'),
 (4, 'Impuestos internos'), (5, 'Ingresos Brutos'), (6, 'Percepción de IVA'),
 (7, 'Percepción de Ingresos Brutos'), (8, 'Percepciones por impuestos municipales'),
 (9, 'Otras percepciones'), (99, 'Otro');

-- Datos fiscales del emisor (la inmobiliaria). Una sola fila.
CREATE TABLE configuracion_fiscal (
  id                     TINYINT UNSIGNED NOT NULL,
  cuit                   CHAR(11)          NULL,
  razon_social           VARCHAR(160)      NULL,
  condicion_iva_id       SMALLINT UNSIGNED NULL COMMENT '1 RI, 6 Monotributo, 4 Exento',
  ingresos_brutos        VARCHAR(30)       NULL COMMENT 'Número o "Convenio Multilateral"',
  inicio_actividades     DATE              NULL,
  domicilio_fiscal       VARCHAR(250)      NULL,
  ambiente               ENUM('homologacion','produccion') NOT NULL DEFAULT 'homologacion',
  agente_percepcion_iibb TINYINT(1)        NOT NULL DEFAULT 0,
  percepcion_iibb_pct    DECIMAL(5,2)      NULL COMMENT 'Alícuota por defecto; el padrón provincial puede fijar otra',
  habilitada             TINYINT(1)        NOT NULL DEFAULT 0 COMMENT 'Se activa tras probar en homologación',
  actualizado_en         DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT ck_conf_fiscal_unica CHECK (id = 1),
  CONSTRAINT ck_conf_fiscal_cuit CHECK (cuit IS NULL OR REGEXP_LIKE(cuit, '^[0-9]{11}$')),
  CONSTRAINT fk_conf_fiscal_condicion FOREIGN KEY (condicion_iva_id) REFERENCES condiciones_iva (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO configuracion_fiscal (id) VALUES (1);

CREATE TABLE puntos_venta (
  id              SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  numero          SMALLINT UNSIGNED NOT NULL COMMENT 'Punto de venta dado de alta en ARCA (Web Services)',
  sucursal_id     BIGINT UNSIGNED   NULL,
  descripcion     VARCHAR(80)       NULL,
  activo          TINYINT(1)        NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_puntos_venta_numero (numero),
  CONSTRAINT ck_puntos_venta_numero CHECK (numero BETWEEN 1 AND 99998),
  CONSTRAINT fk_puntos_venta_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Certificado WSAA. La clave privada se guarda cifrada con la clave maestra del servidor (nunca en claro).
CREATE TABLE arca_certificados (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  ambiente        ENUM('homologacion','produccion') NOT NULL,
  alias           VARCHAR(60)     NOT NULL,
  certificado_pem TEXT            NOT NULL,
  clave_cifrada   VARBINARY(4096) NOT NULL,
  vence_en        DATETIME(3)     NOT NULL,
  activo          TINYINT(1)      NOT NULL DEFAULT 1,
  cargado_por     BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  activo_clave    VARCHAR(12) GENERATED ALWAYS AS (IF(activo = 1, ambiente, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_arca_cert_activo (activo_clave) COMMENT 'Un certificado activo por ambiente',
  CONSTRAINT fk_arca_cert_usuario FOREIGN KEY (cargado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Ticket de acceso WSAA en caché (dura 12 h).
CREATE TABLE arca_tickets (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  servicio    VARCHAR(40)     NOT NULL COMMENT 'wsfe, ws_sr_padron_a13',
  ambiente    ENUM('homologacion','produccion') NOT NULL,
  token       TEXT            NOT NULL,
  firma       TEXT            NOT NULL,
  expira_en   DATETIME(3)     NOT NULL,
  creado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_arca_tickets (servicio, ambiente)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE facturas (
  id                      BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  punto_venta_id          SMALLINT UNSIGNED NOT NULL,
  tipo_comprobante_id     SMALLINT UNSIGNED NOT NULL,
  numero                  INT UNSIGNED      NULL COMMENT 'Lo asigna el último autorizado + 1 al pedir el CAE',
  fecha_emision           DATE              NOT NULL,
  concepto                TINYINT UNSIGNED  NOT NULL DEFAULT 2 COMMENT '1 productos, 2 servicios, 3 ambos',
  servicio_desde          DATE              NULL,
  servicio_hasta          DATE              NULL,
  vencimiento_pago        DATE              NULL,
  -- Receptor: referencia y copia congelada al emitir.
  receptor_id             BIGINT UNSIGNED   NULL COMMENT 'personas.id',
  receptor_doc_tipo       SMALLINT UNSIGNED NOT NULL COMMENT '80 CUIT, 86 CUIL, 96 DNI, 99 sin identificar',
  receptor_doc_nro        VARCHAR(20)       NOT NULL,
  receptor_nombre         VARCHAR(160)      NOT NULL,
  receptor_domicilio      VARCHAR(250)      NULL,
  receptor_condicion_iva_id SMALLINT UNSIGNED NOT NULL,
  moneda                  CHAR(3)           NOT NULL DEFAULT 'ARS',
  cotizacion              DECIMAL(18,6)     NOT NULL DEFAULT 1 COMMENT 'Pesos por unidad; en USD, la de ARCA (FEParamGetCotizacion)',
  importe_neto_gravado    DECIMAL(14,2)     NOT NULL DEFAULT 0,
  importe_no_gravado      DECIMAL(14,2)     NOT NULL DEFAULT 0,
  importe_exento          DECIMAL(14,2)     NOT NULL DEFAULT 0,
  importe_iva             DECIMAL(14,2)     NOT NULL DEFAULT 0,
  importe_tributos        DECIMAL(14,2)     NOT NULL DEFAULT 0,
  importe_total           DECIMAL(14,2)     NOT NULL,
  -- Transparencia Fiscal (Ley 27.743): impuestos contenidos informados en comprobantes B a consumidor final.
  transparencia_iva       DECIMAL(14,2)     NULL,
  transparencia_otros     DECIMAL(14,2)     NULL,
  estado                  ENUM('borrador','enviando','autorizada','rechazada') NOT NULL DEFAULT 'borrador',
  cae                     CHAR(14)          NULL,
  cae_vencimiento         DATE              NULL,
  observaciones_arca      JSON              NULL,
  origen                  ENUM('honorario','alquiler','manual') NOT NULL DEFAULT 'manual',
  cobrada                 DECIMAL(14,2)     NOT NULL DEFAULT 0,
  documento_id            BIGINT UNSIGNED   NULL COMMENT 'PDF con la marca y el QR de ARCA',
  emitida_por             BIGINT UNSIGNED   NULL,
  creado_en               DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en          DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_facturas_numero (punto_venta_id, tipo_comprobante_id, numero),
  UNIQUE KEY uq_facturas_cae (cae),
  KEY ix_facturas_receptor (receptor_id, fecha_emision),
  KEY ix_facturas_estado (estado, fecha_emision),
  CONSTRAINT ck_facturas_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT ck_facturas_cotizacion CHECK (cotizacion > 0 AND (moneda <> 'ARS' OR cotizacion = 1)),
  CONSTRAINT ck_facturas_concepto CHECK (concepto IN (1,2,3)),
  CONSTRAINT ck_facturas_servicio CHECK (concepto = 1 OR (servicio_desde IS NOT NULL AND servicio_hasta IS NOT NULL AND vencimiento_pago IS NOT NULL AND servicio_hasta >= servicio_desde)),
  CONSTRAINT ck_facturas_total CHECK (importe_total = importe_neto_gravado + importe_no_gravado + importe_exento + importe_iva + importe_tributos),
  CONSTRAINT ck_facturas_importes CHECK (importe_neto_gravado >= 0 AND importe_no_gravado >= 0 AND importe_exento >= 0 AND importe_iva >= 0 AND importe_tributos >= 0 AND cobrada >= 0),
  CONSTRAINT ck_facturas_autorizada CHECK (estado <> 'autorizada' OR (numero IS NOT NULL AND cae IS NOT NULL AND cae_vencimiento IS NOT NULL)),
  CONSTRAINT fk_facturas_pv FOREIGN KEY (punto_venta_id) REFERENCES puntos_venta (id),
  CONSTRAINT fk_facturas_tipo FOREIGN KEY (tipo_comprobante_id) REFERENCES tipos_comprobante (id),
  CONSTRAINT fk_facturas_receptor FOREIGN KEY (receptor_id) REFERENCES personas (id),
  CONSTRAINT fk_facturas_condicion FOREIGN KEY (receptor_condicion_iva_id) REFERENCES condiciones_iva (id),
  CONSTRAINT fk_facturas_documento FOREIGN KEY (documento_id) REFERENCES documentos_generados (id),
  CONSTRAINT fk_facturas_usuario FOREIGN KEY (emitida_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Ítems con IVA por línea. En comprobantes C la alícuota queda NULL (no se discrimina IVA).
CREATE TABLE factura_items (
  id              BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  factura_id      BIGINT UNSIGNED   NOT NULL,
  orden           SMALLINT UNSIGNED NOT NULL,
  descripcion     VARCHAR(300)      NOT NULL,
  cantidad        DECIMAL(12,3)     NOT NULL DEFAULT 1,
  precio_unitario DECIMAL(14,2)     NOT NULL COMMENT 'Sin IVA en A/M; final en B y C',
  bonificacion    DECIMAL(14,2)     NOT NULL DEFAULT 0,
  tratamiento     ENUM('gravado','no_gravado','exento') NOT NULL DEFAULT 'gravado',
  alicuota_iva_id SMALLINT UNSIGNED NULL,
  importe_neto    DECIMAL(14,2)     NOT NULL,
  importe_iva     DECIMAL(14,2)     NOT NULL DEFAULT 0,
  honorario_id    BIGINT UNSIGNED   NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_factura_items_orden (factura_id, orden),
  CONSTRAINT ck_factura_items_cantidad CHECK (cantidad > 0 AND bonificacion >= 0),
  CONSTRAINT ck_factura_items_alicuota CHECK (tratamiento = 'gravado' OR alicuota_iva_id IS NULL),
  CONSTRAINT fk_factura_items_factura FOREIGN KEY (factura_id) REFERENCES facturas (id),
  CONSTRAINT fk_factura_items_alicuota FOREIGN KEY (alicuota_iva_id) REFERENCES alicuotas_iva (id),
  CONSTRAINT fk_factura_items_honorario FOREIGN KEY (honorario_id) REFERENCES honorarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Totales de IVA por alícuota (lo que se envía a ARCA en el arreglo Iva).
CREATE TABLE factura_iva (
  factura_id       BIGINT UNSIGNED   NOT NULL,
  alicuota_iva_id  SMALLINT UNSIGNED NOT NULL,
  base_imponible   DECIMAL(14,2)     NOT NULL,
  importe          DECIMAL(14,2)     NOT NULL,
  PRIMARY KEY (factura_id, alicuota_iva_id),
  CONSTRAINT fk_factura_iva_factura FOREIGN KEY (factura_id) REFERENCES facturas (id),
  CONSTRAINT fk_factura_iva_alicuota FOREIGN KEY (alicuota_iva_id) REFERENCES alicuotas_iva (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tributos y percepciones (por ejemplo, percepción de IIBB).
CREATE TABLE factura_tributos (
  id               BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  factura_id       BIGINT UNSIGNED   NOT NULL,
  tipo_tributo_id  SMALLINT UNSIGNED NOT NULL,
  descripcion      VARCHAR(80)       NOT NULL,
  jurisdiccion     VARCHAR(40)       NULL COMMENT 'Provincia, en percepciones de IIBB',
  base_imponible   DECIMAL(14,2)     NOT NULL,
  alicuota         DECIMAL(6,3)      NOT NULL,
  importe          DECIMAL(14,2)     NOT NULL,
  PRIMARY KEY (id),
  KEY ix_factura_tributos (factura_id),
  CONSTRAINT fk_factura_tributos_factura FOREIGN KEY (factura_id) REFERENCES facturas (id),
  CONSTRAINT fk_factura_tributos_tipo FOREIGN KEY (tipo_tributo_id) REFERENCES tipos_tributo (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Comprobantes asociados: toda nota de crédito o débito referencia la factura que ajusta.
CREATE TABLE factura_asociados (
  factura_id           BIGINT UNSIGNED NOT NULL,
  asociado_factura_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (factura_id, asociado_factura_id),
  CONSTRAINT ck_factura_asociados_distinta CHECK (factura_id <> asociado_factura_id),
  CONSTRAINT fk_factura_asoc_factura FOREIGN KEY (factura_id) REFERENCES facturas (id),
  CONSTRAINT fk_factura_asoc_asociado FOREIGN KEY (asociado_factura_id) REFERENCES facturas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Registro de llamadas a ARCA (sin token ni firma; para soporte y auditoría).
CREATE TABLE arca_registro (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  servicio      VARCHAR(40)     NOT NULL,
  metodo        VARCHAR(60)     NOT NULL,
  ambiente      ENUM('homologacion','produccion') NOT NULL,
  factura_id    BIGINT UNSIGNED NULL,
  pedido        MEDIUMTEXT      NULL,
  respuesta     MEDIUMTEXT      NULL,
  resultado     ENUM('ok','rechazo','error') NOT NULL,
  duracion_ms   INT UNSIGNED    NULL,
  creado_en     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_arca_registro_factura (factura_id),
  KEY ix_arca_registro_fecha (creado_en),
  CONSTRAINT fk_arca_registro_factura FOREIGN KEY (factura_id) REFERENCES facturas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE honorarios
  ADD CONSTRAINT fk_honorarios_factura FOREIGN KEY (factura_id) REFERENCES facturas (id);

-- Mercado Pago Checkout Pro. Credenciales cifradas.
CREATE TABLE configuracion_mercadopago (
  id                    TINYINT UNSIGNED NOT NULL,
  habilitado            TINYINT(1)       NOT NULL DEFAULT 0,
  modo                  ENUM('prueba','produccion') NOT NULL DEFAULT 'prueba',
  access_token_cifrado  VARBINARY(1024)  NULL,
  public_key            VARCHAR(120)     NULL,
  webhook_secreto_cifrado VARBINARY(512) NULL,
  actualizado_en        DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT ck_conf_mp_unica CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO configuracion_mercadopago (id) VALUES (1);

-- Links de pago. La FK a cuotas_alquiler se agrega en la migración 011.
CREATE TABLE links_pago (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id        BIGINT UNSIGNED NOT NULL,
  concepto          VARCHAR(200)    NOT NULL,
  monto             DECIMAL(14,2)   NOT NULL,
  moneda            CHAR(3)         NOT NULL DEFAULT 'ARS',
  factura_id        BIGINT UNSIGNED NULL,
  honorario_id      BIGINT UNSIGNED NULL,
  cuota_alquiler_id BIGINT UNSIGNED NULL,
  preferencia_id    VARCHAR(80)     NULL COMMENT 'preference_id de Mercado Pago',
  url               VARCHAR(500)    NULL,
  estado            ENUM('pendiente','pagado','vencido','cancelado') NOT NULL DEFAULT 'pendiente',
  vence_en          DATETIME(3)     NULL,
  creado_por        BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_links_pago_preferencia (preferencia_id),
  KEY ix_links_pago_persona (persona_id, estado),
  CONSTRAINT ck_links_pago_monto CHECK (monto > 0),
  CONSTRAINT ck_links_pago_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_links_pago_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_links_pago_factura FOREIGN KEY (factura_id) REFERENCES facturas (id),
  CONSTRAINT fk_links_pago_honorario FOREIGN KEY (honorario_id) REFERENCES honorarios (id),
  CONSTRAINT fk_links_pago_usuario FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cobros de la inmobiliaria (honorarios y facturas). Un cobro se imputa a uno o varios conceptos.
CREATE TABLE cobros (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id       BIGINT UNSIGNED NOT NULL,
  fecha            DATE            NOT NULL,
  monto            DECIMAL(14,2)   NOT NULL,
  moneda           CHAR(3)         NOT NULL,
  medio            ENUM('efectivo','transferencia','mercadopago','cheque','otro') NOT NULL,
  referencia       VARCHAR(120)    NULL,
  link_pago_id     BIGINT UNSIGNED NULL,
  mp_pago_id       VARCHAR(40)     NULL COMMENT 'payment id de Mercado Pago (idempotencia del webhook)',
  estado           ENUM('confirmado','anulado') NOT NULL DEFAULT 'confirmado',
  registrado_por   BIGINT UNSIGNED NULL,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_cobros_mp (mp_pago_id),
  KEY ix_cobros_persona (persona_id, fecha),
  CONSTRAINT ck_cobros_monto CHECK (monto > 0),
  CONSTRAINT ck_cobros_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT fk_cobros_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_cobros_link FOREIGN KEY (link_pago_id) REFERENCES links_pago (id),
  CONSTRAINT fk_cobros_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Al imputar a un honorario se devenga la comisión en proporción (O-11).
CREATE TABLE cobro_imputaciones (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cobro_id      BIGINT UNSIGNED NOT NULL,
  factura_id    BIGINT UNSIGNED NULL,
  honorario_id  BIGINT UNSIGNED NULL,
  monto         DECIMAL(14,2)   NOT NULL,
  PRIMARY KEY (id),
  KEY ix_imputaciones_cobro (cobro_id),
  KEY ix_imputaciones_honorario (honorario_id),
  CONSTRAINT ck_imputaciones_destino CHECK (factura_id IS NOT NULL OR honorario_id IS NOT NULL),
  CONSTRAINT ck_imputaciones_monto CHECK (monto > 0),
  CONSTRAINT fk_imputaciones_cobro FOREIGN KEY (cobro_id) REFERENCES cobros (id),
  CONSTRAINT fk_imputaciones_factura FOREIGN KEY (factura_id) REFERENCES facturas (id),
  CONSTRAINT fk_imputaciones_honorario FOREIGN KEY (honorario_id) REFERENCES honorarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
