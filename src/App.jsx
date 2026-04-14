import { useEffect, useMemo, useState } from 'react';
import {
  deleteBook,
  deleteMember,
  importRealBooks,
  issueBook,
  listLibraryData,
  returnBook,
  seedMembers,
  storageMode,
  upsertBook,
  upsertMember,
} from './lib/libraryStore';

const tabs = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'catalog', label: 'Catalog' },
  { id: 'members', label: 'Members' },
  { id: 'circulation', label: 'Circulation' },
  { id: 'activity', label: 'Activity' },
];

const categoryOptions = [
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

const defaultBookForm = {
  title: '',
  author: '',
  price: '',
  isbn: '',
  category: 'Technology',
  language: 'English',
  format: 'Hardcover',
  publisher: 'Northwind Press',
  publishedYear: '2024',
  shelf: 'A1',
  edition: '1st',
  copiesTotal: '4',
  copiesAvailable: '4',
  condition: 'Good',
  synopsis: '',
};

const defaultMemberForm = {
  name: '',
  email: '',
  phone: '',
  membershipId: '',
  plan: 'Student',
  status: 'Active',
};

const defaultIssueForm = {
  bookId: '',
  memberId: '',
  days: '14',
  issuedBy: 'Desk Admin',
};

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const formatCurrency = (value, currencyCode = 'INR') => {
  if (value == null || value === '') return '--';

  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currencyCode || 'INR',
      maximumFractionDigits: 2,
    }).format(Number(value));
  } catch {
    return currency.format(Number(value));
  }
};
const formatDate = (value) => (value ? dateFormatter.format(new Date(value)) : '--');

const getInventoryTone = (book) => {
  if (Number(book.copiesAvailable) <= 0) return 'danger';
  if (Number(book.copiesAvailable) <= 2) return 'warn';
  return 'success';
};

const getLoanTone = (loan) => {
  if (loan.status === 'returned') return 'neutral';
  return new Date(loan.dueOn) < new Date() ? 'danger' : 'success';
};

const getLoanLabel = (loan) => {
  if (loan.status === 'returned') return 'Returned';
  return new Date(loan.dueOn) < new Date() ? 'Overdue' : 'Active';
};

const daysUntil = (value) =>
  Math.ceil((new Date(value) - new Date()) / (1000 * 60 * 60 * 24));

const Notice = ({ notice }) =>
  notice ? <div className={`notice notice--${notice.type}`}>{notice.text}</div> : null;

const Pill = ({ children, tone = 'neutral' }) => (
  <span className={`pill pill--${tone}`}>{children}</span>
);

const StatCard = ({ label, value, meta }) => (
  <article className="stat-card">
    <span className="stat-card__label">{label}</span>
    <strong className="stat-card__value">{value}</strong>
    <span className="stat-card__meta">{meta}</span>
  </article>
);

const SectionTitle = ({ title, subtitle, action }) => (
  <div className="section-title">
    <div>
      <h2>{title}</h2>
      <p>{subtitle}</p>
    </div>
    {action}
  </div>
);

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [library, setLibrary] = useState({ books: [], members: [], loans: [], activity: [] });
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState('');
  const [notice, setNotice] = useState(null);
  const [bookForm, setBookForm] = useState(defaultBookForm);
  const [memberForm, setMemberForm] = useState(defaultMemberForm);
  const [issueForm, setIssueForm] = useState(defaultIssueForm);
  const [editingBookId, setEditingBookId] = useState('');
  const [editingMemberId, setEditingMemberId] = useState('');
  const [catalogFilters, setCatalogFilters] = useState({
    search: '',
    category: 'All',
    stock: 'All',
    sort: 'title',
    page: 1,
  });

  const refreshLibrary = async () => {
    setLoading(true);
    try {
      const snapshot = await listLibraryData();
      setLibrary(snapshot);
    } catch (error) {
      setNotice({ type: 'error', text: error.message });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshLibrary();
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const timer = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const { books, members, loans, activity } = library;

  const activeLoans = useMemo(() => loans.filter((loan) => loan.status === 'active'), [loans]);
  const overdueLoans = useMemo(
    () => activeLoans.filter((loan) => new Date(loan.dueOn) < new Date()),
    [activeLoans],
  );
  const inventoryValue = useMemo(
    () =>
      books.reduce((sum, book) => sum + Number(book.price || 0) * Number(book.copiesTotal || 0), 0),
    [books],
  );
  const availableCopies = useMemo(
    () => books.reduce((sum, book) => sum + Number(book.copiesAvailable || 0), 0),
    [books],
  );
  const finesDue = useMemo(
    () => members.reduce((sum, member) => sum + Number(member.finesDue || 0), 0),
    [members],
  );

  const busiestCategories = useMemo(() => {
    const map = new Map();
    books.forEach((book) => {
      map.set(book.category, (map.get(book.category) || 0) + Number(book.issueCount || 0));
    });
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [books]);

  const lowStockBooks = useMemo(
    () => books.filter((book) => Number(book.copiesAvailable) <= 1).slice(0, 6),
    [books],
  );

  const dueSoonLoans = useMemo(
    () =>
      activeLoans
        .filter((loan) => {
          const diff = daysUntil(loan.dueOn);
          return diff >= 0 && diff <= 4;
        })
        .slice(0, 6),
    [activeLoans],
  );

  const categories = useMemo(
    () => ['All', ...new Set(books.map((book) => book.category))],
    [books],
  );

  const filteredBooks = useMemo(() => {
    const searchText = catalogFilters.search.toLowerCase().trim();
    const filtered = books.filter((book) => {
      const matchesSearch =
        !searchText ||
        [book.title, book.author, book.isbn, book.publisher]
          .join(' ')
          .toLowerCase()
          .includes(searchText);
      const matchesCategory =
        catalogFilters.category === 'All' || book.category === catalogFilters.category;
      const matchesStock =
        catalogFilters.stock === 'All' ||
        (catalogFilters.stock === 'Available' && Number(book.copiesAvailable) > 2) ||
        (catalogFilters.stock === 'Low' &&
          Number(book.copiesAvailable) > 0 &&
          Number(book.copiesAvailable) <= 2) ||
        (catalogFilters.stock === 'Out' && Number(book.copiesAvailable) <= 0);
      return matchesSearch && matchesCategory && matchesStock;
    });

    return filtered.sort((left, right) => {
      if (catalogFilters.sort === 'price-desc') return Number(right.price) - Number(left.price);
      if (catalogFilters.sort === 'issues-desc') return Number(right.issueCount) - Number(left.issueCount);
      if (catalogFilters.sort === 'availability-desc') {
        return Number(right.copiesAvailable) - Number(left.copiesAvailable);
      }
      return left.title.localeCompare(right.title);
    });
  }, [books, catalogFilters]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / 12));
  const currentPage = Math.min(catalogFilters.page, totalPages);
  const pagedBooks = filteredBooks.slice((currentPage - 1) * 12, currentPage * 12);

  const showNotice = (type, text) => setNotice({ type, text });

  const runAction = async (key, action, successText) => {
    setBusyAction(key);
    try {
      await action();
      await refreshLibrary();
      if (successText) showNotice('success', successText);
    } catch (error) {
      showNotice('error', error.message);
    } finally {
      setBusyAction('');
    }
  };

  const resetBookForm = () => {
    setEditingBookId('');
    setBookForm(defaultBookForm);
  };

  const resetMemberForm = () => {
    setEditingMemberId('');
    setMemberForm(defaultMemberForm);
  };

  const handleBookSubmit = async (event) => {
    event.preventDefault();
    const existing = books.find((book) => book.id === editingBookId);
    const payload = {
      ...bookForm,
      id: editingBookId || undefined,
      createdAt: existing?.createdAt,
      issueCount: existing?.issueCount || 0,
    };

    await runAction(
      'book-submit',
      () => upsertBook(payload),
      editingBookId ? 'Book updated.' : 'Book added to the catalog.',
    );
    resetBookForm();
  };

  const handleMemberSubmit = async (event) => {
    event.preventDefault();
    const existing = members.find((member) => member.id === editingMemberId);
    const generatedId =
      memberForm.membershipId || `LMS-${String(members.length + 1).padStart(4, '0')}`;
    const payload = {
      ...memberForm,
      membershipId: generatedId,
      id: editingMemberId || undefined,
      createdAt: existing?.createdAt,
      borrowedCount: existing?.borrowedCount || 0,
      finesDue: existing?.finesDue || 0,
    };

    await runAction(
      'member-submit',
      () => upsertMember(payload),
      editingMemberId ? 'Member updated.' : 'Member added.',
    );
    resetMemberForm();
  };

  const handleIssueSubmit = async (event) => {
    event.preventDefault();
    if (!issueForm.bookId || !issueForm.memberId) {
      showNotice('error', 'Pick both a book and a member before issuing.');
      return;
    }

    await runAction('issue-submit', () => issueBook(issueForm), 'Book issued successfully.');
    setIssueForm(defaultIssueForm);
  };

  const startBookEdit = (book) => {
    setEditingBookId(book.id);
    setBookForm({
      title: book.title,
      author: book.author,
      price: book.price == null ? '' : String(book.price),
      isbn: book.isbn,
      category: book.category,
      language: book.language,
      format: book.format,
      publisher: book.publisher,
      publishedYear: String(book.publishedYear),
      shelf: book.shelf,
      edition: book.edition,
      copiesTotal: String(book.copiesTotal),
      copiesAvailable: String(book.copiesAvailable),
      condition: book.condition,
      synopsis: book.synopsis,
    });
    setActiveTab('catalog');
  };

  const startMemberEdit = (member) => {
    setEditingMemberId(member.id);
    setMemberForm({
      name: member.name,
      email: member.email,
      phone: member.phone,
      membershipId: member.membershipId,
      plan: member.plan,
      status: member.status,
    });
    setActiveTab('members');
  };

  const renderDashboard = () => (
    <section className="content-grid">
      <div className="stats-grid">
        <StatCard label="Titles" value={books.length} meta={`${availableCopies} copies available`} />
        <StatCard label="Active loans" value={activeLoans.length} meta={`${overdueLoans.length} overdue`} />
        <StatCard
          label="Members"
          value={members.length}
          meta={`${members.filter((member) => member.status === 'Active').length} active`}
        />
        <StatCard label="Inventory value" value={formatCurrency(inventoryValue)} meta="Catalog valuation" />
        <StatCard label="Fines due" value={formatCurrency(finesDue)} meta="Pending collections" />
        <StatCard label="Mode" value={storageMode === 'firebase' ? 'Firebase' : 'Demo'} meta="Current data adapter" />
      </div>

      <div className="panel-grid">
        <section className="panel">
          <SectionTitle title="Busiest Categories" subtitle="Issue activity by catalog section" />
          <div className="list-stack">
            {busiestCategories.map(([name, count]) => (
              <div key={name} className="list-row">
                <div>
                  <strong>{name}</strong>
                  <p>{count} lifetime issues</p>
                </div>
                <Pill tone="success">{count}</Pill>
              </div>
            ))}
          </div>
        </section>

        <section className="panel">
          <SectionTitle title="Low Stock Watch" subtitle="Titles needing replenishment or return" />
          <div className="list-stack">
            {lowStockBooks.length ? (
              lowStockBooks.map((book) => (
                <div key={book.id} className="list-row">
                  <div>
                    <strong>{book.title}</strong>
                    <p>
                      {book.author} | Shelf {book.shelf}
                    </p>
                  </div>
                  <Pill tone={getInventoryTone(book)}>{book.copiesAvailable} left</Pill>
                </div>
              ))
            ) : (
              <p className="empty-copy">Nothing is running low right now.</p>
            )}
          </div>
        </section>

        <section className="panel">
          <SectionTitle title="Due Soon" subtitle="Returns expected over the next few days" />
          <div className="list-stack">
            {dueSoonLoans.length ? (
              dueSoonLoans.map((loan) => (
                <div key={loan.id} className="list-row">
                  <div>
                    <strong>{loan.bookTitle}</strong>
                    <p>
                      {loan.memberName} | Due {formatDate(loan.dueOn)}
                    </p>
                  </div>
                  <Pill tone="warn">{Math.max(daysUntil(loan.dueOn), 0)} days</Pill>
                </div>
              ))
            ) : (
              <p className="empty-copy">No near-term returns on the desk.</p>
            )}
          </div>
        </section>
      </div>
    </section>
  );

  const renderCatalog = () => (
    <section className="content-grid content-grid--split">
      <aside className="panel">
        <SectionTitle
          title={editingBookId ? 'Edit Book' : 'Add Book'}
          subtitle="Keep title, pricing, ISBN, and stock aligned"
          action={
            editingBookId ? (
              <button className="button button--ghost" type="button" onClick={resetBookForm}>
                Cancel
              </button>
            ) : null
          }
        />
        <form className="form-grid" onSubmit={handleBookSubmit}>
          <label>
            Title
            <input value={bookForm.title} onChange={(event) => setBookForm({ ...bookForm, title: event.target.value })} required />
          </label>
          <label>
            Author
            <input value={bookForm.author} onChange={(event) => setBookForm({ ...bookForm, author: event.target.value })} required />
          </label>
          <label>
            Price
            <input type="number" min="0" step="0.01" value={bookForm.price} onChange={(event) => setBookForm({ ...bookForm, price: event.target.value })} />
          </label>
          <label>
            ISBN
            <input value={bookForm.isbn} onChange={(event) => setBookForm({ ...bookForm, isbn: event.target.value })} required />
          </label>
          <label>
            Category
            <select value={bookForm.category} onChange={(event) => setBookForm({ ...bookForm, category: event.target.value })}>
              {categoryOptions.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </label>
          <label>
            Language
            <select value={bookForm.language} onChange={(event) => setBookForm({ ...bookForm, language: event.target.value })}>
              {['English', 'Hindi', 'Spanish', 'French', 'German'].map((language) => (
                <option key={language} value={language}>
                  {language}
                </option>
              ))}
            </select>
          </label>
          <label>
            Format
            <select value={bookForm.format} onChange={(event) => setBookForm({ ...bookForm, format: event.target.value })}>
              {['Hardcover', 'Paperback', 'Reference', 'eBook'].map((format) => (
                <option key={format} value={format}>
                  {format}
                </option>
              ))}
            </select>
          </label>
          <label>
            Publisher
            <input value={bookForm.publisher} onChange={(event) => setBookForm({ ...bookForm, publisher: event.target.value })} />
          </label>
          <label>
            Published year
            <input type="number" value={bookForm.publishedYear} onChange={(event) => setBookForm({ ...bookForm, publishedYear: event.target.value })} />
          </label>
          <label>
            Shelf
            <input value={bookForm.shelf} onChange={(event) => setBookForm({ ...bookForm, shelf: event.target.value })} />
          </label>
          <label>
            Edition
            <input value={bookForm.edition} onChange={(event) => setBookForm({ ...bookForm, edition: event.target.value })} />
          </label>
          <label>
            Condition
            <select value={bookForm.condition} onChange={(event) => setBookForm({ ...bookForm, condition: event.target.value })}>
              {['New', 'Good', 'Fair'].map((condition) => (
                <option key={condition} value={condition}>
                  {condition}
                </option>
              ))}
            </select>
          </label>
          <label>
            Total copies
            <input type="number" min="1" value={bookForm.copiesTotal} onChange={(event) => setBookForm({ ...bookForm, copiesTotal: event.target.value })} />
          </label>
          <label>
            Available copies
            <input type="number" min="0" value={bookForm.copiesAvailable} onChange={(event) => setBookForm({ ...bookForm, copiesAvailable: event.target.value })} />
          </label>
          <label className="form-grid__full">
            Synopsis
            <textarea rows="4" value={bookForm.synopsis} onChange={(event) => setBookForm({ ...bookForm, synopsis: event.target.value })} />
          </label>
          <button className="button" disabled={busyAction === 'book-submit'} type="submit">
            {busyAction === 'book-submit' ? 'Saving...' : editingBookId ? 'Update Book' : 'Add Book'}
          </button>
        </form>
      </aside>

      <section className="panel panel--wide">
        <SectionTitle title="Catalog" subtitle="Search across the seeded 1000-book inventory" />
        <div className="toolbar">
          <input
            className="toolbar__search"
            placeholder="Search title, author, ISBN, publisher"
            value={catalogFilters.search}
            onChange={(event) => setCatalogFilters({ ...catalogFilters, search: event.target.value, page: 1 })}
          />
          <select value={catalogFilters.category} onChange={(event) => setCatalogFilters({ ...catalogFilters, category: event.target.value, page: 1 })}>
            {categories.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <select value={catalogFilters.stock} onChange={(event) => setCatalogFilters({ ...catalogFilters, stock: event.target.value, page: 1 })}>
            {['All', 'Available', 'Low', 'Out'].map((stock) => (
              <option key={stock} value={stock}>
                {stock}
              </option>
            ))}
          </select>
          <select value={catalogFilters.sort} onChange={(event) => setCatalogFilters({ ...catalogFilters, sort: event.target.value, page: 1 })}>
            <option value="title">Title</option>
            <option value="price-desc">Highest price</option>
            <option value="issues-desc">Most issued</option>
            <option value="availability-desc">Most available</option>
          </select>
        </div>

        <div className="table">
          <div className="table__head">
            <span>Book</span>
            <span>Details</span>
            <span>Stock</span>
            <span>Actions</span>
          </div>
          {pagedBooks.map((book) => (
            <article key={book.id} className="table__row">
              <div>
                <strong>{book.title}</strong>
                <p>{book.author}</p>
              </div>
              <div>
                <p>
                  {book.category} | {book.format}
                </p>
                <p>
                  ISBN {book.isbn} | {formatCurrency(book.price, book.priceCurrency)}
                </p>
              </div>
              <div>
                <Pill tone={getInventoryTone(book)}>{book.copiesAvailable} available</Pill>
                <p>
                  {book.copiesTotal} total | Shelf {book.shelf}
                </p>
              </div>
              <div className="button-row">
                <button className="button button--ghost" type="button" onClick={() => startBookEdit(book)}>
                  Edit
                </button>
                <button
                  className="button button--danger"
                  type="button"
                  onClick={() => runAction('delete-book', () => deleteBook(book.id), 'Book removed from catalog.')}
                  disabled={busyAction === 'delete-book'}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>

        <div className="pagination">
          <button className="button button--ghost" type="button" disabled={currentPage <= 1} onClick={() => setCatalogFilters({ ...catalogFilters, page: currentPage - 1 })}>
            Previous
          </button>
          <span>
            Page {currentPage} of {totalPages}
          </span>
          <button className="button button--ghost" type="button" disabled={currentPage >= totalPages} onClick={() => setCatalogFilters({ ...catalogFilters, page: currentPage + 1 })}>
            Next
          </button>
        </div>
      </section>
    </section>
  );

  const renderMembers = () => (
    <section className="content-grid content-grid--split">
      <aside className="panel">
        <SectionTitle
          title={editingMemberId ? 'Edit Member' : 'Add Member'}
          subtitle="Manage membership details and borrower status"
          action={
            editingMemberId ? (
              <button className="button button--ghost" type="button" onClick={resetMemberForm}>
                Cancel
              </button>
            ) : null
          }
        />
        <form className="form-grid" onSubmit={handleMemberSubmit}>
          <label>
            Name
            <input value={memberForm.name} onChange={(event) => setMemberForm({ ...memberForm, name: event.target.value })} required />
          </label>
          <label>
            Email
            <input type="email" value={memberForm.email} onChange={(event) => setMemberForm({ ...memberForm, email: event.target.value })} required />
          </label>
          <label>
            Phone
            <input value={memberForm.phone} onChange={(event) => setMemberForm({ ...memberForm, phone: event.target.value })} required />
          </label>
          <label>
            Membership ID
            <input value={memberForm.membershipId} onChange={(event) => setMemberForm({ ...memberForm, membershipId: event.target.value })} placeholder="Auto-generated if left blank" />
          </label>
          <label>
            Plan
            <select value={memberForm.plan} onChange={(event) => setMemberForm({ ...memberForm, plan: event.target.value })}>
              {['Student', 'Faculty', 'Research', 'Premium'].map((plan) => (
                <option key={plan} value={plan}>
                  {plan}
                </option>
              ))}
            </select>
          </label>
          <label>
            Status
            <select value={memberForm.status} onChange={(event) => setMemberForm({ ...memberForm, status: event.target.value })}>
              {['Active', 'Review', 'Suspended'].map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <button className="button" disabled={busyAction === 'member-submit'} type="submit">
            {busyAction === 'member-submit' ? 'Saving...' : editingMemberId ? 'Update Member' : 'Add Member'}
          </button>
        </form>
      </aside>

      <section className="panel panel--wide">
        <SectionTitle title="Members" subtitle="Borrowing history, plans, and fines at a glance" />
        <div className="table">
          <div className="table__head">
            <span>Member</span>
            <span>Contact</span>
            <span>Account</span>
            <span>Actions</span>
          </div>
          {members.map((member) => (
            <article key={member.id} className="table__row">
              <div>
                <strong>{member.name}</strong>
                <p>{member.membershipId}</p>
              </div>
              <div>
                <p>{member.email}</p>
                <p>{member.phone}</p>
              </div>
              <div>
                <Pill tone={member.status === 'Active' ? 'success' : 'warn'}>{member.status}</Pill>
                <p>
                  {member.plan} | {member.borrowedCount} borrowed | {formatCurrency(member.finesDue)} due
                </p>
              </div>
              <div className="button-row">
                <button className="button button--ghost" type="button" onClick={() => startMemberEdit(member)}>
                  Edit
                </button>
                <button
                  className="button button--danger"
                  type="button"
                  onClick={() => runAction('delete-member', () => deleteMember(member.id), 'Member removed from library records.')}
                  disabled={busyAction === 'delete-member'}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );

  const renderCirculation = () => (
    <section className="content-grid content-grid--split">
      <aside className="panel">
        <SectionTitle title="Issue Book" subtitle="Assign a title, member, and due date window" />
        <form className="form-grid" onSubmit={handleIssueSubmit}>
          <label>
            Book
            <select value={issueForm.bookId} onChange={(event) => setIssueForm({ ...issueForm, bookId: event.target.value })}>
              <option value="">Select a book</option>
              {books
                .filter((book) => Number(book.copiesAvailable) > 0)
                .slice(0, 250)
                .map((book) => (
                  <option key={book.id} value={book.id}>
                    {book.title} ({book.copiesAvailable} available)
                  </option>
                ))}
            </select>
          </label>
          <label>
            Member
            <select value={issueForm.memberId} onChange={(event) => setIssueForm({ ...issueForm, memberId: event.target.value })}>
              <option value="">Select a member</option>
              {members
                .filter((member) => member.status !== 'Suspended')
                .map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} ({member.membershipId})
                  </option>
                ))}
            </select>
          </label>
          <label>
            Due in days
            <input type="number" min="1" max="60" value={issueForm.days} onChange={(event) => setIssueForm({ ...issueForm, days: event.target.value })} />
          </label>
          <label>
            Issued by
            <input value={issueForm.issuedBy} onChange={(event) => setIssueForm({ ...issueForm, issuedBy: event.target.value })} />
          </label>
          <button className="button" type="submit" disabled={busyAction === 'issue-submit'}>
            {busyAction === 'issue-submit' ? 'Issuing...' : 'Issue Book'}
          </button>
        </form>
      </aside>

      <section className="panel panel--wide">
        <SectionTitle title="Loan Desk" subtitle="Track active issues, overdue loans, and quick returns" />
        <div className="table">
          <div className="table__head">
            <span>Loan</span>
            <span>Dates</span>
            <span>Status</span>
            <span>Actions</span>
          </div>
          {loans.slice(0, 18).map((loan) => (
            <article key={loan.id} className="table__row">
              <div>
                <strong>{loan.bookTitle}</strong>
                <p>{loan.memberName}</p>
              </div>
              <div>
                <p>Issued {formatDate(loan.issuedOn)}</p>
                <p>
                  Due {formatDate(loan.dueOn)}
                  {loan.returnedOn ? ` | Returned ${formatDate(loan.returnedOn)}` : ''}
                </p>
              </div>
              <div>
                <Pill tone={getLoanTone(loan)}>{getLoanLabel(loan)}</Pill>
                <p>Fine {formatCurrency(loan.fine || 0)}</p>
              </div>
              <div className="button-row">
                {loan.status === 'active' ? (
                  <button className="button" type="button" disabled={busyAction === `return-${loan.id}`} onClick={() => runAction(`return-${loan.id}`, () => returnBook(loan.id), 'Book returned and account updated.')}>
                    Return
                  </button>
                ) : (
                  <span className="subtle-copy">Closed</span>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );

  const renderActivity = () => (
    <section className="content-grid content-grid--split">
      <aside className="panel">
        <SectionTitle
          title="Database Tools"
          subtitle={
            storageMode === 'firebase'
              ? 'Import live catalog records into Firestore from Google Books'
              : 'Import real book metadata into local storage from Google Books'
          }
        />
        <div className="action-stack">
          <button
            className="button"
            type="button"
            disabled={busyAction === 'import-real-books-500'}
            onClick={() =>
              runAction('import-real-books-500', async () => {
                const result = await importRealBooks(500);
                showNotice(
                  'success',
                  result.added ? `Imported ${result.added} real books.` : 'No new real books were imported.',
                );
              })
            }
          >
            {busyAction === 'import-real-books-500' ? 'Importing books...' : 'Import 500 Real Books'}
          </button>
          <button
            className="button button--ghost"
            type="button"
            disabled={busyAction === 'import-real-books-1000'}
            onClick={() =>
              runAction('import-real-books-1000', async () => {
                const result = await importRealBooks(1000);
                showNotice(
                  'success',
                  result.added ? `Imported ${result.added} more real books.` : 'No additional books were imported.',
                );
              })
            }
          >
            {busyAction === 'import-real-books-1000' ? 'Importing books...' : 'Import 1000 Real Books'}
          </button>
          <button
            className="button button--ghost"
            type="button"
            disabled={busyAction === 'seed-members'}
            onClick={() =>
              runAction('seed-members', async () => {
                const result = await seedMembers(36);
                showNotice('success', result.added ? `Added ${result.added} members.` : 'Member seed already complete.');
              })
            }
          >
            {busyAction === 'seed-members' ? 'Seeding members...' : 'Seed Sample Members'}
          </button>
          <div className="info-box">
            <strong>{storageMode === 'firebase' ? 'Firebase live' : 'Demo mode active'}</strong>
            <p>
              {storageMode === 'firebase'
                ? 'Books, members, issues, and activity are writing to Firestore. Real book imports use Google Books metadata.'
                : 'Add Firebase keys in .env to switch from local demo storage to Firestore. Real book imports use Google Books metadata.'}
            </p>
          </div>
        </div>
      </aside>

      <section className="panel panel--wide">
        <SectionTitle title="Recent Activity" subtitle="Catalog changes, issues, returns, and seed events" />
        <div className="timeline">
          {activity.slice(0, 16).map((entry) => (
            <article key={entry.id} className="timeline__item">
              <div className="timeline__dot" />
              <div>
                <strong>{entry.message}</strong>
                <p>
                  {entry.type} | {formatDate(entry.createdAt)}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>
    </section>
  );

  return (
    <div className="app-shell">
      <header className="hero">
        <div className="hero__overlay" />
        <div className="hero__content">
          <Pill tone={storageMode === 'firebase' ? 'success' : 'warn'}>
            {storageMode === 'firebase' ? 'Firebase Connected' : 'Demo Mode'}
          </Pill>
          <h1>Library Flow</h1>
          <p>
            Modern library operations for cataloging, member handling, issue tracking, overdue
            control, and Firebase-backed inventory.
          </p>
          <div className="hero__meta">
            <span>{books.length} books</span>
            <span>{members.length} members</span>
            <span>{activeLoans.length} active issues</span>
            <span>{overdueLoans.length} overdue</span>
          </div>
        </div>
      </header>

      <main className="app-main">
        <Notice notice={notice} />
        <nav className="tabs" aria-label="Library sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`tabs__button ${activeTab === tab.id ? 'tabs__button--active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {loading ? (
          <section className="loading-state">
            <div className="loading-state__spinner" />
            <p>Loading the library workspace...</p>
          </section>
        ) : (
          <>
            {activeTab === 'dashboard' && renderDashboard()}
            {activeTab === 'catalog' && renderCatalog()}
            {activeTab === 'members' && renderMembers()}
            {activeTab === 'circulation' && renderCirculation()}
            {activeTab === 'activity' && renderActivity()}
          </>
        )}
      </main>
    </div>
  );
}

export default App;
