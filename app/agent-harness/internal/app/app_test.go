package app_test

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"worker-job/agent-harness/internal/api"
	"worker-job/agent-harness/internal/app"
	"worker-job/agent-harness/internal/config"
)

const key = "clave-de-prueba-solo-para-los-tests"

// Recorre la API completa con un proveedor de mentira.
func TestAPICompleta(t *testing.T) {
	provider := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, _ := io.ReadAll(r.Body)
		if r.URL.Path == "/embeddings" {
			var in struct{ Input []string }
			_ = json.Unmarshal(body, &in)
			data := []map[string]any{}
			for i := range in.Input {
				data = append(data, map[string]any{"index": i, "embedding": []float32{1, 0}})
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"data": data})
			return
		}
		if strings.Contains(string(body), "caete") {
			w.WriteHeader(400)
			_, _ = io.WriteString(w, "detalle interno del proveedor")
			return
		}
		if !strings.Contains(string(body), `"role":"tool"`) {
			_, _ = io.WriteString(w, `{"choices":[{"message":{"tool_calls":[{"id":"1","function":{"name":"rag_search","arguments":"{\"query\":\"formas\"}"}}]}}]}`)
			return
		}
		_, _ = io.WriteString(w, `{"choices":[{"message":{"content":"Según tus apuntes, sí."}}]}`)
	}))
	defer provider.Close()

	model := config.Model{BaseURL: provider.URL, Name: "falso"}
	a := app.New(config.Config{DataDir: t.TempDir(), LLM: model, Embed: model, Mode: "tools", MaxSteps: 4, Timeout: time.Minute, HistoryTokens: 2000, RAGTopK: 3})
	h := api.NewServer(a.Loop, a.Ingestor, a.Store, key).Handler()

	do := func(method, path, auth, body string) (int, string) {
		req := httptest.NewRequest(method, path, strings.NewReader(body))
		if auth != "" {
			req.Header.Set("Authorization", "Bearer "+auth)
		}
		rec := httptest.NewRecorder()
		h.ServeHTTP(rec, req)
		return rec.Code, rec.Body.String()
	}
	expect := func(method, path, auth, body string, code int, contains string) string {
		t.Helper()
		got, out := do(method, path, auth, body)
		if got != code || !strings.Contains(out, contains) {
			t.Fatalf("%s %s: %d %s (se esperaba %d con %q)", method, path, got, out, code, contains)
		}
		return out
	}

	expect("GET", "/health", "", "", 200, "ok")
	for _, route := range []string{"POST /chat", "POST /ingest", "POST /approvals/x", "GET /documents", "DELETE /documents/x"} {
		m, p, _ := strings.Cut(route, " ")
		expect(m, p, "", "{}", 401, "")
		expect(m, p, "otra", "{}", 401, "")
	}
	expect("POST", "/chat", key, `{"prompt":"hola"}`, 400, "userId")
	expect("POST", "/chat", key, `{`, 400, "JSON")
	expect("POST", "/chat", key, `{"userId":"7","prompt":"`+strings.Repeat("a", 70000)+`"}`, 413, "")
	expect("POST", "/ingest", key, `{"userId":"7","subjectId":"bd","name":"a.md","text":" "}`, 400, "no tiene texto")

	var doc struct{ ID string }
	_ = json.Unmarshal([]byte(expect("POST", "/ingest", key, `{"userId":"7","subjectId":"bd","name":"a.md","text":"formas normales"}`, 200, "chunks")), &doc)
	expect("POST", "/chat", key, `{"userId":"7","subjectId":"bd","prompt":"hola"}`, 200, `"name":"a.md"`)
	expect("GET", "/documents?userId=8&subjectId=bd", key, "", 200, "[]")
	expect("DELETE", "/documents/"+doc.ID+"?userId=8&subjectId=bd", key, "", 404, "")
	expect("DELETE", "/documents/"+doc.ID+"?userId=7&subjectId=bd", key, "", 200, "true")
	expect("POST", "/approvals/x", key, `{"userId":"7","approved":true}`, 404, "")

	if code, out := do("POST", "/chat", key, `{"userId":"7","prompt":"caete"}`); code != 502 || strings.Contains(out, "detalle interno") {
		t.Fatalf("filtró el error del proveedor: %d %s", code, out)
	}
}
