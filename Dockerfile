# MCP server for Glama and other registries: stdio, no dependencies.
FROM node:22-alpine
WORKDIR /app
COPY package.json index.js ./
COPY bin ./bin
COPY data ./data
ENTRYPOINT ["node", "bin/mcp.js"]
