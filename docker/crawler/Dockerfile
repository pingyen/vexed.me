FROM node:22-slim AS base

USER node

WORKDIR /app


FROM base AS dev

CMD ["bash"]


FROM base AS prod

COPY --chown=node:node package.json package-lock.json ./

RUN npm ci

COPY --chown=node:node . .

RUN npm run build

CMD ["npm", "run", "start"]
