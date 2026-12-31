package tailnet

import (
	"context"
	"io"
	"net"
	"testing"

	"golang.org/x/net/proxy"
)

const password = "the-password"

func echoServer(t *testing.T) string {
	t.Helper()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { listener.Close() })
	go func() {
		for {
			conn, err := listener.Accept()
			if err != nil {
				return
			}
			go io.Copy(conn, conn)
		}
	}()
	return listener.Addr().String()
}

// Starts the proxy with every tailnet address leading to the echo server.
func startProxy(t *testing.T) string {
	t.Helper()
	echo := echoServer(t)
	dial := func(ctx context.Context, network, _ string) (net.Conn, error) {
		var dialer net.Dialer
		return dialer.DialContext(ctx, network, echo)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { listener.Close() })
	go newProxy(password, dial).Serve(listener)
	return listener.Addr().String()
}

func connect(t *testing.T, given, address string) (net.Conn, error) {
	t.Helper()
	auth := &proxy.Auth{User: proxyUser, Password: given}
	dialer, err := proxy.SOCKS5("tcp", startProxy(t), auth, proxy.Direct)
	if err != nil {
		t.Fatal(err)
	}
	return dialer.Dial("tcp", address)
}

func TestProxyCarriesBytesToATailnetAddress(t *testing.T) {
	conn, err := connect(t, password, "100.100.1.1:3000")
	if err != nil {
		t.Fatal(err)
	}
	defer conn.Close()

	if _, err := conn.Write([]byte("hello")); err != nil {
		t.Fatal(err)
	}
	answer := make([]byte, 5)
	if _, err := io.ReadFull(conn, answer); err != nil {
		t.Fatal(err)
	}
	if string(answer) != "hello" {
		t.Fatalf("got %q", answer)
	}
}

func TestProxyRefusesAnotherApp(t *testing.T) {
	if _, err := connect(t, "a guess", "100.100.1.1:3000"); err == nil {
		t.Fatal("connected with the wrong password")
	}
}

func TestProxyRefusesAddressesOutsideTheTailnet(t *testing.T) {
	if _, err := connect(t, password, "192.168.1.1:80"); err == nil {
		t.Fatal("connected outside the tailnet")
	}
}

func TestIsTailnetAddress(t *testing.T) {
	cases := map[string]bool{
		"100.125.78.21:3000":                  true,
		"[fd7a:115c:a1e0::1]:3000":            true,
		"smilemakers.tailad17f9.ts.net:3000":  true,
		"SMILEMAKERS.tailad17f9.TS.NET.:3000": true,
		"100.200.1.1:3000":                    false,
		"127.0.0.1:3000":                      false,
		"ts.net.example.com:80":               false,
		"100.125.78.21":                       false,
	}
	for address, want := range cases {
		if got := isTailnetAddress(address); got != want {
			t.Errorf("isTailnetAddress(%q) = %v", address, got)
		}
	}
}

func TestParseInterfaces(t *testing.T) {
	text := `[{"name":"wlan0","index":3,"mtu":1500,"up":true,"addresses":["192.168.1.5/24","junk"]}]`
	interfaces, err := parseInterfaces(text)
	if err != nil {
		t.Fatal(err)
	}
	if len(interfaces) != 1 || interfaces[0].Name != "wlan0" || !interfaces[0].IsUp() {
		t.Fatalf("got %+v", interfaces)
	}
	if len(interfaces[0].AltAddrs) != 1 {
		t.Fatalf("got addresses %v", interfaces[0].AltAddrs)
	}
}

type fakePhone struct{ hasTailscaleApp bool }

func (fakePhone) InterfacesJSON() string   { return "[]" }
func (fakePhone) DefaultInterface() string { return "" }
func (p fakePhone) HasTailscaleApp() bool  { return p.hasTailscaleApp }

func TestDialGivesUpEarlyOnlyWithTheTailscaleAppToFallBackTo(t *testing.T) {
	if got := dialTimeout(fakePhone{hasTailscaleApp: true}); got != fallbackDialTimeout {
		t.Errorf("with the Tailscale app: %v", got)
	}
	if got := dialTimeout(fakePhone{hasTailscaleApp: false}); got != onlyWayDialTimeout {
		t.Errorf("without it: %v", got)
	}
}
