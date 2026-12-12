/**
 * Reading and writing configuration files.
 *
 * Adapted from OpenCode Extension Manager (src/main/config.ts, MIT), itself adapted from meiyx7/opencode-plugin-hub
 * (MIT). The rules it keeps:
 * 1. A file that does not parse is never treated as empty: every write to it is refused.
 * 2. Writes go to a temporary file beside the target, then replace it only if the target still holds exactly the
 *    text (and identity and permissions) the change was planned from.
 * 3. A symbolic link is written through, so the link survives.
 * 4. Every write in this process is serialised.
 * 5. A UTF-8 byte order mark is not part of the text that is parsed and edited, and is written back as it was.
 */
import { createHash, randomBytes } from "node:crypto"
import { chmod, lstat, mkdir, readFile, realpath, rename, rm, stat, writeFile } from "node:fs/promises"
import { dirname } from "node:path"

const DEFAULT_MODE = 0o600
const BOM = String.fromCharCode(0xfeff)

export interface FileState {
  readonly path: string
  readonly exists: boolean
  /** The file's text, without a leading byte order mark. */
  readonly text: string
  /** The file starts with a UTF-8 byte order mark, which a write keeps. */
  readonly bom: boolean
  /** SHA-256 of the file's content; "" for a missing file. */
  readonly hash: string
  readonly baseline: Baseline | null
}

interface Baseline {
  readonly text: string
  readonly dev: number
  readonly ino: number
  readonly mode: number
}

export class ConcurrentEditError extends Error {
  override name = "ConcurrentEditError"
}

export const hashText = (text: string) => createHash("sha256").update(text).digest("hex")

export async function readState(path: string): Promise<FileState> {
  try {
    const info = await stat(path)
    if (!info.isFile()) return { path, exists: false, text: "", bom: false, hash: "", baseline: null }
    const raw = await readFile(path, "utf8")
    const bom = raw.startsWith(BOM)
    return { path, exists: true, text: bom ? raw.slice(1) : raw, bom, hash: hashText(raw), baseline: { text: raw, dev: info.dev, ino: info.ino, mode: info.mode & 0o777 } }
  } catch {
    return { path, exists: false, text: "", bom: false, hash: "", baseline: null }
  }
}

async function resolveTarget(path: string): Promise<string> {
  try {
    const info = await lstat(path)
    if (info.isSymbolicLink()) return realpath(path)
    if (!info.isFile()) throw new Error(`${path} is not a regular file; nothing was written`)
    return path
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return path
    throw error
  }
}

async function observe(path: string): Promise<Baseline | null> {
  try {
    const info = await stat(path)
    return { text: await readFile(path, "utf8"), dev: info.dev, ino: info.ino, mode: info.mode & 0o777 }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null
    throw new ConcurrentEditError(`the file could not be read again before writing: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function drift(expected: Baseline | null, now: Baseline | null): string {
  if (!expected) return now ? "the file was created by something else meanwhile" : ""
  if (!now) return "the file was deleted meanwhile"
  if (now.text !== expected.text) return "the file was changed by something else meanwhile"
  if (now.dev !== expected.dev || now.ino !== expected.ino) return "the file was replaced by another file meanwhile"
  if (now.mode !== expected.mode) return "the file's permissions changed meanwhile"
  return ""
}

/** Writes `text` to the file `state` was read from, only if the file is still exactly as it was read. */
export async function atomicWrite(state: FileState, text: string): Promise<void> {
  const target = await resolveTarget(state.path)
  const mode = state.baseline?.mode ?? DEFAULT_MODE
  await mkdir(dirname(target), { recursive: true })
  // An unpredictable name, created exclusively ("wx" fails on an existing file and never follows a link planted at
  // that name), so a repository cannot make a save write somewhere else through a pre-made link.
  const tmp = `${target}.configurator-${randomBytes(8).toString("hex")}.tmp`
  try {
    await writeFile(tmp, state.bom ? BOM + text : text, { encoding: "utf8", mode, flag: "wx" })
    // Windows has no POSIX modes; chmod is a no-op there.
    await chmod(tmp, mode).catch(() => undefined)
    const reason = drift(state.baseline, await observe(target))
    if (reason) throw new ConcurrentEditError(reason)
    await rename(tmp, target)
  } finally {
    await rm(tmp, { force: true }).catch(() => undefined)
  }
}

let queue: Promise<unknown> = Promise.resolve()

/** Runs one change at a time in this process. */
export function serialise<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task)
  queue = next.catch(() => undefined)
  return next
}
