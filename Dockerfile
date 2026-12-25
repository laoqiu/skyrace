FROM node:22-alpine
ENV NODE_ENV=production HOST_BIND=0.0.0.0 PORT=8787 DATA_DIR=/data
WORKDIR /srv/sky
RUN mkdir -p /data && chown node:node /data
COPY --chown=node:node LICENSE ./
COPY --chown=node:node licenses/ licenses/
COPY --chown=node:node web/dist/ web/dist/
COPY --chown=node:node node_modules/@jitl/ node_modules/@jitl/
COPY --chown=node:node node_modules/quickjs-emscripten/ node_modules/quickjs-emscripten/
COPY --chown=node:node node_modules/quickjs-emscripten-core/ node_modules/quickjs-emscripten-core/
COPY --chown=node:node engine.js station.js strategy.js arena-worker.cjs ./
COPY --chown=node:node racers/ racers/
COPY --chown=node:node platform/ platform/
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s CMD ["node","-e","fetch('http://127.0.0.1:8787/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","platform/server.cjs"]
