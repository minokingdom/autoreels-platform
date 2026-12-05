// Integration test: install @electric-sql/pglite in the test environment.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {randomUUID} = require('node:crypto');
const {PGlite} = require('@electric-sql/pglite');
const db = require('../lib/server/db');
const support = require('../lib/server/support-queue');
(async () => {
  const sql = new PGlite();
  try {
    await sql.exec('CREATE TABLE ar_users(id BIGINT PRIMARY KEY, name TEXT, branch TEXT); CREATE TABLE ar_projects(id UUID PRIMARY KEY, user_id BIGINT, name TEXT); INSERT INTO ar_users(id) VALUES(1),(2),(3)');
    const schema = fs.readFileSync(require.resolve('../lib/server/db'),'utf8').split('CREATE TABLE IF NOT EXISTS ar_support_requests (')[1].split('CREATE INDEX IF NOT EXISTS ar_projects_user_idx')[0];
    await sql.exec('CREATE TABLE IF NOT EXISTS ar_support_requests (' + schema);
    db.query = sql.query.bind(sql);
    const member = {id:1}, first = {id:2,name:'A'}, other = {id:3,name:'B'};
    const device = randomUUID();
    const {ticket} = await support.customer(member,{op:'create',device});
    const context = {id:ticket.id,device};
    assert.equal((await support.customer(member,{op:'create',device})).ticket.id,ticket.id);
    assert.equal((await support.customer(member,{op:'read',device:randomUUID()})).ticket,null);
    await assert.rejects(support.customer(member,{...context,op:'approve'}),{status:409});
    await support.operator(first,{id:ticket.id,op:'claim'});
    await assert.rejects(support.operator(other,{id:ticket.id,op:'claim'}),{status:409});
    await assert.rejects(support.customer(other,{...context,op:'approve'}),{status:409});
    delete process.env.AR_RUSTDESK_PUBLIC_KEY;
    assert.equal((await support.customer(member,{...context,op:'approve'})).server,null);
    await assert.rejects(support.customer(member,{...context,op:'share-peer',peer:'123456789'}),{status:409});
    process.env.AR_RUSTDESK_PUBLIC_KEY=Buffer.alloc(32,1).toString('base64');
    await assert.rejects(support.customer(member,{...context,op:'share-peer',peer:'password'}),{status:400});
    await support.customer(member,{...context,op:'share-peer',peer:'123 456 789'});
    assert.equal((await support.operator(first)).tickets[0].peer_id,'123456789');
    assert.equal((await support.operator(other)).tickets[0].peer_id,null);
    await assert.rejects(support.operator(other,{id:ticket.id,op:'end'}),{status:409});
    await support.customer(member,{...context,op:'end'});
    assert.equal((await sql.query('SELECT * FROM ar_support_requests')).rows.length,0);
    await assert.rejects(support.customer(member,{...context,op:'share-peer',peer:'123456789'}),{status:409});
    await support.customer(member,{op:'create',device});
    await sql.exec("UPDATE ar_support_requests SET expires_at=now()-interval '1 second'");
    assert.equal((await support.customer(member,{op:'read',device})).ticket,null);
    await support.cleanExpired();
    assert.equal((await sql.query('SELECT * FROM ar_support_requests')).rows.length,0);
    console.log('PASS assignment, customer consent, restricted ID, deletion, expiry');
  } finally {await sql.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
