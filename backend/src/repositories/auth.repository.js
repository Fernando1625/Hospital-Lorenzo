import { pool } from '../database/pool.js';

const camposUsuario = `
    u.id,
    u.nombres,
    u.apellidos,
    u.nombre_usuario,
    u.correo,
    u.contrasena_hash,
    u.estado,
    u.rol_id,
    r.nombre AS rol
`;

export const buscarUsuarioPorIdentificador = async (identificador, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposUsuario}
        FROM public.usuarios u
        INNER JOIN public.roles r
            ON r.id = u.rol_id
        WHERE LOWER(u.nombre_usuario) = $1
           OR LOWER(u.correo) = $1
        LIMIT 2;
        `,
        [identificador]
    );

    return resultado.rows.length === 1 ? resultado.rows[0] : null;
};

export const buscarUsuarioPorId = async (usuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposUsuario}
        FROM public.usuarios u
        INNER JOIN public.roles r
            ON r.id = u.rol_id
        WHERE u.id = $1;
        `,
        [usuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearUsuario = async (usuarioId, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT ${camposUsuario}
        FROM public.usuarios u
        INNER JOIN public.roles r
            ON r.id = u.rol_id
        WHERE u.id = $1
        FOR UPDATE OF u;
        `,
        [usuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const crearSesion = async (usuarioId, tokenHash, duracionSegundos, cliente) => {
    const resultado = await cliente.query(
        `
        INSERT INTO public.sesiones (
            usuario_id,
            token_hash,
            expira_en
        )
        VALUES (
            $1,
            $2,
            clock_timestamp() + ($3::integer * INTERVAL '1 second')
        )
        RETURNING id, usuario_id, expira_en;
        `,
        [usuarioId, tokenHash, duracionSegundos]
    );

    return resultado.rows[0];
};

export const buscarSesionPorHash = async (tokenHash, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT id, usuario_id, expira_en, revocado_en
        FROM public.sesiones
        WHERE token_hash = $1
          AND revocado_en IS NULL
          AND expira_en > clock_timestamp();
        `,
        [tokenHash]
    );

    return resultado.rows[0] ?? null;
};

export const bloquearSesionPorHash = async (tokenHash, cliente) => {
    const resultado = await cliente.query(
        `
        SELECT id, usuario_id, expira_en, revocado_en
        FROM public.sesiones
        WHERE token_hash = $1
          AND revocado_en IS NULL
          AND expira_en > clock_timestamp()
        FOR UPDATE;
        `,
        [tokenHash]
    );

    return resultado.rows[0] ?? null;
};

export const buscarSesionActiva = async (sesionId, usuarioId, cliente = pool) => {
    const resultado = await cliente.query(
        `
        SELECT
            s.id AS sesion_id,
            s.expira_en,
            ${camposUsuario}
        FROM public.sesiones s
        INNER JOIN public.usuarios u
            ON u.id = s.usuario_id
        INNER JOIN public.roles r
            ON r.id = u.rol_id
        WHERE s.id = $1
          AND s.usuario_id = $2
          AND s.revocado_en IS NULL
          AND s.expira_en > clock_timestamp()
          AND u.estado = true;
        `,
        [sesionId, usuarioId]
    );

    return resultado.rows[0] ?? null;
};

export const actualizarTokenSesion = async (sesionId, nuevoHash, cliente) => {
    const resultado = await cliente.query(
        `
        UPDATE public.sesiones
        SET token_hash = $2
        WHERE id = $1
          AND revocado_en IS NULL
          AND expira_en > clock_timestamp()
        RETURNING id, usuario_id, expira_en;
        `,
        [sesionId, nuevoHash]
    );

    return resultado.rows[0] ?? null;
};

export const revocarSesion = async (sesionId, usuarioId, cliente) => {
    await cliente.query(
        `
        UPDATE public.sesiones
        SET revocado_en = clock_timestamp()
        WHERE id = $1
          AND usuario_id = $2
          AND revocado_en IS NULL;
        `,
        [sesionId, usuarioId]
    );
};

export const revocarSesionesUsuario = async (usuarioId, cliente) => {
    await cliente.query(
        `
        UPDATE public.sesiones
        SET revocado_en = clock_timestamp()
        WHERE usuario_id = $1
          AND revocado_en IS NULL;
        `,
        [usuarioId]
    );
};

export const actualizarContrasena = async (usuarioId, nuevoHash, cliente) => {
    await cliente.query(
        `
        UPDATE public.usuarios
        SET contrasena_hash = $2
        WHERE id = $1;
        `,
        [usuarioId, nuevoHash]
    );
};

export const registrarAuditoria = async (usuarioId, accion, resultado, cliente = pool) => {
    await cliente.query(
        `
        INSERT INTO public.auditoria (
            usuario_id,
            accion,
            entidad,
            resultado
        )
        VALUES ($1, $2, 'AUTENTICACION', $3);
        `,
        [usuarioId, accion, resultado]
    );
};
