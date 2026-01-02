Adventure Map – Specification

Overview
- graph editor to build and explore choose-your-own-adventure graphs.
- Supports pan/zoom, nodes (pages), edges (choices), annotations, and death nodes.

**User Stories**
- Parent-led creation on tablet: While reading aloud, I can quickly add choices on the selected page. I tap “Add choice”, type an action label (e.g., “eat the apple”, “throw it away”), then choose “New page” or “Link existing page”, place the node, and immediately annotate it (title, notes, death/treasure). The app suggests the next unused page number and avoids duplicates.
- Find existing page by number: When I type a page number that already exists, the app clearly offers to jump to that page, choose a different suggested number, or keep editing. Search is easy to open, highlights matches, and is simple to clear.
- Link mode for touch: I can enter a large‑target “Link” mode to create edges by tapping a source node, then a target node, and quickly add an edge label inline or in the inspector.
- Friendly undo on tablet: I can undo the last structural change via two‑finger tap and via an on‑screen Undo button. Redo is accessible next to it.
- Smart page numbering: When I add nodes, the app proposes the next available page number, warns on duplicates, and gives quick resolution options (jump, rename, or use suggested number).
- Long‑press node menu: I can long‑press a node to open a compact menu with common actions (Add choice, Delete, Mark as death/treasure, Edit notes).
- Quick revisit and jump: I can open a “Recents” list of recently edited or visited pages and jump to any of them. Search results also show a “Go to page” action.
- Focused view: I can filter/highlight the graph by search, keeping highlights after closing the search box to stay oriented.

Core Concepts
- Node: position (x,y), page (string), optional title, death flag. Nodes also have notes that can be viewed in the edit box when the node is selected.
- Edge: directed connection from node A to node B, optional action label, optional bend (quadratic control point).
- Adventure: named graph (nodes + edges) saved and loaded from the local server.

Interactions
- Pan: Space+Drag or Middle-mouse drag.
- Zoom: Mouse wheel (zooms to cursor).
- Center: C.
- Add Node: A adds a node at the cursor; if cursor is outside, adds at view center.
- Select Node: mousedown on node selects immediately.
- Drag Node: click then move to drag (group drag supported when multiple are selected).
- Box Select: drag on empty space to select multiple nodes.
- Select Edge: click (wide hit area) selects an edge.
- Create Edge: select a node, then Shift+Click another node.
- Bend Edge: select an edge to see handle; drag handle to bend; double-click the edge to reset bend.
- Page editing: with a node selected, typing digits edits the page number directly; if the number already exists on another node, a prompt offers to merge pages (rewire edges to the existing node and delete the current).
- Edge label editing: with an edge selected, free typing sets its label.
- Inline edge label prompt: after creating an edge, an inline input appears near the edge to set its label.
- Radial node menu: long‑press a node to open a small radial menu with Add choice (link from node), Delete, Mark death/treasure.
- Delete: Delete key removes selected node(s) or edge.

Annotations
- Node fields (right panel): Page number, Title, Death toggle (💀 icon and style).
- Edge field (right panel): Action label (e.g., “go north”, “run away”).

Persistence
- Draft autosave: localStorage key `adventure-map/draft` (nodes, edges, adventureId/name).
- Server saves: Named adventures via REST API.

Server API
- GET /api/adventures → list [{ id, name, updatedAt }]
- GET /api/adventures/:id → { id, name, nodes, edges, updatedAt }
- POST /api/adventures → save/update { id?, name, nodes, edges } → returns saved doc with id
- DELETE /api/adventures/:id → { ok: true }
- GET /healthz → “ok”

Rendering
- Edges rendered as straight lines or quadratic paths when bent.
- Edge labels near mid-point; edge has a thick invisible hit path to ease selection.
- Subtle material styling, shadows, and gradient background.

Keyboard Summary
- A : add node
- Shift+Click: link selected → clicked node
- Digits (while a node selected): build quick-link buffer; Enter to commit, Backspace to edit, Esc to cancel
- Space+Drag or Middle-drag: pan
- Mouse wheel: zoom
- C: center view
- Delete: delete selected

Non-goals / Notes
- Graph is not a tree; merges are allowed.
- No multi-step edge routing yet (one bend per edge).
- No multi-user sync; server is local storage only.

Changelog
