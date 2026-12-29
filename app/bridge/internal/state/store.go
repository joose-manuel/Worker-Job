package state

import (
	"os"
	"runtime"
	"sort"
	"sync"

	"worker-job/bridge/internal/protocol"
)

const (
	Version        = "0.1.0"
	maxRecentTasks = 20
	maxTaskLogs    = 80
)

// Store guarda el estado vivo del puente y notifica cambios a WS y a la isla.
type Store struct {
	mu              sync.RWMutex
	host            string
	port            int
	startedAt       string
	scanning        bool
	authorizedDirs  []string
	clients         map[string]protocol.ClientInfo
	providers       []protocol.ProviderStatus
	totalUsage      protocol.TokenUsage
	usageByProvider map[string]protocol.TokenUsage
	usageByModel    map[string]protocol.TokenUsage
	activeTasks     map[string]*protocol.TaskInfo
	recentTasks     []protocol.TaskInfo

	subMu       sync.RWMutex
	subscribers map[int]func(protocol.BridgeSnapshot)
	nextSubID   int
}

func NewStore(port int, authorizedDirs []string) *Store {
	host, _ := os.Hostname()
	if host == "" {
		host = "local-pc"
	}
	dirs := append([]string(nil), authorizedDirs...)
	return &Store{
		host:            host,
		port:            port,
		startedAt:       protocol.NowISO(),
		authorizedDirs:  dirs,
		clients:         make(map[string]protocol.ClientInfo),
		usageByProvider: make(map[string]protocol.TokenUsage),
		usageByModel:    make(map[string]protocol.TokenUsage),
		activeTasks:     make(map[string]*protocol.TaskInfo),
		subscribers:     make(map[int]func(protocol.BridgeSnapshot)),
	}
}

func (s *Store) Subscribe(fn func(protocol.BridgeSnapshot)) func() {
	s.subMu.Lock()
	s.nextSubID++
	id := s.nextSubID
	s.subscribers[id] = fn
	s.subMu.Unlock()

	return func() {
		s.subMu.Lock()
		delete(s.subscribers, id)
		s.subMu.Unlock()
	}
}

func (s *Store) notify() {
	snap := s.Snapshot()
	s.subMu.RLock()
	subs := make([]func(protocol.BridgeSnapshot), 0, len(s.subscribers))
	for _, fn := range s.subscribers {
		subs = append(subs, fn)
	}
	s.subMu.RUnlock()

	for _, fn := range subs {
		fn(snap)
	}
}

func (s *Store) SetScanning(v bool) {
	s.mu.Lock()
	s.scanning = v
	s.mu.Unlock()
	s.notify()
}

func (s *Store) SetProviders(providers []protocol.ProviderStatus) {
	s.mu.Lock()
	s.providers = append([]protocol.ProviderStatus(nil), providers...)
	s.scanning = false
	s.mu.Unlock()
	s.notify()
}

func (s *Store) ProviderByID(id string) (protocol.ProviderStatus, bool) {
	s.mu.RLock()
	defer s.mu.RUnlock()
	for _, p := range s.providers {
		if p.ID == id {
			return p, true
		}
	}
	return protocol.ProviderStatus{}, false
}

func (s *Store) AddClient(c protocol.ClientInfo) {
	s.mu.Lock()
	s.clients[c.ID] = c
	s.mu.Unlock()
	s.notify()
}

func (s *Store) UpdateClientName(id, name string) {
	if name == "" {
		return
	}
	s.mu.Lock()
	if c, ok := s.clients[id]; ok {
		c.Name = name
		s.clients[id] = c
	}
	s.mu.Unlock()
	s.notify()
}

func (s *Store) RemoveClient(id string) {
	s.mu.Lock()
	delete(s.clients, id)
	s.mu.Unlock()
	s.notify()
}

func (s *Store) StartTask(t protocol.TaskInfo) {
	s.mu.Lock()
	cp := t
	s.activeTasks[t.ID] = &cp
	s.mu.Unlock()
	s.notify()
}

func (s *Store) AppendTaskLog(taskID, line string) {
	s.mu.Lock()
	if t, ok := s.activeTasks[taskID]; ok {
		t.Logs = append(t.Logs, line)
		if len(t.Logs) > maxTaskLogs {
			t.Logs = t.Logs[len(t.Logs)-maxTaskLogs:]
		}
	}
	s.mu.Unlock()
	s.notify()
}

func (s *Store) UpdateTaskProgress(taskID, output string, usage protocol.TokenUsage, durationMs int64) {
	s.mu.Lock()
	if t, ok := s.activeTasks[taskID]; ok {
		if output != "" {
			t.Output = output
		}
		if usage.Total > 0 {
			t.Usage = usage
		}
		t.DurationMs = durationMs
	}
	s.mu.Unlock()
	s.notify()
}

func (s *Store) FinishTask(taskID, status, output, errMsg string, usage protocol.TokenUsage, durationMs int64) (protocol.TaskInfo, bool) {
	s.mu.Lock()
	t, ok := s.activeTasks[taskID]
	if !ok {
		s.mu.Unlock()
		return protocol.TaskInfo{}, false
	}
	t.Status = status
	t.EndedAt = protocol.NowISO()
	t.DurationMs = durationMs
	if output != "" {
		t.Output = output
	}
	t.Error = errMsg
	if usage.Total > 0 {
		t.Usage = usage
		addUsage(&s.totalUsage, usage)
		pUsage := s.usageByProvider[t.ProviderID]
		addUsage(&pUsage, usage)
		s.usageByProvider[t.ProviderID] = pUsage

		modelKey := t.ProviderID + ":" + t.Model
		if t.Model == "" {
			modelKey = t.ProviderID + ":default"
		}
		mUsage := s.usageByModel[modelKey]
		addUsage(&mUsage, usage)
		s.usageByModel[modelKey] = mUsage
	}
	finished := cloneTask(*t)
	delete(s.activeTasks, taskID)
	s.recentTasks = append([]protocol.TaskInfo{finished}, s.recentTasks...)
	if len(s.recentTasks) > maxRecentTasks {
		s.recentTasks = s.recentTasks[:maxRecentTasks]
	}
	s.mu.Unlock()
	s.notify()
	return finished, true
}

func (s *Store) Snapshot() protocol.BridgeSnapshot {
	s.mu.RLock()
	defer s.mu.RUnlock()

	clients := make([]protocol.ClientInfo, 0, len(s.clients))
	for _, c := range s.clients {
		clients = append(clients, c)
	}
	sort.Slice(clients, func(i, j int) bool { return clients[i].ConnectedAt < clients[j].ConnectedAt })

	active := make([]protocol.TaskInfo, 0, len(s.activeTasks))
	for _, t := range s.activeTasks {
		active = append(active, cloneTask(*t))
	}
	sort.Slice(active, func(i, j int) bool { return active[i].StartedAt > active[j].StartedAt })

	recent := make([]protocol.TaskInfo, len(s.recentTasks))
	for i, t := range s.recentTasks {
		recent[i] = cloneTask(t)
	}

	providers := make([]protocol.ProviderStatus, len(s.providers))
	for i, p := range s.providers {
		if len(p.Models) == 0 {
			p.Models = []string{}
		} else {
			p.Models = append([]string(nil), p.Models...)
		}
		providers[i] = p
	}

	byProv := make(map[string]protocol.TokenUsage, len(s.usageByProvider))
	for k, v := range s.usageByProvider {
		byProv[k] = v
	}
	byModel := make(map[string]protocol.TokenUsage, len(s.usageByModel))
	for k, v := range s.usageByModel {
		byModel[k] = v
	}

	return protocol.BridgeSnapshot{
		Version:         Version,
		Host:            s.host,
		OS:              runtime.GOOS,
		Arch:            runtime.GOARCH,
		Port:            s.port,
		StartedAt:       s.startedAt,
		Scanning:        s.scanning,
		AuthorizedDirs:  append([]string(nil), s.authorizedDirs...),
		Clients:         clients,
		Providers:       providers,
		TotalUsage:      s.totalUsage,
		UsageByProvider: byProv,
		UsageByModel:    byModel,
		ActiveTasks:     active,
		RecentTasks:     recent,
		Timestamp:       protocol.NowISO(),
	}
}

func addUsage(dst *protocol.TokenUsage, src protocol.TokenUsage) {
	dst.Input += src.Input
	dst.Output += src.Output
	dst.Total += src.Total
	if src.Estimated {
		dst.Estimated = true
	}
}

func cloneTask(t protocol.TaskInfo) protocol.TaskInfo {
	t.Logs = append([]string(nil), t.Logs...)
	return t
}
