// Takes IndexedDB away as well: every storage the career could use is blocked.
Object.defineProperty(self, 'indexedDB', { value: undefined, configurable: true })
