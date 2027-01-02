import test from 'node:test';
import assert from 'node:assert/strict';

import { calcularDetalleConDescuento, calcularImpuesto } from '../../src/utils/money.js';
import { calcularNotaCredito } from '../../src/utils/credit-note-money.js';
import { generarClaveAcceso } from '../../src/utils/sri-access-key.js';
import { generarXmlFactura } from '../../src/utils/sri-invoice-xml.js';

const detalle = {
    id: 90,
    codigoPrincipal: 'PRUEBA',
    descripcion: 'Servicio ficticio',
    cantidad: 2,
    precioUnitario: '25.50',
    descuento: '5.00',
    subtotal: '46.00',
    cantidadAcreditada: 0
};

const impuesto = {
    detalleFacturaId: 90,
    impuestoId: 1,
    codigo: '2',
    codigoPorcentaje: '4',
    tarifa: '15.0000',
    baseImponible: '46.00',
    valor: '6.90',
    baseAcreditada: '0.00',
    valorAcreditado: '0.00'
};

const emisor = {
    ruc: '0000000000001',
    razonSocial: 'Emisor ficticio',
    establecimiento: '001',
    puntoEmision: '001',
    direccionMatriz: 'Direccion de prueba',
    direccionEstablecimiento: 'Direccion de prueba',
    obligadoContabilidad: false
};

const comprobante = {
    fecha: '2027-01-02',
    ambiente: 1,
    secuencial: 1,
    tipoEmision: 1,
    claveAcceso: generarClaveAcceso({
        fechaEmision: '2027-01-02',
        tipoComprobante: '01',
        ruc: emisor.ruc,
        ambiente: 1,
        establecimiento: '001',
        puntoEmision: '001',
        secuencial: 1,
        codigoNumerico: '12345678'
    })
};

const factura = {
    compradorTipoIdentificacion: 'PASAPORTE',
    compradorNombre: 'Comprador ficticio',
    compradorIdentificacion: 'PRUEBA01',
    subtotal: '46.00',
    descuento: '5.00',
    impuestos: '6.90',
    total: '52.90'
};

const generar = cambios =>
    generarXmlFactura({
        factura: { ...factura, ...cambios },
        emisor,
        comprobante,
        detalles: [{ ...detalle, impuestos: [impuesto] }],
        pago: { formaPagoSri: '01', plazoDias: 0 }
    });

test('Descuenta en centavos antes de calcular IVA', () => {
    const calculo = calcularDetalleConDescuento(2, 25.5, 5);
    assert.deepEqual(calculo, { bruto: 5100n, descuento: 500n, subtotal: 4600n });
    assert.equal(calcularImpuesto(calculo.subtotal, '15.0000'), 690n);
});

test('Conserva la logica anterior cuando no hay descuento', () => {
    assert.deepEqual(calcularDetalleConDescuento(2, 25.5), {
        bruto: 5100n,
        descuento: 0n,
        subtotal: 5100n
    });
});

test('Rechaza descuentos negativos, excesivos y con mas de dos decimales', () => {
    for (const descuento of [-1, 51, 60, 1.125]) {
        assert.throws(() => calcularDetalleConDescuento(2, 25.5, descuento));
    }
});

test('XML registra descuento de detalle, subtotal neto y descuento total', () => {
    const xml = generar({});
    assert.match(xml, /<descuento>5\.00<\/descuento>/);
    assert.match(xml, /<totalDescuento>5\.00<\/totalDescuento>/);
    assert.match(xml, /<totalSinImpuestos>46\.00<\/totalSinImpuestos>/);
    assert.match(xml, /<baseImponible>46\.00<\/baseImponible>/);
    assert.match(xml, /<importeTotal>52\.90<\/importeTotal>/);
});

test('El XML rechaza un descuento total incoherente con los conceptos', () => {
    assert.throws(() => generar({ descuento: '0.00' }), {
        codigo: 'XML_FACTURA_INVALIDO'
    });
});

test('Nota de credito completa devuelve solo el importe neto', () => {
    const nota = calcularNotaCredito([{ detalleId: 90, cantidad: 2 }], [detalle], [impuesto]);
    assert.equal(nota.descuento, '5.00');
    assert.equal(nota.subtotal, '46.00');
    assert.equal(nota.impuestos, '6.90');
    assert.equal(nota.total, '52.90');
});

test('Dos notas parciales distribuyen el descuento y el impuesto sin duplicarlos', () => {
    const primera = calcularNotaCredito([{ detalleId: 90, cantidad: 1 }], [detalle], [impuesto]);
    assert.equal(primera.descuento, '2.50');
    assert.equal(primera.total, '26.45');
    const segunda = calcularNotaCredito(
        [{ detalleId: 90, cantidad: 1 }],
        [{ ...detalle, cantidadAcreditada: 1 }],
        [{ ...impuesto, baseAcreditada: '23.00', valorAcreditado: '3.45' }]
    );
    assert.equal(segunda.descuento, '2.50');
    assert.equal(segunda.total, '26.45');
});

test('Una diferencia de un centavo se asigna una sola vez', () => {
    const original = { ...detalle, precioUnitario: '1.00', descuento: '0.01', subtotal: '1.99' };
    const iva = {
        ...impuesto,
        tarifa: '0.0000',
        baseImponible: '1.99',
        valor: '0.00'
    };
    const primera = calcularNotaCredito([{ detalleId: 90, cantidad: 1 }], [original], [iva]);
    assert.equal(primera.descuento, '0.01');
    assert.equal(primera.subtotal, '0.99');
    const segunda = calcularNotaCredito(
        [{ detalleId: 90, cantidad: 1 }],
        [{ ...original, cantidadAcreditada: 1 }],
        [{ ...iva, baseAcreditada: '0.99' }]
    );
    assert.equal(segunda.descuento, '0.00');
    assert.equal(segunda.subtotal, '1.00');
});
