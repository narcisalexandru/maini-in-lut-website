import { isMaintenanceModeEnabled } from "~/utils/maintenance-mode";

export default defineNuxtPlugin(async () => {
  if (isMaintenanceModeEnabled(useRuntimeConfig().public.maintenanceMode)) {
    return;
  }
  const { loadFavorites } = useFavorites();
  await loadFavorites();
});
