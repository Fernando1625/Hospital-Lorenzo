BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '004'
    ) THEN
        RAISE EXCEPTION 'La migracion 004 no esta aplicada';
    END IF;
END $$;

CREATE TABLE public.facturas (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    numero VARCHAR(30) NOT NULL UNIQUE,
    paciente_id INTEGER NOT NULL,
    atencion_id INTEGER UNIQUE,
    paciente_nombre VARCHAR(200) NOT NULL,
    paciente_cedula VARCHAR(10) NOT NULL,

    comprador_nombre VARCHAR(200) NOT NULL,
    comprador_identificacion VARCHAR(20) NOT NULL,
    comprador_tipo_identificacion VARCHAR(10) NOT NULL,
    comprador_direccion TEXT,
    comprador_correo VARCHAR(254),

    fecha_emision TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    descripcion TEXT NOT NULL,
    subtotal NUMERIC(14,2) NOT NULL,
    impuestos NUMERIC(14,2) NOT NULL DEFAULT 0,
    total NUMERIC(14,2) NOT NULL,

    estado VARCHAR(15) NOT NULL DEFAULT 'Pendiente',
    motivo_anulacion VARCHAR(300),
    fecha_anulacion TIMESTAMPTZ,

    creado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    actualizado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_facturas_pacientes
        FOREIGN KEY (paciente_id)
        REFERENCES public.pacientes(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_facturas_atenciones
        FOREIGN KEY (atencion_id, paciente_id)
        REFERENCES public.atenciones(id, paciente_id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_facturas_numero
        CHECK (btrim(numero) <> ''),

    CONSTRAINT chk_facturas_paciente_nombre
        CHECK (btrim(paciente_nombre) <> ''),

    CONSTRAINT chk_facturas_paciente_cedula
        CHECK (paciente_cedula ~ '^[0-9]{10}$'),

    CONSTRAINT chk_facturas_comprador_nombre
        CHECK (btrim(comprador_nombre) <> ''),

    CONSTRAINT chk_facturas_comprador_identificacion
        CHECK (btrim(comprador_identificacion) <> ''),

    CONSTRAINT chk_facturas_tipo_identificacion
        CHECK (btrim(comprador_tipo_identificacion) <> ''),

    CONSTRAINT chk_facturas_descripcion
        CHECK (btrim(descripcion) <> ''),

    CONSTRAINT chk_facturas_subtotal
        CHECK (
            subtotal > 0
            AND subtotal <> 'NaN'::NUMERIC
        ),

    CONSTRAINT chk_facturas_impuestos
        CHECK (
            impuestos >= 0
            AND impuestos <> 'NaN'::NUMERIC
        ),

    CONSTRAINT chk_facturas_total
        CHECK (
            total > 0
            AND total <> 'NaN'::NUMERIC
            AND total = subtotal + impuestos
        ),

    CONSTRAINT chk_facturas_estado
        CHECK (
            estado IN (
                'Pendiente',
                'Pagada',
                'Anulada'
            )
        ),

    CONSTRAINT chk_facturas_anulacion
        CHECK (
            (
                estado = 'Anulada'
                AND motivo_anulacion IS NOT NULL
                AND char_length(
                    btrim(motivo_anulacion)
                ) BETWEEN 10 AND 300
                AND fecha_anulacion IS NOT NULL
                AND fecha_anulacion >= fecha_emision
            )
            OR
            (
                estado <> 'Anulada'
                AND motivo_anulacion IS NULL
                AND fecha_anulacion IS NULL
            )
        )
);

CREATE TABLE public.detalles_factura (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    factura_id INTEGER NOT NULL,
    descripcion TEXT NOT NULL,
    cantidad INTEGER NOT NULL,
    precio_unitario NUMERIC(12,2) NOT NULL,

    subtotal NUMERIC(14,2)
        GENERATED ALWAYS AS (
            cantidad * precio_unitario
        ) STORED,

    CONSTRAINT fk_detalles_factura
        FOREIGN KEY (factura_id)
        REFERENCES public.facturas(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_detalles_descripcion
        CHECK (btrim(descripcion) <> ''),

    CONSTRAINT chk_detalles_cantidad
        CHECK (cantidad > 0),

    CONSTRAINT chk_detalles_precio
        CHECK (
            precio_unitario > 0
            AND precio_unitario <> 'NaN'::NUMERIC
        )
);

CREATE TABLE public.pagos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    factura_id INTEGER NOT NULL UNIQUE,
    fecha_pago TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    forma_pago VARCHAR(20) NOT NULL,
    referencia VARCHAR(80),
    monto NUMERIC(14,2) NOT NULL,

    CONSTRAINT fk_pagos_facturas
        FOREIGN KEY (factura_id)
        REFERENCES public.facturas(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_pagos_forma
        CHECK (
            forma_pago IN (
                'efectivo',
                'transferencia',
                'tarjeta'
            )
        ),

    CONSTRAINT chk_pagos_monto
        CHECK (
            monto > 0
            AND monto <> 'NaN'::NUMERIC
        ),

    CONSTRAINT chk_pagos_referencia
        CHECK (
            forma_pago = 'efectivo'
            OR (
                referencia IS NOT NULL
                AND btrim(referencia) <> ''
            )
        )
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('005', 'facturacion_pagos');

COMMIT;