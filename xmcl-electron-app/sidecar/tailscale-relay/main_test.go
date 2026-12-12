package main

import (
	"context"
	"errors"
	"net"
	"strings"
	"testing"
	"time"
)

func TestValidTargetHost(t *testing.T) {
	tests := []struct {
		host string
		want bool
	}{
		{host: "minecraft.example.ts.net", want: true},
		{host: "100.64.0.10", want: true},
		{host: "fd7a:115c:a1e0::1", want: true},
		{host: "server-1.tailnet.ts.net.", want: true},
		{host: "100.127.255.254", want: true},
		{host: "server.ts.net.attacker.example", want: false},
		{host: "server.ts.net:25565", want: false},
		{host: "fd7a:115c:a1e1::1", want: false},
		{host: "", want: false},
		{host: "bad host", want: false},
		{host: "bad..host", want: false},
		{host: "-bad.example", want: false},
		{host: "bad.example/other", want: false},
		{host: "public.example.com", want: false},
		{host: "127.0.0.1", want: false},
		{host: "100.128.0.1", want: false},
		{host: "2001:db8::1", want: false},
		{host: strings.Repeat("a", 254), want: false},
	}
	for _, test := range tests {
		t.Run(test.host, func(t *testing.T) {
			if got := validTargetHost(test.host); got != test.want {
				t.Fatalf("validTargetHost(%q) = %v, want %v", test.host, got, test.want)
			}
		})
	}
}

func TestValidAuthURL(t *testing.T) {
	tests := []struct {
		url  string
		want bool
	}{
		{url: "https://login.tailscale.com/a/123?next=%2F", want: true},
		{url: "http://login.tailscale.com/a/123", want: false},
		{url: "https://login.tailscale.com.evil.example/a/123", want: false},
		{url: "https://login.tailscale.com:8443/a/123", want: false},
		{url: "https://user@login.tailscale.com/a/123", want: false},
		{url: "https://login.tailscale.com/a/123#fragment", want: false},
	}
	for _, test := range tests {
		t.Run(test.url, func(t *testing.T) {
			if got := validAuthURL(test.url); got != test.want {
				t.Fatalf("validAuthURL(%q) = %v, want %v", test.url, got, test.want)
			}
		})
	}
}

func TestWaitForTargetRetriesUntilReachable(t *testing.T) {
	attempts := 0
	var remote net.Conn
	err := waitForTarget(context.Background(), func(context.Context, string, string) (net.Conn, error) {
		attempts++
		if attempts < 3 {
			return nil, errors.New("connection refused")
		}
		local, peer := net.Pipe()
		remote = peer
		return local, nil
	}, "server.tailnet.ts.net:25565", 2*time.Second)
	if remote != nil {
		defer remote.Close()
	}
	if err != nil {
		t.Fatalf("waitForTarget returned an error: %v", err)
	}
	if attempts != 3 {
		t.Fatalf("waitForTarget made %d attempts, want 3", attempts)
	}
}

func TestWaitForTargetReportsUnreachableTargetAfterTimeout(t *testing.T) {
	err := waitForTarget(context.Background(), func(context.Context, string, string) (net.Conn, error) {
		return nil, errors.New("connection refused")
	}, "server.tailnet.ts.net:25565", 40*time.Millisecond)
	if !errors.Is(err, errTargetUnreachable) {
		t.Fatalf("waitForTarget error = %v, want errTargetUnreachable", err)
	}
	if targetReadyTimeout != 12*time.Second {
		t.Fatalf("targetReadyTimeout = %s, want 12s", targetReadyTimeout)
	}
}

func TestWaitForTargetStopsWhenCancelled(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	started := make(chan struct{})
	done := make(chan error, 1)
	go func() {
		done <- waitForTarget(ctx, func(ctx context.Context, _, _ string) (net.Conn, error) {
			close(started)
			<-ctx.Done()
			return nil, ctx.Err()
		}, "server.tailnet.ts.net:25565", targetReadyTimeout)
	}()
	<-started
	cancel()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatalf("waitForTarget error = %v, want context.Canceled", err)
		}
	case <-time.After(time.Second):
		t.Fatal("waitForTarget did not stop after its context was cancelled")
	}
}

func TestProxyConnectionsStopsOnContextCancel(t *testing.T) {
	local, localPeer := net.Pipe()
	remote, remotePeer := net.Pipe()
	defer localPeer.Close()
	defer remotePeer.Close()

	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		proxyConnections(ctx, local, remote)
		close(done)
	}()
	cancel()

	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("proxyConnections did not stop after its context was cancelled")
	}
}
