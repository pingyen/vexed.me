FROM ghcr.io/puppeteer/puppeteer AS base

ENV TINI_VERSION v0.19.0

ADD https://github.com/krallin/tini/releases/download/${TINI_VERSION}/tini /tini

USER root

RUN chmod +x /tini

USER pptruser

WORKDIR /app

ENTRYPOINT ["/tini", "--"]


FROM base AS dev

CMD ["bash"]


FROM base AS prod

COPY --chown=pptruser:pptruser package.json package-lock.json ./

RUN npm ci

COPY --chown=pptruser:pptruser . .

RUN npm run build

CMD ["npm", "run", "start"]
