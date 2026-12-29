package agent

import (
	"sync"
	"time"

	"worker-job/agent-harness/internal/llm"
)

const (
	approvalTTL        = 15 * time.Minute
	maxPendingApproval = 1000
)

// pendingRun es una ejecución detenida a la espera de una persona. Vive en
// memoria: si el servicio se reinicia, se pide de nuevo.
type pendingRun struct {
	run     *run
	calls   []llm.ToolCall // la primera es la que necesita aprobación
	expires time.Time
}

type approvals struct {
	mu    sync.Mutex
	items map[string]pendingRun
}

func newApprovals() *approvals { return &approvals{items: map[string]pendingRun{}} }

func (a *approvals) add(id string, p pendingRun) bool {
	a.mu.Lock()
	defer a.mu.Unlock()
	now := time.Now()
	for key, item := range a.items {
		if now.After(item.expires) {
			delete(a.items, key)
		}
	}
	if len(a.items) >= maxPendingApproval {
		return false
	}
	p.expires = now.Add(approvalTTL)
	a.items[id] = p
	return true
}

// take entrega la ejecución una sola vez y solo a su dueño.
func (a *approvals) take(id, userID string) (pendingRun, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	p, ok := a.items[id]
	if !ok || p.run.req.UserID != userID || time.Now().After(p.expires) {
		return pendingRun{}, false
	}
	delete(a.items, id)
	return p, true
}
