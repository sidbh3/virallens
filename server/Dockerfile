FROM node:20-alpine
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY prisma ./prisma
RUN npx prisma generate
COPY . .
RUN npm run build
RUN mkdir -p /app/storage
EXPOSE 4000
CMD ["node", "dist/index.js"]
