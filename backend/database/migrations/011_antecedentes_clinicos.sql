BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.migraciones WHERE version = '004'
    ) THEN
        RAISE EXCEPTION 'La migracion 004 no esta aplicada';
    END IF;
END $$;

CREATE TABLE public.antecedentes_clinicos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id INTEGER NOT NULL,
    medico_id INTEGER NOT NULL,
    usuario_id INTEGER NOT NULL,
    antecedentes TEXT,
    alergias TEXT,
    motivo VARCHAR(500) NOT NULL,
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),

    CONSTRAINT fk_antecedentes_paciente
        FOREIGN KEY (paciente_id) REFERENCES public.pacientes(id) ON DELETE RESTRICT,
    CONSTRAINT fk_antecedentes_medico
        FOREIGN KEY (medico_id) REFERENCES public.medicos(id) ON DELETE RESTRICT,
    CONSTRAINT fk_antecedentes_usuario
        FOREIGN KEY (usuario_id) REFERENCES public.usuarios(id) ON DELETE RESTRICT,
    CONSTRAINT chk_antecedentes_texto
        CHECK (antecedentes IS NULL OR char_length(btrim(antecedentes)) BETWEEN 1 AND 2000),
    CONSTRAINT chk_alergias_texto
        CHECK (alergias IS NULL OR char_length(btrim(alergias)) BETWEEN 1 AND 2000),
    CONSTRAINT chk_antecedentes_motivo
        CHECK (char_length(btrim(motivo)) BETWEEN 5 AND 500)
);

CREATE INDEX idx_antecedentes_paciente_version
    ON public.antecedentes_clinicos (paciente_id, id DESC);

REVOKE ALL PRIVILEGES ON TABLE public.antecedentes_clinicos FROM PUBLIC, hospital_backend;
GRANT SELECT, INSERT ON TABLE public.antecedentes_clinicos TO hospital_backend;

INSERT INTO public.migraciones (version, nombre)
VALUES ('011', 'antecedentes_clinicos');

COMMIT;
