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

INSERT INTO public.roles (nombre)
VALUES
    ('Administrador'),
    ('Médico'),
    ('Recepción'),
    ('Facturación')
ON CONFLICT (LOWER(nombre)) DO NOTHING;

COMMIT;