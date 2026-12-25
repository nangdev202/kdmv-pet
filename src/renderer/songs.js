// Songs the pet can sing. All but its own little tune are traditional and free for anyone to use.
// Used by the window and the main process.

(() => {
  // Each line is [words, notes, what the voice says on each note]. A note is a pitch and, after ":", its length in beats (1 if left out).
  // Small letters are below middle range, a ' is above it.
  // id: [menu label, seconds per beat, is it for Christmas, lines]
  const SONGS = {
    // In Khmer: our own simple words to familiar tunes. Their ids start with "km".
    kmchristmas: ['🎄 ជូនពរបុណ្យណូអែល', 0.4, true, [
      ['យើងជូនពររីករាយបុណ្យណូអែល', 'g C C:0.5 D:0.5 C:0.5 b:0.5 a a', 'យើង ជូន ពរ រីក រាយ បុណ្យ ណូ អែល'],
      ['យើងជូនពររីករាយបុណ្យណូអែល', 'a D D:0.5 E:0.5 D:0.5 C:0.5 b g', 'យើង ជូន ពរ រីក រាយ បុណ្យ ណូ អែល'],
      ['និងឆ្នាំថ្មីរីករាយណា', 'g:0.5 g:0.5 a D b C:3', 'និង ឆ្នាំ ថ្មី រីក រាយ ណា'],
    ]],
    kmbirthday: ['🎂 រីករាយថ្ងៃកំណើត', 0.45, false, [
      ['រីករាយថ្ងៃកំណើតអ្នក', 'C:0.75 C:0.25 D C F E:2', 'រីក រាយ ថ្ងៃ កំ ណើត អ្នក'],
      ['រីករាយថ្ងៃកំណើតអ្នក', 'C:0.75 C:0.25 D C G F:2', 'រីក រាយ ថ្ងៃ កំ ណើត អ្នក'],
      ['រីករាយថ្ងៃកំណើតមិត្តខ្ញុំ', "C:0.75 C:0.25 C' A F E D", 'រីក រាយ ថ្ងៃ កំ ណើត មិត្ត ខ្ញុំ'],
      ['រីករាយថ្ងៃកំណើតអ្នក', 'Bb:0.75 Bb:0.25 A F G F:3', 'រីក រាយ ថ្ងៃ កំ ណើត អ្នក'],
    ]],
    kmstar: ['⭐ ផ្កាយតូច', 0.42, false, [
      ['ផ្កាយតូចតូចភ្លឺចែងចាំងណា', 'C C G G A A G:2', 'ផ្កាយ តូច តូច ភ្លឺ ចែង ចាំង ណា'],
      ['ខ្ញុំចូលចិត្តមើលអ្នករាល់យប់', 'F F E E D D C:2', 'ខ្ញុំ ចូល ចិត្ត មើល អ្នក រាល់ យប់'],
    ]],
    jingle: ['🔔 Jingle Bells', 0.28, true, [
      ['Jingle bells, jingle bells,', 'E E E:2 E E E:2', "jin gul bells jin gul bells"],
      ['Jingle all the way!', 'E G C:1.5 D:0.5 E:4', "jin gul all the way"],
      ['Oh, what fun it is to ride', 'F F F:1.5 F:0.5 F E E E:0.5 E:0.5', "oh what fun it is to ride in a"],
      ['In a one-horse open sleigh!', 'E D D E D:2 G:2', "wun horse oh pen sleigh hey"],
    ]],
    merry: ['🎄 We Wish You a Merry Christmas', 0.36, true, [
      ['We wish you a merry Christmas,', 'g C C:0.5 D:0.5 C:0.5 b:0.5 a a', "we wish you a mare ee kris mus"],
      ['We wish you a merry Christmas,', 'a D D:0.5 E:0.5 D:0.5 C:0.5 b g', "we wish you a mare ee kris mus"],
      ['We wish you a merry Christmas,', 'g E E:0.5 F:0.5 E:0.5 D:0.5 C a', "we wish you a mare ee kris mus"],
      ['And a happy New Year!', 'g:0.5 g:0.5 a D b C:3', "and a hap ee new year"],
    ]],
    silent: ['🌟 Silent Night', 0.42, true, [
      ['Silent night,', 'G:1.5 A:0.5 G E:3', "sigh uh lent night"],
      ['Holy night,', 'G:1.5 A:0.5 G E:3', "hoe uh lee night"],
      ['All is calm,', "D':2 D' B:3", "all is calm"],
      ['All is bright.', "C':2 C' G:3", "all is bright"],
    ]],
    deck: ['🎀 Deck the Halls', 0.34, true, [
      ['Deck the halls with boughs of holly,', 'G:1.5 F:0.5 E D C D E C', "deck the halls with bows of hah lee"],
      ['Fa la la la la, la la la la!', 'D:0.5 E:0.5 F:0.5 D:0.5 E:1.5 D:0.5 C b C:2', "fah la la la la la la la la"],
    ]],
    joy: ['🎁 Joy to the World', 0.42, true, [
      ['Joy to the world,', "C':2 B:1.5 A:0.5 G:3", "joy to the world"],
      ['the Lord is come!', 'F E:2 D:2 C:4', "the lord is come"],
    ]],
    tree: ['🌲 O Christmas Tree', 0.45, true, [
      ['O Christmas tree, O Christmas tree,', 'C F:0.75 F:0.25 F G A:0.75 A:0.25 A:1.5', "oh kris mus tree oh kris mus tree"],
      ['How lovely are your branches!', 'A:0.5 G:0.5 A:0.5 H:1.5 E:0.5 G:0.5 F:2', "how luv lee are your bran chez"],
    ]],
    king: ['👑 Good King Wenceslas', 0.38, true, [
      ['Good King Wenceslas looked out', 'g g g a g g d:2', "good king wen sis lass looked out"],
      ['On the feast of Stephen', 'e d e fs g:2 g:2', "on the feast of stee ven"],
    ]],
    birthday: ['🎂 Happy Birthday', 0.42, false, [
      ['Happy birthday to you,', 'C:0.75 C:0.25 D C F E:2', "hap ee birth day to you"],
      ['Happy birthday to you,', 'C:0.75 C:0.25 D C G F:2', "hap ee birth day to you"],
      ['Happy birthday, dear friend,', "C:0.75 C:0.25 C' A F E D", "hap ee birth day deer friend friend"],
      ['Happy birthday to you!', 'Bb:0.75 Bb:0.25 A F G F:3', "hap ee birth day to you"],
    ]],
    twinkle: ['⭐ Twinkle, Twinkle', 0.36, false, [
      ['Twinkle, twinkle, little star,', 'C C G G A A G:2', "twin kul twin kul lit ul star"],
      ['How I wonder what you are!', 'F F E E D D C:2', "how eye won der what you are"],
    ]],
    mary: ['🐑 Mary Had a Little Lamb', 0.32, false, [
      ['Mary had a little lamb,', 'E D C D E E E:2', "mare ee had a lit ul lamb"],
      ['little lamb, little lamb,', 'D D D:2 E G G:2', "lit ul lamb lit ul lamb"],
      ['Mary had a little lamb,', 'E D C D E E E E', "mare ee had a lit ul lamb its"],
      ['its fleece was white as snow.', 'D D E D C:4', "fleece was white as snow"],
    ]],
    row: ['🚣 Row Your Boat', 0.42, false, [
      ['Row, row, row your boat,', 'C:1.5 C:1.5 C D:0.5 E:1.5', "row row row your boat"],
      ['gently down the stream.', 'E D:0.5 E F:0.5 G:3', "jent lee down the stream"],
      ['Merrily, merrily, merrily, merrily,', "C':0.5 C':0.5 C':0.5 G:0.5 G:0.5 G:0.5 E:0.5 E:0.5 E:0.5 C:0.5 C:0.5 C:0.5", "mare ih lee mare ih lee mare ih lee mare ih lee"],
      ['life is but a dream.', 'G F:0.5 E D:0.5 C:3', "life is but a dream"],
    ]],
    sleeping: ['😴 Are You Sleeping', 0.32, false, [
      ['Are you sleeping, are you sleeping,', 'C D E C C D E C', "are you slee ping are you slee ping"],
      ['Brother John, Brother John?', 'E F G:2 E F G:2', "bruh ther john bruh ther john"],
      ['Morning bells are ringing,', 'G:0.5 A:0.5 G:0.5 F:0.5 E C', "morn ing bells are ring ing"],
      ['ding, ding, dong!', 'C g C:2', "ding ding dong"],
    ]],
    london: ['🌉 London Bridge', 0.34, false, [
      ['London Bridge is falling down,', 'G:1.5 A:0.5 G F E F G:2', "lun dun bridge is fall ing down"],
      ['falling down, falling down,', 'D E F:2 E F G:2', "fall ing down fall ing down"],
      ['London Bridge is falling down,', 'G:1.5 A:0.5 G F E F G:2', "lun dun bridge is fall ing down"],
      ['my fair lady!', 'D:2 G:2 E C:3', "my fair lay dee"],
    ]],
    farm: ['🚜 Old MacDonald', 0.34, false, [
      ['Old MacDonald had a farm,', 'C C C g a a g:2', "old mack don uld had a farm"],
      ['E-I-E-I-O!', 'E E D D C:3', "ee eye ee eye oh"],
    ]],
    ode: ['🎻 Ode to Joy', 0.34, false, [
      ['Joyful, joyful, we adore Thee,', 'E E F G G F E D', "joy ful joy ful we a door thee"],
      ['God of glory, Lord of love;', 'C C D E E:1.5 D:0.5 D:2', "god of glo ree lord of luv"],
      ['Hearts unfold like flowers before Thee,', 'E E F G G F E D', "harts un fold like flowers bee for thee"],
      ['opening to the sun above.', 'C C D E D:1.5 C:0.5 C:2', "ope ning to the sun uh buv"],
    ]],
    newyear: ['🎆 Auld Lang Syne', 0.42, false, [
      ['Should auld acquaintance be forgot,', 'C F:1.5 F:0.5 F A G:1.5 F:0.5 G A', "should old uh kwain tence bee for got got"],
      ['and never brought to mind?', "F:1.5 F:0.5 A C' D':3", "nev er brought to mind"],
    ]],
    little: ['🌱 My little song', 0.3, false, [
      ['La la, la la laaa,', 'E G A:2 G E D:2', "la la la la la la"],
      ['La la la la laaa!', "E G A B C':2 A G E D C:3", "la la la la la la la la la la"],
    ]],
  };

  const HZ = { c: 262, d: 294, e: 330, fs: 370, H: 932, g: 392, a: 440, Bb: 466, b: 494, C: 523, D: 587, E: 659, F: 698, G: 784, A: 880, B: 988, "C'": 1047, "D'": 1175 };

  // The words with the moment each line starts, every note to play, and how long it all takes.
  function arrange(id) {
    const [, beat, , lines] = SONGS[id];
    let at = 0;
    const words = [];
    const notes = [];
    for (const [text, line, said] of lines) {
      words.push([at, text]);
      const syllables = said.split(' ');
      for (const [i, note] of line.split(' ').entries()) {
        const [pitch, beats = 1] = note.split(':');
        notes.push([at, beats * beat * 0.92, HZ[pitch], syllables[i]]);
        at += beats * beat;
      }
    }
    return { words, notes, seconds: at };
  }

  const CHRISTMAS = Object.keys(SONGS).filter((id) => SONGS[id][2]);

  if (typeof module !== 'undefined') module.exports = { SONGS, CHRISTMAS, arrange };
  else Object.assign(window, { SONGS, CHRISTMAS, arrange });
})();
