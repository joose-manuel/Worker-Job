package tools

import (
	"strings"
	"testing"
)

func TestCalculate(t *testing.T) {
	ok := map[string]float64{"1+2*3": 7, "(300 - 90) / 2": 105, "0.1+0.2": 0.3, "-(2+3)": -5, "10-4-3": 3, "8/4/2": 1}
	for in, want := range ok {
		if got, err := Calculate(in); err != nil || got != want {
			t.Errorf("%s = %v (%v), se esperaba %v", in, got, err, want)
		}
	}
	for _, in := range []string{"", "1/0", "2+", "(1", "abc", "1 2 a", "1..2", strings.Repeat("(", 100)} {
		if got, err := Calculate(in); err == nil {
			t.Errorf("%q debía fallar y dio %v", in, got)
		}
	}
}
