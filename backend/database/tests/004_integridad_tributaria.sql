BEGIN;

SET LOCAL TIME ZONE 'America/Guayaquil';

DO $$
DECLARE
    v_paciente INTEGER;
    v_factura1 INTEGER;
    v_factura2 INTEGER;
    v_detalle1 INTEGER;
    v_detalle2 INTEGER;
    v_nota_credito INTEGER;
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

    RAISE NOTICE 'INICIO DE PRUEBAS TRIBUTARIAS';

    INSERT INTO public.facturas (
        numero,
        paciente_id,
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
        'FAC-TRIBUTARIA-001',
        v_paciente,
        'Juan Carlos Paciente Prueba',
        '0000000001',
        'Juan Carlos Paciente Prueba',
        '0000000001',
        'CEDULA',
        'paciente1@example.com',
        'Factura tributaria ficticia 1',
        100.00,
        0.00,
        100.00
    )
    RETURNING id INTO v_factura1;

    INSERT INTO public.facturas (
        numero,
        paciente_id,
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
        'FAC-TRIBUTARIA-002',
        v_paciente,
        'Juan Carlos Paciente Prueba',
        '0000000001',
        'Juan Carlos Paciente Prueba',
        '0000000001',
        'CEDULA',
        'paciente1@example.com',
        'Factura tributaria ficticia 2',
        80.00,
        0.00,
        80.00
    )
    RETURNING id INTO v_factura2;

    INSERT INTO public.detalles_factura (
        factura_id,
        descripcion,
        cantidad,
        precio_unitario
    )
    VALUES (
        v_factura1,
        'Servicio ficticio factura 1',
        2,
        50.00
    )
    RETURNING id INTO v_detalle1;

    INSERT INTO public.detalles_factura (
        factura_id,
        descripcion,
        cantidad,
        precio_unitario
    )
    VALUES (
        v_factura2,
        'Servicio ficticio factura 2',
        2,
        40.00
    )
    RETURNING id INTO v_detalle2;

    RAISE NOTICE 'CONTROL: dos facturas y sus detalles creados';

    INSERT INTO public.notas_credito (
        factura_id,
        motivo,
        subtotal,
        impuestos,
        total
    )
    VALUES (
        v_factura1,
        'Rectificacion ficticia para pruebas',
        50.00,
        0.00,
        50.00
    )
    RETURNING id INTO v_nota_credito;

    INSERT INTO public.detalles_nota_credito (
        nota_credito_id,
        detalle_factura_id,
        factura_id,
        descripcion,
        cantidad,
        precio_unitario
    )
    VALUES (
        v_nota_credito,
        v_detalle1,
        v_factura1,
        'Concepto original de prueba',
        1,
        50.00
    );

    RAISE NOTICE
        'P13.1 APROBADA: concepto de factura original permitido';

    BEGIN
        INSERT INTO public.detalles_nota_credito (
            nota_credito_id,
            detalle_factura_id,
            factura_id,
            descripcion,
            cantidad,
            precio_unitario
        )
        VALUES (
            v_nota_credito,
            v_detalle2,
            v_factura1,
            'Concepto incompatible de prueba',
            1,
            40.00
        );

        RAISE EXCEPTION 'P13.2 FALLIDA';

    EXCEPTION
        WHEN foreign_key_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <>
                'fk_dnc_detalle_factura_origen' THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'P13.2 APROBADA: concepto de otra factura rechazado';
    END;

    INSERT INTO public.impuestos (
        nombre,
        codigo,
        codigo_porcentaje,
        tarifa,
        vigente_desde,
        vigente_hasta
    )
    VALUES (
        'Impuesto ficticio de prueba',
        '9999',
        '9999',
        10.0000,
        DATE '2030-01-01',
        DATE '2030-06-30'
    );

    RAISE NOTICE 'CONTROL: vigencia tributaria temporal creada';

    BEGIN
        INSERT INTO public.impuestos (
            nombre,
            codigo,
            codigo_porcentaje,
            tarifa,
            vigente_desde,
            vigente_hasta
        )
        VALUES (
            'Impuesto ficticio superpuesto',
            '9999',
            '9999',
            12.0000,
            DATE '2030-04-01',
            DATE '2030-09-30'
        );

        RAISE EXCEPTION 'P14.1 FALLIDA';

    EXCEPTION
        WHEN exclusion_violation THEN
            GET STACKED DIAGNOSTICS
                v_restriccion = CONSTRAINT_NAME;

            IF v_restriccion <> 'ex_impuestos_vigencia' THEN
                RAISE;
            END IF;

            RAISE NOTICE
                'P14.1 APROBADA: vigencia superpuesta rechazada';
    END;

    INSERT INTO public.impuestos (
        nombre,
        codigo,
        codigo_porcentaje,
        tarifa,
        vigente_desde,
        vigente_hasta
    )
    VALUES (
        'Impuesto ficticio consecutivo',
        '9999',
        '9999',
        12.0000,
        DATE '2030-07-01',
        DATE '2030-12-31'
    );

    RAISE NOTICE
        'P14.2 APROBADA: vigencia consecutiva permitida';

    RAISE NOTICE
        'RESULTADO FINAL: 4 DE 4 CASOS TRIBUTARIOS APROBADOS';

END $$;

ROLLBACK;