# Homepage feedback

The homepage community footer opens an accessible feedback dialog and links to the GitHub repository. Submissions go to the frontend Worker at `POST /api/feedback`; the multiplayer Worker is unchanged. Cloudflare Email Service sends the feedback to the two maintainers, with an optional Reply-To address.

## Configure Cloudflare (production)

1. Select the Cloudflare account hosting the `house-party-games` Worker.
2. In **Compute → Email Service → Email Routing → Destination Addresses**, add each maintainer's inbox. Each owner must open Cloudflare's verification email and confirm the address. Both must show as verified.
3. In **Compute → Email Service → Email Sending**, onboard a domain managed by Cloudflare DNS and wait for its sender authentication to become active. Use a sender such as `feedback@your-domain.example`. The Gmail addresses are destinations, not the sender, and the `workers.dev` hostname is not a domain you control.
4. In **Workers & Pages → house-party-games → Settings → Variables and Secrets**, set these as Worker secrets (not frontend build variables):
   - `FEEDBACK_FROM`: your onboarded sender address.
   - `FEEDBACK_RECIPIENTS`: exactly two distinct, verified inboxes, comma-separated (e.g. `dev1@example.net,dev2@example.net`).
5. Deploy the frontend Worker after merging or fast-forwarding the release branch. The checked-in `wrangler.jsonc` already declares the `FEEDBACK_EMAIL` email binding, `FEEDBACK_RATE_LIMIT` rate limiter and selective Worker-first routing for the feedback endpoint. The recipients are intentionally not committed to source.
6. Open the deployed homepage, submit a test message, and confirm that both inboxes receive it. Check Cloudflare Email Service activity and Worker logs if delivery fails. Provider acceptance is not a guarantee of inbox delivery.

On Workers Free, sending to verified destination addresses is free; arbitrary-recipient sending needs Workers Paid. No Gmail app passwords, SMTP credentials, third-party mail API keys, or D1 database are needed.

Official docs: [Destination addresses](https://developers.cloudflare.com/email-service/configuration/destination-addresses/), [Onboard domain and send email](https://developers.cloudflare.com/email-service/get-started/send-emails/), [Worker email bindings](https://developers.cloudflare.com/email-service/api/send-emails/workers-api/).

## Local development

`npm test` covers the API with an in-memory fake email binding. To exercise the homepage and endpoint together, run `npm run build` and then `npx wrangler dev --config wrangler.jsonc --local`. Supply dummy local values for both secrets in an ignored `.dev.vars` file:

```dotenv
FEEDBACK_FROM=feedback@example.com
FEEDBACK_RECIPIENTS=dev1@example.net,dev2@example.net
```

Local Wrangler simulates email sending; it does not send real mail by default. Do not add remote bindings for routine tests.

## Security and limitations

The endpoint only accepts same-origin JSON POST requests; it bounds the request body, validates feedback fields, checks a hidden honeypot and rate-limits submissions by the Cloudflare-provided client IP (six requests per minute per Cloudflare location, approximately). The handler ignores client-supplied sender or recipient fields. Anonymous submissions use no database, account or persistent feedback log. Email is sent as plain text; sender and recipients are server configuration. A missing binding/secret, rate limiting, or mail-provider error never returns success to the user.

Rate limiting is not a substitute for bot verification: if feedback spam becomes a problem, add Turnstile and stronger global throttling. If durable, retryable delivery is required later, persist feedback in D1 or a queue.
