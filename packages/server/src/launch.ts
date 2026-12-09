import { MinecraftFolder, Version, launchServer, type ServerOptions } from '@xmcl/core'
import { closeSync, createWriteStream, openSync } from 'fs'
import { mkdir, readFile, stat } from 'fs/promises'
import { delimiter, isAbsolute, join } from 'path'
import type { ServerContext } from './context'

export interface StartOptions {
  java?: string
  minMemory?: number
  maxMemory?: number
  nogui?: boolean
  detach?: boolean
  vmOptions?: string[]
  mcOptions?: string[]
}

export interface StopOptions {
  force?: boolean
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** JVM options whose next token is a (possibly list of) filesystem path(s). */
const MODULE_PATH_OPTIONS = new Set(['-p', '--module-path', '--upgrade-module-path'])

function rebasePath(value: string, root: string): string {
  return isAbsolute(value) ? value : join(root, value)
}

function rebasePathList(value: string, root: string, pathDelimiter: string): string {
  return value
    .split(pathDelimiter)
    .map((entry) => rebasePath(entry, root))
    .join(pathDelimiter)
}

/**
 * Rebase the relative paths of a server profile's JVM arguments onto the
 * instance root.
 *
 * Forge/NeoForge args files (`unix_args.txt` / `win_args.txt`) are written to
 * be launched from the Minecraft root, so they reference `libraries/...`
 * module paths, `-DlibraryDirectory=libraries` and `-DlegacyClassPath=...`
 * relatively. `xmcl-server` runs the game process from `<root>/server` (world,
 * configs, logs and mods live there), so the loader would otherwise look for
 * its libraries under `<root>/server/libraries` and fail to bootstrap.
 */
export function resolveServerJvmArguments(
  jvm: string[],
  root: string,
  pathDelimiter: string = delimiter,
): string[] {
  const resolved: string[] = []
  for (let i = 0; i < jvm.length; i++) {
    const arg = jvm[i]
    if (MODULE_PATH_OPTIONS.has(arg) && jvm[i + 1] !== undefined) {
      resolved.push(arg, rebasePathList(jvm[i + 1], root, pathDelimiter))
      i += 1
      continue
    }
    const libraryDirectory = /^-DlibraryDirectory=(.*)$/.exec(arg)
    if (libraryDirectory) {
      resolved.push(`-DlibraryDirectory=${rebasePath(libraryDirectory[1], root)}`)
      continue
    }
    const modulePath = /^(--module-path|--upgrade-module-path)=(.*)$/.exec(arg)
    if (modulePath) {
      resolved.push(`${modulePath[1]}=${rebasePathList(modulePath[2], root, pathDelimiter)}`)
      continue
    }
    const legacyClassPath = /^-DlegacyClassPath=(.*)$/.exec(arg)
    if (legacyClassPath) {
      resolved.push(
        `-DlegacyClassPath=${rebasePathList(legacyClassPath[1], root, pathDelimiter)}`,
      )
      continue
    }
    resolved.push(arg)
  }
  return resolved
}

export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export async function buildServerOptions(
  ctx: ServerContext,
  options: StartOptions,
): Promise<ServerOptions & { version: Awaited<ReturnType<typeof Version.parseServer>> }> {
  const state = await ctx.readState()
  if (!state.version) {
    throw new Error('No server version installed. Run `xmcl-server install <minecraft>` first.')
  }
  const version = await Version.parseServer(ctx.minecraft, state.version)
  const folder = ctx.minecraft

  return {
    version,
    javaPath: options.java ?? 'java',
    minMemory: options.minMemory,
    maxMemory: options.maxMemory,
    mainClass: version.mainClass,
    serverExectuableJarPath: version.jar ? folder.getLibraryByPath(version.jar) : undefined,
    classPath: [
      ...version.libraries.filter((library) => !library.isNative).map((library) => folder.getLibraryByPath(library.download.path)),
      folder.getVersionJar(version.minecraftVersion, 'server'),
    ],
    extraExecOption: {
      cwd: ctx.serverDir,
      env: { ...process.env },
    },
    extraJVMArgs: [...resolveServerJvmArguments(version.arguments.jvm, ctx.root), ...(options.vmOptions ?? [])],
    extraMCArgs: [...version.arguments.game, ...(options.mcOptions ?? [])],
    nogui: options.nogui,
  }
}

async function ensureServerReady(ctx: ServerContext) {
  await mkdir(ctx.serverDir, { recursive: true })
  await mkdir(join(ctx.serverDir, 'logs'), { recursive: true })
  const eula = await readFile(join(ctx.serverDir, 'eula.txt'), 'utf8').catch(() => '')
  if (!/^eula=true$/m.test(eula)) {
    throw new Error(
      'The Minecraft EULA is not accepted. Read https://aka.ms/MinecraftEULA and run `xmcl-server eula accept` to accept it.',
    )
  }
}

export async function startServer(ctx: ServerContext, options: StartOptions): Promise<void> {
  await ensureServerReady(ctx)
  const state = await ctx.readState()
  if (state.pid && isProcessAlive(state.pid)) {
    throw new Error(`A server process is already running (pid ${state.pid}).`)
  }
  const serverOptions = await buildServerOptions(ctx, options)
  const consoleLog = join(ctx.serverDir, 'logs', 'console.log')

  if (options.detach) {
    // Hand the log file to the child as stdio. Piping instead would keep the
    // parent's event loop alive and make `start --detach` hang forever.
    const fd = openSync(consoleLog, 'a')
    try {
      const child = await launchServer({
        ...serverOptions,
        extraExecOption: {
          ...serverOptions.extraExecOption,
          detached: true,
          stdio: ['ignore', fd, fd],
        },
      })
      child.unref()
      await ctx.writeState({ pid: child.pid, startedAt: Date.now() })
      ctx.log(`server started in background (pid ${child.pid})`)
      ctx.log(`console log: ${consoleLog}`)
    } finally {
      closeSync(fd)
    }
    return
  }

  const child = await launchServer(serverOptions)
  await ctx.writeState({ pid: child.pid, startedAt: Date.now() })
  ctx.log(`server started (pid ${child.pid}); press Ctrl+C to stop`)
  const output = createWriteStream(consoleLog, { flags: 'a' })
  child.stdout?.on('data', (chunk: Buffer) => {
    process.stdout.write(chunk)
    output.write(chunk)
  })
  child.stderr?.on('data', (chunk: Buffer) => {
    process.stderr.write(chunk)
    output.write(chunk)
  })
  const stop = () => {
    if (child.exitCode === null) child.kill()
  }
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  const code = await new Promise<number | null>((resolve) => child.once('exit', (exitCode) => resolve(exitCode)))
  process.removeListener('SIGINT', stop)
  process.removeListener('SIGTERM', stop)
  await ctx.writeState({ pid: undefined, startedAt: undefined })
  ctx.log(`server exited with code ${code ?? 'unknown'}`)
  if (code) process.exitCode = code
}

export async function stopServer(ctx: ServerContext, options: StopOptions): Promise<void> {
  const state = await ctx.readState()
  if (!state.pid) {
    ctx.log('no running server process is recorded')
    return
  }
  if (!isProcessAlive(state.pid)) {
    ctx.warn(`recorded pid ${state.pid} is not running; clearing state`)
    await ctx.writeState({ pid: undefined, startedAt: undefined })
    return
  }
  process.kill(state.pid, options.force ? 'SIGKILL' : 'SIGTERM')
  const deadline = Date.now() + (options.force ? 5_000 : 60_000)
  while (Date.now() < deadline && isProcessAlive(state.pid)) {
    await sleep(500)
  }
  if (isProcessAlive(state.pid)) {
    throw new Error(`Server pid ${state.pid} did not exit yet; retry with --force`)
  }
  await ctx.writeState({ pid: undefined, startedAt: undefined })
  ctx.log(`server ${state.pid} stopped`)
}

export async function getServerStatus(ctx: ServerContext) {
  const state = await ctx.readState()
  const running = !!state.pid && isProcessAlive(state.pid)
  const uptime = running && state.startedAt ? Date.now() - state.startedAt : 0
  return {
    directory: ctx.root,
    serverDirectory: ctx.serverDir,
    version: state.version ?? null,
    running,
    pid: running ? state.pid : null,
    uptimeMs: uptime,
  }
}

export async function printServerStatus(ctx: ServerContext): Promise<void> {
  const status = await getServerStatus(ctx)
  const lines = [
    `directory:        ${status.directory}`,
    `server directory: ${status.serverDirectory}`,
    `version:          ${status.version ?? '(none installed)'}`,
    `running:          ${status.running ? `yes (pid ${status.pid})` : 'no'}`,
  ]
  if (status.running) {
    const seconds = Math.round(status.uptimeMs / 1000)
    lines.push(`uptime:           ${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m ${seconds % 60}s`)
  }
  console.log(lines.join('\n'))
}

export async function readServerLog(ctx: ServerContext, lines: number): Promise<string> {
  const candidates = [
    join(ctx.serverDir, 'logs', 'latest.log'),
    join(ctx.serverDir, 'logs', 'console.log'),
  ]
  for (const candidate of candidates) {
    const content = await readFile(candidate, 'utf8').catch(() => undefined)
    if (content) {
      return content.split('\n').slice(-lines).join('\n')
    }
  }
  return ''
}

export async function followServerLog(ctx: ServerContext, lines: number): Promise<void> {
  const target = join(ctx.serverDir, 'logs', 'latest.log')
  await stat(target).catch(() => {
    throw new Error(`No server log found at ${target}`)
  })
  let offset = 0
  const initial = await readFile(target, 'utf8')
  process.stdout.write(initial.split('\n').slice(-lines).join('\n'))
  offset = Buffer.byteLength(initial)
  let stopped = false
  process.once('SIGINT', () => {
    stopped = true
  })
  while (!stopped) {
    await sleep(500)
    const content = await readFile(target, 'utf8').catch(() => '')
    const size = Buffer.byteLength(content)
    if (size < offset) offset = 0 // log rotated
    if (size > offset) {
      process.stdout.write(content.slice(offset))
      offset = size
    }
  }
}

export { MinecraftFolder }
