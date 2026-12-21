BEGIN;

SET LOCAL TIME ZONE 'America/Guayaquil';

DO $$
DECLARE
    v_paciente INTEGER;
    v_medico INTEGER;
    v_especialidad INTEGER;
    v_cita INTEGER;
    v_atencion INTEGER;
    v_factura INTEGER;
    v_detalle INTEGER;
    v_pago INTEGER;
    v_subtotal NUMERIC(14,2);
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

    SELECT id INTO STRICT v_paciente
    FROM public.pacientes
    WHERE cedula = '0000000001';

    SELECT id INTO STRICT v_medico
    FROM public.medicos
    WHERE cedula = '0000000011';

    SELECT id INTO STRICT v_especialidad
    FROM public.especialidades
    WHERE nombre = 'Medicina General';

    RAISE NOTICE 'INICIO DE PRUEBAS FINANCIERAS';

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
        v_paciente,
        v_medico,
        v_especialidad,
        CURRENT_DATE - EXTRACT(ISODOW FROM CURRENT_DATE)::INTEGER + 1,
        '09:00',
        '09:30',
        'Cita temporal para pruebas financieras',
        'En atención'
    )
    RETURNING id INTO v_cita;

    INSERT INTO public.atenciones (
        paciente_id,
        medico_id,
        cita_id,
        sintomas,
        diagnostico,
        tratamiento
    )
    VALUES (
        v_paciente,
        v_medico,
        v_cita,
        'Sintomas ficticios',
        'Diagnostico ficticio',
        'Tratamiento ficticio'
    )
    RETURNING id INTO v_atencion;

    UPDATE public.citas
    SET estado = 'Atendida'
    WHERE id = v_cita;

    RAISE NOTICE 'CONTROL: cita y atencion temporal creadas';

    INSERT INTO public.facturas (
        numero,
        paciente_id,
        atencion_id,
        paciente_nombre,
        paciente_cedula,
        comprador_nombre,
        comprador_identificacion,
        comprador_tipo_identificacion,
        comprador_correo,
        descripcion,
        subtotal,
        impuestos,
        total
    )
    VALUES (
        'FAC-PRUEBA-001',
        v_paciente,
        v_atencion,
        'Juan Carlos Paciente Prueba',
        '0000000001',
        'Juan Carlos Paciente Prueba',
        '0000000001',
        'CEDULA',
        'paciente1@example.com',
        'Servicios medicos ficticios',
        76.50,
        0.00,
        76.50
    )
    RETURNING id INTO v_factura;

    RAISE NOTICE 'CONTROL: factura temporal creada con ID %',
        v_factura;

    BEGIN
        INSERT INTO public.facturas (
            numero,
            paciente_id,
            atencion_id,
            paciente_nombre,
            paciente_cedula,
            comprador_nombre,
            comprador_identificacion,
            comprador_tipo_identificacion,
            comprador_correo,
            descripcion,
            subtotal,
            impuestos,
            total
        )
        VALUES (
            'FAC-PRUEBA-002',
            v_paciente,
            v_atencion,
            'Juan Carlos Paciente Prueba',
            '0000000001',
            'Juan Carlos Paciente Prueba',
            '0000000001',
            'CEDULA',
            'paciente1@example.com',
            'Factura duplicada de prueba',
            76.50,
            0.00,
            76.50
        );

        RAISE EXCEPTION 'P10 FALLIDA';

    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'facturas_atencion_id_key' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P10 APROBADA: facturacion duplicada rechazada';
    END;

    INSERT INTO public.detalles_factura (
        factura_id,
        descripcion,
        cantidad,
        precio_unitario
    )
    VALUES (
        v_factura,
        'Servicio medico ficticio',
        3,
        25.50
    )
    RETURNING id, subtotal
    INTO v_detalle, v_subtotal;

    IF v_subtotal IS DISTINCT FROM 76.50::NUMERIC THEN
        RAISE EXCEPTION
            'P11 FALLIDA: subtotal obtenido %',
            v_subtotal;
    END IF;

    RAISE NOTICE
        'P11 APROBADA: subtotal calculado correctamente = %',
        v_subtotal;

    INSERT INTO public.pagos (
        factura_id,
        forma_pago,
        monto
    )
    VALUES (
        v_factura,
        'efectivo',
        76.50
    )
    RETURNING id INTO v_pago;

    UPDATE public.facturas
    SET estado = 'Pagada'
    WHERE id = v_factura;

    RAISE NOTICE 'CONTROL: pago temporal registrado con ID %',
        v_pago;

    BEGIN
        INSERT INTO public.pagos (
            factura_id,
            forma_pago,
            monto
        )
        VALUES (
            v_factura,
            'efectivo',
            76.50
        );

        RAISE EXCEPTION 'P12 FALLIDA';

    EXCEPTION
        WHEN unique_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'pagos_factura_id_key' THEN
                RAISE;
            END IF;

            RAISE NOTICE 'P12 APROBADA: pago duplicado rechazado';
    END;

    RAISE NOTICE
        'RESULTADO FINAL: 3 DE 3 PRUEBAS FINANCIERAS APROBADAS';

END $$;

ROLLBACK;