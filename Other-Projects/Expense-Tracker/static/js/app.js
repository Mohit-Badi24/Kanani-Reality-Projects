/**
 * app.js - Personal Expense Tracker Frontend Logic
 * Handles dynamic categories, form submissions, asynchronous API calls,
 * filtering, UI rendering, and delete operations.
 */

document.addEventListener("DOMContentLoaded", () => {
    // --- Preset Categories ---
    const CATEGORIES = {
        expense: [
            "Food & Dining",
            "Groceries",
            "Rent & Housing",
            "Utilities & Bills",
            "Transportation",
            "Entertainment",
            "Health & Medical",
            "Shopping",
            "Education",
            "Other Expense"
        ],
        income: [
            "Salary",
            "Freelance & Contract",
            "Business Income",
            "Investments & Dividends",
            "Gift & Bonus",
            "Other Income"
        ]
    };

    // Category SVG Icon Mappings (simple visual clues)
    const CATEGORY_ICONS = {
        "Food & Dining": "🍔",
        "Groceries": "🛒",
        "Rent & Housing": "🏠",
        "Utilities & Bills": "💡",
        "Transportation": "🚗",
        "Entertainment": "🎬",
        "Health & Medical": "💊",
        "Shopping": "🛍️",
        "Education": "📚",
        "Other Expense": "💸",
        "Salary": "💼",
        "Freelance & Contract": "💻",
        "Business Income": "📈",
        "Investments & Dividends": "📊",
        "Gift & Bonus": "🎁",
        "Other Income": "💰"
    };

    // --- DOM Elements ---
    const transactionForm = document.getElementById("transaction-form");
    const typeRadios = document.querySelectorAll('input[name="type"]');
    const categorySelect = document.getElementById("category");
    const dateInput = document.getElementById("date");
    const submitBtn = document.getElementById("submit-btn");

    const totalIncomeEl = document.getElementById("total-income");
    const totalExpenseEl = document.getElementById("total-expense");
    const netBalanceEl = document.getElementById("net-balance");
    const balanceBadgeEl = document.getElementById("balance-badge");

    const transactionListEl = document.getElementById("transaction-list");
    const emptyStateEl = document.getElementById("empty-state");
    const filterButtons = document.querySelectorAll(".filter-btn");
    const headerDateEl = document.getElementById("header-date");
    const toastContainer = document.getElementById("toast-container");

    let currentFilter = "all";

    // --- Initialization ---
    initHeaderDate();
    initDateInput();
    updateCategoryDropdown("expense");
    loadDashboardData();

    // --- Event Listeners ---
    typeRadios.forEach(radio => {
        radio.addEventListener("change", (e) => {
            updateCategoryDropdown(e.target.value);
        });
    });

    transactionForm.addEventListener("submit", handleFormSubmit);

    filterButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            filterButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentFilter = btn.dataset.filter;
            loadTransactions(currentFilter);
        });
    });

    // --- Functions ---

    /** Display formatted date in top header */
    function initHeaderDate() {
        const today = new Date();
        const options = { weekday: "short", year: "numeric", month: "short", day: "numeric" };
        if (headerDateEl) {
            headerDateEl.textContent = today.toLocaleDateString("en-US", options);
        }
    }

    /** Set form date picker default to today's local date */
    function initDateInput() {
        const today = new Date();
        const yyyy = today.getFullYear();
        const mm = String(today.getMonth() + 1).padStart(2, "0");
        const dd = String(today.getDate()).padStart(2, "0");
        dateInput.value = `${yyyy}-${mm}-${dd}`;
    }

    /** Populate category options dynamically based on transaction type */
    function updateCategoryDropdown(type) {
        const options = CATEGORIES[type] || [];
        categorySelect.innerHTML = "";
        options.forEach(cat => {
            const opt = document.createElement("option");
            opt.value = cat;
            opt.textContent = `${CATEGORY_ICONS[cat] || "🏷️"} ${cat}`;
            categorySelect.appendChild(opt);
        });
    }

    /** Load both summary statistics and transaction list */
    async function loadDashboardData() {
        await Promise.all([loadSummary(), loadTransactions(currentFilter)]);
    }

    /** Fetch and render summary cards */
    async function loadSummary() {
        try {
            const res = await fetch("/api/summary");
            if (!res.ok) throw new Error("Failed to fetch summary data");
            const data = await res.json();

            totalIncomeEl.textContent = formatCurrency(data.total_income);
            totalExpenseEl.textContent = formatCurrency(data.total_expense);
            netBalanceEl.textContent = formatCurrency(data.balance);

            // Update badge style based on balance
            balanceBadgeEl.className = "card-badge";
            if (data.balance > 0) {
                balanceBadgeEl.classList.add("badge-positive");
                balanceBadgeEl.textContent = "Surplus";
            } else if (data.balance < 0) {
                balanceBadgeEl.classList.add("badge-negative");
                balanceBadgeEl.textContent = "Deficit";
            } else {
                balanceBadgeEl.classList.add("badge-neutral");
                balanceBadgeEl.textContent = "Balanced";
            }
        } catch (err) {
            console.error(err);
            showToast("Error loading financial summary", "error");
        }
    }

    /** Fetch and render transactions list based on active filter */
    async function loadTransactions(filter = "all") {
        try {
            let url = "/api/transactions";
            if (filter !== "all") {
                url += `?type=${encodeURIComponent(filter)}`;
            }

            const res = await fetch(url);
            if (!res.ok) throw new Error("Failed to fetch transactions");
            const transactions = await res.json();

            renderTransactionList(transactions);
        } catch (err) {
            console.error(err);
            showToast("Error loading transactions", "error");
        }
    }

    /** Render transaction items into the DOM */
    function renderTransactionList(transactions) {
        transactionListEl.innerHTML = "";

        if (!transactions || transactions.length === 0) {
            emptyStateEl.classList.remove("hidden");
            return;
        }

        emptyStateEl.classList.add("hidden");

        transactions.forEach(t => {
            const item = document.createElement("div");
            item.className = "transaction-item";

            const isIncome = t.type === "income";
            const iconSymbol = CATEGORY_ICONS[t.category] || (isIncome ? "💰" : "💸");
            const sign = isIncome ? "+" : "-";
            const amountClass = isIncome ? "income" : "expense";
            const iconClass = isIncome ? "income" : "expense";

            item.innerHTML = `
                <div class="trans-main">
                    <div class="trans-icon ${iconClass}">
                        <span style="font-size: 1.25rem;">${iconSymbol}</span>
                    </div>
                    <div class="trans-details">
                        <span class="trans-title">${escapeHtml(t.title)}</span>
                        <div class="trans-meta">
                            <span class="category-tag">${escapeHtml(t.category)}</span>
                            <span>•</span>
                            <span>${formatDate(t.date)}</span>
                        </div>
                    </div>
                </div>
                <div class="trans-right">
                    <span class="trans-amount ${amountClass}">
                        ${sign}${formatCurrency(t.amount)}
                    </span>
                    <button class="btn-delete" title="Delete transaction" data-id="${t.id}">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            <line x1="10" y1="11" x2="10" y2="17"></line>
                            <line x1="14" y1="11" x2="14" y2="17"></line>
                        </svg>
                    </button>
                </div>
            `;

            // Attach delete click listener
            const deleteBtn = item.querySelector(".btn-delete");
            deleteBtn.addEventListener("click", () => handleDeleteTransaction(t.id, t.title));

            transactionListEl.appendChild(item);
        });
    }

    /** Handle transaction form submission */
    async function handleFormSubmit(e) {
        e.preventDefault();

        const formData = new FormData(transactionForm);
        const payload = {
            title: formData.get("title").trim(),
            amount: parseFloat(formData.get("amount")),
            type: formData.get("type"),
            category: formData.get("category"),
            date: formData.get("date")
        };

        if (!payload.title || isNaN(payload.amount) || payload.amount <= 0 || !payload.date) {
            showToast("Please fill in all required fields properly.", "error");
            return;
        }

        // Disable submit button during request
        submitBtn.disabled = true;
        submitBtn.classList.add("loading");

        try {
            const res = await fetch("/api/transactions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            const result = await res.json();

            if (!res.ok) {
                throw new Error(result.error || "Failed to create transaction");
            }

            showToast("Transaction added successfully!", "success");

            // Reset form fields
            document.getElementById("title").value = "";
            document.getElementById("amount").value = "";
            initDateInput();

            // Refresh UI
            await loadDashboardData();
        } catch (err) {
            console.error(err);
            showToast(err.message || "Something went wrong.", "error");
        } finally {
            submitBtn.disabled = false;
            submitBtn.classList.remove("loading");
        }
    }

    /** Handle deleting a transaction */
    async function handleDeleteTransaction(id, title) {
        const confirmed = window.confirm(`Delete "${title}"? This action cannot be undone.`);
        if (!confirmed) return;

        try {
            const res = await fetch(`/api/transactions/${id}`, {
                method: "DELETE"
            });

            const result = await res.json();
            if (!res.ok) {
                throw new Error(result.error || "Failed to delete transaction");
            }

            showToast("Transaction deleted successfully.", "success");
            await loadDashboardData();
        } catch (err) {
            console.error(err);
            showToast(err.message || "Failed to delete transaction.", "error");
        }
    }

    // --- Helpers ---

    /** Currency formatter: ₹1,23,456.78 */
    function formatCurrency(num) {
        const val = Math.abs(num || 0);
        return "₹" + val.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    /** Date formatter: "Nov 17, 2026" */
    function formatDate(dateStr) {
        if (!dateStr) return "";
        const parts = dateStr.split("-");
        if (parts.length === 3) {
            const d = new Date(parts[0], parts[1] - 1, parts[2]);
            return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
        }
        return dateStr;
    }

    /** Escape raw text to prevent XSS in rendered transactions */
    function escapeHtml(str) {
        const div = document.createElement("div");
        div.textContent = str || "";
        return div.innerHTML;
    }

    /** Display brief toast message */
    function showToast(message, type = "success") {
        const toast = document.createElement("div");
        toast.className = `toast ${type}`;
        toast.textContent = message;

        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.style.opacity = "0";
            toast.style.transform = "translateY(10px)";
            toast.style.transition = "all 0.3s ease";
            setTimeout(() => toast.remove(), 300);
        }, 3200);
    }
});
