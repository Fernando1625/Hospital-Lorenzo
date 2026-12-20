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
    BCRYPT_ROUNDS: '12',
    SRI_HABILITADO: 'false',
    SMTP_HABILITADO: 'false',
    WORKER_HABILITADO: 'false'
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

    urlBase = `http://127.0.0.1:${servidor.address().port}/api/v1`;
});

after(async () => {
    try {
        if (servidor?.listening) {
            await new Promise((resolve, reject) => {
                servidor.close(error => (error ? reject(error) : resolve()));
            });
        }
    } finally {
        await pool.end();
    }
});

const solicitud = async (ruta, metodo = 'GET', datos, conToken = true) => {
    const headers = {};

    if (conToken) {
        const token = generarAccessToken(1, 1, new Date(Date.now() + 3600000));

        headers.Authorization = `Bearer ${token}`;
    }

    if (datos !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    const respuesta = await fetch(`${urlBase}${ruta}`, {
        method: metodo,
        headers,
        body: datos === undefined ? undefined : JSON.stringify(datos)
    });

    return {
        estado: respuesta.status,
        headers: respuesta.headers,
        cuerpo: await respuesta.json()
    };
};

const comprobantePrueba = {
    id: 10,
    ambiente: 1,
    estadoTributario: 'GENERADO',
    xmlGenerado: true,
    xmlFirmado: false,
    xmlAutorizado: false,
    rideDisponible: false
};

const tareaPrueba = {
    id: '7',
    tipo: 'FIRMAR_COMPROBANTE',
    estado: 'FALLIDA',
    intentos: 5,
    maxIntentos: 5
};

const eventosPrueba = [
    { id: '15', accion: 'LOGIN', resultado: 'EXITOSO' },
    { id: '14', accion: 'LOGIN', resultado: 'EXITOSO' },
    { id: '13', accion: 'LOGIN', resultado: 'EXITOSO' }
];

const simular = (contexto, opciones = {}) => {
    const {
        rol = 'Administrador',
        sesionActiva = true,
        comprobante = comprobantePrueba,
        tarea = tareaPrueba,
        correo = null,
        eventos = eventosPrueba
    } = opciones;

    const usuario = {
        id: 1,
        sesion_id: '1',
        nombres: 'Usuario',
        apellidos: 'Prueba',
        nombre_usuario: 'prueba',
        correo: 'usuario@example.com',
        rol,
        estado: true
    };

    const consultas = [];

    const fila = valor => ({
        rows: valor ? [valor] : []
    });

    contexto.mock.method(pool, 'query', async sql => {
        assert.match(sql, /FROM public\.sesiones s/);

        return fila(usuario);
    });

    contexto.mock.method(pool, 'connect', async () => ({
        query: async (sql, parametros = []) => {
            const consulta = sql.replace(/\s+/g, ' ').trim();

            consultas.push({ sql: consulta, parametros });

            if (consulta.startsWith('BEGIN')) {
                return { command: 'BEGIN' };
            }

            if (consulta === 'COMMIT') {
                return { command: 'COMMIT' };
            }

            if (consulta === 'ROLLBACK') {
                return { command: 'ROLLBACK' };
            }

            if (consulta.startsWith('SET TRANSACTION')) {
                return { command: 'SET' };
            }

            if (consulta.includes('FROM public.usuarios u')) {
                return fila(usuario);
            }

            if (consulta.includes('FROM public.sesiones s')) {
                return fila(sesionActiva ? usuario : null);
            }

            if (consulta.includes('CURRENT_TIMESTAMP AS "generadoEn"')) {
                return fila({
                    generadoEn: '2027-01-04T13:00:00.000Z',
                    fechaActual: '2027-01-04'
                });
            }

            if (consulta.includes('FROM public.pacientes p')) {
                return fila({
                    total: 2,
                    activos: 2,
                    inactivos: 0
                });
            }

            if (consulta.includes('FROM public.citas c')) {
                return fila({
                    total: 1,
                    programadas: 1,
                    hoy: 1
                });
            }

            if (consulta.includes('FROM public.atenciones a')) {
                return fila({
                    total: 1,
                    hoy: 1
                });
            }

            if (
                consulta.startsWith('SELECT COUNT(*)') &&
                consulta.includes('FROM public.medicos;')
            ) {
                return fila({
                    total: 1,
                    activos: 1,
                    inactivos: 0
                });
            }

            if (consulta.startsWith('WITH facturas_control')) {
                return fila({
                    total: 1,
                    pagadas: 1,
                    montoPagado: '58.65'
                });
            }

            if (consulta.includes('GROUP BY c.ambiente')) {
                return {
                    rows: [
                        {
                            ambiente: 1,
                            tipoComprobante: '01',
                            estadoTributario: 'AUTORIZADO',
                            total: 1
                        }
                    ]
                };
            }

            if (consulta.includes('FROM public.auditoria a')) {
                return { rows: eventos };
            }

            if (consulta.startsWith('INSERT INTO public.auditoria')) {
                return { rows: [] };
            }

            if (consulta.startsWith('UPDATE public.tareas_pendientes')) {
                return fila({
                    ...tarea,
                    estado: 'PENDIENTE',
                    maxIntentos: tarea.intentos + parametros[1]
                });
            }

            if (consulta.startsWith('UPDATE public.envios_correo')) {
                return fila({ id: correo.id });
            }

            if (consulta.startsWith('INSERT INTO public.eventos_comprobantes')) {
                return { rows: [] };
            }

            if (consulta.includes('FROM public.tareas_pendientes')) {
                return consulta.includes('FOR UPDATE')
                    ? fila(tarea)
                    : { rows: tarea ? [tarea] : [] };
            }

            if (consulta.includes('FROM public.eventos_comprobantes')) {
                return { rows: [] };
            }

            if (consulta.includes('FROM public.envios_correo')) {
                return fila(correo);
            }

            if (consulta.includes('FROM public.comprobantes_electronicos c')) {
                return fila(
                    comprobante
                        ? {
                              id: comprobante.id,
                              ambiente: comprobante.ambiente,
                              estadoTributario: comprobante.estadoTributario,
                              xmlDisponible: comprobante.xmlAutorizado,
                              rideDisponible: comprobante.rideDisponible
                          }
                        : null
                );
            }

            if (consulta.includes('FROM public.comprobantes_electronicos')) {
                return fila(comprobante);
            }

            throw new Error(`Consulta simulada no reconocida: ${consulta}`);
        },

        release: () => {}
    }));

    return consultas;
};

const ejecuto = (consultas, prefijo) => consultas.some(item => item.sql.startsWith(prefijo));

const reintentar = tipo =>
    solicitud('/comprobantes/10/reintentar', 'POST', {
        tipo,
        motivo: 'Reintento controlado para pruebas'
    });

test('Genera identificadores HTTP unicos y evita cache', async () => {
    const primera = await solicitud('/health', 'GET', undefined, false);

    const segunda = await solicitud('/health', 'GET', undefined, false);

    const id = primera.headers.get('x-request-id');

    assert.match(id, /^[a-f0-9-]{36}$/);
    assert.notEqual(id, segunda.headers.get('x-request-id'));
    assert.equal(primera.headers.get('cache-control'), 'no-store');
});

for (const ruta of ['/dashboard/resumen', '/auditoria', '/comprobantes/10/estado']) {
    test(`${ruta} requiere autenticacion`, async () => {
        const resultado = await solicitud(ruta, 'GET', undefined, false);

        assert.equal(resultado.estado, 401);
    });
}

const camposDashboard = {
    Administrador: ['pacientes', 'citas', 'medicos', 'atenciones', 'facturacion', 'comprobantes'],

    Médico: ['pacientes', 'citas', 'atenciones'],

    Recepción: ['pacientes', 'citas', 'medicos'],

    Facturación: ['facturacion', 'comprobantes']
};

for (const [rol, campos] of Object.entries(camposDashboard)) {
    test(`Dashboard limita correctamente los datos de ${rol}`, async contexto => {
        const consultas = simular(contexto, { rol });

        const resultado = await solicitud('/dashboard/resumen');

        assert.equal(resultado.estado, 200);

        const datos = resultado.cuerpo.datos;

        assert.equal(datos.rol, rol);
        assert.equal(datos.zonaHoraria, 'America/Guayaquil');

        const claves = Object.keys(datos).filter(
            clave => !['rol', 'zonaHoraria', 'generadoEn', 'fechaActual'].includes(clave)
        );

        assert.deepEqual(claves.sort(), [...campos].sort());

        if (rol === 'Médico') {
            for (const tabla of ['public.pacientes p', 'public.citas c', 'public.atenciones a']) {
                const consulta = consultas.find(item => item.sql.includes(`FROM ${tabla}`));

                assert.deepEqual(consulta?.parametros, [1]);
            }
        }

        assert.match(consultas[1].sql, /REPEATABLE READ, READ ONLY/);

        assert.equal(ejecuto(consultas, 'COMMIT'), true);
    });
}

test('Dashboard rechaza una sesion revocada durante la operacion', async contexto => {
    const consultas = simular(contexto, {
        sesionActiva: false
    });

    const resultado = await solicitud('/dashboard/resumen');

    assert.equal(resultado.estado, 401);
    assert.equal(ejecuto(consultas, 'ROLLBACK'), true);
});

for (const rol of ['Médico', 'Recepción', 'Facturación']) {
    test(`Auditoria rechaza el rol ${rol}`, async contexto => {
        const consultas = simular(contexto, { rol });

        const resultado = await solicitud('/auditoria');

        assert.equal(resultado.estado, 403);
        assert.equal(ejecuto(consultas, 'BEGIN'), false);
    });
}

test('Auditoria rechaza filtros y cursores invalidos', async contexto => {
    const consultas = simular(contexto);

    for (const filtro of [
        'limite=101',
        'cursor=9223372036854775808',
        'fechaDesde=2027-02-01&fechaHasta=2027-01-01'
    ]) {
        const resultado = await solicitud(`/auditoria?${filtro}`);

        assert.equal(resultado.estado, 422);
    }

    assert.equal(ejecuto(consultas, 'BEGIN'), false);
});

test('Auditoria pagina por cursor y registra la consulta', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/auditoria?limite=2&cursor=16&accion=LOGIN');

    assert.equal(resultado.estado, 200);

    assert.deepEqual(
        resultado.cuerpo.datos.eventos.map(item => item.id),
        ['15', '14']
    );

    assert.deepEqual(resultado.cuerpo.datos.paginacion, {
        limite: 2,
        hayMas: true,
        siguienteCursor: '14'
    });

    const consulta = consultas.find(item => item.sql.includes('FROM public.auditoria a'));

    assert.deepEqual(consulta.parametros, [null, 'LOGIN', null, null, null, null, '16', 3]);

    assert.equal(ejecuto(consultas, 'INSERT INTO public.auditoria'), true);

    assert.equal(ejecuto(consultas, 'COMMIT'), true);
});

test('Auditoria devuelve cursor nulo en la ultima pagina', async contexto => {
    simular(contexto, {
        eventos: [eventosPrueba[0]]
    });

    const resultado = await solicitud('/auditoria?limite=2');

    assert.equal(resultado.estado, 200);

    assert.deepEqual(resultado.cuerpo.datos.paginacion, {
        limite: 2,
        hayMas: false,
        siguienteCursor: null
    });
});

test('Facturacion puede consultar el estado pero no reintentar', async contexto => {
    simular(contexto, {
        rol: 'Facturación'
    });

    const estado = await solicitud('/comprobantes/10/estado');

    const intento = await reintentar('FIRMAR_COMPROBANTE');

    assert.equal(estado.estado, 200);
    assert.equal(intento.estado, 403);
    assert.equal(estado.cuerpo.datos.comprobante.id, 10);
    assert.equal(estado.cuerpo.datos.comprobante.xmlFirmado, undefined);
});

test('Comprobante inexistente devuelve 404', async contexto => {
    simular(contexto, {
        comprobante: null
    });

    const resultado = await solicitud('/comprobantes/10/estado');

    assert.equal(resultado.estado, 404);
});

test('Reintento invalido no inicia una transaccion', async contexto => {
    const consultas = simular(contexto);

    const resultado = await reintentar('TIPO_INVALIDO');

    assert.equal(resultado.estado, 422);
    assert.equal(ejecuto(consultas, 'BEGIN'), false);
});

for (const [tipo, datos, presupuesto] of [
    ['FIRMAR_COMPROBANTE', {}, 5],
    [
        'ENVIAR_SRI',
        {
            estadoTributario: 'FIRMADO',
            xmlFirmado: true
        },
        5
    ],
    [
        'CONSULTAR_AUTORIZACION',
        {
            estadoTributario: 'EN_PROCESAMIENTO',
            xmlFirmado: true
        },
        100
    ],
    [
        'GENERAR_RIDE',
        {
            estadoTributario: 'AUTORIZADO',
            xmlAutorizado: true
        },
        5
    ]
]) {
    test(`Permite reactivar ${tipo} sin crear una tarea nueva`, async contexto => {
        const consultas = simular(contexto, {
            tarea: {
                ...tareaPrueba,
                tipo
            },
            comprobante: {
                ...comprobantePrueba,
                ...datos
            }
        });

        const resultado = await reintentar(tipo);

        assert.equal(resultado.estado, 202);
        assert.equal(resultado.cuerpo.datos.tarea.id, '7');
        assert.equal(resultado.cuerpo.datos.tarea.intentos, 5);
        assert.equal(resultado.cuerpo.datos.tarea.maxIntentos, 5 + presupuesto);

        const cambio = consultas.find(item =>
            item.sql.startsWith('UPDATE public.tareas_pendientes')
        );

        assert.deepEqual(cambio.parametros, ['7', presupuesto]);

        assert.equal(ejecuto(consultas, 'INSERT INTO public.auditoria'), true);

        assert.equal(ejecuto(consultas, 'INSERT INTO public.eventos_comprobantes'), true);

        assert.equal(ejecuto(consultas, 'COMMIT'), true);
    });
}

for (const [nombre, tipo, opciones, codigo] of [
    [
        'tarea activa',
        'FIRMAR_COMPROBANTE',
        {
            tarea: {
                ...tareaPrueba,
                estado: 'PROCESANDO'
            }
        },
        'TAREA_NO_REINTENTABLE'
    ],
    [
        'comprobante rechazado',
        'FIRMAR_COMPROBANTE',
        {
            comprobante: {
                ...comprobantePrueba,
                estadoTributario: 'RECHAZADO'
            }
        },
        'REINTENTO_NO_PERMITIDO'
    ],
    [
        'envio incierto al SRI',
        'ENVIAR_SRI',
        {
            comprobante: {
                ...comprobantePrueba,
                estadoTributario: 'EN_PROCESAMIENTO',
                xmlFirmado: true
            }
        },
        'REINTENTO_NO_PERMITIDO'
    ],
    [
        'ambiente de produccion',
        'FIRMAR_COMPROBANTE',
        {
            comprobante: {
                ...comprobantePrueba,
                ambiente: 2
            }
        },
        'AMBIENTE_NO_PERMITIDO'
    ],
    [
        'correo incierto',
        'ENVIAR_CORREO',
        {
            comprobante: {
                ...comprobantePrueba,
                estadoTributario: 'AUTORIZADO',
                xmlAutorizado: true,
                rideDisponible: true
            },
            correo: {
                id: '9',
                estado: 'FALLIDO',
                ultimoError: 'SMTP_ENVIO_INCIERTO'
            }
        },
        'REINTENTO_CORREO_NO_PERMITIDO'
    ]
]) {
    test(`Impide reintentar ${nombre}`, async contexto => {
        const consultas = simular(contexto, {
            tarea: {
                ...tareaPrueba,
                tipo
            },
            ...opciones
        });

        const resultado = await reintentar(tipo);

        assert.equal(resultado.estado, 409);
        assert.equal(resultado.cuerpo.codigo, codigo);

        assert.equal(ejecuto(consultas, 'UPDATE public.tareas_pendientes'), false);

        assert.equal(ejecuto(consultas, 'ROLLBACK'), true);
        assert.equal(ejecuto(consultas, 'COMMIT'), false);
    });
}

test('Permite reintentar un correo definitivamente rechazado', async contexto => {
    const consultas = simular(contexto, {
        tarea: {
            ...tareaPrueba,
            tipo: 'ENVIAR_CORREO'
        },
        comprobante: {
            ...comprobantePrueba,
            estadoTributario: 'AUTORIZADO',
            xmlAutorizado: true,
            rideDisponible: true
        },
        correo: {
            id: '9',
            estado: 'FALLIDO',
            ultimoError: 'SMTP_RECHAZO_DEFINITIVO'
        }
    });

    const resultado = await reintentar('ENVIAR_CORREO');

    assert.equal(resultado.estado, 202);

    assert.equal(ejecuto(consultas, 'UPDATE public.envios_correo'), true);

    assert.equal(ejecuto(consultas, 'UPDATE public.tareas_pendientes'), true);

    assert.equal(ejecuto(consultas, 'COMMIT'), true);
});
