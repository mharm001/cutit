if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js")
    .catch((error) => console.warn("CutIt offline support unavailable", error));
}
