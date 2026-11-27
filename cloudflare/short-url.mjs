export default {
  fetch(request, env) {
    const publicUrl = new URL(request.url);
    if (env.PUBLIC_ORIGIN && publicUrl.origin !== env.PUBLIC_ORIGIN) {
      if (!['GET', 'HEAD'].includes(request.method)) {
        return Response.json({ error: 'Use the public game address.' }, { status: 403 });
      }
      const destination = new URL(env.PUBLIC_ORIGIN);
      destination.pathname = publicUrl.pathname;
      destination.search = publicUrl.search;
      return Response.redirect(destination, 308);
    }
    if (publicUrl.protocol === 'http:') {
      publicUrl.protocol = 'https:';
      return Response.redirect(publicUrl, 308);
    }

    const origin = request.headers.get('origin');
    if (request.method === 'POST' && origin !== publicUrl.origin) {
      return Response.json({ error: 'Use the director console.' }, { status: 403 });
    }

    const backend = new URL(env.GAME_ORIGIN || env.PUBLIC_ORIGIN);
    const url = new URL(request.url);
    url.protocol = backend.protocol;
    url.host = backend.host;
    const headers = new Headers(request.headers);
    headers.set('host', backend.host);
    if (origin === publicUrl.origin) headers.set('origin', backend.origin);
    return env.GAME.fetch(new Request(url, new Request(request, { headers })));
  },
};
