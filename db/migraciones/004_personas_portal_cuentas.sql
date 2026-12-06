-- VectixIA Inmora · 004 · Personas (contacto único) y cuentas del portal
-- O-5: una persona puede ser propietaria, compradora, inquilina y garante a la vez; los roles salen de sus
-- relaciones. Las cuentas del portal (buscador/propietario) están separadas de los usuarios internos.

CREATE TABLE personas (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tipo             ENUM('humana','juridica') NOT NULL DEFAULT 'humana',
  nombre           VARCHAR(120)    NOT NULL COMMENT 'Nombre, o razón social si es jurídica',
  apellido         VARCHAR(120)    NULL,
  email            VARCHAR(254)    NULL,
  telefono         VARCHAR(40)     NULL COMMENT 'Como lo escribió la persona',
  telefono_e164    VARCHAR(20)     NULL COMMENT 'Normalizado con libphonenumber, para deduplicar',
  documento_tipo   ENUM('dni','cuit','cuil','pasaporte','otro') NULL,
  documento_nro    VARCHAR(20)     NULL,
  -- Datos fiscales (para facturar honorarios)
  condicion_iva_id SMALLINT UNSIGNED NULL COMMENT 'Código ARCA de condición frente al IVA (tabla condiciones_iva, migración 010)',
  domicilio        VARCHAR(255)    NULL,
  padron_consultado_en DATETIME(3) NULL,
  -- Gestión
  responsable_id   BIGINT UNSIGNED NULL COMMENT 'Agente a cargo del contacto',
  sucursal_id      BIGINT UNSIGNED NULL,
  origen           ENUM('web','whatsapp','instagram','telefono','salon','referido','portal_externo','importacion','otro') NOT NULL DEFAULT 'otro',
  origen_detalle   VARCHAR(120)    NULL,
  notas            TEXT            NULL,
  fusionada_en_id  BIGINT UNSIGNED NULL COMMENT 'Si se fusionó, a qué persona',
  creado_por       BIGINT UNSIGNED NULL,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  eliminado_en     DATETIME(3)     NULL,
  PRIMARY KEY (id),
  KEY ix_personas_email (email),
  KEY ix_personas_telefono (telefono_e164),
  KEY ix_personas_documento (documento_tipo, documento_nro),
  KEY ix_personas_responsable (responsable_id, actualizado_en),
  FULLTEXT KEY ft_personas_nombre (nombre, apellido, email),
  CONSTRAINT fk_personas_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios (id),
  CONSTRAINT fk_personas_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id),
  CONSTRAINT fk_personas_fusionada FOREIGN KEY (fusionada_en_id) REFERENCES personas (id),
  CONSTRAINT fk_personas_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE persona_etiquetas (
  persona_id  BIGINT UNSIGNED NOT NULL,
  etiqueta    VARCHAR(40)     NOT NULL,
  PRIMARY KEY (persona_id, etiqueta),
  KEY ix_persona_etiquetas_etiqueta (etiqueta),
  CONSTRAINT fk_persona_etiquetas_persona FOREIGN KEY (persona_id) REFERENCES personas (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE personas_fusiones (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  origen_id      BIGINT UNSIGNED NOT NULL COMMENT 'Persona que desaparece',
  destino_id     BIGINT UNSIGNED NOT NULL COMMENT 'Persona que queda',
  datos_origen   JSON            NOT NULL COMMENT 'Copia de la persona fusionada, para revertir',
  fusionado_por  BIGINT UNSIGNED NULL,
  creado_en      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  CONSTRAINT ck_fusiones_distintas CHECK (origen_id <> destino_id),
  CONSTRAINT fk_fusiones_origen FOREIGN KEY (origen_id) REFERENCES personas (id),
  CONSTRAINT fk_fusiones_destino FOREIGN KEY (destino_id) REFERENCES personas (id),
  CONSTRAINT fk_fusiones_usuario FOREIGN KEY (fusionado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cuentas del portal: buscadores y propietarios. Correo + contraseña o Google (P-9). Sin MFA obligatorio.
CREATE TABLE cuentas_portal (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id         BIGINT UNSIGNED NOT NULL,
  email              VARCHAR(254)    NOT NULL,
  password_hash      VARCHAR(255)    NULL COMMENT 'NULL si solo ingresa con Google',
  google_sub         VARCHAR(64)     NULL COMMENT 'Identificador estable de la cuenta de Google',
  email_verificado_en DATETIME(3)    NULL,
  es_buscador        TINYINT(1)      NOT NULL DEFAULT 1,
  es_propietario     TINYINT(1)      NOT NULL DEFAULT 0,
  activa             TINYINT(1)      NOT NULL DEFAULT 1,
  intentos_fallidos  INT UNSIGNED    NOT NULL DEFAULT 0,
  bloqueada_hasta    DATETIME(3)     NULL,
  ultimo_acceso      DATETIME(3)     NULL,
  creado_en          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  eliminado_en       DATETIME(3)     NULL COMMENT 'Baja pedida por el titular (Ley 25.326)',
  PRIMARY KEY (id),
  UNIQUE KEY uq_cuentas_email (email),
  UNIQUE KEY uq_cuentas_google (google_sub),
  UNIQUE KEY uq_cuentas_persona (persona_id),
  CONSTRAINT ck_cuentas_credencial CHECK (password_hash IS NOT NULL OR google_sub IS NOT NULL),
  CONSTRAINT fk_cuentas_persona FOREIGN KEY (persona_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE sesiones_portal (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cuenta_id     BIGINT UNSIGNED NOT NULL,
  token_hash    CHAR(64)        NOT NULL,
  creada_en     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expira_en     DATETIME(3)     NOT NULL,
  ultimo_uso    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revocada_en   DATETIME(3)     NULL,
  ip            VARCHAR(45)     NULL,
  agente        VARCHAR(255)    NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sesiones_portal_token (token_hash),
  KEY ix_sesiones_portal_cuenta (cuenta_id),
  CONSTRAINT fk_sesiones_portal_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Enlaces de un solo uso: verificar correo, recuperar contraseña, ingresar sin contraseña, darse de baja.
CREATE TABLE enlaces_acceso (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cuenta_id   BIGINT UNSIGNED NULL,
  persona_id  BIGINT UNSIGNED NULL COMMENT 'Para bajas de alertas de quien no tiene cuenta',
  proposito   ENUM('verificar_email','recuperar_clave','ingreso','baja_comunicaciones') NOT NULL,
  token_hash  CHAR(64)        NOT NULL,
  expira_en   DATETIME(3)     NOT NULL,
  usado_en    DATETIME(3)     NULL,
  creado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_enlaces_token (token_hash),
  KEY ix_enlaces_cuenta (cuenta_id, proposito),
  CONSTRAINT ck_enlaces_destino CHECK (cuenta_id IS NOT NULL OR persona_id IS NOT NULL),
  CONSTRAINT fk_enlaces_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id),
  CONSTRAINT fk_enlaces_persona FOREIGN KEY (persona_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Ley 25.326: qué aceptó cada persona, con qué texto, por qué canal y cuándo. Las bajas también quedan.
CREATE TABLE consentimientos (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id      BIGINT UNSIGNED NOT NULL,
  finalidad       ENUM('contacto','alertas','comunicaciones_comerciales','tratamiento_datos','whatsapp') NOT NULL,
  otorgado        TINYINT(1)      NOT NULL COMMENT '1 = aceptó; 0 = revocó',
  texto_version   VARCHAR(20)     NOT NULL COMMENT 'Versión de la política o del texto aceptado',
  canal           ENUM('formulario_web','registro','whatsapp','presencial','telefono','importacion','enlace_baja') NOT NULL,
  formulario      VARCHAR(40)     NULL COMMENT 'consulta, visita, tasacion, alerta, busqueda_activa…',
  ip              VARCHAR(45)     NULL,
  agente          VARCHAR(255)    NULL,
  registrado_por  BIGINT UNSIGNED NULL COMMENT 'Usuario interno si se cargó a mano',
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_consentimientos_persona (persona_id, finalidad, creado_en),
  CONSTRAINT fk_consentimientos_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_consentimientos_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
