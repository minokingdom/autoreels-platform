'use strict';
// /admin 스타일 수집 화면에서 원치 않는 참조 스타일을 스튜디오 노출에서 제외·복구합니다.
// PostgreSQL ar_hidden_styles 테이블에 저장해 Vercel 서버리스 재배포·재시작 뒤에도 유지됩니다.
const db = require('./db');

let ensurePromise = null;

async function ensureTable() {
  if (!ensurePromise) {
    ensurePromise = db.query(`
      CREATE TABLE IF NOT EXISTS ar_hidden_styles (
        style_id TEXT PRIMARY KEY,
        style_name TEXT NOT NULL DEFAULT '',
        hidden_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `).catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  return ensurePromise;
}

async function listHiddenStyleIds() {
  try {
    await ensureTable();
    const res = await db.query('SELECT style_id FROM ar_hidden_styles ORDER BY hidden_at DESC');
    return res.rows.map((r) => String(r.style_id || '').trim()).filter(Boolean);
  } catch (_) {
    return [];
  }
}

async function applyStyleAction(body) {
  const op = String(body?.op || '').trim();
  const styleId = String(body?.styleId || '').trim();
  const styleName = String(body?.styleName || '').trim().slice(0, 80);

  if (!/^[a-zA-Z0-9_-]{2,80}$/.test(styleId)) {
    return { status: 400, body: { ok: false, error: 'invalid_style_id', message: '유효한 스타일 ID가 아닙니다.' } };
  }
  if (op !== 'hide' && op !== 'restore') {
    return { status: 400, body: { ok: false, error: 'invalid_op', message: '지원하지 않는 작업입니다.' } };
  }

  await ensureTable();
  if (op === 'hide') {
    await db.query(
      `INSERT INTO ar_hidden_styles (style_id, style_name, hidden_at)
       VALUES ($1, $2, now())
       ON CONFLICT (style_id)
       DO UPDATE SET style_name = EXCLUDED.style_name, hidden_at = now()`,
      [styleId, styleName]
    );
  } else {
    await db.query('DELETE FROM ar_hidden_styles WHERE style_id = $1', [styleId]);
  }

  const hiddenIds = await listHiddenStyleIds();
  const label = styleName || styleId;
  return {
    status: 200,
    body: {
      ok: true,
      op,
      styleId,
      hiddenIds,
      message: op === 'hide'
        ? `'${label}' 스타일을 스튜디오 노출에서 제외했습니다.`
        : `'${label}' 스타일을 스튜디오에 다시 복구했습니다.`
    }
  };
}

module.exports = {
  listHiddenStyleIds,
  applyStyleAction
};
