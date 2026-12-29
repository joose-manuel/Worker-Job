//go:build darwin

package island

import (
	"context"
	"fmt"
	"log"
	"os/exec"

	"worker-job/bridge/internal/state"
)

type Callbacks struct {
	OnScan        func()
	OnTest        func(providerID string)
	OnOpenPanel   func()
	OnRequestQuit func()
}

// Run abre una isla flotante nativa en macOS en la capa más superior (NSStatusWindowLevel)
// anclada al borde superior (y=0) con WKWebView transparente.
func Run(ctx context.Context, _ *state.Store, panelURL string, _ Callbacks) error {
	islandURL := panelURL + "/island"
	jxa := fmt.Sprintf(`
ObjC.import('Cocoa');
ObjC.import('WebKit');
var app = $.NSApplication.sharedApplication;
app.setActivationPolicy($.NSApplicationActivationPolicyAccessory);
var screen = $.NSScreen.mainScreen.frame;
var w = 420, h = 420;
var x = (screen.size.width - w) / 2;
var y = screen.size.height - h;
var rect = $.NSMakeRect(x, y, w, h);
var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(
  rect,
  $.NSWindowStyleMaskBorderless,
  $.NSBackingStoreBuffered,
  false
);
win.setOpaque(false);
win.setBackgroundColor($.NSColor.clearColor);
win.setHasShadow(false);
win.setLevel($.NSStatusWindowLevel + 1);
win.setCollectionBehavior($.NSWindowCollectionBehaviorCanJoinAllSpaces | $.NSWindowCollectionBehaviorFullScreenAuxiliary | $.NSWindowCollectionBehaviorStationary);
var cfg = $.WKWebViewConfiguration.alloc.init;
var web = $.WKWebView.alloc.initWithFrameConfiguration($.NSMakeRect(0, 0, w, h), cfg);
web.setValueForKey($.NSNumber.numberWithBool(false), $('drawsBackground'));
var url = $.NSURL.URLWithString($(%q));
web.loadRequest($.NSURLRequest.requestWithURL(url));
win.setContentView(web);
win.makeKeyAndOrderFront(null);
app.run;
`, islandURL)

	cmd := exec.CommandContext(ctx, "osascript", "-l", "JavaScript", "-e", jxa)
	if err := cmd.Start(); err != nil {
		log.Printf("No se pudo abrir la isla nativa macOS (%v). Abre %s en tu navegador.", err, panelURL)
		<-ctx.Done()
		return nil
	}
	_ = cmd.Wait()
	return nil
}
