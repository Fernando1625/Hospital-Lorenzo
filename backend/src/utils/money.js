import { AppError } from '../errors/app.error.js';

const maximoCentavos = 99_999_999_999_999n;

const maximoPrecioUnitario = 999_999_999_999n;

const importeInvalido = () =>
    new AppError('El importe monetario no es valido', 422, 'IMPORTE_INVALIDO');

const validarCentavos = centavos => {
    if (typeof centavos !== 'bigint' || centavos < 0n || centavos > maximoCentavos) {
        throw importeInvalido();
    }

    return centavos;
};

export const convertirACentavos = valor => {
    const texto =
        typeof valor === 'number' && Number.isFinite(valor)
            ? String(valor)
            : typeof valor === 'string'
              ? valor
              : '';

    const coincidencia = /^(0|[1-9]\d{0,11})(?:\.(\d{1,2}))?$/.exec(texto);

    if (!coincidencia) {
        throw importeInvalido();
    }

    const entero = BigInt(coincidencia[1]);

    const decimal = BigInt((coincidencia[2] ?? '').padEnd(2, '0'));

    return validarCentavos(entero * 100n + decimal);
};

export const formatearCentavos = valor => {
    const centavos = validarCentavos(valor);

    const entero = centavos / 100n;
    const decimal = centavos % 100n;

    return `${entero}.${String(decimal).padStart(2, '0')}`;
};

export const sumarCentavos = (...valores) =>
    valores.reduce((total, valor) => validarCentavos(total + validarCentavos(valor)), 0n);

export const calcularSubtotalDetalle = (cantidad, precioUnitario) => {
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 2147483647) {
        throw new AppError('Cantidad incorrecta', 422, 'CANTIDAD_INVALIDA');
    }

    const precio = convertirACentavos(precioUnitario);

    if (precio === 0n || precio > maximoPrecioUnitario) {
        throw importeInvalido();
    }

    return validarCentavos(BigInt(cantidad) * precio);
};

export const calcularImpuesto = (baseCentavos, tarifa) => {
    const base = validarCentavos(baseCentavos);

    const coincidencia = /^(\d{1,3})(?:\.(\d{1,4}))?$/.exec(String(tarifa));

    if (!coincidencia) {
        throw new AppError('Tarifa de impuesto incorrecta', 422, 'TARIFA_INVALIDA');
    }

    const entero = BigInt(coincidencia[1]);

    const decimal = BigInt((coincidencia[2] ?? '').padEnd(4, '0'));

    const tarifaEscalada = entero * 10000n + decimal;

    const impuesto = (base * tarifaEscalada + 500000n) / 1000000n;

    return validarCentavos(impuesto);
};

export const calcularDetalleConDescuento = (cantidad, precioUnitario, descuento = 0) => {
    const bruto = calcularSubtotalDetalle(cantidad, precioUnitario);
    const montoDescuento = convertirACentavos(descuento);

    if (montoDescuento >= bruto) {
        throw new AppError(
            'El descuento debe ser inferior al importe del concepto',
            422,
            'DESCUENTO_INVALIDO'
        );
    }

    return {
        bruto,
        descuento: montoDescuento,
        subtotal: bruto - montoDescuento
    };
};
