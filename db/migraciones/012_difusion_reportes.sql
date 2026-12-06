-- VectixIA Inmora · 012 · Difusión en portales externos y reportes programados (Fase 5)
-- O-6: los feeds a Zonaprop, Argenprop y Mercado Libre quedan fuera del MVP. El modelo se deja listo
-- para no migrar datos después; el acceso real a cada portal se investiga en la Fase 0.

CREATE TABLE portales_externos (
  id             SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo         VARCHAR(30)       NOT NULL,
  nombre         VARCHAR(80)       NOT NULL,
  metodo         ENUM('api','feed_xml','manual') NOT NULL DEFAULT 'manual',
  credenciales_cifradas VARBINARY(2048) NULL,
  configuracion  JSON              NULL COMMENT 'URL del feed, código de anunciante, límites del plan',
  habilitado     TINYINT(1)        NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_portales_codigo (codigo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO portales_externos (codigo, nombre) VALUES
 ('zonaprop', 'Zonaprop'), ('argenprop', 'Argenprop'), ('mercadolibre', 'Mercado Libre Inmuebles');

CREATE TABLE publicaciones_externas (
  id               BIGINT UNSIGNED   NOT NULL AUTO_INCREMENT,
  propiedad_id     BIGINT UNSIGNED   NOT NULL,
  portal_id        SMALLINT UNSIGNED NOT NULL,
  externo_id       VARCHAR(80)       NULL COMMENT 'Id del aviso en el portal',
  url              VARCHAR(500)      NULL,
  estado           ENUM('pendiente','publicada','pausada','error','baja') NOT NULL DEFAULT 'pendiente',
  destacado        VARCHAR(40)       NULL COMMENT 'Nivel de destaque contratado',
  ultimo_error     VARCHAR(1000)     NULL,
  sincronizado_en  DATETIME(3)       NULL,
  creado_en        DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en   DATETIME(3)       NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_publicaciones (propiedad_id, portal_id),
  UNIQUE KEY uq_publicaciones_externo (portal_id, externo_id),
  CONSTRAINT fk_publicaciones_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_publicaciones_portal FOREIGN KEY (portal_id) REFERENCES portales_externos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Reportes que se envían solos por correo (por ejemplo, embudo semanal a gerencia o informe mensual al propietario).
CREATE TABLE reportes_programados (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre           VARCHAR(120)    NOT NULL,
  reporte          VARCHAR(60)     NOT NULL COMMENT 'Clave del reporte en el código',
  filtros          JSON            NULL,
  formato          ENUM('pdf','csv','xlsx') NOT NULL DEFAULT 'pdf',
  frecuencia       ENUM('diaria','semanal','mensual') NOT NULL,
  dia              TINYINT UNSIGNED NULL COMMENT 'Día de la semana (1-7) o del mes (1-28)',
  hora             TIME            NOT NULL DEFAULT '08:00:00' COMMENT 'Hora de Argentina',
  destinatarios_usuarios JSON      NULL COMMENT 'Ids de usuarios',
  destinatarios_personas JSON      NULL COMMENT 'Ids de personas (propietarios)',
  activo           TINYINT(1)      NOT NULL DEFAULT 1,
  ultimo_envio     DATETIME(3)     NULL,
  proximo_envio    DATETIME(3)     NULL,
  creado_por       BIGINT UNSIGNED NULL,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_reportes_proximo (activo, proximo_envio),
  CONSTRAINT ck_reportes_dia CHECK (dia IS NULL OR dia BETWEEN 1 AND 28),
  CONSTRAINT fk_reportes_usuario FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
