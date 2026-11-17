const AppNavbar = {
  template: `
    <nav class="navbar navbar-expand navbar-dark navbar-tma sticky-top">
      <div class="container">
        <router-link class="navbar-brand fw-semibold" to="/">
          <span class="d-none d-sm-inline">Trekking Management</span>
          <span class="d-sm-none">TMA</span>
        </router-link>
        <div class="ms-auto d-flex align-items-center gap-2">
          <button v-if="installPrompt" class="btn btn-warning btn-sm" @click="installApp">Install app</button>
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
    return { auth, logout, installPrompt, installApp };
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
          <form novalidate @submit.prevent="submit">
            <div class="mb-3">
              <form-field id="login-email" label="Email" type="email" v-model="form.email"
                          :error="errors.email" autocomplete="username"></form-field>
            </div>
            <div class="mb-3">
              <form-field id="login-password" label="Password" type="password" v-model="form.password"
                          :error="errors.password" autocomplete="current-password"></form-field>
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
    const form = Vue.reactive({ email: '', password: '' });
    const errors = Vue.ref({});
    const error = Vue.ref('');
    const loading = Vue.ref(false);

    const submit = async () => {
      error.value = '';
      errors.value = validateLogin(form);
      if (hasErrors(errors.value)) return;

      loading.value = true;
      try {
        const data = await apiFetch('/login', {
          method: 'POST',
          body: { email: form.email.trim(), password: form.password },
        });
        auth.setSession(data.access_token, data.user);
        router.push(ROLE_HOME[data.user.role]);
      } catch (e) {
        error.value = e.message;
      } finally {
        loading.value = false;
      }
    };
    return { form, errors, error, loading, submit };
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
          <form novalidate @submit.prevent="submit">
            <div class="mb-3">
              <form-field id="reg-username" label="Username" v-model="form.username"
                          :error="errors.username" maxlength="80"></form-field>
            </div>
            <div class="mb-3">
              <form-field id="reg-email" label="Email" type="email" v-model="form.email"
                          :error="errors.email"></form-field>
            </div>
            <div class="mb-3">
              <form-field id="reg-password" label="Password" type="password" v-model="form.password"
                          :error="errors.password" hint="At least 6 characters."
                          autocomplete="new-password"></form-field>
            </div>
            <div class="mb-3">
              <form-field id="reg-confirm" label="Confirm password" type="password" v-model="form.confirm"
                          :error="errors.confirm" autocomplete="new-password"></form-field>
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
    const form = Vue.reactive({ username: '', email: '', password: '', confirm: '' });
    const errors = Vue.ref({});
    const error = Vue.ref('');
    const success = Vue.ref('');
    const loading = Vue.ref(false);

    const submit = async () => {
      error.value = '';
      success.value = '';
      errors.value = validateRegister(form);
      if (hasErrors(errors.value)) return;

      loading.value = true;
      try {
        await apiFetch('/register', {
          method: 'POST',
          body: { username: form.username.trim(), email: form.email.trim(), password: form.password },
        });
        success.value = 'Registration successful. Redirecting to login…';
        setTimeout(() => router.push('/login'), 1200);
      } catch (e) {
        error.value = e.message;
      } finally {
        loading.value = false;
      }
    };
    return { form, errors, error, success, loading, submit };
  },
};

const NotFound = {
  template: `<div class="container py-5 text-center"><h1 class="h4">Page not found</h1>
             <router-link to="/">Go to home</router-link></div>`,
};