<template>
  <MaintenanceScreen v-if="showMaintenance" />
  <div v-else class="layout-default">
    <Navbar v-if="!bareLogin" />
    <HomeDeliveryNote v-if="!bareLogin && !isAuthRoute && announcement" :settings="announcement" />
    <main class="layout-default__main">
      <slot />
    </main>
    <Footer v-if="!bareLogin && !isAuthRoute" />
    <Toast />
  </div>
</template>

<script setup>
import Navbar from "~/components/Navbar.vue";
import HomeDeliveryNote from "~/components/home/HomeDeliveryNote.vue";
import Footer from "~/components/Footer.vue";
import MaintenanceScreen from "~/components/MaintenanceScreen.vue";
import Toast from "primevue/toast";
import { useRoute } from "vue-router";
import { computed } from "vue";
import { DEFAULT_SITE_SETTINGS } from "~/composables/useSiteSettings";
import {
  isLoginPath,
  isMaintenanceModeEnabled,
  isPubliclyAvailableDuringMaintenance,
} from "~/utils/maintenance-mode";

const route = useRoute();
const runtimeConfig = useRuntimeConfig();
const maintenanceMode = computed(() =>
  isMaintenanceModeEnabled(runtimeConfig.public.maintenanceMode),
);
const showMaintenance = computed(
  () =>
    maintenanceMode.value &&
    !isPubliclyAvailableDuringMaintenance(route.path),
);
const bareLogin = computed(
  () => maintenanceMode.value && isLoginPath(route.path),
);
const { loadFavorites } = useFavorites();
const { getPublicSettings } = useSiteSettings();
const { data: announcement } = await useAsyncData("announcement-bar", () => {
  if (isMaintenanceModeEnabled(runtimeConfig.public.maintenanceMode)) {
    return Promise.resolve(null);
  }
  return getPublicSettings().catch(() => ({ ...DEFAULT_SITE_SETTINGS }));
});

onMounted(() => {
  if (!isMaintenanceModeEnabled(runtimeConfig.public.maintenanceMode)) {
    loadFavorites();
  }
});
const isAuthRoute = computed(() => {
  return [
    "/login",
    "/register",
    "/profile",
    "/auth/email-verification",
  ].includes(route.path);
});
</script>

<style scoped lang="scss">
.layout-default {
  display: flex;
  flex-direction: column;
  min-height: 100vh;

  &__main {
    flex: 1 0 auto;
  }
}
</style>
