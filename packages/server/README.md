# @xmcl/server

Headless dedicated Minecraft server manager, split out of the XMCL launcher
client. The launcher is a pure client; this package owns everything that runs
or administers a dedicated server.

## Layout

`xmcl-server` manages one *instance root* directory (the `--dir` option, default
the current directory):

```
<root>/
  versions/            installed server profiles (versions/<id>/server.json)
  libraries/           server libraries
  assets/              game assets
  saves/               client saves that can be linked as the server world
  server/              working directory of the dedicated server
    server.properties
    eula.txt
    world/             (optionally a link to a save)
    mods/
    logs/
    start.sh / start.bat
  .xmcl-server.json    CLI state (installed version, tracked PID)
```

This mirrors the layout the XMCL client used for its server tab, so an existing
instance folder keeps working.

## Commands

```bash
# Install a vanilla server (optionally with a loader)
pnpm --filter @xmcl/server start -- install 1.21.4
pnpm --filter @xmcl/server start -- install 1.21.4 --loader fabric --loader-version 0.16.9
pnpm --filter @xmcl/server start -- install 1.20.1 --loader forge --loader-version 47.3.0
pnpm --filter @xmcl/server start -- install 1.21.1 --loader neoforge --loader-version 21.1.0
# Use a BMCLAPI-compatible mirror when downloading
pnpm --filter @xmcl/server start -- install 1.21.4 --mirror https://bmclapi2.bangbang93.com

pnpm --filter @xmcl/server start -- eula accept
pnpm --filter @xmcl/server start -- start --max-memory 4G
pnpm --filter @xmcl/server start -- start --detach
pnpm --filter @xmcl/server start -- status
pnpm --filter @xmcl/server start -- logs --follow
pnpm --filter @xmcl/server start -- stop

pnpm --filter @xmcl/server start -- properties set motd "My server"
pnpm --filter @xmcl/server start -- properties list
pnpm --filter @xmcl/server start -- world link Survival
pnpm --filter @xmcl/server start -- mods deploy --from /path/to/instance

# systemd --user unit
pnpm --filter @xmcl/server start -- service install --max-memory 4G
pnpm --filter @xmcl/server start -- service start
```

## Notes

- `install` writes the vanilla server profile and then installs the selected
  loader through the shared `@xmcl/installer` workflows.
- Forge/NeoForge installs run the official installer processors (they patch the
  server jar and extract the loader libraries), so a Java runtime must be on
  `PATH` while installing. The generated `server.json` launch profile is what
  `start` runs; no Forge run script is needed.
- Downloads always keep the official URL as the final fallback after a mirror.
- `stop` sends `SIGTERM`, which lets the server run its shutdown hook and save
  the world. `--force` sends `SIGKILL`.
- The EULA must be accepted explicitly (`eula accept`) before `start`.
