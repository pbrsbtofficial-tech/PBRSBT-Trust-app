(() => {
  if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
  let registration = null, reloading = false;
  const style = document.createElement("style");
  style.textContent = "#pbrsbt-update-banner{position:fixed;z-index:10050;left:50%;bottom:calc(18px + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(460px,calc(100% - 28px));display:none;align-items:center;gap:12px;padding:13px 14px 13px 16px;background:#252525;color:#fff;border:1px solid #f49a67;border-radius:18px;box-shadow:0 12px 36px #0003;font:14px/1.45 system-ui,sans-serif}#pbrsbt-update-banner.show{display:flex}#pbrsbt-update-banner span{flex:1}#pbrsbt-update-banner button{border:0;border-radius:12px;padding:10px 13px;background:#f49a67;color:#252525;font-weight:800;white-space:nowrap;cursor:pointer}";
  document.head.appendChild(style);
  const banner = document.createElement("div");
  banner.id = "pbrsbt-update-banner";
  banner.setAttribute("role","status");
  banner.innerHTML = '<span>✨ PBRSBT App-এর নতুন আপডেট প্রস্তুত। আপডেট করতে চাপ দিন।</span><button type="button">Update App</button>';
  document.body.appendChild(banner);
  banner.querySelector("button").addEventListener("click", () => {
    if (registration && registration.waiting) registration.waiting.postMessage({type:"SKIP_WAITING"});
    banner.querySelector("span").textContent = "অ্যাপ আপডেট হচ্ছে…";
    banner.querySelector("button").disabled = true;
  });
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
  window.addEventListener("load", async () => {
    try {
      registration = await navigator.serviceWorker.register("./sw.js", {scope:"./"});
      const checkWaiting = () => { if (registration.waiting && navigator.serviceWorker.controller) banner.classList.add("show"); };
      checkWaiting();
      registration.addEventListener("updatefound", () => {
        const worker = registration.installing;
        if (worker) worker.addEventListener("statechange", () => {
          if (worker.state === "installed" && navigator.serviceWorker.controller) checkWaiting();
        });
      });
      await registration.update();
      window.setInterval(() => registration && registration.update().catch(() => {}), 3600000);
    } catch (error) { console.warn("PBRSBT update check failed", error); }
  }, {once:true});
})();