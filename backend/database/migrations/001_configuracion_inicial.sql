BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS btree_gist
WITH SCHEMA public;

CREATE TABLE public.migraciones (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    version VARCHAR(10) NOT NULL UNIQUE,
    nombre VARCHAR(150) NOT NULL,
    fecha_aplicacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('001', 'configuracion_inicial');

COMMIT;