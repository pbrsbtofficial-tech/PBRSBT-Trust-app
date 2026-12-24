(function () {
  const installButton = document.getElementById("pwa-install");
  const status = document.getElementById("pwa-install-status");
  if (!installButton || !status) return;

  let installPrompt = null;
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  const isMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);

  // A small reminder appears on each browser visit until the app is installed.
  // Closing it only hides it for this visit; it will appear again next time.
  function showInstallReminder() {
    if (!isMobile || isStandalone || document.getElementById("pwa-install-reminder")) return;

    const style = document.createElement("style");
    style.textContent = `
      #pwa-install-reminder{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;padding:18px;background:rgba(24,12,16,.58);backdrop-filter:blur(5px)}
      #pwa-install-reminder .pwa-reminder-card{position:relative;width:min(390px,100%);padding:25px 22px 21px;text-align:center;background:#fffaf2;border:1px solid #d7b36a;border-radius:22px;box-shadow:0 22px 65px #16080b55;animation:pwaReminderIn .28s ease-out}
      #pwa-install-reminder .pwa-reminder-logo{width:66px;height:66px;object-fit:contain;background:#fff;border:2px solid #d7b36a;border-radius:17px;padding:4px}
      #pwa-install-reminder h2{margin:12px 0 7px;color:#681c2b;font-size:1.25rem}
      #pwa-install-reminder p{margin:0 0 16px;color:#5d514b;line-height:1.65;font-size:.94rem}
      #pwa-install-reminder button{width:100%;border:0;border-radius:11px;padding:12px 16px;background:#681c2b;color:#fff;font:inherit;font-weight:750;cursor:pointer}
      #pwa-install-reminder .pwa-reminder-later{margin-top:9px;background:transparent;color:#681c2b;border:1px solid #d8c6b7}
      #pwa-install-reminder .pwa-reminder-close{position:absolute;right:12px;top:10px;width:34px;height:34px;padding:0;border-radius:50%;background:#f0e7dc;color:#681c2b;font-size:20px}
      @keyframes pwaReminderIn{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:translateY(0) scale(1)}}
      @media(prefers-reduced-motion:reduce){#pwa-install-reminder .pwa-reminder-card{animation:none}}
    `;
    document.head.appendChild(style);

    const overlay = document.createElement("div");
    overlay.id = "pwa-install-reminder";
    overlay.innerHTML = `
      <section class="pwa-reminder-card" role="dialog" aria-modal="true" aria-labelledby="pwa-reminder-title">
        <button type="button" class="pwa-reminder-close" aria-label="বন্ধ করুন">×</button>
        <img class="pwa-reminder-logo" src="./trust-icon-192.png" alt="">
        <h2 id="pwa-reminder-title">PBRSBT Trust App ইনস্টল করুন</h2>
        <p>মোবাইলের Home Screen-এ App যোগ করুন। পরের বার থেকে সরাসরি App-এর মতো খুলতে পারবেন।</p>
        <button type="button" class="pwa-reminder-install">📲 এখনই Install করুন</button>
        <button type="button" class="pwa-reminder-later">এখন নয়</button>
      </section>`;
    document.body.appendChild(overlay);

    function closeReminder() { overlay.remove(); }
    overlay.querySelector(".pwa-reminder-close").addEventListener("click", closeReminder);
    overlay.querySelector(".pwa-reminder-later").addEventListener("click", closeReminder);
    overlay.addEventListener("click", event => { if (event.target === overlay) closeReminder(); });
    overlay.querySelector(".pwa-reminder-install").addEventListener("click", async () => {
      if (installPrompt) {
        const promptEvent = installPrompt;
        installPrompt = null;
        promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice && choice.outcome === "accepted") {
          status.textContent = "Install অনুমোদিত হয়েছে। Home Screen-এ PBRSBT Trust App দেখুন।";
          closeReminder();
        } else {
          status.textContent = "Install বাতিল হয়েছে। পরে আবার চেষ্টা করতে পারবেন।";
        }
        return;
      }
      closeReminder();
      status.textContent = /iphone|ipad|ipod/i.test(navigator.userAgent)
        ? "Safari-তে Share চাপুন, তারপর Add to Home Screen নির্বাচন করুন।"
        : "Chrome-এর ⋮ মেনু খুলে “Install app” বা “Add to Home screen” নির্বাচন করুন।";
      installButton.scrollIntoView({behavior:"smooth",block:"center"});
    });
  }

  if (isStandalone) {
    installButton.textContent = "✓ App ইনস্টল করা আছে";
    installButton.disabled = true;
    status.textContent = "PBRSBT Trust App এখন আপনার ফোনে App হিসেবে খোলা আছে।";
  } else {
    // Display the reminder after the page is ready; it reappears on the next visit if not installed.
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", showInstallReminder, {once:true});
    } else {
      showInstallReminder();
    }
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
    const promptEvent = installPrompt;
    installPrompt = null;
    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    installButton.disabled = false;
    status.textContent = choice && choice.outcome === "accepted"
      ? "Install অনুমোদিত হয়েছে। Home Screen-এ PBRSBT Trust App দেখুন।"
      : "Install বাতিল হয়েছে। পরে আবার Install করতে পারবেন।";
  });

  window.addEventListener("appinstalled", () => {
    installPrompt = null;
    const reminder = document.getElementById("pwa-install-reminder");
    if (reminder) reminder.remove();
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
  } else if (!isStandalone) {
    status.textContent = "App Install করতে HTTPS-এ Android Chrome দিয়ে এই ওয়েবসাইট খুলুন।";
  }
})();