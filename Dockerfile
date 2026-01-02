## Multi-stage build: build React frontend, then run FastAPI with uv

# 1) Build frontend
FROM node:20-bookworm AS frontend-builder
WORKDIR /app

# Install JS deps
COPY package*.json ./
RUN npm ci

# Build Vite app (needs index.html + frontend/*)
COPY . .
RUN npm run build


# 2) Python runtime with uv
FROM ghcr.io/astral-sh/uv:python3.12-bookworm AS runtime
WORKDIR /app

# Recommended uv envs
ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Copy Python project files and sync deps (locked)
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev

# Copy backend code and built frontend
COPY backend ./backend
COPY --from=frontend-builder /app/dist ./dist

# Data directory (bind-mounted in compose)
RUN mkdir -p /app/data

# Runtime config
ENV PORT=3000 \
    DATA_DIR=/app/data \
    STATIC_DIR=/app/dist \
    RELOAD=false \
    LOG_LEVEL=info

EXPOSE 3000

# Run via uv without activating env
CMD ["uv", "run", "python", "-m", "backend.run"]

