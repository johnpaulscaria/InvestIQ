import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Activity, ArrowUpRight, Eye, EyeOff, LogOut, Plus, ShieldCheck, Trash2, Wallet } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import './styles.css';
import Research from './Research';
import IntradayStrategy from './IntradayStrategy';
import MoneyManagement, { getMoneySummary } from './MoneyManagement';
import { BarChart3, Home, WalletCards } from 'lucide-react';

type Portfolio = { id: string; name: string };
type Holding = {
  id: string; portfolio_id: string; symbol: string; company_name: string;
  exchange: 'NSE' | 'BSE'; quantity: number; average_buy_price: number;
  reference_price: number | null; notes: string | null;
};
type WatchItem = { id: string; symbol: string; exchange: 'NSE' | 'BSE' };
type HoldingForm = {
  symbol: string; company_name: string; exchange: 'NSE' | 'BSE';
  quantity: string; average_buy_price: string; reference_price: string;
};
const emptyHolding: HoldingForm = { symbol: '', company_name: '', exchange: 'NSE', quantity: '', average_buy_price: '', reference_price: '' };
const money = (value: number) => '₹' + value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');
  const [notice, setNotice] = useState('');
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [watchlist, setWatchlist] = useState<WatchItem[]>([]);
  const [workspaceBusy, setWorkspaceBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [showHoldingForm, setShowHoldingForm] = useState(false);
  const [holdingForm, setHoldingForm] = useState<HoldingForm>(emptyHolding);
  const [watchSymbol, setWatchSymbol] = useState('');
  const [watchExchange, setWatchExchange] = useState<'NSE' | 'BSE'>('NSE');
  const [activeModule, setActiveModule] = useState<'home' | 'investments' | 'money'>('money');
  const [smsSummary, setSmsSummary] = useState({ income: 0, expenses: 0, investments: 0 });

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setAuthReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user ?? null));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!user || !client) { setPortfolio(null); setHoldings([]); setWatchlist([]); return; }
    let cancelled = false;
    const load = async () => {
      setWorkspaceBusy(true); setActionError('');
      try {
        const profile = await client.from('profiles').upsert({
          id: user.id, display_name: user.user_metadata?.full_name ?? user.email?.split('@')[0] ?? null
        }, { onConflict: 'id' });
        if (profile.error) throw profile.error;
        let { data: portfolios, error } = await client.from('portfolios').select('id,name').order('created_at', { ascending: true }).limit(1);
        if (error) throw error;
        if (!portfolios?.length) {
          const created = await client.from('portfolios').insert({ user_id: user.id, name: 'My Portfolio', base_currency: 'INR' }).select('id,name').single();
          if (created.error) throw created.error;
          portfolios = [created.data];
        }
        const current = portfolios[0] as Portfolio;
        const [holdingResult, watchResult] = await Promise.all([
          client.from('holdings').select('*').eq('portfolio_id', current.id).order('created_at', { ascending: false }),
          client.from('watchlist_items').select('id,symbol,exchange').order('created_at', { ascending: false })
        ]);
        if (holdingResult.error) throw holdingResult.error;
        if (watchResult.error) throw watchResult.error;
        if (!cancelled) { setPortfolio(current); setHoldings((holdingResult.data ?? []) as Holding[]); setWatchlist((watchResult.data ?? []) as WatchItem[]); }
      } catch (error) { if (!cancelled) setActionError(errorText(error)); }
      finally { if (!cancelled) setWorkspaceBusy(false); }
    };
    void load();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!supabase || !user) { setSmsSummary({ income: 0, expenses: 0, investments: 0 }); return; }
    let cancelled = false;
    supabase.from('money_transactions').select('amount,direction,category').eq('user_id', user.id).limit(5000)
      .then(({ data, error }) => {
        if (cancelled || error) return;
        const rows = data ?? [];
        setSmsSummary({
          income: rows.filter(x => x.direction === 'INCOME').reduce((s,x) => s + Number(x.amount), 0),
          expenses: rows.filter(x => x.direction === 'EXPENSE' && x.category !== 'Investment').reduce((s,x) => s + Number(x.amount), 0),
          investments: rows.filter(x => x.direction === 'EXPENSE' && x.category === 'Investment').reduce((s,x) => s + Number(x.amount), 0)
        });
      });
    return () => { cancelled = true; };
  }, [user]);

  const invested = useMemo(() => holdings.reduce((sum, item) => sum + Number(item.quantity) * Number(item.average_buy_price), 0), [holdings]);
  const referenceValue = useMemo(() => holdings.reduce((sum, item) => sum + Number(item.quantity) * Number(item.reference_price ?? item.average_buy_price), 0), [holdings]);
  const profitLoss = referenceValue - invested;
  const hasReferencePrices = holdings.some(item => item.reference_price !== null);

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); if (!supabase) return;
    setAuthBusy(true); setAuthError(''); setNotice('');
    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { full_name: fullName.trim() } } });
        if (error) throw error;
        if (!data.session) setNotice('Account created. Check your email for the verification link, then sign in.');
        else setNotice('Account created successfully.');
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (error) { setAuthError(errorText(error)); }
    finally { setAuthBusy(false); }
  }

  async function resetPassword() {
    if (!supabase || !email.trim()) { setAuthError('Enter your email address first.'); return; }
    setAuthBusy(true); setAuthError(''); setNotice('');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.href });
    if (error) setAuthError(error.message);
    else setNotice('If an account exists for that email, a password reset link has been sent.');
    setAuthBusy(false);
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setActionError(error.message);
  }

  async function addHolding(event: FormEvent) {
    event.preventDefault(); if (!supabase || !user || !portfolio) return;
    const quantity = Number(holdingForm.quantity), average = Number(holdingForm.average_buy_price);
    const reference = holdingForm.reference_price.trim() ? Number(holdingForm.reference_price) : null;
    if (!holdingForm.symbol.trim() || !holdingForm.company_name.trim() || quantity <= 0 || average <= 0 || (reference !== null && reference < 0)) {
      setActionError('Enter a valid symbol, company name, quantity and average buy price.'); return;
    }
    setActionError('');
    const { data, error } = await supabase.from('holdings').insert({
      portfolio_id: portfolio.id, user_id: user.id, symbol: holdingForm.symbol.trim().toUpperCase(),
      company_name: holdingForm.company_name.trim(), exchange: holdingForm.exchange, quantity,
      average_buy_price: average, reference_price: reference
    }).select('*').single();
    if (error) { setActionError(error.message); return; }
    setHoldings(current => [data as Holding, ...current]); setHoldingForm(emptyHolding); setShowHoldingForm(false);
  }

  async function deleteHolding(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from('holdings').delete().eq('id', id);
    if (error) { setActionError(error.message); return; }
    setHoldings(current => current.filter(item => item.id !== id));
  }

  async function addWatchItem(event: FormEvent) {
    event.preventDefault(); if (!supabase || !user || !watchSymbol.trim()) return;
    const { data, error } = await supabase.from('watchlist_items').insert({ user_id: user.id, symbol: watchSymbol.trim().toUpperCase(), exchange: watchExchange }).select('id,symbol,exchange').single();
    if (error) { setActionError(error.message); return; }
    setWatchlist(current => [data as WatchItem, ...current]); setWatchSymbol('');
  }

  async function deleteWatchItem(id: string) {
    if (!supabase) return;
    const { error } = await supabase.from('watchlist_items').delete().eq('id', id);
    if (error) { setActionError(error.message); return; }
    setWatchlist(current => current.filter(item => item.id !== id));
  }

  if (!authReady) return <main className="loading-screen"><div className="logo">Understand<span>Money</span></div><p>Preparing UnderstandMoney…</p></main>;

  if (!isSupabaseConfigured) return (
    <main className="auth-shell"><div className="auth-card">
      <div className="logo">Understand<span>Money</span></div><div className="icon-orb"><ShieldCheck size={24}/></div>
      <h1>Secure setup needed</h1><p className="muted">UnderstandMoney's database is ready. The website still needs its two public connection settings before sign-in can work.</p>
      <div className="setup-note"><strong>Deployment settings</strong><p>Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to your hosting provider using the values from the UnderstandMoney Supabase project. Never add a secret or service-role key here.</p></div>
    </div></main>
  );

  if (!user) return (
    <main className="auth-shell"><div className="auth-card">
      <div className="auth-brand"><div className="logo">Understand<span>Money</span></div><span className="private-tag"><ShieldCheck size={13}/> Private by account</span></div>
      <div className="icon-orb"><Wallet size={24}/></div><p className="eyebrow">INDIA · PERSONAL FINANCE WORKSPACE</p>
      <h1>{authMode === 'signin' ? 'Welcome back.' : 'Create your account.'}</h1>
      <p className="muted">Your portfolio is private. Sign in to access your holdings, watchlist and investment tracking.</p>
      <div className="auth-tabs">
        <button className={authMode === 'signin' ? 'tab active' : 'tab'} onClick={() => { setAuthMode('signin'); setAuthError(''); setNotice(''); }}>Sign in</button>
        <button className={authMode === 'signup' ? 'tab active' : 'tab'} onClick={() => { setAuthMode('signup'); setAuthError(''); setNotice(''); }}>Create account</button>
      </div>
      <form className="auth-form" onSubmit={submitAuth}>
        {authMode === 'signup' && <label>Your name<input autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Full name" required/></label>}
        <label>Email address<input type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" required/></label>
        <label>Password<span className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" minLength={8} required/><button type="button" className="icon-button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></span></label>
        {authError && <p className="form-error">{authError}</p>}{notice && <p className="form-success">{notice}</p>}
        <button className="primary wide" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'signin' ? 'Sign in securely' : 'Create secure account'} <ArrowUpRight size={16}/></button>
      </form>
      {authMode === 'signin' && <button className="text-button" disabled={authBusy} onClick={resetPassword}>Forgot password?</button>}
      <div className="security-foot"><ShieldCheck size={15}/> Your portfolio is protected by account-level database permissions.</div>
    </div><p className="public-foot">Public information is separate from private account data. No broker connection or live trading is enabled.</p></main>
  );

  return (
    <main className="dashboard">
      <header className="topbar"><div><div className="logo">Understand<span>Money</span></div><small>INDIA · PERSONAL FINANCE & INVESTMENT</small></div><div className="user-menu"><span>{user.email}</span><button className="secondary" onClick={signOut}><LogOut size={15}/> Sign out</button></div></header>
      <nav className="module-nav">
        <button className={activeModule === 'money' ? 'active' : ''} onClick={() => setActiveModule('money')}><WalletCards size={15}/> Money Management</button>
        <button className={activeModule === 'home' ? 'active' : ''} onClick={() => setActiveModule('home')}><Home size={15}/> Home overview</button>
        <button className={activeModule === 'investments' ? 'active' : ''} onClick={() => setActiveModule('investments')}><BarChart3 size={15}/> Investments</button>
      </nav>
      {activeModule === 'home' && <section className="module-home">
        <p className="eyebrow">YOUR FINANCIAL COMMAND CENTRE</p><h1>Overview</h1><p className="muted">A single home view across your separate financial workspaces. Open a module to manage its details.</p>
        <div className="metrics">
          <article><small>Investment value</small><strong>{money(referenceValue)}</strong><span className="metric-caption">Manual reference prices</span></article>
          <article><small>Invested in portfolio</small><strong>{money(invested)}</strong><span className="metric-caption">{holdings.length} equity holdings</span></article>
          <article><small>Money income recorded</small><strong>{money(getMoneySummary(user.id).income + smsSummary.income)}</strong><span className="metric-caption">Money Management module</span></article>
          <article><small>Money expenses recorded</small><strong>{money(getMoneySummary(user.id).expenses + smsSummary.expenses)}</strong><span className="metric-caption">Excludes investments</span></article>
          <article><small>Investments detected</small><strong>{money(smsSummary.investments)}</strong><span className="metric-caption">SIP and mutual fund debits</span></article>
        </div>
        <div className="home-module-grid">
          <button className="module-card" onClick={() => setActiveModule('investments')}><span className="card-icon"><BarChart3 size={21}/></span><h2>Investment &amp; Market Analysis</h2><p>Portfolio, holdings, watchlist, research and intraday strategy. Investment records remain in their existing workspace.</p></button>
          <button className="module-card" onClick={() => setActiveModule('money')}><span className="card-icon"><WalletCards size={21}/></span><h2>Money Management</h2><p>Income, expenses, transactions, monthly budgets and savings goals. Managed independently from your investment portfolio.</p></button>
        </div>
      </section>}
      {activeModule === 'investments' && <>
      <section className="intro"><div><p className="eyebrow">YOUR PRIVATE WORKSPACE</p><h1>{portfolio?.name ?? 'Your investment desk'}</h1><p className="muted">A clear view of your manually maintained Indian equity portfolio.</p></div><button className="primary" onClick={() => setShowHoldingForm(v => !v)}><Plus size={16}/> Add holding</button></section>
      <div className="privacy-banner"><ShieldCheck size={17}/><span><strong>Private portfolio</strong> · Only your signed-in account can access these records.</span></div>
      {actionError && <div className="error-banner">{actionError}</div>}
      <div className="metrics">
        <article><small>Estimated portfolio value</small><strong>{money(referenceValue)}</strong><span className="metric-caption">Uses manually entered reference prices</span></article>
        <article><small>Invested amount</small><strong>{money(invested)}</strong><span className="metric-caption">Based on average buy price</span></article>
        <article><small>Unrealised P&amp;L</small><strong className={profitLoss >= 0 ? 'positive' : 'negative'}>{money(profitLoss)} ({invested ? (profitLoss / invested * 100).toFixed(2) : '0.00'}%)</strong><span className="metric-caption">{hasReferencePrices ? 'Indicative; prices are manual' : 'Add reference prices to estimate P&L'}</span></article>
        <article><small>Holdings</small><strong>{holdings.length}</strong><span className="metric-caption">Across your portfolio</span></article>
      </div>
      <IntradayStrategy />
      <Research />
      {showHoldingForm && <section className="panel form-panel"><div className="panel-heading"><div><h2>Add a holding</h2><p className="muted">Enter a position manually. Prices are not fetched live.</p></div><button className="secondary" onClick={() => setShowHoldingForm(false)}>Close</button></div>
        <form onSubmit={addHolding} className="fields">
          <label>Stock symbol<input value={holdingForm.symbol} onChange={e => setHoldingForm(v => ({...v, symbol:e.target.value}))} placeholder="e.g. RELIANCE" required/></label>
          <label>Company name<input value={holdingForm.company_name} onChange={e => setHoldingForm(v => ({...v, company_name:e.target.value}))} placeholder="e.g. Reliance Industries" required/></label>
          <label>Exchange<select value={holdingForm.exchange} onChange={e => setHoldingForm(v => ({...v, exchange:e.target.value as 'NSE'|'BSE'}))}><option value="NSE">NSE</option><option value="BSE">BSE</option></select></label>
          <label>Quantity<input type="number" min="0.000001" step="any" value={holdingForm.quantity} onChange={e => setHoldingForm(v => ({...v, quantity:e.target.value}))} required/></label>
          <label>Average buy price (₹)<input type="number" min="0.0001" step="any" value={holdingForm.average_buy_price} onChange={e => setHoldingForm(v => ({...v, average_buy_price:e.target.value}))} required/></label>
          <label>Reference price (₹) · optional<input type="number" min="0" step="any" value={holdingForm.reference_price} onChange={e => setHoldingForm(v => ({...v, reference_price:e.target.value}))} placeholder="Manual price only"/></label>
          <div className="form-actions"><button className="primary">Save holding</button></div>
        </form>
      </section>}
      <section className="panel"><div className="panel-heading"><div><h2>Your holdings</h2><p className="muted">Saved to your account and synced when you sign in on another device.</p></div><span className="count-pill">{holdings.length} positions</span></div>
        {workspaceBusy ? <p className="muted">Loading your private data…</p> : holdings.length === 0 ? <div className="empty-state"><div className="icon-orb"><Activity size={22}/></div><h3>Your portfolio starts here</h3><p className="muted">Add your first Indian stock holding. Nothing is pre-filled or shared publicly.</p><button className="primary" onClick={() => setShowHoldingForm(true)}><Plus size={16}/> Add your first holding</button></div> :
          <div className="table-wrap"><table><thead><tr><th>Company</th><th>Symbol</th><th>Qty</th><th>Avg. buy</th><th>Reference</th><th>Invested</th><th>Unrealised P&amp;L</th><th></th></tr></thead><tbody>
            {holdings.map(item => { const price = Number(item.reference_price ?? item.average_buy_price); const pnl = (price - Number(item.average_buy_price)) * Number(item.quantity); return <tr key={item.id}><td>{item.company_name}</td><td><strong>{item.symbol}</strong><small className="exchange">{item.exchange}</small></td><td>{Number(item.quantity).toLocaleString('en-IN')}</td><td>{money(Number(item.average_buy_price))}</td><td>{item.reference_price === null ? 'Not set' : money(Number(item.reference_price))}</td><td>{money(Number(item.quantity) * Number(item.average_buy_price))}</td><td className={pnl >= 0 ? 'positive' : 'negative'}>{item.reference_price === null ? '—' : money(pnl)}</td><td><button className="icon-button danger" aria-label={'Delete ' + item.symbol} onClick={() => deleteHolding(item.id)}><Trash2 size={15}/></button></td></tr>; })}
          </tbody></table></div>}
      </section>
      <section className="panel watch-panel"><div className="panel-heading"><div><h2>Watchlist</h2><p className="muted">Keep track of symbols you want to research.</p></div></div>
        <form className="watch-form" onSubmit={addWatchItem}><input aria-label="Watchlist symbol" value={watchSymbol} onChange={e => setWatchSymbol(e.target.value)} placeholder="Add NSE/BSE symbol" required/><select aria-label="Watchlist exchange" value={watchExchange} onChange={e => setWatchExchange(e.target.value as 'NSE'|'BSE')}><option>NSE</option><option>BSE</option></select><button className="primary"><Plus size={15}/> Add</button></form>
        <div className="watch-items">{watchlist.map(item => <div className="watch-item" key={item.id}><span><strong>{item.symbol}</strong><small>{item.exchange}</small></span><button className="icon-button danger" aria-label={'Remove ' + item.symbol} onClick={() => deleteWatchItem(item.id)}><Trash2 size={14}/></button></div>)}{watchlist.length === 0 && <p className="muted">Your watchlist is empty.</p>}</div>
      </section>
      <footer>UnderstandMoney · Educational tracking tool, not investment advice · No live market data or broker trading is connected.</footer>
      </>}
      {activeModule === 'money' && <MoneyManagement userId={user.id}/>}

    </main>
  );
}
