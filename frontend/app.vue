<template>
  <div>
    <div v-show="isReady">
      <NuxtLayout>
        <NuxtPage />
      </NuxtLayout>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from "vue";
import "~/assets/scss/index.scss";
import "~/assets/css/main.css";
import { isMaintenanceModeEnabled } from "~/utils/maintenance-mode";

const maintenanceVisible = isMaintenanceModeEnabled(
  useRuntimeConfig().public.maintenanceMode,
);
const isReady = ref(maintenanceVisible);

onMounted(() => {
  requestAnimationFrame(() => {
    isReady.value = true;
  });
});
</script>
