const fs = require('fs');
const path = require('path');

const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
const dbFile = path.join(dataDir, 'db.json');

if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

function load() {
  if (fs.existsSync(dbFile)) {
    return JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  }
  return { posts: [], files: [], nextPostId: 1, nextFileId: 1 };
}

function save(data) {
  fs.writeFileSync(dbFile, JSON.stringify(data, null, 2));
}

const db = {
  // ── Posts ──────────────────────────────────
  getPosts(filter = {}) {
    let posts = load().posts;
    if (filter.published !== undefined) posts = posts.filter(p => p.published === filter.published);
    return posts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  },

  getPost(id) {
    return load().posts.find(p => p.id === Number(id)) || null;
  },

  getPostBySlug(slug) {
    return load().posts.find(p => p.slug === slug) || null;
  },

  slugExists(slug) {
    return !!load().posts.find(p => p.slug === slug);
  },

  createPost({ title, slug, content, excerpt, published }) {
    const data = load();
    const post = {
      id: data.nextPostId++,
      title, slug, content,
      excerpt: excerpt || '',
      published: published ? true : false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    data.posts.push(post);
    save(data);
    return post;
  },

  updatePost(id, { title, content, excerpt, published }) {
    const data = load();
    const post = data.posts.find(p => p.id === Number(id));
    if (post) {
      post.title = title;
      post.content = content;
      post.excerpt = excerpt || '';
      post.published = published ? true : false;
      post.updated_at = new Date().toISOString();
      save(data);
    }
  },

  togglePostPublished(id) {
    const data = load();
    const post = data.posts.find(p => p.id === Number(id));
    if (post) { post.published = !post.published; save(data); }
  },

  deletePost(id) {
    const data = load();
    data.posts = data.posts.filter(p => p.id !== Number(id));
    save(data);
  },

  countPosts() { return load().posts.length; },
  countPublishedPosts() { return load().posts.filter(p => p.published).length; },

  // ── Files ──────────────────────────────────
  getFiles(filter = {}) {
    let files = load().files;
    if (filter.is_public !== undefined) files = files.filter(f => f.is_public === filter.is_public);
    return files.sort((a, b) => new Date(b.uploaded_at) - new Date(a.uploaded_at));
  },

  getFile(id) {
    return load().files.find(f => f.id === Number(id)) || null;
  },

  createFile({ filename, original_name, title, description, category, is_public, size }) {
    const data = load();
    const file = {
      id: data.nextFileId++,
      filename, original_name,
      title: title || original_name,
      description: description || '',
      category: category || '',
      is_public: is_public ? true : false,
      size: size || 0,
      uploaded_at: new Date().toISOString()
    };
    data.files.push(file);
    save(data);
    return file;
  },

  toggleFilePublic(id) {
    const data = load();
    const file = data.files.find(f => f.id === Number(id));
    if (file) { file.is_public = !file.is_public; save(data); }
  },

  deleteFile(id) {
    const data = load();
    data.files = data.files.filter(f => f.id !== Number(id));
    save(data);
  },

  countFiles() { return load().files.length; },
  countPublicFiles() { return load().files.filter(f => f.is_public).length; }
};

module.exports = db;
