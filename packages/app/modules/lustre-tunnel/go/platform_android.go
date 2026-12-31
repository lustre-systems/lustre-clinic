package tailnet

import (
	"sync"
	"sync/atomic"

	"tailscale.com/net/netmon"
)

type platformHolder struct{ Platform }

var (
	current      atomic.Pointer[platformHolder]
	registerOnce sync.Once
)

// Without this, starting fails with "netlinkrib: permission denied"
// (tailscale/tailscale#17311).
func usePlatform(platform Platform) {
	current.Store(&platformHolder{platform})
	registerOnce.Do(func() {
		netmon.RegisterInterfaceGetter(androidInterfaces)
	})
	refreshDefaultInterface()
}

func androidInterfaces() ([]netmon.Interface, error) {
	return parseInterfaces(current.Load().InterfacesJSON())
}

func refreshDefaultInterface() {
	name := current.Load().DefaultInterface()
	netmon.UpdateLastKnownDefaultRouteInterface(name)
}
