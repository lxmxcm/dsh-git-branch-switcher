/**
 * Host half of the minimal multi-root Git branch switcher.
 *
 * The browser half cannot execute Git, so this half registers three exact
 * Connection Fetch routes below `/api`:
 *
 * - `git-branch-switcher/state`: the Git repositories among the live session's
 *   working directory and its writable attached directories, with each
 *   repository's current branch. An explicit `scope: all` also includes every
 *   registered workspace and its writable attached directories.
 * - `git-branch-switcher/branches`: the local branches of one authorized
 *   repository.
 * - `git-branch-switcher/checkout`: switch one authorized repository to a
 *   listed local branch.
 *
 * Each route speaks the Connection unary envelope the browser's
 * `ctx.connection.rpc.call('/api', ...)` already produces, so the exact route
 * registry is enough; `ctx.connection.rpc.handle` is not used because its
 * channel registration resolves `webServer` at the Connection definition site.
 * Git always runs as an argv array (never through a shell), only inside a
 * directory this Host resolved from its own registries, and the exact route
 * registry admits only authenticated owner Peers.
 */
import { execFile } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { basename, isAbsolute, relative, resolve } from 'node:path'

/** The Host Connection service owns the route and RPC carrier this row needs. */
export const inject = ['connection']

const CHANNEL = 'git-branch-switcher'
const ROUTE_BASE = `/api/${CHANNEL}`
const GIT_TIMEOUT_MS = 20_000
const MAX_OUTPUT_BYTES = 1024 * 1024
const MAX_MESSAGE_LENGTH = 400
const MAX_BRANCH_LENGTH = 200
const MAX_PATH_LENGTH = 4096
const MAX_LISTED_BRANCHES = 2000
const MAX_LISTED_CHANGES = 500
const MAX_DIFF_BYTES = 256 * 1024
const MAX_COMMIT_MESSAGE = 4000
const ENDPOINTS = new Set(['state', 'branches', 'checkout', 'changes', 'diff', 'stage', 'unstage', 'commit', 'push', 'createBranch'])

/** One refusal with a stable code the browser half can localize. */
class RequestError extends Error {
  /**
   * @param {string} code - stable failure code without the channel prefix.
   * @param {string} message - operator-readable fallback text.
   */
  constructor(code, message) {
    super(message)
    this.name = 'RequestError'
    this.code = code
  }
}

/** Whether a value is a plain record. */
function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Bound Git output for the wire while keeping its line structure for the menu. */
function boundMessage(text) {
  const value = String(text ?? '').replace(/\r\n?/g, '\n').trim()
  if (value.length === 0) return ''
  return value.length > MAX_MESSAGE_LENGTH ? `${value.slice(0, MAX_MESSAGE_LENGTH - 1)}…` : value
}

/** Whether a rejection is the caller's cancellation. */
function isAbort(error) {
  return error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

/** Throw the caller's cancellation reason instead of running more Git. */
function throwIfAborted(signal) {
  if (signal?.aborted) {
    const error = new Error('The request was cancelled.')
    error.name = 'AbortError'
    throw error
  }
}

/** Build the wire failure envelope. */
function failure(code, message) {
  return {
    ok: false,
    error: {
      code: `git-branch-switcher/${code}`,
      message: boundMessage(message) || code,
      details: {},
    },
  }
}

/** Resolve `path` lexically for identity comparisons, never touching the filesystem. */
function lexicalPath(path) {
  try {
    return resolve(path)
  } catch {
    return undefined
  }
}

/** One Git executable path, resolved once per process if the bare name is missing. */
let gitExecutable = 'git'
let gitExecutableResolved = false

/** Ask the Host subprocess service where Git lives when the ambient PATH has no git. */
async function resolveGitExecutable(ctx) {
  if (gitExecutableResolved) return gitExecutable
  gitExecutableResolved = true
  const subprocess = ctx.get('subprocess')
  if (subprocess && typeof subprocess.resolveExecutable === 'function') {
    try {
      const resolved = await subprocess.resolveExecutable('git')
      if (typeof resolved === 'string' && resolved.length > 0) gitExecutable = resolved
    } catch {
      // Keep the bare name; the next spawn reports the real failure.
    }
  }
  return gitExecutable
}

/**
 * Run one Git command in `cwd` with no shell.
 * @returns {Promise<string>} stdout.
 */
function spawnGit(binary, args, cwd, signal) {
  return new Promise((resolvePromise, reject) => {
    execFile(
      binary,
      ['-C', cwd, ...args],
      {
        timeout: GIT_TIMEOUT_MS,
        maxBuffer: MAX_OUTPUT_BYTES,
        signal,
        windowsHide: true,
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GIT_OPTIONAL_LOCKS: '0',
          LC_ALL: 'C',
        },
      },
      (error, stdout, stderr) => {
        if (error) {
          error.stdoutText = typeof stdout === 'string' ? stdout : ''
          error.stderrText = typeof stderr === 'string' ? stderr : ''
          reject(error)
          return
        }
        resolvePromise(typeof stdout === 'string' ? stdout : String(stdout ?? ''))
      },
    )
  })
}

/** Run Git, resolving the executable once on ENOENT. */
async function gitResult(ctx, args, cwd, signal) {
  try {
    return await spawnGit(gitExecutable, args, cwd, signal)
  } catch (error) {
    if (error?.code === 'ENOENT' && !gitExecutableResolved) {
      const resolved = await resolveGitExecutable(ctx)
      if (resolved !== gitExecutable) {
        return spawnGit(gitExecutable, args, cwd, signal)
      }
      throw new RequestError('git-unavailable', 'Git is not installed or not on this Host PATH.')
    }
    if (error?.code === 'ENOENT') {
      throw new RequestError('git-unavailable', 'Git is not installed or not on this Host PATH.')
    }
    throw error
  }
}

/** Run Git and turn a failure into a coded refusal. */
async function gitText(ctx, args, cwd, signal) {
  try {
    return await gitResult(ctx, args, cwd, signal)
  } catch (error) {
    if (isAbort(error) || error?.code === 'git-unavailable') throw error
    const detail = boundMessage(error?.stderrText) || boundMessage(error?.message)
    throw new RequestError('git-failed', detail || 'Git command failed.')
  }
}

/** The live Session, or a refusal. */
function liveSession(ctx, sessionId) {
  if (typeof sessionId !== 'string' || sessionId.length === 0 || sessionId.length > MAX_PATH_LENGTH) {
    throw new RequestError('invalid-request', 'A session id is required.')
  }
  const sessions = ctx.get('sessions')
  const session = sessions && typeof sessions.get === 'function' ? sessions.get(sessionId) : undefined
  if (!session) throw new RequestError('session-not-found', 'That session is not live on this Host.')
  return session
}

/** The directory a live Session records at creation, if any. */
function sessionOrigin(session) {
  const cwd = session?.header?.cwd
  return typeof cwd === 'string' && cwd.length > 0 ? cwd : undefined
}

/** Available additional roots registered for one primary directory. */
function additionalRoots(ctx, primary) {
  const registry = ctx.get('multiRootRegistry')
  if (!registry || typeof registry.list !== 'function' || !primary) return []
  try {
    const statuses = registry.list(primary)
    if (!Array.isArray(statuses)) return []
    return statuses
      .filter(
        status =>
          status?.state === 'available' &&
          (status.access === 'inherit' || status.access === 'read-write') &&
          typeof status.path === 'string' &&
          status.path.length > 0,
      )
      .map(status => status.path)
  } catch {
    return []
  }
}

/** Why the additional-root registry is not granting, when it reports a reason. */
function registryUnavailable(ctx) {
  const registry = ctx.get('multiRootRegistry')
  if (!registry) return null
  try {
    return typeof registry.unavailable === 'string' ? registry.unavailable : null
  } catch {
    return null
  }
}

/**
 * Every directory this switcher may show, in relevance order:
 * the live Session's origin and its writable attached directories; an explicit
 * `scope: 'all'` config appends each registered workspace and its writable
 * attached directories. Attached directories recorded read-only are never
 * included, because the switcher only offers repositories the user can modify.
 * @returns {{ directories: {root: string, key: string}[], registryUnavailable: string | null }}
 */
function collectDirectories(ctx, sessionId, config) {
  const session = liveSession(ctx, sessionId)
  const origin = sessionOrigin(session)
  const directories = []
  const seen = new Set()

  const push = (path) => {
    if (typeof path !== 'string' || path.length === 0 || path.length > MAX_PATH_LENGTH) return
    const key = lexicalPath(path)
    if (key === undefined || seen.has(key)) return
    seen.add(key)
    directories.push({ root: path, key })
  }

  if (origin) {
    push(origin)
    for (const root of additionalRoots(ctx, origin)) push(root)
  }

  if (config?.scope === 'all') {
    const workspaces = ctx.get('workspaceRegistry')
    if (workspaces && typeof workspaces.list === 'function') {
      let rows = []
      try {
        rows = workspaces.list()
      } catch {
        rows = []
      }
      for (const workspace of Array.isArray(rows) ? rows : []) {
        const path = workspace?.path
        if (typeof path !== 'string' || path.length === 0) continue
        push(path)
        for (const root of additionalRoots(ctx, path)) push(root)
      }
    }
  }

  return { directories, registryUnavailable: registryUnavailable(ctx) }
}

/** Summarize the working-tree changes shown above the branch row. */
async function readChanges(ctx, root, signal) {
  const changes = { added: 0, deleted: 0, files: 0, untracked: 0, dirty: false }
  const applyNumstat = text => {
    for (const line of text.split('\n')) {
      if (!line) continue
      const [added, deleted] = line.split('\t')
      if (added === undefined || deleted === undefined) continue
      const addedCount = Number(added)
      const deletedCount = Number(deleted)
      if (Number.isFinite(addedCount) && Number.isFinite(deletedCount)) {
        changes.added += addedCount
        changes.deleted += deletedCount
      }
      changes.files += 1
    }
  }

  try {
    let output
    try {
      output = await gitResult(ctx, ['diff', '--numstat', 'HEAD'], root, signal)
    } catch (error) {
      if (isAbort(error)) throw error
      const unstaged = await gitResult(ctx, ['diff', '--numstat'], root, signal)
      const staged = await gitResult(ctx, ['diff', '--cached', '--numstat'], root, signal)
      output = `${unstaged}\n${staged}`
    }
    applyNumstat(output)
  } catch (error) {
    if (isAbort(error)) throw error
  }

  try {
    const status = await gitResult(ctx, ['status', '--porcelain', '--untracked-files=normal'], root, signal)
    const lines = status.split('\n').filter(Boolean)
    changes.dirty = lines.length > 0
    changes.untracked = lines.filter(line => line.startsWith('??')).length
  } catch (error) {
    if (isAbort(error)) throw error
  }

  return changes
}

/** Inspect one directory as a Git repository, or `undefined` when it is not one. */
async function inspectRepository(ctx, root, signal) {
  let top
  try {
    top = (await gitResult(ctx, ['rev-parse', '--show-toplevel'], root, signal)).trim()
  } catch (error) {
    if (isAbort(error) || error?.code === 'git-unavailable') throw error
    return undefined
  }
  if (!top) return undefined

  const path = lexicalPath(top) ?? top
  const name = basename(path) || path

  let branch = null
  try {
    const current = (await gitResult(ctx, ['branch', '--show-current'], root, signal)).trim()
    branch = current.length > 0 ? current : null
  } catch (error) {
    if (isAbort(error)) throw error
    // Git older than 2.22 has no `--show-current`.
    try {
      const symbolic = (await gitResult(ctx, ['symbolic-ref', '--short', '-q', 'HEAD'], root, signal)).trim()
      branch = symbolic.length > 0 ? symbolic : null
    } catch (fallbackError) {
      if (isAbort(fallbackError)) throw fallbackError
    }
  }

  let head = null
  if (branch === null) {
    try {
      const short = (await gitResult(ctx, ['rev-parse', '--short', 'HEAD'], root, signal)).trim()
      head = short.length > 0 ? short : null
    } catch (error) {
      if (isAbort(error)) throw error
    }
  }

  const changes = await readChanges(ctx, root, signal)

  return { root, path, name, branch, head, changes }
}

/** Read the whole switcher state for one session. */
async function readState(ctx, sessionId, config, signal) {
  const { directories, registryUnavailable: reason } = collectDirectories(ctx, sessionId, config)
  const repositories = []
  const seenPaths = new Set()
  for (const directory of directories) {
    throwIfAborted(signal)
    const repository = await inspectRepository(ctx, directory.root, signal)
    if (!repository || seenPaths.has(repository.path)) continue
    seenPaths.add(repository.path)
    repositories.push(repository)
  }
  return { repositories, registryUnavailable: reason }
}

/** Resolve one requested directory to an authorized root spelling. */
function authorizeRoot(ctx, sessionId, requested, config) {
  if (typeof requested !== 'string' || requested.length === 0 || requested.length > MAX_PATH_LENGTH) {
    throw new RequestError('invalid-request', 'A repository directory is required.')
  }
  const wanted = lexicalPath(requested)
  if (wanted === undefined) throw new RequestError('invalid-request', 'That repository directory is not usable.')
  const { directories } = collectDirectories(ctx, sessionId, config)
  const match = directories.find(directory => directory.key === wanted)
  if (!match) throw new RequestError('root-not-authorized', 'That directory is not a root of this session.')
  return match.root
}

/** List one authorized repository's local branches. */
async function readBranches(ctx, sessionId, requested, config, signal) {
  const root = authorizeRoot(ctx, sessionId, requested, config)
  const output = await gitText(ctx, ['branch', '--format=%(refname:short)'], root, signal)
  const branches = output
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(0, MAX_LISTED_BRANCHES)
  return { root, branches }
}

/** A repository-relative path from the UI, or `undefined`. */
function safeRelativePath(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_PATH_LENGTH) return undefined
  if (value.startsWith('/') || value.includes('\\0')) return undefined
  const normalized = value.replace(/\\\\/g, '/')
  if (normalized.split('/').some(segment => segment === '..')) return undefined
  return normalized
}

function safeRelativePaths(values) {
  if (!Array.isArray(values)) return []
  const seen = new Set()
  const result = []
  for (const value of values) {
    const path = safeRelativePath(value)
    if (path === undefined || seen.has(path)) continue
    seen.add(path)
    result.push(path)
    if (result.length >= MAX_LISTED_CHANGES) break
  }
  return result
}

async function currentBranchName(ctx, root, signal) {
  try {
    const name = (await gitText(ctx, ['branch', '--show-current'], root, signal)).trim()
    if (name) return name
  } catch {}
  try {
    const name = (await gitText(ctx, ['symbolic-ref', '--short', '-q', 'HEAD'], root, signal)).trim()
    if (name) return name
  } catch {}
  return null
}

/** Every working-tree change of one authorized repository. */
async function readChangesDetail(ctx, sessionId, requested, config, signal) {
  const root = authorizeRoot(ctx, sessionId, requested, config)
  const status = await gitText(ctx, ['status', '--porcelain=v1', '-z'], root, signal)
  const tokens = status.split('\\0')
  const files = []
  for (let index = 0; index < tokens.length; index += 1) {
    const entry = tokens[index]
    if (!entry || entry.length < 3) continue
    const code = entry.slice(0, 2)
    const path = entry.slice(3)
    // Rename/copy entries carry the original path as the next token.
    if (code[0] === 'R' || code[0] === 'C') index += 1
    const x = code[0]
    const y = code[1]
    const untracked = x === '?' && y === '?'
    files.push({
      path,
      code,
      staged: !untracked && x !== ' ',
      unstaged: !untracked && y !== ' ',
      untracked,
    })
    if (files.length >= MAX_LISTED_CHANGES) break
  }
  return { root, branch: await currentBranchName(ctx, root, signal), files }
}

async function readFileDiff(ctx, sessionId, requested, file, mode, config, signal) {
  const root = authorizeRoot(ctx, sessionId, requested, config)
  const path = safeRelativePath(file)
  if (path === undefined) throw new RequestError('invalid-request', 'A changed file path is required.')
  if (mode === 'untracked') {
    const full = resolve(root, path)
    const rel = relative(root, full)
    if (rel.startsWith('..') || isAbsolute(rel)) {
      throw new RequestError('invalid-request', 'That path is outside the repository.')
    }
    try {
      const buffer = await readFile(full)
      if (buffer.includes(0)) return { root, path, binary: true, diff: '' }
      return { root, path, diff: buffer.toString('utf8').slice(0, MAX_DIFF_BYTES) }
    } catch {
      throw new RequestError('git-failed', 'The untracked file could not be read.')
    }
  }
  const args = mode === 'staged'
    ? ['diff', '--cached', '--no-ext-diff', '--', path]
    : ['diff', '--no-ext-diff', '--', path]
  const diff = await gitText(ctx, args, root, signal)
  return { root, path, diff: diff.slice(0, MAX_DIFF_BYTES) }
}

async function mutateFiles(ctx, sessionId, requested, files, action, config, signal) {
  const root = authorizeRoot(ctx, sessionId, requested, config)
  const paths = safeRelativePaths(files)
  if (paths.length === 0) throw new RequestError('invalid-request', 'At least one changed file is required.')
  return withRepositoryLock(root, async () => {
    if (action === 'stage') await gitText(ctx, ['add', '--', ...paths], root, signal)
    else await gitText(ctx, ['reset', 'HEAD', '--', ...paths], root, signal)
    return readChangesDetail(ctx, sessionId, root, config, signal)
  })
}

async function commitChanges(ctx, sessionId, requested, message, config, signal) {
  const text = typeof message === 'string' ? message.trim() : ''
  if (text.length === 0) throw new RequestError('invalid-request', 'A commit message is required.')
  if (text.length > MAX_COMMIT_MESSAGE) throw new RequestError('invalid-request', 'The commit message is too long.')
  const root = authorizeRoot(ctx, sessionId, requested, config)
  return withRepositoryLock(root, async () => {
    const output = await gitText(ctx, ['commit', '-m', text], root, signal)
    return { root, output: boundMessage(output), changes: await readChangesDetail(ctx, sessionId, root, config, signal) }
  })
}

async function pushChanges(ctx, sessionId, requested, config, signal) {
  const root = authorizeRoot(ctx, sessionId, requested, config)
  return withRepositoryLock(root, async () => {
    const output = await gitText(ctx, ['push'], root, signal)
    return { root, output: boundMessage(output) }
  })
}

async function createBranch(ctx, sessionId, requested, name, config, signal) {
  const text = typeof name === 'string' ? name.trim() : ''
  if (text.length === 0 || text.length > MAX_BRANCH_LENGTH || text.startsWith('-') || /\\s/.test(text)) {
    throw new RequestError('invalid-request', 'A branch name without whitespace is required.')
  }
  const root = authorizeRoot(ctx, sessionId, requested, config)
  return withRepositoryLock(root, async () => {
    try {
      await gitText(ctx, ['switch', '-c', text], root, signal)
    } catch (error) {
      if (isAbort(error)) throw error
      const detail = error instanceof RequestError ? error.message : ''
      if (!/\\bis not a git command\\b|\\bunknown subcommand\\b/i.test(detail)) throw error
      await gitText(ctx, ['checkout', '-b', text], root, signal)
    }
    return readState(ctx, sessionId, config, signal)
  })
}

/** Serialize switches per repository so two clicks cannot race in one worktree. */
const repositoryLocks = new Map()
function withRepositoryLock(key, body) {
  const previous = repositoryLocks.get(key) ?? Promise.resolve()
  const next = previous.catch(() => {}).then(body)
  const clear = () => {
    if (repositoryLocks.get(key) === settled) repositoryLocks.delete(key)
  }
  // The stored tail keeps its own rejection handled; the caller sees `next`.
  const settled = next.then(clear, clear)
  repositoryLocks.set(key, settled)
  return next
}

/** Switch one authorized repository to a listed local branch, then re-read state. */
async function switchBranch(ctx, sessionId, requested, branch, config, signal) {
  if (typeof branch !== 'string' || branch.length === 0 || branch.length > MAX_BRANCH_LENGTH || branch.startsWith('-')) {
    throw new RequestError('invalid-request', 'A local branch name is required.')
  }
  const root = authorizeRoot(ctx, sessionId, requested, config)
  return withRepositoryLock(root, async () => {
    const branches = (await readBranches(ctx, sessionId, root, config, signal)).branches
    if (!branches.includes(branch)) {
      throw new RequestError('branch-not-found', `"${branch}" is not a local branch of this repository.`)
    }
    try {
      await gitText(ctx, ['switch', branch], root, signal)
    } catch (error) {
      if (isAbort(error)) throw error
      // Git older than 2.23 has no `switch`.
      const detail = error instanceof RequestError ? error.message : ''
      if (!/\bis not a git command\b|\bunknown subcommand\b/i.test(detail)) throw error
      await gitText(ctx, ['checkout', branch], root, signal)
    }
    return readState(ctx, sessionId, config, signal)
  })
}

/**
 * Dispatch one endpoint to the operation it names.
 * @returns the Connection RPC result envelope.
 */
async function handleRequest(ctx, config, endpoint, payload, signal) {
  if (!ENDPOINTS.has(endpoint)) {
    return failure('unknown-endpoint', `Unknown endpoint "${String(endpoint)}".`)
  }
  const body = isRecord(payload) ? payload : {}
  try {
    switch (endpoint) {
      case 'state':
        return { ok: true, value: await readState(ctx, body.sessionId, config, signal) }
      case 'branches':
        return { ok: true, value: await readBranches(ctx, body.sessionId, body.root, config, signal) }
      case 'checkout':
        return {
          ok: true,
          value: await switchBranch(ctx, body.sessionId, body.root, body.branch, config, signal),
        }
      case 'changes':
        return { ok: true, value: await readChangesDetail(ctx, body.sessionId, body.root, config, signal) }
      case 'diff':
        return {
          ok: true,
          value: await readFileDiff(ctx, body.sessionId, body.root, body.path, body.mode, config, signal),
        }
      case 'stage':
      case 'unstage':
        return {
          ok: true,
          value: await mutateFiles(ctx, body.sessionId, body.root, body.files, endpoint, config, signal),
        }
      case 'commit':
        return {
          ok: true,
          value: await commitChanges(ctx, body.sessionId, body.root, body.message, config, signal),
        }
      case 'push':
        return { ok: true, value: await pushChanges(ctx, body.sessionId, body.root, config, signal) }
      case 'createBranch':
        return {
          ok: true,
          value: await createBranch(ctx, body.sessionId, body.root, body.name, config, signal),
        }
      default:
        return failure('unknown-endpoint', `Unknown endpoint "${String(endpoint)}".`)
    }
  } catch (error) {
    if (error instanceof RequestError) return failure(error.code, error.message)
    if (isAbort(error)) return failure('aborted', 'The request was cancelled.')
    return failure('internal', error instanceof Error ? error.message : String(error))
  }
}

/** One Connection unary response envelope. */
function rpcResponse(rpcId, result) {
  return Response.json({ type: 'server-response', rpcId, result })
}

/**
 * Serve one exact Fetch route. The browser's `ctx.connection.rpc.call('/api',
 * ...)` posts a `client-request` envelope and validates the `server-response`
 * envelope carrying the same correlation id, so this route speaks that
 * protocol while owning its own path.
 */
async function handleFetch(ctx, config, endpoint, request) {
  let body
  try {
    body = await request.json()
  } catch {
    return new Response('invalid JSON body', { status: 400 })
  }
  const rpcId = isRecord(body) && typeof body.rpcId === 'string' ? body.rpcId : undefined
  if (!isRecord(body) || body.type !== 'client-request' || rpcId === undefined || body.method !== `${CHANNEL}/${endpoint}`) {
    if (rpcId === undefined) return new Response('invalid request envelope', { status: 400 })
    return rpcResponse(rpcId, failure('bad-request', 'Malformed client request envelope.'))
  }
  const result = await handleRequest(ctx, config, endpoint, body.payload, request.signal)
  return rpcResponse(rpcId, result)
}

/**
 * Register the switcher's exact Fetch routes on the calling plugin's
 * Connection scope.
 * @param ctx - the bundle row's Host context.
 * @param config - optional row config; `scope: 'all'` adds every registered workspace.
 */
export function apply(ctx, config) {
  const scope = config?.scope === 'all' ? 'all' : 'session'
  for (const endpoint of ENDPOINTS) {
    ctx.connection.fetch.register({
      path: `${ROUTE_BASE}/${endpoint}`,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: request => handleFetch(ctx, { scope }, endpoint, request),
    })
  }
}
