const menuToggle = document.querySelector(".menu-toggle");
const mainNav = document.querySelector(".main-nav");
const searchToggle = document.querySelector(".search-toggle");
const searchPanel = document.querySelector(".search-panel");
const searchClose = document.querySelector(".search-close");
const searchInput = document.querySelector(".search-form input");
const backToTop = document.querySelector(".back-to-top");

menuToggle?.addEventListener("click", () => {
  const isOpen = mainNav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(isOpen));
});

searchToggle?.addEventListener("click", () => {
  searchPanel.classList.toggle("open");
  if (searchPanel.classList.contains("open")) {
    searchInput.focus();
  }
});

searchClose?.addEventListener("click", () => {
  searchPanel.classList.remove("open");
  searchToggle.focus();
});

document.querySelector(".search-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = searchInput.value.trim();
  if (value) {
    alert(`"${value}" খোঁজার ফলাফল শীঘ্রই যুক্ত হবে`);
  }
});

document.querySelector(".newsletter-form")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const input = event.currentTarget.querySelector("input");
  if (input.checkValidity()) {
    event.currentTarget.innerHTML = "<strong>ধন্যবাদ! সাবস্ক্রিপশন সফল হয়েছে।</strong>";
  }
});

window.addEventListener("scroll", () => {
  backToTop.classList.toggle("visible", window.scrollY > 600);
});

backToTop?.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

const dateElement = document.querySelector("#current-date");
if (dateElement) {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat("bn-BD", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric"
  });
  dateElement.textContent = formatter.format(now);
}

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener("click", (event) => {
    const targetId = link.getAttribute("href");
    if (targetId && targetId.length > 1) {
      const target = document.querySelector(targetId);
      if (target) {
        event.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
    if (mainNav.classList.contains("open")) {
      mainNav.classList.remove("open");
      menuToggle.setAttribute("aria-expanded", "false");
    }
  });
});
