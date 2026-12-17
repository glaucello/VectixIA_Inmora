-- VectixIA Inmora · 019 · Cuenta del buscador (Fase 3, bloque 3): alertas y búsquedas sin resultado.
-- Las tablas favoritos, busquedas_guardadas y busquedas_sin_resultado ya existen (006); acá se suma
-- lo que hace falta para agrupar la demanda insatisfecha y para que el worker sepa qué alerta revisar.

ALTER TABLE busquedas_sin_resultado
  ADD COLUMN clave       CHAR(64)     NOT NULL DEFAULT '' COMMENT 'Hash de los criterios normalizados, para agrupar' AFTER criterios,
  ADD COLUMN descripcion VARCHAR(250) NOT NULL DEFAULT '' COMMENT 'Los criterios en palabras' AFTER clave,
  ADD COLUMN visitante   CHAR(32)     NULL COMMENT 'Hash anónimo diario: la misma búsqueda cuenta una vez por día' AFTER descripcion,
  ADD KEY ix_sin_resultado_clave (clave, creado_en),
  ADD KEY ix_sin_resultado_visitante (visitante, creado_en);

ALTER TABLE busquedas_guardadas
  ADD COLUMN revisada_en DATETIME(3) NULL COMMENT 'Última vez que el worker buscó novedades' AFTER ultimo_envio,
  ADD KEY ix_busquedas_guardadas_revisar (activa, frecuencia, revisada_en);
