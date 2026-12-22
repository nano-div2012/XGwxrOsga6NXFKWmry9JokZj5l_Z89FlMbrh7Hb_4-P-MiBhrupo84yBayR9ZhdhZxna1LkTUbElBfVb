FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY . .
VOLUME ["/app/data"]
EXPOSE 3000
CMD ["node", "server.js"]
