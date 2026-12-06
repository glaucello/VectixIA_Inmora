-- VectixIA Inmora · 005 · Inventario de propiedades
-- O-6: una propiedad puede ofrecerse en venta y alquiler a la vez (propiedad_operaciones).
-- O-8: emprendimientos como padre; sus unidades son propiedades.
-- O-15: dirección exacta privada; el portal y el mapa público usan coordenadas_publicas (aproximadas por defecto).
-- Las coordenadas son obligatorias para poder indexarlas: al crear se usa el centro de la ubicación
-- y coordenadas_confirmadas = 0 hasta que alguien fija el pin en el mapa.

CREATE TABLE emprendimientos (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre           VARCHAR(120)    NOT NULL,
  desarrolladora   VARCHAR(120)    NULL,
  ubicacion_id     BIGINT UNSIGNED NOT NULL,
  direccion        VARCHAR(200)    NULL,
  estado_obra      ENUM('pozo','en_construccion','terminado') NOT NULL DEFAULT 'pozo',
  avance_pct       TINYINT UNSIGNED NULL,
  fecha_entrega    DATE            NULL,
  financiacion     VARCHAR(1000)   NULL,
  descripcion      TEXT            NULL,
  publicado        TINYINT(1)      NOT NULL DEFAULT 0,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  eliminado_en     DATETIME(3)     NULL,
  PRIMARY KEY (id),
  CONSTRAINT ck_emprendimientos_avance CHECK (avance_pct IS NULL OR avance_pct <= 100),
  CONSTRAINT fk_emprendimientos_ubicacion FOREIGN KEY (ubicacion_id) REFERENCES ubicaciones (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE propiedades (
  id                      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo                  VARCHAR(20)     NOT NULL COMMENT 'Código interno único, visible en el portal',
  tipo_propiedad_id       SMALLINT UNSIGNED NOT NULL,
  estado                  ENUM('borrador','pendiente_revision','pendiente_tasacion','activa','reservada',
                               'en_negociacion','vendida','alquilada','pausada','baja') NOT NULL DEFAULT 'borrador',
  origen                  ENUM('backoffice','portal_propietario','importacion') NOT NULL DEFAULT 'backoffice',
  titulo                  VARCHAR(160)    NULL,
  descripcion             TEXT            NULL,
  -- Ubicación
  ubicacion_id            BIGINT UNSIGNED NOT NULL COMMENT 'El nivel más fino conocido (barrio o localidad)',
  calle                   VARCHAR(120)    NULL COMMENT 'Privado',
  altura                  VARCHAR(10)     NULL COMMENT 'Privado',
  piso                    VARCHAR(10)     NULL COMMENT 'Privado',
  depto                   VARCHAR(10)     NULL COMMENT 'Privado',
  entre_calles            VARCHAR(160)    NULL,
  codigo_postal           VARCHAR(10)     NULL,
  coordenadas             POINT           NOT NULL SRID 4326 COMMENT 'Exactas, privadas',
  coordenadas_confirmadas TINYINT(1)      NOT NULL DEFAULT 0,
  ubicacion_publica       ENUM('exacta','aproximada','oculta') NOT NULL DEFAULT 'aproximada',
  coordenadas_publicas    POINT           NOT NULL SRID 4326 COMMENT 'Lo que ve el portal; desplazado si es aproximada',
  -- Características
  ambientes               TINYINT UNSIGNED NULL,
  dormitorios             TINYINT UNSIGNED NULL,
  banos                   TINYINT UNSIGNED NULL,
  toilettes               TINYINT UNSIGNED NULL,
  cocheras                TINYINT UNSIGNED NULL,
  sup_total_m2            DECIMAL(10,2)   NULL,
  sup_cubierta_m2         DECIMAL(10,2)   NULL,
  sup_semicubierta_m2     DECIMAL(10,2)   NULL,
  sup_terreno_m2          DECIMAL(12,2)   NULL,
  a_estrenar              TINYINT(1)      NOT NULL DEFAULT 0,
  antiguedad_anios        SMALLINT UNSIGNED NULL,
  disposicion             ENUM('frente','contrafrente','interno','lateral') NULL,
  orientacion             ENUM('norte','sur','este','oeste','noreste','noroeste','sureste','suroeste') NULL,
  estado_conservacion     ENUM('excelente','muy_bueno','bueno','regular','a_reciclar') NULL,
  expensas_ordinarias     DECIMAL(14,2)   NULL,
  expensas_extraordinarias DECIMAL(14,2)  NULL,
  moneda_expensas         CHAR(3)         NULL,
  -- Gestión
  captador_id             BIGINT UNSIGNED NULL COMMENT 'Agente captador (reparto de comisiones)',
  responsable_id          BIGINT UNSIGNED NULL COMMENT 'Agente que la atiende, si es otro',
  sucursal_id             BIGINT UNSIGNED NOT NULL DEFAULT 1,
  emprendimiento_id       BIGINT UNSIGNED NULL,
  destacada               TINYINT(1)      NOT NULL DEFAULT 0,
  video_url               VARCHAR(500)    NULL,
  tour360_url             VARCHAR(500)    NULL,
  publicada_en            DATETIME(3)     NULL COMMENT 'Primera publicación',
  creado_por              BIGINT UNSIGNED NULL,
  cuenta_portal_id        BIGINT UNSIGNED NULL COMMENT 'Propietario que la cargó desde el portal',
  creado_en               DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  eliminado_en            DATETIME(3)     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_propiedades_codigo (codigo),
  SPATIAL KEY sx_propiedades_publicas (coordenadas_publicas),
  KEY ix_propiedades_estado (estado, tipo_propiedad_id, ubicacion_id),
  KEY ix_propiedades_ubicacion (ubicacion_id, estado),
  KEY ix_propiedades_captador (captador_id, estado),
  KEY ix_propiedades_responsable (responsable_id, estado),
  KEY ix_propiedades_filtros (estado, ambientes, dormitorios, sup_cubierta_m2),
  FULLTEXT KEY ft_propiedades_texto (titulo, descripcion),
  CONSTRAINT ck_propiedades_moneda_exp CHECK (moneda_expensas IS NULL OR moneda_expensas IN ('ARS','USD')),
  CONSTRAINT ck_propiedades_superficies CHECK (
        (sup_total_m2 IS NULL OR sup_total_m2 >= 0) AND (sup_cubierta_m2 IS NULL OR sup_cubierta_m2 >= 0)),
  CONSTRAINT fk_propiedades_tipo FOREIGN KEY (tipo_propiedad_id) REFERENCES tipos_propiedad (id),
  CONSTRAINT fk_propiedades_ubicacion FOREIGN KEY (ubicacion_id) REFERENCES ubicaciones (id),
  CONSTRAINT fk_propiedades_captador FOREIGN KEY (captador_id) REFERENCES usuarios (id),
  CONSTRAINT fk_propiedades_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios (id),
  CONSTRAINT fk_propiedades_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id),
  CONSTRAINT fk_propiedades_emprendimiento FOREIGN KEY (emprendimiento_id) REFERENCES emprendimientos (id),
  CONSTRAINT fk_propiedades_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id),
  CONSTRAINT fk_propiedades_cuenta FOREIGN KEY (cuenta_portal_id) REFERENCES cuentas_portal (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cada forma en que se ofrece la propiedad, con su precio y su publicación.
CREATE TABLE propiedad_operaciones (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id    BIGINT UNSIGNED NOT NULL,
  operacion       ENUM('venta','alquiler','alquiler_temporario') NOT NULL,
  precio          DECIMAL(14,2)   NULL COMMENT 'NULL = consultar',
  moneda          CHAR(3)         NOT NULL,
  precio_visible  TINYINT(1)      NOT NULL DEFAULT 1,
  periodo_precio  ENUM('total','mensual','diario','semanal') NOT NULL DEFAULT 'total',
  publicada       TINYINT(1)      NOT NULL DEFAULT 0,
  condiciones     VARCHAR(500)    NULL COMMENT 'Acepta permuta, financiación, requisitos',
  actualizado_en  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_operaciones_propiedad (propiedad_id, operacion),
  KEY ix_operaciones_busqueda (operacion, publicada, moneda, precio),
  CONSTRAINT ck_operaciones_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT ck_operaciones_precio CHECK (precio IS NULL OR precio > 0),
  CONSTRAINT fk_operaciones_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE propiedad_amenities (
  propiedad_id  BIGINT UNSIGNED  NOT NULL,
  amenity_id    SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (propiedad_id, amenity_id),
  KEY ix_propiedad_amenities_amenity (amenity_id),
  CONSTRAINT fk_propiedad_amenities_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id) ON DELETE CASCADE,
  CONSTRAINT fk_propiedad_amenities_amenity FOREIGN KEY (amenity_id) REFERENCES amenities (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Fotos y planos procesados con sharp: WebP en varios tamaños, sin EXIF/GPS, con marca de agua opcional.
CREATE TABLE propiedad_medios (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id     BIGINT UNSIGNED NOT NULL,
  tipo             ENUM('foto','plano') NOT NULL DEFAULT 'foto',
  orden            SMALLINT UNSIGNED NOT NULL,
  portada          TINYINT(1)      NOT NULL DEFAULT 0,
  archivo_original VARCHAR(255)    NOT NULL COMMENT 'Privado; ya sin metadatos',
  variantes        JSON            NULL COMMENT '{"chica": "...", "media": "...", "grande": "..."}',
  ancho            SMALLINT UNSIGNED NULL,
  alto             SMALLINT UNSIGNED NULL,
  texto_alternativo VARCHAR(200)   NULL,
  con_marca_agua   TINYINT(1)      NOT NULL DEFAULT 0,
  estado           ENUM('procesando','lista','error') NOT NULL DEFAULT 'procesando',
  subido_por       BIGINT UNSIGNED NULL,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  portada_clave    BIGINT UNSIGNED GENERATED ALWAYS AS (IF(portada = 1, propiedad_id, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_medios_portada (portada_clave),
  KEY ix_medios_propiedad (propiedad_id, tipo, orden),
  CONSTRAINT fk_medios_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_medios_usuario FOREIGN KEY (subido_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE propiedad_titulares (
  propiedad_id  BIGINT UNSIGNED NOT NULL,
  persona_id    BIGINT UNSIGNED NOT NULL,
  porcentaje    DECIMAL(5,2)    NULL,
  principal     TINYINT(1)      NOT NULL DEFAULT 0 COMMENT 'Interlocutor principal',
  PRIMARY KEY (propiedad_id, persona_id),
  KEY ix_titulares_persona (persona_id),
  CONSTRAINT ck_titulares_porcentaje CHECK (porcentaje IS NULL OR (porcentaje > 0 AND porcentaje <= 100)),
  CONSTRAINT fk_titulares_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_titulares_persona FOREIGN KEY (persona_id) REFERENCES personas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE propiedad_estados_historial (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id    BIGINT UNSIGNED NOT NULL,
  estado_anterior VARCHAR(30)     NULL,
  estado_nuevo    VARCHAR(30)     NOT NULL,
  motivo_id       SMALLINT UNSIGNED NULL,
  comentario      VARCHAR(500)    NULL,
  usuario_id      BIGINT UNSIGNED NULL,
  cuenta_id       BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_estados_propiedad (propiedad_id, creado_en),
  CONSTRAINT fk_estados_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_estados_motivo FOREIGN KEY (motivo_id) REFERENCES motivos (id),
  CONSTRAINT fk_estados_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_estados_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE propiedad_precios_historial (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  operacion_id      BIGINT UNSIGNED NOT NULL COMMENT 'propiedad_operaciones.id',
  precio_anterior   DECIMAL(14,2)   NULL,
  precio_nuevo      DECIMAL(14,2)   NULL,
  moneda_anterior   CHAR(3)         NULL,
  moneda_nueva      CHAR(3)         NOT NULL,
  usuario_id        BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_precios_operacion (operacion_id, creado_en),
  CONSTRAINT fk_precios_operacion FOREIGN KEY (operacion_id) REFERENCES propiedad_operaciones (id),
  CONSTRAINT fk_precios_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Autorizaciones de venta/alquiler firmadas por el propietario, con vencimiento y avisos.
CREATE TABLE autorizaciones (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id       BIGINT UNSIGNED NOT NULL,
  operacion          ENUM('venta','alquiler','alquiler_temporario') NOT NULL,
  exclusiva          TINYINT(1)      NOT NULL DEFAULT 0,
  desde              DATE            NOT NULL,
  hasta              DATE            NOT NULL,
  honorarios_pct     DECIMAL(5,2)    NULL COMMENT 'Pactados con el propietario',
  honorarios_monto   DECIMAL(14,2)   NULL,
  honorarios_moneda  CHAR(3)         NULL,
  archivo            VARCHAR(255)    NULL COMMENT 'Autorización firmada (privado)',
  estado             ENUM('vigente','vencida','renovada','revocada') NOT NULL DEFAULT 'vigente',
  ultimo_aviso_dias  SMALLINT UNSIGNED NULL COMMENT 'Último aviso enviado (30, 15, 5…)',
  cargado_por        BIGINT UNSIGNED NULL,
  creado_en          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_autorizaciones_vencimiento (estado, hasta),
  KEY ix_autorizaciones_propiedad (propiedad_id, operacion),
  CONSTRAINT ck_autorizaciones_fechas CHECK (hasta >= desde),
  CONSTRAINT fk_autorizaciones_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_autorizaciones_usuario FOREIGN KEY (cargado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Documentación privada del inmueble (visible solo para el propietario y el equipo interno).
CREATE TABLE propiedad_documentos (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id   BIGINT UNSIGNED NOT NULL,
  tipo           ENUM('escritura','reglamento','expensas','impuestos','plano_municipal','otro') NOT NULL,
  nombre         VARCHAR(200)    NOT NULL,
  archivo        VARCHAR(255)    NOT NULL,
  tamano_bytes   INT UNSIGNED    NOT NULL,
  mime           VARCHAR(80)     NOT NULL,
  sha256         CHAR(64)        NOT NULL,
  subido_por     BIGINT UNSIGNED NULL,
  cuenta_id      BIGINT UNSIGNED NULL COMMENT 'Si lo subió el propietario desde el portal',
  creado_en      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  eliminado_en   DATETIME(3)     NULL,
  PRIMARY KEY (id),
  KEY ix_documentos_propiedad (propiedad_id, tipo),
  CONSTRAINT fk_documentos_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_documentos_usuario FOREIGN KEY (subido_por) REFERENCES usuarios (id),
  CONSTRAINT fk_documentos_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Puntos de interés calculados al publicar (OpenStreetMap), no en cada visita.
CREATE TABLE propiedad_puntos_interes (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id  BIGINT UNSIGNED NOT NULL,
  categoria     ENUM('transporte','educacion','salud','comercio','verde','otro') NOT NULL,
  nombre        VARCHAR(160)    NOT NULL,
  distancia_m   INT UNSIGNED    NOT NULL,
  calculado_en  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_poi_propiedad (propiedad_id, categoria, distancia_m),
  CONSTRAINT fk_poi_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Control de llaves.
CREATE TABLE llaves (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id   BIGINT UNSIGNED NOT NULL,
  codigo         VARCHAR(20)     NOT NULL COMMENT 'Número de llavero',
  descripcion    VARCHAR(200)    NULL,
  sucursal_id    BIGINT UNSIGNED NOT NULL DEFAULT 1,
  estado         ENUM('en_oficina','retirada','devuelta_propietario','extraviada') NOT NULL DEFAULT 'en_oficina',
  PRIMARY KEY (id),
  UNIQUE KEY uq_llaves_codigo (sucursal_id, codigo),
  KEY ix_llaves_propiedad (propiedad_id),
  CONSTRAINT fk_llaves_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_llaves_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE llaves_movimientos (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  llave_id        BIGINT UNSIGNED NOT NULL,
  tipo            ENUM('retiro','devolucion','entrega_propietario','extravio') NOT NULL,
  usuario_id      BIGINT UNSIGNED NULL COMMENT 'Quién la retira o devuelve',
  tercero         VARCHAR(120)    NULL COMMENT 'Si la retira alguien externo (colega, plomero)',
  devolucion_prevista DATETIME(3) NULL,
  registrado_por  BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_llaves_mov_llave (llave_id, creado_en),
  CONSTRAINT fk_llaves_mov_llave FOREIGN KEY (llave_id) REFERENCES llaves (id),
  CONSTRAINT fk_llaves_mov_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_llaves_mov_registro FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tasaciones con análisis comparativo de mercado (ACM).
CREATE TABLE tasaciones (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id     BIGINT UNSIGNED NOT NULL,
  tasador_id       BIGINT UNSIGNED NULL,
  estado           ENUM('solicitada','agendada','realizada','informada','cancelada') NOT NULL DEFAULT 'solicitada',
  fecha_visita     DATETIME(3)     NULL,
  operacion        ENUM('venta','alquiler') NOT NULL DEFAULT 'venta',
  valor_minimo     DECIMAL(14,2)   NULL,
  valor_sugerido   DECIMAL(14,2)   NULL,
  valor_maximo     DECIMAL(14,2)   NULL,
  moneda           CHAR(3)         NOT NULL DEFAULT 'USD',
  valor_pretendido DECIMAL(14,2)   NULL COMMENT 'Lo que pide el propietario',
  metodo           ENUM('comparativo','costo','renta','mixto') NOT NULL DEFAULT 'comparativo',
  conclusiones     TEXT            NULL,
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  informado_en     DATETIME(3)     NULL,
  PRIMARY KEY (id),
  KEY ix_tasaciones_propiedad (propiedad_id, creado_en),
  KEY ix_tasaciones_tasador (tasador_id, estado),
  CONSTRAINT ck_tasaciones_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT ck_tasaciones_rango CHECK (valor_minimo IS NULL OR valor_maximo IS NULL OR valor_minimo <= valor_maximo),
  CONSTRAINT fk_tasaciones_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_tasaciones_tasador FOREIGN KEY (tasador_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE tasacion_comparables (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tasacion_id       BIGINT UNSIGNED NOT NULL,
  propiedad_id      BIGINT UNSIGNED NULL COMMENT 'Si es de la propia cartera',
  descripcion       VARCHAR(300)    NULL COMMENT 'Si es externo (portal, colega)',
  fuente            VARCHAR(120)    NULL,
  direccion         VARCHAR(200)    NULL,
  sup_cubierta_m2   DECIMAL(10,2)   NULL,
  precio            DECIMAL(14,2)   NOT NULL,
  moneda            CHAR(3)         NOT NULL,
  es_cierre         TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = precio de cierre; 0 = de oferta',
  ajuste_pct        DECIMAL(6,2)    NULL COMMENT 'Ajuste por diferencias (+/-)',
  PRIMARY KEY (id),
  KEY ix_comparables_tasacion (tasacion_id),
  CONSTRAINT fk_comparables_tasacion FOREIGN KEY (tasacion_id) REFERENCES tasaciones (id) ON DELETE CASCADE,
  CONSTRAINT fk_comparables_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Importación de cartera desde la plantilla CSV propia.
CREATE TABLE importaciones (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tipo            ENUM('propiedades','personas') NOT NULL,
  archivo         VARCHAR(255)    NOT NULL,
  estado          ENUM('validando','con_errores','lista','importando','terminada','cancelada') NOT NULL DEFAULT 'validando',
  filas_total     INT UNSIGNED    NOT NULL DEFAULT 0,
  filas_ok        INT UNSIGNED    NOT NULL DEFAULT 0,
  filas_error     INT UNSIGNED    NOT NULL DEFAULT 0,
  creado_por      BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  terminado_en    DATETIME(3)     NULL,
  PRIMARY KEY (id),
  CONSTRAINT fk_importaciones_usuario FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE importacion_filas (
  importacion_id  BIGINT UNSIGNED NOT NULL,
  fila            INT UNSIGNED    NOT NULL,
  datos           JSON            NOT NULL,
  estado          ENUM('ok','error','advertencia','importada','omitida') NOT NULL,
  errores         JSON            NULL,
  entidad_id      BIGINT UNSIGNED NULL COMMENT 'Registro creado',
  PRIMARY KEY (importacion_id, fila),
  CONSTRAINT fk_importacion_filas FOREIGN KEY (importacion_id) REFERENCES importaciones (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
