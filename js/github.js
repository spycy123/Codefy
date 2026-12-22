// GitHub Source Control module (Clone, Repo Browser, Diff, Commit & Push, Create Repo)
// Runs 100% client-side using the official GitHub REST & Git Data APIs.

const GH_TOKEN_KEY = '__codefy_gh_token_v1';
const API_BASE = 'https://api.github.com';

const BINARY_EXTS = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'bmp', 'tiff',
  'mp3', 'mp4', 'wav', 'ogg', 'webm', 'mov', 'avi',
  'pdf', 'zip', 'tar', 'gz', '7z', 'rar', 'wasm',
  'woff', 'woff2', 'ttf', 'eot', 'otf', 'exe', 'dll', 'so', 'dylib', 'class', 'jar'
]);

export function loadGithubToken() {
  try {
    return localStorage.getItem(GH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function saveGithubToken(token) {
  try {
    const clean = String(token || '').trim();
    if (clean) localStorage.setItem(GH_TOKEN_KEY, clean);
    else localStorage.removeItem(GH_TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function parseRepoInput(raw) {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/^git@github\.com:/i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');

  const parts = cleaned.split('/');
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    throw new Error('Format repositori harus "owner/nama-repo" atau URL GitHub yang valid.');
  }
  return { owner: parts[0], repo: parts[1] };
}

function buildHeaders(token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json'
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function ghFetch(path, { method = 'GET', token = '', body = null } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers: buildHeaders(token),
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const msg = json?.message || `GitHub API error (${res.status})`;
    if (res.status === 401) {
      throw new Error('Token GitHub tidak valid atau sudah kedaluwarsa.');
    }
    if (res.status === 403 && /rate limit/i.test(msg)) {
      throw new Error('Batas permintaan GitHub API tercapai. Hubungkan Personal Access Token untuk kuota lebih besar.');
    }
    if (res.status === 404) {
      throw new Error('Repositori atau branch tidak ditemukan (pastikan repo publik atau token punya akses repo).');
    }
    throw new Error(msg);
  }

  return json;
}

function decodeBase64Utf8(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  const binStr = atob(clean);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function isSupportedTextFile(path, size) {
  if (size > 180_000) return false;
  if (/(^|\/)(node_modules|\.git|dist|build|\.next|vendor)\//.test(path)) return false;
  if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(path)) return false;
  const idx = path.lastIndexOf('.');
  if (idx !== -1) {
    const ext = path.slice(idx + 1).toLowerCase();
    if (BINARY_EXTS.has(ext)) return false;
  }
  return true;
}

export async function fetchGithubUser(token) {
  if (!token) throw new Error('Token GitHub belum diisi.');
  return ghFetch('/user', { token });
}

export async function listUserRepos(token) {
  if (!token) throw new Error('Hubungkan Token GitHub terlebih dahulu.');
  return ghFetch('/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator', { token });
}

export async function cloneGithubRepo(repoInput, requestedBranch = '', token = '', onProgress = null) {
  const { owner, repo } = parseRepoInput(repoInput);
  if (onProgress) onProgress(`Mengambil info ${owner}/${repo}...`);

  const repoInfo = await ghFetch(`/repos/${owner}/${repo}`, { token });
  const branch = (requestedBranch || repoInfo.default_branch || 'main').trim();

  if (onProgress) onProgress(`Membaca daftar file branch ${branch}...`);
  const refData = await ghFetch(`/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, { token });
  const baseCommitSha = refData.object.sha;

  const treeData = await ghFetch(
    `/repos/${owner}/${repo}/git/trees/${baseCommitSha}?recursive=1`,
    { token }
  );

  const allBlobs = (treeData.tree || []).filter((item) => item.type === 'blob');
  const textBlobs = allBlobs.filter((item) => isSupportedTextFile(item.path, item.size || 0)).slice(0, 60);
  const skippedCount = allBlobs.length - textBlobs.length;

  const files = {};
  const batchSize = 6;
  for (let i = 0; i < textBlobs.length; i += batchSize) {
    const batch = textBlobs.slice(i, i + batchSize);
    if (onProgress) {
      onProgress(`Mengunduh file ${Math.min(i + batch.length, textBlobs.length)}/${textBlobs.length}...`);
    }
    const results = await Promise.all(
      batch.map(async (blob) => {
        const data = await ghFetch(`/repos/${owner}/${repo}/git/blobs/${blob.sha}`, { token });
        return { path: blob.path, content: decodeBase64Utf8(data.content) };
      })
    );
    results.forEach(({ path, content }) => {
      files[path] = content;
    });
  }

  const folders = (treeData.tree || [])
    .filter((item) => item.type === 'tree' && !/(^|\/)(node_modules|\.git|dist|build)\b/.test(item.path))
    .map((item) => item.path);

  return {
    name: repoInfo.name || repo,
    files,
    folders,
    skippedCount,
    github: {
      owner,
      repo,
      branch,
      baseCommitSha,
      snapshot: { ...files }
    }
  };
}

export function computeGitChanges(project) {
  const snapshot = project?.github?.snapshot || {};
  const current = project?.files || {};
  const added = [];
  const modified = [];
  const deleted = [];

  for (const [path, content] of Object.entries(current)) {
    if (!Object.prototype.hasOwnProperty.call(snapshot, path)) {
      added.push(path);
    } else if (snapshot[path] !== content) {
      modified.push(path);
    }
  }

  for (const path of Object.keys(snapshot)) {
    if (!Object.prototype.hasOwnProperty.call(current, path)) {
      deleted.push(path);
    }
  }

  added.sort();
  modified.sort();
  deleted.sort();
  return { added, modified, deleted, total: added.length + modified.length + deleted.length };
}

export async function createGithubRepo({ name, description = '', isPrivate = false, token }) {
  if (!token) throw new Error('Token GitHub dibutuhkan untuk membuat repositori baru.');
  const cleanName = String(name || '').trim().replace(/[^a-zA-Z0-9._-]+/g, '-');
  if (!cleanName) throw new Error('Nama repositori tidak boleh kosong.');

  const created = await ghFetch('/user/repos', {
    method: 'POST',
    token,
    body: {
      name: cleanName,
      description,
      private: Boolean(isPrivate),
      auto_init: true
    }
  });

  return {
    owner: created.owner.login,
    repo: created.name,
    branch: created.default_branch || 'main',
    htmlUrl: created.html_url
  };
}

export async function commitAndPushGithub(project, commitMessage, token, onProgress = null) {
  if (!token) throw new Error('Hubungkan Personal Access Token GitHub terlebih dahulu.');
  const meta = project?.github;
  if (!meta || !meta.owner || !meta.repo) {
    throw new Error('Proyek ini belum terhubung ke repositori GitHub.');
  }
  const msg = String(commitMessage || '').trim();
  if (!msg) throw new Error('Pesan commit tidak boleh kosong.');

  const { owner, repo, branch = 'main' } = meta;
  if (onProgress) onProgress(`Memeriksa branch ${branch} di ${owner}/${repo}...`);

  const refData = await ghFetch(`/repos/${owner}/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, { token });
  const parentCommitSha = refData.object.sha;

  const treeEntries = Object.entries(project.files || {}).map(([path, content]) => ({
    path,
    mode: '100644',
    type: 'blob',
    content: String(content)
  }));

  if (treeEntries.length === 0) {
    throw new Error('Tidak ada file untuk di-commit.');
  }

  if (onProgress) onProgress(`Mengirim ${treeEntries.length} file ke GitHub...`);
  const newTree = await ghFetch(`/repos/${owner}/${repo}/git/trees`, {
    method: 'POST',
    token,
    body: { tree: treeEntries }
  });

  if (onProgress) onProgress('Membuat commit baru...');
  const newCommit = await ghFetch(`/repos/${owner}/${repo}/git/commits`, {
    method: 'POST',
    token,
    body: {
      message: msg,
      tree: newTree.sha,
      parents: [parentCommitSha]
    }
  });

  if (onProgress) onProgress(`Memperbarui branch ${branch}...`);
  await ghFetch(`/repos/${owner}/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
    method: 'PATCH',
    token,
    body: { sha: newCommit.sha, force: false }
  });

  project.github = {
    ...meta,
    baseCommitSha: newCommit.sha,
    snapshot: { ...project.files }
  };

  return {
    sha: newCommit.sha.slice(0, 7),
    url: `https://github.com/${owner}/${repo}/commit/${newCommit.sha}`
  };
}
