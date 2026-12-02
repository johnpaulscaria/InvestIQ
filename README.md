# InvestIQ

InvestIQ is a free-first Indian equity portfolio and research workspace. The app has a public-facing sign-in page and account-protected portfolio data.

## Current milestone
- Dark responsive web interface
- Email/password sign-up, sign-in and password reset using Supabase Auth
- Personal portfolios, manually entered NSE/BSE holdings and watchlists
- Portfolio data synced to Supabase and protected by database Row Level Security (RLS)
- No sample personal holdings and no cross-user access
- Reference prices are manually entered; they are not live market quotes
- No broker connection, automated trading, or AI-generated buy/sell advice

## Privacy and security
- This repository contains source code only; never commit passwords, environment files, database secret keys or service-role keys.
- The frontend uses only the Supabase project URL and publishable key. These are designed for browser use; RLS is the actual data access boundary.
- Profiles, portfolios, holdings and watchlists have RLS enabled. Authenticated users can access only rows associated with their own account.
- Anonymous visitors cannot read portfolio tables.
- Do not disable RLS or expose a Supabase secret/service-role key in the browser.
- Public repository visibility means anyone can read the source code. It does not grant access to the private Supabase database.

## Supabase configuration
Create frontend/.env.local using frontend/.env.example, then set:
- VITE_SUPABASE_URL
- VITE_SUPABASE_PUBLISHABLE_KEY

Use the values from the InvestIQ Supabase project. Use the publishable key, never a secret/service-role key.

For a hosted deployment, add the same two variables in the hosting provider's environment settings and redeploy. Configure the Supabase Auth site URL and redirect URLs to match the final hosted domain.

## Run locally
```
cd frontend
npm install
npm run dev
```

## Costs and limitations
The Supabase project was quoted at $0 monthly project cost when created. Free-tier quotas and limits apply; usage beyond included allowances or optional paid add-ons may cost money. No paid data feed or broker API has been enabled.
