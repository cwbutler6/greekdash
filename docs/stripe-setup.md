# Stripe setup

Two separate things use Stripe. Each has its own switch, and both are off.

| What | Switch | Where the money goes |
|---|---|---|
| Members paying dues, and buyers paying for event tickets | `ONLINE_DUES_ENABLED` | Straight to the chapter's own Stripe account |
| Paid GreekDash plans | `NEXT_PUBLIC_ONLINE_PAYMENTS_ENABLED` | GreekDash's account. Leave off: see `src/lib/payments-flag.ts` |

## How online dues work

1. The chapter's owner presses **Connect Stripe** on the Dues page and fills in Stripe's own form.
2. Stripe checks the details. Members see **Pay Now** once Stripe lets the chapter take cards.
3. A member pays on Stripe's page. The money goes to the chapter's account, less Stripe's fee. GreekDash never holds it and takes nothing.
4. Stripe tells `/api/webhooks/stripe/connect`, and the dues are marked paid.

The chapter sees payouts and gives refunds in its own Stripe dashboard. A full refund marks the dues as owed again. A partial refund adds a note.

Event tickets work the same way. An unpaid order shows **Pay online** on the buyer's ticket page, and the order is marked paid when Stripe says so. A full refund marks the order refunded, but the tickets work until an officer cancels them.

The books record the full amount. Stripe's fee is not recorded, so the bank deposit is a little smaller than what is marked paid.

## Turning it on

Do this in Stripe's test mode first, on a private copy of the site with its own database. Test accounts and live accounts can't be mixed in one database.

1. In Stripe, set up **Connect** for the business that runs GreekDash, and finish what Stripe asks about the platform.
2. In Stripe, add an event destination (webhook):
   - Events from: **Connected accounts**
   - Address: `https://www.greekdash.com/api/webhooks/stripe/connect`. Keep the `www`: the address without it redirects, and Stripe does not follow redirects.
   - Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `charge.refunded`, `account.updated`, `account.application.deauthorized`
3. Set these on the server:
   - `STRIPE_SECRET_KEY`
   - `STRIPE_CONNECT_WEBHOOK_SECRET`: the signing secret of the destination from step 2. It is not the same as `STRIPE_WEBHOOK_SECRET`.
   - `ONLINE_DUES_ENABLED="true"`
4. Redeploy.

The terms page and homepage read the same switch, so their wording changes with it.

To turn it off, set `ONLINE_DUES_ENABLED` to `false` and redeploy. Payments already on their way are still recorded.

## GreekDash's own account

`/api/webhooks/stripe` receives messages about GreekDash's own account (paid plans), signed with `STRIPE_WEBHOOK_SECRET`. It refuses messages about chapters' accounts, because a chapter can put anything it likes in its own account.
