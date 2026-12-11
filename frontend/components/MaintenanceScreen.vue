<template>
  <main class="maintenance-screen">
    <h1>{{ t("title") }}</h1>
    <p>{{ t("body") }}</p>
    <NuxtLink class="maintenance-screen__login" :to="localePath('/login')">
      {{ t("signIn") }}
    </NuxtLink>
  </main>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: "local" });
const localePath = useLocalePath();

useSeoMeta({
  title: () => t("title"),
  description: () => t("body"),
  robots: "noindex, nofollow",
});
</script>

<i18n lang="json">
{
  "ro": {
    "title": "Revenim în curând",
    "body": "Mâini în lut este temporar în mentenanță. Mulțumim pentru răbdare.",
    "signIn": "Autentificare"
  },
  "en": {
    "title": "We'll be back soon",
    "body": "Mâini în lut is temporarily under maintenance. Thank you for your patience.",
    "signIn": "Sign in"
  }
}
</i18n>

<style scoped>
.maintenance-screen {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  padding: 2rem 1.25rem;
  text-align: center;
}

.maintenance-screen h1 {
  margin: 0;
  font-size: 2rem;
  font-weight: 600;
}

.maintenance-screen p {
  max-width: 36rem;
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.5;
}

.maintenance-screen__login {
  margin-top: 0.5rem;
  font-size: 0.875rem;
  text-decoration: underline;
}
</style>
