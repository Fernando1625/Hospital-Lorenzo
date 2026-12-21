import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    esTransicionValida,
    puedeReprogramarCita,
    citaEnFuturo,
    momentoCambioValido
} from '../../src/utils/appointment.js';

const cita = {
    fecha: '2027-01-04',
    horaInicio: '08:00',
    horaFin: '08:30'
};

const tiempo = hora => ({
    fecha: cita.fecha,
    hora
});

test('Permite transiciones validas de citas', () => {
    assert.equal(esTransicionValida('Programada', 'Confirmada'), true);

    assert.equal(esTransicionValida('Confirmada', 'En atención'), true);

    assert.equal(esTransicionValida('Programada', 'Atendida'), false);
});

test('Impide modificar estados finales', () => {
    for (const estado of ['Atendida', 'Cancelada', 'No asistió']) {
        assert.equal(esTransicionValida(estado, 'Programada'), false);
    }
});

test('Impide confirmar o cancelar una cita finalizada', () => {
    assert.equal(momentoCambioValido(cita, 'Confirmada', tiempo('08:30')), false);

    assert.equal(momentoCambioValido(cita, 'Cancelada', tiempo('08:29')), true);
});

test('Impide iniciar atencion antes del horario', () => {
    assert.equal(momentoCambioValido(cita, 'En atención', tiempo('07:59')), false);

    assert.equal(momentoCambioValido(cita, 'En atención', tiempo('08:00')), true);
});

test('Permite marcar No asistio al terminar el horario', () => {
    assert.equal(momentoCambioValido(cita, 'No asistió', tiempo('08:29')), false);

    assert.equal(momentoCambioValido(cita, 'No asistió', tiempo('08:30')), true);
});

test('Rechaza el registro de citas pasadas', () => {
    assert.equal(citaEnFuturo(cita, tiempo('08:00')), false);

    assert.equal(citaEnFuturo(cita, tiempo('07:59')), true);

    assert.equal(
        citaEnFuturo(cita, {
            fecha: '2027-01-05',
            hora: '08:00'
        }),
        false
    );
});

test('Solo permite reprogramar citas programadas o confirmadas', () => {
    assert.equal(puedeReprogramarCita('Programada'), true);

    assert.equal(puedeReprogramarCita('Confirmada'), true);

    assert.equal(puedeReprogramarCita('En atención'), false);
});
