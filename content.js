// Content script for AI Chat Bookmarks extension

// Detect which AI platform we're on
function detectPlatform() {
  const hostname = window.location.hostname;
  
  if (hostname.includes('chatgpt.com') || hostname.includes('openai.com')) {
    return 'chatgpt';
  } else if (hostname.includes('claude.ai')) {
    return 'claude';
  } else if (hostname.includes('gemini.google.com')) {
    return 'gemini';
  } else if (hostname.includes('deepseek.com')) {
    return 'deepseek';
  }
  
  return 'unknown';
}

// Get current chat URL and ID
function getChatInfo() {
  const platform = detectPlatform();
  const url = window.location.href;
  const chatId = extractChatId(url, platform);
  
  return { platform, url, chatId };
}

// Extract chat ID from URL based on platform
function extractChatId(url, platform) {
  try {
    const urlObj = new URL(url);
    const path = urlObj.pathname;
    
    switch (platform) {
      case 'chatgpt':
        // URL format: /c/abc123 or /chat/abc123
        const chatGptMatch = path.match(/\/c(?:hat)?\/([a-zA-Z0-9-]+)/);
        return chatGptMatch ? chatGptMatch[1] : null;
        
      case 'claude':
        // URL format: /chat/abc-def-123
        const claudeMatch = path.match(/\/chat\/([a-zA-Z0-9-]+)/);
        return claudeMatch ? claudeMatch[1] : null;
        
      case 'gemini':
        // URL format: varies, use full path as ID
        return path;
        
      case 'deepseek':
        // URL format: varies
        return path;
        
      default:
        return null;
    }
  } catch (e) {
    console.error('Error extracting chat ID:', e);
    return null;
  }
}

// Find the closest message container element
function findMessageContainer(element) {
  const platform = detectPlatform();
  let current = element;
  
  // Platform-specific selectors for message containers
  const selectors = {
    'chatgpt': '[data-message-author-role], [data-testid^="conversation-turn"]',
    'claude': '[data-test-render-count], .font-claude-message',
    'gemini': '[data-message-index], .message-content',
    'deepseek': '.message-wrapper, .chat-message'
  };
  
  const selector = selectors[platform];
  if (!selector) return null;
  
  // Traverse up to find message container
  while (current && current !== document.body) {
    if (current.matches && current.matches(selector)) {
      return current;
    }
    current = current.parentElement;
  }
  
  return null;
}

// Create a unique identifier for the text location
function createTextAnchor(selectedText, messageElement) {
  const textContent = messageElement.textContent;
  const startIndex = textContent.indexOf(selectedText);
  
  // Get some context around the selected text
  const contextBefore = textContent.substring(Math.max(0, startIndex - 50), startIndex);
  const contextAfter = textContent.substring(startIndex + selectedText.length, 
                                             Math.min(textContent.length, startIndex + selectedText.length + 50));
  
  return {
    selectedText: selectedText.substring(0, 200), // Limit length
    contextBefore: contextBefore,
    contextAfter: contextAfter,
    startIndex: startIndex
  };
}

// Show bookmark creation dialog
function showBookmarkDialog(selectedText) {
  // Remove any existing dialog
  const existingDialog = document.getElementById('ai-bookmark-dialog');
  if (existingDialog) {
    existingDialog.remove();
  }
  
  // Create dialog HTML
  const dialog = document.createElement('div');
  dialog.id = 'ai-bookmark-dialog';
  dialog.innerHTML = `
    <div class="ai-bookmark-overlay"></div>
    <div class="ai-bookmark-modal">
      <div class="ai-bookmark-header">
        <h3>Создать закладку</h3>
        <button class="ai-bookmark-close">×</button>
      </div>
      <div class="ai-bookmark-body">
        <label for="bookmark-name">Название закладки:</label>
        <input 
          type="text" 
          id="bookmark-name" 
          class="ai-bookmark-input" 
          placeholder="Введите название..."
          value="${selectedText.substring(0, 60)}${selectedText.length > 60 ? '...' : ''}"
        />
        <div class="ai-bookmark-preview">
          <strong>Выделенный текст:</strong>
          <div class="ai-bookmark-text">${selectedText.substring(0, 150)}${selectedText.length > 150 ? '...' : ''}</div>
        </div>
      </div>
      <div class="ai-bookmark-footer">
        <button class="ai-bookmark-btn ai-bookmark-cancel">Отмена</button>
        <button class="ai-bookmark-btn ai-bookmark-save">Сохранить</button>
      </div>
    </div>
  `;
  
  document.body.appendChild(dialog);
  
  // Focus input and select text
  const input = document.getElementById('bookmark-name');
  input.focus();
  input.select();
  
  // Handle save button
  dialog.querySelector('.ai-bookmark-save').addEventListener('click', () => {
    const name = input.value.trim();
    if (name) {
      const success = saveBookmarkData(name, selectedText);
      if (success) {
        dialog.remove();
        showToast('✓ Закладка сохранена');
      }
    } else {
      input.classList.add('ai-bookmark-error');
      setTimeout(() => input.classList.remove('ai-bookmark-error'), 500);
    }
  });
  
  // Handle cancel button and close button
  dialog.querySelector('.ai-bookmark-cancel').addEventListener('click', () => {
    dialog.remove();
  });
  
  dialog.querySelector('.ai-bookmark-close').addEventListener('click', () => {
    dialog.remove();
  });
  
  // Handle Enter key
  input.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      dialog.querySelector('.ai-bookmark-save').click();
    }
  });
  
  // Handle Escape key
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      dialog.remove();
    }
  });
  
  // Close on overlay click
  dialog.querySelector('.ai-bookmark-overlay').addEventListener('click', () => {
    dialog.remove();
  });
}

// Save bookmark data
function saveBookmarkData(name, selectedText) {
  const selection = window.getSelection();
  if (!selection.rangeCount) {
    showToast('⚠ Не удалось получить выделение');
    return false;
  }

  const range = selection.getRangeAt(0);
  const messageElement = findMessageContainer(range.commonAncestorContainer);

  if (!messageElement) {
    showToast('⚠ Не удалось определить сообщение');
    return false;
  }

  const chatInfo = getChatInfo();
  const textAnchor = createTextAnchor(selectedText, messageElement);

  const bookmark = {
    name: name,
    ...chatInfo,
    textAnchor: textAnchor,
    messagePreview: messageElement.textContent.substring(0, 200)
  };

  // Send to background script
  chrome.runtime.sendMessage({
    action: 'saveBookmark',
    bookmark: bookmark
  }, (response) => {
    if (response && response.success) {
      console.log('Bookmark saved successfully');
    }
  });

  return true;
}

// Show toast notification
function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'ai-bookmark-toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  
  setTimeout(() => {
    toast.classList.add('ai-bookmark-toast-show');
  }, 10);
  
  setTimeout(() => {
    toast.classList.remove('ai-bookmark-toast-show');
    setTimeout(() => toast.remove(), 300);
  }, 2000);
}

// Navigate to bookmark
function navigateToBookmark(bookmark) {
  const currentChatInfo = getChatInfo();
  
  // Check if we're on the correct page
  if (currentChatInfo.chatId !== bookmark.chatId) {
    showToast('⚠ Другой чат. Перенаправление...');
    setTimeout(() => {
      window.location.href = bookmark.url;
    }, 1000);
    return;
  }
  
  // Find the text on the page
  findAndScrollToText(bookmark.textAnchor);
}

// Find text and scroll to it
function findAndScrollToText(textAnchor) {
  const bodyText = document.body.innerText;
  
  // Try to find the text using context
  const searchString = textAnchor.contextBefore + textAnchor.selectedText + textAnchor.contextAfter;
  
  // Create a TreeWalker to find text nodes
  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );
  
  let node;
  let found = false;
  
  while (node = walker.nextNode()) {
    if (node.textContent.includes(textAnchor.selectedText)) {
      const element = node.parentElement;
      const messageContainer = findMessageContainer(element);
      
      if (messageContainer) {
        // Scroll to element
        messageContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
        
        // Highlight the text temporarily
        highlightElement(messageContainer);
        found = true;
        break;
      }
    }
  }
  
  if (!found) {
    showToast('⚠ Текст не найден на странице');
  }
}

// Highlight element temporarily
function highlightElement(element) {
  element.classList.add('ai-bookmark-highlight');
  setTimeout(() => {
    element.classList.remove('ai-bookmark-highlight');
  }, 2000);
}

// Listen for messages from background script or popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'createBookmark') {
    showBookmarkDialog(request.selectedText);
    sendResponse({ success: true });
  } else if (request.action === 'navigateToBookmark') {
    navigateToBookmark(request.bookmark);
    sendResponse({ success: true });
  }
});

// Initialize
console.log('AI Chat Bookmarks extension loaded on', detectPlatform());
