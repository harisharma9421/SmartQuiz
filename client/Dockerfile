# ---- Build Stage ----
FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=$VITE_API_URL

COPY package.json package-lock.json ./
COPY client/package.json ./client/package.json
COPY server/package.json ./server/package.json

RUN npm ci --workspace=@quizpulse/client

COPY client ./client
COPY server/src/shared ./server/src/shared
RUN npm run build --workspace=@quizpulse/client

# ---- Production Stage (Non-root Nginx) ----
FROM nginxinc/nginx-unprivileged:1.27-alpine AS production

COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/client/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/ || exit 1
