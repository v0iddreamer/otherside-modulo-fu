/**
 * Quem usava um tema que saiu: o que a mesa e o jogador veem ao atualizar, e se dá para trocar depois.
 * Uso: NODE_PATH=$(npm root -g) node prototype/telas/verify-antigos.cjs
 */
const assert = require('node:assert/strict');
const mesa = require('./leque-mesa.cjs');
const SAIRAM = [
  ['pinceladas', 'lequeTexture', 'nanquim', 'pinceladas', 'seca'],
  ['olhar', 'lequeOlhar', 'aco', 'olhar', 'lamina'], ['olhar', 'lequeOlhar', 'raio', 'olhar', 'lamina'], ['olhar', 'lequeOlhar', 'veu', 'terror', 'branca'],
  ['colagem', 'lequeColagem', 'kraft', 'colagem', 'creme'], ['colagem', 'lequeColagem', 'papelpreto', 'colagem', 'creme'],
  ...['aurora', 'eclipse', 'carta', 'vila'].map((v) => ['constelacao', 'lequeConstelacao', v, 'constelacao', 'noite']),
];
const ve = (p) => p.evaluate(() => { const { lequeStyle, lqVar } = document.querySelector('#osc-root').dataset; return [lequeStyle, lqVar]; });
const abre = (p) => p.evaluate(async () => { (await import('/scripts/personal.mjs')).openPersonalize(() => mesa.Stage.refresh()); });
(async () => {
  const t = await mesa.open();
  try {
    for (const [estilo, chave, antigo, novo, variacao] of SAIRAM) {
      for (const role of ['mestre', 'jogador', 'transmissao']) {
        const p = await mesa.table(t, { role });
        await p.evaluate(({ estilo, chave, antigo, proprio }) => {
          const old = { lequeStyle: estilo, [chave]: antigo };
          Object.assign(config, proprio ? { visualProprio: { ...old, lequePalette: 'mata' } } : old);
          mesa.Stage.refresh(); mesa.Shell.refresh();
        }, { estilo, chave, antigo, proprio: role === 'jogador' });
        await p.waitForTimeout(150);
        assert.deepEqual(await ve(p), [novo, variacao], `${antigo} para ${role}`);
        assert.deepEqual(p.errors, [], `${antigo} para ${role}`);
        if (antigo === 'veu' && role !== 'transmissao') {
          // sair da Noite Branca, dentro do Terror e de volta ao Olhar
          for (const [s, k, v] of [['terror', 'lequeTerror', 'espirito'], ['olhar', 'lequeOlhar', 'lamina']]) {
            await p.evaluate((proprio) => { const old = { lequeStyle: 'olhar', lequeOlhar: 'veu' }; Object.assign(config, proprio ? { visualProprio: old } : old); mesa.Stage.refresh(); }, role === 'jogador');
            await abre(p);
            await p.click(`.lq-mesa-toda [data-op=${s}]`);
            await p.click(`.lq-mesa-toda [data-se=${s}] [data-op=${v}]`);
            await p.click('.j-pe [data-a=save]');
            await p.waitForTimeout(250);
            assert.deepEqual(await ve(p), [s, v], `${role}: de Noite Branca para ${v}`);
            assert.equal(await p.evaluate(([k, proprio]) => (proprio ? config.visualProprio : config)[k], [k, role === 'jogador']), v);
          }
        }
        await p.close();
      }
      console.log(`${estilo} ${antigo} OK`);
    }
  } catch (err) { console.log(err.stack.slice(0, 900)); process.exitCode = 1; }
  await t.close();
})();
