import {
  CATEGORIES,
  CATEGORY_MAP,
  QUICK_TEMPLATES,
  createSampleItems,
} from './constants.js';
import {
  exportDataJson,
  loadAppData,
  parseImportJson,
  saveAppData,
} from './storage.js';
import {
  hapticImpact,
  hapticNotification,
  hapticSelection,
  initTelegram,
  setBackButtonVisible,
  showNativeConfirm,
} from './telegram.js';
import {
  computeSummary,
  escapeHtml,
  filterItems,
  formatMonthLabel,
  formatRub,
  generateId,
  getItemStatus,
  getMonthKey,
  shiftMonthKey,
  sortItems,
} from './utils.js';

const THEME_STORAGE_KEY = 'tg_pay_tracker_theme';

const state = {
  items: [],
  monthKey: getMonthKey(new Date()),
  filter: 'all',
  categoryBreakdownOpen: false,
  editingId: null,
  formType: 'recurring',
  formCategory: 'housing',
  storageSource: 'local',
  isTelegram: false,
  theme: 'light',
  updatedAt: new Date().toISOString(),
};

let toastTimer = null;

const el = {
  appTitle: document.getElementById('app-title'),
  storageBadge: document.getElementById('storage-badge'),
  themeToggleBtn: document.getElementById('theme-toggle-btn'),
  settingsBtn: document.getElementById('settings-btn'),

  prevMonthBtn: document.getElementById('prev-month-btn'),
  nextMonthBtn: document.getElementById('next-month-btn'),
  currentMonthLabel: document.getElementById('current-month-label'),
  todayMonthBtn: document.getElementById('today-month-btn'),

  summaryRemaining: document.getElementById('summary-remaining'),
  overdueBadge: document.getElementById('overdue-badge'),
  summaryRecurring: document.getElementById('summary-recurring'),
  summaryOneTime: document.getElementById('summary-onetime'),
  summaryProgressText: document.getElementById('summary-progress-text'),
  summaryProgressPercent: document.getElementById('summary-progress-percent'),
  summaryProgressBar: document.getElementById('summary-progress-bar'),

  toggleCategoriesBtn: document.getElementById('toggle-categories-btn'),
  categoriesBreakdown: document.getElementById('categories-breakdown'),

  filterChips: Array.from(document.querySelectorAll('.filter-chip')),
  paymentsList: document.getElementById('payments-list'),
  emptyState: document.getElementById('empty-state'),
  emptyStateTitle: document.getElementById('empty-state-title'),
  emptyStateDesc: document.getElementById('empty-state-desc'),
  emptyAddBtn: document.getElementById('empty-add-btn'),
  emptySampleBtn: document.getElementById('empty-sample-btn'),
  addPaymentBtn: document.getElementById('add-payment-btn'),

  paymentSheet: document.getElementById('payment-sheet'),
  paymentSheetTitle: document.getElementById('payment-sheet-title'),
  closePaymentSheet: document.getElementById('close-payment-sheet'),
  quickTemplatesSection: document.getElementById('quick-templates-section'),
  quickTemplatesList: document.getElementById('quick-templates-list'),
  paymentForm: document.getElementById('payment-form'),
  typeRecurringBtn: document.getElementById('type-recurring-btn'),
  typeOneTimeBtn: document.getElementById('type-onetime-btn'),
  inputTitle: document.getElementById('input-title'),
  inputAmount: document.getElementById('input-amount'),
  fieldDueDay: document.getElementById('field-due-day'),
  inputDueDay: document.getElementById('input-due-day'),
  fieldDueDate: document.getElementById('field-due-date'),
  inputDueDate: document.getElementById('input-due-date'),
  fieldPartialPaid: document.getElementById('field-partial-paid'),
  inputPaidAmount: document.getElementById('input-paid-amount'),
  categoryPicker: document.getElementById('category-picker'),
  inputNote: document.getElementById('input-note'),
  formError: document.getElementById('form-error'),
  deletePaymentBtn: document.getElementById('delete-payment-btn'),

  settingsSheet: document.getElementById('settings-sheet'),
  closeSettingsSheet: document.getElementById('close-settings-sheet'),
  settingsStorageDesc: document.getElementById('settings-storage-desc'),
  loadSampleBtn: document.getElementById('load-sample-btn'),
  exportDownloadBtn: document.getElementById('export-download-btn'),
  exportCopyBtn: document.getElementById('export-copy-btn'),
  importFileInput: document.getElementById('import-file-input'),
  importJsonText: document.getElementById('import-json-text'),
  importPasteBtn: document.getElementById('import-paste-btn'),
  clearAllBtn: document.getElementById('clear-all-btn'),

  confirmDialog: document.getElementById('confirm-dialog'),
  confirmMessage: document.getElementById('confirm-message'),
  confirmCancelBtn: document.getElementById('confirm-cancel-btn'),
  confirmOkBtn: document.getElementById('confirm-ok-btn'),

  toast: document.getElementById('toast'),
};

function showToast(message) {
  el.toast.textContent = message;
  el.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.add('hidden');
  }, 2400);
}

function applyTheme(theme) {
  state.theme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', state.theme);
  el.themeToggleBtn.textContent = state.theme === 'dark' ? '☀️' : '🌙';
}

function askConfirm(message) {
  const nativePromise = showNativeConfirm(message);
  if (nativePromise) {
    return nativePromise;
  }

  return new Promise((resolve) => {
    el.confirmMessage.textContent = message;
    el.confirmDialog.classList.remove('hidden');

    const cleanup = (result) => {
      el.confirmDialog.classList.add('hidden');
      el.confirmCancelBtn.removeEventListener('click', onCancel);
      el.confirmOkBtn.removeEventListener('click', onOk);
      el.confirmDialog.removeEventListener('click', onBackdrop);
      resolve(result);
    };

    const onCancel = () => cleanup(false);
    const onOk = () => cleanup(true);
    const onBackdrop = (event) => {
      if (event.target === el.confirmDialog) cleanup(false);
    };

    el.confirmCancelBtn.addEventListener('click', onCancel);
    el.confirmOkBtn.addEventListener('click', onOk);
    el.confirmDialog.addEventListener('click', onBackdrop);
  });
}

async function persistItems() {
  const result = await saveAppData({ items: state.items });
  state.storageSource = result.source;
  state.updatedAt = new Date().toISOString();
  renderStorageBadge();
}

function parseMoneyInput(value) {
  const normalized = String(value || '')
    .replace(/\s+/g, '')
    .replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : NaN;
}

function syncBackButton() {
  const anySheetOpen =
    !el.paymentSheet.classList.contains('hidden') ||
    !el.settingsSheet.classList.contains('hidden');
  setBackButtonVisible(anySheetOpen);
}

function closeAllSheets() {
  el.paymentSheet.classList.add('hidden');
  el.settingsSheet.classList.add('hidden');
  syncBackButton();
}

function renderStorageBadge() {
  if (state.storageSource === 'cloud') {
    el.storageBadge.textContent = 'Telegram Cloud';
    el.storageBadge.classList.add('is-cloud');
    el.settingsStorageDesc.textContent =
      'Данные синхронизируются через Telegram CloudStorage и дублируются локально.';
  } else {
    el.storageBadge.textContent = 'Локально';
    el.storageBadge.classList.remove('is-cloud');
    el.settingsStorageDesc.textContent =
      'Данные сохраняются локально в браузере (localStorage). В Telegram автоматически включится CloudStorage.';
  }
}

function renderQuickTemplates() {
  el.quickTemplatesList.innerHTML = QUICK_TEMPLATES.map(
    (tpl, idx) =>
      `<button class="template-chip" type="button" data-template-idx="${idx}">${escapeHtml(
        tpl.title
      )}</button>`
  ).join('');
}

function renderCategoryPicker() {
  el.categoryPicker.innerHTML = CATEGORIES.map((cat) => {
    const selected = cat.id === state.formCategory ? 'is-selected' : '';
    return `<button class="category-option ${selected}" type="button" data-category="${cat.id}">
      <span>${cat.emoji}</span>
      <span>${escapeHtml(cat.label)}</span>
    </button>`;
  }).join('');
}

function updateFormTypeUI() {
  const isRecurring = state.formType === 'recurring';
  el.typeRecurringBtn.classList.toggle('is-active', isRecurring);
  el.typeOneTimeBtn.classList.toggle('is-active', !isRecurring);
  el.fieldDueDay.classList.toggle('hidden', !isRecurring);
  el.fieldDueDate.classList.toggle('hidden', isRecurring);
  el.fieldPartialPaid.classList.toggle('hidden', isRecurring);
}

function openPaymentSheet(item = null) {
  el.formError.classList.add('hidden');
  el.formError.textContent = '';

  if (item) {
    state.editingId = item.id;
    state.formType = item.type;
    state.formCategory = CATEGORY_MAP[item.category] ? item.category : 'other';
    el.paymentSheetTitle.textContent = 'Редактировать платёж';
    el.quickTemplatesSection.classList.add('hidden');
    el.deletePaymentBtn.classList.remove('hidden');

    el.inputTitle.value = item.title;
    el.inputAmount.value = String(item.amount);
    el.inputDueDay.value = item.dueDay ? String(item.dueDay) : '';
    el.inputDueDate.value = item.dueDate || '';
    el.inputPaidAmount.value = item.paidAmount ? String(item.paidAmount) : '';
    el.inputNote.value = item.note || '';
  } else {
    state.editingId = null;
    state.formType = 'recurring';
    state.formCategory = 'housing';
    el.paymentSheetTitle.textContent = 'Новый платёж';
    el.quickTemplatesSection.classList.remove('hidden');
    el.deletePaymentBtn.classList.add('hidden');

    el.inputTitle.value = '';
    el.inputAmount.value = '';
    el.inputDueDay.value = '';
    el.inputDueDate.value = '';
    el.inputPaidAmount.value = '';
    el.inputNote.value = '';
  }

  updateFormTypeUI();
  renderCategoryPicker();
  el.paymentSheet.classList.remove('hidden');
  syncBackButton();
  hapticImpact('light');
}

function openSettingsSheet() {
  el.importJsonText.value = '';
  el.importFileInput.value = '';
  el.settingsSheet.classList.remove('hidden');
  syncBackButton();
  hapticImpact('light');
}

function renderSummary(summary) {
  el.summaryRemaining.textContent = formatRub(summary.totalRemaining);
  el.summaryRecurring.textContent = formatRub(summary.recurringRemaining);
  el.summaryOneTime.textContent = formatRub(summary.oneTimeRemaining);

  if (summary.overdueCount > 0) {
    el.overdueBadge.textContent = `${summary.overdueCount} просрочено`;
    el.overdueBadge.classList.remove('hidden');
  } else {
    el.overdueBadge.classList.add('hidden');
  }

  el.summaryProgressText.textContent = `Оплачено ${formatRub(summary.totalPaid)} из ${formatRub(
    summary.totalScheduled
  )}`;
  el.summaryProgressPercent.textContent = `${summary.progressPercent}%`;
  el.summaryProgressBar.style.width = `${summary.progressPercent}%`;

  el.toggleCategoriesBtn.setAttribute(
    'aria-expanded',
    String(state.categoryBreakdownOpen)
  );
  el.categoriesBreakdown.classList.toggle('hidden', !state.categoryBreakdownOpen);

  if (summary.byCategory.length === 0) {
    el.categoriesBreakdown.innerHTML =
      '<div class="category-row"><span class="hint">Нет данных по категориям</span></div>';
  } else {
    el.categoriesBreakdown.innerHTML = summary.byCategory
      .map((entry) => {
        const cat = CATEGORY_MAP[entry.categoryId] || CATEGORY_MAP.other;
        return `<div class="category-row">
          <div class="category-row__left">
            <span>${cat.emoji}</span>
            <span class="category-row__name">${escapeHtml(cat.label)}</span>
          </div>
          <span class="category-row__value">${formatRub(entry.remaining)}</span>
        </div>`;
      })
      .join('');
  }
}

function renderFilterCounts() {
  const counts = {
    all: filterItems(state.items, 'all', state.monthKey).length,
    unpaid: filterItems(state.items, 'unpaid', state.monthKey).length,
    recurring: filterItems(state.items, 'recurring', state.monthKey).length,
    one_time: filterItems(state.items, 'one_time', state.monthKey).length,
    paid: filterItems(state.items, 'paid', state.monthKey).length,
  };

  for (const chip of el.filterChips) {
    const filterName = chip.dataset.filter;
    chip.classList.toggle('is-active', filterName === state.filter);
    const countEl = chip.querySelector(`[data-count-for="${filterName}"]`);
    if (countEl) {
      countEl.textContent = String(counts[filterName] ?? 0);
    }
  }
}

function renderPaymentCard(item) {
  const status = getItemStatus(item, state.monthKey);
  const category = CATEGORY_MAP[item.category] || CATEGORY_MAP.other;

  let dueBadgeClass = 'meta-pill';
  if (status.isPaid) dueBadgeClass += ' meta-pill--paid';
  else if (status.urgency === 'overdue') dueBadgeClass += ' meta-pill--overdue';
  else if (status.urgency === 'today' || status.urgency === 'soon') {
    dueBadgeClass += ' meta-pill--today';
  }

  const typeLabel = item.type === 'recurring' ? 'Регулярный' : 'Разовый';
  const displayAmount = status.isPaid
    ? formatRub(status.amount)
    : formatRub(status.remainingAmount);

  const partialHtml = status.isPartial
    ? `<div class="partial-bar">
        <div class="partial-bar__label">Внесено ${formatRub(status.paidAmount)} из ${formatRub(
        status.amount
      )}</div>
        <div class="partial-bar__track">
          <div class="partial-bar__fill" style="width: ${Math.min(
            100,
            Math.round((status.paidAmount / status.amount) * 100)
          )}%"></div>
        </div>
      </div>`
    : '';

  const noteHtml = item.note
    ? `<div class="payment-card__note">${escapeHtml(item.note)}</div>`
    : '';

  return `<article class="payment-card ${status.isPaid ? 'is-paid' : ''}" data-item-id="${escapeHtml(
    item.id
  )}">
    <div class="payment-card__check-wrap">
      <button
        class="check-btn ${status.isPaid ? 'is-checked' : ''}"
        type="button"
        data-action="toggle-paid"
        aria-label="${status.isPaid ? 'Отметить как неоплаченный' : 'Отметить как оплаченный'}"
      >${status.isPaid ? '✓' : ''}</button>
    </div>
    <div class="payment-card__body" data-action="edit-item">
      <div class="payment-card__top">
        <div class="payment-card__title-wrap">
          <span class="payment-card__emoji">${category.emoji}</span>
          <span class="payment-card__title">${escapeHtml(item.title)}</span>
        </div>
        <span class="payment-card__amount">${displayAmount}</span>
      </div>
      <div class="payment-card__meta">
        <span class="${dueBadgeClass}">${escapeHtml(status.dueLabel)}</span>
        <span class="meta-pill">${typeLabel}</span>
      </div>
      ${partialHtml}
      ${noteHtml}
    </div>
  </article>`;
}

function render() {
  const realMonthKey = getMonthKey(new Date());
  el.currentMonthLabel.textContent = formatMonthLabel(state.monthKey);
  el.todayMonthBtn.classList.toggle('hidden', state.monthKey === realMonthKey);

  const summary = computeSummary(state.items, state.monthKey);
  renderSummary(summary);
  renderFilterCounts();

  const visibleItems = sortItems(
    filterItems(state.items, state.filter, state.monthKey),
    state.monthKey
  );

  if (visibleItems.length === 0) {
    el.paymentsList.innerHTML = '';
    el.emptyState.classList.remove('hidden');

    if (state.items.length === 0) {
      el.emptyStateTitle.textContent = 'Пока нет платежей';
      el.emptyStateDesc.textContent =
        'Добавьте аренду, подписки, ЖКХ или разовые покупки и долги, чтобы всегда видеть, сколько нужно заплатить.';
      el.emptySampleBtn.classList.remove('hidden');
    } else {
      el.emptyStateTitle.textContent = 'В этом фильтре пусто';
      el.emptyStateDesc.textContent =
        'Попробуйте переключить фильтр или выберите другой месяц.';
      el.emptySampleBtn.classList.add('hidden');
    }
  } else {
    el.emptyState.classList.add('hidden');
    el.paymentsList.innerHTML = visibleItems.map(renderPaymentCard).join('');
  }
}

async function toggleItemPaid(itemId) {
  const idx = state.items.findIndex((item) => item.id === itemId);
  if (idx === -1) return;

  const item = state.items[idx];
  const status = getItemStatus(item, state.monthKey);
  const nextPaid = !status.isPaid;

  if (item.type === 'recurring') {
    const paidMonths = { ...(item.paidMonths || {}) };
    if (nextPaid) {
      paidMonths[state.monthKey] = new Date().toISOString();
    } else {
      delete paidMonths[state.monthKey];
    }
    state.items[idx] = { ...item, paidMonths };
  } else {
    state.items[idx] = {
      ...item,
      isPaid: nextPaid,
      paidAmount: nextPaid ? item.amount : 0,
      paidAt: nextPaid ? new Date().toISOString() : null,
    };
  }

  if (nextPaid) {
    hapticNotification('success');
    showToast(`Оплачено: ${item.title}`);
  } else {
    hapticImpact('light');
    showToast(`Возвращено к оплате: ${item.title}`);
  }

  render();
  await persistItems();
}

async function handleSaveForm(event) {
  event.preventDefault();

  const title = el.inputTitle.value.trim();
  const amount = parseMoneyInput(el.inputAmount.value);

  if (!title) {
    el.formError.textContent = 'Введите название платежа или вещи.';
    el.formError.classList.remove('hidden');
    return;
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    el.formError.textContent = 'Введите корректную сумму больше нуля.';
    el.formError.classList.remove('hidden');
    return;
  }

  let dueDay = null;
  let dueDate = '';
  let paidAmount = 0;
  let isPaid = false;

  if (state.formType === 'recurring') {
    const rawDay = el.inputDueDay.value.trim();
    if (rawDay) {
      const parsed = Number(rawDay);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 31) {
        el.formError.textContent = 'День оплаты должен быть от 1 до 31.';
        el.formError.classList.remove('hidden');
        return;
      }
      dueDay = parsed;
    }
  } else {
    dueDate = el.inputDueDate.value || '';
    const rawPartial = el.inputPaidAmount.value.trim();
    if (rawPartial) {
      const parsedPartial = parseMoneyInput(rawPartial);
      if (!Number.isFinite(parsedPartial) || parsedPartial < 0) {
        el.formError.textContent = 'Поле «Уже внесено» должно быть положительным числом.';
        el.formError.classList.remove('hidden');
        return;
      }
      paidAmount = Math.min(amount, parsedPartial);
      isPaid = paidAmount >= amount;
    }
  }

  const note = el.inputNote.value.trim();

  if (state.editingId) {
    const idx = state.items.findIndex((item) => item.id === state.editingId);
    if (idx !== -1) {
      const prev = state.items[idx];
      const finalIsPaid =
        state.formType === 'one_time' ? isPaid : false;
      state.items[idx] = {
        ...prev,
        title,
        amount,
        type: state.formType,
        category: state.formCategory,
        dueDay,
        dueDate,
        note,
        paidAmount: state.formType === 'one_time' ? paidAmount : 0,
        isPaid: finalIsPaid,
        paidAt: finalIsPaid ? prev.paidAt || new Date().toISOString() : null,
      };
    }
    showToast('Платёж обновлён');
  } else {
    state.items.push({
      id: generateId(),
      title,
      amount,
      type: state.formType,
      category: state.formCategory,
      dueDay,
      dueDate,
      note,
      paidMonths: {},
      paidAmount,
      isPaid,
      paidAt: isPaid ? new Date().toISOString() : null,
      createdAt: new Date().toISOString(),
    });
    showToast('Платёж добавлен');
  }

  hapticNotification('success');
  closeAllSheets();
  render();
  await persistItems();
}

async function handleDeleteEditingItem() {
  if (!state.editingId) return;
  const item = state.items.find((entry) => entry.id === state.editingId);
  if (!item) return;

  const confirmed = await askConfirm(`Удалить «${item.title}»?`);
  if (!confirmed) return;

  state.items = state.items.filter((entry) => entry.id !== state.editingId);
  hapticNotification('warning');
  closeAllSheets();
  render();
  await persistItems();
  showToast('Платёж удалён');
}

async function handleLoadSampleData() {
  if (state.items.length > 0) {
    const confirmed = await askConfirm(
      'Добавить примеры платежей к текущему списку?'
    );
    if (!confirmed) return;
  }

  const samples = createSampleItems(new Date()).map((item) => ({
    ...item,
    id: generateId(),
  }));

  state.items = [...state.items, ...samples];
  hapticNotification('success');
  closeAllSheets();
  render();
  await persistItems();
  showToast('Примеры добавлены');
}

async function handleImportText(text) {
  try {
    const imported = parseImportJson(text);
    if (state.items.length > 0) {
      const confirmed = await askConfirm(
        `Заменить текущие платежи (${state.items.length} шт.) данными из резервной копии (${imported.items.length} шт.)?`
      );
      if (!confirmed) return;
    }

    state.items = imported.items;
    hapticNotification('success');
    closeAllSheets();
    render();
    await persistItems();
    showToast(`Импортировано платежей: ${imported.items.length}`);
  } catch (err) {
    hapticNotification('error');
    showToast(err.message || 'Ошибка импорта');
  }
}

function bindEvents() {
  el.themeToggleBtn.addEventListener('click', () => {
    const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
    localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    hapticSelection();
  });

  el.settingsBtn.addEventListener('click', openSettingsSheet);

  el.prevMonthBtn.addEventListener('click', () => {
    state.monthKey = shiftMonthKey(state.monthKey, -1);
    hapticSelection();
    render();
  });

  el.nextMonthBtn.addEventListener('click', () => {
    state.monthKey = shiftMonthKey(state.monthKey, 1);
    hapticSelection();
    render();
  });

  el.todayMonthBtn.addEventListener('click', () => {
    state.monthKey = getMonthKey(new Date());
    hapticSelection();
    render();
  });

  el.toggleCategoriesBtn.addEventListener('click', () => {
    state.categoryBreakdownOpen = !state.categoryBreakdownOpen;
    hapticSelection();
    render();
  });

  for (const chip of el.filterChips) {
    chip.addEventListener('click', () => {
      state.filter = chip.dataset.filter || 'all';
      hapticSelection();
      render();
    });
  }

  el.paymentsList.addEventListener('click', (event) => {
    const card = event.target.closest('.payment-card');
    if (!card) return;
    const itemId = card.dataset.itemId;
    if (!itemId) return;

    if (event.target.closest('[data-action="toggle-paid"]')) {
      toggleItemPaid(itemId);
      return;
    }

    const item = state.items.find((entry) => entry.id === itemId);
    if (item) {
      openPaymentSheet(item);
    }
  });

  el.addPaymentBtn.addEventListener('click', () => openPaymentSheet(null));
  el.emptyAddBtn.addEventListener('click', () => openPaymentSheet(null));
  el.emptySampleBtn.addEventListener('click', handleLoadSampleData);

  el.closePaymentSheet.addEventListener('click', closeAllSheets);
  el.closeSettingsSheet.addEventListener('click', closeAllSheets);

  el.paymentSheet.addEventListener('click', (event) => {
    if (event.target === el.paymentSheet) closeAllSheets();
  });

  el.settingsSheet.addEventListener('click', (event) => {
    if (event.target === el.settingsSheet) closeAllSheets();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAllSheets();
  });

  el.typeRecurringBtn.addEventListener('click', () => {
    state.formType = 'recurring';
    updateFormTypeUI();
    hapticSelection();
  });

  el.typeOneTimeBtn.addEventListener('click', () => {
    state.formType = 'one_time';
    updateFormTypeUI();
    hapticSelection();
  });

  el.categoryPicker.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-category]');
    if (!btn) return;
    state.formCategory = btn.dataset.category || 'other';
    renderCategoryPicker();
    hapticSelection();
  });

  el.quickTemplatesList.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-template-idx]');
    if (!btn) return;
    const tpl = QUICK_TEMPLATES[Number(btn.dataset.templateIdx)];
    if (!tpl) return;

    el.inputTitle.value = tpl.title;
    state.formType = tpl.type;
    state.formCategory = tpl.category;
    if (tpl.dueDay) el.inputDueDay.value = String(tpl.dueDay);

    updateFormTypeUI();
    renderCategoryPicker();
    el.inputAmount.focus();
    hapticSelection();
  });

  el.paymentForm.addEventListener('submit', handleSaveForm);
  el.deletePaymentBtn.addEventListener('click', handleDeleteEditingItem);

  el.loadSampleBtn.addEventListener('click', handleLoadSampleData);

  el.exportDownloadBtn.addEventListener('click', () => {
    const json = exportDataJson({ items: state.items, updatedAt: state.updatedAt });
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `payments-backup-${state.monthKey}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Резервная копия скачана');
  });

  el.exportCopyBtn.addEventListener('click', async () => {
    const json = exportDataJson({ items: state.items, updatedAt: state.updatedAt });
    try {
      await navigator.clipboard.writeText(json);
      showToast('JSON скопирован в буфер');
    } catch {
      el.importJsonText.value = json;
      showToast('JSON вставлен в поле ниже');
    }
  });

  el.importFileInput.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await handleImportText(text);
  });

  el.importPasteBtn.addEventListener('click', async () => {
    const text = el.importJsonText.value.trim();
    if (!text) {
      showToast('Вставьте JSON в текстовое поле');
      return;
    }
    await handleImportText(text);
  });

  el.clearAllBtn.addEventListener('click', async () => {
    if (state.items.length === 0) {
      showToast('Список уже пуст');
      return;
    }
    const confirmed = await askConfirm(
      'Удалить все платежи без возможности восстановления?'
    );
    if (!confirmed) return;

    state.items = [];
    hapticNotification('warning');
    closeAllSheets();
    render();
    await persistItems();
    showToast('Все данные очищены');
  });
}

async function init() {
  const tgMeta = initTelegram({
    onThemeChange: (scheme) => applyTheme(scheme),
    onBackButton: () => closeAllSheets(),
  });

  state.isTelegram = tgMeta.isTelegram;
  if (tgMeta.userFirstName) {
    el.appTitle.textContent = `Платежи · ${tgMeta.userFirstName}`;
  }

  if (tgMeta.isTelegram && tgMeta.colorScheme) {
    applyTheme(tgMeta.colorScheme);
    el.themeToggleBtn.classList.add('hidden');
  } else {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(savedTheme || (prefersDark ? 'dark' : 'light'));
  }

  renderQuickTemplates();
  renderCategoryPicker();
  bindEvents();

  const loaded = await loadAppData();
  state.items = loaded.data.items || [];
  state.updatedAt = loaded.data.updatedAt || new Date().toISOString();
  state.storageSource = loaded.source;

  renderStorageBadge();
  render();
}

init();
