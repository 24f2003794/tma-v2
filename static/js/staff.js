// Trek staff pages: Home, Trek Details

const STATUS_ACTION_LABELS = {
  Open: 'Open bookings',
  Closed: 'Close bookings',
  Ongoing: 'Start trek',
  Completed: 'Mark as completed',
};

const StaffHome = {
  template: `
    <div class="container py-4">
      <div v-if="error" class="alert alert-danger">{{ error }}</div>
      <div v-else-if="!data" class="text-muted">Loading…</div>
      <div v-else>
        <h1 class="h4 mb-3">Welcome, {{ data.staff_name }}</h1>

        <div class="row g-3 mb-4">
          <div class="col-6 col-md-3">
            <div class="card shadow-sm h-100"><div class="card-body">
              <div class="display-6">{{ data.total_treks }}</div>
              <div class="text-muted">Assigned treks</div>
            </div></div>
          </div>
          <div class="col-6 col-md-3">
            <div class="card shadow-sm h-100"><div class="card-body">
              <div class="display-6">{{ data.total_registered }}</div>
              <div class="text-muted">Registered trekkers</div>
            </div></div>
          </div>
        </div>

        <h2 class="h5">My treks</h2>
        <div class="card shadow-sm">
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0">
              <thead>
                <tr><th>Trek</th><th>Difficulty</th><th>Dates</th><th>Slots left</th><th>Registered</th><th>Status</th><th></th></tr>
              </thead>
              <tbody>
                <tr v-if="!data.treks.length">
                  <td colspan="7" class="text-center text-muted py-4">No treks have been assigned to you yet.</td>
                </tr>
                <tr v-for="t in data.treks" :key="t.trek_id">
                  <td>{{ t.name }}<div class="small text-muted">{{ t.location }}</div></td>
                  <td>{{ t.difficulty }}</td>
                  <td class="text-nowrap">{{ t.start_date }} to {{ t.end_date }}
                    <div class="small text-muted">{{ t.duration_days }} days</div></td>
                  <td>{{ t.available_slots }}</td>
                  <td>{{ t.registered_count }}</td>
                  <td><status-badge :status="t.status"></status-badge></td>
                  <td class="text-end">
                    <router-link class="btn btn-sm btn-primary" :to="'/staff/treks/' + t.trek_id">Manage</router-link>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`,
  setup() {
    const data = Vue.ref(null);
    const error = Vue.ref('');
    Vue.onMounted(async () => {
      try { data.value = await apiFetch('/staff/dashboard'); }
      catch (e) { error.value = e.message; }
    });
    return { data, error };
  },
};

const StaffTrekDetail = {
  template: `
    <div class="container py-4">
      <router-link to="/staff" class="small">&larr; Back to dashboard</router-link>

      <div v-if="error" class="alert alert-danger mt-3">{{ error }}</div>
      <div v-if="message" class="alert alert-success mt-3">{{ message }}</div>

      <div v-if="trek" class="mt-3">
        <h1 class="h4 mb-1">{{ trek.name }} <status-badge :status="trek.status"></status-badge></h1>
        <p class="text-muted mb-1">
          {{ trek.location }} &middot; {{ trek.difficulty }} &middot;
          {{ trek.start_date }} to {{ trek.end_date }} ({{ trek.duration_days }} days)
          <span v-if="trek.completed_on">&middot; Completed on {{ trek.completed_on }}</span>
        </p>
        <p v-if="trek.description">{{ trek.description }}</p>

        <div class="row g-3 my-2">
          <div class="col-md-6">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h2 class="h6">Available slots</h2>
              <form class="d-flex gap-2" @submit.prevent="saveSlots">
                <input type="number" min="0" class="form-control" v-model.number="slots"
                       required :disabled="trek.status === 'Completed'">
                <button class="btn btn-primary" :disabled="trek.status === 'Completed'">Update</button>
              </form>
            </div></div>
          </div>
          <div class="col-md-6">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h2 class="h6">Trek status</h2>
              <div v-if="trek.next_statuses.length" class="d-flex flex-wrap gap-2">
                <button v-for="s in trek.next_statuses" :key="s" class="btn btn-outline-secondary"
                        @click="changeStatus(s)">{{ labels[s] }}</button>
              </div>
              <p v-else-if="trek.status === 'Pending'" class="text-muted mb-0">Waiting for admin approval.</p>
              <p v-else class="text-muted mb-0">This trek is completed. No further changes.</p>
            </div></div>
          </div>
        </div>

        <h2 class="h5 mt-4">Participant records ({{ trek.registered_count }} registered)</h2>
        <div class="card shadow-sm">
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0">
              <thead>
                <tr><th>Trekker</th><th>Email</th><th>Booked on</th><th>Booking</th><th>Payment</th><th></th></tr>
              </thead>
              <tbody>
                <tr v-if="!trek.participants.length">
                  <td colspan="6" class="text-center text-muted py-4">No bookings yet.</td>
                </tr>
                <tr v-for="p in trek.participants" :key="p.booking_id">
                  <td>{{ p.username }}</td>
                  <td>{{ p.email }}</td>
                  <td>{{ p.booking_date }}</td>
                  <td><status-badge :status="p.status"></status-badge></td>
                  <td>{{ p.payment_status }}</td>
                  <td class="text-end">
                    <button v-if="canRemove && p.status === 'Booked'" class="btn btn-sm btn-outline-danger"
                            @click="removeParticipant(p)">Remove</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`,
  setup() {
    const route = VueRouter.useRoute();
    const trekId = route.params.id;

    const trek = Vue.ref(null);
    const slots = Vue.ref(0);
    const error = Vue.ref('');
    const message = Vue.ref('');

    const canRemove = Vue.computed(() => trek.value && !['Ongoing', 'Completed'].includes(trek.value.status));

    const load = async () => {
      try {
        trek.value = await apiFetch('/staff/treks/' + trekId);
        slots.value = trek.value.available_slots;
      } catch (e) { error.value = e.message; }
    };

    const run = async (path, options) => {
      error.value = '';
      message.value = '';
      try {
        const res = await apiFetch('/staff/treks/' + trekId + path, options);
        message.value = res.message;
      } catch (e) { error.value = e.message; }
      await load();
    };

    const saveSlots = () => run('/slots', { method: 'PUT', body: { available_slots: slots.value } });

    const changeStatus = (status) => {
      if (['Ongoing', 'Completed'].includes(status) && !confirm('Are you sure? This cannot be undone.')) return;
      run('/status', { method: 'PUT', body: { status } });
    };

    const removeParticipant = (p) => {
      if (!confirm('Remove ' + p.username + ' from this trek?')) return;
      run('/participants/' + p.booking_id + '/remove', { method: 'PUT' });
    };

    Vue.onMounted(load);
    return { trek, slots, error, message, canRemove, labels: STATUS_ACTION_LABELS,
             saveSlots, changeStatus, removeParticipant };
  },
};