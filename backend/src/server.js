import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import morgan from 'morgan';
import { connectDB } from './config/db.js';
import routes from './routes/index.js';
import { errorHandler, notFound } from './middleware/index.js';
import { ensureDefaults } from './bootstrap.js';

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is missing. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

const app = express();

const origins = (process.env.CLIENT_URL || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(compression()); // gzip API responses and the website files
// maxAge: browsers cache the CORS pre-check for 24h instead of sending it before every request
app.use(cors({ origin: origins.length ? origins : true, maxAge: 86400 }));
app.use(express.json({ limit: '5mb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));

app.use('/api', routes);

// Production: serve the built React app (frontend/dist) from this same server.
const webDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
if (fs.existsSync(path.join(webDir, 'index.html'))) {
  app.use(express.static(webDir, { maxAge: '1y', index: false }));
  // Any non-API GET (e.g. /invoices/123) gets index.html so React Router can handle it.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.set('Cache-Control', 'no-cache');
    res.sendFile(path.join(webDir, 'index.html'));
  });
}

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

connectDB()
  .then(ensureDefaults)
  .then(() => app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}/api`)))
  .catch((err) => {
    console.error('Failed to start server:', err.message);
    process.exit(1);
  });
