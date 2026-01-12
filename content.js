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

// Extract clean chat message text (without UI elements)
function extractChatMessageText(messageElement) {
  // Clone element to avoid modifying original
  const clone = messageElement.cloneNode(true);

  // Remove all UI/service elements that shouldn't be part of the message
  const selectorsToRemove = [
    '.ai-bookmark-dialog',
    '#ai-bookmark-dialog',
    'button',
    'input',
    'textarea',
    'select',
    '[role="button"]',
    '.metadata',
    '.timestamp',
    '.actions',
    '.toolbar',
    '[class*="button"]',
    '[class*="input"]',
    'script',
    'style'
  ];

  selectorsToRemove.forEach(selector => {
    try {
      clone.querySelectorAll(selector).forEach(el => el.remove());
    } catch (e) {
      // Invalid selector, skip
    }
  });

  // Get text and normalize whitespace
  let text = clone.textContent || '';

  // Normalize: replace multiple spaces/newlines with single space
  text = text.replace(/\s+/g, ' ').trim();

  return text;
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

// Find text and scroll to it - ULTRA SIMPLIFIED WITH XPATH
function findAndScrollToText(textAnchor, retryCount = 0) {
  console.log('🔍 Finding text, attempt:', retryCount + 1);

  let found = false;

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
        const exactNode = findTextNodeInElement(element, textAnchor.selectedText);

        if (exactNode) {
          console.log('🎯 Found exact text node, scrolling to precise location');
          scrollToTextNode(exactNode);
        } else {
          console.log('⚠ Exact text node not found, scrolling to container');
          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }

        highlightElement(element);
        showToast('✓ Закладка найдена');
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

    const platform = detectPlatform();
    const allContainers = getAllMessageContainers(platform);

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
            const exactNode = findTextNodeInElement(container, textAnchor.selectedText);
            if (exactNode) {
              console.log('🎯 Scrolling to exact text node');
              scrollToTextNode(exactNode);
            } else {
              container.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }

            highlightElement(container);
            showToast('✓ Закладка найдена');
            found = true;
            return;
          }
        } else {
          // No preview, just match by text
          console.log(`✅ Found match by text at container #${i}`);

          // Find exact text node
          const exactNode = findTextNodeInElement(container, textAnchor.selectedText);
          if (exactNode) {
            console.log('🎯 Scrolling to exact text node');
            scrollToTextNode(exactNode);
          } else {
            container.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }

          highlightElement(container);
          showToast('✓ Закладка найдена');
          found = true;
          return;
        }
      }
    }
  }

  // Retry if not found
  if (!found) {
    if (retryCount < 5) {
      console.log('⏳ Text not found, retrying in 1 second...');
      setTimeout(() => {
        findAndScrollToText(textAnchor, retryCount + 1);
      }, 1000);
    } else {
      console.error('❌ Text not found after', retryCount + 1, 'attempts');
      showToast('⚠ Текст не найден на странице');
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

// Compare message identifiers to find exact match
function compareMessageIdentifiers(element, savedIdentifiers) {
  let score = 0;

  // Check data attributes
  for (const [attrName, attrValue] of Object.entries(savedIdentifiers)) {
    if (attrName.startsWith('data-') && element.hasAttribute && element.hasAttribute(attrName)) {
      if (element.getAttribute(attrName) === attrValue) {
        score += 15; // Strong match
      }
    }
  }

  // Check element index
  if (savedIdentifiers.elementIndex !== undefined) {
    const parent = element.parentElement;
    if (parent) {
      const siblings = Array.from(parent.children);
      const currentIndex = siblings.indexOf(element);
      if (currentIndex === savedIdentifiers.elementIndex) {
        score += 10;
      }
    }
  }

  // Check classes
  if (savedIdentifiers.classes && element.className && typeof element.className === 'string') {
    const currentClasses = element.className.split(' ').filter(c => c.length > 0);
    const matchingClasses = savedIdentifiers.classes.filter(c => currentClasses.includes(c));
    if (matchingClasses.length > 0) {
      score += Math.min(matchingClasses.length * 2, 10);
    }
  }

  return score;
}

// Find exact text node inside element
function findTextNodeInElement(element, searchText) {
  const normalizedSearch = searchText.replace(/\s+/g, ' ').trim();

  // Use TreeWalker to find all text nodes
  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );

  let node;
  while (node = walker.nextNode()) {
    const normalizedText = node.textContent.replace(/\s+/g, ' ').trim();
    if (normalizedText.includes(normalizedSearch)) {
      return node;
    }
  }

  return null;
}

// Scroll to specific text node
function scrollToTextNode(textNode) {
  try {
    // Create a range for the text node
    const range = document.createRange();
    range.selectNodeContents(textNode);

    // Create a temporary marker element at the exact position
    const marker = document.createElement('span');
    marker.id = 'ai-bookmark-scroll-marker';
    marker.style.cssText = 'position: absolute; width: 1px; height: 1px;';

    // Insert marker at the start of the text
    range.insertNode(marker);

    // Scroll to marker - it will be at the TOP of viewport
    marker.scrollIntoView({
      behavior: 'smooth',
      block: 'start',  // Put marker at the top
      inline: 'nearest'
    });

    // Remove marker after scrolling
    setTimeout(() => {
      if (marker && marker.parentNode) {
        marker.parentNode.removeChild(marker);
      }
    }, 1000);

  } catch (e) {
    console.error('Error scrolling to text node:', e);
    // Fallback: scroll to parent element
    if (textNode.parentElement) {
      textNode.parentElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
