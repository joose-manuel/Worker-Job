package llm

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"time"
)

const (
	maxAttempts      = 3
	maxResponseBytes = 16 << 20
	maxRetryWait     = 10 * time.Second
)

// APIError es una respuesta de error del proveedor. Body es para el registro
// interno: no debe llegar al usuario final.
type APIError struct {
	Status int
	Body   string
}

func (e *APIError) Error() string {
	return fmt.Sprintf("el proveedor respondió %d: %s", e.Status, e.Body)
}

// PostJSON envía una petición y reintenta los fallos pasajeros (red, 429 y
// 5xx). La usan tanto el chat como los embeddings.
func PostJSON(ctx context.Context, client *http.Client, url, apiKey string, in, out any) error {
	payload, err := json.Marshal(in)
	if err != nil {
		return err
	}

	var lastErr error
	for attempt := 0; attempt < maxAttempts; attempt++ {
		wait, err := postOnce(ctx, client, url, apiKey, payload, out)
		if err == nil {
			return nil
		}
		lastErr = err
		if wait < 0 || attempt == maxAttempts-1 {
			break
		}
		if wait == 0 {
			wait = time.Duration(1<<attempt) * 500 * time.Millisecond
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(min(wait, maxRetryWait)):
		}
	}
	return lastErr
}

// postOnce devuelve cuánto esperar antes de reintentar: negativo significa que
// no vale la pena, y cero que se use la espera por defecto.
func postOnce(ctx context.Context, client *http.Client, url, apiKey string, payload []byte, out any) (time.Duration, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, url, bytes.NewReader(payload))
	if err != nil {
		return -1, err
	}
	req.Header.Set("Content-Type", "application/json")
	if apiKey != "" {
		req.Header.Set("Authorization", "Bearer "+apiKey)
	}

	res, err := client.Do(req)
	if err != nil {
		if ctx.Err() != nil {
			return -1, ctx.Err()
		}
		return 0, fmt.Errorf("no se pudo conectar con el proveedor: %w", err)
	}
	defer res.Body.Close()

	body, err := io.ReadAll(io.LimitReader(res.Body, maxResponseBytes))
	if err != nil {
		if ctx.Err() != nil {
			return -1, ctx.Err()
		}
		return 0, err
	}
	if res.StatusCode != http.StatusOK {
		apiErr := &APIError{Status: res.StatusCode, Body: truncate(string(body), 500)}
		if res.StatusCode == http.StatusTooManyRequests || res.StatusCode >= 500 {
			seconds, _ := strconv.Atoi(res.Header.Get("Retry-After"))
			return time.Duration(max(seconds, 0)) * time.Second, apiErr
		}
		return -1, apiErr
	}
	if err := json.Unmarshal(body, out); err != nil {
		return -1, fmt.Errorf("respuesta ilegible del proveedor: %w", err)
	}
	return 0, nil
}

func truncate(s string, n int) string {
	if r := []rune(s); len(r) > n {
		return string(r[:n]) + "…"
	}
	return s
}
