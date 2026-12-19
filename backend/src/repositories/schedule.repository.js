import { pool } from '../database/pool.js';

const camposHorario = `
    h.id,
    h.medico_id AS "medicoId",
    h.dia_semana AS "diaSemana",
    LEFT(h.hora_inicio::text, 5) AS "horaInicio",
    LEFT(h.hora_fin::text, 5) AS "horaFin"
`;

export const listarHorarios = async (medicoId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposHorario}
        FROM public.horarios h
        WHERE h.medico_id = $1
        ORDER BY h.dia_semana, h.hora_inicio;
        `,
        [medicoId]
    );

    return resultado.rows;
};

export const buscarHorario = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposHorario}
        FROM public.horarios h
        WHERE h.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearHorario = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposHorario}
        FROM public.horarios h
        WHERE h.id = $1
        FOR UPDATE OF h;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const existeConflicto = async (medicoId, datos, cliente, excluirId = null) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.horarios
            WHERE medico_id = $1
              AND dia_semana = $2
              AND hora_inicio < $4::time
              AND hora_fin > $3::time
              AND (
                  $5::integer IS NULL
                  OR id <> $5
              )
        ) AS existe;
        `,
        [medicoId, datos.diaSemana, datos.horaInicio, datos.horaFin, excluirId]
    );

    return resultado.rows[0].existe;
};

export const crearHorario = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.horarios (
            medico_id,
            dia_semana,
            hora_inicio,
            hora_fin
        )
        VALUES ($1, $2, $3::time, $4::time)
        RETURNING id;
        `,
        [datos.medicoId, datos.diaSemana, datos.horaInicio, datos.horaFin]
    );

    return buscarHorario(resultado.rows[0].id, cliente);
};

export const actualizarHorario = async (id, datos, cliente) => {
    await cliente.query(
        `
        UPDATE public.horarios
        SET
            dia_semana = $2,
            hora_inicio = $3::time,
            hora_fin = $4::time
        WHERE id = $1;
        `,
        [id, datos.diaSemana, datos.horaInicio, datos.horaFin]
    );

    return buscarHorario(id, cliente);
};

export const eliminarHorario = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        DELETE FROM public.horarios
        WHERE id = $1
        RETURNING id;
        `,
        [id]
    );

    return resultado.rowCount === 1;
};

export const tieneCitasSinCobertura = async (horarioAnterior, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.citas c
            WHERE c.medico_id = $1
              AND EXTRACT(ISODOW FROM c.fecha) = $2
              AND c.hora_inicio >= $3::time
              AND c.hora_fin <= $4::time
              AND c.estado IN (
                  'Programada',
                  'Confirmada',
                  'En atención'
              )
              AND NOT EXISTS (
                  SELECT 1
                  FROM public.horarios h
                  WHERE h.medico_id = c.medico_id
                    AND h.dia_semana =
                        EXTRACT(ISODOW FROM c.fecha)
                    AND h.hora_inicio <= c.hora_inicio
                    AND h.hora_fin >= c.hora_fin
              )
        ) AS existe;
        `,
        [
            horarioAnterior.medicoId,
            horarioAnterior.diaSemana,
            horarioAnterior.horaInicio,
            horarioAnterior.horaFin
        ]
    );

    return resultado.rows[0].existe;
};

export const listarCitasOcupadas = async (medicoId, fecha, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            LEFT(hora_inicio::text, 5) AS "horaInicio",
            LEFT(hora_fin::text, 5) AS "horaFin"
        FROM public.citas
        WHERE medico_id = $1
          AND fecha = $2::date
          AND estado NOT IN (
              'Cancelada',
              'No asistió'
          )
        ORDER BY hora_inicio;
        `,
        [medicoId, fecha]
    );

    return resultado.rows;
};

export const consultarTiempoLocal = async (cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            TO_CHAR(t.instante, 'YYYY-MM-DD') AS fecha,
            TO_CHAR(t.instante, 'HH24:MI') AS hora
        FROM (
            SELECT clock_timestamp()
                AT TIME ZONE 'America/Guayaquil' AS instante
        ) t;
        `
    );

    return resultado.rows[0];
};

export const registrarAuditoriaHorario = async (usuarioId, horarioId, accion, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'HORARIOS', $3, 'EXITOSO');
        `,
        [usuarioId, accion, horarioId]
    );
};
