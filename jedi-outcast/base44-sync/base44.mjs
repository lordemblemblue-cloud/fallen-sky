// Minimal Base44 REST client for the "Jedi Outcast 2" app, built on the same
// endpoints the official @base44/sdk calls. No dependencies: Node 18+ only.
//
//   entities:  GET/POST /api/apps/{appId}/entities/{Entity}, PUT/DELETE .../{id}
//   files:     POST /api/apps/{appId}/integration-endpoints/Core/UploadPrivateFile (multipart "file")
//              POST /api/apps/{appId}/integration-endpoints/Core/CreateFileSignedUrl
//   sign-in:   POST /api/apps/{appId}/auth/login
//
// Every request carries X-App-Id and, when signed in, the user's bearer token.
// The app's entities are readable and writable only by the record's creator,
// so each player only ever sees their own saves.

export class Base44Error extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export function createBase44Client({ appId, token, serverUrl = 'https://base44.app', fetchImpl = globalThis.fetch }) {
  if (!appId || !/^[A-Za-z0-9]{8,64}$/.test(appId)) throw new Error('Set a valid Base44 app id (BASE44_APP_ID or appId in config.json).');
  const api = `${serverUrl.replace(/\/+$/, '')}/api/apps/${appId}`;

  async function request(path, { method = 'GET', json, form, query } = {}) {
    const url = new URL(`${api}${path}`);
    for (const [key, value] of Object.entries(query || {})) {
      if (value !== undefined && value !== null) url.searchParams.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    }
    const headers = { 'X-App-Id': appId, Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    let body;
    if (json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(json);
    } else if (form) {
      body = form; // fetch sets the multipart boundary
    }
    const response = await fetchImpl(url, { method, headers, body });
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!response.ok) {
      const detail = (data && (data.message || data.detail || data.error)) || response.statusText || 'request failed';
      const hint = response.status === 401 || response.status === 403 ? ' Sign in again with: node sync.mjs login' : '';
      throw new Base44Error(`Base44 ${method} ${path} failed (${response.status}): ${detail}.${hint}`, response.status, data);
    }
    return data;
  }

  const entity = (name) => ({
    filter: (query = {}, sort, limit = 500) => request(`/entities/${name}`, { query: { q: query, sort, limit: String(limit) } }),
    create: (data) => request(`/entities/${name}`, { method: 'POST', json: data }),
    update: (id, data) => request(`/entities/${name}/${encodeURIComponent(id)}`, { method: 'PUT', json: data }),
  });

  return {
    entities: {
      PlayerProfile: entity('PlayerProfile'),
      SaveGame: entity('SaveGame'),
      PlayerSettings: entity('PlayerSettings'),
    },
    async me() {
      return request('/entities/User/me');
    },
    async login(email, password) {
      const data = await request('/auth/login', { method: 'POST', json: { email, password } });
      if (!data?.access_token) throw new Error('Base44 did not return a sign-in token.');
      return data.access_token;
    },
    async uploadPrivateFile(bytes, fileName) {
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: 'application/octet-stream' }), fileName);
      const data = await request('/integration-endpoints/Core/UploadPrivateFile', { method: 'POST', form });
      if (!data?.file_uri) throw new Error('Base44 did not return a file reference for the upload.');
      return data.file_uri;
    },
    async downloadPrivateFile(fileUri) {
      const data = await request('/integration-endpoints/Core/CreateFileSignedUrl', {
        method: 'POST', json: { file_uri: fileUri, expires_in: 300 },
      });
      if (!data?.signed_url) throw new Error('Base44 did not return a download link for a save.');
      const response = await fetchImpl(data.signed_url);
      if (!response.ok) throw new Base44Error(`Downloading a save failed (${response.status}).`, response.status);
      return Buffer.from(await response.arrayBuffer());
    },
  };
}
