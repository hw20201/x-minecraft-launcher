import { execFile } from 'child_process'
import { mkdir, readFile, rm, writeFile } from 'fs/promises'
import { homedir } from 'os'
import { join } from 'path'
import { promisify } from 'util'
import { generateArgumentsServer } from '@xmcl/core'
import type { ServerContext } from './context'
import { buildServerOptions, type StartOptions } from './launch'

const exec = promisify(execFile)

const DEFAULT_SERVICE_NAME = 'xmcl-minecraft'

function unitDirectory(): string {
  return join(homedir(), '.config', 'systemd', 'user')
}

function quote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
}

/** Write `server/start.sh` (+ `start.bat` on Windows) for the configured server. */
export async function writeStartScript(ctx: ServerContext, options: StartOptions): Promise<string> {
  const serverOptions = await buildServerOptions(ctx, options)
  const args = generateArgumentsServer(serverOptions)
  const scriptPath = join(ctx.serverDir, 'start.sh')
  const script = [
    '#!/bin/sh',
    `cd ${quote(ctx.serverDir)} || exit 1`,
    `exec ${args.map((arg) => quote(arg)).join(' ')}`,
    '',
  ].join('\n')
  await writeFile(scriptPath, script, { mode: 0o755 })
  const batPath = join(ctx.serverDir, 'start.bat')
  const bat = [
    '@echo off',
    `cd /d "${ctx.serverDir}"`,
    args.map((arg) => (arg.includes(' ') ? `"${arg}"` : arg)).join(' '),
    '',
  ].join('\r\n')
  await writeFile(batPath, bat)
  return scriptPath
}

export interface ServiceOptions extends StartOptions {
  name?: string
  enableLinger?: boolean
}

export async function installService(ctx: ServerContext, options: ServiceOptions): Promise<void> {
  if (process.platform !== 'linux') {
    throw new Error('Systemd user services are only supported on Linux')
  }
  const name = options.name ?? DEFAULT_SERVICE_NAME
  if (!/^[a-zA-Z0-9_.@-]+$/.test(name)) {
    throw new Error(`Invalid service name: ${name}`)
  }
  const script = await writeStartScript(ctx, options)
  const unit = `[Unit]
Description=XMCL Minecraft server (${ctx.root})
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${ctx.serverDir}
ExecStart=${script}
Restart=on-failure
RestartSec=5
SuccessExitStatus=143

[Install]
WantedBy=default.target
`
  const path = join(unitDirectory(), `${name}.service`)
  await mkdir(unitDirectory(), { recursive: true })
  await writeFile(path, unit)
  await exec('systemctl', ['--user', 'daemon-reload'])
  await exec('systemctl', ['--user', 'enable', name])
  ctx.log(`installed systemd user unit: ${path}`)
  if (options.enableLinger) {
    await exec('loginctl', ['enable-linger']).catch((error) => {
      ctx.warn(`could not enable linger: ${error instanceof Error ? error.message : String(error)}`)
    })
  }
  ctx.log(`start it with: systemctl --user start ${name}`)
}

export async function controlService(
  action: 'start' | 'stop' | 'restart' | 'status',
  name = DEFAULT_SERVICE_NAME,
): Promise<string> {
  const args = action === 'status'
    ? ['--user', 'status', name, '--no-pager']
    : ['--user', action, name]
  try {
    const { stdout } = await exec('systemctl', args)
    return stdout
  } catch (error: any) {
    // `systemctl status` exits non-zero for a stopped unit; surface its output.
    if (action === 'status') return error.stdout ?? error.message
    throw error
  }
}

export async function uninstallService(ctx: ServerContext, name = DEFAULT_SERVICE_NAME): Promise<void> {
  await exec('systemctl', ['--user', 'disable', '--now', name]).catch(() => undefined)
  const path = join(unitDirectory(), `${name}.service`)
  const existing = await readFile(path, 'utf8').catch(() => undefined)
  if (existing === undefined) {
    ctx.log(`no unit installed at ${path}`)
    return
  }
  await rm(path)
  await exec('systemctl', ['--user', 'daemon-reload'])
  ctx.log(`removed ${path}`)
}
