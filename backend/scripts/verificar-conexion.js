import assert from 'node:assert/strict';

import { pool } from '../src/database/pool.js';

try {
    const resultado = await pool.query(`
        SELECT
            current_database() AS base_datos,
            current_user AS usuario,
            session_user AS usuario_sesion,
            current_setting('TimeZone') AS zona_horaria,
            current_setting('application_name') AS aplicacion,
            has_database_privilege(
                current_user,
                current_database(),
                'CONNECT'
            ) AS puede_conectar,
            has_database_privilege(
                current_user,
                current_database(),
                'CREATE'
            ) AS puede_crear_esquemas,
            has_database_privilege(
                current_user,
                current_database(),
                'TEMP'
            ) AS puede_crear_temporales,
            has_schema_privilege(
                current_user,
                'public',
                'USAGE'
            ) AS puede_usar_esquema,
            has_schema_privilege(
                current_user,
                'public',
                'CREATE'
            ) AS puede_crear_objetos;
    `);

    const datos = resultado.rows[0];

    console.table(datos);

    assert.equal(datos.base_datos, 'hospital_lorenzo');
    assert.equal(datos.usuario, 'hospital_backend');
    assert.equal(datos.usuario_sesion, 'hospital_backend');
    assert.equal(datos.zona_horaria, 'America/Guayaquil');
    assert.equal(datos.aplicacion, 'hospital-lorenzo-backend');

    assert.equal(datos.puede_conectar, true);
    assert.equal(datos.puede_crear_esquemas, false);
    assert.equal(datos.puede_crear_temporales, false);
    assert.equal(datos.puede_usar_esquema, true);
    assert.equal(datos.puede_crear_objetos, false);

    const consultaRoles = await pool.query(`
        SELECT id, nombre
        FROM public.roles
        ORDER BY id;
    `);

    console.log('Roles registrados:');
    console.table(consultaRoles.rows);

    assert.equal(consultaRoles.rowCount, 4);

    assert.deepEqual(
        consultaRoles.rows.map(rol => rol.nombre).sort(),
        ['Administrador', 'Medico', 'Recepcion', 'Facturacion']
            .map(nombre => {
                const equivalencias = {
                    Medico: 'Médico',
                    Recepcion: 'Recepción',
                    Facturacion: 'Facturación'
                };

                return equivalencias[nombre] ?? nombre;
            })
            .sort()
    );

    console.log('Conexion y permisos verificados correctamente');
} catch (error) {
    console.error('No se pudo completar la verificacion:', error.code ?? 'ERROR_VERIFICACION');

    process.exitCode = 1;
} finally {
    await pool.end();
}
