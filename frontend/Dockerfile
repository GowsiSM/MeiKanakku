# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS build
ARG VITE_API_BASE=""
ENV VITE_API_BASE=${VITE_API_BASE}

WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM nginx:1.27-alpine AS runtime
LABEL org.opencontainers.image.title="MeiKanakku Frontend" \
      org.opencontainers.image.description="React + TypeScript + Tailwind SPA served by unprivileged Nginx" \
      org.opencontainers.image.source="https://github.com/GowsiSM/MeiKanakku"

RUN rm -rf /usr/share/nginx/html/* /etc/nginx/conf.d/*

COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist /usr/share/nginx/html
RUN chmod 644 /etc/nginx/nginx.conf && \
    chmod -R a+rX /usr/share/nginx/html

USER 101:101
EXPOSE 8080

HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/healthz"]

CMD ["nginx", "-g", "daemon off;"]
