package main

import (
	"os"
	"path/filepath"
	"testing"
)

func TestReplaceExport(t *testing.T) {
	root := t.TempDir()
	dest := filepath.Join(root, "копия.json")
	for _, s := range []string{"старая копия", "обновлённая копия"} {
		if err := saveFile(dest, s); err != nil {
			t.Fatal(err)
		}
		data, err := os.ReadFile(dest)
		if err != nil || string(data) != s {
			t.Fatalf("readback: %q, %v", data, err)
		}
	}
	if err := saveFile(root, "invalid"); err == nil {
		t.Fatal("expected error for directory")
	}
	names, err := os.ReadDir(root)
	if err != nil || len(names) != 1 {
		t.Fatal("temporary file left behind", err)
	}
}
