/**
 * Zailux Stripe API Worker
 * Deploy as a SEPARATE Cloudflare Worker. Do not replace zailux-form-connector.
 *
 * Required Worker secrets:
 *   STRIPE_SECRET_KEY
 *   STRIPE_WEBHOOK_SECRET
 *
 * Optional Worker variables:
 *   ALLOWED_ORIGINS (comma-separated; defaults to zailux.ai origins)
 *   STRIPE_API_VERSION (defaults to 2026-11-18.endive)
 *
 * Routes: GET /health, POST /create-checkout-session, POST /webhook
 * Stripe tax is deliberately not enabled.
 */
const API_VERSION = "2026-11-18.endive";
const DEFAULT_ORIGINS = ["https://zailux.ai", "https://www.zailux.ai"];

const PRICE_IDS = {
  ai_receptionist: {
    aud: "price_1UmpBWEiKfd0wPb8U2jc7vF1",
    eur: "price_1UmpBXEiKfd0wPb8DMUa1ZNL",
    gbp: "price_1UmpBZEiKfd0wPb84kbHL3mY",
    usd: "price_1UmpBbEiKfd0wPb8eueffKgu"
  },
  ai_sales_rep: {
    aud: "price_1UmpBcEiKfd0wPb8kEccyjEF",
    eur: "price_1UmpBeEiKfd0wPb8y3UZaEuh",
    gbp: "price_1UmpBgEiKfd0wPb8YgItqA7H",
    usd: "price_1UmpBiEiKfd0wPb8MfDZI3fF"
  },
  complete_package: {
    aud: "price_1UmpBjEiKfd0wPb8fzrW8GwC",
    eur: "price_1UmpBlEiKfd0wPb8mYVLAPUf",
    gbp: "price_1UmpBmEiKfd0wPb8L7Zz5pqK",
    usd: "price_1UmpBoEiKfd0wPb8rRxhpKdi"
  },
  business_growth_suite: {
    aud: "price_1UmpBqEiKfd0wPb8orv5fqjL",
    eur: "price_1UmpBsEiKfd0wPb8Blbigdnz",
    gbp: "price_1UmpBuEiKfd0wPb8pPYCJ3xl",
    usd: "price_1UmpBvEiKfd0wPb8R57XCrK3"
  }
};

const SETUP_FEES = {
  aud: "price_1UmpBxEiKfd0wPb8iplXRjrg",
  eur: "price_1UmpByEiKfd0wPb8mEyHcfEW",
  gbp: "price_1UmpC0EiKfd0wPb81TZxzz3w",
  usd: "price_1UmpC2EiKfd0wPb85LjU65TB"
};

const PLANS = {
  ai_receptionist: { trialDays: 7, setupFee: true },
  ai_sales_rep: { trialDays: 7, setupFee: true },
  complete_package: { trialDays: 7, setupFee: true },
  business_growth_suite: { trialDays: 0, setupFee: false }
};

const COUNTRY_CURRENCY = {
  GB: "gbp", AU: "aud", US: "usd",
  AT: "eur", BE: "eur", CY: "eur", DE: "eur", EE: "eur", ES: "eur",
  FI: "eur", FR: "eur", GR: "eur", HR: "eur", IE: "eur", IT: "eur",
  LT: "eur", LU: "eur", LV: "eur", MT: "eur", NL: "eur", PT: "eur",
  SI: "eur", SK: "eur", AD: "eur", MC: "eur", SM: "eur", VA: "eur",
  ME: "eur", XK: "eur"
};

function allowedOrigins(env) {
  const values = (env.ALLOWED_ORIGINS || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean);
  return new Set(values.length ? values : DEFAULT_ORIGINS);
}

function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const headers = {
    "Vary": "Origin",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400"
  };
  if (allowedOrigins(env).has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function reply(request, env, data, status) {
  return new Response(JSON.stringify(data), {
    status: status || 200,
    headers: Object.assign({ "Content-Type": "application/json; charset=utf-8" }, cors(request, env))
  });
}

function appendForm(form, key, value) {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    value.forEach(function (item, index) { appendForm(form, key + "[" + index + "]", item); });
  } else if (typeof value === "object") {
    Object.keys(value).forEach(function (child) {
      appendForm(form, key ? key + "[" + child + "]" : child, value[child]);
    });
  } else {
    form.append(key, String(value));
  }
}

async function stripe(env, method, path, data, idempotencyKey) {
  if (!env.STRIPE_SECRET_KEY) throw new Error("STRIPE_SECRET_KEY is not configured.");
  const headers = {
    Authorization: "Bearer " + env.STRIPE_SECRET_KEY,
    "Stripe-Version": env.STRIPE_API_VERSION || API_VERSION
  };
  let body;
  if (data && method !== "GET") {
    headers["Content-Type"] = "application/x-www-form-urlencoded";
    const form = new URLSearchParams();
    Object.keys(data).forEach(function (key) { appendForm(form, key, data[key]); });
    body = form.toString();
  }
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const response = await fetch("https://api.stripe.com/v1" + path, { method: method, headers: headers, body: body });
  const result = await response.json().catch(function () { return {}; });
  if (!response.ok) throw new Error(result && result.error && result.error.message ? result.error.message : "Stripe API request failed.");
  return result;
}

function normalCurrency(value) {
  const valueLower = String(value || "").toLowerCase();
  return ["aud", "eur", "gbp", "usd"].includes(valueLower) ? valueLower : null;
}

function emailIsValid(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function letters(count) {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  const bytes = new Uint8Array(count);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, function (n) { return alphabet[n % alphabet.length]; }).join("");
}

async function createCheckout(request, env) {
  if (!allowedOrigins(env).has(request.headers.get("Origin") || "")) {
    return reply(request, env, { error: "Origin not allowed." }, 403);
  }

  let input;
  try { input = await request.json(); }
  catch (_) { return reply(request, env, { error: "Request body must be valid JSON." }, 400); }

  const plan = String(input && input.plan || "").trim();
  const config = PLANS[plan];
  if (!config) return reply(request, env, { error: "Unknown Zailux plan." }, 400);

  // Currency override is a customer display preference, not a tax-location determination.
  const currency = input && input.currency
    ? normalCurrency(input.currency)
    : (COUNTRY_CURRENCY[String(request.cf && request.cf.country || "").toUpperCase()] || "gbp");
  if (!currency) return reply(request, env, { error: "Choose GBP, AUD, USD or EUR." }, 400);

  const priceId = PRICE_IDS[plan] && PRICE_IDS[plan][currency];
  if (!priceId) return reply(request, env, { error: "Price not configured for this plan/currency." }, 500);

  const email = input && typeof input.email === "string" ? input.email.trim() : "";
  if (email && !emailIsValid(email)) return reply(request, env, { error: "Please provide a valid email address." }, 400);

  const metadata = {
    zailux_plan: plan,
    zailux_currency: currency,
    zailux_setup_fee_pending: config.setupFee ? "true" : "false",
    zailux_source: "zailux_website"
  };

  const sessionParams = {
    mode: "subscription",
    ui_mode: "hosted_page",
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: "https://zailux.ai/?checkout=success&session_id={CHECKOUT_SESSION_ID}",
    cancel_url: "https://zailux.ai/?checkout=cancelled",
    billing_address_collection: "required",
    payment_method_collection: "always",
    integration_identifier: "hosted_web_0001_" + letters(8),
    metadata: metadata,
    subscription_data: {
      metadata: metadata,
      ...(config.trialDays ? {
        trial_period_days: config.trialDays,
        trial_settings: { end_behavior: { missing_payment_method: "cancel" } }
      } : {})
    }
  };
  if (email) sessionParams.customer_email = email;

  const session = await stripe(env, "POST", "/checkout/sessions", sessionParams, "zailux-checkout-" + crypto.randomUUID());
  return reply(request, env, {
    url: session.url,
    session_id: session.id,
    plan: plan,
    currency: currency.toUpperCase(),
    trial_days: config.trialDays,
    setup_fee_after_trial: config.setupFee
  }, 200);
}

function equalSafe(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

async function validStripeSignature(rawBody, header, secret) {
  if (!header || !secret) return false;
  const parts = header.split(",").map(function (part) { return part.trim(); });
  const timestamp = parts.find(function (part) { return part.startsWith("t="); });
  const signatures = parts.filter(function (part) { return part.startsWith("v1="); }).map(function (part) { return part.slice(3); });
  if (!timestamp || !signatures.length) return false;
  const seconds = Number(timestamp.slice(2));
  if (!Number.isFinite(seconds) || Math.abs(Math.floor(Date.now() / 1000) - seconds) > 300) return false;

  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(timestamp.slice(2) + "." + rawBody));
  const expected = Array.from(new Uint8Array(digest), function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
  return signatures.some(function (candidate) { return equalSafe(candidate, expected); });
}

async function addSetupFeeToFirstPaidInvoice(invoice, env) {
  if (!invoice || invoice.object !== "invoice" || invoice.status !== "draft") return;
  if (invoice.billing_reason !== "subscription_cycle" || !invoice.subscription || !invoice.customer) return;

  const subscription = await stripe(env, "GET", "/subscriptions/" + encodeURIComponent(invoice.subscription));
  const metadata = subscription.metadata || {};
  if (metadata.zailux_setup_fee_pending !== "true") return;

  const currency = normalCurrency(invoice.currency);
  const setupPrice = currency && SETUP_FEES[currency];
  if (!setupPrice) throw new Error("No setup-fee Price configured for invoice currency.");

  // invoice.created is sent while the invoice remains draft; attach the setup fee to this
  // first post-trial invoice, not to the initial zero-value trial invoice.
  await stripe(env, "POST", "/invoiceitems", {
    customer: invoice.customer,
    invoice: invoice.id,
    pricing: { price: setupPrice },
    description: "One-time Zailux service setup fee",
    metadata: {
      zailux_item_type: "service_setup_fee",
      zailux_plan: metadata.zailux_plan || "unknown",
      zailux_subscription: subscription.id
    }
  }, "zailux-setup-fee-" + invoice.id);

  await stripe(env, "POST", "/subscriptions/" + encodeURIComponent(subscription.id), {
    metadata: Object.assign({}, metadata, {
      zailux_setup_fee_pending: "false",
      zailux_setup_fee_invoice: invoice.id
    })
  }, "zailux-setup-fee-status-" + subscription.id);
}

async function webhook(request, env) {
  if (!env.STRIPE_WEBHOOK_SECRET) return new Response("Webhook secret not configured.", { status: 500 });
  const raw = await request.text();
  const valid = await validStripeSignature(raw, request.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET);
  if (!valid) return new Response("Invalid Stripe signature.", { status: 400 });

  let event;
  try { event = JSON.parse(raw); }
  catch (_) { return new Response("Invalid JSON.", { status: 400 }); }

  if (event.type === "invoice.created") {
    await addSetupFeeToFirstPaidInvoice(event.data && event.data.object, env);
  }
  // Add invoice.paid, invoice.payment_failed and subscription lifecycle handling when
  // Zailux's customer provisioning and account-management workflow is connected.
  return new Response("ok", { status: 200 });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request, env) });

    if (request.method === "GET" && url.pathname === "/health") {
      return reply(request, env, {
        ok: true,
        stripe_key_configured: Boolean(env.STRIPE_SECRET_KEY),
        webhook_secret_configured: Boolean(env.STRIPE_WEBHOOK_SECRET),
        environment: env.STRIPE_SECRET_KEY && env.STRIPE_SECRET_KEY.startsWith("sk_live_") ? "live" : "test"
      });
    }

    if (request.method === "POST" && url.pathname === "/create-checkout-session") {
      try { return await createCheckout(request, env); }
      catch (error) { return reply(request, env, { error: error.message || "Unable to create Checkout Session." }, 502); }
    }

    if (request.method === "POST" && url.pathname === "/webhook") {
      try { return await webhook(request, env); }
      catch (error) { return new Response(error.message || "Webhook processing failed.", { status: 500 }); }
    }

    return reply(request, env, { error: "Not found." }, 404);
  }
};
