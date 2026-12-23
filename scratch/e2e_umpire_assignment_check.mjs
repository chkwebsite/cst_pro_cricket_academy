const base = 'http://127.0.0.1:3010';
const checks = [];

async function request(path, options = {}) {
  const response = await fetch(base + path, options);
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text.slice(0, 160);
  }
  checks.push({
    path,
    status: response.status,
    success: data?.success,
    shape: Array.isArray(data?.data) ? 'array' : typeof data?.data,
    rows: Array.isArray(data?.data) ? data.data.length : undefined,
    preview: Array.isArray(data?.data) ? data.data.slice(0, 2) : data?.data,
  });
  return { response, data };
}

await request('/api/umpire-assignments');
const login = await request('/api/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ login: 'superadmin@gmail.com', password: 'Password@123' }),
});
const token = login.data?.token || login.data?.data?.token;
const headers = { authorization: `Bearer ${token}`, cookie: `auth_token=${token}` };
await request('/api/umpire-assignments?limit=200', { headers });
await request('/api/matches?limit=100', { headers });
await request('/next_panel/umpires', { headers });
await request('/next_panel/match-management', { headers });
console.log(JSON.stringify({ token: Boolean(token), checks }, null, 2));
