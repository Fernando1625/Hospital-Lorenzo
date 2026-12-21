import { pool } from '../database/pool.js';

const camposPaciente = `
    p.id,
    p.cedula,
    p.nombres,
    p.apellidos,
    TO_CHAR(p.fecha_nacimiento, 'YYYY-MM-DD') AS "fechaNacimiento",
    p.telefono,
    p.correo,
    p.direccion,
    p.estado,
    p.creado_en AS "creadoEn",
    p.actualizado_en AS "actualizadoEn"
`;

const filtroPacientes = `
    WHERE (
        $1::text = ''
        OR STRPOS(
            LOWER(
                CONCAT_WS(
                    ' ',
                    p.cedula,
                    p.nombres,
                    p.apellidos,
                    p.telefono,
                    p.correo
                )
            ),
            LOWER($1)
        ) > 0
    )
    AND (
        $2::text = 'todos'
        OR ($2 = 'activo' AND p.estado = true)
        OR ($2 = 'inactivo' AND p.estado = false)
    )
    AND (
        $3::integer IS NULL
        OR EXISTS (
            SELECT 1
            FROM public.citas c
            INNER JOIN public.medicos m
                ON m.id = c.medico_id
            WHERE c.paciente_id = p.id
              AND m.usuario_id = $3
              AND m.estado = true
        )
    )
`;

export const listarPacientes = async (buscar, estado, medicoUsuarioId, limite, desplazamiento) => {
    const resultado = await pool.query(
        `
        SELECT ${camposPaciente}
        FROM public.pacientes p
        ${filtroPacientes}
        ORDER BY p.id DESC
        LIMIT $4 OFFSET $5;
        `,
        [buscar, estado, medicoUsuarioId, limite, desplazamiento]
    );

    return resultado.rows;
};

export const contarPacientes = async (buscar, estado, medicoUsuarioId) => {
    const resultado = await pool.query(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.pacientes p
        ${filtroPacientes};
        `,
        [buscar, estado, medicoUsuarioId]
    );

    return resultado.rows[0].total;
};

export const buscarPaciente = async (id, cliente = pool, medicoUsuarioId = null) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposPaciente}
        FROM public.pacientes p
        WHERE p.id = $1
          AND (
              $2::integer IS NULL
              OR EXISTS (
                  SELECT 1
                  FROM public.citas c
                  INNER JOIN public.medicos m
                      ON m.id = c.medico_id
                  WHERE c.paciente_id = p.id
                    AND m.usuario_id = $2
                    AND m.estado = true
              )
          );
        `,
        [id, medicoUsuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearPaciente = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposPaciente}
        FROM public.pacientes p
        WHERE p.id = $1
        FOR UPDATE OF p;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const crearPaciente = async (datos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.pacientes (
            cedula,
            nombres,
            apellidos,
            fecha_nacimiento,
            telefono,
            correo,
            direccion,
            estado
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, true)
        RETURNING id;
        `,
        [
            datos.cedula,
            datos.nombres,
            datos.apellidos,
            datos.fechaNacimiento,
            datos.telefono,
            datos.correo,
            datos.direccion
        ]
    );

    return buscarPaciente(resultado.rows[0].id, cliente);
};

export const actualizarPaciente = async (id, datos, cliente) => {
    await cliente.query(
        `
        UPDATE public.pacientes
        SET
            cedula = $2,
            nombres = $3,
            apellidos = $4,
            fecha_nacimiento = $5,
            telefono = $6,
            correo = $7,
            direccion = $8
        WHERE id = $1;
        `,
        [
            id,
            datos.cedula,
            datos.nombres,
            datos.apellidos,
            datos.fechaNacimiento,
            datos.telefono,
            datos.correo,
            datos.direccion
        ]
    );

    return buscarPaciente(id, cliente);
};

export const tieneCitasPendientes = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.citas
            WHERE paciente_id = $1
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

export const actualizarEstado = async (id, estado, cliente) => {
    await cliente.query(
        `
        UPDATE public.pacientes
        SET estado = $2
        WHERE id = $1;
        `,
        [id, estado]
    );

    return buscarPaciente(id, cliente);
};

export const registrarAuditoriaPaciente = async (usuarioId, pacienteId, accion, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'PACIENTES', $3, 'EXITOSO');
        `,
        [usuarioId, accion, pacienteId]
    );
};
