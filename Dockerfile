# FROM node:22-alpine
FROM node:22-slim

WORKDIR /app

COPY package*.json ./

RUN npm cache clean --force \
    && npm install --legacy-peer-deps --no-audit --no-fund

COPY . .

EXPOSE 3000

CMD ["npm", "run", "start"]