-- VectixIA Inmora · Prueba de humo del esquema (correr sobre una base recién migrada y descartable).
-- Cada bloque "DEBE FALLAR" se ejecuta con --force y se verifica que el error esperado aparezca.

-- 1. Datos mínimos
INSERT INTO ubicaciones (id, tipo, nombre, slug, ruta, centro) VALUES
 (1, 'provincia', 'Buenos Aires', 'buenos-aires', 'Buenos Aires', ST_GeomFromText('POINT(-34.92 -57.95)', 4326)),
 (2, 'partido', 'La Plata', 'la-plata', 'Buenos Aires > La Plata', ST_GeomFromText('POINT(-34.92 -57.95)', 4326));
INSERT INTO usuarios (id, email, nombre, password_hash) VALUES (1, 'agente@demo.test', 'Agente Demo', 'x'), (2, 'gerente@demo.test', 'Gerente Demo', 'x');
INSERT INTO personas (id, nombre, condicion_iva_id) VALUES (1, 'Propietario Demo', 5), (2, 'Comprador Demo', 1);

-- 2. Propiedad con coordenadas exactas (privadas) y aproximadas (públicas). Orden de ejes SRID 4326: lat lng.
INSERT INTO propiedades (id, codigo, tipo_propiedad_id, ubicacion_id, coordenadas, coordenadas_publicas) VALUES
 (1, 'LP-0001', 1, 2, ST_GeomFromText('POINT(-34.9214 -57.9545)', 4326), ST_GeomFromText('POINT(-34.9230 -57.9520)', 4326));
INSERT INTO propiedad_operaciones (propiedad_id, operacion, precio, moneda) VALUES (1, 'venta', 120000, 'USD');

-- Búsqueda por radio (1 km) sobre las coordenadas públicas
SELECT 'radio_1km' AS prueba, COUNT(*) AS resultado FROM propiedades
 WHERE ST_Distance_Sphere(coordenadas_publicas, ST_GeomFromText('POINT(-34.9215 -57.9540)', 4326)) < 1000;

-- 3. Embudos sembrados
SELECT 'embudos' AS prueba, e.clave, COUNT(*) AS etapas FROM embudos e JOIN etapas_embudo x ON x.embudo_id = e.id GROUP BY e.clave;

-- 4. Oferta → reserva vigente → operación → honorario
INSERT INTO ofertas (id, propiedad_id, operacion, ofertante_id, monto, moneda) VALUES (1, 1, 'venta', 2, 115000, 'USD'), (2, 1, 'venta', 2, 116000, 'USD');
INSERT INTO reservas (id, oferta_id, propiedad_id) VALUES (1, 1, 1);
INSERT INTO operaciones (id, propiedad_id, tipo, reserva_id, contraparte_id, precio_final, moneda, estado, aprobada_por, aprobada_en)
 VALUES (1, 1, 'venta', 1, 2, 115000, 'USD', 'cerrada', 2, NOW(3));
INSERT INTO honorarios (id, operacion_id, punta, pagador_id, base_calculo, porcentaje, monto, moneda) VALUES (1, 1, 'compradora', 2, 115000, 3, 3450, 'USD');

-- 5. Factura A en USD autorizada, con IVA 21 %
INSERT INTO puntos_venta (id, numero) VALUES (1, 3);
INSERT INTO facturas (id, punto_venta_id, tipo_comprobante_id, numero, fecha_emision, concepto, servicio_desde, servicio_hasta, vencimiento_pago,
  receptor_id, receptor_doc_tipo, receptor_doc_nro, receptor_nombre, receptor_condicion_iva_id, moneda, cotizacion,
  importe_neto_gravado, importe_iva, importe_total, estado, cae, cae_vencimiento, origen)
 VALUES (1, 1, 1, 1, CURDATE(), 2, CURDATE(), CURDATE(), CURDATE(), 2, 80, '20111111112', 'Comprador Demo', 1, 'USD', 1150.5,
  3450, 724.50, 4174.50, 'autorizada', '75123456789012', CURDATE() + INTERVAL 10 DAY, 'honorario');
INSERT INTO factura_iva VALUES (1, 5, 3450, 724.50);
UPDATE honorarios SET factura_id = 1, estado = 'facturado' WHERE id = 1;

-- 6. Segundo manual de marca: se publica su versión 1 y se aplica en lugar del de VectixIA
INSERT INTO manuales_marca (id, nombre, descripcion) VALUES (2, 'Marca propia', 'Manual de la inmobiliaria');
INSERT INTO identidad_marca (manual_id, version, estado, nombre_comercial, color_primario, color_secundario, color_texto, fuente_titulos, fuente_texto, publicado_en)
 VALUES (2, 1, 'publicada', 'Inmobiliaria Demo', '#1F5130', '#E0A526', '#2B2B2B', 'montserrat', 'lato', NOW(3)),
        (2, 2, 'borrador',  'Inmobiliaria Demo', '#1F5130', '#C9B79C', '#2B2B2B', 'montserrat', 'lato', NULL);
START TRANSACTION;
UPDATE manuales_marca SET aplicado = 0 WHERE aplicado = 1;
UPDATE manuales_marca SET aplicado = 1, aplicado_en = NOW(3) WHERE id = 2;
COMMIT;
SELECT 'manual_aplicado' AS prueba, m.nombre AS resultado FROM manuales_marca m JOIN identidad_marca i ON i.manual_id = m.id AND i.estado = 'publicada' WHERE m.aplicado = 1;

SELECT 'tablas' AS prueba, COUNT(*) AS resultado FROM information_schema.tables WHERE table_schema = DATABASE();
SELECT 'humo_ok' AS prueba, 1 AS resultado;
