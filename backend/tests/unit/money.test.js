import test from 'node:test';
import assert from 'node:assert/strict';

import {
    convertirACentavos,
    formatearCentavos,
    sumarCentavos,
    calcularSubtotalDetalle,
    calcularImpuesto
} from '../../src/utils/money.js';

test('Convierte importes monetarios en centavos', () => {
    assert.equal(convertirACentavos(10.25), 1025n);
    assert.equal(convertirACentavos('12.50'), 1250n);
    assert.equal(convertirACentavos(0), 0n);
});

test('Suma importes sin errores de precision decimal', () => {
    const resultado = sumarCentavos(convertirACentavos(0.1), convertirACentavos(0.2));

    assert.equal(resultado, 30n);
    assert.equal(formatearCentavos(resultado), '0.30');
});

test('Formatea importes con dos decimales', () => {
    assert.equal(formatearCentavos(3050n), '30.50');
    assert.equal(formatearCentavos(1n), '0.01');
    assert.equal(formatearCentavos(0n), '0.00');
});

test('Respeta la precision monetaria de PostgreSQL', () => {
    assert.equal(convertirACentavos('999999999999.99'), 99_999_999_999_999n);
});

test('Calcula correctamente el subtotal de un detalle', () => {
    assert.equal(calcularSubtotalDetalle(3, 12.35), 3705n);
});

test('Calcula impuestos a partir de una tarifa recibida', () => {
    assert.equal(calcularImpuesto(10000n, '15.0000'), 1500n);
    assert.equal(calcularImpuesto(10000n, '0.0000'), 0n);
});

test('Redondea correctamente los impuestos al centavo', () => {
    assert.equal(calcularImpuesto(5n, '10.0000'), 1n);
});

test('Permite tarifas con cuatro decimales', () => {
    assert.equal(calcularImpuesto(10000n, '12.3456'), 1235n);
});

test('Rechaza importes monetarios incorrectos', () => {
    const valores = [-1, 0.001, '12.345', 'abc', Infinity, NaN, '1000000000000.00'];

    for (const valor of valores) {
        assert.throws(() => convertirACentavos(valor), { codigo: 'IMPORTE_INVALIDO' });
    }
});

test('Rechaza cantidades incorrectas', () => {
    for (const cantidad of [0, -1, 1.5, 2147483648]) {
        assert.throws(() => calcularSubtotalDetalle(cantidad, 10), { codigo: 'CANTIDAD_INVALIDA' });
    }
});

test('Impide subtotales superiores al limite permitido', () => {
    assert.throws(() => calcularSubtotalDetalle(101, '9999999999.99'), {
        codigo: 'IMPORTE_INVALIDO'
    });
});

test('Rechaza tarifas de impuesto incorrectas', () => {
    for (const tarifa of ['-1', 'abc', '1000', '1.12345']) {
        assert.throws(() => calcularImpuesto(1000n, tarifa), { codigo: 'TARIFA_INVALIDA' });
    }
});
