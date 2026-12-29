package llm

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"regexp"
	"strings"
)

// OpenAICompatible sirve para Ollama, Groq, Gemini y OpenAI: todos aceptan el
// mismo formato de /chat/completions, solo cambian la URL, la clave y el modelo.
type OpenAICompatible struct {
	baseURL string
	apiKey  string
	model   string
	client  *http.Client
}

func NewOpenAICompatible(baseURL, apiKey, model string) *OpenAICompatible {
	return &OpenAICompatible{
		baseURL: strings.TrimRight(baseURL, "/"),
		apiKey:  apiKey,
		model:   model,
		// Sin timeout propio: el límite lo pone el contexto de cada ejecución.
		client: &http.Client{},
	}
}

func (p *OpenAICompatible) Model() string { return p.model }

type wireFunction struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

type wireToolCall struct {
	ID       string       `json:"id"`
	Type     string       `json:"type"`
	Function wireFunction `json:"function"`
}

type wireMessage struct {
	Role       string         `json:"role"`
	Content    string         `json:"content"`
	ToolCalls  []wireToolCall `json:"tool_calls,omitempty"`
	ToolCallID string         `json:"tool_call_id,omitempty"`
}

type wireTool struct {
	Type     string `json:"type"`
	Function struct {
		Name        string         `json:"name"`
		Description string         `json:"description"`
		Parameters  map[string]any `json:"parameters"`
	} `json:"function"`
}

type wireRequest struct {
	Model    string        `json:"model"`
	Messages []wireMessage `json:"messages"`
	Tools    []wireTool    `json:"tools,omitempty"`
}

type wireResponse struct {
	Choices []struct {
		Message wireMessage `json:"message"`
	} `json:"choices"`
	Usage struct {
		PromptTokens     int `json:"prompt_tokens"`
		CompletionTokens int `json:"completion_tokens"`
	} `json:"usage"`
}

func (p *OpenAICompatible) Chat(ctx context.Context, req Request) (Response, error) {
	in := wireRequest{Model: p.model}
	for _, m := range req.Messages {
		wm := wireMessage{Role: m.Role, Content: m.Content, ToolCallID: m.ToolCallID}
		for _, c := range m.ToolCalls {
			wm.ToolCalls = append(wm.ToolCalls, wireToolCall{
				ID: c.ID, Type: "function",
				Function: wireFunction{Name: c.Name, Arguments: string(c.Arguments)},
			})
		}
		in.Messages = append(in.Messages, wm)
	}
	for _, t := range req.Tools {
		wt := wireTool{Type: "function"}
		wt.Function.Name = t.Name
		wt.Function.Description = t.Description
		wt.Function.Parameters = t.Parameters
		in.Tools = append(in.Tools, wt)
	}

	var out wireResponse
	if err := PostJSON(ctx, p.client, p.baseURL+"/chat/completions", p.apiKey, in, &out); err != nil {
		return Response{}, err
	}
	if len(out.Choices) == 0 {
		return Response{}, errors.New("el proveedor no devolvió ninguna respuesta")
	}

	wire := out.Choices[0].Message
	msg := Message{Role: RoleAssistant, Content: cleanContent(wire.Content)}
	for i, c := range wire.ToolCalls {
		id := c.ID
		if id == "" {
			id = fmt.Sprintf("call_%d", i)
		}
		args := json.RawMessage(c.Function.Arguments)
		if strings.TrimSpace(c.Function.Arguments) == "" {
			args = json.RawMessage("{}")
		}
		msg.ToolCalls = append(msg.ToolCalls, ToolCall{ID: id, Name: c.Function.Name, Arguments: args})
	}
	if len(msg.ToolCalls) == 0 {
		if calls := toolCallsFromText(msg.Content, req.Tools); len(calls) > 0 {
			msg.ToolCalls, msg.Content = calls, ""
		}
	}
	return Response{
		Message: msg,
		Usage:   Usage{InputTokens: out.Usage.PromptTokens, OutputTokens: out.Usage.CompletionTokens},
	}, nil
}

var (
	thinkBlock = regexp.MustCompile(`(?s)<think>.*?</think>`)
	toolTags   = regexp.MustCompile("(?s)</?tools?_?(?:call|response)?>|```(?:json)?")
)

// cleanContent quita el razonamiento que algunos modelos locales mezclan con
// la respuesta.
func cleanContent(s string) string {
	return strings.TrimSpace(thinkBlock.ReplaceAllString(s, ""))
}

// toolCallsFromText rescata llamadas que algunos modelos locales (p. ej.
// qwen2.5-coder) escriben como texto JSON en lugar de usar tool_calls. Solo
// actúa si todo el mensaje es JSON y nombra una herramienta que se le ofreció:
// así una explicación que contenga un ejemplo en JSON no ejecuta nada.
func toolCallsFromText(content string, offered []ToolSpec) []ToolCall {
	if len(offered) == 0 {
		return nil
	}
	known := make(map[string]bool, len(offered))
	for _, t := range offered {
		known[t.Name] = true
	}
	text := strings.TrimSpace(toolTags.ReplaceAllString(content, ""))
	if !strings.HasPrefix(text, "{") {
		return nil
	}

	var calls []ToolCall
	dec := json.NewDecoder(strings.NewReader(text))
	for dec.More() {
		var c struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if err := dec.Decode(&c); err != nil || !known[c.Name] {
			return nil
		}
		if len(c.Arguments) == 0 {
			c.Arguments = json.RawMessage("{}")
		}
		calls = append(calls, ToolCall{ID: fmt.Sprintf("call_%d", len(calls)), Name: c.Name, Arguments: c.Arguments})
	}
	return calls
}
