# Mud to Marble

A stylized isometric 3D city builder for desktop and mobile browsers, built with Vite, TypeScript, Three.js and Tailwind CSS. Every model, texture and sound is generated in code. It runs as one Cloudflare Worker with a D1 database, and the server decides every result.

```sh
npm install
npm run build      # type-check and build to dist/
npm run dev:api    # the API and a local database, on port 8787
npm run dev        # the game with live reload, in a second terminal
npm test           # build, then test the rules and the server
npm run db:remote  # apply new migrations to the real database
npm run deploy     # build and publish to Cloudflare
```

Design decisions, assumptions and integration points are in [NOTES.md](NOTES.md).
