interface InstallPrompt extends Event { prompt(): Promise<void> }

let offer: InstallPrompt | null = null;

/** Keeps the browser's offer to install the game, so the account panel can show it when the player looks for it. */
export function watchInstall(): void {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e as InstallPrompt; });
  window.addEventListener('appinstalled', () => { offer = null; });
}

export const canInstall = () => offer !== null;

export async function install(): Promise<void> {
  const o = offer;
  offer = null;
  await o?.prompt();
}
