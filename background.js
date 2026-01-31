// Background script for AI Chat Bookmarks extension

// Create context menu when extension is installed
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "bookmarkText",
    title: "Закрепить как закладку",
    contexts: ["selection"]
  });
});

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "bookmarkText") {
    // Send message to content script to handle bookmark creation
    chrome.tabs.sendMessage(tab.id, {
      action: "createBookmark",
      selectedText: info.selectionText
    });
  }
});

// Listen for messages from content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "saveBookmark") {
    saveBookmark(request.bookmark);
    sendResponse({ success: true });
  } else if (request.action === "getBookmarks") {
    getBookmarks().then(bookmarks => {
      sendResponse({ bookmarks });
    });
    return true; // Required for async response
  } else if (request.action === "deleteBookmark") {
    (async () => {
      await deleteBookmark(request.id);
      sendResponse({ success: true });
    })();
    return true; // важно для async sendResponse
  } else if (request.action === "navigateToBookmarkFromPopup") {
    // Handle navigation request from popup
    navigateToBookmarkInBackground(request.bookmark, request.tabId, request.currentUrl);
    sendResponse({ success: true });
  } else if (request.action === "navigateToBookmarkFromSidepanel") {
  navigateToBookmarkInBackground(request.bookmark, request.tabId, request.currentUrl);
  sendResponse({ success: true });
  } else if (request.action === "bookmarkNavigationStatus") {
  // просто ретранслируем всем страницам расширения (side panel поймает)
  chrome.runtime.sendMessage(request);
  sendResponse({ success: true });
}
});

// Save bookmark to storage
async function saveBookmark(bookmark) {
  const result = await chrome.storage.local.get(['bookmarks']);
  const bookmarks = result.bookmarks || [];
  
  // Add unique ID and timestamp
  bookmark.id = Date.now().toString();
  bookmark.createdAt = new Date().toISOString();
  
  bookmarks.push(bookmark);
  await chrome.storage.local.set({ bookmarks });
  
  console.log('Bookmark saved:', bookmark);
}

// Get all bookmarks from storage
async function getBookmarks() {
  const result = await chrome.storage.local.get(['bookmarks']);
  return result.bookmarks || [];
}

// Delete bookmark by ID
async function deleteBookmark(id) {
  const result = await chrome.storage.local.get(['bookmarks']);
  const bookmarks = result.bookmarks || [];

  const filteredBookmarks = bookmarks.filter(b => b.id !== id);
  await chrome.storage.local.set({ bookmarks: filteredBookmarks });

  console.log('Bookmark deleted:', id);
}

// Navigate to bookmark (runs in background, persists after popup closes)
function navigateToBookmarkInBackground(bookmark, tabId, currentUrl) {
  console.log('🚀 Background navigation started for tab:', tabId);

  // Check if we're on the same page
  const isSamePage = currentUrl === bookmark.url ||
                     currentUrl.startsWith(bookmark.url.split('?')[0]);

  if (isSamePage) {
    console.log('✓ Same page, sending immediate navigation message');
    // Same page, just scroll to bookmark
    chrome.tabs.sendMessage(tabId, {
      action: 'navigateToBookmark',
      bookmark: bookmark
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('❌ Failed to send message:', chrome.runtime.lastError);
      } else {
        console.log('✓ Navigation message sent successfully');
      }
    });
  } else {
    console.log('🔄 Different page, navigating to:', bookmark.url);
    // Different page, navigate first then scroll
    chrome.tabs.update(tabId, { url: bookmark.url }, () => {
      // Wait for page to load using smart detection
      waitForPageLoadInBackground(tabId, bookmark);
    });
  }
}

// Wait for page to fully load before navigating (runs in background)
function waitForPageLoadInBackground(tabId, bookmark, maxAttempts = 20) {
  let attempts = 0;
  let navigationSent = false;

  const checkAndNavigate = () => {
    attempts++;

    chrome.tabs.get(tabId, (tab) => {
      if (chrome.runtime.lastError) {
        console.error('❌ Tab error:', chrome.runtime.lastError);
        return;
      }

      console.log('📍 [Background] Waiting for page load - Tab status:', tab.status, 'Attempt:', attempts);

      // Check if page is fully loaded
      if (tab.status === 'complete' && !navigationSent) {
        navigationSent = true;
        console.log('✅ [Background] Page loaded, waiting for dynamic content...');

        // Give extra time for dynamic content to render (3 seconds for AI chat pages)
        setTimeout(() => {
          console.log('🔍 [Background] Sending navigation message...');
          chrome.tabs.sendMessage(tabId, {
            action: 'navigateToBookmark',
            bookmark: bookmark
          }, (response) => {
            if (chrome.runtime.lastError) {
              console.error('❌ [Background] Navigation error:', chrome.runtime.lastError);

              // Retry once more after another 2 seconds
              setTimeout(() => {
                console.log('🔄 [Background] Retrying navigation message...');
                chrome.tabs.sendMessage(tabId, {
                  action: 'navigateToBookmark',
                  bookmark: bookmark
                }, (response2) => {
                  if (chrome.runtime.lastError) {
                    console.error('❌ [Background] Retry failed:', chrome.runtime.lastError);
                  } else {
                    console.log('✅ [Background] Navigation message sent on retry');
                  }
                });
              }, 2000);
            } else {
              console.log('✅ [Background] Navigation message sent successfully');
            }
          });
        }, 3000); // 3 seconds for dynamic content
      } else if (attempts < maxAttempts && !navigationSent) {
        // Retry after 500ms
        setTimeout(checkAndNavigate, 500);
      } else if (!navigationSent) {
        console.error('⏱️ [Background] Page load timeout after', attempts, 'attempts');
        navigationSent = true;

        // Try anyway as last resort
        console.log('🔄 [Background] Attempting navigation anyway...');
        chrome.tabs.sendMessage(tabId, {
          action: 'navigateToBookmark',
          bookmark: bookmark
        }, (response) => {
          if (chrome.runtime.lastError) {
            console.error('❌ [Background] Last resort navigation failed:', chrome.runtime.lastError);
          }
        });
      }
    });
  };

  // Start checking immediately
  checkAndNavigate();
}

chrome.action.onClicked.addListener(async (tab) => {
  await chrome.sidePanel.open({ tabId: tab.id });
});