package main

import (
	"context"
	"embed"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"sync/atomic"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	wailswin "github.com/wailsapp/wails/v2/pkg/options/windows"
	"github.com/wailsapp/wails/v2/pkg/runtime"
	"golang.org/x/sys/windows"
)

//go:embed assets
var bundled embed.FS

type Desktop struct {
	ctx      context.Context
	updating atomic.Bool
}

func (d *Desktop) SaveExport(name, contents string) error {
	patterns := map[string]string{"kapital.json": "*.json", "operations.csv": "*.csv"}
	pattern, ok := patterns[name]
	if !ok {
		return fmt.Errorf("неизвестный формат экспорта")
	}
	path, err := runtime.SaveFileDialog(d.ctx, runtime.SaveDialogOptions{
		Title: "Сохранить файл", DefaultFilename: name, CanCreateDirectories: true,
		Filters: []runtime.FileFilter{{DisplayName: pattern, Pattern: pattern}},
	})
	if err != nil || path == "" {
		return err
	}
	return saveFile(path, contents)
}

func run() error {
	if err := waitForPreviousProcess(); err != nil {
		return err
	}
	local, err := windows.KnownFolderPath(windows.FOLDERID_LocalAppData, 0)
	if err != nil {
		return err
	}
	profile := filepath.Join(local, "Kapital", "WebView2")
	if err = os.MkdirAll(profile, 0700); err != nil {
		return err
	}
	assets, err := fs.Sub(bundled, "assets")
	if err != nil {
		return err
	}
	native := &Desktop{}
	var ready atomic.Bool
	msgs := wailswin.DefaultMessages()
	msgs.MissingRequirements = "Капитал — компоненты Windows"
	msgs.DownloadPage = "Для запуска требуется Microsoft Edge WebView2 Runtime. Нажмите OK, чтобы открыть страницу загрузки. Минимальная версия: "
	msgs.WebView2ProcessCrash = "Окно приложения закрыто из-за сбоя WebView2. Откройте Капитал повторно."
	return wails.Run(&options.App{
		Title: "Капитал", Width: 1250, Height: 820, MinWidth: 580, MinHeight: 420,
		BackgroundColour: options.NewRGB(16, 21, 19),
		AssetServer:      &assetserver.Options{Assets: assets},
		OnStartup:        func(ctx context.Context) { native.ctx = ctx },
		OnDomReady:       func(context.Context) { ready.Store(true) },
		Bind:             []interface{}{native},
		SingleInstanceLock: &options.SingleInstanceLock{UniqueId: "f35976bf-4a83-4514-880f-6bafd902abd7", OnSecondInstanceLaunch: func(options.SecondInstanceData) {
			if ready.Load() {
				runtime.WindowUnminimise(native.ctx)
				runtime.WindowShow(native.ctx)
			}
		}},
		Windows: &wailswin.Options{WebviewUserDataPath: profile, Messages: msgs, DLLSearchPaths: wailswin.DLLSearchSystem32},
	})
}
func main() {
	if err := run(); err != nil {
		msg, _ := windows.UTF16PtrFromString("Не удалось запустить приложение.\n" + err.Error())
		title, _ := windows.UTF16PtrFromString("Капитал")
		windows.MessageBox(0, msg, title, windows.MB_ICONERROR)
		os.Exit(1)
	}
}
