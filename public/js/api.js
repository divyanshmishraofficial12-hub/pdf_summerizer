/**
 * API client — talks to our Express backend
 */
const API = {
  getApiKey()  { return localStorage.getItem('gemini_api_key') || ''; },
  saveApiKey(k){ localStorage.setItem('gemini_api_key', k.trim()); },
  getModel()   { return localStorage.getItem('gemini_model') || 'gemini-2.5-flash'; },
  saveModel(m) { localStorage.setItem('gemini_model', m); },

  headers() {
    const h = { 'Content-Type': 'application/json' };
    const k = this.getApiKey();
    if (k) h['x-api-key'] = k;
    return h;
  },

  async getBooks() {
    const r = await fetch('/api/books');
    return r.json();
  },

  async uploadBook(file, onProgress) {
    return new Promise((resolve, reject) => {
      const fd = new FormData();
      fd.append('book', file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      if (onProgress && xhr.upload) {
        xhr.upload.addEventListener('progress', e => {
          if (e.lengthComputable) onProgress(Math.round(e.loaded / e.total * 100));
        });
      }
      xhr.onload = () => {
        try {
          const d = JSON.parse(xhr.responseText);
          xhr.status < 300 ? resolve(d) : reject(new Error(d.error || 'Upload failed'));
        } catch { reject(new Error('Bad response')); }
      };
      xhr.onerror = () => reject(new Error('Network error'));
      xhr.send(fd);
    });
  },

  async deleteBook(id) { return (await fetch(`/api/books/${id}`, { method: 'DELETE' })).json(); },
  async getSummary(id) { return (await fetch(`/api/books/${id}/summary`)).json(); },

  async generateSummary(id) {
    const r = await fetch(`/api/books/${id}/summary`, {
      method: 'POST', headers: this.headers(), body: JSON.stringify({ model: this.getModel() })
    });
    if (!r.ok) { const e = await r.json(); throw new Error(e.error || 'Summary failed'); }
    return r.json();
  },

  async chat(id, message, history) {
    const r = await fetch(`/api/books/${id}/chat`, {
      method: 'POST', headers: this.headers(),
      body: JSON.stringify({ message, history, model: this.getModel() })
    });
    if (!r.ok) { const e = await r.json(); throw new Error(e.error || 'Chat failed'); }
    return r.json();
  }
};

export default API;
