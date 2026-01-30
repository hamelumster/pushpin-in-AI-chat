// AI Chat Bookmarks - Popup Script

let allBookmarks = [];
let filteredBookmarks = [];
const pendingLoads = {};

const THEME_KEY = 'themePreference';
const THEMES = ['system', 'light', 'dark']; // цикл по кругу

// Initialize popup
document.addEventListener('DOMContentLoaded', async () => {
  await initTheme();
  loadBookmarks();
  setupEventListeners();
});

// Setup event listeners
function setupEventListeners() {
  // Refresh button
  document.getElementById('refresh-btn').addEventListener('click', () => {
    loadBookmarks();
  });

  // Search input
  document.getElementById('search-input').addEventListener('input', (e) => {
    filterBookmarks(e.target.value);
  });

  document.getElementById('theme-btn').addEventListener('click', async () => {
  const current = await getStoredTheme();
  const next = nextTheme(current);
  await setStoredTheme(next);
  applyTheme(next);
  });

  // Settings button (placeholder)
  document.getElementById('settings-btn').addEventListener('click', () => {
    // TODO: Open settings page
    alert('Настройки скоро будут доступны!');
  });
}

// Load bookmarks from storage
function loadBookmarks() {
  chrome.storage.local.get(['bookmarks'], (result) => {
    const bookmarks = result.bookmarks || [];

    allBookmarks = bookmarks.sort((a, b) => {
      return new Date(b.createdAt) - new Date(a.createdAt);
    });

    filteredBookmarks = [...allBookmarks];
    renderBookmarks();
    updateStats();
  });
}

// Filter bookmarks based on search query
function filterBookmarks(query) {
  const lowerQuery = query.toLowerCase().trim();
  
  if (!lowerQuery) {
    filteredBookmarks = [...allBookmarks];
  } else {
    filteredBookmarks = allBookmarks.filter(bookmark => {
      return (
        bookmark.name.toLowerCase().includes(lowerQuery) ||
        bookmark.messagePreview.toLowerCase().includes(lowerQuery) ||
        bookmark.platform.toLowerCase().includes(lowerQuery)
      );
    });
  }
  
  renderBookmarks();
}

// Render bookmarks list
function renderBookmarks() {
  const list = document.getElementById('bookmarks-list');
  const emptyState = document.getElementById('empty-state');
  
  if (filteredBookmarks.length === 0) {
    list.innerHTML = '';
    emptyState.classList.add('visible');
    return;
  }
  
  emptyState.classList.remove('visible');
  
  list.innerHTML = filteredBookmarks.map(bookmark => `
    <div class="bookmark-item" data-id="${bookmark.id}">
      <div class="bookmark-header">
        <div class="bookmark-name">${escapeHtml(bookmark.name)}</div>
        <button class="bookmark-delete" data-id="${bookmark.id}" title="Удалить">×</button>
      </div>
      <div class="bookmark-platform platform-${bookmark.platform}">
        ${getPlatformIcon(bookmark.platform)} ${bookmark.platform}
      </div>
      <div class="bookmark-preview">${escapeHtml(bookmark.messagePreview)}</div>
      <div class="bookmark-date">${formatDate(bookmark.createdAt)}</div>
      <div class="bookmark-progress"></div>
    </div>
  `).join('');
  
  // Add click listeners
  list.querySelectorAll('.bookmark-item').forEach(item => {
    const id = item.getAttribute('data-id');
    const bookmark = filteredBookmarks.find(b => b.id === id);
    
    item.addEventListener('click', (e) => {
      // Don't navigate if clicking delete button
      if (e.target.classList.contains('bookmark-delete')) {
        return;
      }
      navigateToBookmark(bookmark);
    });
  });
  
  // Add delete listeners
  list.querySelectorAll('.bookmark-delete').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.getAttribute('data-id');
      deleteBookmark(id);
    });
  });
}

function setBookmarkLoading(bookmarkId, isLoading) {
  const el = document.querySelector(`.bookmark-item[data-id="${bookmarkId}"]`);
  if (!el) return;
  el.classList.toggle('is-loading', !!isLoading);
}

// Navigate to bookmark (delegates to background script)
function navigateToBookmark(bookmark) {
  setBookmarkLoading(bookmark.id, true);

  // если вдруг ack не придёт (ошибка/страница другая) — снимем через 12с
  const timeoutId = setTimeout(() => {
    setBookmarkLoading(bookmark.id, false);
  }, 12000);

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs.length === 0) {
      clearTimeout(timeoutId);
      setBookmarkLoading(bookmark.id, false);
      return;
    }

    const currentTab = tabs[0];

    chrome.runtime.sendMessage({
      action: 'navigateToBookmarkFromSidepanel',
      bookmark,
      tabId: currentTab.id,
      currentUrl: currentTab.url
    }, (response) => {
      if (chrome.runtime.lastError) {
        clearTimeout(timeoutId);
        setBookmarkLoading(bookmark.id, false);
        console.error('Failed to send navigation request:', chrome.runtime.lastError);
      } else {
        // ждём ack через runtime.onMessage ниже
        console.log('✓ Navigation request sent to background');
      }
    });
  });

  // сохраним timeoutId по bookmarkId (чтобы снять, когда придёт ack)
  pendingLoads[bookmark.id] = timeoutId;
}


// Delete bookmark
function deleteBookmark(id) {
  if (!confirm('Удалить эту закладку?')) {
    return;
  }
  
  chrome.runtime.sendMessage({ 
    action: 'deleteBookmark',
    id: id 
  }, () => {
    // Reload bookmarks
    loadBookmarks();
  });
}

// Update stats
function updateStats() {
  const count = allBookmarks.length;
  const countElement = document.getElementById('bookmark-count');
  
  if (count === 0) {
    countElement.textContent = '0 закладок';
  } else if (count === 1) {
    countElement.textContent = '1 закладка';
  } else if (count >= 2 && count <= 4) {
    countElement.textContent = `${count} закладки`;
  } else {
    countElement.textContent = `${count} закладок`;
  }
}

// Get platform icon
function getPlatformIcon(platform) {
  const iconMap = {
    chatgpt: 'icons/platforms/chatgpt.png',
    claude: 'icons/platforms/claude.png',
    gemini: '💎',
    deepseek: 'icons/platforms/deepseek.png'
  };
  const src = iconMap[platform];
  if (!src) return '';

  return `<img class="platform-icon" src="${src}" alt="${platform}">`;
}

// Format date
function formatDate(dateString) {
  const date = new Date(dateString);
  const now = new Date();
  const diff = now - date;
  
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  
  if (minutes < 1) {
    return 'только что';
  } else if (minutes < 60) {
    return `${minutes} мин. назад`;
  } else if (hours < 24) {
    return `${hours} ч. назад`;
  } else if (days === 1) {
    return 'вчера';
  } else if (days < 7) {
    return `${days} дн. назад`;
  } else {
    return date.toLocaleDateString('ru-RU', { 
      day: 'numeric', 
      month: 'short' 
    });
  }
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

async function initTheme() {
  const theme = await getStoredTheme();
  applyTheme(theme);
}

function applyTheme(theme) {
  // ставим атрибут на <html>
  document.documentElement.setAttribute('data-theme', theme);

  // обновляем кнопку
  const btn = document.getElementById('theme-btn');
  if (!btn) return;

  const label = theme === 'system' ? 'system' : theme;
  btn.title = `Тема: ${label}`;

  // иконка (можно поменять как хочешь)
  btn.textContent =
    theme === 'light' ? '☀️' :
    theme === 'dark'  ? '🌙' :
                        '🌗';
}

function nextTheme(current) {
  const idx = THEMES.indexOf(current);
  return THEMES[(idx + 1) % THEMES.length];
}

function getStoredTheme() {
  return new Promise((resolve) => {
    chrome.storage.local.get([THEME_KEY], (res) => {
      const theme = res[THEME_KEY];
      resolve(THEMES.includes(theme) ? theme : 'system');
    });
  });
}

function setStoredTheme(theme) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ [THEME_KEY]: theme }, resolve);
  });
}


chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.action !== 'bookmarkNavigationStatus') return;

  const { bookmarkId } = msg;
  if (!bookmarkId) return;

  // снять таймаут
  if (pendingLoads[bookmarkId]) {
    clearTimeout(pendingLoads[bookmarkId]);
    delete pendingLoads[bookmarkId];
  }

  setBookmarkLoading(bookmarkId, false);
});
