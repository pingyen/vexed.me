FROM node:22-alpine AS base

USER node

WORKDIR /app


FROM base AS dev

CMD ["/bin/sh"]


FROM base AS prod

COPY --chown=node:node package.json package-lock.json ./

RUN npm ci

COPY --chown=node:node . .

RUN npm run build

ENV NODE_ENV production

CMD ["npm", "run", "start"]
