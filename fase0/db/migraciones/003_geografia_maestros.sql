-- VectixIA Inmora · 003 · Geografía y tablas maestras
-- Ubicaciones en una sola jerarquía (provincia > partido/departamento > localidad > barrio > sub-barrio),
-- normalizadas con la API Georef de datos.gob.ar; los barrios se cargan por instalación.
-- Coordenadas: SRID 4326. En MySQL el orden de ejes de 4326 es (latitud, longitud): POINT(lat lng).

CREATE TABLE ubicaciones (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  padre_id    BIGINT UNSIGNED NULL,
  tipo        ENUM('provincia','partido','localidad','barrio','sub_barrio') NOT NULL,
  nombre      VARCHAR(120)    NOT NULL,
  slug        VARCHAR(140)    NOT NULL COMMENT 'Para URLs: /venta/departamento/palermo',
  ruta        VARCHAR(400)    NOT NULL COMMENT 'Texto completo para autocompletar: Palermo, CABA',
  georef_id   VARCHAR(20)     NULL COMMENT 'Id de Georef (provincias, departamentos, localidades)',
  centro      POINT           NULL SRID 4326,
  contorno    GEOMETRY        NULL SRID 4326 COMMENT 'Polígono, si se conoce',
  activa      TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_ubicaciones_slug (padre_id, slug),
  KEY ix_ubicaciones_tipo (tipo, activa),
  FULLTEXT KEY ft_ubicaciones_ruta (ruta),
  CONSTRAINT fk_ubicaciones_padre FOREIGN KEY (padre_id) REFERENCES ubicaciones (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE tipos_propiedad (
  id          SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  clave       VARCHAR(30)     NOT NULL,
  nombre      VARCHAR(60)     NOT NULL,
  slug        VARCHAR(60)     NOT NULL,
  orden       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  usa_ambientes TINYINT(1)    NOT NULL DEFAULT 1 COMMENT '0 en terreno, cochera, galpón',
  activo      TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_tipos_propiedad_clave (clave),
  UNIQUE KEY uq_tipos_propiedad_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO tipos_propiedad (clave, nombre, slug, orden, usa_ambientes) VALUES
 ('departamento','Departamento','departamento',1,1),
 ('ph','PH','ph',2,1),
 ('casa','Casa','casa',3,1),
 ('terreno','Terreno / Lote','terreno',4,0),
 ('local','Local comercial','local',5,0),
 ('oficina','Oficina','oficina',6,1),
 ('cochera','Cochera','cochera',7,0),
 ('galpon','Galpón / Depósito','galpon',8,0),
 ('quinta','Quinta','quinta',9,1),
 ('campo','Campo','campo',10,0);

CREATE TABLE amenities (
  id          SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  clave       VARCHAR(40)     NOT NULL,
  nombre      VARCHAR(80)     NOT NULL,
  grupo       ENUM('unidad','edificio','legal','servicios') NOT NULL,
  es_filtro   TINYINT(1)      NOT NULL DEFAULT 0 COMMENT 'Aparece como filtro en el portal',
  icono       VARCHAR(40)     NULL,
  orden       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  activo      TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_amenities_clave (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO amenities (clave, nombre, grupo, es_filtro, orden) VALUES
 ('balcon','Balcón','unidad',1,1), ('terraza','Terraza','unidad',1,2), ('patio','Patio','unidad',1,3),
 ('jardin','Jardín','unidad',1,4), ('parrilla','Parrilla','unidad',1,5), ('lavadero','Lavadero','unidad',0,6),
 ('aire','Aire acondicionado','unidad',0,7), ('calefaccion','Calefacción','unidad',0,8),
 ('pileta','Pileta','edificio',1,10), ('sum','SUM','edificio',1,11), ('gimnasio','Gimnasio','edificio',0,12),
 ('seguridad','Seguridad 24 h','edificio',1,13), ('ascensor','Ascensor','edificio',0,14),
 ('cochera_cubierta','Cochera cubierta','edificio',0,15), ('laundry','Laundry','edificio',0,16),
 ('apto_credito','Apto crédito','legal',1,20), ('apto_profesional','Apto profesional','legal',1,21),
 ('acepta_mascotas','Acepta mascotas','legal',1,22),
 ('agua_corriente','Agua corriente','servicios',0,30), ('gas_natural','Gas natural','servicios',0,31),
 ('cloacas','Cloacas','servicios',0,32);

-- Motivos tipificados (pérdida, baja, rechazo, cancelación).
CREATE TABLE motivos (
  id          SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tipo        ENUM('perdida_oportunidad','baja_propiedad','rechazo_moderacion','cancelacion_visita','anulacion_operacion') NOT NULL,
  nombre      VARCHAR(80)     NOT NULL,
  orden       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  activo      TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_motivos (tipo, nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO motivos (tipo, nombre, orden) VALUES
 ('perdida_oportunidad','Compró o alquiló con otra inmobiliaria',1),
 ('perdida_oportunidad','Precio fuera de su presupuesto',2),
 ('perdida_oportunidad','No consiguió crédito',3),
 ('perdida_oportunidad','Dejó de responder',4),
 ('perdida_oportunidad','Desistió de la búsqueda',5),
 ('perdida_oportunidad','El propietario no firmó autorización',6),
 ('baja_propiedad','Vendida o alquilada por otro canal',1),
 ('baja_propiedad','Retirada por el propietario',2),
 ('baja_propiedad','Autorización vencida',3),
 ('baja_propiedad','Datos incorrectos o duplicada',4),
 ('rechazo_moderacion','Precio fuera de mercado',1),
 ('rechazo_moderacion','Fotos o datos insuficientes',2),
 ('rechazo_moderacion','Documentación incompleta',3),
 ('rechazo_moderacion','Duplicada',4),
 ('cancelacion_visita','Canceló el interesado',1),
 ('cancelacion_visita','Canceló el propietario',2),
 ('cancelacion_visita','Canceló el agente',3),
 ('anulacion_operacion','Se cayó la financiación',1),
 ('anulacion_operacion','Desistió el comprador',2),
 ('anulacion_operacion','Desistió el vendedor',3),
 ('anulacion_operacion','Problema de documentación',4);
