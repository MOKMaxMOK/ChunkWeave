[繁體中文](./README.md) | **English**

# Lexical Chunks

Immersive contextual reading and memory consolidation web app. Frontend-only, local-first, with no proprietary backend.

## Getting Started

```bash
npm ci
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

`dist/` can be deployed to any static hosting service. All assets are bundled locally and do not depend on external fonts or CDNs at runtime.

## First-Time Setup

1. Open **Settings & Backup → AI Connection** in the bottom-left corner.
2. Enter the Base URL, API Key, and Model Name for an OpenAI-Compatible API.
3. Optionally click **Test Connection**. Some compatible services do not support `/models`, which does not prevent direct generation.
4. Import a TXT or CSV file in **My Chunks**, or paste multi-line text directly.
5. Return to **Reading Studio**, choose a tone, article type, and length, and generate an article.

The chunk library starts completely empty on first launch and never creates sample or test data automatically. Upgrading to v2 removes legacy built-in seed chunks, sample articles, and test article records while preserving chunks you actively imported.

Your API Key and all learning data stay exclusively in the current browser's IndexedDB. Requests are sent directly from the browser to the API you specify and never pass through a Lexical Chunks server. If an API blocks browser CORS requests, switch to a supported service or a local model.

## Project Structure

```text
src/
  components/
    Sidebar.tsx        # Navigation and local state
    Topbar.tsx         # Global toolbar
    Home.tsx           # Reading studio
    Reader.tsx         # Immersive reader, highlights, text selection & generation actions
    Library.tsx        # Chunk search, filtering, and management
    Insights.tsx       # Memory insights and activity stats
    Modals.tsx         # Import, settings, backup, edit & help modals
    ui.tsx             # Base components (Modal, Toast, Spinner, etc.)
  lib/
    db.ts              # Dexie / IndexedDB data layer
    chunks.ts          # Cleaning, deduplication, meaning completion & backup
    memory.ts          # Weighted sampling, SM-2 scheduling & review settlement
    ai.ts              # Prompts, API requests, JSON fault tolerance & validation
    utils.ts           # Shared utilities
  types.ts             # Domain models
  App.tsx              # Global state and learning loop
  styles.css           # Light/dark design system and responsive layout
```

## Tone, Type, and Language

- **Tone**: Calm & Restrained, Warm & Nuanced, Witty & Sharp, Graceful & Literary, Tense & Suspenseful, Lively & Upbeat.
- **Type**: Commentary, Dialogue, Letter, Narrative, Essay, Report, Speech, Surprise Mix.
- **UI Language**: English / 繁體中文 / System. Chinese system locales default to Traditional Chinese; other or undetected locales default to English. A quick-switch menu is available in the top toolbar, and the same option is in **Settings → Appearance**.

Tone and type are injected separately into the prompt: tone controls voice and pacing, while type controls structure and format.

## Core Data Flow

```text
TXT / CSV / Paste
  → Cleaning & delimiter parsing
  → Case-normalized deduplication
  → Smart meaning completion
  → IndexedDB chunk library
  → Memory-weighted oversampling without replacement
  → AI selects 20–30 naturally fitting chunks
  → JSON article + usedChunks
  → Exact surface form verification
  → Immersive reading / blind reading / selection capture
  → Memory settlement
  → Next article
```

## Memory Weights

Sampling weights combine:

- Logarithmic urgency from days overdue;
- Difficulty boost from vague/hard and lapse counts;
- Ease Factor;
- Moderate exploration boost for new chunks.

Weighted sampling without replacement prevents the same candidate chunk from entering the candidate pool repeatedly. Settlement uses a modified SM-2 schedule:

- **Vague / Hard**: reset interval, reappear in 10 minutes, lower Ease Factor, and increase subsequent sampling weight;
- **Familiar / Good**: expand gradually to 1, 3, 6… days, up to a maximum of 365 days.

## Generation Workflow

- **Regenerate (New Context)**: locks the current candidate pool and switches the setting, topic, or style.
- **Regenerate (Improve Quality)**: locks the current candidate pool and injects negative feedback and custom reasons into the prompt.
- **Next Batch**: settles only the chunks actually used in the current article, updates memory curves, and immediately samples a new candidate pool to generate the next article.

AI responses strip Markdown code fences, extract JSON, validate `chunkId` values, verify that `matchedSurfaceForm` appears in the article, and check that the chunk count falls within the configured range. If a compatible API does not support `response_format`, the parameter is automatically removed and retried.

## Backup

Under **Settings & Backup → Data & Backup**, you can export or restore a full JSON backup containing:

- Chunk library and memory progress;
- Article history;
- Review settlement logs;
- API and reading settings.

Restoring a backup replaces current data, so export your current state first.

**Data & Backup** also supports selective local data cleanup:

- Chunk library and memory progress;
- Article history;
- Review logs;
- API and preferences.

You can check categories and click **Clear Selected**, or click **Clear All** to reset to a clean state. Destructive actions require confirmation and cannot be undone; previously downloaded backup files are unaffected.

## Privacy and Limitations

- No accounts, no tracking, and no cloud sync.
- Use JSON backups to transfer data across browsers or devices.
- Clearing browser site data deletes your local chunk library.
- This app never stores or uploads your API Key to any third party; your key is saved only in your IndexedDB and sent to the API you specify during generation.