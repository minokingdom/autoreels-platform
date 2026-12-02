'use strict';

const db = require('./db');
const { effectiveSubscription } = require('./comp-pro');
const { isActive, trialFor } = require('./usage');
const { PLANS } = require('./plans');

async function readMembers(search, page) {
  const size = 25;
  const { rows } = await db.query(`
    SELECT u.id, u.name, u.phone, u.title, u.branch, u.industry, u.specialty, u.created_at,
           s.plan, s.status, s.current_period_end, s.cancel_at_period_end
      FROM ar_users u LEFT JOIN ar_subscriptions s ON s.user_id = u.id
     WHERE $1 = '' OR u.id::text = $1 OR strpos(lower(u.name), lower($1)) > 0
           OR strpos(lower(u.branch), lower($1)) > 0
     ORDER BY u.id DESC LIMIT $2 OFFSET $3`, [search, size + 1, (page - 1) * size]);
  const members = rows.slice(0, size).map(user => {
    const sub = effectiveSubscription(user, user.plan ? user : null);
    const active = Boolean(isActive(sub));
    const tier = active ? sub.plan : 'free';
    return {
      id: String(user.id), name: user.name, title: user.title, branch: user.branch,
      industry: user.industry, specialty: user.specialty, joinedAt: user.created_at,
      tier, grade: sub?.comp ? '무상 PRO' : active ? PLANS[tier]?.name || tier : '무료',
      trial: active ? null : trialFor(user.created_at),
      subscription: sub && {
        plan: sub.comp ? '무상 PRO' : PLANS[sub.plan]?.name || sub.plan,
        status: sub.status, active, complimentary: Boolean(sub.comp),
        endsAt: sub.current_period_end, cancelAtEnd: Boolean(sub.cancel_at_period_end)
      }
    };
  });
  return { members, hasNext: rows.length > size };
}

module.exports = { readMembers };
