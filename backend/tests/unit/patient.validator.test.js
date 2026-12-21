import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaCrearPaciente,
    esquemaActualizarPaciente,
    esquemaEstadoPaciente,
    esquemaIdPaciente,
    esquemaConsultaPacientes
} from '../../src/validators/patient.validator.js';

const paciente = {
    cedula: '0700000003',
    nombres: 'Carlos Andres',
    apellidos: 'Paciente Prueba',
    fechaNacimiento: '1998-05-15',
    telefono: '0900000001',
    correo: 'paciente@example.com',
    direccion: 'Direccion ficticia'
};

test('Acepta un paciente valido', () => {
    assert.equal(esquemaCrearPaciente.safeParse(paciente).success, true);
});

test('Rechaza cedulas con longitud incorrecta', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            cedula: '070123'
        }).success,
        false
    );
});

test('Rechaza cedulas con digito verificador incorrecto', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            cedula: '0700000008'
        }).success,
        false
    );
});

test('Rechaza cedulas con letras', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            cedula: '070000000A'
        }).success,
        false
    );
});

test('Rechaza fechas de nacimiento futuras', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            fechaNacimiento: '2999-01-01'
        }).success,
        false
    );
});

test('Rechaza fechas inexistentes', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            fechaNacimiento: '2020-02-30'
        }).success,
        false
    );
});

test('Rechaza fechas de nacimiento anteriores a 1900', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            fechaNacimiento: '1899-12-31'
        }).success,
        false
    );
});

test('Rechaza telefonos invalidos', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            telefono: '12345'
        }).success,
        false
    );
});

test('Rechaza correos invalidos', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            correo: 'correo-invalido'
        }).success,
        false
    );
});

test('Rechaza pacientes sin correo electronico', () => {
    for (const esquema of [esquemaCrearPaciente, esquemaActualizarPaciente]) {
        for (const correo of [null, '', undefined]) {
            assert.equal(esquema.safeParse({ ...paciente, correo }).success, false);
        }
    }
});

test('Normaliza el correo electronico', () => {
    const resultado = esquemaCrearPaciente.parse({
        ...paciente,
        correo: 'PACIENTE@EXAMPLE.COM'
    });

    assert.equal(resultado.correo, 'paciente@example.com');
});

test('Rechaza campos adicionales no autorizados', () => {
    assert.equal(
        esquemaCrearPaciente.safeParse({
            ...paciente,
            estado: false
        }).success,
        false
    );
});

test('Acepta una actualizacion valida', () => {
    assert.equal(esquemaActualizarPaciente.safeParse(paciente).success, true);
});

test('Valida correctamente el estado del paciente', () => {
    assert.equal(
        esquemaEstadoPaciente.safeParse({
            estado: false
        }).success,
        true
    );

    assert.equal(
        esquemaEstadoPaciente.safeParse({
            estado: 'false'
        }).success,
        false
    );
});

test('Rechaza identificadores negativos', () => {
    assert.equal(
        esquemaIdPaciente.safeParse({
            id: '-1'
        }).success,
        false
    );
});

test('Establece los filtros iniciales de consulta', () => {
    assert.deepEqual(esquemaConsultaPacientes.parse({}), {
        buscar: '',
        pagina: 1,
        limite: 10,
        estado: 'todos'
    });
});

test('Rechaza filtros de estado inexistentes', () => {
    assert.equal(
        esquemaConsultaPacientes.safeParse({
            estado: 'eliminado'
        }).success,
        false
    );
});

test('Rechaza limites de paginacion excesivos', () => {
    assert.equal(
        esquemaConsultaPacientes.safeParse({
            limite: '101'
        }).success,
        false
    );
});
