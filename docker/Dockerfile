# One image recipe for every service: docker build -f docker/Dockerfile --build-arg APP=users .
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
ARG APP
RUN npx nest build $APP

# Runs `prisma migrate deploy`; needs the Prisma CLI, so it stops before pruning.
FROM build AS migrate
CMD ["npm", "run", "db:deploy"]

FROM build AS pruned
# Generated database clients live in node_modules, so keep them through the prune.
RUN cp -r node_modules/@wallet-bank /tmp/clients \
 && npm prune --omit=dev --ignore-scripts \
 && rm -rf node_modules/@wallet-bank && cp -r /tmp/clients node_modules/@wallet-bank

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production
ARG APP
COPY --from=pruned /app/node_modules ./node_modules
COPY --from=pruned /app/dist/apps/$APP ./dist
COPY --from=pruned /app/libs/contracts/proto ./libs/contracts/proto
USER node
CMD ["node", "dist/main.js"]
