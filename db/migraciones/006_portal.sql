-- VectixIA Inmora · 006 · Portal público: favoritos, búsquedas guardadas y métricas
-- O-9: los eventos se registran desde el MVP aunque las pantallas de métricas lleguen en la Fase 3.
-- Los eventos no guardan datos personales; el tablero del propietario nunca muestra quién miró.

CREATE TABLE favoritos (
  cuenta_id     BIGINT UNSIGNED NOT NULL,
  propiedad_id  BIGINT UNSIGNED NOT NULL,
  nota          VARCHAR(500)    NULL COMMENT 'Nota privada del buscador',
  creado_en     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (cuenta_id, propiedad_id),
  KEY ix_favoritos_propiedad (propiedad_id),
  CONSTRAINT fk_favoritos_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id) ON DELETE CASCADE,
  CONSTRAINT fk_favoritos_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Alertas: criterios guardados por un buscador registrado.
CREATE TABLE busquedas_guardadas (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  cuenta_id        BIGINT UNSIGNED NOT NULL,
  nombre           VARCHAR(80)     NULL,
  criterios        JSON            NOT NULL COMMENT 'Mismo formato que los filtros del portal',
  canal            ENUM('email','whatsapp') NOT NULL DEFAULT 'email',
  frecuencia       ENUM('inmediata','diaria','semanal') NOT NULL DEFAULT 'diaria',
  activa           TINYINT(1)      NOT NULL DEFAULT 1,
  ultimo_envio     DATETIME(3)     NULL,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_busquedas_guardadas_cuenta (cuenta_id, activa),
  CONSTRAINT fk_busquedas_guardadas_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Eventos crudos del portal (se consolidan por día y se purgan según parámetro).
CREATE TABLE eventos_portal (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tipo          ENUM('vista_ficha','clic_whatsapp','clic_telefono','descarga_pdf','favorito','compartir','consulta','solicitud_visita') NOT NULL,
  propiedad_id  BIGINT UNSIGNED NULL,
  visitante     CHAR(32)        NULL COMMENT 'Hash anónimo diario del visitante (sin IP guardada)',
  origen        VARCHAR(60)     NULL COMMENT 'utm_source o referente',
  es_bot        TINYINT(1)      NOT NULL DEFAULT 0,
  creado_en     DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_eventos_propiedad (propiedad_id, tipo, creado_en),
  KEY ix_eventos_fecha (creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE propiedad_estadisticas_diarias (
  propiedad_id     BIGINT UNSIGNED NOT NULL,
  fecha            DATE            NOT NULL,
  vistas           INT UNSIGNED    NOT NULL DEFAULT 0,
  visitantes       INT UNSIGNED    NOT NULL DEFAULT 0,
  favoritos        INT UNSIGNED    NOT NULL DEFAULT 0,
  consultas        INT UNSIGNED    NOT NULL DEFAULT 0,
  clics_whatsapp   INT UNSIGNED    NOT NULL DEFAULT 0,
  descargas_pdf    INT UNSIGNED    NOT NULL DEFAULT 0,
  visitas_realizadas INT UNSIGNED  NOT NULL DEFAULT 0,
  PRIMARY KEY (propiedad_id, fecha),
  KEY ix_estadisticas_fecha (fecha),
  CONSTRAINT fk_estadisticas_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Demanda insatisfecha: búsquedas que no devolvieron resultados.
CREATE TABLE busquedas_sin_resultado (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  criterios   JSON            NOT NULL,
  creado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_sin_resultado_fecha (creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
