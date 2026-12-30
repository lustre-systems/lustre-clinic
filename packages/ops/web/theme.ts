const KEY = 'color-scheme';
const FOLLOW_SYSTEM = 'light dark';

/** Shows the opposite of what is on screen. Going back to the system's own scheme follows the system again. */
export function toggleTheme(): void {
    const meta = document.querySelector<HTMLMetaElement>(`meta[name="${KEY}"]`);
    if (!meta) return;
    const system = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    const shown = meta.content === FOLLOW_SYSTEM ? system : meta.content;
    const target = shown === 'dark' ? 'light' : 'dark';

    if (target === system) {
        localStorage.removeItem(KEY);
        meta.content = FOLLOW_SYSTEM;
        return;
    }
    localStorage.setItem(KEY, target);
    meta.content = target;
}
