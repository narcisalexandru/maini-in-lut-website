<template>
  <section class="home-hero" aria-labelledby="home-hero-title">
    <div class="maini-ui__container home-hero__grid">
      <div class="home-hero__copy">
        <p class="home-hero__kicker">{{ t("kicker") }}</p>
        <h1 id="home-hero-title" class="home-hero__title">{{ t("title") }}</h1>
        <p class="home-hero__lead">{{ t("lead") }}</p>
        <NuxtLink :to="$localePath('/produse')" class="home-hero__cta">
          {{ t("cta") }}
        </NuxtLink>
      </div>
      <div
        class="home-hero__media"
        @mouseenter="paused = true"
        @mouseleave="paused = false"
        @focusin="paused = true"
        @focusout="paused = false"
      >
        <div class="home-hero__slides">
          <NuxtImg
            v-for="(slide, index) in slides"
            :key="slide.src"
            :src="slide.src"
            :alt="t(slide.alt)"
            width="1400"
            densities="1"
            format="webp"
            :preload="index === 0"
            class="home-hero__image"
            :class="{ 'is-active': index === active }"
            :style="{ objectPosition: slide.position }"
            :aria-hidden="index === active ? undefined : true"
          />
        </div>
        <div class="home-hero__dots" role="tablist" :aria-label="t('slides')">
          <button
            v-for="(slide, index) in slides"
            :key="slide.src"
            type="button"
            class="home-hero__dot"
            :class="{ 'is-active': index === active }"
            role="tab"
            :aria-selected="index === active"
            :aria-label="t(slide.alt)"
            @click="show(index)"
          />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
const { t } = useI18n({ useScope: "local" });

const slides = [
  {
    src: "/images/hero_background_ana.jpeg",
    alt: "imageAltAna",
    position: "center",
  },
  {
    src: "/images/hero_background_narcis.jpeg",
    alt: "imageAltNarcis",
    position: "center",
  },
] as const;

const active = ref(0);
const paused = ref(false);
let timer: ReturnType<typeof setInterval> | undefined;

const show = (index: number) => {
  active.value = index;
};

onMounted(() => {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (reduceMotion) {
    return;
  }
  timer = setInterval(() => {
    if (paused.value || document.hidden) {
      return;
    }
    active.value = (active.value + 1) % slides.length;
  }, 6000);
});

onBeforeUnmount(() => {
  if (timer) {
    clearInterval(timer);
  }
});
</script>

<i18n lang="json">
{
  "ro": {
    "kicker": "Ceramică lucrată manual",
    "title": "Obiecte create cu suflet, din pământ și răbdare.",
    "lead": "Descoperă piese ceramice lucrate manual, în care fiecare formă, textură și detaliu poartă amprenta mâinilor care le-au creat.",
    "cta": "Descoperă colecția",
    "slides": "Fotografii",
    "imageAltAna": "Femeie care modelează lut la roata olarului",
    "imageAltNarcis": "Bărbat care ajută un copil să modeleze lut la roată"
  },
  "en": {
    "kicker": "Handmade ceramics",
    "title": "Objects shaped with care, from clay and patience.",
    "lead": "Discover handmade ceramic pieces, where every form, texture, and detail carries the mark of the hands that made them.",
    "cta": "Explore the collection",
    "slides": "Photographs",
    "imageAltAna": "Woman shaping clay on a potter's wheel",
    "imageAltNarcis": "Man helping a child shape clay on a wheel"
  }
}
</i18n>

<style scoped lang="scss">
@use "./home" as *;
@use "../../assets/scss/functions" as *;
@use "../../assets/scss/variables" as *;

.home-hero {
  padding: rem(20px) 0 rem(8px);

  @media (min-width: 768px) {
    padding: rem(36px) 0 rem(12px);
  }
}

.home-hero__grid {
  display: grid;
  gap: rem(24px);
  align-items: center;

  @media (min-width: 992px) {
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: rem(48px);
  }
}

.home-hero__media {
  position: relative;
  order: -1;
  overflow: hidden;
  border-radius: rem(8px);
  background: $alto;

  @media (min-width: 992px) {
    order: 0;
  }
}

.home-hero__slides {
  position: relative;
  aspect-ratio: 16 / 10;

  @media (min-width: 992px) {
    aspect-ratio: 5 / 4;
  }
}

.home-hero__image {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
  object-position: center;
  opacity: 0;
  transition: opacity 0.7s ease;

  &.is-active {
    opacity: 1;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
}

.home-hero__dots {
  position: absolute;
  right: rem(12px);
  bottom: rem(12px);
  display: flex;
  gap: rem(8px);
}

.home-hero__dot {
  width: rem(10px);
  height: rem(10px);
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.55);
  box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.25);
  cursor: pointer;

  &.is-active {
    background: #fff;
  }
}

.home-hero__kicker {
  @include home-kicker;
}

.home-hero__title {
  margin: 0;
  max-width: rem(640px);
  color: $home-heading;
  font-size: rem(32px);
  font-weight: 700;
  line-height: 1.15;

  @media (min-width: 768px) {
    font-size: rem(44px);
  }
}

.home-hero__lead {
  @include home-lead;
  margin-bottom: rem(22px);
}

.home-hero__cta {
  @include home-cta-primary;
}
</style>
