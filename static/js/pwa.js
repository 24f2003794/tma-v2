const installPrompt = Vue.ref(null);

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt.value = event;
});

window.addEventListener('appinstalled', () => {
  installPrompt.value = null;
});

async function installApp() {
  if (!installPrompt.value) return;
  installPrompt.value.prompt();
  await installPrompt.value.userChoice;
  installPrompt.value = null;
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js');
  });
}