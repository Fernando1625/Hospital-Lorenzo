import test from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaCrearAtencion,
    esquemaIdAtencion,
    esquemaIdHistorialPaciente,
    esquemaConsultaHistorial,
    esquemaCrearRectificacion,
    esquemaActualizarAntecedentes
} from '../../src/validators/clinical.validator.js';

const atencionValida = {
    citaId: 1,
    sintomas: 'Sintomas ficticios',
    diagnostico: 'Diagnostico ficticio',
    tratamiento: 'Tratamiento ficticio',
    observaciones: 'Registro de prueba',
    temperatura: 36.5,
    presionArterial: '120/80',
    frecuenciaCardiaca: 75,
    peso: 70.5,
    estatura: 1.75
};

test('Acepta una atencion clinica valida', () => {
    const resultado = esquemaCrearAtencion.safeParse(atencionValida);

    assert.equal(resultado.success, true);
});

test('Permite registrar atenciones sin signos vitales', () => {
    const resultado = esquemaCrearAtencion.safeParse({
        citaId: 1,
        sintomas: 'Sintomas ficticios',
        diagnostico: 'Diagnostico ficticio',
        tratamiento: 'Tratamiento ficticio'
    });

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.temperatura, null);
    assert.equal(resultado.data.peso, null);
});

const casosInvalidos = [
    ['identificador de cita invalido', { citaId: 0 }],
    ['sintomas vacios', { sintomas: ' ' }],
    ['diagnostico vacio', { diagnostico: '' }],
    ['tratamiento vacio', { tratamiento: '' }],
    ['temperatura fuera del rango', { temperatura: 50 }],
    ['presion arterial incorrecta', { presionArterial: 'incorrecta' }],
    ['frecuencia cardiaca incorrecta', { frecuenciaCardiaca: 300 }],
    ['peso negativo', { peso: -10 }],
    ['estatura incorrecta', { estatura: 3.5 }],
    ['frecuencia cardiaca decimal', { frecuenciaCardiaca: 75.5 }],
    ['precision incorrecta del peso', { peso: 70.123 }],
    ['fecha de atencion manipulada', { fechaAtencion: '2020-01-01' }],
    ['medico establecido por el cliente', { medicoId: 2 }],
    ['paciente establecido por el cliente', { pacienteId: 2 }]
];

for (const [nombre, cambios] of casosInvalidos) {
    test(`Rechaza ${nombre}`, () => {
        const resultado = esquemaCrearAtencion.safeParse({
            ...atencionValida,
            ...cambios
        });

        assert.equal(resultado.success, false);
    });
}

test('Permite consultar una atencion por identificador', () => {
    const resultado = esquemaIdAtencion.safeParse({ id: '1' });

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.id, 1);
});

test('Rechaza identificadores de atencion incorrectos', () => {
    assert.equal(esquemaIdAtencion.safeParse({ id: 'abc' }).success, false);
});

test('Permite consultar un historial por paciente', () => {
    const resultado = esquemaIdHistorialPaciente.safeParse({
        pacienteId: '1'
    });

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.pacienteId, 1);
});

test('Establece los valores predeterminados de paginacion', () => {
    const resultado = esquemaConsultaHistorial.safeParse({});

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.pagina, 1);
    assert.equal(resultado.data.limite, 10);
});

test('Rechaza una paginacion incorrecta', () => {
    const resultado = esquemaConsultaHistorial.safeParse({
        pagina: 0,
        limite: 101
    });

    assert.equal(resultado.success, false);
});

test('Acepta una rectificacion clinica valida', () => {
    const resultado = esquemaCrearRectificacion.safeParse({
        motivo: 'Correccion de informacion registrada',
        datosRectificados: {
            diagnostico: 'Diagnostico rectificado'
        }
    });

    assert.equal(resultado.success, true);
});

test('Rechaza rectificaciones sin justificacion', () => {
    const resultado = esquemaCrearRectificacion.safeParse({
        motivo: '',
        datosRectificados: {
            diagnostico: 'Diagnostico rectificado'
        }
    });

    assert.equal(resultado.success, false);
});

test('Rechaza rectificaciones sin campos modificados', () => {
    const resultado = esquemaCrearRectificacion.safeParse({
        motivo: 'Correccion de registro',
        datosRectificados: {}
    });

    assert.equal(resultado.success, false);
});

test('Impide rectificar relaciones del registro clinico', () => {
    const resultado = esquemaCrearRectificacion.safeParse({
        motivo: 'Correccion de registro',
        datosRectificados: {
            pacienteId: 2
        }
    });

    assert.equal(resultado.success, false);
});

test('Rechaza signos vitales incorrectos en rectificaciones', () => {
    const resultado = esquemaCrearRectificacion.safeParse({
        motivo: 'Correccion de registro',
        datosRectificados: {
            temperatura: 60
        }
    });

    assert.equal(resultado.success, false);
});

const datosAntecedentes = {
    versionActual: null,
    antecedentes: 'Antecedentes de demostracion',
    alergias: null,
    motivo: 'Registro de prueba'
};

test('Acepta antecedentes independientes de una atencion', () => {
    const resultado = esquemaActualizarAntecedentes.safeParse(datosAntecedentes);
    assert.equal(resultado.success, true);
});

test('Rechaza campos vacios, motivo invalido y una version incorrecta', () => {
    for (const cambios of [
        { antecedentes: '   ' },
        { alergias: 'a'.repeat(2001) },
        { motivo: 'abc' },
        { versionActual: 0 },
        { medicoId: 99 },
        { pacienteId: 2 }
    ]) {
        assert.equal(
            esquemaActualizarAntecedentes.safeParse({ ...datosAntecedentes, ...cambios }).success,
            false
        );
    }
});
