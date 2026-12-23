const hero = document.querySelector('#hero');
const motion = document.querySelector('#motion');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let autoPlayHero = !reducedMotion;
let heroVisible = false;
hero.muted = true;
hero.autoplay = autoPlayHero;

function syncHero() {
  if (!autoPlayHero || !heroVisible || document.hidden) {
    hero.pause();
  } else if (hero.paused) {
    hero.play().catch(showPlaybackState);
  }
}

function showPlaybackState() {
  motion.textContent = hero.paused ? '▶' : 'Ⅱ';
  motion.setAttribute('aria-label', hero.paused ? 'Play background video' : 'Pause background video');
}

hero.addEventListener('play', showPlaybackState);
hero.addEventListener('pause', showPlaybackState);
motion.addEventListener('click', () => {
  autoPlayHero = hero.paused;
  syncHero();
});
showPlaybackState();

new IntersectionObserver(([entry]) => {
  heroVisible = entry.isIntersecting;
  syncHero();
}).observe(hero);
document.addEventListener('visibilitychange', syncHero);
window.addEventListener('pageshow', syncHero);
hero.addEventListener('canplay', syncHero);
// Retry a blocked start on interaction, without overriding a manual pause.
document.addEventListener('click', event => {
  if (!motion.contains(event.target)) syncHero();
});

const playback = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const video = entry.target;
    if (entry.intersectionRatio < 0.15) video.pause();
    else if (!reducedMotion) video.play().catch(() => {});
  }
}, { threshold: 0.15 });
// Give the header video bandwidth before preloading the demo carousel.
const preloadDemos = new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  document.querySelectorAll('.videos video').forEach(video => {
    video.preload = 'metadata';
  });
  observer.disconnect();
}, { rootMargin: '600px 0px' });
preloadDemos.observe(document.querySelector('.videos'));

const links = document.querySelectorAll('nav a[href^="#"]');
function markSection() {
  const current = [...links].reverse().find(link =>
    document.querySelector(link.hash).getBoundingClientRect().top <= 95
  );
  links.forEach(link => link.classList.toggle('active', link === current));
}
window.addEventListener('scroll', markSection, { passive: true });
markSection();

const track = document.querySelector('.videos');
const slides = [...track.children];
const positions = document.querySelector('.positions');
const count = slides.length;
let position = 0;
let target = 0;
let animation;
let gesture;

function wrap(value) {
  return ((value % count) + count) % count;
}

// Keep each slide on the closest side of the active card, including across the loop.
function draw(value) {
  position = value;
  slides.forEach((slide, index) => {
    const offset = wrap(index - position + count / 2) - count / 2;
    const distance = Math.abs(offset);
    const active = distance < 0.5;
    slide.style.transform = `translateX(${offset * 78}%) scale(${1 - distance * 0.18})`;
    slide.style.opacity = Math.max(0, 1 - distance * 0.54);
    slide.style.zIndex = Math.round(10 - distance * 4);
    slide.style.visibility = distance >= 1.8 ? 'hidden' : 'visible';
    if (slide.getAttribute('aria-hidden') !== String(!active)) {
      slide.setAttribute('aria-hidden', !active);
      const video = slide.querySelector('video');
      video.controls = active;
      if (active) {
        playback.observe(video);
      } else {
        playback.unobserve(video);
        video.pause();
        video.muted = true;
      }
      positions.children[index].setAttribute('aria-current', active);
    }
  });
}

function glideTo(next) {
  cancelAnimationFrame(animation);
  target = next;
  if (reducedMotion) return draw(next);
  const from = position;
  const start = performance.now();
  function step(now) {
    const progress = Math.max(0, Math.min(1, (now - start) / 520));
    draw(from + (next - from) * (1 - (1 - progress) ** 3));
    if (progress < 1) animation = requestAnimationFrame(step);
  }
  animation = requestAnimationFrame(step);
}

slides.forEach((slide, index) => {
  const dot = document.createElement('button');
  dot.setAttribute('aria-label', 'Show ' + slide.querySelector('video').getAttribute('aria-label'));
  dot.addEventListener('click', () => {
    const half = Math.floor(count / 2);
    glideTo(target + wrap(index - target + half) - half);
  });
  positions.append(dot);
});
draw(0);

document.querySelector('.previous').addEventListener('click', () => glideTo(target - 1));
document.querySelector('.next').addEventListener('click', () => glideTo(target + 1));
track.addEventListener('keydown', event => {
  if (event.target !== track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  glideTo(target + (event.key === 'ArrowLeft' ? -1 : 1));
});

track.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  // Leave the native media control bar available for seeking and volume.
  if (event.target.matches('video') && event.clientY > event.target.getBoundingClientRect().bottom - 52) return;
  const side = event.target.closest('figure[aria-hidden=true]');
  gesture = { id: event.pointerId, x: event.clientX, side, dragging: false };
});
track.addEventListener('pointermove', event => {
  if (event.pointerId !== gesture?.id) return;
  const dx = event.clientX - gesture.x;
  if (!gesture.dragging) {
    if (Math.abs(dx) < 6) return;
    cancelAnimationFrame(animation);
    gesture.start = position;
    gesture.dragging = true;
    track.setPointerCapture(event.pointerId);
    track.classList.add('dragging');
  }
  draw(gesture.start - dx / (slides[0].offsetWidth * .78));
});

function release(event) {
  if (event.pointerId !== gesture?.id) return;
  const { dragging, start, side } = gesture;
  gesture = null;
  track.classList.remove('dragging');
  if (dragging) {
    const delta = position - start;
    const nudge = Math.abs(delta) > .15 ? Math.sign(delta) * .35 : 0;
    glideTo(Math.round(position + nudge));
  } else if (side && event.type === 'pointerup') {
    positions.children[slides.indexOf(side)].click();
  }
}
window.addEventListener('pointerup', release);
window.addEventListener('pointercancel', release);

let lastSwipe = 0;
track.addEventListener('wheel', event => {
  if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  event.preventDefault();
  if (Math.abs(event.deltaX) > 6 && performance.now() - lastSwipe > 550) {
    lastSwipe = performance.now();
    glideTo(target + Math.sign(event.deltaX));
  }
}, { passive: false });
