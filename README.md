# New World

A browser real-time strategy game: four crowns land on a random island in 1532 and race to colonize it.
Gather, build, push your borders out with forts, raise bands of soldiers, and trade or ally with native nations.

## Play online

When this repository runs on a server (see below), anyone who opens the site can play:

1. Type a name and click **Host a game**.
2. Friends open the same site; your game appears under **Play with friends**. They click **Join**.
3. Click **Start game**. Empty crowns are played by the AI.

The host's browser runs the game and must stay open. The server only passes messages between players.

## Run it on your own computer

```bash
npm install
npm start
```

Then open http://localhost:8080. Other people on your network can join through your computer's address.

## Deploy to Fly.io

1. Install flyctl: https://fly.io/docs/flyctl/install/
2. Sign in: `fly auth login`
3. In this folder, create the app (keeps the existing fly.toml): `fly launch --copy-config --no-deploy`
4. Deploy: `fly deploy`

Your game is then at `https://<app-name>.fly.dev`.

### Automatic deploys from GitHub

`.github/workflows/fly-deploy.yml` deploys on every push to `main`.
Create a token with `fly tokens create deploy`, then add it to the GitHub repository under
Settings → Secrets and variables → Actions as a secret named `FLY_API_TOKEN`.

## Files

- `index.html`: the whole game (Three.js, loaded from a CDN)
- `server.js`: serves the page and relays multiplayer rooms over WebSocket
- `Dockerfile`, `fly.toml`: deployment
