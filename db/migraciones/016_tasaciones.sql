-- Fase 2, bloque 8: tasación con análisis comparativo de mercado (ACM) e informe PDF.
--
-- Las tablas tasaciones y tasacion_comparables existen desde la 005. Acá se suma lo que hace falta
-- para el circuito de captación: la oportunidad de origen, la franja de la visita (para no pisar la
-- agenda del tasador), la superficie con la que se calcula y el dólar usado para convertir
-- comparables en pesos. Los documentos generados pueden no tener marca propia aplicada
-- (instalación nueva con el manual de VectixIA): la versión de marca pasa a ser opcional.

ALTER TABLE tasaciones
  ADD COLUMN oportunidad_id BIGINT UNSIGNED NULL AFTER propiedad_id,
  ADD COLUMN fin_visita DATETIME(3) NULL AFTER fecha_visita,
  ADD COLUMN sup_referencia_m2 DECIMAL(10,2) NULL COMMENT 'Cubierta + mitad de la semicubierta, o la que fije el tasador' AFTER operacion,
  ADD COLUMN tipo_cambio DECIMAL(14,4) NULL COMMENT 'Dólar MEP usado para convertir comparables en pesos' AFTER moneda,
  ADD COLUMN creado_por BIGINT UNSIGNED NULL AFTER conclusiones,
  ADD COLUMN actualizado_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3) AFTER creado_en,
  ADD COLUMN realizada_en DATETIME(3) NULL AFTER actualizado_en,
  ADD COLUMN cancelada_en DATETIME(3) NULL AFTER informado_en,
  ADD KEY ix_tasaciones_oportunidad (oportunidad_id),
  ADD KEY ix_tasaciones_agenda (tasador_id, fecha_visita),
  ADD CONSTRAINT fk_tasaciones_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  ADD CONSTRAINT fk_tasaciones_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id);

ALTER TABLE tasacion_comparables
  ADD COLUMN orden SMALLINT UNSIGNED NOT NULL DEFAULT 0 AFTER tasacion_id,
  ADD COLUMN creado_en DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  ADD CONSTRAINT ck_comparables_moneda CHECK (moneda IN ('ARS','USD')),
  ADD CONSTRAINT ck_comparables_precio CHECK (precio > 0),
  ADD CONSTRAINT ck_comparables_ajuste CHECK (ajuste_pct IS NULL OR ajuste_pct BETWEEN -50 AND 50);

ALTER TABLE documentos_generados
  MODIFY marca_version_id BIGINT UNSIGNED NULL COMMENT 'Versión de marca usada; NULL = manual de VectixIA';

INSERT INTO parametros (clave, valor, descripcion) VALUES
 ('tasaciones.duracion_min', CAST('60' AS JSON), 'Duración por defecto de la visita de tasación, en minutos');
