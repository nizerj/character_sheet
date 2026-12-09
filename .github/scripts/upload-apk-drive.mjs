import fs from 'node:fs';
import crypto from 'node:crypto';

const FILE_ID = process.env.GDRIVE_FILE_ID || '19_NGNuRRvsfSsgyPFPq3ngQCSv7KjAGR';
const APK_PATH = process.env.APK_PATH || 'android/app/build/outputs/apk/debug/app-debug.apk';

async function getAccessTokenFromOAuth() {
  const { GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, GDRIVE_REFRESH_TOKEN } = process.env;
  if (!GDRIVE_CLIENT_ID || !GDRIVE_CLIENT_SECRET || !GDRIVE_REFRESH_TOKEN) return null;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: GDRIVE_CLIENT_ID,
      client_secret: GDRIVE_CLIENT_SECRET,
      refresh_token: GDRIVE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`OAuth token error: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function getAccessTokenFromServiceAccount() {
  const raw = process.env.GDRIVE_SERVICE_ACCOUNT_JSON;
  if (!raw) return null;
  const sa = JSON.parse(raw);
  const now = Math.floor(Date.now() / 1000);
  const b64 = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const unsigned = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive',
    aud: 'https://oauth2.googleapis.com/token',
    exp: now + 3600,
    iat: now,
  })}`;
  const sig = crypto.createSign('RSA-SHA256').update(unsigned).sign(sa.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${sig}`,
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`Service account token error: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function main() {
  const token = (await getAccessTokenFromOAuth()) || (await getAccessTokenFromServiceAccount());
  if (!token) {
    console.log('Google Drive secrets not configured; skipping automatic Drive upload.');
    return;
  }

  const apkBuffer = fs.readFileSync(APK_PATH);
  const res = await fetch(`https://www.googleapis.com/upload/drive/v3/files/${FILE_ID}?uploadType=media`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Length': String(apkBuffer.length),
    },
    body: apkBuffer,
  });
  const out = await res.json();
  if (!res.ok) {
    throw new Error(`Drive upload failed (${res.status}): ${JSON.stringify(out)}`);
  }
  console.log(`Updated Google Drive file ${out.name} (${out.id}) — ${(apkBuffer.length / (1024 * 1024)).toFixed(2)} MB`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
