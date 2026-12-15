# Zailux Stripe — Sales-led invoicing setup (sandbox)

## Operating model

Zailux sells through calls and personal follow-up. Customers must not be able to start a plan or subscribe directly from the public website.

- No public Buy Now, Subscribe or Checkout buttons.
- No public Stripe Checkout links.
- Blair creates the customer and starts the agreed billing arrangement in Stripe after or during the sales call.
- Stripe emails the customer an invoice with a hosted invoice payment page.
- For ongoing monthly plans, use a Stripe subscription with invoice collection (rather than automatic card collection).
- Standalone or bespoke charges are sent as one-off invoices from the Dashboard.

## Current Stripe catalogue

All the following products and prices exist in the Zailux sandbox (test mode), not live mode:

| Product | GBP | AUD | USD | EUR |
|---|---:|---:|---:|---:|
| AI Receptionist | £309/month | A$599/month | $429/month | €369/month |
| AI Sales Rep | £309/month | A$599/month | $429/month | €369/month |
| Complete Package | £519/month | A$999/month | $719/month | €609/month |
| Business Growth Suite | £262/month | A$496/month | $349/month | €314/month |
| Service setup fee | £209 one-off | A$399 one-off | $279 one-off | €239 one-off |

AI Receptionist, AI Sales Rep and Complete Package advertise a seven-day free trial. Business Growth Suite currently has no trial advertised.

The customer should receive no invoice/payment request before the sales call and agreement. The seven-day trial and setup-fee timing should then be applied to the agreed arrangement.

## Creating a customer subscription with invoices

Use the Stripe Dashboard in the Zailux sandbox account:

1. Create or find the customer using their legal/business name and invoice email.
2. Create a subscription for the agreed Zailux product and currency-specific monthly Price.
3. Set collection to **Send invoice** (not automatic card collection).
4. Set payment terms to the agreed number of days. Do not assume a default until Zailux has chosen its terms.
5. For AI Receptionist, AI Sales Rep and Complete Package, apply the agreed seven-day trial.
6. Add the corresponding one-time Service setup fee to the first paid invoice after the trial. Review the upcoming invoice before sending/finalising it to confirm the fee is included only once and is not billed during the trial.
7. Check the invoice email and customer details, then send the invoice.

Stripe subscriptions can generate an invoice each billing cycle and either send the invoice to the customer or charge a saved payment method. The Zailux workflow is to send invoices.

## One-off invoices

For standalone or bespoke charges:

1. Find or create the customer.
2. Create an invoice in the Stripe Dashboard.
3. Add the relevant product/one-off item and set the correct currency.
4. Review the description, amounts, payment terms and recipient.
5. Send the invoice.

## Important safeguards

- Stripe is connected to the **Zailux sandbox** only for this work. Do not use live-mode products or payment keys for testing.
- Stripe Tax is not enabled for Zailux billing at this stage. No UK VAT registration has been recorded, and no registration should be added unless Zailux actually registers with HMRC.
- Do not add public checkout links or direct website subscription buttons.
- Keep the existing `zailux-form-connector` unchanged. It is unrelated to Stripe invoicing.
- Customer portal, automated customer onboarding/provisioning, and payment status sync with Zailux are not yet configured.

## Next work

1. Review the catalogue and invoice descriptions in the Stripe Dashboard.
2. Decide the standard invoice payment terms (for example, the number of days after issue).
3. Run a sandbox test with a test customer: create a subscription using **Send invoice**, then inspect the trial and first post-trial invoice.
4. Confirm how one-off setup fees should be applied on that first paid invoice.
5. Once the process is tested, decide whether a small private admin tool is worthwhile for creating customers, subscriptions and invoices. This tool must be staff-only and must never create public self-service checkout.
6. Before live payments, verify the legal merchant details and obtain appropriate tax advice about the UK VAT position.
