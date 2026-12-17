-- Matching explicable (Fase 3, bloque 2): cruza lo que busca cada interesado (búsquedas activas del
-- embudo de Demanda) con la cartera publicada y guarda el resultado en coincidencias, con el puntaje
-- y el detalle criterio por criterio.
--
-- matching_en marca cuándo se calculó la búsqueda por última vez: las que están en NULL (las
-- cargadas antes de este bloque) las calcula el worker de a poco.

ALTER TABLE busquedas_activas
  ADD COLUMN matching_en DATETIME(3) NULL COMMENT 'Último cálculo de coincidencias' AFTER notificar,
  ADD KEY ix_busquedas_activas_pendientes (activa, matching_en);

ALTER TABLE coincidencias
  ADD KEY ix_coincidencias_busqueda (busqueda_activa_id, puntaje);
