# Zailux Stripe Worker — Sandbox Deployment

This Worker is separate from the existing `zailux-form-connector`. Do not replace or overwrite the enquiry-form Worker.

## Current scope

- Uses the Stripe **Zailux sandbox** catalogue and test Price IDs.
- Creates hosted Stripe Checkout Sessions for AI Receptionist, AI Sales Rep, Complete Package and Business Growth Suite.
- Automatically selects GBP, AUD, USD or EUR from the visitor's country unless the website passes the customer's manual currency selection.
- Applies a seven-day free trial to AI Receptionist, AI Sales Rep and Complete Package. Business Growth Suite has no trial configured.
- Collects a payment method during trial signup.
- Adds the one-time setup fee to the first post-trial subscription invoice, only for the three AI service plans. It does this from the `invoice.created` webhook while that invoice is still a draft.
- Does **not** enable Stripe Tax.
- Does not yet connect Stripe events to Zailux account provisioning, GoHighLevel, customer login or an automated customer portal.

## Deploy a separate Cloudflare Worker

Create a new Worker named `zailux-stripe-api` and use `workers/stripe/index.js` as its entrypoint. Keep it separate from `zailux-form-connector`.

Set these Worker secrets (never put them in GitHub or website JavaScript):

- `STRIPE_SECRET_KEY`: the **test-mode** secret key for the Zailux sandbox account.
- `STRIPE_WEBHOOK_SECRET`: the signing secret generated for the Stripe test-mode webhook endpoint after the Worker has been deployed.

Set these optional Worker variables:

- `ALLOWED_ORIGINS`: `https://zailux.ai,https://www.zailux.ai`
- `STRIPE_API_VERSION`: `2026-11-18.endive`

With Wrangler, the basic deployment sequence is:

```bash
npx wrangler login
npx wrangler deploy workers/stripe/index.js --name zailux-stripe-api --compatibility-date 2026-12-15
npx wrangler secret put STRIPE_SECRET_KEY --name zailux-stripe-api
npx wrangler secret put STRIPE_WEBHOOK_SECRET --name zailux-stripe-api
```

Set `ALLOWED_ORIGINS` and `STRIPE_API_VERSION` as Worker variables in the Cloudflare dashboard (or with Wrangler vars). Use the Worker URL Cloudflare assigns, for example `https://zailux-stripe-api.<your-workers-subdomain>.workers.dev`.

## Configure the Stripe test webhook

In the Stripe Dashboard, make sure **test mode** is selected for the Zailux sandbox account. Add a webhook endpoint:

`https://zailux-stripe-api.<your-workers-subdomain>.workers.dev/webhook`

Subscribe to:

- `invoice.created`

Copy the signing secret that Stripe displays and save it as the Cloudflare secret `STRIPE_WEBHOOK_SECRET`.

Stripe sends `invoice.created` while the invoice is still draft and gives the integration a window to add the setup fee before automatic finalisation. The Worker checks that the invoice is the first subscription-cycle invoice and that the subscription still has a setup fee pending. It uses an idempotency key to avoid duplicate setup-fee line items when Stripe retries a webhook.

## Test the Worker

Check health:

```bash
curl https://zailux-stripe-api.<your-workers-subdomain>.workers.dev/health
```

Create a sandbox Checkout Session:

```bash
curl -X POST https://zailux-stripe-api.<your-workers-subdomain>.workers.dev/create-checkout-session \
  -H 'Origin: https://zailux.ai' \
  -H 'Content-Type: application/json' \
  -d '{"plan":"ai_receptionist","currency":"gbp","email":"test@example.com"}'
```

Supported plan keys:

- `ai_receptionist`
- `ai_sales_rep`
- `complete_package`
- `business_growth_suite`

Supported currency values: `gbp`, `aud`, `usd`, `eur`.

Use Stripe test card details only. Verify the seven-day trial, first subscription invoice, setup-fee line item on the first post-trial invoice, cancellation during trial and failed-payment handling. Do not switch the Worker to a live Stripe key during testing.

## Remaining integration work

1. Deploy this Worker and record its actual URL.
2. Add the Worker URL to the relevant website pricing buttons and connect the site's currency selector to the Checkout request.
3. Add subscription lifecycle handling and Zailux customer onboarding/provisioning.
4. Configure a customer portal after a secure customer-authentication route is available.
5. Add the Tools & Add-ons catalogue and decide how usage above included call minutes will be measured and billed.
6. Before live payments, verify the legal merchant details and review VAT registration obligations. The current setup deliberately leaves automatic tax off.


## Public endpoint protection

Before adding the Worker URL to the public website, create a Cloudflare rate-limiting rule for `/create-checkout-session` to reduce automated session spam. Keep the allowed-origin list restricted to the Zailux website domains. The origin check is a browser CORS control, not authentication, so the rate-limit rule is an additional safeguard.
