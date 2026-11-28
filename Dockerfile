FROM node:24 AS dependency-builder

WORKDIR /usr/src/build

COPY . .

RUN npm ci


FROM dependency-builder AS application-builder

ARG SKIP_BUILD

RUN if [ "$SKIP_BUILD" = "true" ]; then echo "SKIP BUILD"; else npm run build; fi

FROM dependency-builder AS production-dependency-builder

# then we remove all dependencies we no longer need
RUN npm prune --omit=dev


FROM node:24-slim AS final

# Create app directory
WORKDIR /usr/src/app

# Copy app source
COPY --from=application-builder /usr/src/build/build /usr/src/app/build
COPY --from=application-builder /usr/src/build/server-build /usr/src/app/server-build
COPY --from=production-dependency-builder /usr/src/build/node_modules /usr/src/app/node_modules
COPY --from=production-dependency-builder  /usr/src/build/package.json /usr/src/app/package.json
COPY --from=production-dependency-builder  /usr/src/build/package-lock.json /usr/src/app/package-lock.json

ARG NODE_ENV="production"
ENV NODE_ENV="production"

EXPOSE 3000

CMD [ "node", "server-build/index.js" ]
