// Preserve the class exported by earlier frontend deployments without
// deleting any Durable Object data. The actual API is deployed separately.
export { FishbowlRoom } from './index.ts';

interface Env {
  ASSETS: Fetcher;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
