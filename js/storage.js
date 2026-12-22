import { TEMPLATES } from './templates.js';

const PROJECTS_KEY = '__pocketcode_projects_v1';
const ACTIVE_KEY = '__pocketcode_active_v1';
const SETTINGS_KEY = '__pocketcode_settings_v2';

export const DEFAULT_SETTINGS = {
  theme: 'light',
  fontSize: 14,
  wordWrap: false,
  autoClose: true,
  symbolBar: true,
  autoRun: true
};

export function generateId() {
  return 'proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
}

export function createProjectFromTemplate(template, customName) {
  return {
    id: generateId(),
    name: customName || template.name,
    html: template.html,
    css: template.css,
    js: template.js,
    updatedAt: Date.now()
  };
}

export function loadProjects() {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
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
    localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
  } catch (err) {
    console.warn('Gagal menyimpan proyek:', err);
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
