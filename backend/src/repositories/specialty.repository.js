import { pool } from '../database/pool.js';

export const listarEspecialidades = async () => {
    const resultado = await pool.query(
        `
        SELECT id, nombre, estado
        FROM public.especialidades
        ORDER BY nombre;
        `
    );

    return resultado.rows;
};

export const buscarEspecialidad = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT id, nombre, estado
        FROM public.especialidades
        WHERE id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearEspecialidad = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT id, nombre, estado
        FROM public.especialidades
        WHERE id = $1
        FOR UPDATE;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearEspecialidades = async (ids, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT id, nombre, estado
        FROM public.especialidades
        WHERE id = ANY($1::integer[])
        ORDER BY id
        FOR UPDATE;
        `,
        [ids]
    );

    return resultado.rows;
};

export const crearEspecialidad = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.especialidades (
            nombre,
            estado
        )
        VALUES ($1, true)
        RETURNING id, nombre, estado;
        `,
        [datos.nombre]
    );

    return resultado.rows[0];
};

export const actualizarEspecialidad = async (id, datos, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.especialidades
        SET nombre = $2
        WHERE id = $1
        RETURNING id, nombre, estado;
        `,
        [id, datos.nombre]
    );

    return resultado.rows[0] ?? null;
};

export const actualizarEstado = async (id, estado, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.especialidades
        SET estado = $2
        WHERE id = $1
        RETURNING id, nombre, estado;
        `,
        [id, estado]
    );

    return resultado.rows[0] ?? null;
};

export const tieneMedicosActivos = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.medicos_especialidades me
            INNER JOIN public.medicos m
                ON m.id = me.medico_id
            WHERE me.especialidad_id = $1
              AND me.estado = true
              AND m.estado = true
        ) AS existe;
        `,
        [id]
    );

    return resultado.rows[0].existe;
};

export const tieneCitasPendientes = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.citas
            WHERE especialidad_id = $1
              AND estado IN (
                  'Programada',
                  'Confirmada',
                  'En atención'
              )
        ) AS existe;
        `,
        [id]
    );

    return resultado.rows[0].existe;
};

export const registrarAuditoriaEspecialidad = async (
    usuarioId,
    especialidadId,
    accion,
    cliente
) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'ESPECIALIDADES', $3, 'EXITOSO');
        `,
        [usuarioId, accion, especialidadId]
    );
};
