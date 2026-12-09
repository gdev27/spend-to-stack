FROM node:22-alpine
WORKDIR /app
COPY proxy/server.mjs proxy/server.mjs
ENV HOST=0.0.0.0
ENV PORT=8787
EXPOSE 8787
CMD ["node", "proxy/server.mjs"]
