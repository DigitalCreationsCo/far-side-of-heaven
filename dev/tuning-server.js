// Dev-only persistence and git management for src/tuning.js.
// Imported only by vite.config.js and tests; never imported by index.html or src/main.js.
import { execFile } from 'node:child_process';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import {
  TUNING_DEFAULTS,
  createTuningConfig,
  formatTuningModuleSource,
  parseTuningModuleSource,
  validateTuningConfig,
} from '../src/config.js';

const execFileAsync = promisify(execFile);

async function defaultExecGit(rootDir, args) {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd: rootDir, maxBuffer: 1024 * 1024 });
  return { stdout, stderr };
}

export function createTuningStore({
  rootDir,
  tuningRelativePath = 'src/tuning.js',
  execGit = defaultExecGit,
  maxUndo = 50,
} = {}) {
  const resolvedRoot = resolve(rootDir);
  const tuningPath = join(resolvedRoot, tuningRelativePath);
  const undoStack = [];
  const redoStack = [];

  async function readDiskSource() {
    return readFile(tuningPath, 'utf8');
  }

  async function writeDiskSourceAtomic(source) {
    const tempPath = join(dirname(tuningPath), `.tuning.tmp.${process.pid}.${Date.now()}`);
    await writeFile(tempPath, source, 'utf8');
    try {
      await rename(tempPath, tuningPath);
    } catch (error) {
      await unlink(tempPath).catch(() => {});
      throw error;
    }
  }

  function pushUndo(source) {
    if (undoStack.at(-1) === source) return;
    undoStack.push(source);
    if (undoStack.length > maxUndo) undoStack.shift();
  }

  async function readSaved() {
    const source = await readDiskSource();
    return { source, config: parseTuningModuleSource(source) };
  }

  async function runGit(args) {
    try {
      return { ok: true, ...(await execGit(resolvedRoot, args)) };
    } catch (error) {
      return {
        ok: false,
        stdout: error?.stdout ?? '',
        stderr: error?.stderr ?? error?.message ?? 'git failed',
        code: error?.code ?? 1,
      };
    }
  }

  async function getGitInfo() {
    const inside = await runGit(['rev-parse', '--is-inside-work-tree']);
    if (!inside.ok || inside.stdout.trim() !== 'true') {
      return {
        available: false,
        tracked: false,
        inHead: false,
        dirty: false,
        headCommit: null,
        diff: '',
        committed: null,
      };
    }

    const head = await runGit(['rev-parse', '--short', 'HEAD']);
    const headCommit = head.ok ? head.stdout.trim() : null;
    const trackedRes = await runGit(['ls-files', '--error-unmatch', '--', tuningRelativePath]);
    const tracked = trackedRes.ok;

    let inHead = false;
    let committed = null;
    if (headCommit) {
      const show = await runGit(['show', `HEAD:${tuningRelativePath}`]);
      if (show.ok) {
        try {
          committed = parseTuningModuleSource(show.stdout);
          inHead = true;
        } catch {
          committed = null;
        }
      }
    }

    const status = await runGit(['status', '--porcelain', '--', tuningRelativePath]);
    const dirty = status.ok && status.stdout.trim().length > 0;
    const diffRes = inHead
      ? await runGit(['diff', 'HEAD', '--', tuningRelativePath])
      : tracked
        ? await runGit(['diff', '--', tuningRelativePath])
        : { ok: true, stdout: '' };

    return {
      available: true,
      tracked,
      inHead,
      dirty,
      headCommit,
      diff: diffRes.ok ? diffRes.stdout : '',
      committed,
    };
  }

  async function getState() {
    const [{ config: saved }, git] = await Promise.all([readSaved(), getGitInfo()]);
    return {
      saved,
      committed: git.committed,
      baseline: createTuningConfig(TUNING_DEFAULTS),
      git: {
        available: git.available,
        tracked: git.tracked,
        inHead: git.inHead,
        dirty: git.dirty,
        headCommit: git.headCommit,
        diff: git.diff,
      },
      undoDepth: undoStack.length,
      redoDepth: redoStack.length,
    };
  }

  async function save(candidate) {
    const problems = validateTuningConfig(candidate);
    if (problems.length) {
      const error = new Error(`Invalid tuning config: ${problems.join('; ')}`);
      error.statusCode = 400;
      error.problems = problems;
      throw error;
    }
    const previousSource = await readDiskSource().catch(() => null);
    const nextSource = formatTuningModuleSource(candidate);
    if (previousSource !== nextSource) {
      if (previousSource !== null) pushUndo(previousSource);
      redoStack.length = 0;
      await writeDiskSourceAtomic(nextSource);
    }
    return getState();
  }

  async function undoSave() {
    if (!undoStack.length) {
      const error = new Error('No saved changes to undo');
      error.statusCode = 409;
      throw error;
    }
    const currentSource = await readDiskSource();
    const previousSource = undoStack.pop();
    redoStack.push(currentSource);
    await writeDiskSourceAtomic(previousSource);
    return getState();
  }

  async function redoSave() {
    if (!redoStack.length) {
      const error = new Error('No undone saved changes to redo');
      error.statusCode = 409;
      throw error;
    }
    const currentSource = await readDiskSource();
    const nextSource = redoStack.pop();
    pushUndo(currentSource);
    await writeDiskSourceAtomic(nextSource);
    return getState();
  }

  async function resetCommitted() {
    const git = await getGitInfo();
    if (!git.available) {
      const error = new Error('Git repository is not available');
      error.statusCode = 409;
      throw error;
    }
    if (!git.inHead || !git.committed) {
      const error = new Error(`${tuningRelativePath} is not committed in HEAD yet. Commit it first or reset to defaults.`);
      error.statusCode = 409;
      throw error;
    }
    const currentSource = await readDiskSource().catch(() => null);
    const headSource = await runGit(['show', `HEAD:${tuningRelativePath}`]);
    if (!headSource.ok) {
      const error = new Error(`Could not read HEAD:${tuningRelativePath}`);
      error.statusCode = 500;
      throw error;
    }
    if (currentSource !== headSource.stdout) {
      if (currentSource !== null) pushUndo(currentSource);
      redoStack.length = 0;
      const restore = await runGit(['restore', '--source=HEAD', '--worktree', '--', tuningRelativePath]);
      if (!restore.ok) {
        const checkout = await runGit(['checkout', 'HEAD', '--', tuningRelativePath]);
        if (!checkout.ok) {
          await writeDiskSourceAtomic(headSource.stdout);
        }
      }
    }
    return getState();
  }

  async function commitTuning(message = 'Update engine tuning parameters') {
    const cleanMessage = String(message ?? '').replace(/[\r\n\0]+/g, ' ').trim().slice(0, 200);
    if (!cleanMessage) {
      const error = new Error('Commit message must not be empty');
      error.statusCode = 400;
      throw error;
    }
    const add = await runGit(['add', '--', tuningRelativePath]);
    if (!add.ok) {
      const error = new Error(add.stderr || 'git add failed');
      error.statusCode = 500;
      throw error;
    }
    const status = await runGit(['status', '--porcelain', '--', tuningRelativePath]);
    if (!status.ok || !status.stdout.trim()) {
      const error = new Error(`No uncommitted changes in ${tuningRelativePath}`);
      error.statusCode = 409;
      throw error;
    }
    const commit = await runGit(['commit', '--only', '-m', cleanMessage, '--', tuningRelativePath]);
    if (!commit.ok) {
      const error = new Error(commit.stderr || 'git commit failed');
      error.statusCode = 500;
      throw error;
    }
    return getState();
  }

  return {
    getState,
    save,
    undoSave,
    redoSave,
    resetCommitted,
    commitTuning,
  };
}

function readJsonBody(req, limitBytes = 256 * 1024) {
  return new Promise((resolvePromise, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limitBytes) {
        const error = new Error('Request payload too large');
        error.statusCode = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolvePromise({});
      try {
        resolvePromise(JSON.parse(text));
      } catch {
        const error = new Error('Malformed JSON payload');
        error.statusCode = 400;
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function createDevWorkbenchPlugin({ rootDir } = {}) {
  const resolvedRoot = resolve(rootDir);
  const devRoot = `${join(resolvedRoot, 'dev')}/`;
  let isBuild = false;

  return {
    name: 'colonies-dev-workbench',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    resolveId(source, importer) {
      if (!isBuild) return null;
      const cleanSource = source.split('?')[0];
      const target = cleanSource.startsWith('/dev/')
        ? join(resolvedRoot, cleanSource.slice(1))
        : cleanSource.startsWith('.') && importer
          ? resolve(dirname(importer), cleanSource)
          : cleanSource;
      if (target.startsWith(devRoot) || (importer && importer.startsWith(devRoot))) {
        throw new Error(`[colonies-dev-workbench] Dev testing module "${source}" cannot be bundled in production builds.`);
      }
      return null;
    },
    configureServer(server) {
      const store = createTuningStore({ rootDir: resolvedRoot });
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url ?? '/', 'http://127.0.0.1');
        if (url.pathname === '/pairs' || url.pathname === '/pairs/') {
          req.url = `/dev/pairs.html${url.search}`;
          return next();
        }
        if (!url.pathname.startsWith('/__dev/tuning/')) return next();

        try {
          if (req.method === 'GET' && url.pathname === '/__dev/tuning/state') {
            return sendJson(res, 200, await store.getState());
          }
          if (req.method === 'POST' && url.pathname === '/__dev/tuning/save') {
            const body = await readJsonBody(req);
            return sendJson(res, 200, await store.save(body?.config ?? body));
          }
          if (req.method === 'POST' && url.pathname === '/__dev/tuning/undo-save') {
            return sendJson(res, 200, await store.undoSave());
          }
          if (req.method === 'POST' && url.pathname === '/__dev/tuning/redo-save') {
            return sendJson(res, 200, await store.redoSave());
          }
          if (req.method === 'POST' && url.pathname === '/__dev/tuning/reset-committed') {
            return sendJson(res, 200, await store.resetCommitted());
          }
          if (req.method === 'POST' && url.pathname === '/__dev/tuning/commit') {
            const body = await readJsonBody(req);
            return sendJson(res, 200, await store.commitTuning(body?.message));
          }
          return sendJson(res, 404, { error: 'Unknown tuning endpoint' });
        } catch (error) {
          return sendJson(res, error?.statusCode ?? 500, {
            error: error?.message ?? 'Tuning operation failed',
            problems: error?.problems,
          });
        }
      });
    },
  };
}
