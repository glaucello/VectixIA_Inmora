-- VectixIA Inmora · Restricciones que DEBEN rechazar datos inválidos (correr con --force después de humo.sql).
-- Cada sentencia lleva el nombre de la regla que debería saltar.

-- R1 uq_reservas_vigente: segunda reserva vigente sobre la misma propiedad
INSERT INTO reservas (oferta_id, propiedad_id) VALUES (2, 1);
-- R2 ck_facturas_total: el total no cierra
INSERT INTO facturas (punto_venta_id, tipo_comprobante_id, fecha_emision, concepto, receptor_doc_tipo, receptor_doc_nro, receptor_nombre, receptor_condicion_iva_id, importe_neto_gravado, importe_total)
 VALUES (1, 6, CURDATE(), 1, 99, '0', 'CF', 5, 100, 999);
-- R3 ck_facturas_autorizada: autorizada sin CAE
INSERT INTO facturas (punto_venta_id, tipo_comprobante_id, fecha_emision, concepto, receptor_doc_tipo, receptor_doc_nro, receptor_nombre, receptor_condicion_iva_id, importe_total, estado)
 VALUES (1, 6, CURDATE(), 1, 99, '0', 'CF', 5, 0, 'autorizada');
-- R4 ck_facturas_servicio: servicios sin período
INSERT INTO facturas (punto_venta_id, tipo_comprobante_id, fecha_emision, concepto, receptor_doc_tipo, receptor_doc_nro, receptor_nombre, receptor_condicion_iva_id, importe_total)
 VALUES (1, 6, CURDATE(), 2, 99, '0', 'CF', 5, 0);
-- R5 ck_honorarios_montos: cobrado mayor que el monto
UPDATE honorarios SET monto_cobrado = 99999 WHERE id = 1;
-- R6 ck_operaciones_cerrada: cerrada sin aprobación de gerencia
INSERT INTO operaciones (propiedad_id, tipo, contraparte_id, precio_final, moneda, estado) VALUES (1, 'venta', 2, 1, 'USD', 'cerrada');
-- R7 ck_liquidaciones_separacion: quien prepara no aprueba
INSERT INTO liquidaciones (usuario_id, periodo, moneda, preparada_por, aprobada_por) VALUES (1, '2026-12', 'ARS', 2, 2);
-- R8 ck_participantes_uno: participante sin usuario, colega ni persona
INSERT INTO operacion_participantes (operacion_id, rol) VALUES (1, 'captador');
-- R9 SRID: coordenadas sin SRID 4326
INSERT INTO propiedades (codigo, tipo_propiedad_id, ubicacion_id, coordenadas, coordenadas_publicas) VALUES ('LP-0002', 1, 2, POINT(-34.9, -57.9), POINT(-34.9, -57.9));
-- R10 ck_objetivos_periodo: período mal formado
INSERT INTO objetivos (usuario_id, periodo, monto_objetivo, moneda) VALUES (1, '2026-13', 1, 'ARS');
-- R11 fk_personas_condicion_iva: condición IVA inexistente
INSERT INTO personas (nombre, condicion_iva_id) VALUES ('X', 2);
-- R12 ck_contratos_fechas: fin antes del inicio
INSERT INTO contratos_alquiler (propiedad_id, fecha_inicio, fecha_fin, monto_inicial) VALUES (1, '2027-01-01', '2026-01-01', 1000);
-- R13 ck_conf_fiscal_unica: segunda fila de configuración fiscal
INSERT INTO configuracion_fiscal (id) VALUES (2);
-- R14 ck_factura_asociados_distinta: una nota que se asocia a sí misma
INSERT INTO factura_asociados VALUES (1, 1);
-- R15 uq_manuales_aplicado: dos manuales de marca aplicados a la vez
UPDATE manuales_marca SET aplicado = 1, aplicado_en = NOW(3) WHERE id = 1;
-- R16 uq_marca_publicada: dos versiones publicadas en el mismo manual
UPDATE identidad_marca SET estado = 'publicada', publicado_en = NOW(3) WHERE manual_id = 2 AND version = 2;
-- R17 ck_manuales_archivado: archivar el manual aplicado
UPDATE manuales_marca SET archivado = 1 WHERE id = 2;
