package llm

import (
	"context"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

var offered = []ToolSpec{{Name: "suma", Parameters: map[string]any{"type": "object"}}}

func server(t *testing.T, bodies ...string) (*OpenAICompatible, *int, *string) {
	t.Helper()
	hits, sent := 0, ""
	s := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		data, _ := io.ReadAll(r.Body)
		sent = string(data)
		body := bodies[min(hits, len(bodies)-1)]
		hits++
		if code, rest, ok := strings.Cut(body, "|"); ok && code == "503" {
			w.WriteHeader(503)
			body = rest
		} else if ok && code == "400" {
			w.WriteHeader(400)
			body = rest
		}
		_, _ = io.WriteString(w, body)
	}))
	t.Cleanup(s.Close)
	return NewOpenAICompatible(s.URL, "k", "m"), &hits, &sent
}

func TestToolCallsNativas(t *testing.T) {
	p, _, sent := server(t, `{"choices":[{"message":{"content":null,"tool_calls":[{"id":"1","function":{"name":"suma","arguments":""}}]}}],"usage":{"prompt_tokens":3,"completion_tokens":2}}`)
	res, err := p.Chat(context.Background(), Request{Messages: []Message{{Role: RoleUser, Content: "x"}}, Tools: offered})
	if err != nil || len(res.Message.ToolCalls) != 1 || string(res.Message.ToolCalls[0].Arguments) != "{}" || res.Usage.InputTokens != 3 {
		t.Fatalf("%+v %v", res, err)
	}
	if !strings.Contains(*sent, `"name":"suma"`) {
		t.Fatal(*sent)
	}
}

func TestToolCallsComoTexto(t *testing.T) {
	cases := map[string]int{
		"```json\n{\"name\":\"suma\",\"arguments\":{\"a\":1}}\n```":   1,
		"<tool_call>{\"name\":\"suma\",\"arguments\":{}}</tool_call>": 1,
		`{"name":"otra","arguments":{}}`:                              0,
		`Un ejemplo: {"name":"suma","arguments":{}}`:                  0,
		`{"name":"suma","arguments":{}} y así se usa`:                 0,
	}
	for text, want := range cases {
		if got := len(toolCallsFromText(text, offered)); got != want {
			t.Errorf("%q: %d, se esperaba %d", text, got, want)
		}
	}
}

func TestReintentos(t *testing.T) {
	p, hits, _ := server(t, "503|caído", `{"choices":[{"message":{"content":"<think>mm</think> hola"}}]}`)
	res, err := p.Chat(context.Background(), Request{})
	if err != nil || res.Message.Content != "hola" || *hits != 2 {
		t.Fatalf("%+v %v hits=%d", res, err, *hits)
	}
	p, hits, _ = server(t, "400|mal")
	var apiErr *APIError
	if _, err := p.Chat(context.Background(), Request{}); !errors.As(err, &apiErr) || *hits != 1 {
		t.Fatalf("un 400 no se reintenta: %v hits=%d", err, *hits)
	}
}
