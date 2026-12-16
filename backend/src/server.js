import { createServer } from 'node:http';

import app from './app.js';
import { env } from './config/env.js';

const servidor = createServer(app);

let cerrando = false;

servidor.on('error', error => {
    console.error('No se pudo iniciar o mantener el servidor:', error.code ?? 'ERROR_SERVIDOR');

    process.exitCode = 1;
});

servidor.listen(env.PORT, env.HOST, () => {
    console.log('API Hospital-Lorenzo iniciada correctamente');
    console.log(`Ambiente: ${env.NODE_ENV}`);
    console.log(`Servidor: http://${env.HOST}:${env.PORT}`);
});

const cerrarServidor = senal => {
    if (cerrando) {
        return;
    }

    cerrando = true;

    console.log(`Senal recibida: ${senal}`);
    console.log('Cerrando servidor HTTP...');

    const temporizador = setTimeout(() => {
        servidor.closeAllConnections();
        process.exit(1);
    }, 10000);

    temporizador.unref();

    servidor.close(error => {
        clearTimeout(temporizador);

        if (error) {
            console.error('Error durante el cierre del servidor');
            process.exitCode = 1;
            return;
        }

        console.log('Servidor cerrado correctamente');
    });
};

process.on('SIGINT', () => cerrarServidor('SIGINT'));
process.on('SIGTERM', () => cerrarServidor('SIGTERM'));
