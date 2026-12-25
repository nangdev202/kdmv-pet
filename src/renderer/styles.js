// Fifty ready-made looks. They dress whichever pet is chosen.
// Used by the window and the main process.

(() => {
  // One per line: id | name | colour | second colour | pattern | surface | shape | accessory | effect
  const GROUPS = {
    'Soft and fluffy': `
      marshmallow|Marshmallow|#f4f0fa|#ffc9de|fade|fur|chubby|bow|none
      cottoncandy|Cotton Candy|#ffc2e0|#b9e2ff|halves|fur|chubby|none|bubbles
      peachfuzz|Peach Fuzz|#ffc9a8|#ffe9d6|fade|fur|normal|none|hearts
      lavender|Lavender Cloud|#d3c2fb|#f4efff|spots|fur|normal|bow|sparkles
      mintchip|Mint Chip|#b4ecce|#7a5a4a|speckle|fur|normal|none|none
      teddy|Teddy|#d9a875|#f3dcc0|fade|fur|chubby|bow|hearts
      snowball|Snowball|#f2f7ff|#bcd8ff|speckle|fur|chubby|headphones|sparkles
      butter|Butter Puff|#ffe58f|#fff6cf|fade|fur|chubby|none|none
      babyblue|Baby Blue|#b9dcff|#ffffff|spots|fur|slim|none|bubbles
      sakurapuff|Sakura Puff|#ffc4d6|#ff8fb1|speckle|fur|normal|bow|hearts`,
    Nature: `
      forest|Forest|#8fcf7a|#4f9a58|spots|fur|normal|none|none
      sunset|Sunset|#ffb36b|#f0739a|fade|smooth|normal|none|sparkles
      ocean|Ocean Wave|#7cc8f0|#3f8fd6|bands|smooth|normal|none|bubbles
      tiger|Little Tiger|#ffb14d|#6b4a3a|stripes|fur|normal|none|none
      ladybug|Ladybug|#ff6b6b|#3b3550|spots|glossy|chubby|none|none
      watermelon|Watermelon|#ff8a95|#6cc24a|fade|glossy|chubby|none|none
      autumn|Autumn Leaf|#e89a4f|#c4553a|speckle|fur|normal|hat|none
      bamboo|Bamboo|#cbe88a|#7fb04f|bands|smooth|slim|none|none
      volcano|Volcano|#8a6a74|#ff7a3d|fade|smooth|chubby|none|fire
      rainforest|Rainforest Frog|#63d39b|#ffd84d|spots|glossy|chubby|none|notes`,
    Sweets: `
      strawberry|Strawberry|#ff7d93|#fff0b8|speckle|glossy|normal|bow|hearts
      blueberry|Blueberry|#8ea2ee|#c6d2ff|fade|glossy|chubby|none|none
      lemondrop|Lemon Drop|#ffe45c|#fff8c4|fade|glossy|normal|none|sparkles
      bubblegum|Bubblegum|#ff9ed2|#ffd3ec|swirl|glossy|chubby|none|bubbles
      chocolate|Chocolate|#b0825f|#f2d7b6|swirl|glossy|normal|none|none
      candycane|Candy Cane|#fff4f4|#e8485a|stripes|glossy|slim|hat|sparkles
      donut|Sprinkle Donut|#f7a8c4|#7fd8ff|speckle|smooth|chubby|none|none
      jellygrape|Grape Jelly|#b994f5|#e3d2ff|fade|jelly|chubby|none|bubbles
      jellylime|Lime Jelly|#a6ea6a|#e6ffc4|fade|jelly|chubby|none|none
      rainbowpop|Rainbow Pop|#ff8fa3|#7fd0ff|rainbow|glossy|normal|hat|rainbow`,
    'Metal and gems': `
      gold|Golden|#ffcc4d|#fff0b0|fade|metal|normal|crown|sparkles
      silver|Silver|#d5dbe8|#ffffff|fade|metal|normal|crown|sparkles
      bronze|Bronze|#d8975f|#f0c49a|bands|metal|normal|none|none
      rosegold|Rose Gold|#f2b0a8|#ffe0d8|fade|metal|slim|bow|hearts
      ruby|Ruby|#f0516a|#ffa0ae|swirl|metal|normal|crown|sparkles
      emerald|Emerald|#4fd39a|#b6f5d6|swirl|metal|normal|crown|sparkles
      sapphire|Sapphire|#5f8ff0|#b0ccff|swirl|metal|normal|crown|sparkles
      amethyst|Amethyst|#b57cf0|#e2c4ff|speckle|metal|normal|wizard|sparkles
      robot|Robot|#b8c6d9|#5fe0e8|bands|metal|chubby|headphones|electric
      pearl|Pearl|#f6eef2|#cfe8f5|swirl|glossy|normal|bow|sparkles`,
    'Magic and night': `
      galaxy|Galaxy|#8d7ae0|#ffffff|speckle|glow|normal|wizard|stars
      neonpink|Neon Pink|#ff5fc0|#ffd0ef|fade|glow|slim|headphones|notes
      neonblue|Neon Blue|#4fd8ff|#d0f6ff|fade|glow|slim|headphones|electric
      toxic|Slime|#b4f53c|#efffb8|spots|jelly|chubby|none|bubbles
      ghost|Friendly Ghost|#e8eeff|#ffffff|fade|jelly|normal|none|sparkles
      phoenix|Phoenix|#ff8a3d|#ffe45c|fade|glow|normal|crown|fire
      aurora|Aurora|#6ee7c2|#b58cff|bands|glow|normal|none|stars
      unicorndream|Unicorn Dream|#ffd1ec|#bfe4ff|rainbow|fur|normal|crown|rainbow
      wizardnight|Night Wizard|#8c84c8|#ffd25a|speckle|smooth|normal|wizard|stars
      christmas|Christmas|#ff6b6b|#eefaf0|bands|fur|chubby|hat|notes`,
  };

  const KEYS = ['id', 'name', 'color', 'second', 'pattern', 'surface', 'build', 'accessory', 'effect'];
  const STYLES = Object.entries(GROUPS).flatMap(([group, lines]) => lines.trim().split('\n').map((line) => ({
    group,
    ...Object.fromEntries(line.trim().split('|').map((value, i) => [KEYS[i], value])),
  })));

  const findStyle = (id) => STYLES.find((style) => style.id === id);

  if (typeof module !== 'undefined') module.exports = { STYLES, findStyle };
  else Object.assign(window, { STYLES, findStyle });
})();
