# ==============================================================================
# AI Arena: one image, one container, one Go process
# ==============================================================================
#   docker compose up -d --build     then open http://localhost:8080/
#
# Why rebuilds are cheap. Every model is built in its OWN stage, with its own
# cache chain:
#
#   FROM ${NODE_IMAGE} AS m-<id>
#   COPY <id>/package.json <id>/package-lock.json  ->  npm ci
#   COPY <id>/                                     ->  npm run build
#
# Stages do not depend on each other, so changing one model cannot invalidate any
# other model, whichever position it sits in this file. Editing the dashboard, a
# doc or the Caddyfile rebuilds no model at all. npm's download cache lives in a
# BuildKit cache mount shared by every model, so an npm ci that does have to run
# stays quick.
#
# Adding a model: copy one stage block below, add one COPY --from line to the
# runtime stage, then register it in aggregator/models.json (PORT_RULES.md).
# The Go server discovers models from the directories under /srv/models at
# startup, so there is no per-model port or route config to keep in sync.
# ==============================================================================

ARG NODE_IMAGE=node:24-bookworm-slim
ARG GO_IMAGE=golang:1.24-alpine
ARG RUNTIME_IMAGE=alpine:3.20

# ==============================================================================
# Stage per model: static bundle into /out
# ==============================================================================
# 5101  gemini-3.7-flash
FROM ${NODE_IMAGE} AS m-gemini-3.7-flash
WORKDIR /src
COPY gemini-3.7-flash/package.json gemini-3.7-flash/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-3.7-flash/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5102  gemini-3.8-flash
FROM ${NODE_IMAGE} AS m-gemini-3.8-flash
WORKDIR /src
COPY gemini-3.8-flash/package.json gemini-3.8-flash/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-3.8-flash/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5103  deepseek-v4.1-flash-coreweave
FROM ${NODE_IMAGE} AS m-deepseek-v4.1-flash-coreweave
WORKDIR /src
COPY deepseek-v4.1-flash-coreweave/package.json deepseek-v4.1-flash-coreweave/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY deepseek-v4.1-flash-coreweave/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5104  deepseek-v4.1-flash-freebuff
FROM ${NODE_IMAGE} AS m-deepseek-v4.1-flash-freebuff
WORKDIR /src
COPY deepseek-v4.1-flash-freebuff/package.json deepseek-v4.1-flash-freebuff/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY deepseek-v4.1-flash-freebuff/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5105  deepseek-v4-flash-0731-coreweave
FROM ${NODE_IMAGE} AS m-deepseek-v4-flash-0731-coreweave
WORKDIR /src
COPY deepseek-v4-flash-0731-coreweave/package.json deepseek-v4-flash-0731-coreweave/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY deepseek-v4-flash-0731-coreweave/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5106  glm-5.2-coreweave
FROM ${NODE_IMAGE} AS m-glm-5.2-coreweave
WORKDIR /src
COPY glm-5.2-coreweave/package.json glm-5.2-coreweave/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY glm-5.2-coreweave/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5107  glm-5.3-flash-coreweave
FROM ${NODE_IMAGE} AS m-glm-5.3-flash-coreweave
WORKDIR /src
COPY glm-5.3-flash-coreweave/package.json glm-5.3-flash-coreweave/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY glm-5.3-flash-coreweave/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5108  glm-5.3-flash-freebuff
FROM ${NODE_IMAGE} AS m-glm-5.3-flash-freebuff
WORKDIR /src
COPY glm-5.3-flash-freebuff/package.json glm-5.3-flash-freebuff/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY glm-5.3-flash-freebuff/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5109  mimo-v2.6-flash
FROM ${NODE_IMAGE} AS m-mimo-v2.6-flash
WORKDIR /src
COPY mimo-v2.6-flash/package.json mimo-v2.6-flash/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY mimo-v2.6-flash/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5110  muse-spark-1.3-opencode
FROM ${NODE_IMAGE} AS m-muse-spark-1.3-opencode
WORKDIR /src
COPY muse-spark-1.3-opencode/package.json muse-spark-1.3-opencode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY muse-spark-1.3-opencode/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5111  claude-sonnet-4.6-antigravity
FROM ${NODE_IMAGE} AS m-claude-sonnet-4.6-antigravity
WORKDIR /src
COPY claude-sonnet-4.6-antigravity/package.json claude-sonnet-4.6-antigravity/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-sonnet-4.6-antigravity/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5112  claude-opus-4.6-antigravity
FROM ${NODE_IMAGE} AS m-claude-opus-4.6-antigravity
WORKDIR /src
COPY claude-opus-4.6-antigravity/package.json claude-opus-4.6-antigravity/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-opus-4.6-antigravity/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5113  gpt-6-luna-codex
FROM ${NODE_IMAGE} AS m-gpt-6-luna-codex
WORKDIR /src
COPY gpt-6-luna-codex/package.json gpt-6-luna-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-6-luna-codex/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5114  gpt-5.6-luna-codex
FROM ${NODE_IMAGE} AS m-gpt-5.6-luna-codex
WORKDIR /src
COPY gpt-5.6-luna-codex/package.json gpt-5.6-luna-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-5.6-luna-codex/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5115  opus-5.5-cursor
FROM ${NODE_IMAGE} AS m-opus-5.5-cursor
WORKDIR /src
COPY opus-5.5-cursor/package.json opus-5.5-cursor/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY opus-5.5-cursor/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5116  grok-4.7-cursor
FROM ${NODE_IMAGE} AS m-grok-4.7-cursor
WORKDIR /src
COPY grok-4.7-cursor/package.json grok-4.7-cursor/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY grok-4.7-cursor/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5117  space-bunny-cline
FROM ${NODE_IMAGE} AS m-space-bunny-cline
WORKDIR /src
COPY space-bunny-cline/package.json space-bunny-cline/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY space-bunny-cline/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5118  longcat-2.5-opencode
FROM ${NODE_IMAGE} AS m-longcat-2.5-opencode
WORKDIR /src
COPY longcat-2.5-opencode/package.json longcat-2.5-opencode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY longcat-2.5-opencode/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

FROM ${NODE_IMAGE} AS m-gpt-6.1-sol-codex
WORKDIR /src
COPY gpt-6.1-sol-codex/package.json gpt-6.1-sol-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-6.1-sol-codex/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5120  gpt-6-astra-codex
FROM ${NODE_IMAGE} AS m-gpt-6-astra-codex
WORKDIR /src
COPY gpt-6-astra-codex/package.json gpt-6-astra-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-6-astra-codex/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5121  glm-5.3-flash-zcode
FROM ${NODE_IMAGE} AS m-glm-5.3-flash-zcode
WORKDIR /src
COPY glm-5.3-flash-zcode/package.json glm-5.3-flash-zcode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY glm-5.3-flash-zcode/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5122  ling-3.1-flash-opencode
FROM ${NODE_IMAGE} AS m-ling-3.1-flash-opencode
WORKDIR /src
COPY ling-3.1-flash-opencode/package.json ling-3.1-flash-opencode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY ling-3.1-flash-opencode/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5123  fledge-alpha-opencode
FROM ${NODE_IMAGE} AS m-fledge-alpha-opencode
WORKDIR /src
COPY fledge-alpha-opencode/package.json fledge-alpha-opencode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY fledge-alpha-opencode/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5124  claude-haiku-5.5-claude
FROM ${NODE_IMAGE} AS m-claude-haiku-5.5-claude
WORKDIR /src
COPY claude-haiku-5.5-claude/package.json claude-haiku-5.5-claude/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-haiku-5.5-claude/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5125  claude-sonnet-5.5-claude
FROM ${NODE_IMAGE} AS m-claude-sonnet-5.5-claude
WORKDIR /src
COPY claude-sonnet-5.5-claude/package.json claude-sonnet-5.5-claude/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-sonnet-5.5-claude/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5126  claude-opus-5.5-claude
FROM ${NODE_IMAGE} AS m-claude-opus-5.5-claude
WORKDIR /src
COPY claude-opus-5.5-claude/package.json claude-opus-5.5-claude/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-opus-5.5-claude/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5127  kimi-k3-workbuddy
FROM ${NODE_IMAGE} AS m-kimi-k3-workbuddy
WORKDIR /src
COPY kimi-k3-workbuddy/package.json kimi-k3-workbuddy/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY kimi-k3-workbuddy/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5128  gemini-4-argon-antigravity
FROM ${NODE_IMAGE} AS m-gemini-4-argon-antigravity
WORKDIR /src
COPY gemini-4-argon-antigravity/package.json gemini-4-argon-antigravity/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-argon-antigravity/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5129  glm-5.3-codebuddy
FROM ${NODE_IMAGE} AS m-glm-5.3-codebuddy
WORKDIR /src
COPY GLM-5.3-Codebuddy/package.json GLM-5.3-Codebuddy/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY GLM-5.3-Codebuddy/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5130  kimi-k2.8-codebuddy
FROM ${NODE_IMAGE} AS m-kimi-k2.8-codebuddy
WORKDIR /src
COPY Kimi-K2.8-Codebuddy/package.json Kimi-K2.8-Codebuddy/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY Kimi-K2.8-Codebuddy/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5131  deepseek-v4.1-flash-1017-dsh
FROM ${NODE_IMAGE} AS m-deepseek-v4.1-flash-1017-dsh
WORKDIR /src
COPY deepseek-v4.1-flash-1017-dsh/package.json deepseek-v4.1-flash-1017-dsh/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY deepseek-v4.1-flash-1017-dsh/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5132  glm-5.3-zcode
FROM ${NODE_IMAGE} AS m-glm-5.3-zcode
WORKDIR /src
COPY glm-5.3-zcode/package.json glm-5.3-zcode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY glm-5.3-zcode/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5133  kimi-k3.1-pro-workbuddy
FROM ${NODE_IMAGE} AS m-kimi-k3.1-pro-workbuddy
WORKDIR /src
COPY kimi-k3.1-pro-workbuddy/package.json kimi-k3.1-pro-workbuddy/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY kimi-k3.1-pro-workbuddy/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5134  gpt-6.1-terra-codex
FROM ${NODE_IMAGE} AS m-gpt-6.1-terra-codex
WORKDIR /src
COPY gpt-6.1-terra-codex/package.json gpt-6.1-terra-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-6.1-terra-codex/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5135  hy3-workbuddy  (Pocket World — Three.js floating-island diorama)
FROM ${NODE_IMAGE} AS m-hy3-workbuddy
WORKDIR /src
COPY hy3-workbuddy/package.json hy3-workbuddy/package-lock.json ./
# Puppeteer is a dev-only artifact used by the headless verification harness; its
# Chromium download is unnecessary for the production build, so skip it to keep
# the image build fast and offline-friendly.
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY hy3-workbuddy/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5136  deepseek-v4.1-flash-1017-coreweave  (Pocket World — Three.js floating-island diorama)
FROM ${NODE_IMAGE} AS m-deepseek-v4.1-flash-1017-coreweave
WORKDIR /src
COPY deepseek-v4.1-flash-1017-coreweave/package.json deepseek-v4.1-flash-1017-coreweave/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY deepseek-v4.1-flash-1017-coreweave/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/
# 5137  muse-spark-1.3-muse  (Pocket World - Three.js floating-island diorama)
FROM ${NODE_IMAGE} AS m-muse-spark-1.3-muse
WORKDIR /src
COPY muse-spark-1.3-muse/package.json muse-spark-1.3-muse/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY muse-spark-1.3-muse/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5138  hy-4-workbuddy  (Pocket World - hand-built floating-island diorama)
FROM ${NODE_IMAGE} AS m-hy-4-workbuddy
WORKDIR /src
COPY hy-4-workbuddy/package.json hy-4-workbuddy/package-lock.json ./
# Puppeteer is dev-only (headless verification). Its Chromium download is not
# needed to produce the static bundle.
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY hy-4-workbuddy/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5139  claude-fable-5.2-claude  (Pocket World - floating island, weather + day cycle)
FROM ${NODE_IMAGE} AS m-claude-fable-5.2-claude
WORKDIR /src
COPY claude-fable-5.2-claude/package.json claude-fable-5.2-claude/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-fable-5.2-claude/ ./
RUN npm run build \
 && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5140  gemini-4-carbon-coarena  (Pocket World - floating island diorama)
FROM ${NODE_IMAGE} AS m-gemini-4-carbon-coarena
WORKDIR /src
COPY gemini-4-carbon-coarena/package.json gemini-4-carbon-coarena/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-carbon-coarena/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5141  gemini-4-hydrogen-antigraivty  (Pocket World - floating island, time of day + weather)
FROM ${NODE_IMAGE} AS m-gemini-4-hydrogen-antigraivty
WORKDIR /src
COPY gemini-4-hydrogen-antigraivty/package.json gemini-4-hydrogen-antigraivty/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-hydrogen-antigraivty/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5142  gemini-4-hydrogen-web  (Pocket World - procedural Three.js floating-island diorama)
FROM ${NODE_IMAGE} AS m-gemini-4-hydrogen-web
WORKDIR /src
COPY gemini-4-hydrogen-web/package.json gemini-4-hydrogen-web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-hydrogen-web/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5143  gemini-4-argon-web  (Pocket World - Three.js island diorama)
FROM ${NODE_IMAGE} AS m-gemini-4-argon-web
WORKDIR /src
COPY gemini-4-argon-web/package.json gemini-4-argon-web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-argon-web/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5144  orchestrator-argon-antigravity  (Pocket World - Argon orchestrating Antigravity)
FROM ${NODE_IMAGE} AS m-orchestrator-argon-antigravity
WORKDIR /src
COPY orchestrator-argon-antigravity/package.json orchestrator-argon-antigravity/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY orchestrator-argon-antigravity/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5145  gpt-6.2-sol-codex  (Pocket World - Three.js floating island, day cycle + weather)
FROM ${NODE_IMAGE} AS m-gpt-6.2-sol-codex
WORKDIR /src
COPY gpt-6.2-sol-codex/package.json gpt-6.2-sol-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-6.2-sol-codex/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5146  gemini-4-neon-web  (Pocket World - Gemini 4 Neon)
FROM ${NODE_IMAGE} AS m-gemini-4-neon-web
WORKDIR /src
COPY gemini-4-neon-web/package.json gemini-4-neon-web/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-neon-web/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5147  gemini-4-neon-antigravity  (Pocket World - Gemini 4 Neon, Antigravity take)
FROM ${NODE_IMAGE} AS m-gemini-4-neon-antigravity
WORKDIR /src
COPY gemini-4-neon-antigravity/package.json gemini-4-neon-antigravity/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-neon-antigravity/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5148  gpt-6.2-astra-codex  (Pocket World - Three.js floating island, Willowmere)
FROM ${NODE_IMAGE} AS m-gpt-6.2-astra-codex
WORKDIR /src
COPY gpt-6.2-astra-codex/package.json gpt-6.2-astra-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-6.2-astra-codex/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5153  gpt-6.3-astra-codex  (Pocket World - Three.js floating island, Pine Hollow)
FROM ${NODE_IMAGE} AS m-gpt-6.3-astra-codex
WORKDIR /src
COPY gpt-6.3-astra-codex/package.json gpt-6.3-astra-codex/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gpt-6.3-astra-codex/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

# 5149  hy4-flash-workbuddy  (Pocket World - procedural floating-island diorama)
FROM ${NODE_IMAGE} AS m-hy4-flash-workbuddy
WORKDIR /src
COPY hy4-flash-workbuddy/package.json hy4-flash-workbuddy/package-lock.json ./
# puppeteer-core is dev-only (verify.mjs uses a system Chromium); no download
# happens during npm ci, but the flag keeps the build deterministic anyway.
ENV PUPPETEER_SKIP_DOWNLOAD=true
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY hy4-flash-workbuddy/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5150  glm-5.4-zcode  (Pocket World - procedural floating-island diorama)
FROM ${NODE_IMAGE} AS m-glm-5.4-zcode
WORKDIR /src
COPY glm-5.4-zcode/package.json glm-5.4-zcode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY glm-5.4-zcode/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5151  qwen4-35b-a3b-local  (Pocket World - procedural floating-island diorama)
FROM ${NODE_IMAGE} AS m-qwen4-35b-a3b-local
WORKDIR /src
COPY qwen4-35b-a3b-local/package.json ./
RUN --mount=type=cache,target=/root/.npm npm install --prefer-offline --no-audit --no-fund
COPY qwen4-35b-a3b-local/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5152  muse-ember-1.1-opencode  (Pocket World - procedural floating-island diorama)
FROM ${NODE_IMAGE} AS m-muse-ember-1.1-opencode
WORKDIR /src
COPY muse-ember-1.1-opencode/package.json muse-ember-1.1-opencode/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY muse-ember-1.1-opencode/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# ==============================================================================
# Stage: the console (React + Astryx), built to plain static files
# ==============================================================================
# models.json stays at aggregator/models.json (arena.sh reads it there); the
# build copies it next to index.html so the server can serve /models.json.
FROM ${NODE_IMAGE} AS m-aggregator
WORKDIR /src
COPY aggregator/package.json aggregator/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY aggregator/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# ==============================================================================
# Stage: the runtime server, a single static Go binary (server/main.go).
# Replaces Caddy + supervisord + one busybox httpd per model.
# ==============================================================================
FROM ${GO_IMAGE} AS server
WORKDIR /src
COPY server/go.mod server/main.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/arena-server .


# ==============================================================================
# Runtime: one Go process serving the console and every model
# ==============================================================================

# 5154  deepseek-v4.1-flash-1214-claude-code-max  (Pocket World - Three.js floating island)
FROM ${NODE_IMAGE} AS m-deepseek-v4.1-flash-1214-claude-code-max
WORKDIR /src
COPY deepseek-v4.1-flash-1214-claude-code-max/package.json deepseek-v4.1-flash-1214-claude-code-max/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY deepseek-v4.1-flash-1214-claude-code-max/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5155  gemini-4-helium-agy-xhigh  (Pocket World - Three.js floating island)
FROM ${NODE_IMAGE} AS m-gemini-4-helium-agy-xhigh
WORKDIR /src
COPY gemini-4-helium-agy-xhigh/package.json gemini-4-helium-agy-xhigh/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY gemini-4-helium-agy-xhigh/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5156  claude-opus-5.6-medium  (Pocket World - Three.js floating island)
FROM ${NODE_IMAGE} AS m-claude-opus-5.6-medium
WORKDIR /src
COPY claude-opus-5.6-medium/package.json claude-opus-5.6-medium/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-opus-5.6-medium/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5157  claude-sonnet-5.6-high  (Pocket World - Three.js floating island)
FROM ${NODE_IMAGE} AS m-claude-sonnet-5.6-high
WORKDIR /src
COPY claude-sonnet-5.6-high/package.json claude-sonnet-5.6-high/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY claude-sonnet-5.6-high/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5158  kimi-k3.2-flash  (Pocket World - Three.js floating island)
FROM ${NODE_IMAGE} AS m-kimi-k3.2-flash
WORKDIR /src
COPY kimi-k3.2-flash/package.json kimi-k3.2-flash/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY kimi-k3.2-flash/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/


# 5159  hy4.1-flash  (Pocket World - procedural floating-island diorama)
FROM ${NODE_IMAGE} AS m-hy4.1-flash
WORKDIR /src
COPY hy4.1-flash/package.json hy4.1-flash/package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit --no-fund
COPY hy4.1-flash/ ./
RUN npm run build \
  && rm -rf /out && mkdir -p /out && cp -a dist/. /out/

FROM ${RUNTIME_IMAGE}

COPY --from=server /out/arena-server /usr/local/bin/arena-server
COPY --from=m-gemini-3.7-flash /out /srv/models/gemini-3.7-flash
COPY --from=m-gemini-3.8-flash /out /srv/models/gemini-3.8-flash
COPY --from=m-deepseek-v4.1-flash-coreweave /out /srv/models/deepseek-v4.1-flash-coreweave
COPY --from=m-deepseek-v4.1-flash-freebuff /out /srv/models/deepseek-v4.1-flash-freebuff
COPY --from=m-deepseek-v4-flash-0731-coreweave /out /srv/models/deepseek-v4-flash-0731-coreweave
COPY --from=m-glm-5.2-coreweave /out /srv/models/glm-5.2-coreweave
COPY --from=m-glm-5.3-flash-coreweave /out /srv/models/glm-5.3-flash-coreweave
COPY --from=m-glm-5.3-flash-freebuff /out /srv/models/glm-5.3-flash-freebuff
COPY --from=m-mimo-v2.6-flash /out /srv/models/mimo-v2.6-flash
COPY --from=m-muse-spark-1.3-opencode /out /srv/models/muse-spark-1.3-opencode
COPY --from=m-claude-sonnet-4.6-antigravity /out /srv/models/claude-sonnet-4.6-antigravity
COPY --from=m-claude-opus-4.6-antigravity /out /srv/models/claude-opus-4.6-antigravity
COPY --from=m-gpt-6-luna-codex /out /srv/models/gpt-6-luna-codex
COPY --from=m-gpt-5.6-luna-codex /out /srv/models/gpt-5.6-luna-codex
COPY --from=m-opus-5.5-cursor /out /srv/models/opus-5.5-cursor
COPY --from=m-grok-4.7-cursor /out /srv/models/grok-4.7-cursor
COPY --from=m-space-bunny-cline /out /srv/models/space-bunny-cline
COPY --from=m-longcat-2.5-opencode /out /srv/models/longcat-2.5-opencode
COPY --from=m-gpt-6.1-sol-codex /out /srv/models/gpt-6.1-sol-codex
COPY --from=m-gpt-6-astra-codex /out /srv/models/gpt-6-astra-codex
COPY --from=m-glm-5.3-flash-zcode /out /srv/models/glm-5.3-flash-zcode
COPY --from=m-ling-3.1-flash-opencode /out /srv/models/ling-3.1-flash-opencode
COPY --from=m-fledge-alpha-opencode /out /srv/models/fledge-alpha-opencode
COPY --from=m-claude-haiku-5.5-claude /out /srv/models/claude-haiku-5.5-claude
COPY --from=m-claude-sonnet-5.5-claude /out /srv/models/claude-sonnet-5.5-claude
COPY --from=m-claude-opus-5.5-claude /out /srv/models/claude-opus-5.5-claude
COPY --from=m-kimi-k3-workbuddy /out /srv/models/kimi-k3-workbuddy
COPY --from=m-gemini-4-argon-antigravity /out /srv/models/gemini-4-argon-antigravity
COPY --from=m-glm-5.3-codebuddy /out /srv/models/glm-5.3-codebuddy
COPY --from=m-kimi-k2.8-codebuddy /out /srv/models/kimi-k2.8-codebuddy
COPY --from=m-deepseek-v4.1-flash-1017-dsh /out /srv/models/deepseek-v4.1-flash-1017-dsh
COPY --from=m-glm-5.3-zcode /out /srv/models/glm-5.3-zcode
COPY --from=m-kimi-k3.1-pro-workbuddy /out /srv/models/kimi-k3.1-pro-workbuddy
COPY --from=m-gpt-6.1-terra-codex /out /srv/models/gpt-6.1-terra-codex
COPY --from=m-hy3-workbuddy /out /srv/models/hy3-workbuddy
COPY --from=m-deepseek-v4.1-flash-1017-coreweave /out /srv/models/deepseek-v4.1-flash-1017-coreweave
COPY --from=m-muse-spark-1.3-muse /out /srv/models/muse-spark-1.3-muse
COPY --from=m-hy-4-workbuddy /out /srv/models/hy-4-workbuddy
COPY --from=m-claude-fable-5.2-claude /out /srv/models/claude-fable-5.2-claude
COPY --from=m-gemini-4-carbon-coarena /out /srv/models/gemini-4-carbon-coarena
COPY --from=m-gemini-4-hydrogen-antigraivty /out /srv/models/gemini-4-hydrogen-antigraivty
COPY --from=m-gemini-4-hydrogen-web /out /srv/models/gemini-4-hydrogen-web
COPY --from=m-gemini-4-argon-web /out /srv/models/gemini-4-argon-web
COPY --from=m-orchestrator-argon-antigravity /out /srv/models/orchestrator-argon-antigravity
COPY --from=m-gpt-6.2-sol-codex /out /srv/models/gpt-6.2-sol-codex
COPY --from=m-gpt-6.2-astra-codex /out /srv/models/gpt-6.2-astra-codex
COPY --from=m-gpt-6.3-astra-codex /out /srv/models/gpt-6.3-astra-codex
COPY --from=m-gemini-4-neon-web /out /srv/models/gemini-4-neon-web
COPY --from=m-gemini-4-neon-antigravity /out /srv/models/gemini-4-neon-antigravity
COPY --from=m-hy4-flash-workbuddy /out /srv/models/hy4-flash-workbuddy
COPY --from=m-glm-5.4-zcode /out /srv/models/glm-5.4-zcode
COPY --from=m-qwen4-35b-a3b-local /out /srv/models/qwen4-35b-a3b-local
COPY --from=m-muse-ember-1.1-opencode /out /srv/models/muse-ember-1.1-opencode
COPY --from=m-deepseek-v4.1-flash-1214-claude-code-max /out /srv/models/deepseek-v4.1-flash-1214-claude-code-max
COPY --from=m-gemini-4-helium-agy-xhigh /out /srv/models/gemini-4-helium-agy-xhigh
COPY --from=m-claude-sonnet-5.6-high /out /srv/models/claude-sonnet-5.6-high
COPY --from=m-claude-opus-5.6-medium /out /srv/models/claude-opus-5.6-medium
COPY --from=m-kimi-k3.2-flash /out /srv/models/kimi-k3.2-flash
COPY --from=m-hy4.1-flash /out /srv/models/hy4.1-flash

# The console's built output. docker-compose.yml mounts aggregator/dist over it
# during development, so `npm run build` in aggregator/ is enough to refresh.
COPY --from=m-aggregator /out /srv/aggregator

# The only port that leaves the container (compose publishes 8080 -> 8080).
EXPOSE 8080

CMD ["/usr/local/bin/arena-server"]
