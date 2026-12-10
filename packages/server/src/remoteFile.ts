import { posix } from 'path'

/** Quote a value for a POSIX shell. */
export function shQuote(value: string): string {
  return `'${value.replaceAll("'", `'\\''`)}'`
}

const FILE_MODE = /^[0-7]{3,4}$/

/**
 * POSIX shell script that atomically replaces `path` with the stdin content:
 * the bytes go to a mktemp file in the same directory, are optionally
 * chmod-ed, then renamed over the target. Any failure removes the temporary
 * file, so a half-written file never becomes visible at `path`.
 */
export function renderRemoteFileWrite(path: string, mode?: string): string {
  if (mode !== undefined && !FILE_MODE.test(mode)) {
    throw new Error(`Invalid file mode: ${mode}`)
  }
  const dir = posix.dirname(path)
  return [
    'set -e',
    `dir=${shQuote(dir)}`,
    'mkdir -p "$dir"',
    'tmp=$(mktemp "$dir/.xmcl-write.XXXXXX")',
    `trap 'rm -f "$tmp"' EXIT`,
    'cat > "$tmp"',
    ...(mode ? [`chmod ${mode} "$tmp"`] : []),
    `mv -f "$tmp" ${shQuote(path)}`,
    'trap - EXIT',
  ].join('\n')
}
