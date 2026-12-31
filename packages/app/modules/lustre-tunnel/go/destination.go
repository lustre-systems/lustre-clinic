package tailnet

import (
	"context"
	"errors"
	"net"
	"net/netip"
	"strings"

	"tailscale.com/net/tsaddr"
)

type dialFunc func(ctx context.Context, network, address string) (net.Conn, error)

var errOutsideTailnet = errors.New("not a tailnet address")

// tailnetOnly refuses everything else: tsnet would dial it over the phone's own
// network, which turns the proxy into a way out for any address.
func tailnetOnly(dial dialFunc) dialFunc {
	return func(ctx context.Context, network, address string) (net.Conn, error) {
		if !isTailnetAddress(address) {
			return nil, errOutsideTailnet
		}
		return dial(ctx, network, address)
	}
}

func isTailnetAddress(address string) bool {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return false
	}
	ip, err := netip.ParseAddr(host)
	if err == nil {
		return tsaddr.IsTailscaleIP(ip)
	}
	name := strings.TrimSuffix(strings.ToLower(host), ".")
	return strings.HasSuffix(name, ".ts.net")
}
