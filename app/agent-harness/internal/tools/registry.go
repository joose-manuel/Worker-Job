package tools

import (
	"context"
	"strings"
)

type Tool interface {
	Name() string
	Description() string
	Execute(ctx context.Context, input map[string]any) (any, error)
}

type Registry struct {
	items map[string]Tool
}

func NewRegistry() *Registry {
	return &Registry{items: make(map[string]Tool)}
}

func (r *Registry) Register(t Tool) {
	r.items[t.Name()] = t
}

func (r *Registry) Get(name string) (Tool, bool) {
	t, ok := r.items[name]
	return t, ok
}

func (r *Registry) NamesSummary() string {
	names := make([]string, 0, len(r.items))
	for name := range r.items {
		names = append(names, name)
	}
	return strings.Join(names, ",")
}
