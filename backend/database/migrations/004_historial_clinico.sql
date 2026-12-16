BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '003'
    ) THEN
        RAISE EXCEPTION 'La migracion 003 no esta aplicada';
    END IF;
END $$;

CREATE TABLE public.atenciones (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id INTEGER NOT NULL,
    medico_id INTEGER NOT NULL,
    cita_id INTEGER UNIQUE,
    fecha_atencion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sintomas TEXT NOT NULL,
    diagnostico TEXT NOT NULL,
    tratamiento TEXT NOT NULL,
    observaciones TEXT,
    temperatura NUMERIC(4,2),
    presion_arterial VARCHAR(15),
    frecuencia_cardiaca SMALLINT,
    peso NUMERIC(5,2),
    estatura NUMERIC(4,3),

    CONSTRAINT fk_atenciones_pacientes
        FOREIGN KEY (paciente_id)
        REFERENCES public.pacientes(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_atenciones_medicos
        FOREIGN KEY (medico_id)
        REFERENCES public.medicos(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_atenciones_cita
        FOREIGN KEY (cita_id, paciente_id, medico_id)
        REFERENCES public.citas(id, paciente_id, medico_id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_atenciones_paciente
        UNIQUE (id, paciente_id),

    CONSTRAINT chk_atenciones_sintomas
        CHECK (btrim(sintomas) <> ''),

    CONSTRAINT chk_atenciones_diagnostico
        CHECK (btrim(diagnostico) <> ''),

    CONSTRAINT chk_atenciones_tratamiento
        CHECK (btrim(tratamiento) <> ''),

    CONSTRAINT chk_atenciones_temperatura
        CHECK (temperatura BETWEEN 25 AND 45),

    CONSTRAINT chk_atenciones_frecuencia
        CHECK (frecuencia_cardiaca BETWEEN 20 AND 250),

    CONSTRAINT chk_atenciones_peso
        CHECK (peso > 0 AND peso <= 500),

    CONSTRAINT chk_atenciones_estatura
        CHECK (estatura > 0 AND estatura <= 3),

    CONSTRAINT chk_atenciones_presion
        CHECK (
            presion_arterial ~ '^[0-9]{2,3}/[0-9]{2,3}$'
        )
);

CREATE TABLE public.rectificaciones_atenciones (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    atencion_id INTEGER NOT NULL,
    usuario_id INTEGER NOT NULL,
    motivo TEXT NOT NULL,
    datos_rectificados JSONB NOT NULL,
    fecha_rectificacion TIMESTAMPTZ NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_rectificaciones_atenciones
        FOREIGN KEY (atencion_id)
        REFERENCES public.atenciones(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_rectificaciones_usuarios
        FOREIGN KEY (usuario_id)
        REFERENCES public.usuarios(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_rectificaciones_motivo
        CHECK (btrim(motivo) <> ''),

    CONSTRAINT chk_rectificaciones_datos
        CHECK (
            jsonb_typeof(datos_rectificados) = 'object'
            AND datos_rectificados <> '{}'::JSONB
        )
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('004', 'historial_clinico');

COMMIT;