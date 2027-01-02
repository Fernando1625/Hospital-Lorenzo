import test from 'node:test';
import assert from 'node:assert/strict';
import { verificarCambioAntecedentes } from '../../src/utils/clinical-antecedents.js';

const datos = {
    versionActual: null,
    antecedentes: 'Antecedente ficticio',
    alergias: null,
    motivo: 'Registro de demostracion'
};

const vigente = {
    id: 10,
    antecedentes: 'Antecedente ficticio',
    alergias: null
};

test('Permite registrar los primeros antecedentes', () => {
    assert.doesNotThrow(() => verificarCambioAntecedentes(null, datos));
});

test('No crea una version vacia sin informacion previa', () => {
    assert.throws(
        () => verificarCambioAntecedentes(null, { ...datos, antecedentes: null }),
        { codigo: 'ANTECEDENTES_SIN_CAMBIOS' }
    );
});

test('Permite actualizar solamente las alergias', () => {
    assert.doesNotThrow(() =>
        verificarCambioAntecedentes(vigente, {
            ...datos,
            versionActual: 10,
            alergias: 'Alergia ficticia'
        })
    );
});

test('Rechaza una version desactualizada', () => {
    assert.throws(() => verificarCambioAntecedentes(vigente, datos), {
        codigo: 'ANTECEDENTES_VERSION_DESACTUALIZADA',
        estadoHttp: 409
    });
});

test('Rechaza guardar los mismos datos aunque cambie el motivo', () => {
    assert.throws(
        () => verificarCambioAntecedentes(vigente, { ...datos, versionActual: 10 }),
        { codigo: 'ANTECEDENTES_SIN_CAMBIOS', estadoHttp: 422 }
    );
});

test('Permite dejar un campo como no registrado conservando la version previa', () => {
    assert.doesNotThrow(() =>
        verificarCambioAntecedentes(vigente, {
            ...datos,
            versionActual: 10,
            antecedentes: null
        })
    );
});
