import { useEffect, useMemo, useState } from 'react';
import { Calculator, ShieldAlert, Target, ExternalLink } from 'lucide-react';
import './IntradayStrategy.css';

const CANDIDATES = [
  { symbol: 'RELIANCE', name: 'Reliance Industries', why: 'Highly traded large-cap; watch for opening-range breakout with volume.' },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', why: 'Liquid banking heavyweight; require Bank Nifty confirmation.' },
  { symbol: 'ICICIBANK', name: 'ICICI Bank', why: 'Liquid banking heavyweight; avoid longs while it makes lower highs.' },
  { symbol: 'SBIN', name: 'State Bank of India', why: 'Active public-sector bank; wait for VWAP reclaim or breakdown retest.' },
  { symbol: 'INFY', name: 'Infosys', why: 'Liquid IT large-cap; compare its move with Nifty IT.' },
  { symbol: 'TCS', name: 'TCS', why: 'Liquid IT large-cap; avoid entries during low-volume sideways action.' },
  { symbol: 'KOTAKBANK', name: 'Kotak Mahindra Bank', why: 'Banking candidate; trade only after clear range expansion.' },
  { symbol: 'BHARTIARTL', name: 'Bharti Airtel', why: 'Liquid large-cap; confirm direction against Nifty and volume.' },
];

const rupees = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const numberValue = (v: string) => Math.max(0, Number(v) || 0);

export default function IntradayStrategy() {
  const [capital, setCapital] = useState(() => typeof window === 'undefined' ? '10000' : (window.localStorage.getItem('investiq-trading-pool') || '10000'));
  const [slot, setSlot] = useState<'CORE'|'FLEX'>('CORE');
  useEffect(() => { window.localStorage.setItem('investiq-trading-pool', capital); }, [capital]);
  const [entry, setEntry] = useState('');
  const [stop, setStop] = useState('');
  const [dailyPnl, setDailyPnl] = useState('0');
  const [tradesTaken, setTradesTaken] = useState('0');
  const [symbol, setSymbol] = useState('RELIANCE');
  const [setup, setSetup] = useState('Opening-range breakout');
  const [direction, setDirection] = useState<'BUY'|'SELL'>('BUY');

  const plan = useMemo(() => {
    const funds = numberValue(capital);
    const riskBudget = funds * 0.005;
    const allocation = funds * (slot === 'CORE' ? 0.6 : 0.4);
    const dailyLimit = funds * 0.02;
    const e = numberValue(entry), s = numberValue(stop);
    const perShare = direction === 'BUY' ? e - s : s - e;
    const sharesByRisk = perShare > 0 ? Math.floor(riskBudget / perShare) : 0;
    const sharesByFunds = e > 0 ? Math.floor(allocation / e) : 0;
    const shares = Math.max(0, Math.min(sharesByRisk, sharesByFunds));
    const risk = shares * Math.max(0, perShare);
    const target1 = direction === 'BUY' ? e + perShare * 1.5 : e - perShare * 1.5;
    const target2 = direction === 'BUY' ? e + perShare * 2 : e - perShare * 2;
    const pnl = Number(dailyPnl) || 0;
    const lossUsed = Math.max(0, -pnl);
    const trades = numberValue(tradesTaken);
    return { funds, allocation, riskBudget, dailyLimit, e, s, perShare, shares, risk, target1, target2, lossUsed, remaining: Math.max(0, dailyLimit - lossUsed), trades, valid: funds > 0 && e > 0 && s > 0 && perShare > 0, blocked: lossUsed >= dailyLimit || trades >= 2 };
  }, [capital, entry, stop, dailyPnl, tradesTaken, direction, slot]);

  return <section className="intraday-wrap">
    <div className="intraday-heading"><div><p className="eyebrow">INTRADAY · CASH EQUITY · NSE</p><h2>Intraday trading desk</h2><p className="muted">₹10,000 starting pool · one core pick + one flexible pick · capital compounds after each day.</p></div><span className="intraday-tag">Paper-trade first</span></div>
    <div className="intraday-rules">
      <div><small>Trading pool</small><strong>₹10,000 starting</strong></div>
      <div><small>Risk per trade</small><strong>0.5% of capital</strong></div>
      <div><small>Daily hard stop</small><strong>2% of capital</strong></div>
      <div><small>Daily profit aspiration</small><strong>₹1,500 (not guaranteed)</strong></div>
    </div>
    <div className="intraday-grid">
      <div className="intraday-panel">
        <div className="intraday-panel-title"><Calculator size={17}/><h3>Position-size calculator</h3></div>
        <label>Current trading pool (₹)<input type="number" min="0" step="100" value={capital} onChange={e=>setCapital(e.target.value)}/></label>
        <label>Trade slot<select value={slot} onChange={e=>setSlot(e.target.value as 'CORE'|'FLEX')}><option value="CORE">Core stock · 60% allocation</option><option value="FLEX">Flexible stock · 40% allocation</option></select></label>
        <div className="intraday-two">
          <label>Stock<input value={symbol} onChange={e=>setSymbol(e.target.value.toUpperCase())} placeholder="NSE symbol"/></label>
          <label>Direction<select value={direction} onChange={e=>setDirection(e.target.value as 'BUY'|'SELL')}><option value="BUY">BUY</option><option value="SELL">SELL</option></select></label>
        </div>
        <label>Entry price from Groww (₹)<input type="number" min="0" step="0.05" value={entry} onChange={e=>setEntry(e.target.value)} placeholder="Enter current market price"/></label>
        <label>Stop-loss price (₹)<input type="number" min="0" step="0.05" value={stop} onChange={e=>setStop(e.target.value)} placeholder="Enter chart-based stop"/></label>
        <div className="intraday-results">
          <div><small>Slot allocation cap</small><strong>{rupees(plan.allocation)}</strong></div>
          <div><small>Risk allowance</small><strong>{rupees(plan.riskBudget)}</strong></div>
          <div><small>Maximum quantity</small><strong>{plan.valid ? plan.shares : '—'} shares</strong></div>
          <div><small>Estimated position value</small><strong>{plan.valid ? rupees(plan.shares * plan.e) : '—'}</strong></div>
          <div><small>Estimated risk before costs</small><strong className="risk-text">{plan.valid ? rupees(plan.risk) : '—'}</strong></div>
          <div><small>Target 1 · 1.5R</small><strong className="reward-text">{plan.valid ? rupees(plan.target1) : '—'}</strong></div>
          <div><small>Target 2 · 2R</small><strong className="reward-text">{plan.valid ? rupees(plan.target2) : '—'}</strong></div>
        </div>
        {!plan.valid && <p className="intraday-hint">Enter an entry and a valid stop on the correct side of entry to calculate quantity and targets.</p>}
        {plan.valid && plan.shares === 0 && <p className="intraday-warning">No position fits this risk limit. Skip the trade or wait for a tighter, technically valid stop. Never widen the stop just to force a trade.</p>}
        {plan.valid && plan.shares > 0 && <p className="intraday-hint">Calculation excludes brokerage, taxes and slippage. Reduce quantity further if the stop is likely to slip.</p>}
      </div>
      <div className="intraday-panel">
        <div className="intraday-panel-title"><ShieldAlert size={17}/><h3>Daily loss guard</h3></div>
        <label>Today's realised P&amp;L (₹)<input type="number" step="1" value={dailyPnl} onChange={e=>setDailyPnl(e.target.value)} placeholder="Use negative number for loss"/></label>
        <label>Trades already taken<select value={tradesTaken} onChange={e=>setTradesTaken(e.target.value)}><option value="0">0</option><option value="1">1</option><option value="2">2</option></select></label>
        <div className="daily-guard"><div><small>Daily loss limit</small><strong>{rupees(plan.dailyLimit)}</strong></div><div><small>Loss limit remaining</small><strong>{rupees(plan.remaining)}</strong></div></div>
        <p className={plan.blocked ? 'intraday-warning' : 'intraday-hint'}>{plan.lossUsed >= plan.dailyLimit ? 'Daily loss limit reached. Stop trading for today.' : plan.trades >= 2 ? 'Two trades completed. Stop trading for today.' : 'Stop for the day if the daily loss limit is reached or after two trades. Do not increase risk to recover losses.'}</p>
        <button type="button" className="intraday-apply" onClick={()=>{const result=Number(dailyPnl)||0;setCapital(String(Math.max(0,numberValue(capital)+result)));setDailyPnl('0');setTradesTaken('0');}}>Apply today’s P&amp;L to trading pool and reset day</button>
        <p className="intraday-hint">At the end of the day, enter realised profit as a positive number or loss as a negative number, then apply it. Your pool is saved in this browser.</p>
        <div className="intraday-panel-title setup-title"><Target size={17}/><h3>Setup checklist</h3></div>
        <label>Setup type<select value={setup} onChange={e=>setSetup(e.target.value)}><option>Opening-range breakout</option><option>VWAP reclaim / rejection</option><option>Support-resistance retest</option><option>Trend pullback</option></select></label>
        <ul className="intraday-checklist"><li>Wait until the first 15-minute range forms.</li><li>Require volume expansion and a candle close beyond the level.</li><li>Check Nifty direction and sector confirmation.</li><li>Place stop at chart invalidation, not an arbitrary rupee amount.</li><li>Target at least 1.5R; move stop only by a defined rule.</li></ul>
      </div>
    </div>
    <div className="intraday-watch">
      <div className="intraday-watch-head"><div><p className="eyebrow">DAILY CANDIDATE UNIVERSE</p><h3>Liquid stocks to scan</h3><p className="muted">Use one core stock and one flexible stock at most. Candidates are not buy signals; verify today's setup and price in Groww.</p></div><a href="https://www.moneycontrol.com/stocksmarketsindia/" target="_blank" rel="noreferrer">Market dashboard <ExternalLink size={13}/></a></div>
      <div className="intraday-candidates">{CANDIDATES.map(item=><button key={item.symbol} className={symbol===item.symbol?'intraday-candidate active':'intraday-candidate'} onClick={()=>setSymbol(item.symbol)}><strong>{item.symbol}</strong><span>{item.name}</span><small>{item.why}</small></button>)}</div>
    </div>
    <p className="intraday-disclaimer">The ₹1,500 daily profit figure is an aspiration, not a forecast or guarantee. This module does not receive live intraday quotes and does not place orders. Enter the live price and chart-based stop you see in Groww. Candidate names are a scan list only, not recommendations. Use paper trading until the process is consistently followed.</p>
  </section>;
}
