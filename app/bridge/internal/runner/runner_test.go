package runner

import (
	"strings"
	"testing"
)

func TestRedactSecrets(t *testing.T) {
	in := "OPENAI_API_KEY=sk-1234567890abcdefghij token=ghp_1234567890abcdefghijklmno ok"
	out := RedactSecrets(in)
	if strings.Contains(out, "sk-1234567890") || strings.Contains(out, "ghp_1234567890") {
		t.Fatalf("no ocultó secretos: %s", out)
	}
	if !strings.Contains(out, "[OCULTO]") {
		t.Fatalf("esperaba marcador [OCULTO]: %s", out)
	}
}

func TestParseStreamLines(t *testing.T) {
	// OpenCode JSON
	txt, _, _ := parseStreamLine(`{"type":"text","part":{"text":"Hola desde OpenCode"}}`)
	if txt != "Hola desde OpenCode" {
		t.Fatalf("opencode text = %q", txt)
	}

	// Claude result + usage
	txt, u, _ := parseStreamLine(`{"type":"result","result":"Listo Claude","usage":{"input_tokens":120,"output_tokens":45}}`)
	if txt != "Listo Claude" || u.Input != 120 || u.Output != 45 || u.Total != 165 {
		t.Fatalf("claude parse got txt=%q usage=%+v", txt, u)
	}

	// Codex item + turn.completed
	txt, _, _ = parseStreamLine(`{"type":"item.completed","item":{"type":"agent_message","text":"Codex OK"}}`)
	if txt != "Codex OK" {
		t.Fatalf("codex text = %q", txt)
	}
	_, u, _ = parseStreamLine(`{"type":"turn.completed","usage":{"input_tokens":300,"output_tokens":80}}`)
	if u.Input != 300 || u.Output != 80 || u.Total != 380 {
		t.Fatalf("codex usage = %+v", u)
	}
}
