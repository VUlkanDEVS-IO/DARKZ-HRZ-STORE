(() => {
  "use strict";
  const MAP = { darkdoors: "./assets/covers/darkdoors.webp" };
  const normalize = value => String(value || "").toLowerCase().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "");
  const titleFor = element => {
    const direct = element.dataset?.gameSlug || element.dataset?.slug ||
      element.dataset?.gameId || element.dataset?.experienceId || "";
    if (normalize(direct).includes("darkdoors")) return "darkdoors";
    const text = normalize(element.innerText || element.textContent || "");
    if (text.includes("darkdoors") || text.includes("darkdoorsthehotel")) return "darkdoors";
    return "";
  };
  const cardSelector = [
    "[data-game-slug]","[data-slug]","[data-game-id]","[data-experience-id]",
    ".game-card",".experience-card",".catalog-card",".game-tile",".experience-tile",
    "[data-experience-card]"
  ].join(",");
  function attach(element, slug) {
    if (element.dataset.darkzCoverApplied === slug) return;
    const url = MAP[slug];
    if (!url) return;
    const target = element.querySelector(
      ".game-art,.game-cover,.experience-cover,.card-cover,.game-card-image,.game-thumbnail,.game-image"
    );
    let image = target?.querySelector("img") || (target?.tagName === "IMG" ? target : null);
    if (!image) {
      image = document.createElement("img");
      image.className = "dz-local-experience-cover";
      image.alt = slug === "darkdoors" ? "DARKDOORS experience cover" : "Experience cover";
      image.loading = "lazy";
      (target || element).prepend(image);
    }
    if (image.dataset.darkzCoverUrl !== url) {
      image.dataset.darkzCoverUrl = url;
      image.src = url;
    }
    image.onerror = () => {
      image.hidden = true;
      image.removeAttribute("src");
      element.dataset.darkzCoverMissing = slug;
    };
    image.onload = () => {
      image.hidden = false;
      element.dataset.darkzCoverApplied = slug;
      delete element.dataset.darkzCoverMissing;
    };
    image.classList.add("dz-local-experience-cover");
  }
  function scan(root = document) {
    root.querySelectorAll?.(cardSelector).forEach(element => {
      const slug = titleFor(element);
      if (slug) attach(element, slug);
    });
    const dialog = document.querySelector("#game-dialog");
    if (dialog && titleFor(dialog)) attach(dialog, "darkdoors");
  }
  async function loadManifest() {
    try {
      const response = await fetch("./assets/covers/manifest.json", { cache:"no-store" });
      if (!response.ok) return;
      const manifest = await response.json();
      for (const [slug, entry] of Object.entries(manifest.covers || {})) {
        if (entry?.file) MAP[slug] = "./assets/covers/" + entry.file;
      }
      scan();
    } catch {}
  }
  const start = () => {
    scan();
    loadManifest();
    const observer = new MutationObserver(records => records.forEach(record => {
      record.addedNodes.forEach(node => {
        if (node.nodeType === Node.ELEMENT_NODE) scan(node);
      });
      if (record.type === "characterData") scan(record.target.parentElement || document);
    }));
    observer.observe(document.body, { subtree:true, childList:true, characterData:true });
    window.DARKZ_COVERS = { scan, map: MAP, loadManifest };
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once:true });
  else start();
})();