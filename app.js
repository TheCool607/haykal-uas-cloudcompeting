'use strict';

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_FILES = 20;
const ALLOWED_MIME_TYPES = {
  pdf: ['application/pdf'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/zip'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg']
};

const state = {
  buckets: [],
  activeBucket: '',
  currentPath: '',
  searchResults: null,
  searchQuery: ''
};

const elements = {
  bucketList: document.getElementById('bucket-list'),
  storageSummary: document.getElementById('storage-summary'),
  activeBucketTitle: document.getElementById('active-bucket-title'),
  breadcrumbs: document.getElementById('breadcrumbs'),
  dropLocation: document.getElementById('drop-location'),
  fileList: document.getElementById('file-list'),
  entryCount: document.getElementById('entry-count'),
  emptyState: document.getElementById('empty-state'),
  dropZone: document.getElementById('drop-zone'),
  fileInput: document.getElementById('file-input'),
  uploadProgress: document.getElementById('upload-progress'),
  progressBar: document.getElementById('progress-bar'),
  progressPercent: document.getElementById('progress-percent'),
  progressMessage: document.getElementById('progress-message'),
  searchInput: document.getElementById('search-input'),
  searchScope: document.getElementById('search-scope'),
  searchStatus: document.getElementById('search-status'),
  searchResultsSection: document.getElementById('search-results-section'),
  searchResultsTitle: document.getElementById('search-results-title'),
  searchResults: document.getElementById('search-results'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogDescription: document.getElementById('dialog-description'),
  dialogForm: document.getElementById('dialog-form'),
  dialogField: document.getElementById('dialog-field'),
  dialogActions: document.getElementById('dialog-actions'),
  toastRegion: document.getElementById('toast-region')
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[character]));
}

async function api(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || 'Permintaan gagal diproses.');
    error.status = response.status;
    if (response.status === 401 && !url.startsWith('/api/auth/')) {
      window.location.replace('/login.html');
    }
    throw error;
  }
  return data;
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function displayTotalSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function showToast(message, isError = false) {
  const toast = document.createElement('div');
  toast.className = `toast${isError ? ' error' : ''}`;
  toast.textContent = message;
  elements.toastRegion.append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function setModal({ title, description, fieldHtml = '', actionsHtml, onSubmit }) {
  elements.dialogTitle.textContent = title;
  elements.dialogDescription.textContent = description;
  elements.dialogField.innerHTML = fieldHtml;
  elements.dialogActions.innerHTML = actionsHtml;
  elements.modalBackdrop.hidden = false;
  const input = elements.dialogField.querySelector('input');
  if (input) input.focus();
  elements.dialogForm.onsubmit = async (event) => {
    event.preventDefault();
    await onSubmit();
  };
}

function closeModal() {
  elements.modalBackdrop.hidden = true;
  elements.dialogForm.onsubmit = null;
}

function modalActions(primaryLabel, danger = false) {
  return `<button class="button button-outline" type="button" data-dialog-cancel>Batal</button>
    <button class="button ${danger ? 'button-danger' : 'button-primary'}" type="submit">${escapeHtml(primaryLabel)}</button>`;
}

function setActiveBucket(bucket, folderPath = '') {
  state.activeBucket = bucket;
  state.currentPath = folderPath;
  state.searchResults = null;
  state.searchQuery = '';
  elements.searchResultsSection.hidden = true;
  elements.searchStatus.textContent = '';
  elements.searchInput.value = '';
  renderBucketList();
  loadFolder();
}

async function refreshBuckets() {
  const data = await api('/api/buckets');
  state.buckets = data.buckets;
  if (!state.buckets.some((bucket) => bucket.name === state.activeBucket)) {
    state.activeBucket = state.buckets[0] ? state.buckets[0].name : '';
    state.currentPath = '';
  }
  renderBucketList(data.totalSize);
  if (state.activeBucket) {
    await loadFolder();
  } else {
    renderEmptyWorkspace();
  }
}

function renderEmptyWorkspace() {
  elements.activeBucketTitle.textContent = 'Pilih bucket';
  elements.breadcrumbs.replaceChildren();
  elements.dropLocation.textContent = 'Pilih bucket untuk mulai mengunggah file.';
  elements.fileList.replaceChildren();
  elements.entryCount.textContent = '';
  elements.emptyState.hidden = false;
  elements.emptyState.innerHTML = '<strong>Belum ada bucket.</strong><span>Buat bucket untuk mulai menyimpan file.</span>';
  document.getElementById('delete-bucket-button').disabled = true;
  document.getElementById('create-folder-button').disabled = true;
  document.getElementById('upload-button').disabled = true;
}

function renderBucketList(totalSize) {
  elements.bucketList.innerHTML = state.buckets.map((bucket) => `
    <div class="bucket-item${bucket.name === state.activeBucket ? ' active' : ''}"
      role="button" tabindex="0" data-bucket="${escapeHtml(bucket.name)}">
      <span class="bucket-name">${escapeHtml(bucket.name)}</span>
      <span class="bucket-count">${bucket.fileCount}</span>
    </div>`).join('');
  const bytes = totalSize === undefined
    ? state.buckets.reduce((sum, bucket) => sum + bucket.totalSize, 0)
    : totalSize;
  elements.storageSummary.textContent = `${displayTotalSize(bytes)} di ${state.buckets.length} bucket`;
  const mobileSelect = document.getElementById('mobile-bucket-select');
  mobileSelect.innerHTML = `<option value="">Pilih bucket</option>${state.buckets.map((bucket) =>
    `<option value="${escapeHtml(bucket.name)}">${escapeHtml(bucket.name)}</option>`).join('')}`;
  mobileSelect.value = state.activeBucket;
  document.getElementById('mobile-storage-summary').textContent =
    `Total terpakai: ${displayTotalSize(bytes)} di ${state.buckets.length} bucket`;
}

function renderBreadcrumbs() {
  const pieces = state.currentPath ? state.currentPath.split('/') : [];
  const crumbs = [{ label: state.activeBucket, path: '' }];
  pieces.forEach((piece, index) => {
    crumbs.push({ label: piece, path: pieces.slice(0, index + 1).join('/') });
  });
  elements.breadcrumbs.innerHTML = crumbs.map((crumb, index) => `
    ${index ? '<span class="breadcrumb-separator">/</span>' : ''}
    <button class="breadcrumb-button${index === crumbs.length - 1 ? ' current' : ''}"
      type="button" data-path="${escapeHtml(crumb.path)}">${escapeHtml(crumb.label)}</button>`).join('');
}

function getFileType(name) {
  const extension = name.split('.').pop().toLowerCase();
  return extension === name.toLowerCase() ? 'File' : extension.toUpperCase();
}

function fileIcon(entry) {
  if (entry.type === 'folder') return '<span class="file-icon folder" aria-hidden="true">▰</span>';
  const type = getFileType(entry.name);
  const icon = type === 'PDF' ? '▤' : (type === 'JPG' || type === 'JPEG' ? '▧' : '▧');
  return `<span class="file-icon" aria-hidden="true">${icon}</span>`;
}

function fileUrl(bucket, folderPath, filename) {
  const pathParts = [...(folderPath ? folderPath.split('/') : []), filename];
  return `/api/files/${encodeURIComponent(bucket)}/${pathParts.map(encodeURIComponent).join('/')}`;
}

function renderEntries(entries) {
  elements.fileList.innerHTML = entries.map((entry) => {
    const isFolder = entry.type === 'folder';
    const nameHtml = isFolder
      ? `<button class="row-link" type="button" data-open-folder="${escapeHtml(entry.name)}">${escapeHtml(entry.name)}</button>`
      : `<span>${escapeHtml(entry.name)}</span>`;
    const actions = isFolder ? '' : `
      <div class="row-actions">
        <a class="icon-button" href="${escapeHtml(fileUrl(state.activeBucket, state.currentPath, entry.name))}" download title="Unduh ${escapeHtml(entry.name)}" aria-label="Unduh ${escapeHtml(entry.name)}">↓</a>
        <button class="icon-button delete" type="button" data-delete-file="${escapeHtml(entry.name)}" title="Hapus ${escapeHtml(entry.name)}" aria-label="Hapus ${escapeHtml(entry.name)}">×</button>
      </div>`;
    return `<tr>
      <td class="name-cell">${fileIcon(entry)}${nameHtml}</td>
      <td>${isFolder ? 'Folder' : escapeHtml(getFileType(entry.name))}</td>
      <td>${isFolder ? '—' : formatSize(entry.size)}</td>
      <td>${formatDate(entry.uploadedAt)}</td>
      <td>${actions}</td>
    </tr>`;
  }).join('');
  elements.entryCount.textContent = `${entries.length} item`;
  elements.emptyState.hidden = entries.length > 0;
  elements.emptyState.innerHTML = '<span class="empty-icon" aria-hidden="true">▤</span><strong>Folder ini kosong.</strong><span>Unggah file atau buat folder baru.</span>';
}

async function loadFolder() {
  if (!state.activeBucket) {
    renderEmptyWorkspace();
    return;
  }
  try {
    const query = new URLSearchParams({ path: state.currentPath });
    const data = await api(`/api/buckets/${encodeURIComponent(state.activeBucket)}?${query}`);
    elements.activeBucketTitle.textContent = data.bucket;
    elements.dropLocation.textContent = `Unggah ke ${data.bucket}/${data.path ? `${data.path}/` : ''}`;
    document.getElementById('delete-bucket-button').disabled = false;
    document.getElementById('create-folder-button').disabled = false;
    document.getElementById('upload-button').disabled = false;
    renderBreadcrumbs();
    renderEntries(data.entries);
    renderBucketList();
  } catch (error) {
    showToast(error.message, true);
  }
}

function showCreateBucketDialog() {
  setModal({
    title: 'Buat bucket baru',
    description: 'Gunakan huruf kecil, angka, dan tanda hubung. Nama harus unik.',
    fieldHtml: `<label class="field-label" for="dialog-input">Nama bucket</label>
      <input class="dialog-input" id="dialog-input" name="name" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="63" placeholder="contoh: bucket-perpustakaan">
      <p class="field-hint">Contoh yang valid: bucket-perpustakaan</p>`,
    actionsHtml: modalActions('Buat bucket'),
    onSubmit: async () => {
      const name = document.getElementById('dialog-input').value.trim();
      try {
        const data = await api('/api/buckets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name })
        });
        closeModal();
        await refreshBuckets();
        setActiveBucket(data.name);
        showToast('Bucket berhasil dibuat.');
      } catch (error) {
        showToast(error.message, true);
      }
    }
  });
}

function showCreateFolderDialog() {
  if (!state.activeBucket) return;
  setModal({
    title: 'Buat folder baru',
    description: `Folder akan dibuat di ${state.activeBucket}/${state.currentPath ? `${state.currentPath}/` : ''}`,
    fieldHtml: `<label class="field-label" for="dialog-input">Nama folder</label>
      <input class="dialog-input" id="dialog-input" name="name" required maxlength="100" pattern="[A-Za-z0-9][A-Za-z0-9 _.-]*" placeholder="contoh: Dokumen_Semester">
      <p class="field-hint">Gunakan huruf, angka, spasi, titik, garis bawah, atau tanda hubung.</p>`,
    actionsHtml: modalActions('Buat folder'),
    onSubmit: async () => {
      const name = document.getElementById('dialog-input').value.trim();
      try {
        await api(`/api/buckets/${encodeURIComponent(state.activeBucket)}/folders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, path: state.currentPath })
        });
        closeModal();
        await loadFolder();
        showToast('Folder berhasil dibuat.');
      } catch (error) {
        showToast(error.message, true);
      }
    }
  });
}

function showDeleteBucketDialog() {
  if (!state.activeBucket) return;
  const bucket = state.activeBucket;
  setModal({
    title: 'Hapus bucket?',
    description: `Bucket "${bucket}" dan seluruh file serta folder di dalamnya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`,
    actionsHtml: modalActions('Hapus bucket', true),
    onSubmit: async () => {
      try {
        await api(`/api/buckets/${encodeURIComponent(bucket)}`, { method: 'DELETE' });
        closeModal();
        await refreshBuckets();
        showToast('Bucket dan seluruh isinya berhasil dihapus.');
      } catch (error) {
        showToast(error.message, true);
      }
    }
  });
}

function showDeleteFileDialog(filename) {
  const bucket = state.activeBucket;
  setModal({
    title: 'Hapus file?',
    description: `File "${filename}" akan dihapus permanen.`,
    actionsHtml: modalActions('Hapus file', true),
    onSubmit: async () => {
      try {
        await api(fileUrl(bucket, state.currentPath, filename), { method: 'DELETE' });
        closeModal();
        await Promise.all([loadFolder(), refreshBuckets()]);
        showToast('File berhasil dihapus.');
      } catch (error) {
        showToast(error.message, true);
      }
    }
  });
}

function highlightMatch(text, query) {
  const safeText = escapeHtml(text);
  const index = text.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (index < 0 || !query) return safeText;
  return `${escapeHtml(text.slice(0, index))}<mark>${escapeHtml(text.slice(index, index + query.length))}</mark>${escapeHtml(text.slice(index + query.length))}`;
}

async function runSearch(event) {
  event.preventDefault();
  const query = elements.searchInput.value.trim();
  if (!query) {
    elements.searchStatus.textContent = 'Masukkan kata kunci untuk mencari file.';
    elements.searchResultsSection.hidden = true;
    return;
  }
  if (elements.searchScope.value === 'active' && !state.activeBucket) {
    elements.searchStatus.textContent = 'Pilih bucket terlebih dahulu atau cari di semua bucket.';
    return;
  }

  const params = new URLSearchParams({ q: query });
  if (elements.searchScope.value === 'active') params.set('bucket', state.activeBucket);
  elements.searchStatus.textContent = 'Sedang mencari...';
  elements.searchResultsSection.hidden = true;
  try {
    const data = await api(`/api/search?${params}`);
    state.searchResults = data.results;
    state.searchQuery = query;
    elements.searchStatus.textContent = data.results.length
      ? `Ditemukan ${data.results.length} file untuk "${query}".`
      : `Tidak ada file yang cocok dengan kata kunci "${query}".`;
    elements.searchResultsTitle.textContent = `Hasil pencarian (${data.results.length})`;
    elements.searchResults.innerHTML = data.results.length
      ? `<div class="search-result-list">${data.results.map((result, index) => `
          <button class="search-result" type="button" data-search-result="${index}">
            ${fileIcon({ name: result.name, type: 'file' })}
            <span class="search-result-main">
              <span class="search-result-name">${highlightMatch(result.name, query)}</span>
              <span class="search-result-meta">${escapeHtml(result.bucket)} / ${escapeHtml(result.path || 'root')} · ${formatSize(result.size)}</span>
            </span>
            <span aria-hidden="true">›</span>
          </button>`).join('')}</div>`
      : '<div class="empty-state"><strong>Tidak ada hasil.</strong><span>Coba kata kunci lain atau ubah cakupan pencarian.</span></div>';
    elements.searchResultsSection.hidden = false;
  } catch (error) {
    elements.searchStatus.textContent = error.message;
    showToast(error.message, true);
  }
}

function validateFiles(files) {
  const failures = [];
  if (files.length > MAX_FILES) failures.push(`Pilih maksimal ${MAX_FILES} file sekaligus.`);
  files.forEach((file) => {
    const extension = file.name.split('.').pop().toLowerCase();
    if (!ALLOWED_MIME_TYPES[extension] || !ALLOWED_MIME_TYPES[extension].includes(file.type)) {
      failures.push(`${file.name}: format atau tipe file tidak didukung.`);
    }
    if (file.size > MAX_FILE_SIZE) failures.push(`${file.name}: ukuran file melebihi 10 MB.`);
  });
  return failures;
}

function uploadFiles(fileList) {
  const files = Array.from(fileList);
  if (!state.activeBucket) {
    showToast('Pilih bucket sebelum mengunggah file.', true);
    return;
  }
  if (!files.length) return;
  const failures = validateFiles(files);
  if (failures.length) {
    failures.forEach((failure) => showToast(failure, true));
    return;
  }

  const formData = new FormData();
  files.forEach((file) => formData.append('files', file));
  const query = new URLSearchParams({ path: state.currentPath });
  const request = new XMLHttpRequest();
  elements.uploadProgress.hidden = false;
  elements.progressBar.value = 0;
  elements.progressPercent.textContent = '0%';
  elements.progressMessage.textContent = `Mengunggah ${files.length} file...`;
  request.open('POST', `/api/buckets/${encodeURIComponent(state.activeBucket)}/upload?${query}`);
  request.upload.addEventListener('progress', (event) => {
    if (!event.lengthComputable) return;
    const percent = Math.round((event.loaded / event.total) * 100);
    elements.progressBar.value = percent;
    elements.progressPercent.textContent = `${percent}%`;
  });
  request.addEventListener('load', async () => {
    let data = {};
    try { data = JSON.parse(request.responseText); } catch { /* Respons server bukan JSON. */ }
    if (request.status < 200 || request.status >= 300) {
      if (request.status === 401) {
        window.location.replace('/login.html');
        return;
      }
      showToast(data.error || 'Unggah file gagal.', true);
      elements.progressMessage.textContent = 'Unggah gagal.';
    } else {
      elements.progressBar.value = 100;
      elements.progressPercent.textContent = '100%';
      elements.progressMessage.textContent = 'Unggah selesai.';
      showToast(data.message || 'File berhasil diunggah.');
      await Promise.all([loadFolder(), refreshBuckets()]);
    }
    window.setTimeout(() => { elements.uploadProgress.hidden = true; }, 1400);
  });
  request.addEventListener('error', () => {
    elements.progressMessage.textContent = 'Unggah gagal.';
    elements.uploadProgress.hidden = true;
    showToast('Koneksi terputus. File gagal diunggah.', true);
  });
  request.send(formData);
}

document.getElementById('create-bucket-button').addEventListener('click', showCreateBucketDialog);
document.getElementById('mobile-create-bucket').addEventListener('click', showCreateBucketDialog);
document.getElementById('mobile-bucket-select').addEventListener('change', (event) => {
  if (event.target.value) setActiveBucket(event.target.value);
});
async function logout() {
  try {
    await api('/api/auth/logout', { method: 'POST' });
    window.location.replace('/login.html');
  } catch (error) {
    showToast(error.message, true);
  }
}
document.getElementById('logout-button').addEventListener('click', logout);
document.getElementById('mobile-logout-button').addEventListener('click', logout);
document.getElementById('create-folder-button').addEventListener('click', showCreateFolderDialog);
document.getElementById('delete-bucket-button').addEventListener('click', showDeleteBucketDialog);
document.getElementById('upload-button').addEventListener('click', () => elements.fileInput.click());
document.getElementById('search-form').addEventListener('submit', runSearch);
elements.fileInput.addEventListener('change', () => {
  uploadFiles(elements.fileInput.files);
  elements.fileInput.value = '';
});
document.getElementById('dialog-close').addEventListener('click', closeModal);
elements.modalBackdrop.addEventListener('click', (event) => {
  if (event.target === elements.modalBackdrop) closeModal();
});
elements.dialogForm.addEventListener('click', (event) => {
  if (event.target.closest('[data-dialog-cancel]')) closeModal();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !elements.modalBackdrop.hidden) closeModal();
});
elements.bucketList.addEventListener('click', (event) => {
  const item = event.target.closest('[data-bucket]');
  if (item) setActiveBucket(item.dataset.bucket);
});
elements.bucketList.addEventListener('keydown', (event) => {
  const item = event.target.closest('[data-bucket]');
  if (item && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    setActiveBucket(item.dataset.bucket);
  }
});
elements.breadcrumbs.addEventListener('click', (event) => {
  const button = event.target.closest('[data-path]');
  if (button) {
    state.currentPath = button.dataset.path;
    loadFolder();
  }
});
elements.fileList.addEventListener('click', (event) => {
  const folderButton = event.target.closest('[data-open-folder]');
  const deleteButton = event.target.closest('[data-delete-file]');
  if (folderButton) {
    state.currentPath = state.currentPath
      ? `${state.currentPath}/${folderButton.dataset.openFolder}`
      : folderButton.dataset.openFolder;
    loadFolder();
  }
  if (deleteButton) showDeleteFileDialog(deleteButton.dataset.deleteFile);
});
elements.searchResults.addEventListener('click', (event) => {
  const resultButton = event.target.closest('[data-search-result]');
  if (!resultButton || !state.searchResults) return;
  const result = state.searchResults[Number(resultButton.dataset.searchResult)];
  elements.searchResultsSection.hidden = true;
  elements.searchStatus.textContent = '';
  setActiveBucket(result.bucket, result.path);
});

['dragenter', 'dragover'].forEach((eventName) => {
  elements.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.dropZone.classList.add('dragging');
  });
});
['dragleave', 'drop'].forEach((eventName) => {
  elements.dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    elements.dropZone.classList.remove('dragging');
  });
});
elements.dropZone.addEventListener('drop', (event) => uploadFiles(event.dataTransfer.files));
elements.dropZone.addEventListener('click', () => {
  if (state.activeBucket) elements.fileInput.click();
});
elements.dropZone.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && state.activeBucket) elements.fileInput.click();
});

async function initializeApplication() {
  try {
    const data = await api('/api/auth/me');
    document.getElementById('current-user-label').textContent = data.user.username;
    document.querySelector('.account-avatar').textContent = data.user.username.charAt(0).toUpperCase();
    await refreshBuckets();
  } catch (error) {
    if (error.status === 401) {
      window.location.replace('/login.html');
      return;
    }
    showToast(error.message, true);
    renderEmptyWorkspace();
  }
}

initializeApplication();
