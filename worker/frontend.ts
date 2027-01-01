import { handleFeedback } from './feedback.ts';
import type { FeedbackEnv } from './feedback.ts';

// Preserve the class exported by earlier frontend deployments without
// deleting any Durable Object data. The actual API is deployed separately.
export { FishbowlRoom } from './index.ts';

interface Env extends FeedbackEnv {
  ASSETS: Fetcher;
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname === '/api/feedback') return handleFeedback(request, env);
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
