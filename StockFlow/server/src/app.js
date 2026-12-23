import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import routes from './routes/index.js';
import { errorHandler } from './middleware/error.middleware.js';
import { ApiError } from './utils/ApiError.js';

const app = express();

// 1. Security Middleware
app.use(helmet());

// 2. CORS Configuration for React Frontend
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g., mobile apps, curl, Postman) in development
      if (!origin || origin === env.CORS_ORIGIN) {
        callback(null, true);
      } else {
        callback(new ApiError(403, `CORS blocked for origin: ${origin}`));
      }
    },
    credentials: true, // Allow cookies and authorization headers
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-business-id', 'X-XSRF-TOKEN'],
  })
);

// 3. Request Logging
if (env.NODE_ENV !== 'test') {
  app.use(morgan(env.NODE_ENV === 'development' ? 'dev' : 'combined'));
}

// 4. Request Body & Cookie Parsers
app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: true, limit: '16kb' }));
app.use(cookieParser(env.COOKIE_SECRET));

// 5. Mount API Routes (/api)
app.use('/api', routes);

// 6. Catch-all for undefined routes
app.all('*', (req, res, next) => {
  next(new ApiError(404, `Cannot find route ${req.method} ${req.originalUrl} on this server`));
});

// 7. Centralized Global Error Handler
app.use(errorHandler);

export default app;
