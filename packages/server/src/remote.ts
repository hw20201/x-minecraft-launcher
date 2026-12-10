import { execFile, spawn } from 'child_process'
import { mkdtemp, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join, posix } from 'path'
import { promisify } from 'util'
import { generateArgumentsServer } from '@xmcl/core'
import type { ServerContext } from './context'
import { buildServerOptions, type StartOptions } from './launch'
import { renderRemoteFileWrite, shQuote } from './remoteFile'
import { normalizeServiceName, renderServiceUnit, renderStartScript } from './service'

const exec = promisify(execFile)

export interface RemoteTarget {
  /** SSH destination, e.g. `user@host` or an alias from ~/.ssh/config. */
  target: string
  /** Absolute directory on the remote host. */
  path: string
}

export interface RemoteDeployOptions extends RemoteTarget {
  /** Remove remote entries not present in this deployment. */
  delete?: boolean
}

function assertRemotePath(path: string): string {
  if (!path || path.includes('\0') || path.includes('\n')) {
    throw new Error(`Invalid remote path: ${path}`)
  }
  if (!path.startsWith('/')) {
    throw new Error(`The remote path must be absolute: ${path}`)
  }
  return path
}

async function ssh(target: string, command: string): Promise<string> {
  const { stdout } = await exec('ssh', ['-o', 'BatchMode=yes', target, command])
  return stdout
}

/**
 * Run a command over ssh and stream `input` through stdin. The payload never
 * appears in argv, so it is not limited by ARG_MAX and cannot be corrupted by
 * shell quoting. stderr is kept for the rejection message.
 */
function sshWithInput(target: string, command: string, input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn('ssh', ['-o', 'BatchMode=yes', target, command])
    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    let settled = false
    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk))
    child.on('error', (error) => {
      if (settled) return
      settled = true
      reject(error)
    })
    child.on('close', (code) => {
      if (settled) return
      settled = true
      if (code === 0) {
        resolve(Buffer.concat(stdout).toString('utf8'))
        return
      }
      const message = Buffer.concat(stderr).toString('utf8').trim()
      reject(new Error(`ssh ${target} exited with code ${code}${message ? `: ${message}` : ''}`))
    })
    // ssh may exit before consuming all of stdin (auth failure, remote error);
    // the resulting EPIPE must not surface as an uncaught exception.
    child.stdin.on('error', () => undefined)
    child.stdin.end(input)
  })
}

/**
 * systemd --user talks to a session bus; an ssh command has no login session,
 * so provide the runtime dir and bus address when the remote shell lacks them.
 */
const SYSTEMCTL_USER_ENV =
  'export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"; ' +
  'export DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-unix:path=$XDG_RUNTIME_DIR/bus}"; '

/**
 * Pack the whole instance root and upload it through the system ssh/scp
 * tooling, so the user's existing ~/.ssh/config, keys and agent are reused.
 */
export async function remoteDeploy(
  ctx: ServerContext,
  options: RemoteDeployOptions,
): Promise<void> {
  const remotePath = assertRemotePath(options.path)
  const temporary = await mkdtemp(join(tmpdir(), 'xmcl-server-'))
  const archive = join(temporary, 'xmcl-server-bundle.tar.gz')
  try {
    ctx.log('packing the instance directory')
    await exec('tar', ['-czf', archive, '-C', ctx.root, '.'])
    await ssh(options.target, `mkdir -p ${shQuote(remotePath)}`)
    ctx.log(`uploading to ${options.target}:${remotePath}`)
    await exec('scp', ['-q', archive, `${options.target}:${remotePath}/xmcl-server-bundle.tar.gz`])
    const cleanup = options.delete
      ? `find . -mindepth 1 -maxdepth 1 ! -name xmcl-server-bundle.tar.gz -exec rm -rf {} + && `
      : ''
    await ssh(
      options.target,
      `cd ${shQuote(remotePath)} && ${cleanup}tar -xzf xmcl-server-bundle.tar.gz && rm xmcl-server-bundle.tar.gz`,
    )
    ctx.log('deployment complete')
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
}

export type RemoteServiceAction = 'start' | 'stop' | 'restart' | 'status' | 'logs'

/**
 * Rewrite the local instance root inside generated launch arguments to the
 * remote root. Only complete path segments are rewritten, so `/a/b` never
 * touches a sibling such as `/a/bc`, and Windows separators left over from a
 * matched path are normalized to POSIX ones.
 */
export function projectArgumentsToRemote(args: string[], localRoot: string, remoteRoot: string): string[] {
  const local = localRoot.replace(/[\\/]+$/, '')
  const remote = remoteRoot.replace(/[\\/]+$/, '')
  const pattern = new RegExp(`${local.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\\\/]|$)`, 'g')
  return args.map((arg) => {
    let matched = false
    const next = arg.replace(pattern, () => {
      matched = true
      return remote
    })
    return matched ? next.replaceAll('\\', '/') : arg
  })
}

/** Write a file on the remote host atomically, streaming the content over ssh stdin. */
async function writeRemoteFile(target: string, path: string, content: string, mode?: string): Promise<void> {
  await sshWithInput(target, renderRemoteFileWrite(path, mode), content)
}

export interface RemoteInstallOptions extends RemoteTarget {
  name?: string
  java?: string
  enableLinger?: boolean
  start?: StartOptions
}

/**
 * Install a systemd --user unit ON the remote host: the start script and the
 * unit are generated for the remote root (the local ones embed local paths),
 * written over SSH, then reloaded and enabled.
 *
 * Run `remote deploy` first so the libraries and version files exist there.
 */
export async function remoteInstallService(
  ctx: ServerContext,
  options: RemoteInstallOptions,
): Promise<void> {
  const remotePath = assertRemotePath(options.path)
  const name = normalizeServiceName(options.name)
  const serverOptions = await buildServerOptions(ctx, options.start ?? {})
  const remoteArgs = projectArgumentsToRemote(generateArgumentsServer(serverOptions), ctx.root, remotePath)
  remoteArgs[0] = options.java ?? 'java'
  const serverDir = posix.join(remotePath, 'server')
  const scriptPath = posix.join(serverDir, 'start.sh')

  await writeRemoteFile(options.target, scriptPath, renderStartScript(remoteArgs, serverDir), '755')
  const unit = renderServiceUnit({
    description: `XMCL Minecraft server (${remotePath})`,
    workingDirectory: serverDir,
    execStart: scriptPath,
  })
  // $HOME must expand on the remote host: read it over ssh, validate it is an
  // absolute path, then build the unit path locally (never interpolate it into
  // a shell string).
  const home = (await ssh(options.target, 'printf %s "$HOME"')).trim()
  if (!home || !home.startsWith('/') || home.includes('\0') || home.includes('\n')) {
    throw new Error(`Invalid remote home directory: ${home}`)
  }
  const unitPath = posix.join(home, '.config/systemd/user', `${name}.service`)
  await writeRemoteFile(options.target, unitPath, unit)
  ctx.log(`installed unit ${name} on ${options.target}: ${unitPath}`)

  try {
    await ssh(
      options.target,
      `${SYSTEMCTL_USER_ENV}systemctl --user daemon-reload && systemctl --user enable ${shQuote(name)}`,
    )
    ctx.log(`enabled ${name}; start it with: systemctl --user start ${name} (on the remote host)`)
  } catch (error) {
    ctx.warn(`unit was written but enabling it failed: ${error instanceof Error ? error.message : String(error)}`)
    ctx.warn(`enable it from a logged-in user session on the remote: systemctl --user enable ${name}`)
  }
  if (options.enableLinger) {
    await ssh(options.target, 'loginctl enable-linger').catch((error) => {
      ctx.warn(`could not enable linger: ${error instanceof Error ? error.message : String(error)}`)
    })
  }
}

/** Remove a systemd --user unit from the remote host. */
export async function remoteUninstallService(
  ctx: ServerContext,
  options: RemoteTarget & { name?: string },
): Promise<void> {
  const name = normalizeServiceName(options.name)
  await ssh(
    options.target,
    SYSTEMCTL_USER_ENV +
    `systemctl --user disable --now ${shQuote(name)} >/dev/null 2>&1 || true; ` +
    `rm -f "$HOME/.config/systemd/user/${name}.service"; ` +
    'systemctl --user daemon-reload >/dev/null 2>&1 || true',
  )
  ctx.log(`removed unit ${name} on ${options.target}`)
}

/** Control an existing systemd --user unit on the remote host. */
export async function remoteService(
  options: RemoteTarget & { action: RemoteServiceAction; name?: string },
): Promise<string> {
  const name = options.name ?? 'xmcl-minecraft'
  if (!/^[a-zA-Z0-9_.@-]+$/.test(name)) throw new Error(`Invalid service name: ${name}`)
  const command = options.action === 'status' || options.action === 'logs'
    ? `${SYSTEMCTL_USER_ENV}systemctl --user status ${shQuote(name)} --no-pager -n 40`
    : `${SYSTEMCTL_USER_ENV}systemctl --user ${options.action} ${shQuote(name)}`
  try {
    return await ssh(options.target, command)
  } catch (error: any) {
    if (options.action === 'status' || options.action === 'logs') {
      return error.stdout ?? error.message
    }
    throw error
  }
}
