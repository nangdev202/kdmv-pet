// Songs the pet can sing. All but its own little tune are traditional and free for anyone to use.
// Used by the window and the main process.

(() => {
  // Each line is [words, notes]. A note is a pitch and, after ":", its length in beats (1 if left out).
  // Small letters are below middle range, a ' is above it.
  // id: [menu label, seconds per beat, is it for Christmas, lines]
  const SONGS = {
    jingle: ['🔔 Jingle Bells', 0.28, true, [
      ['Jingle bells, jingle bells,', 'E E E:2 E E E:2'],
      ['Jingle all the way!', 'E G C:1.5 D:0.5 E:4'],
      ['Oh, what fun it is to ride', 'F F F:1.5 F:0.5 F E E E:0.5 E:0.5'],
      ['In a one-horse open sleigh!', 'E D D E D:2 G:2'],
    ]],
    merry: ['🎄 We Wish You a Merry Christmas', 0.36, true, [
      ['We wish you a merry Christmas,', 'g C C:0.5 D:0.5 C:0.5 b:0.5 a a'],
      ['We wish you a merry Christmas,', 'a D D:0.5 E:0.5 D:0.5 C:0.5 b g'],
      ['We wish you a merry Christmas,', 'g E E:0.5 F:0.5 E:0.5 D:0.5 C a'],
      ['And a happy New Year!', 'g:0.5 g:0.5 a D b C:3'],
    ]],
    silent: ['🌟 Silent Night', 0.42, true, [
      ['Silent night,', 'G:1.5 A:0.5 G E:3'],
      ['Holy night,', 'G:1.5 A:0.5 G E:3'],
      ['All is calm,', "D':2 D' B:3"],
      ['All is bright.', "C':2 C' G:3"],
    ]],
    deck: ['🎀 Deck the Halls', 0.34, true, [
      ['Deck the halls with boughs of holly,', 'G:1.5 F:0.5 E D C D E C'],
      ['Fa la la la la, la la la la!', 'D:0.5 E:0.5 F:0.5 D:0.5 E:1.5 D:0.5 C b C:2'],
    ]],
    joy: ['🎁 Joy to the World', 0.42, true, [
      ['Joy to the world,', "C':2 B:1.5 A:0.5 G:3"],
      ['the Lord is come!', 'F E:2 D:2 C:4'],
    ]],
    tree: ['🌲 O Christmas Tree', 0.45, true, [
      ['O Christmas tree, O Christmas tree,', 'C F:0.75 F:0.25 F G A:0.75 A:0.25 A:1.5'],
      ['How lovely are your branches!', 'A:0.5 G:0.5 A:0.5 H:1.5 E:0.5 G:0.5 F:2'],
    ]],
    king: ['👑 Good King Wenceslas', 0.38, true, [
      ['Good King Wenceslas looked out', 'g g g a g g d:2'],
      ['On the feast of Stephen', 'e d e fs g:2 g:2'],
    ]],
    birthday: ['🎂 Happy Birthday', 0.42, false, [
      ['Happy birthday to you,', 'C:0.75 C:0.25 D C F E:2'],
      ['Happy birthday to you,', 'C:0.75 C:0.25 D C G F:2'],
      ['Happy birthday, dear friend,', "C:0.75 C:0.25 C' A F E D"],
      ['Happy birthday to you!', 'Bb:0.75 Bb:0.25 A F G F:3'],
    ]],
    twinkle: ['⭐ Twinkle, Twinkle', 0.36, false, [
      ['Twinkle, twinkle, little star,', 'C C G G A A G:2'],
      ['How I wonder what you are!', 'F F E E D D C:2'],
    ]],
    mary: ['🐑 Mary Had a Little Lamb', 0.32, false, [
      ['Mary had a little lamb,', 'E D C D E E E:2'],
      ['little lamb, little lamb,', 'D D D:2 E G G:2'],
      ['Mary had a little lamb,', 'E D C D E E E E'],
      ['its fleece was white as snow.', 'D D E D C:4'],
    ]],
    row: ['🚣 Row Your Boat', 0.42, false, [
      ['Row, row, row your boat,', 'C:1.5 C:1.5 C D:0.5 E:1.5'],
      ['gently down the stream.', 'E D:0.5 E F:0.5 G:3'],
      ['Merrily, merrily, merrily, merrily,', "C':0.5 C':0.5 C':0.5 G:0.5 G:0.5 G:0.5 E:0.5 E:0.5 E:0.5 C:0.5 C:0.5 C:0.5"],
      ['life is but a dream.', 'G F:0.5 E D:0.5 C:3'],
    ]],
    sleeping: ['😴 Are You Sleeping', 0.32, false, [
      ['Are you sleeping, are you sleeping,', 'C D E C C D E C'],
      ['Brother John, Brother John?', 'E F G:2 E F G:2'],
      ['Morning bells are ringing,', 'G:0.5 A:0.5 G:0.5 F:0.5 E C'],
      ['ding, ding, dong!', 'C g C:2'],
    ]],
    london: ['🌉 London Bridge', 0.34, false, [
      ['London Bridge is falling down,', 'G:1.5 A:0.5 G F E F G:2'],
      ['falling down, falling down,', 'D E F:2 E F G:2'],
      ['London Bridge is falling down,', 'G:1.5 A:0.5 G F E F G:2'],
      ['my fair lady!', 'D:2 G:2 E C:3'],
    ]],
    farm: ['🚜 Old MacDonald', 0.34, false, [
      ['Old MacDonald had a farm,', 'C C C g a a g:2'],
      ['E-I-E-I-O!', 'E E D D C:3'],
    ]],
    ode: ['🎻 Ode to Joy', 0.34, false, [
      ['Joyful, joyful, we adore Thee,', 'E E F G G F E D'],
      ['God of glory, Lord of love;', 'C C D E E:1.5 D:0.5 D:2'],
      ['Hearts unfold like flowers before Thee,', 'E E F G G F E D'],
      ['opening to the sun above.', 'C C D E D:1.5 C:0.5 C:2'],
    ]],
    newyear: ['🎆 Auld Lang Syne', 0.42, false, [
      ['Should auld acquaintance be forgot,', 'C F:1.5 F:0.5 F A G:1.5 F:0.5 G A'],
      ['and never brought to mind?', "F:1.5 F:0.5 A C' D':3"],
    ]],
    little: ['🌱 My little song', 0.3, false, [
      ['La la, la la laaa,', 'E G A:2 G E D:2'],
      ['La la la la laaa!', "E G A B C':2 A G E D C:3"],
    ]],
  };

  const HZ = { c: 262, d: 294, e: 330, fs: 370, H: 932, g: 392, a: 440, Bb: 466, b: 494, C: 523, D: 587, E: 659, F: 698, G: 784, A: 880, B: 988, "C'": 1047, "D'": 1175 };

  // The words with the moment each line starts, every note to play, and how long it all takes.
  function arrange(id) {
    const [, beat, , lines] = SONGS[id];
    let at = 0;
    const words = [];
    const notes = [];
    for (const [text, line] of lines) {
      words.push([at, text]);
      for (const note of line.split(' ')) {
        const [pitch, beats = 1] = note.split(':');
        notes.push([at, beats * beat * 0.92, HZ[pitch]]);
        at += beats * beat;
      }
    }
    return { words, notes, seconds: at };
  }

  const CHRISTMAS = Object.keys(SONGS).filter((id) => SONGS[id][2]);

  if (typeof module !== 'undefined') module.exports = { SONGS, CHRISTMAS, arrange };
  else Object.assign(window, { SONGS, CHRISTMAS, arrange });
})();
