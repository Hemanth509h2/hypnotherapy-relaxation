// Website Worker. Pages and files come straight from static assets; only /api/*
// runs this code, which hands the request to the API Worker.
interface Env {
  API: { fetch(req: Request): Promise<Response> }
  ASSETS: { fetch(req: Request): Promise<Response> }
}

export default {
  fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url)
    if (url.pathname.startsWith('/api/')) return env.API.fetch(req)
    return env.ASSETS.fetch(req)
  },
}
