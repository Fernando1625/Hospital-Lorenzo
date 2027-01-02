import test from 'node:test';
import assert from 'node:assert/strict';

import {
    esquemaCrearFactura,
    esquemaIdFactura,
    esquemaConsultaFacturas,
    esquemaRegistrarPago,
    esquemaAnularFactura
} from '../../src/validators/billing.validator.js';

const detalleValido = {
    descripcion: 'Consulta medica de prueba',
    cantidad: 1,
    precioUnitario: 25.5,
    impuestoIds: [1]
};

const facturaValida = {
    pacienteId: 1,
    atencionId: 1,
    detalles: [detalleValido]
};

test('Acepta una factura vinculada a una atencion', () => {
    assert.equal(esquemaCrearFactura.safeParse(facturaValida).success, true);
});

test('Permite registrar una factura sin atencion asociada', () => {
    const resultado = esquemaCrearFactura.safeParse({
        pacienteId: 1,
        detalles: [detalleValido]
    });

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.atencionId, null);
});

test('Acepta informacion de un comprador diferente al paciente', () => {
    const resultado = esquemaCrearFactura.safeParse({
        ...facturaValida,
        comprador: {
            nombre: 'Comprador de prueba',
            identificacion: 'TEST01',
            tipoIdentificacion: 'PASAPORTE'
        }
    });

    assert.equal(resultado.success, true);
});

test('Rechaza una factura sin detalles', () => {
    assert.equal(
        esquemaCrearFactura.safeParse({
            ...facturaValida,
            detalles: []
        }).success,
        false
    );
});

const detallesInvalidos = [
    ['descripcion vacia', { descripcion: '' }],
    ['cantidad negativa', { cantidad: -1 }],
    ['cantidad igual a cero', { cantidad: 0 }],
    ['cantidad decimal', { cantidad: 1.5 }],
    ['precio negativo', { precioUnitario: -10 }],
    ['precio gratuito', { precioUnitario: 0 }],
    ['precio con precision incorrecta', { precioUnitario: 10.123 }],
    ['descuento negativo', { descuento: -1 }],
    ['descuento con precision incorrecta', { descuento: 1.123 }],
    ['impuestos duplicados', { impuestoIds: [1, 1] }],
    ['impuestos sin especificar', { impuestoIds: [] }],
    ['identificador de impuesto incorrecto', { impuestoIds: [0] }]
];

for (const [nombre, cambios] of detallesInvalidos) {
    test(`Rechaza detalle con ${nombre}`, () => {
        const resultado = esquemaCrearFactura.safeParse({
            ...facturaValida,
            detalles: [
                {
                    ...detalleValido,
                    ...cambios
                }
            ]
        });

        assert.equal(resultado.success, false);
    });
}

test('Impide manipular los valores totales de la factura', () => {
    const resultado = esquemaCrearFactura.safeParse({
        ...facturaValida,
        subtotal: 10,
        impuestos: 0,
        total: 10
    });

    assert.equal(resultado.success, false);
});

test('Impide establecer numero y estado de factura', () => {
    const resultado = esquemaCrearFactura.safeParse({
        ...facturaValida,
        numero: 'FAC-001',
        estado: 'Pagada'
    });

    assert.equal(resultado.success, false);
});

test('Rechaza identificaciones incorrectas del comprador', () => {
    const resultado = esquemaCrearFactura.safeParse({
        ...facturaValida,
        comprador: {
            nombre: 'Comprador de prueba',
            identificacion: '1234',
            tipoIdentificacion: 'CEDULA'
        }
    });

    assert.equal(resultado.success, false);
});

test('Acepta identificadores validos de facturas', () => {
    const resultado = esquemaIdFactura.safeParse({
        id: '1'
    });

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.id, 1);
});

test('Rechaza identificadores incorrectos de facturas', () => {
    assert.equal(esquemaIdFactura.safeParse({ id: 'abc' }).success, false);
});

test('Establece los valores predeterminados de consulta', () => {
    const resultado = esquemaConsultaFacturas.safeParse({});

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.pagina, 1);
    assert.equal(resultado.data.limite, 10);
    assert.equal(resultado.data.estado, 'todos');
});

test('Rechaza filtros incorrectos de facturas', () => {
    assert.equal(
        esquemaConsultaFacturas.safeParse({
            pagina: 0,
            limite: 101
        }).success,
        false
    );
});

test('Acepta rangos de fechas inclusivos y limites de fecha independientes', () => {
    for (const filtros of [
        { fechaDesde: '2027-01-01', fechaHasta: '2027-01-31' },
        { fechaDesde: '2027-01-02', fechaHasta: '2027-01-02' },
        { fechaDesde: '2028-02-29' },
        { fechaHasta: '2027-01-31' }
    ]) {
        const resultado = esquemaConsultaFacturas.safeParse({ ...filtros, estado: 'Pagada' });
        assert.equal(resultado.success, true);
        assert.equal(resultado.data.fechaDesde, filtros.fechaDesde);
        assert.equal(resultado.data.fechaHasta, filtros.fechaHasta);
        assert.equal(resultado.data.estado, 'Pagada');
    }
});

test('Rechaza rangos invertidos, fechas inexistentes y valores no ISO', () => {
    for (const filtros of [
        { fechaDesde: '2027-01-03', fechaHasta: '2027-01-02' },
        { fechaDesde: '2027-02-29' },
        { fechaDesde: '2027-04-31' },
        { fechaHasta: '31/01/2027' },
        { fechaHasta: '2027-01-01T00:00:00Z' },
        { fechaDesde: '0000-01-01' },
        { fechaHasta: '' },
        { fechaDesde: ['2027-01-01', '2027-01-02'] }
    ]) {
        assert.equal(esquemaConsultaFacturas.safeParse(filtros).success, false);
    }
});

test('Acepta pagos en efectivo sin referencia', () => {
    const resultado = esquemaRegistrarPago.safeParse({
        formaPago: 'efectivo'
    });

    assert.equal(resultado.success, true);
    assert.equal(resultado.data.referencia, null);
});

test('Acepta pagos por transferencia con referencia', () => {
    assert.equal(
        esquemaRegistrarPago.safeParse({
            formaPago: 'transferencia',
            referencia: 'TRX-PRUEBA-001'
        }).success,
        true
    );
});

test('Acepta pagos con tarjeta y referencia de autorizacion', () => {
    assert.equal(
        esquemaRegistrarPago.safeParse({
            formaPago: 'tarjeta',
            referencia: 'AUT-PRUEBA-001'
        }).success,
        true
    );
});

test('Rechaza pagos electronicos sin referencia', () => {
    for (const formaPago of ['transferencia', 'tarjeta']) {
        assert.equal(
            esquemaRegistrarPago.safeParse({
                formaPago
            }).success,
            false
        );
    }
});

test('Impide manipular el importe del pago', () => {
    assert.equal(
        esquemaRegistrarPago.safeParse({
            formaPago: 'efectivo',
            monto: 1
        }).success,
        false
    );
});

test('Rechaza metodos de pago no autorizados', () => {
    assert.equal(
        esquemaRegistrarPago.safeParse({
            formaPago: 'desconocido'
        }).success,
        false
    );
});

test('Acepta la justificacion de una anulacion', () => {
    assert.equal(
        esquemaAnularFactura.safeParse({
            motivo: 'Error en los datos de facturacion'
        }).success,
        true
    );
});

test('Rechaza anulaciones sin justificacion suficiente', () => {
    assert.equal(
        esquemaAnularFactura.safeParse({
            motivo: 'Error'
        }).success,
        false
    );
});

test('Admite descuento opcional y mantiene cero para solicitudes anteriores', () => {
    const anterior = esquemaCrearFactura.parse(facturaValida);
    assert.equal(anterior.detalles[0].descuento, 0);

    const nuevo = esquemaCrearFactura.parse({
        ...facturaValida,
        detalles: [{ ...detalleValido, descuento: 5.25 }]
    });
    assert.equal(nuevo.detalles[0].descuento, 5.25);
});
