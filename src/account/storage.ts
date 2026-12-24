import type { AccountStorage } from './session'

const databaseName='otakuroom-account-v1'
const storeName='records'
function unavailable() { return new Error('Persistent account storage unavailable.') }

async function openDatabase(): Promise<IDBDatabase> {
  if (!globalThis.indexedDB) throw unavailable()
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open(databaseName,1)
    let rejected=false
    const fail=()=>{rejected=true;reject(unavailable())}
    open.onupgradeneeded=()=>{open.result.createObjectStore(storeName)}
    open.onerror=fail
    open.onblocked=fail
    open.onsuccess=()=>{if (rejected) open.result.close(); else resolve(open.result)}
  })
}

/** Same-origin committed records; the account secret never enters DOM Storage. */
export const accountStorage: AccountStorage = {
  async getItem(key) {
    const db=await openDatabase()
    try {
      return await new Promise<string|null>((resolve,reject)=>{
        const transaction=db.transaction(storeName,'readonly')
        const request=transaction.objectStore(storeName).get(key)
        let value:string|null=null
        request.onsuccess=()=>{
          if (request.result===undefined) value=null
          else if (typeof request.result==='string') value=request.result
          else transaction.abort()
        }
        transaction.oncomplete=()=>resolve(value)
        transaction.onabort=()=>reject(unavailable())
      })
    } finally { db.close() }
  },
  async setItem(key,value) {
    const db=await openDatabase()
    try {
      await new Promise<void>((resolve,reject)=>{
        // Resolve after the strict-durability commit, not after put succeeds.
        const transaction=db.transaction(storeName,'readwrite',{durability:'strict'})
        transaction.objectStore(storeName).put(value,key)
        transaction.oncomplete=()=>resolve()
        transaction.onabort=()=>reject(unavailable())
      })
    } finally { db.close() }
  },
}
