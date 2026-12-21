BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '002'
    ) THEN
        RAISE EXCEPTION 'La migracion 002 no esta aplicada';
    END IF;
END $$;

CREATE TABLE public.pacientes (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cedula VARCHAR(10) NOT NULL UNIQUE,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    fecha_nacimiento DATE NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    correo VARCHAR(254) NOT NULL,
    direccion TEXT NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_pacientes_cedula
        CHECK (cedula ~ '^[0-9]{10}$'),

    CONSTRAINT chk_pacientes_nombres
        CHECK (btrim(nombres) <> ''),

    CONSTRAINT chk_pacientes_apellidos
        CHECK (btrim(apellidos) <> '')
);

CREATE TABLE public.medicos (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id INTEGER UNIQUE,
    cedula VARCHAR(10) NOT NULL UNIQUE,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    telefono VARCHAR(20) NOT NULL,
    correo VARCHAR(254) NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_medicos_usuarios
        FOREIGN KEY (usuario_id)
        REFERENCES public.usuarios(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_medicos_cedula
        CHECK (cedula ~ '^[0-9]{10}$'),

    CONSTRAINT chk_medicos_nombres
        CHECK (btrim(nombres) <> ''),

    CONSTRAINT chk_medicos_apellidos
        CHECK (btrim(apellidos) <> '')
);

CREATE TABLE public.especialidades (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT chk_especialidades_nombre
        CHECK (btrim(nombre) <> '')
);

CREATE UNIQUE INDEX uq_especialidades_nombre
ON public.especialidades (LOWER(nombre));

CREATE TABLE public.medicos_especialidades (
    medico_id INTEGER NOT NULL,
    especialidad_id INTEGER NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,

    CONSTRAINT pk_medicos_especialidades
        PRIMARY KEY (medico_id, especialidad_id),

    CONSTRAINT fk_medicos_especialidades_medicos
        FOREIGN KEY (medico_id)
        REFERENCES public.medicos(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_medicos_especialidades_especialidades
        FOREIGN KEY (especialidad_id)
        REFERENCES public.especialidades(id)
        ON DELETE RESTRICT
);

CREATE TABLE public.horarios (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    medico_id INTEGER NOT NULL,
    dia_semana SMALLINT NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,

    CONSTRAINT fk_horarios_medicos
        FOREIGN KEY (medico_id)
        REFERENCES public.medicos(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_horarios_dia
        CHECK (dia_semana BETWEEN 1 AND 7),

    CONSTRAINT chk_horarios_intervalo
        CHECK (hora_inicio < hora_fin),

    CONSTRAINT chk_horarios_precision
        CHECK (
            EXTRACT(SECOND FROM hora_inicio) = 0
            AND EXTRACT(SECOND FROM hora_fin) = 0
            AND hora_fin < TIME '24:00:00'
        ),

    CONSTRAINT ex_horarios_superposicion
        EXCLUDE USING gist (
            medico_id WITH =,
            dia_semana WITH =,
            int4range(
                EXTRACT(EPOCH FROM hora_inicio)::INTEGER,
                EXTRACT(EPOCH FROM hora_fin)::INTEGER,
                '[)'
            ) WITH &&
        )
);

CREATE TABLE public.citas (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    paciente_id INTEGER NOT NULL,
    medico_id INTEGER NOT NULL,
    especialidad_id INTEGER NOT NULL,
    fecha DATE NOT NULL,
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL,
    motivo TEXT NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'Programada',
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_citas_pacientes
        FOREIGN KEY (paciente_id)
        REFERENCES public.pacientes(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_citas_medicos
        FOREIGN KEY (medico_id)
        REFERENCES public.medicos(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_citas_especialidades
        FOREIGN KEY (especialidad_id)
        REFERENCES public.especialidades(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_citas_medico_especialidad
        FOREIGN KEY (medico_id, especialidad_id)
        REFERENCES public.medicos_especialidades(
            medico_id,
            especialidad_id
        )
        ON DELETE RESTRICT,

    CONSTRAINT uq_citas_relacion_clinica
        UNIQUE (id, paciente_id, medico_id),

    CONSTRAINT chk_citas_intervalo
        CHECK (hora_inicio < hora_fin),

    CONSTRAINT chk_citas_duracion
        CHECK (
            hora_fin - hora_inicio = INTERVAL '30 minutes'
        ),

    CONSTRAINT chk_citas_precision
        CHECK (
            EXTRACT(SECOND FROM hora_inicio) = 0
            AND EXTRACT(SECOND FROM hora_fin) = 0
            AND hora_fin < TIME '24:00:00'
        ),

    CONSTRAINT chk_citas_motivo
        CHECK (btrim(motivo) <> ''),

    CONSTRAINT chk_citas_estado
        CHECK (
            estado IN (
                'Programada',
                'Confirmada',
                'En atención',
                'Atendida',
                'Cancelada',
                'No asistió'
            )
        ),

    CONSTRAINT ex_citas_medico
        EXCLUDE USING gist (
            medico_id WITH =,
            tsrange(
                fecha + hora_inicio,
                fecha + hora_fin,
                '[)'
            ) WITH &&
        )
        WHERE (
            estado NOT IN ('Cancelada', 'No asistió')
        ),

    CONSTRAINT ex_citas_paciente
        EXCLUDE USING gist (
            paciente_id WITH =,
            tsrange(
                fecha + hora_inicio,
                fecha + hora_fin,
                '[)'
            ) WITH &&
        )
        WHERE (
            estado NOT IN ('Cancelada', 'No asistió')
        )
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('003', 'gestion_hospitalaria');

COMMIT;