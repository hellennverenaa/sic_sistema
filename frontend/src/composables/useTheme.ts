import { ref } from 'vue';

const STORAGE_KEY = 'sic-theme';
const isDark = ref(true);
let initialized = false;

function applyTheme(dark: boolean): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', dark);
  }
}

export function useTheme() {
  if (!initialized) {
    initialized = true;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      isDark.value = saved ? saved === 'dark' : true;
    } catch {
      isDark.value = true;
    }
    applyTheme(isDark.value);
  }

  const toggleTheme = () => {
    isDark.value = !isDark.value;
    applyTheme(isDark.value);
    try {
      localStorage.setItem(STORAGE_KEY, isDark.value ? 'dark' : 'light');
    } catch {
      // noop
    }
  };

  return {
    isDark,
    toggleTheme,
  };
}
