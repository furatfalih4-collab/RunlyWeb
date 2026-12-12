import { randomInt } from 'node:crypto';
import { one } from './db.js';

const colors = (
  'Amber Aqua Azure Blue Bronze Coral Cream Cyan Emerald Gold Green Indigo Ivory Jade Lavender ' +
  'Lilac Lime Magenta Mint Navy Ochre Olive Orange Peach Pearl Pink Plum Purple Red Rose Ruby ' +
  'Sage Silver Sky Slate Teal Violet White Yellow'
).split(' ');
const animals = (
  'Alpaca Antelope Badger Bear Beaver Bison Bobcat Butterfly Camel Capybara Cat Cheetah Chipmunk ' +
  'Condor Coyote Crane Deer Dolphin Dove Dragonfly Duck Eagle Echidna Elk Falcon Ferret Finch ' +
  'Flamingo Fox Frog Gecko Giraffe Goat Goose Hamster Hare Hawk Hedgehog Heron Hippo Ibex ' +
  'Iguana Jaguar Kangaroo Kingfisher Kiwi Koala Lemur Leopard Lion Llama Lynx Macaw Magpie ' +
  'Marmot Meerkat Mink Moose Newt Ocelot Octopus Orca Otter Owl Panda Parrot Pelican Penguin ' +
  'Pika Puffin Quail Rabbit Raccoon Raven Robin Seal Seahorse Shrike Sloth Sparrow Squirrel ' +
  'Stork Swan Tapir Tiger Toucan Turtle Vole Walrus Weasel Whale Wombat Wren Yak Zebra'
).split(' ');

export function assignWaitlistAlias(position: number): string | undefined {
  for (let attempt = 0; attempt <= 16; attempt++) {
    const pair = colors[randomInt(colors.length)] + ' ' + animals[randomInt(animals.length)];
    // The position suffix keeps the fallback unique as the number of occupied pairs grows.
    const candidate = attempt === 16 ? pair + ' ' + position : pair;
    const assigned = one<{ name: string }>(
      `INSERT INTO waitlist_aliases(position,name)
       SELECT position,? FROM waitlist WHERE position=?
       ON CONFLICT DO NOTHING RETURNING name`,
      candidate,
      position,
    );
    if (assigned) return assigned.name;
    const existing = one<{ name: string }>(
      'SELECT name FROM waitlist_aliases WHERE position=?',
      position,
    );
    if (existing) return existing.name;
  }
}
