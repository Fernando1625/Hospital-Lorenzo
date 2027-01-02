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

    urlBase = `http://127.0.0.1:${servidor.address().port}/api/v1/facturas`;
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

const pacientePrueba = {
    id: 60,
    cedula: '0700000003',
    nombres: 'Paciente',
    apellidos: 'Prueba',
    direccion: 'Direccion ficticia',
    correo: 'paciente@example.com',
    estado: true
};

const atencionPrueba = {
    id: 70,
    pacienteId: 60,
    citaId: 10,
    estadoCita: 'Atendida'
};

const impuestoPrueba = {
    id: 1,
    nombre: 'IVA de prueba',
    codigo: '2',
    codigoPorcentaje: '4',
    tarifa: '15.0000'
};

const facturaPrueba = {
    id: 80,
    numero: 'FAC-000000080',
    pacienteId: 60,
    atencionId: 70,
    subtotal: '51.00',
    impuestos: '7.65',
    total: '58.65',
    estado: 'Pendiente',
    comprobanteId: null,
    estadoTributario: null
};

const detallePrueba = {
    id: 90,
    facturaId: 80,
    descripcion: 'Consulta de prueba',
    cantidad: 2,
    precioUnitario: '25.50',
    subtotal: '51.00'
};

const impuestoDetallePrueba = {
    id: 95,
    detalleFacturaId: 90,
    impuestoId: 1,
    codigo: '2',
    codigoPorcentaje: '4',
    tarifa: '15.0000',
    baseImponible: '51.00',
    valor: '7.65'
};

const datosFactura = {
    pacienteId: 60,
    atencionId: 70,
    detalles: [
        {
            descripcion: 'Consulta de prueba',
            cantidad: 2,
            precioUnitario: 25.5,
            impuestoIds: [1]
        }
    ]
};

const datosPago = {
    formaPago: 'efectivo'
};

const datosAnulacion = {
    motivo: 'Anulacion exclusiva para pruebas'
};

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

const generarTokenPrueba = () => generarAccessToken(1, 1, new Date(Date.now() + 3600000));

const solicitud = async (ruta, metodo = 'GET', datos, conToken = true) => {
    const headers = {};

    if (conToken) {
        headers.Authorization = `Bearer ${generarTokenPrueba()}`;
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

const simular = (contexto, opciones = {}) => {
    const {
        rol = 'Administrador',
        paciente = pacientePrueba,
        atencion = atencionPrueba,
        factura = facturaPrueba,
        impuestos = [impuestoPrueba],
        pago = null,
        existente = null,
        subtotalDb = '51.00',
        marcarPagada = true,
        notaCreditoConReserva = false
    } = opciones;

    const usuario = crearUsuarioSimulado(rol);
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

            consultas.push({
                sql: consulta,
                parametros
            });

            if (consulta.startsWith('BEGIN')) {
                return { command: 'BEGIN' };
            }

            if (consulta === 'COMMIT') {
                return { command: 'COMMIT' };
            }

            if (consulta === 'ROLLBACK') {
                return { command: 'ROLLBACK' };
            }

            if (consulta.includes('pg_advisory_xact_lock')) {
                return fila({});
            }

            if (
                consulta.includes('FROM public.usuarios u') &&
                consulta.includes('FOR UPDATE OF u')
            ) {
                return fila(usuario);
            }

            if (consulta.includes('FROM public.sesiones s')) {
                return fila(usuario);
            }

            if (
                consulta.startsWith('SELECT EXISTS') &&
                consulta.includes('FROM public.notas_credito') &&
                consulta.includes('AS existe')
            ) {
                return fila({
                    existe: notaCreditoConReserva
                });
            }

            if (consulta.startsWith('SELECT p.id, p.cedula,')) {
                return fila(paciente);
            }

            if (consulta.startsWith('SELECT a.id, a.paciente_id')) {
                return fila(atencion);
            }

            if (consulta.startsWith('SELECT id, numero, estado FROM public.facturas')) {
                return fila(existente);
            }

            if (consulta.startsWith('SELECT instante AS')) {
                return fila({
                    fechaEmision: '2027-01-04T13:00:00.000Z',
                    fecha: '2027-01-04'
                });
            }

            if (consulta.startsWith('SELECT i.id, i.nombre,')) {
                return { rows: impuestos };
            }

            if (consulta.startsWith('SELECT COUNT(*)::integer AS total FROM public.facturas')) {
                return fila({
                    total: factura ? 1 : 0
                });
            }

            if (consulta.startsWith('SELECT f.id, f.numero,')) {
                return fila(factura);
            }

            if (consulta.startsWith('SELECT d.id, d.factura_id')) {
                return fila(detallePrueba);
            }

            if (consulta.startsWith('SELECT i.id, i.detalle_factura_id')) {
                return fila(impuestoDetallePrueba);
            }

            if (consulta.startsWith('SELECT p.id, p.factura_id')) {
                return fila(pago);
            }

            if (consulta.startsWith('INSERT INTO public.facturas (')) {
                return fila({ id: 80 });
            }

            if (consulta.startsWith('UPDATE public.facturas SET numero')) {
                return fila({
                    id: 80,
                    numero: 'FAC-000000080'
                });
            }

            if (consulta.startsWith('INSERT INTO public.detalles_factura (')) {
                return fila({
                    id: 90,
                    subtotal: subtotalDb
                });
            }

            if (consulta.startsWith('INSERT INTO public.detalles_factura_impuestos')) {
                return { rows: [] };
            }

            if (consulta.startsWith('INSERT INTO public.pagos')) {
                return fila({
                    id: 100,
                    facturaId: parametros[0],
                    formaPago: parametros[1],
                    referencia: parametros[2],
                    monto: parametros[3]
                });
            }

            if (consulta.startsWith("UPDATE public.facturas f SET estado = 'Pagada'")) {
                return fila(marcarPagada ? { id: 80, estado: 'Pagada' } : null);
            }

            if (consulta.startsWith("UPDATE public.facturas f SET estado = 'Anulada'")) {
                return fila({
                    id: 80,
                    estado: 'Anulada',
                    motivoAnulacion: parametros[1]
                });
            }

            if (consulta.startsWith('INSERT INTO public.auditoria')) {
                return { rows: [] };
            }

            throw new Error(`Consulta simulada no reconocida: ${consulta}`);
        },

        release: () => {}
    }));

    return consultas;
};

const ejecutoConsulta = (consultas, texto) =>
    consultas.some(consulta => consulta.sql.startsWith(texto));

test('Facturacion requiere autenticacion', async contexto => {
    simular(contexto);

    const resultado = await solicitud('', 'GET', undefined, false);

    assert.equal(resultado.estado, 401);
});

test('Facturacion no almacena respuestas en cache', async contexto => {
    simular(contexto);

    const resultado = await solicitud('', 'GET', undefined, false);

    assert.equal(resultado.headers.get('cache-control'), 'no-store');
});

for (const rol of ['Médico', 'Recepción']) {
    test(`${rol} no puede consultar facturas`, async contexto => {
        simular(contexto, { rol });

        const resultado = await solicitud('');

        assert.equal(resultado.estado, 403);
    });
}

test('Rechaza identificadores y paginacion incorrectos', async contexto => {
    simular(contexto);

    const identificador = await solicitud('/-1');
    const paginacion = await solicitud('?pagina=0');

    assert.equal(identificador.estado, 422);
    assert.equal(paginacion.estado, 422);
});

test('Impide manipular los valores financieros', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('', 'POST', {
        ...datosFactura,
        total: 1
    });

    const pago = await solicitud('/80/pagos', 'POST', {
        ...datosPago,
        monto: 1
    });

    assert.equal(resultado.estado, 422);
    assert.equal(pago.estado, 422);
    assert.equal(ejecutoConsulta(consultas, 'BEGIN'), false);
});

test('Permite consultar los impuestos vigentes', async contexto => {
    simular(contexto, { rol: 'Facturación' });

    const resultado = await solicitud('/impuestos');

    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos[0].id, 1);
});

test('Permite consultar facturas con paginacion', async contexto => {
    simular(contexto, { rol: 'Facturación' });

    const resultado = await solicitud('?pagina=1&limite=10');

    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.facturas.length, 1);
    assert.equal(resultado.cuerpo.datos.paginacion.total, 1);
});

test('Combina fechas con busqueda, estado, paciente y paginacion en listado y total', async contexto => {
    const consultas = simular(contexto, { rol: 'Facturación' });
    const resultado = await solicitud(
        '?buscar=Paciente&estado=Pagada&pacienteId=60&fechaDesde=2027-01-01&fechaHasta=2027-01-31&pagina=1&limite=5'
    );
    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.paginacion.total, 1);
    assert.equal(resultado.cuerpo.datos.paginacion.limite, 5);

    const listado = consultas.find(consulta => consulta.sql.startsWith('SELECT f.id, f.numero,'));
    const total = consultas.find(consulta =>
        consulta.sql.startsWith('SELECT COUNT(*)::integer AS total FROM public.facturas')
    );
    const filtros = ['Paciente', 'Pagada', 60, '2027-01-01', '2027-01-31'];

    assert.deepEqual(listado.parametros, [...filtros, 5, 0]);
    assert.deepEqual(total.parametros, filtros);

    for (const consulta of [listado, total]) {
        assert.match(
            consulta.sql,
            /f\.fecha_emision >= \( \$4::date::timestamp AT TIME ZONE 'America\/Guayaquil' \)/
        );
        assert.match(
            consulta.sql,
            /f\.fecha_emision < \( \(\$5::date \+ 1\)::timestamp AT TIME ZONE 'America\/Guayaquil' \)/
        );
    }
    assert.match(listado.sql, /LIMIT \$6 OFFSET \$7/);
});

test('Permite filtrar con una sola fecha y sin fechas conservando la consulta anterior', async contexto => {
    const consultas = simular(contexto);

    for (const ruta of ['?fechaHasta=2027-01-02', '?fechaDesde=2027-01-02', '']) {
        const resultado = await solicitud(ruta);
        assert.equal(resultado.estado, 200);
    }

    const listado = consultas.filter(consulta => consulta.sql.startsWith('SELECT f.id, f.numero,'));
    assert.deepEqual(listado.map(consulta => consulta.parametros.slice(3, 5)), [
        [null, '2027-01-02'],
        ['2027-01-02', null],
        [null, null]
    ]);
});

test('Rechaza rangos invertidos sin consultar ni modificar facturas', async contexto => {
    const consultas = simular(contexto);
    const resultado = await solicitud('?fechaDesde=2027-01-03&fechaHasta=2027-01-02');
    assert.equal(resultado.estado, 422);
    assert.equal(ejecutoConsulta(consultas, 'BEGIN'), false);
});

test('Consulta una factura con sus detalles e impuestos', async contexto => {
    simular(contexto);

    const resultado = await solicitud('/80');

    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.total, '58.65');
    assert.equal(resultado.cuerpo.datos.detalles.length, 1);

    assert.equal(resultado.cuerpo.datos.detalles[0].impuestos[0].valor, '7.65');
});

test('Factura inexistente devuelve 404', async contexto => {
    simular(contexto, { factura: null });

    const resultado = await solicitud('/80');

    assert.equal(resultado.estado, 404);
    assert.equal(resultado.cuerpo.codigo, 'FACTURA_NO_ENCONTRADA');
});

test('Registra la factura calculando los importes en el servidor', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('', 'POST', datosFactura);

    assert.equal(resultado.estado, 201);
    assert.equal(resultado.cuerpo.datos.total, '58.65');

    const registro = consultas.find(item => item.sql.startsWith('INSERT INTO public.facturas ('));

    assert.deepEqual(registro.parametros.slice(12, 15), ['51.00', '7.65', '58.65']);

    const detalle = consultas.find(item =>
        item.sql.startsWith('INSERT INTO public.detalles_factura (')
    );

    assert.deepEqual(detalle.parametros, [80, 'Consulta de prueba', 2, '25.50', '0.00']);

    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.detalles_factura_impuestos'), true);

    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), false);
});

const casosRegistro = [
    ['paciente inexistente', { paciente: null }, 404, 'PACIENTE_NO_ENCONTRADO'],
    [
        'paciente inactivo',
        { paciente: { ...pacientePrueba, estado: false } },
        409,
        'PACIENTE_INACTIVO'
    ],
    ['atencion inexistente', { atencion: null }, 404, 'ATENCION_NO_ENCONTRADA'],
    [
        'atencion de otro paciente',
        { atencion: { ...atencionPrueba, pacienteId: 99 } },
        409,
        'ATENCION_INCOMPATIBLE'
    ],
    [
        'atencion sin finalizar',
        { atencion: { ...atencionPrueba, estadoCita: 'En atención' } },
        409,
        'ATENCION_NO_FINALIZADA'
    ],
    ['atencion previamente facturada', { existente: { id: 80 } }, 409, 'ATENCION_YA_FACTURADA'],
    ['impuesto no vigente', { impuestos: [] }, 422, 'IMPUESTO_NO_VIGENTE'],
    [
        'impuesto no soportado',
        { impuestos: [{ ...impuestoPrueba, codigo: '3' }] },
        422,
        'IMPUESTO_NO_SOPORTADO'
    ],
    [
        'identificacion incorrecta del comprador',
        { paciente: { ...pacientePrueba, cedula: '0000000000' } },
        422,
        'IDENTIFICACION_COMPRADOR_INVALIDA'
    ]
];

for (const [nombre, opciones, estado, codigo] of casosRegistro) {
    test(`Rechaza factura con ${nombre}`, async contexto => {
        const consultas = simular(contexto, opciones);

        const resultado = await solicitud('', 'POST', datosFactura);

        assert.equal(resultado.estado, estado);
        assert.equal(resultado.cuerpo.codigo, codigo);

        assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.facturas ('), false);

        assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
        assert.equal(ejecutoConsulta(consultas, 'COMMIT'), false);
    });
}

test('Rechaza multiples impuestos por detalle', async contexto => {
    simular(contexto);

    const resultado = await solicitud('', 'POST', {
        ...datosFactura,
        detalles: [
            {
                ...datosFactura.detalles[0],
                impuestoIds: [1, 2]
            }
        ]
    });

    assert.equal(resultado.estado, 422);
    assert.equal(resultado.cuerpo.codigo, 'IMPUESTO_NO_SOPORTADO');
});

test('Revierte la factura cuando el subtotal no coincide', async contexto => {
    const consultas = simular(contexto, {
        subtotalDb: '50.00'
    });

    const resultado = await solicitud('', 'POST', datosFactura);

    assert.equal(resultado.estado, 500);
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), false);
});

test('Registra un pago completo y cambia el estado a pagada', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/80/pagos', 'POST', datosPago);

    assert.equal(resultado.estado, 201);
    assert.equal(resultado.cuerpo.datos.pago.monto, '58.65');
    assert.equal(resultado.cuerpo.datos.factura.estado, 'Pagada');

    const pago = consultas.find(item => item.sql.startsWith('INSERT INTO public.pagos'));

    assert.deepEqual(pago.parametros, [80, 'efectivo', null, '58.65']);

    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
});

test('Impide registrar pagos de facturas con notas de credito pendientes de conciliacion', async contexto => {
    const consultas = simular(contexto, {
        notaCreditoConReserva: true
    });

    const resultado = await solicitud('/80/pagos', 'POST', datosPago);

    assert.equal(resultado.estado, 409);
    assert.equal(resultado.cuerpo.codigo, 'FACTURA_CON_NOTA_CREDITO');

    const reserva = consultas.find(
        item =>
            item.sql.startsWith('SELECT EXISTS') && item.sql.includes('FROM public.notas_credito')
    );

    assert.deepEqual(reserva?.parametros, [80]);

    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.pagos'), false);

    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), false);
});

const casosPago = [
    ['factura inexistente', { factura: null }, 404, 'FACTURA_NO_ENCONTRADA'],
    [
        'factura anulada',
        { factura: { ...facturaPrueba, estado: 'Anulada' } },
        409,
        'FACTURA_ANULADA'
    ],
    [
        'factura ya pagada',
        { factura: { ...facturaPrueba, estado: 'Pagada' } },
        409,
        'FACTURA_YA_PAGADA'
    ],
    ['factura con pago existente', { pago: { id: 100, monto: '58.65' } }, 409, 'FACTURA_YA_PAGADA']
];

for (const [nombre, opciones, estado, codigo] of casosPago) {
    test(`Rechaza pago de ${nombre}`, async contexto => {
        const consultas = simular(contexto, opciones);

        const resultado = await solicitud('/80/pagos', 'POST', datosPago);

        assert.equal(resultado.estado, estado);
        assert.equal(resultado.cuerpo.codigo, codigo);

        assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.pagos'), false);

        assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
    });
}

test('Rechaza referencias que parecen numeros de tarjeta', async contexto => {
    simular(contexto);

    const resultado = await solicitud('/80/pagos', 'POST', {
        formaPago: 'tarjeta',
        referencia: '0000000000000000'
    });

    assert.equal(resultado.estado, 422);
    assert.equal(resultado.cuerpo.codigo, 'REFERENCIA_TARJETA_INVALIDA');
});

test('Revierte el pago cuando no puede actualizar la factura', async contexto => {
    const consultas = simular(contexto, {
        marcarPagada: false
    });

    const resultado = await solicitud('/80/pagos', 'POST', datosPago);

    assert.equal(resultado.estado, 409);
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), false);
});

test('Facturacion no puede anular facturas', async contexto => {
    simular(contexto, { rol: 'Facturación' });

    const resultado = await solicitud('/80/anular', 'PATCH', datosAnulacion);

    assert.equal(resultado.estado, 403);
});

test('Administrador puede anular una factura interna pendiente', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/80/anular', 'PATCH', datosAnulacion);

    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.estado, 'Anulada');
    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
});

const casosAnulacion = [
    [
        'factura pagada',
        { factura: { ...facturaPrueba, estado: 'Pagada' } },
        409,
        'ESTADO_FACTURA_INVALIDO'
    ],
    ['factura con pago registrado', { pago: { id: 100 } }, 409, 'FACTURA_CON_PAGO'],
    [
        'factura con comprobante electronico',
        { factura: { ...facturaPrueba, comprobanteId: 5 } },
        409,
        'COMPROBANTE_ASOCIADO'
    ],
    ['factura inexistente', { factura: null }, 404, 'FACTURA_NO_ENCONTRADA']
];

for (const [nombre, opciones, estado, codigo] of casosAnulacion) {
    test(`Impide anular ${nombre}`, async contexto => {
        const consultas = simular(contexto, opciones);

        const resultado = await solicitud('/80/anular', 'PATCH', datosAnulacion);

        assert.equal(resultado.estado, estado);
        assert.equal(resultado.cuerpo.codigo, codigo);
        assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
    });
}

test('Contexto de facturacion requiere autenticacion', async contexto => {
    simular(contexto);

    const resultado = await solicitud('/contexto/pacientes', 'GET', undefined, false);

    assert.equal(resultado.estado, 401);
});

for (const rol of ['Médico', 'Recepción']) {
    test(`${rol} no puede consultar el contexto de facturacion`, async contexto => {
        simular(contexto, { rol });

        const pacientes = await solicitud('/contexto/pacientes');

        const atenciones = await solicitud('/contexto/pacientes/60/atenciones');

        assert.equal(pacientes.estado, 403);
        assert.equal(atenciones.estado, 403);
    });
}

test('Contexto de facturacion rechaza paginacion invalida', async contexto => {
    simular(contexto, { rol: 'Facturación' });

    const resultado = await solicitud('/contexto/pacientes?pagina=0');

    assert.equal(resultado.estado, 422);
});

test('Contexto de facturacion rechaza pacientes con identificador invalido', async contexto => {
    simular(contexto, { rol: 'Facturación' });

    const resultado = await solicitud('/contexto/pacientes/0/atenciones');

    assert.equal(resultado.estado, 422);
});

test('Registra un descuento y calcula IVA sobre el importe neto', async contexto => {
    const consultas = simular(contexto, {
        subtotalDb: '46.00',
        factura: {
            ...facturaPrueba,
            descuento: '5.00',
            subtotal: '46.00',
            impuestos: '6.90',
            total: '52.90'
        }
    });

    const resultado = await solicitud('', 'POST', {
        ...datosFactura,
        detalles: [{ ...datosFactura.detalles[0], descuento: 5 }]
    });

    assert.equal(resultado.estado, 201);
    assert.equal(resultado.cuerpo.datos.total, '52.90');
    const registro = consultas.find(item => item.sql.startsWith('INSERT INTO public.facturas ('));
    assert.deepEqual(registro.parametros.slice(12), ['46.00', '6.90', '52.90', '5.00']);

    const detalle = consultas.find(item =>
        item.sql.startsWith('INSERT INTO public.detalles_factura (')
    );
    assert.deepEqual(detalle.parametros, [80, 'Consulta de prueba', 2, '25.50', '5.00']);

    const impuesto = consultas.find(item =>
        item.sql.startsWith('INSERT INTO public.detalles_factura_impuestos')
    );
    assert.deepEqual(impuesto.parametros.slice(5), ['46.00', '6.90']);
    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
});

test('Rechaza el descuento igual o superior al importe', async contexto => {
    const consultas = simular(contexto);
    const resultado = await solicitud('', 'POST', {
        ...datosFactura,
        detalles: [{ ...datosFactura.detalles[0], descuento: 51 }]
    });

    assert.equal(resultado.estado, 422);
    assert.equal(resultado.cuerpo.codigo, 'DESCUENTO_INVALIDO');
    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.facturas ('), false);
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
});
