// rpcfwd: local plain-HTTP reverse proxy to the Onyx RPC.
// Needed because gnokey's tm2 client does not honor HTTPS_PROXY, while
// Go's default http client does. Cloudflare in front of the RPC rejects
// Go's default User-Agent, so we masquerade as curl.
// Listens on 127.0.0.1:26657.
package main

import (
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
)

func main() {
	target, _ := url.Parse("https://rpc.onyx.testnets.gno.land:443")
	proxy := httputil.NewSingleHostReverseProxy(target)
	orig := proxy.Director
	proxy.Director = func(r *http.Request) {
		orig(r)
		r.Host = target.Host
		r.Header.Set("User-Agent", "curl/8.5.0")
		r.Header.Set("Accept", "*/*")
	}
	log.Println("forwarding 127.0.0.1:26657 ->", target)
	log.Fatal(http.ListenAndServe("127.0.0.1:26657", proxy))
}
