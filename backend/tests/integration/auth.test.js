import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';

Object.assign(process.env, {
    NODE_ENV: 'test',
    HOST: '127.0.0.1',
    PORT: '3000',
    DB_HOST: '127.0.0.1',
    DB_PORT: '5432',
    DB_NAME: 'hospital_lorenzo',
    DB_USER: 'hospital_backend',
    DB_PASSWORD: 'clave_ficticia_de_pruebas',
    DB_POOL_MAX: '10',
    DB_IDLE_TIMEOUT_MS: '30000',
    DB_CONNECTION_TIMEOUT_MS: '5000',
    APP_TIMEZONE: 'America/Guayaquil',
    CORS_ORIGIN: 'http://localhost:4200',
    JWT_ACCESS_SECRET: 'ab'.repeat(64),
    JWT_ACCESS_TTL_SECONDS: '900',
    AUTH_SESSION_TTL_SECONDS: '28800',
    JWT_ISSUER: 'hospital-lorenzo-backend',
    JWT_AUDIENCE: 'hospital-lorenzo-clientes',
    BCRYPT_ROUNDS: '12'
});

const { default: app } = await import('../../src/app.js');
const { pool } = await import('../../src/database/pool.js');

const { generarAccessToken } = await import('../../src/utils/token.js');

let servidor;
let urlBase;

before(async () => {
    servidor = createServer(app);

    await new Promise((resolve, reject) => {
        servidor.once('error', reject);
        servidor.listen(0, '127.0.0.1', resolve);
    });

    urlBase = `http://127.0.0.1:${servidor.address().port}`;
});

after(async () => {
    try {
        if (servidor?.listening) {
            await new Promise((resolve, reject) => {
                servidor.close(error => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                });
            });
        }
    } finally {
        await pool.end();
    }
});

test('Rechaza consultas de perfil sin token', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`);
    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'AUTENTICACION_REQUERIDA');
});

test('Rechaza tokens incorrectos', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`, {
        headers: {
            Authorization: 'Bearer token-invalido'
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'TOKEN_INVALIDO');
});

test('Rechaza credenciales incompletas', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/login`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            identificador: 'administrador'
        })
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
});

test('Rechaza refresh tokens con formato incorrecto', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            refreshToken: 'token-invalido'
        })
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
});

test('Permite consultar una sesion activa simulada', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [
            {
                id: 1,
                sesion_id: '1',
                nombres: 'Usuario',
                apellidos: 'Prueba',
                nombre_usuario: 'usuario_prueba',
                correo: 'usuario@example.com',
                contrasena_hash: 'hash-ficticio',
                rol: 'Administrador',
                estado: true
            }
        ]
    }));

    const token = generarAccessToken(1, 1, new Date(Date.now() + 3600000));

    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`, {
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.datos.rol, 'Administrador');
    assert.equal(cuerpo.datos.contrasena_hash, undefined);
    assert.equal(cuerpo.datos.token_hash, undefined);
});

test('Rechaza una sesion revocada simulada', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: []
    }));

    const token = generarAccessToken(1, 1, new Date(Date.now() + 3600000));

    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`, {
        headers: {
            Authorization: `Bearer ${token}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'SESION_INVALIDA');
});

test('Las respuestas de autenticacion no se almacenan en cache', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/auth/me`);

    assert.equal(respuesta.headers.get('cache-control'), 'no-store');

    await respuesta.json();
});

test('Limita los intentos excesivos de inicio de sesion', async () => {
    let respuesta;

    for (let intento = 0; intento < 11; intento++) {
        respuesta = await fetch(`${urlBase}/api/v1/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({})
        });

        await respuesta.json();
    }

    assert.equal(respuesta.status, 429);
});

const crearUsuarioSimulado = rol => ({
    id: 1,
    sesion_id: '1',
    nombres: 'Usuario',
    apellidos: 'Prueba',
    nombre_usuario: 'usuario_prueba',
    correo: 'usuario@example.com',
    rol,
    estado: true
});

const generarTokenPrueba = () => {
    return generarAccessToken(1, 1, new Date(Date.now() + 3600000));
};

test('Usuarios requiere autenticacion', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/usuarios`);

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'AUTENTICACION_REQUERIDA');
});

test('Usuarios rechaza roles no autorizados', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Recepción')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/usuarios`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 403);
    assert.equal(cuerpo.codigo, 'ACCESO_DENEGADO');
});

test('Usuarios rechaza identificadores invalidos', async contexto => {
    const consulta = contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Administrador')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/usuarios/-1`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
    assert.equal(consulta.mock.callCount(), 1);
});

test('Usuarios rechaza paginacion invalida', async contexto => {
    const consulta = contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Administrador')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/usuarios?limite=101`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
    assert.equal(consulta.mock.callCount(), 1);
});

test('Usuarios devuelve una lista paginada sin credenciales', async contexto => {
    contexto.mock.method(pool, 'query', async sql => {
        if (sql.includes('FROM public.sesiones')) {
            return {
                rows: [crearUsuarioSimulado('Administrador')]
            };
        }

        if (sql.includes('COUNT(*)')) {
            return {
                rows: [{ total: 1 }]
            };
        }

        if (sql.includes('FROM public.usuarios') && sql.includes('LIMIT')) {
            return {
                rows: [
                    {
                        id: 2,
                        nombres: 'Maria',
                        apellidos: 'Prueba',
                        nombreUsuario: 'recepcion_prueba',
                        correo: 'recepcion@example.com',
                        rol: 'Recepción',
                        estado: true
                    }
                ]
            };
        }

        throw new Error('Consulta no prevista en la prueba');
    });

    const respuesta = await fetch(`${urlBase}/api/v1/usuarios`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);
    assert.equal(cuerpo.datos.usuarios.length, 1);
    assert.equal(cuerpo.datos.paginacion.total, 1);

    assert.equal(cuerpo.datos.usuarios[0].contrasena_hash, undefined);

    assert.equal(cuerpo.datos.usuarios[0].token_hash, undefined);
});

test('Pacientes requiere autenticacion', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/pacientes`);

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);

    assert.equal(cuerpo.codigo, 'AUTENTICACION_REQUERIDA');
});

test('Pacientes rechaza el acceso de facturacion', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Facturación')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/pacientes`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 403);
    assert.equal(cuerpo.codigo, 'ACCESO_DENEGADO');
});

test('Pacientes rechaza identificadores invalidos', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Administrador')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/pacientes/-1`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
});

test('Pacientes rechaza filtros invalidos', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Administrador')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/pacientes?estado=eliminado`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 422);
    assert.equal(cuerpo.codigo, 'DATOS_INVALIDOS');
});

test('Medico no puede registrar pacientes', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Médico')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/pacientes`, {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 403);
    assert.equal(cuerpo.codigo, 'ACCESO_DENEGADO');
});

test('Medico no puede desactivar pacientes', async contexto => {
    contexto.mock.method(pool, 'query', async () => ({
        rows: [crearUsuarioSimulado('Médico')]
    }));

    const respuesta = await fetch(`${urlBase}/api/v1/pacientes/1/estado`, {
        method: 'PATCH',
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            estado: false
        })
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 403);
    assert.equal(cuerpo.codigo, 'ACCESO_DENEGADO');
});

test('Medico recibe pacientes filtrados por su cuenta', async contexto => {
    const parametrosConsultados = [];

    contexto.mock.method(pool, 'query', async (sql, parametros) => {
        if (sql.includes('FROM public.sesiones')) {
            return {
                rows: [crearUsuarioSimulado('Médico')]
            };
        }

        if (sql.includes('FROM public.pacientes')) {
            parametrosConsultados.push(parametros);

            if (sql.includes('COUNT(*)')) {
                return {
                    rows: [{ total: 0 }]
                };
            }

            return {
                rows: []
            };
        }

        throw new Error('Consulta no prevista');
    });

    const respuesta = await fetch(`${urlBase}/api/v1/pacientes`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 200);

    assert.equal(cuerpo.datos.pacientes.length, 0);

    assert.equal(parametrosConsultados.length, 2);

    for (const parametros of parametrosConsultados) {
        assert.equal(parametros[2], 1);
    }
});

test('Paciente inexistente devuelve codigo 404', async contexto => {
    contexto.mock.method(pool, 'query', async sql => {
        if (sql.includes('FROM public.sesiones')) {
            return {
                rows: [crearUsuarioSimulado('Administrador')]
            };
        }

        if (sql.includes('FROM public.pacientes')) {
            return {
                rows: []
            };
        }

        throw new Error('Consulta no prevista');
    });

    const respuesta = await fetch(`${urlBase}/api/v1/pacientes/999999`, {
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`
        }
    });

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 404);

    assert.equal(cuerpo.codigo, 'PACIENTE_NO_ENCONTRADO');
});
