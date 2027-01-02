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

    urlBase = `http://127.0.0.1:${servidor.address().port}/api/v1/historial`;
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

const datosClinicos = {
    citaId: 10,
    sintomas: 'Sintomas ficticios',
    diagnostico: 'Diagnostico original',
    tratamiento: 'Tratamiento ficticio',
    observaciones: null,
    temperatura: 36.5,
    presionArterial: '120/80',
    frecuenciaCardiaca: 75,
    peso: 70.5,
    estatura: 1.75
};

const pacientePrueba = {
    id: 60,
    cedula: '0000000001',
    nombres: 'Paciente',
    apellidos: 'Prueba',
    estado: true
};

const citaPrueba = {
    id: 10,
    pacienteId: 60,
    medicoId: 50,
    estado: 'En atención',
    medicoUsuarioId: 1,
    medicoActivo: true,
    pacienteActivo: true
};

const atencionPrueba = {
    ...datosClinicos,
    id: 70,
    pacienteId: 60,
    medicoId: 50,
    fechaAtencion: '2027-01-04T13:00:00.000Z'
};

const rectificacionPrueba = {
    id: 1,
    atencionId: 70,
    usuarioId: 1,
    motivo: 'Correccion del registro',
    datosRectificados: {
        diagnostico: 'Diagnostico rectificado'
    },
    fechaRectificacion: '2027-01-04T14:00:00.000Z'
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
        rol = 'Médico',
        cita = citaPrueba,
        paciente = pacientePrueba,
        atencion = atencionPrueba,
        medico = { id: 50, usuarioId: 1, estado: true },
        rectificaciones = [],
        duplicada = false,
        finalizar = true,
        sesionActiva = true,
        antecedentes = null
    } = opciones;

    const usuario = crearUsuarioSimulado(rol);
    const consultas = [];
    let antecedentesVigentes = antecedentes;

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
                return fila(sesionActiva ? usuario : null);
            }

            if (consulta.includes('FOR UPDATE OF c')) {
                return fila(cita);
            }

            if (consulta.startsWith('SELECT p.id,')) {
                return fila(paciente);
            }

            if (consulta.startsWith('SELECT COUNT(*)::integer AS total FROM public.atenciones')) {
                return fila({ total: atencion ? 1 : 0 });
            }

            if (consulta.startsWith('SELECT id FROM public.atenciones WHERE cita_id')) {
                return fila(duplicada ? { id: 70 } : null);
            }

            if (consulta.startsWith('SELECT a.id,')) {
                return fila(atencion);
            }

            if (consulta.startsWith('SELECT m.id,')) {
                return fila(medico);
            }

            if (consulta.startsWith('SELECT r.id,')) {
                return { rows: rectificaciones };
            }

            if (consulta.startsWith('INSERT INTO public.atenciones (')) {
                return fila({ id: 70 });
            }

            if (consulta.startsWith('UPDATE public.citas')) {
                return fila(
                    finalizar
                        ? {
                              id: 10,
                              estado: 'Atendida'
                          }
                        : null
                );
            }

            if (consulta.startsWith('INSERT INTO public.rectificaciones_atenciones')) {
                return fila({
                    id: 2,
                    atencionId: parametros[0],
                    usuarioId: parametros[1],
                    motivo: parametros[2],
                    datosRectificados: JSON.parse(parametros[3])
                });
            }

            if (consulta.startsWith('SELECT ac.id,')) {
                return fila(antecedentesVigentes);
            }

            if (consulta.startsWith('INSERT INTO public.antecedentes_clinicos')) {
                antecedentesVigentes = {
                    id: (antecedentesVigentes?.id ?? 0) + 1,
                    pacienteId: parametros[0],
                    medicoId: parametros[1],
                    usuarioId: parametros[2],
                    antecedentes: parametros[3],
                    alergias: parametros[4],
                    motivo: parametros[5],
                    medicoNombre: 'Medico Prueba',
                    fechaRegistro: '2027-01-04T13:00:00.000Z'
                };

                return { rows: [] };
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

test('Historial requiere autenticacion', async contexto => {
    simular(contexto);

    const resultado = await solicitud('/pacientes/60', 'GET', undefined, false);

    assert.equal(resultado.estado, 401);
    assert.equal(resultado.cuerpo.codigo, 'AUTENTICACION_REQUERIDA');
});

test('Historial no permite almacenar respuestas en cache', async contexto => {
    simular(contexto);

    const resultado = await solicitud('/pacientes/60', 'GET', undefined, false);

    assert.equal(resultado.headers.get('cache-control'), 'no-store');
});

for (const rol of ['Recepción', 'Facturación']) {
    test(`${rol} no puede consultar historiales`, async contexto => {
        simular(contexto, { rol });

        const resultado = await solicitud('/pacientes/60');

        assert.equal(resultado.estado, 403);
        assert.equal(resultado.cuerpo.codigo, 'ACCESO_DENEGADO');
    });
}

test('Administrador no puede registrar ni rectificar atenciones', async contexto => {
    simular(contexto, { rol: 'Administrador' });

    const registro = await solicitud('/atenciones', 'POST', datosClinicos);

    const rectificacion = await solicitud('/atenciones/70/rectificaciones', 'POST', {
        motivo: 'Correccion',
        datosRectificados: {
            diagnostico: 'Otro diagnostico'
        }
    });

    assert.equal(registro.estado, 403);
    assert.equal(rectificacion.estado, 403);
});

test('Rechaza identificadores clinicos invalidos', async contexto => {
    simular(contexto);

    const resultado = await solicitud('/atenciones/-1');

    assert.equal(resultado.estado, 422);
});

test('Rechaza paginacion incorrecta del historial', async contexto => {
    simular(contexto);

    const resultado = await solicitud('/pacientes/60?pagina=0');

    assert.equal(resultado.estado, 422);
});

test('Rechaza informacion clinica invalida', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/atenciones', 'POST', {
        ...datosClinicos,
        temperatura: 60
    });

    assert.equal(resultado.estado, 422);
    assert.equal(ejecutoConsulta(consultas, 'BEGIN'), false);
});

test('Administrador consulta el historial con rectificaciones', async contexto => {
    const consultas = simular(contexto, {
        rol: 'Administrador',
        rectificaciones: [rectificacionPrueba]
    });

    const resultado = await solicitud('/pacientes/60');

    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.atenciones.length, 1);

    assert.equal(resultado.cuerpo.datos.atenciones[0].diagnostico, 'Diagnostico rectificado');

    assert.equal(resultado.cuerpo.datos.atenciones[0].cantidadRectificaciones, 1);

    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
});

test('Medico consulta historiales filtrados por su cuenta', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/pacientes/60');

    assert.equal(resultado.estado, 200);

    const consulta = consultas.find(item => item.sql.startsWith('SELECT a.id,'));

    assert.deepEqual(consulta.parametros, [60, 1, 10, 0]);
});

test('Medico no puede consultar pacientes sin acceso', async contexto => {
    simular(contexto, { paciente: null });

    const resultado = await solicitud('/pacientes/60');

    assert.equal(resultado.estado, 404);
    assert.equal(resultado.cuerpo.codigo, 'PACIENTE_NO_ENCONTRADO');
});

test('Consulta una atencion conservando el registro original', async contexto => {
    simular(contexto, {
        rectificaciones: [rectificacionPrueba]
    });

    const resultado = await solicitud('/atenciones/70');

    assert.equal(resultado.estado, 200);

    assert.equal(resultado.cuerpo.datos.original.diagnostico, 'Diagnostico original');

    assert.equal(resultado.cuerpo.datos.atencion.diagnostico, 'Diagnostico rectificado');

    assert.equal(resultado.cuerpo.datos.rectificaciones.length, 1);
});

test('Atencion inexistente o inaccesible devuelve 404', async contexto => {
    simular(contexto, { atencion: null });

    const resultado = await solicitud('/atenciones/70');

    assert.equal(resultado.estado, 404);
    assert.equal(resultado.cuerpo.codigo, 'ATENCION_NO_ENCONTRADA');
});

test('Rechaza una sesion invalidada durante la operacion', async contexto => {
    const consultas = simular(contexto, {
        sesionActiva: false
    });

    const resultado = await solicitud('/pacientes/60');

    assert.equal(resultado.estado, 403);
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
});

test('Registra una atencion y finaliza la cita en una transaccion', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/atenciones', 'POST', datosClinicos);

    assert.equal(resultado.estado, 201);
    assert.equal(resultado.cuerpo.datos.atencion.id, 70);
    assert.equal(resultado.cuerpo.datos.cita.estado, 'Atendida');

    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.atenciones ('), true);

    assert.equal(ejecutoConsulta(consultas, 'UPDATE public.citas'), true);

    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), false);

    const auditorias = consultas.filter(item =>
        item.sql.startsWith('INSERT INTO public.auditoria')
    );

    assert.equal(auditorias.length, 2);
});

const casosRegistro = [
    ['atenciones duplicadas', { duplicada: true }, 409, 'ATENCION_DUPLICADA'],
    ['medicos inactivos', { cita: { ...citaPrueba, medicoActivo: false } }, 409, 'MEDICO_INACTIVO'],
    [
        'pacientes inactivos',
        { cita: { ...citaPrueba, pacienteActivo: false } },
        409,
        'PACIENTE_INACTIVO'
    ],
    [
        'atenciones de otro medico',
        { cita: { ...citaPrueba, medicoUsuarioId: 99 } },
        404,
        'CITA_NO_ENCONTRADA'
    ],
    [
        'citas que no estan en atencion',
        { cita: { ...citaPrueba, estado: 'Programada' } },
        409,
        'ESTADO_CITA_INVALIDO'
    ],
    ['citas inexistentes', { cita: null }, 404, 'CITA_NO_ENCONTRADA']
];

for (const [nombre, opciones, estado, codigo] of casosRegistro) {
    test(`Rechaza ${nombre}`, async contexto => {
        const consultas = simular(contexto, opciones);

        const resultado = await solicitud('/atenciones', 'POST', datosClinicos);

        assert.equal(resultado.estado, estado);
        assert.equal(resultado.cuerpo.codigo, codigo);

        assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.atenciones ('), false);

        assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
        assert.equal(ejecutoConsulta(consultas, 'COMMIT'), false);
    });
}

test('Revierte el registro cuando no puede finalizar la cita', async contexto => {
    const consultas = simular(contexto, {
        finalizar: false
    });

    const resultado = await solicitud('/atenciones', 'POST', datosClinicos);

    assert.equal(resultado.estado, 409);

    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.atenciones ('), true);

    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), false);
});

test('Permite rectificar sin modificar el registro original', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/atenciones/70/rectificaciones', 'POST', {
        motivo: 'Correccion de diagnostico',
        datosRectificados: {
            diagnostico: 'Diagnostico corregido'
        }
    });

    assert.equal(resultado.estado, 201);

    assert.equal(resultado.cuerpo.datos.atencion.diagnostico, 'Diagnostico corregido');

    assert.equal(atencionPrueba.diagnostico, 'Diagnostico original');

    assert.equal(ejecutoConsulta(consultas, 'UPDATE public.atenciones'), false);

    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.rectificaciones_atenciones'), true);

    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
});

test('Rechaza rectificaciones que no contienen cambios', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/atenciones/70/rectificaciones', 'POST', {
        motivo: 'Comprobacion',
        datosRectificados: {
            diagnostico: 'Diagnostico original'
        }
    });

    assert.equal(resultado.estado, 422);
    assert.equal(resultado.cuerpo.codigo, 'RECTIFICACION_SIN_CAMBIOS');
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
});

test('Medico no puede rectificar atenciones de otro medico', async contexto => {
    simular(contexto, {
        atencion: {
            ...atencionPrueba,
            medicoId: 99
        }
    });

    const resultado = await solicitud('/atenciones/70/rectificaciones', 'POST', {
        motivo: 'Correccion',
        datosRectificados: {
            diagnostico: 'Otro diagnostico'
        }
    });

    assert.equal(resultado.estado, 403);
});

test('Rechaza rectificaciones de usuarios sin medico vinculado', async contexto => {
    simular(contexto, { medico: null });

    const resultado = await solicitud('/atenciones/70/rectificaciones', 'POST', {
        motivo: 'Correccion',
        datosRectificados: {
            diagnostico: 'Otro diagnostico'
        }
    });

    assert.equal(resultado.estado, 403);
});

test('Rechaza rectificaciones con informacion invalida', async contexto => {
    const consultas = simular(contexto);

    const resultado = await solicitud('/atenciones/70/rectificaciones', 'POST', {
        motivo: 'Correccion',
        datosRectificados: {
            peso: -20
        }
    });

    assert.equal(resultado.estado, 422);
    assert.equal(ejecutoConsulta(consultas, 'BEGIN'), false);
});

const rutaAntecedentes = '/pacientes/60/antecedentes';

const datosAntecedentes = {
    versionActual: null,
    antecedentes: 'Antecedente ficticio',
    alergias: null,
    motivo: 'Registro de demostracion'
};

const antecedentesPrueba = {
    id: 5,
    pacienteId: 60,
    medicoId: 50,
    usuarioId: 1,
    antecedentes: 'Antecedente previo ficticio',
    alergias: null,
    motivo: 'Registro inicial',
    medicoNombre: 'Medico Prueba',
    fechaRegistro: '2027-01-04T13:00:00.000Z'
};

test('Antecedentes requieren autenticacion', async contexto => {
    simular(contexto);
    const resultado = await solicitud(rutaAntecedentes, 'GET', undefined, false);
    assert.equal(resultado.estado, 401);
});

for (const rol of ['Recepción', 'Facturación']) {
    test(`${rol} no puede consultar ni modificar antecedentes`, async contexto => {
        const consultas = simular(contexto, { rol });
        assert.equal((await solicitud(rutaAntecedentes)).estado, 403);
        assert.equal((await solicitud(rutaAntecedentes, 'PUT', datosAntecedentes)).estado, 403);
        assert.equal(ejecutoConsulta(consultas, 'BEGIN'), false);
    });
}

test('Administrador consulta pero no actualiza antecedentes', async contexto => {
    const consultas = simular(contexto, { rol: 'Administrador', antecedentes: antecedentesPrueba });
    const consulta = await solicitud(rutaAntecedentes);
    assert.equal(consulta.estado, 200);
    assert.equal(consulta.cuerpo.datos.actual.id, 5);
    assert.equal(consulta.headers.get('cache-control'), 'no-store');
    assert.equal((await solicitud(rutaAntecedentes, 'PUT', datosAntecedentes)).estado, 403);
    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.antecedentes_clinicos'), false);
});

test('Paciente sin antecedentes devuelve null y no una ausencia clinica afirmada', async contexto => {
    simular(contexto);
    const resultado = await solicitud(rutaAntecedentes);
    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.actual, null);
});

test('Medico no puede acceder a un paciente sin relacion autorizada', async contexto => {
    const consultas = simular(contexto, { paciente: null });
    assert.equal((await solicitud(rutaAntecedentes)).estado, 404);
    assert.equal((await solicitud(rutaAntecedentes, 'PUT', datosAntecedentes)).estado, 404);
    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.antecedentes_clinicos'), false);
});

test('Medico registra antecedentes sin crear ni modificar atenciones o citas', async contexto => {
    const consultas = simular(contexto);
    const resultado = await solicitud(rutaAntecedentes, 'PUT', datosAntecedentes);
    assert.equal(resultado.estado, 200);
    const actual = resultado.cuerpo.datos.actual;
    assert.equal(actual.antecedentes, datosAntecedentes.antecedentes);
    assert.equal(actual.usuarioId, 1);
    assert.equal(actual.medicoId, 50);
    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.antecedentes_clinicos'), true);
    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.atenciones'), false);
    assert.equal(ejecutoConsulta(consultas, 'UPDATE public.citas'), false);
    assert.ok(consultas.some(item => item.parametros.includes('ACTUALIZAR_ANTECEDENTES')));
    assert.equal(ejecutoConsulta(consultas, 'COMMIT'), true);
});

test('Medico actualiza las alergias creando una version nueva', async contexto => {
    const consultas = simular(contexto, { antecedentes: antecedentesPrueba });
    const resultado = await solicitud(rutaAntecedentes, 'PUT', {
        ...datosAntecedentes,
        versionActual: 5,
        antecedentes: antecedentesPrueba.antecedentes,
        alergias: 'Alergia ficticia'
    });
    assert.equal(resultado.estado, 200);
    assert.equal(resultado.cuerpo.datos.actual.id, 6);
    assert.equal(resultado.cuerpo.datos.actual.alergias, 'Alergia ficticia');
    assert.equal(ejecutoConsulta(consultas, 'UPDATE public.antecedentes_clinicos'), false);
});

test('Rechaza una version desactualizada sin sobrescribir datos', async contexto => {
    const consultas = simular(contexto, { antecedentes: antecedentesPrueba });
    const resultado = await solicitud(rutaAntecedentes, 'PUT', datosAntecedentes);
    assert.equal(resultado.estado, 409);
    assert.equal(resultado.cuerpo.codigo, 'ANTECEDENTES_VERSION_DESACTUALIZADA');
    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.antecedentes_clinicos'), false);
    assert.equal(ejecutoConsulta(consultas, 'ROLLBACK'), true);
});

test('No permite actualizar antecedentes de un paciente inactivo', async contexto => {
    const consultas = simular(contexto, { paciente: { ...pacientePrueba, estado: false } });
    const resultado = await solicitud(rutaAntecedentes, 'PUT', datosAntecedentes);
    assert.equal(resultado.estado, 409);
    assert.equal(resultado.cuerpo.codigo, 'PACIENTE_INACTIVO');
    assert.equal(ejecutoConsulta(consultas, 'INSERT INTO public.antecedentes_clinicos'), false);
});

test('Rechaza datos de autoria manipulados antes de acceder a la base', async contexto => {
    const consultas = simular(contexto);
    const resultado = await solicitud(rutaAntecedentes, 'PUT', {
        ...datosAntecedentes,
        medicoId: 99
    });
    assert.equal(resultado.estado, 422);
    assert.equal(ejecutoConsulta(consultas, 'BEGIN'), false);
});
