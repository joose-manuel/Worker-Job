package tools

import (
	"context"
	"errors"
	"math"
	"strconv"
	"strings"
)

// CalculatorTool hace cuentas exactas: los modelos se equivocan al calcular.
type CalculatorTool struct{}

func NewCalculatorTool() *CalculatorTool { return &CalculatorTool{} }

func (t *CalculatorTool) Name() string { return "calculator" }
func (t *CalculatorTool) Description() string {
	return "Calcula una expresión con + - * / y paréntesis. Úsala para promedios, notas y porcentajes."
}
func (t *CalculatorTool) Parameters() map[string]any {
	return textParams("expression", "Por ejemplo: (300 - 90) / 2")
}
func (t *CalculatorTool) Risk() Risk { return RiskSafe }

func (t *CalculatorTool) Execute(_ context.Context, _ Caller, args map[string]any) (Result, error) {
	expression, _ := args["expression"].(string)
	value, err := Calculate(expression)
	if err != nil {
		return Result{}, err
	}
	return Result{Content: strconv.FormatFloat(value, 'f', -1, 64)}, nil
}

const (
	maxExpression = 200
	maxDepth      = 50
)

var errExpression = errors.New("expresión no válida: solo números, + - * / y paréntesis")

// Calculate evalúa la expresión con un analizador propio, sin ejecutar código.
func Calculate(expression string) (float64, error) {
	if len(expression) > maxExpression {
		return 0, errors.New("la expresión es demasiado larga")
	}
	p := &parser{s: strings.ReplaceAll(expression, " ", "")}
	value, err := p.sum()
	if err != nil {
		return 0, err
	}
	if p.i != len(p.s) {
		return 0, errExpression
	}
	if math.IsInf(value, 0) || math.IsNaN(value) {
		return 0, errors.New("el resultado no es un número válido")
	}
	// Evita mostrar 0.30000000000000004.
	if rounded, err := strconv.ParseFloat(strconv.FormatFloat(value, 'g', 12, 64), 64); err == nil {
		value = rounded
	}
	return value, nil
}

type parser struct {
	s     string
	i     int
	depth int
}

func (p *parser) peek() byte {
	if p.i < len(p.s) {
		return p.s[p.i]
	}
	return 0
}

func (p *parser) sum() (float64, error) {
	left, err := p.product()
	for err == nil && (p.peek() == '+' || p.peek() == '-') {
		op := p.s[p.i]
		p.i++
		var right float64
		if right, err = p.product(); op == '+' {
			left += right
		} else {
			left -= right
		}
	}
	return left, err
}

func (p *parser) product() (float64, error) {
	left, err := p.factor()
	for err == nil && (p.peek() == '*' || p.peek() == '/') {
		op := p.s[p.i]
		p.i++
		var right float64
		if right, err = p.factor(); err != nil {
			break
		}
		if op == '*' {
			left *= right
		} else if right == 0 {
			return 0, errors.New("división entre cero")
		} else {
			left /= right
		}
	}
	return left, err
}

func (p *parser) factor() (float64, error) {
	if p.depth++; p.depth > maxDepth {
		return 0, errExpression
	}
	defer func() { p.depth-- }()

	switch p.peek() {
	case '-':
		p.i++
		v, err := p.factor()
		return -v, err
	case '(':
		p.i++
		v, err := p.sum()
		if err != nil {
			return 0, err
		}
		if p.peek() != ')' {
			return 0, errExpression
		}
		p.i++
		return v, nil
	}
	start := p.i
	for c := p.peek(); c >= '0' && c <= '9' || c == '.'; c = p.peek() {
		p.i++
	}
	v, err := strconv.ParseFloat(p.s[start:p.i], 64)
	if err != nil {
		return 0, errExpression
	}
	return v, nil
}
