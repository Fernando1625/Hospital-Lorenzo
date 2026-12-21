BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '006'
    ) THEN
        RAISE EXCEPTION 'La migracion 006 no esta aplicada';
    END IF;
END $$;

CREATE TABLE public.tareas_pendientes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    tipo VARCHAR(50) NOT NULL,
    clave_idempotencia VARCHAR(150) NOT NULL UNIQUE,
    datos JSONB NOT NULL,

    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',

    intentos INTEGER NOT NULL DEFAULT 0,
    max_intentos INTEGER NOT NULL DEFAULT 5,

    disponible_desde TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    bloqueado_hasta TIMESTAMPTZ,
    token_bloqueo UUID,

    ultimo_error TEXT,

    creado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    actualizado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    completado_en TIMESTAMPTZ,

    CONSTRAINT chk_tareas_tipo
        CHECK (
            tipo IN (
                'GENERAR_COMPROBANTE',
                'FIRMAR_COMPROBANTE',
                'ENVIAR_SRI',
                'CONSULTAR_AUTORIZACION',
                'GENERAR_RIDE',
                'ENVIAR_CORREO'
            )
        ),

    CONSTRAINT chk_tareas_idempotencia
        CHECK (btrim(clave_idempotencia) <> ''),

    CONSTRAINT chk_tareas_datos
        CHECK (
            jsonb_typeof(datos) = 'object'
            AND datos <> '{}'::JSONB
        ),

    CONSTRAINT chk_tareas_estado
        CHECK (
            estado IN (
                'PENDIENTE',
                'PROCESANDO',
                'COMPLETADA',
                'FALLIDA'
            )
        ),

    CONSTRAINT chk_tareas_intentos
        CHECK (
            intentos >= 0
            AND max_intentos > 0
            AND intentos <= max_intentos
        ),

    CONSTRAINT chk_tareas_bloqueo
        CHECK (
            (
                estado = 'PROCESANDO'
                AND bloqueado_hasta IS NOT NULL
                AND token_bloqueo IS NOT NULL
            )
            OR
            (
                estado <> 'PROCESANDO'
                AND bloqueado_hasta IS NULL
                AND token_bloqueo IS NULL
            )
        ),

    CONSTRAINT chk_tareas_finalizacion
        CHECK (
            (
                estado = 'COMPLETADA'
                AND completado_en IS NOT NULL
                AND completado_en >= creado_en
            )
            OR
            (
                estado <> 'COMPLETADA'
                AND completado_en IS NULL
            )
        )
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('007', 'procesamiento_tareas');

COMMIT;