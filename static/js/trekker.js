// TrekkerLayout -> Home, Bookings, Profile

const DIFFICULTY_COLORS = { Easy: 'text-bg-success', Moderate: 'text-bg-warning', Hard: 'text-bg-danger' };

const TrekkerLayout = {
  data() {
    return {
      tabs: [
        { to: '/trekker', label: 'Dashboard' },
        { to: '/trekker/bookings', label: 'My bookings' },
        { to: '/trekker/profile', label: 'Profile' },
      ],
    };
  },
  template: `
    <div class="container py-4">
      <ul class="nav nav-pills mb-4">
        <li class="nav-item" v-for="t in tabs" :key="t.to">
          <router-link class="nav-link" :class="{ active: $route.path === t.to }" :to="t.to">{{ t.label }}</router-link>
        </li>
      </ul>
      <router-view></router-view>
    </div>`,
};

const TrekkerHome = {
  template: `
    <div>
      <div v-if="stats" class="row g-3 mb-4">
        <div class="col-6 col-md-4">
          <div class="card shadow-sm h-100"><div class="card-body">
            <div class="display-6">{{ stats.open_treks }}</div>
            <div class="text-muted">Treks open for booking</div>
          </div></div>
        </div>
        <div class="col-6 col-md-4">
          <div class="card shadow-sm h-100"><div class="card-body">
            <div class="display-6">{{ stats.booked_treks }}</div>
            <div class="text-muted">Your booked treks</div>
          </div></div>
        </div>
        <div class="col-6 col-md-4">
          <div class="card shadow-sm h-100"><div class="card-body">
            <div class="display-6">{{ stats.completed_treks }}</div>
            <div class="text-muted">Treks completed</div>
          </div></div>
        </div>
      </div>

      <h2 class="h5">Find a trek</h2>
      <form class="row g-2 mb-3" @submit.prevent="loadTreks">
        <div class="col-md-3">
          <input class="form-control" v-model.trim="filters.q" placeholder="Trek name">
        </div>
        <div class="col-md-3">
          <input class="form-control" v-model.trim="filters.location" placeholder="Location">
        </div>
        <div class="col-md-2">
          <select class="form-select" v-model="filters.difficulty">
            <option value="">Any difficulty</option>
            <option>Easy</option>
            <option>Moderate</option>
            <option>Hard</option>
          </select>
        </div>
        <div class="col-md-2">
          <select class="form-select" v-model="filters.duration">
            <option value="">Any duration</option>
            <option value="short">1 to 3 days</option>
            <option value="medium">4 to 7 days</option>
            <option value="long">8+ days</option>
          </select>
        </div>
        <div class="col-md-2 d-flex gap-2">
          <button class="btn btn-secondary flex-fill">Search</button>
          <button type="button" class="btn btn-outline-secondary" @click="reset">Reset</button>
        </div>
      </form>

      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-if="message" class="alert alert-success">{{ message }}</div>
      <p v-if="!treks.length" class="text-muted">No treks match your search.</p>

      <div class="row g-3">
        <div class="col-md-6 col-lg-4" v-for="t in treks" :key="t.trek_id">
          <div class="card shadow-sm h-100">
            <div class="card-body d-flex flex-column">
              <div class="d-flex justify-content-between align-items-start gap-2">
                <h3 class="h6 mb-1">{{ t.name }}</h3>
                <status-badge :status="t.status"></status-badge>
              </div>
              <div class="text-muted small mb-2">{{ t.location }}</div>
              <div class="mb-2">
                <span class="badge me-1" :class="colors[t.difficulty]">{{ t.difficulty }}</span>
                <span class="badge text-bg-light border">{{ t.duration_days }} days</span>
              </div>
              <p class="small flex-grow-1">{{ t.description || 'No description yet.' }}</p>
              <div class="small text-muted mb-3">
                {{ t.start_date }} to {{ t.end_date }} &middot; {{ t.available_slots }} slots left
              </div>
              <button v-if="t.booked" class="btn btn-outline-success" disabled>Already booked</button>
              <button v-else-if="t.status !== 'Open'" class="btn btn-outline-secondary" disabled>Not open yet</button>
              <button v-else-if="t.available_slots <= 0" class="btn btn-outline-secondary" disabled>Full</button>
              <button v-else class="btn btn-primary" @click="book(t)">Book now</button>
            </div>
          </div>
        </div>
      </div>
    </div>`,
  setup() {
    const treks = Vue.ref([]);
    const stats = Vue.ref(null);
    const error = Vue.ref('');
    const message = Vue.ref('');
    const filters = Vue.reactive({ q: '', location: '', difficulty: '', duration: '' });

    const loadTreks = async () => {
      const params = new URLSearchParams({
        q: filters.q, location: filters.location,
        difficulty: filters.difficulty, duration: filters.duration,
      });
      try { treks.value = await apiFetch('/trekker/treks?' + params.toString()); }
      catch (e) { error.value = e.message; }
    };

    const loadStats = async () => {
      try { stats.value = await apiFetch('/trekker/dashboard'); }
      catch (e) { error.value = e.message; }
    };

    const reset = () => {
      filters.q = ''; filters.location = ''; filters.difficulty = ''; filters.duration = '';
      loadTreks();
    };

    const book = async (t) => {
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/trekker/treks/' + t.trek_id + '/book', { method: 'POST' });
        message.value = res.message;
      } catch (e) { error.value = e.message; }
      await loadTreks();
      await loadStats();
    };

    Vue.onMounted(() => { loadTreks(); loadStats(); });
    return { treks, stats, error, message, filters, colors: DIFFICULTY_COLORS, loadTreks, reset, book };
  },
};

const TrekkerBookings = {
  template: `
    <div>
      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-if="message" class="alert alert-success">{{ message }}</div>

      <div class="d-flex justify-content-end gap-2 mb-3">
        <button v-if="exportReady" class="btn btn-success" @click="downloadExport">Download CSV</button>
        <button class="btn btn-outline-secondary" :disabled="exporting" @click="startExport">
          {{ exporting ? 'Preparing export…' : 'Export CSV' }}
        </button>
      </div>

      <h2 class="h5">Booked treks</h2>
      <div class="card shadow-sm mb-4">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Trek</th><th>Dates</th><th>Booked on</th><th>Booking</th><th>Trek status</th><th>Payment</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-if="!current.length">
                <td colspan="7" class="text-center text-muted py-4">You have no booked treks.</td>
              </tr>
              <tr v-for="b in current" :key="b.booking_id">
                <td>{{ b.trek_name }}<div class="small text-muted">{{ b.location }}</div></td>
                <td class="text-nowrap">{{ b.start_date }} to {{ b.end_date }}</td>
                <td>{{ b.booking_date }}</td>
                <td><status-badge :status="b.status"></status-badge></td>
                <td><status-badge :status="b.trek_status"></status-badge></td>
                <td>{{ b.payment_status }}</td>
                <td class="text-end">
                  <button v-if="b.can_cancel" class="btn btn-sm btn-outline-danger" @click="cancel(b)">Cancel</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <h2 class="h5">Trekking history</h2>
      <div class="card shadow-sm">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead>
              <tr><th>Trek</th><th>Dates</th><th>Booked on</th><th>Booking</th><th>Completed on</th><th>Payment</th></tr>
            </thead>
            <tbody>
              <tr v-if="!history.length">
                <td colspan="6" class="text-center text-muted py-4">No completed or cancelled treks yet.</td>
              </tr>
              <tr v-for="b in history" :key="b.booking_id">
                <td>{{ b.trek_name }}<div class="small text-muted">{{ b.location }}</div></td>
                <td class="text-nowrap">{{ b.start_date }} to {{ b.end_date }}</td>
                <td>{{ b.booking_date }}</td>
                <td><status-badge :status="b.status"></status-badge></td>
                <td>{{ (b.status === 'Completed' && b.completed_on) || '-' }}</td>
                <td>{{ b.payment_status }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>`,
  setup() {
    const bookings = Vue.ref([]);
    const error = Vue.ref('');
    const message = Vue.ref('');
    const current = Vue.computed(() => bookings.value.filter(b => b.status === 'Booked'));
    const history = Vue.computed(() => bookings.value.filter(b => b.status !== 'Booked'));

    const load = async () => {
      try { bookings.value = await apiFetch('/trekker/bookings'); }
      catch (e) { error.value = e.message; }
    };

    const cancel = async (b) => {
      if (!confirm('Cancel your booking for ' + b.trek_name + '?')) return;
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/trekker/bookings/' + b.booking_id + '/cancel', { method: 'PUT' });
        message.value = res.message;
      } catch (e) { error.value = e.message; }
      await load();
    };

    const exporting = Vue.ref(false);
    const exportReady = Vue.ref(false);
    const exportTaskId = Vue.ref('');
    let leftPage = false;

    const checkExport = async () => {
      try {
        const res = await apiFetch('/trekker/export/' + exportTaskId.value);
        if (res.status === 'pending') {
          if (!leftPage) setTimeout(checkExport, 2000);
          return;
        }
        exporting.value = false;
        if (res.status === 'done') {
          exportReady.value = true;
          message.value = 'Your export is ready to download.';
        } else {
          error.value = 'The export failed. Please try again.';
        }
      } catch (e) {
        exporting.value = false;
        error.value = e.message;
      }
    };

    const startExport = async () => {
      error.value = '';
      message.value = '';
      exportReady.value = false;
      try {
        const res = await apiFetch('/trekker/export', { method: 'POST' });
        exportTaskId.value = res.task_id;
        exporting.value = true;
        message.value = res.message;
        checkExport();
      } catch (e) { error.value = e.message; }
    };

    const downloadExport = async () => {
      try {
        const res = await fetch('/api/trekker/export/' + exportTaskId.value + '/download', {
          headers: { Authorization: 'Bearer ' + auth.token },
        });
        if (!res.ok) throw new Error('Download failed');
        const url = URL.createObjectURL(await res.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = 'trekking_history.csv';
        link.click();
        URL.revokeObjectURL(url);
      } catch (e) { error.value = e.message; }
    };

    Vue.onMounted(load);
    Vue.onUnmounted(() => { leftPage = true; });
    return { error, message, current, history, cancel, exporting, exportReady,
             startExport, downloadExport };
  },
};

const TrekkerProfile = {
  template: `
    <div class="card shadow-sm auth-card">
      <div class="card-body p-4">
        <h2 class="h5 mb-3">My profile</h2>
        <div v-if="error" class="alert alert-danger py-2">{{ error }}</div>
        <div v-if="message" class="alert alert-success py-2">{{ message }}</div>
        <form @submit.prevent="save">
          <div class="mb-3">
            <label class="form-label" for="p-username">Username</label>
            <input id="p-username" class="form-control" v-model.trim="form.username" required minlength="3" maxlength="80">
          </div>
          <div class="mb-3">
            <label class="form-label" for="p-email">Email</label>
            <input id="p-email" type="email" class="form-control" v-model.trim="form.email" required>
          </div>
          <hr>
          <p class="small text-muted">Leave these blank to keep your current password.</p>
          <div class="mb-3">
            <label class="form-label" for="p-current">Current password</label>
            <input id="p-current" type="password" class="form-control" v-model="form.current_password" autocomplete="current-password">
          </div>
          <div class="mb-3">
            <label class="form-label" for="p-new">New password</label>
            <input id="p-new" type="password" class="form-control" v-model="form.new_password" minlength="6" autocomplete="new-password">
          </div>
          <button class="btn btn-primary">Save changes</button>
        </form>
      </div>
    </div>`,
  setup() {
    const form = Vue.reactive({ username: '', email: '', current_password: '', new_password: '' });
    const error = Vue.ref('');
    const message = Vue.ref('');

    Vue.onMounted(async () => {
      try {
        const me = await apiFetch('/me');
        form.username = me.username;
        form.email = me.email;
      } catch (e) { error.value = e.message; }
    });

    const save = async () => {
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/trekker/profile', { method: 'PUT', body: form });
        auth.setSession(auth.token, res.user);
        form.current_password = '';
        form.new_password = '';
        message.value = res.message;
      } catch (e) { error.value = e.message; }
    };
    return { form, error, message, save };
  },
};