# One image for every cloud: AWS ECS / App Runner / EKS, GCP Cloud Run / GKE, or any Docker host.
# Configuration comes only from environment variables (see .env.example).
#
#   docker build -t verdant-api .
#   docker run --env-file .env -p 4000:4000 verdant-api
#   docker run --env-file .env verdant-api npm run db:migrate   # one-off migration task

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=4000 \
    LOG_FORMAT=json
WORKDIR /app
# tini: correct signal handling so SIGTERM triggers our graceful shutdown.
RUN apk add --no-cache tini
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
COPY scripts ./scripts
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/health/ready" >/dev/null || exit 1
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/server.js"]
