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

const medicoPrueba = {
    id: 50,
    usuarioId: null,
    cedula: '0700000003',
    nombres: 'Carlos Andres',
    apellidos: 'Medico Prueba',
    telefono: '0900000001',
    correo: 'medico@example.com',
    especialidades: ['Cardiologia'],
    especialidadIds: [1],
    estado: true
};

const especialidadPrueba = {
    id: 1,
    nombre: 'Cardiologia',
    estado: true
};

const datosMedicoPrueba = {
    cedula: medicoPrueba.cedula,
    nombres: medicoPrueba.nombres,
    apellidos: medicoPrueba.apellidos,
    telefono: medicoPrueba.telefono,
    correo: medicoPrueba.correo,
    especialidadIds: [1]
};

const solicitudMedica = async (ruta, metodo = 'GET', datos) => {
    const respuesta = await fetch(`${urlBase}/api/v1${ruta}`, {
        method: metodo,
        headers: {
            Authorization: `Bearer ${generarTokenPrueba()}`,
            'Content-Type': 'application/json'
        },
        body: datos === undefined ? undefined : JSON.stringify(datos)
    });

    return {
        estado: respuesta.status,
        cuerpo: await respuesta.json()
    };
};

const simularConsultaMedica = (contexto, rol, resolver) => {
    return contexto.mock.method(pool, 'query', async (sql, parametros) => {
        if (sql.includes('FROM public.sesiones')) {
            return {
                rows: [crearUsuarioSimulado(rol)]
            };
        }

        if (resolver) {
            return resolver(sql, parametros);
        }

        throw new Error('Consulta no prevista');
    });
};

for (const ruta of ['/medicos', '/especialidades']) {
    test(`${ruta} requiere autenticacion`, async () => {
        const respuesta = await fetch(`${urlBase}/api/v1${ruta}`);

        const cuerpo = await respuesta.json();

        assert.equal(respuesta.status, 401);
        assert.equal(cuerpo.codigo, 'AUTENTICACION_REQUERIDA');

        assert.equal(respuesta.headers.get('cache-control'), 'no-store');
    });
}

for (const caso of [
    {
        nombre: 'Facturacion no puede consultar medicos',
        rol: 'Facturación',
        ruta: '/medicos',
        metodo: 'GET'
    },
    {
        nombre: 'Medico no puede consultar el modulo de medicos',
        rol: 'Médico',
        ruta: '/medicos',
        metodo: 'GET'
    },
    {
        nombre: 'Recepcion no puede registrar especialidades',
        rol: 'Recepción',
        ruta: '/especialidades',
        metodo: 'POST',
        datos: { nombre: 'Neurologia' }
    },
    {
        nombre: 'Recepcion no puede vincular usuarios',
        rol: 'Recepción',
        ruta: '/medicos/50/usuario',
        metodo: 'PATCH',
        datos: { usuarioId: 2 }
    }
]) {
    test(caso.nombre, async contexto => {
        simularConsultaMedica(contexto, caso.rol);

        const resultado = await solicitudMedica(caso.ruta, caso.metodo, caso.datos);

        assert.equal(resultado.estado, 403);
        assert.equal(resultado.cuerpo.codigo, 'ACCESO_DENEGADO');
    });
}

for (const caso of [
    {
        nombre: 'Rechaza un identificador de medico invalido',
        ruta: '/medicos/-1',
        metodo: 'GET'
    },
    {
        nombre: 'Rechaza filtros incorrectos de medicos',
        ruta: '/medicos?estado=eliminado',
        metodo: 'GET'
    },
    {
        nombre: 'Rechaza especialidades duplicadas al registrar medico',
        ruta: '/medicos',
        metodo: 'POST',
        datos: {
            ...datosMedicoPrueba,
            especialidadIds: [1, 1]
        }
    },
    {
        nombre: 'Rechaza una especialidad sin nombre',
        ruta: '/especialidades',
        metodo: 'POST',
        datos: { nombre: '' }
    }
]) {
    test(caso.nombre, async contexto => {
        simularConsultaMedica(contexto, 'Administrador');

        const resultado = await solicitudMedica(caso.ruta, caso.metodo, caso.datos);

        assert.equal(resultado.estado, 422);
        assert.equal(resultado.cuerpo.codigo, 'DATOS_INVALIDOS');
    });
}

test('Permite consultar medicos con paginacion', async contexto => {
    simularConsultaMedica(contexto, 'Recepción', (sql, parametros) => {
        if (sql.includes('FROM public.medicos m')) {
            assert.equal(parametros[0], 'Carlos');
            assert.equal(parametros[1], 'activo');

            if (sql.includes('COUNT(*)')) {
                return {
                    rows: [{ total: 1 }]
                };
            }

            assert.equal(parametros[2], 10);
            assert.equal(parametros[3], 0);

            return {
                rows: [medicoPrueba]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/medicos?buscar=Carlos&estado=activo');

    assert.equal(resultado.estado, 200);

    assert.deepEqual(resultado.cuerpo.datos.medicos, [medicoPrueba]);

    assert.equal(resultado.cuerpo.datos.paginacion.total, 1);
});

test('Permite consultar el catalogo de especialidades', async contexto => {
    simularConsultaMedica(contexto, 'Administrador', sql => {
        if (sql.includes('FROM public.especialidades')) {
            return {
                rows: [especialidadPrueba]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/especialidades');

    assert.equal(resultado.estado, 200);

    assert.deepEqual(resultado.cuerpo.datos, [especialidadPrueba]);
});

for (const caso of [
    {
        ruta: '/medicos/999999',
        tabla: 'FROM public.medicos m',
        codigo: 'MEDICO_NO_ENCONTRADO'
    },
    {
        ruta: '/especialidades/999999',
        tabla: 'FROM public.especialidades',
        codigo: 'ESPECIALIDAD_NO_ENCONTRADA'
    }
]) {
    test(`${caso.ruta} devuelve 404`, async contexto => {
        simularConsultaMedica(contexto, 'Administrador', sql => {
            if (sql.includes(caso.tabla)) {
                return { rows: [] };
            }

            throw new Error('Consulta no prevista');
        });

        const resultado = await solicitudMedica(caso.ruta);

        assert.equal(resultado.estado, 404);

        assert.equal(resultado.cuerpo.codigo, caso.codigo);
    });
}

const simularTransaccionMedica = (contexto, resolver) => {
    const consultas = [];

    const cliente = {
        query: async (sql, parametros) => {
            const consulta = sql.trim();

            consultas.push(consulta);

            if (consulta.startsWith('BEGIN')) {
                return {
                    command: 'BEGIN',
                    rows: []
                };
            }

            if (consulta === 'COMMIT' || consulta === 'ROLLBACK') {
                return {
                    command: consulta,
                    rows: []
                };
            }

            if (consulta.includes('pg_advisory_xact_lock')) {
                return { rows: [] };
            }

            if (
                consulta.includes('FROM public.usuarios u') &&
                consulta.includes('FOR UPDATE OF u')
            ) {
                return {
                    rows: [crearUsuarioSimulado('Administrador')]
                };
            }

            if (consulta.includes('FROM public.sesiones')) {
                return {
                    rows: [crearUsuarioSimulado('Administrador')]
                };
            }

            return resolver(consulta, parametros);
        },

        release: contexto.mock.fn()
    };

    contexto.mock.method(pool, 'connect', async () => cliente);

    return {
        consultas,
        cliente
    };
};

test('Registra un medico y confirma su transaccion', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas, cliente } = simularTransaccionMedica(contexto, (sql, parametros) => {
        if (sql.includes('FROM public.especialidades')) {
            return {
                rows: [especialidadPrueba]
            };
        }

        if (sql.includes('INSERT INTO public.medicos (')) {
            return {
                rows: [{ id: 50 }]
            };
        }

        if (
            sql.includes('UPDATE public.medicos_especialidades') ||
            sql.includes('INSERT INTO public.medicos_especialidades')
        ) {
            assert.deepEqual(parametros, [50, [1]]);

            return { rows: [] };
        }

        if (sql.includes('INSERT INTO public.auditoria')) {
            assert.equal(parametros[1], 'CREAR_MEDICO');

            return { rows: [] };
        }

        if (sql.includes('FROM public.medicos m')) {
            return {
                rows: [medicoPrueba]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/medicos', 'POST', datosMedicoPrueba);

    assert.equal(resultado.estado, 201);
    assert.equal(resultado.cuerpo.datos.id, 50);
    assert.ok(consultas.includes('COMMIT'));
    assert.ok(!consultas.includes('ROLLBACK'));
    assert.equal(cliente.release.mock.callCount(), 1);
});

test('Rechaza el registro con especialidades inactivas', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas, cliente } = simularTransaccionMedica(contexto, sql => {
        if (sql.includes('FROM public.especialidades')) {
            return {
                rows: [
                    {
                        ...especialidadPrueba,
                        estado: false
                    }
                ]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/medicos', 'POST', datosMedicoPrueba);

    assert.equal(resultado.estado, 409);

    assert.equal(resultado.cuerpo.codigo, 'ESPECIALIDAD_INACTIVA');

    assert.ok(consultas.includes('ROLLBACK'));
    assert.ok(!consultas.includes('COMMIT'));

    assert.ok(!consultas.some(sql => sql.includes('INSERT INTO public.medicos (')));

    assert.equal(cliente.release.mock.callCount(), 1);
});

test('Impide desactivar un medico con citas pendientes', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas } = simularTransaccionMedica(contexto, sql => {
        if (sql.includes('FROM public.medicos') && sql.includes('FOR UPDATE')) {
            return {
                rows: [medicoPrueba]
            };
        }

        if (sql.includes('FROM public.medicos m')) {
            return {
                rows: [medicoPrueba]
            };
        }

        if (sql.includes('FROM public.citas')) {
            return {
                rows: [{ existe: true }]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/medicos/50/estado', 'PATCH', { estado: false });

    assert.equal(resultado.estado, 409);

    assert.equal(resultado.cuerpo.codigo, 'MEDICO_CON_CITAS_PENDIENTES');

    assert.ok(consultas.includes('ROLLBACK'));

    assert.ok(!consultas.some(sql => sql.includes('UPDATE public.medicos')));
});

test('Impide desactivar especialidades con medicos activos', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas } = simularTransaccionMedica(contexto, sql => {
        if (sql.includes('FROM public.especialidades')) {
            return {
                rows: [especialidadPrueba]
            };
        }

        if (sql.includes('FROM public.citas')) {
            return {
                rows: [{ existe: false }]
            };
        }

        if (sql.includes('FROM public.medicos_especialidades')) {
            return {
                rows: [{ existe: true }]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/especialidades/1/estado', 'PATCH', { estado: false });

    assert.equal(resultado.estado, 409);

    assert.equal(resultado.cuerpo.codigo, 'ESPECIALIDAD_CON_MEDICOS_ACTIVOS');

    assert.ok(consultas.includes('ROLLBACK'));

    assert.ok(!consultas.some(sql => sql.includes('UPDATE public.especialidades')));
});

const horarioPrueba = {
    id: 80,
    medicoId: 50,
    diaSemana: 1,
    horaInicio: '08:00',
    horaFin: '10:00'
};

const datosHorarioPrueba = {
    medicoId: 50,
    diaSemana: 1,
    horaInicio: '08:00',
    horaFin: '10:00'
};

const datosActualizacionHorario = {
    diaSemana: 1,
    horaInicio: '08:00',
    horaFin: '09:00'
};

const simularTransaccionHorario = (contexto, resolver, estadoMedico = true) => {
    return simularTransaccionMedica(contexto, (sql, parametros) => {
        if (sql.includes('FROM public.medicos')) {
            return {
                rows: [
                    {
                        ...medicoPrueba,
                        estado: estadoMedico
                    }
                ]
            };
        }

        return resolver(sql, parametros);
    });
};

test('Horarios requiere autenticacion', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/horarios?medicoId=50`);

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);
    assert.equal(cuerpo.codigo, 'AUTENTICACION_REQUERIDA');
});

for (const rol of ['Médico', 'Facturación']) {
    test(`${rol} no puede gestionar horarios`, async contexto => {
        simularConsultaMedica(contexto, rol);

        const resultado = await solicitudMedica('/horarios?medicoId=50');

        assert.equal(resultado.estado, 403);
        assert.equal(resultado.cuerpo.codigo, 'ACCESO_DENEGADO');
    });
}

for (const caso of [
    {
        nombre: 'Horarios requiere un identificador de medico',
        ruta: '/horarios',
        metodo: 'GET'
    },
    {
        nombre: 'Rechaza un identificador de horario invalido',
        ruta: '/horarios/-1',
        metodo: 'GET'
    },
    {
        nombre: 'Rechaza fechas incorrectas de disponibilidad',
        ruta: '/horarios/disponibilidad?medicoId=50&fecha=2027-02-30',
        metodo: 'GET'
    },
    {
        nombre: 'Rechaza intervalos de horario invertidos',
        ruta: '/horarios',
        metodo: 'POST',
        datos: {
            ...datosHorarioPrueba,
            horaInicio: '12:00',
            horaFin: '08:00'
        }
    },
    {
        nombre: 'Impide cambiar el medico de un horario',
        ruta: '/horarios/80',
        metodo: 'PUT',
        datos: {
            ...datosActualizacionHorario,
            medicoId: 99
        }
    }
]) {
    test(caso.nombre, async contexto => {
        simularConsultaMedica(contexto, 'Administrador');

        const resultado = await solicitudMedica(caso.ruta, caso.metodo, caso.datos);

        assert.equal(resultado.estado, 422);

        assert.equal(resultado.cuerpo.codigo, 'DATOS_INVALIDOS');
    });
}

test('Recepcion puede consultar horarios de un medico', async contexto => {
    simularConsultaMedica(contexto, 'Recepción', (sql, parametros) => {
        if (sql.includes('FROM public.medicos')) {
            return {
                rows: [medicoPrueba]
            };
        }

        if (sql.includes('FROM public.horarios')) {
            assert.deepEqual(parametros, [50]);

            return {
                rows: [horarioPrueba]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/horarios?medicoId=50');

    assert.equal(resultado.estado, 200);

    assert.deepEqual(resultado.cuerpo.datos, [horarioPrueba]);
});

test('Permite consultar un horario por identificador', async contexto => {
    simularConsultaMedica(contexto, 'Administrador', sql => {
        if (sql.includes('FROM public.horarios')) {
            return {
                rows: [horarioPrueba]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/horarios/80');

    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.id, 80);
});

test('Horario inexistente devuelve codigo 404', async contexto => {
    simularConsultaMedica(contexto, 'Administrador', sql => {
        if (sql.includes('FROM public.horarios')) {
            return {
                rows: []
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/horarios/999999');

    assert.equal(resultado.estado, 404);

    assert.equal(resultado.cuerpo.codigo, 'HORARIO_NO_ENCONTRADO');
});

test('Registra un horario y confirma la transaccion', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas, cliente } = simularTransaccionHorario(contexto, sql => {
        if (sql.includes('SELECT EXISTS')) {
            return {
                rows: [{ existe: false }]
            };
        }

        if (sql.includes('INSERT INTO public.horarios')) {
            return {
                rows: [{ id: 80 }]
            };
        }

        if (sql.includes('FROM public.horarios')) {
            return {
                rows: [horarioPrueba]
            };
        }

        if (sql.includes('INSERT INTO public.auditoria')) {
            return {
                rows: []
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/horarios', 'POST', datosHorarioPrueba);

    assert.equal(resultado.estado, 201);
    assert.equal(resultado.cuerpo.datos.id, 80);

    assert.ok(consultas.includes('COMMIT'));

    assert.ok(consultas.some(sql => sql.includes('INSERT INTO public.auditoria')));

    assert.equal(cliente.release.mock.callCount(), 1);
});

test('Rechaza horarios superpuestos', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas } = simularTransaccionHorario(contexto, sql => {
        if (sql.includes('SELECT EXISTS')) {
            return {
                rows: [{ existe: true }]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/horarios', 'POST', datosHorarioPrueba);

    assert.equal(resultado.estado, 409);

    assert.equal(resultado.cuerpo.codigo, 'HORARIO_SUPERPUESTO');

    assert.ok(consultas.includes('ROLLBACK'));
    assert.ok(!consultas.includes('COMMIT'));
});

test('Rechaza horarios de medicos inactivos', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas } = simularTransaccionHorario(
        contexto,
        () => {
            throw new Error('Consulta no prevista');
        },
        false
    );

    const resultado = await solicitudMedica('/horarios', 'POST', datosHorarioPrueba);

    assert.equal(resultado.estado, 409);

    assert.equal(resultado.cuerpo.codigo, 'MEDICO_INACTIVO');

    assert.ok(consultas.includes('ROLLBACK'));
});

for (const tieneCitas of [false, true]) {
    test(
        tieneCitas
            ? 'Revierte una actualizacion que afecta citas pendientes'
            : 'Actualiza un horario sin afectar citas pendientes',
        async contexto => {
            simularConsultaMedica(contexto, 'Administrador');

            let horarioActual = horarioPrueba;

            const { consultas } = simularTransaccionHorario(contexto, sql => {
                if (sql.includes('FROM public.citas c')) {
                    return {
                        rows: [{ existe: tieneCitas }]
                    };
                }

                if (sql.includes('SELECT EXISTS')) {
                    return {
                        rows: [{ existe: false }]
                    };
                }

                if (sql.includes('UPDATE public.horarios')) {
                    horarioActual = {
                        ...horarioPrueba,
                        ...datosActualizacionHorario
                    };

                    return { rows: [] };
                }

                if (sql.includes('FROM public.horarios')) {
                    return {
                        rows: [horarioActual]
                    };
                }

                if (sql.includes('INSERT INTO public.auditoria')) {
                    return { rows: [] };
                }

                throw new Error('Consulta no prevista');
            });

            const resultado = await solicitudMedica(
                '/horarios/80',
                'PUT',
                datosActualizacionHorario
            );

            if (tieneCitas) {
                assert.equal(resultado.estado, 409);

                assert.equal(resultado.cuerpo.codigo, 'HORARIO_CON_CITAS_PENDIENTES');

                assert.ok(consultas.includes('ROLLBACK'));
                assert.ok(!consultas.includes('COMMIT'));
            } else {
                assert.equal(resultado.estado, 200);

                assert.equal(resultado.cuerpo.datos.horaFin, '09:00');

                assert.ok(consultas.includes('COMMIT'));
            }
        }
    );
}

for (const tieneCitas of [false, true]) {
    test(
        tieneCitas
            ? 'Revierte la eliminacion de un horario con citas pendientes'
            : 'Elimina un horario sin citas pendientes',
        async contexto => {
            simularConsultaMedica(contexto, 'Administrador');

            const { consultas } = simularTransaccionHorario(contexto, sql => {
                if (sql.includes('FROM public.citas c')) {
                    return {
                        rows: [{ existe: tieneCitas }]
                    };
                }

                if (sql.includes('DELETE FROM public.horarios')) {
                    return {
                        rowCount: 1,
                        rows: [{ id: 80 }]
                    };
                }

                if (sql.includes('FROM public.horarios')) {
                    return {
                        rows: [horarioPrueba]
                    };
                }

                if (sql.includes('INSERT INTO public.auditoria')) {
                    return {
                        rows: []
                    };
                }

                throw new Error('Consulta no prevista');
            });

            const resultado = await solicitudMedica('/horarios/80', 'DELETE');

            if (tieneCitas) {
                assert.equal(resultado.estado, 409);

                assert.equal(resultado.cuerpo.codigo, 'HORARIO_CON_CITAS_PENDIENTES');

                assert.ok(consultas.includes('ROLLBACK'));
                assert.ok(!consultas.includes('COMMIT'));
            } else {
                assert.equal(resultado.estado, 200);

                assert.equal(resultado.cuerpo.datos.eliminado, true);

                assert.ok(consultas.includes('COMMIT'));
            }
        }
    );
}

test('Calcula disponibilidad descontando citas ocupadas', async contexto => {
    simularConsultaMedica(contexto, 'Recepción');

    simularTransaccionHorario(contexto, sql => {
        if (sql.includes('clock_timestamp()')) {
            return {
                rows: [
                    {
                        fecha: '2027-01-03',
                        hora: '10:00'
                    }
                ]
            };
        }

        if (sql.includes('FROM public.horarios')) {
            return {
                rows: [horarioPrueba]
            };
        }

        if (sql.includes('FROM public.citas')) {
            return {
                rows: [
                    {
                        horaInicio: '08:30',
                        horaFin: '09:00'
                    }
                ]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica(
        '/horarios/disponibilidad?medicoId=50&fecha=2027-01-04'
    );

    assert.equal(resultado.estado, 200);

    assert.equal(resultado.cuerpo.datos.duracionCita, 30);

    assert.equal(resultado.cuerpo.datos.horariosDisponibles.length, 3);

    assert.ok(
        !resultado.cuerpo.datos.horariosDisponibles.some(horario => horario.horaInicio === '08:30')
    );
});

test('Rechaza consultas de disponibilidad en fechas pasadas', async contexto => {
    simularConsultaMedica(contexto, 'Administrador');

    const { consultas } = simularTransaccionHorario(contexto, sql => {
        if (sql.includes('clock_timestamp()')) {
            return {
                rows: [
                    {
                        fecha: '2027-01-05',
                        hora: '10:00'
                    }
                ]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica(
        '/horarios/disponibilidad?medicoId=50&fecha=2027-01-04'
    );

    assert.equal(resultado.estado, 422);
    assert.equal(resultado.cuerpo.codigo, 'FECHA_PASADA');
    assert.ok(consultas.includes('ROLLBACK'));
});
