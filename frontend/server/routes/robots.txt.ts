import { isMaintenanceModeEnabled } from "../../utils/maintenance-mode";

export default defineEventHandler((event) => {
  setResponseHeader(event, "content-type", "text/plain; charset=utf-8");
  const config = useRuntimeConfig();
  if (isMaintenanceModeEnabled(config.public.maintenanceMode)) {
    return "User-agent: *\nDisallow: /\n";
  }
  return "User-agent: *\nAllow: /\n";
});
