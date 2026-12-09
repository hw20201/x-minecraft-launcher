import { main } from './cli'

main().catch((error) => {
  process.stderr.write(`xmcl-server: ${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
