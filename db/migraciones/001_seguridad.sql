-- VectixIA Inmora · 001 · Seguridad, usuarios internos, roles y auditoría
-- Base: CRM VectixIA v3 (001 y 006). Cambios: roles y permisos en tabla (RBAC granular con alcance),
-- sucursales, usuario con matrícula opcional. Una sola inmobiliaria por base (sin tenant_id).
-- Convenciones: ids BIGINT UNSIGNED, fechas DATETIME(3) en UTC, utf8mb4_0900_ai_ci, InnoDB.

CREATE TABLE sucursales (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre          VARCHAR(80)     NOT NULL,
  direccion       VARCHAR(200)    NULL,
  telefono        VARCHAR(40)     NULL,
  email           VARCHAR(254)    NULL,
  activa          TINYINT(1)      NOT NULL DEFAULT 1,
  creado_en       DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en  DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_sucursales_nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

INSERT INTO sucursales (id, nombre) VALUES (1, 'Casa central');

CREATE TABLE usuarios (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email                  VARCHAR(254)    NOT NULL,
  nombre                 VARCHAR(120)    NOT NULL,
  telefono               VARCHAR(40)     NULL,
  matricula              VARCHAR(40)     NULL COMMENT 'Matrícula de corredor, si la tiene',
  sucursal_id            BIGINT UNSIGNED NOT NULL DEFAULT 1 COMMENT 'Sucursal principal',
  es_soporte             TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = cuenta de soporte de VectixIA: cada ingreso se audita y se avisa al admin',
  password_hash          VARCHAR(255)    NOT NULL,
  debe_cambiar_clave     TINYINT(1)      NOT NULL DEFAULT 0,
  invitado_por           BIGINT UNSIGNED NULL,
  mfa_secreto            VARBINARY(128)  NULL COMMENT 'Secreto TOTP cifrado con AES-256-GCM',
  mfa_secreto_pendiente  VARBINARY(128)  NULL COMMENT 'Secreto en alta, todavía sin confirmar',
  mfa_activo             TINYINT(1)      NOT NULL DEFAULT 0,
  totp_ultimo_paso       BIGINT          NULL COMMENT 'Evita reutilizar el mismo código TOTP',
  activo                 TINYINT(1)      NOT NULL DEFAULT 1,
  intentos_fallidos      INT UNSIGNED    NOT NULL DEFAULT 0,
  bloqueado_hasta        DATETIME(3)     NULL,
  ultimo_acceso          DATETIME(3)     NULL,
  creado_en              DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  actualizado_en         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email),
  KEY ix_usuarios_sucursal (sucursal_id, activo),
  CONSTRAINT fk_usuarios_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id),
  CONSTRAINT fk_usuarios_invitado_por FOREIGN KEY (invitado_por) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE usuario_sucursales (
  usuario_id   BIGINT UNSIGNED NOT NULL,
  sucursal_id  BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (usuario_id, sucursal_id),
  CONSTRAINT fk_usuario_sucursales_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT fk_usuario_sucursales_sucursal FOREIGN KEY (sucursal_id) REFERENCES sucursales (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- RBAC: cada rol tiene permisos; cada permiso asignado lleva un alcance de datos.
CREATE TABLE roles (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  clave        VARCHAR(40)     NOT NULL COMMENT 'Identificador estable usado por el código',
  nombre       VARCHAR(80)     NOT NULL,
  descripcion  VARCHAR(255)    NULL,
  de_sistema   TINYINT(1)      NOT NULL DEFAULT 0 COMMENT '1 = no se puede borrar',
  creado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_roles_clave (clave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE permisos (
  clave        VARCHAR(60)     NOT NULL COMMENT 'modulo.accion, p. ej. propiedades.publicar',
  modulo       VARCHAR(30)     NOT NULL,
  descripcion  VARCHAR(255)    NOT NULL,
  PRIMARY KEY (clave),
  KEY ix_permisos_modulo (modulo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE rol_permisos (
  rol_id        BIGINT UNSIGNED NOT NULL,
  permiso_clave VARCHAR(60)     NOT NULL,
  alcance       ENUM('propios','sucursal','todos') NOT NULL DEFAULT 'todos',
  PRIMARY KEY (rol_id, permiso_clave),
  CONSTRAINT fk_rol_permisos_rol FOREIGN KEY (rol_id) REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_rol_permisos_permiso FOREIGN KEY (permiso_clave) REFERENCES permisos (clave) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE usuario_roles (
  usuario_id  BIGINT UNSIGNED NOT NULL,
  rol_id      BIGINT UNSIGNED NOT NULL,
  PRIMARY KEY (usuario_id, rol_id),
  CONSTRAINT fk_usuario_roles_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE,
  CONSTRAINT fk_usuario_roles_rol FOREIGN KEY (rol_id) REFERENCES roles (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE sesiones (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id         BIGINT UNSIGNED NOT NULL,
  creada_en          DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expira_en          DATETIME(3)     NOT NULL COMMENT 'Vencimiento absoluto',
  ultimo_uso         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  revocada_en        DATETIME(3)     NULL,
  motivo_revocacion  VARCHAR(40)     NULL,
  ip                 VARCHAR(45)     NULL,
  agente             VARCHAR(255)    NULL,
  PRIMARY KEY (id),
  KEY ix_sesiones_usuario (usuario_id),
  CONSTRAINT fk_sesiones_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sesion_id   BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,
  creado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expira_en   DATETIME(3)     NOT NULL,
  usado_en    DATETIME(3)     NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_hash (token_hash),
  KEY ix_refresh_sesion (sesion_id),
  CONSTRAINT fk_refresh_sesion FOREIGN KEY (sesion_id) REFERENCES sesiones (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE codigos_recuperacion (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id   BIGINT UNSIGNED NOT NULL,
  codigo_hash  CHAR(64)        NOT NULL,
  usado_en     DATETIME(3)     NULL,
  creado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_recuperacion_hash (codigo_hash),
  KEY ix_recuperacion_usuario (usuario_id),
  CONSTRAINT fk_recuperacion_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Sin FK a propósito (como en el CRM): la auditoría sobrevive a cualquier borrado.
CREATE TABLE auditoria (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id   BIGINT UNSIGNED NULL,
  cuenta_id    BIGINT UNSIGNED NULL COMMENT 'Cuenta del portal, si la acción la hizo un buscador o propietario',
  accion       VARCHAR(60)     NOT NULL COMMENT 'p. ej. propiedad.precio, comision.aprobar, marca.publicar',
  entidad      VARCHAR(40)     NULL,
  entidad_id   BIGINT UNSIGNED NULL,
  antes        JSON            NULL,
  despues      JSON            NULL,
  detalle      JSON            NULL,
  ip           VARCHAR(45)     NULL,
  creado_en    DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY ix_auditoria_usuario (usuario_id, creado_en),
  KEY ix_auditoria_accion (accion, creado_en),
  KEY ix_auditoria_entidad (entidad, entidad_id, creado_en)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- ---------- Datos iniciales: roles y permisos ----------
INSERT INTO roles (clave, nombre, descripcion, de_sistema) VALUES
 ('admin',          'Administrador',        'Usuarios, marca, maestros, reglas y auditoría', 1),
 ('gerencia',       'Gerencia / Martillero', 'Supervisa toda la inmobiliaria, reasigna y aprueba cierres', 1),
 ('agente',         'Agente',               'Sus leads, propiedades, agenda y comisiones', 1),
 ('tasador',        'Tasador / Captador',   'Moderación, tasaciones y captación', 1),
 ('administracion', 'Administración',       'Reservas, honorarios, facturación y liquidaciones', 1),
 ('soporte',        'Soporte VectixIA',     'Acceso técnico auditado', 1);

INSERT INTO permisos (clave, modulo, descripcion) VALUES
 ('configuracion.ver','configuracion','Ver configuración'),
 ('configuracion.editar','configuracion','Editar datos de la inmobiliaria y parámetros'),
 ('marca.editar','configuracion','Editar el borrador de la marca'),
 ('marca.publicar','configuracion','Publicar una versión de la marca'),
 ('usuarios.gestionar','configuracion','Alta, baja y roles de usuarios'),
 ('auditoria.ver','configuracion','Consultar la auditoría'),
 ('maestros.editar','configuracion','Editar tablas maestras (tipos, amenities, motivos, ubicaciones)'),
 ('propiedades.ver','inventario','Ver propiedades'),
 ('propiedades.crear','inventario','Crear propiedades'),
 ('propiedades.editar','inventario','Editar propiedades'),
 ('propiedades.precio','inventario','Cambiar precios'),
 ('propiedades.publicar','inventario','Aprobar y publicar propiedades'),
 ('propiedades.baja','inventario','Dar de baja propiedades'),
 ('propiedades.importar','inventario','Importar cartera'),
 ('propiedades.documentos','inventario','Ver documentación privada'),
 ('tasaciones.gestionar','inventario','Cargar y aprobar tasaciones'),
 ('llaves.gestionar','inventario','Registrar movimientos de llaves'),
 ('personas.ver','crm','Ver contactos'),
 ('personas.editar','crm','Editar contactos'),
 ('personas.fusionar','crm','Fusionar contactos duplicados'),
 ('oportunidades.ver','crm','Ver oportunidades'),
 ('oportunidades.editar','crm','Mover y editar oportunidades'),
 ('oportunidades.asignar','crm','Asignar y reasignar responsables'),
 ('visitas.gestionar','crm','Agendar y registrar visitas'),
 ('crm.reglas','crm','Editar embudos y reglas de asignación'),
 ('operaciones.ver','operaciones','Ver ofertas, reservas y operaciones'),
 ('operaciones.editar','operaciones','Registrar ofertas y reservas'),
 ('operaciones.cerrar','operaciones','Aprobar el cierre de una operación'),
 ('comisiones.ver','operaciones','Ver comisiones'),
 ('comisiones.reglas','operaciones','Editar esquemas de comisión'),
 ('comisiones.preparar','operaciones','Preparar liquidaciones'),
 ('comisiones.aprobar','operaciones','Aprobar liquidaciones'),
 ('comisiones.pagar','operaciones','Registrar pagos de liquidaciones'),
 ('facturacion.emitir','facturacion','Emitir comprobantes en ARCA'),
 ('facturacion.configurar','facturacion','Certificado, puntos de venta y datos fiscales'),
 ('cobros.registrar','facturacion','Registrar y anular cobros'),
 ('alquileres.gestionar','alquileres','Contratos, cuotas y cobranzas de alquiler'),
 ('alquileres.liquidar','alquileres','Liquidar al propietario'),
 ('reportes.ver','reportes','Ver reportes y tablero gerencial'),
 ('integraciones.gestionar','configuracion','Webhooks, tokens de API, correo, WhatsApp y mapas');

-- Admin: todo.
INSERT INTO rol_permisos (rol_id, permiso_clave, alcance)
SELECT r.id, p.clave, 'todos' FROM roles r CROSS JOIN permisos p WHERE r.clave = 'admin';

-- Gerencia: todo menos configuración técnica, usuarios y marca.
INSERT INTO rol_permisos (rol_id, permiso_clave, alcance)
SELECT r.id, p.clave, 'todos' FROM roles r CROSS JOIN permisos p
 WHERE r.clave = 'gerencia'
   AND p.clave NOT IN ('configuracion.editar','marca.editar','marca.publicar','usuarios.gestionar',
                       'integraciones.gestionar','facturacion.configurar','comisiones.pagar');

-- Agente: lo propio.
INSERT INTO rol_permisos (rol_id, permiso_clave, alcance)
SELECT r.id, p.clave, 'propios' FROM roles r CROSS JOIN permisos p
 WHERE r.clave = 'agente'
   AND p.clave IN ('propiedades.ver','propiedades.crear','propiedades.editar','propiedades.documentos','llaves.gestionar',
                   'personas.ver','personas.editar','oportunidades.ver','oportunidades.editar','visitas.gestionar',
                   'operaciones.ver','operaciones.editar','comisiones.ver');

-- Tasador: captación y moderación sobre toda la cartera.
INSERT INTO rol_permisos (rol_id, permiso_clave, alcance)
SELECT r.id, p.clave, 'todos' FROM roles r CROSS JOIN permisos p
 WHERE r.clave = 'tasador'
   AND p.clave IN ('propiedades.ver','propiedades.crear','propiedades.editar','propiedades.precio','propiedades.documentos',
                   'tasaciones.gestionar','llaves.gestionar','personas.ver','personas.editar','oportunidades.ver',
                   'oportunidades.editar','visitas.gestionar');

-- Administración: prepara y paga, no aprueba liquidaciones.
INSERT INTO rol_permisos (rol_id, permiso_clave, alcance)
SELECT r.id, p.clave, 'todos' FROM roles r CROSS JOIN permisos p
 WHERE r.clave = 'administracion'
   AND p.clave IN ('propiedades.ver','personas.ver','operaciones.ver','operaciones.editar','comisiones.ver',
                   'comisiones.preparar','comisiones.pagar','facturacion.emitir','cobros.registrar',
                   'alquileres.gestionar','alquileres.liquidar','reportes.ver');

-- Soporte: configuración y auditoría (cada ingreso se audita y se avisa al admin desde la aplicación).
INSERT INTO rol_permisos (rol_id, permiso_clave, alcance)
SELECT r.id, p.clave, 'todos' FROM roles r CROSS JOIN permisos p
 WHERE r.clave = 'soporte'
   AND p.clave IN ('configuracion.ver','configuracion.editar','auditoria.ver','integraciones.gestionar',
                   'facturacion.configurar','maestros.editar');
