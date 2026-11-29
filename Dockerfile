# The build output is platform independent, so it is built once on the build platform.
FROM --platform=$BUILDPLATFORM node:24 AS application-builder

WORKDIR /usr/src/build

COPY package.json package-lock.json ./
COPY patches ./patches
RUN npm ci

COPY . .
RUN npm run build


# Production dependencies contain native modules (sharp), so they are installed for the target platform.
FROM node:24-slim AS production-dependencies

WORKDIR /usr/src/build

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts


FROM node:24-slim AS final

WORKDIR /usr/src/app

COPY --from=application-builder /usr/src/build/build ./build
COPY --from=application-builder /usr/src/build/server-build ./server-build
COPY --from=production-dependencies /usr/src/build/node_modules ./node_modules
COPY package.json package-lock.json ./

ENV NODE_ENV="production"

EXPOSE 3000

CMD [ "node", "server-build/index.js" ]
