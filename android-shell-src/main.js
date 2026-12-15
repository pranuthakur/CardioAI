const Browser = window.capacitorBrowser.Browser;
const SplashScreen = window.capacitorSplashScreen.SplashScreen;
const { StatusBar, Style } = window.capacitorStatusBar;

const productionUrl = "https://cardio-ai-omega.vercel.app/";
const root = document.documentElement;
const status = document.querySelector("#connection-status");
const launchButton = document.querySelector("#open-app");
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");

function applyTheme(theme) {
  const resolved = theme === "system" ? (systemTheme.matches ? "dark" : "light") : theme;
  root.dataset.theme = resolved;
  document.querySelectorAll("[data-theme-choice]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.themeChoice === theme));
  });
  void StatusBar.setStyle({ style: resolved === "dark" ? Style.Light : Style.Dark }).catch(() => undefined);
}

let theme = localStorage.getItem("cardioai-shell-theme") ?? "system";
applyTheme(theme);
systemTheme.addEventListener("change", () => { if (theme === "system") applyTheme(theme); });
document.querySelectorAll("[data-theme-choice]").forEach((button) => {
  button.addEventListener("click", () => {
    theme = button.dataset.themeChoice ?? "system";
    localStorage.setItem("cardioai-shell-theme", theme);
    applyTheme(theme);
  });
});

void Promise.all([
  StatusBar.setBackgroundColor({ color: theme === "dark" ? "#0b1517" : "#f2f7f6" }),
  SplashScreen.hide(),
]).catch(() => undefined);

launchButton?.addEventListener("click", async () => {
  if (!launchButton || !status) return;
  if (!navigator.onLine) {
    status.textContent = "You appear to be offline. Reconnect, then try again.";
    return;
  }
  launchButton.disabled = true;
  status.textContent = "Opening the secure CardioAI website…";
  try {
    await Browser.open({ url: productionUrl, toolbarColor: theme === "dark" ? "#0b1517" : "#062f2b" });
    status.textContent = "CardioAI opened in a secure browser tab. Close it to return here.";
  } catch {
    status.textContent = "CardioAI could not be opened. Check your connection and retry.";
  } finally {
    launchButton.disabled = false;
  }
});

void Browser.addListener("browserFinished", () => {
  if (status) status.textContent = navigator.onLine
    ? "You’re back in CardioAI. Open the app again whenever you’re ready."
    : "You appear to be offline. Reconnect, then retry.";
}).catch(() => undefined);
