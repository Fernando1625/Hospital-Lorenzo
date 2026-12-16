export const verificarEstado = (_req, res) => {
    return res.status(200).json({
        exito: true,
        mensaje: 'API Hospital-Lorenzo operativa',
        datos: {
            estado: 'operativo',
            fecha: new Date().toISOString()
        }
    });
};
