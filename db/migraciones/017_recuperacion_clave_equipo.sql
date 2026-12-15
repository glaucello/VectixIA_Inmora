-- Recuperación de contraseña del equipo ("Olvidé mi contraseña" en /login).
--
-- Enlace de un solo uso, que vence, enviado por correo. Se guarda solo el hash del token. Uno nuevo
-- invalida los anteriores. Recuperar la contraseña no saltea el segundo factor: el próximo ingreso
-- pide igual el código de la app (o un código de recuperación).

CREATE TABLE enlaces_clave_usuario (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id  BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,
  expira_en   DATETIME(3)     NOT NULL,
  usado_en    DATETIME(3)     NULL,
  ip          VARCHAR(45)     NULL COMMENT 'Desde dónde se pidió',
  creado_en   DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_enlaces_clave_token (token_hash),
  KEY ix_enlaces_clave_usuario (usuario_id, creado_en),
  CONSTRAINT fk_enlaces_clave_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
