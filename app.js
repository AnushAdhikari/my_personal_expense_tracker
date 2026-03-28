/* ============================================================
   SpendTracker — app.js
   Sections:
   1.  Data & Constants
   2.  Storage Helpers
   3.  Utility Functions
   4.  Date Helpers
   5.  Range Selection
   6.  Auto-log Recurring Expenses
   7.  Page Navigation
   8.  Home Page Rendering
       8a. Summary Card
       8b. Week Chart
       8c. Insight Banner
       8d. Category Breakdown
       8e. Transaction List
       8f. Quick Add Chips
   9.  Stats Page Rendering
       9a. Stat Cards
       9b. Budget Card
       9c. Savings Card
       9d. CAD → NPR Converter
   10. History Page Rendering
   11. Settings Page Rendering
   12. Modal — Add Expense
   13. Modal — Add Recurring
   14. Dark Mode Toggle
   15. Danger Zone
   16. Toast Notification
   17. App Initialisation
============================================================ */


/* ── 1. Data & Constants ──────────────────────────────────── */

/**
 * CATS — all expense categories with display info.
 * Each object has: name, icon (emoji), color (hex), bg (light fill hex).
 */
const CATS = [
  { name: 'Food',      icon: '🍜', color: '#D85A30', bg: '#FEF0E7' },
  { name: 'Transport', icon: '🚌', color: '#2563A8', bg: '#EFF6FF' },
  { name: 'Shopping',  icon: '🛒', color: '#B7791F', bg: '#FFFBEB' },
  { name: 'Groceries', icon: '🥦', color: '#1D7A4F', bg: '#F0FFF4' },
  { name: 'Health',    icon: '💊', color: '#9B2C2C', bg: '#FFF5F5' },
  { name: 'School',    icon: '📚', color: '#6B46C1', bg: '#FAF5FF' },
  { name: 'Other',     icon: '📦', color: '#4A5568', bg: '#F7FAFC' },
];

/* Currently selected category in the Add Expense modal */
let selCat = 'Food';

/* Currently selected category in the Add Recurring modal */
let selRecCat = 'Other';

/* How many days back to filter expenses on the Home page */
let currentRange = 1;


/* ── 2. Storage Helpers ───────────────────────────────────── */

/**
 * Load arrays / objects from localStorage.
 * Falls back to sensible defaults if nothing is saved yet.
 */
let expenses  = JSON.parse(localStorage.getItem('st_expenses')  || '[]');
let settings  = JSON.parse(localStorage.getItem('st_settings')  || '{"budget":500,"savingsGoal":200,"savings":0,"name":"Anush","dark":false,"nprRate":90.5}');
let recurring = JSON.parse(localStorage.getItem('st_recurring') || '[]');

/** Persist expense array to localStorage. */
function save()          { localStorage.setItem('st_expenses',  JSON.stringify(expenses));  }

/** Persist settings object to localStorage. */
function saveSettings()  { localStorage.setItem('st_settings',  JSON.stringify(settings));  }

/** Persist recurring array to localStorage. */
function saveRecurring() { localStorage.setItem('st_recurring', JSON.stringify(recurring)); }

/**
 * Update a single setting key and immediately re-render the Stats page.
 * @param {string} key   - key inside the settings object
 * @param {*}      value - raw value from an input element
 */
function saveSetting(key, value) {
  // Store numbers as numbers, strings as strings
  settings[key] = (isNaN(value) || value === '') ? value : (parseFloat(value) || value);
  saveSettings();
  renderStats();
}


/* ── 3. Utility Functions ─────────────────────────────────── */

/**
 * Format a number as a Canadian dollar string.
 * Always shows the absolute value (sign is handled by context).
 * @param  {number} n
 * @returns {string} e.g. "$12.50"
 */
function fmt(n) {
  return '$' + Math.abs(n).toFixed(2);
}

/**
 * Convert a CAD amount to Nepali Rupees and format it.
 * @param  {number} n - amount in CAD
 * @returns {string} e.g. "NPR 1,130"
 */
function fmtNPR(n) {
  const rupees = n * (settings.nprRate || 90.5);
  return 'NPR ' + rupees.toLocaleString('en', { maximumFractionDigits: 0 });
}

/**
 * Look up a category object by name.
 * Falls back to "Other" if the name is not found.
 * @param  {string} name
 * @returns {object} category object from CATS
 */
function getCat(name) {
  return CATS.find(c => c.name === name) || CATS[CATS.length - 1];
}


/* ── 4. Date Helpers ──────────────────────────────────────── */

/**
 * Return today's date as an ISO string (YYYY-MM-DD).
 * @returns {string}
 */
function today() {
  return new Date().toISOString().split('T')[0];
}

/**
 * Return the ISO date string for n days ago (inclusive of today).
 * e.g. daysAgo(1) = today, daysAgo(7) = 7 days back.
 * @param  {number} n
 * @returns {string}
 */
function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - (n - 1));
  return d.toISOString().split('T')[0];
}

/**
 * Return all expenses within the current date range.
 * @returns {Array}
 */
function getFiltered() {
  const from = daysAgo(currentRange);
  return expenses.filter(e => e.date >= from);
}


/* ── 5. Range Selection ───────────────────────────────────── */

/**
 * Set the active date range and re-render the home page.
 * @param {number} days - number of days to show
 * @param {HTMLElement|null} btn - the button that was clicked (to highlight it)
 */
function setRange(days, btn) {
  currentRange = days;
  document.querySelectorAll('.rng-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderHome();
}

/**
 * Read the custom days input and apply it as the date range.
 * Called when the user clicks "Go" next to the custom input.
 */
function applyCustom() {
  const v = parseInt(document.getElementById('custom-days').value);
  if (!v || v < 1) return;
  currentRange = v;
  document.querySelectorAll('.rng-btn').forEach(b => b.classList.remove('active'));
  renderHome();
}


/* ── 6. Auto-log Recurring Expenses ──────────────────────── */

/**
 * Check each recurring expense. If today matches its scheduled day
 * and it hasn't already been logged this month, create a transaction.
 * Uses localStorage flags to avoid double-logging.
 */
function autoRecurring() {
  const todayStr = today();
  const dom = new Date().getDate(); // day-of-month number

  recurring.forEach(r => {
    const monthKey = `rec_${r.id}_${todayStr.slice(0, 7)}`; // e.g. "rec_123_2026-03"
    if (r.day == dom && !localStorage.getItem(monthKey)) {
      expenses.push({
        id:        Date.now() + Math.random(),
        desc:      r.name,
        amount:    r.amount,
        category:  r.category,
        date:      todayStr,
        note:      'Auto-logged',
        recurring: true,
      });
      localStorage.setItem(monthKey, '1');
      save();
    }
  });
}


/* ── 7. Page Navigation ───────────────────────────────────── */

/**
 * Show the requested page and hide all others.
 * Also updates the bottom nav active state and triggers page-specific renders.
 * @param {string} pageId - the id of the <div class="page"> to show
 */
function showPage(pageId) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');

  // Update bottom nav highlights
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const navMap = { 'page-home': 'nav-home', 'page-stats': 'nav-stats', 'page-history': 'nav-history' };
  if (navMap[pageId]) document.getElementById(navMap[pageId]).classList.add('active');

  // Hide FAB on pages other than Home
  document.getElementById('fab').style.display = (pageId === 'page-home') ? 'flex' : 'none';

  // Trigger renders for pages that need fresh data
  if (pageId === 'page-stats')    renderStats();
  if (pageId === 'page-history')  renderHistory();
  if (pageId === 'page-settings') renderSettings();
}


/* ── 8. Home Page Rendering ───────────────────────────────── */

/** Re-render every section of the Home page. */
function renderHome() {
  renderSummary();
  renderWeekChart();
  renderInsight();
  renderCats();
  renderTxList();
  renderQuickAdd();
}


/* ── 8a. Summary Card ─────────────────────────────────────── */

/** Update the big summary card at the top of Home. */
function renderSummary() {
  const filtered = getFiltered();
  const total    = filtered.reduce((sum, e) => sum + e.amount, 0);

  // Badge and label
  const rangeLabel = currentRange === 1 ? 'Today' : currentRange === 2 ? 'Last 2 days' : `Last ${currentRange} days`;
  document.getElementById('sc-badge').textContent  = currentRange === 1 ? 'Today' : `${currentRange}d`;
  document.getElementById('sc-label').textContent  = 'Total spending · ' + rangeLabel;

  // Amounts
  document.getElementById('sc-amount').textContent = fmt(total);
  document.getElementById('sc-npr').textContent    = '≈ ' + fmtNPR(total);
  document.getElementById('sc-sub').textContent    = filtered.length + ' transaction' + (filtered.length !== 1 ? 's' : '');

  // Daily summary banner
  const todayTxs   = expenses.filter(e => e.date === today());
  const todayTotal = todayTxs.reduce((sum, e) => sum + e.amount, 0);
  document.getElementById('db-title').textContent = 'Daily Summary 📊';
  document.getElementById('db-sub').textContent   = `You spent ${fmt(todayTotal)} today across ${todayTxs.length} transaction${todayTxs.length !== 1 ? 's' : ''}.`;

  // Top 2 categories shown inside the card
  const catTotals = {};
  filtered.forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
  const top2 = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).slice(0, 2);

  document.getElementById('sc-cats').innerHTML = top2.map(([name, amt]) => {
    const c = getCat(name);
    return `<div class="sc-cat">
      <div class="sc-cat-lbl">${c.icon} ${name}</div>
      <div class="sc-cat-val">${fmt(amt)}</div>
    </div>`;
  }).join('');
}


/* ── 8b. Week Chart ───────────────────────────────────────── */

/** Render the 7-day bar chart on the Home page. */
function renderWeekChart() {
  const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  const todayStr = today();

  // Build one data point per day for the last 7 days
  const data = [];
  for (let i = 6; i >= 0; i--) {
    const d  = new Date();
    d.setDate(d.getDate() - i);
    const ds = d.toISOString().split('T')[0];
    const total = expenses
      .filter(e => e.date === ds)
      .reduce((sum, e) => sum + e.amount, 0);
    data.push({ label: DAY_LABELS[d.getDay()], ds, total, isToday: ds === todayStr });
  }

  const max = Math.max(...data.map(d => d.total), 1); // avoid division by zero

  document.getElementById('week-bars').innerHTML = data.map(d => {
    const height = Math.round((d.total / max) * 56) + 4; // min 4px
    return `<div class="bar-col">
      <div class="bar${d.isToday ? ' today' : ''}" style="height:${height}px" title="${fmt(d.total)}"></div>
      <div class="bar-day${d.isToday ? ' today' : ''}">${d.label}</div>
    </div>`;
  }).join('');
}


/* ── 8c. Insight Banner ───────────────────────────────────── */

/** Show a smart insight: week-over-week comparison or top category. */
function renderInsight() {
  const iconEl = document.getElementById('insight-icon');
  const textEl = document.getElementById('insight-text');

  if (!expenses.length) {
    iconEl.textContent  = '💡';
    textEl.innerHTML    = 'Add your first expense to see insights.';
    return;
  }

  // Week-over-week totals
  const thisWeekFrom = daysAgo(7);
  const lastWeekFrom = daysAgo(14);
  const thisWeekTotal = expenses.filter(e => e.date >= thisWeekFrom).reduce((s, e) => s + e.amount, 0);
  const lastWeekTotal = expenses.filter(e => e.date >= lastWeekFrom && e.date < thisWeekFrom).reduce((s, e) => s + e.amount, 0);

  // Average daily spend for the selected range
  const filtered = getFiltered();
  const avgDaily  = filtered.length ? filtered.reduce((s, e) => s + e.amount, 0) / currentRange : 0;

  // Top category this month
  const catTotals = {};
  expenses.filter(e => e.date >= daysAgo(30)).forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
  const topEntry = Object.entries(catTotals).sort((a, b) => b[1] - a[1])[0];

  if (lastWeekTotal > 0) {
    const pct = Math.round(((thisWeekTotal - lastWeekTotal) / lastWeekTotal) * 100);
    const up  = pct > 0;
    iconEl.textContent = up ? '📈' : '📉';
    textEl.innerHTML   = `You spent <strong>${fmt(thisWeekTotal)}</strong> this week — <strong>${Math.abs(pct)}% ${up ? 'more' : 'less'}</strong> than last week (${fmt(lastWeekTotal)}). Avg daily: <strong>${fmt(avgDaily)}</strong>.`;
  } else if (topEntry) {
    iconEl.textContent = '🏆';
    textEl.innerHTML   = `Your biggest spend this month is <strong>${topEntry[0]}</strong> at <strong>${fmt(topEntry[1])}</strong>. Daily avg (this range): <strong>${fmt(avgDaily)}</strong>.`;
  } else {
    iconEl.textContent = '💡';
    textEl.innerHTML   = `Your average daily spending this range: <strong>${fmt(avgDaily)}</strong>.`;
  }
}


/* ── 8d. Category Breakdown ───────────────────────────────── */

/** Render the category list with progress bars. */
function renderCats() {
  const filtered  = getFiltered();
  const grandTotal = filtered.reduce((s, e) => s + e.amount, 0) || 1;

  // Sum each category
  const catTotals = {};
  filtered.forEach(e => { catTotals[e.category] = (catTotals[e.category] || 0) + e.amount; });
  const sorted = Object.entries(catTotals).sort((a, b) => b[1] - a[1]);

  const el = document.getElementById('cat-list');
  if (!sorted.length) {
    el.innerHTML = '<div class="empty">No expenses in this range</div>';
    return;
  }

  el.innerHTML = sorted.map(([name, amt]) => {
    const c   = getCat(name);
    const pct = Math.round((amt / grandTotal) * 100);
    return `<div class="cat-row">
      <div class="cat-row-top">
        <div class="cat-row-name">
          <div class="cat-dot" style="background:${c.color}"></div>
          ${c.icon} ${name}
        </div>
        <div class="cat-row-amt">${fmt(amt)}</div>
      </div>
      <div class="progress">
        <div class="progress-fill" style="width:${pct}%; background:${c.color}"></div>
      </div>
    </div>`;
  }).join('');
}


/* ── 8e. Transaction List ─────────────────────────────────── */

/** Render recent transactions on the Home page (most recent first, capped at 20). */
function renderTxList() {
  const filtered = getFiltered()
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));

  const el = document.getElementById('tx-list');
  if (!filtered.length) {
    el.innerHTML = '<div class="empty">No transactions in this range</div>';
    return;
  }
  el.innerHTML = filtered.slice(0, 20).map(e => buildTxHTML(e, true)).join('');
}

/**
 * Build the HTML string for a single transaction row.
 * @param {object}  expense  - the expense object
 * @param {boolean} showDel  - whether to show the delete button
 * @returns {string} HTML string
 */
function buildTxHTML(expense, showDel) {
  const c       = getCat(expense.category);
  const dateLabel = expense.date === today() ? 'Today' : expense.date;
  const noteHTML  = (expense.note && expense.note !== 'Quick add' && expense.note !== 'Auto-logged')
    ? `<div class="tx-note">${expense.note}</div>` : '';
  const delBtn    = showDel
    ? `<button class="tx-del" onclick="deleteExpense('${expense.id}')">×</button>` : '';

  return `<div class="tx-item">
    <div class="tx-icon" style="background:${c.bg}">${c.icon}</div>
    <div class="tx-info">
      <div class="tx-name">${expense.desc || expense.category}</div>
      <div class="tx-meta">${expense.category} · ${dateLabel}${expense.recurring ? ' · 🔄' : ''}</div>
      ${noteHTML}
    </div>
    <div class="tx-right">
      <div class="tx-amt${expense.recurring ? ' recurring' : ''}">-${fmt(expense.amount)}</div>
      ${delBtn}
    </div>
  </div>`;
}

/**
 * Delete an expense by its id, then re-render affected pages.
 * @param {string|number} id
 */
function deleteExpense(id) {
  expenses = expenses.filter(e => String(e.id) !== String(id));
  save();
  renderHome();
  if (document.getElementById('page-stats').classList.contains('active'))   renderStats();
  if (document.getElementById('page-history').classList.contains('active')) renderHistory();
  showToast('Removed');
}


/* ── 8f. Quick Add Chips ──────────────────────────────────── */

/**
 * Build quick-add chips from the top 4 most frequent expenses
 * in the last 30 days. One tap logs the same expense again.
 */
function renderQuickAdd() {
  const freq = {};
  expenses
    .filter(e => e.date >= daysAgo(30))
    .forEach(e => {
      if (!freq[e.desc]) freq[e.desc] = { desc: e.desc, category: e.category, amount: e.amount, count: 0 };
      freq[e.desc].count++;
    });

  const top4 = Object.values(freq).sort((a, b) => b.count - a.count).slice(0, 4);
  const el   = document.getElementById('quick-row');

  if (!top4.length) {
    el.innerHTML = '<div style="padding:0 0 4px;font-size:12px;color:var(--muted);">Your frequent expenses will appear here</div>';
    return;
  }

  el.innerHTML = top4.map(t => {
    const c = getCat(t.category);
    return `<div class="quick-chip" onclick="quickAdd('${t.desc}','${t.category}',${t.amount})">
      ${c.icon} ${t.desc}
      <span style="color:var(--muted);font-family:var(--mono);font-size:11px;">${fmt(t.amount)}</span>
    </div>`;
  }).join('');
}

/**
 * Log a quick-add expense (today's date, same desc/category/amount).
 * @param {string} desc
 * @param {string} category
 * @param {number} amount
 */
function quickAdd(desc, category, amount) {
  expenses.push({ id: Date.now(), desc, amount, category, date: today(), note: 'Quick add' });
  save();
  renderHome();
  showToast(`Quick added: ${desc}`);
}


/* ── 9. Stats Page Rendering ──────────────────────────────── */

/** Re-render all sections of the Stats page. */
function renderStats() {
  renderStatCards();
  renderBudgetCard();
  renderSavingsCard();
  convertCAD(); // refresh converter display
}


/* ── 9a. Stat Cards ───────────────────────────────────────── */

/** Render the 4 summary metric cards on the Stats page. */
function renderStatCards() {
  const now        = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
  const monthExp   = expenses.filter(e => e.date >= monthStart);
  const monthTotal = monthExp.reduce((s, e) => s + e.amount, 0);
  const allTotal   = expenses.reduce((s, e) => s + e.amount, 0);
  const avgDaily   = getFiltered().reduce((s, e) => s + e.amount, 0) / Math.max(currentRange, 1);

  document.getElementById('stats-grid').innerHTML = `
    <div class="stat-card">
      <div class="stat-lbl">This month</div>
      <div class="stat-val">${fmt(monthTotal)}</div>
      <div class="stat-sub">${monthExp.length} transactions</div>
    </div>
    <div class="stat-card">
      <div class="stat-lbl">Daily average</div>
      <div class="stat-val">${fmt(avgDaily)}</div>
      <div class="stat-sub">Last ${currentRange} day${currentRange > 1 ? 's' : ''}</div>
    </div>
    <div class="stat-card">
      <div class="stat-lbl">All time spent</div>
      <div class="stat-val">${fmt(allTotal)}</div>
      <div class="stat-sub">${expenses.length} total</div>
    </div>
    <div class="stat-card">
      <div class="stat-lbl">≈ in Rupees</div>
      <div class="stat-val" style="font-size:16px;">${fmtNPR(monthTotal)}</div>
      <div class="stat-sub">This month</div>
    </div>
  `;
}


/* ── 9b. Budget Card ──────────────────────────────────────── */

/** Render the monthly budget progress bar. */
function renderBudgetCard() {
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
  const monthTotal = expenses.filter(e => e.date >= monthStart).reduce((s, e) => s + e.amount, 0);
  const budget     = settings.budget || 500;
  const pct        = Math.min(Math.round((monthTotal / budget) * 100), 100);
  const isWarning  = pct >= 85;

  document.getElementById('budget-card').innerHTML = `
    <div class="budget-top">
      <span class="budget-label">Monthly budget</span>
      <span class="budget-amt">${fmt(monthTotal)} / ${fmt(budget)}</span>
    </div>
    <div class="budget-track">
      <div class="budget-fill" style="width:${pct}%; background:${isWarning ? '#D85A30' : '#1D7A4F'}"></div>
    </div>
    <div class="budget-sub">${pct}% used · ${fmt(Math.max(budget - monthTotal, 0))} remaining</div>
    ${isWarning ? `<div class="budget-warning">⚠️ You've used ${pct}% of your monthly budget!</div>` : ''}
  `;
}


/* ── 9c. Savings Card ─────────────────────────────────────── */

/** Render the back-home savings tracker. */
function renderSavingsCard() {
  const goal  = settings.savingsGoal || 200;
  const saved = settings.savings || 0;
  const pct   = Math.min(Math.round((saved / goal) * 100), 100);

  document.getElementById('savings-card').innerHTML = `
    <div class="savings-top">
      <div class="savings-title">🇳🇵 Back home savings</div>
    </div>
    <div class="savings-amount">
      ${fmt(saved)} <span style="font-size:14px;color:var(--muted);">/ ${fmt(goal)}</span>
    </div>
    <div class="savings-track">
      <div class="savings-fill" style="width:${pct}%"></div>
    </div>
    <div class="savings-sub">${pct}% of goal · ${fmt(Math.max(goal - saved, 0))} to go · ≈ ${fmtNPR(saved)}</div>
    <div class="savings-add">
      <input class="savings-input" type="number" id="sav-inp" placeholder="Add amount..." step="0.01">
      <button class="savings-btn" onclick="addSavings()">+ Add</button>
    </div>
  `;
}

/**
 * Add an amount to the savings total.
 * Called by the "+ Add" button inside the savings card.
 */
function addSavings() {
  const v = parseFloat(document.getElementById('sav-inp').value);
  if (!v || v <= 0) return;
  settings.savings = (settings.savings || 0) + v;
  saveSettings();
  renderStats();
  showToast(`Added ${fmt(v)} to savings!`);
}


/* ── 9d. CAD → NPR Converter ──────────────────────────────── */

/**
 * Recalculate and display the NPR equivalent of the entered CAD amount.
 * Also saves the exchange rate to settings so it persists.
 */
function convertCAD() {
  const rateInput  = document.getElementById('conv-rate');
  const cadInput   = document.getElementById('conv-cad');
  const resultSpan = document.getElementById('conv-result');
  if (!rateInput || !cadInput || !resultSpan) return;

  const rate = parseFloat(rateInput.value) || 90.5;
  settings.nprRate = rate;
  saveSettings();

  const cad = parseFloat(cadInput.value) || 0;
  resultSpan.textContent = (cad * rate).toLocaleString('en', { maximumFractionDigits: 0 });
}


/* ── 10. History Page Rendering ───────────────────────────── */

/**
 * Render the full transaction history with category filtering.
 * Also populates the category filter dropdown dynamically.
 */
function renderHistory() {
  const sel      = document.getElementById('hist-filter');
  const existing = [...sel.options].map(o => o.value);

  // Add any new categories to the dropdown
  CATS.forEach(c => {
    if (!existing.includes(c.name)) {
      const opt = document.createElement('option');
      opt.value       = c.name;
      opt.textContent = c.icon + ' ' + c.name;
      sel.appendChild(opt);
    }
  });

  const filter = sel.value;
  const sorted = expenses
    .slice()
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.id).localeCompare(String(a.id)));
  const filtered = (filter === 'all') ? sorted : sorted.filter(e => e.category === filter);

  const el = document.getElementById('hist-list');
  if (!filtered.length) {
    el.innerHTML = '<div class="empty">No transactions found</div>';
    return;
  }
  el.innerHTML = filtered.map(e => buildTxHTML(e, true)).join('');
}


/* ── 11. Settings Page Rendering ──────────────────────────── */

/** Populate the Settings page with current values. */
function renderSettings() {
  document.getElementById('set-budget').value       = settings.budget      || '';
  document.getElementById('set-savings-goal').value = settings.savingsGoal || '';
  document.getElementById('set-name').value         = settings.name        || '';

  const toggle = document.getElementById('dark-toggle');
  if (toggle) toggle.classList.toggle('on', !!settings.dark);

  renderRecurringList();
}

/** Render the list of saved recurring expenses inside Settings. */
function renderRecurringList() {
  const el = document.getElementById('rec-list');
  if (!recurring.length) {
    el.innerHTML = '<div class="empty">No recurring expenses</div>';
    return;
  }
  el.innerHTML = recurring.map(r => `
    <div class="rec-item">
      <div class="rec-info">
        <div class="rec-name">${r.name}</div>
        <div class="rec-meta">Every month on day ${r.day} · ${r.category}</div>
      </div>
      <div class="rec-amt">${fmt(r.amount)}</div>
      <button class="rec-del" onclick="deleteRecurring(${r.id})">×</button>
    </div>
  `).join('');
}

/**
 * Remove a recurring expense by id.
 * @param {number} id
 */
function deleteRecurring(id) {
  recurring = recurring.filter(r => r.id !== id);
  saveRecurring();
  renderSettings();
  showToast('Removed');
}

/** Update the greeting name in the topbar when the name setting changes. */
function updateGreeting() {
  document.querySelector('.topbar-name').textContent = (settings.name || 'Anush') + ' 👋';
}


/* ── 12. Modal — Add Expense ──────────────────────────────── */

/** Open the Add Expense modal and reset all fields. */
function openModal() {
  selCat = 'Food';
  document.getElementById('modal-cats').innerHTML = CATS.map(c =>
    `<div class="cat-chip${c.name === selCat ? ' sel' : ''}" onclick="pickCat('${c.name}', this, 'modal-cats')">${c.icon} ${c.name}</div>`
  ).join('');
  document.getElementById('inp-date').value = today();
  document.getElementById('inp-desc').value = '';
  document.getElementById('inp-amt').value  = '';
  document.getElementById('inp-note').value = '';
  document.getElementById('modal').classList.add('open');
  setTimeout(() => document.getElementById('inp-desc').focus(), 150);
}

/**
 * Close a modal when the user taps the dark overlay (not the modal itself).
 * @param {Event}  e   - the click event
 * @param {string} id  - the id of the overlay element
 */
function closeOnOverlay(e, id) {
  if (e.target.id === id) document.getElementById(id).classList.remove('open');
}

/**
 * Highlight a selected category chip and update selCat.
 * @param {string}      name        - category name
 * @param {HTMLElement} el          - the clicked chip element
 * @param {string}      containerId - id of the chip container (to deselect siblings)
 */
function pickCat(name, el, containerId) {
  selCat = name;
  document.querySelectorAll(`#${containerId} .cat-chip`).forEach(c => c.classList.remove('sel'));
  el.classList.add('sel');
}

/** Read the Add Expense form, validate, and save the new expense. */
function addExpense() {
  const desc = document.getElementById('inp-desc').value.trim();
  const amt  = parseFloat(document.getElementById('inp-amt').value);
  const date = document.getElementById('inp-date').value;
  const note = document.getElementById('inp-note').value.trim();

  if (!amt || amt <= 0) { showToast('Enter a valid amount'); return; }
  if (!date)            { showToast('Pick a date');          return; }

  expenses.push({
    id:       Date.now(),
    desc:     desc || selCat,
    amount:   amt,
    category: selCat,
    date,
    note,
  });

  save();
  renderHome();
  document.getElementById('modal').classList.remove('open');
  showToast(`Added ${fmt(amt)} · ${selCat}`);
}


/* ── 13. Modal — Add Recurring ────────────────────────────── */

/** Open the Add Recurring modal and reset its fields. */
function openRecModal() {
  selRecCat = 'Other';
  document.getElementById('rec-cats').innerHTML = CATS.map(c =>
    `<div class="cat-chip${c.name === selRecCat ? ' sel' : ''}" onclick="pickRecCat('${c.name}', this)">${c.icon} ${c.name}</div>`
  ).join('');
  document.getElementById('rec-name').value = '';
  document.getElementById('rec-amt').value  = '';
  document.getElementById('rec-day').value  = '1';
  document.getElementById('rec-modal').classList.add('open');
}

/**
 * Highlight a category chip in the Recurring modal.
 * @param {string}      name - category name
 * @param {HTMLElement} el   - the clicked chip
 */
function pickRecCat(name, el) {
  selRecCat = name;
  document.querySelectorAll('#rec-cats .cat-chip').forEach(c => c.classList.remove('sel'));
  el.classList.add('sel');
}

/** Read the Add Recurring form, validate, and save the new recurring rule. */
function addRecurring() {
  const name = document.getElementById('rec-name').value.trim();
  const amt  = parseFloat(document.getElementById('rec-amt').value);
  const day  = parseInt(document.getElementById('rec-day').value) || 1;

  if (!name)            { showToast('Enter a name');         return; }
  if (!amt || amt <= 0) { showToast('Enter a valid amount'); return; }

  recurring.push({ id: Date.now(), name, amount: amt, day, category: selRecCat });
  saveRecurring();
  document.getElementById('rec-modal').classList.remove('open');
  renderSettings();
  showToast('Recurring added!');
}


/* ── 14. Dark Mode Toggle ─────────────────────────────────── */

/** Toggle dark mode on/off and persist the preference. */
function toggleDark() {
  settings.dark = !settings.dark;
  saveSettings();
  document.getElementById('app').classList.toggle('dark', settings.dark);
  const toggle = document.getElementById('dark-toggle');
  if (toggle) toggle.classList.toggle('on', settings.dark);
}


/* ── 15. Danger Zone ──────────────────────────────────────── */

/** Clear all data after a confirmation prompt. */
function clearAll() {
  if (!confirm('Delete all expenses and reset data?')) return;
  expenses  = [];
  settings  = { budget: 500, savingsGoal: 200, savings: 0, name: 'Anush', dark: false, nprRate: 90.5 };
  recurring = [];
  save();
  saveSettings();
  saveRecurring();
  renderHome();
  showToast('All data cleared');
}


/* ── 16. Toast Notification ───────────────────────────────── */

/**
 * Show a brief toast message at the bottom of the screen.
 * Automatically hides after 2.3 seconds.
 * @param {string} msg
 */
function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2300);
}


/* ── 17. App Initialisation ───────────────────────────────── */

// Auto-log any due recurring expenses
autoRecurring();

// Apply dark mode if it was previously enabled
if (settings.dark) document.getElementById('app').classList.add('dark');

// Set the greeting name
document.querySelector('.topbar-name').textContent = (settings.name || 'Anush') + ' 👋';

// Render the home page on load
renderHome();
