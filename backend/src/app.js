import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env.js';
import { openapi } from './docs/openapi.js';

import rutas from './routes/index.js';

import { registrarSolicitud } from './middlewares/request.middleware.js';

import { rutaNoEncontrada } from './middlewares/not-found.middleware.js';

import { manejarError } from './middlewares/error.middleware.js';

const app = express();

app.set('trust proxy', env.TRUST_PROXY_HOPS);

app.disable('x-powered-by');
app.disable('etag');

app.use(registrarSolicitud);

app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');

    return next();
});

app.use(helmet());

app.use(
    cors({
        origin: env.CORS_ORIGIN,

        exposedHeaders: [
            'X-Request-ID',
            'RateLimit',
            'RateLimit-Policy',
            'Retry-After',
            'Content-Disposition'
        ]
    })
);

app.use(
    express.json({
        limit: '100kb'
    })
);

if (env.NODE_ENV === 'development') {
    app.get('/api/docs/openapi.json', (_req, res) => {
        return res.json(openapi);
    });

    app.use(
        '/api/docs',
        swaggerUi.serve,
        swaggerUi.setup(openapi, {
            customSiteTitle: 'Hospital-Lorenzo | API REST',

            swaggerOptions: {
                persistAuthorization: false,
                validatorUrl: null
            }
        })
    );
}

app.use('/api/v1', rutas);

app.use(rutaNoEncontrada);

app.use(manejarError);

export default app;
