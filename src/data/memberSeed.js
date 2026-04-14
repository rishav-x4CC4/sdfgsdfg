const firstNames = [
  'Priya',
  'Arun',
  'Meera',
  'Daniel',
  'Isha',
  'Rahul',
  'Tara',
  'Vikram',
  'Maya',
  'Aditya',
  'Lina',
  'Sofia',
  'Yash',
  'Neha',
  'Aarav',
  'Jiya',
  'Karan',
  'Riya',
];

const lastNames = [
  'Sharma',
  'Verma',
  'Ghosh',
  'Patel',
  'Ali',
  'Davis',
  'Chen',
  'Martin',
  'Clark',
  'Brown',
  'Wilson',
  'Nair',
  'Reddy',
  'Gupta',
  'Thomas',
  'Roy',
  'Bose',
  'Kapoor',
];

const plans = ['Student', 'Faculty', 'Research', 'Premium'];

export const generateMemberSeeds = (count = 36, offset = 0) =>
  Array.from({ length: count }, (_, rawIndex) => {
    const index = rawIndex + offset;
    const first = firstNames[index % firstNames.length];
    const last = lastNames[(index * 3) % lastNames.length];
    const memberCode = String(index + 1).padStart(4, '0');

    return {
      name: `${first} ${last}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${memberCode}@libraryflow.app`,
      phone: `98${String(10000000 + index).slice(-8)}`,
      membershipId: `LMS-${memberCode}`,
      plan: plans[index % plans.length],
      borrowedCount: 0,
      finesDue: 0,
      status: index % 9 === 0 ? 'Review' : 'Active',
    };
  });
