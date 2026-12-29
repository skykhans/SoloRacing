import { newProfile } from './career.js'

export async function openProfile() {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('SoloRacing', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('career')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  const transact = (mode, action) =>
    new Promise((resolve, reject) => {
      const tx = db.transaction('career', mode)
      const request = action(tx.objectStore('career'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  const stored = await transact('readonly', (store) => store.get('driver'))
  const profile = { ...newProfile(), ...(stored ?? JSON.parse(localStorage.getItem('solo.profile'))) }
  const save = () => transact('readwrite', (store) => store.put(profile, 'driver'))
  if (!stored) {
    const best = Number(localStorage.getItem('solo.best'))
    if (best && !profile.records['0-0']) profile.records['0-0'] = best
    await save()
  }
  return { profile, save }
}
