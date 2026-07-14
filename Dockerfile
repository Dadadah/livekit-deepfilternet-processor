FROM rust:1.97

WORKDIR /src

RUN apt update && apt install pip -y && pip install toml-cli --break-system-packages

RUN cargo install wasm-pack

ENV RUSTFLAGS="-C target-feature=+simd128,+bulk-memory,+nontrapping-fptoint,+mutable-globals"