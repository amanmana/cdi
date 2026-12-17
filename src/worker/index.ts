import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { Ai, D1Database, Fetcher, R2Bucket } from '@cloudflare/workers-types';
import { AuthUser } from './auth';

import authRoutes from './routes/auth';
import publicRoutes from './routes/public';
import jobRequestsRoutes from './routes/jobRequests';
import staffReportsRoutes from './routes/staffReports';
import adminRoutes from './routes/admin';
import directorRoutes from './routes/director';
import { notificationsRouter } from './routes/notifications';
import projectsRoutes from './routes/projects';
import aiRoutes from './routes/ai';

type Env = {
  Bindings: {
    DB: D1Database;
    ASSETS: Fetcher;
    R2: R2Bucket;
    AI: Ai;
  };
  Variables: {
    user: AuthUser;
  };
};

const app = new Hono<Env>();

// Enable CORS
app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  })
);

// Serve Avatars from Cloudflare R2
app.get('/api/media/avatar/:filename', async (c) => {
  const filename = c.req.param('filename');
  if (!filename) return c.text('Not found', 404);
  const cleanName = filename.replace(/[^a-zA-Z0-9_.-]/g, '');
  const object = await c.env.R2.get(`avatars/${cleanName}`);
  if (!object) {
    return c.text('Avatar not found', 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'public, max-age=604800, immutable');
  return new Response(object.body, { headers });
});

// Serve Dashboard & System Banners from Cloudflare R2
app.get('/api/media/banner/:filename', async (c) => {
  const filename = c.req.param('filename');
  if (!filename) return c.text('Not found', 404);
  const cleanName = filename.replace(/[^a-zA-Z0-9_.-]/g, '');
  const object = await c.env.R2.get(`banners/${cleanName}`);
  if (!object) {
    return c.text('Banner not found', 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', 'public, max-age=604800');
  return new Response(object.body, { headers });
});

// Serve Project Reference Attachments from Cloudflare R2
app.get('/api/media/attachment/:jobId/:filename', async (c) => {
  const jobId = c.req.param('jobId')?.replace(/[^0-9]/g, '');
  const filename = c.req.param('filename');
  if (!jobId || !filename) return c.text('Not found', 404);
  const cleanName = filename.replace(/[^a-zA-Z0-9_.-]/g, '');
  const object = await c.env.R2.get(`attachments/job-${jobId}/${cleanName}`);
  if (!object) {
    return c.text('Attachment not found', 404);
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('x-content-type-options', 'nosniff');
  headers.set('cache-control', 'private, max-age=86400');

  const contentType = headers.get('content-type') || 'application/octet-stream';
  const originalName = object.customMetadata?.originalName || cleanName;
  const isInlineSafe = contentType.startsWith('image/') || contentType === 'application/pdf' || contentType === 'text/plain';
  const forceDownload = c.req.query('download') === '1';
  const disposition = !forceDownload && isInlineSafe ? 'inline' : 'attachment';
  headers.set('content-disposition', `${disposition}; filename="${originalName.replace(/"/g, '')}"`);

  return new Response(object.body, { headers });
});

// Register API Endpoints
app.route('/api/auth', authRoutes);
app.route('/api/public', publicRoutes);
app.route('/api/job-requests', jobRequestsRoutes);
app.route('/api/staff', jobRequestsRoutes); // Alias for staff sub-tasks & helper routes
app.route('/api/reports', staffReportsRoutes);
app.route('/api/admin', adminRoutes);
app.route('/api/director', directorRoutes);
app.route('/api/notifications', notificationsRouter);
app.route('/api/projects', projectsRoutes);
app.route('/api/ai', aiRoutes);

// Health check
app.get('/api/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString(), env: 'Cloudflare Workers + D1 + R2' });
});

// SPA Fallback Routing: Serve index.html for non-API routes when refreshed (F5)
app.get('*', async (c) => {
  const url = new URL(c.req.url);
  if (url.pathname.startsWith('/api/')) {
    return c.json({ error: 'API route not found' }, 404);
  }
  if (c.env.ASSETS) {
    return c.env.ASSETS.fetch(new URL('/index.html', c.req.url));
  }
  return c.text('Not Found', 404);
});

export default app;
