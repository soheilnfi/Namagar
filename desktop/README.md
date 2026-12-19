# Namagar desktop

The web app in its own window (Electron). Install and run:

    cd desktop && npm install && NAMAGAR_URL=http://localhost:3300 npm start

Build installers with `npm run dist`. Signing the installers (Apple Developer ID, Windows code-signing
certificate) needs certificates in the company's name — not done yet.
Without installing anything, the web app can also be installed from Chrome/Edge as a desktop app (PWA).
