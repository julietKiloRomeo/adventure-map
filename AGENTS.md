# AGENTS.md: Project Constitution for AI Assistants

## Tooling Standards

- Use `uv` for all Python environment management. Install dependencies with `uv add` and run Python commands with `uv run ...` (e.g., `uv run pytest`).
- Use `npm` for JavaScript tooling.
- Run Python tests with `pytest`; run frontend tests with Jest/React Testing Library and Playwright for E2E/tablet coverage.
- Lint Python with `ruff` and JavaScript/TypeScript with `Prettier`.

## Architectural Preferences

- Keep as much application logic as possible in the Python/FastAPI backend.
- Prefer SQLite during development; keep the door open for PostgreSQL or Mongo later.

## Workflow Requirements

- For new functionality, start by adding tests and confirm with the user before implementing.
- All new UI components must maintain at least 80% coverage on critical paths via Jest + RTL.
- After every code change: run linters with auto-fix (ruff, Prettier as appropriate), run the relevant test suites, then create a clean commit.

## Touch & Tablet Enhancements

- Gesture work should provide strong touch UX, including haptic + visual feedback cues when items enter a drag-ready state.
- Quick help access must be reachable via a question-mark control on tablet layouts.
