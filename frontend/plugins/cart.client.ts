import { isMaintenanceModeEnabled } from "~/utils/maintenance-mode";

export default defineNuxtPlugin(async () => {
  if (isMaintenanceModeEnabled(useRuntimeConfig().public.maintenanceMode)) {
    return;
  }
  const { loadCart, refreshGuestReservations } = useCart();
  await loadCart();

  if (import.meta.client) {
    window.setInterval(() => {
      void refreshGuestReservations();
    }, 5 * 60 * 1000);
  }
});
