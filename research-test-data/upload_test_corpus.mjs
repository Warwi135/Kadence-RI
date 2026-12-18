import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const directory = dirname(fileURLToPath(import.meta.url));
const projectRoot = resolve(directory, '..');
const envText = await readFile(join(projectRoot, '.env'), 'utf8').catch(() => '');

const readEnv = (name) => {
  if (process.env[name] !== undefined) return process.env[name];
  const line = envText.split(/\r?\n/).find((value) => value.startsWith(`${name}=`));
  if (!line) throw new Error(`Missing ${name} in .env`);
  const raw = line.slice(name.length + 1).trim();
  return raw.length >= 2 && ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'")))
    ? raw.slice(1, -1)
    : raw;
};

const api = 'http://127.0.0.1:4000/api';
const request = async (path, options = {}) => fetch(`${api}${path}`, { ...options, cache: 'no-store' });
const csrfResponse = await request('/auth/csrf');
if (!csrfResponse.ok) throw new Error(`Local API unavailable (HTTP ${csrfResponse.status}).`);
const csrf = await csrfResponse.json();
const csrfCookie = csrfResponse.headers.getSetCookie().find((value) => value.startsWith('kadence_csrf='))?.split(';')[0];
if (!csrfCookie || !csrf.csrfToken) throw new Error('Could not start a secure local session.');

const loginResponse = await request('/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-csrf-token': csrf.csrfToken, cookie: csrfCookie },
  body: JSON.stringify({ email: readEnv('BOOTSTRAP_ADMIN_EMAIL'), password: readEnv('BOOTSTRAP_ADMIN_PASSWORD') }),
});
if (!loginResponse.ok) throw new Error(`Local login failed (HTTP ${loginResponse.status}); check bootstrap credentials in .env.`);
const sessionCookie = loginResponse.headers.getSetCookie().find((value) => value.startsWith('kadence_session='))?.split(';')[0];
if (!sessionCookie) throw new Error('The local API did not issue a session cookie.');
const cookie = `${csrfCookie}; ${sessionCookie}`;
const getHeaders = { cookie };
const meResponse = await request('/auth/me', { headers: getHeaders });
if (!meResponse.ok) throw new Error(`Could not read local workspace (HTTP ${meResponse.status}).`);
const me = await meResponse.json();
const workspaceId = me.workspaces?.[0]?.id;
if (!workspaceId) throw new Error('The bootstrap account has no active workspace.');

const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'));
const listResponse = await request(`/documents?workspaceId=${workspaceId}&limit=100`, { headers: getHeaders });
if (!listResponse.ok) throw new Error(`Could not check existing documents (HTTP ${listResponse.status}).`);
const listed = await listResponse.json();
const existingTitles = new Set((listed.items ?? []).map((item) => item.title));
const uploaded = [];

for (const item of manifest) {
  if (existingTitles.has(item.title)) {
    console.log(`Already present: ${item.title}`);
    continue;
  }
  const pdf = await readFile(join(directory, item.file));
  const form = new FormData();
  form.append('file', new Blob([pdf], { type: 'application/pdf' }), item.file);
  form.append('title', item.title);
  form.append('industry', item.industry);
  form.append('year', String(item.year));
  form.append('methodology', item.methodology);
  form.append('tags', JSON.stringify(item.tags));
  form.append('classification', 'PUBLIC');
  form.append('workspaceId', workspaceId);
  const response = await request('/documents/upload', {
    method: 'POST',
    headers: { ...getHeaders, 'x-csrf-token': csrf.csrfToken },
    body: form,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(`Upload failed for ${item.file} (HTTP ${response.status}, ${body.errorCode ?? 'REQUEST_FAILED'}).`);
  }
  const result = await response.json();
  uploaded.push({ ...item, documentId: result.documentId });
  console.log(`Queued: ${item.title}`);
}

const pending = new Map(uploaded.map((item) => [item.documentId, item]));
const failures = [];
const deadline = Date.now() + 10 * 60 * 1000;
while (pending.size && Date.now() < deadline) {
  for (const [documentId, item] of pending) {
    const response = await request(`/documents/${documentId}/status`, { headers: getHeaders });
    if (!response.ok) throw new Error(`Could not check processing for ${item.file} (HTTP ${response.status}).`);
    const status = await response.json();
    if (status.status === 'READY') {
      pending.delete(documentId);
      console.log(`READY: ${item.title}`);
    } else if (status.status === 'FAILED') {
      pending.delete(documentId);
      failures.push({ title: item.title, errorCode: status.errorCode ?? 'PROCESSING_FAILED' });
      console.log(`FAILED: ${item.title} (${status.errorCode ?? 'PROCESSING_FAILED'})`);
    }
  }
  if (pending.size) await new Promise((resolvePromise) => setTimeout(resolvePromise, 3000));
}

if (pending.size) {
  console.log(`Still processing: ${pending.size} document(s). Check Research Library status before testing.`);
  process.exitCode = 2;
}
if (failures.length) process.exitCode = 1;
console.log(`Corpus complete: ${manifest.length} requested, ${manifest.length - pending.size - failures.length} ready, ${failures.length} failed.`);
