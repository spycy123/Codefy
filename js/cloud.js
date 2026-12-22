// Cloud Sync (Supabase REST & GoTrue Auth) + Zero-Backend Instant Share Link (#share=...)

const CLOUD_CONFIG_KEY = '__codefy_supabase_cfg_v1';
const CLOUD_SESSION_KEY = '__codefy_supabase_session_v1';

// =========================================================
// Part 1: Instant URL-Hash Share (Rp 0, Zero Account Required)
// =========================================================
function bytesToBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url) {
  let b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4) b64 += '=';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function gzipBytes(bytes) {
  if (typeof CompressionStream === 'undefined') {
    return { compressed: false, data: bytes };
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  const buf = await new Response(stream).arrayBuffer();
  return { compressed: true, data: new Uint8Array(buf) };
}

async function gunzipBytes(bytes) {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Browser ini tidak mendukung dekompresi tautan proyek.');
  }
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const buf = await new Response(stream).arrayBuffer();
  return new Uint8Array(buf);
}

export async function encodeProjectToShareUrl(project) {
  const payload = {
    v: 1,
    name: project.name,
    files: project.files,
    folders: project.folders || [],
    activeFile: project.activeFile || ''
  };

  const rawBytes = new TextEncoder().encode(JSON.stringify(payload));
  const { compressed, data } = await gzipBytes(rawBytes);
  const prefix = compressed ? 'gz.' : 'raw.';
  const encoded = prefix + bytesToBase64Url(data);

  if (encoded.length > 32000) {
    throw new Error('Ukuran proyek terlalu besar untuk tautan URL. Gunakan Ekspor .json atau Cloud Sync.');
  }

  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#share=${encoded}`;
}

export async function decodeProjectFromShareHash(hashText) {
  const match = String(hashText || '').match(/#share=([A-Za-z0-9._-]+)/);
  if (!match) return null;

  const token = match[1];
  let jsonBytes;
  if (token.startsWith('gz.')) {
    jsonBytes = await gunzipBytes(base64UrlToBytes(token.slice(3)));
  } else if (token.startsWith('raw.')) {
    jsonBytes = base64UrlToBytes(token.slice(4));
  } else {
    return null;
  }

  const decoded = JSON.parse(new TextDecoder().decode(jsonBytes));
  if (!decoded || typeof decoded !== 'object' || !decoded.files) {
    throw new Error('Format tautan proyek tidak valid.');
  }
  return decoded;
}

// =========================================================
// Part 2: Supabase Cloud Auth & Project Sync
// =========================================================
export function loadCloudConfig() {
  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return { url: '', anonKey: '' };
    const parsed = JSON.parse(raw);
    return {
      url: String(parsed.url || '').trim().replace(/\/+$/, ''),
      anonKey: String(parsed.anonKey || '').trim()
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function saveCloudConfig({ url, anonKey }) {
  const clean = {
    url: String(url || '').trim().replace(/\/+$/, ''),
    anonKey: String(anonKey || '').trim()
  };
  localStorage.setItem(CLOUD_CONFIG_KEY, JSON.stringify(clean));
  return clean;
}

export function loadCloudSession() {
  try {
    const raw = localStorage.getItem(CLOUD_SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveCloudSession(session) {
  if (session) localStorage.setItem(CLOUD_SESSION_KEY, JSON.stringify(session));
  else localStorage.removeItem(CLOUD_SESSION_KEY);
}

function assertCloudReady() {
  const cfg = loadCloudConfig();
  if (!cfg.url || !cfg.anonKey) {
    throw new Error('Isi Supabase Project URL dan Anon Key terlebih dahulu.');
  }
  return cfg;
}

async function supabaseRequest(path, { method = 'GET', body = null, accessToken = '', extraHeaders = {} } = {}) {
  const cfg = assertCloudReady();
  const headers = {
    apikey: cfg.anonKey,
    'Content-Type': 'application/json',
    ...extraHeaders
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  } else {
    headers.Authorization = `Bearer ${cfg.anonKey}`;
  }

  const res = await fetch(`${cfg.url}${path}`, {
    method,
    headers,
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
    const msg = json?.error_description || json?.msg || json?.message || `Supabase error (${res.status})`;
    throw new Error(msg);
  }
  return json;
}

export async function cloudSignUp(email, password) {
  const data = await supabaseRequest('/auth/v1/signup', {
    method: 'POST',
    body: { email: email.trim(), password }
  });
  if (data?.access_token && data?.user) {
    const session = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      user: { id: data.user.id, email: data.user.email }
    };
    saveCloudSession(session);
    return { session, needsConfirmation: false };
  }
  return { session: null, needsConfirmation: true };
}

export async function cloudSignIn(email, password) {
  const data = await supabaseRequest('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email: email.trim(), password }
  });
  const session = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    user: { id: data.user.id, email: data.user.email }
  };
  saveCloudSession(session);
  return session;
}

export async function cloudSignOut() {
  const session = loadCloudSession();
  saveCloudSession(null);
  if (session?.accessToken) {
    try {
      await supabaseRequest('/auth/v1/logout', {
        method: 'POST',
        accessToken: session.accessToken
      });
    } catch {
      // Best-effort remote logout
    }
  }
}

export async function cloudSaveProject(project) {
  const session = loadCloudSession();
  if (!session?.accessToken || !session?.user?.id) {
    throw new Error('Silakan masuk ke akun Cloud terlebih dahulu.');
  }

  const cleanPayload = {
    id: project.id,
    name: project.name,
    files: project.files,
    folders: project.folders || [],
    openTabs: project.openTabs || [],
    activeFile: project.activeFile || '',
    updatedAt: project.updatedAt || Date.now()
  };

  await supabaseRequest('/rest/v1/codefy_projects', {
    method: 'POST',
    accessToken: session.accessToken,
    extraHeaders: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: {
      id: project.id,
      user_id: session.user.id,
      name: project.name,
      payload: cleanPayload,
      updated_at: new Date().toISOString()
    }
  });
}

export async function cloudListProjects() {
  const session = loadCloudSession();
  if (!session?.accessToken) {
    throw new Error('Silakan masuk ke akun Cloud terlebih dahulu.');
  }
  return supabaseRequest(
    '/rest/v1/codefy_projects?select=id,name,payload,updated_at&order=updated_at.desc',
    { accessToken: session.accessToken }
  );
}

export async function cloudDeleteProject(projectId) {
  const session = loadCloudSession();
  if (!session?.accessToken) {
    throw new Error('Silakan masuk ke akun Cloud terlebih dahulu.');
  }
  await supabaseRequest(
    `/rest/v1/codefy_projects?id=eq.${encodeURIComponent(projectId)}`,
    {
      method: 'DELETE',
      accessToken: session.accessToken
    }
  );
}
