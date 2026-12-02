# InvestIQ

InvestIQ is a private, free-first Indian equity research and portfolio workspace. The website source is public, but personal portfolio and research screens require sign-in.

## Current features
- Supabase email/password authentication and account-protected personal portfolio/watchlist.
- Private NSE stock research dashboard using TejHQ's free, keyless end-of-day OHLCV endpoint for personal research.
- Curated NSE watch universe plus symbol lookup.
- Technical observations: 20/50/200-day simple moving averages, RSI(14), MACD, volume comparison, 20-session support/resistance and basic candle-pattern candidates.
- Transparent rule-based signal labels (BUY-WATCH, WATCH, CAUTION), reasons, and predefined pullback/breakout watch zones, stop references, 2R/3R targets and invalidation levels.
- Per-stock technical study notes and a fundamental due-diligence checklist. Company-specific financial ratios are not yet fetched automatically.
- Moneycontrol links for market overview and stock-specific research discovery; Moneycontrol content is not scraped or republished.
- Price chart and data-session timestamp.
- Moneycontrol market page as an external research reference only; no Moneycontrol scraping or content extraction.
- No broker connection, live intraday feed, or order execution. The price plans use end-of-day data and must not be treated as live trading calls.

## Market data limitations
- The free TejHQ keyless endpoint supplies end-of-day OHLCV data, not live intraday prices. Data is generally ready the next morning after a trading session.
- The dashboard labels this clearly and must not describe EOD prices as live.
- TejHQ's terms describe the free tier as personal use/private dashboards. The data remains subject to exchange rights and applicable exchange/regulatory terms. This is not a public market-data service for other users.
- Moneycontrol's terms prohibit automated scraping, extracting its content into a machine-readable database, and reuse without written permission. InvestIQ links to Moneycontrol instead of copying its data.
- Indicators are technical observations, not financial advice or guaranteed predictions. Stop and target references are illustrative only and are not trading instructions.
- Corporate-action adjustments are not applied to the keyless raw OHLCV endpoint; historical signals can be distorted by splits/bonuses. Verify important levels independently.

## Privacy and security
- Portfolio, holdings and watchlist are stored in Supabase with Row Level Security (RLS).
- Anonymous visitors cannot read portfolio tables.
- Never commit passwords, environment files, database secret keys or service-role keys.
- The frontend uses only the Supabase URL and publishable key. RLS is the data-access boundary.
- Public repository visibility means anyone can read the source code; it does not grant access to private Supabase records.

## Supabase configuration
Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the deployment environment. Use the publishable key only; never use a secret/service-role key in the browser.

## Run locally
```sh
cd frontend
npm install
npm run dev
```

## Costs
InvestIQ does not subscribe to a paid market-data API or broker API. Supabase free-tier quotas and limits apply; usage beyond included allowances or optional paid add-ons may cost money.
