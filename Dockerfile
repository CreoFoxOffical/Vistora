FROM node:24-bookworm-slim AS build
WORKDIR /store
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /store
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 VISTORA_DATA_DIR=/var/lib/vistora PORT=3000
RUN mkdir -p /var/lib/vistora && chown node:node /var/lib/vistora
COPY --from=build --chown=node:node /store/.next ./.next
COPY --from=build /store/public ./public
COPY --from=build /store/node_modules ./node_modules
COPY --from=build /store/package.json /store/reviewer.mjs ./
USER node
VOLUME ["/var/lib/vistora"]
EXPOSE 3000
CMD ["npm","start"]
