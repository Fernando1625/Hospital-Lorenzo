BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '005'
    ) THEN
        RAISE EXCEPTION 'La migracion 005 no esta aplicada';
    END IF;
END $$;

CREATE TABLE public.configuracion_emisor (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ruc VARCHAR(13) NOT NULL UNIQUE,
    razon_social VARCHAR(300) NOT NULL,
    nombre_comercial VARCHAR(300),
    direccion_matriz TEXT NOT NULL,
    obligado_contabilidad BOOLEAN NOT NULL DEFAULT FALSE,
    contribuyente_especial VARCHAR(20),
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_emisor_ruc
        CHECK (ruc ~ '^[0-9]{13}$'),

    CONSTRAINT chk_emisor_razon_social
        CHECK (btrim(razon_social) <> ''),

    CONSTRAINT chk_emisor_direccion
        CHECK (btrim(direccion_matriz) <> '')
);

CREATE TABLE public.establecimientos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    emisor_id INTEGER NOT NULL,
    codigo VARCHAR(3) NOT NULL,
    nombre VARCHAR(200) NOT NULL,
    direccion TEXT NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_establecimientos_emisor
        FOREIGN KEY (emisor_id)
        REFERENCES public.configuracion_emisor(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_establecimientos_codigo
        UNIQUE (emisor_id, codigo),

    CONSTRAINT chk_establecimientos_codigo
        CHECK (codigo ~ '^[0-9]{3}$'),

    CONSTRAINT chk_establecimientos_nombre
        CHECK (btrim(nombre) <> ''),

    CONSTRAINT chk_establecimientos_direccion
        CHECK (btrim(direccion) <> '')
);

CREATE TABLE public.puntos_emision (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    establecimiento_id INTEGER NOT NULL,
    codigo VARCHAR(3) NOT NULL,
    descripcion VARCHAR(150) NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT fk_puntos_establecimientos
        FOREIGN KEY (establecimiento_id)
        REFERENCES public.establecimientos(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_puntos_codigo
        UNIQUE (establecimiento_id, codigo),

    CONSTRAINT chk_puntos_codigo
        CHECK (codigo ~ '^[0-9]{3}$'),

    CONSTRAINT chk_puntos_descripcion
        CHECK (btrim(descripcion) <> '')
);

CREATE TABLE public.secuenciales_comprobantes (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    punto_emision_id INTEGER NOT NULL,
    tipo_comprobante VARCHAR(2) NOT NULL,
    ambiente SMALLINT NOT NULL,
    ultimo_secuencial INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT fk_secuenciales_punto
        FOREIGN KEY (punto_emision_id)
        REFERENCES public.puntos_emision(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_secuenciales_configuracion
        UNIQUE (
            punto_emision_id,
            tipo_comprobante,
            ambiente
        ),

    CONSTRAINT chk_secuenciales_tipo
        CHECK (tipo_comprobante IN ('01', '04')),

    CONSTRAINT chk_secuenciales_ambiente
        CHECK (ambiente IN (1, 2)),

    CONSTRAINT chk_secuenciales_valor
        CHECK (
            ultimo_secuencial BETWEEN 0 AND 999999999
        )
);

CREATE TABLE public.impuestos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    codigo VARCHAR(4) NOT NULL,
    codigo_porcentaje VARCHAR(4) NOT NULL,
    tarifa NUMERIC(7,4) NOT NULL,
    vigente_desde DATE NOT NULL,
    vigente_hasta DATE,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT uq_impuestos_vigencia
        UNIQUE (
            codigo,
            codigo_porcentaje,
            vigente_desde
        ),

    CONSTRAINT chk_impuestos_nombre
        CHECK (btrim(nombre) <> ''),

    CONSTRAINT chk_impuestos_codigo
        CHECK (codigo ~ '^[0-9]+$'),

    CONSTRAINT chk_impuestos_porcentaje
        CHECK (codigo_porcentaje ~ '^[0-9]+$'),

    CONSTRAINT chk_impuestos_tarifa
        CHECK (
            tarifa >= 0
            AND tarifa <> 'NaN'::NUMERIC
        ),

    CONSTRAINT chk_impuestos_vigencia
        CHECK (
            vigente_hasta IS NULL
            OR vigente_hasta >= vigente_desde
        )
);

CREATE TABLE public.detalles_factura_impuestos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    detalle_factura_id INTEGER NOT NULL,
    impuesto_id INTEGER NOT NULL,
    codigo VARCHAR(4) NOT NULL,
    codigo_porcentaje VARCHAR(4) NOT NULL,
    tarifa NUMERIC(7,4) NOT NULL,
    base_imponible NUMERIC(14,2) NOT NULL,
    valor NUMERIC(14,2) NOT NULL,

    CONSTRAINT fk_dfi_detalle
        FOREIGN KEY (detalle_factura_id)
        REFERENCES public.detalles_factura(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_dfi_impuesto
        FOREIGN KEY (impuesto_id)
        REFERENCES public.impuestos(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_dfi_impuesto
        UNIQUE (detalle_factura_id, codigo),

    CONSTRAINT chk_dfi_valores
        CHECK (
            tarifa >= 0
            AND base_imponible >= 0
            AND valor >= 0
            AND tarifa <> 'NaN'::NUMERIC
            AND base_imponible <> 'NaN'::NUMERIC
            AND valor <> 'NaN'::NUMERIC
        )
);

CREATE TABLE public.notas_credito (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    factura_id INTEGER NOT NULL,
    motivo VARCHAR(300) NOT NULL,
    fecha_emision TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,
    subtotal NUMERIC(14,2) NOT NULL,
    impuestos NUMERIC(14,2) NOT NULL DEFAULT 0,
    total NUMERIC(14,2) NOT NULL,

    CONSTRAINT fk_notas_credito_facturas
        FOREIGN KEY (factura_id)
        REFERENCES public.facturas(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_notas_credito_motivo
        CHECK (
            char_length(btrim(motivo)) BETWEEN 10 AND 300
        ),

    CONSTRAINT chk_notas_credito_valores
        CHECK (
            subtotal > 0
            AND impuestos >= 0
            AND total = subtotal + impuestos
            AND subtotal <> 'NaN'::NUMERIC
            AND impuestos <> 'NaN'::NUMERIC
            AND total <> 'NaN'::NUMERIC
        )
);

CREATE TABLE public.detalles_nota_credito (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nota_credito_id INTEGER NOT NULL,
    detalle_factura_id INTEGER NOT NULL,
    descripcion TEXT NOT NULL,
    cantidad INTEGER NOT NULL,
    precio_unitario NUMERIC(12,2) NOT NULL,

    subtotal NUMERIC(14,2)
        GENERATED ALWAYS AS (
            cantidad * precio_unitario
        ) STORED,

    CONSTRAINT fk_dnc_nota
        FOREIGN KEY (nota_credito_id)
        REFERENCES public.notas_credito(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_dnc_detalle_factura
        FOREIGN KEY (detalle_factura_id)
        REFERENCES public.detalles_factura(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_dnc_detalle
        UNIQUE (nota_credito_id, detalle_factura_id),

    CONSTRAINT chk_dnc_descripcion
        CHECK (btrim(descripcion) <> ''),

    CONSTRAINT chk_dnc_cantidad
        CHECK (cantidad > 0),

    CONSTRAINT chk_dnc_precio
        CHECK (
            precio_unitario > 0
            AND precio_unitario <> 'NaN'::NUMERIC
        )
);

CREATE TABLE public.detalles_nota_credito_impuestos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    detalle_nota_credito_id INTEGER NOT NULL,
    impuesto_id INTEGER NOT NULL,
    codigo VARCHAR(4) NOT NULL,
    codigo_porcentaje VARCHAR(4) NOT NULL,
    tarifa NUMERIC(7,4) NOT NULL,
    base_imponible NUMERIC(14,2) NOT NULL,
    valor NUMERIC(14,2) NOT NULL,

    CONSTRAINT fk_dnci_detalle
        FOREIGN KEY (detalle_nota_credito_id)
        REFERENCES public.detalles_nota_credito(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_dnci_impuesto
        FOREIGN KEY (impuesto_id)
        REFERENCES public.impuestos(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_dnci_impuesto
        UNIQUE (detalle_nota_credito_id, codigo),

    CONSTRAINT chk_dnci_valores
        CHECK (
            tarifa >= 0
            AND base_imponible >= 0
            AND valor >= 0
            AND tarifa <> 'NaN'::NUMERIC
            AND base_imponible <> 'NaN'::NUMERIC
            AND valor <> 'NaN'::NUMERIC
        )
);

CREATE TABLE public.comprobantes_electronicos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    punto_emision_id INTEGER NOT NULL,
    factura_id INTEGER UNIQUE,
    nota_credito_id INTEGER UNIQUE,

    tipo_comprobante VARCHAR(2) NOT NULL,
    ambiente SMALLINT NOT NULL,
    tipo_emision SMALLINT NOT NULL DEFAULT 1,
    secuencial INTEGER NOT NULL,
    clave_acceso VARCHAR(49) NOT NULL UNIQUE,
    version_xml VARCHAR(10) NOT NULL,

    fecha_emision TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    estado_tributario VARCHAR(25) NOT NULL
        DEFAULT 'PENDIENTE',

    numero_autorizacion VARCHAR(49),
    fecha_autorizacion TIMESTAMPTZ,

    xml_generado TEXT,
    xml_firmado TEXT,
    xml_autorizado TEXT,
    ride_pdf BYTEA,

    creado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    actualizado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_comprobantes_punto
        FOREIGN KEY (punto_emision_id)
        REFERENCES public.puntos_emision(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_comprobantes_factura
        FOREIGN KEY (factura_id)
        REFERENCES public.facturas(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_comprobantes_nota_credito
        FOREIGN KEY (nota_credito_id)
        REFERENCES public.notas_credito(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_comprobantes_secuencial
        FOREIGN KEY (
            punto_emision_id,
            tipo_comprobante,
            ambiente
        )
        REFERENCES public.secuenciales_comprobantes(
            punto_emision_id,
            tipo_comprobante,
            ambiente
        )
        ON DELETE RESTRICT,

    CONSTRAINT uq_comprobantes_secuencial
        UNIQUE (
            punto_emision_id,
            tipo_comprobante,
            ambiente,
            secuencial
        ),

    CONSTRAINT chk_comprobantes_origen
        CHECK (
            (
                tipo_comprobante = '01'
                AND factura_id IS NOT NULL
                AND nota_credito_id IS NULL
            )
            OR
            (
                tipo_comprobante = '04'
                AND factura_id IS NULL
                AND nota_credito_id IS NOT NULL
            )
        ),

    CONSTRAINT chk_comprobantes_ambiente
        CHECK (ambiente IN (1, 2)),

    CONSTRAINT chk_comprobantes_emision
        CHECK (tipo_emision = 1),

    CONSTRAINT chk_comprobantes_secuencial
        CHECK (secuencial BETWEEN 1 AND 999999999),

    CONSTRAINT chk_comprobantes_clave
        CHECK (clave_acceso ~ '^[0-9]{49}$'),

    CONSTRAINT chk_comprobantes_estado
        CHECK (
            estado_tributario IN (
                'PENDIENTE',
                'GENERADO',
                'FIRMADO',
                'ENVIADO',
                'EN_PROCESAMIENTO',
                'AUTORIZADO',
                'RECHAZADO',
                'ANULADO'
            )
        ),

    CONSTRAINT chk_comprobantes_autorizacion
        CHECK (
            estado_tributario <> 'AUTORIZADO'
            OR (
                numero_autorizacion IS NOT NULL
                AND numero_autorizacion = clave_acceso
                AND fecha_autorizacion IS NOT NULL
                AND xml_autorizado IS NOT NULL
                AND btrim(xml_autorizado) <> ''
            )
        )
);

CREATE TABLE public.eventos_comprobantes (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    comprobante_id INTEGER NOT NULL,
    tipo_evento VARCHAR(50) NOT NULL,
    codigo_respuesta VARCHAR(20),
    mensaje TEXT,
    informacion_adicional TEXT,
    fecha_evento TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_eventos_comprobantes
        FOREIGN KEY (comprobante_id)
        REFERENCES public.comprobantes_electronicos(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_eventos_tipo
        CHECK (btrim(tipo_evento) <> '')
);

CREATE TABLE public.envios_correo (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    comprobante_id INTEGER NOT NULL,
    destinatario VARCHAR(254) NOT NULL,
    asunto VARCHAR(250) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'PENDIENTE',
    intentos INTEGER NOT NULL DEFAULT 0,
    proximo_intento TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    fecha_envio TIMESTAMPTZ,
    identificador_mensaje VARCHAR(255),
    ultimo_error TEXT,
    creado_en TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_envios_comprobantes
        FOREIGN KEY (comprobante_id)
        REFERENCES public.comprobantes_electronicos(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_envios_destinatario
        CHECK (btrim(destinatario) <> ''),

    CONSTRAINT chk_envios_asunto
        CHECK (btrim(asunto) <> ''),

    CONSTRAINT chk_envios_estado
        CHECK (
            estado IN (
                'PENDIENTE',
                'PROCESANDO',
                'ENVIADO',
                'FALLIDO'
            )
        ),

    CONSTRAINT chk_envios_intentos
        CHECK (intentos >= 0),

    CONSTRAINT chk_envios_fecha
        CHECK (
            estado <> 'ENVIADO'
            OR fecha_envio IS NOT NULL
        )
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('006', 'facturacion_electronica');

COMMIT;