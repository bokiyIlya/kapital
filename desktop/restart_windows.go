package main

import (
	"fmt"
	"github.com/wailsapp/wails/v2/pkg/runtime"
	"golang.org/x/sys/windows"
	"os"
	"os/exec"
	"strconv"
	"syscall"
)

const restartFlag = "--kapital-wait-for-update"

func (d *Desktop) CheckForUpdate() (string, error) {
	if !d.updating.CompareAndSwap(false, true) {
		return "", fmt.Errorf("проверка уже выполняется")
	}
	restarting := false
	defer func() {
		if !restarting {
			d.updating.Store(false)
		}
	}()
	current := installedVersion()
	client := updateClient()
	r, available, err := checkRelease(d.ctx, client, releaseSource, current, releaseKey)
	if err != nil {
		return "", err
	}
	if !available {
		return "Установлена актуальная версия " + current + ".", nil
	}
	target, err := os.Executable()
	if err != nil {
		return "", err
	}
	// The new process must wait until the old one releases its single-instance lock.
	parent, err := windows.OpenProcess(windows.SYNCHRONIZE, true, uint32(os.Getpid()))
	if err != nil {
		return "", err
	}
	defer windows.CloseHandle(parent)
	if err = applyRelease(d.ctx, client, releaseSource, target, r); err != nil {
		return "", err
	}
	cmd := exec.Command(target, restartFlag, strconv.FormatUint(uint64(parent), 10))
	cmd.SysProcAttr = &syscall.SysProcAttr{AdditionalInheritedHandles: []syscall.Handle{syscall.Handle(parent)}}
	if err = cmd.Start(); err != nil {
		return "", restoreAfterLaunchError(target, err)
	}
	cmd.Process.Release()
	restarting = true
	runtime.Quit(d.ctx)
	return "Обновление установлено. Перезапуск…", nil
}

func waitForPreviousProcess() error {
	if len(os.Args) != 3 || os.Args[1] != restartFlag {
		return nil
	}
	num, err := strconv.ParseUint(os.Args[2], 10, 64)
	if err != nil {
		return err
	}
	h := windows.Handle(num)
	defer windows.CloseHandle(h)
	result, err := windows.WaitForSingleObject(h, 60000)
	if err != nil {
		return err
	}
	if result != windows.WAIT_OBJECT_0 {
		return fmt.Errorf("предыдущий экземпляр ещё работает. Закройте его и откройте Капитал снова")
	}
	return nil
}
