-- VectixIA Inmora · 020 · Termómetro de la cartera (Fase 3, bloque 6).
-- El worker diagnostica cada día las propiedades publicadas (vistas, consultas y visitas de la ventana
-- del parámetro termometro.dias_sin_actividad) y guarda acá el estado, desde cuándo y el último aviso.
-- Los umbrales ya existen en parametros (002).

CREATE TABLE propiedad_termometro (
  propiedad_id   BIGINT UNSIGNED NOT NULL,
  estado         ENUM('nueva','con_movimiento','miran_no_consultan','sin_movimiento') NOT NULL,
  desde          DATE            NOT NULL COMMENT 'Día de Argentina en que entró en este estado',
  vistas         INT UNSIGNED    NOT NULL DEFAULT 0,
  consultas      INT UNSIGNED    NOT NULL DEFAULT 0,
  visitas        INT UNSIGNED    NOT NULL DEFAULT 0,
  aviso_estado   VARCHAR(30)     NULL COMMENT 'Estado del último aviso al responsable',
  aviso_en       DATETIME(3)     NULL,
  calculado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (propiedad_id),
  KEY ix_termometro_estado (estado, desde),
  CONSTRAINT fk_termometro_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
