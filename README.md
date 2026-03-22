# Article Reader v2 (Voice)

A Chrome extension that reads article text aloud with voice commands and intelligent pause/resume capabilities.

## Features

- 🔊 **Text-to-Speech Reading** — Reads article content naturally, sentence by sentence
- 🎤 **Wake Word Voice Control** — Say "Hey Claude" to activate voice commands
- ⏸ **Smart Pause/Resume** — Pause and resume from the exact sentence you left off (not paragraph start)
- ⏭️ **Skip Sections** — Move to the next paragraph with a voice command
- ❓ **Ask Questions** — Ask Claude questions about the article content
- 🚀 **Auto-Advance** — Automatically continues reading paragraph after paragraph
- 🎛️ **Customizable Voice** — Choose voice type and speech rate

## Requirements

- Chrome browser (version 114+)
- [Anthropic API key](https://console.anthropic.com) (free to create)
- Microphone (for voice commands)

## Setup

### 1. Load the Extension in Chrome

1. Clone or download this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable **"Developer mode"** (toggle in top right corner)
4. Click **"Load unpacked"**
5. Select the `article-reader-v2` folder

### 2. Get Your API Key

1. Visit [console.anthropic.com](https://console.anthropic.com)
2. Sign up for a free account (if needed)
3. Go to the API keys section
4. Create a new API key
5. Copy the key (starts with `sk-ant-`)

### 3. Add Your API Key to the Extension

1. Click the Article Reader extension icon in Chrome
2. In the sidepanel that opens, locate the **"API Key"** input field
3. Paste your API key
4. The key is stored locally in Chrome (never sent to anyone except Anthropic)

## Usage

### Reading Articles

1. Navigate to any article in Chrome
2. Click the Article Reader extension icon
3. The extension extracts the article text
4. Click **"▶ Start Reading"** to begin
5. The extension reads automatically, moving to the next paragraph when done

### Voice Commands

First, say **"Hey Claude"** to activate the mic (you'll see a red indicator 🔴)

Then say one of these commands:

| Command | What it does |
|---------|-------------|
| `pause` | Pause reading |
| `resume` | Resume from where you paused (sentence-level precision) |
| `skip` | Jump to the next paragraph |
| `question` | Ask a question about the article (Claude will answer) |

**Example:**
```
You: "Hey Claude pause"
Extension: [pauses reading]

You: "Hey Claude resume"
Extension: [resumes from the exact sentence it stopped at]

You: "Hey Claude question"
Extension: "What's your question?"
You: "What is the main point of this article?"
Extension: [answers your question]
```

### Manual Controls

- **▶ Start Reading** — Begin reading the article
- **⏸ Pause** — Pause the reading
- **Ask a question** — Opens text input to ask about the article
- **🎤 Mic** — Toggle always-on voice command mode (red dot = listening)

## Settings

Click the settings icon ⚙️ to adjust:

- **Voice** — Choose a male or female voice
- **Speech Rate** — Slow down or speed up the reading

## Troubleshooting

### "Mic access denied" Error

1. Go to Chrome settings: `Settings → Privacy and security → Site settings → Microphone`
2. Find the Article Reader extension or the article's website
3. Change permission to **"Allow"**
4. Refresh the extension and try again

### "Hey Claude" Not Detected

- Make sure your microphone is working and not muted (both in Chrome and OS settings)
- Speak clearly
- The extension must be open in a tab for voice commands to work
- Try clicking the 🎤 button first to activate voice mode

### Article Not Loading

- Make sure the website has readable article text (not a paywall or login-only content)
- Refresh the page
- Try a different article

### Speech Sounds Robotic or Skips Text

- Try a different voice in settings
- Some Chrome voices work better than others
- Try adjusting the speech rate

## Known Limitations

- Paywalled articles won't load (the extension can only read publicly visible text)
- Some websites with complex layouts may extract text imperfectly
- Voice recognition works best in English
- The extension only works while the tab is open (it doesn't run in the background)

## Privacy

- Your API key is stored **only locally in Chrome** (encrypted)
- Article text is sent only to Anthropic's API (for questions feature)
- No tracking or analytics
- Your reading history is not stored

## Contributing

Found a bug or want to suggest a feature? Feel free to open an issue or submit a pull request!

## License

MIT License — feel free to use and modify
