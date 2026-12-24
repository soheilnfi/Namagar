FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_STANDALONE=1
RUN npm run build && npm run build:jobs

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3300 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
# background jobs (bundled) and SQL migrations; pg comes from the standalone node_modules
COPY --from=build /app/dist ./jobs
COPY --from=build /app/db ./db
# the article sources and topic map, read by `node jobs/content.mjs load`
COPY --from=build /app/content ./content
EXPOSE 3300
USER node
CMD ["node", "server.js"]
