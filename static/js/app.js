const routes = [
  { path: '/', component: LandingPage, meta: { guestOnly: true } },

  { path: '/login', component: LoginPage, meta: { guestOnly: true } },
  { path: '/register', component: RegisterPage, meta: { guestOnly: true } },

  {
    path: '/admin',
    component: AdminLayout,
    meta: { roles: ['Admin'] },
    children: [
      { path: '', component: AdminHome },
      { path: 'treks', component: AdminTreks },
      { path: 'staff', component: AdminStaff },
      { path: 'users', component: AdminUsers },
      { path: 'bookings', component: AdminBookings },
      { path: 'analytics', component: AdminAnalytics },
    ],
  },

  { path: '/staff', component: StaffHome, meta: { roles: ['Trek Staff'] } },
  { path: '/staff/treks/:id', component: StaffTrekDetail, meta: { roles: ['Trek Staff'] } },
  {
    path: '/trekker',
    component: TrekkerLayout,
    meta: { roles: ['Trekker'] },
    children: [
      { path: '', component: TrekkerHome },
      { path: 'bookings', component: TrekkerBookings },
      { path: 'profile', component: TrekkerProfile },
    ],
  },

  { path: '/:pathMatch(.*)*', component: NotFound },
];

const router = VueRouter.createRouter({
  history: VueRouter.createWebHashHistory(),
  routes,
});

router.beforeEach((to) => {
  if (to.meta.guestOnly && auth.token && auth.user) {
    return ROLE_HOME[auth.user.role];
  }
  if (to.meta.roles) {
    if (!auth.token || !auth.user) return '/login';
    if (!to.meta.roles.includes(auth.user.role)) return ROLE_HOME[auth.user.role];
  }
});

const app = Vue.createApp({
  components: { AppNavbar },
  template: `<app-navbar></app-navbar><router-view></router-view><toast-container></toast-container>`,
});
app.component('status-badge', StatusBadge);
app.component('form-field', FormField);
app.component('chart-box', ChartBox);
app.component('toast-container', ToastContainer);
app.use(router);
app.mount('#app');