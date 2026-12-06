-- VectixIA Inmora · 008 · CRM: embudos, consultas, oportunidades, búsquedas activas, agenda y matching
-- O-4: embudos configurables con dos de fábrica (Demanda y Captación). Las etapas dejan de ser ENUM.
-- Base: CRM VectixIA v3 (oportunidades, oportunidad_historial, interacciones, reglas_asignacion).

CREATE TABLE embudos (
  id          SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  clave       VARCHAR(30)     NOT NULL,
  nombre      VARCHAR(60)     NOT NULL,
  tipo        ENUM('demanda','captacion') NOT NULL,
  orden       SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  activo      TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_embudos_clave (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE etapas_embudo (
  id           SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT,
  embudo_id    SMALLINT UNSIGNED NOT NULL,
  clave        VARCHAR(40)     NOT NULL,
  nombre       VARCHAR(60)     NOT NULL,
  orden        SMALLINT UNSIGNED NOT NULL,
  resultado    ENUM('abierta','ganada','perdida') NOT NULL DEFAULT 'abierta',
  probabilidad TINYINT UNSIGNED NULL COMMENT 'Para el pronóstico ponderado (0 a 100)',
  activa       TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_etapas_clave (embudo_id, clave),
  KEY ix_etapas_orden (embudo_id, orden),
  CONSTRAINT ck_etapas_probabilidad CHECK (probabilidad IS NULL OR probabilidad <= 100),
  CONSTRAINT fk_etapas_embudo FOREIGN KEY (embudo_id) REFERENCES embudos (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO embudos (id, clave, nombre, tipo, orden) VALUES
 (1, 'demanda',   'Demanda (compradores e inquilinos)', 'demanda',   1),
 (2, 'captacion', 'Captación de propietarios',          'captacion', 2);

INSERT INTO etapas_embudo (embudo_id, clave, nombre, orden, resultado, probabilidad) VALUES
 (1,'nuevo','Nuevo contacto',1,'abierta',5),
 (1,'contactado','Contactado',2,'abierta',10),
 (1,'calificado','Calificado',3,'abierta',20),
 (1,'visita_programada','Visita programada',4,'abierta',35),
 (1,'visita_realizada','Visita realizada',5,'abierta',50),
 (1,'oferta_reserva','Oferta / Reserva',6,'abierta',75),
 (1,'ganada','Cierre ganado',7,'ganada',100),
 (1,'perdida','Perdido',8,'perdida',0),
 (2,'contacto','Contacto de propietario',1,'abierta',10),
 (2,'tasacion_agendada','Tasación agendada',2,'abierta',30),
 (2,'tasada','Tasada',3,'abierta',50),
 (2,'autorizacion_firmada','Autorización firmada',4,'abierta',85),
 (2,'publicada','Publicada',5,'ganada',100),
 (2,'perdida','Perdida',6,'perdida',0);

CREATE TABLE oportunidades (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id        BIGINT UNSIGNED NOT NULL,
  embudo_id         SMALLINT UNSIGNED NOT NULL,
  etapa_id          SMALLINT UNSIGNED NOT NULL,
  titulo            VARCHAR(160)    NULL,
  operacion         ENUM('compra','alquiler','alquiler_temporario','venta','alquilar_propiedad') NOT NULL
                    COMMENT 'compra/alquiler: demanda. venta/alquilar_propiedad: captación',
  propiedad_id      BIGINT UNSIGNED NULL COMMENT 'Propiedad consultada (demanda) o captada (captación)',
  responsable_id    BIGINT UNSIGNED NULL,
  sucursal_id       BIGINT UNSIGNED NULL,
  monto_estimado    DECIMAL(14,2)   NULL,
  moneda            CHAR(3)         NULL,
  motivo_perdida_id SMALLINT UNSIGNED NULL,
  detalle_perdida   VARCHAR(300)    NULL,
  proxima_accion    VARCHAR(200)    NULL,
  proxima_accion_en DATETIME(3)     NULL,
  primer_contacto_en DATETIME(3)    NULL COMMENT 'Para medir el tiempo de primera respuesta',
  cerrada_en        DATETIME(3)     NULL,
  creado_por        BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  eliminado_en      DATETIME(3)     NULL,
  PRIMARY KEY (id),
  KEY ix_oportunidades_tablero (embudo_id, etapa_id, responsable_id),
  KEY ix_oportunidades_persona (persona_id),
  KEY ix_oportunidades_propiedad (propiedad_id),
  KEY ix_oportunidades_responsable (responsable_id, actualizado_en),
  KEY ix_oportunidades_accion (proxima_accion_en),
  CONSTRAINT ck_oportunidades_moneda CHECK (moneda IS NULL OR moneda IN ('ARS','USD')),
  CONSTRAINT fk_oportunidades_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_oportunidades_embudo FOREIGN KEY (embudo_id) REFERENCES embudos (id),
  CONSTRAINT fk_oportunidades_etapa FOREIGN KEY (etapa_id) REFERENCES etapas_embudo (id),
  CONSTRAINT fk_oportunidades_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_oportunidades_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios (id),
  CONSTRAINT fk_oportunidades_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id),
  CONSTRAINT fk_oportunidades_motivo FOREIGN KEY (motivo_perdida_id) REFERENCES motivos (id),
  CONSTRAINT fk_oportunidades_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE oportunidad_historial (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  oportunidad_id    BIGINT UNSIGNED NOT NULL,
  tipo              ENUM('etapa','responsable','monto') NOT NULL,
  etapa_anterior_id SMALLINT UNSIGNED NULL,
  etapa_nueva_id    SMALLINT UNSIGNED NULL,
  responsable_anterior_id BIGINT UNSIGNED NULL,
  responsable_nuevo_id    BIGINT UNSIGNED NULL,
  monto             DECIMAL(14,2)   NULL,
  moneda            CHAR(3)         NULL,
  usuario_id        BIGINT UNSIGNED NULL,
  creado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_oport_hist (oportunidad_id, creado_en),
  CONSTRAINT fk_oport_hist_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_oport_hist_etapa_ant FOREIGN KEY (etapa_anterior_id) REFERENCES etapas_embudo (id),
  CONSTRAINT fk_oport_hist_etapa_nueva FOREIGN KEY (etapa_nueva_id) REFERENCES etapas_embudo (id),
  CONSTRAINT fk_oport_hist_resp_ant FOREIGN KEY (responsable_anterior_id) REFERENCES usuarios (id),
  CONSTRAINT fk_oport_hist_resp_nuevo FOREIGN KEY (responsable_nuevo_id) REFERENCES usuarios (id),
  CONSTRAINT fk_oport_hist_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Cada entrada (formulario, WhatsApp, teléfono, salón, portal externo). Crea o actualiza persona y oportunidad.
CREATE TABLE consultas (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id      BIGINT UNSIGNED NOT NULL,
  oportunidad_id  BIGINT UNSIGNED NULL,
  propiedad_id    BIGINT UNSIGNED NULL,
  tipo            ENUM('consulta','solicitud_visita','tasacion','busqueda_activa','contacto_general','alta_propietario') NOT NULL,
  canal           ENUM('web','whatsapp','instagram','telefono','salon','portal_externo','email','otro') NOT NULL,
  mensaje         TEXT            NULL,
  utm_fuente      VARCHAR(60)     NULL,
  utm_medio       VARCHAR(60)     NULL,
  utm_campana     VARCHAR(100)    NULL,
  integracion_id  BIGINT UNSIGNED NULL COMMENT 'Token de API por el que entró (n8n, Zernio)',
  cuenta_id       BIGINT UNSIGNED NULL,
  registrado_por  BIGINT UNSIGNED NULL COMMENT 'Usuario interno si se cargó a mano',
  ip              VARCHAR(45)     NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_consultas_persona (persona_id, creado_en),
  KEY ix_consultas_propiedad (propiedad_id, creado_en),
  KEY ix_consultas_fecha (creado_en, canal),
  CONSTRAINT fk_consultas_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_consultas_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_consultas_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_consultas_integracion FOREIGN KEY (integracion_id) REFERENCES tokens_api (id),
  CONSTRAINT fk_consultas_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id),
  CONSTRAINT fk_consultas_usuario FOREIGN KEY (registrado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Perfil de demanda estructurado (lo que busca alguien, esté publicado o no). Base del matching.
CREATE TABLE busquedas_activas (
  id               BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id       BIGINT UNSIGNED NOT NULL,
  oportunidad_id   BIGINT UNSIGNED NULL,
  operacion        ENUM('venta','alquiler','alquiler_temporario') NOT NULL COMMENT 'Lo que se ofrece en la propiedad buscada',
  precio_minimo    DECIMAL(14,2)   NULL,
  precio_maximo    DECIMAL(14,2)   NULL,
  moneda           CHAR(3)         NOT NULL,
  ambientes_min    TINYINT UNSIGNED NULL,
  dormitorios_min  TINYINT UNSIGNED NULL,
  banos_min        TINYINT UNSIGNED NULL,
  cocheras_min     TINYINT UNSIGNED NULL,
  sup_min_m2       DECIMAL(10,2)   NULL,
  expensas_maximas DECIMAL(14,2)   NULL,
  amenities        JSON            NULL COMMENT 'Lista de claves obligatorias',
  apto_credito     TINYINT(1)      NULL,
  acepta_mascotas  TINYINT(1)      NULL,
  comentarios      VARCHAR(1000)   NULL,
  activa           TINYINT(1)      NOT NULL DEFAULT 1,
  notificar        TINYINT(1)      NOT NULL DEFAULT 1 COMMENT 'Enviar coincidencias a la persona (con consentimiento)',
  creado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_busquedas_activas_matching (activa, operacion, moneda, precio_maximo),
  KEY ix_busquedas_activas_persona (persona_id),
  CONSTRAINT ck_busquedas_moneda CHECK (moneda IN ('ARS','USD')),
  CONSTRAINT ck_busquedas_precio CHECK (precio_minimo IS NULL OR precio_maximo IS NULL OR precio_minimo <= precio_maximo),
  CONSTRAINT fk_busquedas_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_busquedas_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE busqueda_activa_ubicaciones (
  busqueda_id   BIGINT UNSIGNED NOT NULL,
  ubicacion_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (busqueda_id, ubicacion_id),
  KEY ix_bau_ubicacion (ubicacion_id),
  CONSTRAINT fk_bau_busqueda FOREIGN KEY (busqueda_id) REFERENCES busquedas_activas (id) ON DELETE CASCADE,
  CONSTRAINT fk_bau_ubicacion FOREIGN KEY (ubicacion_id) REFERENCES ubicaciones (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE busqueda_activa_tipos (
  busqueda_id        BIGINT UNSIGNED   NOT NULL,
  tipo_propiedad_id  SMALLINT UNSIGNED NOT NULL,
  PRIMARY KEY (busqueda_id, tipo_propiedad_id),
  CONSTRAINT fk_bat_busqueda FOREIGN KEY (busqueda_id) REFERENCES busquedas_activas (id) ON DELETE CASCADE,
  CONSTRAINT fk_bat_tipo FOREIGN KEY (tipo_propiedad_id) REFERENCES tipos_propiedad (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Línea de tiempo de la ficha 360 [Reuso ampliado].
CREATE TABLE interacciones (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  persona_id      BIGINT UNSIGNED NOT NULL,
  oportunidad_id  BIGINT UNSIGNED NULL,
  propiedad_id    BIGINT UNSIGNED NULL,
  tipo            ENUM('llamada','nota','correo','whatsapp','instagram','reunion','visita','propiedad_enviada','sistema') NOT NULL,
  direccion       ENUM('entrante','saliente','interna') NOT NULL DEFAULT 'interna',
  resumen         TEXT            NOT NULL,
  externo_id      VARCHAR(120)    NULL COMMENT 'Id del mensaje en el canal externo (evita duplicados)',
  usuario_id      BIGINT UNSIGNED NULL,
  integracion_id  BIGINT UNSIGNED NULL,
  ocurrio_en      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_interacciones_externo (externo_id),
  KEY ix_interacciones_persona (persona_id, ocurrio_en),
  KEY ix_interacciones_oportunidad (oportunidad_id, ocurrio_en),
  CONSTRAINT fk_interacciones_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_interacciones_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_interacciones_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_interacciones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id),
  CONSTRAINT fk_interacciones_integracion FOREIGN KEY (integracion_id) REFERENCES tokens_api (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE tareas (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  titulo          VARCHAR(200)    NOT NULL,
  detalle         VARCHAR(1000)   NULL,
  responsable_id  BIGINT UNSIGNED NOT NULL,
  vence_en        DATETIME(3)     NULL,
  prioridad       ENUM('baja','normal','alta') NOT NULL DEFAULT 'normal',
  estado          ENUM('pendiente','hecha','cancelada') NOT NULL DEFAULT 'pendiente',
  persona_id      BIGINT UNSIGNED NULL,
  oportunidad_id  BIGINT UNSIGNED NULL,
  propiedad_id    BIGINT UNSIGNED NULL,
  origen          ENUM('manual','sla','autorizacion','sistema') NOT NULL DEFAULT 'manual',
  creado_por      BIGINT UNSIGNED NULL,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  hecha_en        DATETIME(3)     NULL,
  PRIMARY KEY (id),
  KEY ix_tareas_responsable (responsable_id, estado, vence_en),
  CONSTRAINT fk_tareas_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios (id),
  CONSTRAINT fk_tareas_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_tareas_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_tareas_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_tareas_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Agenda de visitas. El conflicto horario del agente se controla en la aplicación (en transacción).
CREATE TABLE visitas (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id          BIGINT UNSIGNED NOT NULL,
  persona_id            BIGINT UNSIGNED NOT NULL,
  oportunidad_id        BIGINT UNSIGNED NULL,
  agente_id             BIGINT UNSIGNED NOT NULL,
  inicio                DATETIME(3)     NOT NULL,
  fin                   DATETIME(3)     NOT NULL,
  estado                ENUM('solicitada','confirmada','realizada','cancelada','ausente') NOT NULL DEFAULT 'solicitada',
  motivo_cancelacion_id SMALLINT UNSIGNED NULL,
  confirmada_en         DATETIME(3)     NULL,
  recordatorio_enviado_en DATETIME(3)   NULL,
  interes               TINYINT UNSIGNED NULL COMMENT 'Encuesta post-visita: 1 a 5',
  nota_interna          VARCHAR(1000)   NULL,
  devolucion_propietario VARCHAR(1000)  NULL COMMENT 'Lo que ve el dueño; sin datos del interesado',
  devolucion_visible    TINYINT(1)      NOT NULL DEFAULT 0,
  creado_por            BIGINT UNSIGNED NULL,
  cuenta_id             BIGINT UNSIGNED NULL COMMENT 'Si la pidió un buscador desde el portal',
  creado_en             DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en        DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_visitas_agente (agente_id, inicio),
  KEY ix_visitas_propiedad (propiedad_id, inicio),
  KEY ix_visitas_persona (persona_id, inicio),
  CONSTRAINT ck_visitas_horario CHECK (fin > inicio),
  CONSTRAINT ck_visitas_interes CHECK (interes IS NULL OR interes BETWEEN 1 AND 5),
  CONSTRAINT fk_visitas_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_visitas_persona FOREIGN KEY (persona_id) REFERENCES personas (id),
  CONSTRAINT fk_visitas_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_visitas_agente FOREIGN KEY (agente_id) REFERENCES usuarios (id),
  CONSTRAINT fk_visitas_motivo FOREIGN KEY (motivo_cancelacion_id) REFERENCES motivos (id),
  CONSTRAINT fk_visitas_creado_por FOREIGN KEY (creado_por) REFERENCES usuarios (id),
  CONSTRAINT fk_visitas_cuenta FOREIGN KEY (cuenta_id) REFERENCES cuentas_portal (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE propiedades_enviadas (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  oportunidad_id  BIGINT UNSIGNED NOT NULL,
  propiedad_id    BIGINT UNSIGNED NOT NULL,
  canal           ENUM('email','whatsapp','enlace') NOT NULL,
  token_enlace    CHAR(32)        NULL COMMENT 'Enlace de selección para ver sin registrarse',
  enviada_por     BIGINT UNSIGNED NULL,
  enviada_en      DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  vista_en        DATETIME(3)     NULL,
  reaccion        ENUM('sin_respuesta','me_interesa','no_me_interesa','pidio_visita') NOT NULL DEFAULT 'sin_respuesta',
  PRIMARY KEY (id),
  UNIQUE KEY uq_enviadas (oportunidad_id, propiedad_id),
  UNIQUE KEY uq_enviadas_token (token_enlace),
  CONSTRAINT fk_enviadas_oportunidad FOREIGN KEY (oportunidad_id) REFERENCES oportunidades (id),
  CONSTRAINT fk_enviadas_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_enviadas_usuario FOREIGN KEY (enviada_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Asignación automática [Reuso ampliado]: primera regla que coincide; si ninguna, rotativa.
-- Antes de las reglas se aplica "captador de la propiedad" si el parámetro lo indica.
CREATE TABLE reglas_asignacion (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  orden              SMALLINT UNSIGNED NOT NULL,
  embudo_id          SMALLINT UNSIGNED NULL,
  canal              ENUM('web','whatsapp','instagram','telefono','salon','portal_externo','email','otro') NULL,
  operacion          ENUM('venta','alquiler','alquiler_temporario') NULL,
  tipo_propiedad_id  SMALLINT UNSIGNED NULL,
  ubicacion_id       BIGINT UNSIGNED NULL COMMENT 'Incluye las ubicaciones hijas',
  sucursal_id        BIGINT UNSIGNED NULL,
  responsable_id     BIGINT UNSIGNED NOT NULL,
  activa             TINYINT(1)      NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  KEY ix_reglas_orden (activa, orden),
  CONSTRAINT fk_reglas_embudo FOREIGN KEY (embudo_id) REFERENCES embudos (id),
  CONSTRAINT fk_reglas_tipo FOREIGN KEY (tipo_propiedad_id) REFERENCES tipos_propiedad (id),
  CONSTRAINT fk_reglas_ubicacion FOREIGN KEY (ubicacion_id) REFERENCES ubicaciones (id),
  CONSTRAINT fk_reglas_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id),
  CONSTRAINT fk_reglas_responsable FOREIGN KEY (responsable_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE asignacion_rotativa (
  sucursal_id        BIGINT UNSIGNED NOT NULL,
  ultimo_usuario_id  BIGINT UNSIGNED NULL,
  PRIMARY KEY (sucursal_id),
  CONSTRAINT fk_rotativa_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id),
  CONSTRAINT fk_rotativa_usuario FOREIGN KEY (ultimo_usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO asignacion_rotativa (sucursal_id) VALUES (1);

-- Resultado del matching (explicable): por qué coincide y con qué puntaje.
CREATE TABLE coincidencias (
  id                    BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  propiedad_id          BIGINT UNSIGNED NOT NULL,
  busqueda_activa_id    BIGINT UNSIGNED NULL,
  busqueda_guardada_id  BIGINT UNSIGNED NULL,
  disparador            ENUM('publicacion','baja_precio','nueva_busqueda','recalculo') NOT NULL,
  puntaje               TINYINT UNSIGNED NOT NULL COMMENT '0 a 100',
  detalle               JSON            NOT NULL COMMENT 'Criterio por criterio: cumple / no cumple / parcial',
  estado                ENUM('nueva','notificada','descartada','enviada') NOT NULL DEFAULT 'nueva',
  notificado_agente_en  DATETIME(3)     NULL,
  notificado_persona_en DATETIME(3)     NULL,
  creado_en             DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_coincidencias_activa (propiedad_id, busqueda_activa_id),
  UNIQUE KEY uq_coincidencias_guardada (propiedad_id, busqueda_guardada_id),
  KEY ix_coincidencias_estado (estado, creado_en),
  CONSTRAINT ck_coincidencias_origen CHECK ((busqueda_activa_id IS NULL) <> (busqueda_guardada_id IS NULL)),
  CONSTRAINT ck_coincidencias_puntaje CHECK (puntaje <= 100),
  CONSTRAINT fk_coincidencias_propiedad FOREIGN KEY (propiedad_id) REFERENCES propiedades (id),
  CONSTRAINT fk_coincidencias_activa FOREIGN KEY (busqueda_activa_id) REFERENCES busquedas_activas (id),
  CONSTRAINT fk_coincidencias_guardada FOREIGN KEY (busqueda_guardada_id) REFERENCES busquedas_guardadas (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
