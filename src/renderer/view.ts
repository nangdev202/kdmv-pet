// index.html serves two windows: the pet, and with ?view=weather the sheet of snow or rain over the
// screen. Only the chosen window's part of the page is kept, and only its scripts are loaded.
(() => {
  const weather = new URLSearchParams(location.search).get('view') === 'weather';
  for (const part of document.querySelectorAll(weather ? '#stack' : '#scene, #sky')) part.remove();

  const files = weather
    ? ['sky-cycle.js','reindeer-gait.js','cloud-motion.js','weather.js']
    : ['lip-sync.js','audio.js', 'pets.js', 'skills.js', 'songs.js', 'styles.js', 'music-mood.js', 'music.js', 'sfx.js', 'effects.js', 'renderer.js', 'pet3d.js'];
  for (const src of files) {
    // async = false keeps them running in this order. pet3d is an ES module.
    document.body.append(Object.assign(document.createElement('script'), { src, async: false, type: src === 'pet3d.js' ? 'module' : '' }));
  }
})();
