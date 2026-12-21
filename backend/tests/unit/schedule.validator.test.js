import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaCrearHorario,
    esquemaActualizarHorario,
    esquemaIdHorario,
    esquemaConsultaHorarios,
    esquemaDisponibilidadHorario
} from '../../src/validators/schedule.validator.js';

const horario = {
    medicoId: 1,
    diaSemana: 1,
    horaInicio: '08:00',
    horaFin: '12:00'
};

test('Acepta un horario valido', () => {
    assert.equal(esquemaCrearHorario.safeParse(horario).success, true);
});

test('Rechaza dias de la semana invalidos', () => {
    for (const diaSemana of [0, 8, 1.5]) {
        assert.equal(
            esquemaCrearHorario.safeParse({
                ...horario,
                diaSemana
            }).success,
            false
        );
    }
});

test('Rechaza formatos de hora incorrectos', () => {
    for (const horaInicio of ['8:00', '25:00', '10:70']) {
        assert.equal(
            esquemaCrearHorario.safeParse({
                ...horario,
                horaInicio
            }).success,
            false
        );
    }
});

test('Rechaza intervalos invertidos', () => {
    assert.equal(
        esquemaCrearHorario.safeParse({
            ...horario,
            horaInicio: '14:00',
            horaFin: '08:00'
        }).success,
        false
    );
});

test('Rechaza horas de inicio y final iguales', () => {
    assert.equal(
        esquemaCrearHorario.safeParse({
            ...horario,
            horaFin: horario.horaInicio
        }).success,
        false
    );
});

test('Rechaza identificadores de medico invalidos', () => {
    assert.equal(
        esquemaCrearHorario.safeParse({
            ...horario,
            medicoId: 0
        }).success,
        false
    );
});

test('Acepta una actualizacion de horario valida', () => {
    assert.equal(
        esquemaActualizarHorario.safeParse({
            diaSemana: 2,
            horaInicio: '14:00',
            horaFin: '18:00'
        }).success,
        true
    );
});

test('Impide cambiar el medico mediante la actualizacion', () => {
    assert.equal(esquemaActualizarHorario.safeParse(horario).success, false);
});

test('Valida los identificadores y consultas de horarios', () => {
    assert.equal(esquemaIdHorario.parse({ id: '1' }).id, 1);

    assert.equal(
        esquemaConsultaHorarios.parse({
            medicoId: '2'
        }).medicoId,
        2
    );

    assert.equal(
        esquemaIdHorario.safeParse({
            id: '-1'
        }).success,
        false
    );
});

test('Valida fechas para consultar disponibilidad', () => {
    assert.equal(
        esquemaDisponibilidadHorario.safeParse({
            medicoId: '1',
            fecha: '2027-01-15'
        }).success,
        true
    );

    assert.equal(
        esquemaDisponibilidadHorario.safeParse({
            medicoId: '1',
            fecha: '2027-02-30'
        }).success,
        false
    );
});
