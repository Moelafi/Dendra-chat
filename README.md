<div align="center">
<img src="frontend/public/favicon.svg" width="72" alt="Dendra logo" />

# Dendra

**A chat app for thinking in branches, not in one long scroll.** 🌳

Highlight any part of a reply and ask about it in a side branch, without derailing the main conversation. Bookmark the bits worth coming back to.
Sign in with your ChatGPT account, and your chats are stored only on your Mac.

<img src="https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React 19" />
<img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
<img src="https://img.shields.io/badge/💾_IndexedDB-FFCA28?style=for-the-badge" alt="IndexedDB" />
<img src="https://img.shields.io/badge/Electron-47848F?style=for-the-badge&logo=electron&logoColor=white" alt="Electron" />

</div>

<!-- Add a screenshot or short GIF here, e.g. ![Dendra](docs/screenshot.png) -->

---

## 🤯 The problem

Chat apps are linear. Real thinking isn't.

You ask a question, get a long answer, and three paragraphs in there's a term you don't understand. In a normal chat you have two bad options:

- **Ask about it inline.** The tangent buries the main thread. Ten messages later you're scrolling up trying to find where you left off, and the model's context is cluttered with side discussions.
- **Open a new chat.** You lose all the context, so you have to re-explain everything, and now your thinking is scattered across tabs.

Long answers also make good ideas hard to find again. The one sentence you cared about is somewhere in a wall of text from an hour ago.

## 🌿 How Dendra solves it

Dendra treats a conversation as a **tree** instead of a list.

- 🌱 **Branch from any snippet.** Select text in a reply and choose *Ask about this*. Your question opens in a new branch that already knows the whole conversation up to that point, quoted snippet included. The main thread stays clean.
- 🚪 **Stay or jump in.** *Ask & open* (<kbd>Enter</kbd>) takes you into the branch. *Ask & stay* (<kbd>⌘</kbd> + <kbd>Enter</kbd>) lets it answer in the background while you keep reading.
- 🪜 **Branches of branches.** Branch from a branch as deep as you like. A breadcrumb shows where you are (*Main › Branch › Sub-branch*), and Back / Forward work like in a browser.
- 🔖 **Bookmarks with colours and notes.** Highlight a sentence and save it with a colour tag and an optional note. Bookmarks are painted right on the text and collected in a side panel you can search and filter by colour. Click one to jump straight back to that exact sentence.
- 📑 **Your messages as a table of contents.** The *Messages* tab lists every message you've sent in the chat, across all branches. Click one to jump to it.
- ✂️ **Close branches you're done with.** Delete a branch (and its sub-branches) from the breadcrumb, with undo.

## 🔒 Your data stays on your machine

Dendra has **no servers, no database in the cloud and no accounts of its own.** It's just an app on your Mac and your own ChatGPT account.

- 🔑 **Sign in with ChatGPT.** You sign in with your own ChatGPT account. Dendra never sees your password and doesn't need an API key.
- 🛰️ **Nothing in the middle.** Messages go straight from your Mac to OpenAI under your account, the same way ChatGPT itself works. No Dendra server ever sees them, and neither does anyone else.
- 💾 **All chats live on your Mac**, in the app's IndexedDB (via [idb](https://github.com/jakearchibald/idb)): conversations, branches, messages and bookmarks. Nothing is synced or uploaded anywhere.
- 🎯 **The model only sees what it needs.** Each request sends just the path from the start of the conversation to the message being answered, not your other branches or other chats.
- 🛡️ **Sign-in tokens are locked away.** They stay in Electron's main process, encrypted with the macOS Keychain (`safeStorage`) under `~/Library/Application Support/Dendra/`. The interface only ever sees your session status and the text of replies.
- 🗑️ **Deleting is really deleting.** Remove a chat or branch and it's gone from local storage.

Because storage is local, deleting the app's data folder erases your chats. There's no cloud copy.

## 🚀 Running it

Dendra is a macOS desktop app built with Electron. It reaches the model with **Sign in with ChatGPT**, so you need a **ChatGPT Plus or Pro** plan. There's no API key to set up and no server to run.

**Needs:** macOS 14+, Node 22.12+.

```bash
git clone https://github.com/Moelafi/Dendra-chat.git
cd Dendra-chat
(cd frontend && npm install)
cd desktop
npm install
npm run dev
```

`npm run dev` starts the frontend dev server if it isn't already running, builds the Electron main process and opens the Dendra window. Click **Continue with ChatGPT**, sign in in your browser and allow plan usage. You can check your usage or sign out from the account menu at the bottom of the sidebar.

> 💡 If `npm run dev` starts Electron as plain Node, your terminal has `ELECTRON_RUN_AS_NODE` set (VS Code's terminal does this). The dev script removes it for the Electron process, but launching Electron another way may need `unset ELECTRON_RUN_AS_NODE`.

### 📦 Build an installer

```bash
(cd frontend && npm install)
cd desktop
npm install
npm run dist        # Mac with Apple Silicon → desktop/release/Dendra-<version>-arm64.dmg
```

Pick the command for the computer you're building for:

| Command | Builds | For |
| --- | --- | --- |
| `npm run dist` (or `dist:mac`) | `Dendra-<version>-arm64.dmg` | Macs with Apple Silicon (M1 and later) |
| `npm run dist:mac-intel` | `Dendra-<version>-x64.dmg` | Intel Macs |
| `npm run dist:mac-universal` | `Dendra-<version>-universal.dmg` | Any Mac (one larger file) |
| `npm run dist:win` | `Dendra-<version>-x64-setup.exe` | Most Windows PCs |
| `npm run dist:win-arm` | `Dendra-<version>-arm64-setup.exe` | Windows on ARM |
| `npm run dist:all` | all of the above except universal | Everything at once |

Each command builds the frontend, bundles it into the app and packages it with [electron-builder](https://www.electron.build) into `desktop/release/`. It empties `release/` first, so to get several installers, use `dist:all` instead of running the commands one after another. Windows installers can be built on a Mac; no Windows machine or Wine needed.

The installers aren't signed:

- **macOS** will block the app the first time you open it (signing and notarizing need an Apple Developer account). Open it once, then click **Open Anyway** under **System Settings → Privacy & Security**.
- **Windows** SmartScreen may warn that the app is from an unknown publisher. Click **More info → Run anyway**. The installer sets Dendra up for the current user, with Start menu and desktop shortcuts.

> ⚠️ Dendra is developed and tested on macOS. The Windows installer builds, but the app hasn't been tried on Windows yet.

## 📜 License

Dendra's own code is [MIT](LICENSE).

The sign-in uses OpenAI's Sign in with ChatGPT SDK (`@siwc/local`). It isn't published on npm, so it's vendored unmodified in [`desktop/vendor/siwc-local`](desktop/vendor/siwc-local). It's under OpenAI's **noncommercial** DevKit license: fine for personal and open-source apps that run on your own machine, not for a paid product.
