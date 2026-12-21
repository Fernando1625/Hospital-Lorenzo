import { pool } from '../database/pool.js';

const camposUsuario = `
    u.id,
    u.nombres,
    u.apellidos,
    u.nombre_usuario AS "nombreUsuario",
    u.correo,
    r.nombre AS rol,
    u.estado,
    u.creado_en AS "creadoEn",
    u.actualizado_en AS "actualizadoEn"
`;

export const listarUsuarios = async (buscar, limite, desplazamiento) => {
    const resultado = await pool.query(
        `
        SELECT ${camposUsuario}
        FROM public.usuarios u
        INNER JOIN public.roles r ON r.id = u.rol_id
        WHERE
            STRPOS(
                LOWER(
                    CONCAT_WS(
                        ' ',
                        u.nombres,
                        u.apellidos,
                        u.nombre_usuario,
                        u.correo,
                        r.nombre
                    )
                ),
                LOWER($1)
            ) > 0
            OR $1 = ''
        ORDER BY u.id DESC
        LIMIT $2 OFFSET $3;
        `,
        [buscar, limite, desplazamiento]
    );

    return resultado.rows;
};

export const contarUsuarios = async buscar => {
    const resultado = await pool.query(
        `
        SELECT COUNT(*)::integer AS total
        FROM public.usuarios u
        INNER JOIN public.roles r ON r.id = u.rol_id
        WHERE
            STRPOS(
                LOWER(
                    CONCAT_WS(
                        ' ',
                        u.nombres,
                        u.apellidos,
                        u.nombre_usuario,
                        u.correo,
                        r.nombre
                    )
                ),
                LOWER($1)
            ) > 0
            OR $1 = '';
        `,
        [buscar]
    );

    return resultado.rows[0].total;
};

export const buscarUsuario = async (id, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposUsuario}
        FROM public.usuarios u
        INNER JOIN public.roles r ON r.id = u.rol_id
        WHERE u.id = $1;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const listarRoles = async () => {
    const resultado = await pool.query(`
        SELECT id, nombre
        FROM public.roles
        ORDER BY id;
    `);

    return resultado.rows;
};

export const buscarRol = async (nombre, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT id, nombre
        FROM public.roles
        WHERE nombre = $1;
        `,
        [nombre]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearAdministracion = async cliente => {
    await cliente.query('SELECT pg_advisory_xact_lock($1)', [51012]);
};

export const bloquearUsuario = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposUsuario}
        FROM public.usuarios u
        INNER JOIN public.roles r ON r.id = u.rol_id
        WHERE u.id = $1
        FOR UPDATE OF u;
        `,
        [id]
    );

    return resultado.rows[0] ?? null;
};

export const contarAdministradoresActivos = async cliente => {
    const resultado = await cliente.query(`
        SELECT COUNT(*)::integer AS total
        FROM public.usuarios u
        INNER JOIN public.roles r ON r.id = u.rol_id
        WHERE r.nombre = 'Administrador'
          AND u.estado = true;
    `);

    return resultado.rows[0].total;
};

export const tieneMedicoAsociado = async (id, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT EXISTS (
            SELECT 1
            FROM public.medicos
            WHERE usuario_id = $1
        ) AS existe;
        `,
        [id]
    );

    return resultado.rows[0].existe;
};

export const crearUsuario = async (datos, rolId, hash, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.usuarios (
            rol_id,
            nombres,
            apellidos,
            nombre_usuario,
            correo,
            contrasena_hash,
            estado
        )
        VALUES ($1, $2, $3, $4, $5, $6, true)
        RETURNING id;
        `,
        [rolId, datos.nombres, datos.apellidos, datos.nombreUsuario, datos.correo, hash]
    );

    return buscarUsuario(resultado.rows[0].id, cliente);
};

export const actualizarUsuario = async (id, datos, rolId, cliente) => {
    await cliente.query(
        `
        UPDATE public.usuarios
        SET
            rol_id = $2,
            nombres = $3,
            apellidos = $4,
            nombre_usuario = $5,
            correo = $6
        WHERE id = $1;
        `,
        [id, rolId, datos.nombres, datos.apellidos, datos.nombreUsuario, datos.correo]
    );

    return buscarUsuario(id, cliente);
};

export const actualizarEstado = async (id, estado, cliente) => {
    await cliente.query(
        `
        UPDATE public.usuarios
        SET estado = $2
        WHERE id = $1;
        `,
        [id, estado]
    );

    return buscarUsuario(id, cliente);
};

export const registrarAuditoriaUsuario = async (administradorId, usuarioId, accion, cliente) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            entidad_id,
            resultado
        )
        VALUES ($1, $2, 'USUARIOS', $3, 'EXITOSO');
        `,
        [administradorId, accion, usuarioId]
    );
};
