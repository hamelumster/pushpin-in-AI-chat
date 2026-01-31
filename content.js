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
    'chatgpt': [
      '[data-message-author-role]',
      '[data-testid^="conversation-turn"]',
      '[data-message-id]',
      '.group.w-full',
      'article',
      '.text-message'
    ],
    'claude': [
      '[data-test-render-count]',
      '.font-claude-message',
      '[data-testid="user-message"]',
      '[data-testid="assistant-message"]',
      'div[class*="font-user-message"]',
      'div[class*="font-claude-message"]',
      '.whitespace-pre-wrap',
      'div[class*="message"]',
      'div.font-user-message',
      'div.font-claude-message',
      '[class*="Message"]',
      'div[class*="prose"]'
    ],
    'gemini': [
      '[data-message-index]',
      '.message-content',
      '.model-response-text',
      '.user-query',
      'message-content',
      'model-response'
    ],
    'deepseek': [
      '.message-wrapper',
      '.chat-message',
      '[class*="message"]',
      '[class*="chat"]'
    ]
  };

  const platformSelectors = selectors[platform] || [];

  // Traverse up to find message container
  while (current && current !== document.body) {
    if (current.matches) {
      // Try each selector
      for (const selector of platformSelectors) {
        try {
          if (current.matches(selector)) {
            return current;
          }
        } catch (e) {
          // Invalid selector, skip
          continue;
        }
      }
    }
    current = current.parentElement;
  }

  // Fallback: find any parent with substantial text content
  current = element;
  while (current && current !== document.body) {
    if (current.nodeType === 1) { // Element node
      const textLength = (current.textContent || '').trim().length;
      // If element has substantial text (more than 50 chars) and has some structure
      if (textLength > 50 && current.children.length > 0) {
        return current;
      }
    }
    current = current.parentElement;
  }

  return null;
}

// Create XPath for an element
function getXPath(element) {
  if (element.id) {
    return `//*[@id="${element.id}"]`;
  }

  if (element === document.body) {
    return '/html/body';
  }

  let ix = 0;
  const siblings = element.parentNode ? element.parentNode.childNodes : [];

  for (let i = 0; i < siblings.length; i++) {
    const sibling = siblings[i];
    if (sibling === element) {
      const parentPath = getXPath(element.parentNode);
      const tagName = element.tagName.toLowerCase();
      return `${parentPath}/${tagName}[${ix + 1}]`;
    }
    if (sibling.nodeType === 1 && sibling.tagName === element.tagName) {
      ix++;
    }
  }
}

// Get element by XPath
function getElementByXPath(xpath) {
  return document.evaluate(xpath, document, null, XPathResult.FIRST_ORDERED_NODE_TYPE, null).singleNodeValue;
}

// Create a unique identifier for the text location - SIMPLIFIED
function createTextAnchor(selectedText, messageElement) {
  // Normalize selected text
  const normalizedSelected = selectedText.replace(/\s+/g, ' ').trim();

  // Get XPath to the message element (most reliable anchor)
  const xpath = getXPath(messageElement);

  // Get simple text preview from the WHOLE message for verification
  const messageText = messageElement.textContent.replace(/\s+/g, ' ').trim();
  const previewLength = Math.min(200, messageText.length);
  const messagePreview = messageText.substring(0, previewLength);

  // Try to get unique attributes
  const messageId = getMessageIdentifier(messageElement);

  console.log('✅ Created text anchor:', {
    xpath: xpath.substring(0, 80) + '...',
    selectedLength: normalizedSelected.length,
    messagePreviewLength: messagePreview.length,
    hasMessageId: Object.keys(messageId).length > 0
  });

  return {
    selectedText: normalizedSelected.substring(0, 300),
    xpath: xpath, // PRIMARY anchor - XPath to message element
    messagePreview: messagePreview, // For verification
    messageId: messageId // Additional verification
  };
}

// Get unique identifier for a message element
function getMessageIdentifier(element) {
  const identifiers = {};

  // Try to find data attributes that might uniquely identify this message
  if (element.hasAttribute) {
    const attrs = element.attributes;
    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs[i];
      if (attr.name.startsWith('data-')) {
        identifiers[attr.name] = attr.value;
      }
    }
  }

  // Get element's position in parent
  const parent = element.parentElement;
  if (parent) {
    const siblings = Array.from(parent.children);
    identifiers.elementIndex = siblings.indexOf(element);
  }

  // Get classes
  if (element.className && typeof element.className === 'string') {
    identifiers.classes = element.className.split(' ').filter(c => c.length > 0);
  }

  return identifiers;
}

// Show bookmark creation dialog
function showBookmarkDialog(selectedText, messageElement) {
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
      const success = saveBookmarkData(name, selectedText, messageElement);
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

// Save bookmark data - messageElement is captured BEFORE dialog is shown
function saveBookmarkData(name, selectedText, messageElement) {
  console.log('💾 Saving bookmark with pre-captured container:', messageElement.tagName);

  const chatInfo = getChatInfo();
  const textAnchor = createTextAnchor(selectedText, messageElement);

  console.log('📍 Text anchor created:', {
    xpath: textAnchor.xpath,
    selectedTextLength: textAnchor.selectedText.length,
    messagePreviewLength: textAnchor.messagePreview.length
  });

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
      console.log('✅ Bookmark saved successfully');
    }
  });

  return true;
}

// Helper function to debug parent chain
function getParentChain(element, maxDepth = 5) {
  const chain = [];
  let current = element;
  let depth = 0;

  while (current && current !== document.body && depth < maxDepth) {
    const info = {
      tagName: current.tagName || current.nodeName,
      className: current.className || '',
      id: current.id || '',
      textLength: (current.textContent || '').length
    };

    // Add data attributes
    if (current.nodeType === 1) {
      const dataAttrs = {};
      for (const attr of (current.attributes || [])) {
        if (attr.name.startsWith('data-')) {
          dataAttrs[attr.name] = attr.value;
        }
      }
      if (Object.keys(dataAttrs).length > 0) {
        info.dataAttrs = dataAttrs;
      }
    }

    chain.push(info);
    current = current.parentElement;
    depth++;
  }

  return chain;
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
  window.__aiBookmarkLastNavId = bookmark.id;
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

function normalizeSpaces(s) {
  return (s || '').replace(/\s+/g, ' ');
}

// Собираем все текстовые узлы и "склеиваем" их в одну строку + карту индексов
function buildTextIndex(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);

  const nodes = [];
  let full = '';
  let node;

  while ((node = walker.nextNode())) {
    const text = node.nodeValue || '';
    if (!text) continue;

    const start = full.length;
    full += text; // важно: НЕ trim() здесь
    const end = full.length;

    nodes.push({ node, start, end });
  }

  return { full, nodes };
}

// Ищем строку в "склеенном" тексте, но сравнение делаем по нормализованным пробелам
function findMatchInIndexedText(index, needle) {
  const fullNorm = normalizeSpaces(index.full);
  const needleNorm = normalizeSpaces(needle).trim();

  if (!needleNorm) return null;

  const pos = fullNorm.indexOf(needleNorm);
  if (pos === -1) return null;

  // Нужно перевести pos из fullNorm в исходный index.full
  // Чтобы не усложнять, делаем поиск в исходном тексте по нескольким вариантам:
  // 1) как есть
  // 2) нормализованное needle ищем в исходном full по "мягкому" регулярному выражению пробелов
  const directPos = index.full.indexOf(needle);
  if (directPos !== -1) return { start: directPos, length: needle.length };

  // regex: пробелы/переносы в needle превращаем в \s+
  const re = new RegExp(needleNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'));
  const m = re.exec(index.full);
  if (m && typeof m.index === 'number') return { start: m.index, length: m[0].length };

  // fallback: если не нашли в исходном — используем позицию в нормализованном (будет чуть менее точно)
  return { startNorm: pos, lengthNorm: needleNorm.length, mode: 'norm' };
}

// Преобразуем глобальный индекс "start" в (textNode, offset)
function resolveNodeOffset(index, match) {
  if (!match) return null;

  // если match в исходном тексте
  if (typeof match.start === 'number') {
    const globalPos = match.start;

    for (const rec of index.nodes) {
      if (globalPos >= rec.start && globalPos <= rec.end) {
        return { node: rec.node, offset: globalPos - rec.start };
      }
    }
    return null;
  }

  // если match только в нормализованном тексте — fallback: вернём первый узел, где вообще есть needle (как раньше)
  return null;
}

// Find text and scroll to it - ULTRA SIMPLIFIED WITH XPATH
function findAndScrollToText(textAnchor, retryCount = 0) {
  console.log('🔍 Finding text, attempt:', retryCount + 1);

  let found = false;

  // Check if page has content loaded
  const platform = detectPlatform();
  const allContainers = getAllMessageContainers(platform);

  if (allContainers.length === 0 && retryCount < 10) {
    console.log('⏳ Page content not loaded yet, waiting...');
    setTimeout(() => {
      findAndScrollToText(textAnchor, retryCount + 1);
    }, 500);
    return;
  }

  // STRATEGY 1: Try to find by XPath (most reliable)
  if (textAnchor.xpath) {
    console.log('📍 Trying XPath:', textAnchor.xpath.substring(0, 80) + '...');

    const element = getElementByXPath(textAnchor.xpath);

    if (element) {
      console.log('✅ Found element by XPath!');

      // Verify it contains our text
      const elementText = element.textContent.replace(/\s+/g, ' ').trim();
      if (elementText.includes(textAnchor.selectedText)) {
        console.log('✅ Text verified in element');

        // NEW: Find exact text node inside container
        const pos = findTextPositionInElement(element, textAnchor.selectedText);

        if (pos && pos.node) {
          console.log('🎯 Found text position, scrolling precisely');
          scrollToTextPosition(pos.node, pos.offset);
        } else {
          console.log('⚠ Exact text position not found, scrolling to container');
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        highlightElement(element);
        showToast('✓ Закладка найдена');
        chrome.runtime.sendMessage({
        action: 'bookmarkNavigationStatus',
        bookmarkId: (window.__aiBookmarkLastNavId || null),
        status: 'found'
        });
        found = true;
        return;
      } else {
        console.warn('⚠ XPath found element but text not matched');
      }
    } else {
      console.warn('⚠ XPath did not find element');
    }
  }

  // STRATEGY 2: Fallback - search by text content
  if (!found) {
    console.log('🔄 Falling back to text search...');
    console.log(`📦 Found ${allContainers.length} message containers on page`);

    for (let i = 0; i < allContainers.length; i++) {
      const container = allContainers[i];
      const containerText = container.textContent.replace(/\s+/g, ' ').trim();

      // Check if container contains our selected text
      if (containerText.includes(textAnchor.selectedText)) {
        // Additional verification with message preview
        if (textAnchor.messagePreview) {
          const preview = containerText.substring(0, textAnchor.messagePreview.length);
          if (preview === textAnchor.messagePreview) {
            console.log(`✅ Found exact match by text + preview at container #${i}`);

            // Find exact text node
            const pos = findTextPositionInElement(element, textAnchor.selectedText);

            if (pos && pos.node) {
              console.log('🎯 Found text position, scrolling precisely');
              scrollToTextPosition(pos.node, pos.offset);
            } else {
              console.log('⚠ Exact text position not found, scrolling to container');
              element.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }

            highlightElement(container);
            showToast('✓ Закладка найдена');
            chrome.runtime.sendMessage({
            action: 'bookmarkNavigationStatus',
            bookmarkId: (window.__aiBookmarkLastNavId || null),
            status: 'found'
            });
            found = true;
            return;
          }
        } else {
          // No preview, just match by text
          console.log(`✅ Found match by text at container #${i}`);

          // Find exact text node
          const pos = findTextPositionInElement(element, textAnchor.selectedText);

          if (pos && pos.node) {
            console.log('🎯 Found text position, scrolling precisely');
            scrollToTextPosition(pos.node, pos.offset);
          } else {
            console.log('⚠ Exact text position not found, scrolling to container');
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }

          highlightElement(container);
          showToast('✓ Закладка найдена');
          chrome.runtime.sendMessage({
          action: 'bookmarkNavigationStatus',
          bookmarkId: (window.__aiBookmarkLastNavId || null),
          status: 'found'
          });
          found = true;
          return;
        }
      }
    }
  }

  // Retry if not found
  if (!found) {
    if (retryCount < 8) {
      const delay = retryCount < 3 ? 1000 : 2000; // First 3 attempts: 1s, then 2s
      console.log(`⏳ Text not found, retrying in ${delay/1000} second(s)...`);
      setTimeout(() => {
        findAndScrollToText(textAnchor, retryCount + 1);
      }, delay);
    } else {
      console.error('❌ Text not found after', retryCount + 1, 'attempts');
      showToast('⚠ Текст не найден на странице');
      chrome.runtime.sendMessage({
      action: 'bookmarkNavigationStatus',
      bookmarkId: (window.__aiBookmarkLastNavId || null),
      status: 'not_found'
      });
    }
  }
}

// Get all message containers on the page
function getAllMessageContainers(platform) {
  const selectors = {
    'chatgpt': '[data-message-author-role], [data-testid^="conversation-turn"], article',
    'claude': '[data-test-render-count], .font-claude-message, div[class*="font-user-message"], div[class*="font-claude-message"], div[class*="message"], [class*="Message"], div[class*="prose"]',
    'gemini': '[data-message-index], .message-content, .model-response-text',
    'deepseek': '.message-wrapper, .chat-message'
  };

  const selector = selectors[platform];
  if (!selector) {
    console.warn('Unknown platform, using fallback selector');
    return Array.from(document.querySelectorAll('div')).filter(el => {
      const textLength = (el.textContent || '').trim().length;
      return textLength > 50 && el.children.length > 0;
    });
  }

  try {
    const elements = Array.from(document.querySelectorAll(selector));
    // Remove duplicates by keeping unique elements
    const uniqueElements = [];
    const seen = new Set();
    for (const el of elements) {
      if (!seen.has(el)) {
        seen.add(el);
        uniqueElements.push(el);
      }
    }
    return uniqueElements;
  } catch (e) {
    console.error('Error querying selectors:', e);
    return [];
  }
}

// Find exact text node inside element
function findTextPositionInElement(element, searchText) {
  const index = buildTextIndex(element);
  const match = findMatchInIndexedText(index, searchText);

  const resolved = resolveNodeOffset(index, match);
  if (resolved) return resolved;

  // fallback старого поведения: найти любой узел, где встречается нормализованный текст
  const normalizedSearch = normalizeSpaces(searchText).trim();
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT, null, false);

  let node;
  while ((node = walker.nextNode())) {
    const t = normalizeSpaces(node.textContent);
    if (t.includes(normalizedSearch)) {
      // попробуем найти смещение внутри узла
      const local = t.indexOf(normalizedSearch);
      return { node, offset: Math.max(0, local) };
    }
  }

  return null;
}


// Scroll to specific text node
function scrollToTextPosition(textNode, offset = 0) {
  try {
    const range = document.createRange();

    // ставим курсор в конкретную позицию текста
    const safeOffset = Math.min(Math.max(offset, 0), (textNode.nodeValue || '').length);
    range.setStart(textNode, safeOffset);
    range.setEnd(textNode, safeOffset);

    const marker = document.createElement('span');
    marker.id = 'ai-bookmark-scroll-marker';
    marker.style.cssText = 'display:inline-block;width:1px;height:1px;';

    range.insertNode(marker);

    marker.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
      inline: 'nearest'
    });

    setTimeout(() => {
      marker.remove();
    }, 1200);

  } catch (e) {
    console.error('Error scrolling to text position:', e);
    if (textNode?.parentElement) {
      textNode.parentElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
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
    // CRITICAL: Capture selection and container BEFORE showing dialog
    const selection = window.getSelection();
    if (!selection.rangeCount) {
      showToast('⚠ Не удалось получить выделение');
      sendResponse({ success: false });
      return;
    }

    const range = selection.getRangeAt(0);
    const startContainer = range.commonAncestorContainer;

    console.log('📌 Capturing selection before dialog:', {
      selectedText: request.selectedText.substring(0, 50),
      startContainer: startContainer,
      platform: detectPlatform()
    });

    // Find message container from ORIGINAL selection
    let messageElement = findMessageContainer(startContainer);

    // Fallback: parent traversal
    if (!messageElement) {
      console.warn('Container not found by findMessageContainer, trying traversal...');
      let current = startContainer;
      while (current && current !== document.body) {
        if (current.nodeType === 1) {
          const textLength = (current.textContent || '').trim().length;
          if (textLength > request.selectedText.length + 50) {
            messageElement = current;
            console.log('✓ Found container by traversal:', current.tagName);
            break;
          }
        }
        current = current.parentElement;
      }
    }

    if (!messageElement) {
      console.error('❌ Could not find message container');
      console.error('Parent chain:', getParentChain(startContainer, 10));
      showToast('⚠ Не удалось определить сообщение');
      sendResponse({ success: false });
      return;
    }

    console.log('✅ Found message container:', messageElement);

    // Now show dialog and pass the captured container
    showBookmarkDialog(request.selectedText, messageElement);
    sendResponse({ success: true });
  } else if (request.action === 'navigateToBookmark') {
    navigateToBookmark(request.bookmark);
    sendResponse({ success: true });
  }
});

// Initialize
console.log('AI Chat Bookmarks extension loaded on', detectPlatform());
