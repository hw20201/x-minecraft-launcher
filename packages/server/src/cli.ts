import { parseArgs } from 'node:util'
import { join } from 'node:path'
import { createServerContext } from './context'
import {
  deployMods,
  getLinkedServerWorld,
  linkSaveAsServerWorld,
  listProperties,
  listServerMods,
  readEula,
  readProperties,
  setProperty,
  unlinkServerWorld,
  unsetProperty,
  writeEula,
} from './config'
import { installServer, type ServerLoader } from './install'
import {
  followServerLog,
  printServerStatus,
  readServerLog,
  startServer,
  stopServer,
} from './launch'
import { remoteDeploy, remoteInstallService, remoteService, remoteUninstallService, type RemoteServiceAction } from './remote'
import { controlService, installService, uninstallService } from './service'

const HELP = `xmcl-server - headless Minecraft dedicated server manager

Usage: xmcl-server [--dir <path>] <command> [options]

Global options:
  --dir, -d <path>       Instance root directory (default: current directory)
  --mirror <url>         BMCLAPI-compatible mirror root (e.g. https://bmclapi2.bangbang93.com)

Commands:
  install <minecraft> [--loader fabric|quilt|forge|neoforge] [--loader-version <v>] [--java <path>]
                         Install the server version and optional loader
  start [--detach] [--java <path>] [--min-memory 1G] [--max-memory 4G]
                         Start the server (foreground unless --detach)
  stop [--force]         Stop the tracked server process
  status                 Show installed version and process state
  logs [--lines 100] [--follow]
                         Print the tail of the server log, optionally follow it
  properties <list|get <key>|set <key> <value>|unset <key>>
                         Inspect or edit server/server.properties
  eula <status|accept|decline>
                         Inspect or set server/eula.txt
  world <status|link <save>|unlink>
                         Link a client save as the server world
  mods <list|deploy --from <instance> [--clean] [--include-disabled]>
                         Inspect or deploy mods into server/mods
  service <install|uninstall|start|stop|restart|status> [--name <unit>]
                         Manage a systemd --user unit for the server
  remote <deploy|install|uninstall|start|stop|restart|status|logs> --target <ssh-host> [--remote-path <dir>]
                         Deploy the instance over SSH, install its unit and control it
`

function parseMemory(value: string | undefined): number | undefined {
  if (!value) return undefined
  const match = /^(\d+(?:\.\d+)?)\s*([MmGg])?$/.exec(value.trim())
  if (!match) throw new Error(`Invalid memory value: ${value}`)
  const amount = Number(match[1])
  const unit = (match[2] ?? 'M').toUpperCase()
  return Math.round(unit === 'G' ? amount * 1024 : amount)
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<void> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      dir: { type: 'string', short: 'd' },
      mirror: { type: 'string' },
      loader: { type: 'string' },
      'loader-version': { type: 'string' },
      java: { type: 'string' },
      'min-memory': { type: 'string' },
      'max-memory': { type: 'string' },
      gui: { type: 'boolean' },
      detach: { type: 'boolean' },
      force: { type: 'boolean' },
      lines: { type: 'string' },
      follow: { type: 'boolean' },
      from: { type: 'string' },
      clean: { type: 'boolean' },
      'include-disabled': { type: 'boolean' },
      name: { type: 'string' },
      target: { type: 'string' },
      'remote-path': { type: 'string' },
      delete: { type: 'boolean' },
      'enable-linger': { type: 'boolean' },
      vm: { type: 'string', multiple: true },
      mc: { type: 'string', multiple: true },
      help: { type: 'boolean', short: 'h' },
    },
  })

  if (values.help) {
    process.stdout.write(HELP)
    return
  }

  const [command, ...rest] = positionals
  if (!command || command === 'help') {
    process.stdout.write(HELP)
    return
  }

  const ctx = createServerContext(values.dir ?? process.cwd())

  switch (command) {
    case 'install': {
      const minecraft = rest[0]
      if (!minecraft) {
        throw new Error('Usage: xmcl-server install <minecraft> [--loader fabric|quilt|forge|neoforge] [--loader-version <v>] [--java <path>]')
      }
      if (values.loader && !['fabric', 'quilt', 'forge', 'neoforge'].includes(values.loader)) {
        throw new Error(`Unknown loader: ${values.loader} (expected fabric, quilt, forge or neoforge)`)
      }
      await installServer(ctx, {
        minecraft,
        loader: values.loader as ServerLoader | undefined,
        loaderVersion: values['loader-version'],
        mirror: values.mirror,
        java: values.java,
      })
      return
    }
    case 'start': {
      await startServer(ctx, {
        java: values.java,
        minMemory: parseMemory(values['min-memory']),
        maxMemory: parseMemory(values['max-memory']),
        nogui: !values.gui,
        detach: values.detach,
        vmOptions: values.vm,
        mcOptions: values.mc,
      })
      return
    }
    case 'stop': {
      await stopServer(ctx, { force: values.force })
      return
    }
    case 'status': {
      await printServerStatus(ctx)
      return
    }
    case 'logs': {
      const lines = Number(values.lines ?? 100)
      if (!Number.isInteger(lines) || lines <= 0) throw new Error(`Invalid --lines: ${values.lines}`)
      if (values.follow) {
        await followServerLog(ctx, lines)
      } else {
        process.stdout.write(`${await readServerLog(ctx, lines)}\n`)
      }
      return
    }
    case 'properties': {
      const [action, key, ...value] = rest
      const path = join(ctx.serverDir, 'server.properties')
      if (action === 'list' || action === undefined) {
        for (const [name, content] of await listProperties(path)) console.log(`${name}=${content}`)
      } else if (action === 'get') {
        if (!key) throw new Error('Usage: xmcl-server properties get <key>')
        const properties = await readProperties(path)
        if (!(key in properties)) throw new Error(`No such property: ${key}`)
        console.log(properties[key])
      } else if (action === 'set') {
        if (!key || value.length === 0) throw new Error('Usage: xmcl-server properties set <key> <value>')
        await setProperty(path, key, value.join(' '))
        ctx.log(`set ${key}`)
      } else if (action === 'unset') {
        if (!key) throw new Error('Usage: xmcl-server properties unset <key>')
        await unsetProperty(path, key)
        ctx.log(`unset ${key}`)
      } else {
        throw new Error(`Unknown properties action: ${action}`)
      }
      return
    }
    case 'eula': {
      const [action] = rest
      if (action === 'status' || action === undefined) {
        const eula = await readEula(ctx.serverDir)
        console.log(eula === undefined ? 'not set' : eula ? 'accepted' : 'declined')
      } else if (action === 'accept') {
        await writeEula(ctx.serverDir, true)
        ctx.log('eula accepted (https://aka.ms/MinecraftEULA)')
      } else if (action === 'decline') {
        await writeEula(ctx.serverDir, false)
        ctx.log('eula declined')
      } else {
        throw new Error(`Unknown eula action: ${action}`)
      }
      return
    }
    case 'world': {
      const [action, save] = rest
      if (action === 'status' || action === undefined) {
        const linked = await getLinkedServerWorld(ctx.serverDir)
        console.log(linked ? `server world: ${linked}` : 'no server world')
      } else if (action === 'link') {
        if (!save) throw new Error('Usage: xmcl-server world link <save-name>')
        const linked = await linkSaveAsServerWorld(ctx.serverDir, join(ctx.root, 'saves'), save)
        ctx.log(`linked ${linked} as the server world`)
      } else if (action === 'unlink') {
        const removed = await unlinkServerWorld(ctx.serverDir)
        ctx.log(removed ? 'server world link removed' : 'no server world link')
      } else {
        throw new Error(`Unknown world action: ${action}`)
      }
      return
    }
    case 'mods': {
      const [action] = rest
      if (action === 'list' || action === undefined) {
        for (const mod of await listServerMods(ctx.serverDir)) console.log(mod)
      } else if (action === 'deploy') {
        if (!values.from) throw new Error('Usage: xmcl-server mods deploy --from <instance path> [--clean]')
        const result = await deployMods(ctx.serverDir, {
          fromInstance: values.from,
          clean: values.clean,
          includeDisabled: values['include-disabled'],
        })
        ctx.log(`copied ${result.copied.length} mod(s), skipped ${result.skipped} disabled`)
      } else {
        throw new Error(`Unknown mods action: ${action}`)
      }
      return
    }
    case 'service': {
      const [action] = rest
      if (action === 'install') {
        await installService(ctx, {
          name: values.name,
          java: values.java,
          minMemory: parseMemory(values['min-memory']),
          maxMemory: parseMemory(values['max-memory']),
          vmOptions: values.vm,
          mcOptions: values.mc,
          enableLinger: values['enable-linger'],
        })
      } else if (action === 'uninstall') {
        await uninstallService(ctx, values.name)
      } else if (action === 'start' || action === 'stop' || action === 'restart' || action === 'status') {
        console.log(await controlService(action, values.name))
      } else {
        throw new Error(`Unknown service action: ${action}`)
      }
      return
    }
    case 'remote': {
      const [action] = rest
      if (!values.target) throw new Error('remote requires --target <user@host>')
      const remotePath = values['remote-path']
      if ((action === 'deploy' || action === 'install') && !remotePath) {
        throw new Error(`remote ${action} requires --remote-path <absolute dir>`)
      }
      const target = { target: values.target, path: remotePath ?? '' }
      if (action === 'deploy') {
        await remoteDeploy(ctx, { ...target, delete: values.delete })
      } else if (action === 'install') {
        await remoteInstallService(ctx, {
          ...target,
          name: values.name,
          java: values.java,
          enableLinger: values['enable-linger'],
          start: {
            java: values.java,
            minMemory: parseMemory(values['min-memory']),
            maxMemory: parseMemory(values['max-memory']),
            vmOptions: values.vm,
            mcOptions: values.mc,
          },
        })
      } else if (action === 'uninstall') {
        await remoteUninstallService(ctx, { ...target, name: values.name })
      } else if (['start', 'stop', 'restart', 'status', 'logs'].includes(action)) {
        console.log(await remoteService({ ...target, action: action as RemoteServiceAction, name: values.name }))
      } else {
        throw new Error(`Unknown remote action: ${action}`)
      }
      return
    }
    default:
      throw new Error(`Unknown command: ${command}\n\n${HELP}`)
  }
}
