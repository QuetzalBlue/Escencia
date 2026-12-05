import { Router } from 'express';
import { publicUser, requireUser } from '../auth.js';
import { HttpError, badRequest, forbidden, intId, notFound, oneOf, text, url } from '../http.js';
import { MAX_IMAGES, imageUrls, removeFiles, saveImage, upload } from '../images.js';

export const CATEGORIES = ['proyecto', 'emprendimiento', 'voluntariado', 'vacante', 'social'];
const PAGE_SIZE = 12;

const authorOf = (row) =>
  publicUser({
    id: row.user_id,
    name: row.a_name,
    level: row.a_level,
    school: row.a_school,
    city: row.a_city,
    bio: '',
    avatar: row.a_avatar,
    role: row.a_role,
    created_at: null,
  });

const POST_SELECT = `
  SELECT p.*, u.name AS a_name, u.level AS a_level, u.school AS a_school, u.city AS a_city,
         u.avatar AS a_avatar, u.role AS a_role, u.status AS a_status,
         (SELECT COUNT(*) FROM reactions r WHERE r.post_id = p.id) AS reaction_count,
         (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id AND c.status = 'visible') AS comment_count,
         EXISTS (SELECT 1 FROM reactions r WHERE r.post_id = p.id AND r.user_id = @me) AS reacted
  FROM posts p JOIN users u ON u.id = p.user_id`;

/** Construye la lista de publicaciones con autor, imágenes y contadores. */
export function queryPosts(db, viewer, { category, q, authorId, before, limit = PAGE_SIZE, includeHidden = false }) {
  const where = [];
  const params = { me: viewer.id, limit: limit + 1 };
  if (!includeHidden) where.push("p.status = 'visible' AND u.status = 'active'");
  if (category) {
    where.push('p.category = @category');
    params.category = category;
  }
  if (authorId) {
    where.push('p.user_id = @authorId');
    params.authorId = authorId;
  }
  if (before) {
    where.push('p.id < @before');
    params.before = before;
  }
  if (q) {
    params.q = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    where.push(
      `(p.title LIKE @q ESCAPE '\\' OR p.body LIKE @q ESCAPE '\\' OR p.community LIKE @q ESCAPE '\\'
        OR u.name LIKE @q ESCAPE '\\' OR u.school LIKE @q ESCAPE '\\')`,
    );
  }
  const sql = `${POST_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.id DESC LIMIT @limit`;
  const rows = db.prepare(sql).all(params);
  const hasMore = rows.length > limit;
  const page = rows.slice(0, limit);
  return { posts: withImages(db, page, viewer), nextCursor: hasMore ? page[page.length - 1].id : null };
}

function withImages(db, rows, viewer) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const imgs = db
    .prepare(`SELECT * FROM post_images WHERE post_id IN (${ids.map(() => '?').join(',')}) ORDER BY post_id, position`)
    .all(...ids);
  const byPost = new Map();
  for (const img of imgs) {
    if (!byPost.has(img.post_id)) byPost.set(img.post_id, []);
    byPost.get(img.post_id).push(imageUrls(img));
  }
  return rows.map((row) => postView(row, byPost.get(row.id) || [], viewer));
}

function postView(row, images, viewer) {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    body: row.body,
    community: row.community,
    link: row.link,
    status: row.status,
    createdAt: row.created_at,
    author: authorOf(row),
    authorSuspended: row.a_status !== 'active',
    images,
    reactions: row.reaction_count,
    comments: row.comment_count,
    reacted: !!row.reacted,
    canDelete: viewer.role === 'admin' || viewer.id === row.user_id,
  };
}

/** Una publicación es visible para su autor y el equipo aunque esté oculta. */
function loadPost(db, viewer, id) {
  const row = db.prepare(`${POST_SELECT} WHERE p.id = @id`).get({ id, me: viewer.id });
  if (!row) throw notFound('Esta publicación no existe o fue eliminada.');
  const visible = row.status === 'visible' && row.a_status === 'active';
  if (!visible && viewer.role !== 'admin' && viewer.id !== row.user_id) {
    throw notFound('Esta publicación no existe o fue eliminada.');
  }
  return row;
}

export function categoryCounts(db) {
  const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const rows = db
    .prepare(
      `SELECT p.category, COUNT(*) AS n FROM posts p JOIN users u ON u.id = p.user_id
       WHERE p.status = 'visible' AND u.status = 'active' GROUP BY p.category`,
    )
    .all();
  for (const r of rows) counts[r.category] = r.n;
  return counts;
}

const commentView = (c, viewer) => ({
  id: c.id,
  body: c.body,
  status: c.status,
  createdAt: c.created_at,
  author: publicUser({ id: c.user_id, name: c.a_name, level: c.a_level, school: c.a_school, avatar: c.a_avatar, role: c.a_role }),
  canDelete: viewer.role === 'admin' || viewer.id === c.user_id,
});

export function postRoutes({ db, uploadsDir }) {
  const r = Router();
  r.use(requireUser);

  r.get('/posts', (req, res) => {
    const category = req.query.category ? oneOf(req.query.category, CATEGORIES, 'La categoría') : null;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
    const before = req.query.before ? intId(req.query.before) : null;
    const result = queryPosts(db, req.user, { category, q, before });
    res.json({ ...result, counts: before ? undefined : categoryCounts(db) });
  });

  r.get('/posts/:id', (req, res) => {
    const id = intId(req.params.id);
    const row = loadPost(db, req.user, id);
    const [post] = withImages(db, [row], req.user);
    const isAdmin = req.user.role === 'admin';
    const comments = db
      .prepare(
        `SELECT c.*, u.name AS a_name, u.level AS a_level, u.school AS a_school, u.avatar AS a_avatar, u.role AS a_role
         FROM comments c JOIN users u ON u.id = c.user_id
         WHERE c.post_id = ? ${isAdmin ? '' : "AND c.status = 'visible' AND u.status = 'active'"}
         ORDER BY c.id`,
      )
      .all(id)
      .map((c) => commentView(c, req.user));
    res.json({ post, comments });
  });

  r.post('/posts', upload.array('images', MAX_IMAGES), async (req, res) => {
    const b = req.body ?? {};
    const data = {
      category: oneOf(b.category, CATEGORIES, 'La categoría'),
      title: text(b.title, { field: 'El título', min: 4, max: 120 }),
      body: text(b.body, { field: 'La descripción', min: 10, max: 5000 }),
      community: text(b.community, { field: 'La comunidad', max: 120, required: false }),
      link: url(b.link),
    };
    const files = req.files || [];
    const saved = [];
    try {
      for (const f of files) saved.push(await saveImage(f.buffer, uploadsDir));
      const id = db.transaction(() => {
        const { lastInsertRowid } = db
          .prepare('INSERT INTO posts (user_id, category, title, body, community, link) VALUES (@userId, @category, @title, @body, @community, @link)')
          .run({ ...data, userId: req.user.id });
        const insImg = db.prepare('INSERT INTO post_images (post_id, file, width, height, position) VALUES (?, ?, ?, ?, ?)');
        saved.forEach((img, i) => insImg.run(lastInsertRowid, img.file, img.width, img.height, i));
        return Number(lastInsertRowid);
      })();
      const [post] = withImages(db, [loadPost(db, req.user, id)], req.user);
      res.status(201).json({ post });
    } catch (err) {
      await removeFiles(uploadsDir, saved.flatMap((s) => [`${s.file}.webp`, `${s.file}-sm.webp`]));
      throw err;
    }
  });

  r.delete('/posts/:id', async (req, res) => {
    const id = intId(req.params.id);
    const row = loadPost(db, req.user, id);
    if (req.user.role !== 'admin' && row.user_id !== req.user.id) throw forbidden();
    const files = db.prepare('SELECT file FROM post_images WHERE post_id = ?').all(id);
    db.prepare('DELETE FROM posts WHERE id = ?').run(id);
    await removeFiles(uploadsDir, files.flatMap((f) => [`${f.file}.webp`, `${f.file}-sm.webp`]));
    res.json({ ok: true });
  });

  r.post('/posts/:id/reactions', (req, res) => {
    const id = intId(req.params.id);
    loadPost(db, req.user, id);
    const del = db.prepare('DELETE FROM reactions WHERE post_id = ? AND user_id = ?').run(id, req.user.id);
    if (!del.changes) db.prepare('INSERT INTO reactions (post_id, user_id) VALUES (?, ?)').run(id, req.user.id);
    const { n } = db.prepare('SELECT COUNT(*) AS n FROM reactions WHERE post_id = ?').get(id);
    res.json({ reacted: !del.changes, reactions: n });
  });

  r.post('/posts/:id/comments', (req, res) => {
    const id = intId(req.params.id);
    const row = loadPost(db, req.user, id);
    if (row.status !== 'visible') throw badRequest('No se puede comentar una publicación oculta.');
    const body = text(req.body?.body, { field: 'El comentario', min: 1, max: 2000 });
    const { lastInsertRowid } = db.prepare('INSERT INTO comments (post_id, user_id, body) VALUES (?, ?, ?)').run(id, req.user.id, body);
    const c = db
      .prepare(
        `SELECT c.*, u.name AS a_name, u.level AS a_level, u.school AS a_school, u.avatar AS a_avatar, u.role AS a_role
         FROM comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`,
      )
      .get(lastInsertRowid);
    res.status(201).json({ comment: commentView(c, req.user) });
  });

  r.delete('/comments/:id', (req, res) => {
    const id = intId(req.params.id);
    const c = db.prepare('SELECT * FROM comments WHERE id = ?').get(id);
    if (!c) throw notFound('Este comentario ya no existe.');
    if (req.user.role !== 'admin' && c.user_id !== req.user.id) throw forbidden();
    db.prepare('DELETE FROM comments WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  r.post('/reports', (req, res) => {
    const b = req.body ?? {};
    const reason = text(b.reason, { field: 'El motivo', min: 3, max: 300 });
    let postId = null;
    let commentId = null;
    if (b.postId) {
      postId = intId(b.postId);
      loadPost(db, req.user, postId);
    } else if (b.commentId) {
      commentId = intId(b.commentId);
      const c = db.prepare('SELECT post_id FROM comments WHERE id = ?').get(commentId);
      if (!c) throw notFound('Este comentario ya no existe.');
      loadPost(db, req.user, c.post_id);
    } else {
      throw badRequest('Indica qué quieres reportar.');
    }
    try {
      db.prepare('INSERT INTO reports (post_id, comment_id, reporter_id, reason) VALUES (?, ?, ?, ?)').run(postId, commentId, req.user.id, reason);
    } catch (err) {
      if (String(err.code).startsWith('SQLITE_CONSTRAINT')) throw new HttpError(409, 'Ya reportaste esto. El equipo lo está revisando.');
      throw err;
    }
    res.status(201).json({ ok: true });
  });

  r.get('/users/:id', (req, res) => {
    const id = intId(req.params.id);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    const isSelf = req.user.id === id;
    const isAdmin = req.user.role === 'admin';
    if (!u || (u.status !== 'active' && !isAdmin)) throw notFound('Este perfil no existe.');
    const before = req.query.before ? intId(req.query.before) : null;
    const result = queryPosts(db, req.user, { authorId: id, before, includeHidden: isSelf || isAdmin });
    const stats = db
      .prepare(
        `SELECT COUNT(*) AS posts,
                (SELECT COUNT(*) FROM reactions r JOIN posts p2 ON p2.id = r.post_id WHERE p2.user_id = @id) AS reactions
         FROM posts WHERE user_id = @id AND status = 'visible'`,
      )
      .get({ id });
    res.json({ user: { ...publicUser(u), suspended: u.status !== 'active' }, stats, ...result });
  });

  return r;
}
