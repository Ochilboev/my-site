const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

const db = {
  // ── Posts ──────────────────────────────────
  async getPosts(filter = {}) {
    let query = supabase.from('posts').select('*').order('created_at', { ascending: false });
    if (filter.published !== undefined) query = query.eq('published', filter.published);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async getPost(id) {
    const { data } = await supabase.from('posts').select('*').eq('id', id).single();
    return data || null;
  },

  async getPostBySlug(slug) {
    const { data } = await supabase.from('posts').select('*').eq('slug', slug).single();
    return data || null;
  },

  async slugExists(slug) {
    const { data } = await supabase.from('posts').select('id').eq('slug', slug).maybeSingle();
    return !!data;
  },

  async createPost({ title, slug, content, excerpt, published }) {
    const { data, error } = await supabase.from('posts').insert({
      title, slug, content,
      excerpt: excerpt || '',
      published: !!published
    }).select().single();
    if (error) throw error;
    return data;
  },

  async updatePost(id, { title, content, excerpt, published }) {
    const { error } = await supabase.from('posts').update({
      title, content,
      excerpt: excerpt || '',
      published: !!published,
      updated_at: new Date().toISOString()
    }).eq('id', id);
    if (error) throw error;
  },

  async togglePostPublished(id) {
    const post = await this.getPost(id);
    if (post) await supabase.from('posts').update({ published: !post.published }).eq('id', id);
  },

  async deletePost(id) {
    await supabase.from('posts').delete().eq('id', id);
  },

  async countPosts() {
    const { count } = await supabase.from('posts').select('*', { count: 'exact', head: true });
    return count || 0;
  },

  async countPublishedPosts() {
    const { count } = await supabase.from('posts').select('*', { count: 'exact', head: true }).eq('published', true);
    return count || 0;
  },

  // ── Files ──────────────────────────────────
  async getFiles(filter = {}) {
    let query = supabase.from('files').select('*').order('uploaded_at', { ascending: false });
    if (filter.is_public !== undefined) query = query.eq('is_public', filter.is_public);
    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  },

  async getFile(id) {
    const { data } = await supabase.from('files').select('*').eq('id', id).single();
    return data || null;
  },

  async createFile({ filename, original_name, title, description, category, is_public, size }) {
    const { data, error } = await supabase.from('files').insert({
      filename, original_name,
      title: title || original_name,
      description: description || '',
      category: category || '',
      is_public: !!is_public,
      size: size || 0
    }).select().single();
    if (error) throw error;
    return data;
  },

  async toggleFilePublic(id) {
    const file = await this.getFile(id);
    if (file) await supabase.from('files').update({ is_public: !file.is_public }).eq('id', id);
  },

  async deleteFile(id) {
    const file = await this.getFile(id);
    if (file) {
      await supabase.storage.from('uploads').remove([file.filename]);
      await supabase.from('files').delete().eq('id', id);
    }
  },

  async countFiles() {
    const { count } = await supabase.from('files').select('*', { count: 'exact', head: true });
    return count || 0;
  },

  async countPublicFiles() {
    const { count } = await supabase.from('files').select('*', { count: 'exact', head: true }).eq('is_public', true);
    return count || 0;
  },

  // ── Storage ────────────────────────────────
  async uploadFile(filename, buffer, mimetype) {
    const { error } = await supabase.storage.from('uploads').upload(filename, buffer, {
      contentType: mimetype,
      upsert: false
    });
    if (error) throw error;
  },

  async getSignedUrl(filename) {
    const { data, error } = await supabase.storage.from('uploads').createSignedUrl(filename, 3600);
    if (error) throw error;
    return data.signedUrl;
  }
};

module.exports = { db, supabase };
