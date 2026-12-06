-- VectixIA Inmora · 002 · Configuración de la inmobiliaria, Manual de Marca y parámetros
-- Base: CRM VectixIA v3 (configuracion_agencia, 011 identidad_marca, 006 configuracion_smtp, 003 tipos_cambio).
-- Cambio central (O-14): identidad_marca pasa a tener versiones (borrador/publicada/archivada) y gobierna
-- el look & feel de TODO el sistema (portal, backoffice, correos, PDF, PWA, mapa), no solo los documentos.

CREATE TABLE configuracion_inmobiliaria (
  id                  TINYINT UNSIGNED NOT NULL,
  razon_social        VARCHAR(160)    NULL,
  nombre_fantasia     VARCHAR(120)    NULL,
  cuit                VARCHAR(13)     NULL COMMENT '20-12345678-9',
  domicilio_legal     VARCHAR(255)    NULL,
  telefono            VARCHAR(40)     NULL,
  whatsapp            VARCHAR(20)     NULL COMMENT 'E.164, para wa.me',
  email_contacto      VARCHAR(254)    NULL,
  sitio_dominio       VARCHAR(253)    NULL COMMENT 'Dominio público del portal',
  redes               JSON            NULL COMMENT '{"instagram": "...", "facebook": "...", ...}',
  texto_legal_pie     VARCHAR(1000)   NULL,
  politica_privacidad MEDIUMTEXT      NULL,
  politica_version    VARCHAR(20)     NULL COMMENT 'Versión vigente; se guarda en cada consentimiento',
  zona_horaria        VARCHAR(40)     NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  moneda_reportes     CHAR(3)         NOT NULL DEFAULT 'USD',
  tipo_cambio_referencia ENUM('mep','oficial_bna','manual') NOT NULL DEFAULT 'mep',
  actualizado_por     BIGINT UNSIGNED NULL,
  actualizado_en      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT ck_config_unica CHECK (id = 1),
  CONSTRAINT ck_config_moneda CHECK (moneda_reportes IN ('USD','ARS')),
  CONSTRAINT fk_config_usuario FOREIGN KEY (actualizado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO configuracion_inmobiliaria (id) VALUES (1);

-- Corredores / martilleros responsables (la matrícula va en el portal y en cada documento).
CREATE TABLE matriculados (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre        VARCHAR(120)    NOT NULL,
  matricula     VARCHAR(40)     NOT NULL,
  colegio       VARCHAR(120)    NULL COMMENT 'Colegio o registro que otorga la matrícula',
  jurisdiccion  VARCHAR(80)     NULL,
  principal     TINYINT(1)      NOT NULL DEFAULT 0 COMMENT 'El que figura por defecto en portal y documentos',
  usuario_id    BIGINT UNSIGNED NULL,
  activo        TINYINT(1)      NOT NULL DEFAULT 1,
  principal_clave TINYINT GENERATED ALWAYS AS (IF(principal = 1 AND activo = 1, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_matriculados_principal (principal_clave),
  CONSTRAINT fk_matriculados_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Catálogo curado de fuentes OFL autoalojadas (regla del CRM: no se suben fuentes propias).
CREATE TABLE fuentes_disponibles (
  clave           VARCHAR(30)  NOT NULL,
  nombre          VARCHAR(60)  NOT NULL,
  archivo_regular VARCHAR(80)  NOT NULL,
  archivo_semi    VARCHAR(80)  NOT NULL,
  archivo_negrita VARCHAR(80)  NOT NULL,
  licencia        VARCHAR(20)  NOT NULL DEFAULT 'OFL-1.1',
  activa          TINYINT(1)   NOT NULL DEFAULT 1,
  PRIMARY KEY (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO fuentes_disponibles (clave, nombre, archivo_regular, archivo_semi, archivo_negrita) VALUES
 ('inter','Inter','Inter_18pt-Regular.ttf','Inter_18pt-SemiBold.ttf','Inter_18pt-Bold.ttf'),
 ('sora','Sora','Sora-Regular.ttf','Sora-SemiBold.ttf','Sora-Bold.ttf'),
 ('roboto','Roboto','Roboto-Regular.ttf','Roboto-SemiBold.ttf','Roboto-Bold.ttf'),
 ('montserrat','Montserrat','Montserrat-Regular.ttf','Montserrat-SemiBold.ttf','Montserrat-Bold.ttf'),
 ('lato','Lato','Lato-Regular.ttf','Lato-Bold.ttf','Lato-Bold.ttf'),
 ('open-sans','Open Sans','OpenSans-Regular.ttf','OpenSans-SemiBold.ttf','OpenSans-Bold.ttf');

-- Manuales de marca. La inmobiliaria puede tener varios (p. ej. marca principal, campaña,
-- una propuesta nueva para comparar) y APLICA uno solo: la versión publicada del manual
-- aplicado genera los tokens de diseño de todo el sistema.
-- Regla de la aplicación: solo se aplica un manual que tenga una versión publicada.
-- Cambiar de manual = en una transacción, aplicado = 0 en el actual y 1 en el nuevo (queda en auditoría).
CREATE TABLE manuales_marca (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre          VARCHAR(80)     NOT NULL,
  descripcion     VARCHAR(255)    NULL,
  aplicado        TINYINT(1)      NOT NULL DEFAULT 0,
  archivado       TINYINT(1)      NOT NULL DEFAULT 0,
  aplicado_por    BIGINT UNSIGNED NULL,
  aplicado_en     DATETIME(3)     NULL,
  creado_por      BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  aplicado_clave  TINYINT GENERATED ALWAYS AS (IF(aplicado = 1, 1, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_manuales_nombre (nombre),
  UNIQUE KEY uq_manuales_aplicado (aplicado_clave),
  CONSTRAINT ck_manuales_aplicado CHECK (aplicado = 0 OR aplicado_en IS NOT NULL),
  CONSTRAINT ck_manuales_archivado CHECK (NOT (aplicado = 1 AND archivado = 1)),
  CONSTRAINT fk_manuales_aplicado_por FOREIGN KEY (aplicado_por) REFERENCES usuarios (id),
  CONSTRAINT fk_manuales_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Versiones de cada manual. Una sola publicada por manual; la del manual aplicado genera los tokens.
CREATE TABLE identidad_marca (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  manual_id             BIGINT UNSIGNED NOT NULL,
  version               INT UNSIGNED    NOT NULL COMMENT 'Correlativo dentro del manual',
  estado                ENUM('borrador','publicada','archivada') NOT NULL DEFAULT 'borrador',
  nombre_comercial      VARCHAR(80)     NOT NULL,
  eslogan               VARCHAR(120)    NULL,
  -- Paleta (#RRGGBB). El contraste AA se valida en la aplicación al guardar.
  color_primario        CHAR(7)         NOT NULL,
  color_secundario      CHAR(7)         NOT NULL,
  color_fondo           CHAR(7)         NOT NULL DEFAULT '#F1F5F9' COMMENT 'Fondo de página; tarjetas y paneles van en blanco',
  color_texto           CHAR(7)         NOT NULL,
  fuente_titulos        VARCHAR(30)     NOT NULL,
  fuente_texto          VARCHAR(30)     NOT NULL,
  -- Estilo de interfaz
  radio_bordes          ENUM('recto','suave','redondeado') NOT NULL DEFAULT 'suave',
  estilo_cabecera       ENUM('clara','oscura','color') NOT NULL DEFAULT 'clara',
  estilo_portada        ENUM('imagen','buscador','dividida') NOT NULL DEFAULT 'buscador',
  plantilla_documentos  ENUM('clasica','moderna','compacta') NOT NULL DEFAULT 'clasica',
  -- Archivos (rutas relativas a UPLOADS_DIR/marca; NULL = el incluido por defecto)
  logo_archivo          VARCHAR(255)    NULL,
  logo_negativo_archivo VARCHAR(255)    NULL COMMENT 'Para fondos oscuros',
  isotipo_archivo       VARCHAR(255)    NULL COMMENT 'Favicon, PWA y móvil',
  banner_archivo        VARCHAR(255)    NULL COMMENT 'Imagen de portada del portal',
  imagen_redes_archivo  VARCHAR(255)    NULL COMMENT 'Imagen por defecto para compartir (OG)',
  -- Marca de agua de las fotos
  marca_agua_activa     TINYINT(1)      NOT NULL DEFAULT 0,
  marca_agua_posicion   ENUM('inferior_derecha','inferior_izquierda','centro') NOT NULL DEFAULT 'inferior_derecha',
  marca_agua_opacidad   TINYINT UNSIGNED NOT NULL DEFAULT 40 COMMENT 'Porcentaje 10 a 90',
  -- Textos para documentos (heredado del CRM)
  condiciones_pago      VARCHAR(600)    NULL,
  datos_bancarios       VARCHAR(600)    NULL,
  leyenda_documentos    VARCHAR(300)    NULL,
  mostrar_desarrollado_por TINYINT(1)   NOT NULL DEFAULT 1 COMMENT 'Pie "Desarrollado por VectixIA Inmora"',
  creado_por            BIGINT UNSIGNED NULL,
  creado_en             DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  publicado_por         BIGINT UNSIGNED NULL,
  publicado_en          DATETIME(3)     NULL,
  actualizado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  publicada_clave       BIGINT UNSIGNED GENERATED ALWAYS AS (IF(estado = 'publicada', manual_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_marca_version (manual_id, version),
  UNIQUE KEY uq_marca_publicada (publicada_clave),
  CONSTRAINT ck_marca_colores CHECK (
        REGEXP_LIKE(color_primario,   '^#[0-9A-F]{6}$', 'c')
    AND REGEXP_LIKE(color_secundario, '^#[0-9A-F]{6}$', 'c')
    AND REGEXP_LIKE(color_fondo,      '^#[0-9A-F]{6}$', 'c')
    AND REGEXP_LIKE(color_texto,      '^#[0-9A-F]{6}$', 'c')),
  CONSTRAINT ck_marca_opacidad CHECK (marca_agua_opacidad BETWEEN 10 AND 90),
  CONSTRAINT ck_marca_publicada CHECK (estado <> 'publicada' OR publicado_en IS NOT NULL),
  CONSTRAINT fk_marca_manual FOREIGN KEY (manual_id) REFERENCES manuales_marca (id),
  CONSTRAINT fk_marca_fuente_titulos FOREIGN KEY (fuente_titulos) REFERENCES fuentes_disponibles (clave),
  CONSTRAINT fk_marca_fuente_texto FOREIGN KEY (fuente_texto) REFERENCES fuentes_disponibles (clave),
  CONSTRAINT fk_marca_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id),
  CONSTRAINT fk_marca_publicado_por FOREIGN KEY (publicado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tema por defecto = Manual de Marca de VectixIA (demo, clientes nuevos y respaldo), aplicado.
INSERT INTO manuales_marca (id, nombre, descripcion, aplicado, aplicado_en)
VALUES (1, 'VectixIA (por defecto)', 'Manual de Marca de VectixIA. Se usa hasta que la inmobiliaria cargue el suyo.', 1, CURRENT_TIMESTAMP(3));
INSERT INTO identidad_marca (manual_id, version, estado, nombre_comercial, eslogan, color_primario, color_secundario,
                             color_fondo, color_texto, fuente_titulos, fuente_texto, publicado_en)
VALUES (1, 1, 'publicada', 'VectixIA Inmora', 'Tu inmobiliaria, conectada y en control.',
        '#142B4A', '#16B8D4', '#F1F5F9', '#334155', 'sora', 'inter', CURRENT_TIMESTAMP(3));

-- Parámetros tipados (días de aviso, radios, umbrales). El código define las claves válidas.
CREATE TABLE parametros (
  clave           VARCHAR(60)     NOT NULL,
  valor           JSON            NOT NULL,
  descripcion     VARCHAR(255)    NULL,
  actualizado_por BIGINT UNSIGNED NULL,
  actualizado_en  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (clave),
  CONSTRAINT fk_parametros_usuario FOREIGN KEY (actualizado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO parametros (clave, valor, descripcion) VALUES
 ('autorizacion.dias_aviso',           JSON_ARRAY(30, 15, 5), 'Días antes del vencimiento de una autorización en que se avisa'),
 ('ubicacion.radio_aproximado_m',      CAST('300' AS JSON),   'Radio de desplazamiento del punto público aproximado'),
 ('termometro.dias_sin_actividad',     CAST('30' AS JSON),    'Días sin consultas ni visitas para marcar una propiedad'),
 ('termometro.vistas_por_consulta',    CAST('80' AS JSON),    'Vistas por consulta a partir de las que se sugiere revisar el precio'),
 ('crm.sla_primera_respuesta_min',     CAST('60' AS JSON),    'Minutos para el primer contacto con un lead'),
 ('crm.sla_reasignar_al_vencer',       CAST('false' AS JSON), 'Si vence el SLA, reasignar el lead además de avisar'),
 ('llaves.horas_devolucion',           CAST('24' AS JSON),    'Plazo por defecto para devolver una llave retirada'),
 ('comisiones.devengamiento',          CAST('"al_cobrar"' AS JSON), 'al_cobrar (por defecto) o al_cerrar'),
 ('matching.tolerancia_precio_pct',    CAST('10' AS JSON),    'Margen de precio aceptado en el matching'),
 ('matching.max_alertas_dia',          CAST('3' AS JSON),     'Alertas máximas por destinatario y día');

-- Tipos de cambio (ampliado: tipo de cotización y fuente). Nunca se recalcula lo ya aplicado.
CREATE TABLE tipos_cambio (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tipo            ENUM('mep','oficial_bna','arca','manual') NOT NULL,
  moneda_origen   CHAR(3)         NOT NULL DEFAULT 'USD',
  moneda_destino  CHAR(3)         NOT NULL DEFAULT 'ARS',
  tasa            DECIMAL(18,6)   NOT NULL COMMENT 'Unidades de destino por 1 unidad de origen',
  vigente_desde   DATE            NOT NULL,
  fuente          VARCHAR(80)     NOT NULL COMMENT 'Servicio o persona que la informó',
  automatico      TINYINT(1)      NOT NULL DEFAULT 1,
  cargado_por     BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_tipos_cambio_dia (tipo, moneda_origen, moneda_destino, vigente_desde, automatico),
  KEY ix_tipos_cambio_vigencia (tipo, moneda_origen, moneda_destino, vigente_desde),
  CONSTRAINT ck_tipos_cambio_tasa CHECK (tasa > 0),
  CONSTRAINT ck_tipos_cambio_monedas CHECK (moneda_origen = 'USD' AND moneda_destino = 'ARS'),
  CONSTRAINT fk_tipos_cambio_usuario FOREIGN KEY (cargado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE configuracion_smtp (
  id                TINYINT UNSIGNED NOT NULL,
  servidor          VARCHAR(255)    NULL,
  puerto            SMALLINT UNSIGNED NOT NULL DEFAULT 587,
  seguro            TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = TLS directo (465); 0 = STARTTLS (587)',
  usuario           VARCHAR(254)    NULL,
  clave             VARBINARY(512)  NULL COMMENT 'Cifrada (AES-256-GCM)',
  remitente_email   VARCHAR(254)    NULL,
  remitente_nombre  VARCHAR(120)    NULL,
  ultimo_estado     ENUM('sin_probar','ok','error') NOT NULL DEFAULT 'sin_probar',
  ultimo_resultado  VARCHAR(255)    NULL,
  ultimo_intento    DATETIME(3)     NULL,
  actualizado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT ck_smtp_unica CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO configuracion_smtp (id) VALUES (1);

CREATE TABLE configuracion_mapas (
  id                TINYINT UNSIGNED NOT NULL,
  proveedor         ENUM('maptiler','protomaps') NOT NULL DEFAULT 'maptiler',
  clave_api         VARBINARY(512)  NULL COMMENT 'Cifrada. MapTiler requiere clave pública restringida por dominio',
  estilo            VARCHAR(120)    NULL,
  centro_lat        DECIMAL(9,6)    NOT NULL DEFAULT -34.603722,
  centro_lng        DECIMAL(9,6)    NOT NULL DEFAULT -58.381592,
  zoom_inicial      TINYINT UNSIGNED NOT NULL DEFAULT 12,
  actualizado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT ck_mapas_unica CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO configuracion_mapas (id) VALUES (1);
