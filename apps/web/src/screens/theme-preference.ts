export const themeStorageKey = "paysplit-theme";

// Resolve the saved preference before the document paints.
export const themeBootScript = `(() => {
  const key = "${themeStorageKey}";
  const system = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = (saved) => {
    document.documentElement.dataset.paysplitTheme =
      saved === "dark" || saved === "light" ? saved : system.matches ? "dark" : "light";
  };
  const read = () => {
    try { return window.localStorage.getItem(key); } catch { return null; }
  };
  let preference = read();
  apply(preference);
  system.addEventListener("change", () => apply(read() ?? preference));
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      preference = read();
      apply(preference);
    }
  });
})();`;
