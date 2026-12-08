-- VectixIA Inmora · 014 · CRM (Fase 2, bloque 6): consultas, asignación y SLA de primera respuesta
-- Las tablas del CRM están desde la 008; acá van los índices y parámetros que necesita el código.

-- "Captador de la propiedad" antes de las reglas de asignación (comentario de reglas_asignacion, 008).
INSERT INTO parametros (clave, valor, descripcion) VALUES
 ('crm.asignar_al_captador', CAST('true' AS JSON), 'Una consulta por una propiedad va primero a su captador (si está activo)');

-- Límite de consultas del portal por IP (antispam) y búsquedas de la ficha 360.
ALTER TABLE consultas
  ADD KEY ix_consultas_ip (ip, creado_en),
  ADD KEY ix_consultas_oportunidad (oportunidad_id, creado_en);

-- El worker busca las oportunidades sin primer contacto y si ya tienen la tarea del SLA.
ALTER TABLE oportunidades
  ADD KEY ix_oportunidades_sla (primer_contacto_en, cerrada_en, creado_en);

ALTER TABLE tareas
  ADD KEY ix_tareas_oportunidad (oportunidad_id, origen, estado),
  ADD KEY ix_tareas_persona (persona_id, estado);
