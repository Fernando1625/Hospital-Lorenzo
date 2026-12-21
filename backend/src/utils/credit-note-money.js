import { AppError } from '../errors/app.error.js';

import { convertirACentavos, formatearCentavos } from './money.js';

const errorCredito = mensaje => new AppError(mensaje, 409, 'NOTA_CREDITO_VALORES_INVALIDOS');

const calcularIva = (base, tarifa) => {
    const texto = String(tarifa);

    if (!/^\d+(?:\.\d{1,4})?$/.test(texto)) {
        throw errorCredito('La tarifa original no es valida');
    }

    const [entero, decimal = ''] = texto.split('.');

    const tasa = BigInt(entero) * 10000n + BigInt(decimal.padEnd(4, '0'));

    return (base * tasa + 500000n) / 1000000n;
};

export const calcularNotaCredito = (solicitudes, detallesOriginales, impuestosOriginales) => {
    const mapa = new Map(detallesOriginales.map(detalle => [detalle.id, detalle]));

    let subtotal = 0n;
    let impuestos = 0n;

    const detalles = solicitudes.map(solicitud => {
        const original = mapa.get(solicitud.detalleId);

        if (!original) {
            throw errorCredito('El detalle no pertenece a la factura original');
        }

        const cantidadOriginal = BigInt(original.cantidad);

        const cantidadAcreditada = BigInt(original.cantidadAcreditada);

        const cantidad = BigInt(solicitud.cantidad);

        const cantidadDisponible = cantidadOriginal - cantidadAcreditada;

        if (cantidadAcreditada < 0n || cantidad <= 0n || cantidad > cantidadDisponible) {
            throw errorCredito('La cantidad supera el saldo disponible para acreditar');
        }

        const precio = convertirACentavos(original.precioUnitario);

        const baseOriginal = precio * cantidadOriginal;

        const baseAcreditada = precio * cantidadAcreditada;

        const base = precio * cantidad;

        if (convertirACentavos(original.subtotal) !== baseOriginal) {
            throw errorCredito('El subtotal de la factura original es inconsistente');
        }

        const impuestosDetalle = impuestosOriginales.filter(
            impuesto => impuesto.detalleFacturaId === original.id
        );

        if (impuestosDetalle.length !== 1 || impuestosDetalle[0].codigo !== '2') {
            throw errorCredito('El detalle contiene impuestos no compatibles');
        }

        const impuesto = impuestosDetalle[0];

        if (
            convertirACentavos(impuesto.baseImponible) !== baseOriginal ||
            convertirACentavos(impuesto.baseAcreditada) !== baseAcreditada
        ) {
            throw errorCredito('La base imponible original es inconsistente');
        }

        const iva = calcularIva(base, impuesto.tarifa);

        const ivaDisponible =
            convertirACentavos(impuesto.valor) - convertirACentavos(impuesto.valorAcreditado);

        const baseRestante = precio * (cantidadDisponible - cantidad);

        const ivaRestante = calcularIva(baseRestante, impuesto.tarifa);

        if (ivaDisponible < 0n || iva > ivaDisponible || iva + ivaRestante !== ivaDisponible) {
            throw errorCredito(
                'La cantidad solicitada genera una diferencia de redondeo. Acredite otra cantidad o el saldo completo'
            );
        }

        subtotal += base;
        impuestos += iva;

        return {
            detalleFacturaId: original.id,
            descripcion: original.descripcion,
            cantidad: solicitud.cantidad,
            precioUnitario: formatearCentavos(precio),
            subtotal: formatearCentavos(base),

            impuestos: [
                {
                    impuestoId: impuesto.impuestoId,
                    codigo: impuesto.codigo,
                    codigoPorcentaje: impuesto.codigoPorcentaje,
                    tarifa: impuesto.tarifa,
                    baseImponible: formatearCentavos(base),
                    valor: formatearCentavos(iva)
                }
            ]
        };
    });

    return {
        detalles,
        subtotal: formatearCentavos(subtotal),
        impuestos: formatearCentavos(impuestos),
        total: formatearCentavos(subtotal + impuestos)
    };
};
