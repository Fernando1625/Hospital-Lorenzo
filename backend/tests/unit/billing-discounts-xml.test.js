import test from 'node:test';
import assert from 'node:assert/strict';

import { generarClaveAcceso } from '../../src/utils/sri-access-key.js';
import { generarXmlFactura } from '../../src/utils/sri-invoice-xml.js';
import { validarXmlFactura } from '../../src/utils/sri-xml-validator.js';
import { calcularNotaCredito } from '../../src/utils/credit-note-money.js';
import {
    extraerFacturaOriginal,
    vincularCodigosOriginales,
    generarXmlNotaCredito
} from '../../src/utils/sri-credit-note-xml.js';
import { validarXmlNotaCredito } from '../../src/utils/sri-credit-note-validator.js';

test('Valida XML de factura descontada y nota de credito contra los esquemas del proyecto', async () => {
    const emisor = {
        ruc: '0000000000001',
        razonSocial: 'Emisor ficticio de demostracion',
        establecimiento: '001',
        puntoEmision: '001',
        direccionMatriz: 'Direccion de prueba',
        direccionEstablecimiento: 'Direccion de prueba',
        obligadoContabilidad: false
    };

    const fecha = '2027-01-02';

    const clave = tipoComprobante =>
        generarClaveAcceso({
            fechaEmision: fecha,
            tipoComprobante,
            ruc: emisor.ruc,
            ambiente: 1,
            establecimiento: '001',
            puntoEmision: '001',
            secuencial: 1,
            codigoNumerico: '12345678'
        });

    const original = {
        id: 1,
        codigoPrincipal: 'PRUEBA',
        descripcion: 'Servicio ficticio',
        cantidad: 1,
        cantidadAcreditada: 0,
        precioUnitario: '30.00',
        descuento: '5.00',
        subtotal: '25.00'
    };

    const impuesto = {
        detalleFacturaId: 1,
        impuestoId: 1,
        codigo: '2',
        codigoPorcentaje: '4',
        tarifa: '15.0000',
        baseImponible: '25.00',
        valor: '3.75',
        baseAcreditada: '0.00',
        valorAcreditado: '0.00'
    };

    const claveFactura = clave('01');

    const xmlFactura = generarXmlFactura({
        factura: {
            compradorTipoIdentificacion: 'PASAPORTE',
            compradorNombre: 'Comprador ficticio',
            compradorIdentificacion: 'PRUEBA01',
            subtotal: '25.00',
            descuento: '5.00',
            impuestos: '3.75',
            total: '28.75'
        },
        emisor,
        comprobante: {
            fecha,
            ambiente: 1,
            secuencial: 1,
            tipoEmision: 1,
            claveAcceso: claveFactura
        },
        detalles: [{ ...original, impuestos: [impuesto] }],
        pago: { formaPagoSri: '01', plazoDias: 0 }
    });

    await validarXmlFactura(xmlFactura);

    const facturaOriginal = extraerFacturaOriginal({
        estadoTributario: 'AUTORIZADO',
        claveAcceso: claveFactura,
        xmlAutorizado:
            '<autorizacion><estado>AUTORIZADO</estado><numeroAutorizacion>' +
            claveFactura +
            '</numeroAutorizacion><comprobante><![CDATA[' +
            xmlFactura +
            ']]></comprobante></autorizacion>'
    });

    assert.equal(facturaOriginal.detalles[0].descuento, '5.00');

    const nota = calcularNotaCredito([{ detalleId: 1, cantidad: 1 }], [original], [impuesto]);
    const detalles = vincularCodigosOriginales(nota.detalles, [original], facturaOriginal);

    const xmlNota = generarXmlNotaCredito({
        nota: { ...nota, motivo: 'Correccion ficticia de prueba' },
        emisor,
        original: facturaOriginal,
        comprobante: { fecha, ambiente: 1, secuencial: 1, claveAcceso: clave('04') },
        detalles
    });

    assert.match(xmlNota, /<descuento>5\.00<\/descuento>/);
    assert.match(xmlNota, /<valorModificacion>28\.75<\/valorModificacion>/);
    await validarXmlNotaCredito(xmlNota);
});
