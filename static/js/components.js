const AppNavbar = {
  template: `
    <nav class="navbar navbar-expand navbar-dark navbar-tma">
      <div class="container">
        <router-link class="navbar-brand fw-semibold" to="/">Trekking Management</router-link>
        <div class="ms-auto d-flex align-items-center gap-2">
          <template v-if="auth.user">
            <span class="text-light small d-none d-sm-inline">{{ auth.user.username }}</span>
            <span class="badge role-badge">{{ auth.user.role }}</span>
            <button class="btn btn-outline-light btn-sm" @click="logout">Log out</button>
          </template>
          <template v-else>
            <router-link class="btn btn-outline-light btn-sm" to="/login">Log in</router-link>
            <router-link class="btn btn-light btn-sm" to="/register">Register</router-link>
          </template>
        </div>
      </div>
    </nav>`,
  setup() {
    const router = VueRouter.useRouter();
    const logout = () => { auth.clear(); router.push('/login'); };
    return { auth, logout };
  },
};

const LoginPage = {
  template: `
    <div class="container py-5">
      <div class="card shadow-sm auth-card mx-auto">
        <div class="card-body p-4">
          <h1 class="h4 mb-1">Log in</h1>
          <p class="text-muted small">Trekkers, trek staff and admins all log in here.</p>
          <div v-if="error" class="alert alert-danger py-2">{{ error }}</div>
          <form @submit.prevent="submit">
            <div class="mb-3">
              <label class="form-label" for="email">Email</label>
              <input id="email" type="email" class="form-control" v-model.trim="email" required autocomplete="username">
            </div>
            <div class="mb-3">
              <label class="form-label" for="password">Password</label>
              <input id="password" type="password" class="form-control" v-model="password" required autocomplete="current-password">
            </div>
            <button class="btn btn-primary w-100" :disabled="loading">
              {{ loading ? 'Logging in…' : 'Log in' }}
            </button>
          </form>
          <p class="small text-center mt-3 mb-0">
            New trekker? <router-link to="/register">Create an account</router-link>
          </p>
        </div>
      </div>
    </div>`,
  setup() {
    const router = VueRouter.useRouter();
    const email = Vue.ref('');
    const password = Vue.ref('');
    const error = Vue.ref('');
    const loading = Vue.ref(false);

    const submit = async () => {
      error.value = '';
      loading.value = true;
      try {
        const data = await apiFetch('/login', { method: 'POST', body: { email: email.value, password: password.value } });
        auth.setSession(data.access_token, data.user);
        router.push(ROLE_HOME[data.user.role]);
      } catch (e) {
        error.value = e.message;
      } finally {
        loading.value = false;
      }
    };
    return { email, password, error, loading, submit };
  },
};

const RegisterPage = {
  template: `
    <div class="container py-5">
      <div class="card shadow-sm auth-card mx-auto">
        <div class="card-body p-4">
          <h1 class="h4 mb-1">Create a trekker account</h1>
          <p class="text-muted small">Already registered? <router-link to="/login">Log in</router-link></p>
          <div v-if="error" class="alert alert-danger py-2">{{ error }}</div>
          <div v-if="success" class="alert alert-success py-2">{{ success }}</div>
          <form @submit.prevent="submit">
            <div class="mb-3">
              <label class="form-label" for="username">Username</label>
              <input id="username" class="form-control" v-model.trim="username" required minlength="3" maxlength="80">
            </div>
            <div class="mb-3">
              <label class="form-label" for="email">Email</label>
              <input id="email" type="email" class="form-control" v-model.trim="email" required>
            </div>
            <div class="mb-3">
              <label class="form-label" for="password">Password</label>
              <input id="password" type="password" class="form-control" v-model="password" required minlength="6">
              <div class="form-text">At least 6 characters.</div>
            </div>
            <div class="mb-3">
              <label class="form-label" for="confirm">Confirm password</label>
              <input id="confirm" type="password" class="form-control" v-model="confirm" required>
            </div>
            <button class="btn btn-primary w-100" :disabled="loading">
              {{ loading ? 'Creating account…' : 'Register' }}
            </button>
          </form>
        </div>
      </div>
    </div>`,
  setup() {
    const router = VueRouter.useRouter();
    const username = Vue.ref('');
    const email = Vue.ref('');
    const password = Vue.ref('');
    const confirm = Vue.ref('');
    const error = Vue.ref('');
    const success = Vue.ref('');
    const loading = Vue.ref(false);

    const submit = async () => {
      error.value = '';
      success.value = '';
      if (password.value !== confirm.value) {
        error.value = 'Passwords do not match';
        return;
      }
      loading.value = true;
      try {
        await apiFetch('/register', {
          method: 'POST',
          body: { username: username.value, email: email.value, password: password.value },
        });
        success.value = 'Registration successful. Redirecting to login…';
        setTimeout(() => router.push('/login'), 1200);
      } catch (e) {
        error.value = e.message;
      } finally {
        loading.value = false;
      }
    };
    return { username, email, password, confirm, error, success, loading, submit };
  },
};

function makeDashboard(title, endpoint) {
  return {
    template: `
      <div class="container py-4">
        <h1 class="h3 mb-3">{{ title }}</h1>
        <div v-if="error" class="alert alert-danger">{{ error }}</div>
        <div v-else-if="message" class="card shadow-sm">
          <div class="card-body">
            <p class="mb-1 fw-semibold">{{ message }}</p>
            <p class="text-muted small mb-0">Dashboard features are built in the next milestones.</p>
          </div>
        </div>
        <div v-else class="text-muted">Loading…</div>
      </div>`,
    setup() {
      const message = Vue.ref('');
      const error = Vue.ref('');
      Vue.onMounted(async () => {
        try { message.value = (await apiFetch(endpoint)).message; }
        catch (e) { error.value = e.message; }
      });
      return { title, message, error };
    },
  };
}

const AdminDashboard = makeDashboard('Admin dashboard', '/admin/dashboard');
const StaffDashboard = makeDashboard('Trek staff dashboard', '/staff/dashboard');
const TrekkerDashboard = makeDashboard('Trekker dashboard', '/trekker/dashboard');

const NotFound = {
  template: `<div class="container py-5 text-center"><h1 class="h4">Page not found</h1>
             <router-link to="/">Go to home</router-link></div>`,
};