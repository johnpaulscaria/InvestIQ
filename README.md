# InvestIQ

A private, free-first Indian equity research and portfolio dashboard.

## Milestone 1
- Dark responsive dashboard
- Manual portfolio entry and local browser persistence
- Watchlist with NSE symbols
- Portfolio value, invested amount, unrealised P/L and return
- Sample market overview clearly labelled as demo data
- No brokerage connection, live trading, or AI-generated investment advice

## Run locally

### Frontend
```bash
cd frontend
npm install
npm run dev
```

### Backend (optional in this milestone)
```bash
cd backend
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```
API docs: http://127.0.0.1:8000/docs

## Important
The dashboard starts with illustrative sample holdings. Replace them with your own entries.
All portfolio data is stored in your browser's localStorage in this milestone. It is not synced across devices.
Market tiles are demo placeholders, not live prices. Do not use demo data to make investment decisions.
