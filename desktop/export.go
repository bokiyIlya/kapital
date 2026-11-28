package main

import (
	"os"
	"path/filepath"
)

// Write beside the destination so a failed export preserves the previous backup.
func saveFile(path, contents string) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".kapital-export-*")
	if err != nil {
		return err
	}
	defer os.Remove(f.Name())
	if _, err = f.WriteString(contents); err == nil {
		err = f.Sync()
	}
	closeErr := f.Close()
	if err != nil {
		return err
	}
	if closeErr != nil {
		return closeErr
	}
	return os.Rename(f.Name(), path)
}
