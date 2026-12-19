import { test } from 'node:test';
import assert from 'node:assert/strict';

import { obtenerDiaSemana, calcularHorariosDisponibles } from '../../src/utils/schedule.js';

const jornada = {
    horaInicio: '08:00',
    horaFin: '10:00'
};

test('Identifica correctamente el lunes y domingo', () => {
    assert.equal(obtenerDiaSemana('2027-01-04'), 1);
    assert.equal(obtenerDiaSemana('2027-01-10'), 7);
});

test('Genera intervalos de treinta minutos', () => {
    const resultado = calcularHorariosDisponibles([jornada], []);

    assert.equal(resultado.length, 4);

    assert.deepEqual(resultado[0], {
        horaInicio: '08:00',
        horaFin: '08:30'
    });
});

test('Descarta intervalos ocupados', () => {
    const resultado = calcularHorariosDisponibles(
        [jornada],
        [
            {
                horaInicio: '08:30',
                horaFin: '09:00'
            }
        ]
    );

    assert.equal(resultado.length, 3);

    assert.ok(!resultado.some(horario => horario.horaInicio === '08:30'));
});

test('Descarta intervalos con superposicion parcial', () => {
    const resultado = calcularHorariosDisponibles(
        [jornada],
        [
            {
                horaInicio: '08:15',
                horaFin: '08:45'
            }
        ]
    );

    assert.equal(resultado.length, 2);
    assert.equal(resultado[0].horaInicio, '09:00');
});

test('Descarta las horas pasadas del dia actual', () => {
    const resultado = calcularHorariosDisponibles([jornada], [], '08:30');

    assert.equal(resultado.length, 2);
    assert.equal(resultado[0].horaInicio, '09:00');
});

test('Gestiona multiples jornadas de trabajo', () => {
    const resultado = calcularHorariosDisponibles(
        [
            jornada,
            {
                horaInicio: '14:00',
                horaFin: '15:00'
            }
        ],
        []
    );

    assert.equal(resultado.length, 6);
    assert.equal(resultado[5].horaFin, '15:00');
});

test('No genera intervalos inferiores a treinta minutos', () => {
    const resultado = calcularHorariosDisponibles(
        [
            {
                horaInicio: '08:00',
                horaFin: '08:20'
            }
        ],
        []
    );

    assert.deepEqual(resultado, []);
});

test('Devuelve una lista vacia cuando no existen jornadas', () => {
    const resultado = calcularHorariosDisponibles([], []);

    assert.deepEqual(resultado, []);
});
