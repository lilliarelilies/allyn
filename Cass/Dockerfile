FROM debian:bookworm-slim AS speech
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl cmake ninja-build g++ git
WORKDIR /build
RUN curl --fail --location --retry 3 https://codeload.github.com/ggml-org/whisper.cpp/tar.gz/refs/tags/v1.8.2 -o src.tgz && \
    echo 'bcee25589bb8052d9e155369f6759a05729a2022d2a8085c1aa4345108523077  src.tgz' | sha256sum -c - && \
    tar -xzf src.tgz && \
    sed -i '/vad_ctx_params = whisper_vad_default_context_params();/a\        vad_ctx_params.n_threads = 1;' whisper.cpp-1.8.2/src/whisper.cpp && \
    grep -q 'vad_ctx_params.n_threads = 1;' whisper.cpp-1.8.2/src/whisper.cpp && \
    cmake -G Ninja -S whisper.cpp-1.8.2 -B out -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_SERVER=OFF -DCMAKE_BUILD_TYPE=Release && \
    cmake --build out --target whisper-cli -j 2
WORKDIR /models
RUN curl -fsSL --retry 3 https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin -o ggml-base-q5_1.bin && \
    echo '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898  ggml-base-q5_1.bin' | sha256sum -c - && \
    curl -fsSL --retry 3 https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin -o vad.bin && \
    echo '29940d98d42b91fbd05ce489f3ecf7c72f0a42f027e4875919a28fb4c04ea2cf  vad.bin' | sha256sum -c -

FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY --from=speech /build/out/bin/whisper-cli /usr/local/bin/whisper-cli
COPY --from=speech /models /opt/whisper
COPY --from=speech /build/whisper.cpp-1.8.2/LICENSE /opt/whisper/LICENSE-whisper.cpp
COPY *.js *.json ./
COPY allyn-rosa.png allyn-livro.png ./
ENV MALLOC_ARENA_MAX=2
USER node
RUN npm test
CMD ["node","index.js"]
