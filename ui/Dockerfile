FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build

# The API is a separate service in the parent docker-compose.yml (host port 19033).
ENV API_PROXY_TARGET=http://api:8000
EXPOSE 18033

CMD ["npx", "vite", "preview", "--host", "0.0.0.0", "--port", "18033"]
