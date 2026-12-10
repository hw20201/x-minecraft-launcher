import { once } from 'node:events'
import { createServer as createHttpServer, type Server } from 'node:http'
import { createServer as createHttpsServer } from 'node:https'
import { createConnection, type Server as NetServer } from 'node:net'
import type { Duplex } from 'node:stream'

// Test-only localhost certificate (valid 2020–2120) and private key.
// Neither is used by the launcher.
export const localTls = {
  key: `-----BEGIN PRIVATE KEY-----
MIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQCG6AosMG3MbL9x
EeffofEa6jlreIwLDQlj+23/Af8AUqFDkLzG5DWRPuHJqU2vZZPcwkOJTzPhRXZB
ERTU80EbNZXptg2XxHbAMI7k+Q0Isy53RQTa7R2KEmaJllRH6CToLEMVU4sOwRO2
KTGouh5zHapta+MuIlnHPTIB7YpEKdHgVf5LJoi5RMPMu1U//Tug9Y20WHE4P9Fu
zGEjMgzMjUCcm4bVPPfQzVbVfx3LRMTz/N46SK4CVxYwHb9UOzWnMuboxUpkh/g4
oeirCqtGC2nT4ts2WpZcV5vh1RG7lHTaYf13O0ERWE4imiUMCkDbfTwAbJxOaXDj
nzsOAsSPAgMBAAECggEABh1z2JeZYoV2EroCY1tZLSR7gH5GWs83IxZn4Kyb0nfs
YhOoJZvSkcg36TGIw+/myUBFBMRXpa5wXc1YabldCiQJAj8DqWLOad0e8mIXpSf6
GI3tr77FHVfC2MRnrZq9kYiawddiRkOaO8zs41O3GEtlSPB1q8cC1XUrVHW1VBbr
AoPKtS+UXWnDAdrGEPn9G5UoSJMAMIH92wVMbFIiPyENWmOWIYvF9O3DY7ES25eQ
6AqBhnWWbVfoHS2DuXatxJStEqbhWs85CB6VI4gtqWMg4Pk/mIsoBdi89FzJ39Zk
0+LdYXUzY2j9oJL29/uMHsqmcCBNJDhkghSFY1RnAQKBgQC94ewFuijxWyASYQNo
fW7ybs7972E5DTqgXT9/gRpNsGe35813ab4YgRadjHU01/wZVluVQbrBkqO6DUVC
GmG+NWdR8iLtq5v8tyUbs8NYAzx/XHz0x1db0huiiy/N2p4Mdvf5ilNQnXQE3ocN
+591wwgEBQ+BeNtTv+hECeC5mQKBgQC14Y/l3jynQOPaPmimWNeHONl5cblWMxrv
JJT47vid6Nifnqm05SB3YVFaezXtX8WGa+2snzzXgGPWaZlyDcAGVKEn3XmSWbva
Pbqfvg8mi1uW7KTRIyugBri+wkXRulUk3BZCDydoII5AKzRza6ln2V4/U3yX6q3+
XNjKrVfYZwKBgDGYtytvyo3wPVpPmLJMQRR1uP8+7WgXen60nIdTU2mDcDPrChHs
vshrv1p7e4nH+IMtuVItDvjMspNAMBzqAynJjSksU888icvikoC/3YA5qC2kHMda
4giLwsgcDup39dxPnsnBRa3C0rEK5r/SP35k6M0T/U7WIIOplqNe6SHRAoGAZqGa
ZnaqOSK3sC4pNTzKmcYtiYbvs0FxQGKfIX0Pk2OR4ThRwP7N/C9RDcKa4pB5UGnU
muTcGyqaq6G48Y/qvGfC7FDgSgISq4rLpVpFCFX438g3FMBI3KsOUq4jYb5IT11V
vf75GJvOSU1X8o1c8XnJ4egFVWAawH654lxARp8CgYAptE+1mB0PGhe1kzmfiBaQ
USPQgJ5iJnrT2xElin8AyoHrzs7DqQOJSO13itniamy2Z9YWXrm300Ub0cV9ktdb
0FQ/HL/t4dtvy2CrCApW51gRzl36ptiv9ocxuqdMaOvFC3V4QIxaiDSqcqX16UOu
YAcnGK5DizqAllGhcBtKXw==
-----END PRIVATE KEY-----`,
  cert: `-----BEGIN CERTIFICATE-----
MIIC1DCCAbygAwIBAgIBATANBgkqhkiG9w0BAQsFADAUMRIwEAYDVQQDDAlsb2Nh
bGhvc3QwIBcNMjAwMTAxMDAwMDAwWhgPMjEyMDAxMDEwMDAwMDBaMBQxEjAQBgNV
BAMMCWxvY2FsaG9zdDCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBAIbo
Ciwwbcxsv3ER59+h8RrqOWt4jAsNCWP7bf8B/wBSoUOQvMbkNZE+4cmpTa9lk9zC
Q4lPM+FFdkERFNTzQRs1lem2DZfEdsAwjuT5DQizLndFBNrtHYoSZomWVEfoJOgs
QxVTiw7BE7YpMai6HnMdqm1r4y4iWcc9MgHtikQp0eBV/ksmiLlEw8y7VT/9O6D1
jbRYcTg/0W7MYSMyDMyNQJybhtU899DNVtV/HctExPP83jpIrgJXFjAdv1Q7Nacy
5ujFSmSH+Dih6KsKq0YLadPi2zZallxXm+HVEbuUdNph/Xc7QRFYTiKaJQwKQNt9
PABsnE5pcOOfOw4CxI8CAwEAAaMvMC0wDwYDVR0TAQH/BAUwAwEB/zAaBgNVHREE
EzARgglsb2NhbGhvc3SHBH8AAAEwDQYJKoZIhvcNAQELBQADggEBADxlrRsnQh+f
N9q0uYPBppKSISA7sDaCQi60B8m9wYkzSm7gaISROLAdTdO046MVrvlod6C0HYt0
6YVqlXlNKj1KwHBLPp6Ve4zN/II5i0sxselnZa+Q3fEOJN/0D2T2K5KVkdJfgbCq
kr/KT34cv697LzzxkS4pc36F4pFXvmVAUX2rsEuirHJtu1BPkUt5SLlBT3TBEDR6
cL25H8nfLtHObBTn/pvY5mXGG3ydqW6QzhMXpnpP2WKnZ249r/vkth//7tHv7Eiv
FODYML4IBlSqUqYH6jnncfbud5/M1KDHG/9WernNNgmpkrmMVCVBANk0Fz9OuQyc
VBYs/OAJuqY=
-----END CERTIFICATE-----`,
}

export function createTestNetwork() {
  const servers = new Set<NetServer>()
  const sockets = new Set<Duplex>()
  const track = (socket: Duplex) => {
    sockets.add(socket)
    socket.on('error', () => {})
    socket.on('close', () => sockets.delete(socket))
    return socket
  }
  return {
    async listen(server: NetServer, protocol = 'http:') {
      servers.add(server)
      server.on('connection', track)
      server.listen(0, '127.0.0.1')
      await once(server, 'listening')
      const address = server.address()
      if (!address || typeof address === 'string') throw new Error('No loopback address')
      return `${protocol}//127.0.0.1:${address.port}`
    },
    async proxy(options: { secure?: boolean; target?: string; status?: number } = {}) {
      const server: Server = options.secure ? createHttpsServer(localTls) : createHttpServer()
      const connects: string[] = []
      server.on('connect', (request, socket, head) => {
        track(socket)
        connects.push(request.url ?? '')
        if (options.status && options.status !== 200) {
          socket.end(`HTTP/1.1 ${options.status} Denied\r\n\r\n`)
          return
        }
        const destination = new URL(options.target || `http://${request.url}`)
        const upstream = track(createConnection({ host: destination.hostname, port: Number(destination.port) }))
        upstream.on('connect', () => {
          socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
          if (head.length) upstream.write(head)
          socket.pipe(upstream).pipe(socket)
        })
        upstream.on('error', () => socket.destroy())
        socket.on('error', () => upstream.destroy())
        socket.on('close', () => upstream.destroy())
        upstream.on('close', () => socket.destroy())
      })
      const origin = await this.listen(server, options.secure ? 'https:' : 'http:')
      return { server, origin, connects }
    },
    async close() {
      for (const socket of sockets) socket.destroy()
      await Promise.all([...servers].map(server => new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve())
      })))
    },
  }
}
