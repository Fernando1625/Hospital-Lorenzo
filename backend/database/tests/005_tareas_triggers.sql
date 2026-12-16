BEGIN;

SET LOCAL TIME ZONE 'America/Guayaquil';

DO $$
DECLARE
    v_tarea BIGINT;
    v_paciente INTEGER;
    v_fecha_creacion TIMESTAMPTZ;
    v_fecha_creacion_posterior TIMESTAMPTZ;
    v_fecha_anterior TIMESTAMPTZ;
    v_fecha_nueva TIMESTAMPTZ;
    v_fecha_sin_cambios TIMESTAMPTZ;
    v_restriccion TEXT;
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '008'
    ) THEN
        RAISE EXCEPTION 'Migraciones incompletas';
    END IF;

    RAISE NOTICE 'INICIO DE PRUEBAS DE TAREAS Y TRIGGERS';

    INSERT INTO public.tareas_pendientes (
        tipo,
        clave_idempotencia,
        datos
    )
    VALUES (
        'GENERAR_COMPROBANTE',
        'PRUEBA-TAREA-001',
        '{"factura_id": 1}'::JSONB
    )
    RETURNING id INTO v_tarea;

    RAISE NOTICE
        'P15.1 APROBADA: tarea valida registrada con ID %',
        v_tarea;

    BEGIN
        INSERT INTO public.tareas_pendientes (
            tipo,
            clave_idempotencia,
            datos
        )
        VALUES (
            'GENERAR_COMPROBANTE',
            'PRUEBA-TAREA-001',
            '{"factura_id": 1}'::JSONB
        );

        RAISE EXCEPTION 'P15.2 FALLIDA';

    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <>
                'tareas_pendientes_clave_idempotencia_key' THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'P15.2 APROBADA: tarea duplicada rechazada';
    END;

    BEGIN
        INSERT INTO public.tareas_pendientes (
            tipo,
            clave_idempotencia,
            datos,
            estado,
            intentos,
            max_intentos
        )
        VALUES (
            'ENVIAR_CORREO',
            'PRUEBA-TAREA-002',
            '{"comprobante_id": 1}'::JSONB,
            'PENDIENTE',
            5,
            5
        );

        RAISE EXCEPTION 'P15.3 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <>
                'chk_tareas_intentos_disponibles' THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'P15.3 APROBADA: tarea con intentos agotados rechazada';
    END;

    BEGIN
        UPDATE public.tareas_pendientes
        SET estado = 'PROCESANDO'
        WHERE id = v_tarea;

        RAISE EXCEPTION 'P15.4 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'chk_tareas_bloqueo' THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'P15.4 APROBADA: procesamiento sin bloqueo rechazado';
    END;

    SELECT
        id,
        creado_en,
        actualizado_en
    INTO STRICT
        v_paciente,
        v_fecha_creacion,
        v_fecha_anterior
    FROM public.pacientes
    WHERE cedula = '0000000001';

    PERFORM pg_sleep(0.1);

    UPDATE public.pacientes
    SET telefono = '9999999999'
    WHERE id = v_paciente
    RETURNING creado_en, actualizado_en
    INTO v_fecha_creacion_posterior, v_fecha_nueva;

    IF v_fecha_nueva IS NULL
        OR v_fecha_nueva <= v_fecha_anterior THEN
        RAISE EXCEPTION
            'P16.1 FALLIDA: fecha de modificacion incorrecta';
    END IF;

    IF v_fecha_creacion_posterior
        IS DISTINCT FROM v_fecha_creacion THEN
        RAISE EXCEPTION
            'P16.1 FALLIDA: fecha de creacion modificada';
    END IF;

    RAISE NOTICE
        'P16.1 APROBADA: fecha de modificacion actualizada automaticamente';

    RAISE NOTICE
        'Fecha anterior: %', v_fecha_anterior;

    RAISE NOTICE
        'Fecha nueva: %', v_fecha_nueva;

    PERFORM pg_sleep(0.1);

    UPDATE public.pacientes
    SET telefono = telefono
    WHERE id = v_paciente
    RETURNING actualizado_en
    INTO v_fecha_sin_cambios;

    IF v_fecha_sin_cambios
        IS DISTINCT FROM v_fecha_nueva THEN
        RAISE EXCEPTION
            'P16.2 FALLIDA: fecha modificada sin cambios reales';
    END IF;

    RAISE NOTICE
        'P16.2 APROBADA: fecha conservada sin cambios reales';

    RAISE NOTICE
        'RESULTADO FINAL: 6 DE 6 CASOS APROBADOS';

END $$;

ROLLBACK;