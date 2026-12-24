(function () {
  const installButton = document.getElementById("pwa-install");
  const status = document.getElementById("pwa-install-status");
  if (!installButton || !status) return;

  let installPrompt = null;
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

  if (isStandalone) {
    installButton.textContent = "✓ App ইনস্টল করা আছে";
    installButton.disabled = true;
    status.textContent = "PBRSBT Trust App এখন আপনার ফোনে App হিসেবে খোলা আছে।";
  }

  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    installPrompt = event;
    installButton.hidden = false;
    status.textContent = "আপনার Android ফোনে App Install করা যাবে।";
  });

  installButton.addEventListener("click", async () => {
    if (isStandalone) return;
    if (!installPrompt) {
      status.textContent = /iphone|ipad|ipod/i.test(navigator.userAgent)
        ? "Safari-তে Share চাপুন, তারপর Add to Home Screen নির্বাচন করুন।"
        : "Chrome-এর উপরের ⋮ মেনু খুলে “Install app” বা “Add to Home screen” নির্বাচন করুন।";
      return;
    }
    installButton.disabled = true;
    installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    installPrompt = null;
    installButton.disabled = false;
    status.textContent = choice && choice.outcome === "accepted"
      ? "Install অনুমোদিত হয়েছে। Home Screen-এ PBRSBT Trust App দেখুন।"
      : "Install বাতিল হয়েছে। পরে আবার Install করতে পারবেন।";
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    installButton.textContent = "✓ App ইনস্টল করা হয়েছে";
    installButton.disabled = true;
    status.textContent = "ধন্যবাদ! PBRSBT Trust App আপনার ফোনে ইনস্টল হয়েছে।";
  });

  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" })
        .then(() => { status.dataset.pwaReady = "true"; })
        .catch(() => { status.textContent = "App Install-এর জন্য পেজটি অনলাইনে আবার খুলুন।"; });
    });
  } else if (!isStandalone && !installPrompt) {
    status.textContent = "App Install করতে HTTPS-এ Android Chrome দিয়ে এই ওয়েবসাইট খুলুন।";
  }
})();