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
        RAISE EXCEPTION 'La migracion 008 no esta aplicada';
    END IF;
END $$;

ALTER TABLE public.notas_credito
ADD COLUMN clave_idempotencia UUID,
ADD COLUMN huella_solicitud VARCHAR(64);

ALTER TABLE public.notas_credito
ADD CONSTRAINT uq_notas_credito_idempotencia
UNIQUE (clave_idempotencia);

ALTER TABLE public.notas_credito
ADD CONSTRAINT chk_notas_credito_idempotencia
CHECK (
    (
        clave_idempotencia IS NULL
        AND huella_solicitud IS NULL
    )
    OR
    (
        clave_idempotencia IS NOT NULL
        AND huella_solicitud IS NOT NULL
        AND huella_solicitud ~ '^[a-f0-9]{64}$'
    )
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('009', 'idempotencia_notas_credito');

COMMIT;