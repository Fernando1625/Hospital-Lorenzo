BEGIN;

SET LOCAL TIME ZONE 'America/Guayaquil';

DO $$
DECLARE
    v_paciente1 INTEGER;
    v_paciente2 INTEGER;
    v_medico INTEGER;
    v_especialidad INTEGER;
    v_cita INTEGER;
    v_atencion INTEGER;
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

    SELECT id INTO STRICT v_paciente1
    FROM public.pacientes
    WHERE cedula = '0000000001';

    SELECT id INTO STRICT v_paciente2
    FROM public.pacientes
    WHERE cedula = '0000000002';

    SELECT id INTO STRICT v_medico
    FROM public.medicos
    WHERE cedula = '0000000011';

    SELECT id INTO STRICT v_especialidad
    FROM public.especialidades
    WHERE nombre = 'Medicina General';

    RAISE NOTICE 'INICIO DE PRUEBAS CLINICAS';

    INSERT INTO public.citas (
        paciente_id,
        medico_id,
        especialidad_id,
        fecha,
        hora_inicio,
        hora_fin,
        motivo,
        estado
    )
    VALUES (
        v_paciente1,
        v_medico,
        v_especialidad,
        CURRENT_DATE - EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER + 1,
        '09:00',
        '09:30',
        'Cita temporal para pruebas clinicas',
        'En atención'
    )
    RETURNING id INTO v_cita;

    RAISE NOTICE 'CONTROL: cita temporal creada';

    BEGIN
        INSERT INTO public.atenciones (
            paciente_id,
            medico_id,
            cita_id,
            sintomas,
            diagnostico,
            tratamiento
        )
        VALUES (
            v_paciente2,
            v_medico,
            v_cita,
            'Sintomas ficticios',
            'Diagnostico ficticio',
            'Tratamiento ficticio'
        );

        RAISE EXCEPTION 'P08.1 FALLIDA';

    EXCEPTION
        WHEN foreign_key_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'fk_atenciones_cita' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P08.1 APROBADA: paciente incompatible rechazado';
    END;

    INSERT INTO public.atenciones (
        paciente_id,
        medico_id,
        cita_id,
        sintomas,
        diagnostico,
        tratamiento,
        observaciones,
        temperatura,
        presion_arterial,
        frecuencia_cardiaca,
        peso,
        estatura
    )
    VALUES (
        v_paciente1,
        v_medico,
        v_cita,
        'Sintomas ficticios',
        'Diagnostico ficticio',
        'Tratamiento ficticio',
        'Registro exclusivo de prueba',
        36.5,
        '120/80',
        75,
        70.5,
        1.75
    )
    RETURNING id INTO v_atencion;

    RAISE NOTICE 'CONTROL: atencion valida registrada con ID %',
        v_atencion;

    BEGIN
        INSERT INTO public.atenciones (
            paciente_id,
            medico_id,
            cita_id,
            sintomas,
            diagnostico,
            tratamiento
        )
        VALUES (
            v_paciente1,
            v_medico,
            v_cita,
            'Sintomas ficticios',
            'Diagnostico ficticio',
            'Tratamiento ficticio'
        );

        RAISE EXCEPTION 'P08.2 FALLIDA';

    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'atenciones_cita_id_key' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P08.2 APROBADA: atencion duplicada rechazada';
    END;

    BEGIN
        UPDATE public.atenciones
        SET temperatura = 50
        WHERE id = v_atencion;

        RAISE EXCEPTION 'P09.1 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'chk_atenciones_temperatura' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P09.1 APROBADA: temperatura incorrecta rechazada';
    END;

    BEGIN
        UPDATE public.atenciones
        SET frecuencia_cardiaca = 300
        WHERE id = v_atencion;

        RAISE EXCEPTION 'P09.2 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'chk_atenciones_frecuencia' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P09.2 APROBADA: frecuencia cardiaca incorrecta rechazada';
    END;

    BEGIN
        UPDATE public.atenciones
        SET presion_arterial = 'incorrecta'
        WHERE id = v_atencion;

        RAISE EXCEPTION 'P09.3 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'chk_atenciones_presion' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P09.3 APROBADA: presion arterial incorrecta rechazada';
    END;

    BEGIN
        UPDATE public.atenciones
        SET peso = -10
        WHERE id = v_atencion;

        RAISE EXCEPTION 'P09.4 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'chk_atenciones_peso' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P09.4 APROBADA: peso incorrecto rechazado';
    END;

    BEGIN
        UPDATE public.atenciones
        SET estatura = 3.5
        WHERE id = v_atencion;

        RAISE EXCEPTION 'P09.5 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'chk_atenciones_estatura' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P09.5 APROBADA: estatura incorrecta rechazada';
    END;

    RAISE NOTICE 'RESULTADO FINAL: 7 DE 7 CASOS CLINICOS APROBADOS';

END $$;

ROLLBACK;