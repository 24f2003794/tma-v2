const { ref, computed, onMounted } = Vue;

const DIFFICULTIES = ['Easy', 'Moderate', 'Hard'];
const TREK_STATUSES = ['Pending', 'Approved', 'Open', 'Closed', 'Ongoing', 'Completed'];
const BOOKING_STATUSES = ['Booked', 'Cancelled', 'Completed'];

const StatusBadge = {
  props: ['status'],
  data() {
    return {
      colors: {
        Pending: 'bg-secondary', Approved: 'bg-info text-dark', Open: 'bg-success',
        Closed: 'bg-warning text-dark', Ongoing: 'bg-primary', Completed: 'bg-dark',
        Booked: 'bg-success', Cancelled: 'bg-danger',
        Paid: 'bg-success', Unpaid: 'bg-secondary', Refunded: 'bg-info text-dark',
      },
    };
  },
  template: `<span class="badge" :class="colors[status] || 'bg-secondary'">{{ status }}</span>`,
};

const AdminLayout = {
  data() {
    return {
      tabs: [
        { to: '/admin', label: 'Dashboard' },
        { to: '/admin/treks', label: 'Treks' },
        { to: '/admin/staff', label: 'Staff' },
        { to: '/admin/users', label: 'Users' },
        { to: '/admin/bookings', label: 'Bookings' },
        { to: '/admin/analytics', label: 'Analytics' },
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

const AdminHome = {
  template: `
    <div>
      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-else-if="!data" class="text-muted">Loading…</div>
      <div v-else>
        <div class="row g-3 mb-4">
          <div class="col-6 col-md-3" v-for="c in cards" :key="c.label">
            <div class="card shadow-sm h-100">
              <div class="card-body">
                <div class="display-6">{{ c.value }}</div>
                <div class="text-muted">{{ c.label }}</div>
              </div>
            </div>
          </div>
        </div>

        <h2 class="h5">Statistics</h2>
        <div class="row g-3">
          <div class="col-md-4">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h3 class="h6">Treks by status</h3>
              <table class="table table-sm mb-0">
                <tr v-for="(count, status) in data.treks_by_status" :key="status">
                  <td><status-badge :status="status"></status-badge></td>
                  <td class="text-end">{{ count }}</td>
                </tr>
              </table>
            </div></div>
          </div>
          <div class="col-md-4">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h3 class="h6">Bookings by status</h3>
              <table class="table table-sm mb-0">
                <tr v-for="(count, status) in data.bookings_by_status" :key="status">
                  <td><status-badge :status="status"></status-badge></td>
                  <td class="text-end">{{ count }}</td>
                </tr>
              </table>
            </div></div>
          </div>
          <div class="col-md-4">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h3 class="h6">Most popular treks</h3>
              <p v-if="!data.popular_treks.length" class="text-muted small mb-0">No bookings yet.</p>
              <table v-else class="table table-sm mb-0">
                <tr v-for="t in data.popular_treks" :key="t.name">
                  <td>{{ t.name }}</td>
                  <td class="text-end">{{ t.bookings }}</td>
                </tr>
              </table>
            </div></div>
          </div>
        </div>
      </div>
    </div>`,
  setup() {
    const data = ref(null);
    const error = ref('');
    const cards = computed(() => [
      { label: 'Treks', value: data.value.total_treks },
      { label: 'Trekkers', value: data.value.total_users },
      { label: 'Trek staff', value: data.value.total_staff },
      { label: 'Bookings', value: data.value.total_bookings },
    ]);
    onMounted(async () => {
      try { data.value = await apiFetch('/admin/dashboard'); }
      catch (e) { error.value = e.message; }
    });
    return { data, error, cards };
  },
};

const emptyTrek = () => ({
  name: '', location: '', description: '', difficulty: 'Easy',
  available_slots: 10, status: 'Pending', start_date: '', end_date: '',
});

const AdminTreks = {
  template: `
    <div>
      <div class="d-flex flex-wrap justify-content-between gap-2 mb-3">
        <form class="d-flex gap-2" @submit.prevent="load">
          <input class="form-control" v-model.trim="q" placeholder="Search by trek name or ID">
          <button class="btn btn-secondary">Search</button>
        </form>
        <button class="btn btn-primary" @click="openAdd">Add trek</button>
      </div>

      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-if="message" class="alert alert-success">{{ message }}</div>

      <div v-if="showForm" class="card shadow-sm mb-4">
        <div class="card-body">
          <h2 class="h5 mb-3">{{ editingId ? 'Edit trek' : 'Add trek' }}</h2>
          <form class="row g-3" novalidate @submit.prevent="save">
            <div class="col-md-6">
              <form-field id="trek-name" label="Trek name" v-model="form.name"
                          :error="errors.name" maxlength="80"></form-field>
            </div>
            <div class="col-md-6">
              <form-field id="trek-location" label="Location" v-model="form.location"
                          :error="errors.location" maxlength="120"></form-field>
            </div>
            <div class="col-md-4">
              <label class="form-label" for="trek-difficulty">Difficulty</label>
              <select id="trek-difficulty" class="form-select" v-model="form.difficulty">
                <option v-for="d in difficulties" :key="d">{{ d }}</option>
              </select>
            </div>
            <div class="col-md-4">
              <form-field id="trek-slots" label="Available slots" type="number" min="0"
                          v-model="form.available_slots" :error="errors.available_slots"></form-field>
            </div>
            <div class="col-md-4">
              <label class="form-label" for="trek-status">Status</label>
              <select id="trek-status" class="form-select" v-model="form.status">
                <option v-for="s in statuses" :key="s">{{ s }}</option>
              </select>
            </div>
            <div class="col-md-6">
              <form-field id="trek-start" label="Start date" type="date" v-model="form.start_date"
                          :error="errors.start_date"></form-field>
            </div>
            <div class="col-md-6">
              <form-field id="trek-end" label="End date" type="date" v-model="form.end_date"
                          :error="errors.end_date"></form-field>
            </div>
            <div class="col-12">
              <label class="form-label" for="trek-description">Description</label>
              <textarea id="trek-description" class="form-control" rows="2" v-model="form.description"></textarea>
            </div>
            <div class="col-12 d-flex gap-2">
              <button class="btn btn-primary">Save trek</button>
              <button type="button" class="btn btn-outline-secondary" @click="showForm = false">Cancel</button>
            </div>
          </form>
        </div>
      </div>

      <div class="card shadow-sm">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>ID</th><th>Trek</th><th>Difficulty</th><th>Dates</th>
                <th>Slots</th><th>Booked</th><th>Status</th><th>Staff</th><th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!treks.length">
                <td colspan="9" class="text-center text-muted py-4">No treks found.</td>
              </tr>
              <tr v-for="t in treks" :key="t.trek_id">
                <td>{{ t.trek_id }}</td>
                <td>{{ t.name }}<div class="small text-muted">{{ t.location }}</div></td>
                <td>{{ t.difficulty }}</td>
                <td class="text-nowrap">{{ t.start_date }} to {{ t.end_date }}
                  <div class="small text-muted">{{ t.duration_days }} days</div></td>
                <td>{{ t.available_slots }}</td>
                <td>{{ t.booking_count }}</td>
                <td><status-badge :status="t.status"></status-badge></td>
                <td>
                  <select class="form-select form-select-sm" @change="assign(t, $event.target.value)">
                    <option value="" :selected="!t.staff_id">Unassigned</option>
                    <option v-for="s in staffList" :key="s.staff_id" :value="s.staff_id"
                            :selected="t.staff_id === s.staff_id">{{ s.first_name }} {{ s.last_name }}</option>
                  </select>
                </td>
                <td class="text-nowrap text-end">
                  <button class="btn btn-sm btn-outline-secondary me-1" @click="openEdit(t)">Edit</button>
                  <button class="btn btn-sm btn-outline-danger" @click="remove(t)">Delete</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>`,
  setup() {
    const treks = ref([]);
    const staffList = ref([]);
    const q = ref('');
    const error = ref('');
    const message = ref('');
    const showForm = ref(false);
    const editingId = ref(null);
    const form = ref(emptyTrek());
    const errors = ref({});

    const load = async () => {
      try {
        treks.value = await apiFetch('/admin/treks?q=' + encodeURIComponent(q.value));
      } catch (e) { error.value = e.message; }
    };

    const loadStaff = async () => {
      try {
        const all = await apiFetch('/admin/staff');
        staffList.value = all.filter(s => s.is_active);
      } catch (e) { error.value = e.message; }
    };

    const openAdd = () => {
      editingId.value = null;
      form.value = emptyTrek();
      errors.value = {};
      showForm.value = true;
    };

    const openEdit = (t) => {
      editingId.value = t.trek_id;
      errors.value = {};
      form.value = {
        name: t.name, location: t.location, description: t.description || '',
        difficulty: t.difficulty, available_slots: t.available_slots, status: t.status,
        start_date: t.start_date, end_date: t.end_date,
      };
      showForm.value = true;
    };

    const save = async () => {
      error.value = '';
      message.value = '';
      errors.value = validateTrek(form.value);
      if (hasErrors(errors.value)) return;
      try {
        const url = editingId.value ? '/admin/treks/' + editingId.value : '/admin/treks';
        const res = await apiFetch(url, { method: editingId.value ? 'PUT' : 'POST', body: form.value });
        message.value = res.message;
        showForm.value = false;
        await load();
      } catch (e) { error.value = e.message; }
    };

    const remove = async (t) => {
      if (!confirm('Delete "' + t.name + '"?')) return;
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/admin/treks/' + t.trek_id, { method: 'DELETE' });
        message.value = res.message;
        await load();
      } catch (e) { error.value = e.message; }
    };

    const assign = async (t, value) => {
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/admin/treks/' + t.trek_id + '/assign', {
          method: 'PUT',
          body: { staff_id: value === '' ? null : Number(value) },
        });
        message.value = res.message;
      } catch (e) { error.value = e.message; }
      await load();
    };

    onMounted(() => { load(); loadStaff(); });
    return {
      treks, staffList, q, error, message, showForm, editingId, form, errors,
      difficulties: DIFFICULTIES, statuses: TREK_STATUSES,
      load, openAdd, openEdit, save, remove, assign,
    };
  },
};

const emptyStaff = () => ({
  username: '', email: '', password: '', first_name: '', last_name: '', contact_details: '',
});

const AdminStaff = {
  template: `
    <div>
      <div class="d-flex flex-wrap justify-content-between gap-2 mb-3">
        <form class="d-flex gap-2" @submit.prevent="load">
          <input class="form-control" v-model.trim="q" placeholder="Search by staff name or ID">
          <button class="btn btn-secondary">Search</button>
        </form>
        <button class="btn btn-primary" @click="openAdd">Add staff</button>
      </div>

      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-if="message" class="alert alert-success">{{ message }}</div>

      <div v-if="showForm" class="card shadow-sm mb-4">
        <div class="card-body">
          <h2 class="h5 mb-3">{{ editingId ? 'Edit staff details' : 'Add trek staff' }}</h2>
          <form class="row g-3" novalidate @submit.prevent="save">
            <template v-if="!editingId">
              <div class="col-md-4">
                <form-field id="staff-username" label="Username" v-model="form.username"
                            :error="errors.username" maxlength="80"></form-field>
              </div>
              <div class="col-md-4">
                <form-field id="staff-email" label="Email" type="email" v-model="form.email"
                            :error="errors.email"></form-field>
              </div>
              <div class="col-md-4">
                <form-field id="staff-password" label="Password" type="password" v-model="form.password"
                            :error="errors.password" autocomplete="new-password"></form-field>
              </div>
            </template>
            <div class="col-md-4">
              <form-field id="staff-first" label="First name" v-model="form.first_name"
                          :error="errors.first_name" maxlength="80"></form-field>
            </div>
            <div class="col-md-4">
              <form-field id="staff-last" label="Last name" v-model="form.last_name"
                          :error="errors.last_name" maxlength="80"></form-field>
            </div>
            <div class="col-md-4">
              <form-field id="staff-contact" label="Contact details" v-model="form.contact_details"
                          :error="errors.contact_details" maxlength="120"></form-field>
            </div>
            <div class="col-12 d-flex gap-2">
              <button class="btn btn-primary">Save staff</button>
              <button type="button" class="btn btn-outline-secondary" @click="showForm = false">Cancel</button>
            </div>
          </form>
        </div>
      </div>

      <div class="card shadow-sm">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead>
              <tr><th>ID</th><th>Name</th><th>Login</th><th>Contact</th><th>Assigned treks</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-if="!staff.length">
                <td colspan="7" class="text-center text-muted py-4">No staff found.</td>
              </tr>
              <tr v-for="s in staff" :key="s.staff_id">
                <td>{{ s.staff_id }}</td>
                <td>{{ s.first_name }} {{ s.last_name }}</td>
                <td>{{ s.username }}<div class="small text-muted">{{ s.email }}</div></td>
                <td>{{ s.contact_details || '-' }}</td>
                <td>{{ s.assigned_treks.length ? s.assigned_treks.join(', ') : '-' }}</td>
                <td>
                  <span class="badge" :class="s.is_active ? 'bg-success' : 'bg-danger'">
                    {{ s.is_active ? 'Active' : 'Blacklisted' }}</span>
                </td>
                <td class="text-nowrap text-end">
                  <button class="btn btn-sm btn-outline-secondary me-1" @click="openEdit(s)">Edit</button>
                  <button class="btn btn-sm" :class="s.is_active ? 'btn-outline-danger' : 'btn-outline-success'"
                          @click="toggle(s)">{{ s.is_active ? 'Blacklist' : 'Activate' }}</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>`,
  setup() {
    const staff = ref([]);
    const q = ref('');
    const error = ref('');
    const message = ref('');
    const showForm = ref(false);
    const editingId = ref(null);
    const form = ref(emptyStaff());
    const errors = ref({});

    const load = async () => {
      try {
        staff.value = await apiFetch('/admin/staff?q=' + encodeURIComponent(q.value));
      } catch (e) { error.value = e.message; }
    };

    const openAdd = () => {
      editingId.value = null;
      form.value = emptyStaff();
      errors.value = {};
      showForm.value = true;
    };

    const openEdit = (s) => {
      editingId.value = s.staff_id;
      errors.value = {};
      form.value = { first_name: s.first_name, last_name: s.last_name, contact_details: s.contact_details || '' };
      showForm.value = true;
    };

    const save = async () => {
      error.value = '';
      message.value = '';
      errors.value = validateStaff(form.value, !editingId.value);
      if (hasErrors(errors.value)) return;
      try {
        const url = editingId.value ? '/admin/staff/' + editingId.value : '/admin/staff';
        const res = await apiFetch(url, { method: editingId.value ? 'PUT' : 'POST', body: form.value });
        message.value = res.message;
        showForm.value = false;
        await load();
      } catch (e) { error.value = e.message; }
    };

    const toggle = async (s) => {
      const action = s.is_active ? 'blacklist' : 'activate';
      if (!confirm('Do you want to ' + action + ' ' + s.username + '?')) return;
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/admin/users/' + s.user_id + '/toggle', { method: 'PUT' });
        message.value = res.message;
        await load();
      } catch (e) { error.value = e.message; }
    };

    onMounted(load);
    return { staff, q, error, message, showForm, editingId, form, errors, load, openAdd, openEdit, save, toggle };
  },
};

const AdminUsers = {
  template: `
    <div>
      <form class="d-flex gap-2 mb-3" @submit.prevent="load">
        <input class="form-control" v-model.trim="q" placeholder="Search by username or ID" style="max-width: 360px">
        <button class="btn btn-secondary">Search</button>
      </form>

      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-if="message" class="alert alert-success">{{ message }}</div>

      <div class="card shadow-sm">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead>
              <tr><th>ID</th><th>Username</th><th>Email</th><th>Joined</th><th>Bookings</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              <tr v-if="!users.length">
                <td colspan="7" class="text-center text-muted py-4">No users found.</td>
              </tr>
              <tr v-for="u in users" :key="u.user_id">
                <td>{{ u.user_id }}</td>
                <td>{{ u.username }}</td>
                <td>{{ u.email }}</td>
                <td>{{ u.joined }}</td>
                <td>{{ u.booking_count }}</td>
                <td>
                  <span class="badge" :class="u.is_active ? 'bg-success' : 'bg-danger'">
                    {{ u.is_active ? 'Active' : 'Blacklisted' }}</span>
                </td>
                <td class="text-end">
                  <button class="btn btn-sm" :class="u.is_active ? 'btn-outline-danger' : 'btn-outline-success'"
                          @click="toggle(u)">{{ u.is_active ? 'Blacklist' : 'Activate' }}</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>`,
  setup() {
    const users = ref([]);
    const q = ref('');
    const error = ref('');
    const message = ref('');

    const load = async () => {
      try {
        users.value = await apiFetch('/admin/users?q=' + encodeURIComponent(q.value));
      } catch (e) { error.value = e.message; }
    };

    const toggle = async (u) => {
      const action = u.is_active ? 'blacklist' : 'activate';
      if (!confirm('Do you want to ' + action + ' ' + u.username + '?')) return;
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/admin/users/' + u.user_id + '/toggle', { method: 'PUT' });
        message.value = res.message;
        await load();
      } catch (e) { error.value = e.message; }
    };

    onMounted(load);
    return { users, q, error, message, load, toggle };
  },
};

const AdminBookings = {
  template: `
    <div>
      <form class="d-flex flex-wrap gap-2 mb-3" @submit.prevent="load">
        <input class="form-control" style="max-width: 320px" v-model.trim="q"
               placeholder="Search by trekker, trek or booking ID">
        <select class="form-select" style="max-width: 200px" v-model="status" @change="load">
          <option value="">All bookings</option>
          <option v-for="s in statuses" :key="s" :value="s">{{ s }}</option>
        </select>
        <button class="btn btn-secondary">Search</button>
      </form>

      <div v-if="error" class="alert alert-danger">{{ error }}</div>

      <div class="card shadow-sm">
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>ID</th><th>Trekker</th><th>Trek</th><th>Booked on</th><th>Booking</th>
                <th>Payment</th><th>Trek status</th><th>Completed on</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!bookings.length">
                <td colspan="8" class="text-center text-muted py-4">No bookings found.</td>
              </tr>
              <tr v-for="b in bookings" :key="b.booking_id">
                <td>{{ b.booking_id }}</td>
                <td>{{ b.username }}</td>
                <td>{{ b.trek_name }}<div class="small text-muted">{{ b.location }}</div></td>
                <td>{{ b.booking_date }}</td>
                <td><status-badge :status="b.status"></status-badge></td>
                <td><status-badge :status="b.payment_status"></status-badge></td>
                <td><status-badge :status="b.trek_status"></status-badge></td>
                <td>{{ b.completed_on || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>`,
  setup() {
    const bookings = ref([]);
    const q = ref('');
    const status = ref('');
    const error = ref('');

    const load = async () => {
      try {
        bookings.value = await apiFetch('/admin/bookings?q=' + encodeURIComponent(q.value)
                                        + '&status=' + encodeURIComponent(status.value));
      } catch (e) { error.value = e.message; }
    };

    onMounted(load);
    return { bookings, q, status, error, statuses: BOOKING_STATUSES, load };
  },
};