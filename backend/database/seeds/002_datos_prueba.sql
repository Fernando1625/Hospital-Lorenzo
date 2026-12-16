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

    IF (
        SELECT COUNT(*)
        FROM public.roles
        WHERE nombre IN (
            'Administrador',
            'Médico',
            'Recepción',
            'Facturación'
        )
    ) <> 4 THEN
        RAISE EXCEPTION 'Los roles iniciales no estan completos';
    END IF;
END $$;

INSERT INTO public.especialidades (nombre)
VALUES
    ('Medicina General'),
    ('Pediatría'),
    ('Cardiología'),
    ('Dermatología'),
    ('Traumatología')
ON CONFLICT (LOWER(nombre)) DO NOTHING;

INSERT INTO public.pacientes (
    cedula,
    nombres,
    apellidos,
    fecha_nacimiento,
    telefono,
    correo,
    direccion
)
VALUES
    (
        '0000000001',
        'Juan Carlos',
        'Paciente Prueba',
        '1995-04-12',
        '0000000001',
        'paciente1@example.com',
        'Dirección ficticia 1'
    ),
    (
        '0000000002',
        'María Fernanda',
        'Paciente Prueba',
        '1998-08-20',
        '0000000002',
        'paciente2@example.com',
        'Dirección ficticia 2'
    ),
    (
        '0000000003',
        'Pedro Alejandro',
        'Paciente Prueba',
        '1985-02-15',
        '0000000003',
        'paciente3@example.com',
        'Dirección ficticia 3'
    ),
    (
        '0000000004',
        'Ana Isabel',
        'Paciente Prueba',
        '2001-11-10',
        '0000000004',
        'paciente4@example.com',
        'Dirección ficticia 4'
    ),
    (
        '0000000005',
        'Luis Alberto',
        'Paciente Prueba',
        '1978-06-25',
        '0000000005',
        'paciente5@example.com',
        'Dirección ficticia 5'
    )
ON CONFLICT (cedula) DO NOTHING;

INSERT INTO public.medicos (
    cedula,
    nombres,
    apellidos,
    telefono,
    correo
)
VALUES
    (
        '0000000011',
        'Carlos Andrés',
        'Medico Prueba',
        '0000000011',
        'medico1@example.com'
    ),
    (
        '0000000012',
        'Gabriela Alejandra',
        'Medico Prueba',
        '0000000012',
        'medico2@example.com'
    ),
    (
        '0000000013',
        'Miguel Ángel',
        'Medico Prueba',
        '0000000013',
        'medico3@example.com'
    )
ON CONFLICT (cedula) DO NOTHING;

INSERT INTO public.medicos_especialidades (
    medico_id,
    especialidad_id
)
SELECT
    m.id,
    e.id
FROM (
    VALUES
        ('0000000011', 'Medicina General'),
        ('0000000011', 'Cardiología'),
        ('0000000012', 'Pediatría'),
        ('0000000012', 'Dermatología'),
        ('0000000013', 'Traumatología')
) AS asignacion(cedula, especialidad)
INNER JOIN public.medicos m
    ON m.cedula = asignacion.cedula
INNER JOIN public.especialidades e
    ON e.nombre = asignacion.especialidad
ON CONFLICT (medico_id, especialidad_id)
DO NOTHING;

INSERT INTO public.horarios (
    medico_id,
    dia_semana,
    hora_inicio,
    hora_fin
)
SELECT
    m.id,
    h.dia_semana,
    h.hora_inicio::TIME,
    h.hora_fin::TIME
FROM (
    VALUES
        ('0000000011', 1, '08:00', '12:00'),
        ('0000000011', 3, '08:00', '12:00'),
        ('0000000011', 5, '08:00', '12:00'),

        ('0000000012', 1, '14:00', '18:00'),
        ('0000000012', 2, '14:00', '18:00'),
        ('0000000012', 4, '14:00', '18:00'),

        ('0000000013', 2, '08:00', '12:00'),
        ('0000000013', 4, '08:00', '12:00'),
        ('0000000013', 5, '14:00', '18:00')
) AS h(cedula, dia_semana, hora_inicio, hora_fin)
INNER JOIN public.medicos m
    ON m.cedula = h.cedula
WHERE NOT EXISTS (
    SELECT 1
    FROM public.horarios existente
    WHERE existente.medico_id = m.id
        AND existente.dia_semana = h.dia_semana
        AND existente.hora_inicio = h.hora_inicio::TIME
        AND existente.hora_fin = h.hora_fin::TIME
);

COMMIT;