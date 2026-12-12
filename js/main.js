const yearElements = document.querySelectorAll("[data-current-year]");

yearElements.forEach((element) => {
  element.textContent = new Date().getFullYear();
});

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const homePage = document.body.classList.contains("home-page");

if (homePage) {
  const profilePhoto = document.querySelector("[data-profile-photo]");
  const portraitFrame = document.querySelector("[data-portrait-frame]");
  const cards = document.querySelectorAll("[data-reveal-card]");

  if (profilePhoto && portraitFrame) {
    const showPhotoFallback = () => portraitFrame.classList.add("is-missing");
    profilePhoto.addEventListener("error", showPhotoFallback);
    profilePhoto.addEventListener("load", () => portraitFrame.classList.remove("is-missing"));

    if (profilePhoto.complete && profilePhoto.naturalWidth === 0) {
      showPhotoFallback();
    }
  }

  if (!reducedMotion) {
    document.body.classList.add("motion-ready");

    if ("IntersectionObserver" in window) {
      const cardObserver = new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.18 });

      cards.forEach((card) => cardObserver.observe(card));
    } else {
      cards.forEach((card) => card.classList.add("is-visible"));
    }
  }
}
