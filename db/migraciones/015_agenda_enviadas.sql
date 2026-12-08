-- Fase 2, bloque 7: agenda de visitas y propiedades enviadas.
--
-- Visitas: enlace para que el interesado confirme o cancele sin registrarse (se guarda el HMAC del
-- token, nunca el token) y marca de la devolución pendiente.
-- Propiedades enviadas: una "selección" agrupa las propiedades que se mandan juntas en un enlace.
-- Cada propiedad de la selección sigue en propiedades_enviadas (una fila por oportunidad y
-- propiedad: si se vuelve a mandar, pasa a la selección nueva y conserva la reacción).

ALTER TABLE visitas
  ADD COLUMN token_hash CHAR(64) NULL COMMENT 'HMAC del enlace de confirmación' AFTER cuenta_id,
  ADD COLUMN token_vence_en DATETIME(3) NULL AFTER token_hash,
  ADD COLUMN cancelada_por ENUM('interesado','equipo') NULL AFTER motivo_cancelacion_id,
  ADD COLUMN resultado_en DATETIME(3) NULL COMMENT 'Cuándo se cargó la devolución' AFTER devolucion_visible,
  ADD UNIQUE KEY uq_visitas_token (token_hash),
  ADD KEY ix_visitas_estado (estado, inicio);

CREATE TABLE selecciones (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  oportunidad_id  BIGINT UNSIGNED NOT NULL,
  canal           ENUM('email','whatsapp','enlace') NOT NULL,
  mensaje         VARCHAR(1000)   NULL,
  token_hash      CHAR(64)        NOT NULL COMMENT 'HMAC del enlace; el enlace se muestra una sola vez',
  vence_en        DATETIME(3)     NOT NULL,
  enviada_por     BIGINT UNSIGNED NULL,
  enviada_en      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  vista_en        DATETIME(3)     NULL COMMENT 'Primera apertura',
  vistas          INT UNSIGNED    NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_selecciones_token (token_hash),
  KEY ix_selecciones_oportunidad (oportunidad_id, enviada_en),
  CONSTRAINT fk_selecciones_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_selecciones_usuario FOREIGN KEY (enviada_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE propiedades_enviadas
  ADD COLUMN seleccion_id BIGINT UNSIGNED NULL AFTER propiedad_id,
  ADD COLUMN reaccion_en DATETIME(3) NULL AFTER reaccion,
  ADD KEY ix_enviadas_seleccion (seleccion_id),
  ADD CONSTRAINT fk_enviadas_seleccion FOREIGN KEY (seleccion_id) REFERENCES selecciones (id);

INSERT INTO parametros (clave, valor, descripcion) VALUES
 ('agenda.duracion_visita_min', CAST('45' AS JSON), 'Duración por defecto de una visita, en minutos'),
 ('agenda.recordatorio_horas', CAST('24' AS JSON), 'Cuántas horas antes se recuerda la visita al interesado'),
 ('enviadas.dias_enlace', CAST('30' AS JSON), 'Días que sirve el enlace de una selección de propiedades');
