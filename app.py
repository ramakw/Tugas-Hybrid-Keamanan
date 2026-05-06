#!/usr/bin/env python3
"""
StegoVault Backend - Optimized Version
Vigenere Cipher + RDH Histogram Shifting (Vectorized)
"""

from flask import Flask, request, jsonify, render_template, url_for
from flask_cors import CORS
import numpy as np
from PIL import Image
import io
import base64
import time
import datetime

app = Flask(__name__)
CORS(app)

def format_to_blocks(text, size=5):
    # Hapus spasi lama dulu agar bloknya rapi 5-5
    clean_text = text.replace(" ", "")
    return " ".join(clean_text[i:i+size] for i in range(0, len(clean_text), size))

# ─────────────────────────────────────────
# KRIPTOGRAFI: VIGENERE CIPHER
# ─────────────────────────────────────────

def vigenere_encrypt(plaintext, key):
    key = key.upper()
    result = []
    key_idx = 0
    for char in plaintext:
        if char.isalpha():
            is_upper = char.isupper()
            # Hitung pergeseran
            shift = ord(key[key_idx % len(key)]) - ord('A')
            p = ord(char.upper()) - ord('A')
            c = (p + shift) % 26
            
            res_char = chr(c + ord('A'))
            result.append(res_char if is_upper else res_char.lower())
            key_idx += 1 # Kunci lanjut ke karakter berikutnya
        else:
            result.append(char) # Angka/simbol tetap, key_idx TIDAK bertambah
    
    # Bungkus hasil ke dalam blok 5 karakter
    return format_to_blocks("".join(result))

def vigenere_decrypt(ciphertext, key):
    key = key.upper()
    result = []
    key_idx = 0
    # Hapus spasi blokir dulu sebelum didekripsi
    ciphertext_clean = ciphertext.replace(" ", "")
    
    for char in ciphertext_clean:
        if char.isalpha():
            is_upper = char.isupper()
            shift = ord(key[key_idx % len(key)]) - ord('A')
            c = ord(char.upper()) - ord('A')
            p = (c - shift + 26) % 26
            
            res_char = chr(p + ord('A'))
            result.append(res_char if is_upper else res_char.lower())
            key_idx += 1
        else:
            result.append(char)
            
     # Bungkus hasil ke dalam blok 5 karakter
    return format_to_blocks("".join(result))

# ─────────────────────────────────────────
# UTILITY: KONVERSI BINARY & PAYLOAD
# ─────────────────────────────────────────

def text_to_binary(text):
    return ''.join(format(ord(c), '08b') for c in text)

def binary_to_text(binary):
    chars = []
    for i in range(0, len(binary), 8):
        byte = binary[i:i+8]
        if len(byte) == 8:
            chars.append(chr(int(byte, 2)))
    return ''.join(chars)

HEADER_MAGIC = "STEG"

def compute_checksum(text):
    checksum = 0
    for c in text:
        checksum ^= ord(c)
    return checksum & 0xFF

def build_payload(ciphertext):
    header_bin = text_to_binary(HEADER_MAGIC)
    data_bin = text_to_binary(ciphertext)
    length_bin = format(len(data_bin), '032b')
    checksum_bin = format(compute_checksum(ciphertext), '08b')
    return header_bin + length_bin + checksum_bin + data_bin

def parse_payload(bits):
    if len(bits) < 72:
        return None, "Data terlalu pendek"
    
    header = binary_to_text(bits[:32])
    if header != HEADER_MAGIC:
        return None, "Signature tidak ditemukan"
    
    data_len = int(bits[32:64], 2)
    stored_checksum = int(bits[64:72], 2)
    
    if len(bits) < 72 + data_len:
        return None, "Data tidak lengkap"
    
    ciphertext = binary_to_text(bits[72:72+data_len])
    if compute_checksum(ciphertext) != stored_checksum:
        return None, "Checksum tidak cocok (Data rusak/Key salah)"
    
    return ciphertext, None

# ─────────────────────────────────────────
# STEGANOGRAFI: OPTIMIZED RDH (NUMPY)
# ─────────────────────────────────────────

def optimized_extract_bits(stego_array, peak, max_bits=None):
    # Konsistensi: Channel-First (R, lalu G, lalu B)
    if len(stego_array.shape) == 3:
        flat_img = np.moveaxis(stego_array, -1, 0).flatten()
    else:
        flat_img = stego_array.flatten()

    mask = (flat_img == peak) | (flat_img == peak + 1)
    relevant_pixels = flat_img[mask]
    
    if max_bits:
        relevant_pixels = relevant_pixels[:max_bits]

    bits = (relevant_pixels == (peak + 1)).astype(np.uint8)
    return "".join(map(str, bits))

def optimized_embed(image_array, payload_bits):
    img = image_array.astype(np.int16)
    
    # 1. Tentukan urutan flat (Channel-First)
    is_rgb = len(img.shape) == 3
    if is_rgb:
        # Reorder ke [Channel, Height, Width]
        work_img = np.moveaxis(img, -1, 0)
    else:
        work_img = img

    original_shape = work_img.shape
    flat = work_img.flatten()

    # 2. Cari Peak (Pixel terbanyak)
    counts = np.bincount(flat.clip(0, 255), minlength=256)
    peak = int(np.argmax(counts))

    # 3. Histogram Shifting: Geser semua pixel > peak ke kanan (+1)
    flat[flat > peak] += 1

    # 4. Embedding: Cari posisi pixel == peak
    peak_indices = np.where(flat == peak)[0]
    
    # Ambil bit sebanyak yang dibutuhkan saja
    n_bits = min(len(payload_bits), len(peak_indices))
    bits_to_embed = np.array([int(b) for b in payload_bits[:n_bits]], dtype=np.int16)
    
    # Ubah nilai peak berdasarkan bit (jika bit=1 maka peak+1, jika bit=0 tetap peak)
    flat[peak_indices[:n_bits]] += bits_to_embed

    # 5. Restore shape
    work_img = flat.reshape(original_shape)
    
    if is_rgb:
        # Balikin ke [Height, Width, Channel]
        final_img = np.moveaxis(work_img, 0, -1)
    else:
        final_img = work_img

    return final_img.clip(0, 255).astype(np.uint8), peak, n_bits

# ─────────────────────────────────────────
# QUALITY METRICS
# ─────────────────────────────────────────

def compute_metrics(orig, stego):
    mse = np.mean((orig.astype(float) - stego.astype(float))**2)
    psnr = 100.0 if mse == 0 else 20 * np.log10(255.0 / np.sqrt(mse))
    
    # Simple SSIM approximation
    mu1, mu2 = orig.mean(), stego.mean()
    v1, v2 = orig.var(), stego.var()
    c1, c2 = 6.5025, 58.5225
    ssim = ((2*mu1*mu2 + c1)*(2*np.cov(orig.flatten(), stego.flatten())[0,1] + c2)) / \
           ((mu1**2 + mu2**2 + c1)*(v1 + v2 + c2))
    
    return round(psnr, 2), round(float(ssim), 4)

# ─────────────────────────────────────────
# FLASK ROUTES
# ─────────────────────────────────────────

@app.route('/api/health')
def health():
    return jsonify({"message": "Backend Aktif & Optimal"})

@app.route('/api/vigenere/encrypt', methods=['POST'])
def api_vig_enc():
    d = request.json
    return jsonify({"ciphertext": vigenere_encrypt(d['plaintext'], d['key'])})

@app.route('/api/vigenere/decrypt', methods=['POST'])
def api_vig_dec():
    d = request.json
    return jsonify({"plaintext": vigenere_decrypt(d['ciphertext'], d['key'])})

@app.route('/api/stego/embed', methods=['POST'])
def api_embed():
    start = time.time()
    try:
        plaintext = request.form.get('plaintext', '')
        key = request.form.get('key', '')
        image_file = request.files.get('image')

        img = Image.open(image_file).convert('RGB')
        img_array = np.array(img)

        # Process
        cipher = vigenere_encrypt(plaintext, key)
        payload = build_payload(cipher)
        
        stego_array, peak, n_bits = optimized_embed(img_array, payload)
        psnr, ssim = compute_metrics(img_array, stego_array)

        # Output base64
        buf = io.BytesIO()
        Image.fromarray(stego_array).save(buf, format='PNG', optimize=False)
        stego_b64 = base64.b64encode(buf.getvalue()).decode('utf-8')

        return jsonify({
            "status": "success",
            "ciphertext": cipher,
            "stego_image_b64": stego_b64,
            "peak_pixel": int(peak),
            "psnr": psnr,
            "ssim": ssim,
            "bits_embedded": int(n_bits),
            "capacity_bits": int(np.max(np.bincount(img_array.flatten()))),
            "duration": round(time.time() - start, 3),
            "timestamp": datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/stego/extract', methods=['POST'])
def api_extract():
    start = time.time()
    try:
        key = request.form.get('key', '')
        image_file = request.files.get('image')
        peak_input = request.form.get('peak')

        img = Image.open(image_file).convert('RGB')
        stego_array = np.array(img)

        # Smart Peak Detection (jika input kosong)
        peak = None
        if peak_input:
            peak = int(peak_input)
        else:
            counts = np.bincount(stego_array.flatten(), minlength=256)
            candidates = np.argsort(counts)[::-1]
            for c in candidates[:30]: # Cek top 30 freq
                bits = optimized_extract_bits(stego_array, c, max_bits=32)
                if len(bits) >= 32 and binary_to_text(bits) == HEADER_MAGIC:
                    peak = c
                    break
        
        if peak is None:
            return jsonify({"status": "error", "error": "Signature tidak ditemukan"}), 200

        all_bits = optimized_extract_bits(stego_array, peak)
        cipher, err = parse_payload(all_bits)
        
        if err:
            return jsonify({"status": "error", "error": err}), 200

        plain = vigenere_decrypt(cipher, key)
        return jsonify({
            "status": "success",
            "ciphertext": cipher,
            "plaintext": plain,
            "peak_pixel": int(peak),
            "duration": round(time.time() - start, 3),
            "timestamp": datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/api/stego/check', methods=['POST'])
def api_check():
    start = time.time()
    try:
        image_file = request.files.get('image')
        img = Image.open(image_file).convert('RGB')
        arr = np.array(img)

        counts = np.bincount(arr.flatten(), minlength=256)
        candidates = np.argsort(counts)[::-1]
        
        found = False
        res = {"has_hidden_message": False, "confidence": "NONE", "detected_peak": None}

        for c in candidates[:40]:
            bits = optimized_extract_bits(arr, c, max_bits=72)
            if len(bits) >= 32 and binary_to_text(bits[:32]) == HEADER_MAGIC:
                res = {
                    "has_hidden_message": True,
                    "confidence": "HIGH" if len(bits) >= 72 else "MEDIUM",
                    "detected_peak": int(c),
                    "details": "RDH Histogram Shifting Signature Found"
                }
                found = True
                break
        
        return jsonify({
            "status": "success",
            **res,
            "duration": round(time.time() - start, 3)
        })
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route('/')
def index():
    # Ini bakal nyari file index.html di folder 'templates'
    return render_template('index.html')

if __name__ == '__main__':
    app.run(debug=True, port=5000)