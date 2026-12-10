(() => {
  const sequence = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  let progress = 0;
  let messageTimer;
  let scanlineTimer;

  document.querySelectorAll(".writeup-card__image img").forEach((image) => {
    const showFallback = () => image.closest(".writeup-card__image")?.classList.add("has-image-error");

    image.addEventListener("error", showFallback);
    if (image.complete && image.naturalWidth === 0) {
      showFallback();
    }
  });

  const filters = document.querySelector("[data-writeup-filters]");
  if (filters) {
    const cards = Array.from(document.querySelectorAll(".writeup-card"));
    const results = document.querySelector("[data-writeup-results]");
    const emptyState = document.querySelector("[data-writeup-empty]");

    const updateResults = () => {
      const selected = Object.fromEntries(
        Array.from(filters.querySelectorAll("[data-filter]")).map((filter) => [filter.dataset.filter, filter.value])
      );
      let visibleCount = 0;

      cards.forEach((card) => {
        const matches = Object.entries(selected).every(([key, value]) => !value || card.dataset[key] === value);
        card.closest(".col")?.classList.toggle("is-filtered-out", !matches);
        if (matches) {
          visibleCount += 1;
        }
      });

      document.querySelectorAll("[data-platform-group]").forEach((group) => {
        group.hidden = !Array.from(group.querySelectorAll(".writeup-card")).some(
          (card) => !card.closest(".col")?.classList.contains("is-filtered-out")
        );
      });

      results.textContent = `${visibleCount} write-up${visibleCount === 1 ? "" : "s"} found`;
      emptyState.hidden = visibleCount > 0;
    };

    filters.addEventListener("change", updateResults);
    filters.hidden = false;
    updateResults();
  }

  document.addEventListener("keydown", (event) => {
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) {
      return;
    }

    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    progress = key === sequence[progress] ? progress + 1 : key === sequence[0] ? 1 : 0;

    if (progress === sequence.length) {
      progress = 0;
      document.querySelector(".cyber-easter-egg")?.remove();
      const message = document.createElement("div");
      message.className = "cyber-easter-egg";
      message.setAttribute("role", "status");
      message.setAttribute("aria-live", "polite");
      message.textContent = "> ACCESS GRANTED // NICE FIND";
      document.body.append(message);
      document.body.classList.add("cyber-scanline");

      window.clearTimeout(messageTimer);
      window.clearTimeout(scanlineTimer);
      messageTimer = window.setTimeout(() => message.remove(), 2600);
      scanlineTimer = window.setTimeout(() => document.body.classList.remove("cyber-scanline"), 2300);
    }
  });
})();
