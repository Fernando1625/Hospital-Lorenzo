import { createServer } from 'node:http';

import app from './app.js';
import { env } from './config/env.js';
import { pool } from './database/pool.js';
import { verificarConexion } from './database/connection.js';

const servidor = createServer(app);

servidor.headersTimeout = 15000;

servidor.requestTimeout = 60000;

servidor.keepAliveTimeout = 5000;

let cerrando = false;

const cerrarServidor = async (senal, codigoSalida = 0) => {
    if (cerrando) {
        return;
    }

    cerrando = true;

    console.log(`Motivo del cierre: ${senal}`);
    console.log('Iniciando cierre controlado del backend...');

    const temporizador = setTimeout(() => {
        console.error('Tiempo limite de cierre excedido');

        servidor.closeAllConnections();

        process.exit(1);
    }, 10000);

    temporizador.unref();

    try {
        if (servidor.listening) {
            await new Promise((resolve, reject) => {
                servidor.close(error => {
                    if (error) {
                        reject(error);
                        return;
                    }

                    resolve();
                });
            });

            console.log('Servidor HTTP cerrado correctamente');
        }

        await pool.end();

        console.log('Pool de PostgreSQL cerrado correctamente');
        console.log('Backend finalizado correctamente');

        process.exitCode = codigoSalida;
    } catch (error) {
        console.error('Error durante el cierre del backend:', error.code ?? 'ERROR_CIERRE');

        process.exit(1);
    } finally {
        clearTimeout(temporizador);
    }
};

servidor.on('error', error => {
    console.error('Error del servidor HTTP:', error.code ?? 'ERROR_SERVIDOR');

    void cerrarServidor('ERROR_SERVIDOR', 1);
});

process.on('SIGINT', () => {
    void cerrarServidor('SIGINT');
});

process.on('SIGTERM', () => {
    void cerrarServidor('SIGTERM');
});

const iniciarServidor = async () => {
    try {
        console.log('Verificando conexion con PostgreSQL...');

        await verificarConexion();

        if (cerrando) {
            return;
        }

        console.log('Conexion con PostgreSQL establecida correctamente');

        servidor.listen(env.PORT, env.HOST, () => {
            console.log('API Hospital-Lorenzo iniciada correctamente');
            console.log(`Ambiente: ${env.NODE_ENV}`);
            console.log(`Servidor: http://${env.HOST}:${env.PORT}`);
        });
    } catch {
        console.error('No se pudo iniciar el backend de Hospital-Lorenzo');

        await cerrarServidor('ERROR_INICIO', 1);
    }
};

await iniciarServidor();
