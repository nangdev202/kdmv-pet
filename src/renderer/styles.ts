// Seventy ready-made looks. They dress whichever pet is chosen.
// Used by the window and the main process.

(() => {
  // One per line: id | name | colour | second colour | pattern | surface | shape | accessory | effect
  // The ninjas add: headband and scarf colour | gear carried on the back
  const GROUPS = {
    Ninja: `
      nightblade|Night Blade|#8f98c4|#565f8f|fade|smooth|normal|ninja|none|#252a41|katana
      crimsonfox|Crimson Fox|#ffa15c|#fff1dc|halves|fur|slim|ninja|fire|#c9323f|twin
      frostfang|Frost Fang|#cfeaff|#8cc4f2|speckle|fur|normal|ninja|sparkles|#2f6fb5|kunai
      leafwhisper|Leaf Whisper|#a5d98a|#5f9c55|spots|fur|normal|ninja|none|#2f5d3a|shuriken
      thunderpaw|Thunder Paw|#ffe36b|#ffb52e|stripes|fur|chubby|ninja|electric|#3b3550|twin
      tidewalker|Tide Walker|#8fdbe0|#3f9fc4|bands|smooth|slim|ninja|bubbles|#14506b|staff
      sandviper|Sand Viper|#e8cb94|#b98a52|bands|smooth|slim|ninja|none|#7a5330|kunai
      emberclaw|Ember Claw|#f27a5e|#ffd25a|fade|glow|normal|ninja|fire|#3a2430|katana
      moonpetal|Moon Petal|#ffcadd|#f0e6ff|fade|fur|slim|ninja|hearts|#8c4a78|fan
      stonebear|Stone Bear|#bfc3cc|#8a8f9c|speckle|smooth|chubby|ninja|none|#5a4636|staff
      shadowsmoke|Shadow Smoke|#a9a2bd|#6b6485|swirl|jelly|normal|ninja|bubbles|#2b2638|shuriken
      ironmantis|Iron Mantis|#b6d6c4|#7fae98|fade|metal|slim|ninja|none|#27473c|twin
      goldencrane|Golden Crane|#ffe9a8|#ffffff|fade|metal|normal|ninja|sparkles|#b8323a|fan
      voidstar|Void Star|#9d8ae6|#e6dcff|speckle|glow|normal|ninja|stars|#241c4f|shuriken
      bamboomonk|Bamboo Monk|#d5ec9a|#8fb45a|stripes|fur|chubby|ninja|notes|#8a5a2b|staff
      neonghost|Neon Ghost|#8ff5e0|#ff8fd8|halves|glow|slim|ninja|electric|#1f2a44|katana
      snowlotus|Snow Lotus|#f7f7fc|#ffd6e4|spots|fur|normal|ninja|sparkles|#d8577f|fan
      koiblade|Koi Blade|#ffffff|#ff8a4c|spots|glossy|normal|ninja|bubbles|#1f3f66|katana
      dragonscale|Dragon Scale|#6fd3a0|#ffd25a|speckle|metal|chubby|ninja|fire|#7a1f2b|twin
      rainbowkage|Rainbow Shade|#ff8fa3|#7fd0ff|rainbow|glossy|normal|ninja|rainbow|#2d3142|shuriken`,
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

  const KEYS = ['id', 'name', 'color', 'second', 'pattern', 'surface', 'build', 'accessory', 'effect', 'cloth', 'gear'];
  const STYLES: PetStyle[] = Object.entries(GROUPS).flatMap(([group, lines]) => lines.trim().split('\n').map((line) => ({
    group,
    ...Object.fromEntries(line.trim().split('|').map((value, i) => [KEYS[i], value])),
  } as PetStyle)));

  const findStyle = (id) => STYLES.find((style) => style.id === id);

  if (typeof module !== 'undefined') module.exports = { STYLES, findStyle };
  else Object.assign(window, { STYLES, findStyle });
})();
