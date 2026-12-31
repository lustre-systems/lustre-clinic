// Package tailnet puts a Tailscale node inside the app. It opens one door: a
// SOCKS5 proxy on 127.0.0.1 that connects to tailnet addresses only.
package tailnet

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"log"
	"net"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"tailscale.com/net/socks5"
	"tailscale.com/tsnet"
)

// proxyUser is fixed; the password is what keeps other apps out.
const proxyUser = "lustre"

const (
	// Shorter than the app's own request timeouts, so a dead tunnel fails in time
	// for the request to go over the Tailscale app instead.
	fallbackDialTimeout = 2 * time.Second
	// With nothing to fall back to, the app's own timeouts decide. The first
	// connection over mobile data can take several seconds.
	onlyWayDialTimeout = 10 * time.Second

	statusTimeout = 2 * time.Second
)

// Platform is implemented by the host app, because Android hides the network
// interface list from native code.
type Platform interface {
	InterfacesJSON() string
	DefaultInterface() string
	// HasTailscaleApp says whether a request can go another way.
	HasTailscaleApp() bool
}

type Config struct {
	StateDir   string
	Hostname   string
	AuthKey    string // only for the first start, a joined node ignores it
	ControlURL string // empty means Tailscale's own
}

func NewConfig() *Config {
	return &Config{}
}

type Node struct {
	server   *tsnet.Server
	platform Platform
	listener net.Listener
	password string
	isUp     atomic.Bool
	closing  sync.Once
}

// Start returns as soon as the local proxy listens. Connections made before
// the tailnet is up wait for it.
func Start(config *Config, platform Platform) (*Node, error) {
	usePlatform(platform)

	if err := os.MkdirAll(config.StateDir, 0o700); err != nil {
		return nil, fmt.Errorf("create state dir: %w", err)
	}

	server := &tsnet.Server{
		Dir:        config.StateDir,
		Hostname:   config.Hostname,
		AuthKey:    config.AuthKey,
		ControlURL: config.ControlURL,
		UserLogf:   func(string, ...any) {}, // it prints login URLs
	}
	if err := server.Start(); err != nil {
		return nil, fmt.Errorf("start node: %w", err)
	}

	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		server.Close()
		return nil, fmt.Errorf("listen: %w", err)
	}

	node := &Node{server: server, platform: platform, listener: listener, password: rand.Text()}
	go node.serve()
	return node, nil
}

func (n *Node) serve() {
	proxy := newProxy(n.password, n.dial)
	err := proxy.Serve(n.listener)
	if err != nil && !errors.Is(err, net.ErrClosed) {
		log.Printf("tailnet proxy stopped: %v", err)
	}
}

func newProxy(password string, dial dialFunc) *socks5.Server {
	return &socks5.Server{
		Dialer:   tailnetOnly(dial),
		Username: proxyUser,
		Password: password,
		Logf:     func(string, ...any) {}, // one line per failed request is noise
	}
}

// dial waits for the tailnet first. tsnet's own Dial fails at once while the
// node is still starting, which is always the case when an alarm wakes the app.
func (n *Node) dial(ctx context.Context, network, address string) (net.Conn, error) {
	if err := n.awaitUp(ctx); err != nil {
		return nil, err
	}
	ctx, cancel := context.WithTimeout(ctx, dialTimeout(n.platform))
	defer cancel()
	return n.server.Dial(ctx, network, address)
}

func dialTimeout(platform Platform) time.Duration {
	if platform.HasTailscaleApp() {
		return fallbackDialTimeout
	}
	return onlyWayDialTimeout
}

func (n *Node) awaitUp(ctx context.Context) error {
	if n.isUp.Load() {
		return nil
	}
	if _, err := n.server.Up(ctx); err != nil {
		return err
	}
	n.isUp.Store(true)
	return nil
}

// ProxyPort is where the proxy listens on 127.0.0.1.
func (n *Node) ProxyPort() int {
	return n.listener.Addr().(*net.TCPAddr).Port
}

func (n *Node) ProxyUser() string {
	return proxyUser
}

// ProxyPassword changes on every start: any app on the phone can reach
// 127.0.0.1, and only this one may use the tunnel.
func (n *Node) ProxyPassword() string {
	return n.password
}

func (n *Node) IsUp() bool {
	return n.isUp.Load()
}

// WaitUntilUp blocks until the node is on the tailnet, or returns why it is not.
func (n *Node) WaitUntilUp(timeoutMs int64) error {
	timeout := time.Duration(timeoutMs) * time.Millisecond
	ctx, cancel := context.WithTimeout(context.Background(), timeout)
	defer cancel()
	return n.awaitUp(ctx)
}

// NodeID is the ID Tailscale's API knows this phone by.
func (n *Node) NodeID() (string, error) {
	client, err := n.server.LocalClient()
	if err != nil {
		return "", err
	}
	ctx, cancel := context.WithTimeout(context.Background(), statusTimeout)
	defer cancel()

	status, err := client.StatusWithoutPeers(ctx)
	if err != nil {
		return "", err
	}
	return string(status.Self.ID), nil
}

// NetworkChanged tells the node to look at the phone's network again.
func (n *Node) NetworkChanged() {
	refreshDefaultInterface()
	monitor, ok := n.server.Sys().NetMon.GetOK()
	if ok {
		monitor.InjectEvent()
	}
}

func (n *Node) Stop() {
	n.closing.Do(func() {
		n.listener.Close()
		n.server.Close()
	})
}
