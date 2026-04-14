import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  runTransaction,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, hasFirebaseConfig } from '../firebase';
import { generateBookSeeds } from '../data/bookSeed';
import { generateMemberSeeds } from '../data/memberSeed';

const LOCAL_KEY = 'library-flow-demo-v1';
const COLLECTIONS = ['books', 'members', 'loans', 'activity'];
const GOOGLE_BOOKS_ENDPOINT = 'https://www.googleapis.com/books/v1/volumes';
const GOOGLE_BOOKS_BATCH_SIZE = 40;
const GOOGLE_BOOKS_SUBJECTS = [
  'fiction',
  'history',
  'science',
  'technology',
  'business',
  'biography',
  'psychology',
  'education',
  'philosophy',
  'design',
  'art',
  'travel',
  'mystery',
  'romance',
  'poetry',
];

export const storageMode = hasFirebaseConfig ? 'firebase' : 'demo';

const normalizeRecord = (value) => {
  if (Array.isArray(value)) {
    return value.map(normalizeRecord);
  }

  if (value && typeof value === 'object') {
    if (typeof value.toDate === 'function') {
      return value.toDate().toISOString();
    }

    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [key, normalizeRecord(nestedValue)]),
    );
  }

  return value;
};

const sortBooks = (records) => [...records].sort((a, b) => a.title.localeCompare(b.title));
const sortMembers = (records) => [...records].sort((a, b) => a.name.localeCompare(b.name));
const sortLoans = (records) =>
  [...records].sort((a, b) => new Date(b.issuedOn || 0) - new Date(a.issuedOn || 0));
const sortActivity = (records) =>
  [...records].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

const createId = (prefix) =>
  `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-5)}`;

const calculateFine = (dueOn, returnedOn = new Date().toISOString()) => {
  const dueDate = new Date(dueOn);
  const returnDate = new Date(returnedOn);
  const msPerDay = 1000 * 60 * 60 * 24;
  const lateDays = Math.max(0, Math.ceil((returnDate - dueDate) / msPerDay));
  return Number((lateDays * 5).toFixed(2));
};

const getLanguageLabel = (languageCode) => {
  const labels = {
    en: 'English',
    hi: 'Hindi',
    es: 'Spanish',
    fr: 'French',
    de: 'German',
  };

  return labels[languageCode?.toLowerCase()] || 'English';
};

const getShelfForIndex = (index) => {
  const shelfPrefixes = ['A', 'B', 'C', 'D', 'E', 'F'];
  return `${shelfPrefixes[index % shelfPrefixes.length]}${1 + (index % 4)}`;
};

const extractPublishedYear = (publishedDate) => {
  const match = publishedDate?.match(/\d{4}/);
  return match ? Number(match[0]) : 2024;
};

const pickIsbn = (identifiers = [], fallbackId) =>
  identifiers.find((entry) => entry.type === 'ISBN_13')?.identifier ||
  identifiers.find((entry) => entry.type === 'ISBN_10')?.identifier ||
  `GB-${fallbackId}`;

const sanitizeDescription = (description) =>
  description?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ||
  'Imported from Google Books';

const normalizeGoogleThumbnail = (imageLinks = {}) =>
  imageLinks.thumbnail?.replace('http://', 'https://') ||
  imageLinks.smallThumbnail?.replace('http://', 'https://') ||
  null;

const getBookStatus = (book) => {
  if (Number(book.copiesAvailable) <= 0) return 'Out';
  if (Number(book.copiesAvailable) <= 2) return 'Low';
  return 'Available';
};

const prepareBook = (book, timestamps = {}) => {
  const copiesTotal = Number(book.copiesTotal);
  const copiesAvailable = Math.min(Number(book.copiesAvailable), copiesTotal);

  return {
    title: book.title.trim(),
    author: book.author.trim(),
    price: book.price === '' || book.price == null ? null : Number(book.price),
    priceCurrency: book.priceCurrency || 'INR',
    isbn: book.isbn.trim(),
    category: book.category.trim(),
    language: book.language?.trim() || 'English',
    format: book.format?.trim() || 'Hardcover',
    publisher: book.publisher?.trim() || 'Northwind Press',
    publishedYear: Number(book.publishedYear),
    shelf: book.shelf?.trim() || 'A1',
    edition: book.edition?.trim() || '1st',
    copiesTotal,
    copiesAvailable,
    issueCount: Number(book.issueCount || 0),
    condition: book.condition?.trim() || 'Good',
    synopsis: book.synopsis?.trim() || 'General circulation title',
    tags: Array.isArray(book.tags)
      ? book.tags
      : [book.category?.trim() || 'General', book.format?.trim() || 'Hardcover'],
    coverImage: book.coverImage || null,
    pageCount: book.pageCount == null ? null : Number(book.pageCount),
    averageRating: book.averageRating == null ? null : Number(book.averageRating),
    ratingsCount: Number(book.ratingsCount || 0),
    previewLink: book.previewLink || null,
    infoLink: book.infoLink || null,
    source: book.source || 'manual',
    sourceId: book.sourceId || null,
    saleability: book.saleability || null,
    status: getBookStatus({ copiesAvailable }),
    updatedAt: timestamps.updatedAt,
    createdAt: timestamps.createdAt,
  };
};

const prepareMember = (member, timestamps = {}) => ({
  name: member.name.trim(),
  email: member.email.trim(),
  phone: member.phone.trim(),
  membershipId: member.membershipId.trim(),
  plan: member.plan.trim(),
  borrowedCount: Number(member.borrowedCount || 0),
  finesDue: Number(member.finesDue || 0),
  status: member.status.trim(),
  updatedAt: timestamps.updatedAt,
  createdAt: timestamps.createdAt,
});

const createDemoState = () => {
  const now = new Date();
  const books = generateBookSeeds(1000).map((book, index) => ({
    id: `book-${String(index + 1).padStart(4, '0')}`,
    ...prepareBook(book, {
      createdAt: new Date(now.getTime() - index * 3600_000).toISOString(),
      updatedAt: new Date(now.getTime() - index * 1800_000).toISOString(),
    }),
  }));

  const members = generateMemberSeeds(36).map((member, index) => ({
    id: `member-${String(index + 1).padStart(4, '0')}`,
    ...prepareMember(member, {
      createdAt: new Date(now.getTime() - index * 7200_000).toISOString(),
      updatedAt: new Date(now.getTime() - index * 3600_000).toISOString(),
    }),
  }));

  const loans = [];
  const activity = [
    {
      id: createId('activity'),
      type: 'seed',
      message: 'Loaded 1000 demo books',
      createdAt: new Date(now.getTime() - 20 * 60_000).toISOString(),
    },
    {
      id: createId('activity'),
      type: 'seed',
      message: 'Loaded 36 sample members',
      createdAt: new Date(now.getTime() - 18 * 60_000).toISOString(),
    },
  ];

  for (let index = 0; index < 20; index += 1) {
    const book = books[index * 3];
    const member = members[index % members.length];

    if (!book || !member || book.copiesAvailable <= 0) continue;

    const issuedOn = new Date(now.getTime() - (index + 3) * 24 * 60 * 60 * 1000);
    const dueOn = new Date(issuedOn.getTime() + 14 * 24 * 60 * 60 * 1000);
    const isReturned = index % 3 !== 0;
    const returnedOn = isReturned
      ? new Date(issuedOn.getTime() + (8 + (index % 6)) * 24 * 60 * 60 * 1000)
      : null;
    const fine = returnedOn ? calculateFine(dueOn.toISOString(), returnedOn.toISOString()) : 0;

    book.issueCount += 1;

    if (!isReturned) {
      book.copiesAvailable -= 1;
      book.status = getBookStatus(book);
      member.borrowedCount += 1;
    } else if (fine > 0) {
      member.finesDue = Number((member.finesDue + fine).toFixed(2));
    }

    loans.push({
      id: `loan-${String(index + 1).padStart(4, '0')}`,
      bookId: book.id,
      bookTitle: book.title,
      memberId: member.id,
      memberName: member.name,
      issuedOn: issuedOn.toISOString(),
      dueOn: dueOn.toISOString(),
      returnedOn: returnedOn?.toISOString() || null,
      fine,
      issuedBy: 'Desk Admin',
      status: isReturned ? 'returned' : 'active',
    });

    activity.push({
      id: createId('activity'),
      type: isReturned ? 'return' : 'issue',
      message: `${book.title} ${isReturned ? 'was returned by' : 'was issued to'} ${member.name}`,
      createdAt: new Date(now.getTime() - index * 75 * 60_000).toISOString(),
    });
  }

  return {
    books: sortBooks(books),
    members: sortMembers(members),
    loans: sortLoans(loans),
    activity: sortActivity(activity),
  };
};

const writeLocalState = (state) => {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(state));
};

const readLocalState = () => {
  const raw = localStorage.getItem(LOCAL_KEY);

  if (!raw) {
    const state = createDemoState();
    writeLocalState(state);
    return state;
  }

  const parsed = JSON.parse(raw);
  return {
    books: parsed.books || [],
    members: parsed.members || [],
    loans: parsed.loans || [],
    activity: parsed.activity || [],
  };
};

const fetchFirebaseCollection = async (name) => {
  const snapshot = await getDocs(collection(db, name));
  return snapshot.docs.map((entry) => ({ id: entry.id, ...normalizeRecord(entry.data()) }));
};

const appendLocalActivity = (state, type, message) => {
  state.activity.unshift({
    id: createId('activity'),
    type,
    message,
    createdAt: new Date().toISOString(),
  });
};

const appendFirebaseActivity = async (type, message) => {
  const ref = doc(collection(db, 'activity'));
  await setDoc(ref, {
    type,
    message,
    createdAt: new Date().toISOString(),
  });
};

const mapGoogleVolumeToBook = (item, index) => {
  const volumeInfo = item.volumeInfo || {};
  const saleInfo = item.saleInfo || {};
  const categories = volumeInfo.categories?.length ? volumeInfo.categories : ['General'];
  const priceInfo = saleInfo.listPrice || saleInfo.retailPrice || null;
  const copiesTotal = 2 + (index % 4);

  return {
    title: (volumeInfo.title || 'Untitled').trim(),
    author: Array.isArray(volumeInfo.authors) && volumeInfo.authors.length
      ? volumeInfo.authors.join(', ')
      : 'Unknown author',
    price: typeof priceInfo?.amount === 'number' ? Number(priceInfo.amount.toFixed(2)) : null,
    priceCurrency: priceInfo?.currencyCode || 'INR',
    isbn: pickIsbn(volumeInfo.industryIdentifiers, item.id),
    category: categories[0],
    language: getLanguageLabel(volumeInfo.language),
    format: saleInfo.isEbook ? 'eBook' : 'Paperback',
    publisher: volumeInfo.publisher || 'Unknown publisher',
    publishedYear: extractPublishedYear(volumeInfo.publishedDate),
    shelf: getShelfForIndex(index),
    edition: '1st',
    copiesTotal,
    copiesAvailable: copiesTotal,
    issueCount: 0,
    condition: 'New',
    synopsis: sanitizeDescription(volumeInfo.description),
    tags: categories.slice(0, 3),
    coverImage: normalizeGoogleThumbnail(volumeInfo.imageLinks),
    pageCount: volumeInfo.pageCount || null,
    averageRating: volumeInfo.averageRating || null,
    ratingsCount: volumeInfo.ratingsCount || 0,
    previewLink: volumeInfo.previewLink || null,
    infoLink: volumeInfo.infoLink || volumeInfo.canonicalVolumeLink || null,
    source: 'google-books',
    sourceId: item.id,
    saleability: saleInfo.saleability || null,
  };
};

const fetchGoogleBooksPage = async ({ query, startIndex, apiKey }) => {
  const url = new URL(GOOGLE_BOOKS_ENDPOINT);
  url.searchParams.set('q', query);
  url.searchParams.set('printType', 'books');
  url.searchParams.set('langRestrict', 'en');
  url.searchParams.set('maxResults', String(GOOGLE_BOOKS_BATCH_SIZE));
  url.searchParams.set('startIndex', String(startIndex));

  if (apiKey) {
    url.searchParams.set('key', apiKey);
  }

  const response = await fetch(url.toString());

  if (!response.ok) {
    throw new Error(`Google Books import failed with status ${response.status}.`);
  }

  return response.json();
};

export const listLibraryData = async () => {
  if (storageMode === 'firebase') {
    const [books, members, loans, activity] = await Promise.all(
      COLLECTIONS.map((name) => fetchFirebaseCollection(name)),
    );

    return {
      books: sortBooks(books),
      members: sortMembers(members),
      loans: sortLoans(loans),
      activity: sortActivity(activity),
    };
  }

  const state = readLocalState();
  return {
    books: sortBooks(state.books),
    members: sortMembers(state.members),
    loans: sortLoans(state.loans),
    activity: sortActivity(state.activity),
  };
};

export const upsertBook = async (book) => {
  const now = new Date().toISOString();

  if (storageMode === 'firebase') {
    const ref = book.id ? doc(db, 'books', book.id) : doc(collection(db, 'books'));
    await setDoc(
      ref,
      prepareBook(book, {
        createdAt: book.createdAt || now,
        updatedAt: now,
      }),
      { merge: true },
    );

    await appendFirebaseActivity('catalog', `${book.title.trim()} was ${book.id ? 'updated' : 'added'}`);
    return;
  }

  const state = readLocalState();
  const payload = {
    id: book.id || createId('book'),
    ...prepareBook(book, {
      createdAt: book.createdAt || now,
      updatedAt: now,
    }),
  };
  const existingIndex = state.books.findIndex((entry) => entry.id === payload.id);

  if (existingIndex >= 0) state.books[existingIndex] = payload;
  else state.books.push(payload);

  appendLocalActivity(state, 'catalog', `${payload.title} was ${book.id ? 'updated' : 'added'}`);
  writeLocalState(state);
};

export const deleteBook = async (bookId) => {
  if (storageMode === 'firebase') {
    const loanSnapshot = await getDocs(collection(db, 'loans'));
    const activeLoan = loanSnapshot.docs.some((entry) => {
      const loan = entry.data();
      return loan.bookId === bookId && loan.status === 'active';
    });

    if (activeLoan) {
      throw new Error('This book still has an active issue record.');
    }

    await deleteDoc(doc(db, 'books', bookId));
    await appendFirebaseActivity('catalog', 'A book was removed from the catalog');
    return;
  }

  const state = readLocalState();
  const activeLoan = state.loans.some((loan) => loan.bookId === bookId && loan.status === 'active');

  if (activeLoan) {
    throw new Error('This book still has an active issue record.');
  }

  state.books = state.books.filter((book) => book.id !== bookId);
  appendLocalActivity(state, 'catalog', 'A book was removed from the catalog');
  writeLocalState(state);
};

export const upsertMember = async (member) => {
  const now = new Date().toISOString();

  if (storageMode === 'firebase') {
    const ref = member.id ? doc(db, 'members', member.id) : doc(collection(db, 'members'));
    await setDoc(
      ref,
      prepareMember(member, {
        createdAt: member.createdAt || now,
        updatedAt: now,
      }),
      { merge: true },
    );
    await appendFirebaseActivity('member', `${member.name.trim()} was ${member.id ? 'updated' : 'added'}`);
    return;
  }

  const state = readLocalState();
  const payload = {
    id: member.id || createId('member'),
    ...prepareMember(member, {
      createdAt: member.createdAt || now,
      updatedAt: now,
    }),
  };
  const existingIndex = state.members.findIndex((entry) => entry.id === payload.id);

  if (existingIndex >= 0) state.members[existingIndex] = payload;
  else state.members.push(payload);

  appendLocalActivity(state, 'member', `${payload.name} was ${member.id ? 'updated' : 'added'}`);
  writeLocalState(state);
};

export const deleteMember = async (memberId) => {
  if (storageMode === 'firebase') {
    const loanSnapshot = await getDocs(collection(db, 'loans'));
    const activeLoan = loanSnapshot.docs.some((entry) => {
      const loan = entry.data();
      return loan.memberId === memberId && loan.status === 'active';
    });

    if (activeLoan) {
      throw new Error('This member still has active book issues.');
    }

    await deleteDoc(doc(db, 'members', memberId));
    await appendFirebaseActivity('member', 'A member was removed');
    return;
  }

  const state = readLocalState();
  const activeLoan = state.loans.some((loan) => loan.memberId === memberId && loan.status === 'active');

  if (activeLoan) {
    throw new Error('This member still has active book issues.');
  }

  state.members = state.members.filter((member) => member.id !== memberId);
  appendLocalActivity(state, 'member', 'A member was removed');
  writeLocalState(state);
};

export const seedBooks = async (target = 1000) => {
  if (storageMode === 'firebase') {
    const existingBooks = await fetchFirebaseCollection('books');
    const missingCount = Math.max(0, target - existingBooks.length);

    if (!missingCount) {
      return { added: 0, total: existingBooks.length };
    }

    const generated = generateBookSeeds(missingCount, existingBooks.length);
    const chunkSize = 400;
    const now = new Date().toISOString();

    for (let index = 0; index < generated.length; index += chunkSize) {
      const batch = writeBatch(db);
      generated.slice(index, index + chunkSize).forEach((book) => {
        const ref = doc(collection(db, 'books'));
        batch.set(
          ref,
          prepareBook(book, {
            createdAt: now,
            updatedAt: now,
          }),
        );
      });
      await batch.commit();
    }

    await appendFirebaseActivity('seed', `Seeded ${missingCount} books into Firebase`);
    return { added: missingCount, total: target };
  }

  const state = readLocalState();
  const missingCount = Math.max(0, target - state.books.length);

  if (!missingCount) {
    return { added: 0, total: state.books.length };
  }

  const now = new Date().toISOString();
  const generated = generateBookSeeds(missingCount, state.books.length).map((book) => ({
    id: createId('book'),
    ...prepareBook(book, {
      createdAt: now,
      updatedAt: now,
    }),
  }));

  state.books.push(...generated);
  appendLocalActivity(state, 'seed', `Seeded ${missingCount} books into demo storage`);
  writeLocalState(state);
  return { added: missingCount, total: state.books.length };
};

export const seedMembers = async (target = 36) => {
  if (storageMode === 'firebase') {
    const existingMembers = await fetchFirebaseCollection('members');
    const missingCount = Math.max(0, target - existingMembers.length);

    if (!missingCount) {
      return { added: 0, total: existingMembers.length };
    }

    const generated = generateMemberSeeds(missingCount, existingMembers.length);
    const now = new Date().toISOString();
    const batch = writeBatch(db);

    generated.forEach((member) => {
      const ref = doc(collection(db, 'members'));
      batch.set(
        ref,
        prepareMember(member, {
          createdAt: now,
          updatedAt: now,
        }),
      );
    });

    await batch.commit();
    await appendFirebaseActivity('seed', `Seeded ${missingCount} members into Firebase`);
    return { added: missingCount, total: target };
  }

  const state = readLocalState();
  const missingCount = Math.max(0, target - state.members.length);

  if (!missingCount) {
    return { added: 0, total: state.members.length };
  }

  const now = new Date().toISOString();
  const generated = generateMemberSeeds(missingCount, state.members.length).map((member) => ({
    id: createId('member'),
    ...prepareMember(member, {
      createdAt: now,
      updatedAt: now,
    }),
  }));

  state.members.push(...generated);
  appendLocalActivity(state, 'seed', `Seeded ${missingCount} members into demo storage`);
  writeLocalState(state);
  return { added: missingCount, total: state.members.length };
};

export const importRealBooks = async (count = 500) => {
  const state = await listLibraryData();
  const apiKey = import.meta.env.VITE_GOOGLE_BOOKS_API_KEY?.trim() || '';
  const existingIds = new Set(
    state.books.flatMap((book) => [book.sourceId, book.isbn]).filter(Boolean),
  );
  const imported = [];

  for (let subjectIndex = 0; subjectIndex < GOOGLE_BOOKS_SUBJECTS.length; subjectIndex += 1) {
    const subject = GOOGLE_BOOKS_SUBJECTS[subjectIndex];

    for (let startIndex = 0; startIndex < 200; startIndex += GOOGLE_BOOKS_BATCH_SIZE) {
      if (imported.length >= count) break;

      const payload = await fetchGoogleBooksPage({
        query: `subject:${subject}`,
        startIndex,
        apiKey,
      });

      const items = payload.items || [];

      if (!items.length) break;

      items.forEach((item) => {
        if (imported.length >= count) return;

        const mapped = mapGoogleVolumeToBook(item, state.books.length + imported.length);

        if (!mapped.title || existingIds.has(mapped.sourceId) || existingIds.has(mapped.isbn)) {
          return;
        }

        existingIds.add(mapped.sourceId);
        existingIds.add(mapped.isbn);
        imported.push({
          id: createId('book'),
          ...prepareBook(mapped, {
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          }),
        });
      });
    }

    if (imported.length >= count) break;
  }

  if (!imported.length) {
    throw new Error(
      'No real books were imported. If this keeps happening, add a Google Books API key to VITE_GOOGLE_BOOKS_API_KEY.',
    );
  }

  if (storageMode === 'firebase') {
    for (let index = 0; index < imported.length; index += 400) {
      const batch = writeBatch(db);
      imported.slice(index, index + 400).forEach((book) => {
        batch.set(doc(db, 'books', book.id), book);
      });
      await batch.commit();
    }

    await appendFirebaseActivity('import', `Imported ${imported.length} real books from Google Books`);
    return { added: imported.length, total: state.books.length + imported.length };
  }

  const localState = readLocalState();
  localState.books.push(...imported);
  appendLocalActivity(localState, 'import', `Imported ${imported.length} real books from Google Books`);
  writeLocalState(localState);
  return { added: imported.length, total: localState.books.length };
};

export const issueBook = async ({ bookId, memberId, days = 14, issuedBy = 'Desk Admin' }) => {
  const now = new Date();
  const dueOn = new Date(now.getTime() + Number(days) * 24 * 60 * 60 * 1000).toISOString();
  const issuedOn = now.toISOString();

  if (storageMode === 'firebase') {
    await runTransaction(db, async (transaction) => {
      const bookRef = doc(db, 'books', bookId);
      const memberRef = doc(db, 'members', memberId);
      const loanRef = doc(collection(db, 'loans'));
      const activityRef = doc(collection(db, 'activity'));

      const [bookSnap, memberSnap] = await Promise.all([
        transaction.get(bookRef),
        transaction.get(memberRef),
      ]);

      if (!bookSnap.exists()) throw new Error('Book not found.');
      if (!memberSnap.exists()) throw new Error('Member not found.');

      const book = normalizeRecord(bookSnap.data());
      const member = normalizeRecord(memberSnap.data());

      if (Number(book.copiesAvailable) <= 0) {
        throw new Error('No copies are currently available for issue.');
      }

      transaction.update(bookRef, {
        copiesAvailable: Number(book.copiesAvailable) - 1,
        issueCount: Number(book.issueCount || 0) + 1,
        status: getBookStatus({ copiesAvailable: Number(book.copiesAvailable) - 1 }),
        updatedAt: issuedOn,
      });

      transaction.update(memberRef, {
        borrowedCount: Number(member.borrowedCount || 0) + 1,
        updatedAt: issuedOn,
      });

      transaction.set(loanRef, {
        bookId,
        bookTitle: book.title,
        memberId,
        memberName: member.name,
        issuedOn,
        dueOn,
        returnedOn: null,
        fine: 0,
        issuedBy,
        status: 'active',
      });

      transaction.set(activityRef, {
        type: 'issue',
        message: `${book.title} was issued to ${member.name}`,
        createdAt: issuedOn,
      });
    });

    return;
  }

  const state = readLocalState();
  const book = state.books.find((entry) => entry.id === bookId);
  const member = state.members.find((entry) => entry.id === memberId);

  if (!book) throw new Error('Book not found.');
  if (!member) throw new Error('Member not found.');
  if (Number(book.copiesAvailable) <= 0) throw new Error('No copies are currently available for issue.');

  book.copiesAvailable -= 1;
  book.issueCount += 1;
  book.status = getBookStatus(book);
  book.updatedAt = issuedOn;
  member.borrowedCount += 1;
  member.updatedAt = issuedOn;

  state.loans.unshift({
    id: createId('loan'),
    bookId,
    bookTitle: book.title,
    memberId,
    memberName: member.name,
    issuedOn,
    dueOn,
    returnedOn: null,
    fine: 0,
    issuedBy,
    status: 'active',
  });

  appendLocalActivity(state, 'issue', `${book.title} was issued to ${member.name}`);
  writeLocalState(state);
};

export const returnBook = async (loanId) => {
  const returnedOn = new Date().toISOString();

  if (storageMode === 'firebase') {
    await runTransaction(db, async (transaction) => {
      const loanRef = doc(db, 'loans', loanId);
      const loanSnap = await transaction.get(loanRef);

      if (!loanSnap.exists()) throw new Error('Loan not found.');

      const loan = normalizeRecord(loanSnap.data());

      if (loan.status !== 'active') {
        throw new Error('This loan has already been closed.');
      }

      const bookRef = doc(db, 'books', loan.bookId);
      const memberRef = doc(db, 'members', loan.memberId);
      const activityRef = doc(collection(db, 'activity'));
      const [bookSnap, memberSnap] = await Promise.all([
        transaction.get(bookRef),
        transaction.get(memberRef),
      ]);

      const book = normalizeRecord(bookSnap.data());
      const member = normalizeRecord(memberSnap.data());
      const fine = calculateFine(loan.dueOn, returnedOn);

      transaction.update(loanRef, {
        returnedOn,
        status: 'returned',
        fine,
      });

      transaction.update(bookRef, {
        copiesAvailable: Number(book.copiesAvailable) + 1,
        status: getBookStatus({ copiesAvailable: Number(book.copiesAvailable) + 1 }),
        updatedAt: returnedOn,
      });

      transaction.update(memberRef, {
        borrowedCount: Math.max(0, Number(member.borrowedCount || 0) - 1),
        finesDue: Number((Number(member.finesDue || 0) + fine).toFixed(2)),
        updatedAt: returnedOn,
      });

      transaction.set(activityRef, {
        type: 'return',
        message: `${loan.bookTitle} was returned by ${loan.memberName}`,
        createdAt: returnedOn,
      });
    });

    return;
  }

  const state = readLocalState();
  const loan = state.loans.find((entry) => entry.id === loanId);

  if (!loan || loan.status !== 'active') {
    throw new Error('This loan has already been closed.');
  }

  const book = state.books.find((entry) => entry.id === loan.bookId);
  const member = state.members.find((entry) => entry.id === loan.memberId);
  const fine = calculateFine(loan.dueOn, returnedOn);

  loan.status = 'returned';
  loan.returnedOn = returnedOn;
  loan.fine = fine;

  if (book) {
    book.copiesAvailable += 1;
    book.status = getBookStatus(book);
    book.updatedAt = returnedOn;
  }

  if (member) {
    member.borrowedCount = Math.max(0, member.borrowedCount - 1);
    member.finesDue = Number((member.finesDue + fine).toFixed(2));
    member.updatedAt = returnedOn;
  }

  appendLocalActivity(state, 'return', `${loan.bookTitle} was returned by ${loan.memberName}`);
  writeLocalState(state);
};
