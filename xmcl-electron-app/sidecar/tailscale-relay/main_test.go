package main

import "testing"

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
		{host: "", want: false},
		{host: "bad host", want: false},
		{host: "bad..host", want: false},
		{host: "-bad.example", want: false},
		{host: "bad.example/other", want: false},
		{host: "public.example.com", want: false},
		{host: "127.0.0.1", want: false},
		{host: "100.128.0.1", want: false},
		{host: "2001:db8::1", want: false},
		{host: "a" + string(make([]byte, 254)), want: false},
	}
	for _, test := range tests {
		t.Run(test.host, func(t *testing.T) {
			if got := validTargetHost(test.host); got != test.want {
				t.Fatalf("validTargetHost(%q) = %v, want %v", test.host, got, test.want)
			}
		})
	}
}
