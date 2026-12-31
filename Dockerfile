
FROM node:24-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

RUN npm run build

FROM node:24-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080
ENV HOSTNAME=0.0.0.0

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/next.config.ts ./next.config.ts
# next.config.ts names this file (images.loaderFile). The server checks it
# exists when it starts and stops if it does not, so it has to be here even
# though its code is already inside .next. scripts/check-runtime-image.mjs
# starts the site with exactly the paths copied in this stage.
COPY --from=builder /app/lib/image-loader.ts ./lib/image-loader.ts

EXPOSE 8080

CMD ["./node_modules/.bin/next", "start", "-p", "8080", "-H", "0.0.0.0"]
