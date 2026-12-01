import { DurableObject } from 'cloudflare:workers';
import { httpServerHandler } from 'cloudflare:node';
import studio from '../studio-server.cjs';
import providers from '../model-provider.cjs';
import { StudioStore } from './studio-store.mjs';

const studioRoutes = new Set(['/api/status', '/api/til', '/api/til/new', '/api/til/cancel', '/api/readback']);

export class MidnightStudio extends DurableObject {
  fetch(request) {
    const url = new URL(request.url);
    if (!this.env.NEBIUS_API_KEY || !this.env.MIDNIGHT_SESSION_SECRET || this.env.MIDNIGHT_SESSION_SECRET.length < 32) {
      return Response.json({ ready: false, error: 'The studio is setting up its model service.' }, { status: 503 });
    }

    if (!this.handler) {
      const config = studio.configuration({ ...this.env, MIDNIGHT_ORIGIN: url.origin });
      const store = new StudioStore(this.ctx.storage, config.hourly);
      const reader = providers.nebiusReader({
        model: config.model,
        inductionModel: this.env.MIDNIGHT_INDUCTION_MODEL,
        token: this.env.NEBIUS_API_KEY,
        openrouter: providers.openrouterBackup(this.env),
        primaryTimeoutMs: config.primaryTimeoutMs,
        reserveFallback: () => store.take('model'),
        // Reject redirects in the reader without forwarding its authorization header.
        fetchImpl: (url, init) => fetch(url, { ...init, redirect: 'manual' }),
      });
      this.handler = httpServerHandler(studio.makeServer(reader, config.origin, {
        ...config,
        caseStore: store,
        budget: store,
        addressFor: req => req.headers['cf-connecting-ip'],
      }));
    }

    const headers = new Headers(request.headers);
    headers.set('host', url.host);
    return this.handler.fetch(new Request(request, { headers }));
  }
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (env.MIDNIGHT_PUBLIC_ORIGIN && url.origin !== env.MIDNIGHT_PUBLIC_ORIGIN) {
      return new Response('Not found.', { status: 404 });
    }
    if (studioRoutes.has(url.pathname)) return env.STUDIO.getByName('midnight-studio').fetch(request);
    if (url.pathname === '/') {
      url.pathname = '/rehearsal.html';
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
