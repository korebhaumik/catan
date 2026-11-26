# Deployment

1. Push this workspace to a Git repository accessible to Northflank and Vercel.
2. In Northflank, create a **Combined** service from the repository. Use
   **Dockerfile** as the build type, `/apps/server/Dockerfile` as the Dockerfile
   path, and `/` as the build context so the build can access the workspace
   packages. Set the service to one replica and disable horizontal autoscaling.
   Expose container port `8787` publicly as **HTTP**, which supports WebSocket
   upgrades, and configure an HTTP readiness check on `/health` at that port.
   Turn off automatic deployment if you want to choose when to interrupt games.
3. Confirm that `https://<backend-host>/health` returns `"ok": true`. In Vercel,
   import the repository, choose the SvelteKit preset, and set the Root Directory
   to `apps/web`. Enable **Include source files outside of the Root Directory**
   so the build can use the shared workspace packages.
4. Set the Vercel Production variable `VITE_WS_URL` to
   `wss://<backend-host>/ws` using the public hostname Northflank assigned. Deploy the
   frontend after setting the variable because Vite reads it at build time.
5. Open **Play online** on the deployed frontend. Create a room in one browser
   session, join from another, and refresh one session to check reconnect.

Restarting or redeploying the backend clears rooms and sessions. To build the
backend image locally, run `docker build -f apps/server/Dockerfile -t catan-server .`
from the repository root.

## Server configuration

Server environment variables: `PORT` (default `8787`), `HOST` (default `0.0.0.0`),
`BOT_DELAY_MS` (default `450`), `WS_COMPRESSION` (default on; set `off` to
turn off WebSocket permessage-deflate if a proxy misbehaves). The web client can point at a different server with
`VITE_WS_URL`, otherwise it derives `ws://<current host>:8787/ws`.

[Back to README](../README.md)
