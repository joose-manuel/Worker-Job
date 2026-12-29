//go:build windows

package island

import (
	"context"
	"fmt"
	"math"
	"os/exec"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"worker-job/bridge/internal/procutil"
	"worker-job/bridge/internal/protocol"
	"worker-job/bridge/internal/state"
)

var (
	user32   = syscall.NewLazyDLL("user32.dll")
	gdi32    = syscall.NewLazyDLL("gdi32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")

	procRegisterClassExW    = user32.NewProc("RegisterClassExW")
	procCreateWindowExW     = user32.NewProc("CreateWindowExW")
	procDefWindowProcW      = user32.NewProc("DefWindowProcW")
	procGetMessageW         = user32.NewProc("GetMessageW")
	procTranslateMessage    = user32.NewProc("TranslateMessage")
	procDispatchMessageW    = user32.NewProc("DispatchMessageW")
	procPostQuitMessage     = user32.NewProc("PostQuitMessage")
	procPostMessageW        = user32.NewProc("PostMessageW")
	procDestroyWindow       = user32.NewProc("DestroyWindow")
	procShowWindow          = user32.NewProc("ShowWindow")
	procSetWindowPos        = user32.NewProc("SetWindowPos")
	procUpdateLayeredWindow = user32.NewProc("UpdateLayeredWindow")
	procGetSystemMetrics    = user32.NewProc("GetSystemMetrics")
	procSetTimer            = user32.NewProc("SetTimer")
	procKillTimer           = user32.NewProc("KillTimer")
	procLoadCursorW         = user32.NewProc("LoadCursorW")
	procSetCapture          = user32.NewProc("SetCapture")
	procReleaseCapture      = user32.NewProc("ReleaseCapture")
	procGetCursorPos        = user32.NewProc("GetCursorPos")
	procGetAsyncKeyState    = user32.NewProc("GetAsyncKeyState")
	procDrawTextW           = user32.NewProc("DrawTextW")
	procGetDC               = user32.NewProc("GetDC")
	procReleaseDC           = user32.NewProc("ReleaseDC")

	procCreateCompatibleDC = gdi32.NewProc("CreateCompatibleDC")
	procDeleteDC           = gdi32.NewProc("DeleteDC")
	procCreateDIBSection   = gdi32.NewProc("CreateDIBSection")
	procSelectObject       = gdi32.NewProc("SelectObject")
	procDeleteObject       = gdi32.NewProc("DeleteObject")
	procCreateFontW        = gdi32.NewProc("CreateFontW")
	procSetBkMode          = gdi32.NewProc("SetBkMode")
	procSetTextColor       = gdi32.NewProc("SetTextColor")

	procGetModuleHandleW = kernel32.NewProc("GetModuleHandleW")
)

const (
	wsPopup          = 0x80000000
	wsExTopmost      = 0x00000008
	wsExToolWindow   = 0x00000080
	wsExLayered      = 0x00080000
	wsExNoActivate   = 0x08000000
	swShowNoActivate = 4
	ulwAlpha         = 0x00000002
	acSrcOver        = 0x00
	acSrcAlpha       = 0x01
	smCxScreen       = 0
	idcArrow         = 32512

	hwndTopmost    = ^uintptr(0) // -1
	swpNoSize      = 0x0001
	swpNoMove      = 0x0002
	swpNoActivate  = 0x0010

	vkLButton = 0x01
	vkRButton = 0x02

	wmDestroy     = 0x0002
	wmTimer       = 0x0113
	wmLButtonDown = 0x0201
	wmLButtonUp   = 0x0202
	wmRButtonUp   = 0x0205
	wmMouseMove   = 0x0200
	wmAppQuit     = 0x8001

	dtLeft        = 0x00000000
	dtCenter      = 0x00000001
	dtRight       = 0x00000002
	dtVCenter     = 0x00000004
	dtSingleLine  = 0x00000020
	dtEndEllipsis = 0x00008000
	dtNoPrefix    = 0x00000800

	transparentMode    = 1
	antialiasedQuality = 4

	canvasW = 420
	canvasH = 396

	// Estados de la isla anclada al borde superior (estilo MacBook Notch / Dynamic Island).
	miniW    = 68.0
	miniH    = 24.0
	compactW = 194.0
	compactH = 34.0
	expandW  = 396.0
	expandH  = 372.0
)

type islandMode int

const (
	modeCompact islandMode = iota
	modeMinimized
	modeExpanded
)

type wndClassExW struct {
	cbSize        uint32
	style         uint32
	lpfnWndProc   uintptr
	cbClsExtra    int32
	cbWndExtra    int32
	hInstance     uintptr
	hIcon         uintptr
	hCursor       uintptr
	hbrBackground uintptr
	lpszMenuName  *uint16
	lpszClassName *uint16
	hIconSm       uintptr
}

type point struct{ x, y int32 }
type size struct{ cx, cy int32 }
type rect struct{ left, top, right, bottom int32 }

type msg struct {
	hwnd     uintptr
	message  uint32
	wParam   uintptr
	lParam   uintptr
	time     uint32
	pt       point
	lPrivate uint32
}

type bitmapInfoHeader struct {
	biSize          uint32
	biWidth         int32
	biHeight        int32
	biPlanes        uint16
	biBitCount      uint16
	biCompression   uint32
	biSizeImage     uint32
	biXPelsPerMeter int32
	biYPelsPerMeter int32
	biClrUsed       uint32
	biClrImportant  uint32
}

type bitmapInfo struct {
	bmiHeader bitmapInfoHeader
	bmiColors [1]uint32
}

type blendFunction struct {
	blendOp             byte
	blendFlags          byte
	sourceConstantAlpha byte
	alphaFormat         byte
}

type rgba struct{ r, g, b, a uint8 }

type hitbox struct {
	x, y, w, h int
	action     string
	arg        string
}

// Callbacks permite a la isla disparar acciones reales del puente.
type Callbacks struct {
	OnScan        func()
	OnTest        func(providerID string)
	OnOpenPanel   func()
	OnRequestQuit func()
}

var (
	activeMu sync.Mutex
	active   *windowApp
)

type windowApp struct {
	store     *state.Store
	callbacks Callbacks
	panelURL  string

	hwnd    uintptr
	screenW int32
	centerX int32

	mode        islandMode
	restingMode islandMode
	curW        float64
	curH        float64
	phase       float64
	tickCount   uint64

	// Geometría actual en pantalla para detectar clic fuera y mantener ventana ajustada.
	winLeft int32
	winTop  int32
	winW    int32
	winH    int32
	prevBtn bool

	dragging      bool
	movedDuring   bool
	dragStartX    int32
	dragStartWinX int32

	snapMu   sync.RWMutex
	snapshot protocol.BridgeSnapshot
	dirty    bool

	hitboxes []hitbox

	mainDC   uintptr
	mainBmp  uintptr
	mainPix  []uint32
	textDC   uintptr
	textBmp  uintptr
	textPix  []uint32

	fontTitle uintptr
	fontBody  uintptr
	fontSmall uintptr
	fontMono  uintptr
}

// Run abre la isla flotante nativa de Windows y bloquea hasta que ctx termine o el usuario cierre.
func Run(ctx context.Context, store *state.Store, panelURL string, cb Callbacks) error {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()

	app := &windowApp{
		store:       store,
		callbacks:   cb,
		panelURL:    panelURL,
		mode:        modeCompact,
		restingMode: modeCompact,
		curW:        compactW,
		curH:        compactH,
		snapshot:    store.Snapshot(),
		dirty:       true,
	}

	unsub := store.Subscribe(func(s protocol.BridgeSnapshot) {
		app.snapMu.Lock()
		app.snapshot = s
		app.dirty = true
		app.snapMu.Unlock()
	})
	defer unsub()

	if err := app.initWindow(); err != nil {
		return err
	}
	defer app.cleanup()

	activeMu.Lock()
	active = app
	activeMu.Unlock()
	defer func() {
		activeMu.Lock()
		if active == app {
			active = nil
		}
		activeMu.Unlock()
	}()

	go func() {
		<-ctx.Done()
		if app.hwnd != 0 {
			procPostMessageW.Call(app.hwnd, wmAppQuit, 0, 0)
		}
	}()

	procSetTimer.Call(app.hwnd, 1, 16, 0) // ~60fps
	app.render()
	procShowWindow.Call(app.hwnd, swShowNoActivate)
	app.ensureTopmost()

	var m msg
	for {
		r, _, _ := procGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			break
		}
		procTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		procDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
	return nil
}

func (a *windowApp) initWindow() error {
	hInst, _, _ := procGetModuleHandleW.Call(0)
	className, _ := syscall.UTF16PtrFromString("NexoBridgeIslandClass")
	winTitle, _ := syscall.UTF16PtrFromString("Puente")
	cursor, _, _ := procLoadCursorW.Call(0, idcArrow)

	wc := wndClassExW{
		cbSize:        uint32(unsafe.Sizeof(wndClassExW{})),
		lpfnWndProc:   syscall.NewCallback(wndProc),
		hInstance:     hInst,
		hCursor:       cursor,
		lpszClassName: className,
	}
	procRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))

	sw, _, _ := procGetSystemMetrics.Call(smCxScreen)
	a.screenW = int32(sw)
	if a.screenW < 640 {
		a.screenW = 1280
	}
	a.centerX = a.screenW / 2

	exStyle := uintptr(wsExLayered | wsExTopmost | wsExToolWindow | wsExNoActivate)
	hwnd, _, err := procCreateWindowExW.Call(
		exStyle,
		uintptr(unsafe.Pointer(className)),
		uintptr(unsafe.Pointer(winTitle)),
		wsPopup,
		uintptr(a.centerX-int32(compactW)/2),
		0,
		uintptr(compactW+12),
		uintptr(compactH+12),
		0, 0, hInst, 0,
	)
	if hwnd == 0 {
		return fmt.Errorf("CreateWindowExW falló: %v", err)
	}
	a.hwnd = hwnd

	return a.initBuffers()
}

func (a *windowApp) initBuffers() error {
	screenDC, _, _ := procGetDC.Call(0)
	defer procReleaseDC.Call(0, screenDC)

	var err error
	a.mainDC, a.mainBmp, a.mainPix, err = createDIB(screenDC, canvasW, canvasH)
	if err != nil {
		return err
	}
	a.textDC, a.textBmp, a.textPix, err = createDIB(screenDC, canvasW, canvasH)
	if err != nil {
		return err
	}

	a.fontTitle = createFont("Segoe UI", 14, 600)
	a.fontBody = createFont("Segoe UI", 13, 400)
	a.fontSmall = createFont("Segoe UI", 11, 500)
	a.fontMono = createFont("Consolas", 12, 600)

	procSetBkMode.Call(a.textDC, transparentMode)
	procSetTextColor.Call(a.textDC, 0x00FFFFFF)
	return nil
}

func (a *windowApp) cleanup() {
	if a.hwnd != 0 {
		procKillTimer.Call(a.hwnd, 1)
	}
	for _, f := range []uintptr{a.fontTitle, a.fontBody, a.fontSmall, a.fontMono} {
		if f != 0 {
			procDeleteObject.Call(f)
		}
	}
	if a.mainBmp != 0 {
		procDeleteObject.Call(a.mainBmp)
	}
	if a.mainDC != 0 {
		procDeleteDC.Call(a.mainDC)
	}
	if a.textBmp != 0 {
		procDeleteObject.Call(a.textBmp)
	}
	if a.textDC != 0 {
		procDeleteDC.Call(a.textDC)
	}
}

func (a *windowApp) ensureTopmost() {
	if a.hwnd == 0 {
		return
	}
	procSetWindowPos.Call(a.hwnd, hwndTopmost, 0, 0, 0, 0, swpNoMove|swpNoSize|swpNoActivate)
}

func createDIB(refDC uintptr, w, h int) (uintptr, uintptr, []uint32, error) {
	dc, _, _ := procCreateCompatibleDC.Call(refDC)
	if dc == 0 {
		return 0, 0, nil, fmt.Errorf("CreateCompatibleDC falló")
	}
	bi := bitmapInfo{
		bmiHeader: bitmapInfoHeader{
			biSize:        uint32(unsafe.Sizeof(bitmapInfoHeader{})),
			biWidth:       int32(w),
			biHeight:      int32(-h),
			biPlanes:      1,
			biBitCount:    32,
			biCompression: 0,
		},
	}
	var bits unsafe.Pointer
	bmp, _, _ := procCreateDIBSection.Call(dc, uintptr(unsafe.Pointer(&bi)), 0, uintptr(unsafe.Pointer(&bits)), 0, 0)
	if bmp == 0 || bits == nil {
		procDeleteDC.Call(dc)
		return 0, 0, nil, fmt.Errorf("CreateDIBSection falló")
	}
	procSelectObject.Call(dc, bmp)
	slice := unsafe.Slice((*uint32)(bits), w*h)
	return dc, bmp, slice, nil
}

func createFont(face string, pxHeight, weight int) uintptr {
	name, _ := syscall.UTF16PtrFromString(face)
	h, _, _ := procCreateFontW.Call(
		uintptr(int32(-pxHeight)), 0, 0, 0,
		uintptr(weight), 0, 0, 0, 1, 0, 0,
		antialiasedQuality, 0,
		uintptr(unsafe.Pointer(name)),
	)
	return h
}

func wndProc(hwnd uintptr, uMsg uint32, wParam, lParam uintptr) uintptr {
	activeMu.Lock()
	a := active
	activeMu.Unlock()
	if a == nil {
		r, _, _ := procDefWindowProcW.Call(hwnd, uintptr(uMsg), wParam, lParam)
		return r
	}

	switch uMsg {
	case wmTimer:
		a.tick()
		return 0
	case wmLButtonDown:
		var pt point
		procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
		a.dragging = true
		a.movedDuring = false
		a.dragStartX = pt.x
		a.dragStartWinX = a.centerX
		procSetCapture.Call(hwnd)
		return 0
	case wmMouseMove:
		if a.dragging {
			var pt point
			procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
			dx := pt.x - a.dragStartX
			if dx > 5 || dx < -5 {
				a.movedDuring = true
				nx := a.dragStartWinX + dx
				half := a.winW / 2
				if nx < half+8 {
					nx = half + 8
				}
				if nx > a.screenW-half-8 {
					nx = a.screenW - half - 8
				}
				a.centerX = nx
				a.dirty = true
			}
		}
		return 0
	case wmLButtonUp:
		if a.dragging {
			a.dragging = false
			procReleaseCapture.Call()
			if !a.movedDuring {
				mx := int(int16(lParam & 0xFFFF))
				my := int(int16((lParam >> 16) & 0xFFFF))
				a.handleClick(mx, my)
			}
		}
		return 0
	case wmRButtonUp:
		// Clic derecho alterna rápidamente entre compacto y minimizado.
		if a.mode == modeMinimized {
			a.setMode(modeCompact)
			a.restingMode = modeCompact
		} else {
			a.setMode(modeMinimized)
			a.restingMode = modeMinimized
		}
		return 0
	case wmAppQuit:
		procDestroyWindow.Call(hwnd)
		return 0
	case wmDestroy:
		procPostQuitMessage.Call(0)
		return 0
	}
	r, _, _ := procDefWindowProcW.Call(hwnd, uintptr(uMsg), wParam, lParam)
	return r
}

func (a *windowApp) setMode(m islandMode) {
	if a.mode == m {
		return
	}
	a.mode = m
	a.dirty = true
	a.ensureTopmost()
}

func (a *windowApp) handleClick(x, y int) {
	for i := len(a.hitboxes) - 1; i >= 0; i-- {
		hb := a.hitboxes[i]
		if x >= hb.x && x <= hb.x+hb.w && y >= hb.y && y <= hb.y+hb.h {
			switch hb.action {
			case "expand":
				a.setMode(modeExpanded)
			case "collapse":
				a.setMode(a.restingMode)
			case "minimize":
				a.restingMode = modeMinimized
				a.setMode(modeMinimized)
			case "restore_compact":
				a.restingMode = modeCompact
				a.setMode(modeExpanded)
			case "scan":
				if a.callbacks.OnScan != nil {
					go a.callbacks.OnScan()
				}
			case "panel":
				if a.callbacks.OnOpenPanel != nil {
					go a.callbacks.OnOpenPanel()
				} else {
					openURL(a.panelURL)
				}
			case "test":
				if a.callbacks.OnTest != nil {
					go a.callbacks.OnTest(hb.arg)
				}
			case "quit":
				if a.callbacks.OnRequestQuit != nil {
					a.callbacks.OnRequestQuit()
				}
				procDestroyWindow.Call(a.hwnd)
			}
			return
		}
	}
}

func (a *windowApp) targetSize() (float64, float64) {
	switch a.mode {
	case modeMinimized:
		return miniW, miniH
	case modeExpanded:
		return expandW, expandH
	default:
		return compactW, compactH
	}
}

func (a *windowApp) tick() {
	a.tickCount++

	// Mantiene la isla siempre en la capa más superior (encima de cualquier app).
	if a.tickCount%120 == 0 {
		a.ensureTopmost()
	}

	// Auto-retraer al hacer clic en cualquier otra parte de la pantalla (estilo Dynamic Island real).
	lDown, _, _ := procGetAsyncKeyState.Call(vkLButton)
	rDown, _, _ := procGetAsyncKeyState.Call(vkRButton)
	anyDown := (lDown&0x8000) != 0 || (rDown&0x8000) != 0
	if anyDown && !a.prevBtn && a.mode == modeExpanded && !a.dragging {
		var pt point
		procGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
		inside := pt.x >= a.winLeft && pt.x <= a.winLeft+a.winW && pt.y >= a.winTop && pt.y <= a.winTop+a.winH
		if !inside {
			a.setMode(a.restingMode)
		}
	}
	a.prevBtn = anyDown

	targetW, targetH := a.targetSize()
	animating := false
	if math.Abs(targetW-a.curW) > 0.5 {
		a.curW += (targetW - a.curW) * 0.28
		animating = true
	} else {
		a.curW = targetW
	}
	if math.Abs(targetH-a.curH) > 0.5 {
		a.curH += (targetH - a.curH) * 0.28
		animating = true
	} else {
		a.curH = targetH
	}

	a.snapMu.RLock()
	hasActive := len(a.snapshot.ActiveTasks) > 0 || a.snapshot.Scanning
	dirty := a.dirty
	a.snapMu.RUnlock()

	// Avanza la fase: rápida cuando trabaja una IA, suave en reposo (parpadeo).
	if hasActive {
		a.phase += 0.18
		animating = true
	} else {
		a.phase += 0.04
		// Redibuja en reposo a ~12fps para el parpadeo y respiración sutil del personaje.
		if a.tickCount%5 == 0 {
			animating = true
		}
	}

	if animating || dirty {
		a.render()
	}
}

func (a *windowApp) render() {
	a.snapMu.Lock()
	snap := a.snapshot
	a.dirty = false
	a.snapMu.Unlock()

	w := int(math.Round(a.curW))
	h := int(math.Round(a.curH))

	// Ventana ajustada EXACTAMENTE al tamaño visible (+6px sombra) => cero bloqueo de clics fuera.
	padX := 6
	padBottom := 8
	winW := min(canvasW, w+padX*2)
	winH := min(canvasH, h+padBottom)
	x0 := (winW - w) / 2
	y0 := 0 // Anclada arriba al borde superior como notch real de Mac

	// Limpiamos solo el área activa del buffer.
	for py := 0; py < winH; py++ {
		row := py * canvasW
		for px := 0; px < winW; px++ {
			a.mainPix[row+px] = 0
		}
	}
	a.hitboxes = a.hitboxes[:0]

	bottomRadius := 14.0
	if h >= 32 {
		bottomRadius = 17.0
	}
	if h >= 90 {
		bottomRadius = 22.0
	}

	// Sombra suave inferior + cuerpo negro translúcido con borde superior plano (notch).
	a.drawNotchRect(x0-1, y0, w+2, h+3, bottomRadius+2, rgba{0, 0, 0, 95}, winW, winH)
	a.drawNotchRect(x0, y0, w, h, bottomRadius, rgba{9, 11, 15, 240}, winW, winH)
	a.drawNotchBorder(x0, y0, w, h, bottomRadius, rgba{255, 255, 255, 34}, winW, winH)

	readyCount := 0
	for _, p := range snap.Providers {
		if p.Ready {
			readyCount++
		}
	}
	activeCount := len(snap.ActiveTasks)
	clientsCount := len(snap.Clients)
	working := activeCount > 0 || snap.Scanning

	// Color del acento del agente según estado o proveedor activo.
	accentCol := rgba{251, 191, 36, 255} // Ámbar: listo esperando web
	if working {
		accentCol = rgba{34, 211, 238, 255}
		if activeCount > 0 {
			for _, p := range snap.Providers {
				if p.ID == snap.ActiveTasks[0].ProviderID {
					accentCol = parseHex(p.Color)
					break
				}
			}
		}
	} else if clientsCount > 0 {
		accentCol = rgba{74, 222, 128, 255} // Verde: Angular conectado
	}

	switch {
	case a.mode == modeMinimized && h <= 30:
		// Muesca mínima: solo el personaje pixel asomándose + luz de estado.
		a.drawSupremoSprite(x0+14, y0+3, 1, working, accentCol)
		glow := uint8(210)
		if working {
			glow = uint8(135 + 115*math.Sin(a.phase*1.4))
		}
		a.drawCircle(x0+w-18, y0+h/2, 3.8, rgba{accentCol.r, accentCol.g, accentCol.b, glow})
		a.drawCircle(x0+w-18, y0+h/2, 7.2, rgba{accentCol.r, accentCol.g, accentCol.b, 42})
		a.hitboxes = append(a.hitboxes, hitbox{x: x0, y: y0, w: w, h: h, action: "restore_compact"})

	case a.mode != modeExpanded || h < 210:
		// Píldora compacta estilo Mac: SIN nombre, solo el personaje animado + dots + tokens.
		spriteY := y0 + (h-24)/2
		if working {
			// Salto sutil mientras trabaja.
			spriteY += int(math.Round(-2.0 * math.Abs(math.Sin(a.phase))))
		}
		a.drawSupremoSprite(x0+12, spriteY, 1, working, accentCol)

		// Punto de estado pequeño junto al personaje.
		dotAlpha := uint8(255)
		if working {
			dotAlpha = uint8(140 + 115*math.Sin(a.phase*1.5))
		}
		a.drawCircle(x0+36, y0+h/2, 3.3, rgba{accentCol.r, accentCol.g, accentCol.b, dotAlpha})

		if working {
			lbl := "Escaneando…"
			if activeCount > 0 {
				lbl = snap.ActiveTasks[0].ProviderID + "…"
			}
			a.drawText(lbl, x0+46, y0+5, 86, h-10, a.fontSmall, rgba{226, 232, 240, 255}, dtLeft)
		} else {
			// Puntos de colores de las IAs listas.
			dx := x0 + 48
			for _, p := range snap.Providers {
				if !p.Ready {
					continue
				}
				a.drawCircle(dx, y0+h/2, 3.2, parseHex(p.Color))
				dx += 10
				if dx > x0+114 {
					break
				}
			}
		}

		tokStr := formatTokens(snap.TotalUsage.Total, snap.TotalUsage.Estimated) + " tok"
		a.drawText(tokStr, x0+w-72, y0+5, 60, h-10, a.fontMono, rgba{203, 213, 225, 255}, dtRight)

		a.hitboxes = append(a.hitboxes, hitbox{x: x0, y: y0, w: w, h: h, action: "expand"})

	default:
		// Tarjeta expandida: personaje animado (sin texto de marca), estado y botones.
		spriteY := y0 + 10
		if working {
			spriteY += int(math.Round(-2.0 * math.Abs(math.Sin(a.phase))))
		}
		a.drawSupremoSprite(x0+14, spriteY, 1, working, accentCol)
		a.drawCircle(x0+38, y0+21, 3.5, accentCol)

		statusTxt := fmt.Sprintf("%d IAs · %d web · :%d", readyCount, clientsCount, snap.Port)
		if activeCount > 0 {
			statusTxt = snap.ActiveTasks[0].ProviderID + " trabajando…"
		} else if snap.Scanning {
			statusTxt = "Escaneando IAs locales…"
		}
		a.drawText(statusTxt, x0+48, y0+10, 178, 22, a.fontBody, rgba{226, 232, 240, 255}, dtLeft)
		a.hitboxes = append(a.hitboxes, hitbox{x: x0, y: y0, w: w - 156, h: 40, action: "collapse"})

		// Botones: Minimizar (−), Re-escanear (↻), Abrir Panel (↗), Cerrar (×).
		a.drawPillBtn(x0+w-146, y0+10, 30, 22, "−", "minimize", "")
		a.drawPillBtn(x0+w-112, y0+10, 32, 22, "↻", "scan", "")
		a.drawPillBtn(x0+w-76, y0+10, 32, 22, "↗", "panel", "")
		a.drawPillBtn(x0+w-40, y0+10, 28, 22, "×", "quit", "")

		a.drawHLine(x0+14, y0+42, w-28, rgba{255, 255, 255, 20})

		// 3 KPIs.
		ky := y0 + 50
		kw := (w - 40) / 3
		a.drawKPI(x0+14, ky, kw, 44, "IAs LISTAS", fmt.Sprintf("%d/%d", readyCount, len(snap.Providers)), rgba{74, 222, 128, 255})
		a.drawKPI(x0+14+kw+6, ky, kw, 44, "CONECTADOS", fmt.Sprintf("%d web", clientsCount), rgba{34, 211, 238, 255})
		a.drawKPI(x0+14+(kw+6)*2, ky, kw, 44, "TOKENS", formatTokens(snap.TotalUsage.Total, snap.TotalUsage.Estimated), rgba{251, 191, 36, 255})

		// Lista de proveedores detectados.
		py := ky + 54
		for _, p := range snap.Providers {
			if py+30 > y0+h-52 {
				break
			}
			a.drawRoundedRect(x0+14, py, w-28, 28, 9, rgba{255, 255, 255, 11})
			col := parseHex(p.Color)
			if !p.Ready {
				col.a = 95
			}
			a.drawCircle(x0+26, py+14, 3.8, col)
			a.drawText(p.Name, x0+36, py+5, 112, 18, a.fontBody, rgba{241, 245, 249, 255}, dtLeft)

			meta := p.AuthHint
			if p.Ready && len(p.Models) > 0 {
				meta = fmt.Sprintf("%d modelos", len(p.Models))
				if p.Version != "" {
					meta = shortVer(p.Version) + " · " + meta
				}
			}
			a.drawText(meta, x0+148, py+6, 152, 17, a.fontSmall, rgba{148, 163, 184, 255}, dtLeft)

			if p.Ready {
				a.drawRoundedRect(x0+w-82, py+4, 62, 20, 7, rgba{74, 222, 128, 36})
				a.drawText("Probar", x0+w-82, py+4, 62, 20, a.fontSmall, rgba{74, 222, 128, 255}, dtCenter)
				a.hitboxes = append(a.hitboxes, hitbox{x: x0 + w - 82, y: py + 4, w: 62, h: 20, action: "test", arg: p.ID})
			} else {
				a.drawText("Off", x0+w-62, py+5, 42, 18, a.fontSmall, rgba{100, 116, 139, 255}, dtRight)
			}
			py += 32
		}

		// Pie con estado de tarea o pista de auto-cierre.
		fy := y0 + h - 46
		a.drawHLine(x0+14, fy-4, w-28, rgba{255, 255, 255, 18})
		if activeCount > 0 {
			t := snap.ActiveTasks[0]
			msg := fmt.Sprintf("▶ %s (%s) ejecutando…", t.ProviderID, emptyFallback(t.Model, "default"))
			a.drawText(msg, x0+16, fy+2, w-32, 18, a.fontSmall, accentCol, dtLeft)
			a.drawText("Clic fuera para retraer mientras trabaja", x0+16, fy+20, w-32, 16, a.fontSmall, rgba{148, 163, 184, 255}, dtLeft)
		} else if len(snap.RecentTasks) > 0 {
			t := snap.RecentTasks[0]
			tag := "✓"
			col := rgba{74, 222, 128, 255}
			if t.Status != "done" {
				tag = "!"
				col = rgba{251, 113, 133, 255}
			}
			line1 := fmt.Sprintf("%s %s · %s tok · %.1fs", tag, t.ProviderID, formatTokens(t.Usage.Total, t.Usage.Estimated), float64(t.DurationMs)/1000.0)
			a.drawText(line1, x0+16, fy+2, w-32, 18, a.fontSmall, col, dtLeft)
			preview := t.Output
			if preview == "" {
				preview = t.Error
			}
			a.drawText(preview, x0+16, fy+20, w-32, 16, a.fontSmall, rgba{148, 163, 184, 255}, dtLeft)
		} else {
			a.drawText("Clic fuera para retraer · «−» minimiza a muesca superior", x0+16, fy+5, w-32, 18, a.fontSmall, rgba{148, 163, 184, 255}, dtLeft)
			a.drawText("Arrastra la isla para moverla · Clic derecho minimiza", x0+16, fy+23, w-32, 16, a.fontSmall, rgba{100, 116, 139, 255}, dtLeft)
		}
	}

	a.winLeft = a.centerX - int32(winW)/2
	a.winTop = 0
	a.winW = int32(winW)
	a.winH = int32(winH)

	ptDst := point{x: a.winLeft, y: a.winTop}
	ptSrc := point{x: 0, y: 0}
	sz := size{cx: a.winW, cy: a.winH}
	bf := blendFunction{blendOp: acSrcOver, sourceConstantAlpha: 255, alphaFormat: acSrcAlpha}
	procUpdateLayeredWindow.Call(
		a.hwnd, 0,
		uintptr(unsafe.Pointer(&ptDst)),
		uintptr(unsafe.Pointer(&sz)),
		a.mainDC,
		uintptr(unsafe.Pointer(&ptSrc)),
		0,
		uintptr(unsafe.Pointer(&bf)),
		ulwAlpha,
	)
}

// drawSupremoSprite dibuja el personaje pixel-art 16x16 del Agente Supremo (robot coronado)
// con animaciones de parpadeo en reposo y brazos/ojos/núcleo activos cuando trabaja una IA.
func (a *windowApp) drawSupremoSprite(ox, oy, scale int, working bool, eyeCol rgba) {
	if scale < 1 {
		scale = 1
	}
	// Escala visual 1.25 -> 16px a 16-20px nítidos: usamos bloque de 1px (16x16) o 2px según tamaño.
	// En escala 1 usamos 16x16 nítido con halo suave.
	px := func(x, y, w, h int, c rgba) {
		for yy := y; yy < y+h; yy++ {
			for xx := x; xx < x+w; xx++ {
				for sy := 0; sy < scale; sy++ {
					for sx := 0; sx < scale; sx++ {
						a.blendPixel(ox+xx*scale+sx, oy+yy*scale+sy, c)
					}
				}
			}
		}
	}

	gold := rgba{251, 191, 36, 255}
	head := rgba{228, 228, 231, 255}
	visor := rgba{7, 8, 10, 255}
	body := rgba{34, 197, 94, 255}
	feet := rgba{82, 82, 91, 255}

	if working {
		// Halo sutil detrás del personaje cuando está trabajando.
		a.drawCircle(ox+8*scale, oy+8*scale, float64(10*scale), rgba{eyeCol.r, eyeCol.g, eyeCol.b, 38})
	}

	// Corona (#fbbf24)
	px(4, 0, 1, 4, gold)
	px(5, 1, 1, 3, gold)
	px(6, 2, 1, 2, gold)
	px(7, 0, 2, 4, gold)
	px(9, 2, 1, 2, gold)
	px(10, 1, 1, 3, gold)
	px(11, 0, 1, 4, gold)

	// Cabeza y visor
	px(3, 4, 10, 6, head)
	px(4, 5, 8, 4, visor)

	// Ojos animados: parpadeo natural en reposo, escaneo/brillo al trabajar.
	blinking := !working && math.Mod(a.phase, 14.0) > 13.4
	if blinking {
		px(5, 7, 2, 1, eyeCol)
		px(9, 7, 2, 1, eyeCol)
	} else if working {
		shift := 0
		if math.Sin(a.phase*1.6) > 0.35 {
			shift = 1
		} else if math.Sin(a.phase*1.6) < -0.35 {
			shift = -1
		}
		px(5+shift, 6, 2, 2, eyeCol)
		px(9+shift, 6, 2, 2, eyeCol)
	} else {
		px(5, 6, 2, 2, eyeCol)
		px(9, 6, 2, 2, eyeCol)
	}

	// Cuerpo
	px(4, 10, 8, 4, body)

	// Brazos: se mueven alternadamente al trabajar.
	leftArmY, rightArmY := 10, 10
	if working {
		if math.Sin(a.phase*2.2) >= 0 {
			leftArmY = 8
			rightArmY = 11
		} else {
			leftArmY = 11
			rightArmY = 8
		}
	}
	px(2, leftArmY, 1, 3, body)
	px(13, rightArmY, 1, 3, body)

	// Núcleo dorado (pulsa al trabajar)
	coreCol := gold
	if working {
		coreCol = rgba{255, 224, 102, uint8(170 + 85*math.Sin(a.phase*2.5))}
	}
	px(7, 11, 2, 2, coreCol)

	// Pies
	px(5, 14, 2, 2, feet)
	px(9, 14, 2, 2, feet)
}

func (a *windowApp) drawPillBtn(x, y, w, h int, label, action, arg string) {
	a.drawRoundedRect(x, y, w, h, 8, rgba{255, 255, 255, 20})
	a.drawText(label, x, y, w, h, a.fontSmall, rgba{226, 232, 240, 255}, dtCenter)
	a.hitboxes = append(a.hitboxes, hitbox{x: x, y: y, w: w, h: h, action: action, arg: arg})
}

func (a *windowApp) drawKPI(x, y, w, h int, title, value string, valCol rgba) {
	a.drawRoundedRect(x, y, w, h, 10, rgba{255, 255, 255, 13})
	a.drawText(title, x+8, y+5, w-16, 14, a.fontSmall, rgba{148, 163, 184, 255}, dtLeft)
	a.drawText(value, x+8, y+20, w-16, 20, a.fontMono, valCol, dtLeft)
}

func (a *windowApp) drawHLine(x, y, w int, col rgba) {
	if y < 0 || y >= canvasH {
		return
	}
	for px := x; px < x+w; px++ {
		a.blendPixel(px, y, col)
	}
}

func (a *windowApp) drawCircle(cx, cy int, r float64, col rgba) {
	minX := max(0, int(math.Floor(float64(cx)-r-1)))
	maxX := min(canvasW-1, int(math.Ceil(float64(cx)+r+1)))
	minY := max(0, int(math.Floor(float64(cy)-r-1)))
	maxY := min(canvasH-1, int(math.Ceil(float64(cy)+r+1)))
	for y := minY; y <= maxY; y++ {
		dy := float64(y-cy) + 0.5
		for x := minX; x <= maxX; x++ {
			dx := float64(x-cx) + 0.5
			dist := math.Sqrt(dx*dx+dy*dy) - r
			if dist < 1.0 {
				cov := clamp01(0.5 - dist)
				a.blendPixel(x, y, rgba{col.r, col.g, col.b, uint8(float64(col.a) * cov)})
			}
		}
	}
}

// drawNotchRect dibuja un rectángulo con borde superior plano (pegado arriba) y esquinas inferiores redondeadas.
func (a *windowApp) drawNotchRect(x0, y0, w, h int, r float64, col rgba, maxW, maxH int) {
	if w <= 0 || h <= 0 {
		return
	}
	if r > float64(w)/2 {
		r = float64(w) / 2
	}
	if r > float64(h) {
		r = float64(h)
	}
	// Extendemos el SDF hacia arriba (-r) para que las esquinas superiores sean rectas pegadas a y=0.
	extY := y0 - int(math.Ceil(r))
	extH := h + int(math.Ceil(r))
	cx := float64(x0) + float64(w)/2
	cy := float64(extY) + float64(extH)/2
	bx := float64(w)/2 - r
	by := float64(extH)/2 - r

	minX := max(0, x0-1)
	maxX := min(maxW-1, x0+w+1)
	minY := max(0, y0)
	maxY := min(maxH-1, y0+h+1)

	for y := minY; y <= maxY; y++ {
		py := math.Abs(float64(y)+0.5-cy) - by
		qy := math.Max(py, 0)
		for x := minX; x <= maxX; x++ {
			px := math.Abs(float64(x)+0.5-cx) - bx
			qx := math.Max(px, 0)
			sdf := math.Sqrt(qx*qx+qy*qy) + math.Min(math.Max(px, py), 0) - r
			if sdf < 1.0 {
				cov := clamp01(0.5 - sdf)
				a.blendPixel(x, y, rgba{col.r, col.g, col.b, uint8(float64(col.a) * cov)})
			}
		}
	}
}

func (a *windowApp) drawNotchBorder(x0, y0, w, h int, r float64, col rgba, maxW, maxH int) {
	if w <= 0 || h <= 0 {
		return
	}
	if r > float64(w)/2 {
		r = float64(w) / 2
	}
	if r > float64(h) {
		r = float64(h)
	}
	extY := y0 - int(math.Ceil(r))
	extH := h + int(math.Ceil(r))
	cx := float64(x0) + float64(w)/2
	cy := float64(extY) + float64(extH)/2
	bx := float64(w)/2 - r
	by := float64(extH)/2 - r

	minX := max(0, x0-1)
	maxX := min(maxW-1, x0+w+1)
	minY := max(0, y0)
	maxY := min(maxH-1, y0+h+1)

	for y := minY; y <= maxY; y++ {
		py := math.Abs(float64(y)+0.5-cy) - by
		qy := math.Max(py, 0)
		for x := minX; x <= maxX; x++ {
			px := math.Abs(float64(x)+0.5-cx) - bx
			qx := math.Max(px, 0)
			sdf := math.Sqrt(qx*qx+qy*qy) + math.Min(math.Max(px, py), 0) - r
			d := math.Abs(sdf + 0.5)
			if d < 1.1 {
				cov := clamp01(1.0 - d)
				a.blendPixel(x, y, rgba{col.r, col.g, col.b, uint8(float64(col.a) * cov)})
			}
		}
	}
}

func (a *windowApp) drawRoundedRect(x0, y0, w, h int, r float64, col rgba) {
	if w <= 0 || h <= 0 {
		return
	}
	if r > float64(w)/2 {
		r = float64(w) / 2
	}
	if r > float64(h)/2 {
		r = float64(h) / 2
	}
	cx := float64(x0) + float64(w)/2
	cy := float64(y0) + float64(h)/2
	bx := float64(w)/2 - r
	by := float64(h)/2 - r

	minX := max(0, x0-1)
	maxX := min(canvasW-1, x0+w+1)
	minY := max(0, y0-1)
	maxY := min(canvasH-1, y0+h+1)

	for y := minY; y <= maxY; y++ {
		py := math.Abs(float64(y)+0.5-cy) - by
		qy := math.Max(py, 0)
		for x := minX; x <= maxX; x++ {
			px := math.Abs(float64(x)+0.5-cx) - bx
			qx := math.Max(px, 0)
			sdf := math.Sqrt(qx*qx+qy*qy) + math.Min(math.Max(px, py), 0) - r
			if sdf < 1.0 {
				cov := clamp01(0.5 - sdf)
				a.blendPixel(x, y, rgba{col.r, col.g, col.b, uint8(float64(col.a) * cov)})
			}
		}
	}
}

func (a *windowApp) drawText(text string, x, y, w, h int, font uintptr, col rgba, align uint32) {
	if text == "" || w <= 0 || h <= 0 {
		return
	}
	x0, y0 := max(0, x), max(0, y)
	x1, y1 := min(canvasW, x+w), min(canvasH, y+h)
	if x0 >= x1 || y0 >= y1 {
		return
	}
	for py := y0; py < y1; py++ {
		row := py * canvasW
		for px := x0; px < x1; px++ {
			a.textPix[row+px] = 0
		}
	}
	procSelectObject.Call(a.textDC, font)
	rc := rect{left: int32(x), top: int32(y), right: int32(x + w), bottom: int32(y + h)}
	u16, _ := syscall.UTF16FromString(text)
	flags := uintptr(align | dtVCenter | dtSingleLine | dtEndEllipsis | dtNoPrefix)
	procDrawTextW.Call(a.textDC, uintptr(unsafe.Pointer(&u16[0])), uintptr(len(u16)-1), uintptr(unsafe.Pointer(&rc)), flags)

	for py := y0; py < y1; py++ {
		row := py * canvasW
		for px := x0; px < x1; px++ {
			pix := a.textPix[row+px]
			cov := uint8(pix & 0xFF)
			if cov == 0 {
				continue
			}
			effA := uint8((uint32(cov) * uint32(col.a)) / 255)
			a.blendPixel(px, py, rgba{col.r, col.g, col.b, effA})
		}
	}
}

func (a *windowApp) blendPixel(x, y int, src rgba) {
	if x < 0 || x >= canvasW || y < 0 || y >= canvasH || src.a == 0 {
		return
	}
	idx := y*canvasW + x
	dst := a.mainPix[idx]

	sa := uint32(src.a)
	invA := 255 - sa

	db := dst & 0xFF
	dg := (dst >> 8) & 0xFF
	dr := (dst >> 16) & 0xFF
	da := (dst >> 24) & 0xFF

	sb := (uint32(src.b) * sa) / 255
	sg := (uint32(src.g) * sa) / 255
	sr := (uint32(src.r) * sa) / 255

	ob := sb + (db*invA)/255
	og := sg + (dg*invA)/255
	or := sr + (dr*invA)/255
	oa := sa + (da*invA)/255
	if oa > 255 {
		oa = 255
	}
	a.mainPix[idx] = (oa << 24) | (or << 16) | (og << 8) | ob
}

func parseHex(s string) rgba {
	s = strings.TrimPrefix(strings.TrimSpace(s), "#")
	if len(s) != 6 {
		return rgba{148, 163, 184, 255}
	}
	v, err := strconv.ParseUint(s, 16, 32)
	if err != nil {
		return rgba{148, 163, 184, 255}
	}
	return rgba{r: uint8(v >> 16), g: uint8((v >> 8) & 0xFF), b: uint8(v & 0xFF), a: 255}
}

func formatTokens(n int, est bool) string {
	var s string
	if n >= 1000 {
		s = fmt.Sprintf("%.1fk", float64(n)/1000.0)
	} else {
		s = strconv.Itoa(n)
	}
	if est && n > 0 {
		return "~" + s
	}
	return s
}

func shortVer(v string) string {
	parts := strings.Fields(v)
	if len(parts) == 0 {
		return ""
	}
	if len(parts[0]) <= 12 {
		return parts[0]
	}
	return parts[0][:12]
}

func emptyFallback(s, fb string) string {
	if strings.TrimSpace(s) == "" {
		return fb
	}
	return s
}

func clamp01(v float64) float64 {
	if v < 0 {
		return 0
	}
	if v > 1 {
		return 1
	}
	return v
}

func openURL(u string) {
	if u == "" {
		return
	}
	cmd := exec.Command("rundll32", "url.dll,FileProtocolHandler", u)
	procutil.HideWindow(cmd)
	_ = cmd.Start()
}

var _ = time.Second
