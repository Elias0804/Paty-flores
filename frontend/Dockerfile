FROM node:22-alpine AS build

WORKDIR /workspace/frontend
COPY package*.json /workspace/
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
RUN npm run build

FROM node:22-alpine AS runtime

ENV NODE_ENV=production
WORKDIR /workspace/frontend
COPY package.json /workspace/package.json
COPY frontend/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /workspace/frontend/.next ./.next
COPY --from=build /workspace/frontend/public ./public
COPY --from=build /workspace/frontend/next.config.ts ./next.config.ts

EXPOSE 3001
CMD ["npm", "run", "start", "--", "-p", "3001"]
