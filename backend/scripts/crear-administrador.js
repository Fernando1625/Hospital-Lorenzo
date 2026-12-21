import { env } from '../src/config/env.js';
import { pool } from '../src/database/pool.js';
import { ejecutarTransaccion } from '../src/database/transaction.js';
import { generarHashContrasena } from '../src/utils/password.js';
import { ROLES } from '../src/constants/roles.js';

const contrasena = process.env.ADMIN_INITIAL_PASSWORD;

delete process.env.ADMIN_INITIAL_PASSWORD;

try {
    if (env.NODE_ENV !== 'development') {
        throw new Error('SCRIPT_SOLO_DESARROLLO');
    }

    if (!contrasena) {
        throw new Error('CONTRASENA_NO_CONFIGURADA');
    }

    const hash = await generarHashContrasena(contrasena, env.BCRYPT_ROUNDS);

    const usuario = await ejecutarTransaccion(async cliente => {
        await cliente.query('SELECT pg_advisory_xact_lock($1)', [51012]);

        const rol = await cliente.query(
            `
            SELECT id
            FROM public.roles
            WHERE nombre = $1;
            `,
            [ROLES.ADMINISTRADOR]
        );

        if (rol.rowCount !== 1) {
            throw new Error('ROL_ADMINISTRADOR_NO_ENCONTRADO');
        }

        const existente = await cliente.query(
            `
            SELECT id
            FROM public.usuarios
            WHERE rol_id = $1;
            `,
            [rol.rows[0].id]
        );

        if (existente.rowCount > 0) {
            throw new Error('ADMINISTRADOR_YA_EXISTENTE');
        }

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
            RETURNING id, nombre_usuario, correo, estado;
            `,
            [
                rol.rows[0].id,
                'Administrador',
                'Hospital Lorenzo',
                'administrador',
                'administrador@example.com',
                hash
            ]
        );

        await cliente.query(
            `
            INSERT INTO public.auditoria (
                usuario_id,
                accion,
                entidad,
                resultado
            )
            VALUES ($1, $2, $3, $4);
            `,
            [resultado.rows[0].id, 'CREACION_ADMIN_INICIAL', 'USUARIOS', 'EXITOSO']
        );

        return resultado.rows[0];
    });

    console.table(usuario);

    console.log('Administrador inicial creado correctamente');
} catch (error) {
    const erroresControlados = [
        'SCRIPT_SOLO_DESARROLLO',
        'CONTRASENA_NO_CONFIGURADA',
        'ROL_ADMINISTRADOR_NO_ENCONTRADO',
        'ADMINISTRADOR_YA_EXISTENTE'
    ];

    const codigo = erroresControlados.includes(error.message)
        ? error.message
        : (error.codigo ?? error.code ?? 'ERROR_CREACION_ADMIN');

    console.error('No se pudo crear el administrador:', codigo);

    process.exitCode = 1;
} finally {
    await pool.end();
}
