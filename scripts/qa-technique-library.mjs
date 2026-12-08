import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { strict as assert } from 'node:assert';
import { before, after, test } from 'node:test';
const { PGlite } = await import(process.argv[2] ? pathToFileURL(process.argv[2]).href : '@electric-sql/pglite');
const db = new PGlite();
before(async () => {
  await db.exec(`CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT '11111111-1111-4111-8111-111111111111'::uuid $$;
    CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql AS $$ SELECT jsonb_build_object('is_anonymous',coalesce(nullif(current_setting('test.anonymous',true),''),'false')::boolean) $$;`);
  await db.exec(await readFile(new URL('../supabase/migrations/20261208112011_smartreino_technique_library.sql',import.meta.url),'utf8'));
});
after(async () => { await db.close(); });
test('cinco técnicas importadas com origem e hash do documento', async () => {
  const rows=(await db.query('SELECT * FROM smart_treino_techniques ORDER BY id')).rows;
  assert.equal(rows.length,5);
  assert.deepEqual(rows.map(row=>row.id),['bi-set-super-set','cadencia-lenta','drop-set','ponto-zero-isometria','rest-pause']);
  assert.ok(rows.every(row=>row.source_document==='Treinos & Técnicas.html'&&row.source_sha256==='367cff4b2ac8e34e3e4037cb1abcb30c77886708841c3c85b14c85066bd54f56'));
});
test('parâmetros são fiéis à origem, sem inventar segundos de cadência', async () => {
  const rows=(await db.query('SELECT id,source_reference FROM smart_treino_techniques')).rows;
  const refs=Object.fromEntries(rows.map(row=>[row.id,row.source_reference]));
  assert.deepEqual(refs['drop-set'].load_reduction_percent,[20,30]);
  assert.deepEqual(refs['rest-pause'].pause_seconds,[10,15]);
  assert.equal(refs['cadencia-lenta'].seconds_per_phase,null);
  assert.equal(refs['bi-set-super-set'].rest_between_exercises_seconds,0);
});
test('catálogo permite leitura autenticada e recusa escrita e acesso anon', async () => {
  const grant=(await db.query("SELECT has_table_privilege('anon','smart_treino_techniques','SELECT') AS anon,has_table_privilege('authenticated','smart_treino_techniques','UPDATE') AS writes")).rows[0];
  assert.equal(grant.anon,false);assert.equal(grant.writes,false);
  try {await db.exec('BEGIN; SET LOCAL ROLE authenticated');assert.equal((await db.query('SELECT * FROM smart_treino_techniques')).rows.length,5);}
  finally {await db.exec('ROLLBACK');}
});
test('RLS oculta técnicas inativas', async () => {
  try {await db.exec("BEGIN; UPDATE smart_treino_techniques SET is_active=false WHERE id='drop-set'; SET LOCAL ROLE authenticated");assert.equal((await db.query('SELECT * FROM smart_treino_techniques')).rows.length,4);}
  finally {await db.exec('ROLLBACK');}
});
test('RLS recusa leitura de sessão anônima autenticada', async () => {
  try {await db.exec("BEGIN; SELECT set_config('test.anonymous','true',true); SET LOCAL ROLE authenticated");assert.equal((await db.query('SELECT * FROM smart_treino_techniques')).rows.length,0);}
  finally {await db.exec('ROLLBACK');}
});
