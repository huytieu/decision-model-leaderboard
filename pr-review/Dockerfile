# Build from the repo root: docker build -f pr-review/Dockerfile .
FROM node:22-alpine
WORKDIR /app
COPY data/pricing.json ./data/pricing.json
COPY pr-review ./pr-review
ENV PORT=3000
EXPOSE 3000
CMD ["node", "pr-review/server.js"]
