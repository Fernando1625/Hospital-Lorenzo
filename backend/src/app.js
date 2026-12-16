import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

import { env } from './config/env.js';
import rutas from './routes/index.js';

import { rutaNoEncontrada } from './middlewares/not-found.middleware.js';
import { manejarError } from './middlewares/error.middleware.js';

const app = express();

app.disable('x-powered-by');

app.use(helmet());

app.use(
    cors({
        origin: env.CORS_ORIGIN
    })
);

app.use(
    express.json({
        limit: '100kb'
    })
);

app.use('/api/v1', rutas);

app.use(rutaNoEncontrada);

app.use(manejarError);

export default app;
