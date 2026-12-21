import { pool } from '../database/pool.js';

const camposMedico = `
    m.id,
    m.usuario_id AS "usuarioId",
    m.cedula,
    m.nombres,
    m.apellidos,
    m.telefono,
    m.correo,
    m.estado,
    m.creado_en AS "creadoEn",
    m.actualizado_en AS "actualizadoEn",
    ARRAY(
        SELECT e.nombre
        FROM public.medicos_especialidades me
        INNER JOIN public.especialidades e
            ON e.id = me.especialidad_id
        WHERE me.medico_id = m.id
          AND me.estado = true
          AND e.estado = true
        ORDER BY e.nombre
    ) AS especialidades,
    ARRAY(
        SELECT me.especialidad_id
        FROM public.medicos_especialidades me
        INNER JOIN public.especialidades e
            ON e.id = me.especialidad_id
        WHERE me.medico_id = m.id
          AND me.estado = true
          AND e.estado = true
        ORDER BY me.especialidad_id
    ) AS "especialidadIds"
`;

const filtroMedicos = `
    WHERE (
        $1::text = ''
        OR STRPOS(
            LOWER(
                CONCAT_WS(
                    ' ',
                    m.cedula,
                    m.nombres,
                    m.apellidos,
                    m.telefono,
                    m.correo
                )
            ),
            LOWER($1)
        ) > 0
        OR EXISTS (
            SELECT 1
            FROM public.medicos_especialidades me
            INNER JOIN public.especialidades e
                ON e.id = me.especialidad_id
            WHERE me.medico_id = m.id
              AND me.estado = true
              AND e.estado = true
              AND STRPOS(LOWER(e.nombre), LOWER($1)) > 0
        )
    )
    AND (
        $2::text = 'todos'
        OR ($2 = 'activo' AND m.estado = true)
        OR ($2 = 'inactivo' AND m.estado = false)
    )
`;

export const listarMedicos = async (buscar, estado, limite, desplazamiento) => {
    const resultado = await pool.query(
        `
        SELECT ${camposMedico}
        FROM public.medicos m
        ${filtroMedicos}
        ORDER BY m.id DESC
        LIMIT $3 OFFSET $4;
        `,
        [buscar, estado, limite, desplazamiento]
    );

    return resultado.rows;
};

export const contarMedicos = async (buscar, estado) => {
    const resultado = await pool.query(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.medicos m
        ${filtroMedicos};
        `,
        [buscar, estado]
    );

    return resultado.rows[0].total;
};

export const buscarMedico = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposMedico}
        FROM public.medicos m
        WHERE m.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearMedico = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT id, usuario_id AS "usuarioId", estado
        FROM public.medicos
        WHERE id = $1
        FOR UPDATE;
        `,
        [id]
    );

    if (!resultado.rows[0]) {
        return null;
    }

    return buscarMedico(id, cliente);
};

export const crearMedico = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.medicos (
            cedula,
            nombres,
            apellidos,
            telefono,
            correo,
            estado
        )
        VALUES ($1, $2, $3, $4, $5, true)
        RETURNING id;
        `,
        [datos.cedula, datos.nombres, datos.apellidos, datos.telefono, datos.correo]
    );

    return resultado.rows[0].id;
};

export const actualizarMedico = async (id, datos, cliente) => {
    await cliente.query(
        `
        UPDATE public.medicos
        SET
            cedula = $2,
            nombres = $3,
            apellidos = $4,
            telefono = $5,
            correo = $6
        WHERE id = $1;
        `,
        [id, datos.cedula, datos.nombres, datos.apellidos, datos.telefono, datos.correo]
    );
};

export const sincronizarEspecialidades = async (medicoId, especialidadIds, cliente) => {
    await cliente.query(
        `
        UPDATE public.medicos_especialidades
        SET estado = false
        WHERE medico_id = $1
          AND estado = true
          AND NOT (
              especialidad_id = ANY($2::integer[])
          );
        `,
        [medicoId, especialidadIds]
    );

    await cliente.query(
        `
        INSERT INTO public.medicos_especialidades (
            medico_id,
            especialidad_id,
            estado
        )
        SELECT $1, e.id, true
        FROM UNNEST($2::integer[]) AS e(id)
        ON CONFLICT (medico_id, especialidad_id)
        DO UPDATE SET estado = true;
        `,
        [medicoId, especialidadIds]
    );
};

export const tieneCitasPendientes = async (
    medicoId,
    cliente,
    especialidadIdsConservados = null
) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.citas
            WHERE medico_id = $1
              AND estado IN (
                  'Programada',
                  'Confirmada',
                  'En atención'
              )
              AND (
                  $2::integer[] IS NULL
                  OR NOT (
                      especialidad_id = ANY($2::integer[])
                  )
              )
        ) AS existe;
        `,
        [medicoId, especialidadIdsConservados]
    );

    return resultado.rows[0].existe;
};

export const actualizarEstado = async (id, estado, cliente) => {
    await cliente.query(
        `
        UPDATE public.medicos
        SET estado = $2
        WHERE id = $1;
        `,
        [id, estado]
    );

    return buscarMedico(id, cliente);
};

export const buscarMedicoPorUsuario = async (usuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposMedico}
        FROM public.medicos m
        WHERE m.usuario_id = $1;
        `,
        [usuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const vincularUsuario = async (id, usuarioId, cliente) => {
    await cliente.query(
        `
        UPDATE public.medicos
        SET usuario_id = $2
        WHERE id = $1;
        `,
        [id, usuarioId]
    );

    return buscarMedico(id, cliente);
};

export const registrarAuditoriaMedico = async (usuarioId, medicoId, accion, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'MEDICOS', $3, 'EXITOSO');
        `,
        [usuarioId, accion, medicoId]
    );
};
