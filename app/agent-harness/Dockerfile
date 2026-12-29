FROM golang:1.23-alpine AS builder
WORKDIR /src
COPY go.mod ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 GOOS=linux go build -o /out/agent-harness ./cmd/server

FROM alpine:3.20
WORKDIR /app
RUN adduser -D -u 10001 harness && mkdir data && chown harness data
COPY --from=builder /out/agent-harness ./agent-harness
ENV HARNESS_HOST=0.0.0.0
USER harness
VOLUME /app/data
EXPOSE 8080
CMD ["./agent-harness"]
