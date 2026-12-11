import {
  isMaintenanceModeEnabled,
  isPubliclyAvailableDuringMaintenance,
  maintenanceHome,
} from "~/utils/maintenance-mode";

export default defineNuxtRouteMiddleware((to) => {
  const config = useRuntimeConfig();
  if (!isMaintenanceModeEnabled(config.public.maintenanceMode)) {
    return;
  }
  if (isPubliclyAvailableDuringMaintenance(to.path)) {
    return;
  }

  const home = maintenanceHome(to.path);
  const current = to.path.replace(/\/+$/, "") || "/";
  if (current === home) {
    return;
  }

  return navigateTo(home, { redirectCode: 302 });
});
