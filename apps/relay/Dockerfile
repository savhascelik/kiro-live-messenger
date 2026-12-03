FROM node:24-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json tsconfig.base.json ./
COPY scripts ./scripts
COPY packages ./packages
COPY apps ./apps
RUN npm ci --ignore-scripts
RUN npm run build -w packages/protocol && npm run build -w packages/ui && npm run build -w apps/showcase && npm run build -w apps/relay

FROM node:24-alpine
ENV NODE_ENV=production PORT=8080 HOST=0.0.0.0 SHOWCASE_DIR=/app/public RELAY_DATA_DIR=/data
WORKDIR /app
COPY --from=build /repo/apps/relay/dist/server.cjs ./server.cjs
COPY --from=build /repo/apps/showcase/dist ./public
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "server.cjs"]