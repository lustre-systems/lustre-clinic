package tailnet

import (
	"encoding/json"
	"net"
	"net/netip"

	"tailscale.com/net/netmon"
)

type platformInterface struct {
	Name      string   `json:"name"`
	Index     int      `json:"index"`
	MTU       int      `json:"mtu"`
	Up        bool     `json:"up"`
	Loopback  bool     `json:"loopback"`
	Multicast bool     `json:"multicast"`
	Addresses []string `json:"addresses"` // CIDR, such as 192.168.1.5/24
}

func parseInterfaces(text string) ([]netmon.Interface, error) {
	var listed []platformInterface
	if err := json.Unmarshal([]byte(text), &listed); err != nil {
		return nil, err
	}

	var interfaces []netmon.Interface
	for _, item := range listed {
		interfaces = append(interfaces, item.toNetmon())
	}
	return interfaces, nil
}

func (item platformInterface) toNetmon() netmon.Interface {
	var flags net.Flags
	if item.Up {
		flags |= net.FlagUp | net.FlagRunning
	}
	if item.Loopback {
		flags |= net.FlagLoopback
	}
	if item.Multicast {
		flags |= net.FlagMulticast
	}

	addresses := []net.Addr{} // nil would make netmon ask the system
	for _, text := range item.Addresses {
		prefix, err := netip.ParsePrefix(text)
		if err != nil {
			continue
		}
		ip := net.IP(prefix.Addr().AsSlice())
		mask := net.CIDRMask(prefix.Bits(), prefix.Addr().BitLen())
		addresses = append(addresses, &net.IPNet{IP: ip, Mask: mask})
	}

	base := &net.Interface{Index: item.Index, MTU: item.MTU, Name: item.Name, Flags: flags}
	return netmon.Interface{Interface: base, AltAddrs: addresses}
}
