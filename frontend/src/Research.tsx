import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, ArrowDownRight, ArrowUpRight, BarChart3, BookOpen, ExternalLink, RefreshCw, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import './Research.css';

type Candle = { date: string; open: number; high: number; low: number; close: number; volume: number };
type Analysis = {
  symbol: string; candles: Candle[]; latest: Candle; previous: Candle | null;
  sma20: number; sma50: number; sma200: number; rsi: number; macd: number; signal: number;
  avgVolume20: number; score: number; verdict: 'BUY-WATCH' | 'WATCH' | 'CAUTION';
  reasons: string[]; pattern: string; support: number; resistance: number; stop: number; target: number;
};
const UNIVERSE = ['RELIANCE','TCS','HDFCBANK','ICICIBANK','INFY','SBIN','BHARTIARTL','LT','ITC','AXISBANK','KOTAKBANK','BAJFINANCE','M&M','MARUTI','SUNPHARMA','TATAMOTORS','TITAN','NTPC','POWERGRID','ULTRACEMCO'];
const money = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const average = (xs: number[]) => xs.length ? xs.reduce((a,b) => a+b, 0) / xs.length : 0;
const ema = (xs: number[], period: number) => {
  if (xs.length < period) return [];
  const k = 2 / (period + 1); const out = Array(xs.length).fill(null) as (number | null)[];
  let value = average(xs.slice(0, period)); out[period - 1] = value;
  for (let i = period; i < xs.length; i++) { value = xs[i] * k + value * (1-k); out[i] = value; }
  return out;
};
const rsiValue = (xs: number[]) => {
  if (xs.length < 15) return 50;
  let gain = 0, loss = 0;
  for (let i = xs.length - 14; i < xs.length; i++) { const d = xs[i] - xs[i-1]; if (d > 0) gain += d; else loss -= d; }
  const rs = (gain / 14) / ((loss / 14) || 0.000001);
  return 100 - 100 / (1 + rs);
};
function analyse(symbol: string, candles: Candle[]): Analysis | null {
  if (candles.length < 60) return null;
  const closes = candles.map(c => c.close), latest = candles[candles.length - 1], previous = candles[candles.length - 2] ?? null;
  const sma20 = average(closes.slice(-20)), sma50 = average(closes.slice(-50)), sma200 = closes.length >= 200 ? average(closes.slice(-200)) : 0;
  const rsi = rsiValue(closes);
  const fast = ema(closes, 12), slow = ema(closes, 26);
  const macdSeries = closes.map((_, i) => fast[i] !== null && slow[i] !== null ? (fast[i] as number) - (slow[i] as number) : 0);
  const signalSeries = ema(macdSeries, 9);
  const macd = macdSeries[macdSeries.length - 1] ?? 0, signal = signalSeries[signalSeries.length - 1] ?? 0;
  const avgVolume20 = average(candles.slice(-21, -1).map(c => c.volume));
  const scoreParts = [
    latest.close > sma20 && sma20 > sma50,
    sma200 > 0 && latest.close > sma200,
    rsi >= 50 && rsi <= 68,
    macd > signal,
    avgVolume20 > 0 && latest.volume > avgVolume20 * 1.25
  ];
  const score = scoreParts.filter(Boolean).length;
  const reasons: string[] = [];
  reasons.push(latest.close > sma20 ? 'Price is above its 20-day average' : 'Price is below its 20-day average');
  reasons.push(sma200 > 0 ? (latest.close > sma200 ? 'Above 200-day long-term trend' : 'Below 200-day long-term trend') : 'Not enough history for 200-day trend');
  reasons.push('RSI ' + rsi.toFixed(0) + (rsi > 70 ? ' — overheated' : rsi < 40 ? ' — weak momentum' : ' — momentum check'));
  reasons.push(macd > signal ? 'MACD is above its signal line' : 'MACD is below its signal line');
  if (avgVolume20 > 0) reasons.push(latest.volume > avgVolume20 * 1.25 ? 'Volume is above its 20-day average' : 'No strong volume expansion');
  const p = candles[candles.length - 2], p2 = candles[candles.length - 3];
  let pattern = 'No clear candle pattern';
  if (p && p2 && latest.close > latest.open && p.close < p.open && latest.close > p.open && latest.open < p.close) pattern = 'Bullish engulfing candidate';
  else if (p && p2 && latest.close < latest.open && p.close > p.open && latest.open > p.close && latest.close < p.open) pattern = 'Bearish engulfing candidate';
  else if (latest.close > latest.open && (Math.min(latest.open, latest.close) - latest.low) > (latest.high - Math.max(latest.open, latest.close)) * 2) pattern = 'Hammer candidate';
  const recent = candles.slice(-20);
  const support = Math.min(...recent.map(c => c.low)), resistance = Math.max(...recent.map(c => c.high));
  const risk = Math.max(latest.close - support, latest.close * 0.025);
  const verdict = score >= 4 && rsi < 70 ? 'BUY-WATCH' : score >= 2 ? 'WATCH' : 'CAUTION';
  return { symbol, candles, latest, previous, sma20, sma50, sma200, rsi, macd, signal, avgVolume20, score, verdict, reasons, pattern, support, resistance, stop: latest.close - risk, target: latest.close + risk * 2 };
}
function dateAgo(days: number) { const d = new Date(); d.setDate(d.getDate() - days); return d.toISOString().slice(0,10); }
async function fetchStock(symbol: string): Promise<Analysis | null> {
  const url = `https://api.tejhq.dev/v1/ohlcv/nse/${encodeURIComponent(symbol)}?from=${dateAgo(420)}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Data source returned ${response.status}`);
  const payload = await response.json();
  const candles = (payload.data ?? []).map((r: any) => ({ date: r.date, open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: Number(r.volume) })).filter((r: Candle) => r.date && Number.isFinite(r.close) && r.close > 0).sort((a: Candle,b: Candle) => a.date.localeCompare(b.date));
  return analyse(symbol, candles);
}

export default function Research() {
  const [items, setItems] = useState<Analysis[]>([]);
  const [selected, setSelected] = useState('RELIANCE');
  const [customSymbol, setCustomSymbol] = useState('');
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [filter, setFilter] = useState<'ALL'|'BUY-WATCH'|'WATCH'|'CAUTION'>('ALL');

  async function load() {
    setLoading(true); setError(''); setProgress(0);
    const results: Analysis[] = [];
    let completed = 0;
    await Promise.all(UNIVERSE.map(async symbol => {
      try { const result = await fetchStock(symbol); if (result) results.push(result); }
      catch { /* One unavailable symbol should not stop the rest of the watch universe. */ }
      finally { completed++; setProgress(completed); }
    }));
    results.sort((a,b) => b.score - a.score || b.latest.close / b.sma20 - a.latest.close / a.sma20);
    if (results.length) setItems(results); setLastRefresh(new Date());
    if (!results.length) setError('The free end-of-day data source could not be reached. Please retry shortly.');
    setLoading(false);
  }
  useEffect(() => { void load(); }, []);

  async function searchSymbol(event: FormEvent) {
    event.preventDefault(); const symbol = customSymbol.trim().toUpperCase().replace(/[^A-Z0-9&-]/g, '');
    if (!symbol) return;
    setLoading(true); setError('');
    try {
      const result = await fetchStock(symbol);
      if (!result) throw new Error('Not enough historical data was returned for this symbol.');
      setItems(current => [result, ...current.filter(x => x.symbol !== symbol)]);
      setSelected(symbol); setCustomSymbol('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load this stock.'); }
    finally { setLoading(false); }
  }

  const visible = useMemo(() => items.filter(x => filter === 'ALL' || x.verdict === filter), [items, filter]);
  const current = items.find(x => x.symbol === selected) ?? visible[0] ?? items[0];
  const chartData = current?.candles.slice(-90).map(c => ({ ...c, day: c.date.slice(5), sma20: undefined })) ?? [];
  const latestChange = current?.previous ? current.latest.close - current.previous.close : 0;
  const changePct = current?.previous ? latestChange / current.previous.close * 100 : 0;
  const tradePlan = current ? (() => {
    const price = current.latest.close;
    const entryLow = Math.min(current.sma20, price) * 0.995;
    const entryHigh = Math.max(current.sma20, price) * 1.005;
    const breakoutTrigger = current.resistance * 1.003;
    const supportFloor = Math.min(current.support, current.sma50 || current.support);
    const riskPerShare = Math.max(price * 0.025, price - supportFloor, price * 0.015);
    const stop = Math.max(0.01, Math.min(entryLow, price) - riskPerShare);
    const risk = Math.max(0.01, entryHigh - stop);
    return { entryLow, entryHigh, breakoutTrigger, stop, target1: entryHigh + risk * 2, target2: entryHigh + risk * 3, riskReward: 2 };
  })() : null;
  const moneycontrolSearch = current ? `https://www.google.com/search?q=site%3Amoneycontrol.com+${encodeURIComponent(current.symbol + " share price results analysis")}` : "https://www.moneycontrol.com/stocksmarketsindia/";

  return <section className="research-wrap">
    <div className="research-heading">
      <div><p className="eyebrow">INDIAN EQUITY INTELLIGENCE</p><h2>Market research &amp; signals</h2><p className="muted">Daily trend, momentum, volume and price-pattern analysis across a curated NSE watch universe.</p></div>
      <button className="secondary" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''}/> {loading ? `Scanning ${progress}/${UNIVERSE.length}` : 'Refresh data'}</button>
    </div>
    <div className="data-source-note"><ShieldCheck size={16}/><span><strong>Private research · Free end-of-day feed</strong><br/>TejHQ / NSE bhavcopy · Updated after market close, generally next morning. This is not a live intraday feed.</span><a href="https://tejhq.dev/data-terms" target="_blank" rel="noreferrer">Data terms <ExternalLink size={12}/></a></div>
    {error && <div className="error-banner">{error}</div>}
    <div className="research-toolbar">
      <form onSubmit={searchSymbol}><Search size={16}/><input value={customSymbol} onChange={e => setCustomSymbol(e.target.value)} placeholder="Find NSE symbol, e.g. TRENT"/><button className="primary" disabled={loading}>Analyse</button></form>
      <span className="muted">{lastRefresh ? `Checked ${lastRefresh.toLocaleTimeString('en-IN', {hour:'2-digit',minute:'2-digit'})}` : 'Waiting for data'}</span>
    </div>
    <div className="signal-filters">{(['ALL','BUY-WATCH','WATCH','CAUTION'] as const).map(f => <button key={f} className={filter === f ? 'filter-chip active' : 'filter-chip'} onClick={() => setFilter(f)}>{f === 'ALL' ? 'All stocks' : f}</button>)}</div>
    <div className="research-grid">
      <div className="signal-list">
        <div className="signal-list-head"><strong>Stock opportunities</strong><span>{visible.length} analysed</span></div>
        {loading && !items.length ? <div className="research-empty"><Activity size={22}/><p>Loading end-of-day prices… {progress}/{UNIVERSE.length}</p></div> : visible.map(item => <button key={item.symbol} className={current?.symbol === item.symbol ? 'signal-row selected' : 'signal-row'} onClick={() => setSelected(item.symbol)}>
          <span className="signal-symbol"><strong>{item.symbol}</strong><small>{item.latest.date}</small></span>
          <span className="signal-price"><strong>{money(item.latest.close)}</strong><small>{item.score}/5 signal score</small></span>
          <span className={`verdict ${item.verdict.toLowerCase().replace('-', '')}`}>{item.verdict}</span>
        </button>)}
        {!loading && !visible.length && !error && <div className="research-empty"><p>No stocks match this filter yet.</p></div>}
      </div>
      <div className="research-detail">
        {current ? <>
          <div className="detail-title"><div><span className="eyebrow">NSE · {current.symbol}</span><h3>{current.symbol}</h3><span className="muted">Latest session: {current.latest.date}</span></div><span className={`verdict large ${current.verdict.toLowerCase().replace('-', '')}`}>{current.verdict}</span></div>
          <div className="detail-price"><strong>{money(current.latest.close)}</strong><span className={latestChange >= 0 ? 'positive' : 'negative'}>{latestChange >= 0 ? <ArrowUpRight size={15}/> : <ArrowDownRight size={15}/>} {money(Math.abs(latestChange))} ({changePct.toFixed(2)}%)</span></div>
          <div className="chart-box"><ResponsiveContainer width="100%" height={230}><AreaChart data={chartData}><defs><linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#43d6a0" stopOpacity={0.28}/><stop offset="100%" stopColor="#43d6a0" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#263448" strokeDasharray="3 3"/><XAxis dataKey="day" tick={{fill:'#8292a8',fontSize:10}} minTickGap={28}/><YAxis domain={['auto','auto']} tick={{fill:'#8292a8',fontSize:10}} width={58} tickFormatter={v => Number(v).toLocaleString('en-IN')}/><Tooltip contentStyle={{background:'#111a29',border:'1px solid #35445a',borderRadius:8,color:'#e8edf5'}} formatter={(v) => money(Number(v))}/><Area type="monotone" dataKey="close" stroke="#43d6a0" strokeWidth={2} fill="url(#priceFill)" dot={false}/></AreaChart></ResponsiveContainer></div>
          <div className="indicator-grid"><div><small>RSI (14)</small><strong>{current.rsi.toFixed(1)}</strong><span>{current.rsi > 70 ? 'Overbought zone' : current.rsi < 30 ? 'Oversold zone' : 'Neutral momentum'}</span></div><div><small>MACD</small><strong className={current.macd >= current.signal ? 'positive' : 'negative'}>{current.macd.toFixed(2)}</strong><span>{current.macd >= current.signal ? 'Above signal' : 'Below signal'}</span></div><div><small>SMA 20 / 50</small><strong>{money(current.sma20)}</strong><span>50-day: {money(current.sma50)}</span></div><div><small>SMA 200</small><strong>{current.sma200 ? money(current.sma200) : 'Not available'}</strong><span>{current.sma200 && current.latest.close > current.sma200 ? 'Above long trend' : 'Long trend check'}</span></div></div>
          <div className="pattern-box"><div><BarChart3 size={16}/><strong>Pattern check</strong></div><p>{current.pattern}</p><small>20-session support: {money(current.support)} · Resistance: {money(current.resistance)}</small></div>
          <section className="trade-plan">
            <div className="trade-plan-head"><div><span className="eyebrow">PREDEFINED PRICE PLAN</span><h4>{current.verdict === 'BUY-WATCH' ? 'Potential bullish setup' : current.verdict === 'WATCH' ? 'Wait for confirmation' : 'No entry setup currently'}</h4></div><span className="plan-tag">EOD-based · Not live</span></div>
            <div className="plan-grid">
              <div><small>Pullback watch zone</small><strong>{money(tradePlan!.entryLow)} – {money(tradePlan!.entryHigh)}</strong></div>
              <div><small>Breakout confirmation</small><strong>{money(tradePlan!.breakoutTrigger)}</strong></div>
              <div><small>Risk exit / stop reference</small><strong className="negative">{money(tradePlan!.stop)}</strong></div>
              <div><small>Target 1 (2R)</small><strong className="positive">{money(tradePlan!.target1)}</strong></div>
              <div><small>Target 2 (3R)</small><strong className="positive">{money(tradePlan!.target2)}</strong></div>
              <div><small>Setup invalidation</small><strong>Daily close below {money(tradePlan!.stop)}</strong></div>
            </div>
            <p className="plan-explanation">{current.verdict === 'BUY-WATCH' ? 'The technical score is constructive, but wait for price to enter the pullback zone or close above the breakout trigger with convincing volume. Do not chase a sharp gap-up.' : current.verdict === 'WATCH' ? 'The indicators are mixed. Keep this stock on the watchlist and wait for price to reclaim its short-term trend with stronger volume before considering an entry.' : 'The current technical structure is weak. Avoid treating the calculated levels as a buy signal; wait for trend and momentum to improve.'} Levels are formula-based planning references from the latest daily candle, not guaranteed support or future prices.</p>
          </section>
          <div className="reasons-box"><strong>Why this signal?</strong>{current.reasons.map(r => <p key={r}><span>•</span>{r}</p>)}</div>
          <section className="study-box">
            <div className="study-heading"><div><span className="eyebrow">DEEP-DIVE STUDY NOTES</span><h4>How to evaluate {current.symbol}</h4></div><BookOpen size={16}/></div>
            <div className="study-columns">
              <div><strong>Technical study</strong><p><b>Trend:</b> Compare price with 20, 50 and 200-day averages. A rising 20 above a rising 50 is generally healthier than a price-only crossover.</p><p><b>Momentum:</b> RSI around 50–65 can indicate positive momentum; above 70 may mean an extended move. Confirm MACD direction rather than using either indicator alone.</p><p><b>Price levels:</b> Support is an area where buyers previously appeared; resistance is an area where sellers previously appeared. They are zones, not exact guarantees.</p></div>
              <div><strong>Fundamental study checklist</strong><p>Before investing, review 3–5 years of sales and profit growth, operating margins, debt/equity, cash-flow conversion, return on capital, promoter pledging, and recent quarterly guidance.</p><p>Compare P/E, P/B or EV/EBITDA with the company's own history and listed peers. A low valuation alone does not make a stock cheap.</p><p>Read the latest results, investor presentation, exchange announcements and auditor remarks before forming a long-term view.</p></div>
            </div>
            <a className="moneycontrol-link" href={moneycontrolSearch} target="_blank" rel="noreferrer">Find {current.symbol} research on Moneycontrol <ExternalLink size={14}/></a>
            <a className="moneycontrol-link" href="https://www.moneycontrol.com/stocksmarketsindia/" target="_blank" rel="noreferrer">Open Moneycontrol market dashboard <ExternalLink size={14}/></a>
          </section>
        </> : <div className="research-empty"><TrendingUp size={26}/><p>Choose a stock to inspect its technical setup.</p></div>}
      </div>
    </div>
    <p className="research-disclaimer">Signals and price plans are educational research aids, not personalised financial advice or guaranteed buy/sell calls. Entry, stop and target levels are formula-based references from end-of-day data; they can fail, and are not trade instructions. Prices may be unadjusted for corporate actions. Verify live prices, liquidity, results and company disclosures before acting.</p>
  </section>;
}
