/**
 * @file All three paintings are canon. Each visit picks one at random,
 * like a small slip of its own.
 */
const paintings = [
  '/assets/backgrounds/one-world-three-eras.jpg',
  '/assets/backgrounds/the-watchtower-remembers.jpg',
  '/assets/backgrounds/the-torn-sky.jpg',
];

/** Apply one painting to the decorative layer for this page load.
 * @param {HTMLElement} layer The backdrop behind the canvas and title UI.
 */
export function initBackdrop(layer) {
  // Choose once without remembering earlier visits; repeats are intentional.
  const index = Math.floor(Math.random() * paintings.length);
  layer.style.backgroundImage = `url("${paintings[index]}")`;
}
