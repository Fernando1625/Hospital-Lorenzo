import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaCrearCita,
    esquemaReprogramarCita,
    esquemaEstadoCita,
    esquemaConsultaCitas
} from '../../src/validators/appointment.validator.js';

const cita = {
    pacienteId: 1,
    medicoId: 1,
    especialidadId: 1,
    fecha: '2027-01-04',
    horaInicio: '08:00',
    horaFin: '08:30',
    motivo: 'Consulta de control'
};

test('Acepta una cita valida', () => {
    assert.equal(esquemaCrearCita.safeParse(cita).success, true);
});

test('Rechaza identificadores invalidos en citas', () => {
    for (const campo of ['pacienteId', 'medicoId', 'especialidadId']) {
        assert.equal(
            esquemaCrearCita.safeParse({
                ...cita,
                [campo]: 0
            }).success,
            false
        );
    }
});

test('Rechaza fechas inexistentes', () => {
    assert.equal(
        esquemaCrearCita.safeParse({
            ...cita,
            fecha: '2027-02-30'
        }).success,
        false
    );
});

test('Rechaza citas con duracion diferente de treinta minutos', () => {
    assert.equal(
        esquemaCrearCita.safeParse({
            ...cita,
            horaFin: '09:00'
        }).success,
        false
    );
});

test('Rechaza citas que cruzan la medianoche', () => {
    assert.equal(
        esquemaCrearCita.safeParse({
            ...cita,
            horaInicio: '23:45',
            horaFin: '00:15'
        }).success,
        false
    );
});

test('Rechaza un motivo vacio', () => {
    assert.equal(
        esquemaCrearCita.safeParse({
            ...cita,
            motivo: ' '
        }).success,
        false
    );
});

test('Rechaza estados enviados durante el registro', () => {
    assert.equal(
        esquemaCrearCita.safeParse({
            ...cita,
            estado: 'Atendida'
        }).success,
        false
    );
});

test('Acepta los datos de una reprogramacion valida', () => {
    assert.equal(
        esquemaReprogramarCita.safeParse({
            ...cita,
            horaInicio: '09:00',
            horaFin: '09:30'
        }).success,
        true
    );
});

test('Restringe los estados modificables desde la API de citas', () => {
    assert.equal(
        esquemaEstadoCita.safeParse({
            estado: 'Confirmada'
        }).success,
        true
    );

    for (const estado of ['Atendida', 'Programada', 'Eliminada']) {
        assert.equal(
            esquemaEstadoCita.safeParse({
                estado
            }).success,
            false
        );
    }
});

test('Valida filtros y paginacion de citas', () => {
    const resultado = esquemaConsultaCitas.parse({
        medicoId: '1',
        estado: 'Confirmada'
    });

    assert.equal(resultado.medicoId, 1);
    assert.equal(resultado.pagina, 1);
    assert.equal(resultado.limite, 10);

    assert.equal(
        esquemaConsultaCitas.safeParse({
            limite: '101'
        }).success,
        false
    );
});
