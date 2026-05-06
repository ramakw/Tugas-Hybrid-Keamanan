  let backendUrl = 'http://localhost:5000';
  let vigMode = 'enc';
  let stegoB64 = null;

  // ── Connection ──
  async function checkConnection() {
    const url = document.getElementById('backendUrl').value.trim();
    backendUrl = url;
    const alert = document.getElementById('connAlert');
    const msg = document.getElementById('connMsg');
    const dot = document.getElementById('connDot');
    alert.classList.add('show');
    msg.textContent = 'Menghubungkan ke ' + url + '...';
    try {
      const res = await fetch(url + '/api/health', { signal: AbortSignal.timeout(4000) });
      const d = await res.json();
      msg.textContent = '✓ Backend terhubung — ' + d.message;
      dot.classList.add('connected');
    } catch(e) {
      alert.className = 'alert alert-error show';
      msg.textContent = '✗ Tidak dapat terhubung. Pastikan backend Python berjalan.';
      dot.classList.remove('connected');
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    checkConnection();
  });

  // ── Tabs ──
  function switchTab(name, btn) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + name).classList.add('active');
  }

  // ── Vigenere Mode ──
  function setMode(mode) {
    vigMode = mode;
    const enc = document.getElementById('modeEnc');
    const dec = document.getElementById('modeDec');
    const lbl = document.getElementById('inputLabel');
    const btn = document.getElementById('vigBtnText');
    if (mode === 'enc') {
      enc.classList.add('selected-enc'); enc.classList.remove('selected-dec');
      dec.classList.remove('selected-enc', 'selected-dec');
      lbl.textContent = 'Plaintext';
      btn.textContent = '🔐 Enkripsi';
    } else {
      dec.classList.add('selected-dec'); dec.classList.remove('selected-enc');
      enc.classList.remove('selected-enc', 'selected-dec');
      lbl.textContent = 'Ciphertext';
      btn.textContent = '🔓 Dekripsi';
    }
    document.getElementById('vigResult').innerHTML = '<span style="font-size:0.8rem; color: var(--text3); font-family: var(--mono);">— hasil akan muncul di sini —</span>';
  }

  // ── Vigenere API ──
  async function runVigenere() {
    const text = document.getElementById('vigInput').value.trim();
    const key = document.getElementById('vigKey').value.trim();
    if (!text || !key) { alert('Isi teks dan kunci!'); return; }

    const btn = document.getElementById('vigBtn');
    const spinner = document.getElementById('vigSpinner');
    const btnTxt = document.getElementById('vigBtnText');
    btn.disabled = true;
    spinner.style.display = 'inline-block';

    try {
      const endpoint = vigMode === 'enc' ? '/api/vigenere/encrypt' : '/api/vigenere/decrypt';
      const body = vigMode === 'enc' ? { plaintext: text, key } : { ciphertext: text, key };
      const res = await fetch(backendUrl + endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const d = await res.json();
      const resultKey = vigMode === 'enc' ? d.ciphertext : d.plaintext;
      const label = vigMode === 'enc' ? 'Ciphertext' : 'Plaintext';
      const color = vigMode === 'enc' ? 'var(--accent)' : 'var(--accent2)';

      document.getElementById('vigResult').innerHTML = `
        <div style="width:100%">
          <div style="font-size:0.7rem; color:var(--text3); text-transform:uppercase; letter-spacing:0.1em; margin-bottom:0.4rem;">${label}</div>
          <div style="font-family:var(--mono); font-size:0.9rem; color:${color}; word-break:break-all; line-height:1.6; padding:0.75rem; background:var(--bg); border-radius:8px; border:1px solid var(--border);">${resultKey}</div>
          <button class="copy-btn" onclick="navigator.clipboard.writeText('${resultKey.replace(/'/g,"\\'")}')">copy</button>
        </div>
      `;
    } catch(e) {
      document.getElementById('vigResult').innerHTML = `<span style="color:var(--accent3); font-size:0.82rem;">Error: ${e.message}</span>`;
    } finally {
      btn.disabled = false;
      spinner.style.display = 'none';
    }
  }

  // ── Image Preview ──
  function previewImage(inputId, previewId, zoneId) {
    const file = document.getElementById(inputId).files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const preview = document.getElementById(previewId);
      preview.src = e.target.result;
      preview.style.display = 'block';
      const zone = document.getElementById(zoneId);
      zone.querySelector('.upload-icon').style.display = 'none';
      zone.querySelector('.upload-text').style.display = 'none';
      zone.querySelector('.upload-sub').style.display = 'none';
    };
    reader.readAsDataURL(file);
  }

  // ── Step indicators ──
  function setStep(prefix, n, state) {
    const el = document.getElementById(prefix + n);
    if (!el) return;
    el.className = 'step-dot ' + state;
    if (state === 'done') el.setAttribute('data-done', '1');
  }
  function resetSteps(prefix, count) {
    for (let i = 1; i <= count; i++) {
      const el = document.getElementById(prefix + i);
      if (el) el.className = 'step-dot pending';
    }
  }

  // ── EMBED ──
  async function runEmbed() {
    const plain = document.getElementById('embedPlain').value.trim();
    const key = document.getElementById('embedKey').value.trim();
    const fileInput = document.getElementById('embedImageFile');

    hideAlert('embedAlert');
    if (!plain) { showAlert('embedAlert', 'Plaintext wajib diisi!'); return; }
    if (!key) { showAlert('embedAlert', 'Kunci Vigenere wajib diisi!'); return; }
    if (!fileInput.files[0]) { showAlert('embedAlert', 'Upload gambar terlebih dahulu!'); return; }

    const btn = document.getElementById('embedBtn');
    const spinner = document.getElementById('embedSpinner');
    btn.disabled = true;
    spinner.style.display = 'inline-block';
    document.getElementById('embedBtnText').textContent = 'Memproses...';
    document.getElementById('embedResult').classList.remove('show');

    resetSteps('es', 7);
    // Animate steps
    const stepDelay = (n, ms) => new Promise(r => setTimeout(() => { setStep('es', n, 'active'); r(); }, ms));
    const doneStep = (n) => setStep('es', n, 'done');

    doneStep(1);
    await new Promise(r => setTimeout(r, 100));
    setStep('es', 2, 'active');

    const formData = new FormData();
    formData.append('plaintext', plain);
    formData.append('key', key);
    formData.append('image', fileInput.files[0]);

    try {
      // Simulate step progression while waiting
      const stepTimer = setTimeout(async () => {
        doneStep(2); setStep('es', 3, 'active');
        await new Promise(r => setTimeout(r, 200));
        doneStep(3); setStep('es', 4, 'active');
        await new Promise(r => setTimeout(r, 200));
        doneStep(4); setStep('es', 5, 'active');
        await new Promise(r => setTimeout(r, 200));
        doneStep(5); setStep('es', 6, 'active');
      }, 300);

      const res = await fetch(backendUrl + '/api/stego/embed', {
        method: 'POST',
        body: formData
      });
      clearTimeout(stepTimer);
      const d = await res.json();

      for (let i = 1; i <= 5; i++) doneStep(i);
      setStep('es', 6, 'done');
      setStep('es', 7, 'active');
      await new Promise(r => setTimeout(r, 300));
      doneStep(7);

      if (d.error) {
        showAlert('embedAlert', d.error);
        for (let i = 1; i <= 7; i++) setStep('es', i, 'pending');
        return;
      }

      // Fill results
      stegoB64 = d.stego_image_b64;
      document.getElementById('r-embed-status').innerHTML = '<span class="status-badge status-success">✓ Sukses</span>';
      document.getElementById('r-embed-cipher').textContent = d.ciphertext;
      document.getElementById('r-embed-peak').textContent = 'Pixel ' + d.peak_pixel;
      document.getElementById('r-embed-bits').textContent = d.bits_embedded + ' / ' + d.capacity_bits + ' bits';
      document.getElementById('r-embed-ts').textContent = d.timestamp;
      document.getElementById('r-embed-dur').textContent = d.duration + ' detik';
      document.getElementById('r-psnr').textContent = d.psnr + ' dB';
      document.getElementById('r-ssim').textContent = d.ssim;

      // Color PSNR
      const psnrEl = document.getElementById('r-psnr');
      if (d.psnr > 40) psnrEl.style.color = 'var(--accent)';
      else if (d.psnr > 30) psnrEl.style.color = '#f0c040';
      else psnrEl.style.color = 'var(--accent3)';

      // Stego image
      const stegoImg = document.getElementById('stegoImage');
      stegoImg.src = 'data:image/png;base64,' + d.stego_image_b64;
      document.getElementById('stegoOutput').style.display = 'block';
      document.getElementById('peakHint').textContent = '📌 Simpan Peak Pixel = ' + d.peak_pixel + ' untuk proses extract';

      document.getElementById('embedResult').classList.add('show');

    } catch(e) {
      showAlert('embedAlert', 'Koneksi ke backend gagal: ' + e.message);
      resetSteps('es', 7);
    } finally {
      btn.disabled = false;
      spinner.style.display = 'none';
      document.getElementById('embedBtnText').textContent = '🔐 Enkripsi & Sembunyikan';
    }
  }

  // ── EXTRACT ──
  async function runExtract() {
    const key = document.getElementById('extractKey').value.trim();
    const fileInput = document.getElementById('extractImageFile');
    const peak = document.getElementById('extractPeak').value.trim();

    hideAlert('extractAlert');
    if (!key) { showAlert('extractAlert', 'Kunci Vigenere wajib diisi!'); return; }
    if (!fileInput.files[0]) { showAlert('extractAlert', 'Upload stego image terlebih dahulu!'); return; }

    const btn = document.getElementById('extractBtn');
    const spinner = document.getElementById('extractSpinner');
    btn.disabled = true;
    spinner.style.display = 'inline-block';
    document.getElementById('extractBtnText').textContent = 'Memproses...';
    document.getElementById('extractResult').classList.remove('show');
    resetSteps('xs', 5);

    setStep('xs', 1, 'done');
    setStep('xs', 2, 'active');

    const formData = new FormData();
    formData.append('key', key);
    formData.append('image', fileInput.files[0]);
    if (peak) formData.append('peak', peak);

    try {
      const stepTimer = setTimeout(async () => {
        setStep('xs', 2, 'done'); setStep('xs', 3, 'active');
        await new Promise(r => setTimeout(r, 300));
        setStep('xs', 3, 'done'); setStep('xs', 4, 'active');
      }, 400);

      const res = await fetch(backendUrl + '/api/stego/extract', {
        method: 'POST',
        body: formData
      });
      clearTimeout(stepTimer);
      const d = await res.json();

      for (let i = 1; i <= 4; i++) setStep('xs', i, 'done');

      if (d.status === 'error' || d.error) {
        setStep('xs', 4, 'error');
        showAlert('extractAlert', d.error || 'Gagal mengekstrak pesan');
        document.getElementById('extractResult').classList.add('show');
        document.getElementById('r-ex-status').innerHTML = '<span class="status-badge status-error">✗ Gagal</span>';
        document.getElementById('r-ex-plain').textContent = d.error || '—';
        document.getElementById('r-ex-plain').style.color = 'var(--accent3)';
        return;
      }

      setStep('xs', 5, 'done');

      document.getElementById('r-ex-status').innerHTML = '<span class="status-badge status-success">✓ Sukses</span>';
      document.getElementById('r-ex-cipher').textContent = d.ciphertext;
      document.getElementById('r-ex-plain').textContent = '"' + d.plaintext + '"';
      document.getElementById('r-ex-plain').style.color = 'var(--accent)';
      document.getElementById('r-ex-peak').textContent = 'Pixel ' + d.peak_pixel;
      document.getElementById('r-ex-dur').textContent = d.duration + ' detik';
      document.getElementById('r-ex-ts').textContent = d.timestamp;
      document.getElementById('extractResult').classList.add('show');

    } catch(e) {
      showAlert('extractAlert', 'Koneksi ke backend gagal: ' + e.message);
      resetSteps('xs', 5);
    } finally {
      btn.disabled = false;
      spinner.style.display = 'none';
      document.getElementById('extractBtnText').textContent = '🔍 Extract & Dekripsi';
    }
  }

  // ── Download Stego Image ──
  function downloadStego() {
    if (!stegoB64) return;
    const a = document.createElement('a');
    a.href = 'data:image/png;base64,' + stegoB64;
    a.download = 'stego_' + Date.now() + '.png';
    a.click();
  }

  // ── CHECK / ANALYSIS ──
async function runCheck() {
  const fileInput = document.getElementById('checkImageFile');

  hideAlert('checkAlert');
  if (!fileInput.files[0]) { 
    showAlert('checkAlert', 'Pilih gambar yang ingin di-analisis!'); 
    return; 
  }

  const btn = document.getElementById('checkBtn');
  const spinner = document.getElementById('checkSpinner');
  btn.disabled = true;
  spinner.style.display = 'inline-block';
  document.getElementById('checkBtnText').textContent = 'Scanning...';
  document.getElementById('checkFullResult').classList.remove('show');
  
  resetSteps('cs', 3);
  setStep('cs', 1, 'done');
  setStep('cs', 2, 'active');

  const formData = new FormData();
  formData.append('image', fileInput.files[0]);

  try {
    const res = await fetch(backendUrl + '/api/stego/check', {
      method: 'POST',
      body: formData
    });
    const d = await res.json();

    setStep('cs', 2, 'done');
    setStep('cs', 3, 'done');

    if (d.error) {
      showAlert('checkAlert', d.error);
      return;
    }

    // Tampilkan hasil
    const foundEl = document.getElementById('r-ch-found');
    const confEl = document.getElementById('r-ch-conf');

    if (d.has_hidden_message) {
      foundEl.innerHTML = '<span class="status-badge status-error">POSSIBLE</span>';
      foundEl.style.color = 'var(--accent3)';
    } else {
      foundEl.innerHTML = '<span class="status-badge status-success">CLEAN</span>';
      foundEl.style.color = 'var(--accent)';
    }

    // Confidence Color Logic
    confEl.textContent = d.confidence;
    if (d.confidence === 'HIGH') confEl.className = 'result-value bad';
    else if (d.confidence === 'MEDIUM') confEl.className = 'result-value warning';
    else confEl.className = 'result-value good';

    document.getElementById('r-ch-peak').textContent = d.detected_peak !== null ? 'Pixel ' + d.detected_peak : 'Not Detected';
    document.getElementById('r-ch-detail').textContent = d.details || 'Tidak ditemukan pola enkripsi RDH';
    document.getElementById('r-ch-dur').textContent = d.duration + ' detik';

    document.getElementById('checkFullResult').classList.add('show');

  } catch(e) {
    showAlert('checkAlert', 'Gagal menghubungi backend: ' + e.message);
    resetSteps('cs', 3);
  } finally {
    btn.disabled = false;
    spinner.style.display = 'none';
    document.getElementById('checkBtnText').textContent = '🛡️ Analisis Gambar';
  }
}

// Tambahkan Drag & Drop untuk area Check
document.addEventListener('DOMContentLoaded', () => {
    const zone = document.getElementById('checkUploadZone');
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (!file) return;
      const dt = new DataTransfer();
      dt.items.add(file);
      document.getElementById('checkImageFile').files = dt.files;
      previewImage('checkImageFile', 'checkPreview', 'checkUploadZone');
    });
});

  // ── Alerts ──
  function showAlert(id, msg) {
    const el = document.getElementById(id);
    el.classList.add('show');
    el.querySelector('span:last-child').textContent = msg;
  }
  function hideAlert(id) {
    document.getElementById(id).classList.remove('show');
  }

  // Drag & drop
  ['embedUploadZone','extractUploadZone'].forEach(id => {
    const zone = document.getElementById(id);
    zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('dragover'));
    zone.addEventListener('drop', e => {
      e.preventDefault();
      zone.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (!file) return;
      const isEmbed = id === 'embedUploadZone';
      const inputId = isEmbed ? 'embedImageFile' : 'extractImageFile';
      const previewId = isEmbed ? 'embedPreview' : 'extractPreview';
      const dt = new DataTransfer();
      dt.items.add(file);
      document.getElementById(inputId).files = dt.files;
      previewImage(inputId, previewId, id);
    });
  });