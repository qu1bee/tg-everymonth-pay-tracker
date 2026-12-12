import { CATEGORY_MAP } from './constants.js';

const MONTH_NAMES_NOMINATIVE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
];

const MONTH_NAMES_GENITIVE_SHORT = [
  'янв',
  'фев',
  'мар',
  'апр',
  'май',
  'июн',
  'июл',
  'авг',
  'сен',
  'окт',
  'ноя',
  'дек',
];

const VALID_CATEGORY_IDS = new Set(Object.keys(CATEGORY_MAP));
const utf8Encoder = new TextEncoder();

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatRub(amount) {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const rounded = Math.round(safe * 100) / 100;
  const hasDecimals = Math.abs(rounded % 1) > 0.001;

  const formatted = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rounded);

  return `${formatted.replace(/\u00a0/g, ' ')} ₽`;
}

export function getMonthKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function parseMonthKey(monthKey) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!match) {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  }
  const year = Number(match[1]);
  const month = Math.min(12, Math.max(1, Number(match[2])));
  return { year, month };
}

export function shiftMonthKey(monthKey, delta) {
  const { year, month } = parseMonthKey(monthKey);
  const shifted = new Date(year, month - 1 + delta, 1);
  return getMonthKey(shifted);
}

export function formatMonthLabel(monthKey) {
  const { year, month } = parseMonthKey(monthKey);
  return `${MONTH_NAMES_NOMINATIVE[month - 1]} ${year}`;
}

export function daysInMonth(year, month1Based) {
  return new Date(year, month1Based, 0).getDate();
}

function toLocalMidnight(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseIsoDateLocal(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (
    dt.getFullYear() !== year ||
    dt.getMonth() !== month - 1 ||
    dt.getDate() !== day
  ) {
    return null;
  }
  return dt;
}

export function getEffectiveDueDate(item, monthKey) {
  if (!item) return null;
  if (item.type === 'recurring') {
    const dayNum = Number(item.dueDay);
    if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 31) {
      return null;
    }
    const { year, month } = parseMonthKey(monthKey);
    const clampedDay = Math.min(dayNum, daysInMonth(year, month));
    return new Date(year, month - 1, clampedDay);
  }
  if (item.type === 'one_time') {
    return parseIsoDateLocal(item.dueDate);
  }
  return null;
}

function formatShortDate(date) {
  return `${date.getDate()} ${MONTH_NAMES_GENITIVE_SHORT[date.getMonth()]}`;
}

function diffCalendarDays(fromDate, toDate) {
  const utcFrom = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate());
  const utcTo = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate());
  return Math.round((utcTo - utcFrom) / 86400000);
}

export function getItemStatus(item, monthKey, todayDate = new Date()) {
  const today = toLocalMidnight(todayDate);
  const amount = Math.max(0, Number(item.amount) || 0);

  let isPaid = false;
  let paidAmount = 0;

  if (item.type === 'recurring') {
    isPaid = Boolean(item.paidMonths && item.paidMonths[monthKey]);
    paidAmount = isPaid ? amount : 0;
  } else {
    const partial = Math.max(0, Number(item.paidAmount) || 0);
    paidAmount = item.isPaid ? amount : Math.min(amount, partial);
    isPaid = Boolean(item.isPaid || (amount > 0 && paidAmount >= amount));
  }

  const remainingAmount = Math.max(0, Math.round((amount - paidAmount) * 100) / 100);
  const dueDate = getEffectiveDueDate(item, monthKey);
  const daysDiff = dueDate ? diffCalendarDays(today, dueDate) : null;

  let urgency = 'none';
  if (!isPaid && dueDate) {
    if (daysDiff < 0) urgency = 'overdue';
    else if (daysDiff === 0) urgency = 'today';
    else if (daysDiff <= 3) urgency = 'soon';
    else urgency = 'upcoming';
  }

  let dueLabel = '';
  if (isPaid) {
    if (item.type === 'recurring' && item.dueDay) {
      dueLabel = `Оплачено · ${item.dueDay}-е число`;
    } else {
      dueLabel = 'Оплачено';
    }
  } else if (dueDate) {
    if (daysDiff < 0) {
      dueLabel = `Просрочено на ${Math.abs(daysDiff)} дн.`;
    } else if (daysDiff === 0) {
      dueLabel = 'Сегодня';
    } else if (daysDiff === 1) {
      dueLabel = 'Завтра';
    } else if (daysDiff <= 3) {
      dueLabel = `Через ${daysDiff} дн.`;
    } else {
      dueLabel = `До ${formatShortDate(dueDate)}`;
    }
  } else if (item.type === 'recurring') {
    dueLabel = 'Каждый месяц';
  } else {
    dueLabel = 'Без срока';
  }

  return {
    amount,
    paidAmount,
    remainingAmount,
    isPaid,
    isPartial: !isPaid && paidAmount > 0,
    dueDate,
    daysDiff,
    urgency,
    dueLabel,
  };
}

function getPaidAtMonthKey(item) {
  if (!item.paidAt) return null;
  const parsed = new Date(item.paidAt);
  if (Number.isNaN(parsed.getTime())) return null;
  return getMonthKey(parsed);
}

function isOneTimeRelevantToMonth(item, status, monthKey) {
  if (!status.isPaid) return true;
  const paidMonth = getPaidAtMonthKey(item);
  return !paidMonth || paidMonth === monthKey;
}

export function computeSummary(items, monthKey, todayDate = new Date()) {
  let totalRemaining = 0;
  let totalPaid = 0;
  let totalScheduled = 0;
  let recurringRemaining = 0;
  let oneTimeRemaining = 0;
  let overdueCount = 0;
  let unpaidCount = 0;
  let paidCount = 0;

  const categoryTotals = new Map();

  for (const item of items) {
    const status = getItemStatus(item, monthKey, todayDate);

    if (item.type === 'one_time' && !isOneTimeRelevantToMonth(item, status, monthKey)) {
      continue;
    }

    totalRemaining += status.remainingAmount;
    totalPaid += status.paidAmount;
    totalScheduled += status.amount;

    if (item.type === 'recurring') {
      recurringRemaining += status.remainingAmount;
    } else {
      oneTimeRemaining += status.remainingAmount;
    }

    if (status.isPaid) {
      paidCount += 1;
    } else {
      unpaidCount += 1;
      if (status.urgency === 'overdue') {
        overdueCount += 1;
      }
    }

    const catId = VALID_CATEGORY_IDS.has(item.category) ? item.category : 'other';
    const currentCat = categoryTotals.get(catId) || {
      categoryId: catId,
      remaining: 0,
      total: 0,
      count: 0,
    };
    currentCat.remaining += status.remainingAmount;
    currentCat.total += status.amount;
    currentCat.count += 1;
    categoryTotals.set(catId, currentCat);
  }

  const progressPercent =
    totalScheduled > 0
      ? Math.min(100, Math.round((totalPaid / totalScheduled) * 100))
      : 0;

  const byCategory = Array.from(categoryTotals.values())
    .filter((entry) => entry.total > 0)
    .sort((a, b) => b.remaining - a.remaining || b.total - a.total);

  return {
    totalRemaining: Math.round(totalRemaining * 100) / 100,
    totalPaid: Math.round(totalPaid * 100) / 100,
    totalScheduled: Math.round(totalScheduled * 100) / 100,
    recurringRemaining: Math.round(recurringRemaining * 100) / 100,
    oneTimeRemaining: Math.round(oneTimeRemaining * 100) / 100,
    progressPercent,
    overdueCount,
    unpaidCount,
    paidCount,
    byCategory,
  };
}

export function filterItems(items, filter, monthKey, todayDate = new Date()) {
  return items.filter((item) => {
    const status = getItemStatus(item, monthKey, todayDate);

    if (filter === 'paid') {
      return status.isPaid;
    }

    if (item.type === 'one_time' && !isOneTimeRelevantToMonth(item, status, monthKey)) {
      return false;
    }

    if (filter === 'unpaid') return !status.isPaid;
    if (filter === 'recurring') return item.type === 'recurring';
    if (filter === 'one_time') return item.type === 'one_time';
    return true;
  });
}

export function sortItems(items, monthKey, todayDate = new Date()) {
  return [...items].sort((a, b) => {
    const statusA = getItemStatus(a, monthKey, todayDate);
    const statusB = getItemStatus(b, monthKey, todayDate);

    if (statusA.isPaid !== statusB.isPaid) {
      return statusA.isPaid ? 1 : -1;
    }

    if (statusA.isPaid && statusB.isPaid) {
      return a.title.localeCompare(b.title, 'ru');
    }

    const overdueA = statusA.urgency === 'overdue';
    const overdueB = statusB.urgency === 'overdue';
    if (overdueA !== overdueB) {
      return overdueA ? -1 : 1;
    }

    if (statusA.dueDate && statusB.dueDate) {
      const diff = statusA.dueDate.getTime() - statusB.dueDate.getTime();
      if (diff !== 0) return diff;
    } else if (statusA.dueDate || statusB.dueDate) {
      return statusA.dueDate ? -1 : 1;
    }

    if (statusB.remainingAmount !== statusA.remainingAmount) {
      return statusB.remainingAmount - statusA.remainingAmount;
    }

    return a.title.localeCompare(b.title, 'ru');
  });
}

export function chunkUtf8String(str, maxBytes = 3500) {
  if (!str) return [''];
  const chunks = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of str) {
    const chBytes = utf8Encoder.encode(ch).length;
    if (chBytes > maxBytes) {
      throw new Error('Символ превышает допустимый размер фрагмента');
    }
    if (currentBytes + chBytes > maxBytes && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }

  return chunks;
}

export function reassembleChunks(chunks) {
  if (!Array.isArray(chunks)) return '';
  return chunks.join('');
}

export function validateAppData(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Некорректный формат данных: ожидается JSON-объект');
  }
  if (!Array.isArray(raw.items)) {
    throw new Error('Некорректный формат данных: отсутствует список items');
  }

  const sanitizedItems = raw.items.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Элемент #${idx + 1} имеет неверный формат`);
    }

    const title = String(item.title || '').trim();
    const amount = Number(item.amount);
    if (!title) {
      throw new Error(`У платежа #${idx + 1} отсутствует название`);
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error(`У платежа «${title}» некорректная сумма`);
    }

    const type = item.type === 'recurring' ? 'recurring' : 'one_time';
    const category = VALID_CATEGORY_IDS.has(item.category) ? item.category : 'other';

    let dueDay = null;
    if (type === 'recurring' && item.dueDay !== null && item.dueDay !== '' && item.dueDay !== undefined) {
      const parsedDay = Number(item.dueDay);
      if (Number.isInteger(parsedDay) && parsedDay >= 1 && parsedDay <= 31) {
        dueDay = parsedDay;
      }
    }

    const dueDate =
      type === 'one_time' && parseIsoDateLocal(item.dueDate) ? String(item.dueDate) : '';

    const paidMonths = {};
    if (item.paidMonths && typeof item.paidMonths === 'object' && !Array.isArray(item.paidMonths)) {
      for (const [key, val] of Object.entries(item.paidMonths)) {
        if (/^\d{4}-\d{2}$/.test(key) && val) {
          paidMonths[key] = typeof val === 'string' ? val : new Date().toISOString();
        }
      }
    }

    const roundedAmount = Math.round(amount * 100) / 100;
    const rawPaidAmount = Math.max(0, Number(item.paidAmount) || 0);
    const paidAmount =
      type === 'one_time'
        ? Math.min(roundedAmount, Math.round(rawPaidAmount * 100) / 100)
        : 0;
    const isPaid =
      type === 'one_time'
        ? Boolean(item.isPaid || paidAmount >= roundedAmount)
        : false;

    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateId(),
      title: title.slice(0, 120),
      amount: roundedAmount,
      type,
      category,
      dueDay,
      dueDate,
      note: typeof item.note === 'string' ? item.note.trim().slice(0, 240) : '',
      paidMonths,
      paidAmount: isPaid ? roundedAmount : paidAmount,
      isPaid,
      paidAt: isPaid && typeof item.paidAt === 'string' ? item.paidAt : null,
      createdAt:
        typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    };
  });

  return {
    version: 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
    items: sanitizedItems,
  };
}
