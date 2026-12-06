/**
 * @file All three paintings are canon. By default each visit picks one at random,
 * like a small slip of its own.
 */
const paintings = [
  '/assets/backgrounds/one-world-three-eras.jpg',
  '/assets/backgrounds/the-watchtower-remembers.jpg',
  '/assets/backgrounds/the-torn-sky.jpg',
];

/** Apply one painting to the decorative layer for this page load.
 * @param {HTMLElement} layer The backdrop behind the title UI.
 * @param {string} [preference="random"] Painting filename stem, or random.
 * @returns {string} Background image value, reusable when switching back to Random.
 */
export function initBackdrop(layer, preference = "random") {
  // Choose once without remembering earlier visits; repeats are intentional.
  const painting = paintings.find((path) => path.endsWith(`/${preference}.jpg`))
    ?? paintings[Math.floor(Math.random() * paintings.length)];
  layer.style.backgroundImage = `url("${painting}")`;
  return layer.style.backgroundImage;
}
