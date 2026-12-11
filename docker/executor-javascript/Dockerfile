# Minimal sandboxed JavaScript/Node.js runner image
FROM node:22.20-alpine

# Remove unnecessary network tools if present
RUN apk del --no-cache curl wget 2>/dev/null || true

# Ensure non-root sandbox user exists (node user is UID 1000 in official image)
WORKDIR /workspace

USER node

CMD ["node", "/workspace/solution.js"]