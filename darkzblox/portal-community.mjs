const SOCIAL_TABS = new Set(["friends", "following", "followers", "requests"]);
const USERNAME = /^[A-Za-z0-9_]{3,20}$/;
const boundCards = new WeakSet();

export function classifyGlobalSearch(value) {
  const query = String(value ?? "").trim();
  if (!query) return { kind: "empty" };
  if (query.startsWith("@")) {
    const username = query.slice(1);
    return USERNAME.test(username)
      ? { kind: "player", username }
      : { kind: "invalid-player", query };
  }
  return { kind: "experiences", query };
}

export function isSocialTabAvailable(tab) {
  return SOCIAL_TABS.has(String(tab ?? ""));
}

export function getRecentExperiences(history, catalog, limit = 8) {
  if (!Array.isArray(history) || !Array.isArray(catalog)) return [];
  const index = new Map();
  for (const game of catalog) {
    if (!game || typeof game !== "object") continue;
    const id = String(game.id ?? game.slug ?? "");
    const slug = String(game.slug ?? game.id ?? "");
    if (id) index.set(id, game);
    if (slug) index.set(slug, game);
  }

  const entries = history
    .map((item, order) => {
      if (typeof item === "string" || typeof item === "number") {
        return { id: String(item), openedAt: null, order };
      }
      if (!item || typeof item !== "object") return { id: "", openedAt: null, order };
      return {
        id: String(item.id ?? item.slug ?? ""),
        openedAt: Number.isFinite(Number(item.openedAt)) ? Number(item.openedAt) : null,
        order
      };
    })
    .filter(item => item.id);

  if (entries.some(item => item.openedAt !== null)) {
    entries.sort((a, b) => {
      if (a.openedAt === null && b.openedAt === null) return a.order - b.order;
      if (a.openedAt === null) return 1;
      if (b.openedAt === null) return -1;
      return b.openedAt - a.openedAt || a.order - b.order;
    });
  }

  const seen = new Set();
  const result = [];
  for (const entry of entries) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const game = index.get(entry.id);
    if (game) result.push(game);
    if (result.length >= Math.max(0, Math.floor(Number(limit) || 0))) break;
  }
  return result;
}

export function formatLastSeen(value, nowSeconds = Date.now() / 1000) {
  const stamp = Number(value || 0);
  if (!Number.isFinite(stamp) || stamp <= 0) return "Último acesso não informado";
  const minutes = Math.max(0, Math.floor((Number(nowSeconds) - stamp) / 60));
  if (minutes < 2) return "Último acesso há pouco";
  if (minutes < 60) return "Último acesso há " + minutes + " min";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return "Último acesso há " + hours + " h";
  return "Último acesso há " + Math.floor(hours / 24) + " d";
}

export function bindExperienceCards(root, openGame) {
  if (!root || typeof root.querySelectorAll !== "function" || typeof openGame !== "function") return 0;
  let bound = 0;
  for (const button of root.querySelectorAll("[data-game-id]")) {
    if (!button || boundCards.has(button)) continue;
    const id = String(button.dataset?.gameId ?? "");
    if (!id) continue;
    button.addEventListener("click", () => openGame(id));
    boundCards.add(button);
    bound++;
  }
  return bound;
}
