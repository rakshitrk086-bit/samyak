const navLinks = document.querySelectorAll(".main-nav a");

navLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    const href = link.getAttribute("href");
    if (!href || href === "#") {
      event.preventDefault();
    }
    navLinks.forEach((item) => item.classList.remove("active"));
    link.classList.add("active");
  });
});
