import { execFile } from 'child_process'
import { mkdtemp, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { promisify } from 'util'
import type { ServerContext } from './context'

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

function shQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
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

/** Control an existing systemd --user unit on the remote host. */
export async function remoteService(
  options: RemoteTarget & { action: RemoteServiceAction; name?: string },
): Promise<string> {
  const name = options.name ?? 'xmcl-minecraft'
  if (!/^[a-zA-Z0-9_.@-]+$/.test(name)) throw new Error(`Invalid service name: ${name}`)
  const command = options.action === 'status' || options.action === 'logs'
    ? `systemctl --user status ${shQuote(name)} --no-pager -n 40`
    : `systemctl --user ${options.action} ${shQuote(name)}`
  try {
    return await ssh(options.target, command)
  } catch (error: any) {
    if (options.action === 'status' || options.action === 'logs') {
      return error.stdout ?? error.message
    }
    throw error
  }
}
