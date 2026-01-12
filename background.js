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
    deleteBookmark(request.id);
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
