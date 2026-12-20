import { pool } from '../database/pool.js';

const camposCita = `
    c.id,
    c.paciente_id AS "pacienteId",
    c.medico_id AS "medicoId",
    c.especialidad_id AS "especialidadId",
    e.nombre AS especialidad,
    CONCAT_WS(' ', p.nombres, p.apellidos)
        AS "pacienteNombre",
    CONCAT_WS(' ', m.nombres, m.apellidos)
        AS "medicoNombre",
    TO_CHAR(c.fecha, 'YYYY-MM-DD') AS fecha,
    LEFT(c.hora_inicio::text, 5) AS "horaInicio",
    LEFT(c.hora_fin::text, 5) AS "horaFin",
    c.motivo,
    c.estado,
    c.creado_en AS "creadoEn",
    c.actualizado_en AS "actualizadoEn"
`;

const relacionesCita = `
    FROM public.citas c
    INNER JOIN public.pacientes p
        ON p.id = c.paciente_id
    INNER JOIN public.medicos m
        ON m.id = c.medico_id
    INNER JOIN public.especialidades e
        ON e.id = c.especialidad_id
`;

const filtroCitas = `
    WHERE (
        $1::text = ''
        OR STRPOS(
            LOWER(
                CONCAT_WS(
                    ' ',
                    c.id::text,
                    p.cedula,
                    p.nombres,
                    p.apellidos,
                    m.nombres,
                    m.apellidos,
                    e.nombre
                )
            ),
            LOWER($1)
        ) > 0
    )
    AND (
        $2::text = 'todos'
        OR c.estado = $2
    )
    AND (
        $3::date IS NULL
        OR c.fecha = $3::date
    )
    AND (
        $4::integer IS NULL
        OR c.medico_id = $4
    )
    AND (
        $5::integer IS NULL
        OR c.paciente_id = $5
    )
    AND (
        $6::integer IS NULL
        OR (
            m.usuario_id = $6
            AND m.estado = true
        )
    )
`;

const parametrosFiltros = (filtros, medicoUsuarioId) => [
    filtros.buscar,
    filtros.estado,
    filtros.fecha ?? null,
    filtros.medicoId ?? null,
    filtros.pacienteId ?? null,
    medicoUsuarioId
];

export const listarCitas = async (filtros, medicoUsuarioId = null, cliente = pool) => {
    const desplazamiento = (filtros.pagina - 1) * filtros.limite;

    const resultado = await cliente.query(
        `
        SELECT ${camposCita}
        ${relacionesCita}
        ${filtroCitas}
        ORDER BY
            c.fecha DESC,
            c.hora_inicio DESC,
            c.id DESC
        LIMIT $7 OFFSET $8;
        `,
        [...parametrosFiltros(filtros, medicoUsuarioId), filtros.limite, desplazamiento]
    );

    return resultado.rows;
};

export const contarCitas = async (filtros, medicoUsuarioId = null, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT COUNT(*)::integer AS total
        ${relacionesCita}
        ${filtroCitas};
        `,
        parametrosFiltros(filtros, medicoUsuarioId)
    );

    return resultado.rows[0].total;
};

export const buscarCita = async (id, cliente = pool, medicoUsuarioId = null) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposCita}
        ${relacionesCita}
        WHERE c.id = $1
          AND (
              $2::integer IS NULL
              OR (
                  m.usuario_id = $2
                  AND m.estado = true
              )
          );
        `,
        [id, medicoUsuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearCita = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposCita}
        ${relacionesCita}
        WHERE c.id = $1
        FOR UPDATE OF c;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const especialidadActiva = async (medicoId, especialidadId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.medicos_especialidades me
            INNER JOIN public.especialidades e
                ON e.id = me.especialidad_id
            WHERE me.medico_id = $1
              AND me.especialidad_id = $2
              AND me.estado = true
              AND e.estado = true
        ) AS existe;
        `,
        [medicoId, especialidadId]
    );

    return resultado.rows[0].existe;
};

export const estaDentroHorario = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.horarios h
            WHERE h.medico_id = $1
              AND h.dia_semana =
                  EXTRACT(ISODOW FROM $2::date)
              AND h.hora_inicio <= $3::time
              AND h.hora_fin >= $4::time
        ) AS existe;
        `,
        [datos.medicoId, datos.fecha, datos.horaInicio, datos.horaFin]
    );

    return resultado.rows[0].existe;
};

export const buscarConflictos = async (datos, cliente, excluirId = null) => {
    const resultado = await cliente.query(
        `
        SELECT
            COALESCE(
                BOOL_OR(medico_id = $2),
                false
            ) AS "conflictoMedico",
            COALESCE(
                BOOL_OR(paciente_id = $1),
                false
            ) AS "conflictoPaciente"
        FROM public.citas
        WHERE fecha = $3::date
          AND estado NOT IN (
              'Cancelada',
              'No asistió'
          )
          AND hora_inicio < $5::time
          AND hora_fin > $4::time
          AND (
              paciente_id = $1
              OR medico_id = $2
          )
          AND (
              $6::integer IS NULL
              OR id <> $6
          );
        `,
        [datos.pacienteId, datos.medicoId, datos.fecha, datos.horaInicio, datos.horaFin, excluirId]
    );

    return resultado.rows[0];
};

export const listarIntervalosOcupados = async (
    medicoId,
    pacienteId,
    fecha,
    cliente = pool,
    excluirId = null
) => {
    const resultado = await cliente.query(
        `
        SELECT
            LEFT(hora_inicio::text, 5)
                AS "horaInicio",
            LEFT(hora_fin::text, 5)
                AS "horaFin"
        FROM public.citas
        WHERE fecha = $3::date
          AND estado NOT IN (
              'Cancelada',
              'No asistió'
          )
          AND (
              medico_id = $1
              OR paciente_id = $2
          )
          AND (
              $4::integer IS NULL
              OR id <> $4
          )
        ORDER BY hora_inicio;
        `,
        [medicoId, pacienteId, fecha, excluirId]
    );

    return resultado.rows;
};

export const crearCita = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.citas (
            paciente_id,
            medico_id,
            especialidad_id,
            fecha,
            hora_inicio,
            hora_fin,
            motivo,
            estado
        )
        VALUES (
            $1,
            $2,
            $3,
            $4::date,
            $5::time,
            $6::time,
            $7,
            'Programada'
        )
        RETURNING id;
        `,
        [
            datos.pacienteId,
            datos.medicoId,
            datos.especialidadId,
            datos.fecha,
            datos.horaInicio,
            datos.horaFin,
            datos.motivo
        ]
    );

    return buscarCita(resultado.rows[0].id, cliente);
};

export const reprogramarCita = async (id, datos, cliente) => {
    await cliente.query(
        `
        UPDATE public.citas
        SET
            paciente_id = $2,
            medico_id = $3,
            especialidad_id = $4,
            fecha = $5::date,
            hora_inicio = $6::time,
            hora_fin = $7::time,
            motivo = $8,
            estado = 'Programada'
        WHERE id = $1;
        `,
        [
            id,
            datos.pacienteId,
            datos.medicoId,
            datos.especialidadId,
            datos.fecha,
            datos.horaInicio,
            datos.horaFin,
            datos.motivo
        ]
    );

    return buscarCita(id, cliente);
};

export const actualizarEstado = async (id, estado, cliente) => {
    await cliente.query(
        `
        UPDATE public.citas
        SET estado = $2
        WHERE id = $1;
        `,
        [id, estado]
    );

    return buscarCita(id, cliente);
};

export const registrarAuditoriaCita = async (usuarioId, citaId, accion, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'CITAS', $3, 'EXITOSO');
        `,
        [usuarioId, accion, citaId]
    );
};
