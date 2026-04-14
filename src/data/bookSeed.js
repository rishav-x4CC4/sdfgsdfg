const titlePartsA = [
  'Hidden',
  'Electric',
  'Midnight',
  'Open',
  'Quiet',
  'Northern',
  'Golden',
  'Infinite',
  'Restless',
  'Glass',
  'Future',
  'Ancient',
  'Luminous',
  'Urban',
  'Crimson',
  'Silent',
  'Parallel',
  'Emerald',
  'Velvet',
  'Brilliant',
];

const titlePartsB = [
  'Algorithms',
  'Archives',
  'Cities',
  'Mountains',
  'Systems',
  'Dreams',
  'Signals',
  'Voyages',
  'Kingdoms',
  'Experiments',
  'Libraries',
  'Maps',
  'Horizons',
  'Patterns',
  'Galaxies',
  'Rivers',
  'Machines',
  'Histories',
  'Echoes',
  'Worlds',
];

const titlePartsC = [
  'Handbook',
  'Atlas',
  'Chronicle',
  'Guide',
  'Manual',
  'Companion',
  'Review',
  'Notebook',
  'Digest',
  'Blueprint',
];

const authorFirst = [
  'Ava',
  'Noah',
  'Ivy',
  'Luca',
  'Mia',
  'Arjun',
  'Zara',
  'Ethan',
  'Nina',
  'Kai',
  'Leah',
  'Owen',
  'Mila',
  'Rohan',
  'Clara',
  'Hugo',
  'Anika',
  'Theo',
  'Sara',
  'Kabir',
];

const authorLast = [
  'Morgan',
  'Patel',
  'Singh',
  'Bennett',
  'Rivera',
  'Khan',
  'Murphy',
  'Shaw',
  'Brooks',
  'Turner',
  'Foster',
  'Reed',
  'Cole',
  'Parker',
  'Das',
  'Hughes',
  'Bailey',
  'Wright',
  'Mehta',
  'Lopez',
];

const categories = [
  'Technology',
  'Fiction',
  'Science',
  'History',
  'Business',
  'Design',
  'Psychology',
  'Education',
  'Biography',
  'Philosophy',
];

const languages = ['English', 'Hindi', 'Spanish', 'French', 'German'];
const formats = ['Hardcover', 'Paperback', 'Reference', 'eBook'];
const publishers = [
  'Northwind Press',
  'Blue Maple Books',
  'Signal House',
  'Pioneer Publishing',
  'Redwood Editions',
  'Summit Ink',
  'Orbit Shelf',
  'Marina Paperworks',
];

const shelves = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2', 'E1', 'E2'];

const computeIsbn13 = (body) => {
  const digits = body.split('').map(Number);
  const checksum = digits.reduce(
    (sum, digit, index) => sum + digit * (index % 2 === 0 ? 1 : 3),
    0,
  );
  const checkDigit = (10 - (checksum % 10)) % 10;
  return `${body}${checkDigit}`;
};

export const generateBookSeeds = (count = 1000, offset = 0) =>
  Array.from({ length: count }, (_, rawIndex) => {
    const index = rawIndex + offset;
    const title = `${titlePartsA[index % titlePartsA.length]} ${
      titlePartsB[Math.floor(index / titlePartsA.length) % titlePartsB.length]
    } ${
      titlePartsC[
        Math.floor(index / (titlePartsA.length * titlePartsB.length)) %
          titlePartsC.length
      ]
    }`;
    const author = `${authorFirst[(index * 3) % authorFirst.length]} ${
      authorLast[(index * 5) % authorLast.length]
    }`;
    const copiesTotal = 2 + (index % 7);
    const reservedCopies = index % 4 === 0 ? 1 + (index % Math.max(1, copiesTotal - 1)) : 0;
    const copiesAvailable = Math.max(0, copiesTotal - reservedCopies);
    const isbnBody = `978${String(100000000 + index).slice(-9)}`;

    return {
      title,
      author,
      price: Number((14 + (index % 30) * 1.85 + ((index % 5) * 0.2)).toFixed(2)),
      isbn: computeIsbn13(isbnBody),
      category: categories[index % categories.length],
      language: languages[index % languages.length],
      format: formats[index % formats.length],
      publisher: publishers[index % publishers.length],
      publishedYear: 1998 + (index % 27),
      shelf: shelves[index % shelves.length],
      edition: `${1 + (index % 5)}th`,
      copiesTotal,
      copiesAvailable,
      issueCount: (index * 7) % 83,
      condition: ['New', 'Good', 'Fair'][index % 3],
      synopsis: `A practical ${categories[index % categories.length].toLowerCase()} volume focused on ${
        titlePartsB[index % titlePartsB.length].toLowerCase()
      } and repeat-use circulation.`,
      tags: [
        categories[index % categories.length],
        formats[index % formats.length],
        languages[index % languages.length],
      ],
    };
  });
