#!/usr/bin/env node
// Thin launcher for the TypeScript CLI. Keeps `xmcl-server` runnable from a
// workspace checkout without a separate build step.
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const cli = fileURLToPath(new URL('../src/bin.ts', import.meta.url))
const result = spawnSync(
  process.execPath,
  ['--import', 'tsx', cli, ...process.argv.slice(2)],
  { stdio: 'inherit' },
)
process.exit(result.status ?? 1)
