import test from 'node:test';
import assert from 'node:assert/strict';
import { streamUserId } from '../scripts/util.mjs';
import { avatarFolder } from '../scripts/features/obs/portraits.mjs';

test('Tela da live: escolha do mestre, nome de câmera no automático ou ninguém', (t) => {
  let chosen = '';
  const users = [{ id: 'gm', name: 'Stream do mestre', isGM: true }, { id: 'ana', name: 'Ana Câmera', character: {} }, { id: 'bia', name: 'Olivedo' }, { id: 'cam', name: 'Camera Man' }];
  users.get = (id) => users.find((u) => u.id === id);
  const old = globalThis.game;
  globalThis.game = { users, user: users[3], settings: { get: () => chosen } };
  t.after(() => { globalThis.game = old; });
  assert.equal(streamUserId(), 'cam');
  chosen = 'bia';
  assert.equal(streamUserId(), 'bia');
  chosen = 'apagado';
  assert.equal(streamUserId(), 'cam', 'login apagado volta ao automático');
  chosen = 'none';
  assert.equal(streamUserId(), '');
});

test('Pasta dos avatares: instalação comum e Foundry portátil', () => {
  assert.equal(avatarFolder(''), '%localappdata%\\FoundryVTT\\Data\\otherside-avatares');
  assert.equal(avatarFolder('"D:\\Jogos\\V14\\Data\\"'), 'D:\\Jogos\\V14\\Data\\otherside-avatares');
  assert.equal(avatarFolder('D:\\Jogos\\V14'), 'D:\\Jogos\\V14\\Data\\otherside-avatares');
  assert.equal(avatarFolder('D:\\V14\\Data\\otherside-avatares'), 'D:\\V14\\Data\\otherside-avatares');
  assert.equal(avatarFolder('/home/foundry/Data/'), '/home/foundry/Data/otherside-avatares');
});
