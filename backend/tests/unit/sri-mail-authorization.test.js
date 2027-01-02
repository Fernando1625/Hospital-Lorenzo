import test from 'node:test';
import assert from 'node:assert/strict';

import {
    normalizarCorreoPruebas,
    resolverDestinatarioAutorizadoPruebas
} from '../../src/utils/sri-mail-authorization.js';
import { esquemaEmitirFactura } from '../../src/validators/sri.validator.js';

const datos = {
    formaPagoSri: '01',
    plazoDias: 0,
    detalles: [{ detalleId: 1, codigoPrincipal: 'CONS001' }]
};

test('una solicitud sin confirmacion no autoriza correo', () => {
    assert.equal(esquemaEmitirFactura.parse(datos).autorizarCorreoPruebas, false);
});

test('acepta confirmacion booleana y no un destinatario enviado por el cliente', () => {
    assert.equal(
        esquemaEmitirFactura.parse({ ...datos, autorizarCorreoPruebas: true }).autorizarCorreoPruebas,
        true
    );
    assert.equal(
        esquemaEmitirFactura.safeParse({ ...datos, autorizarCorreoPruebas: 'true' }).success,
        false
    );
    assert.equal(
        esquemaEmitirFactura.safeParse({
            ...datos,
            autorizarCorreoPruebas: true,
            destinatario: 'otro@example.com'
        }).success,
        false
    );
});

test('normaliza un correo valido y rechaza datos invalidos', () => {
    assert.equal(normalizarCorreoPruebas('  CLIENTE@example.com  '), 'cliente@example.com');
    for (const valor of [null, undefined, 123, '', 'sin-arroba', 'a@b.com,c@d.com']) {
        assert.equal(normalizarCorreoPruebas(valor), null);
    }
});

test('el correo se resuelve solo si coincide con la autorizacion guardada', () => {
    assert.equal(
        resolverDestinatarioAutorizadoPruebas('CLIENTE@example.com', 'cliente@example.com'),
        'cliente@example.com'
    );
    assert.equal(
        resolverDestinatarioAutorizadoPruebas('cliente@example.com', null),
        null
    );
    assert.equal(
        resolverDestinatarioAutorizadoPruebas('otro@example.com', 'cliente@example.com'),
        null
    );
    assert.equal(resolverDestinatarioAutorizadoPruebas(null, 'cliente@example.com'), null);
    assert.equal(resolverDestinatarioAutorizadoPruebas('invalido', 'invalido'), null);
});

test('el transporte rechaza un destinatario no autorizado antes de conectarse a SMTP', async () => {
    const { enviarCorreoComprobante } = await import('../../src/utils/mail.js');

    const documentos = {
        ambiente: 1,
        destinatario: 'cliente@example.com',
        correoAutorizadoPruebas: null,
        claveAcceso: '1'.repeat(49),
        xmlAutorizado: '<prueba/>',
        ridePdf: Buffer.from('PDF ficticio')
    };

    for (const cambios of [
        {},
        { correoAutorizadoPruebas: 'otro@example.com' },
        { ambiente: 2, correoAutorizadoPruebas: 'cliente@example.com' },
        { destinatario: null, correoAutorizadoPruebas: null }
    ]) {
        await assert.rejects(
            enviarCorreoComprobante({ ...documentos, ...cambios }, {}),
            error => error.codigo === 'SMTP_DOCUMENTOS_INVALIDOS'
        );
    }
});
