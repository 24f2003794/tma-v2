const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const toText = (value) => String(value ?? '').trim();

function hasErrors(errors) {
  return Object.keys(errors).length > 0;
}

function checkUsername(errors, value) {
  const username = toText(value);
  if (username.length < 3 || username.length > 80) {
    errors.username = 'Username must be 3 to 80 characters';
  }
}

function checkEmail(errors, value) {
  const email = toText(value);
  if (!email) errors.email = 'Email is required';
  else if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address';
  else if (email.length > 120) errors.email = 'Email must be at most 120 characters';
}

function checkPassword(errors, value, field = 'password') {
  if (String(value ?? '').length < 6) errors[field] = 'Password must be at least 6 characters';
}

function checkRequired(errors, field, value, label, maxLength) {
  const text = toText(value);
  if (!text) errors[field] = label + ' is required';
  else if (text.length > maxLength) errors[field] = label + ' must be at most ' + maxLength + ' characters';
}

function validateLogin(form) {
  const errors = {};
  checkEmail(errors, form.email);
  if (!form.password) errors.password = 'Password is required';
  return errors;
}

function validateRegister(form) {
  const errors = {};
  checkUsername(errors, form.username);
  checkEmail(errors, form.email);
  checkPassword(errors, form.password);
  if (form.confirm !== form.password) errors.confirm = 'Passwords do not match';
  return errors;
}

function validateProfile(form) {
  const errors = {};
  checkUsername(errors, form.username);
  checkEmail(errors, form.email);
  if (form.new_password) {
    checkPassword(errors, form.new_password, 'new_password');
    if (!form.current_password) {
      errors.current_password = 'Enter your current password to set a new one';
    }
  }
  return errors;
}

function validateTrek(form) {
  const errors = {};
  checkRequired(errors, 'name', form.name, 'Trek name', 80);
  checkRequired(errors, 'location', form.location, 'Location', 120);

  const slots = Number(form.available_slots);
  if (toText(form.available_slots) === '' || !Number.isInteger(slots) || slots < 0) {
    errors.available_slots = 'Enter a whole number, 0 or more';
  }

  if (!form.start_date) errors.start_date = 'Start date is required';
  if (!form.end_date) errors.end_date = 'End date is required';
  else if (form.start_date && form.end_date < form.start_date) {
    errors.end_date = 'End date cannot be before the start date';
  }
  return errors;
}

function validateStaff(form, isNew) {
  const errors = {};
  checkRequired(errors, 'first_name', form.first_name, 'First name', 80);
  checkRequired(errors, 'last_name', form.last_name, 'Last name', 80);
  if (toText(form.contact_details).length > 120) {
    errors.contact_details = 'Contact details must be at most 120 characters';
  }
  if (isNew) {
    checkUsername(errors, form.username);
    checkEmail(errors, form.email);
    checkPassword(errors, form.password);
  }
  return errors;
}

const FormField = {
  props: ['id', 'label', 'modelValue', 'error', 'type', 'hint', 'autocomplete', 'min', 'maxlength'],
  emits: ['update:modelValue'],
  template: `
    <div>
      <label class="form-label" :for="id">{{ label }}</label>
      <input class="form-control" :class="{ 'is-invalid': error }" :id="id" :type="type || 'text'"
             :value="modelValue" :min="min" :maxlength="maxlength" :autocomplete="autocomplete"
             @input="$emit('update:modelValue', $event.target.value)">
      <div class="invalid-feedback">{{ error }}</div>
      <div v-if="hint" class="form-text">{{ hint }}</div>
    </div>`,
};

const toasts = Vue.reactive([]);
let lastToastId = 0;

function dismissToast(id) {
  const index = toasts.findIndex((toast) => toast.id === id);
  if (index !== -1) toasts.splice(index, 1);
}

function notify(message, type = 'success') {
  const id = ++lastToastId;
  toasts.push({ id, message, type });
  setTimeout(() => dismissToast(id), 4000);
}

const ToastContainer = {
  template: `
    <div class="toast-container position-fixed bottom-0 end-0 p-3">
      <div v-for="t in toasts" :key="t.id" class="toast show border-0" :class="'text-bg-' + t.type" role="alert">
        <div class="d-flex">
          <div class="toast-body">{{ t.message }}</div>
          <button type="button" class="btn-close btn-close-white me-2 m-auto" aria-label="Close"
                  @click="dismiss(t.id)"></button>
        </div>
      </div>
    </div>`,
  setup() {
    return { toasts, dismiss: dismissToast };
  },
};