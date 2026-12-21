import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaCrearMedico,
    esquemaActualizarMedico,
    esquemaVincularUsuario,
    esquemaEstadoMedico,
    esquemaConsultaMedicos
} from '../../src/validators/doctor.validator.js';

import { esquemaEspecialidad } from '../../src/validators/specialty.validator.js';

const medico = {
    cedula: '0700000003',
    nombres: 'Medico',
    apellidos: 'Prueba',
    telefono: '0900000001',
    correo: 'MEDICO@EXAMPLE.COM',
    especialidadIds: [1, 2]
};

test('Acepta y normaliza un medico valido', () => {
    assert.equal(esquemaCrearMedico.parse(medico).correo, 'medico@example.com');
});

test('Rechaza una cedula invalida', () => {
    assert.equal(
        esquemaCrearMedico.safeParse({
            ...medico,
            cedula: '0700000009'
        }).success,
        false
    );
});

test('Rechaza especialidades vacias, duplicadas o invalidas', () => {
    for (const especialidadIds of [[], [1, 1], [0], ['1']]) {
        assert.equal(
            esquemaActualizarMedico.safeParse({
                ...medico,
                especialidadIds
            }).success,
            false
        );
    }
});

test('Rechaza contacto ausente o invalido', () => {
    assert.equal(
        esquemaCrearMedico.safeParse({
            ...medico,
            correo: null
        }).success,
        false
    );

    assert.equal(
        esquemaCrearMedico.safeParse({
            ...medico,
            telefono: ''
        }).success,
        false
    );
});

test('Rechaza campos administrativos en el registro', () => {
    assert.equal(
        esquemaCrearMedico.safeParse({
            ...medico,
            usuarioId: 1
        }).success,
        false
    );

    assert.equal(
        esquemaCrearMedico.safeParse({
            ...medico,
            estado: false
        }).success,
        false
    );
});

test('Valida la vinculacion y desvinculacion de usuarios', () => {
    assert.equal(
        esquemaVincularUsuario.safeParse({
            usuarioId: 1
        }).success,
        true
    );

    assert.equal(
        esquemaVincularUsuario.safeParse({
            usuarioId: null
        }).success,
        true
    );

    assert.equal(
        esquemaVincularUsuario.safeParse({
            usuarioId: -1
        }).success,
        false
    );
});

test('Valida los filtros y estados de medicos', () => {
    assert.equal(
        esquemaEstadoMedico.safeParse({
            estado: 'true'
        }).success,
        false
    );

    assert.equal(
        esquemaConsultaMedicos.safeParse({
            estado: 'eliminado'
        }).success,
        false
    );

    assert.equal(esquemaConsultaMedicos.parse({}).limite, 10);
});

test('Valida los nombres de especialidades', () => {
    assert.equal(
        esquemaEspecialidad.parse({
            nombre: ' Cardiologia '
        }).nombre,
        'Cardiologia'
    );

    assert.equal(
        esquemaEspecialidad.safeParse({
            nombre: ' '
        }).success,
        false
    );
});
