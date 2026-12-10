import { useEffect, useMemo, useState } from 'react';
import { Calculator, ShieldAlert, Target, ExternalLink } from 'lucide-react';
import './IntradayStrategy.css';
import { supabase } from './lib/supabase';

type MarketQuote = { symbol: string; name: string; price: number; change: number; changePercent: number; open: number; high: number; low: number; previousClose: number; volume: number; updatedAt: string; updatedEpoch: number; ageMinutes: number | null; marketState: string; status: string; source: string; };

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
  const [analysisMode] = useState<'BOTH'>('BOTH');
  const [scanUniverse] = useState<'BROAD_NSE'>('BROAD_NSE');
  useEffect(() => { window.localStorage.setItem('investiq-trading-pool', capital); }, [capital]);
  const [entry, setEntry] = useState('');
  const [stop, setStop] = useState('');
  const [autoLevels, setAutoLevels] = useState(true);
  const [autoLevelsNote, setAutoLevelsNote] = useState('Waiting for a fresh market quote…');
  const [dailyPnl, setDailyPnl] = useState('0');
  const [tradesTaken, setTradesTaken] = useState('0');
  const [symbol, setSymbol] = useState('RELIANCE');
  const [setup, setSetup] = useState('Opening-range breakout');
  const [direction, setDirection] = useState<'BUY'|'SELL'>('BUY');
  const [quotes, setQuotes] = useState<MarketQuote[]>(() => { try { return typeof window === 'undefined' ? [] : JSON.parse(window.localStorage.getItem('investiq-moneycontrol-quotes') || '[]'); } catch { return []; } });
  const [quoteErrors, setQuoteErrors] = useState<string[]>([]);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteUpdated, setQuoteUpdated] = useState('');
  const [growwPrice, setGrowwPrice] = useState('');
  const [historyScan, setHistoryScan] = useState<any>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyStatus, setHistoryStatus] = useState<any>(null);
  const runHistoricalScan = async () => {
    if (!supabase) { setHistoryError('InvestIQ database connection is unavailable.'); return; }
    setHistoryLoading(true); setHistoryError('');
    try {
      const { data, error } = await supabase.functions.invoke('groww-market-data', { body: { action: 'scan' } });
      if (error) throw error;
      if (!data?.configured) { setHistoryStatus(data); setHistoryScan(null); return; }
      if (data?.error) throw new Error(data.error);
      setHistoryScan(data); setHistoryStatus({ configured: true });
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : 'Historical market scan failed.');
    } finally { setHistoryLoading(false); }
  };


  const refreshQuotes = async () => {
    if (!supabase) { setQuoteErrors(['Market-data connection is not configured.']); return; }
    setQuoteLoading(true);
    try {
      const { data, error } = await supabase.functions.invoke('moneycontrol-quotes', { body: { symbols: CANDIDATES.map(item => item.symbol) } });
      if (error) throw error;
      const valid = Array.isArray(data?.quotes) ? data.quotes.filter((q: any) => Number.isFinite(Number(q.price)) && Number(q.price) > 0 && q.updatedAt) : [];
      if (valid.length) { setQuotes(valid); window.localStorage.setItem('investiq-moneycontrol-quotes', JSON.stringify(valid)); }
      setQuoteErrors(Array.isArray(data?.errors) ? data.errors.map((e: any) => `${e.symbol}: ${e.message}`) : []);
      setQuoteUpdated(data?.fetchedAt || new Date().toISOString());
    } catch (error) {
      setQuoteErrors([error instanceof Error ? error.message : 'Could not retrieve Moneycontrol prices.']);
    } finally { setQuoteLoading(false); }
  };

  useEffect(() => {
    void refreshQuotes();
    const timer = window.setInterval(() => { void refreshQuotes(); }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const selectedQuote = quotes.find(q => q.symbol === symbol);
  const comparison = Number(growwPrice);
  const priceDifference = selectedQuote && comparison > 0 ? selectedQuote.price - comparison : null;
  const quoteAge = selectedQuote?.updatedEpoch ? Math.max(0, (Date.now() / 1000 - selectedQuote.updatedEpoch) / 60) : null;
  const quoteFresh = Boolean(selectedQuote && quoteAge !== null && quoteAge <= 5 && selectedQuote.marketState === 'OPEN');
  const estimatePrice = selectedQuote?.previousClose && selectedQuote.previousClose > 0 ? selectedQuote.previousClose : null;

  // Auto-create provisional breakout levels from the selected stock's fresh
  // session high/low. These are watch levels, not a confirmed trade signal.
  useEffect(() => {
    if (!autoLevels) return;
    if (!selectedQuote || !quoteFresh || !(selectedQuote.high > 0) || !(selectedQuote.low > 0) || selectedQuote.high <= selectedQuote.low) {
      setEntry('');
      setStop('');
      setAutoLevelsNote('Automatic levels need a fresh quote with valid session high/low. No trade levels generated.');
      return;
    }
    const tick = 0.05;
    const sessionRange = selectedQuote.high - selectedQuote.low;
    const riskDistance = Math.max(sessionRange * 0.35, tick * 4);
    if (direction === 'BUY') {
      const trigger = Math.ceil((selectedQuote.high + tick) / tick) * tick;
      const protectiveStop = Math.floor((selectedQuote.high - riskDistance) / tick) * tick;
      setEntry(trigger.toFixed(2));
      setStop(Math.max(tick, protectiveStop).toFixed(2));
      setAutoLevelsNote('Auto watch levels from today’s session high/low. Buy only after a candle closes above the trigger with volume confirmation.');
    } else {
      const trigger = Math.floor((selectedQuote.low - tick) / tick) * tick;
      const protectiveStop = Math.ceil((selectedQuote.low + riskDistance) / tick) * tick;
      setEntry(Math.max(tick, trigger).toFixed(2));
      setStop(protectiveStop.toFixed(2));
      setAutoLevelsNote('Auto watch levels from today’s session high/low. Short only after a candle closes below the trigger with volume confirmation; intraday only.');
    }
  }, [autoLevels, symbol, direction, selectedQuote?.updatedAt, quoteFresh]);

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

  const decision = useMemo(() => {
    if (!selectedQuote || !quoteFresh || !plan.valid || !plan.shares) {
      return { label: 'WAIT', detail: 'No actionable signal: a fresh market quote and valid automatic levels are required.', tone: 'wait' };
    }
    const price = selectedQuote.price;
    if (direction === 'BUY') {
      if (price <= plan.s) return { label: 'STOP LEVEL REACHED', detail: 'The price is at or below the calculated stop. If already in this trade, follow your exit plan; do not open a new position.', tone: 'stop' };
      if (price >= plan.target2) return { label: 'TARGET 2 REACHED', detail: 'Price has reached the second calculated profit level. Review your position and consider booking the planned profit.', tone: 'sell' };
      if (price >= plan.target1) return { label: 'TARGET 1 REACHED', detail: 'Price has reached the first calculated profit level. Review partial profit-booking against your plan.', tone: 'sell' };
      if (price >= plan.e) return { label: 'TRIGGER TOUCHED · CONFIRM', detail: 'Price has crossed the entry trigger. Wait for a candle close above the level with volume confirmation; this is not a confirmed buy by price alone.', tone: 'confirm' };
      return { label: 'WAIT FOR BUY PRICE', detail: 'Do not enter yet. Wait until price reaches the calculated entry trigger, then confirm candle close and volume.', tone: 'wait' };
    }
    if (price >= plan.s) return { label: 'STOP LEVEL REACHED', detail: 'The price is at or above the calculated stop. If already short, follow your exit plan; do not open a new position.', tone: 'stop' };
    if (price <= plan.target2) return { label: 'TARGET 2 REACHED', detail: 'Price has reached the second calculated profit level. Review your position and consider booking the planned profit.', tone: 'sell' };
    if (price <= plan.target1) return { label: 'TARGET 1 REACHED', detail: 'Price has reached the first calculated profit level. Review partial profit-booking against your plan.', tone: 'sell' };
    if (price <= plan.e) return { label: 'TRIGGER TOUCHED · CONFIRM', detail: 'Price has crossed the entry trigger. Confirm candle close and volume before considering a short trade.', tone: 'confirm' };
    return { label: 'WAIT FOR ENTRY PRICE', detail: 'Wait for price to reach the calculated entry trigger and confirm the setup. No trade yet.', tone: 'wait' };
  }, [selectedQuote?.price, quoteFresh, plan, direction]);

  return <section className="intraday-wrap">
    <div className="intraday-heading"><div><p className="eyebrow">INTRADAY · CASH EQUITY · NSE</p><h2>Intraday trading desk</h2><p className="muted">₹10,000 starting pool · one core pick + one flexible pick · capital compounds after each day.</p></div><span className="intraday-tag">Paper-trade first</span></div>
    <div className="market-feed-panel">
      <div className="market-feed-heading"><div><p className="eyebrow">SECONDARY PRICE CHECK · MONEYCONTROL</p><h3>Current market prices</h3><p className="muted">Refreshes every 60 seconds · Compare against Groww before trading</p></div><button type="button" className="intraday-refresh" onClick={() => void refreshQuotes()} disabled={quoteLoading}>{quoteLoading ? 'Updating…' : 'Refresh prices'}</button></div>
      <div className="market-feed-grid">{CANDIDATES.map(item => {
        const q = quotes.find(candidate => candidate.symbol === item.symbol);
        const age = q?.updatedEpoch ? Math.max(0, (Date.now() / 1000 - q.updatedEpoch) / 60) : null;
        const fresh = Boolean(q && age !== null && age <= 5 && q.marketState === 'OPEN');
        const estimate = q?.previousClose && q.previousClose > 0 ? q.previousClose : null;
        return <button type="button" key={item.symbol} className={symbol === item.symbol ? 'market-quote-card selected' : 'market-quote-card'} onClick={() => setSymbol(item.symbol)}>
          <span className="market-quote-symbol">{item.symbol}</span>
          {q ? <><strong>{rupees(q.price)}</strong><span className={q.change >= 0 ? 'quote-positive' : 'quote-negative'}>{q.change >= 0 ? '+' : ''}{rupees(q.change)} ({q.changePercent.toFixed(2)}%)</span><small>{fresh ? 'LIVE · timestamp checked' : q.status === 'LAST TRADED' ? 'LAST TRADED · market closed' : 'DELAYED / VERIFY'}</small><small>Updated: {q.updatedAt}</small></> : <><strong>{estimate ? rupees(estimate) : 'Price unavailable'}</strong><small>{estimate ? 'ESTIMATE · previous close, not live' : 'No verified quote or estimate'}</small></>}
        </button>;
      })}</div>
      <div className="market-feed-foot"><span>Source: Moneycontrol secondary quote · Last fetch: {quoteUpdated ? new Date(quoteUpdated).toLocaleTimeString('en-IN') : 'Not yet successful'}</span><a href="https://www.moneycontrol.com/stocksmarketsindia/" target="_blank" rel="noreferrer">Open Moneycontrol</a></div>
      {quoteErrors.length > 0 && <p className="intraday-warning">Some prices could not be retrieved: {quoteErrors.slice(0, 3).join(' · ')}</p>}
      <p className="intraday-hint">Any estimate is explicitly labelled and uses the last available previous-close value only. Estimates and stale prices are not valid entry signals. If no value is returned, InvestIQ shows unavailable instead of inventing a price.</p>
    </div>
    <div className="intraday-config-panel">
      <div><p className="eyebrow">ACTIVE ANALYSIS CONFIGURATION</p><h3>Intraday + short-term scanner</h3><p className="muted">Both same-day trades and 2–10 trading-day setups are enabled. Scan scope: broad, liquid NSE shares.</p></div>
      <div className="intraday-config-pills"><span>₹10,000 trading pool</span><span>2 recommendations maximum</span><span>1 Core + 1 Flexible</span><span>Intraday + 2–10 days</span><span>Broad liquid NSE universe</span></div>
      <p className="intraday-hint">Moneycontrol remains a secondary quote comparison only. Historical patterns and scanner rankings come from the authorized Groww candle feed; if it is not connected, no historical top-five ranking or trade signal is generated.</p>

      <p className="intraday-hint">Historical scanner: up to 365 calendar days of daily candles, 45 days of 5-minute candles (top 20 candidates), and 7 days of 1-minute refinement (top 5 intraday candidates). Groww currently advertises API access at ₹499/month plus taxes; live and historical data require an active subscription and access token.</p>
      <div className="history-scan-actions">
        <button type="button" className="intraday-refresh" onClick={() => void runHistoricalScan()} disabled={historyLoading}>{historyLoading ? 'Scanning historical candles…' : 'Run historical NSE scan'}</button>
        <span className="muted">50 liquid NSE candidates · read-only · no orders</span>
      </div>
      {historyStatus && !historyStatus.configured && <p className="intraday-warning">Groww historical data is not connected. The connector is deployed, but it needs GROWW_ACCESS_TOKEN in Supabase Edge Function secrets. Groww advertises its API data plan at ₹499 + taxes/month; no subscription has been purchased or activated. Do not paste API keys or tokens into this page.</p>}
      {historyError && <p className="intraday-warning">{historyError}</p>}
      {historyScan && <div className="history-scan-results">
        <div className="history-coverage">
          <strong>Data coverage</strong>
          <span>{historyScan.dataCoverage?.dailyStocks ?? 0}/50 daily histories</span>
          <span>{historyScan.dataCoverage?.fiveMinuteStocks ?? 0}/20 five-minute histories</span>
          <span>{historyScan.dataCoverage?.oneMinuteStocks ?? 0}/5 one-minute histories</span>
          <small>Fetched {new Date(historyScan.fetchedAt).toLocaleString('en-IN')}</small>
        </div>
        <h4>Top 5 · Intraday</h4>
        {(historyScan.intradayTop ?? []).map((item: any, index: number) => <div className="history-result-row" key={'i'+item.symbol}><strong>{index+1}. {item.symbol}</strong><span>Score {item.score}/100</span><span>{item.pattern}</span><small>VWAP {item.vwap ? rupees(item.vwap) : 'Unavailable'} · Volume {Number(item.volumeRatio ?? 0).toFixed(2)}× average</small></div>)}
        <h4>Top 5 · 2–10 day watchlist</h4>
        {(historyScan.dailyTop ?? []).map((item: any, index: number) => <div className="history-result-row" key={'d'+item.symbol}><strong>{index+1}. {item.symbol}</strong><span>Score {item.score}/100</span><span>{item.pattern}</span><small>20-day momentum {Number(item.momentum20d ?? 0).toFixed(2)}% · RSI {Number(item.rsi14 ?? 0).toFixed(1)} · Volume {Number(item.volumeRatio ?? 0).toFixed(2)}×</small></div>)}
        <h4>1-minute entry refinement · top 5</h4>
        {(historyScan.oneMinuteTop ?? []).map((item: any) => <div className="history-result-row" key={'m'+item.symbol}><strong>{item.symbol}</strong><span>{item.bars} candles</span><span>{item.analysis?.pattern ?? item.error ?? 'No 1-minute pattern'}</span><small>VWAP {item.analysis?.vwap ? rupees(item.analysis.vwap) : 'Unavailable'} · Volume {Number(item.analysis?.volumeRatio ?? 0).toFixed(2)}× average · Score {item.analysis?.score ?? 0}/100</small></div>)}
        <h4>Maximum 2 trade ideas</h4>
        {(historyScan.recommendations ?? []).map((item: any) => <div className="history-result-row trade-level-card" key={item.symbol+item.slot}>
          <strong>{item.slot} · {item.symbol} · {item.horizon}</strong><span>{item.action}</span><span>{item.pattern}</span>
          <div className="trade-level-grid">
            <div><small>BUY PRICE · trigger above</small><strong>{item.entryTrigger ? rupees(item.entryTrigger) : 'NOT AVAILABLE'}</strong></div>
            <div><small>SELL PRICE · book profit T1</small><strong>{item.target1 ? rupees(item.target1) : 'NOT AVAILABLE'}</strong></div>
            <div><small>SELL PRICE · book profit T2</small><strong>{item.target2 ? rupees(item.target2) : 'NOT AVAILABLE'}</strong></div>
            <div><small>STOP-LOSS · exit if wrong</small><strong>{item.stopLoss ? rupees(item.stopLoss) : 'NOT AVAILABLE'}</strong></div>
            <div><small>QUANTITY</small><strong>{item.quantity ?? 0} shares</strong></div>
            <div><small>ESTIMATED RISK</small><strong>{item.estimatedRisk ? rupees(item.estimatedRisk) : '—'}</strong></div>
          </div>
          <small>Quote age: {item.quoteAgeMinutes === null ? 'unknown' : Number(item.quoteAgeMinutes).toFixed(1)+' min'} · {item.stopBasis}</small>
          <small>For a BUY trade: enter only after price crosses the BUY trigger and the signal is confirmed. SELL/exit at T1 or T2, or exit at stop-loss. If status is WAIT, do not place the trade.</small>
        </div>)}
        <p className="intraday-hint">These are rule-based research ranks, not probabilities or guaranteed trades. If quote timestamps are stale, candles are missing, or the signal is weak, the action must remain WAIT. Verify the price on Groww before any decision.</p>
      </div>}
    </div>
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
        <div className="selected-quote"><div><small>Moneycontrol price · {selectedQuote ? (quoteFresh ? 'LIVE CHECK' : selectedQuote.status) : estimatePrice ? 'ESTIMATE ONLY' : 'UNAVAILABLE'}</small><strong>{selectedQuote ? rupees(selectedQuote.price) : estimatePrice ? `${rupees(estimatePrice)} · previous close estimate` : 'No price available'}</strong><small>{selectedQuote?.updatedAt ? `Updated ${selectedQuote.updatedAt}` : 'No verified timestamp'}</small></div><a href="https://groww.in/stocks" target="_blank" rel="noreferrer">Check Groww</a></div>
        <label>Groww current price (₹) · enter to compare<input type="number" min="0" step="0.05" value={growwPrice} onChange={e=>setGrowwPrice(e.target.value)} placeholder="Type price shown in Groww"/></label>
        {priceDifference !== null && <p className="intraday-hint">Moneycontrol vs Groww: {priceDifference >= 0 ? '+' : ''}{rupees(priceDifference)} ({(priceDifference / comparison * 100).toFixed(2)}%). Check timestamps and exchange before using either price.</p>}
        <div className="auto-levels-heading"><strong>Automatic trade levels</strong><button type="button" className="intraday-refresh" onClick={() => setAutoLevels(true)}>Use automatic levels</button></div>
        <p className="intraday-hint">{autoLevelsNote} {autoLevels ? 'You can still edit either value manually.' : 'Manual mode is active; select “Use automatic levels” to recalculate.'}</p>
        <div className={`auto-decision-card ${decision.tone}`}>
          <small>WHAT TO DO NOW · RULE-BASED STATUS</small>
          <strong>{decision.label}</strong>
          <p>{decision.detail}</p>
          <span>Current quote: {selectedQuote && quoteFresh ? rupees(selectedQuote.price) : 'Not fresh / unavailable'} · refreshed about every 60 seconds</span>
        </div>
        <div className="auto-level-fields">
          <label>BUY / SELL ENTRY TRIGGER (₹)<input type="text" value={entry ? rupees(Number(entry)) : 'Waiting for fresh quote'} readOnly /></label>
          <label>STOP-LOSS · exit price (₹)<input type="text" value={stop ? rupees(Number(stop)) : 'Unavailable'} readOnly /></label>
        </div>
        <div className="intraday-results">
          <div><small>Slot allocation cap</small><strong>{rupees(plan.allocation)}</strong></div>
          <div><small>Risk allowance</small><strong>{rupees(plan.riskBudget)}</strong></div>
          <div><small>Maximum quantity</small><strong>{plan.valid ? plan.shares : '—'} shares</strong></div>
          <div><small>Estimated position value</small><strong>{plan.valid ? rupees(plan.shares * plan.e) : '—'}</strong></div>
          <div><small>Estimated risk before costs</small><strong className="risk-text">{plan.valid ? rupees(plan.risk) : '—'}</strong></div>
          <div><small>SELL PRICE · Target 1 (1.5R)</small><strong className="reward-text">{plan.valid ? rupees(plan.target1) : '—'}</strong></div>
          <div><small>SELL PRICE · Target 2 (2R)</small><strong className="reward-text">{plan.valid ? rupees(plan.target2) : '—'}</strong></div>
          <div><small>LIVE QUOTE AGE</small><strong>{quoteAge !== null ? quoteAge.toFixed(1)+' min' : 'Unknown'}</strong></div>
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
    <p className="intraday-disclaimer">The ₹1,500 daily profit figure is an aspiration, not a forecast or guarantee. Moneycontrol prices may be delayed or unavailable; 'LIVE' is only a freshness indicator based on the returned timestamp and market state, not an exchange guarantee. Estimates use previous close and are never treated as live prices or trade signals. Verify the same NSE quote in Groww before entry. This module does not place orders. Candidate names are a scan list, not recommendations. Use paper trading first.</p>
  </section>;
}
