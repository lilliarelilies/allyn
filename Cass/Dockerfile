FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3-venv ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
ENV PATH="/opt/venv/bin:$PATH"
RUN python3 -m venv /opt/venv && pip install --no-cache-dir faster-whisper==1.2.1 && python3 -c "from faster_whisper.utils import download_model; download_model('base',output_dir='/opt/whisper')"
ENV HF_HUB_OFFLINE=1
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY *.js *.json voz.py ./
USER node
RUN npm test
CMD ["node","index.js"]
