import { TEMPLATES } from './templates.js';
import { ensureProjectVfs } from './vfs.js';

const PROJECTS_KEY_V2 = '__pocketcode_projects_v2';
const PROJECTS_KEY_V1 = '__pocketcode_projects_v1';
const ACTIVE_KEY = '__pocketcode_active_v2';
const SETTINGS_KEY = '__pocketcode_settings_v3';

export const DEFAULT_SETTINGS = {
  theme: 'dark',
  fontSize: 14,
  wordWrap: false,
  autoClose: true,
  symbolBar: true,
  autoRun: true,
  tabSize: 2
};

export function generateId() {
  return 'proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

export function createProjectFromTemplate(template, customName) {
  const files = {};
  for (const [path, content] of Object.entries(template.files || {})) {
    files[path] = content;
  }
  const project = {
    id: generateId(),
    name: customName || template.name,
    files,
    folders: [...(template.folders || [])],
    openTabs: template.defaultFile ? [template.defaultFile] : Object.keys(files).slice(0, 1),
    activeFile: template.defaultFile || Object.keys(files)[0] || '',
    github: null,
    updatedAt: Date.now()
  };
  return ensureProjectVfs(project);
}

function migrateV1Project(oldProj) {
  const htmlBody = oldProj.html || '';
  const hasFullHtml = /<!DOCTYPE|<html/i.test(htmlBody);
  const fullHtml = hasFullHtml
    ? htmlBody
    : `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${oldProj.name || 'Proyek'}</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
${htmlBody}
  <script src="script.js"></script>
</body>
</html>`;

  return ensureProjectVfs({
    id: oldProj.id || generateId(),
    name: oldProj.name || 'Proyek Lama',
    files: {
      'index.html': fullHtml,
      'style.css': oldProj.css || '',
      'script.js': oldProj.js || ''
    },
    folders: [],
    openTabs: ['index.html', 'style.css', 'script.js'],
    activeFile: 'index.html',
    github: null,
    updatedAt: oldProj.updatedAt || Date.now()
  });
}

export function normalizeProject(proj) {
  if (!proj || typeof proj !== 'object') return null;
  if (!proj.files && (typeof proj.html === 'string' || typeof proj.css === 'string' || typeof proj.js === 'string')) {
    return migrateV1Project(proj);
  }
  const normalized = ensureProjectVfs({
    id: proj.id || generateId(),
    name: proj.name || 'Proyek Tanpa Nama',
    files: proj.files && typeof proj.files === 'object' ? { ...proj.files } : {},
    folders: Array.isArray(proj.folders) ? [...proj.folders] : [],
    openTabs: Array.isArray(proj.openTabs)
      ? proj.openTabs.filter((t) => proj.files && Object.prototype.hasOwnProperty.call(proj.files, t))
      : [],
    activeFile:
      proj.activeFile && proj.files && Object.prototype.hasOwnProperty.call(proj.files, proj.activeFile)
        ? proj.activeFile
        : '',
    github: proj.github && typeof proj.github === 'object' ? { ...proj.github } : null,
    updatedAt: proj.updatedAt || Date.now()
  });

  const allFiles = Object.keys(normalized.files).sort();
  if (!normalized.activeFile && allFiles.length > 0) {
    normalized.activeFile = allFiles.includes('index.html') ? 'index.html' : allFiles[0];
  }
  if (normalized.activeFile && !normalized.openTabs.includes(normalized.activeFile)) {
    normalized.openTabs.push(normalized.activeFile);
  }
  return normalized;
}

export function loadProjects() {
  try {
    const rawV2 = localStorage.getItem(PROJECTS_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.map(normalizeProject).filter(Boolean);
      }
    }

    const rawV1 = localStorage.getItem(PROJECTS_KEY_V1);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1);
      if (Array.isArray(parsedV1) && parsedV1.length > 0) {
        const migrated = parsedV1.map(migrateV1Project);
        saveProjects(migrated);
        return migrated;
      }
    }
  } catch (err) {
    console.warn('Gagal memuat proyek dari localStorage:', err);
  }

  const starter = createProjectFromTemplate(TEMPLATES[0]);
  saveProjects([starter]);
  setActiveProjectId(starter.id);
  return [starter];
}

export function saveProjects(projects) {
  try {
    localStorage.setItem(PROJECTS_KEY_V2, JSON.stringify(projects));
    return true;
  } catch (err) {
    console.warn('Gagal menyimpan proyek:', err);
    return false;
  }
}

export function getActiveProjectId() {
  return localStorage.getItem(ACTIVE_KEY);
}

export function setActiveProjectId(id) {
  try {
    localStorage.setItem(ACTIVE_KEY, id);
  } catch (err) {
    // Ignore quota errors
  }
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (err) {
    // Fallback to defaults
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    // Ignore storage errors
  }
}
