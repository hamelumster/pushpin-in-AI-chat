# 🔖 AI Chat Bookmarks

Browser extension for bookmarking and navigating to specific parts of AI chat conversations.

## 🎯 Supported Platforms

- ✅ ChatGPT (chatgpt.com, chat.openai.com)
- ✅ Claude (claude.ai)
- ✅ Gemini (gemini.google.com)
- ✅ DeepSeek (chat.deepseek.com)

## ✨ Features

- **Quick Bookmarking**: Select text and create bookmarks via context menu
- **Smart Navigation**: Jump directly to bookmarked messages in long conversations
- **Auto-naming**: Automatically suggests bookmark names from selected text
- **Search**: Find bookmarks quickly with built-in search
- **Multi-platform**: Works across all major AI chat platforms
- **Visual Feedback**: Toast notifications and highlight effects
- **Dark Mode**: Supports system dark mode preferences

## 📦 Installation

### Chrome / Edge / Brave

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable "Developer mode" (toggle in top-right)
4. Click "Load unpacked"
5. Select the `ai-chat-bookmarks` folder
6. The extension is now installed!

### Firefox (Coming Soon)

Firefox version will be available soon.

## 🚀 Usage

### Creating a Bookmark

1. Open any supported AI chat (ChatGPT, Claude, Gemini, or DeepSeek)
2. Select the text you want to bookmark
3. Right-click and choose **"Закрепить как закладку"** (Bookmark this)
4. Give your bookmark a name (or use the auto-suggested name)
5. Click "Сохранить" (Save)
6. You'll see a toast notification confirming the bookmark was saved

### Using Bookmarks

1. Click the extension icon in your browser toolbar
2. You'll see a list of all your bookmarks
3. Click any bookmark to navigate to it
4. If you're on a different chat, the extension will redirect you to the correct chat first

### Searching Bookmarks

- Use the search bar at the top of the popup
- Search by bookmark name, message content, or platform name

### Deleting Bookmarks

- Click the "×" button on any bookmark in the popup
- Confirm the deletion

## 🎨 UX Highlights

- **Context Menu Integration**: Natural workflow - select text, right-click, bookmark
- **Auto-naming**: First 60 characters of selected text become the default name
- **Smart Navigation**: Handles both same-page scrolling and cross-page navigation
- **Visual Feedback**: Toast notifications, highlight animations, smooth scrolling
- **Keyboard Support**: Enter to save, Escape to cancel in bookmark dialog
- **Responsive Design**: Clean, modern interface with dark mode support

## 🛠️ Technical Details

### Architecture

- **Manifest V3**: Modern Chrome extension format
- **Content Scripts**: Inject into AI chat pages for DOM manipulation
- **Background Service Worker**: Handles context menus and storage
- **Chrome Storage API**: Persistent bookmark storage

### How It Works

1. **Text Anchoring**: Bookmarks store the selected text plus surrounding context
2. **Smart Matching**: Finds text on page using context-aware search
3. **DOM Traversal**: Uses TreeWalker API to efficiently find text nodes
4. **Platform Detection**: Automatically detects ChatGPT, Claude, Gemini, or DeepSeek

### File Structure

```
ai-chat-bookmarks/
├── manifest.json          # Extension configuration
├── background.js          # Background service worker
├── content.js            # Content script (injected into pages)
├── content.css           # Styles for bookmark dialog
├── popup.html            # Extension popup interface
├── popup.js              # Popup functionality
├── popup.css             # Popup styles
├── icons/                # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── README.md             # This file
```

## 🔧 Development

### Prerequisites

- Basic knowledge of Chrome Extension APIs
- Understanding of JavaScript, HTML, CSS

### Local Development

1. Make changes to the code
2. Go to `chrome://extensions/`
3. Click the refresh icon on the extension card
4. Test your changes

### Adding New Platforms

To add support for a new AI chat platform:

1. Add the domain to `host_permissions` in `manifest.json`
2. Add the domain to `content_scripts` matches
3. Update `detectPlatform()` in `content.js`
4. Add platform-specific selectors to `findMessageContainer()`
5. Update `extractChatId()` with the new URL pattern
6. Add platform icon/color in `popup.js` and `popup.css`

## 📝 Roadmap

- [ ] Export/import bookmarks
- [ ] Folders/tags for organization
- [ ] Color-coded bookmarks
- [ ] Keyboard shortcuts
- [ ] Sync across devices (Chrome Sync API)
- [ ] Firefox version
- [ ] Safari version

## 🐛 Known Issues

- Long conversations (500+ messages) may have slower scrolling
- Some dynamic content platforms may require page refresh after navigation
- Context matching may fail if message content changes significantly

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## 📄 License

MIT License - feel free to use, modify, and distribute.

## 🙏 Credits

Created as a solution for better navigation in long AI chat conversations.

## 📧 Support

If you encounter issues or have suggestions, please open an issue on GitHub.

---

**Note**: This extension is not affiliated with OpenAI, Anthropic, Google, or DeepSeek. It's an independent tool created to enhance user experience with AI chat platforms.
