const STORE = 'cards';

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('gomi-gacha', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function withCards(mode, operation) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = operation(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error || request.error);
    });
  } finally {
    db.close();
  }
}

export function saveCard(card) {
  return withCards('readwrite', store => store.put(card));
}

export function getCard(id) {
  return withCards('readonly', store => store.get(id));
}

export async function listCards() {
  const cards = await withCards('readonly', store => store.getAll());
  return cards.sort((a, b) => b.savedAt - a.savedAt);
}
