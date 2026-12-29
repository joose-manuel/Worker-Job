package protocol

import "time"

// ProviderStatus representa el estado detectado de una herramienta CLI en el PC.
type ProviderStatus struct {
	ID          string   `json:"id"`
	Name        string   `json:"name"`
	Color       string   `json:"color"`
	Command     string   `json:"command"`
	Connection  string   `json:"connection"`
	Installed   bool     `json:"installed"`
	Ready       bool     `json:"ready"`
	AuthHint    string   `json:"authHint"`
	Version     string   `json:"version"`
	Path        string   `json:"path"`
	Via         string   `json:"via,omitempty"`
	Models      []string `json:"models"`
	ModelsLive  bool     `json:"modelsLive"`
	Error       string   `json:"error,omitempty"`
	LastChecked string   `json:"lastChecked"`
}

// TokenUsage contabiliza tokens consumidos (reales o estimados).
type TokenUsage struct {
	Input     int  `json:"input"`
	Output    int  `json:"output"`
	Total     int  `json:"total"`
	Estimated bool `json:"estimated"`
}

// ClientInfo describe un cliente WebSocket conectado (p. ej. pestaña de Angular).
type ClientInfo struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Origin      string `json:"origin"`
	ConnectedAt string `json:"connectedAt"`
}

// TaskInfo describe una prueba o tarea ejecutada en el PC a través del puente.
type TaskInfo struct {
	ID          string     `json:"id"`
	ProviderID  string     `json:"providerId"`
	Model       string     `json:"model"`
	Prompt      string     `json:"prompt"`
	Status      string     `json:"status"` // running, done, error, cancelled
	StartedAt   string     `json:"startedAt"`
	EndedAt     string     `json:"endedAt,omitempty"`
	DurationMs  int64      `json:"durationMs"`
	Output      string     `json:"output"`
	Logs        []string   `json:"logs"`
	Error       string     `json:"error,omitempty"`
	Usage       TokenUsage `json:"usage"`
	WorkingDir  string     `json:"workingDir"`
}

// BridgeSnapshot es el estado completo que viaja a Angular y a la isla flotante.
type BridgeSnapshot struct {
	Version          string                    `json:"version"`
	Host             string                    `json:"host"`
	OS               string                    `json:"os"`
	Arch             string                    `json:"arch"`
	Port             int                       `json:"port"`
	StartedAt        string                    `json:"startedAt"`
	Scanning         bool                      `json:"scanning"`
	AuthorizedDirs   []string                  `json:"authorizedDirs"`
	Clients          []ClientInfo              `json:"clients"`
	Providers        []ProviderStatus          `json:"providers"`
	TotalUsage       TokenUsage                `json:"totalUsage"`
	UsageByProvider  map[string]TokenUsage     `json:"usageByProvider"`
	UsageByModel     map[string]TokenUsage     `json:"usageByModel"`
	ActiveTasks      []TaskInfo                `json:"activeTasks"`
	RecentTasks      []TaskInfo                `json:"recentTasks"`
	Timestamp        string                    `json:"timestamp"`
}

// Envelope es el sobre estándar para mensajes WebSocket bidireccionales.
type Envelope struct {
	Type    string `json:"type"`
	ID      string `json:"id,omitempty"`
	Payload any    `json:"payload,omitempty"`
	SentAt  string `json:"sentAt"`
}

// IncomingCommand representa los comandos que Angular envía al puente por WS.
type IncomingCommand struct {
	Type       string `json:"type"`
	ID         string `json:"id,omitempty"`
	ClientName string `json:"clientName,omitempty"`
	ProviderID string `json:"providerId,omitempty"`
	Model      string `json:"model,omitempty"`
	Prompt     string `json:"prompt,omitempty"`
	TaskID     string `json:"taskId,omitempty"`
	WorkDir    string `json:"workDir,omitempty"`
}

func NowISO() string {
	return time.Now().UTC().Format(time.RFC3339)
}
