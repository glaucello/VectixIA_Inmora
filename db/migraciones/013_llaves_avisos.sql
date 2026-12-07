-- VectixIA Inmora · 013 · Aviso de llaves que no volvieron a tiempo (Fase 2, bloque 4)
-- El worker avisa una sola vez por retiro vencido: esta marca evita repetir el aviso.

ALTER TABLE llaves_movimientos
  ADD COLUMN avisado_en DATETIME(3) NULL COMMENT 'Cuándo se avisó que la devolución prevista venció' AFTER devolucion_prevista,
  ADD COLUMN comentario VARCHAR(300) NULL AFTER tercero;
