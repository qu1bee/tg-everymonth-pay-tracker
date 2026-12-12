export function getTelegramWebApp() {
  if (typeof window === 'undefined') return null;
  const tg = window.Telegram && window.Telegram.WebApp;
  if (!tg || typeof tg.initData !== 'string') return null;
  // Outside Telegram, telegram-web-app.js still defines WebApp with empty initData and platform 'unknown'.
  const hasRealContext = Boolean(tg.initData) || (tg.platform && tg.platform !== 'unknown');
  return hasRealContext ? tg : null;
}

export function isCloudStorageSupported() {
  const tg = getTelegramWebApp();
  return Boolean(
    tg &&
      tg.CloudStorage &&
      typeof tg.isVersionAtLeast === 'function' &&
      tg.isVersionAtLeast('6.9')
  );
}

export function initTelegram({ onThemeChange, onBackButton } = {}) {
  const tg = getTelegramWebApp();
  if (!tg) {
    return {
      isTelegram: false,
      cloudStorageSupported: false,
      colorScheme: null,
      userFirstName: '',
    };
  }

  try {
    tg.ready();
    tg.expand();
  } catch {
    // Ignore errors in older clients
  }

  if (typeof onThemeChange === 'function' && typeof tg.onEvent === 'function') {
    tg.onEvent('themeChanged', () => {
      onThemeChange(tg.colorScheme || 'light');
    });
  }

  if (typeof onBackButton === 'function' && tg.BackButton && typeof tg.BackButton.onClick === 'function') {
    tg.BackButton.onClick(onBackButton);
  }

  return {
    isTelegram: true,
    cloudStorageSupported: isCloudStorageSupported(),
    colorScheme: tg.colorScheme || 'light',
    userFirstName: tg.initDataUnsafe?.user?.first_name || '',
  };
}

export function setBackButtonVisible(visible) {
  const tg = getTelegramWebApp();
  if (!tg || !tg.BackButton) return;
  try {
    if (visible) tg.BackButton.show();
    else tg.BackButton.hide();
  } catch {
    // Ignore
  }
}

export function hapticImpact(style = 'light') {
  const tg = getTelegramWebApp();
  if (!tg || !tg.HapticFeedback) return;
  try {
    tg.HapticFeedback.impactOccurred(style);
  } catch {
    // Ignore
  }
}

export function hapticNotification(type = 'success') {
  const tg = getTelegramWebApp();
  if (!tg || !tg.HapticFeedback) return;
  try {
    tg.HapticFeedback.notificationOccurred(type);
  } catch {
    // Ignore
  }
}

export function hapticSelection() {
  const tg = getTelegramWebApp();
  if (!tg || !tg.HapticFeedback) return;
  try {
    tg.HapticFeedback.selectionChanged();
  } catch {
    // Ignore
  }
}

export function showNativeConfirm(message) {
  const tg = getTelegramWebApp();
  if (!tg || typeof tg.showConfirm !== 'function') {
    return null;
  }
  return new Promise((resolve) => {
    try {
      tg.showConfirm(message, (confirmed) => resolve(Boolean(confirmed)));
    } catch {
      resolve(null);
    }
  });
}
