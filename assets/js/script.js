// ========== DATA STORAGE ==========
let userName = null;
let income = 0;
let transactions = [];
let customCategories = [];
let budgets = {};

// Default categories
const defaultIncomeCategories = ['Salary'];
const defaultExpenseCategories = ['Food', 'Rent'];

let expenseCategories = [];
let incomeCategories = [];

// Statistics
let statsChart = null;
let currentChartType = 'bar';
let currentDateRange = { start: null, end: null };

// Toast
let toastQueue = [];
let isShowingToast = false;

// Security
let isSecurityInitialized = false;
let currentUserData = null;

// ========== TOAST SYSTEM ==========
function showMessage(message, type) {
    toastQueue.push({ message, type });
    processToastQueue();
}

function processToastQueue() {
    if (isShowingToast || toastQueue.length === 0) return;
    
    isShowingToast = true;
    const { message, type } = toastQueue.shift();
    
    let toastContainer = document.querySelector('.toast-container');
    if (!toastContainer) {
        toastContainer = document.createElement('div');
        toastContainer.className = 'toast-container';
        document.body.appendChild(toastContainer);
    }
    
    const toast = document.createElement('div');
    toast.className = `message-toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease forwards';
        setTimeout(() => {
            toast.remove();
            isShowingToast = false;
            processToastQueue();
        }, 300);
    }, 2500);
}

// ========== SESSION CHECK ==========
function checkSessionAndLock() {
    if (!window.security || !window.security.isSessionActive()) {
        showMessage('Session expired. Please restart the app.', 'error');
        return false;
    }
    return true;
}

// ========== CATEGORIES ==========
function initCategories() {
    expenseCategories = [...defaultExpenseCategories];
    incomeCategories = [...defaultIncomeCategories];
    customCategories = [];
    
    const saved = localStorage.getItem('moneyTracker_customCategories');
    if (saved) {
        customCategories = JSON.parse(saved);
        customCategories.forEach(cat => {
            if (cat.type === 'expense' && !expenseCategories.includes(cat.name)) {
                expenseCategories.push(cat.name);
            }
            if (cat.type === 'income' && !incomeCategories.includes(cat.name)) {
                incomeCategories.push(cat.name);
            }
        });
    }
}

function saveCustomCategories() {
    localStorage.setItem('moneyTracker_customCategories', JSON.stringify(customCategories));
}

function getCategoryIcon(category) {
    const icons = {
        'Food': '🍔', 'Rent': '🏠', 'Transport': '🚗', 'Utilities': '💡',
        'Entertainment': '🎬', 'Shopping': '🛍️', 'Healthcare': '🏥',
        'Salary': '💰', 'Gift': '🎁', 'Investment': '📈', 'Other': '📁'
    };
    const custom = customCategories.find(c => c.name === category);
    return custom?.icon || icons[category] || '📁';
}

// ========== UI CONTROL ==========
function showMainContent() {
    const elements = ['.scroll-content', '.header', '.button-row', '.menu-btn', '.top-bar'];
    elements.forEach(selector => {
        const el = document.querySelector(selector);
        if (el) el.style.display = '';
    });
}

function hideMainApp() {
    const elements = ['.scroll-content', '.header', '.button-row', '.menu-btn', '.top-bar'];
    elements.forEach(selector => {
        const el = document.querySelector(selector);
        if (el) el.style.display = 'none';
    });
    const dropdown = document.getElementById('dropdownMenu');
    if (dropdown) dropdown.style.display = 'none';
}

function updateUserNameDisplay() {
    const span = document.getElementById('userNameSpan');
    if (span) span.innerHTML = userName || 'User';
}

function updateDateTimeDisplay() {
    const now = new Date();
    const el = document.getElementById('dateTime');
    if (el) el.innerHTML = now.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ========== CALCULATIONS ==========
function calculateTotals() {
    let totalIncome = income;
    let totalExpenses = 0;
    transactions.forEach(t => { if (t.type === 'expense') totalExpenses += t.amount; });
    return { totalIncome, totalExpenses, remaining: totalIncome - totalExpenses };
}

function updateDisplay() {
    const totals = calculateTotals();
    document.getElementById('totalIncome') && (document.getElementById('totalIncome').innerText = '$' + totals.totalIncome.toFixed(2));
    document.getElementById('totalExpenses') && (document.getElementById('totalExpenses').innerText = '$' + totals.totalExpenses.toFixed(2));
    document.getElementById('remainingAmount') && (document.getElementById('remainingAmount').innerText = '$' + totals.remaining.toFixed(2));
}

// ========== BUDGETS ==========
function getCategorySpending(category) {
    return transactions.filter(t => t.type === 'expense' && t.category === category).reduce((sum, t) => sum + t.amount, 0);
}

function saveBudgets() {
    localStorage.setItem('moneyTracker_' + userName + '_budgets', JSON.stringify(budgets));
}

function addBudget(category, amount) {
    if (budgets[category]) {
        budgets[category] += amount;
        showMessage('✅ Added $' + amount.toFixed(2) + ' to ' + category + ' budget (now $' + budgets[category].toFixed(2) + ')', 'success');
    } else {
        if (Object.keys(budgets).length >= 3) {
            showMessage('⚠️ You can only have 3 budgets at a time. Delete one first.', 'warning');
            return;
        }
        budgets[category] = amount;
        showMessage('✅ Budget set: ' + category + ' $' + amount.toFixed(2), 'success');
    }
    saveBudgets();
    updateBudgetsList();
    updateInsights();
}

function deleteBudget(category) {
    if (confirm('Delete budget for "' + category + '"?')) {
        delete budgets[category];
        saveBudgets();
        updateBudgetsList();
        updateInsights();
        showMessage('🗑️ Budget removed: ' + category, 'info');
    }
}

function updateBudgetsList() {
    const container = document.getElementById('budgetsList');
    if (!container) return;
    
    const entries = Object.entries(budgets);
    if (entries.length === 0) {
        container.innerHTML = '<p style="text-align:center;padding:20px;">No budgets set</p>';
        return;
    }
    
    container.innerHTML = '';
    entries.forEach(([cat, amt]) => {
        const spent = getCategorySpending(cat);
        const percent = Math.min((spent / amt) * 100, 100);
        const isOver = spent >= amt;
        
        const div = document.createElement('div');
        div.className = 'budget-item';
        div.innerHTML = `
            <div style="flex:1;">
                <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
                    <span>${getCategoryIcon(cat)} ${cat}</span>
                    <span>$${spent.toFixed(2)} / $${amt.toFixed(2)}</span>
                </div>
                <div class="budget-progress">
                    <div class="budget-progress-fill ${isOver ? 'danger' : (percent >= 80 ? 'warning' : '')}" style="width:${percent}%;"></div>
                </div>
            </div>
            <button class="delete-budget" data-category="${cat}">Delete</button>
        `;
        container.appendChild(div);
    });
    
    document.querySelectorAll('.delete-budget').forEach(btn => {
        btn.addEventListener('click', () => deleteBudget(btn.dataset.category));
    });
}

// ========== TRANSACTIONS ==========
let currentTransactionType = 'income';

function openAddIncomeModal() {
    if (!checkSessionAndLock()) return;
    currentTransactionType = 'income';
    document.getElementById('transactionModalTitle').innerHTML = '➕ Add Money';
    document.getElementById('transactionAmount').value = '';
    document.getElementById('transactionDescription').value = '';
    populateCategorySelect('income');
    document.getElementById('transactionModal').classList.add('show');
}

function openAddExpenseModal() {
    if (!checkSessionAndLock()) return;
    currentTransactionType = 'expense';
    document.getElementById('transactionModalTitle').innerHTML = '➖ Spend Money';
    document.getElementById('transactionAmount').value = '';
    document.getElementById('transactionDescription').value = '';
    populateCategorySelect('expense');
    document.getElementById('transactionModal').classList.add('show');
}

function populateCategorySelect(type) {
    const select = document.getElementById('transactionCategory');
    if (!select) return;
    select.innerHTML = '';
    const list = type === 'income' ? incomeCategories : expenseCategories;
    list.sort().forEach(cat => {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = getCategoryIcon(cat) + ' ' + cat;
        select.appendChild(opt);
    });
}

function addTransaction() {
    if (!checkSessionAndLock()) return;
    
    const amount = parseFloat(document.getElementById('transactionAmount').value);
    const category = document.getElementById('transactionCategory').value;
    const description = document.getElementById('transactionDescription').value.trim();
    
    if (isNaN(amount) || amount <= 0) {
        showMessage('Enter valid amount', 'error');
        return;
    }
    
    const date = new Date();
    const transaction = {
        id: Date.now(),
        amount: amount,
        category: category,
        description: description || 'No description',
        date: date.toLocaleDateString(),
        timestamp: date.toISOString()
    };
    
    if (currentTransactionType === 'income') {
        income += amount;
        transaction.type = 'income';
        showMessage('✨ Added $' + amount.toFixed(2), 'success');
    } else {
        transaction.type = 'expense';
        showMessage('💸 Spent $' + amount.toFixed(2), 'info');
    }
    
    transactions.push(transaction);
    saveUserData();
    updateDisplay();
    updateRecentActivity();
    updateInsights();
    updateBudgetsList();
    closeTransactionModal();
}

function closeTransactionModal() {
    document.getElementById('transactionModal').classList.remove('show');
}

function updateRecentActivity() {
    const container = document.getElementById('recentActivity');
    if (!container) return;
    
    const recent = [...transactions].reverse().slice(0, 10);
    if (recent.length === 0) {
        container.innerHTML = '<div class="activity-item"><div class="activity-icon">📝</div><div class="activity-name">No transactions yet</div></div>';
        return;
    }
    
    container.innerHTML = '';
    recent.forEach(t => {
        const item = document.createElement('div');
        item.className = 'activity-item';
        item.innerHTML = `
            <div class="activity-icon">${getCategoryIcon(t.category)}</div>
            <div class="activity-name">
                ${t.category}${t.description ? ': ' + t.description : ''}<br>
                <span class="activity-date">${t.date}</span>
            </div>
            <div class="${t.type === 'expense' ? 'activity-amount' : 'activity-amount-income'}">
                ${t.type === 'expense' ? '-' : '+'}$${t.amount.toFixed(2)}
            </div>
            <button class="delete-transaction-icon" data-id="${t.id}">🗑️</button>
        `;
        container.appendChild(item);
    });
    
    document.querySelectorAll('.delete-transaction-icon').forEach(btn => {
        btn.addEventListener('click', () => {
            if (confirm('Delete this transaction?')) {
                const id = parseInt(btn.dataset.id);
                const t = transactions.find(tx => tx.id === id);
                if (t && t.type === 'income') income -= t.amount;
                transactions = transactions.filter(tx => tx.id !== id);
                saveUserData();
                updateDisplay();
                updateRecentActivity();
                updateInsights();
                updateBudgetsList();
                showMessage('🗑️ Deleted', 'info');
            }
        });
    });
}

// ========== INSIGHTS ==========
function getWeeklySpending() {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekly = transactions.filter(t => {
        if (t.type !== 'expense') return false;
        const d = t.timestamp ? new Date(t.timestamp) : new Date(t.date);
        return d >= weekAgo;
    });
    const spending = {};
    weekly.forEach(t => spending[t.category] = (spending[t.category] || 0) + t.amount);
    return Object.entries(spending).sort((a, b) => b[1] - a[1]);
}

function getTodaysTransactions() {
    const today = new Date().toLocaleDateString();
    return transactions.filter(t => t.type === 'expense' && t.date === today);
}

function updateInsights() {
    const weekly = getWeeklySpending();
    const top3 = weekly.slice(0, 3);
    const insight1 = document.getElementById('insight1Text');
    insight1.innerHTML = top3.length ? '🏆 ' + top3.map(([c, a]) => `${getCategoryIcon(c)} ${c} ($${a.toFixed(2)})`).join(' • ') : '🏆 No expenses this week';
    
    const totals = calculateTotals();
    const percent = totals.totalIncome > 0 ? (totals.totalExpenses / totals.totalIncome) * 100 : 0;
    
    let spendingAdvice = '';
    if (totals.totalIncome === 0) {
        spendingAdvice = '📊 Add income to get personalized advice';
    } else if (percent === 0) {
        spendingAdvice = '🎉 No spending yet! Great job saving!';
    } else if (percent < 30) {
        spendingAdvice = '💪 Excellent! You\'re saving over 70% of your income!';
    } else if (percent < 50) {
        spendingAdvice = '👍 Good balance! Keep up the healthy savings rate.';
    } else if (percent < 70) {
        spendingAdvice = '📊 Your spending is moderate. Consider saving a bit more.';
    } else if (percent < 90) {
        spendingAdvice = '⚠️ You\'re spending most of your income. Time to review expenses.';
    } else if (percent < 100) {
        spendingAdvice = '⚡ You\'re at your limit! Cut back where you can.';
    } else {
        spendingAdvice = '🔴 You\'re spending more than you earn! Create a budget now.';
    }
    
    const insight2Text = document.getElementById('insight2Text');
    const insight2 = document.getElementById('insight2');
    insight2Text.innerHTML = '📊 ' + spendingAdvice;
    const arrow2 = insight2.querySelector('.arrow');
    if (arrow2) arrow2.style.display = 'none';
    insight2.style.cursor = 'default';
    
    const today = getTodaysTransactions();
    const todayTotal = today.reduce((s, t) => s + t.amount, 0);
    document.getElementById('insight3Text').innerHTML = today.length ? `📅 Today: Spent $${todayTotal.toFixed(2)}` : '📅 Today: No spending';
    
    const budgetEntries = Object.entries(budgets);
    const insight4 = document.getElementById('insight4Text');
    if (budgetEntries.length === 0) {
        insight4.innerHTML = '🎯 No budgets set';
    } else {
        insight4.innerHTML = '🎯 ' + budgetEntries.slice(0, 2).map(([c, a]) => {
            const spent = getCategorySpending(c);
            const emoji = spent >= a ? '🔴' : (spent >= a * 0.8 ? '⚠️' : '✅');
            return `${emoji} ${getCategoryIcon(c)} ${c}: $${spent.toFixed(0)}/$${a.toFixed(0)}`;
        }).join(' • ');
    }
    
    document.getElementById('insight1').onclick = () => openTopSpendingModal();
    document.getElementById('insight2').onclick = null;
    document.getElementById('insight3').onclick = () => openTodaySpendingModal();
    document.getElementById('insight4').onclick = () => openBudgetInsightModal();
}

// ========== INSIGHT MODALS ==========
function openTopSpendingModal() {
    const weekly = getWeeklySpending();
    
    if (weekly.length === 0) {
        showMessage('No spending this week', 'info');
        return;
    }
    
    const total = weekly.reduce((sum, [_, amt]) => sum + amt, 0);
    
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 400px;">
            <h2>🏆 Top Spending This Week</h2>
            <div style="max-height: 400px; overflow-y: auto;">
                ${weekly.map(([cat, amt], index) => {
                    const percent = (amt / total) * 100;
                    return `
                        <div style="padding: 12px; border-bottom: 1px solid var(--border-color);">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                                <span><strong>${index + 1}. ${getCategoryIcon(cat)} ${cat}</strong></span>
                                <span style="color: #ef4444;">-$${amt.toFixed(2)}</span>
                            </div>
                            <div style="font-size: 11px; color: var(--text-secondary); margin-top: 4px;">${percent.toFixed(1)}% of weekly spending</div>
                        </div>
                    `;
                }).join('')}
            </div>
            <div style="margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--border-color);">
                <strong>Total Weekly Spending: $${total.toFixed(2)}</strong>
            </div>
            <div class="modal-buttons" style="margin-top: 16px;">
                <button class="cancel" onclick="this.closest('.modal').remove()">Close</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
}

function openTodaySpendingModal() {
    const today = getTodaysTransactions();
    
    if (today.length === 0) {
        showMessage('No spending today', 'info');
        return;
    }
    
    const total = today.reduce((sum, t) => sum + t.amount, 0);
    
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 400px;">
            <h2>📅 Today's Spending</h2>
            <div style="max-height: 400px; overflow-y: auto;">
                ${today.map(t => `
                    <div style="padding: 12px; border-bottom: 1px solid var(--border-color); display: flex; justify-content: space-between; align-items: center;">
                        <div>
                            <div><strong>${getCategoryIcon(t.category)} ${t.category}</strong></div>
                            <div style="font-size: 11px; color: var(--text-secondary);">${t.description || 'No description'}</div>
                        </div>
                        <div style="color: #ef4444; font-weight: bold;">-$${t.amount.toFixed(2)}</div>
                    </div>
                `).join('')}
            </div>
            <div style="margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--border-color);">
                <strong>Total Today: $${total.toFixed(2)}</strong>
            </div>
            <div class="modal-buttons" style="margin-top: 16px;">
                <button class="cancel" onclick="this.closest('.modal').remove()">Close</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
}

function openBudgetInsightModal() {
    const budgetEntries = Object.entries(budgets);
    
    if (budgetEntries.length === 0) {
        openSetBudgetModal();
        return;
    }
    
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 400px;">
            <h2>🎯 Budget Status</h2>
            <div style="max-height: 400px; overflow-y: auto;">
                ${budgetEntries.map(([cat, amt]) => {
                    const spent = getCategorySpending(cat);
                    const percent = Math.min((spent / amt) * 100, 100);
                    const isOver = spent >= amt;
                    const status = isOver ? '🔴 Exceeded' : (percent >= 80 ? '⚠️ Warning' : '✅ On Track');
                    const statusColor = isOver ? '#ef4444' : (percent >= 80 ? '#f59e0b' : '#10b981');
                    
                    return `
                        <div style="padding: 12px; border-bottom: 1px solid var(--border-color);">
                            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                                <span><strong>${getCategoryIcon(cat)} ${cat}</strong></span>
                                <span>$${spent.toFixed(2)} / $${amt.toFixed(2)}</span>
                            </div>
                            <div style="background: var(--border-color); border-radius: 8px; height: 8px; overflow: hidden;">
                                <div style="width: ${percent}%; height: 100%; background: ${statusColor}; border-radius: 8px;"></div>
                            </div>
                            <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 8px;">
                                <span style="font-size: 11px; color: var(--text-secondary);">${percent.toFixed(1)}% used</span>
                                <span style="font-size: 11px; color: ${statusColor};">${status}</span>
                                <button class="delete-budget-insight" data-category="${cat}" style="background: #ef4444; color: white; border: none; padding: 4px 12px; border-radius: 8px; font-size: 11px; cursor: pointer;">Delete</button>
                            </div>
                            ${isOver ? `<div style="font-size: 11px; color: #ef4444; margin-top: 6px;">⚠️ Overspent by $${(spent - amt).toFixed(2)}</div>` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
            <div class="modal-buttons" style="margin-top: 16px;">
                <button class="confirm" id="addBudgetFromInsight" style="background: #10b981;">+ Add New Budget</button>
                <button class="cancel" onclick="this.closest('.modal').remove()">Close</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    
    modal.querySelectorAll('.delete-budget-insight').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const category = btn.dataset.category;
            deleteBudget(category);
            modal.remove();
            openBudgetInsightModal();
        });
    });
    
    document.getElementById('addBudgetFromInsight')?.addEventListener('click', () => {
        modal.remove();
        openSetBudgetModal();
    });
    
    modal.onclick = (e) => { if (e.target === modal) modal.remove(); };
}

// ========== CUSTOM CATEGORY ==========
function openCustomCategoryModal() {
    document.getElementById('customCategoryModal').classList.add('show');
}

function closeCustomCategoryModal() {
    document.getElementById('customCategoryModal').classList.remove('show');
    document.getElementById('newCategoryName').value = '';
}

function createCustomCategory() {
    const name = document.getElementById('newCategoryName').value.trim();
    if (!name) { showMessage('Enter category name', 'error'); return; }
    
    const isExpense = currentTransactionType === 'expense';
    if ((isExpense && expenseCategories.includes(name)) || (!isExpense && incomeCategories.includes(name))) {
        showMessage('Category exists', 'error');
        return;
    }
    
    customCategories.push({ name, icon: '📁', type: isExpense ? 'expense' : 'income' });
    if (isExpense) expenseCategories.push(name);
    else incomeCategories.push(name);
    saveCustomCategories();
    closeCustomCategoryModal();
    showMessage('✅ Category created: ' + name, 'success');
    if (document.getElementById('transactionModal').classList.contains('show')) populateCategorySelect(currentTransactionType);
}

// ========== RESET DATA ==========
function openResetModal() {
    document.getElementById('resetBalance').checked = false;
    document.getElementById('resetTransactions').checked = false;
    document.getElementById('resetCategories').checked = false;
    document.getElementById('resetBudgets').checked = false;
    document.getElementById('resetModal').classList.add('show');
}

function confirmReset() {
    const resetBalance = document.getElementById('resetBalance').checked;
    const resetTransactions = document.getElementById('resetTransactions').checked;
    const resetCategories = document.getElementById('resetCategories').checked;
    const resetBudgets = document.getElementById('resetBudgets').checked;
    
    if (!resetBalance && !resetTransactions && !resetCategories && !resetBudgets) {
        showMessage('Select at least one', 'error');
        return;
    }
    
    if (confirm('⚠️ Reset selected data? Cannot undo.')) {
        if (resetBalance) { income = 0; showMessage('💰 Balance reset', 'info'); }
        if (resetTransactions) { transactions = []; showMessage('📋 Transactions cleared', 'info'); }
        if (resetCategories) {
            customCategories = [];
            expenseCategories = [...defaultExpenseCategories];
            incomeCategories = [...defaultIncomeCategories];
            saveCustomCategories();
            showMessage('📂 Categories reset', 'info');
        }
        if (resetBudgets) { budgets = {}; saveBudgets(); showMessage('🎯 Budgets cleared', 'info'); }
        saveUserData();
        updateDisplay();
        updateRecentActivity();
        updateInsights();
        updateBudgetsList();
        document.getElementById('resetModal').classList.remove('show');
    }
}

function closeResetModal() {
    document.getElementById('resetModal').classList.remove('show');
}

// ========== BUDGET MODALS ==========
function openSetBudgetModal() {
    const select = document.getElementById('budgetCategorySelect');
    if (select) {
        select.innerHTML = '';
        expenseCategories.sort().forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            const existingBudget = budgets[cat];
            opt.textContent = getCategoryIcon(cat) + ' ' + cat + (existingBudget ? ' (Current: $' + existingBudget.toFixed(2) + ')' : '');
            select.appendChild(opt);
        });
    }
    document.getElementById('budgetAmountInput').value = '';
    document.getElementById('budgetAmountInput').placeholder = 'Enter amount to add';
    document.getElementById('setBudgetModal').classList.add('show');
}

function closeSetBudgetModal() {
    document.getElementById('setBudgetModal').classList.remove('show');
}

function saveBudgetFromModal() {
    const cat = document.getElementById('budgetCategorySelect').value;
    const amt = parseFloat(document.getElementById('budgetAmountInput').value);
    if (isNaN(amt) || amt <= 0) { showMessage('Enter valid amount', 'error'); return; }
    
    addBudget(cat, amt);
    closeSetBudgetModal();
}

// ========== STATISTICS ==========
// ========== STATISTICS ==========
function destroyChart() {
    if (statsChart) {
        statsChart.destroy();
        statsChart = null;
    }
}

function openStatisticsModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'statisticsModal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 600px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px;">
                <h2 style="margin: 0;">📊 Statistics</h2>
                <button class="close-stats-modal" style="background: #ef4444; color: white; border: none; width: 32px; height: 32px; border-radius: 50%; font-size: 18px; cursor: pointer;">✕</button>
            </div>
            
            <div style="margin-bottom: 20px;">
                <div style="display: flex; gap: 12px;">
                    <div style="flex: 1;">
                        <label style="font-size: 12px;">From</label>
                        <input type="date" id="statsDateFrom" style="width: 100%; padding: 8px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--input-bg);">
                    </div>
                    <div style="flex: 1;">
                        <label style="font-size: 12px;">To</label>
                        <input type="date" id="statsDateTo" style="width: 100%; padding: 8px; border-radius: 8px; border: 1px solid var(--border-color); background: var(--input-bg);">
                    </div>
                </div>
            </div>
            
            <div class="chart-section">
                <div style="text-align: center;">
                    <div class="chart-title" id="chartTitle">💰 Income by Category</div>
                </div>
                <div style="margin-bottom: 16px;">
                    <div style="display: flex; gap: 8px; flex-wrap: wrap; justify-content: center;">
                        <button class="stats-chart-btn" data-chart="income" style="padding: 8px 16px; border: none; border-radius: 20px; cursor: pointer; background: #10b981; color: white;">💰 Income Bar</button>
                        <button class="stats-chart-btn" data-chart="bar" style="padding: 8px 16px; border: none; border-radius: 20px; cursor: pointer; background: var(--border-color); color: var(--text-primary);">📊 Expenses Bar</button>
                        <button class="stats-chart-btn" data-chart="compare" style="padding: 8px 16px; border: none; border-radius: 20px; cursor: pointer; background: var(--border-color); color: var(--text-primary);">⚖️ Income vs Expenses</button>
                    </div>
                </div>
                <div class="chart-container" style="min-height: 300px; position: relative;">
                    <canvas id="statsChartCanvas"></canvas>
                </div>
            </div>
            
            <div class="summary-section">
                <div class="summary-title">💰 Summary</div>
                <div id="statsSummary" style="display: flex; gap: 16px; justify-content: center; flex-wrap: wrap;"></div>
            </div>
            
            <div class="insights-section-stats">
                <div class="insights-title-stats">💡 Top Spending Insights</div>
                <div id="statsInsights" style="max-height: 150px; overflow-y: auto; font-size: 13px; color: var(--text-secondary);"></div>
            </div>
            
            <div class="history-section">
                <div class="history-title-stats">📋 Transaction History</div>
                <div id="statsTransactionHistory" style="max-height: 250px; overflow-y: auto;"></div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    
    let currentChart = 'income';
    
    function updateChartTitle(chartType) {
        const titleEl = document.getElementById('chartTitle');
        if (titleEl) {
            if (chartType === 'income') titleEl.innerHTML = '💰 Income by Category';
            else if (chartType === 'bar') titleEl.innerHTML = '📊 Expenses by Category';
            else titleEl.innerHTML = '⚖️ Income vs Expenses';
        }
    }
    
    function getSpendingByCategory(transactionsData) {
        const spending = {};
        transactionsData.forEach(t => {
            if (t.type === 'expense' && t.category) {
                spending[t.category] = (spending[t.category] || 0) + t.amount;
            }
        });
        return spending;
    }
    
    function getIncomeByCategory(transactionsData) {
        const incomeByCat = {};
        transactionsData.forEach(t => {
            if (t.type === 'income' && t.category) {
                incomeByCat[t.category] = (incomeByCat[t.category] || 0) + t.amount;
            }
        });
        return incomeByCat;
    }
    
    function renderBarChartWithRotatedLabels(canvas, labels, data, title, colors) {
        destroyChart();
        
        if (labels.length === 0) {
            const ctx = canvas.getContext('2d');
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.fillStyle = '#888';
            ctx.font = '14px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('No data', canvas.width / 2, canvas.height / 2);
            return;
        }
        
        statsChart = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: title,
                    data: data,
                    backgroundColor: colors,
                    borderRadius: 8,
                    barPercentage: 0.7,
                    categoryPercentage: 0.8
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    tooltip: {
                        callbacks: {
                            label: function(ctx) {
                                return `$${ctx.raw.toFixed(2)}`;
                            }
                        }
                    },
                    legend: { display: false }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { 
                            callback: function(value) { return '$' + value; }
                        }
                    },
                    x: {
                        ticks: {
                            maxRotation: 90,
                            minRotation: 90,
                            autoSkip: false,
                            font: { size: 11 }
                        }
                    }
                }
            }
        });
    }
    
    function renderIncomeBarChart(transactionsData) {
        const income = getIncomeByCategory(transactionsData);
        const categories = Object.keys(income);
        const amounts = Object.values(income);
        
        const canvas = document.getElementById('statsChartCanvas');
        if (!canvas) return;
        
        const distinctColors = ['#10b981', '#34d399', '#3b82f6', '#8b5cf6', '#f59e0b', '#ec489a', '#06b6d4', '#84cc16', '#a855f7', '#eab308'];
        
        renderBarChartWithRotatedLabels(canvas, categories, amounts, 'Income by Category', distinctColors.slice(0, categories.length));
    }
    
    function renderExpensesBarChart(transactionsData) {
        const spending = getSpendingByCategory(transactionsData);
        const categories = Object.keys(spending);
        const amounts = Object.values(spending);
        
        const canvas = document.getElementById('statsChartCanvas');
        if (!canvas) return;
        
        const colors = ['#ef4444', '#f59e0b', '#667eea', '#8b5cf6', '#ec489a', '#06b6d4', '#84cc16'];
        
        renderBarChartWithRotatedLabels(canvas, categories, amounts, 'Expenses by Category', colors.slice(0, categories.length));
    }
    
    function renderCompareBarChart(transactionsData) {
        let incomeTotal = 0, expensesTotal = 0;
        transactionsData.forEach(t => {
            if (t.type === 'income') incomeTotal += t.amount;
            if (t.type === 'expense') expensesTotal += t.amount;
        });
        
        const canvas = document.getElementById('statsChartCanvas');
        if (!canvas) return;
        
        destroyChart();
        
        statsChart = new Chart(canvas, {
            type: 'bar',
            data: {
                labels: ['Income', 'Expenses'],
                datasets: [{
                    label: 'Amount',
                    data: [incomeTotal, expensesTotal],
                    backgroundColor: ['#10b981', '#ef4444'],
                    borderRadius: 8,
                    barPercentage: 0.5
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    tooltip: {
                        callbacks: {
                            label: function(ctx) {
                                return `$${ctx.raw.toFixed(2)}`;
                            }
                        }
                    },
                    legend: { display: false }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        ticks: { 
                            callback: function(value) { return '$' + value; }
                        }
                    },
                    x: {
                        ticks: {
                            font: { size: 14, weight: 'bold' }
                        }
                    }
                }
            }
        });
    }
    
    function renderTransactionHistory(transactionsData) {
        const container = document.getElementById('statsTransactionHistory');
        if (!container) return;
        
        if (transactionsData.length === 0) {
            container.innerHTML = '<div style="text-align: center; padding: 40px; color: var(--text-secondary);">No transactions in this period</div>';
            return;
        }
        
        const sorted = [...transactionsData].reverse().slice(0, 50);
        container.innerHTML = '';
        
        sorted.forEach(t => {
            const item = document.createElement('div');
            item.style.padding = '12px';
            item.style.borderBottom = '1px solid var(--border-color)';
            item.style.display = 'flex';
            item.style.justifyContent = 'space-between';
            item.style.alignItems = 'center';
            
            const date = t.date || (t.timestamp ? new Date(t.timestamp).toLocaleDateString() : 'No date');
            
            item.innerHTML = `
                <div style="flex: 1;">
                    <div style="font-weight: 500;">${getCategoryIcon(t.category)} ${t.category}</div>
                    <div style="font-size: 11px; color: var(--text-secondary);">${date} • ${t.description || 'No description'}</div>
                </div>
                <div style="font-weight: bold; color: ${t.type === 'income' ? '#10b981' : '#ef4444'};">
                    ${t.type === 'income' ? '+' : '-'}$${t.amount.toFixed(2)}
                </div>
            `;
            container.appendChild(item);
        });
    }
    
    function updateInsightsStats(transactionsData, expensesTotal) {
        const spending = getSpendingByCategory(transactionsData);
        const entries = Object.entries(spending).sort((a, b) => b[1] - a[1]);
        
        const container = document.getElementById('statsInsights');
        if (!container) return;
        
        if (entries.length === 0) {
            container.innerHTML = 'No spending data to analyze';
            return;
        }
        
        const top1 = entries[0];
        const top1Percent = expensesTotal > 0 ? ((top1[1] / expensesTotal) * 100).toFixed(1) : 0;
        
        let insights = `<div style="margin-bottom: 8px;">💰 Your biggest expense: <strong>${getCategoryIcon(top1[0])} ${top1[0]}</strong> ($${top1[1].toFixed(2)} - ${top1Percent}% of total)</div>`;
        
        if (entries.length > 1) {
            const top2 = entries[1];
            const top2Percent = expensesTotal > 0 ? ((top2[1] / expensesTotal) * 100).toFixed(1) : 0;
            insights += `<div>📊 Second largest: <strong>${getCategoryIcon(top2[0])} ${top2[0]}</strong> ($${top2[1].toFixed(2)} - ${top2Percent}% of total)</div>`;
        }
        
        container.innerHTML = insights;
    }
    
    function updateStats() {
        const fromDate = document.getElementById('statsDateFrom').value;
        const toDate = document.getElementById('statsDateTo').value;
        
        let filtered = [...transactions];
        
        if (fromDate) {
            const from = new Date(fromDate);
            from.setHours(0, 0, 0, 0);
            filtered = filtered.filter(t => {
                const date = t.timestamp ? new Date(t.timestamp) : new Date(t.date);
                return date >= from;
            });
        }
        if (toDate) {
            const to = new Date(toDate);
            to.setHours(23, 59, 59, 999);
            filtered = filtered.filter(t => {
                const date = t.timestamp ? new Date(t.timestamp) : new Date(t.date);
                return date <= to;
            });
        }
        
        let incomeTotal = 0, expensesTotal = 0;
        filtered.forEach(t => {
            if (t.type === 'income') incomeTotal += t.amount;
            else expensesTotal += t.amount;
        });
        
        const summaryDiv = document.getElementById('statsSummary');
        if (summaryDiv) {
            summaryDiv.innerHTML = `
                <div style="text-align: center;">
                    <div style="font-size: 12px; color: var(--text-secondary);">Income</div>
                    <div style="font-size: 20px; font-weight: bold; color: #10b981;">$${incomeTotal.toFixed(2)}</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 12px; color: var(--text-secondary);">Expenses</div>
                    <div style="font-size: 20px; font-weight: bold; color: #ef4444;">$${expensesTotal.toFixed(2)}</div>
                </div>
                <div style="text-align: center;">
                    <div style="font-size: 12px; color: var(--text-secondary);">Remaining</div>
                    <div style="font-size: 20px; font-weight: bold; color: #667eea;">$${(incomeTotal - expensesTotal).toFixed(2)}</div>
                </div>
            `;
        }
        
        updateInsightsStats(filtered, expensesTotal);
        renderTransactionHistory(filtered);
        
        if (currentChart === 'income') {
            renderIncomeBarChart(filtered);
        } else if (currentChart === 'bar') {
            renderExpensesBarChart(filtered);
        } else {
            renderCompareBarChart(filtered);
        }
    }
    
    // Set up chart button handlers
    const chartBtns = modal.querySelectorAll('.stats-chart-btn');
    chartBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            chartBtns.forEach(b => {
                b.style.background = 'var(--border-color)';
                b.style.color = 'var(--text-primary)';
            });
            btn.style.background = '#10b981';
            btn.style.color = 'white';
            currentChart = btn.dataset.chart;
            updateChartTitle(currentChart);
            updateStats();
        });
    });
    
    // Set up date filter handlers
    const dateFrom = document.getElementById('statsDateFrom');
    const dateTo = document.getElementById('statsDateTo');
    if (dateFrom) dateFrom.addEventListener('change', updateStats);
    if (dateTo) dateTo.addEventListener('change', updateStats);
    
    // Close button handler
    const closeBtn = modal.querySelector('.close-stats-modal');
    if (closeBtn) {
        closeBtn.onclick = () => {
            destroyChart();
            modal.remove();
        };
    }
    
    // Initial update
    updateStats();
    updateChartTitle('income');
    
    // Close modal when clicking outside
    modal.onclick = (e) => {
        if (e.target === modal) {
            destroyChart();
            modal.remove();
        }
    };
}



// ========== ENCRYPTED EXPORT ==========
async function exportData() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width: 340px; text-align: center;">
            <div style="font-size: 36px;">🔐</div>
            <h3>Export Backup</h3>
            <p style="font-size: 13px; margin-bottom: 16px;">Set a PIN for this backup file</p>
            <input type="password" id="exportPin" maxlength="6" inputmode="numeric" pattern="\\d*" placeholder="6-digit PIN" style="text-align: center; font-size: 20px; letter-spacing: 4px; padding: 10px; margin: 8px 0;">
            <input type="password" id="exportConfirmPin" maxlength="6" inputmode="numeric" pattern="\\d*" placeholder="Confirm PIN" style="text-align: center; font-size: 20px; letter-spacing: 4px; padding: 10px; margin: 8px 0;">
            <div id="exportPinError" style="color: red; font-size: 12px;"></div>
            <p style="font-size: 11px; color: var(--text-secondary); margin-top: 12px;">⚠️ This PIN can be different from your app PIN. Keep it safe!</p>
            <div class="modal-buttons" style="margin-top: 16px;">
                <button class="confirm" id="confirmExportBtn">Export</button>
                <button class="cancel" id="cancelExportBtn">Cancel</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    
    const pinInput = document.getElementById('exportPin');
    const confirmInput = document.getElementById('exportConfirmPin');
    const errorDiv = document.getElementById('exportPinError');
    
    const cleanup = () => {
        modal.classList.remove('show');
        setTimeout(() => modal.remove(), 300);
    };
    
    const doExport = async () => {
        const pin = pinInput.value.trim();
        const confirm = confirmInput.value.trim();
        
        if (!pin || pin.length !== 6 || !/^\d+$/.test(pin)) {
            errorDiv.textContent = 'Enter 6-digit PIN';
            return;
        }
        if (pin !== confirm) {
            errorDiv.textContent = 'PINs do not match';
            return;
        }
        
        const dataToExport = {
            exportDate: new Date().toISOString(),
            version: '2.0',
            user: userName,
            data: { userName, income, transactions, customCategories, budgets }
        };
        
        const encrypted = await window.security.createEncryptedDataForExport(pin, confirm, dataToExport);
        
        if (encrypted.success && encrypted.salt && encrypted.ciphertext) {
            const json = JSON.stringify({
                salt: encrypted.salt,
                iv: encrypted.iv,
                ciphertext: encrypted.ciphertext
            }, null, 2);
            
            const blob = new Blob([json], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `money_tracker_${userName || 'backup'}_${new Date().toISOString().split('T')[0]}.json`;
            a.click();
            URL.revokeObjectURL(url);
            showMessage('✅ Encrypted backup exported!', 'success');
            cleanup();
        } else {
            errorDiv.textContent = encrypted.error || 'Export failed';
        }
    };
    
    document.getElementById('confirmExportBtn').onclick = doExport;
    document.getElementById('cancelExportBtn').onclick = cleanup;
    pinInput.oninput = (e) => { e.target.value = e.target.value.replace(/[^\d]/g, '').slice(0, 6); errorDiv.textContent = ''; };
    confirmInput.oninput = (e) => { e.target.value = e.target.value.replace(/[^\d]/g, '').slice(0, 6); errorDiv.textContent = ''; };
}

// ========== ENCRYPTED IMPORT ==========
function importData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async function(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        const reader = new FileReader();
        reader.onload = async function(e) {
            try {
                const content = JSON.parse(e.target.result);
                
                if (content.salt && content.iv && content.ciphertext) {
                    const pin = await promptForPin('Enter PIN to decrypt backup');
                    if (!pin) return;
                    
                    const decrypted = await window.security.verifyAndDecryptForImport(content, pin);
                    if (!decrypted.success) {
                        if (decrypted.isLocked) {
                            showMessage(decrypted.error, 'error');
                        } else {
                            showMessage('Incorrect PIN or corrupted file', 'error');
                        }
                        return;
                    }
                    
                    const imported = decrypted.data;
                    if (!imported.data || imported.data.income === undefined) throw new Error('Invalid format');
                    
                    if (confirm('⚠️ Replace all current data?')) {
                        loadImportedData(imported.data);
                    }
                } else {
                    if (!confirm('⚠️ Unencrypted backup. Continue?')) return;
                    if (!content.data || content.data.income === undefined) throw new Error('Invalid format');
                    if (confirm('⚠️ Replace all current data?')) {
                        loadImportedData(content.data);
                    }
                }
            } catch (err) {
                showMessage('Invalid backup file', 'error');
            }
        };
        reader.readAsText(file);
    };
    input.click();
}

function loadImportedData(data) {
    userName = data.userName || userName;
    income = data.income;
    transactions = data.transactions || [];
    customCategories = data.customCategories || [];
    budgets = data.budgets || {};
    initCategories();
    saveUserData();
    updateUserNameDisplay();
    updateDisplay();
    updateRecentActivity();
    updateInsights();
    updateBudgetsList();
    showMessage('✅ Imported successfully!', 'success');
}

// ========== PIN PROMPT HELPER ==========
function promptForPin(message) {
    return new Promise((resolve) => {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content" style="max-width:340px;text-align:center;">
                <div style="font-size:36px;margin-bottom:12px;">🔐</div>
                <h3>${message}</h3>
                <input type="password" id="promptPin" maxlength="6" inputmode="numeric" pattern="\\d*" placeholder="••••••" style="text-align:center;font-size:24px;letter-spacing:8px;padding:12px;margin:16px 0;">
                <div id="promptPinError" style="color:red;font-size:12px;margin-bottom:12px;"></div>
                <div class="modal-buttons">
                    <button class="confirm" id="promptConfirm">Confirm</button>
                    <button class="cancel" id="promptCancel">Cancel</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        setTimeout(() => modal.classList.add('show'), 100);
        
        const input = document.getElementById('promptPin');
        const confirmBtn = document.getElementById('promptConfirm');
        const cancelBtn = document.getElementById('promptCancel');
        const errorDiv = document.getElementById('promptPinError');
        
        input.focus();
        
        const cleanup = () => {
            modal.classList.remove('show');
            setTimeout(() => modal.remove(), 300);
        };
        
        const submit = () => {
            const pin = input.value.trim();
            if (!pin || pin.length !== 6 || !/^\d+$/.test(pin)) {
                errorDiv.textContent = 'Enter 6-digit PIN';
                return;
            }
            cleanup();
            resolve(pin);
        };
        
        confirmBtn.onclick = submit;
        cancelBtn.onclick = () => { cleanup(); resolve(null); };
        input.onkeypress = (e) => { if (e.key === 'Enter') submit(); };
        input.oninput = (e) => { e.target.value = e.target.value.replace(/[^\d]/g, '').slice(0, 6); errorDiv.textContent = ''; };
    });
}

// ========== MENU ==========
function buildMenu() {
    const menu = document.getElementById('dropdownMenu');
    if (!menu) return;
    menu.innerHTML = `
        <div class="menu-header">
            <h2>⚙️ Settings</h2>
            <button id="menuCloseBtn">✕ Close</button>
        </div>
        
        <div class="accordion-category">
            <div class="accordion-header" data-accordion="data">
                <span>📊 Data</span>
                <span class="arrow">▼</span>
                <span class="header-subtitle">export, import, reset</span>
            </div>
            <div class="accordion-content" id="accordion-data">
                <div class="dropdown-item" id="exportMenuItem">📤 Export Data</div>
                <div class="dropdown-item" id="importMenuItem">📥 Import Data</div>
                <div class="dropdown-item" id="resetMenuItem">🗑️ Reset Data</div>
            </div>
        </div>
        
        <div class="accordion-category">
            <div class="accordion-header" data-accordion="theme">
                <span>🎨 Theme</span>
                <span class="arrow">▼</span>
                <span class="header-subtitle">appearance</span>
            </div>
            <div class="accordion-content" id="accordion-theme">
                <div class="dropdown-item"><span>🌙 Dark Mode</span><div class="dark-mode-switch" id="darkModeSwitch"></div></div>
            </div>
        </div>
        
        <div class="accordion-category">
            <div class="accordion-header" data-accordion="categories">
                <span>📂 Categories</span>
                <span class="arrow">▼</span>
                <span class="header-subtitle">manage spending categories</span>
            </div>
            <div class="accordion-content" id="accordion-categories">
                <div class="dropdown-item" id="manageCategoriesMenuItem">📋 Manage Categories</div>
            </div>
        </div>
        
        <div class="accordion-category">
            <div class="accordion-header" data-accordion="budget">
                <span>🎯 Budget</span>
                <span class="arrow">▼</span>
                <span class="header-subtitle">set and manage budgets</span>
            </div>
            <div class="accordion-content" id="accordion-budget">
                <div class="dropdown-item" id="setBudgetMenuItem">🎯 Set Budget</div>
                <div class="dropdown-item" id="manageBudgetsMenuItem">📋 Manage Budgets</div>
            </div>
        </div>
        
        <div class="accordion-category">
            <div class="accordion-header" data-accordion="statistics">
                <span>📈 Statistics</span>
                <span class="arrow">▼</span>
                <span class="header-subtitle">view charts and insights</span>
            </div>
            <div class="accordion-content" id="accordion-statistics">
                <div class="dropdown-item" id="statisticsMenuItem">📊 View Statistics</div>
            </div>
        </div>
        
        <div class="menu-footer">
            <div class="dropdown-item" id="privacyPolicyMenuItem" style="flex-direction: column; align-items: center; text-align: center;">
                <span>🔒 Privacy Policy</span>
                <span class="header-subtitle" style="display: block; text-align: center; margin-top: 4px;">how we protect your data</span>
            </div>
        </div>
    `;
    
    // Accordion toggle functionality
    document.querySelectorAll('.accordion-header').forEach(header => {
        header.onclick = (e) => {
            e.stopPropagation();
            const contentId = 'accordion-' + header.dataset.accordion;
            const content = document.getElementById(contentId);
            const isOpen = content.classList.contains('open');
            
            // Close all accordions first (optional - makes it single open)
            document.querySelectorAll('.accordion-content').forEach(c => c.classList.remove('open'));
            document.querySelectorAll('.accordion-header').forEach(h => h.classList.remove('open'));
            
            // Open the clicked one if it wasn't open
            if (!isOpen) {
                content.classList.add('open');
                header.classList.add('open');
            }
        };
    });
    
    // Close button handler
    const closeBtn = document.getElementById('menuCloseBtn');
    if (closeBtn) {
        closeBtn.onclick = () => {
            const menu = document.getElementById('dropdownMenu');
            menu.style.display = 'none';
            // Reset all accordions
            document.querySelectorAll('.accordion-content').forEach(c => c.classList.remove('open'));
            document.querySelectorAll('.accordion-header').forEach(h => h.classList.remove('open'));
        };
    }
}


function initMenu() {
    const menuBtn = document.getElementById('menuBtn');
    const menu = document.getElementById('dropdownMenu');
    
    if (!menuBtn || !menu) return;
    
    menu.style.position = 'absolute';
    menu.style.top = '60px';
    menu.style.right = '20px';
    menu.style.zIndex = '10000';
    menu.style.backgroundColor = '#ffffff';
    menu.style.borderRadius = '16px';
    menu.style.minWidth = '240px';
    menu.style.boxShadow = '0 10px 30px rgba(0,0,0,0.2)';
    menu.style.border = '1px solid #e9ecef';
    menu.style.display = 'none';
    
    if (document.body.classList.contains('dark-mode')) {
        menu.style.backgroundColor = '#1e1e2e';
        menu.style.borderColor = '#2a2a3a';
    }
    
    menuBtn.onclick = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const isVisible = menu.style.display === 'block';
    
    if (isVisible) {
        // Closing - reset all accordions
        const allContents = document.querySelectorAll('.accordion-content');
        const allHeaders = document.querySelectorAll('.accordion-header');
        allContents.forEach(content => content.classList.remove('open'));
        allHeaders.forEach(header => header.classList.remove('open'));
        menu.style.display = 'none';
    } else {
        // Opening
        menu.style.display = 'block';
    }
};

document.addEventListener('click', (e) => {
    if (!menuBtn.contains(e.target) && !menu.contains(e.target)) {
        if (menu.style.display === 'block') {
            // Reset accordions when closing via outside click
            const allContents = document.querySelectorAll('.accordion-content');
            const allHeaders = document.querySelectorAll('.accordion-header');
            allContents.forEach(content => content.classList.remove('open'));
            allHeaders.forEach(header => header.classList.remove('open'));
        }
        menu.style.display = 'none';
    }
});


  
    const exportItem = document.getElementById('exportMenuItem');
    const importItem = document.getElementById('importMenuItem');
    const resetItem = document.getElementById('resetMenuItem');
    const statsItem = document.getElementById('statisticsMenuItem');
    const manageCatsItem = document.getElementById('manageCategoriesMenuItem');
    const setBudgetItem = document.getElementById('setBudgetMenuItem');
    const manageBudgetsItem = document.getElementById('manageBudgetsMenuItem');
    const privacyItem = document.getElementById('privacyPolicyMenuItem');
    
    if (exportItem) exportItem.onclick = () => { menu.style.display = 'none'; exportData(); };
    if (importItem) importItem.onclick = () => { menu.style.display = 'none'; importData(); };
    if (resetItem) resetItem.onclick = () => { menu.style.display = 'none'; openResetModal(); };
    if (statsItem) statsItem.onclick = () => { menu.style.display = 'none'; openStatisticsModal(); };
    if (manageCatsItem) manageCatsItem.onclick = () => { menu.style.display = 'none'; openManageCategoriesModal(); };
    if (setBudgetItem) setBudgetItem.onclick = () => { menu.style.display = 'none'; openSetBudgetModal(); };
    if (manageBudgetsItem) manageBudgetsItem.onclick = () => { menu.style.display = 'none'; openManageBudgetsModal(); };
    if (privacyItem) privacyItem.onclick = () => { menu.style.display = 'none'; window.open('https://moneytrackersolutions.github.io/privacy-policy/', '_blank'); };
}

function resetAccordionState() {
    const allContents = document.querySelectorAll('.accordion-content');
    const allHeaders = document.querySelectorAll('.accordion-header');
    
    allContents.forEach(content => {
        content.classList.remove('open');
    });
    
    allHeaders.forEach(header => {
        header.classList.remove('open');
    });
}

function openManageCategoriesModal() {
    let modal = document.getElementById('manageCategoriesModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'manageCategoriesModal';
        modal.className = 'modal';
        modal.innerHTML = `<div class="modal-content"><h2>📋 Categories</h2><div id="categoriesList"></div><div class="modal-buttons"><button class="cancel" id="closeManageCategories">Close</button></div></div>`;
        document.body.appendChild(modal);
        modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); };
        document.getElementById('closeManageCategories').onclick = () => modal.classList.remove('show');
    }
    
    const container = document.getElementById('categoriesList');
    container.innerHTML = '';
    [...expenseCategories, ...incomeCategories].filter((v,i,a)=>a.indexOf(v)===i).sort().forEach(cat => {
        const isCustom = customCategories.some(c => c.name === cat);
        const div = document.createElement('div');
        div.style.padding = '12px';
        div.style.borderBottom = '1px solid var(--border-color)';
        div.style.display = 'flex';
        div.style.justifyContent = 'space-between';
        div.innerHTML = `<span>${getCategoryIcon(cat)} ${cat}</span>${isCustom ? '<button class="delete-cat-btn" data-cat="'+cat+'" style="background:#ef4444;padding:4px 12px;border:none;border-radius:8px;color:white;">Delete</button>' : '<span style="color:gray;">Default</span>'}`;
        container.appendChild(div);
    });
    
    document.querySelectorAll('.delete-cat-btn').forEach(btn => {
        btn.onclick = () => {
            const cat = btn.dataset.cat;
            if (confirm(`Delete "${cat}"?`)) {
                customCategories = customCategories.filter(c => c.name !== cat);
                expenseCategories = expenseCategories.filter(c => c !== cat);
                incomeCategories = incomeCategories.filter(c => c !== cat);
                saveCustomCategories();
                openManageCategoriesModal();
                showMessage('✅ Category deleted', 'success');
            }
        };
    });
    modal.classList.add('show');
}

function openManageBudgetsModal() {
    let modal = document.getElementById('manageBudgetsModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'manageBudgetsModal';
        modal.className = 'modal';
        modal.innerHTML = `<div class="modal-content"><h2>📋 Budgets</h2><div id="manageBudgetsList"></div><div class="modal-buttons"><button class="confirm" id="addBudgetBtn">+ Add</button><button class="cancel" id="closeManageBudgets">Close</button></div></div>`;
        document.body.appendChild(modal);
        modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('show'); };
        document.getElementById('closeManageBudgets').onclick = () => modal.classList.remove('show');
        document.getElementById('addBudgetBtn').onclick = () => { modal.classList.remove('show'); openSetBudgetModal(); };
    }
    const container = document.getElementById('manageBudgetsList');
    container.innerHTML = '';
    Object.entries(budgets).forEach(([cat, amt]) => {
        const spent = getCategorySpending(cat);
        const percent = (spent / amt) * 100;
        const div = document.createElement('div');
        div.style.padding = '12px';
        div.style.borderBottom = '1px solid var(--border-color)';
        div.innerHTML = `
            <div><strong>${getCategoryIcon(cat)} ${cat}</strong></div>
            <div>$${spent.toFixed(2)} / $${amt.toFixed(2)} (${percent.toFixed(1)}%)</div>
            <div class="budget-progress" style="margin-top:6px;"><div class="budget-progress-fill ${percent>=100?'danger':(percent>=80?'warning':'')}" style="width:${Math.min(percent,100)}%;height:6px;"></div></div>
            <button class="delete-budget-btn" data-cat="${cat}" style="margin-top:8px;background:#ef4444;padding:4px 12px;border:none;border-radius:8px;color:white;">Delete</button>
        `;
        container.appendChild(div);
    });
    document.querySelectorAll('.delete-budget-btn').forEach(btn => {
        btn.onclick = () => deleteBudget(btn.dataset.cat);
    });
    modal.classList.add('show');
}

// ========== DARK MODE ==========

function initDarkMode() {
    if (localStorage.getItem('moneyTracker_darkMode') === 'true') document.body.classList.add('dark-mode');
    const toggle = document.getElementById('darkModeSwitch');
    if (toggle) {
        if (document.body.classList.contains('dark-mode')) toggle.classList.add('active');
        toggle.onclick = (e) => {
            e.stopPropagation();
            document.body.classList.toggle('dark-mode');
            const isDark = document.body.classList.contains('dark-mode');
            localStorage.setItem('moneyTracker_darkMode', isDark);
            toggle.classList.toggle('active');
            
            const menu = document.getElementById('dropdownMenu');
            if (menu) {
                menu.style.backgroundColor = isDark ? '#1e1e2e' : '#ffffff';
                menu.style.borderColor = isDark ? '#2a2a3a' : '#e9ecef';
            }
            
            showMessage(isDark ? '🌙 Dark mode' : '☀️ Light mode', 'success');
        };
    }
    
    // FIX: Apply dark mode to menu on page load
    const menu = document.getElementById('dropdownMenu');
    if (menu && document.body.classList.contains('dark-mode')) {
        menu.style.backgroundColor = '#1e1e2e';
        menu.style.borderColor = '#2a2a3a';
    }
}


// ========== SAVE USER DATA (ENCRYPTED) ==========
function saveUserData() {
    if (!userName) return;
    if (isSecurityInitialized && window.security?.isSessionActive()) {
        window.security.saveData({ userName, income, transactions, customCategories, budgets })
            .catch(err => console.error('Save error:', err));
    }
}

// ========== LOAD USER DATA WITH SECURITY ==========
async function loadUserData() {
    if (isSecurityInitialized) return;
    if (!window.security) { showMessage('Security error', 'error'); return; }
    
    if (window.security.hasEncryptedData()) {
        showPinModal();
    } else if (window.checkAndMigrate) {
        window.checkAndMigrate((migrated) => {
            if (migrated) {
                showPinModal();
            } else {
                hideMainApp();
                const nameModal = document.getElementById('nameModal');
                if (nameModal) nameModal.classList.add('show');
            }
        });
    } else {
        hideMainApp();
        const nameModal = document.getElementById('nameModal');
        if (nameModal) nameModal.classList.add('show');
    }
}

function loadDataIntoApp(data) {
    userName = data.userName;
    income = data.income;
    transactions = data.transactions || [];
    customCategories = data.customCategories || [];
    budgets = data.budgets || {};
    initCategories();
    updateUserNameDisplay();
    updateDisplay();
    updateRecentActivity();
    updateInsights();
    updateBudgetsList();
    showMainContent();
    isSecurityInitialized = true;
    
    setTimeout(() => {
        if (typeof showWalkthrough === 'function') showWalkthrough();
    }, 500);
}

function saveUserName() {
    const name = document.getElementById('userNameInput').value.trim();
    if (!name) { showMessage('Enter your name', 'error'); return; }
    userName = name;
    document.getElementById('nameModal').classList.remove('show');
    showPinCreationModal();
}

// ========== PIN MODALS ==========
function showPinModal() {
    if (document.getElementById('pinModal')) return;
    const modal = document.createElement('div');
    modal.id = 'pinModal';
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:340px;text-align:center;">
            <div style="font-size:48px;">🔐</div>
            <h2>Enter PIN</h2>
            <input type="password" id="pinInput" maxlength="6" inputmode="numeric" pattern="\\d*" placeholder="••••••" style="text-align:center;font-size:24px;letter-spacing:8px;padding:12px;margin:16px 0;">
            <div id="pinError" style="color:red;font-size:12px;"></div>
            <div class="modal-buttons"><button class="confirm" id="pinSubmit">Unlock</button></div>
        </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    
    const input = document.getElementById('pinInput');
    const submit = document.getElementById('pinSubmit');
    const error = document.getElementById('pinError');
    input.focus();
    
    const verify = async () => {
        const pin = input.value.trim();
        if (!pin || pin.length !== 6 || !/^\d+$/.test(pin)) {
            error.textContent = 'Enter 6-digit PIN';
            return;
        }
        submit.disabled = true;
        submit.textContent = 'Verifying...';
        const result = await window.security.verifyAndDecrypt(pin);
        if (result.success) {
            loadDataIntoApp(result.data);
            modal.classList.remove('show');
            setTimeout(() => modal.remove(), 300);
            showMessage('Welcome back!', 'success');
        } else if (result.isLocked) {
            modal.remove();
            showLockoutModal(result.remainingMs);
        } else {
            error.textContent = result.error || 'Wrong PIN';
            input.value = '';
            input.focus();
        }
        submit.disabled = false;
        submit.textContent = 'Unlock';
    };
    
    submit.onclick = verify;
    input.onkeypress = (e) => { if (e.key === 'Enter') verify(); };
    input.oninput = (e) => { e.target.value = e.target.value.replace(/[^\d]/g, '').slice(0, 6); error.textContent = ''; };
}

function showLockoutModal(remainingMs) {
    const minutes = Math.ceil(remainingMs / 60000);
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.innerHTML = `<div class="modal-content" style="text-align:center;"><div style="font-size:48px;">⏰</div><h2>Locked</h2><p>Too many attempts. Try again in ${minutes} min.</p><button class="confirm" id="lockoutOk">OK</button></div>`;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    document.getElementById('lockoutOk').onclick = () => { modal.remove(); location.reload(); };
}

function showPinCreationModal() {
    if (document.getElementById('pinCreationModal')) return;
    const modal = document.createElement('div');
    modal.id = 'pinCreationModal';
    modal.className = 'modal';
    modal.innerHTML = `
        <div class="modal-content" style="max-width:340px;text-align:center;">
            <div style="font-size:48px;">🔐</div>
            <h2>Create PIN</h2>
            <input type="password" id="createPin" maxlength="6" inputmode="numeric" pattern="\\d*" placeholder="6-digit PIN" style="text-align:center;font-size:24px;letter-spacing:8px;padding:12px;margin:8px 0;">
            <input type="password" id="confirmPin" maxlength="6" inputmode="numeric" pattern="\\d*" placeholder="Confirm PIN" style="text-align:center;font-size:24px;letter-spacing:8px;padding:12px;margin:8px 0;">
            <div id="pinCreationError" style="color:red;font-size:12px;"></div>
            <div class="modal-buttons"><button class="confirm" id="createPinBtn">Create</button></div>
            <p style="font-size:12px;color:#ef4444;margin-top:16px;">⚠️ PIN cannot be recovered if forgotten</p>
        </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => modal.classList.add('show'), 100);
    
    const pinInput = document.getElementById('createPin');
    const confirmInput = document.getElementById('confirmPin');
    const createBtn = document.getElementById('createPinBtn');
    const errorDiv = document.getElementById('pinCreationError');
    pinInput.focus();
    
    const create = async () => {
        if (!window.crypto || !window.crypto.subtle) {
            errorDiv.textContent = 'Your browser does not support encryption. Please use Chrome, Safari, or Firefox.';
            createBtn.disabled = false;
            createBtn.textContent = 'Create';
            return;
        }

        const pin = pinInput.value.trim();
        const confirm = confirmInput.value.trim();
        if (!pin || pin.length !== 6 || !/^\d+$/.test(pin)) {
            errorDiv.textContent = 'Enter 6-digit PIN';
            return;
        }
        if (pin !== confirm) {
            errorDiv.textContent = 'PINs do not match';
            return;
        }
        createBtn.disabled = true;
        createBtn.textContent = 'Creating...';
        
        const initialData = { 
            userName: userName, 
            income: 0, 
            transactions: [], 
            customCategories: [], 
            budgets: {} 
        };
        
        const result = await window.security.createEncryptedData(pin, confirm, initialData);
        
        if (result.success) {
            isSecurityInitialized = true;
            
            modal.classList.remove('show');
            setTimeout(() => modal.remove(), 300);
            
            income = 0;
            transactions = [];
            customCategories = [];
            budgets = {};
            
            initCategories();
            
            updateUserNameDisplay();
            updateDisplay();
            updateRecentActivity();
            updateInsights();
            updateBudgetsList();
            
            showMainContent();
            
            setTimeout(() => {
                if (typeof showWalkthrough === 'function') showWalkthrough();
            }, 500);
            
            showMessage('Account created! Welcome ' + userName, 'success');
        } else {
            errorDiv.textContent = result.error || 'Failed';
            createBtn.disabled = false;
            createBtn.textContent = 'Create';
        }
    };
    
    createBtn.onclick = create;
    pinInput.oninput = (e) => { e.target.value = e.target.value.replace(/[^\d]/g, '').slice(0, 6); errorDiv.textContent = ''; };
    confirmInput.oninput = (e) => { e.target.value = e.target.value.replace(/[^\d]/g, '').slice(0, 6); errorDiv.textContent = ''; };
    pinInput.onkeypress = (e) => { if (e.key === 'Enter') create(); };
    confirmInput.onkeypress = (e) => { if (e.key === 'Enter') create(); };
}

// ========== SESSION EXPIRATION HANDLER ==========
window.onSessionExpired = function() {
    showMessage('Session expired due to inactivity. Please restart the app.', 'warning');
    hideMainApp();
    setTimeout(() => {
        if (confirm('Session expired. Reload to continue?')) {
            location.reload();
        }
    }, 1000);
};

// ========== INITIALIZATION ==========
document.addEventListener('DOMContentLoaded', () => {
    if (!window.security) { showMessage('Security module error', 'error'); return; }
    initCategories();
    loadUserData();
    updateDateTimeDisplay();
    buildMenu();
    initMenu();
    initDarkMode();
    
    document.getElementById('addIncomeBtn')?.addEventListener('click', openAddIncomeModal);
    document.getElementById('addExpenseBtn')?.addEventListener('click', openAddExpenseModal);
    document.getElementById('confirmTransactionBtn')?.addEventListener('click', addTransaction);
    document.getElementById('saveNameBtn')?.addEventListener('click', saveUserName);
    document.getElementById('addNewCategoryBtn')?.addEventListener('click', openCustomCategoryModal);
    document.getElementById('createCategoryBtn')?.addEventListener('click', createCustomCategory);
    document.getElementById('closeTransactionBtn')?.addEventListener('click', closeTransactionModal);
    document.getElementById('closeCategoryModalBtn')?.addEventListener('click', closeCustomCategoryModal);
    document.getElementById('confirmResetBtn')?.addEventListener('click', confirmReset);
    document.getElementById('closeResetBtn')?.addEventListener('click', closeResetModal);
    document.getElementById('confirmSetBudgetBtn')?.addEventListener('click', saveBudgetFromModal);
    document.getElementById('closeSetBudgetBtn')?.addEventListener('click', closeSetBudgetModal);
    
    setInterval(updateDateTimeDisplay, 60000);
});
