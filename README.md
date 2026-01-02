Adventure Map

FastAPI + React + Tailwind implementation of the choose‑your‑own‑adventure graph editor described in SPEC.md.

Run
- Backend (FastAPI via uv):
  - Install uv (pick one):
    - Linux/macOS: `curl -Ls https://astral.sh/uv/install.sh | sh`
    - Or with pipx: `pipx install uv`
  - Create env and install deps:
    - `uv venv`
    - `uv pip install -r backend/requirements.txt`
  - Start API server (port 3033):
    - `PORT=3033 LOG_LEVEL=info uv run python -m backend.run`
  - Health: open `http://localhost:3033/healthz` → `ok`
- Frontend (Vite + React + Tailwind via CDN):
  - Install Node.js 20.19+ (or 22.12+). Install deps: `npm install`
  - Start dev server: `npm run dev`
  - Open: `http://localhost:5173` (proxy to FastAPI on port 3033 is configured)

API
- GET `/api/adventures` → list [{ id, name, updatedAt }]
- GET `/api/adventures/:id` → { id, name, nodes, edges, updatedAt }
- POST `/api/adventures` → save/update { id?, name, nodes, edges } → returns saved doc with id
- DELETE `/api/adventures/:id` → { ok: true }
- POST `/api/edge-log` with { sourceId, targetId } → logs an `edge_created` event
- GET `/healthz` → `ok`

Config
- Port: `PORT=3001 uv run python -m backend.run`
- Data directory: `DATA_DIR=/path/to/folder uv run python -m backend.run` (default is `./data`)
- Log level: `LOG_LEVEL=debug uv run python -m backend.run`

Health/Debug
- Health endpoint: `http://localhost:3033/healthz` should return `ok`.
- Logs:
  - File log: `data/server.log` (automatically created under `DATA_DIR`).
- Edge logging (created via editor interactions):
  - Client posts `POST /api/edge-log` with `{ sourceId, targetId }`.
  - Server writes an `edge_created` entry to logs.
- Check if port is taken:
  - macOS/Linux: `lsof -i :3033` or `ss -ltnp 'sport = :3033'`

Troubleshooting
- “Problem loading page” / “Connection was reset”:
  - Ensure server is running and listening: `uv run python -m backend.run` and look for “Uvicorn running on …”.
  - Try a different port: `PORT=3001 uv run python -m backend.run`.
  - Hit `http://localhost:3033/healthz` and check `data/server.log` for lines.
  - Confirm you’re opening via Vite server URL (not `index.html` from disk), so API calls work.
- Permissions writing data:
  - Default data dir is `./data` inside the project. Change with `DATA_DIR` if needed.
  - Ensure the directory is writable by your user. The server will create it if missing.

Keyboard/Mouse
- A: add node at cursor (fallback to view center if pointer is outside)
- Shift+Click: link selected → clicked node
- Digits while a node is selected: edits the page number directly (duplicates are blocked with a friendly message)
  - If the page number already exists on another node, a prompt offers to merge pages: all edges are rewired to the existing node and the current node is deleted.
- Space+Drag or Middle‑drag: pan
- Mouse wheel: zoom (zooms to cursor)
- C: center view
- Delete: delete selected node(s) or edge
- Select edge to show bend handle; drag to bend; double‑click edge to reset
- /: open search; type page numbers, titles, or edge labels. Enter to close the box (keeps highlights). Esc closes or clears the search.
 - Ctrl+Z: undo last structural change (add/link/delete/drag/bend)
 - Long‑press a node (or right‑click) to open a radial menu: Add choice (link from node), Delete, Mark death/treasure.
 - After creating an edge, an inline label input appears near it.

Touch
- Tap the "+" button to arm add mode. The next tap places a node.
- If a single node is selected when "+" is tapped, the next tap places a node and links it from the selected node.
- While "+" is armed and a node is selected, tapping another existing node creates an edge between them (no new node).
- Drag on background to pan.
- A Delete button appears when a node or edge is selected; tap to delete the selection.
- Pinch with two fingers to zoom in/out. The zoom anchors to your pinch midpoint and pans as you move.
- Tap the Search button to open the search box.
 - Two-finger tap: undo last structural change.
 - Long-press a node to open a radial menu (Add choice, mark death/treasure, delete).
 - After creating an edge, an inline input appears near it to set the edge label.
- Tap the ? Help button in the header any time to reopen the Quick Tips overlay and refresh yourself on tablet gestures.

Notes
- Tailwind is provided via the Play CDN in `index.html` for an easy start. You can convert to a PostCSS‑based setup later if desired.
- Box selection is implemented. Drag a rectangle on empty space to select multiple nodes.

## Docker

Build and run the full app (API + built frontend) in containers.

- Build image:
  - `docker compose build`
- Start (serves on http://localhost:8080):
  - `docker compose up -d`
- View logs:
  - `docker compose logs -f`
- Stop:
  - `docker compose down`

Data persistence
- The compose file bind‑mounts `./data` into the container at `/app/data`.
- Your adventures and server log are saved under the local `data/` folder.

Config (env)
- `PORT`: container listening port (default 3000; published as 8080 on host)
- `DATA_DIR`: data path inside container (default `/app/data`)
- `STATIC_DIR`: built frontend path (default `/app/dist`)
- `RELOAD`: set `false` in production (default `false` in compose)
- `LOG_LEVEL`: `info` (default) | `debug` | `warning` | `error`

Rebuild after code changes
- `docker compose up -d --build`

Direct Docker (optional)
- Build: `docker build -t adventure-map:latest .`
- Run: `docker run -d --name adventure-map -p 8080:3000 -v $(pwd)/data:/app/data adventure-map:latest`

### Remote Deployment

Deploy to another server you can SSH into. Two easy approaches:

- SSH Docker context (build and run remotely from your dev machine)
  - Prereqs on remote: install Docker Engine and the Compose plugin; verify `docker --version` and `docker compose version` on the remote.
  - Create context on your dev machine: `docker context create adventure-remote --docker "host=ssh://<user>@<host>"`
  - Use it: `docker context use adventure-remote` (or one‑off: `DOCKER_HOST=ssh://<user>@<host> docker compose ...`).
  - Build and start on the remote: `docker compose up -d --build`.
  - Verify: `docker compose ps`, `docker compose logs -f`, then open `http://<host>:8080`.
  - Bind‑mount note: the compose file uses `./data:/app/data`. With a remote context, this resolves to an absolute path string from your local machine and is applied on the remote, which can be awkward. Prefer an override to set a clear remote path:
    - Create `docker-compose.override.yml`:
      ```
      services:
        app:
          volumes:
            - /srv/adventure-map/data:/app/data
          # Optional: publish port 80 instead of 8080
          # ports:
          #   - "80:3000"
      ```
    - Run with both: `docker compose -f docker-compose.yml -f docker-compose.override.yml up -d --build`.

- Manual copy and run on remote (simple and explicit)
  - Copy the project: `rsync -av --delete --exclude node_modules --exclude .venv --exclude dist . <user>@<host>:/opt/adventure-map/`.
  - SSH in: `ssh <user>@<host>` then `cd /opt/adventure-map`.
  - Create data dir (if using default bind mount): `mkdir -p data`.
  - Build and start: `docker compose up -d --build`.
  - Open `http://<host>:8080`.

Tips
- Keep `RELOAD=false` in production; compose already sets it.
- To change the published port, edit `ports` in `docker-compose.yml` or set an override.
- For internet‑facing deployments, consider putting Nginx/Caddy in front and enabling TLS; the container listens on `3000` internally.
