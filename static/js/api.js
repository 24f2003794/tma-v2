const ROLE_HOME = {
  'Admin': '/admin',
  'Trek Staff': '/staff',
  'Trekker': '/trekker',
};

const auth = Vue.reactive({
  token: localStorage.getItem('tma_token'),
  user: JSON.parse(localStorage.getItem('tma_user') || 'null'),

  setSession(token, user) {
    this.token = token;
    this.user = user;
    localStorage.setItem('tma_token', token);
    localStorage.setItem('tma_user', JSON.stringify(user));
  },
  clear() {
    this.token = null;
    this.user = null;
    localStorage.removeItem('tma_token');
    localStorage.removeItem('tma_user');
  },
});

async function apiFetch(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth.token) headers['Authorization'] = 'Bearer ' + auth.token;

  const res = await fetch('/api' + path, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = {};
  try { data = await res.json(); } catch (e) { /* empty body */ }

  // Expired/invalid token on a protected call -> force re-login
  if (res.status === 401 && auth.token && path !== '/login') {
    auth.clear();
    window.location.hash = '#/login';
  }
  if (!res.ok) throw new Error(data.message || 'Something went wrong');
  return data;
}