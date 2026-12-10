import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from './lib/supabase';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2, Wallet, PiggyBank, Target, ReceiptText } from 'lucide-react';

type Transaction = { id: string; title: string; amount: number; type: 'income' | 'expense'; category: string; date: string };
type Budget = { id: string; category: string; limit: number };
type Goal = { id: string; title: string; target: number; saved: number };
type MoneyData = { transactions: Transaction[]; budgets: Budget[]; goals: Goal[] };
type BankCode = 'SIB' | 'FEDERAL';
type BankAccount = { bank_code: BankCode; bank_name: string; opening_balance: number; opening_balance_date: string };
type SmsTransaction = { id: string; amount: number; merchant: string; category: string; direction: 'INCOME' | 'EXPENSE'; occurred_at: string; bank_code: BankCode | null };
const blank: MoneyData = { transactions: [], budgets: [], goals: [] };
const keyFor = (id: string) => 'investiq-money-v1-' + id;
const readData = (id: string): MoneyData => {
  try { const raw = localStorage.getItem(keyFor(id)); return raw ? { ...blank, ...JSON.parse(raw) } : blank; } catch { return blank; }
};
const fmt = (n: number) => '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: 0 });
export function getMoneySummary(userId: string) {
  const d = readData(userId);
  const income = d.transactions.filter(x => x.type === 'income').reduce((s, x) => s + x.amount, 0);
  const expenses = d.transactions.filter(x => x.type === 'expense').reduce((s, x) => s + x.amount, 0);
  return { income, expenses, balance: income - expenses, transactions: d.transactions.length };
}
export default function MoneyManagement({ userId }: { userId: string }) {
  const [data, setData] = useState<MoneyData>(() => readData(userId));
  const [smsTransactions, setSmsTransactions] = useState<SmsTransaction[]>([]);
  const [smsLoading, setSmsLoading] = useState(false);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [bankBusy, setBankBusy] = useState(false);
  const [section, setSection] = useState<'overview' | 'transactions' | 'budgets' | 'goals'>('overview');
  const [title, setTitle] = useState(''); const [amount, setAmount] = useState(''); const [type, setType] = useState<'income'|'expense'>('expense');
  const [category, setCategory] = useState('General'); const [budgetLimit, setBudgetLimit] = useState(''); const [goalTarget, setGoalTarget] = useState('');
  const [goalSaved, setGoalSaved] = useState(''); const [message, setMessage] = useState('');
  useEffect(() => { localStorage.setItem(keyFor(userId), JSON.stringify(data)); }, [data, userId]);
  useEffect(() => {
    if (!supabase) { setSmsTransactions([]); return; }
    const client = supabase;
    let cancelled = false;
    setSmsLoading(true);
    Promise.all([
      client.from('money_transactions').select('id,amount,merchant,category,direction,occurred_at,bank_code')
        .eq('user_id', userId).order('occurred_at', { ascending: false }).limit(5000),
      client.from('money_bank_accounts').select('bank_code,bank_name,opening_balance,opening_balance_date').eq('user_id', userId)
    ]).then(async ([txResult, accountResult]) => {
      if (cancelled) return;
      setSmsTransactions(txResult.error ? [] : (txResult.data ?? []) as SmsTransaction[]);
      let accounts = accountResult.error ? [] : (accountResult.data ?? []) as BankAccount[];
      if (!accountResult.error) {
        const defaults = [
          { user_id: userId, bank_code: 'FEDERAL', bank_name: 'Federal Bank', opening_balance: 35801.95 },
          { user_id: userId, bank_code: 'SIB', bank_name: 'South Indian Bank', opening_balance: 15343.30 }
        ];
        const existingCodes = new Set(accounts.map(account => account.bank_code));
        const missingAccounts = defaults.filter(account => !existingCodes.has(account.bank_code as BankCode));
        if (missingAccounts.length) {
          // Seed only missing accounts; never overwrite a balance the user has already saved.
          const saved = await client.from('money_bank_accounts').upsert(missingAccounts, { onConflict: 'user_id,bank_code' });
          if (!saved.error) {
            const refreshed = await client.from('money_bank_accounts').select('bank_code,bank_name,opening_balance,opening_balance_date').eq('user_id', userId);
            accounts = (refreshed.data ?? []) as BankAccount[];
          }
        }
      }
      if (!cancelled) { setBankAccounts(accounts); setSmsLoading(false); }
    });
    return () => { cancelled = true; };
  }, [userId]);
  const summary = useMemo(() => {
    const localIncome = data.transactions.filter(x => x.type === 'income').reduce((s,x) => s + x.amount, 0);
    const localExpenses = data.transactions.filter(x => x.type === 'expense' && x.category !== 'Investment').reduce((s,x) => s + x.amount, 0);
    const localInvestments = data.transactions.filter(x => x.type === 'expense' && x.category === 'Investment').reduce((s,x) => s + x.amount, 0);
    const smsIncome = smsTransactions.filter(x => x.direction === 'INCOME').reduce((s,x) => s + Number(x.amount), 0);
    const smsExpenses = smsTransactions.filter(x => x.direction === 'EXPENSE' && x.category !== 'Investment').reduce((s,x) => s + Number(x.amount), 0);
    const smsInvestments = smsTransactions.filter(x => x.direction === 'EXPENSE' && x.category === 'Investment').reduce((s,x) => s + Number(x.amount), 0);
    return { income: localIncome + smsIncome, expenses: localExpenses + smsExpenses, investments: localInvestments + smsInvestments,
      balance: localIncome - localExpenses - localInvestments + smsIncome - smsExpenses - smsInvestments, transactions: data.transactions.length + smsTransactions.length };
  }, [data, smsTransactions, userId]);
  const bankBalance = (code: BankCode) => {
    const account = bankAccounts.find(a => a.bank_code === code);
    if (!account) return 0;
    const movements = smsTransactions.filter(t => t.bank_code === code && new Date(t.occurred_at) >= new Date(account.opening_balance_date));
    return Number(account.opening_balance) + movements.reduce((sum, t) => sum + (t.direction === 'INCOME' ? 1 : -1) * Number(t.amount), 0);
  };
  const saveOpeningBalance = async (code: BankCode, value: string) => {
    const amount = Number(value);
    if (!supabase || !Number.isFinite(amount) || amount < 0) return;
    setBankBusy(true);
    const account = bankAccounts.find(a => a.bank_code === code);
    const result = await supabase.from('money_bank_accounts').upsert({
      user_id: userId, bank_code: code, bank_name: code === 'SIB' ? 'South Indian Bank' : 'Federal Bank',
      opening_balance: amount, opening_balance_date: account?.opening_balance_date ?? new Date().toISOString(), updated_at: new Date().toISOString()
    }, { onConflict: 'user_id,bank_code' }).select('bank_code,bank_name,opening_balance,opening_balance_date').single();
    if (result.error) setMessage('Could not save bank balance: ' + result.error.message);
    else { setBankAccounts(current => [...current.filter(a => a.bank_code !== code), result.data as BankAccount]); setMessage('Opening balance updated.'); }
    setBankBusy(false);
  };
  const spentByCategory = (cat: string) => data.transactions.filter(t => t.type === 'expense' && t.category === cat).reduce((s,t) => s+t.amount, 0);
  function addTransaction(e: FormEvent) {
    e.preventDefault(); const n = Number(amount);
    if (!title.trim() || !Number.isFinite(n) || n <= 0) return;
    setData(d => ({ ...d, transactions: [{ id: crypto.randomUUID(), title: title.trim(), amount: n, type, category, date: new Date().toISOString().slice(0,10) }, ...d.transactions] }));
    setTitle(''); setAmount(''); setMessage('Transaction saved on this device.');
  }
  function addBudget(e: React.FormEvent) {
    e.preventDefault(); const n = Number(budgetLimit); if (!category.trim() || n <= 0) return;
    setData(d => ({ ...d, budgets: [...d.budgets.filter(b => b.category !== category), { id: crypto.randomUUID(), category, limit: n }] }));
    setBudgetLimit(''); setMessage('Budget saved.');
  }
  function addGoal(e: React.FormEvent) {
    e.preventDefault(); const target = Number(goalTarget), saved = Number(goalSaved || 0);
    if (!title.trim() || target <= 0 || saved < 0) return;
    setData(d => ({ ...d, goals: [...d.goals, { id: crypto.randomUUID(), title: title.trim(), target, saved }] }));
    setTitle(''); setGoalTarget(''); setGoalSaved(''); setMessage('Goal saved.');
  }
  const tabs = [{id:'overview',label:'Overview',icon:Wallet},{id:'transactions',label:'Transactions',icon:ReceiptText},{id:'budgets',label:'Budgets',icon:PiggyBank},{id:'goals',label:'Savings goals',icon:Target}] as const;
  return <section className="money-workspace">
    <div className="money-heading"><div><p className="eyebrow">PERSONAL FINANCE</p><h1>Money Management</h1><p className="muted">A separate space for your cash flow, spending and savings.</p></div><span className="private-tag">Separate from investments</span></div>
    <nav className="module-tabs">{tabs.map(t => <button key={t.id} className={section === t.id ? 'module-tab active' : 'module-tab'} onClick={() => { setSection(t.id); setMessage(''); }}><t.icon size={15}/>{t.label}</button>)}</nav>
    {message && <p className="form-success">{message}</p>}
    {section === 'overview' && <>
      <div className="metrics money-metrics">
        <article><small>Total income recorded</small><strong className="positive">{fmt(summary.income)}</strong><span className="metric-caption">All recorded income</span></article>
        <article><small>Total expenses recorded</small><strong className="negative">{fmt(summary.expenses)}</strong><span className="metric-caption">Excludes investments</span></article>
        <article><small>Investments detected</small><strong>{fmt(summary.investments)}</strong><span className="metric-caption">SIP and mutual fund debits</span></article>
        <article><small>Net cash flow</small><strong>{fmt(summary.balance)}</strong><span className="metric-caption">Income minus expenses</span></article>
        <article><small>Transactions</small><strong>{summary.transactions}</strong><span className="metric-caption">Recorded entries</span></article>
      </div>
      <section className="panel bank-accounts-panel">
        <div className="panel-heading"><div><h2>Bank account balances</h2><p className="muted">Opening balance plus detected SMS credits and debits.</p></div><span className="count-pill">2 accounts</span></div>
        <div className="bank-account-grid">
          {([{code:'FEDERAL' as BankCode,name:'Federal Bank'},{code:'SIB' as BankCode,name:'South Indian Bank'}]).map(account => {
            const saved = bankAccounts.find(a => a.bank_code === account.code);
            const initial = account.code === 'FEDERAL' ? '35801.95' : '15343.30';
            return <article className="bank-account-card" key={account.code}>
              <small>{account.name}</small><strong>{fmt(bankBalance(account.code))}</strong>
              <span className="metric-caption">Opening: {fmt(Number(saved?.opening_balance ?? initial))}</span>
              <label>Opening balance (₹)<input type="number" min="0" step="0.01" defaultValue={saved?.opening_balance ?? initial} key={account.code + '-' + (saved?.opening_balance ?? 'initial')} onBlur={e => { if (e.target.value !== String(saved?.opening_balance ?? initial)) void saveOpeningBalance(account.code, e.target.value); }} /></label>
            </article>;
          })}
        </div>
        {bankBusy && <p className="muted">Saving account settings…</p>}
        <p className="local-note">Only SMS transactions confidently identified as SIB or Federal Bank change these balances. Unidentified alerts stay unassigned; reconcile with your bank statement.</p>
      </section>
      <div className="money-grid"><section className="panel"><div className="panel-heading"><div><h2>Recent transactions</h2><p className="muted">Your latest income and expenses.</p></div><button className="secondary" onClick={() => setSection('transactions')}>View all</button></div>
        {smsTransactions.slice(0,5).map(t => <div className="money-row" key={'sms-'+t.id}><span className={'money-icon '+(t.category === 'Investment' ? 'investment' : t.direction === 'INCOME' ? 'income' : 'expense')}>{t.category === 'Investment' ? <PiggyBank size={17}/> : t.direction === 'INCOME' ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={17}/>}</span><div className="money-row-main"><strong>{t.merchant}</strong><small>{t.category} · {new Date(t.occurred_at).toLocaleDateString('en-IN')} · {t.bank_code ?? 'Bank not identified'} · SMS</small></div><b className={t.direction === 'INCOME' ? 'positive' : 'negative'}>{t.direction === 'INCOME' ? '+' : '−'}{fmt(Number(t.amount))}</b></div>)}
        {data.transactions.slice(0,5).map(t => <div className="money-row" key={t.id}><span className={'money-icon '+t.type}>{t.type === 'income' ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={17}/>}</span><div className="money-row-main"><strong>{t.title}</strong><small>{t.category} · {t.date}</small></div><b className={t.type === 'income' ? 'positive' : 'negative'}>{t.type === 'income' ? '+' : '−'}{fmt(t.amount)}</b></div>)}
        {smsLoading && <p className="muted">Loading phone transactions…</p>}
        {!data.transactions.length && !smsTransactions.length && <p className="muted">No transactions yet. Add your first entry or connect the Android app.</p>}
      </section><section className="panel"><div className="panel-heading"><div><h2>Budgets</h2><p className="muted">Spending against category limits.</p></div><button className="secondary" onClick={() => setSection('budgets')}>Manage</button></div>
        {data.budgets.map(b => { const spent=spentByCategory(b.category); const pct=Math.min(100, spent/b.limit*100); return <div className="budget-item" key={b.id}><div><strong>{b.category}</strong><small>{fmt(spent)} of {fmt(b.limit)}</small></div><div className="progress"><span style={{width:pct+'%'}}/></div></div>; })}
        {!data.budgets.length && <p className="muted">Create budgets to monitor your spending.</p>}
      </section></div>
    </>}
    {section === 'transactions' && <div className="money-grid"><section className="panel"><h2>Add transaction</h2><form className="money-form" onSubmit={addTransaction}><label>Description<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Salary, groceries" required/></label><label>Amount (₹)<input type="number" min="1" value={amount} onChange={e=>setAmount(e.target.value)} required/></label><label>Type<select value={type} onChange={e=>setType(e.target.value as 'income'|'expense')}><option value="expense">Expense</option><option value="income">Income</option></select></label><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{['General','Salary','Food','Travel','Rent','Bills','Shopping','Health','Education','Investment','Other'].map(x=><option key={x}>{x}</option>)}</select></label><button className="primary"><Plus size={15}/> Save transaction</button></form></section><section className="panel"><h2>All transactions</h2>{smsTransactions.map(t=><div className="money-row" key={'sms-'+t.id}><span className={'money-icon '+(t.direction === 'INCOME' ? 'income' : 'expense')}>{t.direction === 'INCOME' ? <ArrowDownLeft size={17}/> : <ArrowUpRight size={17}/>}</span><div className="money-row-main"><strong>{t.merchant}</strong><small>{t.category} · {new Date(t.occurred_at).toLocaleDateString('en-IN')} · {t.bank_code ?? 'Bank not identified'} · SMS detected</small></div><b className={t.direction === 'INCOME' ? 'positive' : 'negative'}>{t.direction === 'INCOME' ? '+' : '−'}{fmt(Number(t.amount))}</b></div>)}{data.transactions.map(t=><div className="money-row" key={t.id}><span className={'money-icon '+t.type}>{t.type==='income'?<ArrowDownLeft size={17}/>:<ArrowUpRight size={17}/>}</span><div className="money-row-main"><strong>{t.title}</strong><small>{t.category} · {t.date}</small></div><b className={t.type==='income'?'positive':'negative'}>{t.type==='income'?'+':'−'}{fmt(t.amount)}</b><button className="icon-button danger" onClick={()=>setData(d=>({...d,transactions:d.transactions.filter(x=>x.id!==t.id)}))} aria-label="Delete transaction"><Trash2 size={15}/></button></div>)}{!data.transactions.length&&<p className="muted">Your transactions will appear here.</p>}</section></div>}
    {section === 'budgets' && <div className="money-grid"><section className="panel"><h2>Create monthly budget</h2><form className="money-form" onSubmit={addBudget}><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>{['Food','Travel','Rent','Bills','Shopping','Health','Education','General','Other'].map(x=><option key={x}>{x}</option>)}</select></label><label>Monthly limit (₹)<input type="number" min="1" value={budgetLimit} onChange={e=>setBudgetLimit(e.target.value)} required/></label><button className="primary"><Plus size={15}/> Save budget</button></form></section><section className="panel"><h2>Your budgets</h2>{data.budgets.map(b=>{const spent=spentByCategory(b.category);return <div className="budget-item" key={b.id}><div><strong>{b.category}</strong><small>{fmt(spent)} spent · {fmt(b.limit)} limit</small></div><div className="progress"><span style={{width:Math.min(100,spent/b.limit*100)+'%'}}/></div><button className="icon-button danger" onClick={()=>setData(d=>({...d,budgets:d.budgets.filter(x=>x.id!==b.id)}))} aria-label="Delete budget"><Trash2 size={15}/></button></div>;})}{!data.budgets.length&&<p className="muted">No budgets created yet.</p>}</section></div>}
    {section === 'goals' && <div className="money-grid"><section className="panel"><h2>Create savings goal</h2><form className="money-form" onSubmit={addGoal}><label>Goal name<input value={title} onChange={e=>setTitle(e.target.value)} placeholder="e.g. Emergency fund" required/></label><label>Target amount (₹)<input type="number" min="1" value={goalTarget} onChange={e=>setGoalTarget(e.target.value)} required/></label><label>Already saved (₹)<input type="number" min="0" value={goalSaved} onChange={e=>setGoalSaved(e.target.value)}/></label><button className="primary"><Plus size={15}/> Save goal</button></form></section><section className="panel"><h2>Your savings goals</h2>{data.goals.map(g=><div className="goal-item" key={g.id}><div><strong>{g.title}</strong><small>{fmt(g.saved)} saved of {fmt(g.target)}</small></div><div className="progress"><span style={{width:Math.min(100,g.saved/g.target*100)+'%'}}/></div><button className="icon-button danger" onClick={()=>setData(d=>({...d,goals:d.goals.filter(x=>x.id!==g.id)}))} aria-label="Delete goal"><Trash2 size={15}/></button></div>)}{!data.goals.length&&<p className="muted">Set a target to start tracking savings.</p>}</section></div>}
    <p className="local-note">Manual entries are saved in this browser. SMS-detected transactions sync from your Android app to your private UnderstandMoney account; SMS message text is not stored.</p>
  </section>;
}
