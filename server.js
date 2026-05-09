require('dotenv').config();
const express = require('express');
const session = require('express-session');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const { marked } = require('marked');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 8080;
const SITE_NAME = process.env.SITE_NAME || 'My Site';

const ADMIN_HASH = bcrypt.hashSync(process.env.ADMIN_PASSWORD || 'changeme', 10);

const uploadsDir = process.env.UPLOADS_DIR || path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// File upload config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, unique + path.extname(file.originalname));
  }
});
const upload = multer({ storage });

// App setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.static(path.join(__dirname, 'public')));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'please-change-this-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 24 * 60 * 60 * 1000 }
}));

const requireAuth = (req, res, next) => {
  if (req.session.isAdmin) return next();
  res.redirect('/admin/login');
};

const slugify = (text) =>
  text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const formatSize = (bytes) => {
  if (!bytes) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
};

// ─────────────────────────────────────────
//  PUBLIC ROUTES
// ─────────────────────────────────────────

app.get('/', (req, res) => {
  const posts = db.getPosts({ published: true }).slice(0, 5);
  const files = db.getFiles({ is_public: true }).slice(0, 6);
  res.render('home', { posts, files, siteName: SITE_NAME, formatSize });
});

app.get('/blog', (req, res) => {
  const posts = db.getPosts({ published: true });
  res.render('blog', { posts, siteName: SITE_NAME });
});

app.get('/blog/:slug', (req, res) => {
  const post = db.getPostBySlug(req.params.slug);
  if (!post || !post.published) return res.status(404).render('404', { siteName: SITE_NAME });
  post.html = marked(post.content);
  res.render('post', { post, siteName: SITE_NAME });
});

app.get('/archives', (req, res) => {
  const files = db.getFiles({ is_public: true });
  const categories = [...new Set(files.map(f => f.category).filter(Boolean))];
  res.render('archives', { files, categories, siteName: SITE_NAME, formatSize });
});

app.get('/download/:id', (req, res) => {
  const file = db.getFile(req.params.id);
  if (!file) return res.status(404).send('File not found');
  if (!file.is_public && !req.session.isAdmin) return res.status(403).send('Access denied');
  const filePath = path.join(uploadsDir, file.filename);
  if (!fs.existsSync(filePath)) return res.status(404).send('File missing from disk');
  res.download(filePath, file.original_name);
});

// ─────────────────────────────────────────
//  ADMIN AUTH
// ─────────────────────────────────────────

app.get('/admin/login', (req, res) => {
  if (req.session.isAdmin) return res.redirect('/admin');
  res.render('admin/login', { siteName: SITE_NAME, error: null });
});

app.post('/admin/login', (req, res) => {
  if (bcrypt.compareSync(req.body.password || '', ADMIN_HASH)) {
    req.session.isAdmin = true;
    res.redirect('/admin');
  } else {
    res.render('admin/login', { siteName: SITE_NAME, error: 'Wrong password. Try again.' });
  }
});

app.get('/admin/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/');
});

// ─────────────────────────────────────────
//  ADMIN DASHBOARD
// ─────────────────────────────────────────

app.get('/admin', requireAuth, (req, res) => {
  res.render('admin/dashboard', {
    siteName: SITE_NAME,
    postCount: db.countPosts(),
    publishedCount: db.countPublishedPosts(),
    fileCount: db.countFiles(),
    publicFileCount: db.countPublicFiles(),
    recentPosts: db.getPosts().slice(0, 5),
    recentFiles: db.getFiles().slice(0, 5),
    formatSize
  });
});

// ─────────────────────────────────────────
//  ADMIN POSTS
// ─────────────────────────────────────────

app.get('/admin/posts', requireAuth, (req, res) => {
  res.render('admin/posts', { posts: db.getPosts(), siteName: SITE_NAME });
});

app.get('/admin/posts/new', requireAuth, (req, res) => {
  res.render('admin/edit-post', { siteName: SITE_NAME, post: null, error: null });
});

app.post('/admin/posts/new', requireAuth, (req, res) => {
  const { title, content, excerpt, published } = req.body;
  if (!title || !content) {
    return res.render('admin/edit-post', { siteName: SITE_NAME, post: req.body, error: 'Title and content are required.' });
  }
  let slug = slugify(title);
  if (db.slugExists(slug)) slug += '-' + Date.now();
  db.createPost({ title, slug, content, excerpt, published });
  res.redirect('/admin/posts');
});

app.get('/admin/posts/:id/edit', requireAuth, (req, res) => {
  const post = db.getPost(req.params.id);
  if (!post) return res.status(404).send('Post not found');
  res.render('admin/edit-post', { siteName: SITE_NAME, post, error: null });
});

app.post('/admin/posts/:id/edit', requireAuth, (req, res) => {
  const { title, content, excerpt, published } = req.body;
  if (!title || !content) {
    return res.render('admin/edit-post', { siteName: SITE_NAME, post: { ...req.body, id: req.params.id }, error: 'Title and content are required.' });
  }
  db.updatePost(req.params.id, { title, content, excerpt, published });
  res.redirect('/admin/posts');
});

app.post('/admin/posts/:id/delete', requireAuth, (req, res) => {
  db.deletePost(req.params.id);
  res.redirect('/admin/posts');
});

app.post('/admin/posts/:id/toggle', requireAuth, (req, res) => {
  db.togglePostPublished(req.params.id);
  res.redirect('/admin/posts');
});

// ─────────────────────────────────────────
//  ADMIN FILES
// ─────────────────────────────────────────

app.get('/admin/files', requireAuth, (req, res) => {
  res.render('admin/files', { files: db.getFiles(), siteName: SITE_NAME, formatSize });
});

app.post('/admin/files/upload', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) return res.redirect('/admin/files');
  const { title, description, category, is_public } = req.body;
  db.createFile({
    filename: req.file.filename,
    original_name: req.file.originalname,
    title, description, category, is_public,
    size: req.file.size
  });
  res.redirect('/admin/files');
});

app.post('/admin/files/:id/toggle', requireAuth, (req, res) => {
  db.toggleFilePublic(req.params.id);
  res.redirect('/admin/files');
});

app.post('/admin/files/:id/delete', requireAuth, (req, res) => {
  const file = db.getFile(req.params.id);
  if (file) {
    const fp = path.join(uploadsDir, file.filename);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
    db.deleteFile(req.params.id);
  }
  res.redirect('/admin/files');
});

// ─────────────────────────────────────────
//  404
// ─────────────────────────────────────────

app.use((req, res) => {
  res.status(404).render('404', { siteName: SITE_NAME });
});

app.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`));
