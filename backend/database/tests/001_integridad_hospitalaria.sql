BEGIN;

SET LOCAL TIME ZONE 'America/Guayaquil';

DO $$
DECLARE
    v_paciente1 INTEGER;
    v_paciente2 INTEGER;
    v_medico1 INTEGER;
    v_medico2 INTEGER;
    v_especialidad1 INTEGER;
    v_especialidad2 INTEGER;
    v_fecha DATE;
    v_cita INTEGER;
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

    SELECT id INTO STRICT v_medico1
    FROM public.medicos
    WHERE cedula = '0000000011';

    SELECT id INTO STRICT v_medico2
    FROM public.medicos
    WHERE cedula = '0000000012';

    SELECT id INTO STRICT v_especialidad1
    FROM public.especialidades
    WHERE nombre = 'Medicina General';

    SELECT id INTO STRICT v_especialidad2
    FROM public.especialidades
    WHERE nombre = 'Pediatría';

    v_fecha := CURRENT_DATE
        + (8 - EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER);

    RAISE NOTICE 'INICIO DE PRUEBAS HOSPITALARIAS';

    BEGIN
        INSERT INTO public.pacientes (
            cedula,
            nombres,
            apellidos,
            fecha_nacimiento,
            telefono,
            correo,
            direccion
        )
        VALUES (
            '0000000001',
            'Paciente',
            'Duplicado',
            '1995-01-01',
            '0000000000',
            'duplicado@example.com',
            'Direccion ficticia'
        );

        RAISE EXCEPTION 'P01 FALLIDA';

    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'pacientes_cedula_key' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P01 APROBADA: cedula duplicada rechazada';
    END;

    BEGIN
        INSERT INTO public.horarios (
            medico_id,
            dia_semana,
            hora_inicio,
            hora_fin
        )
        VALUES (
            -1,
            1,
            '08:00',
            '12:00'
        );

        RAISE EXCEPTION 'P02 FALLIDA';

    EXCEPTION
        WHEN foreign_key_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'fk_horarios_medicos' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P02 APROBADA: medico inexistente rechazado';
    END;

    BEGIN
        INSERT INTO public.horarios (
            medico_id,
            dia_semana,
            hora_inicio,
            hora_fin
        )
        VALUES (
            v_medico1,
            1,
            '10:00',
            '13:00'
        );

        RAISE EXCEPTION 'P03 FALLIDA';

    EXCEPTION
        WHEN exclusion_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'ex_horarios_superposicion' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P03 APROBADA: horario superpuesto rechazado';
    END;

    INSERT INTO public.citas (
        paciente_id,
        medico_id,
        especialidad_id,
        fecha,
        hora_inicio,
        hora_fin,
        motivo
    )
    VALUES (
        v_paciente1,
        v_medico1,
        v_especialidad1,
        v_fecha,
        '09:00',
        '09:30',
        'Cita temporal de prueba'
    )
    RETURNING id INTO v_cita;

    RAISE NOTICE 'CONTROL: cita valida registrada con ID %', v_cita;

    BEGIN
        INSERT INTO public.citas (
            paciente_id,
            medico_id,
            especialidad_id,
            fecha,
            hora_inicio,
            hora_fin,
            motivo
        )
        VALUES (
            v_paciente2,
            v_medico1,
            v_especialidad1,
            v_fecha,
            '09:00',
            '09:30',
            'Prueba de cita simultanea para medico'
        );

        RAISE EXCEPTION 'P04 FALLIDA';

    EXCEPTION
        WHEN exclusion_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'ex_citas_medico' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P04 APROBADA: cita simultanea del medico rechazada';
    END;

    BEGIN
        INSERT INTO public.citas (
            paciente_id,
            medico_id,
            especialidad_id,
            fecha,
            hora_inicio,
            hora_fin,
            motivo
        )
        VALUES (
            v_paciente1,
            v_medico2,
            v_especialidad2,
            v_fecha,
            '09:00',
            '09:30',
            'Prueba de cita simultanea para paciente'
        );

        RAISE EXCEPTION 'P05 FALLIDA';

    EXCEPTION
        WHEN exclusion_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'ex_citas_paciente' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P05 APROBADA: cita simultanea del paciente rechazada';
    END;

    BEGIN
        INSERT INTO public.citas (
            paciente_id,
            medico_id,
            especialidad_id,
            fecha,
            hora_inicio,
            hora_fin,
            motivo
        )
        VALUES (
            v_paciente2,
            v_medico1,
            v_especialidad1,
            v_fecha,
            '10:00',
            '10:45',
            'Prueba de duracion incorrecta'
        );

        RAISE EXCEPTION 'P06 FALLIDA';

    EXCEPTION
        WHEN check_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'chk_citas_duracion' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P06 APROBADA: duracion incorrecta rechazada';
    END;

    BEGIN
        INSERT INTO public.citas (
            paciente_id,
            medico_id,
            especialidad_id,
            fecha,
            hora_inicio,
            hora_fin,
            motivo
        )
        VALUES (
            v_paciente2,
            v_medico1,
            v_especialidad2,
            v_fecha,
            '11:00',
            '11:30',
            'Prueba de especialidad incompatible'
        );

        RAISE EXCEPTION 'P07 FALLIDA';

    EXCEPTION
        WHEN foreign_key_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'fk_citas_medico_especialidad' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P07 APROBADA: especialidad incompatible rechazada';
    END;

    RAISE NOTICE 'RESULTADO FINAL: 7 DE 7 PRUEBAS APROBADAS';

END $$;

ROLLBACK;