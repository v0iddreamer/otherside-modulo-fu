/**
 * Imagens da conversa em conexão lenta. Quem joga pela internet divide a rede com o mapa que está abrindo, e um retrato
 * pode levar minutos: aqui ninguém desiste por demora, e o que falhou é pedido de novo.
 */
import { route } from '../../util.mjs';
import { fail } from '../../core/log.mjs';

/** Espera antes de cada nova tentativa, em ms. Depois da última, a imagem é dada como perdida. */
const AGAIN = [2000, 5000, 10000, 20000, 40000, 60000, 60000, 60000];
/** Depois disto, quem ainda não chegou aparece desenhado até a imagem abrir. */
export const LATE_MS = 4000;

/** Baixa uma vez só: a imagem devolvida aponta para a cópia já guardada na memória, e mostrá-la não usa a rede de novo. */
async function once(src) {
  let url = src;
  try {
    url = route(src);
  } catch {
    // caminho que o Foundry não reconhece vai como está
  }
  // a cena à vista passa na frente das texturas do mapa
  const res = await fetch(url, { priority: 'high' });
  if (!res.ok) throw Error(`${res.status} em ${src}`);
  const img = Object.assign(document.createElement('img'), { src: URL.createObjectURL(await res.blob()) });
  await img.decode();
  return img;
}

/** A imagem carregada, custe o tempo que custar. onFail: avisado na primeira falha. Só rejeita depois de todas as tentativas. */
export async function arrive(src, onFail) {
  for (let n = 0; ; n++) {
    try {
      return await once(src);
    } catch (err) {
      if (!n) {
        fail(`conversa: imagem ${src}`, err);
        onFail?.();
      }
      if (n >= AGAIN.length) throw err;
      await new Promise((done) => setTimeout(done, AGAIN[n]));
    }
  }
}
