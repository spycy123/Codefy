// Virtual Filesystem for CodingTanpaPC multi-file projects
// Project shape: { id, name, files: { "path/to/file": "content" }, folders: ["path/to/dir"], updatedAt }

export function normalizePath(rawPath, cwd = '') {
  if (!rawPath) return '';
  let input = String(rawPath).trim().replace(/\\/g, '/');
  if (input === '~' || input === '/') return '';
  if (input.startsWith('~/')) input = input.slice(2);

  const isAbs = input.startsWith('/');
  const combined = isAbs ? input.slice(1) : (cwd ? `${cwd}/${input}` : input);

  const parts = [];
  for (const part of combined.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      parts.pop();
    } else {
      parts.push(part);
    }
  }
  return parts.join('/');
}

export function getParentDir(path) {
  const norm = normalizePath(path);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? '' : norm.slice(0, idx);
}

export function getBaseName(path) {
  const norm = normalizePath(path);
  const idx = norm.lastIndexOf('/');
  return idx === -1 ? norm : norm.slice(idx + 1);
}

export function ensureProjectVfs(project) {
  if (!project.files || typeof project.files !== 'object') {
    project.files = {};
  }
  if (!Array.isArray(project.folders)) {
    project.folders = [];
  }
  // Ensure all parent directories of existing files are registered
  const folderSet = new Set(project.folders.map((f) => normalizePath(f)).filter(Boolean));
  for (const filePath of Object.keys(project.files)) {
    let parent = getParentDir(filePath);
    while (parent) {
      folderSet.add(parent);
      parent = getParentDir(parent);
    }
  }
  project.folders = Array.from(folderSet).sort();
  return project;
}

export function fileExists(project, path) {
  const norm = normalizePath(path);
  return Object.prototype.hasOwnProperty.call(project.files, norm);
}

export function folderExists(project, path) {
  const norm = normalizePath(path);
  if (norm === '') return true;
  if (project.folders.includes(norm)) return true;
  const prefix = norm + '/';
  return Object.keys(project.files).some((p) => p.startsWith(prefix));
}

export function readFile(project, path) {
  const norm = normalizePath(path);
  if (!fileExists(project, norm)) return null;
  return project.files[norm];
}

export function writeFile(project, path, content = '') {
  const norm = normalizePath(path);
  if (!norm) throw new Error('Nama file tidak boleh kosong.');
  if (folderExists(project, norm) && !fileExists(project, norm)) {
    throw new Error(`"${norm}" sudah ada sebagai folder.`);
  }
  project.files[norm] = String(content);
  let parent = getParentDir(norm);
  while (parent) {
    if (!project.folders.includes(parent)) {
      project.folders.push(parent);
    }
    parent = getParentDir(parent);
  }
  project.folders.sort();
  project.updatedAt = Date.now();
  return norm;
}

export function createFolder(project, path) {
  const norm = normalizePath(path);
  if (!norm) throw new Error('Nama folder tidak boleh kosong.');
  if (fileExists(project, norm)) {
    throw new Error(`"${norm}" sudah ada sebagai file.`);
  }
  let cur = norm;
  while (cur) {
    if (!project.folders.includes(cur)) {
      project.folders.push(cur);
    }
    cur = getParentDir(cur);
  }
  project.folders.sort();
  project.updatedAt = Date.now();
  return norm;
}

export function deleteNode(project, path) {
  const norm = normalizePath(path);
  if (!norm) throw new Error('Tidak dapat menghapus folder root.');

  let removedFiles = [];
  if (fileExists(project, norm)) {
    delete project.files[norm];
    removedFiles.push(norm);
  } else if (folderExists(project, norm)) {
    const prefix = norm + '/';
    for (const key of Object.keys(project.files)) {
      if (key.startsWith(prefix)) {
        delete project.files[key];
        removedFiles.push(key);
      }
    }
    project.folders = project.folders.filter((f) => f !== norm && !f.startsWith(prefix));
  } else {
    throw new Error(`Path "${norm}" tidak ditemukan.`);
  }
  project.updatedAt = Date.now();
  return removedFiles;
}

export function renameNode(project, oldPath, newPath) {
  const src = normalizePath(oldPath);
  const dst = normalizePath(newPath);
  if (!src || !dst) throw new Error('Path tidak valid.');
  if (src === dst) return { from: src, to: dst, renamedFiles: [] };

  const renamedFiles = [];

  if (fileExists(project, src)) {
    if (fileExists(project, dst) || folderExists(project, dst)) {
      throw new Error(`"${dst}" sudah digunakan.`);
    }
    const content = project.files[src];
    delete project.files[src];
    writeFile(project, dst, content);
    renamedFiles.push({ from: src, to: dst });
    return { from: src, to: dst, renamedFiles };
  }

  if (folderExists(project, src)) {
    if (fileExists(project, dst) || folderExists(project, dst)) {
      throw new Error(`"${dst}" sudah digunakan.`);
    }
    if (dst.startsWith(src + '/')) {
      throw new Error('Folder tidak dapat dipindahkan ke dalam dirinya sendiri.');
    }
    const prefix = src + '/';
    const nextFiles = {};
    for (const [k, v] of Object.entries(project.files)) {
      if (k.startsWith(prefix)) {
        const mapped = dst + '/' + k.slice(prefix.length);
        nextFiles[mapped] = v;
        renamedFiles.push({ from: k, to: mapped });
      } else {
        nextFiles[k] = v;
      }
    }
    project.files = nextFiles;
    project.folders = project.folders.map((f) => {
      if (f === src) return dst;
      if (f.startsWith(prefix)) return dst + '/' + f.slice(prefix.length);
      return f;
    });
    ensureProjectVfs(project);
    project.updatedAt = Date.now();
    return { from: src, to: dst, renamedFiles };
  }

  throw new Error(`"${src}" tidak ditemukan.`);
}

export function copyFile(project, srcPath, dstPath) {
  const src = normalizePath(srcPath);
  let dst = normalizePath(dstPath);
  if (!fileExists(project, src)) {
    throw new Error(`File "${src}" tidak ditemukan.`);
  }
  if (folderExists(project, dst) && !fileExists(project, dst)) {
    dst = normalizePath(`${dst}/${getBaseName(src)}`);
  }
  writeFile(project, dst, project.files[src]);
  return dst;
}

export function listDir(project, dirPath = '') {
  const norm = normalizePath(dirPath);
  const prefix = norm ? norm + '/' : '';
  const folderNames = new Set();
  const fileEntries = [];

  for (const f of project.folders) {
    if (prefix && !f.startsWith(prefix)) continue;
    const rest = prefix ? f.slice(prefix.length) : f;
    if (!rest) continue;
    const firstSeg = rest.split('/')[0];
    if (firstSeg) folderNames.add(firstSeg);
  }

  for (const key of Object.keys(project.files)) {
    if (prefix && !key.startsWith(prefix)) continue;
    const rest = prefix ? key.slice(prefix.length) : key;
    if (!rest) continue;
    if (rest.includes('/')) {
      folderNames.add(rest.split('/')[0]);
    } else {
      fileEntries.push({
        type: 'file',
        name: rest,
        path: key,
        size: new Blob([project.files[key]]).size
      });
    }
  }

  const folders = Array.from(folderNames)
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({
      type: 'folder',
      name,
      path: norm ? `${norm}/${name}` : name
    }));

  fileEntries.sort((a, b) => a.name.localeCompare(b.name));
  return [...folders, ...fileEntries];
}

export function buildTree(project, dirPath = '') {
  const entries = listDir(project, dirPath);
  return entries.map((entry) => {
    if (entry.type === 'folder') {
      return {
        ...entry,
        children: buildTree(project, entry.path)
      };
    }
    return entry;
  });
}

export function searchInProject(project, query, caseSensitive = false) {
  const q = (query || '').trim();
  if (!q) return [];
  const needle = caseSensitive ? q : q.toLowerCase();
  const results = [];

  const sortedPaths = Object.keys(project.files).sort((a, b) => a.localeCompare(b));
  for (const path of sortedPaths) {
    const content = project.files[path] || '';
    const lines = content.split('\n');
    const matches = [];
    for (let i = 0; i < lines.length; i++) {
      const hay = caseSensitive ? lines[i] : lines[i].toLowerCase();
      const col = hay.indexOf(needle);
      if (col !== -1) {
        matches.push({
          line: i + 1,
          col: col + 1,
          text: lines[i]
        });
      }
    }
    if (matches.length > 0) {
      results.push({ path, matches });
    }
  }
  return results;
}

export function resolveRelativePath(fromFilePath, relHref) {
  if (!relHref) return null;
  if (/^(https?:|data:|blob:|mailto:|#|\/\/)/i.test(relHref)) return null;
  const cleanHref = relHref.split('?')[0].split('#')[0];
  const baseDir = getParentDir(fromFilePath);
  return normalizePath(cleanHref, baseDir);
}
