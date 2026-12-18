// Minimal Base44 REST client for Jedi Outcast's player data in the AtomxEveGames
// app (Adam X Eve Games), built on the same endpoints the official @base44/sdk
// calls. No dependencies: Node 18+ only.
//
//   entities:  GET/POST /api/apps/{appId}/entities/{Entity}, PUT/DELETE .../{id}
//   files:     POST /api/apps/{appId}/integration-endpoints/Core/UploadPrivateFile (multipart "file")
//              POST /api/apps/{appId}/integration-endpoints/Core/CreateFileSignedUrl
//   sign-in:   POST /api/apps/{appId}/auth/login
//
// Every request carries X-App-Id and, when signed in, the user's bearer token.
// Each Jedi Outcast record carries player_id, and the app's row-level security
// only lets the user whose id that is read or change it, so each player only
// ever sees their own saves. Call useSignedInPlayer() once before reading or
// writing, so filters and new rows carry the signed-in player's id.

export class Base44Error extends Error {
  constructor(message, status, body) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export const JO_ENTITIES = Object.freeze(['JediOutcastProfile', 'JediOutcastSave', 'JediOutcastSettings']);

export function createBase44Client({ appId, token, playerId = null, serverUrl = 'https://base44.app', fetchImpl = globalThis.fetch }) {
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

  let player = playerId;
  const requirePlayer = () => {
    if (!player) throw new Error('Not signed in as a player yet. Run: node sync.mjs login');
    return player;
  };
  const entity = (name) => ({
    filter: (query = {}, sort, limit = 500) => request(`/entities/${name}`, { query: { q: { ...query, player_id: requirePlayer() }, sort, limit: String(limit) } }),
    create: (data) => request(`/entities/${name}`, { method: 'POST', json: { ...data, player_id: requirePlayer() } }),
    update: (id, data) => {
      const { player_id: _ignored, ...rest } = data || {};
      return request(`/entities/${name}/${encodeURIComponent(id)}`, { method: 'PUT', json: rest });
    },
  });

  return {
    entities: Object.fromEntries(JO_ENTITIES.map((name) => [name, entity(name)])),
    async me() {
      return request('/entities/User/me');
    },
    // Looks up the signed-in user once; every row this client writes or reads is theirs.
    async useSignedInPlayer() {
      if (player) return player;
      const me = await request('/entities/User/me');
      if (!me?.id) throw new Error('Base44 did not say who is signed in. Sign in again with: node sync.mjs login');
      player = String(me.id);
      return player;
    },
    get playerId() {
      return player;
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
