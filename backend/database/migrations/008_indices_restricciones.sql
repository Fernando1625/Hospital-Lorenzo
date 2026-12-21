BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '007'
    ) THEN
        RAISE EXCEPTION 'La migracion 007 no esta aplicada';
    END IF;
END $$;

CREATE INDEX idx_usuarios_rol
ON public.usuarios (rol_id);

CREATE INDEX idx_sesiones_usuario
ON public.sesiones (usuario_id);

CREATE INDEX idx_sesiones_expiracion
ON public.sesiones (expira_en)
WHERE revocado_en IS NULL;

CREATE INDEX idx_auditoria_usuario_fecha
ON public.auditoria (usuario_id, fecha_evento DESC);

CREATE INDEX idx_auditoria_fecha
ON public.auditoria (fecha_evento DESC);

CREATE INDEX idx_pacientes_apellidos_nombres
ON public.pacientes (LOWER(apellidos), LOWER(nombres));

CREATE INDEX idx_medicos_apellidos_nombres
ON public.medicos (LOWER(apellidos), LOWER(nombres));

CREATE INDEX idx_medicos_especialidades_especialidad
ON public.medicos_especialidades (especialidad_id);

CREATE INDEX idx_horarios_medico_dia
ON public.horarios (medico_id, dia_semana);

CREATE INDEX idx_citas_medico_fecha
ON public.citas (medico_id, fecha, hora_inicio);

CREATE INDEX idx_citas_paciente_fecha
ON public.citas (paciente_id, fecha DESC);

CREATE INDEX idx_citas_especialidad
ON public.citas (especialidad_id);

CREATE INDEX idx_citas_fecha_estado
ON public.citas (fecha, estado);

CREATE INDEX idx_atenciones_paciente_fecha
ON public.atenciones (paciente_id, fecha_atencion DESC);

CREATE INDEX idx_atenciones_medico_fecha
ON public.atenciones (medico_id, fecha_atencion DESC);

CREATE INDEX idx_rectificaciones_atencion_fecha
ON public.rectificaciones_atenciones (
    atencion_id,
    fecha_rectificacion DESC
);

CREATE INDEX idx_rectificaciones_usuario
ON public.rectificaciones_atenciones (usuario_id);

CREATE INDEX idx_facturas_paciente_fecha
ON public.facturas (paciente_id, fecha_emision DESC);

CREATE INDEX idx_facturas_estado_fecha
ON public.facturas (estado, fecha_emision DESC);

CREATE INDEX idx_detalles_factura
ON public.detalles_factura (factura_id);

CREATE INDEX idx_pagos_fecha
ON public.pagos (fecha_pago DESC);

CREATE INDEX idx_dfi_impuesto
ON public.detalles_factura_impuestos (impuesto_id);

CREATE INDEX idx_notas_credito_factura
ON public.notas_credito (factura_id);

CREATE INDEX idx_dnc_detalle_factura
ON public.detalles_nota_credito (detalle_factura_id);

CREATE INDEX idx_dnci_impuesto
ON public.detalles_nota_credito_impuestos (impuesto_id);

CREATE INDEX idx_comprobantes_estado_fecha
ON public.comprobantes_electronicos (
    estado_tributario,
    fecha_emision
);

CREATE INDEX idx_eventos_comprobante_fecha
ON public.eventos_comprobantes (
    comprobante_id,
    fecha_evento DESC
);

CREATE INDEX idx_envios_comprobante
ON public.envios_correo (comprobante_id);

CREATE INDEX idx_envios_pendientes
ON public.envios_correo (proximo_intento, id)
WHERE estado IN ('PENDIENTE', 'FALLIDO');

CREATE INDEX idx_tareas_disponibles
ON public.tareas_pendientes (disponible_desde, id)
WHERE estado = 'PENDIENTE';

CREATE INDEX idx_tareas_bloqueadas
ON public.tareas_pendientes (bloqueado_hasta, id)
WHERE estado = 'PROCESANDO';

ALTER TABLE public.usuarios
ADD CONSTRAINT chk_usuarios_formato_identificadores
CHECK (
    nombre_usuario = btrim(nombre_usuario)
    AND correo = btrim(correo)
);

ALTER TABLE public.pacientes
ADD CONSTRAINT chk_pacientes_contacto
CHECK (
    btrim(telefono) <> ''
    AND btrim(correo) <> ''
    AND btrim(direccion) <> ''
);

ALTER TABLE public.medicos
ADD CONSTRAINT chk_medicos_contacto
CHECK (
    btrim(telefono) <> ''
    AND btrim(correo) <> ''
);

ALTER TABLE public.atenciones
ADD CONSTRAINT chk_atenciones_valores_numericos
CHECK (
    temperatura <> 'NaN'::NUMERIC
    AND peso <> 'NaN'::NUMERIC
    AND estatura <> 'NaN'::NUMERIC
);

ALTER TABLE public.impuestos
ADD CONSTRAINT ex_impuestos_vigencia
EXCLUDE USING gist (
    codigo WITH =,
    codigo_porcentaje WITH =,
    daterange(
        vigente_desde,
        vigente_hasta,
        '[]'
    ) WITH &&
);

ALTER TABLE public.detalles_factura_impuestos
ADD CONSTRAINT chk_dfi_codigos
CHECK (
    codigo ~ '^[0-9]+$'
    AND codigo_porcentaje ~ '^[0-9]+$'
);

ALTER TABLE public.detalles_nota_credito_impuestos
ADD CONSTRAINT chk_dnci_codigos
CHECK (
    codigo ~ '^[0-9]+$'
    AND codigo_porcentaje ~ '^[0-9]+$'
);

ALTER TABLE public.notas_credito
ADD CONSTRAINT uq_notas_credito_factura
UNIQUE (id, factura_id);

ALTER TABLE public.detalles_factura
ADD CONSTRAINT uq_detalles_factura_origen
UNIQUE (id, factura_id);

ALTER TABLE public.detalles_nota_credito
ADD COLUMN factura_id INTEGER NOT NULL;

ALTER TABLE public.detalles_nota_credito
ADD CONSTRAINT fk_dnc_nota_factura
FOREIGN KEY (nota_credito_id, factura_id)
REFERENCES public.notas_credito(id, factura_id)
ON DELETE RESTRICT;

ALTER TABLE public.detalles_nota_credito
ADD CONSTRAINT fk_dnc_detalle_factura_origen
FOREIGN KEY (detalle_factura_id, factura_id)
REFERENCES public.detalles_factura(id, factura_id)
ON DELETE RESTRICT;

ALTER TABLE public.comprobantes_electronicos
ADD CONSTRAINT chk_comprobantes_numero_autorizacion
CHECK (
    numero_autorizacion IS NULL
    OR numero_autorizacion ~ '^[0-9]{49}$'
);

ALTER TABLE public.comprobantes_electronicos
ADD CONSTRAINT chk_comprobantes_version_xml
CHECK (
    btrim(version_xml) <> ''
);

ALTER TABLE public.tareas_pendientes
ADD CONSTRAINT chk_tareas_intentos_disponibles
CHECK (
    estado <> 'PENDIENTE'
    OR intentos < max_intentos
);

CREATE FUNCTION public.fn_actualizar_fecha_modificacion()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    IF NEW IS DISTINCT FROM OLD THEN
        NEW.actualizado_en := clock_timestamp();
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_usuarios_actualizado_en
BEFORE UPDATE ON public.usuarios
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

CREATE TRIGGER trg_pacientes_actualizado_en
BEFORE UPDATE ON public.pacientes
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

CREATE TRIGGER trg_medicos_actualizado_en
BEFORE UPDATE ON public.medicos
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

CREATE TRIGGER trg_citas_actualizado_en
BEFORE UPDATE ON public.citas
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

CREATE TRIGGER trg_facturas_actualizado_en
BEFORE UPDATE ON public.facturas
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

CREATE TRIGGER trg_emisor_actualizado_en
BEFORE UPDATE ON public.configuracion_emisor
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

CREATE TRIGGER trg_comprobantes_actualizado_en
BEFORE UPDATE ON public.comprobantes_electronicos
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

CREATE TRIGGER trg_tareas_actualizado_en
BEFORE UPDATE ON public.tareas_pendientes
FOR EACH ROW
EXECUTE FUNCTION public.fn_actualizar_fecha_modificacion();

REVOKE ALL PRIVILEGES
ON ALL TABLES IN SCHEMA public
FROM PUBLIC, hospital_backend;

REVOKE ALL PRIVILEGES
ON ALL SEQUENCES IN SCHEMA public
FROM PUBLIC, hospital_backend;

GRANT USAGE ON SCHEMA public
TO hospital_backend;

GRANT SELECT ON TABLE
    public.roles
TO hospital_backend;

GRANT SELECT, INSERT, UPDATE ON TABLE
    public.usuarios,
    public.sesiones,
    public.pacientes,
    public.medicos,
    public.especialidades,
    public.medicos_especialidades,
    public.citas,
    public.facturas,
    public.configuracion_emisor,
    public.establecimientos,
    public.puntos_emision,
    public.secuenciales_comprobantes,
    public.impuestos,
    public.comprobantes_electronicos,
    public.envios_correo,
    public.tareas_pendientes
TO hospital_backend;

GRANT SELECT, INSERT ON TABLE
    public.auditoria,
    public.atenciones,
    public.rectificaciones_atenciones,
    public.detalles_factura,
    public.pagos,
    public.detalles_factura_impuestos,
    public.notas_credito,
    public.detalles_nota_credito,
    public.detalles_nota_credito_impuestos,
    public.eventos_comprobantes
TO hospital_backend;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.horarios
TO hospital_backend;

REVOKE ALL PRIVILEGES
ON TABLE public.migraciones
FROM hospital_backend;

REVOKE CREATE ON SCHEMA public
FROM hospital_backend;

REVOKE ALL PRIVILEGES
ON FUNCTION public.fn_actualizar_fecha_modificacion()
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.fn_actualizar_fecha_modificacion()
TO hospital_backend;

INSERT INTO public.migraciones (version, nombre)
VALUES ('008', 'indices_restricciones');

COMMIT;