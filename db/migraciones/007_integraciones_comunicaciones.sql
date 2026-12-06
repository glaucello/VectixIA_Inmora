-- VectixIA Inmora · 007 · Integraciones, cola de trabajos, correos, notificaciones y documentos
-- Base: CRM VectixIA v3 (006, 008, 016). Cambios: identidades de canal apuntan a personas;
-- cola de trabajos genérica para el worker (miniaturas, PDF, correos, matching, feeds, métricas).

CREATE TABLE tokens_api (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre        VARCHAR(80)     NOT NULL,
  tipo          ENUM('api','canal') NOT NULL DEFAULT 'api',
  prefijo       CHAR(12)        NOT NULL COMMENT 'Comienzo visible del token, para reconocerlo',
  hash          BINARY(32)      NOT NULL,
  alcances      SET('consultas.crear','interacciones.crear','propiedades.leer','personas.leer') NOT NULL DEFAULT '',
  vence_en      DATETIME(3)     NULL,
  ultimo_uso    DATETIME(3)     NULL,
  creado_por    BIGINT UNSIGNED NULL,
  creado_en     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revocado_en   DATETIME(3)     NULL,
  revocado_por  BIGINT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tokens_hash (hash),
  CONSTRAINT fk_tokens_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id),
  CONSTRAINT fk_tokens_revocado_por FOREIGN KEY (revocado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE tokens_api_uso (
  token_id  BIGINT UNSIGNED NOT NULL,
  minuto    DATETIME        NOT NULL,
  pedidos   INT UNSIGNED    NOT NULL DEFAULT 0,
  PRIMARY KEY (token_id, minuto),
  CONSTRAINT fk_uso_token FOREIGN KEY (token_id) REFERENCES tokens_api (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE entrada_idempotencia (
  token_id   BIGINT UNSIGNED   NOT NULL,
  clave      VARCHAR(100)      NOT NULL,
  estado     SMALLINT UNSIGNED NOT NULL,
  respuesta  JSON              NOT NULL,
  creado_en  DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (token_id, clave),
  KEY ix_idempotencia_creado (creado_en),
  CONSTRAINT fk_idempotencia_token FOREIGN KEY (token_id) REFERENCES tokens_api (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE webhooks (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre            VARCHAR(80)     NOT NULL,
  url               VARCHAR(500)    NULL,
  secreto           VARBINARY(256)  NULL,
  eventos           SET('consulta.creada','oportunidad.etapa','visita.agendada','visita.realizada','propiedad.publicada',
                        'propiedad.precio','reserva.registrada','operacion.cerrada','factura.emitida','cobro.registrado',
                        'interaccion.entrante','autorizacion.por_vencer') NOT NULL DEFAULT '',
  activo            TINYINT(1)      NOT NULL DEFAULT 0,
  ultimo_estado     ENUM('sin_probar','ok','error') NOT NULL DEFAULT 'sin_probar',
  ultimo_resultado  VARCHAR(255)    NULL,
  ultimo_intento    DATETIME(3)     NULL,
  actualizado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO webhooks (id, nombre, eventos) VALUES (1, 'n8n', 'consulta.creada,visita.agendada,operacion.cerrada');

CREATE TABLE webhook_cola (
  id               BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  webhook_id       BIGINT UNSIGNED  NOT NULL,
  entrega_id       CHAR(36)         NOT NULL COMMENT 'Idempotencia en n8n',
  evento           VARCHAR(40)      NOT NULL,
  payload          JSON             NOT NULL,
  estado           ENUM('pendiente','enviado','fallido') NOT NULL DEFAULT 'pendiente',
  intentos         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  proximo_intento  DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ultimo_error     VARCHAR(255)     NULL,
  bloqueado_hasta  DATETIME(3)      NULL,
  creado_en        DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  enviado_en       DATETIME(3)      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cola_entrega (entrega_id),
  KEY ix_cola_pendientes (estado, proximo_intento),
  CONSTRAINT fk_cola_webhook FOREIGN KEY (webhook_id) REFERENCES webhooks (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cola genérica del worker (un contenedor por instalación).
CREATE TABLE trabajos (
  id               BIGINT UNSIGNED  NOT NULL AUTO_INCREMENT,
  tipo             VARCHAR(40)      NOT NULL COMMENT 'imagen.procesar, pdf.generar, correo.enviar, matching.propiedad, metricas.consolidar…',
  carga            JSON             NOT NULL,
  clave            VARCHAR(120)     NULL COMMENT 'Idempotencia: un mismo trabajo no se encola dos veces',
  prioridad        TINYINT UNSIGNED NOT NULL DEFAULT 5 COMMENT '1 = más urgente',
  estado           ENUM('pendiente','en_curso','hecho','fallido','cancelado') NOT NULL DEFAULT 'pendiente',
  intentos         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  max_intentos     TINYINT UNSIGNED NOT NULL DEFAULT 5,
  proximo_intento  DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  bloqueado_hasta  DATETIME(3)      NULL,
  ultimo_error     VARCHAR(500)     NULL,
  creado_en        DATETIME(3)      NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  terminado_en     DATETIME(3)      NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_trabajos_clave (clave),
  KEY ix_trabajos_pendientes (estado, prioridad, proximo_intento)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- WhatsApp e Instagram por Zernio [Reuso].
CREATE TABLE configuracion_zernio (
  id                   TINYINT UNSIGNED NOT NULL,
  api_key              VARBINARY(512)  NULL COMMENT 'Cifrada',
  webhook_secreto      VARBINARY(256)  NULL COMMENT 'Cifrado',
  webhook_zernio_id    VARCHAR(64)     NULL,
  url_publica          VARCHAR(500)    NULL,
  guardar_respuestas   TINYINT(1)      NOT NULL DEFAULT 1,
  ultimo_estado        ENUM('sin_probar','ok','error') NOT NULL DEFAULT 'sin_probar',
  ultimo_resultado     VARCHAR(255)    NULL,
  ultimo_intento       DATETIME(3)     NULL,
  ultimo_aviso         DATETIME(3)     NULL,
  ultimo_aviso_detalle VARCHAR(255)    NULL,
  actualizado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT ck_zernio_unica CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO configuracion_zernio (id) VALUES (1);

CREATE TABLE canales_zernio (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  plataforma      ENUM('whatsapp','instagram') NOT NULL,
  cuenta_id       VARCHAR(64)     NOT NULL,
  nombre          VARCHAR(120)    NOT NULL,
  activo          TINYINT(1)      NOT NULL DEFAULT 1,
  integracion_id  BIGINT UNSIGNED NOT NULL,
  ultimo_mensaje  DATETIME(3)     NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_canales_cuenta (cuenta_id),
  CONSTRAINT fk_canales_integracion FOREIGN KEY (integracion_id) REFERENCES tokens_api (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE identidades_canal (
  plataforma  ENUM('whatsapp','instagram') NOT NULL,
  clave       VARCHAR(160)    NOT NULL COMMENT 'Teléfono E.164 o usuario de Instagram',
  persona_id  BIGINT UNSIGNED NOT NULL,
  creado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (plataforma, clave),
  KEY ix_identidades_persona (persona_id),
  CONSTRAINT fk_identidades_persona FOREIGN KEY (persona_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE zernio_avisos (
  id         VARCHAR(80)  NOT NULL,
  evento     VARCHAR(40)  NOT NULL,
  creado_en  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_zernio_avisos_creado (creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Plantillas de correo editables por evento; toman la marca publicada al enviarse.
CREATE TABLE plantillas_correo (
  clave           VARCHAR(60)     NOT NULL COMMENT 'consulta.confirmacion, visita.recordatorio, alerta.coincidencia…',
  asunto          VARCHAR(200)    NOT NULL,
  cuerpo          MEDIUMTEXT      NOT NULL COMMENT 'Texto con variables {{nombre}}, {{propiedad.codigo}}',
  activa          TINYINT(1)      NOT NULL DEFAULT 1,
  actualizado_por BIGINT UNSIGNED NULL,
  actualizado_en  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (clave),
  CONSTRAINT fk_plantillas_usuario FOREIGN KEY (actualizado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE correos_enviados (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  plantilla        VARCHAR(60)     NULL,
  persona_id       BIGINT UNSIGNED NULL,
  usuario_destino_id BIGINT UNSIGNED NULL COMMENT 'Si el destinatario es del equipo interno',
  destinatario     VARCHAR(254)    NOT NULL,
  asunto           VARCHAR(200)    NOT NULL,
  entidad          VARCHAR(40)     NULL,
  entidad_id       BIGINT UNSIGNED NULL,
  estado           ENUM('pendiente','enviado','error') NOT NULL DEFAULT 'pendiente',
  error            VARCHAR(255)    NULL,
  intentos         TINYINT UNSIGNED NOT NULL DEFAULT 0,
  enviado_por      BIGINT UNSIGNED NULL,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  enviado_en       DATETIME(3)     NULL,
  PRIMARY KEY (id),
  KEY ix_correos_persona (persona_id, creado_en),
  KEY ix_correos_entidad (entidad, entidad_id),
  CONSTRAINT fk_correos_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_correos_usuario_destino FOREIGN KEY (usuario_destino_id) REFERENCES usuarios (id),
  CONSTRAINT fk_correos_usuario FOREIGN KEY (enviado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Avisos dentro del sistema (campana del backoffice y del portal).
CREATE TABLE notificaciones (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id   BIGINT UNSIGNED NULL,
  cuenta_id    BIGINT UNSIGNED NULL,
  tipo         VARCHAR(50)     NOT NULL,
  titulo       VARCHAR(160)    NOT NULL,
  cuerpo       VARCHAR(500)    NULL,
  enlace       VARCHAR(300)    NULL,
  leida_en     DATETIME(3)     NULL,
  creado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_notificaciones_usuario (usuario_id, leida_en, creado_en),
  KEY ix_notificaciones_cuenta (cuenta_id, leida_en, creado_en),
  CONSTRAINT ck_notificaciones_destino CHECK (usuario_id IS NOT NULL OR cuenta_id IS NOT NULL),
  CONSTRAINT fk_notificaciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_notificaciones_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE preferencias_notificacion (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id  BIGINT UNSIGNED NULL,
  cuenta_id   BIGINT UNSIGNED NULL,
  tipo        VARCHAR(50)     NOT NULL,
  canal       ENUM('sistema','email','whatsapp') NOT NULL,
  activa      TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_preferencias (usuario_id, cuenta_id, tipo, canal),
  CONSTRAINT ck_preferencias_destino CHECK (usuario_id IS NOT NULL OR cuenta_id IS NOT NULL),
  -- Sin ON DELETE CASCADE: MySQL no permite acciones referenciales en columnas usadas en un CHECK.
  CONSTRAINT fk_preferencias_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_preferencias_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Documentos generados (PDF): se guardan con la versión de marca usada y no se regeneran.
CREATE TABLE documentos_generados (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tipo              ENUM('ficha','dossier','tasacion','reserva','liquidacion_comision','factura','recibo',
                         'liquidacion_propietario','contrato','otro') NOT NULL,
  entidad           VARCHAR(40)     NOT NULL,
  entidad_id        BIGINT UNSIGNED NOT NULL,
  version           SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  marca_version_id  BIGINT UNSIGNED NOT NULL,
  archivo           VARCHAR(255)    NOT NULL,
  tamano_bytes      INT UNSIGNED    NOT NULL,
  sha256            CHAR(64)        NOT NULL,
  publico           TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 solo para fichas del portal',
  generado_por      BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_documentos_version (entidad, entidad_id, tipo, version),
  CONSTRAINT fk_documentos_marca FOREIGN KEY (marca_version_id) REFERENCES identidad_marca (id),
  CONSTRAINT fk_documentos_generado_por FOREIGN KEY (generado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
