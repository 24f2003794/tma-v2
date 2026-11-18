const STATUS_CHART_COLORS = ['#2f5d50', '#c8553d', '#7b8fa1'];
const DIFFICULTY_CHART_COLORS = ['#6a9f8c', '#e0a458', '#c8553d'];

const cloneData = (value) => JSON.parse(JSON.stringify(value));

const ChartBox = {
  props: { type: String, labels: Array, datasets: Array, legend: Boolean, horizontal: Boolean },
  template: `<div class="chart-box"><canvas ref="canvas"></canvas></div>`,
  setup(props) {
    const canvas = Vue.ref(null);
    let chart = null;

    const draw = () => {
      if (chart) chart.destroy();
      const options = {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: props.legend } },
      };
      if (props.type === 'bar' || props.type === 'line') {
        const valueAxis = { beginAtZero: true, ticks: { precision: 0 } };
        options.scales = props.horizontal ? { x: valueAxis } : { y: valueAxis };
        if (props.horizontal) options.indexAxis = 'y';
      }
      chart = new Chart(canvas.value, {
        type: props.type,
        data: { labels: cloneData(props.labels), datasets: cloneData(props.datasets) },
        options,
      });
    };

    Vue.onMounted(draw);
    Vue.watch(() => [props.labels, props.datasets], draw, { deep: true });
    Vue.onBeforeUnmount(() => { if (chart) chart.destroy(); });
    return { canvas };
  },
};

const AdminAnalytics = {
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

        <div class="row g-3">
          <div class="col-lg-6">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h2 class="h6">Booking trends (last 6 months)</h2>
              <chart-box type="line" :labels="months" :datasets="trendDatasets"></chart-box>
            </div></div>
          </div>
          <div class="col-lg-6">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h2 class="h6">Monthly participation</h2>
              <chart-box type="bar" legend :labels="months" :datasets="participationDatasets"></chart-box>
            </div></div>
          </div>
          <div class="col-lg-6">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h2 class="h6">Most popular treks</h2>
              <p v-if="!data.popular_treks.length" class="text-muted small mb-0">No bookings yet.</p>
              <chart-box v-else type="bar" horizontal :labels="popularLabels" :datasets="popularDatasets"></chart-box>
            </div></div>
          </div>
          <div class="col-lg-6">
            <div class="card shadow-sm h-100"><div class="card-body">
              <h2 class="h6">Bookings by status</h2>
              <chart-box type="doughnut" legend :labels="statusLabels" :datasets="statusDatasets"></chart-box>
            </div></div>
          </div>
        </div>

        <h2 class="h5 mt-4">Monthly participation report</h2>
        <div class="card shadow-sm">
          <div class="table-responsive">
            <table class="table align-middle mb-0">
              <thead>
                <tr><th>Month</th><th>Bookings made</th><th>Treks completed</th><th>Participants</th></tr>
              </thead>
              <tbody>
                <tr v-for="m in data.monthly" :key="m.month">
                  <td>{{ m.month }}</td>
                  <td>{{ m.bookings }}</td>
                  <td>{{ m.treks_completed }}</td>
                  <td>{{ m.participants }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <h2 class="h5 mt-4">Trek participation</h2>
        <div class="card shadow-sm">
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0">
              <thead>
                <tr><th>Trek</th><th>Status</th><th>Registered</th><th>Completed</th><th>Cancelled</th><th>Slots left</th><th>Filled</th></tr>
              </thead>
              <tbody>
                <tr v-if="!data.participation.length">
                  <td colspan="7" class="text-center text-muted py-4">No treks yet.</td>
                </tr>
                <tr v-for="r in data.participation" :key="r.name">
                  <td>{{ r.name }}</td>
                  <td><status-badge :status="r.status"></status-badge></td>
                  <td>{{ r.registered }}</td>
                  <td>{{ r.completed }}</td>
                  <td>{{ r.cancelled }}</td>
                  <td>{{ r.slots_left }}</td>
                  <td style="min-width: 120px">
                    <div class="progress" style="height: 8px">
                      <div class="progress-bar" :style="{ width: r.filled + '%' }"></div>
                    </div>
                    <div class="small text-muted">{{ r.filled }}%</div>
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

    const cards = Vue.computed(() => [
      { label: 'Revenue (simulated)', value: '₹' + data.value.revenue },
      { label: 'Paid bookings', value: data.value.paid_bookings },
      { label: 'Treks completed', value: data.value.monthly.reduce((sum, m) => sum + m.treks_completed, 0) },
      { label: 'Participants', value: data.value.monthly.reduce((sum, m) => sum + m.participants, 0) },
    ]);
    const months = Vue.computed(() => data.value.monthly.map((m) => m.month));
    const trendDatasets = Vue.computed(() => [{
      label: 'Bookings',
      data: data.value.monthly.map((m) => m.bookings),
      borderColor: '#2f5d50',
      backgroundColor: 'rgba(47, 93, 80, 0.15)',
      fill: true,
      tension: 0.3,
    }]);
    const participationDatasets = Vue.computed(() => [
      { label: 'Participants', data: data.value.monthly.map((m) => m.participants), backgroundColor: '#2f5d50' },
      { label: 'Treks completed', data: data.value.monthly.map((m) => m.treks_completed), backgroundColor: '#e0a458' },
    ]);
    const popularLabels = Vue.computed(() => data.value.popular_treks.map((t) => t.name));
    const popularDatasets = Vue.computed(() => [{
      label: 'Bookings',
      data: data.value.popular_treks.map((t) => t.bookings),
      backgroundColor: '#2f5d50',
    }]);
    const statusLabels = Vue.computed(() => Object.keys(data.value.bookings_by_status));
    const statusDatasets = Vue.computed(() => [{
      data: Object.values(data.value.bookings_by_status),
      backgroundColor: STATUS_CHART_COLORS,
    }]);

    Vue.onMounted(async () => {
      try { data.value = await apiFetch('/admin/analytics'); }
      catch (e) { error.value = e.message; }
    });
    return { data, error, cards, months, trendDatasets, participationDatasets,
             popularLabels, popularDatasets, statusLabels, statusDatasets };
  },
};

const LandingPage = {
  template: `
    <div>
      <section class="landing-hero text-center text-white">
        <div class="container py-5">
          <h1 class="display-5 fw-bold">Find your next trek</h1>
          <p class="lead mb-4">Browse upcoming treks, book your slot and keep a record of every trail you complete.</p>
          <div class="d-flex flex-wrap justify-content-center gap-2">
            <router-link class="btn btn-light btn-lg" to="/register">Get started</router-link>
            <router-link class="btn btn-outline-light btn-lg" to="/login">Log in</router-link>
          </div>
        </div>
      </section>

      <div class="container py-4">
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

          <div class="row g-3 mb-4">
            <div class="col-lg-7">
              <div class="card shadow-sm h-100"><div class="card-body">
                <h2 class="h6">Most popular treks</h2>
                <p v-if="!data.popular_treks.length" class="text-muted small mb-0">No bookings yet.</p>
                <chart-box v-else type="bar" horizontal :labels="popularLabels" :datasets="popularDatasets"></chart-box>
              </div></div>
            </div>
            <div class="col-lg-5">
              <div class="card shadow-sm h-100"><div class="card-body">
                <h2 class="h6">Treks by difficulty</h2>
                <chart-box type="doughnut" legend :labels="difficultyLabels" :datasets="difficultyDatasets"></chart-box>
              </div></div>
            </div>
          </div>

          <h2 class="h5">Upcoming treks</h2>
          <p v-if="!data.upcoming_treks.length" class="text-muted">No upcoming treks right now. Please check back soon.</p>
          <div class="row g-3">
            <div class="col-md-6 col-lg-4" v-for="t in data.upcoming_treks" :key="t.name + t.start_date">
              <div class="card shadow-sm h-100"><div class="card-body">
                <h3 class="h6 mb-1">{{ t.name }}</h3>
                <div class="text-muted small mb-2">{{ t.location }}</div>
                <span class="badge me-1" :class="colors[t.difficulty]">{{ t.difficulty }}</span>
                <span class="badge text-bg-light border">{{ t.duration_days }} days</span>
                <div class="small text-muted mt-2">Starts {{ t.start_date }}</div>
              </div></div>
            </div>
          </div>
          <p class="text-center mt-4">
            <router-link to="/login">Log in</router-link> or <router-link to="/register">register</router-link> to book a trek.
          </p>
        </div>
      </div>
    </div>`,
  setup() {
    const data = Vue.ref(null);
    const error = Vue.ref('');

    const cards = Vue.computed(() => [
      { label: 'Treks listed', value: data.value.total_treks },
      { label: 'Open for booking', value: data.value.open_treks },
      { label: 'Treks completed', value: data.value.completed_treks },
      { label: 'Trekkers joined', value: data.value.total_trekkers },
    ]);
    const popularLabels = Vue.computed(() => data.value.popular_treks.map((t) => t.name));
    const popularDatasets = Vue.computed(() => [{
      label: 'Bookings',
      data: data.value.popular_treks.map((t) => t.bookings),
      backgroundColor: '#2f5d50',
    }]);
    const difficultyLabels = Vue.computed(() => Object.keys(data.value.difficulty));
    const difficultyDatasets = Vue.computed(() => [{
      data: Object.values(data.value.difficulty),
      backgroundColor: DIFFICULTY_CHART_COLORS,
    }]);

    Vue.onMounted(async () => {
      try { data.value = await apiFetch('/public/stats'); }
      catch (e) { error.value = e.message; }
    });
    return { data, error, cards, popularLabels, popularDatasets, difficultyLabels, difficultyDatasets,
             colors: DIFFICULTY_COLORS };
  },
};