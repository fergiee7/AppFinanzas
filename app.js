// Constantes para el programa
const COLOR_SUCCESS = '#28a745';
const COLOR_DANGER = '#dc3545';
const LS_TX_KEY = 'finances_transactions';
const LS_CARD_KEY = 'finances_cards';
const LS_PAYMENT_KEY = 'finances_card_payments';
const LS_SAVINGS_KEY = 'finances_savings';

// Función auxiliar para manejar el último día del mes
const setDayOfMonth = (date, day) => {
    const d = new Date(date);
    const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, lastDay));
    return d;
};

// Objeto principal para encapsular la lógica (Patrón de Módulo)
const FinanceApp = {
    // 1. DATA
    transactions: [],
    creditCards: [],
    cardPayments: [],
    savings: [],

    // 2. DOM REFERENCES
    dom: {
        transactionForm: document.getElementById('transaction-form'),
        savingsForm: document.getElementById('savings-form'),
        savingsTotal: document.getElementById('savings-total'),
        savingsList: document.getElementById('savings-list'),
        cardForm: document.getElementById('card-form'),
        paymentForm: document.getElementById('payment-form'),
        paidCardSelect: document.getElementById('paid-card'),
        paymentHistoryTableBody: document.querySelector('#payment-history-table tbody'),
        nextCycleReport: document.getElementById('next-cycle-report'),
        detailedReportTableBody: document.querySelector('#detailed-report-table tbody'),
        balanceDisplay: document.getElementById('balance'),
        totalDebtDisplay: document.getElementById('total-debt'),
        debtList: document.getElementById('debt-list'),
        categorySelect: document.getElementById('category'),
        cardSelectContainer: document.getElementById('card-select-container'),
        termInput: document.getElementById('term'),
        termLabel: document.querySelector('label[for="term"]'),
        monthSelector: document.getElementById('month-selector'),
        upcomingPaymentsTableBody: document.querySelector('#upcoming-payments-table tbody'),
        concilPaymentsTableBody: document.querySelector('#concil-payments-table tbody'),
        exportBtn: document.getElementById('export-btn'),
        importFile: document.getElementById('import-file'),
        monthlySummaryTableBody: document.querySelector('#monthly-summary-table tbody'),
        motivationMessage: document.getElementById('motivation-message'),
        savingsMotivation: document.getElementById('savings-motivation'),
    },

    // 3. CORE LOGIC
    init() {
        this.loadData();
        this.bindEvents();
        this.renderAll();
    },

    loadData() {
        this.transactions = JSON.parse(localStorage.getItem(LS_TX_KEY)) || [];
        this.creditCards = JSON.parse(localStorage.getItem(LS_CARD_KEY)) || [];
        this.cardPayments = JSON.parse(localStorage.getItem(LS_PAYMENT_KEY)) || [];
        this.savings = JSON.parse(localStorage.getItem(LS_SAVINGS_KEY)) || [];
    },

    saveData() {
        localStorage.setItem(LS_TX_KEY, JSON.stringify(this.transactions));
        localStorage.setItem(LS_CARD_KEY, JSON.stringify(this.creditCards));
        localStorage.setItem(LS_PAYMENT_KEY, JSON.stringify(this.cardPayments));
        localStorage.setItem(LS_SAVINGS_KEY, JSON.stringify(this.savings));
    },

    bindEvents() {
        this.dom.transactionForm?.addEventListener('submit', this.handleTransactionSubmit.bind(this));
        this.dom.savingsForm?.addEventListener('submit', this.handleSavingsSubmit?.bind(this) ?? (()=>{}));
        this.dom.cardForm?.addEventListener('submit', this.handleCardSubmit.bind(this));
        this.dom.paymentForm?.addEventListener('submit', this.handlePaymentSubmit.bind(this));
        
        this.dom.categorySelect?.addEventListener('change', this.toggleFormFields.bind(this));
        // disparar la actualización inicial de los campos dependientes
        this.dom.categorySelect?.dispatchEvent(new Event('change')); 

        this.dom.monthSelector?.addEventListener('change', this.handleMonthChange.bind(this));
        
        this.dom.exportBtn?.addEventListener('click', this.exportData.bind(this));
        this.dom.importFile?.addEventListener('change', this.importData.bind(this));
        
        // Inicializar el selector de mes con las opciones dinámicas
        this.populateMonthSelector();

        // Inicializar comportamiento de inputs de moneda (Enter => formatea)
        this.setupCurrencyInputs();
    },

    // Mostrar notificaciones tipo toast (success | error | info)
    showToast(message, type = 'success', duration = 3000) {
        const containerId = 'toast-container';
        let container = document.getElementById(containerId);
        if (!container) {
            container = document.createElement('div');
            container.id = containerId;
            document.body.appendChild(container);
        }
        const t = document.createElement('div');
        t.className = `toast ${type} show`;
        t.textContent = message;
        container.appendChild(t);
        setTimeout(() => {
            t.classList.remove('show');
            setTimeout(() => {
                if (container.contains(t)) container.removeChild(t);
            }, 260);
        }, duration);
    },

    // Utilidad: parsear cadenas de moneda como "1,234.56" o "1.234,56" y números simples
    parseCurrency(value) {
        if (typeof value === 'number') return value;
        if (!value) return NaN;
        // eliminar espacios y símbolos de moneda
        let v = String(value).trim();
        // reemplazar coma decimal por punto si detectamos formato europeo
        const commaCount = (v.match(/,/g) || []).length;
        const dotCount = (v.match(/\./g) || []).length;
        if (commaCount > 0 && dotCount === 0) {
            // probablemente "1234,56"
            v = v.replace(/\./g, '').replace(',', '.');
        } else if (dotCount > 0 && commaCount > 0 && v.indexOf(',') > v.indexOf('.')) {
            // "1.234,56" -> quitar puntos y convertir coma a punto
            v = v.replace(/\./g, '').replace(',', '.');
        } else {
            // quitar comas tachadas de miles "1,234.56"
            v = v.replace(/,/g, '');
        }
        // quitar cualquier caracter no numérico excepto el punto y el signo menos
        v = v.replace(/[^0-9.-]/g, '');
        return parseFloat(v);
    },

    // Formatea número a string contable (es-ES) con 2 decimales, sin símbolo de moneda
    formatCurrencyDisplay(number) {
        if (number == null || number === '' || isNaN(Number(number))) return '0,00';
        const n = Number(number);
        return n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    // Validación sencilla para montos
    isValidAmount(value) {
        const n = this.parseCurrency(value);
        return !isNaN(n) && n > 0;
    },

    // --- CARD MANAGEMENT ---
    handleCardSubmit(e) {
        e.preventDefault();
        const nameEl = document.getElementById('card-name');
        const cutDayEl = document.getElementById('cut-day');
        const paymentDayEl = document.getElementById('payment-day');
        const name = nameEl?.value.trim() || '';
        const cutDay = parseInt(cutDayEl?.value);
        const paymentDay = parseInt(paymentDayEl?.value);
        if (!name || isNaN(cutDay) || isNaN(paymentDay) || cutDay < 1 || cutDay > 31 || paymentDay < 1 || paymentDay > 31) {
            this.showToast('Completa los datos de la tarjeta correctamente.', 'error');
            return;
        }
        const newCard = { id: Date.now().toString(), name, cutDay, paymentDay };
        this.creditCards.push(newCard);
        this.saveData();
        this.renderCards();
        this.updateCardSelects();
        this.dom.cardForm?.reset();
        this.showToast('Tarjeta agregada correctamente.', 'success');
    },

    renderCards() {
        const cardList = document.getElementById('card-list');
        if (!cardList) return;
        cardList.innerHTML = '';
        this.creditCards.forEach(card => {
            const item = document.createElement('li');
            item.innerHTML = `
                <div>
                    <strong>${card.name}</strong>: Corte día ${card.cutDay}, Pago día ${card.paymentDay}.
                </div>
                <button class="btn-delete-card">Eliminar</button>
            `;
            item.querySelector('.btn-delete-card')?.addEventListener('click', () => this.deleteCard(card.id));
            cardList.appendChild(item);
        });
    },

    deleteCard(id) {
        const idStr = id.toString(); 
        this.creditCards = this.creditCards.filter(card => card.id !== idStr);
        this.transactions = this.transactions.filter(t => t.cardId !== idStr);
        this.cardPayments = this.cardPayments.filter(p => p.cardId !== idStr);
        this.saveData();
        this.renderAll();
        this.showToast('Tarjeta eliminada.', 'info');
    },

    updateCardSelects() {
        const transactionCardSelect = document.getElementById('used-card');
        const paymentCardSelect = this.dom.paidCardSelect;
        if (!transactionCardSelect || !paymentCardSelect) return;

        const optionsHtml = this.creditCards.map(card => 
            `<option value="${card.id}">${card.name}</option>`
        ).join('');

        const defaultOption = '<option value="">Selecciona una tarjeta</option>';
        
        transactionCardSelect.innerHTML = defaultOption + optionsHtml;
        paymentCardSelect.innerHTML = defaultOption + optionsHtml;
    },
    // --- END CARD MANAGEMENT ---
    
    // --- PAYMENT HANDLER ---
    handlePaymentSubmit(e) {
        e.preventDefault();
        
        const paidCardId = (document.getElementById('paid-card')?.value) || '';
        const paymentAmount = this.parseCurrency(document.getElementById('payment-amount')?.value);
        const paymentDate = (document.getElementById('payment-date')?.value) || new Date().toISOString().substring(0,10);

        if (!paidCardId || isNaN(paymentAmount) || paymentAmount <= 0) {
            this.showToast('Selecciona una tarjeta y un monto válido.', 'error');
            return;
        }

        const cardName = this.creditCards.find(c => c.id === paidCardId)?.name || 'Desconocida';
        
        const newPayment = {
            id: Date.now().toString(), 
            cardId: paidCardId,
            amount: paymentAmount,
            date: paymentDate
        };

        this.cardPayments.push(newPayment);
        
        // Registrar como una transacción de 'Pago de Deuda'
        this.transactions.push({
            id: (Date.now() + 1).toString(),
            type: 'gasto',
            description: `Pago de tarjeta (${cardName})`,
            amount: paymentAmount,
            category: 'deuda_pago',
            date: paymentDate,
            cardId: paidCardId,
            term: 0,
            monthlyAmount: 0
        });

        this.saveData();
        this.renderAll();
        this.dom.paymentForm?.reset(); 
        this.showToast('Pago registrado correctamente.', 'success');
    },
    // --- END PAYMENT HANDLER ---


    // --- TRANSACTION HANDLERS ---
    toggleFormFields() {
        const selectedCategory = this.dom.categorySelect?.value;
        if (!this.dom.cardSelectContainer || !this.dom.termInput || !this.dom.termLabel) return;
        
        const isCredit = selectedCategory === 'msi' || selectedCategory === 'credito_corte';
        this.dom.cardSelectContainer.style.display = isCredit ? 'block' : 'none';
        const isMSI = selectedCategory === 'msi';
        
        if (this.dom.termInput.parentElement) {
            this.dom.termInput.parentElement.style.display = isMSI ? 'block' : 'none';
        } else {
            this.dom.termInput.style.display = isMSI ? 'block' : 'none';
        }
        this.dom.termLabel.style.display = isMSI ? 'block' : 'none';
    },

    handleTransactionSubmit(e) {
        e.preventDefault();
        
        const category = (document.getElementById('category')?.value) || '';
        const amount = this.parseCurrency(document.getElementById('amount')?.value);
        const termValue = parseInt(document.getElementById('term')?.value) || 0; 
        const usedCardId = (document.getElementById('used-card')?.value) || '';
        const type = (document.getElementById('type')?.value) || 'gasto';
        const description = (document.getElementById('description')?.value) || '';
        const date = (document.getElementById('date')?.value) || new Date().toISOString().substring(0,10);

        if (!this.isValidAmount(document.getElementById('amount')?.value)) {
            this.showToast('Introduce un monto válido.', 'error');
            return;
        }
        if ((category === 'msi' || category === 'credito_corte') && !usedCardId) {
             this.showToast('Selecciona una tarjeta para transacciones a crédito.', 'error');
             return;
        }
        
        const monthlyAmount = category === 'msi' && termValue > 0 ? (amount / termValue) : 0;
        
        const newTransaction = {
            id: Date.now().toString(), 
            type: type,
            description: description,
            amount: amount,
            category: category,
            date: date,
            cardId: category === 'msi' || category === 'credito_corte' ? usedCardId : null,
            term: termValue, 
            monthlyAmount: monthlyAmount
        };

        this.transactions.push(newTransaction);
        this.saveData();
        this.renderAll();
        this.dom.transactionForm?.reset(); 

        // Mostrar frase motivacional si es gasto
        if (newTransaction.type === 'gasto' && this.dom.motivationMessage) {
            this.dom.motivationMessage.textContent = this.pickMotivationForId(newTransaction.id);
        }

        this.showToast('Transacción agregada correctamente.', 'success');
    },
    // --- END TRANSACTION HANDLERS ---
 
    // 6. RENDER REPORTS
    renderAll() {
        this.calculateBalance();
        this.calculateTotalDebt(); 
        this.renderDebts();
        this.populateMonthSelector();
        this.renderMonthlySummary(); 
        this.renderDetailedMonthlyReport();
        this.renderUpcomingPayments();
        this.renderConciliationPayments(); 
        this.renderCards();
        this.updateCardSelects();
        this.calculateNextCycle();
        this.renderPaymentHistory();
        this.renderCashBalance(); // <-- stub implementada abajo
        this.renderSavings(); // <-- stub implementada abajo
    },

    /**
     * Calcula la deuda restante de MSI basándose en la fecha actual y la fecha de compra.
     */
    calculateRemainingMSIDebt() {
        let totalMSI = 0;
        const today = new Date();
        today.setDate(1); // Fija al primer día para calcular meses completos

        this.transactions
            .filter(t => t.category === 'msi' && t.type === 'gasto' && t.term > 0)
            .forEach(t => {
                const purchaseDate = new Date(t.date);
                
                // La primera cuota se paga en el mes siguiente al de la compra.
                let firstPaymentDate = new Date(purchaseDate.getFullYear(), purchaseDate.getMonth() + 1, 1);
                
                // Contar los meses transcurridos desde el primer pago hasta el mes actual.
                let monthsPaid = (today.getFullYear() - firstPaymentDate.getFullYear()) * 12;
                monthsPaid += today.getMonth() - firstPaymentDate.getMonth();
                
                monthsPaid = Math.max(0, monthsPaid); 

                const remainingTerms = Math.max(0, t.term - monthsPaid);
                
                totalMSI += remainingTerms * (t.monthlyAmount || 0);
            });
            
        return totalMSI;
    },

    calculateTotalDebt() {
        const totalMSI = this.calculateRemainingMSIDebt(); 
        if (this.dom.totalDebtDisplay) {
            this.dom.totalDebtDisplay.textContent = `Deuda Total Pendiente (MSI): $${totalMSI.toFixed(2)}`;
            this.dom.totalDebtDisplay.style.color = totalMSI > 0 ? COLOR_DANGER : COLOR_SUCCESS;
        }
    },

    calculateBalance() {
        const totalBalance = this.transactions.reduce((sum, t) => {
            return sum + (t.type === 'ingreso' ? t.amount : -t.amount);
        }, 0);

        if (this.dom.balanceDisplay) {
            this.dom.balanceDisplay.textContent = `Saldo Actual: $${totalBalance.toFixed(2)}`;
            this.dom.balanceDisplay.style.color = totalBalance >= 0 ? COLOR_SUCCESS : COLOR_DANGER;
            this.dom.balanceDisplay.style.backgroundColor = totalBalance >= 0 ? '#e2f0d9' : '#f8d7da';
        }
    },

    renderDebts() {
        if (!this.dom.debtList) return;
        this.dom.debtList.innerHTML = '';
        const debts = this.transactions.filter(t => (t.category === 'msi' || t.category === 'credito_corte') && t.type === 'gasto'); 

        if (debts.length === 0) {
            this.dom.debtList.innerHTML = '<li>No hay compras a crédito registradas.</li>';
            return;
        }

        debts.forEach(d => {
            const item = document.createElement('li');
            const cardName = this.creditCards.find(c => c.id === d.cardId)?.name || 'Tarjeta Desconocida';
            
            const msiDetail = d.category === 'msi' 
                ? `| Plazo: ${d.term} meses | Cuota Mensual: <strong>$${this.formatCurrencyDisplay(d.monthlyAmount || 0)}</strong>` 
                : '';
                
            item.innerHTML = `
                <div>
                    <strong>${d.description}</strong> - Monto Total: $${this.formatCurrencyDisplay(d.amount || 0)} (${d.date})
                    ${msiDetail}
                    | Tarjeta: ${cardName}
                </div>
            `;
            this.dom.debtList.appendChild(item);
        });
    },

    renderPaymentHistory() {
        if (!this.dom.paymentHistoryTableBody) return;
        this.dom.paymentHistoryTableBody.innerHTML = '';
        
        if (this.cardPayments.length === 0) {
            const row = this.dom.paymentHistoryTableBody.insertRow();
            row.insertCell().textContent = "No hay pagos de tarjeta registrados.";
            row.cells[0].colSpan = 3;
            return;
        }

        const sortedPayments = [...this.cardPayments].sort((a, b) => new Date(b.date) - new Date(a.date));

        sortedPayments.forEach(p => {
            const cardName = this.creditCards.find(c => c.id === p.cardId)?.name || 'Tarjeta Eliminada';
            const row = this.dom.paymentHistoryTableBody.insertRow();
            
            row.insertCell().textContent = p.date;
            row.insertCell().textContent = cardName;
            const amountCell = row.insertCell();
            amountCell.textContent = `$${this.formatCurrencyDisplay(p.amount || 0)}`;
            amountCell.style.fontWeight = 'bold';
            amountCell.style.color = COLOR_SUCCESS;
        });
    },

    calculateNextCycle() {
        if (!this.dom.nextCycleReport) return;
        const today = new Date();
        today.setHours(0, 0, 0, 0); 
        let nextPaymentCycle = null;
        let nextPaymentDateDiff = Infinity;

        let reportHtml = '';

        this.creditCards.forEach(card => {
            const cutDay = card.cutDay;
            const paymentDay = card.paymentDay;
            
            let nextCut = new Date(today.getFullYear(), today.getMonth(), cutDay);
            nextCut = setDayOfMonth(nextCut, cutDay); 
            if (nextCut <= today) {
                nextCut.setMonth(nextCut.getMonth() + 1);
                nextCut = setDayOfMonth(nextCut, cutDay);
            }
            
            let nextPayment = new Date(nextCut.getFullYear(), nextCut.getMonth(), paymentDay);
            nextPayment = setDayOfMonth(nextPayment, paymentDay);
            
            // Si el día de pago cae en el mismo mes que el corte y es anterior a hoy, se salta al siguiente mes
            if (nextPayment <= today && nextPayment.getMonth() === today.getMonth()) {
                 nextPayment.setMonth(nextPayment.getMonth() + 1);
                 nextPayment = setDayOfMonth(nextPayment, paymentDay);
            }

            const diff = nextPayment.getTime() - today.getTime();
            
            reportHtml += `
                <div class="card-cycle-detail" data-card-id="${card.id}">
                    <p><strong>${card.name}</strong>:</p>
                    <ul>
                        <li>📅 Próximo Corte: ${nextCut.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}</li>
                        <li>💵 Próximo Pago: ${nextPayment.toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}</li>
                    </ul>
                </div>
            `;
            
            if (diff >= 0 && diff < nextPaymentDateDiff) {
                nextPaymentDateDiff = diff;
                nextPaymentCycle = {
                    cardName: card.name,
                    nextCutDate: nextCut,
                    nextPaymentDate: nextPayment,
                    cardId: card.id
                };
            }
        });

        if (this.creditCards.length === 0) {
             this.dom.nextCycleReport.innerHTML = `<p>No hay tarjetas registradas para calcular el ciclo.</p>`;
             return;
        }

        let summaryHtml = ``;
        if (nextPaymentCycle) {
            const daysUntilPayment = Math.ceil(nextPaymentDateDiff / (1000 * 60 * 60 * 24));
            
            summaryHtml = `
                <p><strong>ATENCIÓN: EL PRÓXIMO PAGO ES DE:</strong></p>
                <div class="highlight-card">
                    <p>💳 <strong>${nextPaymentCycle.cardName.toUpperCase()}</strong></p>
                    <p>📅 Fecha Límite de Pago: <strong>${nextPaymentCycle.nextPaymentDate.toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}</strong></p>
                    <p>${daysUntilPayment <= 7 ? `<span style="color:${COLOR_DANGER};">¡Faltan <strong>${daysUntilPayment}</strong> días!</span>` : `Faltan <strong>${daysUntilPayment}</strong> días.`}</p>
                </div>
                <hr>
            `;
        } else {
             summaryHtml = `<p>No se encontraron ciclos de pago futuros válidos.</p><hr>`;
        }
        
        this.dom.nextCycleReport.innerHTML = summaryHtml + reportHtml;
    },
    
    // --- CONCILIACIÓN DE PAGOS ---
    renderConciliationPayments() {
        if (!this.dom.concilPaymentsTableBody) return;
        this.dom.concilPaymentsTableBody.innerHTML = '';
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const paymentsToConciliate = {};

        this.creditCards.forEach(card => {
            // Calcular el próximo corte (el fin del ciclo que se va a pagar)
            let nextCut = new Date(today.getFullYear(), today.getMonth(), card.cutDay);
            nextCut = setDayOfMonth(nextCut, card.cutDay);
            if (nextCut <= today) {
                nextCut.setMonth(nextCut.getMonth() + 1);
                nextCut = setDayOfMonth(nextCut, card.cutDay);
            }
            // Calcular el inicio del ciclo (el día después del corte anterior)
            let cycleStart = new Date(nextCut);
            cycleStart.setMonth(cycleStart.getMonth() - 1);
            cycleStart.setDate(cycleStart.getDate() + 1);
            
            const cycleStartStr = cycleStart.toISOString().substring(0, 10);
            const nextCutStr = nextCut.toISOString().substring(0, 10);

            paymentsToConciliate[card.id] = { 
                name: card.name, 
                total: 0,
                cycleStart: cycleStartStr,
                cycleEnd: nextCutStr
            };
        });

        let grandTotalConciliation = 0;

        this.transactions.forEach(t => {
            if (!t.cardId || !paymentsToConciliate[t.cardId] || t.type !== 'gasto' || t.category === 'deuda_pago') return;

            const cardConciliation = paymentsToConciliate[t.cardId];

            if (t.category === 'msi' && t.term > 0) {
                // Para MSI, el gasto impacta el ciclo de pago del MES SIGUIENTE
                const purchaseDate = new Date(t.date);
                let firstPaymentDate = new Date(purchaseDate.getFullYear(), purchaseDate.getMonth() + 1, 1);

                for (let i = 0; i < t.term; i++) {
                    const currentPaymentMonth = new Date(firstPaymentDate.getFullYear(), firstPaymentDate.getMonth() + i, 1);
                    if (currentPaymentMonth >= new Date(cardConciliation.cycleStart) && currentPaymentMonth <= new Date(cardConciliation.cycleEnd)) {
                        cardConciliation.total += (t.monthlyAmount || 0);
                        break;
                    }
                }
            } else if (t.category === 'credito_corte') {
                if (t.date >= cardConciliation.cycleStart && t.date <= cardConciliation.cycleEnd) {
                    cardConciliation.total += (t.amount || 0);
                }
            }
        });

        for (const cardId in paymentsToConciliate) {
            const data = paymentsToConciliate[cardId];
            if (data.total > 0) {
                const row = this.dom.concilPaymentsTableBody.insertRow();
                row.insertCell().textContent = data.name;
                const totalCell = row.insertCell();
                totalCell.textContent = `$${this.formatCurrencyDisplay(data.total)}`;
                totalCell.style.fontWeight = 'bold';
                totalCell.style.color = COLOR_DANGER;
                grandTotalConciliation += data.total;
            }
        }

        if (this.dom.concilPaymentsTableBody.rows.length === 0) {
            const row = this.dom.concilPaymentsTableBody.insertRow();
            row.insertCell().textContent = "No hay pagos de tarjeta pendientes de conciliar para el próximo ciclo.";
            row.cells[0].colSpan = 2;
        } else {
            // Mostrar el total general al final
            const totalRow = this.dom.concilPaymentsTableBody.insertRow();
            totalRow.className = 'conciliation-grand-total';
            const labelCell = totalRow.insertCell();
            labelCell.textContent = 'TOTAL ESTIMADO A PAGAR EL SIGUIENTE MES:';
            labelCell.style.textAlign = 'right';
            labelCell.style.fontWeight = 'bold';
            labelCell.style.borderTop = '2px solid #333';

            const totalCell = totalRow.insertCell();
            totalCell.textContent = `$${this.formatCurrencyDisplay(grandTotalConciliation)}`;
            totalCell.style.fontWeight = 'bold';
            totalCell.style.color = COLOR_DANGER;
            totalCell.style.borderTop = '2px solid #333';
        }
    },
    // --- FIN conciliation ---

    // --- RESUMEN MENSUAL ---
    populateMonthSelector() {
        if (!this.dom.monthSelector) return;
        
        const availableMonths = new Set();
        this.transactions.forEach(t => {
            const monthYear = (t.date || '').substring(0, 7); // YYYY-MM
            if (monthYear) availableMonths.add(monthYear);
        });

        // Convertir Set a Array y ordenar de más reciente a más antiguo
        const sortedMonths = Array.from(availableMonths).sort().reverse();
        
        let optionsHtml = '<option value="">-- Todos los Meses --</option>';
        
        sortedMonths.forEach(monthYear => {
            const [year, month] = monthYear.split('-');
            const date = new Date(year, month - 1, 1);
            const formattedMonth = date.toLocaleDateString('es-ES', { year: 'numeric', month: 'long' });
            optionsHtml += `<option value="${monthYear}">${formattedMonth}</option>`;
        });
        
        this.dom.monthSelector.innerHTML = optionsHtml;
    },

    renderMonthlySummary() {
        if (!this.dom.monthlySummaryTableBody) return;
        this.dom.monthlySummaryTableBody.innerHTML = '';
        
        const selectedMonthYear = this.dom.monthSelector?.value || '';
        
        let transactionsToProcess = this.transactions;
        if (selectedMonthYear) {
            transactionsToProcess = this.transactions.filter(t => (t.date || '').startsWith(selectedMonthYear));
        }

        const summaryData = transactionsToProcess.reduce((acc, t) => {
            let amountToUse = t.amount;
            if (t.category === 'msi' && t.term > 0 && t.type === 'gasto') {
                 amountToUse = t.monthlyAmount || 0;
            }
            if (t.category === 'deuda_pago') return acc; // Excluir pagos de deuda del balance mensual

            const monthYear = (t.date || '').substring(0, 7); // YYYY-MM
            if (!acc[monthYear]) {
                acc[monthYear] = { gastoTotal: 0, ingresoTotal: 0, balance: 0 };
            }

            if (t.type === 'ingreso') {
                acc[monthYear].ingresoTotal += amountToUse;
            } else {
                acc[monthYear].gastoTotal += amountToUse;
            }
            acc[monthYear].balance = acc[monthYear].ingresoTotal - acc[monthYear].gastoTotal;

            return acc;
        }, {});
        
        const sortedMonths = Object.keys(summaryData).sort().reverse(); 
        let hasData = false;

        sortedMonths.forEach(monthYear => {
            const data = summaryData[monthYear];
            hasData = true;
            const [year, month] = monthYear.split('-');
            const date = new Date(year, month - 1, 1);
            const formattedMonth = date.toLocaleDateString('es-ES', { year: 'numeric', month: 'long' });
            
            const row = this.dom.monthlySummaryTableBody.insertRow();
            
            row.insertCell().textContent = formattedMonth;
            
            const gastoCell = row.insertCell();
            gastoCell.textContent = `$${this.formatCurrencyDisplay(data.gastoTotal)}`;
            gastoCell.style.color = COLOR_DANGER;
            
            const ingresoCell = row.insertCell();
            ingresoCell.textContent = `$${this.formatCurrencyDisplay(data.ingresoTotal)}`;
            ingresoCell.style.color = COLOR_SUCCESS;
            
            const balanceCell = row.insertCell();
            balanceCell.textContent = `$${this.formatCurrencyDisplay(data.balance)}`;
            balanceCell.style.fontWeight = 'bold';
            balanceCell.style.color = data.balance >= 0 ? COLOR_SUCCESS : COLOR_DANGER;
        });

        if (!hasData) {
            const row = this.dom.monthlySummaryTableBody.insertRow();
            row.insertCell().textContent = "No hay transacciones para mostrar en este período.";
            row.cells[0].colSpan = 4;
        }
    },
    // --- FIN DE renderMonthlySummary ---

    renderDetailedMonthlyReport() {
        if (!this.dom.detailedReportTableBody) return;
        this.dom.detailedReportTableBody.innerHTML = '';
        const selectedMonthYear = this.dom.monthSelector?.value || '';
        
        let filteredTransactions = this.transactions;
        if (selectedMonthYear) {
            filteredTransactions = this.transactions.filter(t => (t.date || '').startsWith(selectedMonthYear));
        }

        const grouped = filteredTransactions.reduce((acc, t) => {
            if (!acc[t.category]) {
                acc[t.category] = { total: 0, items: [] };
            }
            
            const amountToUse = t.category === 'msi' && t.monthlyAmount > 0 ? t.monthlyAmount : (t.amount || 0);
            acc[t.category].total += t.type === 'ingreso' ? amountToUse : -amountToUse;
            acc[t.category].items.push(t);
            return acc;
        }, {});

        let grandTotal = 0;

        for (const category in grouped) {
            const data = grouped[category];
            grandTotal += data.total;

            const headerRow = this.dom.detailedReportTableBody.insertRow();
            headerRow.className = 'category-header';
            const headerCell = headerRow.insertCell(0);
            headerCell.colSpan = 5;
            headerCell.innerHTML = `<strong>${category.toUpperCase().replace('_', ' ')}</strong> | Subtotal: $${data.total.toFixed(2)}`;
            headerCell.style.backgroundColor = '#f0f0f0';
            headerCell.style.fontWeight = 'bold';
            headerCell.style.borderTop = '2px solid #333';

            data.items.sort((a, b) => new Date(a.date) - new Date(b.date)).forEach(t => {
                const row = this.dom.detailedReportTableBody.insertRow();
                const cardName = this.creditCards.find(c => c.id === t.cardId)?.name || 'N/A';
                
                row.insertCell().textContent = t.date;
                row.insertCell().textContent = t.type === 'ingreso' ? '➕ Ingreso' : '➖ Gasto';
                
                const descCell = row.insertCell();
                const motivation = t.type === 'gasto' ? `<div class="motivation">${this.pickMotivationForId(t.id)}</div>` : '';
                descCell.innerHTML = `${t.description || ''} ${motivation}`;
                 
                const displayAmount = t.category === 'msi' && t.monthlyAmount > 0 ? t.monthlyAmount : (t.amount || 0);
                row.insertCell().textContent = `$${this.formatCurrencyDisplay(displayAmount)}`;
                row.insertCell().textContent = cardName;
                row.classList.add((t.type || 'gasto') + '-row');
            });
        }
        
        const totalRow = this.dom.detailedReportTableBody.insertRow();
        totalRow.className = 'grand-total-footer';
        const totalLabelCell = totalRow.insertCell(0);
        totalLabelCell.colSpan = 3;
        totalLabelCell.textContent = 'BALANCE TOTAL DEL REPORTE:';
        totalLabelCell.style.textAlign = 'right';
        totalLabelCell.style.fontWeight = 'bold';
        totalLabelCell.style.borderTop = '3px solid #000';

        const totalValueCell = totalRow.insertCell(1);
        totalValueCell.colSpan = 2;
        totalValueCell.textContent = `$${grandTotal.toFixed(2)}`;
        totalValueCell.style.fontWeight = 'bold';
        totalValueCell.style.color = grandTotal >= 0 ? COLOR_SUCCESS : COLOR_DANGER;
    },

    renderUpcomingPayments() {
        if (!this.dom.upcomingPaymentsTableBody) return;
        this.dom.upcomingPaymentsTableBody.innerHTML = '';
        const msiTransactions = this.transactions.filter(t => t.category === 'msi' && t.term > 0 && t.type === 'gasto');
        const paymentProjection = {};
        const today = new Date();
        const numMonths = 12; // Proyección a 12 meses
        
        // Inicializar la proyección para los próximos 12 meses
        for (let i = 0; i < numMonths; i++) {
            const date = new Date(today.getFullYear(), today.getMonth() + i, 1);
            const monthYearKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            paymentProjection[monthYearKey] = 0;
        }

        msiTransactions.forEach(t => {
            const term = t.term;
            const monthlyAmount = t.monthlyAmount;
            const purchaseDate = new Date(t.date);
            
            // La primera cuota se paga en el mes siguiente a la compra.
            let firstPaymentDate = new Date(purchaseDate.getFullYear(), purchaseDate.getMonth() + 1, 1);
            
            for (let i = 0; i < term; i++) {
                const currentPaymentDate = new Date(firstPaymentDate.getFullYear(), firstPaymentDate.getMonth() + i, 1);
                const monthYearKey = `${currentPaymentDate.getFullYear()}-${String(currentPaymentDate.getMonth() + 1).padStart(2, '0')}`;
                
                if (paymentProjection.hasOwnProperty(monthYearKey)) {
                    paymentProjection[monthYearKey] += monthlyAmount;
                }
            }
        });

        const sortedMonths = Object.keys(paymentProjection).sort();
        let hasPayments = false;
        
        sortedMonths.forEach(monthYear => {
            const totalDue = paymentProjection[monthYear];
            if (totalDue > 0) {
                hasPayments = true;
                const row = this.dom.upcomingPaymentsTableBody.insertRow();
                
                const [year, month] = monthYear.split('-');
                const date = new Date(year, month - 1, 1);
                const formattedMonth = date.toLocaleDateString('es-ES', { year: 'numeric', month: 'long' });

                row.insertCell().textContent = formattedMonth;
                const amountCell = row.insertCell();
                amountCell.textContent = `$${this.formatCurrencyDisplay(totalDue)}`;
                amountCell.style.fontWeight = 'bold';
                amountCell.style.color = COLOR_DANGER;
            }
        });

        if (!hasPayments) {
            const row = this.dom.upcomingPaymentsTableBody.insertRow();
            row.insertCell().textContent = "No hay pagos MSI proyectados en los próximos 12 meses.";
            row.cells[0].colSpan = 2;
        }
    },
    
    // --- DATA UTILITIES (sin cambios) ---
    exportData() {
        const data = { 
            transactions: this.transactions, 
            creditCards: this.creditCards,
            cardPayments: this.cardPayments,
            savings: this.savings
        };
        const jsonString = JSON.stringify(data, null, 2);
        const blob = new Blob([jsonString], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `finanzas_backup_${new Date().toISOString().substring(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    },

    importData(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const importedData = JSON.parse(e.target.result);
                
                if (importedData.transactions && importedData.creditCards) {
                    if (confirm("¿Estás seguro de que quieres importar estos datos? Reemplazará TODOS tus datos actuales.")) {
                        this.transactions = importedData.transactions;
                        this.creditCards = importedData.creditCards;
                        this.cardPayments = importedData.cardPayments || [];
                        this.savings = importedData.savings || [];
                        this.saveData();
                        this.renderAll();
                        this.showToast("Datos importados exitosamente.", 'success');
                    }
                } else {
                    this.showToast("Error: El archivo JSON no tiene la estructura de datos esperada (transacciones y tarjetas).", 'error');
                }
            } catch (error) {
                this.showToast("Error al procesar el archivo: " + error.message, 'error');
            }
            event.target.value = '';
        };
        reader.readAsText(file);
    },

    // ---------- FUNCIONES AGREGADAS / STUBS MÍNIMAS ----------
    // Elegir una frase motivacional (puedes mejorar o reemplazar por un array más grande)
    pickMotivationForId(id) {
        // Simple función determinística para variar mensajes por id
        const options = [
            "¡Buen trabajo! Cada centavo cuenta.",
            "Sigue así: pequeñas metas, grandes resultados.",
            "Ahorra hoy, disfruta mañana.",
            "Una compra menos, una meta más cerca."
        ];
        const idx = (parseInt(String(id).slice(-2).replace(/\D/g,'')) || 0) % options.length;
        // también actualizamos la caja de motivación para ahorro (si existe)
        if (this.dom.savingsMotivation) {
            this.dom.savingsMotivation.textContent = options[idx];
        }
        return options[idx];
    },

    // Utilidad: formatear número/string a formato contable ES (ej: "1.234,56")
    formatCurrencyDisplay(value) {
        if (value === null || value === undefined || value === '') return '';
        const n = this.parseCurrency(value);
        if (isNaN(n)) return '';
        return n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    },

    // Formateo en tiempo real para inputs con class="currency".
    // - formatea después de 700ms sin teclear (debounce) para no romper el caret.
    // - formatea también en blur, Enter y paste.
    setupCurrencyInputs() {
        document.querySelectorAll('input.currency').forEach(input => {
            input.addEventListener('keydown', (ev) => {
                if (ev.key === 'Enter') {
                    ev.preventDefault();
                    const v = this.parseCurrency(input.value);
                    if (!isNaN(v)) {
                        input.value = this.formatCurrencyDisplay(v);
                    }
                    // intentar enviar el formulario si existe
                    const form = input.form;
                    if (form) form.requestSubmit?.();
                }
            });
            input.addEventListener('blur', () => {
                const v = this.parseCurrency(input.value);
                if (!isNaN(v)) {
                    input.value = this.formatCurrencyDisplay(v);
                }
            });
        });
    },

    // Simple handler cuando cambia el selector de mes
    handleMonthChange() {
        this.renderMonthlySummary();
        this.renderDetailedMonthlyReport();
    },

    // Pequeños stubs para funciones referenciadas pero no definidas en tu original
    renderCashBalance() {
        // Si tienes un lugar para mostrar caja/efectivo, actualízalo aquí. Por ahora no hace nada.
        const el = document.getElementById('cash-balance');
        if (el) {
            const cash = this.transactions.reduce((s, t) => s + (t.type === 'ingreso' ? t.amount : -t.amount), 0);
            el.textContent = `$${cash.toFixed(2)}`;
        }
    },

    renderSavings() {
        if (!this.dom.savingsTotal) return;
        const total = (this.savings || []).reduce((s, x) => s + (x.amount || 0), 0);
        this.dom.savingsTotal.textContent = `$${total.toFixed(2)}`;
        if (this.dom.savingsList) {
            this.dom.savingsList.innerHTML = '';
            (this.savings || []).forEach(s => {
                const li = document.createElement('li');
                li.textContent = `${s.name || 'Ahorro'}: $${(s.amount||0).toFixed(2)} (${s.date || ''})`;
                this.dom.savingsList.appendChild(li);
            });
        }
    },

    // Manejar envío de formulario de ahorros (stub simple)
    handleSavingsSubmit(e) {
        if (e) e.preventDefault();
        const name = (document.getElementById('savings-name')?.value) || 'Ahorro';
        const amount = this.parseCurrency(document.getElementById('savings-amount')?.value) || 0;
        const date = document.getElementById('savings-date')?.value || new Date().toISOString().substring(0,10);
        if (amount <= 0) {
            this.showToast('Introduce un monto válido para el ahorro.', 'error');
            return;
        }
        this.savings.push({ id: Date.now().toString(), name, amount, date});
        this.saveData();
        this.renderSavings();
        this.dom.savingsForm?.reset();
        this.showToast('Ahorro agregado.', 'success');
    }
    // ----------------------------------------------------------
 };

// Inicializar
FinanceApp.init();
// Exponer para depuración
window.FinanceApp = FinanceApp;

/**
 * Tests para FinanceApp.saveData()
 * - Ubicación: mismo directorio que app.js
 * - Requiere: jest (entorno jsdom por defecto)
 */

beforeEach(() => {
  // Reiniciar módulos y limpiar localStorage antes de cada test
  jest.resetModules();
  localStorage.clear();
});

describe('FinanceApp.saveData', () => {
  let app;

  beforeEach(() => {
    // Cargar el módulo fresco (ejecuta app.js y define FinanceApp en window/global)
    require('./app.js');
    app = global.FinanceApp || (typeof window !== 'undefined' && window.FinanceApp);
    if (!app) throw new Error('FinanceApp no se inicializó correctamente');
  });

  test('guarda transactions en la clave correcta (finances_transactions)', () => {
    app.transactions = [
      { id: 'tx1', type: 'ingreso', description: 'Pago', amount: 1234.56, date: '2025-01-10' }
    ];
    // asegurar tipos antes de guardar
    expect(typeof app.transactions[0].amount).toBe('number');

    app.saveData();

    const raw = localStorage.getItem('finances_transactions');
    expect(raw).not.toBeNull();

    const parsed = JSON.parse(raw);
    expect(parsed).toEqual(app.transactions);
    // verificar que el monto sigue siendo number tras parsear
    expect(typeof parsed[0].amount).toBe('number');
    expect(parsed[0].amount).toBeCloseTo(1234.56, 2);
  });

  test('guarda todas las colecciones (transactions, creditCards, cardPayments, savings)', () => {
    app.transactions = [{ id: 't1', amount: 1000 }];
    app.creditCards = [{ id: 'c1', name: 'Visa', cutDay: 10, paymentDay: 5 }];
    app.cardPayments = [{ id: 'p1', cardId: 'c1', amount: 200, date: '2025-02-01' }];
    app.savings = [{ id: 's1', name: 'Fondo', amount: 500, date: '2025-03-01' }];

    app.saveData();

    expect(JSON.parse(localStorage.getItem('finances_transactions'))).toEqual(app.transactions);
    expect(JSON.parse(localStorage.getItem('finances_cards'))).toEqual(app.creditCards);
    expect(JSON.parse(localStorage.getItem('finances_card_payments'))).toEqual(app.cardPayments);
    expect(JSON.parse(localStorage.getItem('finances_savings'))).toEqual(app.savings);
  });

  test('sobrescribe datos anteriores en localStorage', () => {
    // poner un valor previo
    localStorage.setItem('finances_transactions', JSON.stringify([{ id: 'old', amount: 1 }]));

    app.transactions = [{ id: 'new', amount: 9999.99 }];
    app.saveData();

    const parsed = JSON.parse(localStorage.getItem('finances_transactions'));
    expect(parsed).toEqual(app.transactions);
    expect(parsed[0].id).toBe('new');
    expect(parsed[0].amount).toBeCloseTo(9999.99, 2);
  });

  test('mantiene montos como números (formato contable -> tipo number tras parsear)', () => {
    app.transactions = [
      { id: 'f1', amount: 1234567.89 } // número grande con decimales
    ];

    app.saveData();

    const parsed = JSON.parse(localStorage.getItem('finances_transactions'));
    expect(parsed).toHaveLength(1);
    expect(typeof parsed[0].amount).toBe('number');
    expect(parsed[0].amount).toBeCloseTo(1234567.89, 2);
  });
});
