import { isMaintenanceModeEnabled } from "../../utils/maintenance-mode";

export default defineEventHandler((event) => {
  const config = useRuntimeConfig();
  if (!isMaintenanceModeEnabled(config.public.maintenanceMode)) {
    return;
  }
  setResponseHeader(event, "X-Robots-Tag", "noindex, nofollow");
});
