# Directory submission worker: Playwright's image already has Chromium and
# its system libraries. Build with:
#   docker build -f worker.Dockerfile -t getlaunched-worker .
# Run it with the same environment as the web app plus OPENAI_API_KEY.
FROM mcr.microsoft.com/playwright:v1.63.0-noble

WORKDIR /app
ENV NODE_ENV=production \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
RUN corepack enable

COPY package.json pnpm-lock.yaml ./
COPY prisma ./prisma
RUN pnpm install --frozen-lockfile --prod=false

COPY tsconfig.json ./
COPY src ./src

USER pwuser
# Node itself runs as PID 1 so it gets Railway's/Docker's stop signal and
# finishes the directory in hand instead of being killed mid-form.
CMD ["node", "--import", "tsx", "src/worker/main.ts"]
