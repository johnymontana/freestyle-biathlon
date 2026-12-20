// Takes the origin private file system away, as a private WebKit window does.
StorageManager.prototype.getDirectory = () =>
  Promise.reject(new DOMException('The origin private file system is unavailable', 'SecurityError'))
