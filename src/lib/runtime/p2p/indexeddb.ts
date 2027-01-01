import type { ReplicaRecord, ReplicaStore } from '../../../../core/runtime/replication/replica.ts';

// A fresh transaction per write; only resolve after transaction completion.
// The caller must hold exclusive ownership of this replica identity (e.g. a Web Lock).
export class IndexedDbReplicaStore<T> implements ReplicaStore<T> {
  private readonly db: IDBDatabase;
  private readonly key: string;
  private constructor(db: IDBDatabase, key: string) { this.db = db; this.key = key; }
  static open<T>(key: string): Promise<IndexedDbReplicaStore<T>> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('houseparty-peer-runtime', 1);
      request.onupgradeneeded = () => { request.result.createObjectStore('replicas'); };
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('Replica storage upgrade blocked.'));
      request.onsuccess = () => resolve(new IndexedDbReplicaStore<T>(request.result, key));
    });
  }
  load(): Promise<ReplicaRecord<T> | undefined> {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction('replicas', 'readonly');
      const request = transaction.objectStore('replicas').get(this.key);
      request.onsuccess = () => resolve(request.result as ReplicaRecord<T> | undefined);
      transaction.onabort = () => reject(transaction.error);
    });
  }
  save(record: ReplicaRecord<T>): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = this.db.transaction('replicas', 'readwrite', { durability: 'strict' });
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore('replicas').put(record, this.key);
    });
  }
  close() { this.db.close(); }
}
