import { createApp } from "vue";
import PrimeVue from "primevue/config";
import Aura from "@primeuix/themes/aura";
import { definePreset } from "@primeuix/themes";
import "primeicons/primeicons.css";
import "./style.css";
import App from "./App.vue";
const theme = definePreset(Aura, {
  semantic: {
    primary: {
      50: "#eef9f4",
      100: "#daf1e7",
      200: "#b4e0ce",
      300: "#87c7ad",
      400: "#539b7c",
      500: "#307455",
      600: "#215c46",
      700: "#184d3c",
      800: "#103d31",
      900: "#0c3227",
      950: "#06251d",
    },
    colorScheme: {
      light: {
        primary: {
          color: "#194f3e",
          hoverColor: "#103e30",
          activeColor: "#092d22",
        },
      },
    },
  },
});
createApp(App)
  .use(PrimeVue, {
    theme: { preset: theme, options: { darkModeSelector: false } },
  })
  .mount("#app");
