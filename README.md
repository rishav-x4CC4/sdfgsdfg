# LMS1

A modern library management system built with React, Vite, CSS, and Firebase-ready data flows.

## Features

- Dashboard with live inventory, circulation, overdue, and revenue-style stats
- Catalog management for 1000 seeded books with search, filters, sorting, and pagination
- Member management with plans, fines, borrowed counts, and quick editing
- Book issue and return workflows with due dates, overdue detection, and fine tracking
- Activity log and database tools for importing real books into Firestore
- Automatic demo mode when Firebase env variables are not configured

## Firebase setup

1. Copy `.env.example` to `.env`
2. Fill in your Firebase project values
3. Install dependencies:

```bash
npm install
```

4. Start the app:

```bash
npm run dev
```

When Firebase is connected, use the real book import actions inside the app to write live catalog records into Firestore.

## Real book imports

Book imports now use Google Books metadata instead of generated placeholder titles. The app maps live volume data into the `books` collection, including title, author, ISBN, publisher, category, language, description, and sale price when Google provides one.

If you want stronger quota guarantees, add a Google Books API key to `VITE_GOOGLE_BOOKS_API_KEY`. Google documents the Volumes API here:

- https://developers.google.com/books/docs/v1/using

## Firestore rules

Your Firestore rules must allow the app to read and write the catalog data. The current app does not use Firebase Authentication, so the simplest working rules for this project are in `firestore.rules`.

If your Firestore console currently has:

```txt
allow read, write: if false;
```

replace it with the contents of `firestore.rules`, then publish the rules in Firebase Console.

## Collections used

- `books`
- `members`
- `loans`
- `activity`
