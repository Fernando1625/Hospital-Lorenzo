BEGIN;

DO $$
BEGIN
    IF current_database() <> 'hospital_lorenzo' THEN
        RAISE EXCEPTION 'Base de datos incorrecta';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.migraciones
        WHERE version = '001'
    ) THEN
        RAISE EXCEPTION 'La migracion 001 no esta aplicada';
    END IF;
END $$;

CREATE TABLE public.roles (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL,
    CONSTRAINT chk_roles_nombre
        CHECK (btrim(nombre) <> '')
);

CREATE UNIQUE INDEX uq_roles_nombre
ON public.roles (LOWER(nombre));

CREATE TABLE public.usuarios (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    rol_id INTEGER NOT NULL,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    nombre_usuario VARCHAR(50) NOT NULL,
    correo VARCHAR(254) NOT NULL,
    contrasena_hash TEXT NOT NULL,
    estado BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_usuarios_roles
        FOREIGN KEY (rol_id)
        REFERENCES public.roles(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_usuarios_nombres
        CHECK (btrim(nombres) <> ''),

    CONSTRAINT chk_usuarios_apellidos
        CHECK (btrim(apellidos) <> ''),

    CONSTRAINT chk_usuarios_nombre_usuario
        CHECK (btrim(nombre_usuario) <> ''),

    CONSTRAINT chk_usuarios_correo
        CHECK (btrim(correo) <> ''),

    CONSTRAINT chk_usuarios_contrasena
        CHECK (btrim(contrasena_hash) <> '')
);

CREATE UNIQUE INDEX uq_usuarios_nombre_usuario
ON public.usuarios (LOWER(nombre_usuario));

CREATE UNIQUE INDEX uq_usuarios_correo
ON public.usuarios (LOWER(correo));

CREATE TABLE public.sesiones (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id INTEGER NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expira_en TIMESTAMPTZ NOT NULL,
    revocado_en TIMESTAMPTZ,

    CONSTRAINT fk_sesiones_usuarios
        FOREIGN KEY (usuario_id)
        REFERENCES public.usuarios(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_sesiones_expiracion
        CHECK (expira_en > creado_en),

    CONSTRAINT chk_sesiones_revocacion
        CHECK (
            revocado_en IS NULL
            OR revocado_en >= creado_en
        ),

    CONSTRAINT chk_sesiones_token
        CHECK (btrim(token_hash) <> '')
);

CREATE TABLE public.auditoria (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    usuario_id INTEGER,
    accion VARCHAR(100) NOT NULL,
    entidad VARCHAR(100) NOT NULL,
    entidad_id INTEGER,
    fecha_evento TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resultado VARCHAR(20) NOT NULL,

    CONSTRAINT fk_auditoria_usuarios
        FOREIGN KEY (usuario_id)
        REFERENCES public.usuarios(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_auditoria_accion
        CHECK (btrim(accion) <> ''),

    CONSTRAINT chk_auditoria_entidad
        CHECK (btrim(entidad) <> ''),

    CONSTRAINT chk_auditoria_resultado
        CHECK (resultado IN ('EXITOSO', 'FALLIDO'))
);

INSERT INTO public.migraciones (version, nombre)
VALUES ('002', 'administracion_seguridad');

COMMIT;