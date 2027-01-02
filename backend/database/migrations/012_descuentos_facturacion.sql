BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.migraciones WHERE version = '011'
    ) THEN
        RAISE EXCEPTION 'La migracion 011 no esta aplicada';
    END IF;
END $$;

ALTER TABLE public.facturas
    ADD COLUMN descuento NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT chk_facturas_descuento
        CHECK (descuento >= 0 AND descuento <> 'NaN'::NUMERIC);

ALTER TABLE public.detalles_factura
    ADD COLUMN descuento NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN subtotal_neto NUMERIC(14,2)
        GENERATED ALWAYS AS (cantidad * precio_unitario - descuento) STORED,
    ADD CONSTRAINT chk_detalles_factura_descuento
        CHECK (
            descuento >= 0
            AND descuento <> 'NaN'::NUMERIC
            AND descuento < cantidad * precio_unitario
        );

ALTER TABLE public.notas_credito
    ADD COLUMN descuento NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT chk_notas_credito_descuento
        CHECK (descuento >= 0 AND descuento <> 'NaN'::NUMERIC);

ALTER TABLE public.detalles_nota_credito
    ADD COLUMN descuento NUMERIC(14,2) NOT NULL DEFAULT 0,
    ADD COLUMN subtotal_neto NUMERIC(14,2)
        GENERATED ALWAYS AS (cantidad * precio_unitario - descuento) STORED,
    ADD CONSTRAINT chk_detalles_nota_credito_descuento
        CHECK (
            descuento >= 0
            AND descuento <> 'NaN'::NUMERIC
            AND descuento < cantidad * precio_unitario
        );

INSERT INTO public.migraciones (version, nombre)
VALUES ('012', 'descuentos_facturacion');

COMMIT;
