export const STORAGE_KEY = 'tg_pay_tracker_v1';
export const CLOUD_META_KEY = 'pt_v1_meta';
export const CLOUD_CHUNK_PREFIX = 'pt_v1_c_';
export const CLOUD_MAX_CHUNK_BYTES = 3500;

export const CATEGORIES = [
  { id: 'housing', label: 'Жильё и ЖКХ', emoji: '🏠', color: '#4f46e5' },
  { id: 'subscriptions', label: 'Подписки и связь', emoji: '📱', color: '#0ea5e9' },
  { id: 'debts', label: 'Кредиты и долги', emoji: '💳', color: '#ef4444' },
  { id: 'purchases', label: 'Покупки и вещи', emoji: '🛍️', color: '#f59e0b' },
  { id: 'transport', label: 'Транспорт', emoji: '🚗', color: '#10b981' },
  { id: 'other', label: 'Другое', emoji: '✨', color: '#8b5cf6' },
];

export const CATEGORY_MAP = Object.fromEntries(
  CATEGORIES.map((category) => [category.id, category])
);

export const QUICK_TEMPLATES = [
  {
    title: 'Аренда квартиры',
    type: 'recurring',
    category: 'housing',
    dueDay: 1,
  },
  {
    title: 'Интернет',
    type: 'recurring',
    category: 'subscriptions',
    dueDay: 5,
  },
  {
    title: 'ЖКХ',
    type: 'recurring',
    category: 'housing',
    dueDay: 10,
  },
  {
    title: 'Мобильная связь',
    type: 'recurring',
    category: 'subscriptions',
    dueDay: 15,
  },
  {
    title: 'Подписка',
    type: 'recurring',
    category: 'subscriptions',
    dueDay: 20,
  },
  {
    title: 'Долг',
    type: 'one_time',
    category: 'debts',
  },
];

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(baseDate, days) {
  const next = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

export function createSampleItems(today = new Date()) {
  const currentMonthKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
  const nowIso = today.toISOString();

  return [
    {
      id: 'sample-rent',
      title: 'Аренда квартиры',
      amount: 38000,
      type: 'recurring',
      category: 'housing',
      dueDay: Math.min(28, Math.max(1, today.getDate() + 3)),
      dueDate: '',
      note: 'Перевод на карту хозяйке',
      paidMonths: {},
      paidAmount: 0,
      isPaid: false,
      paidAt: null,
      createdAt: nowIso,
    },
    {
      id: 'sample-utilities',
      title: 'ЖКХ и электричество',
      amount: 5400,
      type: 'recurring',
      category: 'housing',
      dueDay: Math.max(1, today.getDate() - 2),
      dueDate: '',
      note: 'По квитанции ЕПД',
      paidMonths: {},
      paidAmount: 0,
      isPaid: false,
      paidAt: null,
      createdAt: nowIso,
    },
    {
      id: 'sample-internet',
      title: 'Домашний интернет',
      amount: 750,
      type: 'recurring',
      category: 'subscriptions',
      dueDay: 5,
      dueDate: '',
      note: 'Тариф 500 Мбит/с',
      paidMonths: { [currentMonthKey]: nowIso },
      paidAmount: 0,
      isPaid: false,
      paidAt: null,
      createdAt: nowIso,
    },
    {
      id: 'sample-yandex-plus',
      title: 'Яндекс Плюс',
      amount: 399,
      type: 'recurring',
      category: 'subscriptions',
      dueDay: today.getDate(),
      dueDate: '',
      note: 'Автосписание',
      paidMonths: {},
      paidAmount: 0,
      isPaid: false,
      paidAt: null,
      createdAt: nowIso,
    },
    {
      id: 'sample-debt-alexey',
      title: 'Долг Алексею',
      amount: 3500,
      type: 'one_time',
      category: 'debts',
      dueDay: null,
      dueDate: formatDateInput(addDays(today, 2)),
      note: 'За билеты на концерт',
      paidMonths: {},
      paidAmount: 0,
      isPaid: false,
      paidAt: null,
      createdAt: nowIso,
    },
    {
      id: 'sample-winter-jacket',
      title: 'Зимняя куртка',
      amount: 12900,
      type: 'one_time',
      category: 'purchases',
      dueDay: null,
      dueDate: formatDateInput(addDays(today, 10)),
      note: 'Отложено 4 000 ₽ из аванса',
      paidMonths: {},
      paidAmount: 4000,
      isPaid: false,
      paidAt: null,
      createdAt: nowIso,
    },
  ];
}
