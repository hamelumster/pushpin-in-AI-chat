// AI Chat Bookmarks - Popup Script

let allBookmarks = [];
let filteredBookmarks = [];

// Initialize popup
document.addEventListener('DOMContentLoaded', () => {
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

  // Settings button (placeholder)
  document.getElementById('settings-btn').addEventListener('click', () => {
    // TODO: Open settings page
    alert('Настройки скоро будут доступны!');
  });
}

// Load bookmarks from storage
function loadBookmarks() {
  chrome.runtime.sendMessage({ action: 'getBookmarks' }, (response) => {
    if (response && response.bookmarks) {
      allBookmarks = response.bookmarks.sort((a, b) => {
        return new Date(b.createdAt) - new Date(a.createdAt);
      });
      filteredBookmarks = [...allBookmarks];
      renderBookmarks();
      updateStats();
    }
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

// Navigate to bookmark (delegates to background script)
function navigateToBookmark(bookmark) {
  // Get current tab
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs.length === 0) return;

    const currentTab = tabs[0];

    console.log('📤 Popup sending navigation request to background');

    // Send navigation request to background script
    // Background script will handle everything, even after popup closes
    chrome.runtime.sendMessage({
      action: 'navigateToBookmarkFromPopup',
      bookmark: bookmark,
      tabId: currentTab.id,
      currentUrl: currentTab.url
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Failed to send navigation request:', chrome.runtime.lastError);
      } else {
        console.log('✓ Navigation request sent to background');
      }
    });

    // Close popup immediately - background will handle the rest
    setTimeout(() => {
      window.close();
    }, 100);
  });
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
  const icons = {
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
