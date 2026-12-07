# Stage 1: Build stage (TypeScript compiler & devDependencies stay out of final runtime image)
FROM node:22.21-bookworm-slim AS builder

WORKDIR /app

# Copy lockfiles first so Docker reuses the dependency layer when only source code changes
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY tsconfig.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# Stage 2: Slim non-root runtime stage
FROM node:22.21-bookworm-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production \
    AGENT_HOST=0.0.0.0 \
    AGENT_PORT=8080 \
    AGENT_DATA_DIR=/app/data

# Prepare writable data directory for built-in non-root user `node` (uid 1000)
RUN mkdir -p /app/data/runs && chown -R node:node /app

COPY --from=builder --chown=node:node /app/package.json ./
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist

USER node
EXPOSE 8080

CMD ["node", "dist/index.js"]
