# badoo worldwide — storefront frontend

React + Vite + TypeScript + Tailwind CSS v4. UI primitives live in `src/components/ui` and follow the
shadcn/Radix structure (`components.json` is included), so Watermelon UI blocks can be added with the
shadcn CLI.

## Run locally

```bash
npm install
npm --prefix server install
```

Copy `server/.env.example` to `server/.env`, set the Supabase project URL and server-only secret key, the Sendliberty and Bachs API keys, the Bachs webhook signing secret, and a unique `ADMIN_PASSWORD` (at least 12 characters). Connect a Gmail or Google Workspace sender in Sendliberty; optionally set `SENDLIBERTY_FROM` to select a sender and show a display name. Apply every SQL file in `supabase/migrations/` in filename order using the Supabase SQL Editor, then run the frontend and API in separate terminals:

```bash
npm run dev:server
npm run dev
```

The API uses Node.js 22.19 or newer and stores auth users, sessions, carts, and orders in Supabase Postgres. The first server start provisions the admin from `ADMIN_NAME`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`; it does not create another admin or reset an existing password on later starts. Keep `SUPABASE_SECRET_KEY`, `SENDLIBERTY_API_KEY`, `BACHS_API_KEY`, `BACHS_WEBHOOK_SECRET`, and the `.env` private. The service key bypasses RLS, so the API enforces access and role checks; direct browser access to these tables is revoked.

## Routes

| Path | What |
| --- | --- |
| `/` `/shop` `/product/:slug` `/cart` | Storefront |
| `/checkout` `/order-confirmed/:id` | Checkout (requires customer sign-in) |
| `/login` `/register` `/account` | Customer auth + account |
| `/verify-email` `/forgot-password` `/reset-password` | Email verification and password recovery |
| `/admin/login` | Admin sign-in |
| `/:referralCode/register` | Referred customer registration and signup cashback |
| `/admin` `/admin/products` `/admin/orders` `/admin/customers` `/admin/referrals` | Admin area (admin role only) |

## Shopping cart API

- `GET /api/cart` returns the signed-in customer's saved cart.
- `PUT /api/cart` saves the signed-in customer's cart. Guest items are merged into it at login by product, size, and color.

## Orders and Bachs payments

- `POST /api/orders/checkout` validates the signed-in customer's cart against current Supabase products, applies optional wallet cashback, creates the order, and returns a Bachs checkout URL when a payment is due. Product prices, delivery, and wallet redemption are calculated by the API.
- `GET /api/orders` and `GET /api/orders/:orderNumber` return only the signed-in customer's orders.
- `GET /api/admin/orders` and `PATCH /api/admin/orders/:orderNumber` are admin-only order management endpoints.
- `POST /api/webhooks/bachs` verifies the Bachs signature and confirms paid Bachs orders. Orders fully covered by wallet cashback are confirmed by the server without opening a payment session.

Set `BACHS_API_KEY` and `BACHS_WEBHOOK_SECRET` in `server/.env`. Sandbox API keys automatically use Bachs sandbox. Register `https://your-api-host/api/webhooks/bachs` in the Bachs Developer Portal and subscribe it to `collection.succeeded` and `checkout.expired`. Bachs requires public return URLs even in sandbox, so set `FRONTEND_URL` to your deployed storefront or a secure tunnel while testing locally. Apply all migrations in filename order, including `20261213000000_referrals_wallet.sql`. Paid orders trigger customer and admin emails; shipped orders trigger a customer email. Successful payments clear the customer's saved cart. These notifications use the existing Sendliberty configuration.

## Authentication API

- `POST /api/auth/register` creates a pending customer account, sends a verification email, and accepts an optional `referralCode` to connect the new customer to an active referral partner.
- `POST /api/auth/login` signs in as a customer or admin after checking the server-side role.
- `POST /api/auth/verify-email` verifies an email link and signs in the customer.
- `POST /api/auth/resend-verification` sends a replacement verification email.
- `POST /api/auth/forgot-password` sends a password reset link.
- `POST /api/auth/reset-password` changes the password and revokes existing sessions.
- `GET /api/auth/me` restores the current session after refresh.
- `POST /api/auth/logout` revokes the session.
- `PATCH /api/auth/profile` updates the signed-in customer's name.
- `GET /api/admin/customers` returns customer records to admins only.
- `GET /api/wallet` returns the signed-in customer's cashback balance and recent activity.
- `GET /api/referrals/me` returns a referral partner's link, invited customers, and recorded commissions.
- `GET /api/admin/referrals`, `PATCH /api/admin/customers/:id/referral`, and `POST /api/admin/referrals/settle` manage partner settings and manual settlement records.      

Admins can promote a customer to referral partner, set their percentage on each referred customer's paid order, and set a fixed signup cashback amount for new customers who register through that link. Referral links use `/<first-name>/register`; duplicate first names receive a numeric suffix. Signup cashback is credited to the new customer's wallet once their email is verified. The wallet can be applied at checkout. Referral commission is tracked on merchandise after cashback is deducted and excludes delivery; the admin records manual settlement in the Referrals area, which does not initiate a payout.

New customers receive a Sendliberty verification email and cannot sign in until they use its link. Password reset emails also use Sendliberty. Set `SENDLIBERTY_API_KEY` and `FRONTEND_URL` in `server/.env`; optionally set `SENDLIBERTY_FROM` to select a connected sender. Passwords are bcrypt-hashed. Sessions use random tokens stored only as hashes in Supabase. The API returns the token at sign-in, and the frontend sends it in the `Authorization: Bearer` header. The frontend stores the token in local storage when “remember me” is enabled and in session storage otherwise. The admin role is assigned only during server provisioning; public registration always creates customers.

For production, the frontend is deployed on Pxxl and the API is deployed on Vercel. The root `vercel.json` routes `/api/*` through the storefront to the Vercel API. The bearer token works for both proxied same-origin requests and direct cross-origin API requests. If `VITE_API_URL` is set on Pxxl, set it to the Vercel API origin; otherwise leave it unset to use the proxy. On the API deployment, set `FRONTEND_ORIGIN` to the exact storefront origin (`https://badooworldwidecollections.pxxlspace.cv`) and set `NODE_ENV=production`. Keep the Supabase secret key on the API server only.

Guest carts are saved in browser storage. After a customer signs in, the guest cart is merged with their Supabase cart and subsequent cart changes sync to their account. Orders are stored in Supabase and only confirmed as paid by a verified Bachs webhook. Product catalogue and admin product management use the API and Supabase.


# Product catalogue (Supabase + Cloudflare R2)

The public storefront reads active products from Supabase. Admins can create, edit, publish, archive, and delete products, filter the catalogue, and upload product photos. The server modules are already connected through `server/index.js`.

Apply `supabase/migrations/20261210000000_products.sql`, `supabase/migrations/20261210010000_product_available_colors.sql`, `supabase/migrations/20261210020000_tshirts_only.sql`, and `supabase/migrations/20261210030000_customer_carts.sql` in the Supabase SQL Editor after the auth migrations, then apply the later order and referral migrations in filename order. They create the product table, add per-product color choices, archive the old non-T-shirt catalogue, create customer carts, grant server-key access, and seed the current catalogue.

## 3. Cloudflare R2

1. Cloudflare dashboard → **R2** → **Create bucket** (e.g. `badoo-products`).
2. Bucket → **Settings** → **Public access**:
   - for development, enable the **r2.dev** subdomain;
   - for production, connect a **custom domain** (e.g. `cdn.badooworldwide.com`). r2.dev is rate-limited and not meant for production traffic.
   Whichever you use is your `R2_PUBLIC_URL`.
3. R2 overview → **Manage API tokens** → create a token with **Object Read & Write**, limited to that bucket. Copy the Access Key ID and Secret Access Key (shown once).
4. Your **Account ID** is on the R2 overview page.

Set these in `server/.env` (the local file already has the R2 variable names):

```
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=badoo-products
R2_PUBLIC_URL=https://pub-xxxx.r2.dev        # or https://cdn.badooworldwide.com, no trailing slash
```

Without these, reading products still works; uploads return 503 "Image storage is not configured".

## 4. API

Public
- `GET /api/products?category=&q=&sort=newest|price-asc|price-desc&limit=24&offset=0` → `{ products, hasMore }` (live products only)
- `GET /api/products/:slug` → `{ product }`

Admin (send the signed-in admin's session token as `Authorization: Bearer <sessionToken>`)
- `POST /api/admin/uploads` — body is the raw image file, `Content-Type: image/jpeg|png|webp|avif`, max 8MB → `201 { url }`
- `GET /api/admin/products?status=draft|active|archived&category=&q=` → all statuses
- `GET /api/admin/products/:id`
- `POST /api/admin/products` → `201 { product }`
- `PATCH /api/admin/products/:id` → `{ product }`
- `DELETE /api/admin/products/:id` → `{ ok: true }` (also deletes its photos from R2)

Product fields: `name`, `category` (`Apparel`, shown as T-Shirts), `price` (whole naira), `compareAt` (original price shown crossed out beside the current price), `description`, `sizes[]`, `availableColors[]`, `images[]` (URLs returned by the upload endpoint), `stock`, `badge` (`"New"`, `"Sale"` or `null`), `status` (`draft` default, `active`, `archived`), optional `slug`. The current storefront and admin catalogue are scoped to T-shirts. A product needs a photo when first published.
A product can only go `active` once it has at least one image.

Frontend upload example:

```js
const res = await fetch(`${API}/api/admin/uploads`, {
  method: 'POST',
  headers: { 'Content-Type': file.type, Authorization: `Bearer ${sessionToken}` }, body: file,
})
const { url } = await res.json()   // put this in the product's images[]
```

## 5. Uploaded photos

Every upload is trimmed, centred with even padding on a 4:5 canvas (1000×1250) and saved as WebP, so all products get the same framing and shape.
The canvas colour comes from the photo's own backdrop, so it blends in on a plain white/grey/light backdrop. A busy or gradient backdrop will still show as a rectangle; fixing that needs background removal.
Photos must be at least 800px on the longest side.

## 6. Tests (optional)

```bash
node --test "tests/*.test.mjs"
```

They start your real server file against a mock Supabase and a mock R2, so they need no real credentials.
