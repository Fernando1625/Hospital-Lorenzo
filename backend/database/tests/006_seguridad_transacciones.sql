BEGIN;

DO $$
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

    RAISE NOTICE 'INICIO DE PRUEBAS DE SEGURIDAD Y TRANSACCIONES';
END $$;

SET LOCAL ROLE hospital_backend;

DO $$
DECLARE
    v_paciente INTEGER;
    v_total BIGINT;
    v_telefono VARCHAR(20);
BEGIN
    IF current_user <> 'hospital_backend' THEN
        RAISE EXCEPTION 'Usuario de prueba incorrecto';
    END IF;

    SELECT COUNT(*) INTO v_total
    FROM public.pacientes;

    IF v_total <> 5 THEN
        RAISE EXCEPTION 'P17.1 FALLIDA: cantidad inesperada de pacientes';
    END IF;

    RAISE NOTICE 'P17.1 APROBADA: consulta de pacientes permitida';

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
        '0000000099',
        'Paciente',
        'Seguridad Prueba',
        '1995-01-01',
        '0000000099',
        'seguridad@example.com',
        'Direccion ficticia'
    )
    RETURNING id INTO v_paciente;

    RAISE NOTICE 'P17.2 APROBADA: insercion de pacientes permitida';

    UPDATE public.pacientes
    SET telefono = '9999999999'
    WHERE id = v_paciente
    RETURNING telefono INTO v_telefono;

    IF v_telefono IS DISTINCT FROM '9999999999' THEN
        RAISE EXCEPTION 'P17.3 FALLIDA';
    END IF;

    RAISE NOTICE 'P17.3 APROBADA: actualizacion de pacientes permitida';

    BEGIN
        DELETE FROM public.pacientes
        WHERE id = v_paciente;

        RAISE EXCEPTION 'P17.4 FALLIDA';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'P17.4 APROBADA: eliminacion de pacientes rechazada';
    END;

    BEGIN
        PERFORM 1
        FROM public.migraciones;

        RAISE EXCEPTION 'P17.5 FALLIDA';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'P17.5 APROBADA: acceso a migraciones rechazado';
    END;

    BEGIN
        CREATE TABLE public.tabla_prueba_seguridad (
            id INTEGER
        );

        RAISE EXCEPTION 'P17.6 FALLIDA';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'P17.6 APROBADA: creacion de tablas rechazada';
    END;

    BEGIN
        UPDATE public.atenciones
        SET diagnostico = 'Modificacion no autorizada'
        WHERE id = -1;

        RAISE EXCEPTION 'P17.7 FALLIDA';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'P17.7 APROBADA: modificacion clinica rechazada';
    END;

    BEGIN
        DELETE FROM public.auditoria
        WHERE id = -1;

        RAISE EXCEPTION 'P17.8 FALLIDA';

    EXCEPTION
        WHEN insufficient_privilege THEN
            RAISE NOTICE 'P17.8 APROBADA: eliminacion de auditoria rechazada';
    END;

    RAISE NOTICE 'RESULTADO P17: 8 DE 8 CASOS DE SEGURIDAD APROBADOS';

END $$;

SAVEPOINT prueba_transaccion;

UPDATE public.pacientes
SET telefono = '8888888888'
WHERE cedula = '0000000099';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.pacientes
        WHERE cedula = '0000000099'
            AND telefono = '8888888888'
    ) THEN
        RAISE EXCEPTION 'P18.1 FALLIDA: modificacion no realizada';
    END IF;
END $$;

ROLLBACK TO SAVEPOINT prueba_transaccion;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.pacientes
        WHERE cedula = '0000000099'
            AND telefono = '9999999999'
    ) THEN
        RAISE EXCEPTION 'P18.1 FALLIDA: datos no restaurados';
    END IF;

    RAISE NOTICE 'P18.1 APROBADA: restauracion mediante SAVEPOINT correcta';
END $$;

RELEASE SAVEPOINT prueba_transaccion;

RESET ROLE;

ROLLBACK;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.pacientes
        WHERE cedula = '0000000099'
    ) THEN
        RAISE EXCEPTION 'P18.2 FALLIDA: registro temporal no eliminado';
    END IF;

    IF (SELECT COUNT(*) FROM public.pacientes) <> 5 THEN
        RAISE EXCEPTION 'P18.2 FALLIDA: cantidad de pacientes incorrecta';
    END IF;

    RAISE NOTICE 'P18.2 APROBADA: transaccion revertida correctamente';

    RAISE NOTICE 'RESULTADO FINAL: 10 DE 10 CASOS APROBADOS';
END $$;