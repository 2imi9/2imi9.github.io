// Edit these to make the page yours.
const CONFIG = {
  githubUser: "2imi9",  // your GitHub username: loads your public repos into the Projects folder
  featured: ["olmoearth_inferenceX", "LocalPilot", "OlmoEarth-Agent", "kelpcheck", "nano-LMcache"], // in order; [] = most-starred
  max: 6,               // how many project cards to show
  email: "qi.zim@northeastern.edu",
};

{
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const user = CONFIG.githubUser.trim();

  document.getElementById("year").textContent = new Date().getFullYear();

  // email button and copy
  const emailLink = document.getElementById("email");
  emailLink.textContent = CONFIG.email;
  emailLink.href = "mailto:" + CONFIG.email;
  const copyBtn = document.getElementById("copy");
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(CONFIG.email);
      copyBtn.textContent = "Copied";
    } catch {
      copyBtn.textContent = CONFIG.email;
    }
    setTimeout(() => { copyBtn.textContent = "Copy email"; }, 2000);
  });

  if (user) {
    const profile = "https://github.com/" + encodeURIComponent(user);
    document.querySelectorAll("[data-gh]").forEach((a) => { a.href = profile; });
    document.querySelector(".mark").textContent = user;
    fetch(`https://api.github.com/users/${encodeURIComponent(user)}/repos?per_page=100&sort=pushed`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((list) => {
        let repos = list.filter((r) => !r.fork && !r.archived);
        if (CONFIG.featured.length) {
          repos = CONFIG.featured.map((n) => repos.find((r) => r.name === n)).filter(Boolean);
        } else {
          repos.sort((a, b) => b.stargazers_count - a.stargazers_count);
        }
        repos = repos.slice(0, CONFIG.max);
        if (!repos.length) return;
        document.getElementById("repos").innerHTML = repos.map((r) => `
          <a class="card" href="${esc(r.html_url)}">
            <span class="ctab">${esc(r.language || "Repo")}</span>
            <h3>${esc(r.name)}</h3>
            <p>${esc(r.description || "No description yet.")}</p>
            <span class="meta">${r.language ? `<i class="dot-s"></i>${esc(r.language)}` : ""}<span>★ ${esc(r.stargazers_count)}</span></span>
          </a>`).join("");
      })
      .catch(() => { /* keep the cards already in the page */ });
  }
}
