import { startCat } from "./cat.js?v=7";
import { prepareGallery } from "./personal.js?v=31";

const home = { selector: ".home-page", url: new URL("./", location.href) };
const personal = { selector: ".personal-page", url: new URL("personal.html", location.href) };
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const description = document.querySelector('meta[name="description"]');
let current = document.querySelector(home.selector) ? home : personal;
let gallery, cat;
let changing = false;

function updateAge(label) {
  const birthday = new Date(2008, 3, 28); // April 28, 2008
  const today = new Date();
  let age = today.getFullYear() - birthday.getFullYear();
  if (today.getMonth() < birthday.getMonth() ||
      (today.getMonth() === birthday.getMonth() && today.getDate() < birthday.getDate())) {
    age--;
  }
  label.textContent = String(age);
}

// Both URLs are standalone pages. Keep the other view offscreen until its
// layout and canvases are ready, so navigation never replaces the document.
async function prepare(page) {
  let source = document;
  if (page !== current) {
    const response = await fetch(page.url, {cache: "no-cache"});
    if (!response.ok) throw new Error("Could not load " + page.url);
    source = new DOMParser().parseFromString(await response.text(), "text/html");
  }
  page.title = source.title;
  page.description = source.querySelector('meta[name="description"]').content;
  page.root = source.querySelector("body > " + page.selector);
  if (!page.root) throw new Error("Missing page content in " + page.url);
  if (source !== document) {
    page.root.hidden = true;
    document.body.append(page.root);
  }
  if (page === home) {
    updateAge(page.root.querySelector("#age"));
    if (current === home) cat = startCat(page.root);
  } else {
    gallery = await prepareGallery(page.root);
    if (current === personal) gallery.enter();
  }
}

async function transitionHeader(returning) {
  const signature = home.root.querySelector(".signature");
  const logo = signature.getBoundingClientRect();
  const destination = personal.root.querySelector(".signature").getBoundingClientRect();
  const back = personal.root.querySelector(".section-link");
  const target = back.getBoundingClientRect();
  const navigation = home.root.querySelector("nav");
  const links = navigation.getBoundingClientRect();
  const animations = [];
  const timeline = 525;

  function play(element, frames, duration, delay = 0) {
    animations.push(element.animate(frames, {
      duration, delay: returning ? timeline-duration-delay : delay,
      direction: returning ? "reverse" : "normal",
      fill: "both", easing: "cubic-bezier(.55,0,.2,1)"
    }));
  }

  play(home.root.querySelector(".profile"), [{ opacity:1 }, { opacity:0 }], 210);
  const dx = destination.left-logo.left;
  const dy = destination.top-logo.top+(destination.height-logo.height)/2;
  // When the links wrap below the signature, let them clear its path first.
  const delay = links.top >= logo.bottom - 1 ? 95 : 0;
  play(signature, [{ transform:"none" }, { transform:`translate(${dx}px,${dy}px)` }], 490-delay, delay);

  // Keep the spacing proportional so the links never cross one another.
  const x = target.left-links.left+(target.width-links.width)/2;
  const y = target.top-links.top+(target.height-links.height)/2;
  play(navigation, [
    { transform:"translate(0,0) scale(1)", opacity:1 },
    { opacity:.8, offset:.38 },
    { opacity:0, offset:.86 },
    { transform:`translate(${x}px,${y}px) scale(.08)`, opacity:0 }
  ], 455);
  play(back, [
    { transform:"scale(.55)", opacity:0 },
    { transform:"scale(1)", opacity:1 }
  ], 270, 255);

  await Promise.all(animations.map(animation => animation.finished));
  animations.forEach(animation => animation.cancel());
}

async function switchPage(next) {
  const returning = next === home;
  const keyboard = document.activeElement?.matches(":focus-visible");
  current.root.inert = true;
  if (returning) await gallery.exit();

  // Mount and apply the initial keyframes in the same frame. Only one
  // signature is visible throughout the entire handoff.
  document.body.classList.add("switching");
  next.root.inert = true;
  next.root.hidden = false;
  if (returning) {
    if (cat) cat.position();
    else cat = startCat(home.root);
  }
  if (!reduced.matches && Element.prototype.animate) await transitionHeader(returning);

  current.root.hidden = true;
  document.body.classList.remove("switching");
  next.root.inert = false;
  current = next;
  document.title = next.title;
  description.content = next.description;
  if (returning) cat.resume();
  else gallery.enter();
  if (keyboard) next.root.querySelector(".section-link").focus({preventScroll:true});
}

function pageForURL() {
  return location.pathname === personal.url.pathname ? personal : home;
}

const ready = Promise.all([prepare(home), prepare(personal)]).then(() => true, () => false);

async function followLocation() {
  if (changing) return;
  changing = true;
  // If preloading failed, let the browser load the requested page normally.
  if (!await ready) return location.reload();
  // Back or Forward can change the requested destination during an animation.
  while (current !== pageForURL()) await switchPage(pageForURL());
  changing = false;
}

document.addEventListener("click", event => {
  const link = event.target.closest(".site-header .section-link, .personal-page .signature");
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (changing) return;
  history.pushState(null, "", link.href);
  followLocation();
});
window.addEventListener("popstate", followLocation);
