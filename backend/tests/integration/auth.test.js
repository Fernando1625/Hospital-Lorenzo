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

const simularTransaccionMedica = (contexto, resolver, rol = 'Administrador') => {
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
                    rows: [crearUsuarioSimulado(rol)]
                };
            }

            if (consulta.includes('FROM public.sesiones')) {
                return {
                    rows: [crearUsuarioSimulado(rol)]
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

const datosCitaPrueba = {
    pacienteId: 60,
    medicoId: 50,
    especialidadId: 1,
    fecha: '2027-01-04',
    horaInicio: '08:00',
    horaFin: '08:30',
    motivo: 'Consulta de control'
};

const citaPrueba = {
    id: 90,
    ...datosCitaPrueba,
    especialidad: 'Cardiologia',
    estado: 'Programada'
};

const simularTransaccionCita = (contexto, opciones = {}) => {
    const {
        rol = 'Administrador',
        estadoMedico = true,
        estadoPaciente = true,
        usuarioMedicoId = null,
        estadoCita = 'Programada',
        especialidadActiva = true,
        dentroHorario = true,
        conflictoMedico = false,
        conflictoPaciente = false,
        tiempoLocal = {
            fecha: '2027-01-03',
            hora: '10:00'
        },
        excluirId = null
    } = opciones;

    let citaActual = {
        ...citaPrueba,
        estado: estadoCita
    };

    simularConsultaMedica(contexto, rol);

    return simularTransaccionMedica(
        contexto,
        (sql, parametros) => {
            if (
                sql.includes('FROM public.medicos_especialidades') &&
                !/\bFROM\s+public\.medicos\b/i.test(sql)
            ) {
                return {
                    rows: [{ existe: especialidadActiva }]
                };
            }

            if (/\bFROM\s+public\.medicos\b/i.test(sql)) {
                return {
                    rows: [
                        {
                            ...medicoPrueba,
                            usuarioId: usuarioMedicoId,
                            estado: estadoMedico
                        }
                    ]
                };
            }

            if (sql.includes('FROM public.pacientes')) {
                return {
                    rows: [
                        {
                            id: 60,
                            estado: estadoPaciente
                        }
                    ]
                };
            }

            if (sql.includes('clock_timestamp()')) {
                return {
                    rows: [tiempoLocal]
                };
            }

            if (sql.includes('SELECT EXISTS') && sql.includes('FROM public.horarios')) {
                return {
                    rows: [{ existe: dentroHorario }]
                };
            }

            if (sql.includes('BOOL_OR')) {
                assert.equal(parametros[5], excluirId);

                return {
                    rows: [
                        {
                            conflictoMedico,
                            conflictoPaciente
                        }
                    ]
                };
            }

            if (sql.includes('INSERT INTO public.citas')) {
                citaActual = {
                    ...citaPrueba,
                    estado: 'Programada'
                };

                return {
                    rows: [{ id: 90 }]
                };
            }

            if (sql.includes('UPDATE public.citas')) {
                if (parametros.length === 2) {
                    citaActual = {
                        ...citaActual,
                        estado: parametros[1]
                    };
                } else {
                    citaActual = {
                        ...citaActual,
                        pacienteId: parametros[1],
                        medicoId: parametros[2],
                        especialidadId: parametros[3],
                        fecha: parametros[4],
                        horaInicio: parametros[5],
                        horaFin: parametros[6],
                        motivo: parametros[7],
                        estado: 'Programada'
                    };
                }

                return { rows: [] };
            }

            if (sql.includes('FROM public.citas c')) {
                return {
                    rows: [citaActual]
                };
            }

            if (sql.includes('FROM public.horarios')) {
                return {
                    rows: [horarioPrueba]
                };
            }

            if (sql.includes('FROM public.citas')) {
                assert.equal(parametros[3], excluirId);

                return {
                    rows: [
                        {
                            horaInicio: '08:30',
                            horaFin: '09:00'
                        }
                    ]
                };
            }

            if (sql.includes('INSERT INTO public.auditoria')) {
                return { rows: [] };
            }

            throw new Error('Consulta no prevista');
        },
        rol
    );
};

test('Citas requiere autenticacion', async () => {
    const respuesta = await fetch(`${urlBase}/api/v1/citas`);

    const cuerpo = await respuesta.json();

    assert.equal(respuesta.status, 401);

    assert.equal(cuerpo.codigo, 'AUTENTICACION_REQUERIDA');
});

for (const caso of [
    {
        nombre: 'Facturacion no puede consultar citas',
        rol: 'Facturación',
        ruta: '/citas',
        metodo: 'GET'
    },
    {
        nombre: 'Medico no puede registrar citas',
        rol: 'Médico',
        ruta: '/citas',
        metodo: 'POST',
        datos: datosCitaPrueba
    },
    {
        nombre: 'Medico no puede consultar disponibilidad administrativa',
        rol: 'Médico',
        ruta: '/citas/disponibilidad',
        metodo: 'GET'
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
        nombre: 'Rechaza identificadores invalidos de citas',
        ruta: '/citas/-1',
        metodo: 'GET'
    },
    {
        nombre: 'Rechaza citas con duracion incorrecta',
        ruta: '/citas',
        metodo: 'POST',
        datos: {
            ...datosCitaPrueba,
            horaFin: '09:00'
        }
    },
    {
        nombre: 'Impide finalizar una cita mediante cambio directo de estado',
        ruta: '/citas/90/estado',
        metodo: 'PATCH',
        datos: {
            estado: 'Atendida'
        }
    },
    {
        nombre: 'Disponibilidad requiere un paciente',
        ruta: '/citas/disponibilidad?medicoId=50&fecha=2027-01-04',
        metodo: 'GET'
    },
    {
        nombre: 'Rechaza filtros de citas incorrectos',
        ruta: '/citas?estado=Eliminada',
        metodo: 'GET'
    }
]) {
    test(caso.nombre, async contexto => {
        simularConsultaMedica(contexto, 'Administrador');

        const resultado = await solicitudMedica(caso.ruta, caso.metodo, caso.datos);

        assert.equal(resultado.estado, 422);

        assert.equal(resultado.cuerpo.codigo, 'DATOS_INVALIDOS');
    });
}

test('Medico consulta exclusivamente citas de su cuenta', async contexto => {
    simularConsultaMedica(contexto, 'Médico', (sql, parametros) => {
        if (sql.includes('FROM public.citas c')) {
            assert.equal(parametros[5], 1);

            if (sql.includes('COUNT(*)')) {
                return {
                    rows: [{ total: 1 }]
                };
            }

            return {
                rows: [citaPrueba]
            };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/citas');

    assert.equal(resultado.estado, 200);

    assert.equal(resultado.cuerpo.datos.citas.length, 1);

    assert.equal(resultado.cuerpo.datos.paginacion.total, 1);
});

test('Medico no puede consultar una cita ajena', async contexto => {
    simularConsultaMedica(contexto, 'Médico', (sql, parametros) => {
        if (sql.includes('FROM public.citas c')) {
            assert.deepEqual(parametros, [90, 1]);

            return { rows: [] };
        }

        throw new Error('Consulta no prevista');
    });

    const resultado = await solicitudMedica('/citas/90');

    assert.equal(resultado.estado, 404);

    assert.equal(resultado.cuerpo.codigo, 'CITA_NO_ENCONTRADA');
});

test('Registra una cita programada dentro de una transaccion', async contexto => {
    const { consultas, cliente } = simularTransaccionCita(contexto);

    const resultado = await solicitudMedica('/citas', 'POST', datosCitaPrueba);

    assert.equal(resultado.estado, 201);

    assert.equal(resultado.cuerpo.datos.estado, 'Programada');

    assert.ok(consultas.includes('COMMIT'));

    assert.ok(consultas.some(sql => sql.includes('INSERT INTO public.auditoria')));

    assert.equal(cliente.release.mock.callCount(), 1);
});

for (const caso of [
    {
        nombre: 'Rechaza citas con medicos inactivos',
        opciones: {
            estadoMedico: false
        },
        estado: 409,
        codigo: 'MEDICO_INACTIVO'
    },
    {
        nombre: 'Rechaza citas con pacientes inactivos',
        opciones: {
            estadoPaciente: false
        },
        estado: 409,
        codigo: 'PACIENTE_INACTIVO'
    },
    {
        nombre: 'Rechaza especialidades no disponibles',
        opciones: {
            especialidadActiva: false
        },
        estado: 409,
        codigo: 'ESPECIALIDAD_NO_DISPONIBLE'
    },
    {
        nombre: 'Rechaza citas en horarios pasados',
        opciones: {
            tiempoLocal: {
                fecha: '2027-01-05',
                hora: '10:00'
            }
        },
        estado: 422,
        codigo: 'FECHA_HORA_PASADA'
    },
    {
        nombre: 'Rechaza citas fuera de la jornada medica',
        opciones: {
            dentroHorario: false
        },
        estado: 409,
        codigo: 'FUERA_HORARIO_MEDICO'
    },
    {
        nombre: 'Impide dos citas simultaneas del medico',
        opciones: {
            conflictoMedico: true
        },
        estado: 409,
        codigo: 'CONFLICTO_CITA_MEDICO'
    },
    {
        nombre: 'Impide dos citas simultaneas del paciente',
        opciones: {
            conflictoPaciente: true
        },
        estado: 409,
        codigo: 'CONFLICTO_CITA_PACIENTE'
    }
]) {
    test(caso.nombre, async contexto => {
        const { consultas } = simularTransaccionCita(contexto, caso.opciones);

        const resultado = await solicitudMedica('/citas', 'POST', datosCitaPrueba);

        assert.equal(resultado.estado, caso.estado);

        assert.equal(resultado.cuerpo.codigo, caso.codigo);

        assert.ok(consultas.includes('ROLLBACK'));
        assert.ok(!consultas.includes('COMMIT'));

        assert.ok(!consultas.some(sql => sql.includes('INSERT INTO public.citas')));
    });
}

const datosReprogramacionPrueba = {
    ...datosCitaPrueba,
    horaInicio: '09:00',
    horaFin: '09:30'
};

test('Reprograma una cita confirmada sin generar duplicados', async contexto => {
    const { consultas } = simularTransaccionCita(contexto, {
        estadoCita: 'Confirmada',
        excluirId: 90
    });

    const resultado = await solicitudMedica('/citas/90', 'PUT', datosReprogramacionPrueba);

    assert.equal(resultado.estado, 200);

    assert.equal(resultado.cuerpo.datos.estado, 'Programada');

    assert.equal(resultado.cuerpo.datos.horaInicio, '09:00');

    assert.ok(consultas.includes('COMMIT'));
});

test('Revierte una reprogramacion con conflictos', async contexto => {
    const { consultas } = simularTransaccionCita(contexto, {
        conflictoMedico: true,
        excluirId: 90
    });

    const resultado = await solicitudMedica('/citas/90', 'PUT', datosReprogramacionPrueba);

    assert.equal(resultado.estado, 409);

    assert.equal(resultado.cuerpo.codigo, 'CONFLICTO_CITA_MEDICO');

    assert.ok(consultas.includes('ROLLBACK'));
});

test('Impide reprogramar citas canceladas', async contexto => {
    const { consultas } = simularTransaccionCita(contexto, {
        estadoCita: 'Cancelada'
    });

    const resultado = await solicitudMedica('/citas/90', 'PUT', datosReprogramacionPrueba);

    assert.equal(resultado.estado, 409);

    assert.equal(resultado.cuerpo.codigo, 'CITA_NO_REPROGRAMABLE');

    assert.ok(consultas.includes('ROLLBACK'));
});

for (const caso of [
    {
        nombre: 'Confirma una cita programada',
        opciones: {},
        nuevoEstado: 'Confirmada',
        estado: 200
    },
    {
        nombre: 'Cancela una cita confirmada',
        opciones: {
            estadoCita: 'Confirmada'
        },
        nuevoEstado: 'Cancelada',
        estado: 200
    },
    {
        nombre: 'Rechaza transiciones incorrectas',
        opciones: {
            estadoCita: 'Cancelada'
        },
        nuevoEstado: 'Confirmada',
        estado: 409,
        codigo: 'TRANSICION_CITA_INVALIDA'
    },
    {
        nombre: 'Impide iniciar la atencion anticipadamente',
        opciones: {
            estadoCita: 'Confirmada'
        },
        nuevoEstado: 'En atención',
        estado: 409,
        codigo: 'MOMENTO_CITA_INVALIDO'
    },
    {
        nombre: 'Impide registrar inasistencia antes de finalizar la cita',
        opciones: {},
        nuevoEstado: 'No asistió',
        estado: 409,
        codigo: 'MOMENTO_CITA_INVALIDO'
    },
    {
        nombre: 'Medico no puede iniciar una cita ajena',
        opciones: {
            rol: 'Médico',
            estadoCita: 'Confirmada',
            usuarioMedicoId: 2
        },
        nuevoEstado: 'En atención',
        estado: 404,
        codigo: 'CITA_NO_ENCONTRADA'
    },
    {
        nombre: 'Medico puede iniciar su propia cita',
        opciones: {
            rol: 'Médico',
            estadoCita: 'Confirmada',
            usuarioMedicoId: 1,
            tiempoLocal: {
                fecha: '2027-01-04',
                hora: '08:00'
            }
        },
        nuevoEstado: 'En atención',
        estado: 200
    },
    {
        nombre: 'Recepcion no puede iniciar una atencion',
        opciones: {
            rol: 'Recepción',
            estadoCita: 'Confirmada'
        },
        nuevoEstado: 'En atención',
        estado: 403,
        codigo: 'ACCESO_DENEGADO'
    },
    {
        nombre: 'Permite registrar inasistencia al finalizar el horario',
        opciones: {
            tiempoLocal: {
                fecha: '2027-01-04',
                hora: '08:30'
            }
        },
        nuevoEstado: 'No asistió',
        estado: 200
    }
]) {
    test(caso.nombre, async contexto => {
        const { consultas } = simularTransaccionCita(contexto, caso.opciones);

        const resultado = await solicitudMedica('/citas/90/estado', 'PATCH', {
            estado: caso.nuevoEstado
        });

        assert.equal(resultado.estado, caso.estado);

        if (caso.estado === 200) {
            assert.equal(resultado.cuerpo.datos.estado, caso.nuevoEstado);

            assert.ok(consultas.includes('COMMIT'));
        } else {
            assert.equal(resultado.cuerpo.codigo, caso.codigo);

            assert.ok(consultas.includes('ROLLBACK'));

            assert.ok(!consultas.includes('COMMIT'));
        }
    });
}

test('Calcula disponibilidad conjunta para medico y paciente', async contexto => {
    simularTransaccionCita(contexto, {
        excluirId: 90
    });

    const resultado = await solicitudMedica(
        '/citas/disponibilidad?medicoId=50&pacienteId=60&fecha=2027-01-04&citaId=90'
    );

    assert.equal(resultado.estado, 200);

    assert.equal(resultado.cuerpo.datos.horariosDisponibles.length, 3);

    assert.ok(
        !resultado.cuerpo.datos.horariosDisponibles.some(horario => horario.horaInicio === '08:30')
    );
});

test('Impide consultar disponibilidad de citas pasadas', async contexto => {
    const { consultas } = simularTransaccionCita(contexto, {
        tiempoLocal: {
            fecha: '2027-01-05',
            hora: '10:00'
        }
    });

    const resultado = await solicitudMedica(
        '/citas/disponibilidad?medicoId=50&pacienteId=60&fecha=2027-01-04'
    );

    assert.equal(resultado.estado, 422);

    assert.equal(resultado.cuerpo.codigo, 'FECHA_PASADA');

    assert.ok(consultas.includes('ROLLBACK'));
});
