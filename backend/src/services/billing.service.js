import { ROLES } from '../constants/roles.js';
import { AppError } from '../errors/app.error.js';
import { ejecutarTransaccion } from '../database/transaction.js';
import { cedulaValida } from '../utils/cedula.js';
import { buscarComprobanteProcesamiento } from '../repositories/sri.repository.js';

import { formaPagoCompatible, obtenerFormaPagoSriXml } from '../utils/sri-payment.js';

import {
    convertirACentavos,
    formatearCentavos,
    sumarCentavos,
    calcularDetalleConDescuento,
    calcularImpuesto
} from '../utils/money.js';

import { bloquearUsuario, buscarSesionActiva } from '../repositories/auth.repository.js';

import { bloquearAdministracion } from '../repositories/user.repository.js';

import * as repositorio from '../repositories/billing.repository.js';

const rolesFacturacion = [ROLES.ADMINISTRADOR, ROLES.FACTURACION];

const accesoDenegado = () =>
    new AppError('No tiene permisos para realizar esta operacion', 403, 'ACCESO_DENEGADO');

const facturaNoEncontrada = () =>
    new AppError('Factura no encontrada', 404, 'FACTURA_NO_ENCONTRADA');

const verificarPermisos = async (usuarioId, sesionId, roles, cliente) => {
    const usuario = await bloquearUsuario(usuarioId, cliente);

    if (!usuario || !usuario.estado || !roles.includes(usuario.rol)) {
        throw accesoDenegado();
    }

    const sesion = await buscarSesionActiva(sesionId, usuarioId, cliente);

    if (!sesion) {
        throw accesoDenegado();
    }

    return usuario;
};

const obtenerDatosFactura = async (id, cliente) => {
    const factura = await repositorio.buscarFactura(id, cliente);

    if (!factura) {
        throw facturaNoEncontrada();
    }

    const detalles = await repositorio.listarDetallesFactura(id, cliente);

    const impuestos = await repositorio.listarImpuestosFactura(id, cliente);

    const pago = await repositorio.buscarPagoFactura(id, cliente);

    const grupos = new Map();

    for (const impuesto of impuestos) {
        const registros = grupos.get(impuesto.detalleFacturaId) ?? [];

        registros.push(impuesto);

        grupos.set(impuesto.detalleFacturaId, registros);
    }

    return {
        ...factura,

        detalles: detalles.map(detalle => ({
            ...detalle,
            impuestos: grupos.get(detalle.id) ?? []
        })),

        pagos: pago ? [pago] : []
    };
};

const obtenerComprador = (datos, paciente) => {
    if (datos.comprador) {
        return datos.comprador;
    }

    if (!cedulaValida(paciente.cedula)) {
        throw new AppError(
            'La identificacion del comprador es incorrecta',
            422,
            'IDENTIFICACION_COMPRADOR_INVALIDA'
        );
    }

    return {
        nombre: `${paciente.nombres} ${paciente.apellidos}`,
        identificacion: paciente.cedula,
        tipoIdentificacion: 'CEDULA',
        direccion: paciente.direccion,
        correo: paciente.correo
    };
};

const calcularFactura = (detalles, catalogo) => {
    const impuestosPorId = new Map(catalogo.map(impuesto => [impuesto.id, impuesto]));

    let subtotalGeneral = 0n;
    let descuentosGenerales = 0n;
    let impuestosGenerales = 0n;

    const detallesCalculados = detalles.map(detalle => {
        const { subtotal, descuento } = calcularDetalleConDescuento(
            detalle.cantidad,
            detalle.precioUnitario,
            detalle.descuento ?? 0
        );

        if (detalle.impuestoIds.length !== 1) {
            throw new AppError(
                'Actualmente se admite una tarifa de IVA por detalle',
                422,
                'IMPUESTO_NO_SOPORTADO'
            );
        }

        const impuesto = impuestosPorId.get(detalle.impuestoIds[0]);

        if (!impuesto) {
            throw new AppError(
                'El impuesto no existe o no se encuentra vigente',
                422,
                'IMPUESTO_NO_VIGENTE'
            );
        }

        if (impuesto.codigo !== '2') {
            throw new AppError(
                'El tipo de impuesto no se encuentra soportado',
                422,
                'IMPUESTO_NO_SOPORTADO'
            );
        }

        const valor = calcularImpuesto(subtotal, impuesto.tarifa);

        subtotalGeneral = sumarCentavos(subtotalGeneral, subtotal);
        descuentosGenerales = sumarCentavos(descuentosGenerales, descuento);

        impuestosGenerales = sumarCentavos(impuestosGenerales, valor);

        return {
            descripcion: detalle.descripcion,
            cantidad: detalle.cantidad,

            precioUnitario: formatearCentavos(convertirACentavos(detalle.precioUnitario)),

            descuento: formatearCentavos(descuento),
            subtotal: formatearCentavos(subtotal),

            impuestos: [
                {
                    impuestoId: impuesto.id,
                    codigo: impuesto.codigo,
                    codigoPorcentaje: impuesto.codigoPorcentaje,
                    tarifa: impuesto.tarifa,
                    baseImponible: formatearCentavos(subtotal),
                    valor: formatearCentavos(valor)
                }
            ]
        };
    });

    sumarCentavos(subtotalGeneral, descuentosGenerales);
    const total = sumarCentavos(subtotalGeneral, impuestosGenerales);

    return {
        detalles: detallesCalculados,
        descuento: formatearCentavos(descuentosGenerales),
        subtotal: formatearCentavos(subtotalGeneral),
        impuestos: formatearCentavos(impuestosGenerales),
        total: formatearCentavos(total)
    };
};

export const listarFacturas = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, rolesFacturacion, cliente);

        const desplazamiento = (datos.pagina - 1) * datos.limite;

        const facturas = await repositorio.listarFacturas(
            datos.buscar,
            datos.estado,
            datos.pacienteId,
            datos.fechaDesde,
            datos.fechaHasta,
            datos.limite,
            desplazamiento,
            cliente
        );

        const total = await repositorio.contarFacturas(
            datos.buscar,
            datos.estado,
            datos.pacienteId,
            datos.fechaDesde,
            datos.fechaHasta,
            cliente
        );

        await repositorio.registrarAuditoriaFactura(usuarioId, null, 'CONSULTAR_FACTURAS', cliente);

        return {
            facturas,

            paginacion: {
                pagina: datos.pagina,
                limite: datos.limite,
                total,
                totalPaginas: Math.ceil(total / datos.limite)
            }
        };
    });
};

export const obtenerFactura = async (id, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, rolesFacturacion, cliente);

        const factura = await obtenerDatosFactura(id, cliente);

        await repositorio.registrarAuditoriaFactura(usuarioId, id, 'CONSULTAR_FACTURA', cliente);

        return factura;
    });
};

export const obtenerImpuestos = async (usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await verificarPermisos(usuarioId, sesionId, rolesFacturacion, cliente);

        const momento = await repositorio.obtenerMomentoEmision(cliente);

        const impuestos = await repositorio.buscarImpuestosVigentes(null, momento.fecha, cliente);

        return impuestos.filter(impuesto => impuesto.codigo === '2');
    });
};

export const registrarFactura = async (datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);

        await verificarPermisos(usuarioId, sesionId, rolesFacturacion, cliente);

        const paciente = await repositorio.buscarPacienteFacturacion(datos.pacienteId, cliente);

        if (!paciente) {
            throw new AppError('Paciente no encontrado', 404, 'PACIENTE_NO_ENCONTRADO');
        }

        if (!paciente.estado) {
            throw new AppError('El paciente se encuentra inactivo', 409, 'PACIENTE_INACTIVO');
        }

        if (datos.atencionId !== null) {
            const atencion = await repositorio.buscarAtencionFacturable(datos.atencionId, cliente);

            if (!atencion) {
                throw new AppError('Atencion no encontrada', 404, 'ATENCION_NO_ENCONTRADA');
            }

            if (atencion.pacienteId !== paciente.id) {
                throw new AppError(
                    'La atencion no corresponde al paciente',
                    409,
                    'ATENCION_INCOMPATIBLE'
                );
            }

            if (atencion.citaId !== null && atencion.estadoCita !== 'Atendida') {
                throw new AppError(
                    'La cita vinculada no ha finalizado',
                    409,
                    'ATENCION_NO_FINALIZADA'
                );
            }

            const existente = await repositorio.buscarFacturaPorAtencion(atencion.id, cliente);

            if (existente) {
                throw new AppError(
                    'La atencion ya se encuentra facturada',
                    409,
                    'ATENCION_YA_FACTURADA'
                );
            }
        }

        const comprador = obtenerComprador(datos, paciente);

        const momento = await repositorio.obtenerMomentoEmision(cliente);

        const impuestoIds = [...new Set(datos.detalles.flatMap(detalle => detalle.impuestoIds))];

        const catalogo = await repositorio.buscarImpuestosVigentes(
            impuestoIds,
            momento.fecha,
            cliente
        );

        const calculos = calcularFactura(datos.detalles, catalogo);

        const descripcion =
            calculos.detalles.length === 1
                ? calculos.detalles[0].descripcion
                : `Servicios hospitalarios (${calculos.detalles.length} conceptos)`;

        const factura = await repositorio.crearFactura(
            {
                pacienteId: paciente.id,
                atencionId: datos.atencionId,
                pacienteNombre: `${paciente.nombres} ${paciente.apellidos}`,
                pacienteCedula: paciente.cedula,
                comprador,
                fechaEmision: momento.fechaEmision,
                descripcion,
                subtotal: calculos.subtotal,
                impuestos: calculos.impuestos,
                total: calculos.total,
                descuento: calculos.descuento
            },
            cliente
        );

        for (const detalle of calculos.detalles) {
            const registro = await repositorio.crearDetalleFactura(factura.id, detalle, cliente);

            if (convertirACentavos(registro.subtotal) !== convertirACentavos(detalle.subtotal)) {
                throw new Error('El subtotal calculado no coincide con PostgreSQL');
            }

            for (const impuesto of detalle.impuestos) {
                await repositorio.crearImpuestoDetalle(registro.id, impuesto, cliente);
            }
        }

        await repositorio.registrarAuditoriaFactura(
            usuarioId,
            factura.id,
            'REGISTRAR_FACTURA',
            cliente
        );

        return obtenerDatosFactura(factura.id, cliente);
    });
};

export const registrarPago = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);

        await verificarPermisos(usuarioId, sesionId, rolesFacturacion, cliente);

        const factura = await repositorio.bloquearFactura(id, cliente);

        if (!factura) {
            throw facturaNoEncontrada();
        }

        if (factura.estado === 'Anulada') {
            throw new AppError('No se puede pagar una factura anulada', 409, 'FACTURA_ANULADA');
        }

        const existente = await repositorio.buscarPagoFactura(id, cliente);

        if (factura.estado === 'Pagada' || existente) {
            throw new AppError('La factura ya tiene un pago registrado', 409, 'FACTURA_YA_PAGADA');
        }

        if (datos.formaPago === 'tarjeta' && /\d(?:[ -]?\d){12}/.test(datos.referencia ?? '')) {
            throw new AppError(
                'Ingrese la referencia de autorizacion, no el numero de tarjeta',
                422,
                'REFERENCIA_TARJETA_INVALIDA'
            );
        }

        if (factura.comprobanteId !== null) {
            const comprobante = await buscarComprobanteProcesamiento(
                factura.comprobanteId,
                cliente
            );

            const formaPagoSri = obtenerFormaPagoSriXml(comprobante?.xmlGenerado);

            if (
                !formaPagoCompatible(datos.formaPago, formaPagoSri) ||
                (datos.formaPago === 'tarjeta' && datos.formaPagoSri !== formaPagoSri) ||
                (datos.formaPagoSri !== undefined && datos.formaPagoSri !== formaPagoSri)
            ) {
                throw new AppError(
                    'El pago no coincide con la forma declarada en el comprobante',
                    409,
                    'FORMA_PAGO_SRI_INCOMPATIBLE'
                );
            }
        }

        const monto = formatearCentavos(convertirACentavos(factura.total));

        const tieneNotaCredito = await repositorio.existeNotaCreditoConReserva(factura.id, cliente);

        if (tieneNotaCredito) {
            throw new AppError(
                'La factura tiene una nota de credito que requiere conciliacion financiera',
                409,
                'FACTURA_CON_NOTA_CREDITO'
            );
        }

        const pago = await repositorio.crearPago(id, datos, monto, cliente);

        const actualizada = await repositorio.marcarFacturaPagada(id, cliente);

        if (!actualizada) {
            throw new AppError(
                'No fue posible actualizar el estado de la factura',
                409,
                'ESTADO_FACTURA_INVALIDO'
            );
        }

        await repositorio.registrarAuditoriaFactura(usuarioId, id, 'REGISTRAR_PAGO', cliente);

        return {
            factura: actualizada,
            pago
        };
    });
};

export const anularFactura = async (id, datos, usuarioId, sesionId) => {
    return ejecutarTransaccion(async cliente => {
        await bloquearAdministracion(cliente);

        await verificarPermisos(usuarioId, sesionId, [ROLES.ADMINISTRADOR], cliente);

        const factura = await repositorio.bloquearFactura(id, cliente);

        if (!factura) {
            throw facturaNoEncontrada();
        }

        if (factura.estado !== 'Pendiente') {
            throw new AppError(
                'La factura no se encuentra pendiente',
                409,
                'ESTADO_FACTURA_INVALIDO'
            );
        }

        const pago = await repositorio.buscarPagoFactura(id, cliente);

        if (pago) {
            throw new AppError('La factura tiene un pago registrado', 409, 'FACTURA_CON_PAGO');
        }

        if (factura.comprobanteId !== null) {
            throw new AppError(
                'La factura requiere el procedimiento tributario correspondiente',
                409,
                'COMPROBANTE_ASOCIADO'
            );
        }

        const resultado = await repositorio.anularFacturaPendiente(id, datos.motivo, cliente);

        if (!resultado) {
            throw new AppError('No fue posible anular la factura', 409, 'ESTADO_FACTURA_INVALIDO');
        }

        await repositorio.registrarAuditoriaFactura(usuarioId, id, 'ANULAR_FACTURA', cliente);

        return resultado;
    });
};
